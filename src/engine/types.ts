import type { Locale } from './locale';
import type { Country } from './regions';
/**
 * SuperWord 문서 엔진 타입.
 *
 * 흐름: TemplateDef(입력 스키마 + 규칙 + 레이아웃) + Values(사용자 입력)
 *       → DocModel(블록 목록, 블록마다 고정 id) → HTML(브라우저) / DOCX(서버)
 *
 * 계산, 형식, 검증은 전부 코드가 한다. Gemini는 자유 문장을 Values로 뽑을 때만 쓴다.
 */

export type CategoryId = 'hr' | 'org' | 'ops' | 'biz' | 'trade' | 'report' | 'work';

export type FieldType =
  | 'text'
  | 'textarea'
  | 'date'
  | 'number'
  | 'money'
  | 'email'
  | 'phone'
  | 'bizno'
  | 'select'
  | 'items';

export interface SelectOption {
  value: string;
  label: string;
}

/** 반복 행(품목, 일정 등)의 열 정의 */
export interface ItemColumn {
  id: string;
  label: string;
  type: 'text' | 'number' | 'money' | 'date';
  required?: boolean;
  /** 표에서의 상대 폭(합이 100이 아니어도 비율로 계산) */
  width?: number;
  align?: 'left' | 'center' | 'right';
}

export interface FieldDef {
  id: string;
  label: string;
  type: FieldType;
  required?: boolean;
  /** 입력칸 안내 문구(예시) */
  placeholder?: string;
  hint?: string;
  options?: SelectOption[];
  default?: string;
  /** 입력 폼에서 묶어 보여줄 그룹 이름 */
  group?: string;
  /** items 전용: 열 정의 */
  columns?: ItemColumn[];
  /** items 전용: 비어 있을 때 미리보기에 보여줄 빈 행 수 */
  emptyRows?: number;
  /** 조건부 노출: 다른 값에 따라 보이거나 숨김 */
  showIf?: (values: Values) => boolean;
}

export type ItemRow = Record<string, string>;
export type FieldValue = string | ItemRow[];
export type Values = Record<string, FieldValue | undefined>;

/* ── 문서 모델(IR) ─────────────────────────────── */

/** 글자 조각. field가 있으면 입력값에서 온 것, placeholder면 아직 비어 있는 자리 표시 */
export interface Inline {
  text: string;
  bold?: boolean;
  field?: string;
  placeholder?: boolean;
  /** 비어 있는 자리를 손으로 쓸 때의 밑줄 길이(글자 수). 날짜는 'date'로 두고 '년 월 일'로 보여 준다 */
  blank?: number | 'date';
  /** 글자 크기를 법이 정한 고지문에만 쓴다(캘리포니아 12포인트 등). 없으면 스타일의 본문 크기 */
  pt?: number;
}

export type Align = 'left' | 'center' | 'right';

export type Block =
  /** sub: 제목 아래 작은 글. roles: 제목 옆에 붙는 결재란(compose.ts가 approval 블록을 합친다) */
  | { id: string; type: 'title'; text: string; /** 아직 비어 있는 제목 */ placeholder?: boolean; sub?: string; roles?: { id: string; names: string[] } }
  /** level 1: 장(가운데, 크게), 2: 절(기본), 3: 조항 제목(본문보다 조금 크게) */
  | { id: string; type: 'heading'; text: string; level?: 1 | 2 | 3 }
  /** note: 작은 회색 안내 문구(※ 등) */
  | { id: string; type: 'paragraph'; runs: Inline[]; align?: Align; note?: boolean }
  /** circled: ①②③ 항 번호(법령 문서 형식). start로 이어 붙일 수 있다 */
  | { id: string; type: 'list'; items: Inline[][]; ordered?: boolean; circled?: boolean; start?: number }
  | { id: string; type: 'kv'; rows: KvRow[]; cols: 1 | 2 }
  | {
      id: string;
      type: 'table';
      head: string[];
      widths?: number[];
      align?: Align[];
      rows: Inline[][][];
      foot?: KvRow[];
      /** 남는 자리만큼 빈 행을 깔아 A4 한 장을 채운다(fit.ts) */
      fill?: boolean;
      /** 다음 표와 간격 없이 붙여 한 틀로 보이게 한다 */
      join?: boolean;
      /** 앞에서부터 이 수만큼의 열은 같은 값이 이어지면 세로로 합친다 */
      merge?: number;
      /** 칸 글을 위에 붙인다(주소처럼 줄 수가 다른 칸) */
      top?: boolean;
      /** 표 오른쪽 위 작은 글. (단위: 원) 등 */
      cap?: string;
    }
  /** 자유 칸 그림: 조직도, 일정 막대표. 선과 바탕을 칸마다 정한다(diagram.ts) */
  | { id: string; type: 'grid'; cols: number[]; rows: GridRow[]; /** 표처럼 바깥 선을 굵게, 안쪽 선을 옅게 그린다(일정표) */ frame?: boolean; /** 한 달 치처럼 줄이 많은 표. 칸 위아래 여백을 줄인다 */ dense?: boolean }
  /** 여기서 새 쪽을 시작한다. 앞뒤 쪽은 저마다 남는 자리를 채운다 */
  | { id: string; type: 'break' }
  /** 표지. 혼자 한 쪽을 쓴다 */
  | { id: string; type: 'cover'; title: string; sub?: Inline[]; lines: KvRow[]; org: Inline[] }
  /** 목차. items를 비워 두면 문서의 장, 절 제목으로 채운다. 혼자 한 쪽을 쓴다 */
  | { id: string; type: 'toc'; items?: Array<{ text: string; range?: string }> }
  /** 묶음 표: 왼쪽에 세로로 합친 묶음 이름(인적 사항, 재직 사항)이 있는 정보표 */
  | { id: string; type: 'form'; groups: FormGroup[] }
  /** 거래 서류 머리: 왼쪽은 받는 곳과 문서 정보, 오른쪽은 도장이 찍히는 공급자 표 */
  /** from을 주면 오른쪽을 표 없이 글줄로 쓰고, 저장된 직인을 회사 이름 옆에 겹쳐 찍는다(일본 거래 서류) */
  | { id: string; type: 'masthead'; to: Inline[]; lines: Inline[][]; party: FormGroup; from?: Inline[][] }
  | { id: string; type: 'callout'; label: string; value: Inline[]; join?: boolean }
  | { id: string; type: 'approval'; roles: string[] }
  /** 회색 바탕 요약 상자(보고서 맨 앞 핵심 요약, 계약 요약 등) */
  | { id: string; type: 'summary'; label: string; items: Inline[][] }
  /** 숫자 칸 여러 개를 한 줄로(완료 건수, 평균 진척 등) */
  | { id: string; type: 'stats'; items: StatItem[] }
  | {
      id: string;
      type: 'signature';
      date?: Inline[];
      parties: SignatureParty[];
      /** 증명서처럼 회사 이름과 대표자를 가운데 크게 쓰고 도장을 겹쳐 찍는 모양 */
      /** plain: 저장된 직인을 넣지 않고 (인)만 쓴다 */
      issuer?: { name: Inline[]; rep: Inline[]; info?: Inline[]; plain?: boolean };
      /** 맨 아래 크게 쓰는 받는 곳(○○ 대표이사 귀하) */
      to?: Inline[];
      /** 날짜 위, 이름 위, 받는 곳 위 여백(mm). 남는 자리에 맞춰 fit.ts가 정한다 */
      gaps?: [number, number, number?];
      /** 언어별 서명 관행에 맞춰 짠 모양. compose.ts가 채운다 */
      drawn?: SignDrawn;
    };

/** groups: 당사자별 묶음 표, lines: 오른쪽 아래 이름 줄, grid: 서명 밑줄을 당사자별로 나란히(영문) */
/** plain: 선과 바탕이 없는 한국 계약서 서명란. cols는 당사자를 나란히, rows는 위아래로 */
export type SignDrawn = { groups: FormGroup[] } | { lines: FormCell[] } | { cols: number[]; rows: GridRow[]; plain?: SignForm };
export type SignForm = 'cols' | 'rows';

/** none: 선과 바탕 없음, head: 진한 이름 칸, box: 테두리 칸, bar: 색을 채운 막대 */
export interface GridCell {
  runs?: Inline[];
  span?: number;
  rows?: number;
  kind?: 'none' | 'head' | 'box' | 'bar';
  /** 선을 그을 변(t, r, b, l). head와 box는 비우면 네 변 모두 */
  edge?: string;
  align?: Align;
  /** 본문보다 작은 글씨 */
  small?: boolean;
  /** 저장된 직인이나 서명 그림을 찍는 자리 */
  seal?: boolean;
  /** 칸 이름. 표의 칸 이름처럼 벌려 쓴다. runs는 그 뒤에 붙는다 */
  name?: string;
  /** 도장 자리 글자. (인) */
  mark?: string;
}
export interface GridRow {
  cells: GridCell[];
  /** 행 높이(mm). 없으면 보통 행 */
  mm?: number;
}

/** 묶음 표의 한 줄. 칸이 하나면 끝까지 늘리고, 이름이 비면 값만 쓴다 */
export type FormRow = FormCell[];
export interface FormCell extends KvRow {
  /** 값 뒤에 (인)을 붙인다. true면 직인까지 찍고, 'text'면 글자만 쓴다 */
  seal?: boolean | 'text';
  /** 여러 문단짜리 본문. 있으면 value 대신 쓴다 */
  paras?: CellPara[];
  /** 최소 높이(mm). 글을 위에서부터 쓰고, 한 장에 자리가 남으면 늘어난다 */
  tall?: number;
  /** 줄 전체를 차지하는 소제목 띠 */
  bar?: boolean;
}
/** 칸 안의 문단. mark(1., -)가 있으면 내어쓴다 */
export interface CellPara {
  runs: Inline[];
  mark?: string;
}
export interface FormGroup {
  /** 줄바꿈(\n)으로 세로 배치를 정한다. 비우면 묶음 칸 없이 그린다 */
  label?: string;
  rows: FormRow[];
}

export interface KvRow {
  label: string;
  value: Inline[];
  /** 표 합계 줄에서 값이 놓일 열 번호. 없으면 마지막 열 */
  at?: number;
}

export interface SignatureParty {
  title: string;
  lines: KvRow[];
  /** 우리 회사 쪽. 회사 정보에 직인이 있으면 이 자리에 찍는다 */
  self?: boolean;
}

export interface StatItem {
  label: string;
  value: Inline[];
  /** 아래 작은 설명 */
  sub?: string;
  /** 강조(주황 글씨) */
  accent?: boolean;
}

/** 문서 모양. contract: 조항형 계약서, trade: 견적서 같은 거래 서류, report: 보고서, form: 칸을 채우는 한 장짜리 서식, standard: 그 밖 */
export type DocLayout = 'contract' | 'trade' | 'report' | 'form' | 'standard';

/** 회사 로고와 직인(data URL) */
export interface DocBrand {
  logo?: string;
  seal?: string;
  /** 머리말에 적을 회사 이름 */
  company?: string;
}

export interface DocModel {
  templateId: string;
  title: string;
  /** 표기 언어. 없으면 ko */
  locale?: Locale;
  /** 문서 모양(없으면 standard) */
  layout?: DocLayout;
  brand?: DocBrand;
  blocks: Block[];
}

/* ── 검증 ─────────────────────────────────────── */

/** empty: 아직 비어 있는 주요 칸. 빈 양식으로도 받을 수 있어야 하므로 막지 않는다 */
export type IssueLevel = 'error' | 'warning' | 'info' | 'empty';

export interface Issue {
  level: IssueLevel;
  message: string;
  field?: string;
}

/* ── 템플릿 ───────────────────────────────────── */

export interface BuildCtx {
  values: Values;
  /** 필드 값을 Inline으로. 비어 있으면 [라벨] 자리 표시 */
  v(id: string, fallback?: string): Inline;
  /** 필드 값 문자열(비어 있으면 '') */
  s(id: string): string;
  has(id: string): boolean;
  items(id: string): ItemRow[];
  /** 문장 안의 {{필드}}를 Inline 목록으로 바꾼다 */
  t(text: string): Inline[];
  field(id: string): FieldDef | undefined;
  /** 문서 언어 */
  locale: Locale;
  /** 상단 바에서 고른 미국 주 코드(그 밖엔 '') */
  region: string;
}

export interface TemplateDef {
  id: string;
  name: string;
  category: CategoryId;
  /** 카탈로그 카드 한 줄 설명 */
  summary: string;
  /** 문서 상세의 "이 문서 정보" 목록 */
  about: string[];
  /** 소개 페이지의 '문서 구성'. 절 제목이나 묶음 이름이 없는 양식만 적는다(있으면 문서에서 뽑는다) */
  parts?: string[];
  /** 검증 수준. high면 관할과 법적 요건 검토가 필요한 문서 */
  risk: 'low' | 'high';
  /** 문서 언어. 없으면 ko */
  locale?: Locale;
  /** 관할 국가. 없으면 KR */
  country?: Country;
  /** 화면 언어별 이름과 설명. 없는 언어는 기본(name, summary, about)을 쓴다 */
  text?: Partial<Record<Locale, { name?: string; summary?: string; about?: string[] }>>;
  fields: FieldDef[];
  /**
   * 카탈로그에서 내린 양식. 이미 만든 문서는 계속 열리고 받을 수 있지만 새로 고를 수는 없다.
   * 지우지 않고 내리는 이유와 기준은 docs/TEMPLATES.md
   */
  retired?: boolean;
  /** 문서 모양. 없으면 서명 당사자 수와 분야로 정한다 */
  layout?: DocLayout;
  /** 회사 정보를 넣을 칸. 없으면 흔한 칸 이름(employer, sup..., company)으로 찾는다 */
  company?: Partial<Record<'name' | 'ceo' | 'bizNo' | 'addr' | 'tel' | 'email', string>>;
  build(ctx: BuildCtx): Block[];
  /** 문서별 추가 검증(필수값, 형식 검증은 엔진이 공통으로 한다) */
  validate?(values: Values): Issue[];
}
