import type { CustomStyleSpec, StyleType } from '@/types';
import type { DocLayout, SignForm } from './types';
import { fontFor, type LocalePack } from './locale';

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
  /** 기본 배치와 다른 부분만 */
  look?: Partial<Look>;
  /** 표의 선, 바탕, 칸 이름 모양. 없으면 위 색에서 만든다 */
  skin?: Partial<Skin>;
  /** 가운데 제목의 자간(em). 언어가 정한다 */
  titleGap?: number;
  /** 글자 크기 대비 줄 높이(표 안, 표 밖). 언어가 정한다 */
  line?: number;
  prose?: number;
  /** 제목과 조 이름의 글꼴. 없으면 본문과 같다 */
  headFont?: string;
  /** 기본 제목 크기에서 줄일 값(pt) */
  titleCut?: number;
  /** 표 밖 글을 양쪽에 맞춘다 */
  justify?: boolean;
  /** 안내 문구, (인), 쪽 번호를 회색이 아니라 검정으로 쓴다 */
  ink?: boolean;
  /** 항과 호 사이(mm). 없으면 1 */
  itemGap?: number;
  /** 문단 바로 아래 표가 올 때의 간격(mm). 없으면 문단 간격과 같다 */
  tableGap?: number;
  /** 선 없는 서명란의 배치와 밑줄. 없으면 묶음 표로 그린다 */
  sign?: { form: SignForm; rule?: 'head' | 'foot' };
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
  /** 제목 선: 없음, 아래 두 줄, 위는 굵고 아래는 가는 두 선, 네모 띠 */
  titleRule: 'none' | 'double' | 'frame' | 'box';
  /** 절 제목 표시: 없음, 왼쪽 막대 */
  headingMark: 'none' | 'bar';
  /** 표 머리: 칠하거나 선만 */
  tableHead: 'fill' | 'line';
  /** 표 선: 모든 칸, 가로선만, 양옆만 트임 */
  grid: 'full' | 'open' | 'sides';
  /** 여백: 촘촘, 보통, 넉넉 */
  density: 'compact' | 'normal' | 'airy';
  /** 정보표 라벨 정렬 */
  labelAlign: 'left' | 'center';
}

const BASE_LOOK: Look = { titleAlign: 'center', titleRule: 'none', headingMark: 'none', tableHead: 'fill', grid: 'full', density: 'normal', labelAlign: 'center' };

/** 기본 배치 위에 스타일의 변주를 얹는다 */
export const lookOf = (s: DocStyle): Look => ({ ...BASE_LOOK, ...(s.look ?? {}) });

/** 스타일 네 가지. 나라와 상관없이 같고, 조판만 언어에 맞게 바뀐다(docStyle) */
const PRESETS: Record<StyleType | 'default', DocStyle> = {
  // 클래식: 색 없이, 가늘고 또렷한 선과 벌려 쓴 칸 이름. 굵은 글씨는 제목과 합계에만
  default: {
    font: '맑은 고딕',
    titlePt: 18,
    headingPt: 12,
    bodyPt: 10,
    titleColor: '000000',
    headingColor: '222222',
    accentColor: '4472C4',
    borderColor: '7F7F7F',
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
  // 대기업: 남색 표 머리에 흰 글씨, 제목 위아래 남색 선, 촘촘한 칸
  corporate: {
    font: '맑은 고딕',
    titlePt: 18,
    headingPt: 12,
    bodyPt: 10,
    titleColor: '1F3864',
    headingColor: '1F3864',
    accentColor: '1F2A44',
    borderColor: 'A9B2C0',
    headerBgColor: 'EAEEF5',
    look: { titleRule: 'frame', headingMark: 'bar', density: 'compact' },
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
  // 스타트업: 왼쪽 큰 제목, 바탕과 굵은 선 없이 회색 칸 이름과 표 머리 아래 한 줄로만 구분
  'global-startup': {
    font: '맑은 고딕',
    titlePt: 20,
    headingPt: 13,
    bodyPt: 10,
    titleColor: '1A1A1A',
    headingColor: '2B2B2B',
    accentColor: '3D5A80',
    borderColor: 'D5D8DD',
    headerBgColor: 'F5F6F7',
    look: { titleAlign: 'left', tableHead: 'line', grid: 'open', density: 'airy', labelAlign: 'left' },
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
  // 공공기관: 바탕, 제목 아래 두 줄, 양옆이 트이고 위아래만 굵은 표
  government: {
    font: '바탕',
    titlePt: 18,
    headingPt: 12,
    bodyPt: 10.5,
    titleColor: '000000',
    headingColor: '000000',
    accentColor: '000000',
    borderColor: '333333',
    headerBgColor: 'EFEFEF',
    look: { titleRule: 'double', grid: 'sides' },
    skin: { bar: '8C8C8C', outer: { color: '111111', sz: 14 }, inner: { color: '7D7D7D', sz: 4 } },
  },
};

/**
 * 한국 문서에서만 바꾸는 부분. 국내에서 흔히 쓰는 계약서와 관공서 서식의 모양을 따른다.
 * contract는 조항형 계약서에만 더한다
 */
const BLACK = { color: '000000', sz: 4 };
const GREY: Tone = { bold: false, color: '000000', fill: 'F2F2F2' };
const DEEP: Tone = { bold: true, color: '000000', fill: 'D9D9D9' };
const KO: Record<StyleType | 'default', { all: Partial<DocStyle>; contract: Partial<DocStyle> }> = {
  // 얇은 검은 선에 칸 이름만 옅은 회색
  default: {
    all: {
      titleGap: 0.16,
      ink: true,
      headingColor: '000000',
      skin: {
        ...PRESETS.default.skin,
        label: GREY,
        group: GREY,
        head: GREY,
        total: GREY,
        outer: { color: '000000', sz: 8 },
        inner: BLACK,
      },
    },
    contract: { titleCut: 4, itemGap: 0, sign: { form: 'cols' } },
  },
  // 관공서 문서처럼 네모 띠에 넣은 제목, 진한 회색 칸 이름, 위아래로 적는 서명란. 클래식과 한눈에 갈려야 한다
  government: {
    all: {
      titleGap: 0.12,
      ink: true,
      headFont: '맑은 고딕',
      titleCut: 3,
      look: { ...PRESETS.government.look, titleRule: 'box' },
      skin: { ...PRESETS.government.skin, label: DEEP, group: DEEP, head: DEEP, total: DEEP, inner: BLACK },
    },
    contract: { titleCut: 6, itemGap: 0, sign: { form: 'rows' } },
  },
  corporate: { all: { titleGap: 0.06 }, contract: { titleCut: 4, itemGap: 0.4, sign: { form: 'cols', rule: 'head' } } },
  'global-startup': { all: {}, contract: { itemGap: 0.7, sign: { form: 'cols', rule: 'foot' } } },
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

/**
 * 문서 언어에 맞춘 스타일. 색, 선, 여백은 그대로 두고 조판(글꼴, 크기, 줄 높이, 표 머리 정렬)만 locale.ts의 값으로 바꾼다.
 * 사용자가 만든 스타일은 정한 크기를 지킨다.
 */
export function docStyle(arg: StyleArg, L: LocalePack, layout?: DocLayout): DocStyle {
  const s = resolveStyle(arg);
  const T = L.type;
  const serif = T.serifContract && layout === 'contract' && s === PRESETS.default;
  const out: DocStyle = { ...s, font: serif ? L.fonts.serif : fontFor(s.font, L), titleGap: L.titleGap, line: T.line, prose: T.prose };
  if (!arg || typeof arg === 'string') out.bodyPt = T.body(s.bodyPt, out.font === L.fonts.serif);
  if (L.id === 'ko') {
    const key = !arg ? 'default' : typeof arg === 'string' ? arg : null;
    const contract = layout === 'contract';
    Object.assign(out, { justify: true }, layout === 'form' ? {} : { tableGap: 4 }, contract ? { sign: { form: 'cols' } } : {});
    if (key && KO[key]) Object.assign(out, KO[key].all, contract ? KO[key].contract : {});
    // 계약서의 정보표는 선 굵기까지 고르게
    if (key === 'default' && contract) out.skin = { ...out.skin, outer: BLACK };
  }
  if (T.flush) {
    out.look = { ...s.look, labelAlign: 'left' };
    out.skin = { ...s.skin, headAlign: 'col' };
  }
  return out;
}
