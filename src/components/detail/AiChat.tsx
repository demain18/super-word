'use client';

/**
 * 대화식 작성. 말하면 폼 칸과 미리보기가 같이 바뀐다.
 * 양식에 없는 내용은 추가 섹션으로, 고정 문구는 수정 문구로 들어간다(엔진 custom.ts).
 */
import { useEffect, useRef, useState } from 'react';
import styled from '@emotion/styled';
import { keyframes } from '@emotion/react';
import { theme, focusStyle } from '@/styles/theme';
import { useI18n } from '@/i18n/I18nProvider';
import Icon from '@/components/ui/Icon';

const c = theme.colors;

export interface ChatMsg {
  role: 'user' | 'assistant';
  text: string;
  /** 이 답에서 바뀐 것(칸 이름 등) */
  changed?: string[];
  /** 되돌리기용: 답 직전 값 */
  canUndo?: boolean;
  undone?: boolean;
  error?: boolean;
  /** 문서에서 골라 보낸 부분 */
  quote?: string;
}

const Box = styled.div`
  border: 1px solid ${c.borderGray};
  border-radius: 8px;
  background: #fff;
  overflow: hidden;
`;

const Head = styled.div`
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
  padding: 10px 14px;
  border-bottom: 1px solid ${c.borderGray};
  background: ${c.backgroundLight};

  strong {
    display: inline-flex;
    align-items: center;
    gap: 6px;
    font-size: 14px;
  }
  button {
    border: 0;
    background: none;
    padding: 0;
    font: inherit;
    font-size: 12px;
    color: ${c.textLink};
    cursor: pointer;
  }
  button:hover {
    color: ${c.textLinkHover};
    text-decoration: underline;
  }
`;

const HeadRight = styled.div`
  display: inline-flex;
  align-items: center;
  gap: 12px;
`;

/* 남은 대화 횟수: 넉넉하면 회색, 3회 이하면 주황, 다 쓰면 이용권 링크 */
const Left = styled.span<{ $tone: 'ok' | 'low' | 'out' }>`
  font-size: 12px;
  line-height: 16px;
  color: ${(p) => (p.$tone === 'low' ? '#C45500' : c.textSecondary)};
  font-variant-numeric: tabular-nums;
  b {
    font-weight: 700;
    color: ${(p) => (p.$tone === 'low' ? '#C45500' : c.textPrimary)};
  }
  a {
    color: #B12704;
    font-weight: 700;
    text-decoration: none;
  }
  a:hover {
    text-decoration: underline;
  }
`;

const List = styled.div`
  max-height: 340px;
  min-height: 140px;
  overflow-y: auto;
  padding: 14px 16px;
  display: flex;
  flex-direction: column;
  gap: 12px;
  background: ${c.backgroundLight};
  @media (max-width: ${theme.breakpoints.tablet}) {
    min-height: 0;
    padding: 10px 12px;
    gap: 8px;
  }
`;

// 말풍선 꼬리 쪽에서 짧고 또렷하게 올라온다(튕김 없이 빠르게 감속)
const popIn = keyframes`
  0% { opacity: 0; transform: translateY(6px) scale(0.94); }
  100% { opacity: 1; transform: translateY(0) scale(1); }
`;

const USER_BG = '#232F3E';
const USER_EDGE = 'rgba(255, 255, 255, 0.22)';

const Bubble = styled.div<{ $me: boolean; $error?: boolean; $delayed?: boolean }>`
  position: relative;
  align-self: ${(p) => (p.$me ? 'flex-end' : 'flex-start')};
  max-width: 85%;
  padding: 9px 13px;
  border-radius: 12px;
  font-size: 13px;
  line-height: 20px;
  white-space: pre-wrap;
  word-break: keep-all;
  overflow-wrap: anywhere;
  background: ${(p) => (p.$me ? USER_BG : p.$error ? '#FFF4F2' : '#FFFFFF')};
  color: ${(p) => (p.$me ? '#FFFFFF' : c.textPrimary)};
  border: 1px solid ${(p) => (p.$me ? USER_EDGE : p.$error ? '#F5C2BA' : c.borderGray)};
  box-shadow: ${(p) => (p.$me ? 'none' : '0 1px 2px rgba(15, 17, 17, 0.08)')};
  transform-origin: ${(p) => (p.$me ? 'bottom right' : 'bottom left')};
  animation: ${popIn} 160ms cubic-bezier(0.2, 0, 0, 1) both;
  animation-delay: ${(p) => (p.$delayed ? '200ms' : '0ms')};

  /* 말풍선 꼬리: 테두리 삼각형 위에 채움 삼각형을 겹쳐 1px 외곽선을 잇는다 */
  &::before,
  &::after {
    content: '';
    position: absolute;
    width: 0;
    height: 0;
  }
  &::before {
    bottom: 7px;
    border-top: 4px solid transparent;
    border-bottom: 4px solid transparent;
    ${(p) => (p.$me ? `right: -9px; border-left: 8px solid ${USER_EDGE};` : `left: -9px; border-right: 8px solid ${p.$error ? '#F5C2BA' : c.borderGray};`)}
  }
  &::after {
    bottom: 8px;
    border-top: 3px solid transparent;
    border-bottom: 3px solid transparent;
    ${(p) => (p.$me ? `right: -6px; border-left: 8px solid ${USER_BG};` : `left: -6px; border-right: 8px solid ${p.$error ? '#FFF4F2' : '#FFFFFF'};`)}
  }

  @media (prefers-reduced-motion: reduce) {
    animation: none;
  }
`;

const Meta = styled.div`
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 4px 10px;
  margin-top: 6px;
  font-size: 12px;
  color: ${c.textSecondary};

  button {
    display: inline-flex;
    align-items: center;
    gap: 4px;
    border: 0;
    background: none;
    padding: 0;
    font: inherit;
    color: ${c.textLink};
    cursor: pointer;
  }
  button:hover {
    color: ${c.textLinkHover};
    text-decoration: underline;
  }
`;

const Chips = styled.div`
  display: flex;
  flex-wrap: wrap;
  gap: 6px;
  padding-left: 2px;
  animation: ${popIn} 160ms cubic-bezier(0.2, 0, 0, 1) 80ms both;
  transform-origin: top left;

  button {
    border: 1px solid ${c.borderGray};
    background: #fff;
    border-radius: 14px;
    padding: 4px 11px;
    font: inherit;
    font-size: 12px;
    color: ${c.textPrimary};
    cursor: pointer;
    transition: background-color 120ms ease, border-color 120ms ease;
  }
  button:hover:not(:disabled) {
    background: #F3F5F5;
    border-color: #A6ABAB;
  }
  @media (prefers-reduced-motion: reduce) {
    animation: none;
  }
`;

/* 문서에서 고른 부분: 입력창 바로 위에 붙는다 */
const Picked = styled.div`
  padding: 10px 12px 0;
  border-top: 1px solid ${c.borderGray};
  + form {
    border-top: 0;
  }
  .row {
    display: flex;
    align-items: flex-start;
    gap: 8px;
    padding: 7px 8px 7px 10px;
    border-left: 3px solid ${c.accent};
    background: #EDF7F9;
    font-size: 12px;
    line-height: 18px;
  }
  .txt {
    flex: 1;
    min-width: 0;
    display: -webkit-box;
    -webkit-line-clamp: 2;
    -webkit-box-orient: vertical;
    overflow: hidden;
    overflow-wrap: anywhere;
  }
  b {
    margin-right: 6px;
  }
  .row button {
    flex: none;
    border: 0;
    background: none;
    padding: 0;
    font: inherit;
    color: ${c.textLink};
    cursor: pointer;
  }
  .row button:hover {
    text-decoration: underline;
  }
`;

/* 문서에서 골라 고칠 수 있다는 안내. 고르면 그 자리에 고른 부분이 나온다 */
const PickTip = styled.p`
  display: flex;
  align-items: flex-start;
  gap: 6px;
  margin: 0;
  padding: 10px 12px 0;
  border-top: 1px solid ${c.borderGray};
  font-size: 12px;
  line-height: 18px;
  color: ${c.textPrimary};
  svg {
    flex: none;
    margin-top: 2px;
    color: ${c.accent};
  }
  + form {
    border-top: 0;
  }
`;

const Quote = styled.span`
  display: -webkit-box;
  -webkit-line-clamp: 2;
  -webkit-box-orient: vertical;
  overflow: hidden;
  margin-bottom: 4px;
  padding-left: 8px;
  border-left: 2px solid rgba(255, 255, 255, 0.45);
  font-size: 12px;
  line-height: 18px;
  color: rgba(255, 255, 255, 0.78);
`;

const Composer = styled.form`
  display: flex;
  align-items: flex-end;
  gap: 8px;
  padding: 10px 12px;
  border-top: 1px solid ${c.borderGray};

  textarea {
    flex: 1;
    min-height: 38px;
    max-height: 140px;
    /* 위아래 고정 줄에 가리지 않게 */
    scroll-margin: 170px 0 100px;
    resize: none;
    border: 1px solid #888C8C;
    border-radius: 8px;
    padding: 8px 10px;
    font: inherit;
    font-size: 13px;
    line-height: 19px;
    color: ${c.textPrimary};
  }
  textarea:focus {
    ${focusStyle}
  }
  button {
    flex: none;
    width: 38px;
    height: 38px;
    display: inline-flex;
    align-items: center;
    justify-content: center;
    border: 1px solid #FCD200;
    border-radius: 8px;
    background: #FFD814;
    color: #0F1111;
    cursor: pointer;
  }
  button:hover:not(:disabled) {
    background: #F7CA00;
  }
  button:disabled {
    opacity: 0.5;
    cursor: default;
  }
`;

const dotPulse = keyframes`
  0%, 75%, 100% { opacity: 0.25; }
  35% { opacity: 1; }
`;
// 점 세 개를 늘 그려 두고 투명도만 바꿔서 말풍선 폭이 흔들리지 않는다
const Typing = styled.span`
  margin-left: 3px;
  letter-spacing: 1px;
  span {
    display: inline-block;
    animation: ${dotPulse} 1.2s infinite both;
  }
  span:nth-of-type(2) {
    animation-delay: 0.18s;
  }
  span:nth-of-type(3) {
    animation-delay: 0.36s;
  }
`;

export default function AiChat({
  messages,
  busy,
  onSend,
  onUndo,
  onReset,
  examples,
  quota,
  picked,
  onClearPick,
}: {
  /** 문서에서 고른 글. 있으면 그 부분만 고친다 */
  picked?: string | null;
  onClearPick?: () => void;
  quota?: { freePerDay: number; freeLeft: number; bonusTotal: number; bonusLeft: number } | null;
  messages: ChatMsg[];
  busy: boolean;
  onSend: (text: string) => void;
  onUndo: () => void;
  onReset: () => void;
  examples: string[];
}) {
  const [text, setText] = useState('');
  const listRef = useRef<HTMLDivElement>(null);
  const areaRef = useRef<HTMLTextAreaElement>(null);

  useEffect(() => {
    const el = listRef.current;
    if (el) el.scrollTop = el.scrollHeight;
  }, [messages.length, busy]);

  // 문서에서 고르면 바로 이어서 말할 수 있게 입력창으로
  useEffect(() => {
    const el = areaRef.current;
    if (!picked || !el) return;
    el.focus({ preventScroll: true });
    el.scrollIntoView({ block: 'nearest', behavior: 'smooth' });
  }, [picked]);

  // 입력 줄 수에 맞춰 높이 조절
  useEffect(() => {
    const el = areaRef.current;
    if (!el) return;
    el.style.height = 'auto';
    el.style.height = `${Math.min(el.scrollHeight, 140)}px`;
  }, [text]);

  const send = (t = text) => {
    const v = t.trim();
    if (!v || busy) return;
    onSend(v);
    setText('');
  };

  const { t } = useI18n();
  const lastUndo = messages.reduce((acc, m, i) => (m.canUndo && !m.undone ? i : acc), -1);

  return (
    <Box>
      <Head>
        <strong>
          <Icon name="sparkle" size={14} />
          {t.chat.title}
        </strong>
        <HeadRight>
          {quota && (
            <Left
              $tone={quota.freeLeft + quota.bonusLeft === 0 ? 'out' : quota.freeLeft + quota.bonusLeft <= 3 ? 'low' : 'ok'}
              title={t.point.chatBreakdown(quota.freeLeft, quota.freePerDay, quota.bonusLeft)}
            >
              {quota.freeLeft + quota.bonusLeft === 0 ? (
                <a href="/point">{t.chat.quotaOut}</a>
              ) : (
                <>
                  {t.chat.quotaLeft} <b>{t.chat.quotaN(quota.freeLeft + quota.bonusLeft)}</b>
                </>
              )}
            </Left>
          )}
          {messages.length > 0 && (
            <button type="button" onClick={onReset} disabled={busy}>
              {t.chat.reset}
            </button>
          )}
        </HeadRight>
      </Head>
      <List ref={listRef} aria-live="polite">
        <Bubble $me={false}>
          {t.chat.greeting}
        </Bubble>
        {messages.length === 0 && (
          <Chips>
            {examples.map((e) => (
              <button key={e} type="button" onClick={() => send(e)} disabled={busy}>
                {e}
              </button>
            ))}
          </Chips>
        )}
        {messages.map((m, i) => (
          <Bubble key={i} $me={m.role === 'user'} $error={m.error}>
            {m.quote && <Quote>{m.quote}</Quote>}
            {m.text}
            {m.role === 'assistant' && (m.changed?.length || i === lastUndo || m.undone) ? (
              <Meta>
                {m.changed?.length ? <span>{t.chat.changed(m.changed.join(', '))}</span> : null}
                {m.undone ? (
                  <span>{t.chat.undone}</span>
                ) : i === lastUndo ? (
                  <button type="button" onClick={onUndo} disabled={busy}>
                    <Icon name="undo" size={12} />
                    {t.chat.undo}
                  </button>
                ) : null}
              </Meta>
            ) : null}
          </Bubble>
        ))}
        {busy && (
          <Bubble $me={false} $delayed>
            {t.chat.typing}
            <Typing aria-hidden>
              <span>.</span>
              <span>.</span>
              <span>.</span>
            </Typing>
          </Bubble>
        )}
      </List>
      {!picked && (
        <PickTip>
          <Icon name="pointer" size={14} />
          <span>{t.chat.pickTip}</span>
        </PickTip>
      )}
      {picked && (
        <Picked>
          <div className="row">
            <span className="txt">
              <b>{t.chat.picked}</b>
              {picked}
            </span>
            <button type="button" onClick={onClearPick}>
              {t.chat.pickClear}
            </button>
          </div>
          <Chips style={{ paddingTop: 8 }}>
            {t.chat.pickActions.map((a) => (
              <button key={a} type="button" onClick={() => send(a)} disabled={busy}>
                {a}
              </button>
            ))}
          </Chips>
        </Picked>
      )}
      <Composer
        onSubmit={(e) => {
          e.preventDefault();
          send();
        }}
      >
        <textarea
          ref={areaRef}
          rows={1}
          value={text}
          onChange={(e) => setText(e.target.value)}
          placeholder={picked ? t.chat.pickPlaceholder : t.chat.placeholder}
          aria-label={t.chat.inputLabel}
          onKeyDown={(e) => {
            if (e.key === 'Enter' && !e.shiftKey && !e.nativeEvent.isComposing) {
              e.preventDefault();
              send();
            }
          }}
        />
        <button type="submit" disabled={!text.trim() || busy} aria-label={t.common.send}>
          <Icon name="send" size={16} />
        </button>
      </Composer>
    </Box>
  );
}
