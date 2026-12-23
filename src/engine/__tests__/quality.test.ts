import { describe, expect, it } from 'vitest';
import { auditQuality } from '../quality';
import { SAMPLE_VALUES } from '../samples';
import { getTemplate, TEMPLATES } from '../templates';
import ledger from '../templates/approvals.json';

/** 카탈로그에 올라가는 모든 양식의 품질 검사와 승인 확인. 기준은 docs/TEMPLATES.md 2절과 5절 */
const live = TEMPLATES.filter((t) => !t.retired);
const rows = new Map(live.map((t) => [t.id, auditQuality(t)]));

describe('양식 품질 검사', () => {
  it.each(live.map((t) => t.id))('%s', (id) => {
    expect(rows.get(id)!.errors).toEqual([]);
  });

  it('사람이 볼 것을 알린다', () => {
    const list = [...rows.values()].filter((r) => r.warnings.length);
    if (list.length) console.log(`[품질] 확인할 것 ${list.length}종\n${list.map((r) => `  ${r.id}: ${r.warnings.join(', ')}`).join('\n')}`);
  });

  it('망가진 양식은 잡아낸다', () => {
    const t = getTemplate('us-work-order')!;
    SAMPLE_VALUES['zz-bad'] = { ...SAMPLE_VALUES[t.id], customer: '' };
    const { errors } = auditQuality({ ...t, id: 'zz-bad', text: { en: t.text!.en }, fields: [{ ...t.fields[0], label: '한글', group: undefined }, ...t.fields.slice(1), { id: 'ghost', label: 'Ghost', type: 'text', group: 'Order' }] });
    delete SAMPLE_VALUES['zz-bad'];
    for (const part of ['빈자리가 남음', '오류가 있음', '한국어가 섞임', 'text.ja', 'ghost', 'group']) expect(errors.join('\n')).toContain(part);
    expect(auditQuality({ ...t, id: 'zz-none' }).errors).toEqual(['예시 값이 없음']);
  });
});

describe('승인 장부', () => {
  const approved = ledger.approvals.flatMap((a) => a.ids);
  it('사용자가 승인한 양식만 카탈로그에 올린다', () => {
    // 여기서 실패하면 장부를 고치기 전에 사용자에게 검사 결과를 보여주고 승인받는다(AGENTS.md)
    expect(live.map((t) => t.id).filter((id) => !approved.includes(id))).toEqual([]);
  });
  it('장부에는 있는 양식만 한 번씩, 근거와 함께 적는다', () => {
    expect(new Set(approved).size).toBe(approved.length);
    expect(approved.filter((id) => !TEMPLATES.some((t) => t.id === id))).toEqual([]);
    for (const a of ledger.approvals) {
      expect(a.date).toMatch(/^\d{4}-\d{2}-\d{2}$/);
      expect(a.approval.length).toBeGreaterThan(5);
      expect(a.evidence.length).toBeGreaterThan(5);
    }
  });
});
