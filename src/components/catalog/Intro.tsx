'use client';

/**
 * 카탈로그 첫 화면 소개. 처음 온 사람이 무엇을 하는 서비스인지 알 수 있게
 * 왼쪽에 설명과 3단계, 오른쪽에 실제 양식 미리보기와 AI 대화 장면을 둔다.
 */
import { memo, useMemo } from 'react';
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

/* 오른쪽 장면: 회색 바탕 위 실제 문서 한 장, 그 위에 대화 말풍선과 워드 파일 칩 */
const Stage = styled.div`
  position: relative;
  height: 340px;
  border-radius: 8px;
  background: #F3F5F5;
  overflow: hidden;
  .sheet {
    position: absolute;
    top: 28px;
    right: 13%;
    width: 220px;
    aspect-ratio: 210 / 297;
    background: #fff;
    border-radius: 2px;
    box-shadow: 0 0 0 1px rgba(15, 17, 17, 0.08), 0 8px 24px rgba(15, 17, 17, 0.12);
    overflow: hidden;
    pointer-events: none;
  }
  .file {
    position: absolute;
    top: 16px;
    right: calc(13% - 20px);
    display: inline-flex;
    align-items: center;
    gap: 6px;
    padding: 5px 10px 5px 5px;
    background: #fff;
    border-radius: 8px;
    box-shadow: 0 0 0 1px rgba(15, 17, 17, 0.1), 0 4px 12px rgba(15, 17, 17, 0.12);
    font-size: 12px;
    font-weight: 700;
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
  }
  .ai {
    align-self: flex-start;
    background: #fff;
    color: ${c.textPrimary};
    border: 1px solid ${c.borderGray};
  }
  .ai {
    display: flex;
    gap: 6px;
    align-items: flex-start;
  }
  .ai svg {
    flex: none;
    margin-top: 3px;
    color: ${c.success};
  }
`;

const SHOWCASE: Record<Country, string> = { KR: 'employment-contract', US: 'us-offer-letter', JP: 'jp-invoice' };
const FILE: Record<Country, string> = { KR: '근로계약서.docx', US: 'Offer_Letter.docx', JP: '請求書.docx' };

const Sheet = memo(function Sheet({ id }: { id: string }) {
  const parts = useMemo(() => {
    const tpl = getTemplate(id);
    return tpl ? renderHtmlParts(buildDoc(tpl, SAMPLE_VALUES[id] ?? {})) : null;
  }, [id]);
  if (!parts) return null;
  return <DocSheet styles={parts.css} html={parts.html} variant="thumb" />;
});

export default function Intro({ country, count, onBrowse }: { country: Country; count: number; onBrowse: () => void }) {
  const { t } = useI18n();
  const it = t.intro;
  const icons = ['document', 'sparkle', 'download'] as const;
  return (
    <Box aria-label={it.label}>
      <Copy>
        <h1>{it.title}</h1>
        <p>{it.lead(count)}</p>
        <Steps>
          {it.steps.map((s, i) => (
            <li key={s.title}>
              <i aria-hidden>
                <Icon name={icons[i]} size={16} />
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
      <Stage aria-hidden>
        <div className="sheet">
          <Sheet id={SHOWCASE[country]} />
        </div>
        <div className="file">
          <b>W</b>
          {FILE[country]}
        </div>
        <Chat>
          <p className="me">{it.chat[country].me}</p>
          <p className="ai">
            <Icon name="success" size={14} />
            <span>{it.chat[country].ai}</span>
          </p>
        </Chat>
      </Stage>
    </Box>
  );
}
