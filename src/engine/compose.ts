import type { Block, CellPara, DocModel, FormCell, FormGroup, FormRow, GridCell, GridRow, Inline, KvRow, SignDrawn, SignatureParty } from './types';
import { localePack, type LocalePack } from './locale';
import { typeset } from './typeset';

/**
 * 렌더러 앞 단계. 양식이 만든 블록을 문서 관행에 맞는 모양으로 다시 짠다.
 * - 결재란은 제목 옆으로, 정보표와 서명란은 묶음 표로, 숫자 칸과 요약 상자는 표로 바꾼다.
 * - 미리보기와 워드가 같은 결과를 받으므로 두 렌더러는 적은 종류의 블록만 그리면 된다.
 * - 배치는 모든 언어가 같고, 서명란만 언어별 관행(locale.ts의 sign*)을 따른다.
 * 사용자 수정(custom.ts)은 이 단계 전에 끝나고, 블록 id는 그대로 둔다.
 */

const text = (runs: Inline[]) => runs.map((r) => r.text).join('');
/** 전각 기준 글자 수 */
const width = (s: string) => [...s].reduce((a, ch) => a + (/[ -~]/.test(ch) ? 0.56 : 1), 0);

/** 칸 이름 두 개가 한 줄에 들어갈 값인지 */
const isShort = (r: KvRow) => !/주소|소재지|住所|所在地|address/i.test(r.label) && text(r.value).split('\n').length === 1 && width(text(r.value)) <= 15;

/** 짧은 값은 두 칸씩 묶고 긴 값은 한 줄을 다 쓴다. 홀수로 남으면 끝까지 늘려 빈 이름 칸을 만들지 않는다 */
export function pack(cells: FormCell[], cols: 1 | 2 = 2): FormRow[] {
  if (cols === 1) return cells.map((c) => [c]);
  const out: FormRow[] = [];
  let wait: FormCell | null = null;
  for (const c of cells) {
    if (c.tall || c.paras || !isShort(c)) {
      if (wait) out.push([wait]);
      wait = null;
      out.push([c]);
    } else if (wait) {
      out.push([wait, c]);
      wait = null;
    } else wait = c;
  }
  if (wait) out.push([wait]);
  return out;
}

/** 당사자 한 명 → 묶음. 대표자(성명) 칸에 (인)을 붙인다 */
function partyGroup(p: SignatureParty, L: LocalePack): FormGroup {
  const lines: FormCell[] = p.lines.map((l) => ({ ...l }));
  let at = -1;
  lines.forEach((l, i) => {
    if (L.signName.test(l.label) && !(l.label === '상호(성명)' && at >= 0)) at = i;
  });
  // 개인은 대표자를 비워 두므로 상호(성명) 칸에 찍는다
  if (at >= 0 && lines[at].value.every((r) => r.placeholder) && /대표|代表/.test(lines[at].label)) {
    const alt = lines.findIndex((l) => l.label === '상호(성명)' || (l.label === '名称' && !l.value.every((r) => r.placeholder)));
    if (alt >= 0) at = alt;
  }
  if (at < 0) {
    lines.unshift({ label: L.signAdd, value: [{ text: '' }] });
    at = 0;
  }
  lines[at].seal = p.self ? true : 'text';
  const m = /^(.+?)([(（].+[)）])$/.exec(p.title);
  return { label: m ? `${m[1]}\n${m[2]}` : p.title, rows: pack(lines) };
}

const para = (runs: Inline[], mark?: string): CellPara => ({ runs, mark });

function one(b: Block, L: LocalePack): Block {
  switch (b.type) {
    case 'kv':
      return { id: b.id, type: 'form', groups: [{ rows: pack(b.rows, b.cols) }] };
    case 'callout':
      // 이름 칸이 좁으니 괄호 앞에서 줄을 바꾼다
      return b.label.length > 9 ? { ...b, label: b.label.replace(/\s*([(（][^)）]*[)）])$/, '\n$1') } : b;
    case 'summary':
      return { id: b.id, type: 'form', groups: [{ rows: [[{ label: b.label, value: [], paras: b.items.map((it) => para(it, L.bullet)) }]] }] };
    case 'stats':
      return {
        id: b.id,
        type: 'table',
        head: b.items.map((it) => it.label),
        align: b.items.map(() => 'center'),
        rows: [b.items.map((it) => [...it.value.map((r) => ({ ...r, bold: true })), ...(it.sub ? [{ text: `\n${it.sub}` }] : [])])],
      };
    default:
      return b;
  }
}

/** 서명 밑줄 표의 열 폭(%): 이름, 밑줄, 사이, 이름, 밑줄 */
const RULE_COLS = [13, 34, 6, 13, 34];

/**
 * 영문 서명란. 당사자가 둘이면 나란히, 한 명이면 Signature 오른쪽에 Date를 놓는다. 이름 없는 당사자는 편지 끝처럼 이름만 쓴다.
 * 미국 서명은 도장이 아니라 손글씨라, 저장된 그림은 우리 쪽(self) 서명 줄에만 넣는다
 */
function signRows(parties: SignatureParty[], L: LocalePack): { cols: number[]; rows: GridRow[] } {
  const rows: GridRow[] = [];
  const isSign = (l: KvRow) => /^signature/i.test(l.label);
  const linesOf = (p: SignatureParty): KvRow[] => (p.lines.some(isSign) ? p.lines : [{ label: L.signLabel, value: [] }, ...p.lines]);
  const pair = (p: SignatureParty, l?: KvRow): GridCell[] =>
    l ? [{ runs: [{ text: l.label }], small: true }, { runs: l.value.filter((r) => r.text), edge: 'b', seal: p.self && isSign(l) }] : [{ span: 2 }];
  const add = (a: GridCell[], b: GridCell[] | null, mm: number) => rows.push({ cells: b ? [...a, {}, ...b] : [...a, { span: 3 }], mm });
  for (let i = 0; i < parties.length; i += 2) {
    const [p, q] = [parties[i], parties[i + 1]];
    if (i) rows.push({ cells: [{ span: 5 }], mm: 6 });
    if (!p.title) {
      add([{ span: 2, seal: p.self }], null, 12);
      p.lines.forEach((l) => add([{ runs: l.value, span: 2 }], null, 6));
      continue;
    }
    const name = (x: SignatureParty): GridCell[] => [{ runs: [{ text: x.title, bold: true }], span: 2 }];
    add(name(p), q ? name(q) : null, 6);
    if (q) {
      const [a, b] = [linesOf(p), linesOf(q)];
      for (let n = 0; n < Math.max(a.length, b.length); n++) add(pair(p, a[n]), pair(q, b[n]), n ? 8 : 11);
      continue;
    }
    const all = linesOf(p);
    const date = all.find((l) => /^date/i.test(l.label));
    const rest = all.filter((l) => l !== date);
    add(pair(p, rest[0]), date ? pair(p, date) : null, 11);
    for (let n = 1; n < rest.length; n += 2) add(pair(p, rest[n]), rest[n + 1] ? pair(p, rest[n + 1]) : null, 8);
  }
  return { cols: RULE_COLS, rows };
}

/** 서명란 짜기. 영문은 서명 밑줄, 그 밖은 둘 이상이면 묶음 표, 한 명이면 오른쪽 아래 이름 줄 */
export function drawSign(parties: SignatureParty[], L: LocalePack): SignDrawn {
  if (L.signRules) return signRows(parties, L);
  const groups = parties.map((p) => partyGroup(p, L));
  return parties.length === 1 ? { lines: groups[0].rows.flat() } : { groups };
}

function tocItems(blocks: Block[]): Array<{ text: string; range?: string }> {
  const chapters = blocks.some((b) => b.type === 'heading' && b.level === 1);
  const out: Array<{ text: string; range?: string }> = [];
  let first = '';
  let last = '';
  const close = () => {
    if (out.length && first) out[out.length - 1].range = first === last ? first : `${first} ${/条$/.test(first) ? '〜' : '~'} ${last}`;
    first = last = '';
  };
  for (const b of blocks) {
    if (b.type !== 'heading') continue;
    const lv = b.level ?? 2;
    if (lv === (chapters ? 1 : 2)) {
      close();
      out.push({ text: b.text });
    } else if (chapters && lv === 3) {
      const n = /^[제第]\d+[조条]/.exec(b.text)?.[0];
      if (n) {
        first ||= n;
        last = n;
      }
    }
  }
  close();
  return out;
}

export function compose(doc: DocModel): DocModel {
  const L = localePack(doc.locale);
  const src = typeset(doc.blocks, L);
  const out: Block[] = [];
  const ap = src.find((b) => b.type === 'approval');
  const hasTitle = src.some((b) => b.type === 'title');
  for (const b of src) {
    if (b.type === 'approval' && hasTitle && b === ap) continue;
    if (b.type === 'title' && ap?.type === 'approval' && !out.some((x) => x.type === 'title')) {
      out.push({ ...b, roles: { id: ap.id, names: ap.roles } });
      continue;
    }
    if (b.type === 'toc') {
      out.push({ ...b, items: b.items?.length ? b.items : tocItems(src) });
      continue;
    }
    out.push(b.type === 'signature' && !b.issuer ? { ...b, drawn: drawSign(b.parties, L) } : one(b, L));
  }
  return { ...doc, blocks: out };
}

/** 세로로 합칠 칸 수. 0이면 위 칸에 먹힌 자리다 */
export function rowSpans(rows: Inline[][][], merge = 0): number[][] {
  const n = rows.map((r) => r.map(() => 1));
  for (let c = 0; c < merge; c++) {
    for (let i = rows.length - 1; i > 0; i--) {
      const same = text(rows[i][c] ?? []) !== '' && Array.from({ length: c + 1 }, (_, k) => k).every((k) => text(rows[i][k]) === text(rows[i - 1][k]));
      if (same) {
        n[i - 1][c] += n[i][c];
        n[i][c] = 0;
      }
    }
  }
  return n;
}
