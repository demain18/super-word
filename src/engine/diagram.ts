import type { Block, GridCell, GridRow, Inline } from './types';
import { daysBetween, parseDate } from './format';

/** 칸으로 그리는 그림. 워드에서도 글자를 고칠 수 있게 그림 파일 대신 표로 만든다 */

export interface OrgNode {
  name: string;
  /** 책임자, 인원 같은 둘째 줄 */
  sub?: string;
  children: OrgNode[];
}

const cell = (name: string, sub: string | undefined, span: number, kind: 'head' | 'box', field: string): GridCell => ({
  runs: [{ text: name, bold: true, field }, ...(sub ? [{ text: `\n${sub}`, field }] : [])],
  span,
  kind,
  align: 'center',
});
const gap = (span: number, edge?: string): GridCell => ({ span, edge });

/** 한 줄에 그릴 부문 수의 한도. 넘으면 다음 단으로 내린다 */
const PER_ROW = 7;

/** 최상위 한 곳 아래 부문들, 그 아래 팀들을 상자와 선으로 잇는다 */
export function orgGrid(id: string, root: OrgNode, field: string): Block {
  const divs = root.children;
  const n = Math.max(1, Math.min(PER_ROW, divs.length));
  // 부문마다 네 칸: 빈칸, 상자 왼쪽, 상자 오른쪽, 빈칸. 상자 한가운데가 칸 경계라 선이 정확히 이어진다
  const unit = 100 / n;
  const g = unit * (n <= 2 ? 0.16 : n === 3 ? 0.1 : 0.05);
  const cols = Array.from({ length: n }, () => [g, unit / 2 - g, unit / 2 - g, g]).flat();
  const half = n * 2;
  const rows: GridRow[] = [];
  const side = n === 1 ? 1 : half - 2 + (n === 2 ? 1 : 0);
  rows.push({ cells: [gap(side), cell(root.name, root.sub, n * 4 - side * 2, 'head', field), gap(side)], mm: 14 });
  for (let at = 0; at < divs.length; at += n) {
    const part = divs.slice(at, at + n);
    const more = divs.length > at + n;
    rows.push({ cells: [gap(half, 'r'), gap(half)], mm: 5 });
    const m = part.length;
    rows.push({
      mm: 5,
      cells: Array.from({ length: n }, (_, i) => {
        // 가로선은 첫 상자 가운데부터 마지막 상자(또는 위에서 내려온 선)까지
        const end = Math.max(4 * m - 2, half);
        const line = (from: number) => (from >= 2 && from + 2 <= end ? 't' : '');
        return [gap(2, `${line(4 * i)}${i < m ? 'r' : ''}`), gap(2, line(4 * i + 2))];
      }).flat(),
    });
    const row = (f: (d: OrgNode, i: number) => GridCell | null, mm?: number) =>
      rows.push({ mm, cells: Array.from({ length: n }, (_, i) => (part[i] ? [gap(1), f(part[i], i) ?? gap(2), gap(1)] : [gap(4)])).flat() });
    row((d) => cell(d.name, d.sub, 2, 'head', field), 13);
    const depth = Math.max(0, ...part.map((d) => d.children.length));
    for (let j = 0; j < depth; j++) {
      rows.push({ mm: 3.5, cells: Array.from({ length: n }, (_, i) => (part[i]?.children[j] ? [gap(1), gap(1, 'r'), gap(2)] : [gap(4)])).flat() });
      row((d) => {
        const c = d.children[j];
        if (!c) return null;
        const deep = flat(c.children);
        return cell(c.name, [c.sub, ...deep.map((x) => `- ${x.name}${x.sub ? ` ${x.sub}` : ''}`)].filter(Boolean).join('\n'), 2, 'box', field);
      }, 12);
    }
    if (more) rows.push({ mm: 2, cells: [gap(n * 4)] });
  }
  return { id, type: 'grid', cols, rows };
}
const flat = (ns: OrgNode[]): OrgNode[] => ns.flatMap((x) => [x, ...flat(x.children)]);

/** 단계 흐름도. 한 줄에 네 단계씩, 다음 줄은 반대로 돌아와 화살표가 끊기지 않는다 */
export function flowGrid(id: string, steps: Array<{ name: string; sub?: string; end?: boolean }>, field: string): Block {
  const per = 4;
  const n = Math.min(per, Math.max(2, steps.length));
  const arrow = 5;
  const box = (100 - arrow * (n - 1)) / n;
  const cols = Array.from({ length: n * 2 - 1 }, (_, i) => (i % 2 ? arrow : box));
  const rows: GridRow[] = [];
  const mark = (text: string): GridCell => ({ runs: text ? [{ text }] : [], align: 'center' });
  for (let at = 0; at < steps.length; at += n) {
    const back = (at / n) % 2 === 1;
    const part = steps.slice(at, at + n);
    if (at) rows.push({ mm: 6, cells: back ? [gap(n * 2 - 2), mark('▼')] : [mark('▼'), gap(n * 2 - 2)] });
    const cells: GridCell[] = [];
    for (let i = 0; i < n; i++) {
      const s = part[i];
      if (i) cells.push(mark(s ? (back ? '◀' : '▶') : ''));
      cells.push(s ? cell(s.name, s.sub, 1, s.end ? 'head' : 'box', field) : gap(1));
    }
    rows.push({ mm: 14, cells: back ? cells.reverse() : cells });
  }
  return { id, type: 'grid', cols, rows };
}

export interface GanttTask {
  group: string;
  name: string;
  start: string;
  end: string;
}

const addDays = (iso: string, n: number) => {
  const [y, m, d] = iso.split('-').map(Number);
  return new Date(Date.UTC(y, m - 1, d + n)).toISOString().slice(0, 10);
};

/** 일정 막대표. 16주까지는 주 단위, 그보다 길면 월 단위로 칸을 나눈다. 날짜가 없으면 손으로 칠할 수 있는 석 달짜리 빈 표 */
export function ganttGrid(id: string, tasks: GanttTask[], field: string): Block {
  const ok = tasks.map((t) => ({ ...t, s: parseDate(t.start) ?? '', e: parseDate(t.end) ?? '' })).filter((t) => t.s && t.e && t.s <= t.e);
  if (!ok.length) {
    const h = (text: string, span: number, rows?: number): GridCell => ({ kind: 'head', align: 'center', small: !rows, span, rows, runs: [{ text, bold: true }] });
    return {
      id,
      type: 'grid',
      frame: true,
      cols: [12, 28, ...Array.from({ length: 12 }, () => 5)],
      rows: [
        { cells: [h('단계', 1, 2), h('작업', 1, 2), ...[1, 2, 3].map((m) => h(`${m}개월 차`, 4))] },
        { cells: Array.from({ length: 12 }, (_, i) => h(`${(i % 4) + 1}주`, 1)) },
        ...Array.from({ length: 6 }, () => ({ cells: Array.from({ length: 14 }, (): GridCell => ({ kind: 'box', runs: [] })) })),
      ],
    };
  }
  const first = ok.map((t) => t.s).sort()[0];
  const last = ok.map((t) => t.e).sort().at(-1)!;
  const weekday = (new Date(`${first}T00:00:00Z`).getUTCDay() + 6) % 7;
  const monday = addDays(first, -weekday);
  const weeks = Math.floor(daysBetween(monday, last) / 7) + 1;
  const slots: Array<{ from: string; to: string; top: string; sub: string }> = [];
  if (weeks <= 16) {
    for (let i = 0; i < weeks; i++) {
      const from = addDays(monday, i * 7);
      // 그 주 목요일이 든 달로 친다
      const mid = addDays(from, 3);
      slots.push({ from, to: addDays(from, 6), top: `${Number(mid.slice(5, 7))}월`, sub: `${Math.ceil(Number(mid.slice(8)) / 7)}주` });
    }
  } else {
    let y = Number(first.slice(0, 4));
    let m = Number(first.slice(5, 7));
    while (slots.length < 24) {
      const from = `${y}-${String(m).padStart(2, '0')}-01`;
      if (from > last) break;
      const to = addDays(`${m === 12 ? y + 1 : y}-${String(m === 12 ? 1 : m + 1).padStart(2, '0')}-01`, -1);
      slots.push({ from, to, top: `${y}년`, sub: weeks > 60 ? String(m) : `${m}월` });
      m = m === 12 ? 1 : m + 1;
      if (m === 1) y += 1;
    }
  }
  const runs = (text: string, bold = false): Inline[] => [{ text, bold: bold || undefined, field }];
  const w = (100 - 40) / slots.length;
  const tops: GridCell[] = [];
  for (const s of slots) {
    const prev = tops[tops.length - 1];
    if (prev && prev.runs![0].text === s.top) prev.span = (prev.span ?? 1) + 1;
    else tops.push({ kind: 'head', align: 'center', small: true, span: 1, runs: [{ text: s.top, bold: true }] });
  }
  const head = (text: string): GridCell => ({ kind: 'head', align: 'center', rows: 2, runs: [{ text, bold: true }] });
  const rows: GridRow[] = [
    { cells: [head('단계'), head('작업'), ...tops] },
    { cells: slots.map((s) => ({ kind: 'head', align: 'center', small: true, runs: [{ text: s.sub }] })) },
  ];
  ok.forEach((t, i) => {
    const cells: GridCell[] = [];
    if (!i || ok[i - 1].group !== t.group) {
      let n = 1;
      while (ok[i + n]?.group === t.group) n++;
      cells.push({ kind: 'box', align: 'center', rows: n, runs: runs(t.group) });
    }
    cells.push({ kind: 'box', runs: runs(t.name) });
    slots.forEach((s) => cells.push({ kind: t.s <= s.to && t.e >= s.from ? 'bar' : 'box', runs: [] }));
    rows.push({ cells });
  });
  return { id, type: 'grid', frame: true, cols: [12, 28, ...slots.map(() => w)], rows };
}

/** 비율을 칸으로: ■■■□□ */
export const barText = (pct: number, n = 10): string => {
  // 100%가 아니면 다 채우지 않고, 0보다 크면 한 칸은 채운다
  const on = pct >= 100 ? n : pct > 0 ? Math.max(1, Math.min(n - 1, Math.round((pct / 100) * n))) : 0;
  return '■'.repeat(on) + '□'.repeat(n - on);
};
