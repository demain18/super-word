import { describe, expect, it } from 'vitest';
import { getTemplate } from '../templates';
import { buildDoc } from '../build';
import { EXTRA_KEY, OVERRIDE_KEY, blockText, editable } from '../custom';
import { cleanSelection, limitTo, locate, replaceAt } from '../selection';
import type { Values } from '../types';

const tpl = getTemplate('business-plan')!;
const values: Values = {
  company: '한빛상사',
  summary: '첫 문장이다. 둘째 문장이다. 셋째 문장이다.',
  problem: '계약서를 매번 새로 만든다\n법을 몰라 분쟁이 난다',
  milestones: [
    { when: '상반기', goal: '시제품 완성', kpi: '검증' },
    { when: '하반기', goal: '정식 출시', kpi: '매출' },
  ],
  [EXTRA_KEY]: [{ heading: '참고', body: '가나다 라마바' }, { heading: '기타', body: '그대로' }],
};
const doc = buildDoc(tpl, values);
const run = (sel: { text: string; blocks: string[]; fields: string[] }, to: string) => {
  const s = locate(sel, tpl, doc, values);
  return s && replaceAt(s, to, doc, values);
};

describe('부분 선택', () => {
  it('글 칸에서 고른 문장만 바꾼다', () => {
    expect(run({ text: '둘째 문장이다.', blocks: ['summary'], fields: ['summary'] }, '바뀐 문장.')).toEqual({ summary: '첫 문장이다. 바뀐 문장. 셋째 문장이다.' });
  });
  it('지우면 띄어쓰기가 겹치지 않는다', () => {
    expect(run({ text: '둘째 문장이다.', blocks: ['summary'], fields: ['summary'] }, '')).toEqual({ summary: '첫 문장이다. 셋째 문장이다.' });
  });
  it('글머리표와 줄바꿈이 달라도 찾는다', () => {
    expect(run({ text: '• 계약서를 매번 새로 만든다• 법을 몰라', blocks: ['ps'], fields: ['problem'] }, 'X')).toEqual({ problem: 'X 분쟁이 난다' });
  });
  it('표에서는 그 칸만 바꾼다', () => {
    const out = run({ text: '정식 출시', blocks: ['milestones'], fields: ['milestones'] }, '공개');
    expect(out).toEqual({ milestones: [(values.milestones as object[])[0], { when: '하반기', goal: '공개', kpi: '매출' }] });
  });
  it('추가 섹션은 고른 것만 바꾼다', () => {
    const out = run({ text: '라마바', blocks: ['x-0-p'], fields: [] }, '사아자');
    expect(out).toEqual({ [EXTRA_KEY]: [{ heading: '참고', body: '가나다 사아자' }, { heading: '기타', body: '그대로' }] });
  });
  it('고정 문구는 덮어쓰기로 바꾼다', () => {
    const b = doc.blocks.find((x) => x.type === 'heading' && editable(x))!;
    const out = run({ text: blockText(b), blocks: [b.id], fields: [] }, '새 제목');
    expect(out).toEqual({ [OVERRIDE_KEY]: [{ id: b.id, text: '새 제목' }] });
  });
  it('여러 곳에 있으면 한 곳으로 정하지 않는다', () => {
    expect(locate({ text: '문장이다.', blocks: ['summary'], fields: ['summary'] }, tpl, doc, values)).toBeNull();
  });
  it('고르지 않은 칸, 블록, 섹션의 변경은 버린다', () => {
    const sel = { text: 'x', blocks: ['x-1-p', 'h-1'], fields: ['summary'] };
    const out = limitTo(sel, { set: { summary: 'a', company: 'b' }, clear: ['ceo', 'summary'], extras: [{ heading: '바꿈' }, { heading: '새', body: '글' }], overrides: { 'h-1': 'c', 'h-2': 'd' } }, values);
    expect(out.set).toEqual({ summary: 'a' });
    expect(out.clear).toEqual(['summary']);
    expect((out.extras as { heading: string }[]).map((x) => x.heading)).toEqual(['참고', '새']);
    expect(out.overrides).toEqual({ 'h-1': 'c' });
  });
  it('문서에 없는 것은 걸러 낸다', () => {
    expect(cleanSelection({ text: 'a', blocks: ['nope'], fields: ['nope'] }, tpl, doc)).toBeNull();
    expect(cleanSelection({ text: 'a', blocks: ['h-1', 3], fields: [] }, tpl, doc)).toEqual({ text: 'a', blocks: ['h-1'], fields: [] });
  });
});
