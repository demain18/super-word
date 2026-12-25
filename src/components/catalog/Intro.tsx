'use client';

/**
 * 카탈로그 첫 화면 소개. 처음 온 사람이 무엇을 하는 서비스인지 알 수 있게
 * 왼쪽에 설명과 3단계, 오른쪽에 실제 양식 미리보기와 AI 대화 장면을 둔다.
 */
import { memo, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { keyframes } from '@emotion/react';
import styled from '@emotion/styled';
import { theme } from '@/styles/theme';
import Icon from '@/components/ui/Icon';
import Button from '@/components/common/Button';
import DocSheet from '@/components/doc/DocSheet';
import { getTemplate } from '@/engine/templates';
import { buildDoc } from '@/engine/build';
import { renderHtmlParts } from '@/engine/render-html';
import { SAMPLE_VALUES } from '@/engine/samples';
import type { Country } from '@/engine/regions';
import { useI18n } from '@/i18n/I18nProvider';

const c = theme.colors;

const Box = styled.section`
  display: grid;
  grid-template-columns: minmax(0, 1fr) minmax(0, 1fr);
  gap: 32px;
  align-items: center;
  margin-bottom: 28px;
  padding: 28px 32px;
  border: 1px solid ${c.borderGray};
  border-radius: 8px;
  background: ${c.white};
  @media (max-width: 1100px) {
    grid-template-columns: minmax(0, 1fr);
  }
  /* 휴대폰: 한 줄 소개와 세 단계 이름만 남겨 양식 목록이 바로 보이게 한다 */
  @media (max-width: ${theme.breakpoints.tablet}) {
    margin-bottom: 16px;
    padding: 14px 16px;
    .browse {
      display: none;
    }
  }
`;

const SCENE_MS = 9000;
const ease = 'cubic-bezier(0.2, 0, 0, 1)';


const Copy = styled.div`
  h1 {
    margin: 0;
    font-size: 28px;
    line-height: 36px;
    font-weight: 700;
    color: ${c.textPrimary};
    word-break: keep-all;
  }
  > p {
    margin: 8px 0 0;
    font-size: 15px;
    line-height: 24px;
    color: ${c.textSecondary};
    word-break: keep-all;
  }
  @media (max-width: ${theme.breakpoints.tablet}) {
    h1 {
      font-size: 20px;
      line-height: 28px;
    }
    > p {
      margin-top: 4px;
      font-size: 13px;
      line-height: 20px;
    }
  }
`;

const Steps = styled.ol`
  display: grid;
  gap: 14px;
  margin: 24px 0;
  padding: 0;
  list-style: none;
  li {
    display: grid;
    grid-template-columns: 32px minmax(0, 1fr);
    gap: 12px;
    align-items: start;
  }
  i {
    display: grid;
    place-items: center;
    width: 32px;
    height: 32px;
    border-radius: 50%;
    background: #F0F2F2;
    color: ${c.textPrimary};
  }
  strong {
    display: block;
    font-size: 15px;
    line-height: 22px;
  }
  span {
    display: block;
    font-size: 13px;
    line-height: 20px;
    color: ${c.textSecondary};
    word-break: keep-all;
  }
  @media (max-width: ${theme.breakpoints.tablet}) {
    grid-template-columns: repeat(3, minmax(0, 1fr));
    gap: 8px;
    margin: 12px 0 0;
    li {
      grid-template-columns: minmax(0, 1fr);
      gap: 4px;
      justify-items: center;
      text-align: center;
    }
    strong {
      font-size: 12px;
      line-height: 16px;
    }
    span {
      display: none;
    }
  }
`;

/* ── 오른쪽 장면 ──────────────────────────────
 * 한 장면(약 6.5초): 사용자 말풍선 → 입력 중 점 → AI 답 → 문서 칸에 값이 한 글자씩 써짐 → 워드 파일 칩.
 * 장면이 끝나면 다음 양식으로 페이지를 넘긴다. 움직임을 줄인 환경에서는 채워진 첫 장면만 보여 준다.
 */

const pop = keyframes`
  from { opacity: 0; transform: translateY(6px) scale(0.94); }
  to { opacity: 1; transform: none; }
`;
const dots = keyframes`
  0%, 80%, 100% { opacity: 0.25; }
  40% { opacity: 1; }
`;
const gone = keyframes`
  to { opacity: 0; height: 0; padding: 0; margin: 0; }
`;
/* 앞 장이 왼쪽으로 휙 넘어간다 */
const flickOut = keyframes`
  0% { transform: none; opacity: 1; }
  100% { transform: translate(-125%, -18px) rotate(-14deg); opacity: 0; }
`;
/* 뒤에 있던 새 장이 제자리로 올라온다 */
const riseIn = keyframes`
  from { transform: translate(10px, 10px) rotate(3deg) scale(0.97); }
  to { transform: none; }
`;
const fill = keyframes`
  from { transform: scaleX(0); }
  to { transform: scaleX(1); }
`;
const swap = keyframes`
  from { opacity: 0; transform: scale(0.4); }
  to { opacity: 1; transform: none; }
`;
const fadeOut = keyframes`
  to { opacity: 0; transform: scale(0.6); }
`;

const Stage = styled.div`
  @media (max-width: ${theme.breakpoints.tablet}) {
    display: none;
  }
  position: relative;
  height: 340px;
  border-radius: 8px;
  background:
    radial-gradient(circle, rgba(15, 17, 17, 0.07) 1px, transparent 1.2px) 0 0 / 16px 16px,
    linear-gradient(160deg, #F6F8F8 0%, #E9EDED 100%);
  overflow: hidden;
  /* 뒤에 깔린 종이 두 장: 지난 양식들이 쌓인 묶음 */
  .back {
    position: absolute;
    top: 40px;
    right: 8%;
    width: 300px;
    aspect-ratio: 210 / 297;
    background: #fff;
    border-radius: 2px;
    box-shadow: 0 0 0 1px rgba(15, 17, 17, 0.06), 0 4px 14px rgba(15, 17, 17, 0.08);
  }
  .back.b1 {
    transform: rotate(4deg) translate(14px, 6px);
  }
  .back.b2 {
    transform: rotate(-3deg) translate(-12px, 10px);
    background: #FBFBFB;
  }
  .progress {
    position: absolute;
    left: 7%;
    top: 18px;
    display: flex;
    gap: 4px;
  }
  .progress span {
    position: relative;
    width: 22px;
    height: 3px;
    border-radius: 2px;
    background: rgba(15, 17, 17, 0.12);
    overflow: hidden;
  }
  .progress span.done {
    background: rgba(15, 17, 17, 0.45);
  }
  .progress span.now::after {
    content: '';
    position: absolute;
    inset: 0;
    background: rgba(15, 17, 17, 0.45);
    transform-origin: left;
    animation: ${fill} ${SCENE_MS}ms linear both;
  }
  .sheet {
    position: absolute;
    top: 32px;
    right: 8%;
    width: 300px;
    aspect-ratio: 210 / 297;
    background: #fff;
    border-radius: 2px;
    box-shadow: 0 0 0 1px rgba(15, 17, 17, 0.08), 0 8px 24px rgba(15, 17, 17, 0.12);
    overflow: hidden;
    pointer-events: none;
    transform-origin: 50% 100%;
    animation: ${riseIn} 650ms ${ease} 120ms both;
  }
  .sheet.out {
    z-index: 2;
    box-shadow: 0 0 0 1px rgba(15, 17, 17, 0.08), 0 16px 32px rgba(15, 17, 17, 0.2);
    animation: ${flickOut} 620ms cubic-bezier(0.5, 0, 0.75, 0) both;
  }
  .file {
    position: absolute;
    top: 16px;
    right: calc(8% - 16px);
    display: inline-flex;
    align-items: center;
    gap: 6px;
    padding: 5px 10px 5px 5px;
    background: #fff;
    border-radius: 8px;
    box-shadow: 0 0 0 1px rgba(15, 17, 17, 0.1), 0 4px 12px rgba(15, 17, 17, 0.12);
    font-size: 12px;
    font-weight: 700;
    transform-origin: top right;
    animation: ${pop} 260ms ${ease} 6300ms both;
  }
  .file b {
    display: grid;
    place-items: center;
    width: 22px;
    height: 22px;
    border-radius: 4px;
    background: #185ABD;
    color: #fff;
    font-size: 12px;
  }
  .file .name {
    display: flex;
    flex-direction: column;
    gap: 3px;
  }
  /* 받는 중 막대가 차고, 다 차면 체크로 바뀐다 */
  .file .bar {
    height: 2px;
    border-radius: 1px;
    background: rgba(15, 17, 17, 0.1);
    overflow: hidden;
  }
  .file .bar::after {
    content: '';
    display: block;
    height: 100%;
    background: #185ABD;
    transform-origin: left;
    animation: ${fill} 900ms ${ease} 6500ms both;
  }
  .file .ok {
    display: grid;
    place-items: center;
    width: 18px;
    height: 18px;
    margin-left: 2px;
    border-radius: 50%;
    background: ${c.success};
    color: #fff;
    animation: ${swap} 240ms ${ease} 7450ms both;
  }
  .file .bar {
    animation: ${fadeOut} 1ms linear 7450ms forwards;
  }
  @media (prefers-reduced-motion: reduce) {
    .sheet,
    .sheet.out,
    .file,
    .file .ok,
    .file .bar,
    .file .bar::after,
    .progress span.now::after {
      animation: none;
    }
    }
`;

const Chat = styled.div`
  position: absolute;
  left: 7%;
  bottom: 28px;
  display: flex;
  flex-direction: column;
  gap: 8px;
  width: min(300px, 58%);
  p {
    margin: 0;
    padding: 9px 13px;
    border-radius: 12px;
    font-size: 13px;
    line-height: 19px;
    word-break: keep-all;
    box-shadow: 0 4px 12px rgba(15, 17, 17, 0.1);
  }
  .me {
    align-self: flex-end;
    background: #232F3E;
    color: #fff;
    transform-origin: bottom right;
    animation: ${pop} 260ms ${ease} 900ms both;
  }
  .typing {
    align-self: flex-start;
    display: inline-flex;
    gap: 4px;
    padding: 12px 14px;
    background: #fff;
    border: 1px solid ${c.borderGray};
    animation: ${pop} 200ms ${ease} 1600ms both, ${gone} 1ms linear 2550ms forwards;
  }
  .typing i {
    width: 6px;
    height: 6px;
    border-radius: 50%;
    background: ${c.textSecondary};
    animation: ${dots} 900ms ease-in-out infinite;
  }
  .typing i:nth-of-type(2) {
    animation-delay: 150ms;
  }
  .typing i:nth-of-type(3) {
    animation-delay: 300ms;
  }
  .ai {
    align-self: flex-start;
    display: flex;
    gap: 6px;
    align-items: flex-start;
    background: #fff;
    color: ${c.textPrimary};
    border: 1px solid ${c.borderGray};
    transform-origin: bottom left;
    animation: ${pop} 260ms ${ease} 2600ms both;
  }
  .ai svg {
    flex: none;
    margin-top: 3px;
    color: ${c.success};
  }
  @media (prefers-reduced-motion: reduce) {
    .me,
    .ai {
      animation: none;
    }
    .typing {
      display: none;
    }
  }
`;

/** 나라별로 돌아가며 보여 줄 양식과 받을 파일 이름 */
const SCENES: Record<Country, Array<{ id: string; file: string }>> = {
  KR: [
    { id: 'employment-contract', file: '근로계약서.docx' },
    { id: 'quotation', file: '견적서.docx' },
    { id: 'meeting-minutes', file: '회의록.docx' },
  ],
  US: [
    { id: 'us-offer-letter', file: 'Offer_Letter.docx' },
    { id: 'us-invoice', file: 'Invoice_1042.docx' },
    { id: 'us-meeting-minutes', file: 'Meeting_Minutes.docx' },
  ],
  JP: [
    { id: 'jp-invoice', file: '請求書.docx' },
    { id: 'jp-quotation', file: '御見積書.docx' },
    { id: 'jp-meeting-minutes', file: '議事録.docx' },
  ],
};

const FILL_START = 2900;
const FILL_SPAN = 2800;
/* 그림자 DOM 안: AI가 채운 값이 편집 화면의 칸 강조(노란 바탕)와 함께 스르륵 나타났다가, 강조만 천천히 빠진다 */
const FILL_CSS = `.fv{border-radius:2px}.fv.sw-pre{opacity:0;filter:blur(2px)}.fv.sw-in{opacity:1;filter:none;background:#FEF3C7;box-shadow:0 0 0 1px #F0B800;transition:opacity .5s ease-out,filter .5s ease-out,background-color .3s,box-shadow .3s}.fv.sw-done{transition:background-color 1s ease-in-out,box-shadow 1s ease-in-out}`;

const Sheet = memo(function Sheet({ id, still = false }: { id: string; still?: boolean }) {
  const parts = useMemo(() => {
    const tpl = getTemplate(id);
    return tpl ? renderHtmlParts(buildDoc(tpl, SAMPLE_VALUES[id] ?? {})) : null;
  }, [id]);
  const ref = useRef<HTMLDivElement>(null);

  // 채운 문서를 그린 뒤, 첫 화면에 보이는 입력값을 숨겼다가 한 칸씩 주황으로 띄운다
  useLayoutEffect(() => {
    const box = ref.current;
    const shadow = box?.querySelector('div')?.shadowRoot;
    if (still || !box || !shadow || window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    const style = document.createElement('style');
    style.textContent = FILL_CSS;
    shadow.append(style);
    const bottom = box.getBoundingClientRect().bottom;
    const spans = [...shadow.querySelectorAll<HTMLElement>('.fv')].filter((el) => el.getBoundingClientRect().top < bottom);
    for (const el of spans) el.classList.add('sw-pre');
    const step = Math.max(70, Math.min(260, FILL_SPAN / (spans.length || 1)));
    const timers: number[] = [];
    spans.forEach((el, k) => {
      const at = FILL_START + k * step;
      timers.push(window.setTimeout(() => el.classList.replace('sw-pre', 'sw-in'), at));
      // 나타나고 잠시 뒤 주황이 빠지며 원래 글자색으로
      timers.push(window.setTimeout(() => el.classList.replace('sw-in', 'sw-done'), at + 1300));
    });
    return () => {
      timers.forEach((t) => window.clearTimeout(t));
      style.remove();
    };
  }, [parts, still]);

  if (!parts) return null;
  return (
    <div ref={ref} className="doc">
      <DocSheet styles={parts.css} html={parts.html} variant="thumb" />
    </div>
  );
});

function useScene(count: number) {
  const [i, setI] = useState(0);
  useEffect(() => {
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    let timer = 0;
    const tick = () => {
      // 탭이 안 보일 때는 넘기지 않는다
      if (!document.hidden) setI((n) => (n + 1) % count);
      timer = window.setTimeout(tick, SCENE_MS);
    };
    timer = window.setTimeout(tick, SCENE_MS);
    return () => window.clearTimeout(timer);
  }, [count]);
  return i;
}

export default function Intro({ country, count, onBrowse }: { country: Country; count: number; onBrowse: () => void }) {
  const { t } = useI18n();
  const it = t.intro;
  const icons = ['document', 'sparkle', 'download'] as const;
  const scenes = SCENES[country];
  const i = useScene(scenes.length) % scenes.length;
  const scene = scenes[i];
  // 첫 장면이 아니면 앞 장면 문서가 위에서 넘어가며 사라진다
  const [turned, setTurned] = useState(false);
  const [seenI, setSeenI] = useState(i);
  if (seenI !== i) {
    setSeenI(i);
    setTurned(true);
  }
  const prev = turned ? scenes[(i + scenes.length - 1) % scenes.length] : null;
  const lines = it.chat[country][i];
  return (
    <Box aria-label={it.label}>
      <Copy>
        <h1>{it.title}</h1>
        <p>{it.lead(count)}</p>
        <Steps>
          {it.steps.map((s, k) => (
            <li key={s.title}>
              <i aria-hidden>
                <Icon name={icons[k]} size={16} />
              </i>
              <div>
                <strong>{s.title}</strong>
                <span>{s.body}</span>
              </div>
            </li>
          ))}
        </Steps>
        <div className="browse">
          <Button variant="primary" size="lg" onClick={onBrowse}>
            {it.browse}
          </Button>
        </div>
      </Copy>
      {/* key가 바뀌면 장면 전체가 다시 그려지며 애니메이션이 처음부터 돈다 */}
      <Stage aria-hidden key={`${country}-${i}`}>
        <div className="progress">
          {scenes.map((x, k) => (
            <span key={x.id} className={k < i ? 'done' : k === i ? 'now' : ''} />
          ))}
        </div>
        <div className="back b2" />
        <div className="back b1" />
        <div className="sheet">
          <Sheet id={scene.id} />
        </div>
        {prev && (
          <div className="sheet out">
            <Sheet id={prev.id} still />
          </div>
        )}
        <div className="file">
          <b>W</b>
          <span className="name">
            {scene.file}
            <span className="bar" />
          </span>
          <span className="ok">
            <Icon name="check" size={12} strokeWidth={3} />
          </span>
        </div>
        <Chat>
          <p className="me">{lines.me}</p>
          <p className="typing">
            <i />
            <i />
            <i />
          </p>
          <p className="ai">
            <Icon name="success" size={14} />
            <span>{lines.ai}</span>
          </p>
        </Chat>
      </Stage>
    </Box>
  );
}
