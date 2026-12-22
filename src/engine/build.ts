import type { BuildCtx, DocModel, FieldDef, Inline, ItemRow, TemplateDef, Values } from './types';
import { formatBizNo, formatNumber, formatPhone, parseNumber } from './format';
import { localePack, type LocalePack } from './locale';
import { applyCustom } from './custom';
import { brandOf, layoutOf } from './company';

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
      return L.id === 'ko' ? formatNumber(n) : n.toLocaleString('en-US', { maximumFractionDigits: 2 });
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

export function makeCtx(tpl: TemplateDef, values: Values): BuildCtx {
  const byId = new Map(tpl.fields.map((f) => [f.id, f]));
  const L = localePack(tpl.locale);
  const s = (id: string) => displayValue(byId.get(id), values[id], L);
  const v = (id: string, fallback?: string): Inline => {
    const text = s(id);
    if (text) return { text, field: id };
    const label = fallback ?? byId.get(id)?.label ?? id;
    return { text: `[${label}]`, field: id, placeholder: true };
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
  const blocks = applyCustom(tpl.build(ctx), filled);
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
    return L.id === 'ko' ? formatNumber(n) : n.toLocaleString('en-US', { maximumFractionDigits: 2 });
  }
  if (type === 'date') return L.formatDate(s);
  return s;
}
