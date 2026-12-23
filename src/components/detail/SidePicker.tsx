'use client';

import styled from '@emotion/styled';
import { theme } from '@/styles/theme';
import { useI18n } from '@/i18n/I18nProvider';
import { NO_SIDE, type Side } from '@/engine/sides';

const c = theme.colors;

const Wrap = styled.fieldset`
  border: 0;
  margin: 0 0 22px;
  padding: 0;
  min-width: 0;
  legend {
    padding: 0;
    font-size: 14px;
    line-height: 20px;
    font-weight: 700;
    color: ${c.textPrimary};
  }
  p {
    margin: 2px 0 8px;
    font-size: 13px;
    line-height: 19px;
    color: ${c.textSecondary};
  }
`;

const Row = styled.div`
  display: flex;
  flex-wrap: wrap;
  gap: 6px 18px;
  label {
    display: inline-flex;
    align-items: center;
    gap: 6px;
    min-height: 28px;
    font-size: 14px;
    cursor: pointer;
  }
  input {
    margin: 0;
    width: 16px;
    height: 16px;
  }
`;

/** 양쪽이 서명하는 문서에서 우리 회사가 어느 쪽인지 고른다. 고른 쪽 칸과 서명란에 회사 정보와 직인이 들어간다 */
export default function SidePicker({ sides, value, onChange }: { sides: Side[]; value: number | typeof NO_SIDE | undefined; onChange: (v: string) => void }) {
  const { t } = useI18n();
  const items = [...sides.map((s, i) => ({ id: String(i), label: s.label })), { id: NO_SIDE, label: t.company.sideNone }];
  return (
    <Wrap>
      <legend>{t.company.sideAsk}</legend>
      <p>{t.company.sideHint}</p>
      <Row>
        {items.map((it) => (
          <label key={it.id}>
            <input type="radio" name="company-side" checked={String(value) === it.id} onChange={() => onChange(it.id)} />
            {it.label}
          </label>
        ))}
      </Row>
    </Wrap>
  );
}
