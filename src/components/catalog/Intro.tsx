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
    grid-template-columns: 1fr;
  }
`;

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
`;

/* ── 오른쪽 장면 ──────────────────────────────
 * 한 장면(약 6.5초): 사용자 말풍선 → 입력 중 점 → AI 답 → 문서 칸에 값이 한 글자씩 써짐 → 워드 파일 칩.
 * 장면이 끝나면 다음 양식으로 페이지를 넘긴다. 움직임을 줄인 환경에서는 채워진 첫 장면만 보여 준다.
 */

const SCENE_MS = 6500;
const ease = 'cubic-bezier(0.2, 0, 0, 1)';

const pop = keyframes`
  from { opacity: 0; transform: translateY(6px) scale(0.94); }
  to { opacity: 1; transform: none; }
`;
const turnIn = keyframes`
  from { opacity: 0; transform: perspective(900px) translateX(40px) rotateY(-18deg); }
  to { opacity: 1; transform: none; }
`;
const dots = keyframes`
  0%, 80%, 100% { opacity: 0.25; }
  40% { opacity: 1; }
`;
const gone = keyframes`
  to { opacity: 0; height: 0; padding: 0; margin: 0; }
`;

const Stage = styled.div`
  position: relative;
  height: 340px;
  border-radius: 8px;
  background: #F3F5F5;
  overflow: hidden;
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
    transform-origin: left center;
    animation: ${turnIn} 520ms ${ease} both;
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
    animation: ${pop} 220ms ${ease} 4400ms both;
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
  @media (prefers-reduced-motion: reduce) {
    .sheet,
    .file {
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
    animation: ${pop} 200ms ${ease} 250ms both;
  }
  .typing {
    align-self: flex-start;
    display: inline-flex;
    gap: 4px;
    padding: 12px 14px;
    background: #fff;
    border: 1px solid ${c.borderGray};
    animation: ${pop} 160ms ${ease} 900ms both, ${gone} 1ms linear 1650ms forwards;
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
    animation: ${pop} 200ms ${ease} 1700ms both;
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

const TYPE_START = 1900;
const TYPE_SPAN = 2500;
/* 그림자 DOM 안에 넣는 글쇠 커서 */
const CARET_CSS = `.fv.typing::after{content:'';display:inline-block;width:1.5px;height:1em;margin-left:1px;vertical-align:-0.12em;background:#111;animation:sw-blink .5s steps(1) infinite}@keyframes sw-blink{50%{opacity:0}}`;

const Sheet = memo(function Sheet({ id }: { id: string }) {
  const parts = useMemo(() => {
    const tpl = getTemplate(id);
    return tpl ? renderHtmlParts(buildDoc(tpl, SAMPLE_VALUES[id] ?? {})) : null;
  }, [id]);
  const ref = useRef<HTMLDivElement>(null);

  // 채운 문서를 그린 뒤, 첫 화면에 보이는 입력값을 비우고 한 글자씩 다시 쳐 넣는다
  useLayoutEffect(() => {
    const box = ref.current;
    const shadow = box?.querySelector('div')?.shadowRoot;
    if (!box || !shadow || window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    const style = document.createElement('style');
    style.textContent = CARET_CSS;
    shadow.append(style);
    const bottom = box.getBoundingClientRect().bottom;
    const spans = [...shadow.querySelectorAll<HTMLElement>('.fv')].filter((el) => el.getBoundingClientRect().top < bottom);
    const jobs = spans.map((el) => ({ el, html: el.innerHTML, text: el.textContent ?? '' }));
    for (const j of jobs) j.el.textContent = '';
    const total = jobs.reduce((n, j) => n + j.text.length, 0) || 1;
    const step = Math.max(8, Math.min(45, TYPE_SPAN / total));
    let timer = 0;
    let k = 0;
    let pos = 0;
    const tick = () => {
      const j = jobs[k];
      if (!j) return;
      j.el.classList.add('typing');
      pos += 1;
      j.el.textContent = j.text.slice(0, pos);
      if (pos >= j.text.length) {
        j.el.classList.remove('typing');
        j.el.innerHTML = j.html;
        k += 1;
        pos = 0;
      }
      timer = window.setTimeout(tick, step);
    };
    timer = window.setTimeout(tick, TYPE_START);
    return () => {
      window.clearTimeout(timer);
      style.remove();
    };
  }, [parts]);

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
        <Button variant="primary" size="lg" onClick={onBrowse}>
          {it.browse}
        </Button>
      </Copy>
      {/* key가 바뀌면 장면 전체가 다시 그려지며 애니메이션이 처음부터 돈다 */}
      <Stage aria-hidden key={`${country}-${i}`}>
        <div className="sheet">
          <Sheet id={scene.id} />
        </div>
        <div className="file">
          <b>W</b>
          {scene.file}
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
