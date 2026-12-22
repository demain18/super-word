'use client';

import styled from '@emotion/styled';
import { theme } from '@/styles/theme';
import Icon from '@/components/ui/Icon';
import DocSheet from '@/components/doc/DocSheet';

const c = theme.colors;

export type StyleLook = 'base' | 'corporate' | 'startup' | 'government';

export interface StyleChoice {
  key: StyleLook;
  label: string;
  desc: string;
  selected: boolean;
  onSelect: () => void;
  /** 지금 문서를 이 스타일로 그린 결과 */
  sheet: { css: string; html: string };
}

/**
 * 스타일 4종 선택. 카드마다 지금 쓰는 문서를 그 스타일로 실제로 그려,
 * 윗부분(제목, 소제목, 첫 표)을 크게 잘라 보여 준다.
 */
export default function StylePicker({ choices }: { choices: StyleChoice[] }) {
  return (
    <Grid role="radiogroup">
      {choices.map((ch) => (
        <Card key={ch.key} type="button" role="radio" aria-checked={ch.selected} $on={ch.selected} onClick={ch.onSelect}>
          <Stage $look={ch.key}>
            <BackSheet aria-hidden />
            <Sheet className="sheet">
              <DocSheet styles={ch.sheet.css} html={ch.sheet.html} variant="thumb" />
            </Sheet>
            {ch.selected && (
              <Badge aria-hidden>
                <Icon name="check" size={14} strokeWidth={3} />
              </Badge>
            )}
          </Stage>
          <Text>
            <strong>{ch.label}</strong>
            <small>{ch.desc}</small>
          </Text>
        </Card>
      ))}
    </Grid>
  );
}

const Grid = styled.div`
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 12px;
  margin: 8px 0 12px;
`;

const Card = styled.button<{ $on: boolean }>`
  display: flex;
  flex-direction: column;
  padding: 0;
  background: ${c.white};
  border: 1px solid ${({ $on }) => ($on ? c.accent : c.borderGray)};
  border-radius: 10px;
  box-shadow: ${({ $on }) => ($on ? `inset 0 0 0 1px ${c.accent}` : 'none')};
  overflow: hidden;
  text-align: left;
  cursor: pointer;
  transition: border-color ${theme.transitions.fast}, box-shadow ${theme.transitions.fast};
  &:hover {
    border-color: ${({ $on }) => ($on ? c.accent : c.buttonBorder)};
  }
  &:focus-visible {
    outline: 2px solid #888c8c;
    outline-offset: 2px;
  }
`;

/** 스타일마다 바탕 색: 종이가 그 위에 놓인 장면처럼 보이게 */
const BACKDROP: Record<StyleLook, string> = {
  base: 'linear-gradient(160deg, #F4F2ED 0%, #E6E2D9 100%)',
  corporate: 'linear-gradient(160deg, #2B4A80 0%, #1A2F55 100%)',
  startup: 'linear-gradient(160deg, #EAF2FF 0%, #CFE0FF 100%)',
  government: 'linear-gradient(160deg, #E4E5E4 0%, #C9CBCA 100%)',
};

const Stage = styled.div<{ $look: StyleLook }>`
  position: relative;
  height: 160px;
  background: ${({ $look }) => BACKDROP[$look]};
  border-bottom: 1px solid ${c.borderGray};
  overflow: hidden;
  pointer-events: none;
`;

/* 문서 한 장: 살짝 기울여 바탕 위에 올려 둔다. 윗부분만 보이고 아래는 잘린다 */
const Sheet = styled.div`
  position: absolute;
  left: 13%;
  top: 22px;
  width: 74%;
  height: 210px;
  overflow: hidden;
  background: ${c.white};
  border-radius: 2px;
  transform: rotate(-3deg);
  transform-origin: 50% 100%;
  /* 처음부터 따로 그려 두어 마우스를 올려도 선 굵기가 바뀌지 않게 한다 */
  will-change: transform;
  box-shadow: 0 1px 2px rgba(15, 17, 17, 0.18), 0 8px 20px rgba(15, 17, 17, 0.18);
  transition: transform 160ms ease-out;
  button:hover & {
    transform: rotate(-1deg) translateY(-4px);
  }
  @media (prefers-reduced-motion: reduce) {
    transition: none;
  }
`;

/* 뒤에 한 장 더 겹쳐 종이 묶음처럼 */
const BackSheet = styled.div`
  position: absolute;
  left: 15%;
  top: 30px;
  width: 72%;
  height: 210px;
  background: #FAFAFA;
  border-radius: 2px;
  transform: rotate(4deg);
  box-shadow: 0 1px 2px rgba(15, 17, 17, 0.12), 0 4px 12px rgba(15, 17, 17, 0.1);
`;

const Badge = styled.span`
  position: absolute;
  top: 8px;
  right: 8px;
  width: 22px;
  height: 22px;
  border-radius: 50%;
  display: flex;
  align-items: center;
  justify-content: center;
  color: ${c.white};
  background: ${c.accent};
`;

const Text = styled.span`
  padding: 10px 12px 12px;
  strong {
    display: block;
    font-size: 15px;
    line-height: 22px;
    font-weight: 700;
    color: ${c.textPrimary};
  }
  small {
    display: block;
    margin-top: 2px;
    font-size: 12px;
    line-height: 17px;
    color: ${c.textSecondary};
  }
`;
