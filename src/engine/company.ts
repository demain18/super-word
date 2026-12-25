import type { Block, DocBrand, DocLayout, TemplateDef, Values } from './types';
import { NO_SIDE, SIDE_KEY, sideAt, sidesOf } from './sides';

/**
 * 회사 정보(한 번 저장해 두면 모든 문서에 들어가는 우리 회사 정보)와 문서 모양 고르기.
 * 로고와 직인은 values.__brand 한 행에 data URL로 넣어, 저장한 문서를 다시 열거나 워드로 받을 때도 같이 간다.
 */

export const BRAND_KEY = '__brand';

export type CompanyKey = 'name' | 'ceo' | 'bizNo' | 'addr' | 'tel' | 'email';

export interface CompanyProfile {
  name: string;
  ceo: string;
  bizNo: string;
  addr: string;
  tel: string;
  email: string;
  /** 로고(data URL, png 또는 jpeg) */
  logo?: string;
  /** 직인(data URL, 흰 바탕을 지운 png) */
  seal?: string;
}

export const EMPTY_COMPANY: CompanyProfile = { name: '', ceo: '', bizNo: '', addr: '', tel: '', email: '' };

const IMG = /^data:image\/(png|jpeg);base64,[A-Za-z0-9+/=]+$/;
/** 이미지 한 장 최대 길이(약 150KB) */
export const MAX_IMAGE_CHARS = 200_000;
export const okImage = (s: unknown): s is string => typeof s === 'string' && s.length <= MAX_IMAGE_CHARS && IMG.test(s);

/** 우리 회사 쪽 칸을 찾는다: 고른 쪽(양쪽이 서명하는 문서) → 명시한 칸 → 고용주 → 공급자 → 발주자 → 위임인 → 제안사 → 회사 */
export function companyFieldMap(tpl: TemplateDef, values: Values = {}): Partial<Record<CompanyKey, string>> {
  const has = new Set(tpl.fields.map((f) => f.id));
  const at = sideAt(tpl, values);
  if (at === NO_SIDE) return {};
  if (at !== undefined) return Object.fromEntries(Object.entries(sidesOf(tpl)[at].map).filter(([, id]) => id && has.has(id)));
  if (tpl.company) return Object.fromEntries(Object.entries(tpl.company).filter(([, id]) => id && has.has(id)));
  const prefixes: Array<[string, string]> = [
    ['employer', 'employer'],
    ['sup', 'supName'],
    ['buy', 'buyName'],
    ['principal', 'principal'],
    ['proposer', 'proposer'],
    ['', 'company'],
  ];
  for (const [p, nameId] of prefixes) {
    if (!has.has(nameId)) continue;
    const id = (suffix: string) => (p ? `${p}${suffix}` : suffix.charAt(0).toLowerCase() + suffix.slice(1));
    const map: Partial<Record<CompanyKey, string>> = {
      name: nameId,
      ceo: id('Ceo'),
      bizNo: id('BizNo'),
      addr: id('Addr'),
      tel: id('Tel'),
      email: id('Email'),
    };
    return Object.fromEntries(Object.entries(map).filter(([, f]) => f && has.has(f)));
  }
  return {};
}

/**
 * 회사 정보를 값에 넣는다. 이미 적힌 칸은 덮지 않는다(overwrite면 덮는다).
 * 로고, 직인이 있으면 __brand도 넣는다.
 */
export function applyCompany(tpl: TemplateDef, values: Values, co: CompanyProfile | null, overwrite = false): Values {
  if (!co) return values;
  const out: Values = { ...values };
  for (const [key, field] of Object.entries(companyFieldMap(tpl, values)) as Array<[CompanyKey, string]>) {
    const v = String(co[key] ?? '').trim();
    if (!v) continue;
    if (overwrite || !String(out[field] ?? '').trim()) out[field] = v;
  }
  const logo = okImage(co.logo) ? co.logo : '';
  const seal = okImage(co.seal) ? co.seal : '';
  if (logo || seal) out[BRAND_KEY] = [{ logo, seal, company: co.name.trim() }];
  else if (overwrite) delete out[BRAND_KEY];
  return out;
}

/** 회사 정보를 지울 때: 회사 정보로 채워졌던 칸(값이 같은 칸)과 로고, 직인을 문서에서 뺀다 */
export function removeCompany(tpl: TemplateDef, values: Values, co: CompanyProfile | null): Values {
  const out: Values = { ...values };
  delete out[BRAND_KEY];
  if (!co) return out;
  for (const [key, field] of Object.entries(companyFieldMap(tpl, values)) as Array<[CompanyKey, string]>) {
    const v = String(co[key] ?? '').trim();
    if (v && String(out[field] ?? '').trim() === v) delete out[field];
  }
  return out;
}

/** 우리 회사 쪽을 바꾼다: 전에 고른 쪽에 넣었던 회사 정보를 빼고 새로 고른 쪽의 빈 칸에 넣는다 */
export function chooseSide(tpl: TemplateDef, values: Values, side: string, co: CompanyProfile | null): Values {
  return applyCompany(tpl, { ...removeCompany(tpl, values, co), [SIDE_KEY]: side }, co);
}

export function brandOf(values: Values): DocBrand | undefined {
  const row = Array.isArray(values[BRAND_KEY]) ? (values[BRAND_KEY] as Array<Record<string, string>>)[0] : undefined;
  if (!row) return undefined;
  const brand: DocBrand = {};
  if (okImage(row.logo)) brand.logo = row.logo;
  if (okImage(row.seal)) brand.seal = row.seal;
  if (row.company) brand.company = String(row.company).slice(0, 60);
  return brand.logo || brand.seal ? brand : undefined;
}

/** 문서 모양: 템플릿이 정한 것 → 서명 당사자가 둘 이상이면 계약서 → 조항 문서 → 분야 */
export function layoutOf(tpl: TemplateDef, blocks: Block[]): DocLayout {
  if (tpl.layout) return tpl.layout;
  const sig = blocks.find((b) => b.type === 'signature');
  if (sig && sig.type === 'signature' && sig.parties.length >= 2) return 'contract';
  // 국내 규정과 규칙(제1조, 제2조…)도 계약서와 같은 조항 문서로 짠다
  if ((tpl.locale ?? 'ko') === 'ko' && blocks.filter((b) => b.type === 'heading' && /^제\s?\d+조/.test(b.text)).length >= 3) return 'contract';
  if (tpl.category === 'trade') return 'trade';
  if (tpl.category === 'report' || tpl.category === 'work') return 'report';
  return 'standard';
}
