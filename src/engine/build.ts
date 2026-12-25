import type { BuildCtx, DocModel, FieldDef, Inline, ItemRow, TemplateDef, Values } from './types';
import { formatBizNo, formatDecimal, formatNumber, formatPhone, parseNumber } from './format';
import { localePack, type LocalePack } from './locale';
import { applyCustom } from './custom';
import { brandOf, layoutOf } from './company';
import { markSide } from './sides';

/** 필드 하나의 표시용 문자열(형식화 포함). 비어 있으면 '' */
export function displayValue(field: FieldDef | undefined, raw: unknown, L: LocalePack = localePack('ko')): string {
  if (raw === undefined || raw === null) return '';
  if (Array.isArray(raw)) return '';
  const s = String(raw).trim();
  if (!s) return '';
  if (!field) return s;
  switch (field.type) {
    case 'date':
      return L.formatDate(s);
    case 'money': {
      const n = parseNumber(s);
      return Number.isFinite(n) ? L.formatMoney(n) : s;
    }
    case 'number': {
      const n = parseNumber(s);
      if (!Number.isFinite(n)) return s;
      return formatDecimal(n);
    }
    case 'bizno':
      return formatBizNo(s);
    case 'phone':
      return formatPhone(s);
    case 'select':
      return field.options?.find((o) => o.value === s)?.label ?? s;
    default:
      return s;
  }
}

/** 기본값을 채운 입력값. 템플릿이 정한 default만 넣고 사용자 값은 건드리지 않는다 */
export function withDefaults(tpl: TemplateDef, values: Values): Values {
  const out: Values = { ...values };
  for (const f of tpl.fields) {
    if (out[f.id] === undefined && f.default !== undefined) out[f.id] = f.default;
  }
  return out;
}

/** 모두 지운 상태. 기본값이 있는 칸은 빈 글자로 남겨야 기본값이 다시 들어오지 않는다. 고르는 칸은 비울 수 없어 기본 선택으로 돌아간다 */
export function clearedValues(tpl: TemplateDef): Values {
  return Object.fromEntries(tpl.fields.filter((f) => f.default !== undefined && f.type !== 'select').map((f) => [f.id, '']));
}

/** 손으로 쓸 자리의 길이. 들어갈 값에 맞춘다 */
function blankOf(f: FieldDef | undefined): number | 'date' {
  switch (f?.type) {
    case 'date':
      return 'date';
    case 'number':
      return 2.5;
    case 'select':
    case 'items':
      return 4;
    case 'money':
    case 'phone':
    case 'bizno':
      return 7;
    case 'email':
    case 'textarea':
      return 10;
  }
  const label = f?.label ?? '';
  if (/주소|소재지|address|住所|所在地/i.test(label)) return 13;
  if (/장소|location|場所/i.test(label)) return 8;
  if (/목적|내용|사유|purpose|reason|目的|内容|理由/i.test(label)) return 10;
  return 6;
}

export function makeCtx(tpl: TemplateDef, values: Values): BuildCtx {
  const byId = new Map(tpl.fields.map((f) => [f.id, f]));
  const L = localePack(tpl.locale);
  const s = (id: string) => displayValue(byId.get(id), values[id], L);
  const v = (id: string, fallback?: string): Inline => {
    const text = s(id);
    if (text) return { text, field: id };
    const label = fallback ?? byId.get(id)?.label ?? id;
    return { text: `[${label}]`, field: id, placeholder: true, blank: blankOf(byId.get(id)) };
  };
  const items = (id: string): ItemRow[] => {
    const raw = values[id];
    if (!Array.isArray(raw)) return [];
    return raw.filter((r) => r && Object.values(r).some((x) => String(x ?? '').trim()));
  };
  // {{id}} 또는 {{id|대체 라벨}}
  const t = (text: string): Inline[] => {
    const out: Inline[] = [];
    const re = /\{\{\s*([\w-]+)(?:\|([^}]+))?\s*\}\}/g;
    let last = 0;
    let m: RegExpExecArray | null;
    while ((m = re.exec(text))) {
      if (m.index > last) out.push({ text: text.slice(last, m.index) });
      out.push(v(m[1], m[2]));
      last = m.index + m[0].length;
    }
    if (last < text.length) out.push({ text: text.slice(last) });
    return out;
  };
  return {
    values,
    v,
    s,
    has: (id) => {
      const raw = values[id];
      if (Array.isArray(raw)) return items(id).length > 0;
      return !!String(raw ?? '').trim();
    },
    items,
    t,
    field: (id) => byId.get(id),
    locale: L.id,
    region: typeof values.__region === 'string' ? values.__region : '',
  };
}

/** 템플릿 + 입력값 → 문서 모델 */
export function buildDoc(tpl: TemplateDef, values: Values): DocModel {
  const filled = withDefaults(tpl, values);
  const ctx = makeCtx(tpl, filled);
  const blocks = markSide(tpl, filled, applyCustom(tpl.build(ctx), filled));
  return { templateId: tpl.id, title: tpl.name, locale: tpl.locale ?? 'ko', layout: layoutOf(tpl, blocks), brand: brandOf(values), blocks };
}

/* ── 템플릿 작성 도우미 ───────────────────────── */

/** 일반 텍스트 Inline */
export const txt = (text: string, bold = false): Inline => ({ text, bold: bold || undefined });

/** 반복 행 값을 열 형식대로 표시 문자열로 */
export function cellText(type: string, raw: string | undefined, L: LocalePack = localePack('ko')): string {
  const s = String(raw ?? '').trim();
  if (!s) return '';
  if (type === 'money') {
    const n = parseNumber(s);
    if (!Number.isFinite(n)) return s;
    return L.id === 'ko' ? formatNumber(n) : L.formatMoney(n);
  }
  if (type === 'number') {
    const n = parseNumber(s);
    if (!Number.isFinite(n)) return s;
    return formatDecimal(n);
  }
  if (type === 'date') return L.formatDate(s);
  return s;
}
