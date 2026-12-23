/**
 * 일본 양식 2차(10종). 문서와 기본 설명은 일본어, text.ko와 text.en에 번역.
 * 금액 계산은 jp.ts의 세율별 합계(jpTotals)를 같이 쓴다.
 */
import type { Block, FormGroup, GridCell, Inline, Issue, ItemRow, TemplateDef, Values } from '../types';
import { parseNumber } from '../format';
import { F, approval, bodyCell, bullets, callout, clause, col, form, formGroup, itemsTable, kvRows, lines, note, para, section, signature, textOf, title, type Pair } from './kit';
import { HONOR, ITEM_COLS, amountBox, amountCol, commonIssues, jpTotals, slipHead, termsForm, totalsFootJp, yen } from './jp';

const trim = (s: unknown) => String(s ?? '').trim();
type Ctx = Parameters<TemplateDef['build']>[0];
const val = (ctx: Ctx, id: string): Inline[] => [ctx.v(id)];
const num = (s: unknown) => parseNumber(String(s ?? ''));
const rowsOf = (v: Values, id: string): ItemRow[] => (Array.isArray(v[id]) ? (v[id] as ItemRow[]) : []).filter((r) => Object.values(r).some((x) => trim(x)));
const listOr = (ctx: Ctx, id: string, field: string): Block => (ctx.has(field) ? lines(ctx, id, field) : textOf(ctx, id, field));
const opt = (ctx: Ctx, field: string, blocks: () => Block[]): Block[] => (ctx.has(field) ? blocks() : []);
const amountText = (n: number): Inline[] => (n > 0 ? [{ text: `¥${n.toLocaleString('ja-JP')}-`, bold: true }] : [{ text: '[明細を入れると自動計算]', placeholder: true }]);

export const dateOrder = (v: Values, a: string, b: string, message: string): Issue[] => (trim(v[a]) && trim(v[b]) && trim(v[b]) < trim(v[a]) ? [{ level: 'error', field: b, message }] : []);

/* ══════════════════════════════════════════════
 * 1. 納品書
 * ══════════════════════════════════════════════ */

export const jpDeliveryNote: TemplateDef = {
  id: 'jp-delivery-note',
  name: '納品書',
  category: 'trade',
  layout: 'form',
  parts: ['納品先と発行者', '合計金額', '明細と税率ごとの合計', '備考と受領印'],
  country: 'JP',
  locale: 'ja',
  summary: '納品した品目と数量を伝える納品書。税率ごとの小計と消費税、受領印欄つき',
  about: ['10%と8%を分けて小計と消費税を自動計算', '請求書と同じ明細の形で転記しやすい', '受領印欄で受け取り確認まで1枚で'],
  text: {
    ko: { name: '納品書 (납품서)', summary: '납품한 품목과 수량을 알리는 일본식 납품서. 세율별 소계와 소비세, 수령 도장란 포함', about: ['10%와 8%를 나눠 소계와 소비세를 자동 계산', '청구서와 같은 명세 형식이라 옮기기 쉬워요', '수령 도장란으로 인수 확인까지 한 장에'] },
    en: { name: 'Delivery Note (Japan)', summary: 'Japanese delivery note with items, per-rate subtotals and tax, and a receipt stamp box', about: ['Splits 10% and 8% subtotals and tax', 'Same item layout as the invoice', 'Receipt stamp box for the customer'] },
  },
  risk: 'low',
  fields: [
    F.text('deliveryNo', '納品書番号', { required: true, group: '基本情報', placeholder: 'DN-2026-0311' }),
    F.date('date', '納品日', { required: true, group: '基本情報' }),
    F.text('subject', '件名', { group: '基本情報', placeholder: '事務用品 12月分' }),
    F.text('orderRef', 'ご注文番号', { group: '基本情報' }),
    F.text('toName', '宛先', { required: true, group: '納品先' }),
    F.select('toHonor', '敬称', HONOR, { group: '納品先' }),
    F.text('fromName', '発行者', { required: true, group: '発行者' }),
    F.area('fromAddr', '住所', { group: '発行者' }),
    F.text('fromTel', '電話番号', { group: '発行者' }),
    F.text('regNo', '登録番号', { group: '発行者', placeholder: 'T1234567890123' }),
    F.items('items', '明細', ITEM_COLS, { required: true, group: '明細', emptyRows: 5, hint: '税率は空欄なら10%。軽減税率の品目は8' }),
    F.area('notes', '備考', { group: 'その他' }),
  ],
  build(ctx) {
    const t = jpTotals(ctx.items('items'));
    return [
      title('納 品 書'),
      slipHead(ctx, { meta: [['納品書番号', 'deliveryNo'], ['納品日', 'date']], lead: '下記のとおり納品いたしました。', rows: [['件名', 'subject'], ['ご注文番号', 'orderRef']] }),
      amountBox('合計金額(税込)', t.total),
      itemsTable(ctx, 'items', 'items', { fill: true, foot: totalsFootJp(t), extra: [amountCol] }),
      ...(t.net8 > 0 ? [note(ctx, 'reduced', '※は軽減税率(8%)対象品目です。')] : []),
      termsForm(ctx, [[bodyCell(ctx, '備考', 'notes', undefined, '')], [{ label: '受領日', value: [{ text: '' }], tall: 13 }, { label: '受領印', value: [{ text: '' }], tall: 13 }]]),
    ];
  },
  validate(v) {
    return commonIssues(v).filter((i) => i.level !== 'warning' || i.field !== 'regNo');
  },
};

/* ══════════════════════════════════════════════
 * 2. 領収書
 * ══════════════════════════════════════════════ */

const STAMP_LINE = 50000;

export const jpReceipt: TemplateDef = {
  id: 'jp-receipt',
  name: '領収書',
  category: 'trade',
  layout: 'form',
  parts: ['宛名と金額', '但し書き', '税率と消費税額の内訳', '収入印紙欄と発行者'],
  country: 'JP',
  locale: 'ja',
  summary: '金額、但し書き、税率ごとの内訳を入れた領収書。5万円以上の収入印紙が必要かどうかを自動で案内',
  about: ['税込金額から税抜と消費税の内訳を自動計算', '5万円以上(税抜)の現金や振込は収入印紙が必要とお知らせ', 'クレジットカード払いはその旨を書けば印紙不要', '登録番号を入れれば適格簡易請求書として使えます'],
  text: {
    ko: { name: '領収書 (영수증)', summary: '금액, 단서, 세율별 내역을 넣은 일본식 영수증. 5만 엔 이상 수입인지가 필요한지 자동 안내', about: ['세금 포함 금액에서 세전 금액과 소비세를 자동 계산', '세전 5만 엔 이상 현금, 계좌이체는 수입인지가 필요하다고 알려 줘요', '카드 결제는 그 사실을 적으면 인지 불필요', '등록번호를 넣으면 적격 간이 청구서로 쓸 수 있어요'] },
    en: { name: 'Receipt (Japan)', summary: 'Japanese receipt with amount, purpose line and tax breakdown, with a revenue stamp reminder over ¥50,000', about: ['Breaks the tax-included amount into net and tax', 'Revenue stamp needed for cash or transfer of ¥50,000 or more before tax', 'No stamp when paid by credit card and stated', 'Adds the registration number for a simplified qualified invoice'] },
  },
  risk: 'low',
  fields: [
    F.text('receiptNo', '領収書番号', { required: true, group: '基本情報', placeholder: 'No. 000318' }),
    F.date('date', '発行日', { required: true, group: '基本情報' }),
    F.text('toName', '宛名', { required: true, group: '基本情報', placeholder: '株式会社ひかりデザイン' }),
    F.select('toHonor', '敬称', [['様', '様'], ['御中', '御中']], { group: '基本情報' }),
    F.money('amount', '金額(税込)', { required: true, group: '金額' }),
    F.select('rate', '税率', [['10', '10%'], ['8', '8%(軽減税率)']], { group: '金額' }),
    F.text('purpose', '但し書き', { required: true, group: '金額', placeholder: 'Webサイト制作費として' }),
    F.select('method', 'お支払方法', [['現金', '現金'], ['銀行振込', '銀行振込'], ['クレジットカード', 'クレジットカード']], { group: '金額' }),
    F.text('fromName', '発行者', { required: true, group: '発行者' }),
    F.area('fromAddr', '住所', { group: '発行者' }),
    F.text('fromTel', '電話番号', { group: '発行者' }),
    F.text('regNo', '登録番号', { group: '発行者', placeholder: 'T1234567890123' }),
  ],
  build(ctx) {
    const v = ctx.values;
    const total = Math.max(0, num(v.amount) || 0);
    const rate = trim(v.rate) === '8' ? 8 : 10;
    const tax = Math.floor((total * rate) / (100 + rate));
    const net = total - tax;
    const card = ctx.s('method') === 'クレジットカード';
    const stamp = !card && net >= STAMP_LINE;
    // 왼쪽은 수입인지 자리, 가운데는 내역, 오른쪽은 발행자와 도장
    const money = (n: number) => (total > 0 ? yen(n) : '');
    const mid: Inline[][] = [[{ text: '内訳', bold: true }], [{ text: `税抜金額(${rate}%対象)  ${money(net)}` }], [{ text: `消費税額(${rate}%)  ${money(tax)}` }], [{ text: 'お支払方法  ' }, ctx.v('method')]];
    const by: Inline[][] = [[{ ...ctx.v('fromName'), bold: true }], [ctx.v('fromAddr')], [{ text: 'TEL  ' }, ctx.v('fromTel')], [{ text: '登録番号  ' }, ctx.v('regNo', 'T0000000000000')]];
    const box: GridCell = { runs: [{ text: card ? '' : '収入印紙' }], rows: 4, kind: card ? 'none' : 'box', align: 'center', small: true };
    return [
      title('領 収 書'),
      {
        id: 'to',
        type: 'masthead',
        to: ctx.t('{{toName|宛名}} {{toHonor|様}}'),
        lines: [],
        party: { rows: [] },
        from: [[{ text: '領収書番号  ' }, ctx.v('receiptNo')], [{ text: '発行日  ' }, ctx.v('date')]],
      },
      callout('amount', '金額(税込)', total > 0 ? amountText(total) : val(ctx, 'amount')),
      para(ctx, 'purpose', '但し {{purpose|但し書き}}'),
      para(ctx, 'lead', card ? '上記の金額をクレジットカード決済により正に領収いたしました。' : '上記正に領収いたしました。'),
      { id: 'issuer', type: 'grid', cols: [16, 4, 37, 3, 40], rows: mid.map((m, i) => ({ cells: [...(i ? [] : [box]), {}, { runs: m }, {}, { runs: by[i], seal: i === 0 }], mm: 7.5 })) },
      ...(stamp ? [note(ctx, 'stamp', '受取金額(税抜)が5万円以上のため、収入印紙を貼付し消印してください。')] : []),
    ];
  },
  validate(v) {
    const issues = commonIssues(v).filter((i) => i.field !== 'items');
    const total = num(v.amount);
    const rate = trim(v.rate) === '8' ? 8 : 10;
    const net = Number.isFinite(total) ? total - Math.floor((total * rate) / (100 + rate)) : 0;
    if (net >= STAMP_LINE && trim(v.method) !== 'クレジットカード') issues.push({ level: 'info', field: 'amount', message: '税抜5万円以上の領収書には収入印紙が必要です(クレジットカード払いと明記した場合は不要)' });
    return issues;
  },
};

/* ══════════════════════════════════════════════
 * 3. 発注書
 * ══════════════════════════════════════════════ */

export const jpPurchaseOrder: TemplateDef = {
  id: 'jp-purchase-order',
  name: '発注書',
  category: 'trade',
  layout: 'form',
  parts: ['発注先と発注者', '発注金額', '明細と税率ごとの合計', '納期、納品場所、支払条件', '備考'],
  country: 'JP',
  locale: 'ja',
  summary: '委託先や仕入先に出す発注書。給付の内容、納期、納品場所、代金、支払期日をそろえ、税率ごとに合計',
  about: ['委託取引の発注書面に必要な項目(内容、納期、場所、代金、支払期日)を網羅', '支払期日が納期から60日を超えるとお知らせ', '10%と8%を分けて小計と消費税を自動計算'],
  text: {
    ko: { name: '発注書 (발주서)', summary: '위탁처와 매입처에 보내는 일본식 발주서. 내용, 납기, 납품 장소, 대금, 지급 기일을 갖추고 세율별 합계', about: ['위탁 거래 발주 서면에 필요한 항목(내용, 납기, 장소, 대금, 지급 기일)을 모두 담아요', '지급 기일이 납기에서 60일을 넘으면 알려 줘요', '10%와 8%를 나눠 소계와 소비세를 자동 계산'] },
    en: { name: 'Purchase Order (Japan)', summary: 'Japanese purchase order with scope, delivery date and place, price and payment date, totals per tax rate', about: ['Covers the items required in written subcontracting orders', 'Warns when payment is more than 60 days after delivery', 'Splits 10% and 8% subtotals and tax'] },
  },
  risk: 'low',
  fields: [
    F.text('orderNo', '発注番号', { required: true, group: '基本情報', placeholder: 'PO-2026-0457' }),
    F.date('date', '発注日', { required: true, group: '基本情報' }),
    F.text('subject', '件名', { group: '基本情報' }),
    F.text('toName', '発注先', { required: true, group: '発注先' }),
    F.select('toHonor', '敬称', HONOR, { group: '発注先' }),
    F.text('fromName', '発注者', { required: true, group: '発注者' }),
    F.area('fromAddr', '住所', { group: '発注者' }),
    F.text('fromTel', '電話番号', { group: '発注者' }),
    F.text('contact', '担当者', { group: '発注者' }),
    F.items('items', '明細', ITEM_COLS, { required: true, group: '明細', emptyRows: 5 }),
    F.date('deliveryDate', '納期', { required: true, group: '条件' }),
    F.text('place', '納品場所', { required: true, group: '条件', placeholder: '当社 本社3F' }),
    F.date('payDate', '支払期日', { required: true, group: '条件' }),
    F.text('payMethod', '支払方法', { group: '条件', placeholder: '銀行振込(振込手数料は当社負担)' }),
    F.area('notes', '備考', { group: 'その他', placeholder: '検査完了後、請求書をお送りください。' }),
  ],
  build(ctx) {
    const t = jpTotals(ctx.items('items'));
    return [
      title('発 注 書'),
      slipHead(ctx, { to: '発注先', meta: [['発注番号', 'orderNo'], ['発注日', 'date']], lead: '下記のとおり発注いたします。', rows: [['件名', 'subject']], reg: false, contact: true }),
      amountBox('発注金額(税込)', t.total),
      itemsTable(ctx, 'items', 'items', { fill: true, foot: totalsFootJp(t), extra: [amountCol] }),
      ...(t.net8 > 0 ? [note(ctx, 'reduced', '※は軽減税率(8%)対象品目です。')] : []),
      form('terms', [formGroup('', [[['納期', val(ctx, 'deliveryDate')], ['支払期日', val(ctx, 'payDate')]], [['納品場所', val(ctx, 'place')]], [['支払方法', val(ctx, 'payMethod')]], [bodyCell(ctx, '備考', 'notes', 12)]])]),
    ];
  },
  validate(v) {
    const issues: Issue[] = commonIssues(v).filter((i) => i.field !== 'regNo');
    issues.push(...dateOrder(v, 'date', 'deliveryDate', '納期が発注日より前になっています'));
    const d = trim(v.deliveryDate);
    const p = trim(v.payDate);
    if (d && p) {
      const days = (Date.parse(p) - Date.parse(d)) / 86_400_000;
      if (days > 60) issues.push({ level: 'warning', field: 'payDate', message: '支払期日が納期から60日を超えています。中小の受託事業者やフリーランスとの取引では60日以内が原則です' });
    }
    return issues;
  },
};

/* ══════════════════════════════════════════════
 * 4. 稟議書
 * ══════════════════════════════════════════════ */

export const jpRingi: TemplateDef = {
  id: 'jp-ringi',
  name: '稟議書',
  category: 'biz',
  layout: 'form',
  parts: ['決裁欄', '稟議番号、起案者、件名', '金額と支払先', '目的、内容、期待される効果', '比較検討', '添付資料'],
  country: 'JP',
  locale: 'ja',
  summary: '購入や契約の承認を得るための稟議書。目的、内容、金額、効果、比較検討を整理し、4段の決裁印欄つき',
  about: ['起案者、課長、部長、役員の決裁印欄', '金額、支払先、決裁期限を一目で', '比較検討した案を表で並べて理由を明確に'],
  text: {
    ko: { name: '稟議書 (품의서)', summary: '구매나 계약 승인을 받는 일본식 품의서. 목적, 내용, 금액, 효과, 비교 검토를 정리하고 4단 결재 도장란 포함', about: ['기안자, 과장, 부장, 임원 결재란', '금액, 지급처, 결재 기한을 한눈에', '비교 검토안을 표로 나란히 놓아 근거를 분명히'] },
    en: { name: 'Ringi Approval Request (Japan)', summary: 'Japanese ringi request for purchases or contracts, with purpose, amount, effect, alternatives and four approval stamps', about: ['Four approval stamp boxes', 'Amount, vendor and decision deadline up front', 'Alternatives compared in a table'] },
  },
  risk: 'low',
  fields: [
    F.text('ringiNo', '稟議番号', { group: '基本情報', placeholder: 'R-2026-112' }),
    F.date('date', '起案日', { required: true, group: '基本情報' }),
    F.text('applicant', '起案者', { required: true, group: '基本情報' }),
    F.text('dept', '所属', { group: '基本情報' }),
    F.text('subject', '件名', { required: true, group: '基本情報', placeholder: '経費精算システム導入の件' }),
    F.date('deadline', '決裁期限', { group: '基本情報' }),
    F.money('amount', '金額(税込)', { group: '内容' }),
    F.text('vendor', '支払先', { group: '内容' }),
    F.area('purpose', '目的', { required: true, group: '内容' }),
    F.area('details', '内容', { required: true, group: '内容' }),
    F.area('effect', '期待される効果', { group: '内容' }),
    F.items('options', '比較検討', [col('name', '比較案', 'text', { width: 28, required: true }), col('cost', '費用', 'money', { width: 20 }), col('merit', '長所', 'text', { width: 26 }), col('demerit', '短所', 'text', { width: 26 })], { group: '比較', emptyRows: 2 }),
    F.area('attachments', '添付資料', { group: 'その他', placeholder: '見積書(2社)\n導入スケジュール' }),
  ],
  build(ctx) {
    return [
      title('稟 議 書'),
      approval(['起案者', '課長', '部長', '役員']),
      kvRows('meta', [['稟議番号', val(ctx, 'ringiNo')], ['起案日', val(ctx, 'date')], ['起案者', val(ctx, 'applicant')], ['所属', val(ctx, 'dept')], ['件名', val(ctx, 'subject')], ['金額(税込)', val(ctx, 'amount')], ['決裁期限', val(ctx, 'deadline')], ['支払先', val(ctx, 'vendor')]]),
      para(ctx, 'lead', '下記のとおり稟議いたしますので、ご決裁のほどお願い申し上げます。'),
      form('body', [formGroup('', [[bodyCell(ctx, '目的', 'purpose', 22, '')], [bodyCell(ctx, '内容', 'details', 34)], [bodyCell(ctx, '期待される\n効果', 'effect', 24)]])]),
      ...(ctx.items('options').length || !ctx.has('subject') ? [itemsTable(ctx, 'options', 'options')] : []),
      form('att', [formGroup('', [[bodyCell(ctx, '添付資料', 'attachments', 14)]])]),
    ];
  },
  validate(v) {
    const issues = dateOrder(v, 'date', 'deadline', '決裁期限が起案日より前になっています');
    if (num(v.amount) >= 1000000 && rowsOf(v, 'options').length < 2) issues.push({ level: 'info', field: 'options', message: '100万円以上の案件は、2案以上を比較すると承認が通りやすくなります' });
    return issues;
  },
};

/* ══════════════════════════════════════════════
 * 5. 始末書
 * ══════════════════════════════════════════════ */

export const jpShimatsusho: TemplateDef = {
  id: 'jp-shimatsusho',
  name: '始末書',
  category: 'hr',
  country: 'JP',
  locale: 'ja',
  summary: '業務上のミスや規律違反について、経緯、原因、対応、再発防止策を述べて謝罪する始末書',
  about: ['事実、原因、対応、再発防止策の順で書けるよう構成', '定型の謝罪文と結びを自動で', '日付、所属、氏名と押印欄つき'],
  text: {
    ko: { name: '始末書 (경위서)', summary: '업무상 실수나 규율 위반에 대해 경위, 원인, 조치, 재발 방지책을 적고 사과하는 일본식 경위서', about: ['사실, 원인, 조치, 재발 방지책 순서로 쓰도록 구성', '정형 사과문과 맺음말을 자동으로', '날짜, 소속, 이름과 날인란 포함'] },
    en: { name: 'Letter of Apology (Japan)', summary: 'Japanese shimatsusho explaining an incident, its cause, the response and prevention, with a formal apology', about: ['Facts, cause, response, prevention in order', 'Standard apology and closing', 'Date, department, name and seal'] },
  },
  risk: 'low',
  fields: [
    F.date('date', '提出日', { required: true, group: '基本情報' }),
    F.text('toName', '宛先', { required: true, group: '基本情報', placeholder: '代表取締役 山田太郎' }),
    F.text('dept', '所属', { group: '基本情報' }),
    F.text('name', '氏名', { required: true, group: '基本情報' }),
    F.date('incidentDate', '発生日', { required: true, group: '内容' }),
    F.area('incident', '事実の経緯', { required: true, group: '内容', placeholder: '発生した事実を時系列で' }),
    F.area('cause', '原因', { required: true, group: '内容' }),
    F.area('response', '対応', { group: '内容' }),
    F.area('prevention', '再発防止策', { required: true, group: '内容' }),
  ],
  build(ctx) {
    return [
      title('始 末 書'),
      para(ctx, 'date', '{{date|提出日}}', 'right'),
      para(ctx, 'to', '{{toName|宛先}} 殿'),
      para(ctx, 'from', '{{dept|所属}}\n{{name|氏名}} 印', 'right'),
      para(ctx, 'lead', 'このたび、{{incidentDate|発生日}}に下記の事態を引き起こし、会社ならびに関係者の皆様に多大なご迷惑をおかけしましたことを深くお詫び申し上げます。'),
      clause('h-1', '1. 事実の経緯'),
      textOf(ctx, 'incident', 'incident'),
      clause('h-2', '2. 原因'),
      textOf(ctx, 'cause', 'cause'),
      ...opt(ctx, 'response', () => [clause('h-3', '3. 対応'), listOr(ctx, 'response', 'response')]),
      clause('h-4', ctx.has('response') ? '4. 再発防止策' : '3. 再発防止策'),
      listOr(ctx, 'prevention', 'prevention'),
      para(ctx, 'close', '今後は二度とこのようなことのないよう、上記の再発防止策を徹底し、職務に精励することを誓います。誠に申し訳ございませんでした。'),
      para(ctx, 'end', '以上', 'right'),
    ];
  },
  validate(v) {
    return dateOrder(v, 'incidentDate', 'date', '提出日が発生日より前になっています');
  },
};

/* ══════════════════════════════════════════════
 * 6. 出張報告書
 * ══════════════════════════════════════════════ */

export const jpTripReport: TemplateDef = {
  id: 'jp-trip-report',
  retired: true,
  name: '出張報告書',
  category: 'work',
  country: 'JP',
  locale: 'ja',
  summary: '出張の目的、日程、成果、課題と経費をまとめる出張報告書。経費合計を自動計算、確認印欄つき',
  about: ['日程ごとの訪問先と内容を表で', '交通費、宿泊費などの経費合計を自動計算', '成果、課題、今後の対応を分けて報告'],
  text: {
    ko: { name: '出張報告書 (출장 보고서)', summary: '출장 목적, 일정, 성과, 과제와 경비를 정리하는 일본식 출장 보고서. 경비 합계 자동 계산, 결재란 포함', about: ['일정별 방문처와 내용을 표로', '교통비, 숙박비 등 경비 합계를 자동 계산', '성과, 과제, 향후 조치를 나눠 보고'] },
    en: { name: 'Business Trip Report (Japan)', summary: 'Japanese trip report with purpose, schedule, results, issues and expenses, with approval stamps', about: ['Schedule table by day', 'Expense total calculated', 'Results, issues and follow-up separated'] },
  },
  risk: 'low',
  fields: [
    F.text('name', '氏名', { required: true, group: '基本情報' }),
    F.text('dept', '所属', { group: '基本情報' }),
    F.date('date', '報告日', { group: '基本情報' }),
    F.text('destination', '出張先', { required: true, group: '出張', placeholder: '大阪(株式会社なにわ商事)' }),
    F.text('period', '期間', { required: true, group: '出張', placeholder: '2026年12月15日〜12月16日(1泊2日)' }),
    F.text('companions', '同行者', { group: '出張' }),
    F.area('purpose', '目的', { required: true, group: '出張' }),
    F.items('schedule', '日程', [col('date', '日付', 'text', { width: 18, required: true }), col('place', '訪問先', 'text', { width: 30 }), col('content', '内容', 'text', { width: 52 })], { group: '日程', emptyRows: 3 }),
    F.area('results', '成果', { required: true, group: '報告' }),
    F.area('issues', '課題', { group: '報告' }),
    F.area('next', '今後の対応', { group: '報告' }),
    F.items('expenses', '経費', [col('item', '費目', 'text', { width: 30, required: true }), col('detail', '内容', 'text', { width: 45 }), col('amount', '金額', 'money', { width: 25 })], { group: '経費', emptyRows: 3 }),
  ],
  build(ctx) {
    const total = ctx.items('expenses').reduce((a, r) => a + (Number.isFinite(num(r.amount)) ? num(r.amount) : 0), 0);
    return [
      title('出張報告書'),
      approval(['担当', '課長', '部長']),
      kvRows('meta', [['氏名', val(ctx, 'name')], ['所属', val(ctx, 'dept')], ['報告日', val(ctx, 'date')], ['出張先', val(ctx, 'destination')], ['期間', val(ctx, 'period')], ['同行者', val(ctx, 'companions')]]),
      section('h-1', '1. 目的'),
      textOf(ctx, 'purpose', 'purpose'),
      section('h-2', '2. 日程'),
      itemsTable(ctx, 'schedule', 'schedule'),
      section('h-3', '3. 成果'),
      listOr(ctx, 'results', 'results'),
      section('h-4', '4. 課題'),
      listOr(ctx, 'issues', 'issues'),
      section('h-5', '5. 今後の対応'),
      listOr(ctx, 'next', 'next'),
      section('h-6', '6. 経費'),
      itemsTable(ctx, 'expenses', 'expenses', { foot: [{ label: '合計', value: [{ text: yen(total), bold: true }] }] }),
      note(ctx, 'receipt', '領収書の原本を添付してください。'),
    ];
  },
  validate() {
    return [];
  },
};

/* ══════════════════════════════════════════════
 * 7. 業務委託契約書
 * ══════════════════════════════════════════════ */

export const jpOutsourcing: TemplateDef = {
  id: 'jp-outsourcing-contract',
  name: '業務委託契約書',
  category: 'hr',
  country: 'JP',
  locale: 'ja',
  summary: '甲(委託者)と乙(受託者)の業務委託契約書。委託料と支払期日、再委託、秘密保持、成果物の権利、契約不適合、反社条項、合意管轄まで全15条',
  about: ['フリーランスとの取引で必要な支払期日(受領から60日以内)をチェック', '成果物の著作権(27条、28条含む)の移転と人格権の不行使', '反社会的勢力の排除と解除条項', '印紙税の要否は内容により異なるためご確認ください'],
  text: {
    ko: { name: '業務委託契約書 (업무 위탁 계약서)', summary: '갑(위탁자)과 을(수탁자)의 일본식 업무 위탁 계약서. 위탁료와 지급 기일, 재위탁, 비밀유지, 성과물 권리, 계약 부적합, 반사회 세력 조항, 합의관할까지 15개 조', about: ['프리랜서 거래에 필요한 지급 기일(수령 후 60일 이내)을 확인해요', '성과물 저작권(27조, 28조 포함) 이전과 인격권 불행사', '반사회 세력 배제와 해제 조항', '인지세 여부는 계약 내용에 따라 달라 확인이 필요해요'] },
    en: { name: 'Service Agreement (Japan)', summary: 'Japanese outsourcing agreement with fees and payment date, subcontracting, confidentiality, IP, non-conformity, anti-social forces and venue in 15 articles', about: ['Checks the 60-day payment rule for freelancers', 'Transfers copyright including Articles 27 and 28', 'Anti-social forces clause and termination', 'Stamp duty depends on the contract type'] },
  },
  risk: 'high',
  fields: [
    F.date('date', '締結日', { required: true, group: '契約情報' }),
    F.text('partyA', '甲(委託者)', { required: true, group: '当事者', placeholder: '株式会社セビョク' }),
    F.text('partyAAddr', '甲の住所', { group: '当事者' }),
    F.text('partyARep', '甲の代表者', { group: '当事者', placeholder: '代表取締役 山田太郎' }),
    F.text('partyB', '乙(受託者)', { required: true, group: '当事者' }),
    F.text('partyBAddr', '乙の住所', { group: '当事者' }),
    F.text('partyBRep', '乙の代表者', { group: '当事者', hint: '個人の場合は空欄' }),
    F.area('services', '委託業務の内容', { required: true, group: '業務', placeholder: 'コーポレートサイトのデザインおよびコーディング' }),
    F.text('deliverable', '成果物', { group: '業務', placeholder: 'デザインデータ一式、HTML/CSSファイル一式' }),
    F.date('start', '契約期間(開始)', { required: true, group: '業務' }),
    F.date('end', '契約期間(終了)', { required: true, group: '業務' }),
    F.money('fee', '委託料', { required: true, group: '報酬' }),
    F.select('tax', '消費税', [['別途', '税別(消費税は別途)'], ['込み', '税込']], { group: '報酬' }),
    F.num('payDays', '支払期日(成果物受領後の日数)', { group: '報酬', default: '30' }),
    F.text('court', '合意管轄裁判所', { group: '紛争', placeholder: '東京地方裁判所' }),
  ],
  build(ctx) {
    const v = ctx.values;
    const taxText = v.tax === '込み' ? '(消費税込み)' : '(消費税別途)';
    let n = 0;
    const art = (h: string, body: string | string[]): Block[] => {
      n += 1;
      return [clause(`a-${n}`, `第${n}条(${h})`), Array.isArray(body) ? bullets(ctx, `a-${n}-b`, body, true) : para(ctx, `a-${n}-b`, body)];
    };
    return [
      title('業務委託契約書'),
      para(ctx, 'intro', '{{partyA|委託者}}(以下「甲」という。)と{{partyB|受託者}}(以下「乙」という。)は、甲が乙に業務を委託することについて、以下のとおり契約(以下「本契約」という。)を締結する。'),
      ...art('目的', '甲は乙に対し、第2条に定める業務(以下「本業務」という。)を委託し、乙はこれを受託する。'),
      ...art('委託業務', '本業務の内容は次のとおりとする。{{services|委託業務の内容}}。成果物は{{deliverable|成果物}}とする。'),
      ...art('委託料及び支払', [`本業務の委託料は金{{fee|委託料}}${taxText}とする。`, '乙は成果物の納入後、甲に請求書を発行する。', '甲は成果物を受領した日から{{payDays|30}}日以内に、乙の指定する銀行口座に振り込む方法で支払う。振込手数料は甲の負担とする。']),
      ...art('検収', '甲は成果物の受領後10日以内に検査を行い、合否を乙に通知する。期間内に通知がない場合は合格とみなす。'),
      ...art('再委託の禁止', '乙は、甲の書面による事前の承諾なく、本業務の全部又は一部を第三者に再委託してはならない。'),
      ...art('秘密保持', '甲及び乙は、本契約に関して知り得た相手方の技術上又は営業上の秘密情報を、相手方の書面による承諾なく第三者に開示又は漏えいしてはならない。本条の義務は本契約終了後3年間存続する。'),
      ...art('成果物の権利', '成果物に関する著作権(著作権法第27条及び第28条の権利を含む。)その他一切の権利は、委託料の支払完了をもって乙から甲に移転する。乙は甲に対し、著作者人格権を行使しない。'),
      ...art('契約不適合責任', '成果物が本契約の内容に適合しない場合、甲は乙に対し、検収後6か月以内に限り、修補又は代金の減額を請求することができる。'),
      ...art('契約期間', '本契約の有効期間は{{start|開始日}}から{{end|終了日}}までとする。'),
      ...art('解除', ['甲又は乙は、相手方が本契約に違反し、相当の期間を定めて催告したにもかかわらず是正されないときは、本契約を解除することができる。', '甲又は乙は、相手方に支払停止、破産手続開始の申立てその他これに類する事由が生じたときは、催告なく直ちに本契約を解除することができる。']),
      ...art('損害賠償', '甲又は乙は、本契約に違反して相手方に損害を与えたときは、直接かつ通常の損害に限り、委託料の額を上限として賠償する。ただし、故意又は重過失による場合はこの限りでない。'),
      ...art('反社会的勢力の排除', '甲及び乙は、自ら又はその役員が暴力団その他の反社会的勢力に該当しないことを表明し、保証する。相手方がこれに違反したときは、催告なく本契約を解除することができる。'),
      ...art('権利義務の譲渡禁止', '甲及び乙は、相手方の書面による承諾なく、本契約上の地位又は権利義務を第三者に譲渡してはならない。'),
      ...art('協議', '本契約に定めのない事項又は解釈に疑義が生じた事項については、甲乙誠実に協議の上解決する。'),
      ...art('合意管轄', '本契約に関する一切の紛争については、{{court|東京地方裁判所}}を第一審の専属的合意管轄裁判所とする。'),
      para(ctx, 'witness', '本契約の成立を証するため本書2通を作成し、甲乙記名押印の上、各1通を保有する。'),
      para(ctx, 'date', '{{date|締結日}}'),
      signature(ctx, null, [
        { title: '甲', self: true, lines: [['住所', 'partyAAddr'], ['名称', 'partyA'], ['代表者', 'partyARep']] },
        { title: '乙', lines: [['住所', 'partyBAddr'], ['名称', 'partyB'], ...(ctx.has('partyBRep') || !ctx.has('partyB') ? [['代表者', 'partyBRep'] as [string, string]] : [])] },
      ]),
      note(ctx, 'stamp', '請負に該当する契約は印紙税の課税文書(第2号文書)となる場合があります。電子契約の場合は印紙不要です。'),
    ];
  },
  validate(v) {
    const issues = dateOrder(v, 'start', 'end', '契約期間の終了日が開始日より前になっています');
    const d = num(v.payDays);
    if (Number.isFinite(d) && d > 60) issues.push({ level: 'error', field: 'payDays', message: 'フリーランスとの取引では、成果物の受領日から60日以内に支払期日を定める必要があります' });
    return issues;
  },
};

/* ══════════════════════════════════════════════
 * 8. 労働条件通知書
 * ══════════════════════════════════════════════ */

const JP_MIN_WAGE_AVG = 1121; // 2025년도 최저임금 전국 가중평균

/** 근로조건 명시 항목 묶음. 통지서와 고용계약서가 같이 쓴다. more는 임금 묶음에 더할 줄 */
export function laborGroups(ctx: Ctx, more: Pair[] = [], term: Pair[] = [], etc: Pair[] = []): FormGroup[] {
  const fixed = ctx.values.contractType === '有期';
  return [
    formGroup('契約期間', [
      [['契約期間', fixed ? [ctx.v('startDate'), { text: ' 〜 ' }, ctx.v('endDate', '契約終了日')] : [{ text: '期間の定めなし(雇入れ日 ' }, ctx.v('startDate'), { text: ')' }]]],
      ...(fixed ? [[['更新の有無', val(ctx, 'renewal')] as Pair], [['更新上限', val(ctx, 'renewCap')] as Pair]] : []),
      ...term.map((p) => [p]),
    ]),
    formGroup('就業場所\n業務内容', [
      [['就業の場所', [{ text: '(雇入れ直後) ' }, ctx.v('workplace'), { text: '\n(変更の範囲) ' }, ctx.v('workplaceScope')]]],
      [['業務の内容', [{ text: '(雇入れ直後) ' }, ctx.v('duties'), { text: '\n(変更の範囲) ' }, ctx.v('dutiesScope')]]],
    ]),
    formGroup('労働時間\n休日', [
      [['始業・終業', val(ctx, 'hours')]],
      [['休憩時間', val(ctx, 'breakTime')], ['時間外労働', val(ctx, 'overtime')]],
      [['休日', val(ctx, 'holidays')]],
      [['休暇', val(ctx, 'leave')]],
    ]),
    formGroup('賃金', [
      [['基本賃金', [ctx.v('wageType', '月給'), { text: ' ' }, ctx.v('wage', '金額')]]],
      [['諸手当', val(ctx, 'allowances')]],
      [['割増賃金率', val(ctx, 'premium')]],
      [['締切・支払', val(ctx, 'payDay')]],
      ...more.map((p) => [p]),
    ]),
    formGroup('その他', [[['退職', val(ctx, 'retirement')]], [['社会保険', val(ctx, 'insurance')]], ...etc.map((p) => [p])]),
  ];
}

export const jpLaborConditions: TemplateDef = {
  id: 'jp-labor-conditions',
  name: '労働条件通知書',
  category: 'hr',
  layout: 'form',
  country: 'JP',
  locale: 'ja',
  summary: '労働基準法15条の明示事項をそろえた労働条件通知書。2024年4月改正の就業場所と業務の変更の範囲、更新上限まで',
  about: ['契約期間、就業場所、業務、労働時間、休日、賃金、退職の必須項目', '就業場所と業務の「変更の範囲」(2024年4月から必須)', '有期契約は更新の有無と更新上限を明示', '時給が最低賃金の全国平均を下回るとお知らせ'],
  text: {
    ko: { name: '労働条件通知書 (근로조건 통지서)', summary: '일본 노동기준법 15조 명시 사항을 갖춘 근로조건 통지서. 2024년 4월 개정 취업 장소와 업무의 변경 범위, 갱신 상한까지', about: ['계약 기간, 취업 장소, 업무, 근로시간, 휴일, 임금, 퇴직 필수 항목', '취업 장소와 업무의 「변경 범위」(2024년 4월부터 필수)', '유기 계약은 갱신 여부와 갱신 상한 명시', '시급이 최저임금 전국 평균보다 낮으면 알려 줘요'] },
    en: { name: 'Notice of Employment Terms (Japan)', summary: 'Japanese notice of employment terms under Labor Standards Act Article 15, including the April 2024 scope-of-change items', about: ['Contract term, place, duties, hours, holidays, wages, termination', 'Scope of changes to workplace and duties (required since April 2024)', 'Renewal and renewal cap for fixed-term contracts', 'Flags hourly wages below the national average minimum'] },
  },
  risk: 'high',
  fields: [
    F.date('issueDate', '交付日', { required: true, group: '基本情報' }),
    F.text('employee', '労働者氏名', { required: true, group: '基本情報' }),
    F.text('employer', '事業場名称', { required: true, group: '基本情報' }),
    F.text('employerAddr', '所在地', { group: '基本情報' }),
    F.text('employerRep', '使用者職氏名', { group: '基本情報', placeholder: '代表取締役 山田太郎' }),
    F.select('contractType', '契約期間', [['無期', '期間の定めなし'], ['有期', '期間の定めあり']], { group: '契約期間' }),
    F.date('startDate', '雇入れ日 / 契約開始日', { required: true, group: '契約期間' }),
    F.date('endDate', '契約終了日', { group: '契約期間', showIf: (v) => v.contractType === '有期' }),
    F.select('renewal', '更新の有無', [['更新する場合があり得る', '更新する場合があり得る'], ['自動的に更新する', '自動的に更新する'], ['契約の更新はしない', '契約の更新はしない']], { group: '契約期間', showIf: (v) => v.contractType === '有期' }),
    F.text('renewCap', '更新上限', { group: '契約期間', placeholder: '通算契約期間5年まで', showIf: (v) => v.contractType === '有期' }),
    F.text('workplace', '就業の場所(雇入れ直後)', { required: true, group: '業務' }),
    F.text('workplaceScope', '就業の場所(変更の範囲)', { required: true, group: '業務', placeholder: '会社の定める事業所' }),
    F.text('duties', '業務の内容(雇入れ直後)', { required: true, group: '業務' }),
    F.text('dutiesScope', '業務の内容(変更の範囲)', { required: true, group: '業務', placeholder: '会社の定める業務' }),
    F.text('hours', '始業・終業の時刻', { required: true, group: '労働時間', placeholder: '9時00分 〜 18時00分' }),
    F.text('breakTime', '休憩時間', { group: '労働時間', default: '60分' }),
    F.select('overtime', '所定時間外労働', [['有', '有'], ['無', '無']], { group: '労働時間' }),
    F.text('holidays', '休日', { required: true, group: '休日・休暇', placeholder: '土曜日、日曜日、国民の祝日、年末年始' }),
    F.text('leave', '休暇', { group: '休日・休暇', default: '年次有給休暇 6か月継続勤務後に10日' }),
    F.select('wageType', '基本賃金', [['月給', '月給'], ['日給', '日給'], ['時間給', '時間給']], { group: '賃金' }),
    F.money('wage', '金額', { required: true, group: '賃金' }),
    F.text('allowances', '諸手当', { group: '賃金', placeholder: '通勤手当(実費、月3万円まで)' }),
    F.text('premium', '割増賃金率', { group: '賃金', default: '法定時間外 月60時間以内25%、60時間超50%、休日35%、深夜25%' }),
    F.text('payDay', '締切日・支払日', { required: true, group: '賃金', placeholder: '毎月末日締め、翌月25日支払' }),
    F.text('retirement', '退職に関する事項', { group: '退職', default: '定年60歳、継続雇用制度あり(65歳まで)。自己都合退職は30日前までに届け出ること' }),
    F.text('insurance', '社会保険の加入', { group: 'その他', default: '厚生年金、健康保険、雇用保険、労災保険' }),
  ],
  build(ctx) {
    return [
      title('労働条件通知書'),
      para(ctx, 'date', '{{issueDate|交付日}}', 'right'),
      para(ctx, 'to', '{{employee|労働者氏名}} 殿'),
      para(ctx, 'from', '事業場名称 {{employer|事業場名称}}\n所在地 {{employerAddr|所在地}}\n使用者職氏名 {{employerRep|使用者職氏名}}', 'right'),
      form('conditions', laborGroups(ctx)),
      note(ctx, 'law', 'この通知書は労働基準法第15条に基づき交付するものです。以上のほかは、当社就業規則によります。'),
    ];
  },
  validate(v) {
    const issues: Issue[] = [];
    if (v.contractType === '有期') {
      if (!trim(v.endDate)) issues.push({ level: 'error', field: 'endDate', message: '期間の定めがある場合は契約終了日を入れてください' });
      issues.push(...dateOrder(v, 'startDate', 'endDate', '契約終了日が開始日より前になっています'));
      if (!trim(v.renewCap) && trim(v.renewal) !== '契約の更新はしない') issues.push({ level: 'warning', field: 'renewCap', message: '更新上限がある場合は明示が必要です(2024年4月から)' });
    }
    const w = num(v.wage);
    if (v.wageType === '時間給' && Number.isFinite(w) && w > 0 && w < JP_MIN_WAGE_AVG) issues.push({ level: 'warning', field: 'wage', message: `最低賃金は都道府県ごとに異なります(2025年度 全国加重平均${JP_MIN_WAGE_AVG}円)。勤務地の最低賃金を確認してください` });
    return issues;
  },
};

/* ══════════════════════════════════════════════
 * 9. 退職届 / 退職願
 * ══════════════════════════════════════════════ */

export const jpResignation: TemplateDef = {
  id: 'jp-resignation',
  name: '退職届',
  category: 'hr',
  parts: ['私儀', '退職日と理由', '提出日、所属、氏名、印', '宛先'],
  country: 'JP',
  locale: 'ja',
  summary: '退職届と退職願を切り替えて作れる書式。「私儀」から始まる定型文、退職日、届出日、所属と氏名',
  about: ['退職届(確定の届出)と退職願(お願い)を選択', '自己都合は「一身上の都合により」の定型表現', '退職日の14日以上前に届け出るよう案内'],
  text: {
    ko: { name: '退職届 (사직서)', summary: '퇴직계(확정 통보)와 퇴직원(요청)을 골라 만드는 일본식 사직서. 정형 문구, 퇴직일, 제출일, 소속과 이름', about: ['퇴직계와 퇴직원 중 선택', '자기 사정은 「一身上の都合により」 정형 표현', '퇴직일 14일 이상 전에 내도록 안내'] },
    en: { name: 'Resignation Letter (Japan)', summary: 'Japanese resignation notice or request with the standard wording, last day, date, department and name', about: ['Choose notice (todoke) or request (negai)', 'Standard wording for personal reasons', 'Reminds you to submit at least 14 days ahead'] },
  },
  risk: 'low',
  fields: [
    F.select('kind', '種類', [['届', '退職届'], ['願', '退職願']], { group: '基本情報' }),
    F.date('date', '提出日', { required: true, group: '基本情報' }),
    F.date('retireDate', '退職日', { required: true, group: '基本情報' }),
    F.select('reason', '理由', [['一身上の都合により', '一身上の都合'], ['会社都合により', '会社都合']], { group: '基本情報' }),
    F.text('company', '会社名', { required: true, group: '宛先' }),
    F.text('ceo', '代表者', { required: true, group: '宛先', placeholder: '代表取締役 山田太郎' }),
    F.text('dept', '所属', { group: '本人' }),
    F.text('name', '氏名', { required: true, group: '本人' }),
  ],
  build(ctx) {
    const negai = ctx.values.kind === '願';
    // 화면 목록에는 '一身上の都合'만 보이므로 문장에는 저장된 값을 쓴다
    const why = trim(ctx.values.reason) || '一身上の都合により';
    return [
      title(negai ? '退 職 願' : '退 職 届'),
      para(ctx, 'watakushi', '\n私儀\n', 'right'),
      para(
        ctx,
        'body',
        negai
          ? `このたび、${why}、{{retireDate|退職日}}をもって退職いたしたく、ここにお願い申し上げます。`
          : `このたび、${why}、{{retireDate|退職日}}をもって退職いたします。`
      ),
      para(ctx, 'date', '\n\n{{date|提出日}}'),
      para(ctx, 'from', '\n{{dept|所属}}\n{{name|氏名}}  印', 'right'),
      para(ctx, 'to', '\n\n{{company|会社名}}\n{{ceo|代表者}} 殿'),
    ];
  },
  validate(v) {
    const issues = dateOrder(v, 'date', 'retireDate', '退職日が提出日より前になっています');
    const d = trim(v.date);
    const r = trim(v.retireDate);
    if (d && r && (Date.parse(r) - Date.parse(d)) / 86_400_000 < 14) issues.push({ level: 'info', field: 'retireDate', message: '期間の定めのない雇用は、退職の申し入れから2週間で終了します。就業規則の期限も確認してください' });
    return issues;
  },
};

/* ══════════════════════════════════════════════
 * 10. 日報
 * ══════════════════════════════════════════════ */

export const jpDailyReport: TemplateDef = {
  id: 'jp-daily-report',
  name: '日報',
  category: 'work',
  layout: 'form',
  parts: ['承認欄', '本日の業務', '成果', '課題・反省', '明日の予定', '連絡事項'],
  country: 'JP',
  locale: 'ja',
  summary: '1日の業務を時間ごとに記録し、成果、課題、明日の予定をまとめる日報。上長の確認印欄つき',
  about: ['時間帯ごとの業務内容と結果を表で', '成果、課題、明日の予定を分けて記載', '担当、上長の確認印欄'],
  text: {
    ko: { name: '日報 (일일 보고서)', summary: '하루 업무를 시간대별로 기록하고 성과, 과제, 내일 계획을 정리하는 일본식 일일 보고서. 확인 도장란 포함', about: ['시간대별 업무 내용과 결과를 표로', '성과, 과제, 내일 계획을 나눠 기재', '담당, 상사 확인 도장란'] },
    en: { name: 'Daily Report (Japan)', summary: 'Japanese daily report with tasks by time, results, issues and tomorrow, with approval stamps', about: ['Tasks by time slot', 'Results, issues and tomorrow separated', 'Stamp boxes for you and your manager'] },
  },
  risk: 'low',
  fields: [
    F.date('date', '日付', { required: true, group: '基本情報' }),
    F.text('name', '氏名', { required: true, group: '基本情報' }),
    F.text('dept', '所属', { group: '基本情報' }),
    F.items('tasks', '本日の業務', [col('time', '時間', 'text', { width: 18, required: true }), col('content', '業務内容', 'text', { width: 50 }), col('result', '結果', 'text', { width: 30 })], { required: true, group: '業務', emptyRows: 6 }),
    F.area('achievements', '成果', { group: '報告' }),
    F.area('issues', '課題・反省', { group: '報告' }),
    F.area('tomorrow', '明日の予定', { group: '報告' }),
    F.area('remarks', '連絡事項', { group: '報告' }),
  ],
  build(ctx) {
    return [
      title('日 報'),
      approval(['担当', '上長']),
      kvRows('meta', [['日付', val(ctx, 'date')], ['氏名', val(ctx, 'name')], ['所属', val(ctx, 'dept')]]),
      itemsTable(ctx, 'tasks', 'tasks'),
      form('body', [
        formGroup('', [
          [bodyCell(ctx, '成果', 'achievements', 22)],
          [bodyCell(ctx, '課題・反省', 'issues', 22)],
          [bodyCell(ctx, '明日の予定', 'tomorrow', 22)],
          [bodyCell(ctx, '連絡事項', 'remarks', 16, '')],
        ]),
      ]),
    ];
  },
  validate() {
    return [];
  },
};

export const JP2 = [jpDeliveryNote, jpReceipt, jpPurchaseOrder, jpRingi, jpShimatsusho, jpTripReport, jpOutsourcing, jpLaborConditions, jpResignation, jpDailyReport];

/* ── 예시 값(가상 회사와 인물) ───────────────────── */

export const JP2_SAMPLES: Record<string, Values> = {
  'jp-delivery-note': {
    deliveryNo: 'DN-2026-0311', date: '2026-12-22', subject: '事務用品 12月分', orderRef: 'PO-2026-0457',
    toName: '株式会社ひかりデザイン', toHonor: '御中',
    fromName: '株式会社セビョク', fromAddr: '〒150-0002\n東京都渋谷区渋谷2-1-1 渋谷ビル5F', fromTel: '03-1234-5678', regNo: 'T1234567890123',
    items: [
      { desc: 'A4コピー用紙(500枚×5冊)', qty: '10', unit: '箱', price: '2800', rate: '10' },
      { desc: 'ボールペン 黒 10本入', qty: '5', unit: 'セット', price: '980', rate: '10' },
      { desc: 'ミネラルウォーター 500ml×24本', qty: '3', unit: 'ケース', price: '1680', rate: '8' },
    ],
    notes: 'ご不明な点がございましたら、担当までご連絡ください。',
  },
  'jp-receipt': {
    receiptNo: 'No. 000318', date: '2026-12-22', toName: '株式会社ひかりデザイン', toHonor: '御中',
    amount: '88000', rate: '10', purpose: 'Webサイト保守費(12月分)として', method: '銀行振込',
    fromName: '株式会社セビョク', fromAddr: '〒150-0002 東京都渋谷区渋谷2-1-1', fromTel: '03-1234-5678', regNo: 'T1234567890123',
  },
  'jp-purchase-order': {
    orderNo: 'PO-2026-0457', date: '2026-12-22', subject: 'パンフレット印刷', toName: '株式会社さくら印刷', toHonor: '御中',
    fromName: '株式会社セビョク', fromAddr: '〒150-0002 東京都渋谷区渋谷2-1-1', fromTel: '03-1234-5678', contact: '鈴木',
    items: [
      { desc: '会社案内パンフレット A4 8P フルカラー', qty: '2000', unit: '部', price: '95', rate: '10' },
      { desc: 'デザイン修正費', qty: '1', unit: '式', price: '30000', rate: '10' },
    ],
    deliveryDate: '2027-01-20', place: '当社 本社3F 総務部', payDate: '2027-02-28', payMethod: '銀行振込(振込手数料は当社負担)',
    notes: '色校正を1回お願いします。\n検査完了後、請求書をお送りください。',
  },
  'jp-ringi': {
    ringiNo: 'R-2026-112', date: '2026-12-22', applicant: '鈴木一郎', dept: '管理部 経理課', subject: '経費精算システム導入の件', deadline: '2027-01-10',
    amount: '1320000', vendor: '株式会社クラウドケイヒ',
    purpose: '紙とExcelによる経費精算をクラウド化し、申請から支払までの期間と経理の作業時間を削減する。',
    details: '経費精算クラウドの年間契約(利用者50名)\n導入支援(初期設定、研修2回)\n2027年4月から全社で運用開始',
    effect: '経理の月次作業 約40時間削減\n申請から支払までの期間を平均14日から5日に短縮\nペーパーレス化による保管コスト削減',
    options: [
      { name: 'A社 クラウドケイヒ', cost: '1320000', merit: '会計ソフトと自動連携', demerit: '初期費用あり' },
      { name: 'B社 セイサンPro', cost: '1080000', merit: '費用が安い', demerit: '連携は手作業' },
    ],
    attachments: '見積書(2社)\n導入スケジュール',
  },
  'jp-shimatsusho': {
    date: '2026-12-22', toName: '代表取締役 山田太郎', dept: '営業部', name: '佐藤健', incidentDate: '2026-12-18',
    incident: '12月18日、取引先への見積書送付時に、別の取引先向けの見積書を誤って添付し送信した。翌朝、先方からのご指摘により判明した。',
    cause: '送信前に添付ファイルの宛先と内容を確認しなかったこと、ファイル名に取引先名を含めていなかったことが原因である。',
    response: '同日中に両取引先へ電話と書面でお詫びし、誤送信したファイルの削除を依頼、削除完了の連絡を受けた。',
    prevention: '見積書のファイル名に取引先名と日付を入れる\n外部への添付ファイル送信は送信前に上長または同僚とダブルチェックする\nメールの送信取り消し機能(10秒)を設定する',
  },
  'jp-trip-report': {
    name: '鈴木一郎', dept: '営業部', date: '2026-12-17', destination: '大阪(株式会社なにわ商事)', period: '2026年12月15日〜12月16日(1泊2日)', companions: '佐藤健',
    purpose: '新サービスの導入提案と、来期の取引条件の協議',
    schedule: [
      { date: '12/15(火)', place: '株式会社なにわ商事 本社', content: '新サービスの提案、デモ実施' },
      { date: '12/16(水)', place: '同 物流センター', content: '現場見学、運用課題のヒアリング' },
    ],
    results: '新サービスの試験導入(3か月)について内諾を得た\n来期の取引条件は現行維持で合意',
    issues: '先方の基幹システムとのデータ連携方法が未確定',
    next: '1月中旬までに連携仕様の提案書を送付\n1月下旬にオンラインで定例会を開始',
    expenses: [
      { item: '交通費', detail: '東京〜新大阪 新幹線 往復', amount: '29440' },
      { item: '宿泊費', detail: 'ビジネスホテル 1泊', amount: '12800' },
      { item: '交際費', detail: '先方との会食(4名)', amount: '24000' },
    ],
  },
  'jp-outsourcing-contract': {
    date: '2026-12-22', partyA: '株式会社セビョク', partyAAddr: '東京都渋谷区渋谷2-1-1', partyARep: '代表取締役 山田太郎',
    partyB: '田中デザイン事務所 田中美咲', partyBAddr: '東京都世田谷区三軒茶屋1-2-3',
    services: 'コーポレートサイト(10ページ)のデザインおよびコーディング', deliverable: 'デザインデータ一式、HTML/CSSファイル一式',
    start: '2027-01-05', end: '2027-03-31', fee: '880000', tax: '別途', payDays: '30', court: '東京地方裁判所',
  },
  'jp-labor-conditions': {
    issueDate: '2026-12-22', employee: '高橋 陽菜', employer: '株式会社セビョク', employerAddr: '東京都渋谷区渋谷2-1-1', employerRep: '代表取締役 山田太郎',
    contractType: '有期', startDate: '2027-01-05', endDate: '2027-12-31', renewal: '更新する場合があり得る', renewCap: '通算契約期間5年まで',
    workplace: '本社(東京都渋谷区)', workplaceScope: '会社の定める事業所(在宅勤務を含む)', duties: 'Webサイトの運用、更新作業', dutiesScope: '会社の定める業務',
    hours: '9時00分 〜 18時00分', breakTime: '60分', overtime: '有', holidays: '土曜日、日曜日、国民の祝日、年末年始(12/29〜1/3)', leave: '年次有給休暇 6か月継続勤務後に10日',
    wageType: '月給', wage: '280000', allowances: '通勤手当(実費、月3万円まで)', premium: '法定時間外 月60時間以内25%、60時間超50%、休日35%、深夜25%', payDay: '毎月末日締め、翌月25日支払',
    retirement: '定年60歳、継続雇用制度あり(65歳まで)。自己都合退職は30日前までに届け出ること', insurance: '厚生年金、健康保険、雇用保険、労災保険',
  },
  'jp-resignation': {
    kind: '届', date: '2026-12-22', retireDate: '2027-01-31', reason: '一身上の都合により', company: '株式会社セビョク', ceo: '代表取締役 山田太郎', dept: '営業部 第一課', name: '佐藤健',
  },
  'jp-daily-report': {
    date: '2026-12-22', name: '高橋 陽菜', dept: '開発部',
    tasks: [
      { time: '9:00〜10:00', content: 'メール確認、朝会', result: '本日の優先順位を共有' },
      { time: '10:00〜12:00', content: 'お問い合わせフォームの改修', result: '実装完了、レビュー依頼済み' },
      { time: '13:00〜15:00', content: '請求書PDFの文字化け調査', result: '原因特定(フォント未埋め込み)' },
      { time: '15:00〜18:00', content: 'PDF出力の修正', result: 'テスト環境で確認済み' },
    ],
    achievements: 'お問い合わせフォームの改修を完了\n請求書PDFの文字化けを解消',
    issues: 'レビュー待ちが2件たまっている。依頼時に期限を伝える',
    tomorrow: 'PDF修正の本番反映\nレビュー指摘への対応',
    remarks: '12月29日(火)は年次有給休暇を取得します。',
  },
};
