'use client';

import { initializePaddle, type Paddle, type Environments } from '@paddle/paddle-js';
import { paddlePriceId, type PackageCode } from '@/lib/passes-config';
import type { AppUser } from '@/lib/auth-types';

let paddlePromise: Promise<Paddle | undefined> | null = null;
// 현재 열린 체크아웃의 완료/닫힘 콜백 — initializePaddle의 eventCallback은 한 번만 등록되므로 여기로 위임한다.
let pending: { resolve: (completed: boolean) => void; reject?: (e: Error) => void; onPaid?: () => void; completed: boolean; transactionId?: string } | null = null;

const LOCALE = { KR: 'ko', US: 'en', JP: 'ja' } as const;

function getPaddle(): Promise<Paddle | undefined> {
  if (paddlePromise) return paddlePromise;
  const token = process.env.NEXT_PUBLIC_PADDLE_CLIENT_TOKEN;
  if (!token) return Promise.reject(new Error('결제 설정이 아직 완료되지 않았습니다.'));
  paddlePromise = initializePaddle({
    token,
    environment: (process.env.NEXT_PUBLIC_PADDLE_ENV as Environments) || 'sandbox',
    checkout: { settings: { variant: 'one-page', allowLogout: false } },
    eventCallback: (event) => {
      if (!pending) return;
      if (event.name === 'checkout.error') {
        // 결제창 설정 문제(기본 결제 링크 미설정, 도메인 미승인 등)는 창을 닫고 알린다
        const p = pending;
        pending = null;
        console.error('[Paddle] checkout error', event.data);
        paddlePromise?.then((pd) => pd?.Checkout.close());
        p.reject?.(new Error('결제창을 열지 못했습니다. 잠시 후 다시 시도해 주세요.'));
        return;
      }
      if (event.name === 'checkout.completed') {
        pending.completed = true;
        pending.onPaid?.();
        const txnId = (event.data as { transaction_id?: unknown } | undefined)?.transaction_id;
        if (typeof txnId === 'string') pending.transactionId = txnId;
        // 완료 화면을 잠깐 보여준 뒤 닫는다.
        setTimeout(() => paddlePromise?.then((p) => p?.Checkout.close()), 1200);
      } else if (event.name === 'checkout.closed') {
        const p = pending;
        pending = null;
        if (p.completed && p.transactionId) {
          // 웹훅을 기다리지 않고 서버가 Paddle에 직접 확인해 발급(멱등)
          void confirmTransaction(p.transactionId).finally(() => p.resolve(true));
        } else {
          p.resolve(p.completed);
        }
      }
    },
  }).catch((e) => {
    paddlePromise = null;
    throw e;
  });
  return paddlePromise;
}

async function confirmTransaction(transactionId: string): Promise<void> {
  // 결제 직후엔 상태가 아직 paid 전일 수 있어 몇 번 다시 묻는다
  for (let i = 0; i < 4; i++) {
    try {
      const res = await fetch('/api/passes/confirm', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ transactionId }),
      });
      if (res.ok || res.status === 403) return;
    } catch {
      // 다음 시도
    }
    await new Promise((r) => setTimeout(r, 1500));
  }
}

/** Paddle 오버레이 체크아웃을 열고, 결제 완료 여부를 돌려준다(닫힐 때 resolve). */
/** onPaid: 결제가 끝난 순간(이용권 발급을 확인하기 전)에 부른다 */
/** country: 표시 통화의 나라. 청구지 나라를 미리 채워 Paddle이 같은 통화로 결제하게 한다 */
export async function openPassCheckout(code: PackageCode, user: AppUser, country?: 'KR' | 'US' | 'JP', onPaid?: () => void): Promise<boolean> {
  const priceId = paddlePriceId(code);
  if (!priceId) throw new Error('이용권 가격 설정이 아직 완료되지 않았습니다.');
  const paddle = await getPaddle();
  if (!paddle) throw new Error('결제 모듈을 불러오지 못했습니다.');

  return new Promise<boolean>((resolve, reject) => {
    pending = { resolve, reject, onPaid, completed: false };
    paddle.Checkout.open({
      items: [{ priceId, quantity: 1 }],
      settings: { variant: 'one-page', allowLogout: false, locale: LOCALE[country ?? 'KR'] },
      customer: country ? { email: user.email, address: { countryCode: country } } : { email: user.email },
      // 웹훅에서 이용권을 발급할 대상 — 서버는 이 값과 priceId로만 발급한다.
      customData: { userId: user.id },
    });
  });
}

/**
 * 웹훅이 이용권을 발급할 때까지 잠깐 기다린다(보통 1~3초).
 * 기준치보다 이용권이 늘면 새 합계를, 시간 안에 안 늘면 null을 돌려준다.
 */
export async function waitForCredits(before: number, timeoutMs = 20_000): Promise<number | null> {
  const start = Date.now();
  while (Date.now() - start < timeoutMs) {
    await new Promise((r) => setTimeout(r, 1500));
    try {
      const res = await fetch('/api/passes', { cache: 'no-store' });
      if (res.ok) {
        const data = await res.json();
        if (typeof data.totalCredits === 'number' && data.totalCredits > before) {
          return data.totalCredits;
        }
      }
    } catch {
      // 일시적 네트워크 오류는 다음 폴링에서 재시도
    }
  }
  return null;
}
