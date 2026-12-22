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
  /** 모양 변주. auto면 문서 모양(계약서, 거래 서류, 보고서)이 정한 기본을 쓴다 */
  look?: Partial<Look>;
}

/** 스타일마다 다르게 주는 배치. 폰트와 색만이 아니라 정렬, 선, 여백까지 바꾼다 */
export interface Look {
  /** 제목 정렬 */
  titleAlign: 'left' | 'center';
  /** 제목 아래 선: 없음, 가는 선, 두 줄, 굵은 막대 */
  titleRule: 'none' | 'line' | 'double' | 'bar';
  /** 절 제목 표시: 없음, 왼쪽 막대, 옅은 띠, 밑줄 */
  headingMark: 'none' | 'bar' | 'band' | 'underline';
  /** 표 머리: 회색 칠, 진한 색 칠(흰 글씨), 선만 */
  tableHead: 'fill' | 'dark' | 'line';
  /** 표 선: 모든 칸, 가로선만 */
  grid: 'full' | 'open';
  /** 여백: 촘촘, 보통, 넉넉 */
  density: 'compact' | 'normal' | 'airy';
  /** 정보표 라벨 정렬 */
  labelAlign: 'left' | 'center';
}

type Layout = 'contract' | 'trade' | 'report' | 'standard';

const LAYOUT_LOOK: Record<Layout, Look> = {
  contract: { titleAlign: 'center', titleRule: 'double', headingMark: 'none', tableHead: 'fill', grid: 'full', density: 'normal', labelAlign: 'center' },
  trade: { titleAlign: 'left', titleRule: 'bar', headingMark: 'none', tableHead: 'fill', grid: 'full', density: 'normal', labelAlign: 'left' },
  report: { titleAlign: 'left', titleRule: 'bar', headingMark: 'bar', tableHead: 'fill', grid: 'full', density: 'normal', labelAlign: 'center' },
  standard: { titleAlign: 'center', titleRule: 'none', headingMark: 'none', tableHead: 'fill', grid: 'full', density: 'normal', labelAlign: 'center' },
};

/** 문서 모양의 기본 배치 위에 스타일의 변주를 얹는다 */
export function lookOf(s: DocStyle, layout: Layout = 'standard'): Look {
  return { ...LAYOUT_LOOK[layout], ...(s.look ?? {}) };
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
    // 남색은 제목과 머리 칸 글씨에만, 선은 옅은 회청색
    titleColor: '1F2A44',
    headingColor: '1F2A44',
    accentColor: '1F2A44',
    borderColor: 'A9B2C0',
    headerBgColor: 'EDF0F4',
    // 대기업: 옅은 띠 절 제목, 촘촘한 칸, 왼쪽 정렬 라벨
    look: { headingMark: 'band', tableHead: 'fill', density: 'compact', labelAlign: 'left' },
  },
  'global-startup': {
    font: '맑은 고딕',
    titlePt: 20,
    headingPt: 12.5,
    bodyPt: 10,
    // 색은 거의 쓰지 않고 여백과 가는 가로선으로만 구분한다
    titleColor: '1A1A1A',
    headingColor: '2B2B2B',
    accentColor: '3D5A80',
    borderColor: 'D5D8DD',
    headerBgColor: 'F5F6F7',
    // 스타트업: 왼쪽 큰 제목, 가로선만 있는 표, 넉넉한 여백
    look: { titleAlign: 'left', titleRule: 'none', headingMark: 'underline', tableHead: 'line', grid: 'open', density: 'airy', labelAlign: 'left' },
  },
  government: {
    font: '바탕',
    titlePt: 18,
    headingPt: 12,
    bodyPt: 10.5,
    titleColor: '000000',
    headingColor: '000000',
    accentColor: '000000',
    borderColor: '333333',
    headerBgColor: 'F2F2F2',
    // 공공기관: 가운데 제목과 두 줄 밑줄, 장식 없는 절 제목, 가운데 라벨
    look: { titleAlign: 'center', titleRule: 'double', headingMark: 'none', tableHead: 'fill', grid: 'full', density: 'normal', labelAlign: 'center' },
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
