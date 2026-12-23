import type { Block, Inline } from './types';
import type { LocalePack } from './locale';

/**
 * 문장부호를 나라의 조판 관행으로 바꾼다. 양식은 자판에 있는 글자로 쓰고, 그리기 직전에 여기서 한 번 고친다.
 * - 영문: 곧은 따옴표를 둥근 따옴표로
 * - 일문: 일본어에 붙은 괄호와 쌍점을 전각으로
 * - 공통: 줄표로 쓴 글머리표를 나라별 글머리표로
 * 저장된 값은 건드리지 않는다. 여러 번 거쳐도 결과가 같다.
 */

const CJK = /[\u3005\u3040-\u30ff\u4e00-\u9fff]/;
/** 지울 글자 자리. 조각(run) 길이를 맞춰 두고 마지막에 뺀다 */
const DROP = '\u0000';

function english(src: string): string {
  const out = [...src.split('')];
  let open = false;
  out.forEach((ch, i) => {
    if (ch !== '"' && ch !== "'") return;
    const prev = i ? out[i - 1] : ' ';
    const starts = /[\s([{\u201c\u2018\u2014\u2013/-]/.test(prev);
    if (ch === "'") {
      // 5' 같은 피트 표시는 둔다
      if (/\d/.test(prev) && !/[a-z]/i.test(out[i + 1] ?? '')) return;
      out[i] = starts ? '\u2018' : '\u2019';
      return;
    }
    // 6" 같은 인치 표시는 둔다
    if (!open && /\d/.test(prev)) return;
    open = !open && starts;
    out[i] = open ? '\u201c' : '\u201d';
  });
  return out.join('');
}

function japanese(src: string): string {
  const out = src.split('');
  const wait: number[] = [];
  const tight = (i: number) => {
    // 전각 괄호는 제 폭 안에 여백이 있어 앞의 빈칸을 뺀다
    if (out[i - 1] === ' ' && CJK.test(out[i - 2] ?? '')) out[i - 1] = DROP;
  };
  for (let i = 0; i < out.length; i++) {
    const ch = out[i];
    if (ch === '(') wait.push(i);
    else if (ch === ')') {
      const a = wait.pop();
      if (a === undefined) continue;
      const inner = src.slice(a + 1, i);
      // (%)나 (A)처럼 짧은 기호는 좁은 표 머리에 많아 반각으로 둔다
      if (CJK.test(inner) || (inner.length > 2 && /[\u3005\u3040-\u30ff\u4e00-\u9fff」』）]/.test(src[a - 1] ?? ''))) {
        tight(a);
        out[a] = '（';
        out[i] = '）';
      }
    } else if (ch === ':' && CJK.test(src[i - 1] ?? '')) {
      out[i] = '：';
      if (out[i + 1] === ' ') out[i + 1] = DROP;
    }
  }
  return out.join('');
}

const clean = (s: string) => s.split(DROP).join('');

export function typesetText(s: string, L: LocalePack): string {
  return L.id === 'en' ? english(s) : L.id === 'ja' ? clean(japanese(s)) : s;
}

/** 괄호나 따옴표가 조각 사이에 걸쳐 있어도 짝을 맞춘다 */
function typesetRuns(runs: Inline[], L: LocalePack): Inline[] {
  const all = runs.map((r) => r.text).join('');
  const done = L.id === 'en' ? english(all) : japanese(all);
  let at = 0;
  return runs.map((r) => {
    const text = clean(done.slice(at, at + r.text.length));
    at += r.text.length;
    return text === r.text ? r : { ...r, text };
  });
}

const TEXT_KEYS = new Set(['text', 'label', 'title', 'sub', 'cap']);
const LIST_KEYS = new Set(['head', 'roles', 'names']);
const isRuns = (v: unknown[]): v is Inline[] => v.length > 0 && v.every((x) => !!x && typeof x === 'object' && typeof (x as Inline).text === 'string' && !('type' in x) && !('range' in x));

function walk(v: unknown, L: LocalePack): unknown {
  if (Array.isArray(v)) return isRuns(v) ? typesetRuns(v, L) : v.map((x) => walk(x, L));
  if (!v || typeof v !== 'object') return v;
  return Object.fromEntries(
    Object.entries(v).map(([k, x]) => {
      if (typeof x === 'string') return [k, k === 'mark' && x === '-' ? L.bullet : TEXT_KEYS.has(k) ? typesetText(x, L) : x];
      if (LIST_KEYS.has(k) && Array.isArray(x)) return [k, x.map((t) => (typeof t === 'string' ? typesetText(t, L) : t))];
      return [k, walk(x, L)];
    })
  );
}

export const typeset = (blocks: Block[], L: LocalePack): Block[] => (L.id === 'ko' ? blocks : (walk(blocks, L) as Block[]));
