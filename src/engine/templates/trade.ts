import type { Block, Inline, Issue, TemplateDef, Values } from '../types';
import { amountInWords, daysBetween, formatNumber, formatWon } from '../format';
import {
  F,
  VAT_OPTIONS,
  bodyCell,
  articles,
  callout,
  col,
  form,
  formGroup,
  issuerSignature,
  itemsTable,
  lineAmount,
  note,
  numOf,
  para,
  signature,
  splitLines,
  table,
  textCell,
  title,
  totals,
  totalsFoot,
  won,
} from './kit';

/* ── 공통 ─────────────────────────────────────── */

const itemCols = [
  col('name', '품명', 'text', { width: 26, required: true }),
  col('spec', '규격', 'text', { width: 14 }),
  col('qty', '수량', 'number', { width: 9, required: true }),
  col('unit', '단위', 'text', { width: 10, align: 'center' }),
  col('price', '단가', 'money', { width: 14, required: true }),
];

const itemExtra = [{ label: '금액', width: 16, value: lineAmount('qty', 'price') }];

/** 합계 금액 줄. 품목표 위에 붙인다 */
const amountRow = (label: string, total: number, mode: string): Block =>
  ({
    ...callout('amount', label, total > 0 ? [{ text: `${amountInWords(total)}  ${mode === 'none' ? '면세' : '부가세 포함'}` }] : [{ text: '[품목을 넣으면 자동 계산]', placeholder: true }]),
    join: true,
  }) as Block;
const tag = (label: string, runs: Inline[]): Inline[] => [{ text: `${label} : ` }, ...runs];

const vatLabel = (mode: string) => VAT_OPTIONS.find(([v]) => v === mode)?.[1] ?? '부가세 별도(10%)';


const dateOrder = (v: Values, a: string, b: string, field: string, message: string): Issue[] => {
  const d = daysBetween(String(v[a] ?? ''), String(v[b] ?? ''));
  return Number.isFinite(d) && d < 0 ? [{ level: 'warning', field, message }] : [];
};

/* ══════════════════════════════════════════════
 * 1. 견적서
 * ══════════════════════════════════════════════ */

export const quotation: TemplateDef = {
  id: 'quotation',
  name: '견적서',
  category: 'trade',
  summary: '품목, 수량, 단가만 넣으면 할인, 부가세, 한글 합계와 선금, 잔금까지 계산되는 견적서',
  about: [
    '수량 × 단가, 할인, 공급가액, 부가세 10%, 합계를 자동 계산',
    '합계 금액을 "금 일백일십만원정" 형식으로 함께 표기',
    '선금, 잔금 비율을 고르면 회차별 금액을 바로 보여 줘요',
    '공급자 표가 오른쪽 위에 들어가고, 회사 직인을 등록하면 대표자 이름 옆에 찍혀요',
    '품목이 적어도 빈 행을 깔아 A4 한 장을 채워요',
    '사업자등록번호 체크섬으로 오타를 잡고, 유효기간이 견적일보다 빠르면 알려 줘요',
  ],
  risk: 'low',
  layout: 'form',
  fields: [
    F.date('date', '견적일', { required: true, group: '견적' }),
    F.text('docNo', '견적번호', { group: '견적', placeholder: 'Q-2026-001' }),
    F.text('clientName', '수신(고객사)', { required: true, group: '견적' }),
    F.text('clientContact', '수신 담당자', { group: '견적', placeholder: '김하늘 팀장' }),
    F.date('validUntil', '유효기간', { group: '견적', hint: '비우면 견적일로부터 30일로 적어요' }),
    F.select('vat', '부가세', VAT_OPTIONS, { group: '견적' }),

    F.text('supName', '상호', { required: true, group: '공급자' }),
    F.bizno('supBizNo', '사업자등록번호', { group: '공급자', placeholder: '123-45-67890' }),
    F.text('supCeo', '대표자', { group: '공급자' }),
    F.text('supAddr', '주소', { group: '공급자' }),
    F.phone('supTel', '연락처', { group: '공급자' }),
    F.text('supManager', '견적 담당', { group: '공급자', placeholder: '이도윤 매니저' }),
    F.email('supEmail', '이메일', { group: '공급자' }),

    F.items('items', '견적 품목', itemCols, { required: true, group: '품목', emptyRows: 4 }),
    F.money('discount', '할인 금액', { group: '품목', hint: '부가세 계산 전 금액에서 빼요. 없으면 비워 두세요' }),

    F.text('delivery', '납기', { group: '조건', default: '발주 후 협의' }),
    F.select('paySplit', '대금 지급', [['once', '한 번에 지급'], ['3070', '선금 30%, 잔금 70%'], ['5050', '선금 50%, 잔금 50%'], ['306010', '선금 30%, 중도금 60%, 잔금 10%']], { group: '조건' }),
    F.text('payment', '결제 조건', { group: '조건', default: '세금계산서 발행 후 30일 이내 현금 결제' }),
    F.text('bank', '입금 계좌', { group: '조건', placeholder: '국민은행 123456-01-234567 (예금주 새벽솔루션)' }),
    F.area('note', '특기 사항', { group: '조건', placeholder: '설치비 포함\n운송비 별도' }),
  ],
  build(ctx) {
    const v = ctx.values;
    const mode = String(v.vat ?? 'separate');
    const rows = ctx.items('items');
    const gross = totals(rows, 'qty', 'price', 'none').total;
    const discount = Math.min(numOf(v, 'discount'), gross);
    const t = totals([{ q: '1', p: String(gross - discount) }], 'q', 'p', mode);
    const foot = [
      ...(discount > 0
        ? [
            { label: mode === 'included' ? '소계(부가세 포함)' : '소계', value: [{ text: formatWon(gross) }] },
            { label: '할인', value: [{ text: `-${formatWon(discount)}`, field: 'discount' }] },
          ]
        : []),
      ...totalsFoot(t, mode),
    ];
    const split = String(v.paySplit ?? 'once');
    const parts: Array<[string, number]> =
      split === '3070' ? [['선금', 30], ['잔금', 70]] : split === '5050' ? [['선금', 50], ['잔금', 50]] : split === '306010' ? [['선금', 30], ['중도금', 60], ['잔금', 10]] : [];
    const splitText = parts.length
      ? parts
          .map(([n, p], i) => {
            const rest = parts.slice(0, -1).reduce((a, [, q]) => a + Math.floor((t.total * q) / 100), 0);
            const amt = i === parts.length - 1 ? t.total - rest : Math.floor((t.total * p) / 100);
            const when = i === 0 ? '계약 시' : i === parts.length - 1 ? '완료 후' : '중간 검수 후';
            return t.total > 0 ? `${n} ${p}% ${formatWon(amt)}(${when})` : `${n} ${p}%(${when})`;
          })
          .join(', ')
      : '한 번에 지급';
    const contact = ctx.has('clientContact');
    const terms = [
      [['납기', [ctx.v('delivery')]], ['부가세', [{ text: vatLabel(mode), field: 'vat' }]]],
      [['대금 지급', [{ text: splitText, field: 'paySplit' }]]],
      [['결제 조건', [ctx.v('payment')]]],
      [['입금 계좌', [ctx.v('bank')]]],
    ] as Array<Array<[string, Inline[]]>>;
    return [
      title('견 적 서'),
      {
        id: 'parties',
        type: 'masthead',
        // 회사 앞이면 귀중, 담당자 앞이면 귀하
        to: [ctx.v('clientName', '고객사'), ...(contact ? [] : [{ text: ' 귀중' }])],
        lines: [
          ...(contact ? [[ctx.v('clientContact'), { text: ' 귀하' }]] : []),
          tag('견적번호', [ctx.v('docNo')]),
          tag('견 적 일', [ctx.v('date')]),
          tag('유효기간', ctx.t('{{validUntil|견적일로부터 30일}}')),
        ],
        party: formGroup('공\n급\n자', [
          [['등록번호', [ctx.v('supBizNo')]]],
          [['상호', [ctx.v('supName', '상호')]], ['대표자', [ctx.v('supCeo')], 'seal']],
          [['주소', [ctx.v('supAddr')]]],
          [['담당', [ctx.v('supManager')]], ['연락처', [ctx.v('supTel')]]],
          [['이메일', [ctx.v('supEmail')]]],
        ]),
      },
      para(ctx, 'greeting', '아래와 같이 견적합니다.'),
      amountRow('합계 금액', t.total, mode),
      itemsTable(ctx, 'items', 'items', { numbered: true, extra: itemExtra, foot, fill: true, join: true }),
      form('terms', [formGroup('견적\n조건', terms), ...(ctx.has('note') ? [formGroup('', [[['특기 사항', [ctx.v('note')]]]])] : [])]),
      note(ctx, 'terms-note', '※ 견적 범위에 없는 추가 작업이나 사양 변경은 별도로 협의하여 정합니다. 유효기간이 지나면 금액이 바뀔 수 있습니다.'),
    ];
  },
  validate: (v) => [
    ...dateOrder(v, 'date', 'validUntil', 'validUntil', '유효기간이 견적일보다 빠릅니다'),
    ...(numOf(v, 'discount') > 0 && numOf(v, 'discount') >= totals(Array.isArray(v.items) ? (v.items as Array<Record<string, string>>) : [], 'qty', 'price', 'none').total
      ? [{ level: 'warning' as const, field: 'discount', message: '할인 금액이 품목 합계보다 크거나 같아요' }]
      : []),
  ],
};

/* ══════════════════════════════════════════════
 * 2. 발주서
 * ══════════════════════════════════════════════ */

export const purchaseOrder: TemplateDef = {
  id: 'purchase-order',
  name: '발주서',
  category: 'trade',
  summary: '공급업체에 보내는 주문서. 발주처 정보, 품목 금액 합산, 납기와 납품 장소, 검수와 결제 조건까지',
  about: [
    '품목별 금액, 공급가액, 부가세, 합계를 자동 계산',
    '납기, 납품 장소, 검수, 결제 조건을 조항으로 정리',
    '불량과 납기 지연 때 처리 방법을 기본 문안으로 넣어 둡니다',
    '발주처 표가 오른쪽 위에 들어가고, 회사 직인을 등록하면 대표자 이름 옆에 찍혀요',
  ],
  risk: 'low',
  layout: 'form',
  company: { name: 'buyName', ceo: 'buyCeo', bizNo: 'buyBizNo', addr: 'buyAddr', tel: 'buyTel' },
  fields: [
    F.date('date', '발주일', { required: true, group: '발주' }),
    F.text('docNo', '발주번호', { group: '발주', placeholder: 'PO-2026-014' }),
    F.date('dueDate', '납기일', { required: true, group: '발주' }),
    F.text('place', '납품 장소', { group: '발주', placeholder: '본사 3층 창고' }),
    F.select('vat', '부가세', VAT_OPTIONS, { group: '발주' }),

    F.text('buyName', '발주처 상호', { required: true, group: '거래처' }),
    F.bizno('buyBizNo', '발주처 사업자등록번호', { group: '거래처', placeholder: '123-45-67890' }),
    F.text('buyCeo', '발주처 대표자', { group: '거래처' }),
    F.text('buyAddr', '발주처 주소', { group: '거래처' }),
    F.text('buyManager', '발주 담당자', { group: '거래처' }),
    F.phone('buyTel', '발주처 연락처', { group: '거래처' }),
    F.text('venName', '공급업체 상호', { required: true, group: '거래처' }),
    F.text('venManager', '공급업체 담당자', { group: '거래처', placeholder: '최민재 과장' }),
    F.phone('venTel', '공급업체 연락처', { group: '거래처' }),

    F.items('items', '발주 품목', itemCols, { required: true, group: '품목', emptyRows: 3 }),

    F.text('inspect', '검수', { group: '조건', default: '납품 후 3영업일 이내' }),
    F.text('payment', '결제 조건', { group: '조건', default: '검수 후 익월 10일 현금' }),
    F.area('note', '특기 사항', { group: '조건' }),
  ],
  build(ctx) {
    const mode = String(ctx.values.vat ?? 'separate');
    const t = totals(ctx.items('items'), 'qty', 'price', mode);
    const contact = ctx.has('venManager');
    return [
      title('발 주 서'),
      {
        id: 'parties',
        type: 'masthead',
        to: [ctx.v('venName', '공급업체'), ...(contact ? [] : [{ text: ' 귀중' }])],
        lines: [
          ...(contact ? [[ctx.v('venManager'), { text: ' 귀하' }]] : []),
          tag('발주번호', [ctx.v('docNo')]),
          tag('발 주 일', [ctx.v('date')]),
          ...(ctx.has('venTel') ? [tag('연 락 처', [ctx.v('venTel')])] : []),
        ],
        party: formGroup('발\n주\n처', [
          [['등록번호', [ctx.v('buyBizNo', '사업자등록번호')]]],
          [['상호', [ctx.v('buyName', '상호')]], ['대표자', [ctx.v('buyCeo', '대표자')], 'seal']],
          [['주소', [ctx.v('buyAddr', '주소')]]],
          [['담당', [ctx.v('buyManager', '담당자')]], ['연락처', [ctx.v('buyTel', '연락처')]]],
        ]),
      },
      para(ctx, 'intro', '아래와 같이 발주하오니 납기 안에 납품하여 주시기 바랍니다.'),
      amountRow('발주 금액', t.total, mode),
      itemsTable(ctx, 'items', 'items', { numbered: true, extra: itemExtra, foot: totalsFoot(t, mode), fill: true, join: true }),
      form('terms', [
        formGroup('발주\n조건', [
          [['납기일', [ctx.v('dueDate')]], ['부가세', [{ text: vatLabel(mode), field: 'vat' }]]],
          [['납품 장소', [ctx.v('place')]]],
          [['검수', [ctx.v('inspect')]]],
          [['결제 조건', [ctx.v('payment')]]],
          ...(ctx.has('note') ? [[bodyCell(ctx, '특기 사항', 'note')]] : []),
        ]),
      ]),
      note(ctx, 'terms-note', '※ 불량이나 규격 차이는 공급업체가 즉시 교환하며, 납기 지연이 예상되면 미리 알리고 협의합니다.'),
    ];
  },
  validate: (v) => dateOrder(v, 'date', 'dueDate', 'dueDate', '납기일이 발주일보다 빠릅니다'),
};

/* ══════════════════════════════════════════════
 * 3. 청구서
 * ══════════════════════════════════════════════ */

export const invoice: TemplateDef = {
  id: 'invoice',
  name: '청구서',
  category: 'trade',
  summary: '청구 근거, 내역, 합계, 입금 계좌, 지급 기한을 빠짐없이 담은 대금 청구서',
  about: [
    '내역 합계, 부가세, 청구 금액을 자동 계산하고 한글 금액도 표기',
    '청구 근거(계약명)와 기간을 적는 칸이 있어 정산이 깔끔해요',
    '입금 계좌와 지급 기한을 내역표 바로 아래 한 묶음으로 보여 줘요',
    '지급 기한이 청구일보다 빠르면 알려 줍니다',
  ],
  risk: 'low',
  layout: 'form',
  fields: [
    F.date('date', '청구일', { required: true, group: '청구' }),
    F.text('docNo', '청구번호', { group: '청구', placeholder: 'INV-2026-031' }),
    F.text('clientName', '청구 대상', { required: true, group: '청구' }),
    F.text('basis', '청구 근거', { group: '청구', placeholder: '2026년 유지보수 계약' }),
    F.date('dueDate', '지급 기한', { required: true, group: '청구' }),
    F.select('vat', '부가세', VAT_OPTIONS, { group: '청구' }),

    F.items(
      'items',
      '청구 내역',
      [
        col('name', '내역', 'text', { width: 34, required: true }),
        col('period', '기간, 일자', 'text', { width: 18, align: 'center' }),
        col('qty', '수량', 'number', { width: 9, required: true }),
        col('price', '단가', 'money', { width: 16, required: true }),
      ],
      { required: true, group: '내역', emptyRows: 3 }
    ),

    F.text('bank', '입금 은행', { group: '입금 정보' }),
    F.text('account', '계좌번호', { group: '입금 정보' }),
    F.text('holder', '예금주', { group: '입금 정보' }),

    F.text('supName', '청구인 상호', { required: true, group: '청구인' }),
    F.bizno('supBizNo', '사업자등록번호', { group: '청구인', placeholder: '123-45-67890' }),
    F.text('supCeo', '대표자', { group: '청구인' }),
    F.text('supAddr', '주소', { group: '청구인' }),
    F.phone('supTel', '연락처', { group: '청구인' }),
    F.area('note', '비고', { group: '청구인' }),
  ],
  build(ctx) {
    const mode = String(ctx.values.vat ?? 'separate');
    const t = totals(ctx.items('items'), 'qty', 'price', mode);
    return [
      title('청 구 서'),
      form('meta', [
        formGroup('', [
          [['수신', [ctx.v('clientName', '청구 대상'), { text: ' 귀하' }]], ['청구번호', [ctx.v('docNo')]]],
          [['청구 근거', [ctx.v('basis')]], ['청구일', [ctx.v('date')]]],
        ]),
      ]),
      para(ctx, 'intro', '아래와 같이 청구하오니 지급 기한까지 입금하여 주시기 바랍니다.'),
      amountRow('청구 금액', t.total, mode),
      itemsTable(ctx, 'items', 'items', { numbered: true, extra: [{ label: '금액', width: 16, value: lineAmount('qty', 'price') }], foot: totalsFoot(t, mode), fill: true, join: true }),
      form('bank', [
        formGroup('입금\n안내', [
          [['은행', [ctx.v('bank', '은행')]], ['예금주', [ctx.v('holder')]]],
          [['계좌번호', [ctx.v('account')]], ['지급 기한', [ctx.v('dueDate')]]],
          ...(ctx.has('note') ? [[bodyCell(ctx, '비고', 'note')]] : []),
        ]),
      ]),
      note(ctx, 'notice', '※ 입금자명은 상호로 적어 주세요. 청구 내용에 이의가 있으면 지급 기한 전까지 알려 주시기 바랍니다.'),
      issuerSignature(ctx, 'date', 'supName', 'supCeo', [
        ...(ctx.has('supAddr') ? [ctx.v('supAddr'), { text: '\n' }] : []),
        { text: '사업자등록번호 ' },
        ctx.v('supBizNo'),
        ...(ctx.has('supTel') ? [{ text: ', 연락처 ' }, ctx.v('supTel')] : []),
      ]),
    ];
  },
  validate: (v) => dateOrder(v, 'date', 'dueDate', 'dueDate', '지급 기한이 청구일보다 빠릅니다'),
};

/* ══════════════════════════════════════════════
 * 4. 용역계약서
 * ══════════════════════════════════════════════ */

const PAY_PLANS: Array<[string, string]> = [
  ['split2', '선금과 잔금'],
  ['split3', '선금, 중도금, 잔금'],
  ['once', '완료 후 일시 지급'],
];

/** 회차별 [이름, 지급 시기, 비율] */
/** 비율을 비우면 NaN으로 두고 손으로 쓸 빈칸으로 보여 준다 */
const pctOf = (v: Values, id: string) => (String(v[id] ?? '').trim() ? numOf(v, id) : NaN);

function payPlan(v: Values): Array<[string, string, number]> {
  const adv = pctOf(v, 'advancePct');
  const mid = pctOf(v, 'midPct');
  if (v.payPlan === 'once') return [['일시금', '최종 검수 완료 후', 100]];
  if (v.payPlan === 'split3') return [['선금', '계약 체결 후', adv], ['중도금', '중간 산출물 검수 후', mid], ['잔금', '최종 검수 완료 후', 100 - adv - mid]];
  return [['선금', '계약 체결 후', adv], ['잔금', '최종 검수 완료 후', 100 - adv]];
}

export const serviceContract: TemplateDef = {
  id: 'service-contract',
  name: '용역계약서',
  category: 'trade',
  summary: '용역 범위와 산출물, 대금 지급 회차, 검수, 지체상금, 지식재산권, 하자보수까지 갖춘 계약서',
  about: [
    '계약 금액을 한글과 숫자로, 부가세 포함 총액까지 표기',
    '선금, 중도금, 잔금 비율을 고르면 회차별 금액표를 자동으로 만듭니다',
    '검수 기간, 지체상금률, 하자보수 기간, 지식재산권 귀속을 선택형으로',
    '비율 합계, 완료일 순서를 확인하고 계약 전 법률 검토를 권해요',
  ],
  risk: 'high',
  fields: [
    F.text('clientName', '발주자(갑) 상호', { required: true, group: '당사자' }),
    F.text('clientCeo', '갑 대표자', { group: '당사자' }),
    F.text('clientAddr', '갑 주소', { group: '당사자' }),
    F.text('vendorName', '수급인(을) 상호', { required: true, group: '당사자' }),
    F.text('vendorCeo', '을 대표자', { group: '당사자' }),
    F.text('vendorAddr', '을 주소', { group: '당사자' }),

    F.text('project', '용역명', { required: true, group: '용역', placeholder: '브랜드 홈페이지 구축' }),
    F.area('scope', '용역 범위', { required: true, group: '용역', placeholder: '정보 구조 설계\nUI 디자인 10페이지\n반응형 퍼블리싱', hint: '줄마다 하나씩' }),
    F.area('deliverables', '산출물', { group: '용역', placeholder: '디자인 원본 파일\n소스코드 일체\n운영 매뉴얼' }),
    F.date('start', '착수일', { required: true, group: '용역' }),
    F.date('end', '완료일', { required: true, group: '용역' }),

    F.money('amount', '계약 금액(부가세 별도)', { required: true, group: '대금' }),
    F.select('payPlan', '지급 방식', PAY_PLANS, { group: '대금' }),
    F.num('advancePct', '선금 비율(%)', { group: '대금', default: '30', showIf: (v) => v.payPlan !== 'once' }),
    F.num('midPct', '중도금 비율(%)', { group: '대금', default: '30', showIf: (v) => v.payPlan === 'split3' }),
    F.num('payDays', '청구 후 지급 기한(일)', { group: '대금', default: '14' }),

    F.num('inspectDays', '검수 기간(일)', { group: '조건', default: '7' }),
    F.select('ip', '지식재산권', [['client', '대금 완납 시 발주자에게 귀속'], ['vendor', '수급인에게 두고 발주자에게 사용권']], { group: '조건' }),
    F.select('delayRate', '지체상금률', [['0.1', '1일 0.1%'], ['0.25', '1일 0.25%'], ['0.05', '1일 0.05%']], { group: '조건' }),
    F.select('warranty', '하자보수 기간', [['6', '6개월'], ['3', '3개월'], ['12', '1년'], ['0', '두지 않음']], { group: '조건' }),
    F.text('court', '관할 법원', { group: '조건', default: '서울중앙지방법원' }),
    F.date('signDate', '계약일', { required: true, group: '서명' }),
  ],
  build(ctx) {
    const v = ctx.values;
    const amount = numOf(v, 'amount');
    const vat = Math.floor(amount * 0.1);
    const plan = payPlan(v);
    const warranty = String(v.warranty ?? '6');
    const art = articles(ctx, 's');
    const scope = splitLines(ctx.s('scope'));
    const outs = splitLines(ctx.s('deliverables'));

    const pctRuns = (p: number): Inline[] => (Number.isFinite(p) ? [{ text: `${formatNumber(p)}%` }] : [{ text: '[비율]', placeholder: true, blank: 2.5 }, { text: '%' }]);
    const planRows = plan.map(([name, when, pct]) => [
      name,
      when,
      pctRuns(pct),
      amount > 0 && Number.isFinite(pct) ? [{ text: formatWon(Math.round((amount * pct) / 100)) }] : [{ text: '[자동 계산]', placeholder: true }],
    ]);

    return [
      title('용역계약서'),
      para(ctx, 'intro', '{{clientName|발주자}}(이하 "갑"이라 한다)과 {{vendorName|수급인}}(이하 "을"이라 한다)은 {{project}}(이하 "본 용역"이라 한다)에 관하여 다음과 같이 계약을 체결한다.'),
      form('overview', [
        formGroup('계약\n개요', [
          [['용역명', [ctx.v('project')]]],
          [['계약 금액', amount > 0 ? [{ text: `${amountInWords(amount)}  부가세 별도`, field: 'amount' }] : [ctx.v('amount', '계약 금액')]]],
          [['계약 기간', ctx.t('{{start|착수일}}부터 {{end|완료일}}까지')]],
          [['대금 지급', plan.flatMap(([n, , p], i) => [{ text: `${i ? ', ' : ''}${n} `, field: 'payPlan' }, ...pctRuns(p)])], ['하자보수', [{ text: warranty === '0' ? '두지 않음' : `검수 후 ${warranty === '12' ? '1년' : `${warranty}개월`}`, field: 'warranty' }]]],
          [['검수 기간', ctx.t('인도 후 {{inspectDays}}일 이내')], ['지체상금', [{ text: `1일 ${String(v.delayRate ?? '0.1')}%`, field: 'delayRate' }]]],
        ]),
      ]),

      ...art('purpose', '목적', '이 계약은 갑이 을에게 본 용역을 맡기고 을이 이를 수행함에 있어 필요한 권리와 의무를 정함을 목적으로 한다.'),
      ...art('scope', '용역의 내용', [
        '을이 수행할 용역의 범위는 다음 각 호와 같다.',
        scope.length ? scope : ['{{scope|용역 범위}}'],
        ...(outs.length ? [`을은 다음 산출물을 갑에게 인도한다: ${outs.join(', ')}`] : []),
        '용역 범위를 바꾸려는 경우 양 당사자가 서면으로 합의하며, 그에 따라 기간과 금액을 조정할 수 있다.',
      ]),
      ...art('term', '계약기간', '계약기간은 {{start}}부터 {{end}}까지로 한다.'),
      ...art('amount', '계약금액', [
        amount > 0
          ? `계약금액은 ${amountInWords(amount)}으로 하며, 부가가치세 ${formatWon(vat)}은 별도로 한다(총 ${formatWon(amount + vat)}).`
          : '계약금액은 {{amount|계약 금액}}으로 하며, 부가가치세는 별도로 한다.',
        '계약금액에는 본 용역 수행에 필요한 인건비, 경비 등 일체의 비용이 포함된다.',
      ]),
      ...art('pay', '대금의 지급', ['갑은 다음과 같이 대금을 지급한다(부가가치세 별도).']),
      table('pay-table', ['회차', '지급 시기', '비율', '금액'], planRows, {
        widths: [16, 38, 14, 32],
        align: ['center', 'left', 'center', 'right'],
        foot: [{ label: '합계', value: won(amount, 'amount', '계약 금액') }],
      }),
      {
        id: 's-pay-more',
        type: 'list',
        circled: true,
        start: 2,
        items: [
          '을이 세금계산서를 발행하여 대금을 청구하면 갑은 청구일로부터 {{payDays}}일 이내에 을이 지정한 계좌로 지급한다.',
          '갑이 지급을 지체한 경우 지체한 금액에 대하여 연 6%의 지연이자를 더하여 지급한다.',
        ].map((x) => ctx.t(x)),
      } as Block,
      ...art('coop', '갑의 협조', '갑은 을이 본 용역을 수행하는 데 필요한 자료와 정보를 제때 제공하고, 의사결정과 검토 의견을 지체 없이 전달한다. 갑의 사정으로 일정이 늦어진 경우 그 기간만큼 계약기간을 연장한다.'),
      ...art('duty', '을의 의무', [
        '을은 관계 법령과 이 계약에 따라 성실히 용역을 수행하며, 진행 상황을 갑에게 정기적으로 알린다.',
        '을은 갑의 사전 서면 동의 없이 본 용역의 전부 또는 주요 부분을 제3자에게 재위탁하지 않는다.',
      ]),
      ...art('inspect', '검수', [
        '을이 산출물을 인도하면 갑은 {{inspectDays}}일 이내에 검수하고 그 결과를 서면으로 알린다.',
        '검수 결과 보완이 필요한 경우 을은 지체 없이 보완하여 다시 검수를 받는다.',
        '갑이 정한 기간 안에 검수 결과를 알리지 않으면 검수에 합격한 것으로 본다.',
      ]),
      ...art(
        'delay',
        '지체상금',
        `을이 계약기간 안에 용역을 완료하지 못한 경우 지체일수 1일마다 계약금액의 ${String(v.delayRate ?? '0.1')}%를 지체상금으로 갑에게 지급한다. 다만, 천재지변이나 갑의 책임 있는 사유로 늦어진 경우에는 그러하지 아니하며, 지체상금 총액은 계약금액의 10%를 넘지 않는다.`
      ),
      ...art(
        'ip',
        '지식재산권',
        v.ip === 'vendor'
          ? ['본 용역으로 만든 산출물의 지식재산권은 을에게 있다.', '갑은 대금을 모두 지급한 때부터 산출물을 본 용역의 목적 범위에서 기간 제한 없이 사용할 수 있다.']
          : [
              '본 용역으로 만든 산출물의 지식재산권은 갑이 대금을 모두 지급한 때 갑에게 귀속된다.',
              '을이 용역 전부터 보유하던 기술과 도구의 권리는 을에게 남으며, 갑은 산출물 사용에 필요한 범위에서 이를 무상으로 사용할 수 있다.',
            ]
      ),
      ...art('secret', '비밀유지', '양 당사자는 이 계약과 관련하여 알게 된 상대방의 업무상 비밀을 계약기간 중은 물론 계약이 끝난 후 3년간 제3자에게 누설하거나 본 용역 외의 목적으로 사용하지 않는다.'),
      ...(warranty === '0'
        ? []
        : art(
            'warranty',
            '하자보수',
            `을은 최종 검수일로부터 ${warranty === '12' ? '1년' : `${warranty}개월`} 동안 산출물에서 발견된 하자를 무상으로 보수한다. 다만, 갑의 임의 변경이나 사용상 과실로 생긴 하자는 그러하지 아니하다.`
          )),
      ...art('terminate', '계약의 해제 및 해지', [
        '어느 한쪽이 이 계약을 위반하고 상대방으로부터 14일 이상의 기간을 정한 시정 요구를 받고도 고치지 않으면 상대방은 계약을 해제하거나 해지할 수 있다.',
        '어느 한쪽에게 파산, 회생 절차 개시, 어음, 수표 부도 등 계약을 이행하기 어려운 사유가 생긴 경우 상대방은 즉시 계약을 해지할 수 있다.',
        '계약이 해지된 경우 갑은 해지일까지 을이 수행한 부분에 대한 대금을 정산하여 지급한다.',
      ]),
      ...art('damage', '손해배상', '어느 한쪽이 이 계약을 위반하여 상대방에게 손해를 입힌 경우 그 손해를 배상한다. 다만, 고의나 중대한 과실이 없는 한 배상액은 계약금액을 넘지 않는다.'),
      ...art('dispute', '분쟁 해결', '이 계약과 관련한 분쟁은 양 당사자가 협의하여 해결하되, 협의가 이루어지지 않으면 {{court}}을 제1심 관할 법원으로 한다.'),
      ...art('etc', '기타', '이 계약에 정하지 않은 사항은 양 당사자가 협의하여 정하며, 협의가 되지 않으면 민법 등 관계 법령과 일반 상관례에 따른다.'),

      para(ctx, 'copies', '이 계약의 성립을 증명하기 위하여 계약서 2부를 작성하여 갑과 을이 서명 또는 날인한 후 각 1부씩 보관한다.'),
      signature(ctx, 'signDate', [
        { title: '갑(발주자)', lines: [['상호', 'clientName'], ['대표자', 'clientCeo'], ['주소', 'clientAddr']] },
        { title: '을(수급인)', lines: [['상호', 'vendorName'], ['대표자', 'vendorCeo'], ['주소', 'vendorAddr']] },
      ]),
    ];
  },
  validate(v) {
    const out: Issue[] = [];
    const d = daysBetween(String(v.start ?? ''), String(v.end ?? ''));
    if (Number.isFinite(d) && d < 0) out.push({ level: 'error', field: 'end', message: '완료일이 착수일보다 앞섭니다' });
    const last = payPlan(v).at(-1)?.[2] ?? 100;
    if (v.payPlan !== 'once' && last <= 0) out.push({ level: 'error', field: 'advancePct', message: '선금과 중도금 비율 합이 100%를 넘습니다' });
    if (v.payPlan !== 'once' && numOf(v, 'advancePct') > 50) out.push({ level: 'info', field: 'advancePct', message: '선금이 50%를 넘으면 선금 보증을 함께 받는 경우가 많아요' });
    return out;
  },
};

/* ══════════════════════════════════════════════
 * 5. 업무위임장
 * ══════════════════════════════════════════════ */

export const powerOfAttorney: TemplateDef = {
  id: 'power-of-attorney',
  name: '위임장',
  category: 'trade',
  summary: '대리인에게 관공서 제출, 서류 발급 같은 업무를 맡길 때 쓰는 위임장. 위임 범위와 기간을 분명히',
  about: [
    '위임인과 대리인을 나눠 신원을 분명히 적어요',
    '위임 업무를 항목별로 적어 범위 밖 행위를 막습니다',
    '위임 기간이 거꾸로 들어가면 알려 줘요',
    '제출처에 따라 필요한 첨부 서류를 안내 문구로 넣었습니다',
  ],
  risk: 'high',
  layout: 'form',
  fields: [
    F.text('principal', '위임인(상호 또는 성명)', { required: true, group: '위임인' }),
    F.text('principalCeo', '대표자', { group: '위임인', hint: '개인이면 비워 두세요' }),
    F.text('principalId', '사업자등록번호 또는 생년월일', { group: '위임인' }),
    F.text('principalAddr', '주소', { group: '위임인' }),
    F.phone('principalTel', '연락처', { group: '위임인' }),

    F.text('agentName', '대리인 성명', { required: true, group: '대리인' }),
    F.date('agentBirth', '대리인 생년월일', { group: '대리인' }),
    F.text('agentAddr', '대리인 주소', { group: '대리인' }),
    F.phone('agentTel', '대리인 연락처', { group: '대리인' }),
    F.text('relation', '위임인과의 관계', { group: '대리인', placeholder: '직원' }),

    F.area('tasks', '위임 업무', { required: true, group: '위임 내용', placeholder: '법인 등기사항증명서 발급\n사업자등록 정정 신고서 제출', hint: '줄마다 하나씩' }),
    F.text('submitTo', '제출처', { group: '위임 내용', placeholder: '마포세무서' }),
    F.date('from', '위임 시작일', { group: '위임 내용' }),
    F.date('to', '위임 종료일', { group: '위임 내용' }),
    F.date('signDate', '작성일', { required: true, group: '서명' }),
  ],
  build(ctx) {
    const firm = ctx.has('principalCeo');
    return [
      title('위 임 장'),
      form('people', [
        formGroup('위임인', [
          [[firm ? '상호' : '성명', [ctx.v('principal', '상호 또는 성명')]], ...(firm ? [['대표자', [ctx.v('principalCeo')]] as [string, Inline[]]] : [])],
          [[firm ? '등록번호' : '생년월일', [ctx.v('principalId', '등록번호 또는 생년월일')]], ['연락처', [ctx.v('principalTel', '연락처')]]],
          [['주소', [ctx.v('principalAddr', '주소')]]],
        ]),
        formGroup('대리인', [
          [['성명', [ctx.v('agentName', '성명')]], ['생년월일', [ctx.v('agentBirth', '생년월일')]]],
          [['관계', [ctx.v('relation', '위임인과의 관계')]], ['연락처', [ctx.v('agentTel', '연락처')]]],
          [['주소', [ctx.v('agentAddr', '주소')]]],
        ]),
      ]),
      para(ctx, 'task-intro', '위임인은 위 대리인에게 아래 업무에 관한 일체의 권한을 위임합니다.', 'center'),
      form('tasks', [
        formGroup('', [
          [bodyCell(ctx, '위임 사항', 'tasks', 34, '1.')],
          [['제출처', [ctx.v('submitTo')]]],
          [['위임 기간', ctx.t('{{from|시작일}}부터 {{to|종료일}}까지')]],
          [
            textCell(
              ctx,
              '위임 조건',
              [
                '대리인은 위 위임 사항 외의 행위를 할 수 없으며, 위임받은 권한을 다른 사람에게 다시 위임할 수 없습니다.',
                '위임 기간이 지나면 이 위임장은 효력을 잃으며, 위임인은 대리인이 위임 범위 안에서 한 행위에 책임을 집니다.',
              ],
              { mark: '1.' }
            ),
          ],
        ]),
      ]),
      note(ctx, 'attach', '※ 제출처에 따라 위임인의 신분증 사본, 인감증명서 또는 사용인감계를 함께 내야 할 수 있습니다. 대리인은 본인 신분증을 지참하세요.'),
      signature(
        ctx,
        'signDate',
        [{ title: '위임인', self: firm, lines: firm ? [['상호', 'principal'], ['대표자', 'principalCeo']] : [['위임인', 'principal']] }],
        ctx.has('submitTo') ? [ctx.v('submitTo'), { text: ' 귀중' }] : undefined
      ),
    ];
  },
  validate: (v) => dateOrder(v, 'from', 'to', 'to', '위임 종료일이 시작일보다 빠릅니다'),
};

export const TRADE = [quotation, purchaseOrder, invoice, serviceContract, powerOfAttorney];

/* ── 예시 값 ──────────────────────────────────── */

export const TRADE_SAMPLES: Record<string, Values> = {
  quotation: {
    date: '2026-12-22', docNo: 'Q-2026-118', clientName: '한빛디자인', clientContact: '김하늘 팀장', validUntil: '2027-01-21',
    supName: '새벽솔루션', supBizNo: '220-81-62517', supCeo: '박서준', supAddr: '서울특별시 마포구 월드컵로 12', supTel: '0212345678',
    items: [
      { name: '브랜드 홈페이지 기획', spec: '10페이지', qty: '1', unit: '식', price: '1500000' },
      { name: 'UI 디자인', spec: '반응형', qty: '10', unit: '페이지', price: '180000' },
      { name: '퍼블리싱', spec: 'HTML/CSS', qty: '10', unit: '페이지', price: '120000' },
      { name: '유지보수', spec: '월 정액', qty: '3', unit: '개월', price: '300000' },
    ],
    discount: '200000', delivery: '계약 후 6주', paySplit: '3070', payment: '세금계산서 발행 후 14일 이내 현금 결제',
    supManager: '이도윤 매니저', supEmail: 'sales@saebyeok.co.kr', bank: '국민은행 123456-01-234567 (예금주 새벽솔루션)',
  },
  'purchase-order': {
    date: '2026-12-22', docNo: 'PO-2026-044', dueDate: '2027-01-05', place: '본사 3층 창고',
    buyName: '새벽솔루션', buyBizNo: '220-81-62517', buyCeo: '박서준', buyAddr: '서울특별시 마포구 월드컵로 12', buyTel: '0212345678', buyManager: '정하은', venName: '동방사무기기', venManager: '최민재 과장', venTel: '0233334444',
    items: [
      { name: '사무용 의자', spec: '메시', qty: '12', unit: '개', price: '189000' },
      { name: '모니터 암', spec: '듀얼', qty: '12', unit: '개', price: '64000' },
      { name: '데스크 매트', spec: '900x400', qty: '12', unit: '개', price: '18000' },
    ],
  },
  invoice: {
    date: '2026-12-22', docNo: 'INV-2026-207', dueDate: '2027-01-10', clientName: '한빛디자인', basis: '2026년 홈페이지 유지보수 계약',
    supName: '새벽솔루션', supBizNo: '220-81-62517', supCeo: '박서준', supAddr: '서울특별시 마포구 월드컵로 12', supTel: '0212345678', bank: '가상은행', account: '000-0000-0000-00', holder: '새벽솔루션',
    items: [
      { name: '홈페이지 유지보수', period: '2026년 12월', qty: '1', price: '300000' },
      { name: '추가 페이지 제작', period: '12월 15일', qty: '2', price: '250000' },
    ],
  },
  'service-contract': {
    clientName: '한빛디자인', clientCeo: '김하늘', clientAddr: '서울특별시 성동구 성수이로 77',
    vendorName: '새벽솔루션', vendorCeo: '박서준', vendorAddr: '서울특별시 마포구 월드컵로 12',
    project: '브랜드 홈페이지 구축', scope: '정보 구조 설계\nUI 디자인 10페이지\n반응형 퍼블리싱', deliverables: '디자인 원본 파일\n소스코드 일체\n운영 매뉴얼',
    start: '2027-01-05', end: '2027-02-27', amount: '6000000', payPlan: 'split2', advancePct: '30', signDate: '2026-12-22',
  },
  'power-of-attorney': {
    principal: '새벽솔루션', principalCeo: '박서준', principalId: '220-81-62517', principalAddr: '서울특별시 마포구 월드컵로 12', principalTel: '0212345678',
    agentName: '정하은', agentBirth: '1994-07-02', agentTel: '01034567890', relation: '직원(경영지원팀)', agentAddr: '서울특별시 서대문구 연희로 30',
    tasks: '법인 등기사항증명서 발급\n사업자등록 정정 신고서 제출', submitTo: '마포세무서', from: '2026-12-22', to: '2027-01-31', signDate: '2026-12-22',
  },
};
