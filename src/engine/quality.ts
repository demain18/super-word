import type { Block, Inline, Issue, TemplateDef, Values } from './types';
import { buildDoc, withDefaults } from './build';
import { compose } from './compose';
import { blockMm, fitDoc, pageH } from './fit';
import { REGION_KEY } from './regions';
import { SAMPLE_VALUES } from './samples';
import { localePack } from './locale';
import { docStyle, lookOf } from './style';
import { validateDoc } from './validate';

/**
 * 양식 품질 검사. 양식 하나가 카탈로그에 올라갈 만한지 코드로 확인할 수 있는 것만 본다.
 * errors가 있으면 `npm test`가 실패한다. warnings는 사람이 보고 판단한다.
 * 기준 설명은 docs/TEMPLATES.md 2절, 워드 쪽수 확인은 scripts/check-word.mjs.
 */

export interface QualityRow {
  id: string;
  errors: string[];
  warnings: string[];
}

const STYLES = [null, 'corporate', 'global-startup', 'government'] as const;
const HANGUL = /[가-힣]/;
const BROKEN = /undefined|NaN|\[object |\bnull\b|Infinity|\{\{|\}\}/;

/** 문서 안의 모든 글자 조각 */
function inlinesOf(x: unknown, out: Inline[] = []): Inline[] {
  if (Array.isArray(x)) x.forEach((y) => inlinesOf(y, out));
  else if (x && typeof x === 'object') {
    const o = x as Record<string, unknown>;
    if (typeof o.text === 'string') out.push(o as unknown as Inline);
    Object.values(o).forEach((y) => typeof y === 'object' && inlinesOf(y, out));
  }
  return out;
}

/** 표 머리처럼 문자열로만 적힌 이름까지 모은 글 전체 */
function textOf(x: unknown): string {
  if (typeof x === 'string') return x;
  if (Array.isArray(x)) return x.map(textOf).join('\n');
  if (x && typeof x === 'object') return Object.entries(x).filter(([k]) => !['id', 'type', 'field', 'align', 'kind', 'edge', 'locale'].includes(k)).map(([, v]) => textOf(v)).join('\n');
  return '';
}

/** 미국 양식은 상단 바에서 고른 주를 늘 함께 받는다 */
const withRegion = (tpl: TemplateDef, v: Values): Values => (tpl.country === 'US' && !v[REGION_KEY] ? { ...v, [REGION_KEY]: 'CA' } : v);

const snapshot = (tpl: TemplateDef, v: Values) => JSON.stringify([buildDoc(tpl, v).blocks, tpl.validate?.(withDefaults(tpl, v)) ?? []]);

/** 바꿔 넣어 볼 값들 */
function tries(f: TemplateDef['fields'][number], now: Values[string]): Values[string][] {
  switch (f.type) {
    case 'select':
      return (f.options ?? []).map((o) => o.value);
    case 'date':
      return ['2031-05-06', '2019-05-06', ''];
    case 'number':
    case 'money':
      return ['7', '7654321', ''];
    case 'items':
      return [[...(Array.isArray(now) ? now : []), Object.fromEntries((f.columns ?? []).map((c) => [c.id, c.type === 'date' ? '2031-05-06' : c.type === 'text' ? 'ZZQ' : '7']))]];
    default:
      return ['ZZQ', ''];
  }
}

/** 값을 바꿔도 문서와 검증이 그대로인 입력 칸. 사용자가 채워도 아무 일이 없는 칸이다 */
function deadFields(tpl: TemplateDef, sample: Values): string[] {
  const selects = tpl.fields.filter((f) => f.type === 'select');
  // 고르는 값에 따라 쓰이는 칸이 있어 선택지를 하나씩 바꾼 상태에서도 본다
  const plain = [sample, {}, ...selects.flatMap((f) => (f.options ?? []).map((o) => ({ ...sample, [f.id]: o.value }))), ...(tpl.country === 'US' ? [{ ...sample, [REGION_KEY]: 'OTHER' }] : [])] as Values[];
  // 이름을 적어야 나타나는 칸(보증인 주소 등)이 있어 빈 칸을 모두 채운 상태, 표를 비운 상태에서도 본다
  const filled = (v: Values, items: boolean): Values =>
    Object.fromEntries(tpl.fields.map((f) => {
      const now = v[f.id];
      if (f.type === 'items') return [f.id, items ? now : []];
      return [f.id, now === undefined || now === '' ? (f.default ?? (f.type === 'date' ? '2027-03-04' : f.type === 'number' || f.type === 'money' ? '5' : f.options?.[0]?.value ?? 'QQX')) : now];
    })) as Values;
  const bases = [...plain, ...plain.map((v) => filled(v, true)), filled(sample, false)];
  const left = new Set(tpl.fields.map((f) => f.id));
  for (const b of bases) {
    if (!left.size) break;
    const base = withRegion(tpl, b);
    const before = snapshot(tpl, base);
    for (const f of tpl.fields) {
      if (!left.has(f.id) || (f.showIf && !f.showIf(withDefaults(tpl, base)))) continue;
      if (tries(f, base[f.id]).some((x) => snapshot(tpl, { ...base, [f.id]: x }) !== before)) left.delete(f.id);
    }
  }
  return [...left];
}

/** 한 장짜리 서식이 조금 넘쳐 서명만 다음 쪽에 남는 스타일 */
function lonelySign(tpl: TemplateDef, v: Values): string[] {
  const doc = buildDoc(tpl, v);
  if (doc.layout !== 'form' || doc.blocks.some((b) => b.type === 'break' || b.type === 'cover')) return [];
  return STYLES.flatMap((name) => {
    const s = docStyle(name, localePack(doc.locale), doc.layout);
    if (fitDoc(doc, s).single) return [];
    const blocks = compose(doc).blocks;
    const mm = (b: Block) => blockMm(b, s, lookOf(s), doc.layout);
    // 서명 바로 앞이 문단이면 서명과 함께 넘어가니 괜찮다. 표로 끝나고 서명이 오는 문서만 문제다
    const at = blocks.findIndex((b) => b.type === 'signature');
    const prev = blocks[at - 1];
    if (at < 1 || (prev.type === 'paragraph' && !prev.note)) return [];
    const rest = blocks.slice(0, at).reduce((a, b) => a + mm(b), 0);
    return rest <= pageH(doc.locale) ? [name ?? 'classic'] : [];
  });
}

export function auditQuality(tpl: TemplateDef): QualityRow {
  const errors: string[] = [];
  const warnings: string[] = [];
  const raw = SAMPLE_VALUES[tpl.id];
  if (!raw) return { id: tpl.id, errors: ['예시 값이 없음'], warnings };
  const sample = withRegion(tpl, raw);
  const blank = withRegion(tpl, {});
  const [full, empty] = [buildDoc(tpl, sample), buildDoc(tpl, blank)];

  // 1. 예시로 채우면 완성된 문서여야 한다
  const holes = [...new Set(inlinesOf(full.blocks).filter((r) => r.placeholder && r.text.trim()).map((r) => r.text))];
  if (holes.length) errors.push(`예시로 채워도 빈자리가 남음: ${holes.join(', ')}`);
  const bad = validateDoc(tpl, sample).filter((i) => i.level === 'error' || i.level === 'empty');
  if (bad.length) errors.push(`예시 값에 오류가 있음: ${bad.map((i) => i.message).join(', ')}`);

  // 2. 깨진 글자
  for (const [name, d] of [['예시', full], ['빈 양식', empty]] as const) {
    const hit = BROKEN.exec(textOf(d.blocks));
    if (hit) errors.push(`${name}에 깨진 글자가 있음: ${hit[0]}`);
  }

  // AI 대화 편집과 강조가 id로 자리를 찾으므로 겹치면 엉뚱한 곳을 고친다
  for (const d of [full, empty]) {
    const ids = d.blocks.map((b) => b.id);
    const twice = [...new Set(ids.filter((x, i) => ids.indexOf(x) !== i))];
    if (twice.length) errors.push(`블록 id가 겹침: ${twice.join(', ')}`);
  }

  // 3. 외국 양식에 한국어가 섞이지 않아야 한다
  if (tpl.country && tpl.country !== 'KR') {
    const issues: Issue[] = [sample, blank].flatMap((v) => validateDoc(tpl, v));
    const spots: Array<[string, string]> = [
      ['문서', textOf([full.blocks, empty.blocks])],
      ['입력 칸', textOf(tpl.fields.map((f) => [f.label, f.group, f.hint, f.placeholder, f.options, f.columns?.map((c) => c.label)]))],
      ['검증 안내', issues.map((i) => i.message).join('\n')],
    ];
    for (const [name, t] of spots) if (HANGUL.test(t)) errors.push(`${name}에 한국어가 섞임`);
  }
  // 화면 언어별 설명. 기본 설명은 한국과 미국 양식이 한국어, 일본 양식이 일본어다. 한국 양식은 한국어만 둔다
  for (const lang of tpl.country === 'US' ? (['en', 'ja'] as const) : tpl.country === 'JP' ? (['ko', 'en'] as const) : []) {
    if (!tpl.text?.[lang]?.summary || !tpl.text[lang]?.about?.length) errors.push(`text.${lang} 설명이 없음`);
  }

  // 4. 입력 칸은 모두 쓸모가 있어야 한다
  const dead = deadFields(tpl, raw);
  if (dead.length) errors.push(`값을 바꿔도 달라지는 게 없는 칸: ${dead.join(', ')}`);
  const loose = tpl.fields.filter((f) => !f.group).map((f) => f.id);
  if (loose.length) errors.push(`묶음 이름(group)이 없는 칸: ${loose.join(', ')}`);

  // 5. 쪽 모양
  const lonely = [...new Set([...lonelySign(tpl, sample), ...lonelySign(tpl, blank)])];
  if (lonely.length) errors.push(`서명만 다음 쪽에 남음: ${lonely.join(', ')}`);

  // 6. 사람이 볼 것
  if (!tpl.validate) warnings.push('틀리기 쉬운 곳을 막는 검증(validate)이 없음');
  if (tpl.about.length < 3) warnings.push('특징(about)이 세 가지보다 적음');
  if (tpl.risk === 'high' && !validateDoc(tpl, sample).length && !validateDoc(tpl, blank).some((i) => i.level === 'warning' || i.level === 'info')) warnings.push('법률 문서인데 관할이나 요건 안내가 없음');
  return { id: tpl.id, errors, warnings };
}
