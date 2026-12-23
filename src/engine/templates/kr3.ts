/**
 * 한국 양식 3차(5종). 2026-12 유료 양식 사이트의 분야별 추천 순위에서 수요를 확인한 양식.
 * 구성은 추천 양식의 공통 항목을 참고했고, 문안과 모양은 직접 썼다(docs/TEMPLATES.md).
 */
import type { Block, FormCell, Inline, Issue, ItemRow, TemplateDef, Values } from '../types';
import { amountInWords, daysBetween, formatDateKo, formatNumber, formatWon, parseDate, parseNumber } from '../format';
import { addMonths } from './kr2';
import {
  F,
  VAT_OPTIONS,
  approval,
  articles,
  barRow,
  bodyCell,
  callout,
  col,
  form,
  formGroup,
  issuerSignature,
  itemsTable,
  lineAmount,
  note,
  numOf,
  numbered,
  para,
  section,
  signature,
  splitLines,
  table,
  title,
  totals,
  totalsFoot,
  val,
  type Pair,
} from './kit';

const trim = (s: unknown) => String(s ?? '').trim();
const rowsOf = (v: Values, id: string): ItemRow[] => (Array.isArray(v[id]) ? (v[id] as ItemRow[]) : []).filter((r) => Object.values(r).some((x) => trim(x)));
const auto = (text = '[자동 계산]'): Inline[] => [{ text, placeholder: true }];
/** 한글 금액. 없으면 자리 표시 */
const words = (n: number, field: string, label: string): Inline[] => (n > 0 ? [{ text: amountInWords(n), field }] : [{ text: `[${label}]`, field, placeholder: true }]);
/** 값이 있을 때만 넣는 줄 */
const when = <T,>(ok: boolean, ...rows: T[]): T[] => (ok ? rows : []);
/** 두 날짜의 기간(일, 시작일 포함). 날짜가 없으면 NaN */
const spanOf = (v: Values, a: string, b: string) => daysBetween(trim(v[a]), trim(v[b])) + 1;

/* ══════════════════════════════════════════════
 * 1. 임대차계약서
 * ══════════════════════════════════════════════ */

const balanceOf = (v: Values) => numOf(v, 'deposit') - numOf(v, 'downPay') - numOf(v, 'midPay');

/** 회사는 생년월일 대신 사업자등록번호를 적으므로 칸 이름을 값에 맞춘다 */
const idLabel = (raw: unknown) => (/^\d{3}-?\d{2}-?\d{5}$/.test(String(raw ?? '').trim()) ? '등록번호' : '생년월일');

export const leaseContract: TemplateDef = {
  id: 'lease-contract',
  name: '부동산 임대차계약서',
  category: 'trade',
  summary: '주택, 상가, 사무실 임대차계약서. 보증금과 월세 지급 일정, 관리비, 수선, 해지, 갱신, 특약까지 정리',
  about: [
    '주택과 상가 중 무엇을 고르느냐에 따라 연체 해지 기준과 갱신 조항이 바뀝니다',
    '계약금과 중도금을 적으면 잔금을 자동으로 계산해요',
    '잔금일 다음 날까지 새 담보를 잡지 않는다는 권리관계 조항 포함',
    '2026년 5월 시행된 상가 관리비 내역 제공 규정을 반영',
    '중개로 맺은 계약이면 공인중개사 서명란까지 붙습니다',
  ],
  risk: 'high',
  company: {},
  fields: [
    F.select('kind', '임대차 종류', [['house', '주택'], ['shop', '상가'], ['office', '사무실, 기타']], { group: '부동산' }),
    F.text('addr', '소재지', { required: true, group: '부동산', placeholder: '서울특별시 마포구 월드컵로 12, 3층 301호' }),
    F.text('part', '임대할 부분', { group: '부동산', placeholder: '3층 301호 전체' }),
    F.text('usage', '용도', { group: '부동산', placeholder: '주거용' }),
    F.text('structure', '건물 구조', { group: '부동산', placeholder: '철근콘크리트조' }),
    F.num('area', '전용면적(㎡)', { group: '부동산', placeholder: '59.8' }),

    F.money('deposit', '보증금', { required: true, group: '보증금과 월세' }),
    F.money('downPay', '계약금', { group: '보증금과 월세' }),
    F.money('midPay', '중도금', { group: '보증금과 월세', hint: '없으면 비워 두세요' }),
    F.date('midDate', '중도금 지급일', { group: '보증금과 월세', showIf: (v) => numOf(v, 'midPay') > 0 }),
    F.date('balanceDate', '잔금 지급일', { group: '보증금과 월세' }),
    F.money('rent', '월세(월 차임)', { group: '보증금과 월세', hint: '전세면 비워 두세요' }),
    F.text('rentDay', '월세 내는 날', { group: '보증금과 월세', default: '매월 25일', showIf: (v) => numOf(v, 'rent') > 0 }),
    F.select('rentWhen', '월세 지급 방식', [['pre', '선불'], ['post', '후불']], { group: '보증금과 월세', showIf: (v) => numOf(v, 'rent') > 0 }),
    F.text('account', '입금 계좌', { group: '보증금과 월세', placeholder: '국민은행 123-456 (예금주 홍길동)' }),
    F.money('fee', '월 관리비', { group: '보증금과 월세' }),
    F.text('feeItems', '관리비에 포함된 항목', { group: '보증금과 월세', placeholder: '공용 전기, 청소, 승강기 유지' }),

    F.date('from', '임대 시작일(인도일)', { required: true, group: '기간' }),
    F.date('to', '임대 종료일', { required: true, group: '기간' }),
    F.area('extra', '특약 사항', { group: '특약', hint: '줄마다 하나씩', placeholder: '입주 전 도배는 임대인이 부담한다\n반려동물을 기를 수 있다' }),

    F.text('lessor', '임대인 성명(상호)', { required: true, group: '임대인' }),
    F.text('lessorId', '임대인 생년월일(등록번호)', { group: '임대인' }),
    F.phone('lessorTel', '임대인 연락처', { group: '임대인' }),
    F.text('lessorAddr', '임대인 주소', { group: '임대인' }),
    F.text('lessee', '임차인 성명(상호)', { required: true, group: '임차인' }),
    F.text('lesseeId', '임차인 생년월일(등록번호)', { group: '임차인' }),
    F.phone('lesseeTel', '임차인 연락처', { group: '임차인' }),
    F.text('lesseeAddr', '임차인 주소', { group: '임차인' }),
    F.text('agency', '중개사무소 이름', { group: '중개', hint: '직접 거래면 비워 두세요' }),
    F.text('agent', '개업공인중개사', { group: '중개', showIf: (v) => !!trim(v.agency) }),
    F.text('agencyNo', '중개 등록번호', { group: '중개', showIf: (v) => !!trim(v.agency) }),
    F.text('agencyAddr', '사무소 소재지', { group: '중개', showIf: (v) => !!trim(v.agency) }),
    F.date('signDate', '계약일', { required: true, group: '서명' }),
  ],
  build(ctx) {
    const v = ctx.values;
    const kind = String(v.kind ?? 'house');
    const rent = numOf(v, 'rent');
    const mid = numOf(v, 'midPay');
    const balance = balanceOf(v);
    const fee = numOf(v, 'fee');
    const art = articles(ctx, 'l');
    const late = kind === 'house' ? '2기' : '3기';
    const name = kind === 'house' ? '주택' : kind === 'shop' ? '상가' : '부동산';
    const spaced = kind === 'house' ? '주택 임대차계약서' : kind === 'shop' ? '상가 임대차계약서' : '부동산 임대차계약서';
    const person = (id: string): FormCell[] | Pair[] => [['성명(상호)', val(ctx, id, '성명')], ['연락처', val(ctx, `${id}Tel`, '연락처')]];
    return [
      title(spaced),
      para(ctx, 'intro', `임대인과 임차인은 아래 ${name}에 관하여 다음과 같이 임대차계약을 맺는다.`),
      form('property', [
        formGroup(`${name}의\n표시`, [
          [['소재지', val(ctx, 'addr')]],
          [['임대할 부분', val(ctx, 'part')]],
          [['용도', val(ctx, 'usage')], ['면적', ctx.has('area') ? [ctx.v('area'), { text: '㎡' }] : val(ctx, 'area', '전용면적')]],
          [['구조', val(ctx, 'structure')]],
        ]),
        formGroup('임대인', [person('lessor'), [['주소', val(ctx, 'lessorAddr', '주소')]]]),
        formGroup('임차인', [person('lessee'), [['주소', val(ctx, 'lesseeAddr', '주소')]]]),
      ]),
      ...art('money', `보증금${rent > 0 || !ctx.has('deposit') ? '과 월세' : ''}`, `임차인은 임대인에게 보증금${rent > 0 || !ctx.has('deposit') ? '과 월세를' : '을'} 다음과 같이 지급한다.`),
      table(
        'pay',
        ['구분', '금액', '지급 시기'],
        [
          ['보증금', words(numOf(v, 'deposit'), 'deposit', '보증금'), '아래 금액의 합계'],
          ['계약금', words(numOf(v, 'downPay'), 'downPay', '계약금'), '계약할 때 지급하고 영수함'],
          ...when(mid > 0, ['중도금', words(mid, 'midPay', '중도금'), ctx.t('{{midDate|지급일}}에 지급')]),
          ['잔금', balance > 0 && ctx.has('deposit') ? [{ text: amountInWords(balance) }] : auto(), ctx.t('{{balanceDate|지급일}}에 지급')],
          ...when(rent > 0 || !ctx.has('deposit'), ['월세', words(rent, 'rent', '월세'), [...ctx.t('{{rentDay}}에 '), { text: v.rentWhen === 'post' ? '후불로 지급' : '선불로 지급', field: 'rentWhen' }]]),
        ],
        { widths: [14, 52, 34], align: ['center', 'left', 'left'] }
      ),
      ...when(ctx.has('account'), para(ctx, 'account', '보증금과 월세는 임대인이 지정한 {{account}} 계좌로 입금한다.')),
      ...art('term', '임대차 기간과 인도', [
        '임대인은 {{from|시작일}}까지 임대차 목적에 맞게 쓸 수 있는 상태로 부동산을 임차인에게 인도한다.',
        '임대차 기간은 {{from|시작일}}부터 {{to|종료일}}까지로 한다.',
      ]),
      ...art('fee', '관리비', [
        fee > 0 ? `임차인은 월 관리비로 ${formatWon(fee)}을 낸다.${ctx.has('feeItems') ? ' 관리비에는 {{feeItems}} 비용이 들어간다.' : ''}` : '관리비가 있는 경우 금액과 항목은 특약 사항에 적는다.',
        '임차인이 쓴 전기, 수도, 가스, 통신 요금은 임차인이 부담한다.',
        ...when(kind !== 'house', '임차인이 요청하면 임대인은 상가건물 임대차보호법에 따라 관리비 부과 내역을 알려 준다.'),
      ]),
      ...art('use', '사용과 전대 제한', '임차인은 임대인의 동의 없이 부동산의 용도나 구조를 바꾸거나, 다시 빌려주거나, 임차권을 넘기거나 담보로 제공하지 못한다.'),
      ...art('repair', '유지와 수선', [
        '임대인은 임차인이 계약 기간 동안 부동산을 정상적으로 쓸 수 있도록 난방, 상하수도, 전기, 누수 등 주요 설비와 구조를 수선한다.',
        '전구 교체처럼 적은 비용으로 고칠 수 있는 소모품과, 임차인의 고의나 과실로 생긴 고장은 임차인이 부담한다.',
        '수선이 필요하면 임차인은 임대인에게 바로 알리고, 임대인은 수선에 필요한 출입을 임차인과 미리 협의한다.',
      ]),
      ...art('rights', '권리관계의 유지', [
        '임대인은 계약할 때 등기사항증명서와 미납 세금 등 임차인이 확인을 요청한 사항을 사실대로 알린다.',
        '임대인은 잔금 지급일 다음 날까지 등기사항증명서에 나타난 권리관계를 그대로 유지하고, 저당권 등 새로운 담보권을 설정하지 않는다.',
        '임대인이 이를 어기면 임차인은 계약을 해제할 수 있으며, 임대인은 받은 돈을 바로 돌려주고 손해를 배상한다.',
      ]),
      ...art('cancel', '계약의 해제', '임차인이 중도금(없으면 잔금)을 내기 전까지 임대인은 계약금의 두 배를 갚고, 임차인은 계약금을 포기하고 이 계약을 해제할 수 있다.'),
      ...art('end', '계약의 해지', [
        rent > 0 || !ctx.has('deposit') ? `임차인이 밀린 월세의 합계가 ${late}의 월세에 이르면 임대인은 계약을 해지할 수 있다.` : '임차인이 이 계약의 중요한 의무를 어기고 상당한 기간을 정한 시정 요구에도 고치지 않으면 임대인은 계약을 해지할 수 있다.',
        '임차인이 제4조를 어긴 경우 임대인은 계약을 해지할 수 있다.',
        '부동산의 일부가 임차인의 잘못 없이 멸실되어 남은 부분만으로 임대차 목적을 이룰 수 없으면 임차인은 계약을 해지할 수 있다.',
      ]),
      ...art(
        'renew',
        '계약의 갱신과 증액',
        kind === 'house'
          ? [
              '임차인은 주택임대차보호법에 따라 임대차 기간이 끝나기 6개월 전부터 2개월 전까지 계약 갱신을 한 차례 요구할 수 있고, 갱신되는 기간은 2년으로 본다.',
              '임대차 기간 중이나 갱신할 때 보증금과 월세를 올리는 경우 올리는 금액은 기존 금액의 5%를 넘지 못한다.',
            ]
          : [
              '임차인은 상가건물 임대차보호법에 따라 임대차 기간이 끝나기 6개월 전부터 1개월 전까지 계약 갱신을 요구할 수 있으며, 최초의 임대차 기간을 포함하여 전체 10년을 넘지 않는 범위에서 행사한다.',
              '보증금과 월세의 증액은 상가건물 임대차보호법이 적용되는 범위에서 기존 금액의 5%를 넘지 못한다.',
            ]
      ),
      ...art('return', '계약의 종료', [
        '계약이 끝나면 임차인은 부동산을 원래 상태로 되돌려 임대인에게 반환한다. 다만, 통상적인 사용으로 낡은 부분은 원상회복 대상에서 제외한다.',
        '임대인은 부동산을 반환받는 것과 동시에 보증금을 돌려준다. 이때 밀린 월세와 관리비, 임차인이 배상할 금액이 있으면 그 내역을 알리고 뺄 수 있다.',
        ...when(kind !== 'house', '임대인은 상가건물 임대차보호법이 정한 기간에 임차인이 주선한 새 임차인에게서 권리금을 받는 것을 정당한 사유 없이 방해하지 않는다.'),
      ]),
      ...art('damage', '채무불이행과 손해배상', '한쪽이 이 계약을 지키지 않으면 상대방은 서면으로 이행을 요구하고 계약을 해제할 수 있으며, 손해배상을 청구할 수 있다. 따로 정하지 않으면 계약금을 손해배상의 기준으로 본다.'),
      ...(ctx.has('agency') ? art('agent', '중개보수', '개업공인중개사의 중개보수는 관계 법령과 조례가 정한 한도에서 임대인과 임차인이 각각 부담하며, 중개대상물 확인설명서를 계약서와 함께 받는다.') : []),
      ...art('etc', '그 밖의 사항', `이 계약에 정하지 않은 사항은 민법과 ${kind === 'house' ? '주택임대차보호법' : '상가건물 임대차보호법'} 등 관계 법령에 따른다.`),
      section('x-h', '특약 사항'),
      form('extra', [formGroup('', [[bodyCell(ctx, '', 'extra', 26, '1.')]])]),
      ...when(
        kind === 'house',
        note(ctx, 'report', '※ 보증금 6천만원 또는 월세 30만원을 넘는 주택 임대차는 계약일부터 30일 안에 신고해야 합니다(지역에 따라 제외). 신고하면 확정일자가 함께 부여되며, 대항력을 갖추려면 전입신고와 입주를 마쳐야 합니다.')
      ),
      para(ctx, 'copies', `이 계약의 성립을 증명하기 위하여 계약서를 ${ctx.has('agency') ? 3 : 2}부 작성하고, 서명 또는 날인한 후 각 1부씩 보관한다.`),
      signature(ctx, 'signDate', [
        { title: '임대인', lines: [['성명', 'lessor'], [idLabel(ctx.values.lessorId), 'lessorId'], ['주소', 'lessorAddr'], ['연락처', 'lessorTel']] },
        { title: '임차인', lines: [['성명', 'lessee'], [idLabel(ctx.values.lesseeId), 'lesseeId'], ['주소', 'lesseeAddr'], ['연락처', 'lesseeTel']] },
        ...when(ctx.has('agency'), { title: '개업\n공인중개사', lines: [['성명', 'agent'], ['등록번호', 'agencyNo'], ['사무소', 'agency'], ['소재지', 'agencyAddr']] as Array<[string, string]> }),
      ]),
    ];
  },
  validate(v) {
    const out: Issue[] = [];
    const days = spanOf(v, 'from', 'to');
    const house = (v.kind ?? 'house') === 'house';
    if (Number.isFinite(days) && days <= 0) out.push({ level: 'error', field: 'to', message: '임대 종료일이 시작일보다 빠릅니다' });
    else if (house && days < 730) out.push({ level: 'info', field: 'to', message: '주택은 2년보다 짧게 정해도 2년으로 봅니다. 임차인은 짧은 기간을 주장할 수 있어요(주택임대차보호법 제4조)' });
    else if (!house && days < 365) out.push({ level: 'info', field: 'to', message: '상가건물 임대차보호법이 적용되면 1년보다 짧게 정해도 1년으로 봅니다. 임차인은 짧은 기간을 주장할 수 있어요(제9조)' });
    if (numOf(v, 'deposit') > 0 && balanceOf(v) < 0) out.push({ level: 'error', field: 'downPay', message: '계약금과 중도금을 더한 금액이 보증금보다 큽니다' });
    if (numOf(v, 'fee') > 0 && !trim(v.feeItems)) out.push({ level: 'warning', field: 'feeItems', message: '관리비에 포함된 항목을 적어 두면 나중에 다툼을 줄일 수 있습니다' });
    if (trim(v.lessor) && trim(v.lessor) === trim(v.lessee)) out.push({ level: 'warning', field: 'lessee', message: '임대인과 임차인의 이름이 같습니다' });
    return out;
  },
};

/* ══════════════════════════════════════════════
 * 2. 차용증
 * ══════════════════════════════════════════════ */

/** 이자제한법 최고이자율(연 %). 바뀌면 이 값만 고친다 */
export const MAX_INTEREST = 20;

export interface Repay {
  no: number;
  date: string;
  principal: number;
  interest: number;
  left: number;
}
/** 원금 균등 상환표. 이자는 남은 원금 × 연 이자율 ÷ 12, 원 미만 버림 */
export function repayPlan(amount: number, rate: number, count: number, first: string): Repay[] {
  const n = Math.max(1, Math.min(60, Math.floor(count)));
  const each = Math.floor(amount / n);
  let left = amount;
  return Array.from({ length: n }, (_, i) => {
    const principal = i === n - 1 ? left : each;
    const interest = Math.floor((left * rate) / 100 / 12);
    left -= principal;
    return { no: i + 1, date: first ? addMonths(first, i) : '', principal, interest, left };
  });
}

export const loanNote: TemplateDef = {
  id: 'loan-note',
  name: '차용증',
  category: 'trade',
  summary: '개인이나 회사 사이에 빌린 돈의 금액, 이자, 갚을 날짜를 적는 차용증. 나눠 갚으면 회차별 상환표까지 자동',
  parts: ['차용 금액(한글과 숫자)', '차용일, 이자와 상환 방법', '채권자 정보', '상환과 지연이자 조건', '회차별 상환표', '채무자 서명'],
  about: [
    '금액을 숫자로 넣으면 한글 금액까지 함께 적습니다',
    '나눠 갚는 경우 회차별 원금과 이자, 남은 금액을 표로 계산해요',
    '이자가 법정 최고이자율(연 20%)을 넘으면 알려 줍니다',
    '이자를 밀렸을 때 남은 돈을 한꺼번에 갚는 조항 포함',
    '연대보증인을 세우면 서명란이 추가돼요',
  ],
  risk: 'high',
  layout: 'form',
  company: {},
  fields: [
    F.money('amount', '빌린 금액', { required: true, group: '빌린 돈' }),
    F.date('loanDate', '빌린 날', { required: true, group: '빌린 돈' }),
    F.text('purpose', '용도', { group: '빌린 돈', placeholder: '전세 보증금' }),
    F.num('rate', '이자율(연 %)', { group: '이자와 상환', hint: '이자가 없으면 비워 두세요' }),
    F.text('interestDay', '이자 내는 날', { group: '이자와 상환', default: '매월 말일', showIf: (v) => numOf(v, 'rate') > 0 && v.plan !== 'split' }),
    F.select('plan', '갚는 방법', [['once', '만기에 한 번에'], ['split', '매달 나눠서']], { group: '이자와 상환' }),
    F.date('dueDate', '갚는 날(만기)', { group: '이자와 상환', showIf: (v) => v.plan !== 'split' }),
    F.num('count', '나누는 횟수', { group: '이자와 상환', default: '12', showIf: (v) => v.plan === 'split' }),
    F.date('firstDate', '첫 상환일', { group: '이자와 상환', showIf: (v) => v.plan === 'split' }),
    F.num('lateRate', '지연이자율(연 %)', { group: '이자와 상환', placeholder: '12' }),
    F.text('account', '갚을 계좌', { group: '이자와 상환', placeholder: '신한은행 110-123-456789 (예금주 박서준)' }),
    F.area('extra', '따로 정한 내용', { group: '이자와 상환', hint: '줄마다 하나씩' }),
    F.text('creditor', '채권자(빌려준 사람)', { required: true, group: '채권자' }),
    F.text('creditorId', '채권자 생년월일(등록번호)', { group: '채권자' }),
    F.phone('creditorTel', '채권자 연락처', { group: '채권자' }),
    F.text('creditorAddr', '채권자 주소', { group: '채권자' }),
    F.text('debtor', '채무자(빌린 사람)', { required: true, group: '채무자' }),
    F.text('debtorId', '채무자 생년월일(등록번호)', { group: '채무자' }),
    F.phone('debtorTel', '채무자 연락처', { group: '채무자' }),
    F.text('debtorAddr', '채무자 주소', { group: '채무자' }),
    F.text('surety', '연대보증인', { group: '연대보증인', hint: '없으면 비워 두세요' }),
    F.text('suretyId', '보증인 생년월일', { group: '연대보증인', showIf: (v) => !!trim(v.surety) }),
    F.phone('suretyTel', '보증인 연락처', { group: '연대보증인', showIf: (v) => !!trim(v.surety) }),
    F.text('suretyAddr', '보증인 주소', { group: '연대보증인', showIf: (v) => !!trim(v.surety) }),
    F.date('signDate', '작성일', { required: true, group: '서명' }),
  ],
  build(ctx) {
    const v = ctx.values;
    const amount = numOf(v, 'amount');
    const rate = numOf(v, 'rate');
    const late = numOf(v, 'lateRate');
    const split = v.plan === 'split';
    const count = Math.max(1, Math.min(60, Math.floor(numOf(v, 'count') || 12)));
    const plan = split && amount > 0 ? repayPlan(amount, rate, count, parseDate(trim(v.firstDate)) ?? '') : [];
    const sum = (k: 'principal' | 'interest') => plan.reduce((a, r) => a + r[k], 0);
    const surety = ctx.has('surety');
    // 갚는 쪽의 인적 사항은 서명란에 적고, 표에는 빌린 조건만 둔다
    const sign = (id: string, first: string): Array<[string, string]> => [[first, id], [idLabel(v[`${id}Id`]), `${id}Id`], ['주소', `${id}Addr`], ['연락처', `${id}Tel`]];
    const terms = [
      rate > 0
        ? split
          ? `이자는 연 ${trim(v.rate)}%로 하고, 채무자는 아래 상환표에 따라 매회 원금과 함께 지급한다.`
          : `이자는 연 ${trim(v.rate)}%로 하고, 채무자는 {{interestDay}}까지 이자를 지급한다.`
        : '이 돈에는 이자를 붙이지 않는다.',
      split ? '채무자는 아래 상환표의 날짜에 정해진 금액을 갚는다. 기한 전에 전부나 일부를 미리 갚을 수 있다.' : '채무자는 {{dueDate|갚는 날}}까지 원금을 모두 갚는다. 기한 전에 전부나 일부를 미리 갚을 수 있다.',
      ...when(late > 0, `갚기로 한 날을 넘기면 갚지 않은 원금에 대하여 그다음 날부터 다 갚는 날까지 연 ${trim(v.lateRate)}%의 지연이자를 더해 지급한다.`),
      `채무자${split ? '가 상환금을 2회 이상 밀리거나' : rate > 0 ? '가 이자를 2회 이상 밀리거나' : '에게'} 압류, 파산 등으로 갚기 어려운 사정이 생기면, 채무자는 채권자가 청구한 때에 기한의 이익을 잃고 남은 돈을 모두 갚는다.`,
      ...when(surety, '연대보증인은 채무자의 이 채무를 채무자와 연대하여 갚을 것을 보증한다.'),
      ...splitLines(ctx.s('extra')),
    ];
    return [
      title('차 용 증'),
      { ...callout('sum', '차용 금액', words(amount, 'amount', '빌린 금액')), join: true } as Block,
      form('loan', [
        formGroup('', [
          [['차용일', val(ctx, 'loanDate', '빌린 날')], ['이자', rate > 0 ? [{ text: `연 ${trim(v.rate)}%`, field: 'rate' }] : [{ text: '없음', field: 'rate' }]]],
          [['상환 방법', split ? [{ text: `${count}회 분할`, field: 'plan' }] : [{ text: '만기 일시 상환', field: 'plan' }]], [split ? '첫 상환일' : '상환일', split ? val(ctx, 'firstDate') : val(ctx, 'dueDate', '갚는 날')]],
          ...when(ctx.has('purpose'), [['용도', val(ctx, 'purpose')] as Pair]),
          [['상환 계좌', val(ctx, 'account')]],
          [['채권자', val(ctx, 'creditor', '성명')], ...when(ctx.has('creditorTel'), ['연락처', val(ctx, 'creditorTel')] as Pair)],
          ...when(ctx.has('creditorId'), [[idLabel(v.creditorId), val(ctx, 'creditorId')] as Pair]),
          ...when(ctx.has('creditorAddr'), [['주소', val(ctx, 'creditorAddr')] as Pair]),
        ]),
      ]),
      para(ctx, 'intro', '채무자는 채권자에게서 위 금액을 틀림없이 빌렸으며, 다음 조건에 따라 갚을 것을 약속합니다.'),
      numbered(ctx, 'terms', terms),
      ...when(
        plan.length > 0,
        table(
          'plan',
          ['회차', '갚는 날', '원금', '이자', '합계', '남은 원금'],
          plan.map((r) => [`${r.no}회`, r.date ? r.date.replace(/-/g, '.') : '', formatNumber(r.principal), formatNumber(r.interest), formatNumber(r.principal + r.interest), formatNumber(r.left)]),
          {
            widths: [10, 20, 18, 14, 18, 20],
            align: ['center', 'center', 'right', 'right', 'right', 'right'],
            cap: '(단위: 원)',
            foot: [{ label: `합계(원금 ${formatNumber(sum('principal'))}, 이자 ${formatNumber(sum('interest'))})`, at: 4, value: [{ text: formatNumber(sum('principal') + sum('interest')), bold: true }] }],
          }
        ),
        // 상환표가 길면 서명만 다음 쪽에 남으므로 함께 넘어갈 문장을 둔다
        para(ctx, 'close', '위 내용을 분명히 하기 위하여 이 차용증을 작성하고, 채무자가 기명날인 또는 서명하여 채권자에게 교부합니다.')
      ),
      signature(
        ctx,
        'signDate',
        surety
          ? [
              { title: '채무자', lines: sign('debtor', '성명') },
              { title: '연대\n보증인', lines: sign('surety', '성명') },
            ]
          : [{ title: '채무자', lines: sign('debtor', '채무자') }],
        [ctx.v('creditor', '채권자'), { text: ' 귀하' }]
      ),
      note(ctx, 'tip', `※ 채무자의 신분증 사본이나 인감증명서를 함께 받아 두면 본인이 쓴 문서임을 밝히기 쉽습니다. 돈은 계좌 이체로 주고받아 기록을 남기세요.${surety ? ' 보증은 보증인이 직접 이름을 쓰거나 날인해야 효력이 있습니다(민법 제428조의2).' : ''}`),
    ];
  },
  validate(v) {
    const out: Issue[] = [];
    const over = (field: string, label: string) => {
      if (numOf(v, field) > MAX_INTEREST) out.push({ level: 'warning', field, message: `${label}이 법정 최고이자율 연 ${MAX_INTEREST}%를 넘습니다. 넘는 부분은 무효입니다(이자제한법 제2조)` });
    };
    over('rate', '이자율');
    over('lateRate', '지연이자율');
    if (v.plan !== 'split' && spanOf(v, 'loanDate', 'dueDate') <= 0) out.push({ level: 'error', field: 'dueDate', message: '갚는 날이 빌린 날보다 빠릅니다' });
    if (v.plan === 'split' && spanOf(v, 'loanDate', 'firstDate') <= 0) out.push({ level: 'error', field: 'firstDate', message: '첫 상환일이 빌린 날보다 빠릅니다' });
    if (v.plan === 'split' && numOf(v, 'count') > 60) out.push({ level: 'warning', field: 'count', message: '상환표는 60회까지 만들 수 있습니다' });
    return out;
  },
};

/* ══════════════════════════════════════════════
 * 3. 영수증
 * ══════════════════════════════════════════════ */

export const receipt: TemplateDef = {
  id: 'receipt',
  name: '영수증',
  category: 'trade',
  summary: '대금을 받은 사실을 증명하는 영수증. 품목별 금액과 부가세, 한글 금액, 결제 방법, 공급자 정보와 직인까지',
  about: [
    '받은 내역을 넣으면 합계와 한글 금액이 자동으로 들어갑니다',
    '회사 정보를 저장해 두면 공급자 칸과 직인이 채워져요',
    '현금, 계좌이체, 카드 등 받은 방법을 함께 기록',
    '적격증빙이 필요한 금액이면 알려 줍니다',
  ],
  risk: 'low',
  layout: 'form',
  fields: [
    F.date('date', '받은 날', { required: true, group: '영수 정보' }),
    F.text('docNo', '번호', { group: '영수 정보', placeholder: 'R-2026-031' }),
    F.text('payer', '받는 분(돈을 낸 쪽)', { required: true, group: '영수 정보' }),
    F.text('payerContact', '담당자', { group: '영수 정보' }),
    F.text('reason', '명목', { group: '영수 정보', placeholder: '세미나 참가비' }),
    F.select('method', '받은 방법', [['계좌이체', '계좌이체'], ['현금', '현금'], ['카드', '카드'], ['기타', '기타']], { group: '영수 정보' }),
    F.select('vat', '부가세', [['included', '부가세 포함'], ['separate', '부가세 별도(10%)'], ['none', '면세']], { group: '내역' }),
    F.items(
      'items',
      '내역',
      [
        col('name', '품목', 'text', { width: 36, required: true }),
        col('spec', '규격', 'text', { width: 14 }),
        col('qty', '수량', 'number', { width: 9 }),
        col('price', '단가', 'money', { width: 17 }),
      ],
      { required: true, group: '내역', emptyRows: 5 }
    ),
    F.text('memo', '비고', { group: '내역' }),
    F.text('supName', '상호(성명)', { required: true, group: '받은 쪽' }),
    F.bizno('supBizNo', '사업자등록번호', { group: '받은 쪽', placeholder: '123-45-67890' }),
    F.text('supCeo', '대표자', { group: '받은 쪽' }),
    F.text('supAddr', '주소', { group: '받은 쪽' }),
    F.phone('supTel', '연락처', { group: '받은 쪽' }),
    F.text('receiver', '영수인', { group: '받은 쪽', hint: '실제로 받은 사람이 따로 있으면' }),
  ],
  build(ctx) {
    const mode = String(ctx.values.vat ?? 'included');
    const t = totals(ctx.items('items'), 'qty', 'price', mode);
    return [
      title('영 수 증'),
      {
        id: 'parties',
        type: 'masthead',
        to: [ctx.v('payer', '받는 분'), { text: ctx.has('payerContact') ? '' : ' 귀하' }],
        lines: [
          ...when(ctx.has('payerContact'), [ctx.v('payerContact'), { text: ' 귀하' }]),
          ...when(ctx.has('docNo'), [{ text: '번      호 : ' }, ctx.v('docNo')]),
          [{ text: '영 수 일 : ' }, ctx.v('date', '받은 날')],
          [{ text: '받은 방법 : ' }, ctx.v('method')],
        ],
        party: formGroup('공\n급\n자', [
          [['등록번호', val(ctx, 'supBizNo')]],
          [['상호', val(ctx, 'supName', '상호')], ['대표자', val(ctx, 'supCeo', '대표자'), 'seal']],
          [['주소', val(ctx, 'supAddr', '주소')]],
          [['연락처', val(ctx, 'supTel', '연락처')]],
        ]),
      },
      { ...callout('total', '영수 금액', t.total > 0 ? [{ text: `${amountInWords(t.total)}  ${mode === 'none' ? '면세' : '부가세 포함'}` }] : auto('[내역을 넣으면 자동 계산]')), join: true } as Block,
      itemsTable(ctx, 'items', 'items', { fill: true, numbered: true, join: true, extra: [{ label: '금액', width: 18, value: lineAmount('qty', 'price') }], foot: totalsFoot(t, mode) }),
      form('reason', [
        formGroup('', [
          [['명목', val(ctx, 'reason')]],
          ...when(ctx.has('memo'), [['비고', val(ctx, 'memo')] as Pair]),
          [{ label: '영수인', value: ctx.has('receiver') ? val(ctx, 'receiver') : [ctx.v('supCeo', '영수인')], seal: 'text' }],
        ]),
      ]),
      para(ctx, 'closing', '위 금액을 정히 영수하였습니다.', 'center'),
      note(ctx, 'tip', '※ 이 영수증은 세금계산서, 계산서, 현금영수증을 대신하지 않습니다. 사업자 사이의 3만원을 넘는 거래는 적격증빙을 함께 발급하세요.'),
    ];
  },
  validate(v) {
    const out: Issue[] = [];
    rowsOf(v, 'items').forEach((r, i) => {
      if (trim(r.name) && (!Number.isFinite(parseNumber(r.qty)) || !Number.isFinite(parseNumber(r.price)))) out.push({ level: 'warning', field: 'items', message: `${i + 1}행: 수량과 단가를 숫자로 적어야 금액이 계산돼요` });
    });
    if (totals(rowsOf(v, 'items'), 'qty', 'price', String(v.vat ?? 'included')).total > 30000)
      out.push({ level: 'info', field: 'items', message: '3만원을 넘는 거래입니다. 상대가 사업자라면 세금계산서나 현금영수증도 발급해 주세요' });
    return out;
  },
};

/* ══════════════════════════════════════════════
 * 4. 지출결의서
 * ══════════════════════════════════════════════ */

const LINES: Record<string, string[]> = { '3': ['담당', '팀장', '대표'], '4': ['담당', '팀장', '재무', '대표'] };
const PROOF: Array<[string, string]> = [['세금계산서', '세금계산서'], ['카드 전표', '카드 전표'], ['현금영수증', '현금영수증'], ['간이영수증', '간이영수증'], ['없음', '없음']];

export const expenseRequest: TemplateDef = {
  id: 'expense-request',
  name: '지출결의서',
  category: 'ops',
  summary: '회사 돈을 쓰기 전후에 결재받는 지출결의서. 지출 내역과 계정과목별 합계, 거래처 계좌, 증빙 첨부란 포함',
  about: [
    '지출 내역을 넣으면 공급가액, 부가세, 결의 금액이 계산돼요',
    '계정과목별 금액을 자동으로 모아 회계 처리가 빨라집니다',
    '결재선을 3단계나 4단계로 고를 수 있음',
    '영수증을 붙이는 증빙 첨부란을 더할 수 있어요',
    '3만원을 넘는데 적격증빙이 아니면 알려 줍니다',
  ],
  risk: 'low',
  layout: 'form',
  company: {},
  fields: [
    F.text('docNo', '문서번호', { group: '기본 정보', placeholder: '재무-2026-204' }),
    F.date('date', '작성일', { required: true, group: '기본 정보' }),
    F.text('dept', '부서', { required: true, group: '기본 정보' }),
    F.text('drafter', '작성자', { required: true, group: '기본 정보' }),
    F.select('line', '결재선', [['3', '담당, 팀장, 대표'], ['4', '담당, 팀장, 재무, 대표']], { group: '기본 정보' }),
    F.text('subject', '지출 건명', { required: true, group: '지출', placeholder: '12월 사무용품 구입' }),
    F.area('reason', '지출 사유', { group: '지출' }),
    F.select('vat', '부가세', VAT_OPTIONS, { group: '지출' }),
    F.items(
      'items',
      '지출 내역',
      [
        col('date', '일자', 'date', { width: 16 }),
        col('account', '계정과목', 'text', { width: 15, align: 'center' }),
        col('name', '적요', 'text', { width: 26, required: true }),
        col('qty', '수량', 'number', { width: 8 }),
        col('price', '단가', 'money', { width: 14 }),
      ],
      { required: true, group: '지출', emptyRows: 5 }
    ),
    F.text('payee', '지급처', { group: '지급' }),
    F.date('payDate', '지급일', { group: '지급' }),
    F.select('method', '지급 방법', [['계좌이체', '계좌이체'], ['법인카드', '법인카드'], ['현금', '현금'], ['개인 선지출 정산', '개인 선지출 정산']], { group: '지급' }),
    F.text('bank', '입금 계좌', { group: '지급', placeholder: '국민은행 123456-01-234567 (예금주 동방사무기기)' }),
    F.select('proof', '증빙', PROOF, { group: '지급' }),
    F.area('memo', '특기사항', { group: '지급' }),
    F.select('attach', '증빙 첨부란', [['no', '넣지 않음'], ['yes', '넣기']], { group: '지급' }),
  ],
  build(ctx) {
    const mode = String(ctx.values.vat ?? 'separate');
    const rows = ctx.items('items');
    const t = totals(rows, 'qty', 'price', mode);
    const byAccount = new Map<string, number>();
    for (const r of rows) {
      const n = (parseNumber(r.qty) || 0) * (parseNumber(r.price) || 0);
      if (n > 0 && trim(r.account)) byAccount.set(trim(r.account), (byAccount.get(trim(r.account)) ?? 0) + n);
    }
    const accounts = [...byAccount.entries()].sort((a, b) => b[1] - a[1]);
    return [
      title('지 출 결 의 서'),
      approval(LINES[String(ctx.values.line ?? '3')] ?? LINES['3']),
      form('meta', [
        formGroup('', [
          [['문서번호', val(ctx, 'docNo')], ['작성일', val(ctx, 'date')]],
          [['부서', val(ctx, 'dept')], ['작성자', val(ctx, 'drafter')]],
          [['지출 건명', val(ctx, 'subject')]],
          ...when<FormCell[]>(ctx.has('reason'), [bodyCell(ctx, '지출 사유', 'reason')]),
        ]),
      ]),
      { ...callout('total', '결의 금액', t.total > 0 ? [{ text: `${amountInWords(t.total)}  ${mode === 'none' ? '면세' : '부가세 포함'}` }] : auto('[내역을 넣으면 자동 계산]')), join: true } as Block,
      itemsTable(ctx, 'items', 'items', { fill: true, join: true, extra: [{ label: '금액', width: 16, value: lineAmount('qty', 'price') }], foot: totalsFoot(t, mode) }),
      form('pay', [
        ...when(accounts.length > 1, formGroup('계정\n과목별', [[{ label: '', value: accounts.map(([k, n], i) => ({ text: `${i ? '\n' : ''}${k}  ${formatWon(n)}`, field: 'items' })) }]])),
        formGroup('지급\n정보', [
          [['지급처', val(ctx, 'payee')], ['지급일', val(ctx, 'payDate')]],
          [['지급 방법', val(ctx, 'method')], ['증빙', val(ctx, 'proof')]],
          [['입금 계좌', val(ctx, 'bank')]],
        ]),
        ...when(ctx.has('memo'), formGroup('비고', [[bodyCell(ctx, '특기사항', 'memo', 14)]])),
      ]),
      para(ctx, 'closing', '위와 같이 지출하고자 하오니 결재하여 주시기 바랍니다.', 'center'),
      ...when(ctx.values.attach === 'yes', form('attach', [formGroup('', [barRow('증빙 첨부란(영수증을 겹치지 않게 붙이세요)'), [{ label: '', value: [{ text: '' }], tall: 90 }]])])),
    ];
  },
  validate(v) {
    const out: Issue[] = [];
    const total = totals(rowsOf(v, 'items'), 'qty', 'price', String(v.vat ?? 'separate')).total;
    if (total > 30000 && (v.proof === '간이영수증' || v.proof === '없음')) out.push({ level: 'warning', field: 'proof', message: '3만원을 넘는 지출은 세금계산서, 카드 전표, 현금영수증 같은 적격증빙이 있어야 가산세를 피할 수 있습니다' });
    if (v.method === '계좌이체' && total > 0 && !trim(v.bank)) out.push({ level: 'info', field: 'bank', message: '계좌이체로 지급하려면 입금 계좌를 적어 주세요' });
    return out;
  },
};

/* ══════════════════════════════════════════════
 * 5. 사용인감계
 * ══════════════════════════════════════════════ */

export const sealNotice: TemplateDef = {
  id: 'seal-notice',
  name: '사용인감계',
  category: 'trade',
  summary: '계약이나 입찰에서 법인인감 대신 쓸 사용인감을 신고하는 사용인감계. 인감 날인란과 사용 범위, 책임 확인 문구',
  about: [
    '법인인감과 사용인감을 나란히 찍는 날인란',
    '어떤 계약에 언제까지 쓰는지 사용 범위를 분명히 적어요',
    '다른 용도로 쓰지 않는다는 확인 문구 포함',
    '함께 낼 서류(법인인감증명서)를 붙임으로 안내합니다',
  ],
  risk: 'high',
  layout: 'form',
  fields: [
    F.text('company', '회사명', { required: true, group: '회사' }),
    F.text('ceo', '대표자', { required: true, group: '회사' }),
    F.bizno('bizNo', '사업자등록번호', { group: '회사', placeholder: '123-45-67890' }),
    F.text('corpNo', '법인등록번호', { group: '회사' }),
    F.text('addr', '주소', { group: '회사' }),
    F.phone('tel', '연락처', { group: '회사' }),
    F.text('submitTo', '제출처', { required: true, group: '사용 범위' }),
    F.text('purpose', '사용 용도', { required: true, group: '사용 범위', placeholder: '홈페이지 구축 용역계약 체결과 대금 청구' }),
    F.date('from', '사용 시작일', { group: '사용 범위' }),
    F.date('to', '사용 종료일', { group: '사용 범위', hint: '비우면 업무가 끝날 때까지로 적어요' }),
    F.text('attach', '붙임', { group: '사용 범위', default: '법인인감증명서 1부' }),
    F.date('date', '작성일', { required: true, group: '서명' }),
  ],
  build(ctx) {
    const sign = issuerSignature(ctx, 'date', 'company', 'ceo');
    return [
      title('사 용 인 감 계'),
      {
        id: 'seals',
        type: 'grid',
        cols: [14, 34, 4, 34, 14],
        rows: [
          { mm: 9, cells: [{}, { kind: 'head', align: 'center', runs: [{ text: '법인인감', bold: true }] }, {}, { kind: 'head', align: 'center', runs: [{ text: '사용인감', bold: true }] }, {}] },
          { mm: 46, cells: [{}, { kind: 'box' }, {}, { kind: 'box' }, {}] },
        ],
      },
      form('company', [
        formGroup('회사\n정보', [
          [['상호', val(ctx, 'company')], ['대표자', val(ctx, 'ceo')]],
          [['등록번호', val(ctx, 'bizNo', '사업자등록번호')], ...when(ctx.has('corpNo'), ['법인번호', val(ctx, 'corpNo')] as Pair)],
          [['주소', val(ctx, 'addr')]],
          [['연락처', val(ctx, 'tel')]],
        ]),
        formGroup('사용\n범위', [
          [['사용 용도', val(ctx, 'purpose')]],
          [['사용 기간', ctx.has('to') ? ctx.t('{{from|시작일}}부터 {{to}}까지') : ctx.t('{{from|시작일}}부터 위 업무가 끝날 때까지')]],
        ]),
      ]),
      para(ctx, 'statement', '위 사용인감은 당사가 {{submitTo|제출처}}와 위 용도의 업무를 처리하는 데 쓰는 인감임을 신고합니다. 당사는 이 인감을 다른 용도로 쓰지 않으며, 이 인감으로 처리한 업무에 대하여 법인인감을 찍은 것과 같은 책임을 집니다.'),
      ...when(ctx.has('attach'), para(ctx, 'attach', '붙임  {{attach}}.  끝.')),
      // 법인인감을 직접 찍어야 하는 자리라 저장해 둔 직인을 넣지 않는다
      sign.type === 'signature' && sign.issuer ? { ...sign, issuer: { ...sign.issuer, plain: true }, to: [ctx.v('submitTo'), { text: ' 귀중' }] } : sign,
    ];
  },
  validate(v) {
    const d = daysBetween(trim(v.from), trim(v.to));
    return Number.isFinite(d) && d < 0 ? [{ level: 'warning', field: 'to', message: `사용 종료일(${formatDateKo(trim(v.to))})이 시작일보다 빠릅니다` }] : [];
  },
};

export const KR3 = [leaseContract, loanNote, receipt, expenseRequest, sealNotice];

/* ── 예시 값 ──────────────────────────────────── */

export const KR3_SAMPLES: Record<string, Values> = {
  'lease-contract': {
    kind: 'house', addr: '서울특별시 마포구 망원로 15, 푸른빌라 302호', part: '3층 302호 전체', usage: '주거용(다세대주택)', structure: '철근콘크리트조', area: '59.8',
    deposit: '50000000', downPay: '5000000', balanceDate: '2027-02-01', rent: '900000', rentDay: '매월 25일', rentWhen: 'pre', account: '국민은행 123456-01-234567 (예금주 정민호)',
    fee: '70000', feeItems: '공용 전기, 청소, 승강기 유지', from: '2027-02-01', to: '2029-01-31',
    extra: '입주 전 도배와 보일러 점검은 임대인이 부담한다.\n임차인은 반려견 1마리를 기를 수 있으며, 퇴거할 때 훼손된 부분을 수선한다.\n임대인은 잔금일까지 등기사항증명서의 근저당권을 말소한다.',
    lessor: '정민호', lessorId: '1971-05-12', lessorTel: '01022223333', lessorAddr: '서울특별시 서대문구 연희로 30',
    lessee: '김지훈', lesseeId: '1988-02-14', lesseeTel: '01011112222', lesseeAddr: '서울특별시 은평구 통일로 684',
    agency: '망원공인중개사사무소', agent: '오세린', agencyNo: '11440-2020-00000', agencyAddr: '서울특별시 마포구 망원로 8', signDate: '2026-12-22',
  },
  'loan-note': {
    amount: '12000000', loanDate: '2026-12-22', purpose: '점포 보증금', rate: '6', plan: 'split', count: '6', firstDate: '2027-01-25', lateRate: '12',
    account: '신한은행 110-123-456789 (예금주 박서준)', creditor: '박서준', creditorId: '1984-09-03', creditorTel: '01044445555', creditorAddr: '서울특별시 마포구 월드컵로 12',
    debtor: '김지훈', debtorId: '1988-02-14', debtorTel: '01011112222', debtorAddr: '서울특별시 마포구 망원로 15', signDate: '2026-12-22',
  },
  receipt: {
    date: '2026-12-22', docNo: 'R-2026-031', payer: '한빛디자인', payerContact: '김하늘 팀장', reason: '실무 세미나 참가비와 교재비', method: '계좌이체', vat: 'included',
    items: [
      { name: '문서 자동화 실무 세미나', spec: '1일', qty: '3', price: '88000' },
      { name: '교재', spec: 'A4 120쪽', qty: '3', price: '22000' },
    ],
    supName: '새벽솔루션', supBizNo: '220-81-62517', supCeo: '박서준', supAddr: '서울특별시 마포구 월드컵로 12', supTel: '0212345678', receiver: '정하은',
  },
  'expense-request': {
    docNo: '재무-2026-204', date: '2026-12-22', dept: '경영지원팀', drafter: '정하은', line: '4', subject: '신규 입사자 자리 준비 비용', reason: '1월 입사 예정자 2명의 자리와 비품을 준비합니다.', vat: 'separate',
    items: [
      { date: '2026-12-18', account: '비품', name: '사무용 책상', qty: '2', price: '180000' },
      { date: '2026-12-18', account: '비품', name: '사무용 의자', qty: '2', price: '150000' },
      { date: '2026-12-21', account: '소모품비', name: '문구 세트', qty: '2', price: '25000' },
      { date: '2026-12-21', account: '도서인쇄비', name: '명함 인쇄', qty: '4', price: '15000' },
    ],
    payee: '동방사무기기', payDate: '2026-12-28', method: '계좌이체', bank: '하나은행 123-456789-00104 (예금주 동방사무기기)', proof: '세금계산서', memo: '세금계산서는 12월분으로 발행 요청함', attach: 'no',
  },
  'seal-notice': {
    company: '새벽솔루션', ceo: '박서준', bizNo: '220-81-62517', addr: '서울특별시 마포구 월드컵로 12', tel: '0212345678',
    submitTo: '한빛디자인', purpose: '브랜드 홈페이지 구축 용역계약 체결과 대금 청구', from: '2026-12-22', to: '2027-02-27', attach: '법인인감증명서 1부', date: '2026-12-22',
  },
};
