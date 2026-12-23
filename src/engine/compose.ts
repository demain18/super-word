import type { Block, CellPara, DocModel, FormCell, FormGroup, FormRow, Inline, KvRow, SignatureParty } from './types';

/**
 * 렌더러 앞 단계. 양식이 만든 블록을 한국 문서 관행에 맞는 모양으로 다시 짠다.
 * - 결재란은 제목 옆으로, 정보표와 서명란은 묶음 표로, 숫자 칸과 요약 상자는 표로 바꾼다.
 * - 미리보기와 워드가 같은 결과를 받으므로 두 렌더러는 적은 종류의 블록만 그리면 된다.
 * 사용자 수정(custom.ts)은 이 단계 전에 끝나고, 블록 id는 그대로 둔다.
 */

/** 새 표 모양을 쓰는 문서인지. 지금은 한국어 문서 모두와 layout: form */
export const refined = (doc: Pick<DocModel, 'locale' | 'layout'>) => (doc.locale ?? 'ko') === 'ko' || doc.layout === 'form';

const text = (runs: Inline[]) => runs.map((r) => r.text).join('');
/** 전각 기준 글자 수 */
const width = (s: string) => [...s].reduce((a, ch) => a + (/[ -~]/.test(ch) ? 0.56 : 1), 0);

/** 칸 이름 두 개가 한 줄에 들어갈 값인지 */
const isShort = (r: KvRow) => !/주소|소재지/.test(r.label) && text(r.value).split('\n').length === 1 && width(text(r.value)) <= 15;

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

const NAME = /^(대표자|대표|성명|이름|상호\(성명\)|담당자|확인자|위임인|발신인|확인인|서약자|작성자|서약인|각서인|채권자|채무자|연대보증인|보증인|임대인|임차인|수령인|영수인|신고인|신청인|대리인)$/;

/** 당사자 한 명 → 묶음. 대표자(성명) 칸에 (인)을 붙인다 */
function partyGroup(p: SignatureParty): FormGroup {
  const lines: FormCell[] = p.lines.map((l) => ({ ...l }));
  let at = -1;
  lines.forEach((l, i) => {
    if (NAME.test(l.label) && !(l.label === '상호(성명)' && at >= 0)) at = i;
  });
  // 개인은 대표자를 비워 두므로 상호(성명) 칸에 찍는다
  if (at >= 0 && lines[at].value.every((r) => r.placeholder) && /대표/.test(lines[at].label)) {
    const alt = lines.findIndex((l) => l.label === '상호(성명)');
    if (alt >= 0) at = alt;
  }
  if (at < 0) {
    lines.unshift({ label: '성명', value: [{ text: '' }] });
    at = 0;
  }
  lines[at].seal = p.self ? true : 'text';
  const m = /^(.+?)(\(.+\))$/.exec(p.title);
  return { label: m ? `${m[1]}\n${m[2]}` : p.title, rows: pack(lines) };
}

const para = (runs: Inline[], mark?: string): CellPara => ({ runs, mark });

function one(b: Block): Block {
  switch (b.type) {
    case 'kv':
      return { id: b.id, type: 'form', groups: [{ rows: pack(b.rows, b.cols) }] };
    case 'callout':
      // 이름 칸이 좁으니 괄호 앞에서 줄을 바꾼다
      return b.label.length > 9 ? { ...b, label: b.label.replace(/\s*(\([^)]*\))$/, '\n$1') } : b;
    case 'summary':
      return { id: b.id, type: 'form', groups: [{ rows: [[{ label: b.label, value: [], paras: b.items.map((it) => para(it, '-')) }]] }] };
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

/** 서명 당사자가 둘 이상이면 묶음 표로 그린다 */
export const signGroups = (parties: SignatureParty[]): FormGroup[] => parties.map(partyGroup);
/** 한 명이면 오른쪽 아래 이름 줄로 쓴다. (인)이 붙는 줄 번호도 함께 준다 */
export function signLines(p: SignatureParty): FormCell[] {
  return partyGroup(p).rows.flat();
}

function tocItems(blocks: Block[]): Array<{ text: string; range?: string }> {
  const chapters = blocks.some((b) => b.type === 'heading' && b.level === 1);
  const out: Array<{ text: string; range?: string }> = [];
  let first = '';
  let last = '';
  const close = () => {
    if (out.length && first) out[out.length - 1].range = first === last ? first : `${first} ~ ${last}`;
    first = last = '';
  };
  for (const b of blocks) {
    if (b.type !== 'heading') continue;
    const lv = b.level ?? 2;
    if (lv === (chapters ? 1 : 2)) {
      close();
      out.push({ text: b.text });
    } else if (chapters && lv === 3) {
      const n = /^제\d+조/.exec(b.text)?.[0];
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
  if (!refined(doc)) return doc;
  const src = doc.blocks;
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
    out.push(one(b));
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
