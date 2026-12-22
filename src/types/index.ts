export type ReportType =
  | 'field-work'
  | 'business-trip'
  | 'meeting-minutes'
  | 'weekly-monthly'
  | 'performance'
  | 'quotation'
  | 'service-contract';

export type StyleType = 'corporate' | 'global-startup' | 'government';

export interface ReportTypeInfo {
  id: ReportType;
  label: string;
  description: string;
  /** components/ui/Icon 의 아이콘 이름 */
  icon: import('@/components/ui/Icon').IconName;
}

export interface StyleOption {
  id: StyleType;
  label: string;
  description: string;
}

export interface Message {
  role: 'user' | 'assistant';
  content: string;
}

export interface VersionEntry {
  version: number;
  reportId: string;
  previewHtml: string;
  label: string;
}

/** 자유 스타일(프롬프트 기반). AI가 만들고 프리뷰·워드 렌더러가 각자 단위로 변환한다.
 *  색상은 #RRGGBB, 크기는 pt 단위. */
export interface CustomStyleSpec {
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

/** 커스텀(프롬프트 기반) 양식의 AI 문서 구조. 단계 간에 들고 다닌다. */
export interface AiDocContent {
  title: string;
  info: string[][];
  sections: Array<{
    heading?: string;
    paragraphs?: string[];
    table?: { headers?: string[]; rows: string[][] };
  }>;
}

export interface AppState {
  currentStep: 1 | 2 | 3;
  selectedReport: ReportType | null;
  selectedStyle: StyleType | null;
  styleHistory: StyleType[];
  isLoading: boolean;
  loadingMessage: string;
  messages: Message[];
  sessionId: string;
  versions: VersionEntry[];
  currentVersionIndex: number;
  lockedVersionIndex: number | null;
  /** 커스텀 양식이면 그 AI 문서 구조, 프리셋 양식이면 null. */
  aiContent: AiDocContent | null;
  /** 자유 스타일(프롬프트)로 지정된 스타일 사양. 없으면 selectedStyle(프리셋) 사용. */
  styleSpec: CustomStyleSpec | null;
}

export const REPORT_TYPES: ReportTypeInfo[] = [
  {
    id: 'field-work',
    label: '외근 보고서',
    description: '외근 활동 내용과 결과를 정리하는 보고서',
    icon: 'building',
  },
  {
    id: 'business-trip',
    label: '출장 보고서',
    description: '출장 일정, 목적, 결과를 상세히 기록하는 보고서',
    icon: 'plane',
  },
  {
    id: 'meeting-minutes',
    label: '회의록',
    description: '회의 내용, 결정사항, 후속조치를 정리하는 문서',
    icon: 'clipboard',
  },
  {
    id: 'weekly-monthly',
    label: '주간/월간 업무보고서',
    description: '주간 또는 월간 업무 진행 현황을 보고하는 문서',
    icon: 'calendar',
  },
  {
    id: 'performance',
    label: '실적 보고서',
    description: '업무 성과와 실적을 수치와 함께 보고하는 문서',
    icon: 'trending',
  },
  {
    id: 'quotation',
    label: '견적서',
    description: '공급 품목, 수량, 단가, 금액을 정리한 견적 문서',
    icon: 'receipt',
  },
  {
    id: 'service-contract',
    label: '용역 계약서',
    description: '용역 제공 조건과 계약 사항을 정리한 계약 문서',
    icon: 'contract',
  },
];

export const STYLE_OPTIONS: StyleOption[] = [
  {
    id: 'corporate',
    label: '대기업 스타일',
    description: '전통적이고 격식 있는 대기업 보고서 양식',
  },
  {
    id: 'global-startup',
    label: '글로벌 스타트업 스타일',
    description: '트렌디하고 모던한 글로벌 기업 양식',
  },
  {
    id: 'government',
    label: '공무원/정부 스타일',
    description: '공문서 형식의 정부, 공공기관 양식',
  },
];
