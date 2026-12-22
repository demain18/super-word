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
          <Stage>
            <Crop className="crop">
              <DocSheet styles={ch.sheet.css} html={ch.sheet.html} variant="thumb" />
            </Crop>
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

const Stage = styled.div`
  position: relative;
  height: 168px;
  background: ${c.white};
  border-bottom: 1px solid ${c.borderGray};
  overflow: hidden;
  pointer-events: none;
`;

/* A4 좌우 여백을 잘라 본문이 카드 폭을 채우게 한다 */
const Crop = styled.div`
  width: 116%;
  margin-left: -8%;
  margin-top: -5%;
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
