/**
 * 양식 위에 얹는 사용자 수정. 대화식 AI가 주로 쓴다.
 * - __extra: 양식에 없는 섹션 추가 [{ heading, body, after? }]
 * - __override: 양식 고정 문구 바꾸기 [{ id, text }] (문단, 목록, 제목 블록)
 * 둘 다 일반 값(ItemRow[])으로 저장돼서 프로젝트 저장, 불러오기가 그대로 된다.
 */
import type { Block, ItemRow, Values } from './types';

export const EXTRA_KEY = '__extra';
export const OVERRIDE_KEY = '__override';

const rows = (v: Values, key: string): ItemRow[] => (Array.isArray(v[key]) ? (v[key] as ItemRow[]) : []);

export function extrasOf(v: Values): { heading: string; body: string; after?: string }[] {
  return rows(v, EXTRA_KEY)
    .map((r) => ({ heading: String(r.heading ?? '').trim(), body: String(r.body ?? '').trim(), after: String(r.after ?? '').trim() || undefined }))
    .filter((r) => r.heading || r.body);
}

export function overridesOf(v: Values): Map<string, string> {
  const m = new Map<string, string>();
  for (const r of rows(v, OVERRIDE_KEY)) {
    const id = String(r.id ?? '').trim();
    if (id) m.set(id, String(r.text ?? ''));
  }
  return m;
}

/** 덮어쓸 수 있는 블록인지 */
export const editable = (b: Block) =>
  b.type === 'paragraph' || b.type === 'list' || b.type === 'heading' || b.type === 'title' || b.type === 'approval';

/** 블록의 글자(덮어쓰기와 AI 개요용) */
export function blockText(b: Block): string {
  switch (b.type) {
    case 'title':
    case 'heading':
      return b.text;
    case 'paragraph':
      return b.runs.map((r) => r.text).join('');
    case 'list':
      return b.items.map((it) => it.map((r) => r.text).join('')).join('\n');
    case 'approval':
      return b.roles.join(', ');
    default:
      return '';
  }
}

function override(b: Block, text: string): Block {
  switch (b.type) {
    case 'title':
    case 'heading':
      return { ...b, text: text.trim() || b.text };
    case 'paragraph':
      return { ...b, runs: [{ text }] };
    case 'list': {
      const items = text
        .split('\n')
        .map((s) => s.replace(/^\s*(?:[-•]|\d+[.)]|[①-⑳])\s*/, '').trim())
        .filter(Boolean);
      return { ...b, items: items.map((s) => [{ text: s }]) };
    }
    case 'approval': {
      // 결재란 칸 이름: 쉼표나 줄바꿈으로 나눈다(최대 6칸)
      const roles = text
        .split(/[,，、\n]/)
        .map((s) => s.trim().slice(0, 12))
        .filter(Boolean)
        .slice(0, 6);
      return roles.length ? { ...b, roles } : b;
    }
    default:
      return b;
  }
}

/** 양식이 만든 블록에 사용자 수정을 적용한다 */
export function applyCustom(blocks: Block[], values: Values): Block[] {
  const ov = overridesOf(values);
  let out = ov.size ? blocks.map((b) => (editable(b) && ov.has(b.id) ? override(b, ov.get(b.id)!) : b)) : blocks;

  extrasOf(values).forEach((x, i) => {
    const add: Block[] = [];
    if (x.heading) add.push({ id: `x-${i}-h`, type: 'heading', text: x.heading, level: 2 });
    if (x.body) add.push({ id: `x-${i}-p`, type: 'paragraph', runs: [{ text: x.body }] });
    let at = x.after ? out.findIndex((b) => b.id === x.after) : -1;
    if (at >= 0) {
      // 지정한 블록이 제목이면 그 절의 끝(다음 같은 단계 제목 앞)에 넣는다
      const anchor = out[at];
      if (anchor.type === 'heading') {
        let j = at + 1;
        while (j < out.length && !(out[j].type === 'heading' && ((out[j] as { level?: number }).level ?? 2) <= (anchor.level ?? 2)) && out[j].type !== 'signature') j++;
        at = j;
      } else at += 1;
    } else {
      const sig = out.findIndex((b) => b.type === 'signature');
      // 서명란이 없는 서식은 맨 끝 ※ 안내 문구 앞에 넣는다
      const last = out[out.length - 1];
      at = sig >= 0 ? sig : last?.type === 'paragraph' && last.note ? out.length - 1 : out.length;
    }
    out = [...out.slice(0, at), ...add, ...out.slice(at)];
  });
  return out;
}

/** AI에게 보여 줄 문서 개요: 고칠 수 있는 블록의 id와 글자 */
export function outlineOf(blocks: Block[], max = 6000): string {
  const lines: string[] = [];
  let size = 0;
  for (const b of blocks) {
    if (!editable(b)) {
      if (b.type === 'table' || b.type === 'kv' || b.type === 'form' || b.type === 'masthead') lines.push(`[${b.id}] (${b.type === 'table' ? '표' : '정보표'}, 칸 값으로만 수정)`);
      continue;
    }
    const t = blockText(b).replace(/\s+\n/g, '\n').slice(0, 400);
    const line = `[${b.id}] (${b.type}) ${t}`;
    size += line.length;
    if (size > max) break;
    lines.push(line);
  }
  return lines.join('\n');
}
