/**
 * 미국 양식이 함께 쓰는 연방, 주 노동법 기준. 숫자가 바뀌면 여기만 고친다(출처와 확인일은 docs/TEMPLATES.md 8절).
 * 주는 상단 바에서 고를 수 있는 열 곳만 다룬다. 확인하지 못한 주는 넣지 않고, 양식은 일반 안내를 쓴다.
 */
import type { Block, Inline, Issue, TemplateDef, Values } from '../types';
import { parseNumber } from '../format';
import { OTHER_STATE, usState } from '../regions';
import { regionOf, usd } from './us';

export type Ctx = Parameters<TemplateDef['build']>[0];
export const trim = (s: unknown) => String(s ?? '').trim();
export const num = (s: unknown) => {
  const n = parseNumber(String(s ?? ''));
  return Number.isFinite(n) ? n : 0;
};
export const val = (ctx: Ctx, id: string, label?: string): Inline[] => [ctx.v(id, label)];

/** 고른 항목을 문장 중간에 쓸 때 첫 글자를 소문자로 */
export const low = (r: Inline): Inline => (r.placeholder ? r : { ...r, text: r.text.charAt(0).toLowerCase() + r.text.slice(1) });
/** 블록 안에서 이 필드들만 소문자로 시작하게 한다 */
export const lowIn = (blocks: Block[], ...fields: string[]): Block[] => {
  const fix = (runs: Inline[]) => runs.map((r) => (r.field && fields.includes(r.field) ? low(r) : r));
  return blocks.map((b) => (b.type === 'paragraph' ? { ...b, runs: fix(b.runs) } : b.type === 'list' ? { ...b, items: b.items.map(fix) } : b));
};

/** 연방 FLSA 화이트칼라 면제 기준 $684/주 */
export const EXEMPT_FEDERAL = 35568;
/** 주별 면제 급여 기준(연, 2027년 1월 1일). 지역이나 규모로 갈리는 주는 가장 낮은 값과 안내를 함께 둔다 */
const EXEMPT_STATE: Record<string, { year: number; more?: string }> = {
  CA: { year: 72384 },
  NY: { year: 62353.2, more: ' ($66,300 in New York City, Long Island and Westchester)' },
  WA: { year: 82976.4, more: ' ($92,196 for employers with 51 or more employees)' },
};

/** 면제직 급여가 기준보다 낮으면 알린다. 연 급여를 받는다 */
export function exemptIssue(region: string, year: number, field = 'pay'): Issue[] {
  if (!(year > 0)) return [];
  const st = EXEMPT_STATE[region];
  const min = Math.max(EXEMPT_FEDERAL, st?.year ?? 0);
  if (year >= min) return [];
  return [
    {
      level: 'warning',
      field,
      message: st
        ? `Exempt salaries in ${usState(region)?.name} start at ${usd(st.year)} per year${st.more ?? ''} from January 1, 2027. Below that, overtime usually applies`
        : 'Salary is below the federal exempt level of $684 per week ($35,568 per year), so overtime usually applies',
    },
  ];
}

/** 해고할 때 마지막 급여 기한 */
export const FINAL_PAY_FIRED: Record<string, string> = {
  CA: 'California: final wages, including unused vacation, are due immediately when you end the employment',
  MA: 'Massachusetts: final wages are due on the last day when you end the employment',
  TX: 'Texas: final wages are due within 6 calendar days after a discharge',
  IL: 'Illinois: final wages are due at separation if possible, and no later than the next regular payday',
  NY: 'New York: final wages are due by the next regular payday',
  NJ: 'New Jersey: final wages are due by the next regular payday',
  PA: 'Pennsylvania: final wages are due by the next regular payday',
  WA: 'Washington: final wages are due by the next regular payday',
};

/** 해고할 때 회사가 함께 줘야 하는 주 서류 */
export const SEPARATION_NOTICE: Record<string, string> = {
  CA: 'California: also give the notice of change in relationship and the EDD pamphlet DE 2320, no later than the last day',
  NY: 'New York: also give the written termination notice (form LS 46) within 5 business days, stating the last day of work and when benefits end',
  IL: 'Illinois: also give the unemployment insurance pamphlet (CLI111L)',
  MA: 'Massachusetts: also give the unemployment benefits brochure (form 0590-A)',
  NJ: 'New Jersey: also give form BC-10',
  GA: 'Georgia: also give the separation notice (form DOL-800)',
  PA: 'Pennsylvania: also give form UC-1609',
};

/** 민간 기업의 지원서에서 전과를 묻지 못하게 하는 주 */
export const BAN_BOX = ['CA', 'IL', 'MA', 'NJ', 'WA'];

/** 매사추세츠 지원서에 반드시 넣는 문구(G.L. c. 149, s. 19B) */
export const MA_POLYGRAPH = 'It is unlawful in Massachusetts to require or administer a lie detector test as a condition of employment or continued employment. An employer who violates this law shall be subject to criminal penalties and civil liability.';

/** 준거법 주를 정하지 않았으면 오류 */
export function stateIssue(v: Values): Issue[] {
  const region = regionOf(v);
  if (usState(region) || trim(v.otherState)) return [];
  return [{ level: 'error', field: 'otherState', message: region === OTHER_STATE ? 'Enter the governing law state' : 'Choose a state at the top right or enter the governing law state' }];
}

/** 뒤 날짜가 앞 날짜보다 이르면 오류 */
export function orderIssue(v: Values, first: string, second: string, message: string): Issue[] {
  const [a, b] = [trim(v[first]), trim(v[second])];
  return a && b && b < a ? [{ level: 'error', field: second, message }] : [];
}
