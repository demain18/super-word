import type { Values } from './types';
import { WORK_SAMPLES } from './templates/work';
import { US_SAMPLES } from './templates/us';
import { US2_SAMPLES } from './templates/us2';
import { JP_SAMPLES } from './templates/jp';
import { JP2_SAMPLES } from './templates/jp2';
import { REPORT_SAMPLES } from './templates/report';
import { BIZ_SAMPLES } from './templates/biz';
import { OPS_SAMPLES } from './templates/ops';
import { ORG_SAMPLES } from './templates/org';
import { TRADE_SAMPLES } from './templates/trade';
import { KR2_SAMPLES } from './templates/kr2';
import { KR3_SAMPLES } from './templates/kr3';
import { US3_SAMPLES } from './templates/us3';
import { JP3_SAMPLES } from './templates/jp3';
import { US4_SAMPLES } from './templates/us4';
import { US5_SAMPLES } from './templates/us5';
import { US6_SAMPLES } from './templates/us6';
import { US7_SAMPLES } from './templates/us7';
import { JP4_SAMPLES } from './templates/jp4';

/**
 * 카탈로그 썸네일과 "예시로 채우기"에 쓰는 예시 값. 실존 업체나 사람이 아닌 가상의 값이다.
 * 사업자번호는 체크섬만 맞춘 예시 번호.
 */
export const SAMPLE_VALUES: Record<string, Values> = {
  ...US_SAMPLES,
  ...US2_SAMPLES,
  ...JP_SAMPLES,
  ...JP2_SAMPLES,
  ...WORK_SAMPLES,
  ...REPORT_SAMPLES,
  ...BIZ_SAMPLES,
  ...OPS_SAMPLES,
  ...ORG_SAMPLES,
  ...TRADE_SAMPLES,
  ...KR2_SAMPLES,
  ...KR3_SAMPLES,
  ...US3_SAMPLES,
  ...JP3_SAMPLES,
  ...US4_SAMPLES,
  ...US5_SAMPLES,
  ...US6_SAMPLES,
  ...US7_SAMPLES,
  ...JP4_SAMPLES,
  'employment-contract': {
    employer: '새벽솔루션', employerCeo: '박서준', employerBizNo: '220-81-62517', employerAddr: '서울특별시 마포구 월드컵로 12, 5층',
    employee: '이도윤', employeeBirth: '1996-04-18', employeeAddr: '서울특별시 은평구 통일로 684',
    start: '2027-01-04', termType: 'indefinite', probation: '3', probationPay: '100',
    place: '서울특별시 마포구 본사', position: '제품개발팀 선임', duty: '웹 서비스 프론트엔드 개발과 운영',
    salary: '3300000', meal: '200000', otherName: '직책수당', other: '100000', signDate: '2026-12-28',
    clauseRemote: 'yes', remoteDays: '주 2일', clauseInvention: 'yes',
  },
  nda: {
    ndaType: 'mutual', purpose: '공동 서비스 개발 검토', scope: '서비스 기획서와 화면 설계\n고객 및 매출 자료\n소스코드와 API 문서',
    term: '2', survival: '3', penalty: '30000000',
    partyA: '새벽솔루션', partyACeo: '박서준', partyAAddr: '서울특별시 마포구 월드컵로 12',
    partyB: '한빛디자인', partyBCeo: '김하늘', partyBAddr: '서울특별시 성동구 성수이로 77', signDate: '2026-12-22',
  },
  'job-description': {
    jobTitle: '프론트엔드 개발자', dept: '제품개발팀', grade: '선임', reportsTo: '제품개발팀장', workType: '정규직',
    purpose: '고객이 매일 쓰는 웹 서비스의 화면을 빠르고 안정적으로 만들고 개선한다. 기획과 디자인 의도를 코드로 정확히 옮기고, 성능과 접근성 기준을 지켜 사용 경험을 끌어올린다.',
    duties: [
      { area: '기능 개발', task: '신규 화면과 기능 구현, 디자인 시스템 컴포넌트 개발', weight: '45', kpi: '분기 로드맵 달성률' },
      { area: '품질 관리', task: '코드 리뷰, 테스트 작성, 장애 대응', weight: '25', kpi: '배포 후 장애 건수' },
      { area: '성능 개선', task: '로딩 속도와 접근성 점검, 개선 과제 수행', weight: '20', kpi: 'LCP 2.5초 이내 유지' },
      { area: '협업', task: '기획, 디자인, 백엔드와 일정과 명세 조율', weight: '10', kpi: '동료 평가' },
    ],
    edu: '학사 이상 또는 동등한 실무 경력', career: '웹 프론트엔드 개발 3년 이상', certs: '없음',
    prefer: 'Next.js 기반 서비스 운영 경험\n디자인 시스템 구축 경험',
    skills: 'TypeScript, React, Next.js 실무 경험\n웹 표준과 접근성 지침(WCAG) 이해\n문제를 먼저 공유하고 근거를 들어 의견을 나누는 태도',
    travel: '없음', collab: '기획팀, 디자인팀, 백엔드팀',
    writer: '최유진', writeDate: '2026-12-22',
  },
  'work-rules': {
    company: '새벽솔루션', ceo: '박서준', employees: '24', effectiveDate: '2027-01-01', probation: '3', retireAge: '60', retirePlan: 'dc', hrDept: '경영지원팀',
  },
  'employee-handbook': {
    company: '새벽솔루션', ceo: '박서준',
    intro: '새벽솔루션은 작은 회사가 문서와 계약 업무에 쓰는 시간을 줄여 주는 소프트웨어를 만듭니다. 2021년 세 명으로 시작해 지금은 개발, 디자인, 영업 세 팀이 함께 일합니다.',
    mission: '작은 회사의 반복 업무를 덜어 본업에 집중하게 한다',
    values: [
      { name: '고객 먼저', desc: '판단이 갈리면 고객에게 더 나은 쪽을 고른다', behavior: '기능을 만들기 전에 실제 사용자 이야기를 듣는다' },
      { name: '기록과 공유', desc: '아는 것을 혼자 갖고 있지 않는다', behavior: '결정과 근거를 문서로 남기고 공용 채널에서 이야기한다' },
      { name: '빠른 실행', desc: '완벽한 계획보다 작은 실험을 먼저 한다', behavior: '2주 안에 결과를 볼 수 있는 단위로 나눠 진행한다' },
    ],
    benefits: [
      { cat: '건강', item: '종합 건강검진', detail: '연 1회, 배우자 포함' },
      { cat: '성장', item: '도서, 교육비', detail: '연 100만원 한도 실비 지원' },
      { cat: '생활', item: '점심 식대', detail: '월 20만원 식대 지급' },
      { cat: '휴식', item: '리프레시 휴가', detail: '근속 3년마다 유급 5일' },
    ],
    contacts: [
      { area: '급여, 휴가, 증명서', person: '경영지원팀 정하은', contact: 'people@saebyeok.example' },
      { area: '장비, 계정, 보안', person: 'IT 담당 오민재', contact: 'it@saebyeok.example' },
      { area: '고충, 신고', person: '경영지원팀장', contact: '내선 201' },
    ],
    issueDate: '2026-12-22',
  },
};
