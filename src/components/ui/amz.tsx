'use client';

/** 아마존 상품 상세 문법의 공용 조각. 값의 근거는 docs/DESIGN.md */
import styled from '@emotion/styled';
import { Fragment, type ReactNode } from 'react';
import { theme } from '@/styles/theme';
import { useI18n } from '@/i18n/I18nProvider';
import Icon from '@/components/ui/Icon';

const c = theme.colors;

/** .a-box */
export const Box = styled.div`
  background: ${c.white};
  border: 1px solid ${c.borderGray};
  border-radius: 8px;
  padding: 14px 18px;
`;

/** hr.a-divider-normal */
export const Divider = styled.hr`
  border: none;
  border-top: 1px solid ${c.borderGray};
  margin: 0 0 14px;
`;

/** 상품명 (#productTitle, a-size-large) */
export const ProductTitle = styled.h1`
  font-size: 24px;
  line-height: 32px;
  font-weight: 400;
  color: ${c.textPrimary};
`;

/** "이 품목 정보" 제목 (a-size-base-plus a-text-bold) */
export const SectionTitle = styled.h2`
  font-size: 16px;
  line-height: 24px;
  font-weight: 700;
  color: ${c.textPrimary};
  margin-bottom: 4px;
`;

/** a-size-medium-plus 굵게 */
export const BlockTitle = styled.h2`
  font-size: 20px;
  line-height: 28px;
  font-weight: 700;
  color: ${c.textPrimary};
`;

/** ul.a-unordered-list a-vertical */
export const BulletList = styled.ul`
  margin: 0 0 0 18px;
  padding: 0;
  list-style: disc;
  color: ${c.textPrimary};
  li {
    margin-bottom: 4px;
    font-size: 14px;
    line-height: 20px;
  }
`;

/** 링크 모양 버튼 */
export const TextLink = styled.button`
  display: inline;
  padding: 0;
  background: none;
  border: none;
  color: ${c.textLink};
  font-size: inherit;
  line-height: inherit;
  text-align: left;
  cursor: pointer;
  &:hover {
    color: ${c.textLinkHover};
    text-decoration: underline;
  }
  &:focus-visible {
    outline: 2px solid #888C8C;
    outline-offset: 2px;
  }
`;

/** 키-값 표 (#productOverview, prodDetails) */
export const SpecTable = styled.table`
  width: 100%;
  border-collapse: collapse;
  font-size: 14px;
  line-height: 20px;
  th {
    width: 38%;
    padding: 4px 12px 4px 0;
    text-align: left;
    font-weight: 700;
    color: ${c.textPrimary};
    vertical-align: top;
  }
  td {
    padding: 4px 0;
    color: ${c.textPrimary};
  }
`;

/* ── 브레드크럼 ─────────────────────────────────── */

const Crumbs = styled.nav`
  ol {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    gap: 4px;
    margin: 0;
    padding: 0;
    list-style: none;
    font-size: 12px;
    line-height: 16px;
    color: ${c.textSecondary};
  }
  button {
    padding: 0;
    background: none;
    border: none;
    color: ${c.textSecondary};
    font-size: 12px;
    cursor: pointer;
    &:hover {
      color: ${c.textLinkAlt};
      text-decoration: underline;
    }
  }
  span[aria-current] {
    color: ${c.textPrimary};
  }
`;

export interface Crumb {
  label: string;
  onClick?: () => void;
}

export function Breadcrumb({ items }: { items: Crumb[] }) {
  const { t } = useI18n();
  return (
    <Crumbs aria-label={t.steps.crumbs}>
      <ol>
        {items.map((it, i) => (
          <Fragment key={`${it.label}-${i}`}>
            {i > 0 && (
              <li aria-hidden style={{ display: 'flex' }}>
                <Icon name="chevronRight" size={14} />
              </li>
            )}
            <li>
              {it.onClick ? (
                <button type="button" onClick={it.onClick}>
                  {it.label}
                </button>
              ) : (
                <span aria-current="page">{it.label}</span>
              )}
            </li>
          </Fragment>
        ))}
      </ol>
    </Crumbs>
  );
}

/* ── 단계 표시 (결제 진행 표시줄 문법) ─────────────── */

const Steps = styled.ol`
  display: flex;
  align-items: center;
  min-width: 0;
  margin: 0;
  padding: 0;
  list-style: none;
`;

const StepLine = styled.li<{ $done: boolean }>`
  width: 40px;
  height: 2px;
  margin: 0 8px;
  border-radius: 1px;
  background: ${({ $done }) => ($done ? c.success : c.borderGray)};
  @media (max-width: ${theme.breakpoints.tablet}) {
    width: 16px;
    margin: 0 4px;
  }
`;

const StepBtn = styled.button<{ $state: 'done' | 'active' | 'todo'; $clickable: boolean }>`
  display: inline-flex;
  align-items: center;
  gap: 8px;
  padding: 4px 6px;
  background: none;
  border: none;
  border-radius: 6px;
  font-size: 14px;
  line-height: 20px;
  white-space: nowrap;
  color: ${({ $state }) => ($state === 'todo' ? c.textSecondary : c.textPrimary)};
  font-weight: ${({ $state }) => ($state === 'active' ? 700 : 400)};
  cursor: ${({ $clickable }) => ($clickable ? 'pointer' : 'default')};
  ${({ $clickable }) => ($clickable ? `&:hover { background: ${c.offset}; }` : '')}
  &:focus-visible {
    outline: 2px solid #888C8C;
    outline-offset: 2px;
  }
  /* 좁은 화면에서는 지금 단계 이름만 보이고 나머지는 번호만 남긴다 */
  @media (max-width: ${theme.breakpoints.tablet}) {
    padding: 4px 2px;
    gap: 6px;
    .step-name {
      display: ${({ $state }) => ($state === 'active' ? 'inline' : 'none')};
    }
  }
`;

const StepDot = styled.span<{ $state: 'done' | 'active' | 'todo' }>`
  flex: none;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  width: 24px;
  height: 24px;
  border-radius: 50%;
  font-size: 12px;
  font-weight: 700;
  font-variant-numeric: tabular-nums;
  ${({ $state }) =>
    $state === 'active'
      ? `background: ${c.navMain}; color: #FFFFFF;`
      : $state === 'done'
        ? `background: ${c.success}; color: #FFFFFF;`
        : `background: ${c.white}; color: ${c.textSecondary}; box-shadow: inset 0 0 0 1px ${c.buttonBorder};`}
`;

export function StepTracker({
  current,
  canGo,
  onGo,
}: {
  current: 1 | 2 | 3;
  canGo: (step: 1 | 2 | 3) => boolean;
  onGo: (step: 1 | 2 | 3) => void;
}) {
  const { t } = useI18n();
  return (
    <Steps aria-label={t.steps.label}>
      {t.steps.names.map((label, i) => {
        const n = (i + 1) as 1 | 2 | 3;
        const state = n === current ? 'active' : n < current ? 'done' : 'todo';
        const clickable = n !== current && canGo(n);
        return (
          <Fragment key={label}>
            {i > 0 && <StepLine aria-hidden $done={n <= current} />}
            <li>
              <StepBtn
                type="button"
                $state={state}
                $clickable={clickable}
                aria-label={label}
                aria-current={state === 'active' ? 'step' : undefined}
                disabled={!clickable && state !== 'active'}
                onClick={clickable ? () => onGo(n) : undefined}
              >
                <StepDot $state={state}>{state === 'done' ? <Icon name="check" size={14} strokeWidth={3} /> : n}</StepDot>
                <span className="step-name">{label}</span>
              </StepBtn>
            </li>
          </Fragment>
        );
      })}
    </Steps>
  );
}

/* ── 옵션 선택 버튼 (a-button-toggle) ─────────────── */

export const ToggleButton = styled.button<{ $selected: boolean }>`
  display: inline-flex;
  align-items: center;
  gap: 10px;
  min-width: 148px;
  padding: 8px 12px;
  background: ${c.white};
  border: 1px solid ${({ $selected }) => ($selected ? c.accent : c.borderGray)};
  border-radius: 8px;
  box-shadow: ${({ $selected }) => ($selected ? `inset 0 0 0 1px ${c.accent}` : 'none')};
  color: ${c.textPrimary};
  text-align: left;
  cursor: pointer;
  transition: border-color ${theme.transitions.fast};
  &:hover {
    border-color: ${({ $selected }) => ($selected ? c.accent : c.buttonBorder)};
  }
  &:focus-visible {
    outline: 2px solid #888C8C;
    outline-offset: 2px;
  }
  strong {
    display: block;
    font-size: 14px;
    line-height: 20px;
    font-weight: 700;
  }
  small {
    display: block;
    font-size: 12px;
    line-height: 16px;
    color: ${c.textSecondary};
  }
`;

/** 스타일 미리 보기 색 조각 (머리띠 색 + 선 색) */
export function Swatch({ head, line, serif }: { head: string; line: string; serif?: boolean }) {
  return (
    <span
      aria-hidden
      style={{
        flex: 'none',
        width: 28,
        height: 34,
        borderRadius: 3,
        background: '#FFFFFF',
        boxShadow: `0 0 0 1px ${c.borderGray}`,
        padding: 4,
        display: 'flex',
        flexDirection: 'column',
        gap: 3,
      }}
    >
      <span style={{ height: 5, background: head, borderRadius: 1 }} />
      <span style={{ height: 2, background: line, opacity: 0.6 }} />
      <span style={{ height: 2, background: line, opacity: 0.6, width: serif ? '60%' : '80%' }} />
      <span style={{ height: 2, background: line, opacity: 0.6, width: '70%' }} />
    </span>
  );
}

/** "스타일: 대기업" 같은 옵션 이름 줄 */
export function OptionLabel({ name, value }: { name: string; value: ReactNode }) {
  return (
    <div style={{ fontSize: 14, lineHeight: '20px', marginBottom: 4 }}>
      <span style={{ color: c.textSecondary }}>{name}: </span>
      <strong style={{ fontWeight: 700 }}>{value}</strong>
    </div>
  );
}

/* ── 알림 (a-alert) ─────────────────────────────── */

const ALERT_COLOR = { success: c.success, info: c.info, warning: c.warning, error: c.error } as const;
const ALERT_ICON = { success: 'success', info: 'info', warning: 'alert', error: 'alert' } as const;

const AlertBox = styled.div<{ $tone: keyof typeof ALERT_COLOR }>`
  display: flex;
  gap: 10px;
  padding: 10px 14px 10px 14px;
  border: 1px solid ${({ $tone }) => ALERT_COLOR[$tone]};
  border-radius: 8px;
  box-shadow: inset 4px 0 0 ${({ $tone }) => ALERT_COLOR[$tone]};
  background: ${c.white};
  font-size: 14px;
  line-height: 20px;
  color: ${c.textPrimary};
  > svg {
    flex: none;
    margin-top: 2px;
    color: ${({ $tone }) => ALERT_COLOR[$tone]};
  }
`;

export function Alert({ tone, title, children }: { tone: keyof typeof ALERT_COLOR; title?: string; children?: ReactNode }) {
  return (
    <AlertBox $tone={tone} role={tone === 'error' ? 'alert' : 'status'}>
      <Icon name={ALERT_ICON[tone]} size={16} />
      <div>
        {title && <div style={{ fontWeight: 700, color: ALERT_COLOR[tone] }}>{title}</div>}
        {children}
      </div>
    </AlertBox>
  );
}
