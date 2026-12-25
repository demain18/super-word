'use client';

import { useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import styled from '@emotion/styled';
import { theme } from '@/styles/theme';
import Icon from '@/components/ui/Icon';
import DoneModal, { type DoneState } from '@/components/DoneModal';
import { track } from '@/lib/analytics';
import { useI18n } from '@/i18n/I18nProvider';
import type { Messages } from '@/i18n/messages';
import Navbar from '@/components/layout/Navbar';
import Button from '@/components/common/Button';
import { Breadcrumb } from '@/components/ui/amz';
import { COMPANY_INFO } from '@/lib/company-info';
import { authClient } from '@/lib/auth-client';
import { CURRENCY_COUNTRY, LEGACY_PACKAGE_LABELS, PACKAGE_LIST, PACKAGES, PRICES, currencyOfLang, discountOf, isPackageCode, priceOf, unitPriceOf, type PackageCode } from '@/lib/passes-config';
import type { AppUser as User } from '@/lib/auth-types';
import Spinner from '@/components/ui/Spinner';
import { openPassCheckout, waitForCredits } from '@/lib/paddle-client';
import type { PassRow, DownloadHistoryRow } from '@/lib/passes';

interface Props {
  /** 로그인 전이면 null. 가격만 보여 준다 */
  user: User | null;
  initialTotalCredits: number;
  initialPasses: PassRow[];
  initialHistory: DownloadHistoryRow[];
}

const c = theme.colors;

const Page = styled.main`
  max-width: 1500px;
  margin: 0 auto;
  padding: 12px 24px 56px;
  @media (max-width: ${theme.breakpoints.tablet}) {
    padding: 10px 14px 40px;
  }
`;

/* 상품 상세 3단: 이미지, 가운데 정보, 오른쪽 바이박스 */
const Head = styled.div`
  display: flex;
  align-items: flex-end;
  justify-content: space-between;
  gap: 16px;
  flex-wrap: wrap;
  margin: 8px 0 16px;
  h1 {
    margin: 0;
    font-size: 28px;
    line-height: 36px;
    font-weight: 400;
  }
  @media (max-width: ${theme.breakpoints.tablet}) {
    gap: 10px;
    margin: 4px 0 12px;
    h1 {
      font-size: 22px;
      line-height: 30px;
    }
    p {
      font-size: 13px;
      line-height: 18px;
    }
  }
  p {
    margin: 2px 0 0;
    font-size: 14px;
    line-height: 20px;
    color: ${c.textSecondary};
  }
`;

const Balances = styled.div`
  display: flex;
  gap: 8px;
  flex-wrap: wrap;
`;

/* 기프트카드 잔액 상자처럼 */
const Balance = styled.div`
  display: flex;
  align-items: baseline;
  gap: 8px;
  padding: 10px 16px;
  border: 1px solid ${c.borderGray};
  border-radius: 8px;
  font-size: 14px;
  @media (max-width: ${theme.breakpoints.tablet}) {
    padding: 6px 12px;
    font-size: 13px;
    .sub {
      display: none;
    }
  }
  strong {
    font-size: 20px;
    color: ${c.success};
    font-variant-numeric: tabular-nums;
  }
  .sub {
    font-size: 12px;
    color: ${c.textSecondary};
    font-variant-numeric: tabular-nums;
  }
`;

const Plans = styled.div`
  display: grid;
  grid-template-columns: repeat(3, minmax(0, 1fr));
  gap: 16px;
  @media (max-width: ${theme.breakpoints.tablet}) {
    gap: 10px;
    grid-template-columns: minmax(0, 1fr);
  }
`;

/* 상품 검색 결과 카드: 회색 이미지 칸, 제목, 할인율과 가격, 정가, 노란 버튼 */
const Card = styled.div`
  display: flex;
  flex-direction: column;
  border: 1px solid ${c.borderGray};
  border-radius: 8px;
  overflow: hidden;
  background: ${c.white};
  .img {
    position: relative;
    display: grid;
    place-items: center;
    height: 220px;
    background: #F7F8F8;
  }
  .body {
    display: flex;
    flex-direction: column;
    flex: 1;
    padding: 12px 16px 16px;
  }
  .name {
    font-size: 16px;
    line-height: 24px;
    color: ${c.textPrimary};
  }
  .per {
    font-size: 14px;
    line-height: 20px;
    color: ${c.textPrimary};
    font-variant-numeric: tabular-nums;
  }
  ul {
    margin: 10px 0 16px;
    padding-left: 18px;
    font-size: 14px;
    line-height: 20px;
  }
  li + li {
    margin-top: 2px;
  }
  .buy {
    margin-top: auto;
  }
  .buy > button {
    width: 100%;
  }
  /* 휴대폰: 그림을 왼쪽에 작게 두고, 세 묶음이 한 화면에 들어오게 납작하게 */
  @media (max-width: ${theme.breakpoints.tablet}) {
    flex-direction: row;
    .img {
      flex: none;
      width: 104px;
      height: auto;
    }
    .body {
      min-width: 0;
      padding: 10px 14px 12px;
    }
    .name {
      font-size: 14px;
      line-height: 20px;
    }
    .per {
      font-size: 13px;
      line-height: 18px;
    }
    .no-save {
      display: none;
    }
    ul {
      margin: 4px 0 10px;
      padding-left: 16px;
      font-size: 13px;
      line-height: 18px;
    }
    /* 고르는 데 꼭 필요한 AI 횟수와 사용 기간만 남긴다 */
    li:nth-last-of-type(n + 3) {
      display: none;
    }
    li + li {
      margin-top: 0;
    }
  }
`;

/* 베스트셀러 배지 모양(오른쪽이 접힌 주황 띠) */
const Badge = styled.span`
  position: absolute;
  top: 12px;
  left: 0;
  height: 24px;
  padding: 0 14px 0 10px;
  background: #C45500;
  color: #fff;
  font-size: 12px;
  line-height: 24px;
  clip-path: polygon(0 0, 100% 0, calc(100% - 8px) 50%, 100% 100%, 0 100%);
`;

const PriceRow = styled.div`
  display: flex;
  align-items: baseline;
  gap: 10px;
  margin-top: 6px;
  font-variant-numeric: tabular-nums;
  .deal {
    font-size: 22px;
    line-height: 36px;
    font-weight: 700;
    color: #CC0C39;
  }
  .price {
    font-size: 34px;
    line-height: 40px;
    font-weight: 700;
    letter-spacing: -0.01em;
    color: ${c.textPrimary};
  }
  /* 화폐 기호와 센트: 위첨자로 두되 본 숫자의 절반 이상 크기로 */
  .price small {
    position: relative;
    top: -0.55em;
    margin: 0 2px;
    font-size: 18px;
    font-weight: 700;
  }
  /* 원은 숫자 뒤 기준선에 */
  .price small.unit {
    top: 0;
    font-size: 22px;
  }
  @media (max-width: ${theme.breakpoints.tablet}) {
    gap: 6px;
    margin-top: 0;
    .deal {
      font-size: 16px;
      line-height: 28px;
    }
    .price {
      font-size: 24px;
      line-height: 30px;
    }
    .price small {
      font-size: 14px;
    }
    .price small.unit {
      font-size: 16px;
    }
  }
`;

const ListPrice = styled.div`
  margin-top: 2px;
  font-size: 13px;
  line-height: 18px;
  color: ${c.textSecondary};
  font-variant-numeric: tabular-nums;
  s {
    margin-left: 4px;
  }
`;

const Secure = styled.div`
  display: flex;
  align-items: center;
  gap: 6px;
  margin-top: 12px;
  font-size: 12px;
  color: ${c.textSecondary};
`;

/* 겹쳐 쌓인 A4 용지: 장수가 많을수록 뒤에 깔린 장이 늘어난다 */
const Stack = styled.div`
  position: relative;
  height: 156px;
  aspect-ratio: 210 / 297;
  @media (max-width: ${theme.breakpoints.tablet}) {
    height: 84px;
    .top .head {
      height: 4px;
    }
    .top span {
      height: 2px;
    }
    .count {
      right: -16px;
      bottom: 6px;
    }
  }
  .sheet {
    position: absolute;
    inset: 0;
    background: #fff;
    border-radius: 2px;
    box-shadow: 0 0 0 1px rgba(15, 17, 17, 0.1), 0 2px 6px rgba(15, 17, 17, 0.08);
  }
  .top {
    display: flex;
    flex-direction: column;
    gap: 7%;
    padding: 16% 12%;
  }
  .top span {
    height: 3px;
    border-radius: 1px;
    background: #E3E6E6;
  }
  .top .head {
    height: 6px;
    width: 46%;
    margin: 0 auto 6%;
    background: #C8CDD0;
  }
  .count {
    position: absolute;
    right: -28px;
    bottom: 10px;
    display: inline-flex;
    align-items: center;
    gap: 6px;
    padding: 4px 8px 4px 4px;
    background: #fff;
    border-radius: 6px;
    box-shadow: 0 0 0 1px rgba(15, 17, 17, 0.12), 0 4px 12px rgba(15, 17, 17, 0.12);
    font-size: 13px;
    font-weight: 700;
    font-variant-numeric: tabular-nums;
  }
  .count i {
    display: grid;
    place-items: center;
    width: 20px;
    height: 20px;
    border-radius: 4px;
    background: #185ABD;
    color: #fff;
    font-style: normal;
    font-size: 12px;
  }
`;

function Sheets({ n }: { n: number }) {
  const back = Math.min(3, n - 1);
  return (
    <Stack aria-hidden>
      {Array.from({ length: back }, (_, k) => back - k).map((i) => (
        <div key={i} className="sheet" style={{ transform: `translate(${i * 8}px, ${-i * 8}px)` }} />
      ))}
      <div className="sheet top">
        <span className="head" />
        {[92, 80, 86, 70, 88, 60, 84, 76, 90, 66].map((w, i) => (
          <span key={i} style={{ width: `${w}%` }} />
        ))}
      </div>
      <div className="count">
        <i>W</i>× {n}
      </div>
    </Stack>
  );
}

const ErrorMsg = styled.div`
  margin-top: 16px;
  padding: 10px 14px;
  border: 1px solid ${c.error};
  border-radius: 8px;
  box-shadow: inset 4px 0 0 ${c.error};
  font-size: 14px;
  line-height: 20px;
`;

const Lower = styled.div`
  display: grid;
  grid-template-columns: minmax(0, 1fr) minmax(0, 2fr);
  gap: 32px;
  margin-top: 40px;
  padding-top: 24px;
  @media (max-width: ${theme.breakpoints.tablet}) {
    gap: 24px;
    margin-top: 24px;
    padding-top: 16px;
  }
  border-top: 1px solid ${c.borderGray};
  #history {
    grid-column: 1 / -1;
  }
  @media (max-width: ${theme.breakpoints.tablet}) {
    grid-template-columns: minmax(0, 1fr);
  }
`;

const SectionTitle = styled.h2`
  margin: 0 0 12px;
  font-size: 20px;
  line-height: 28px;
  font-weight: 700;
`;

const PassList = styled.ul`
  list-style: none;
  margin: 0;
  padding: 0;
  border: 1px solid ${c.borderGray};
  border-radius: 8px;
`;

const PassItem = styled.li`
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
  padding: 12px 16px;
  border-bottom: 1px solid ${c.divider};
  font-size: 14px;
  &:last-of-type {
    border-bottom: none;
  }
`;

const PassName = styled.div`
  font-weight: 700;
`;

const PassMetaText = styled.div`
  font-size: 12px;
  color: ${c.textSecondary};
`;

const PassCount = styled.div`
  font-variant-numeric: tabular-nums;
  white-space: nowrap;
  b {
    font-size: 18px;
  }
`;

/* 주문 내역처럼: 회색 머리줄이 있는 테두리 상자 */
const Table = styled.table`
  width: 100%;
  border: 1px solid ${c.borderGray};
  border-radius: 8px;
  border-collapse: separate;
  border-spacing: 0;
  overflow: hidden;
  font-size: 14px;
  font-variant-numeric: tabular-nums;
  /* 휴대폰: 칸을 구기지 않고 표 안에서 옆으로 민다 */
  @media (max-width: ${theme.breakpoints.tablet}) {
    display: block;
    overflow-x: auto;
    white-space: nowrap;
    font-size: 13px;
  }
  th,
  td {
    padding: 10px 14px;
    border-bottom: 1px solid ${c.divider};
    text-align: left;
    vertical-align: middle;
  }
  th {
    background: #F0F2F2;
    border-bottom-color: ${c.borderGray};
    font-weight: 400;
    color: ${c.textSecondary};
    font-size: 12px;
  }
  tr:last-of-type td {
    border-bottom: none;
  }
`;

const Empty = styled.div`
  padding: 20px 16px;
  border: 1px solid ${c.borderGray};
  border-radius: 8px;
  color: ${c.textSecondary};
  font-size: 14px;
`;

const Notice = styled.div`
  margin-top: 40px;
  padding-top: 16px;
  border-top: 1px solid ${c.borderGray};
  font-size: 12px;
  line-height: 20px;
  color: ${c.textSecondary};
  ul {
    margin: 0;
    padding-left: 16px;
  }
`;

const NoticeLinks = styled.div`
  margin-top: 8px;
  display: flex;
  flex-wrap: wrap;
  gap: 12px;
`;

const KST_OFFSET_MS = 9 * 60 * 60 * 1000;

function formatDateTime(iso: string): string {
  const d = new Date(new Date(iso).getTime() + KST_OFFSET_MS);
  const yy = d.getUTCFullYear();
  const mm = String(d.getUTCMonth() + 1).padStart(2, '0');
  const dd = String(d.getUTCDate()).padStart(2, '0');
  const hh = String(d.getUTCHours()).padStart(2, '0');
  const mi = String(d.getUTCMinutes()).padStart(2, '0');
  return `${yy}-${mm}-${dd} ${hh}:${mi}`;
}

function formatDate(iso: string): string {
  const d = new Date(new Date(iso).getTime() + KST_OFFSET_MS);
  const yy = d.getUTCFullYear();
  const mm = String(d.getUTCMonth() + 1).padStart(2, '0');
  const dd = String(d.getUTCDate()).padStart(2, '0');
  return `${yy}-${mm}-${dd}`;
}

function fmtNum(n: number): string {
  return n.toLocaleString('ko-KR');
}

function packageLabel(code: string, t: Messages): string {
  if (code === 'LEGACY') return t.point.legacy;
  if (isPackageCode(code)) return t.point.packLabel(PACKAGES[code].credits);
  return LEGACY_PACKAGE_LABELS[code] ?? code;
}

/** DB 상태가 아직 active여도 다 썼거나 기간이 지났으면 그렇게 보여 준다 */
function passState(p: PassRow): PassRow['status'] {
  if (p.status !== 'active') return p.status;
  if (p.creditsRemaining <= 0) return 'exhausted';
  return new Date(p.expiresAt).getTime() <= Date.now() ? 'expired' : 'active';
}

function reportOf(row: DownloadHistoryRow) {
  const r = row.report;
  if (Array.isArray(r)) return r[0] ?? null;
  return r;
}

export default function PointClient({
  user,
  initialTotalCredits,
  initialPasses,
  initialHistory,
}: Props) {
  const router = useRouter();
  const { t, lang } = useI18n();
  const [totalCredits, setTotalCredits] = useState(initialTotalCredits);
  const [passes, setPasses] = useState<PassRow[]>(initialPasses);
  const [history, setHistory] = useState<DownloadHistoryRow[]>(initialHistory);
  const [busy, setBusy] = useState<PackageCode | null>(null);
  /** 결제는 끝났고 이용권이 들어오기를 기다리는 중 */
  const [paid, setPaid] = useState(false);
  const [done, setDone] = useState<DoneState | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [chat, setChat] = useState<{ freePerDay: number; freeLeft: number; bonusTotal: number; bonusLeft: number } | null>(null);
  useEffect(() => {
    if (!user) return;
    let alive = true;
    fetch('/api/engine/chat/quota', { cache: 'no-store' })
      .then((r) => (r.ok ? r.json() : null))
      .then((d) => alive && d && setChat(d))
      .catch(() => {});
    return () => {
      alive = false;
    };
  }, [totalCredits, user]);

  /** 구글 로그인으로 넘어갔다가 이 페이지로 돌아온다 */
  const handleSignIn = useCallback(async () => {
    const { error: failed } = await authClient.signIn.social({ provider: 'google', callbackURL: '/point' });
    if (failed) setError(t.point.signInFailed);
  }, [t]);

  const handleSignOut = useCallback(async () => {
    await authClient.signOut();
    router.push('/');
  }, [router]);

  const refresh = useCallback(async () => {
    const res = await fetch('/api/passes');
    if (res.ok) {
      const data = await res.json();
      setTotalCredits(data.totalCredits);
      setPasses(data.passes);
      setHistory(data.history);
    }
  }, []);

  useEffect(() => {
    if (user) refresh();
  }, [refresh, user]);

  const handlePurchase = async (code: PackageCode) => {
    if (busy) return;
    setError(null);
    if (!user) {
      await handleSignIn();
      return;
    }
    setBusy(code);
    const pkg = PACKAGES[code];
    try {
      const completed = await openPassCheckout(pkg.code, user, CURRENCY_COUNTRY[cur], () => setPaid(true));
      if (!completed) return;
      const total = await waitForCredits(totalCredits);
      if (total === null) {
        setError(t.point.delayed);
      } else {
        setDone({ charged: { added: pkg.credits, total } });
        track('credits_purchase', { credits: pkg.credits });
      }
      await refresh();
    } catch (e) {
      const msg = e instanceof Error ? e.message : t.purchase.failed;
      setError(msg);
    } finally {
      setBusy(null);
      setPaid(false);
    }
  };

  const handleRedownload = async (reportId: string) => {
    try {
      const res = await fetch(`/api/reports/${reportId}/download`);
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || '재다운로드 실패');
      const a = document.createElement('a');
      a.href = data.signedUrl;
      a.download = data.filename;
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
    } catch (e) {
      alert(e instanceof Error ? e.message : t.point.redownloadFailed);
    }
  };

  const activePasses = passes
    .filter((p) => p.status === 'active' && p.creditsRemaining > 0 && new Date(p.expiresAt).getTime() > Date.now())
    .sort((a, b) => new Date(a.expiresAt).getTime() - new Date(b.expiresAt).getTime());

  /** 구매 내역: 다 쓴 것과 만료된 것까지 최근 구매부터 */
  const purchases = [...passes].sort((a, b) => new Date(b.purchasedAt).getTime() - new Date(a.purchasedAt).getTime());

  const cur = currencyOfLang(lang);
  /**
   * 결제 금액은 화면 언어의 통화로 보여 준다(그 상품의 해당 통화 판매가).
   * 실제 청구는 원화라 원화 금액을 작게 함께 적는다. 판매가와 다르게 결제된 건은 원화만 보여 준다.
   */
  const paidLabel = (p: PassRow) => {
    if (p.amountPaid <= 0) return '-';
    const krw = `₩${fmtNum(p.amountPaid)}`;
    if (cur === 'KRW') return t.price(p.amountPaid);
    if (!isPackageCode(p.packageCode) || p.amountPaid !== PRICES.KRW[p.packageCode]) return krw;
    return (
      <>
        {t.price(priceOf(p.packageCode, cur))}
        <PassMetaText>{t.point.charged(krw)}</PassMetaText>
      </>
    );
  };
  /** 아마존 가격 표기: 원은 뒤에 작게, 달러는 앞 기호와 센트를 위첨자로, 엔은 앞 기호 */
  const money = (n: number) => {
    if (cur === 'KRW')
      return (
        <>
          {fmtNum(n)}
          <small className="unit">원</small>
        </>
      );
    if (cur === 'USD') {
      const [d, c] = n.toFixed(2).split('.');
      return (
        <>
          <small>$</small>
          {Number(d).toLocaleString('en-US')}
          <small>{c}</small>
        </>
      );
    }
    return (
      <>
        <small>¥</small>
        {n.toLocaleString('ja-JP')}
      </>
    );
  };

  return (
    <>
      <Navbar user={user} onSignOut={handleSignOut} onSignIn={handleSignIn} credits={totalCredits} />
      <Page>
        <Breadcrumb items={[{ label: 'SuperWord', onClick: () => router.push('/') }, { label: t.point.title }]} />
        <Head>
          <div>
            <h1>{t.point.title}</h1>
            <p>{t.point.lead}</p>
          </div>
          {user && <Balances>
            <Balance>
              {t.point.balance}
              <strong>{t.credits(totalCredits)}</strong>
            </Balance>
            {chat && (
              <Balance title={t.point.chatHint(chat.freePerDay)}>
                {t.point.chatLabel}
                <strong>{t.point.chatLeft(chat.freeLeft + chat.bonusLeft)}</strong>
                <span className="sub">
                  {t.point.chatBreakdown(chat.freeLeft, chat.freePerDay, chat.bonusLeft)}
                </span>
              </Balance>
            )}
          </Balances>}
        </Head>

        <Plans role="list" aria-label={t.purchase.packs}>
          {PACKAGE_LIST.map((p) => {
            const list = Math.round(PRICES[cur].P1 * p.credits * 100) / 100;
            const save = discountOf(p.code, cur);
            return (
              <Card key={p.code} role="listitem">
                <div className="img">
                  {p.code === 'P20' && <Badge>{t.purchase.best}</Badge>}
                  <Sheets n={p.credits} />
                </div>
                <div className="body">
                  <div className="name">{t.point.packLabel(p.credits)}</div>
                  <PriceRow>
                    {save > 0 && <span className="deal">-{save}%</span>}
                    <span className="price">{money(priceOf(p.code, cur))}</span>
                  </PriceRow>
                  <ListPrice className={save > 0 ? undefined : 'no-save'} style={save > 0 ? undefined : { visibility: 'hidden' }} aria-hidden={save > 0 ? undefined : true}>
                    {t.point.listPrice}:<s>{t.price(list)}</s>
                  </ListPrice>
                  <div className="per">{t.point.per(t.price(unitPriceOf(p.code, cur)))}</div>
                  <ul>
                    {t.point.plans[p.code].map((line) => (
                      <li key={line}>{line}</li>
                    ))}
                    <li>{t.point.aiBonus(p.credits * 30)}</li>
                    <li>{t.point.year}</li>
                  </ul>
                  <div className="buy">
                    <Button variant="primary" size="lg" onClick={() => handlePurchase(p.code)} disabled={busy !== null} aria-busy={busy === p.code}>
                      {busy === p.code ? (
                        <>
                          <Spinner $size={16} aria-hidden />
                          {paid ? t.purchase.confirming : t.purchase.opening}
                        </>
                      ) : (
                        t.point.buy(p.credits)
                      )}
                    </Button>
                  </div>
                </div>
              </Card>
            );
          })}
        </Plans>
        <Secure>
          <Icon name="lock" size={14} />
          {t.point.secureLine}
        </Secure>
        {error && <ErrorMsg role="alert">{error}</ErrorMsg>}

        {user && <Lower>
          <section>
            <SectionTitle>{t.point.active}</SectionTitle>
            {activePasses.length === 0 ? (
              <Empty>{t.point.none}</Empty>
            ) : (
              <PassList>
                {activePasses.map((p) => (
                  <PassItem key={p.id}>
                    <div>
                      <PassName>{packageLabel(p.packageCode, t)}</PassName>
                      <PassMetaText>{t.point.until(formatDate(p.expiresAt))}</PassMetaText>
                    </div>
                    <PassCount>
                      <b>{p.creditsRemaining}</b> / {t.credits(p.creditsTotal)}
                    </PassCount>
                  </PassItem>
                ))}
              </PassList>
            )}
          </section>

          <section id="purchases">
            <SectionTitle>{t.point.purchases}</SectionTitle>
            {purchases.length === 0 ? (
              <Empty>{t.point.noPurchases}</Empty>
            ) : (
              <Table>
                <thead>
                  <tr>
                    <th>{t.point.when}</th>
                    <th>{t.point.item}</th>
                    <th>{t.point.paid}</th>
                    <th>{t.point.left}</th>
                    <th>{t.point.state}</th>
                  </tr>
                </thead>
                <tbody>
                  {purchases.map((p) => (
                    <tr key={p.id}>
                      <td>{formatDateTime(p.purchasedAt)}</td>
                      <td>{packageLabel(p.packageCode, t)}</td>
                      <td>{paidLabel(p)}</td>
                      <td>
                        {p.creditsRemaining} / {t.credits(p.creditsTotal)}
                      </td>
                      <td>{t.point.states[passState(p)]}</td>
                    </tr>
                  ))}
                </tbody>
              </Table>
            )}
          </section>

          <section id="history">
            <SectionTitle>{t.point.history}</SectionTitle>
            {history.length === 0 ? (
              <Empty>
                {t.point.noHistory} <Link href="/">{t.done.goMake}</Link>
              </Empty>
            ) : (
              <Table>
                <thead>
                  <tr>
                    <th>{t.point.when}</th>
                    <th>{t.point.doc}</th>
                    <th>{t.point.version}</th>
                    <th>{t.point.used}</th>
                    <th style={{ textAlign: 'right' }} aria-label={t.done.again} />
                  </tr>
                </thead>
                <tbody>
                  {history.map((row) => {
                    const r = reportOf(row);
                    return (
                      <tr key={row.id}>
                        <td>{formatDateTime(row.created_at)}</td>
                        <td>{r?.title || r?.label || r?.filename || '-'}</td>
                        <td>{r?.version ? `v${r.version}` : '-'}</td>
                        <td>{t.credits(row.credits_used)}</td>
                        <td style={{ textAlign: 'right' }}>
                          <Button variant="link" size="sm" onClick={() => r?.id && handleRedownload(r.id)} disabled={!r?.id}>
                            {t.done.again}
                          </Button>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </Table>
            )}
          </section>
        </Lower>}

        <Notice>
          <ul>
            {t.point.notice.map((line) => (
              <li key={line}>{line.replace('{email}', COMPANY_INFO.email)}</li>
            ))}
          </ul>
          <NoticeLinks>
            <Link href="/terms">{t.nav.terms}</Link>
            <Link href="/legal-notice">{t.nav.legalNotice}</Link>
            <Link href="/privacy">{t.nav.privacy}</Link>
            <Link href="/refund">{t.nav.refund}</Link>
          </NoticeLinks>
        </Notice>
      </Page>
      <DoneModal state={done} onClose={() => setDone(null)} extraAction={{ label: t.done.goMake, onClick: () => router.push('/') }} />
    </>
  );
}
