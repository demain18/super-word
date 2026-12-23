import type { Issue, ItemRow, TemplateDef, Values } from '../types';
import { formatDecimal, formatWon, parseNumber } from '../format';
import { barText, flowGrid } from '../diagram';
import {
  F,
  approval,
  articles,
  bodyCell,
  chapter,
  circled,
  col,
  form,
  formGroup,
  itemsTable,
  lines,
  note,
  numOf,
  para,
  section,
  sumCol,
  table,
  title,
} from './kit';

const rowsOf = (v: Values, id: string): ItemRow[] => (Array.isArray(v[id]) ? (v[id] as ItemRow[]) : []).filter((r) => Object.values(r).some((x) => String(x ?? '').trim()));
const trim = (s: unknown) => String(s ?? '').trim();
const CIRCLED = '①②③④⑤⑥⑦⑧⑨⑩⑪⑫⑬⑭⑮⑯⑰⑱⑲⑳';

/* ══════════════════════════════════════════════
 * 1. 표준운영절차서(SOP)
 * ══════════════════════════════════════════════ */

export const sop: TemplateDef = {
  id: 'sop',
  name: '표준운영절차서(SOP)',
  category: 'ops',
  summary: '목적, 적용 범위, 역할과 책임, 단계별 절차, 이상 발생 시 조치, 관련 기록, 개정 이력을 갖춘 절차서',
  about: [
    '단계마다 수행자, 방법, 산출물, 소요 시간을 표로 고정',
    '역할과 책임을 따로 정리해 누가 무엇을 하는지 분명해요',
    '이상 발생 시 조치와 개정 이력을 기본으로 포함',
    '수행자가 빈 단계가 있으면 알려 줍니다',
  ],
  risk: 'low',
  fields: [
    F.text('procName', '절차명', { required: true, group: '문서 정보', placeholder: '신규 고객 계정 개설' }),
    F.text('docNo', '문서번호', { group: '문서 정보', placeholder: 'SOP-CS-001' }),
    F.text('version', '버전', { group: '문서 정보', default: '1.0' }),
    F.text('owner', '주관 부서', { group: '문서 정보' }),
    F.date('effective', '시행일', { group: '문서 정보' }),
    F.area('purpose', '목적', { required: true, group: '개요', hint: '이 절차가 왜 필요한지 1~2문장' }),
    F.text('scope', '적용 범위', { group: '개요', placeholder: '고객지원팀의 모든 신규 계정 요청' }),
    F.items(
      'roles',
      '역할과 책임',
      [col('role', '역할', 'text', { width: 22, required: true }), col('who', '담당', 'text', { width: 22 }), col('duty', '책임', 'text', { width: 56 })],
      { group: '역할', emptyRows: 3 }
    ),
    F.items(
      'steps',
      '절차',
      [
        col('step', '단계', 'text', { width: 18, required: true }),
        col('actor', '수행자', 'text', { width: 13, align: 'center' }),
        col('how', '방법과 기준', 'text', { width: 37 }),
        col('output', '산출물', 'text', { width: 16 }),
        col('time', '소요', 'text', { width: 9, align: 'center' }),
      ],
      { required: true, group: '절차', emptyRows: 6 }
    ),
    F.area('records', '관련 기록, 양식', { group: '기록', placeholder: '계정 개설 요청서\n고객 정보 확인 체크리스트' }),
  ],
  build(ctx) {
    return [
      approval(['작성', '검토', '승인']),
      title('표준운영절차서'),
      form('meta', [
        formGroup('', [
          [['절차명', [ctx.v('procName')]]],
          [['문서번호', [ctx.v('docNo')]], ['버전', [ctx.v('version')]]],
          [['주관 부서', [ctx.v('owner')]], ['시행일', [ctx.v('effective')]]],
          [bodyCell(ctx, '목적', 'purpose', 14)],
          [['적용 범위', [ctx.v('scope')]]],
        ]),
      ]),
      section('h-3', '1. 역할과 책임'),
      itemsTable(ctx, 'roles', 'roles'),
      section('h-2', '2. 절차 흐름'),
      flowGrid('flow', ctx.items('steps').length ? ctx.items('steps').map((r, i) => ({ name: `${i + 1}. ${trim(r.step)}`, sub: trim(r.actor) || undefined })) : Array.from({ length: 4 }, (_, i) => ({ name: `${i + 1}.`, sub: ' ' })), 'steps'),
      section('h-4', '3. 단계별 절차'),
      itemsTable(ctx, 'steps', 'steps', { numbered: true }),
      note(ctx, 'steps-note', '※ 각 단계는 표의 순서대로 수행하며, 산출물은 다음 단계로 넘기기 전에 수행자가 확인한다.'),
      section('h-5', '4. 이상 발생 시 조치'),
      circled(ctx, 'exception', [
        '절차대로 진행할 수 없는 상황이 생기면 수행자는 즉시 작업을 멈추고 {{owner|주관 부서}} 책임자에게 알린다.',
        '책임자는 원인을 확인하여 임시 조치를 정하고, 처리 결과를 기록으로 남긴다.',
        '같은 문제가 반복되면 절차를 검토하여 개정한다.',
      ]),
      section('h-6', '5. 관련 기록과 양식'),
      ctx.has('records') ? lines(ctx, 'records', 'records') : para(ctx, 'records', '해당 없음'),
      section('h-7', '6. 개정 이력'),
      table('revisions', ['버전', '시행일', '내용', '작성'], [[[ctx.v('version')], [ctx.v('effective')], '제정', ''], ['', '', '', ''], ['', '', '', '']], { widths: [14, 24, 44, 18], align: ['center', 'center', 'left', 'center'] }),
    ];
  },
  validate(v) {
    return rowsOf(v, 'steps').flatMap((r, i): Issue[] => (trim(r.step) && !trim(r.actor) ? [{ level: 'warning', field: 'steps', message: `${i + 1}단계: 수행자가 비어 있어요` }] : []));
  },
};

/* ══════════════════════════════════════════════
 * 2. 업무 프로세스 문서
 * ══════════════════════════════════════════════ */

export const processDoc: TemplateDef = {
  id: 'process-doc',
  name: '업무 프로세스 문서',
  category: 'ops',
  summary: '시작과 종료 조건, 단계별 입력과 산출, 흐름도 한 줄, 누적 리드타임, 담당자별 소요 시간까지 정리하는 문서',
  about: [
    '단계를 적으면 ① 접수 → ② 검토 같은 흐름 한 줄을 자동으로 만듭니다',
    '단계별 소요 시간을 더해 누적, 총 리드타임을 계산',
    '담당자별로 시간을 모아 병목을 보여 줘요',
    '개선 과제를 적는 칸이 있어 업무 개선 보고에도 씁니다',
  ],
  risk: 'low',
  fields: [
    F.text('name', '프로세스명', { required: true, group: '개요', placeholder: '견적 요청 처리' }),
    F.text('owner', '담당 부서', { group: '개요' }),
    F.text('trigger', '시작 조건', { group: '개요', placeholder: '고객 견적 요청 접수' }),
    F.text('finish', '종료 조건', { group: '개요', placeholder: '견적서 발송 완료' }),
    F.items(
      'steps',
      '단계',
      [
        col('step', '단계', 'text', { width: 20, required: true }),
        col('actor', '담당', 'text', { width: 14, align: 'center' }),
        col('input', '입력', 'text', { width: 20 }),
        col('output', '산출', 'text', { width: 20 }),
        col('hours', '시간', 'number', { width: 10 }),
      ],
      { required: true, group: '단계', emptyRows: 6 }
    ),
    F.area('improve', '개선 과제', { group: '개선', placeholder: '견적 단가표를 공유 폴더로 옮겨 검토 시간 단축' }),
  ],
  build(ctx) {
    const rows = ctx.items('steps');
    const total = sumCol(rows, 'hours');
    let acc = 0;
    const cum = rows.map((r) => {
      const h = parseNumber(r.hours);
      acc += Number.isFinite(h) ? h : 0;
      return acc;
    });
    const byActor = new Map<string, { n: number; h: number }>();
    for (const r of rows) {
      const a = trim(r.actor) || '미지정';
      const cur = byActor.get(a) ?? { n: 0, h: 0 };
      cur.n += 1;
      const h = parseNumber(r.hours);
      cur.h += Number.isFinite(h) ? h : 0;
      byActor.set(a, cur);
    }
    const actorRows = [...byActor.entries()].sort((a, b) => b[1].h - a[1].h);
    return [
      title('업무 프로세스 정의서'),
      form('meta', [
        formGroup('', [
          [['프로세스명', [ctx.v('name')]]],
          [['담당 부서', [ctx.v('owner')]], ['단계 수', [{ text: rows.length ? `${rows.length}단계` : '[자동 계산]', placeholder: !rows.length || undefined }]]],
          [['시작 조건', [ctx.v('trigger')]]],
          [['종료 조건', [ctx.v('finish')]]],
          [['총 소요 시간', [{ text: total > 0 ? `${formatDecimal(total)}시간` : '[자동 계산]', bold: total > 0 || undefined, placeholder: !(total > 0) || undefined }]]],
        ]),
      ]),
      section('h-1', '1. 프로세스 흐름'),
      flowGrid(
        'flow',
        [
          { name: '시작', sub: trim(ctx.s('trigger')) || undefined, end: true },
          ...(rows.length ? rows.map((r, i) => ({ name: `${CIRCLED[i] ?? `(${i + 1})`} ${trim(r.step)}`, sub: [trim(r.actor), trim(r.hours) ? `${trim(r.hours)}시간` : ''].filter(Boolean).join(' / ') || undefined })) : Array.from({ length: 5 }, (_, i) => ({ name: CIRCLED[i], sub: ' ' }))),
          { name: '종료', sub: trim(ctx.s('finish')) || undefined, end: true },
        ],
        'steps'
      ),
      section('h-2', '2. 단계별 상세'),
      itemsTable(ctx, 'steps', 'steps', {
        numbered: true,
        extra: [{ label: '누적', width: 9, align: 'right', value: (r) => { const i = rows.indexOf(r as ItemRow); return i >= 0 && cum[i] ? `${formatDecimal(cum[i])}h` : ''; } }],
        foot: [{ label: '총 소요 시간', at: 5, value: [{ text: formatDecimal(total), bold: true }] }],
      }),
      section('h-3', '3. 담당자별 소요 시간'),
      table(
        'actors',
        ['담당', '맡은 단계', '소요 시간', '비중'],
        actorRows.length ? actorRows.map(([a, c]) => [a, `${c.n}단계`, `${formatDecimal(c.h)}시간`, total > 0 ? `${barText((c.h / total) * 100)} ${Math.round((c.h / total) * 100)}%` : '']) : [['', '', '', '']],
        { widths: [26, 20, 20, 34], align: ['center', 'center', 'right', 'left'] }
      ),
      note(ctx, 'actors-note', '※ 비중이 큰 담당자의 단계부터 자동화, 위임, 순서 조정을 검토합니다.'),
      section('h-4', '4. 개선 과제'),
      form('improve', [formGroup('', [[bodyCell(ctx, '', 'improve', 24, '1.')]])]),
    ];
  },
  validate(v) {
    return rowsOf(v, 'steps').flatMap((r, i): Issue[] => (trim(r.step) && !trim(r.actor) ? [{ level: 'info', field: 'steps', message: `${i + 1}단계: 담당이 비어 있어요` }] : []));
  },
};

/* ══════════════════════════════════════════════
 * 3. 구매/조달 규정
 * ══════════════════════════════════════════════ */

export const procurementPolicy: TemplateDef = {
  id: 'procurement-policy',
  name: '구매/조달 규정',
  category: 'ops',
  summary: '구매 요청부터 견적, 업체 선정, 계약, 검수, 대금 지급, 거래처 평가까지 금액 구간별 기준을 정한 규정',
  about: [
    '금액 구간별 필요 견적 수, 계약 방식, 승인자를 표로 정리',
    '수의계약을 허용하는 예외 사유를 조항으로 한정',
    '검수 기한과 이해충돌 방지, 거래처 연 1회 평가 포함',
    '금액 구간이 거꾸로면 알려 줘요',
  ],
  risk: 'low',
  fields: [
    F.text('company', '회사명', { required: true, group: '기본 정보' }),
    F.date('effective', '시행일', { group: '기본 정보' }),
    F.text('dept', '구매 담당 부서', { group: '기본 정보', default: '경영지원팀' }),
    F.num('inspectDays', '검수 기한(납품 후 영업일)', { group: '기본 정보', default: '3' }),
    F.items(
      'tiers',
      '금액 구간별 기준',
      [
        col('min', '금액 이상', 'money', { width: 17 }),
        col('max', '금액 미만', 'money', { width: 17 }),
        col('quotes', '견적 수', 'text', { width: 12, align: 'center' }),
        col('method', '계약 방식', 'text', { width: 30 }),
        col('approver', '승인자', 'text', { width: 16, align: 'center' }),
      ],
      { required: true, group: '기준표', emptyRows: 4 }
    ),
  ],
  build(ctx) {
    const art = articles(ctx, 'p');
    return [
      title('구매 및 조달 규정'),
      approval(['작성', '검토', '승인']),
      form('meta', [
        formGroup('', [
          [['회사명', [ctx.v('company')]], ['시행일', [ctx.v('effective', '시행일')]]],
          [['담당 부서', [ctx.v('dept')]], ['검수 기한', [{ text: `납품 후 ${ctx.s('inspectDays') || '3'}영업일`, field: 'inspectDays' }]]],
        ]),
      ]),
      chapter('ch1', '제1장 총칙'),
      ...art('purpose', '목적', '이 규정은 {{company|회사}}가 물품과 용역을 구매하는 절차와 기준을 정하여 공정하고 경제적인 구매를 함을 목적으로 한다.'),
      ...art('scope', '적용 범위', '이 규정은 회사의 모든 물품 구매, 용역 계약, 임차에 적용한다. 다만, 출장 여비와 일상 경비는 각 해당 규정을 따른다.'),
      ...art('principle', '구매 원칙', [
        '구매는 경쟁을 원칙으로 하며, 품질, 가격, 납기, 사후 지원을 종합하여 업체를 선정한다.',
        '구매 업무는 {{dept}}이 총괄하며, 요청 부서와 검수자는 가능하면 다른 사람으로 한다.',
        '같은 목적의 구매를 나누어 승인 기준이나 견적 의무를 피하지 않는다.',
      ]),
      chapter('ch2', '제2장 구매 절차'),
      ...art('request', '구매 요청', '구매가 필요한 부서는 품명, 규격, 수량, 예상 금액, 필요 시기를 적은 구매요청서를 {{dept}}에 낸다.'),
      ...art('quotes', '견적과 업체 선정', '견적 수, 계약 방식, 승인자는 아래 금액 구간별 기준에 따른다. 금액은 부가가치세를 포함한 총액으로 판단한다.'),
      itemsTable(ctx, 'tiers', 'tiers'),
      ...art('single', '수의계약', [
        '다음 각 호에 해당하는 경우 견적 수와 관계없이 한 업체와 계약할 수 있다. 이 경우 사유를 품의서에 적는다.',
        ['특정 업체만 공급할 수 있는 물품이나 기술인 경우', '기존 설비, 시스템과의 호환을 위하여 같은 업체가 필요한 경우', '긴급한 재해 복구나 사고 대응이 필요한 경우', '공개 견적을 두 번 이상 받았으나 응하는 업체가 없는 경우'],
      ]),
      ...art('contract', '계약', '일정 금액 이상의 구매는 계약서를 작성하며, 계약서에는 품목, 금액, 납기, 검수, 대금 지급, 하자 보증, 지체상금을 포함한다.'),
      ...art('inspect', '검수', [
        '납품이 끝나면 요청 부서는 납품 후 {{inspectDays}}영업일 이내에 수량, 규격, 품질을 확인하고 검수 결과를 기록한다.',
        '검수에 합격하지 못한 물품은 업체에 교환이나 보완을 요구하며, 합격 전에는 대금을 지급하지 않는다.',
      ]),
      ...art('payment', '대금 지급', '대금은 검수 완료와 적격증빙 수령을 확인한 후 계약에서 정한 조건에 따라 지급한다.'),
      chapter('ch3', '제3장 거래처 관리'),
      ...art('vendor', '거래처 평가', '{{dept}}은 연 1회 이상 주요 거래처의 품질, 가격, 납기 준수, 대응을 평가하여 거래 지속 여부를 정한다.'),
      ...art('conflict', '이해충돌 방지', '구매 업무 담당자는 거래처로부터 금품, 향응을 받지 않으며, 본인이나 가족과 이해관계가 있는 업체와의 거래는 사전에 알리고 업무에서 빠진다.'),
      chapter('ch4', '부칙'),
      ...art('effective', '시행일', '이 규정은 {{effective|시행일}}부터 시행한다.'),
      section('rev-h', '제정 및 개정 이력'),
      table('revisions', ['차수', '시행일', '주요 내용', '승인'], [['제정', [ctx.v('effective', '시행일')], '규정 제정', ''], ['', '', '', ''], ['', '', '', '']], {
        widths: [14, 26, 44, 16],
        align: ['center', 'center', 'left', 'center'],
      }),
    ];
  },
  validate(v) {
    return rowsOf(v, 'tiers').flatMap((r, i): Issue[] => {
      const a = parseNumber(r.min);
      const b = parseNumber(r.max);
      return Number.isFinite(a) && Number.isFinite(b) && a >= b ? [{ level: 'warning', field: 'tiers', message: `${i + 1}행: 금액 구간이 거꾸로입니다` }] : [];
    });
  },
};

/* ══════════════════════════════════════════════
 * 4. 자산관리 규정
 * ══════════════════════════════════════════════ */

const CYCLES: Array<[string, string]> = [
  ['연 1회', '연 1회'],
  ['반기 1회', '반기 1회'],
  ['분기 1회', '분기 1회'],
];

export const assetPolicy: TemplateDef = {
  id: 'asset-policy',
  retired: true,
  name: '자산관리 규정',
  category: 'ops',
  summary: '자산 등록 기준, 관리 책임, 대여와 반납, 정기 실사, 분실과 처분 절차에 자산 대장까지 붙인 규정',
  about: [
    '등록 기준 금액, 실사 주기, 관리 부서를 입력값으로 반영',
    '퇴사, 분실, 고장 때 처리 방법을 조항으로 정리',
    '별첨 자산 대장에 취득가액 합계를 자동 계산',
    '등록 기준보다 싼 자산이 대장에 있으면 알려 줘요',
  ],
  risk: 'low',
  fields: [
    F.text('company', '회사명', { required: true, group: '기본 정보' }),
    F.date('effective', '시행일', { group: '기본 정보' }),
    F.text('dept', '관리 부서', { group: '기준', default: '경영지원팀' }),
    F.money('minValue', '등록 기준 금액(이상)', { group: '기준', default: '500000' }),
    F.select('auditCycle', '실사 주기', CYCLES, { group: '기준' }),
    F.items(
      'assets',
      '자산 대장',
      [
        col('code', '자산번호', 'text', { width: 14, align: 'center' }),
        col('name', '자산명', 'text', { width: 24, required: true }),
        col('user', '사용자, 위치', 'text', { width: 18 }),
        col('acquired', '취득일', 'date', { width: 18 }),
        col('price', '취득가액', 'money', { width: 16 }),
      ],
      { group: '자산 대장', emptyRows: 5 }
    ),
  ],
  build(ctx) {
    const art = articles(ctx, 'as');
    const total = sumCol(ctx.items('assets'), 'price');
    return [
      title('자산관리 규정'),
      chapter('ch1', '제1장 총칙'),
      ...art('purpose', '목적', '이 규정은 {{company|회사}} 자산의 취득, 등록, 사용, 처분에 관한 기준을 정하여 자산을 효율적으로 관리하고 손실을 막는 것을 목적으로 한다.'),
      ...art('scope', '관리 대상', [
        '취득가액이 {{minValue}} 이상이고 1년 이상 사용하는 유형자산과 소프트웨어 라이선스를 관리 대상으로 한다.',
        '기준 금액 미만이라도 노트북, 휴대전화 등 정보가 담기는 기기는 관리 대상에 포함한다.',
      ]),
      ...art('owner', '관리 책임', '자산 관리는 {{dept}}이 총괄하며, 자산을 사용하는 사람은 선량한 관리자의 주의로 자산을 보관하고 사용한다.'),
      chapter('ch2', '제2장 등록과 사용'),
      ...art('register', '등록', '관리 부서는 자산을 취득하면 자산번호를 부여하고 자산 대장에 자산명, 사용자, 위치, 취득일, 취득가액을 기록하며, 자산에 식별 라벨을 붙인다.'),
      ...art('lend', '지급과 반납', [
        '자산을 지급할 때에는 사용자에게 수령 확인을 받는다.',
        '사용자가 퇴사하거나 부서를 옮기는 경우 자산을 관리 부서에 반납하고, 관리 부서는 상태를 확인한 후 대장을 고친다.',
        '정보가 담긴 기기는 반납 후 저장된 자료를 안전하게 삭제한다.',
      ]),
      ...art('audit', '정기 실사', '관리 부서는 {{auditCycle}} 자산 대장과 실물을 대조하여 실사하고, 차이가 있으면 원인을 확인하여 대표이사에게 보고한다.'),
      chapter('ch3', '제3장 분실과 처분'),
      ...art('loss', '분실과 파손', [
        '자산을 잃어버리거나 파손한 경우 사용자는 즉시 관리 부서에 알리고 경위서를 낸다.',
        '고의나 중대한 과실로 인한 분실, 파손은 사용자에게 배상을 요구할 수 있다.',
      ]),
      ...art('dispose', '처분', '사용할 수 없거나 내용연수가 지난 자산은 관리 부서가 처분 품의를 올려 승인을 받은 후 매각, 폐기, 기증하며, 처분 결과를 대장에 기록한다.'),
      chapter('ch4', '부칙'),
      ...art('effective', '시행일', '이 규정은 {{effective|시행일}}부터 시행한다.'),
      section('ledger-h', '[별첨] 자산 대장'),
      itemsTable(ctx, 'ledger', 'assets', { numbered: true, foot: [{ label: '취득가액 합계', value: [{ text: formatWon(total), bold: true }] }] }),
    ];
  },
  validate(v) {
    const min = numOf(v, 'minValue');
    if (!min) return [];
    return rowsOf(v, 'assets').flatMap((r, i): Issue[] => {
      const p = parseNumber(r.price);
      return Number.isFinite(p) && p > 0 && p < min ? [{ level: 'info', field: 'assets', message: `${i + 1}행: 등록 기준 금액보다 낮은 자산이에요(정보 기기라면 괜찮아요)` }] : [];
    });
  },
};

/* ══════════════════════════════════════════════
 * 5. 정보보안 정책
 * ══════════════════════════════════════════════ */

const DATA_CLASSES: Array<[string, string, string]> = [
  ['기밀', '유출되면 회사에 중대한 손해가 생기는 정보(개인정보, 계약 조건, 소스코드, 재무 자료)', '지정된 사람만 접근, 암호화 저장, 외부 반출 금지'],
  ['대외비', '임직원과 허락된 협력사만 볼 수 있는 정보(내부 보고서, 기획 문서)', '업무상 필요한 사람에게만 공유, 외부 전송 시 승인'],
  ['내부용', '임직원 누구나 볼 수 있는 정보(사내 공지, 규정)', '외부 공개 금지'],
  ['공개', '외부에 공개해도 되는 정보(보도자료, 홈페이지 게시물)', '제한 없음'],
];

export const securityPolicy: TemplateDef = {
  id: 'security-policy',
  retired: true,
  name: '정보보안 정책',
  category: 'ops',
  summary: '계정, 비밀번호, 접근 권한, 단말기, 정보 분류와 반출, 개인정보, 보안 사고 대응, 교육까지 담은 보안 기본 정책',
  about: [
    '정보를 기밀, 대외비, 내부용, 공개 4등급으로 나눈 분류표 포함',
    '비밀번호 길이, 화면 잠금 시간, 사고 보고 시한을 입력값으로',
    '퇴사자 계정 회수, 분기 권한 검토 같은 실무 기준을 미리 넣어 둡니다',
    '개인정보 유출 시 72시간 이내 통지 기준을 반영했어요',
  ],
  risk: 'low',
  fields: [
    F.text('company', '회사명', { required: true, group: '기본 정보' }),
    F.text('ciso', '정보보호 책임자', { group: '기본 정보', placeholder: 'CTO 이도윤' }),
    F.date('effective', '시행일', { group: '기본 정보' }),
    F.num('pwLength', '비밀번호 최소 길이', { group: '기준', default: '10' }),
    F.num('lockMinutes', '화면 자동 잠금(분)', { group: '기준', default: '10' }),
    F.num('reportHours', '보안 사고 보고 시한(시간)', { group: '기준', default: '1' }),
  ],
  build(ctx) {
    const art = articles(ctx, 'sec');
    return [
      title('정보보안 정책'),
      chapter('ch1', '제1장 총칙'),
      ...art('purpose', '목적', '이 정책은 {{company|회사}}의 정보 자산을 보호하기 위하여 임직원이 지켜야 할 보안 기준을 정함을 목적으로 한다.'),
      ...art('scope', '적용 범위', '이 정책은 회사의 모든 임직원, 파견 인력, 회사 정보에 접근하는 협력사 인력과 회사가 관리하는 모든 시스템, 기기, 정보에 적용한다.'),
      ...art('role', '책임', [
        '{{ciso|정보보호 책임자}}는 이 정책의 수립, 시행, 점검을 총괄한다.',
        '부서장은 소속 인력이 이 정책을 지키도록 관리하며, 모든 임직원은 이 정책을 준수할 책임이 있다.',
      ]),
      chapter('ch2', '제2장 계정과 접근 관리'),
      ...art('account', '계정 관리', [
        '업무 계정은 1인 1계정을 원칙으로 하며, 계정을 다른 사람과 공유하지 않는다.',
        '입사, 부서 이동, 퇴사 시 계정과 권한은 당일 안에 발급, 변경, 회수한다.',
        '업무 계정에는 가능한 모든 곳에 2단계 인증을 사용한다.',
      ]),
      ...art('password', '비밀번호', [
        '비밀번호는 {{pwLength}}자 이상으로 영문, 숫자, 특수문자를 섞어 만들고, 다른 서비스와 같은 비밀번호를 쓰지 않는다.',
        '비밀번호는 회사가 허용한 비밀번호 관리 도구에만 저장하며, 메모나 메신저로 전달하지 않는다.',
        '유출이 의심되면 즉시 비밀번호를 바꾸고 정보보호 책임자에게 알린다.',
      ]),
      ...art('access', '접근 권한', '접근 권한은 업무에 필요한 최소한으로 부여하며, 시스템 관리자는 분기마다 권한 현황을 검토하여 불필요한 권한을 회수한다.'),
      chapter('ch3', '제3장 기기와 정보 보호'),
      ...art('device', '단말기', [
        '업무용 기기는 {{lockMinutes}}분 동안 사용하지 않으면 화면이 잠기도록 설정하고, 자리를 비울 때는 직접 잠근다.',
        '운영체제와 백신은 최신 상태로 유지하고, 회사가 허용하지 않은 프로그램은 설치하지 않는다.',
        '업무용 기기를 잃어버리거나 도난당한 경우 즉시 신고하여 원격 잠금, 삭제 조치를 받는다.',
      ]),
      ...art('classify', '정보 분류', '회사의 정보는 아래 기준에 따라 4등급으로 분류하고, 등급에 맞게 다룬다.'),
      table('classes', ['등급', '대상', '취급 기준'], DATA_CLASSES.map((r) => [...r]), { widths: [12, 50, 38], align: ['center', 'left', 'left'] }),
      ...art('export', '외부 반출과 전송', [
        '기밀 정보는 외부로 반출하거나 개인 메일, 개인 저장소로 옮기지 않는다.',
        '대외비 이상의 정보를 외부에 보내야 하는 경우 부서장의 승인을 받고 암호화하여 보낸다.',
        '업무 자료는 회사가 지정한 클라우드와 메신저에만 저장하고 공유한다.',
      ]),
      ...art('privacy', '개인정보 보호', '고객과 임직원의 개인정보는 개인정보 보호법에 따라 수집 목적 범위에서만 이용하며, 보유 기간이 지나면 지체 없이 파기한다.'),
      chapter('ch4', '제4장 사고 대응과 교육'),
      ...art('incident', '보안 사고 대응', [
        '보안 사고나 의심 징후를 발견한 사람은 {{reportHours}}시간 이내에 정보보호 책임자에게 알린다.',
        '정보보호 책임자는 피해 확산을 막는 조치를 하고 원인을 조사하여 재발 방지 대책을 세운다.',
        '개인정보 유출이 확인되면 72시간 이내에 정보주체에게 알리고, 법령에서 정한 경우 관계 기관에 신고한다.',
      ]),
      ...art('training', '보안 교육', '모든 임직원은 입사 시와 매년 1회 이상 보안 교육을 받으며, 회사는 교육 이수 기록을 관리한다.'),
      ...art('violation', '위반 시 조치', '이 정책을 위반한 경우 취업규칙에 따라 징계할 수 있으며, 회사에 손해가 생긴 경우 배상을 청구할 수 있다.'),
      chapter('ch5', '부칙'),
      ...art('effective', '시행일', '이 정책은 {{effective|시행일}}부터 시행한다.'),
      note(ctx, 'note', '※ 개인정보를 대량으로 처리하는 회사는 개인정보 내부 관리계획을 따로 수립해야 할 수 있습니다.'),
    ];
  },
  validate(v) {
    const out: Issue[] = [];
    const len = numOf(v, 'pwLength');
    if (len && len < 8) out.push({ level: 'warning', field: 'pwLength', message: '비밀번호는 8자 이상을 권해요' });
    return out;
  },
};

export const OPS = [sop, processDoc, procurementPolicy, assetPolicy, securityPolicy];

/* ── 예시 값 ──────────────────────────────────── */

export const OPS_SAMPLES: Record<string, Values> = {
  sop: {
    procName: '신규 고객 계정 개설', docNo: 'SOP-CS-001', version: '1.0', owner: '고객지원팀', effective: '2027-01-02',
    purpose: '신규 고객 계정을 같은 기준으로 빠르게 개설하고, 잘못된 권한 부여를 막기 위하여 절차를 정한다.',
    scope: '고객지원팀이 접수하는 모든 신규 기업 고객 계정 요청',
    roles: [
      { role: '접수 담당', who: '고객지원팀 매니저', duty: '요청서 확인과 고객 정보 검증' },
      { role: '승인자', who: '고객지원팀장', duty: '권한 등급과 예외 요청 승인' },
      { role: '시스템 담당', who: '개발팀 운영 담당', duty: '계정 생성과 권한 설정' },
    ],
    steps: [
      { step: '요청 접수', actor: '접수 담당', how: '요청서 필수 항목과 사업자 정보 확인', output: '접수 기록', time: '10분' },
      { step: '정보 검증', actor: '접수 담당', how: '사업자등록번호 조회, 담당자 연락처 확인', output: '검증 체크리스트', time: '15분' },
      { step: '권한 승인', actor: '승인자', how: '요금제에 맞는 권한 등급 확인', output: '승인 기록', time: '10분' },
      { step: '계정 생성', actor: '시스템 담당', how: '관리 도구에서 계정 생성, 초기 비밀번호 발급', output: '계정 정보', time: '10분' },
      { step: '안내 발송', actor: '접수 담당', how: '접속 방법과 초기 설정 안내 메일 발송', output: '발송 기록', time: '5분' },
    ],
    records: '계정 개설 요청서\n고객 정보 검증 체크리스트',
  },
  'process-doc': {
    name: '견적 요청 처리', owner: '영업팀', trigger: '고객 견적 요청 접수', finish: '견적서 발송 완료',
    steps: [
      { step: '요청 접수', actor: '영업 담당', input: '고객 문의', output: '요청 기록', hours: '0.5' },
      { step: '요구사항 확인', actor: '영업 담당', input: '요청 기록', output: '요구사항 메모', hours: '1' },
      { step: '원가 산정', actor: '개발팀', input: '요구사항 메모', output: '원가표', hours: '3' },
      { step: '견적 작성', actor: '영업 담당', input: '원가표', output: '견적서 초안', hours: '1' },
      { step: '내부 승인', actor: '영업팀장', input: '견적서 초안', output: '승인 견적서', hours: '0.5' },
      { step: '발송', actor: '영업 담당', input: '승인 견적서', output: '발송 메일', hours: '0.5' },
    ],
    improve: '자주 쓰는 원가 항목을 단가표로 정리해 원가 산정 시간 단축\n견적서 양식 통일로 작성 시간 단축',
  },
  'procurement-policy': {
    company: '새벽솔루션', effective: '2027-01-01',
    tiers: [
      { max: '1000000', quotes: '1곳', method: '단순 구매(카드 결제)', approver: '팀장' },
      { min: '1000000', max: '10000000', quotes: '2곳 이상', method: '비교 견적 후 발주서', approver: '본부장' },
      { min: '10000000', max: '50000000', quotes: '3곳 이상', method: '비교 견적 후 계약서', approver: '대표이사' },
      { min: '50000000', quotes: '3곳 이상', method: '제안 평가 후 계약서', approver: '대표이사' },
    ],
  },
  'asset-policy': {
    company: '새벽솔루션', effective: '2027-01-01', auditCycle: '반기 1회',
    assets: [
      { code: 'NB-2026-01', name: '노트북(14인치)', user: '이도윤', acquired: '2026-03-02', price: '2190000' },
      { code: 'NB-2026-02', name: '노트북(14인치)', user: '최유나', acquired: '2026-03-02', price: '2190000' },
      { code: 'MN-2026-05', name: '모니터(27인치)', user: '3층 회의실', acquired: '2026-05-11', price: '459000' },
      { code: 'SW-2026-01', name: '디자인 툴 연간 라이선스', user: '디자인팀', acquired: '2026-01-15', price: '1320000' },
    ],
  },
  'security-policy': { company: '새벽솔루션', ciso: 'CTO 이도윤', effective: '2027-01-01' },
};
