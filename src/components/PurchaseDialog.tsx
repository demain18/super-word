'use client';

import { useState } from 'react';
import styled from '@emotion/styled';
import { theme } from '@/styles/theme';
import Button from '@/components/common/Button';
import Card from '@/components/common/Card';
import { useI18n } from '@/i18n/I18nProvider';
import Modal, { ModalBody, ModalFooter } from '@/components/ui/Modal';
import { CURRENCY_COUNTRY, PACKAGE_LIST, PACKAGES, currencyOfLang, priceOf, unitPriceOf, type PackageCode } from '@/lib/passes-config';
import type { AppUser as User } from '@/lib/auth-types';
import Spinner from '@/components/ui/Spinner';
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


export default function PurchaseDialog({ open, user, reportId, creditsBefore, onClose, onPurchased }: Props) {
  const { t, lang } = useI18n();
  const cur = currencyOfLang(lang);
  const [busy, setBusy] = useState<PackageCode | null>(null);
  /** 결제는 끝났고 이용권이 들어오기를 기다리는 중 */
  const [paid, setPaid] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [selected, setSelected] = useState<PackageCode>('P5');

  if (!open) return null;

  const handlePurchase = async (code: PackageCode) => {
    if (busy) return;
    setError(null);
    setBusy(code);
    try {
      const completed = await openPassCheckout(code, user, CURRENCY_COUNTRY[cur], () => setPaid(true));
      if (!completed) return;
      const total = await waitForCredits(creditsBefore);
      if (total === null) {
        setError(t.purchase.delayed);
        return;
      }
      onPurchased(total, PACKAGES[code].credits);
    } catch (e) {
      const msg = e instanceof Error ? e.message : t.purchase.failed;
      setError(msg);
    } finally {
      setBusy(null);
      setPaid(false);
    }
  };

  const pkg = PACKAGES[selected];

  return (
    <Modal open={open} title={t.purchase.title} onClose={onClose} width={480}>
      <ModalBody>
        <Lead>
          {t.purchase.short}
          {reportId && t.purchase.thenDownload}
        </Lead>
        <Options role="radiogroup" aria-label={t.purchase.packs}>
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
                    {t.credits(p.credits)}
                    {p.code === 'P20' && <Note>{t.purchase.best}</Note>}
                  </OptionName>
                  <OptionMeta>{t.purchase.per(t.price(unitPriceOf(p.code, cur)))}</OptionMeta>
                </div>
                <Price>{t.price(priceOf(p.code, cur))}</Price>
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
          aria-busy={busy !== null}
        >
          {busy ? (
            <>
              <Spinner $size={16} aria-hidden />
              {paid ? t.purchase.confirming : t.purchase.opening}
            </>
          ) : (
            t.purchase.pay(t.price(priceOf(pkg.code, cur)))
          )}
        </Button>
        {error && <ErrorMsg role="alert">{error}</ErrorMsg>}
      </ModalBody>
      <ModalFooter>
        <span>{t.purchase.refundNote}</span>
        <Button variant="link" size="sm" onClick={onClose}>
          {t.common.close}
        </Button>
      </ModalFooter>
    </Modal>
  );
}
