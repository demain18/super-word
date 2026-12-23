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
  /** 표의 선, 바탕, 칸 이름 모양. 없으면 위 색에서 만든다 */
  skin?: Partial<Skin>;
  /** 새 배치(한국 양식)에서만 덮어쓰는 값 */
  fx?: Partial<Omit<DocStyle, 'fx'>>;
}

/** 칸 이름이나 표 머리 한 종류의 모양. fill이 없으면 바탕을 칠하지 않는다 */
export interface Tone {
  bold: boolean;
  color: string;
  fill: string | null;
}
/** 선. sz는 1/8pt */
export interface Line {
  color: string;
  sz: number;
}
/** 스타일의 성격을 정하는 표 모양. 두 렌더러가 같은 값을 쓴다 */
export interface Skin {
  /** 칸 이름 */
  label: Tone;
  /** 왼쪽 묶음 칸 */
  group: Tone;
  /** 표 머리 */
  head: Tone;
  /** 표 머리 정렬: 가운데, 또는 그 열의 정렬을 따름 */
  headAlign: 'center' | 'col';
  /** 표 머리 아래 선. 없으면 안쪽 선과 같다 */
  headRule?: Line;
  /** 금액 줄(callout)의 이름 칸 */
  total: Tone;
  /** 일정표 막대 */
  bar: string;
  outer: Line;
  inner: Line;
  /** 칸 이름 벌려 쓰기: 네 글자 폭에 맞춤, 두 글자만, 안 함 */
  fit: 'spread' | 'pair' | 'none';
}

export function skinOf(s: DocStyle): Skin {
  const line = s.look?.tableHead === 'line';
  const tone: Tone = { bold: true, color: '222222', fill: line ? null : s.headerBgColor };
  return {
    label: tone,
    group: tone,
    head: tone,
    headAlign: 'center',
    total: tone,
    bar: isDark(s.headingColor) ? '9AA3AF' : s.headingColor,
    outer: { color: isDark(s.titleColor) ? '444444' : s.titleColor, sz: 10 },
    inner: { color: innerLine(s.borderColor), sz: 4 },
    fit: 'pair',
    ...(s.skin ?? {}),
  };
}

/** 거의 검은 색인지 */
export function isDark(hex: string): boolean {
  const n = parseInt(hex.replace('#', ''), 16);
  return !Number.isFinite(n) || 0.2126 * ((n >> 16) & 255) + 0.7152 * ((n >> 8) & 255) + 0.0722 * (n & 255) < 60;
}

/** 표 안쪽 선: 테두리 색을 옅게 한다 */
export function innerLine(hex: string): string {
  const n = parseInt(hex.replace('#', ''), 16);
  if (!Number.isFinite(n)) return 'BFBFBF';
  const mix = (c: number) => Math.round(c + (255 - c) * 0.42);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255].map((c) => mix(c).toString(16).padStart(2, '0')).join('').toUpperCase();
}

/** 스타일마다 다르게 주는 배치. 폰트와 색만이 아니라 정렬, 선, 여백까지 바꾼다 */
export interface Look {
  /** 제목 정렬 */
  titleAlign: 'left' | 'center';
  /** 제목 선: 없음, 아래 가는 선, 아래 두 줄, 아래 굵은 막대, 위는 굵고 아래는 가는 두 선 */
  titleRule: 'none' | 'line' | 'double' | 'bar' | 'frame';
  /** 절 제목 표시: 없음, 왼쪽 막대, 옅은 띠, 밑줄 */
  headingMark: 'none' | 'bar' | 'band' | 'underline';
  /** 표 머리: 회색 칠, 진한 색 칠(흰 글씨), 선만 */
  tableHead: 'fill' | 'dark' | 'line';
  /** 표 선: 모든 칸, 가로선만, 양옆만 트임 */
  grid: 'full' | 'open' | 'sides';
  /** 여백: 촘촘, 보통, 넉넉 */
  density: 'compact' | 'normal' | 'airy';
  /** 정보표 라벨 정렬 */
  labelAlign: 'left' | 'center';
}

type Layout = 'contract' | 'trade' | 'report' | 'form' | 'standard';

const LAYOUT_LOOK: Record<Layout, Look> = {
  contract: { titleAlign: 'center', titleRule: 'double', headingMark: 'none', tableHead: 'fill', grid: 'full', density: 'normal', labelAlign: 'center' },
  trade: { titleAlign: 'left', titleRule: 'bar', headingMark: 'none', tableHead: 'fill', grid: 'full', density: 'normal', labelAlign: 'left' },
  report: { titleAlign: 'left', titleRule: 'bar', headingMark: 'bar', tableHead: 'fill', grid: 'full', density: 'normal', labelAlign: 'center' },
  form: { titleAlign: 'center', titleRule: 'none', headingMark: 'none', tableHead: 'fill', grid: 'full', density: 'normal', labelAlign: 'center' },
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
    // 클래식: 색 없이, 가늘고 또렷한 선과 벌려 쓴 칸 이름. 굵은 글씨는 제목과 합계에만
    fx: {
      headerBgColor: 'F7F7F7',
      skin: {
        label: { bold: false, color: '111111', fill: 'F7F7F7' },
        group: { bold: false, color: '111111', fill: 'F7F7F7' },
        head: { bold: false, color: '111111', fill: 'F7F7F7' },
        total: { bold: false, color: '111111', fill: 'F7F7F7' },
        bar: '9B9B9B',
        outer: { color: '333333', sz: 8 },
        inner: { color: '8A8A8A', sz: 4 },
        fit: 'spread',
      },
    },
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
    // 새 배치: 남색 표 머리에 흰 글씨, 제목 위아래 남색 선
    fx: {
      titleColor: '1F3864',
      headingColor: '1F3864',
      headerBgColor: 'EAEEF5',
      look: { titleAlign: 'center', titleRule: 'frame', headingMark: 'bar', tableHead: 'fill', density: 'compact', labelAlign: 'center' },
      skin: {
        label: { bold: true, color: '1F3864', fill: 'EAEEF5' },
        group: { bold: true, color: '1F3864', fill: 'D5DDEA' },
        head: { bold: true, color: 'FFFFFF', fill: '1F3864' },
        total: { bold: true, color: 'FFFFFF', fill: '1F3864' },
        bar: '6C86B3',
        outer: { color: '1F3864', sz: 10 },
        inner: { color: 'A9B5C9', sz: 4 },
        fit: 'none',
      },
    },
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
    // 새 배치: 바탕과 굵은 선 없이, 회색 칸 이름과 표 머리 아래 한 줄로만 구분
    fx: {
      headingPt: 13,
      headerBgColor: 'F5F6F7',
      look: { titleAlign: 'left', titleRule: 'none', headingMark: 'none', tableHead: 'line', grid: 'open', density: 'airy', labelAlign: 'left' },
      skin: {
        label: { bold: false, color: '737A85', fill: null },
        group: { bold: true, color: '1A1A1A', fill: null },
        head: { bold: false, color: '737A85', fill: null },
        headAlign: 'col',
        headRule: { color: '1A1A1A', sz: 8 },
        total: { bold: false, color: '737A85', fill: null },
        bar: '3D5A80',
        outer: { color: 'B4B9C1', sz: 4 },
        inner: { color: 'E1E4E8', sz: 4 },
        fit: 'none',
      },
    },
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
    // 새 배치: 양옆이 트이고 위아래만 굵은 표
    fx: {
      headerBgColor: 'EFEFEF',
      look: { titleAlign: 'center', titleRule: 'double', headingMark: 'none', tableHead: 'fill', grid: 'sides', density: 'normal', labelAlign: 'center' },
      skin: { bar: '8C8C8C', outer: { color: '111111', sz: 14 }, inner: { color: '7D7D7D', sz: 4 } },
    },
  },
};

const hex = (c: string) => c.replace('#', '').toUpperCase().padStart(6, '0').slice(0, 6);

/** 새 배치에서 쓰는 스타일 */
export const fxStyle = (s: DocStyle, on: boolean): DocStyle => (on && s.fx ? { ...s, ...s.fx } : s);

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
