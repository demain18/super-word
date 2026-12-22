'use client';

import { useState } from 'react';
import styled from '@emotion/styled';
import { theme } from '@/styles/theme';
import Button from '@/components/common/Button';
import Card from '@/components/common/Card';
import Modal, { ModalBody, ModalFooter } from '@/components/ui/Modal';
import { PACKAGE_LIST, PACKAGES, type PackageCode } from '@/lib/passes-config';
import type { AppUser as User } from '@/lib/auth-types';
import { openPassCheckout, waitForCredits } from '@/lib/paddle-client';

interface Props {
  open: boolean;
  user: User;
  reportId?: string;
  /** 구매 전 보유 이용권(웹훅 반영 확인 기준치). */
  creditsBefore: number;
  onClose: () => void;
  /** 결제가 반영돼 이용권이 늘었을 때. */
  onPurchased: (totalCredits: number, added: number) => void;
}

const c = theme.colors;

const Lead = styled.p`
  font-size: 14px;
  line-height: 20px;
  color: ${c.textPrimary};
  margin-bottom: 16px;
`;

const Options = styled.div`
  display: flex;
  flex-direction: column;
  gap: 8px;
  margin-bottom: 20px;
`;

const OptionRow = styled.div`
  display: flex;
  align-items: baseline;
  justify-content: space-between;
  gap: 12px;
`;

const OptionName = styled.div`
  font-size: 14px;
  line-height: 20px;
  font-weight: 700;
  color: ${c.textPrimary};
`;

const OptionMeta = styled.div`
  font-size: 12px;
  line-height: 16px;
  color: ${c.textSecondary};
  font-variant-numeric: tabular-nums;
`;

const Price = styled.div`
  font-size: 18px;
  line-height: 24px;
  color: ${c.textPrimary};
  font-variant-numeric: tabular-nums;
  white-space: nowrap;
`;

const Note = styled.span`
  margin-left: 8px;
  font-size: 12px;
  font-weight: 400;
  color: ${c.success};
`;

const ErrorMsg = styled.div`
  margin-top: 12px;
  padding: 8px 12px;
  border: 1px solid ${c.error};
  border-radius: 8px;
  box-shadow: inset 4px 0 0 ${c.error};
  color: ${c.textPrimary};
  font-size: 13px;
  line-height: 18px;
`;

function fmt(n: number) {
  return n.toLocaleString('ko-KR');
}

export default function PurchaseDialog({ open, user, reportId, creditsBefore, onClose, onPurchased }: Props) {
  const [busy, setBusy] = useState<PackageCode | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [selected, setSelected] = useState<PackageCode>('P5');

  if (!open) return null;

  const handlePurchase = async (code: PackageCode) => {
    if (busy) return;
    setError(null);
    setBusy(code);
    try {
      const completed = await openPassCheckout(code, user);
      if (!completed) return;
      const total = await waitForCredits(creditsBefore);
      if (total === null) {
        setError('결제는 완료됐어요. 이용권 반영이 지연되고 있으니 잠시 후 이용권 페이지에서 확인해 주세요.');
        return;
      }
      onPurchased(total, PACKAGES[code].credits);
    } catch (e) {
      const msg = e instanceof Error ? e.message : '결제 요청에 실패했습니다.';
      setError(msg);
    } finally {
      setBusy(null);
    }
  };

  const pkg = PACKAGES[selected];

  return (
    <Modal open={open} title="다운로드 이용권 구매" onClose={onClose} width={480}>
      <ModalBody>
        <Lead>
          이용권이 부족해요. 묶음을 고르면 결제창이 열려요.
          {reportId && ' 결제가 끝나면 1장을 바로 써서 파일을 받습니다.'}
        </Lead>
        <Options role="radiogroup" aria-label="이용권 묶음">
          {PACKAGE_LIST.map((p) => (
            <Card
              key={p.code}
              radio
              selected={selected === p.code}
              onClick={busy ? undefined : () => setSelected(p.code)}
            >
              <OptionRow>
                <div>
                  <OptionName>
                    {p.credits}장
                    {p.code === 'P20' && <Note>장당 최저가</Note>}
                  </OptionName>
                  <OptionMeta>장당 {fmt(Math.round(p.amount / p.credits))}원, 유효기간 1년</OptionMeta>
                </div>
                <Price>{fmt(p.amount)}원</Price>
              </OptionRow>
            </Card>
          ))}
        </Options>
        <Button
          variant="buy"
          fullWidth
          size="lg"
          onClick={() => handlePurchase(selected)}
          disabled={busy !== null}
        >
          {busy ? '결제창 여는 중' : `${fmt(pkg.amount)}원 결제하기`}
        </Button>
        {error && <ErrorMsg role="alert">{error}</ErrorMsg>}
      </ModalBody>
      <ModalFooter>
        <span>사용하지 않은 이용권은 30일 안에 환불돼요</span>
        <Button variant="link" size="sm" onClick={onClose}>
          닫기
        </Button>
      </ModalFooter>
    </Modal>
  );
}
