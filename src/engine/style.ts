import type { CustomStyleSpec, StyleType } from '@/types';

export type StyleArg = StyleType | CustomStyleSpec | null | undefined;

/** 렌더러 공통 스타일. 크기는 pt, 색은 # 없는 6자리 hex */
export interface DocStyle {
  font: string;
  titlePt: number;
  headingPt: number;
  bodyPt: number;
  titleColor: string;
  headingColor: string;
  accentColor: string;
  borderColor: string;
  headerBgColor: string;
}

const PRESETS: Record<StyleType | 'default', DocStyle> = {
  default: {
    font: '맑은 고딕',
    titlePt: 18,
    headingPt: 12,
    bodyPt: 10,
    titleColor: '000000',
    headingColor: '222222',
    accentColor: '4472C4',
    borderColor: '7F7F7F',
    headerBgColor: 'EDEDED',
  },
  corporate: {
    font: '맑은 고딕',
    titlePt: 18,
    headingPt: 12,
    bodyPt: 10,
    titleColor: '1F3864',
    headingColor: '1F3864',
    accentColor: '1F3864',
    borderColor: '1F3864',
    headerBgColor: 'D6DCE4',
  },
  'global-startup': {
    font: '맑은 고딕',
    titlePt: 20,
    headingPt: 13,
    bodyPt: 10,
    titleColor: '2D2D2D',
    headingColor: '0066FF',
    accentColor: '0066FF',
    borderColor: 'C8CDD6',
    headerBgColor: 'F0F4FF',
  },
  government: {
    font: '바탕',
    titlePt: 18,
    headingPt: 12,
    bodyPt: 10.5,
    titleColor: '000000',
    headingColor: '000000',
    accentColor: '000000',
    borderColor: '000000',
    headerBgColor: 'F2F2F2',
  },
};

const hex = (c: string) => c.replace('#', '').toUpperCase().padStart(6, '0').slice(0, 6);

export function resolveStyle(arg: StyleArg): DocStyle {
  if (!arg) return PRESETS.default;
  if (typeof arg === 'string') return PRESETS[arg] ?? PRESETS.default;
  return {
    font: arg.font || PRESETS.default.font,
    titlePt: arg.titlePt || PRESETS.default.titlePt,
    headingPt: arg.headingPt || PRESETS.default.headingPt,
    bodyPt: arg.bodyPt || PRESETS.default.bodyPt,
    titleColor: hex(arg.titleColor),
    headingColor: hex(arg.headingColor),
    accentColor: hex(arg.accentColor),
    borderColor: hex(arg.borderColor),
    headerBgColor: hex(arg.headerBgColor),
  };
}
