import { describe, expect, it } from 'vitest';
import { localePack } from '../locale';
import { typeset, typesetText } from '../typeset';
import type { Block } from '../types';

const en = (s: string) => typesetText(s, localePack('en'));
const ja = (s: string) => typesetText(s, localePack('ja'));

describe('나라별 문장부호', () => {
  it('영문은 둥근 따옴표를 쓰고 인치, 피트 표시는 둔다', () => {
    expect(en('the "Agreement" is Tenant\'s')).toBe('the “Agreement” is Tenant’s');
    expect(en('("Provider")')).toBe('(“Provider”)');
    expect(en('a 24" screen and a 6\' desk')).toBe('a 24" screen and a 6\' desk');
  });
  it('일문은 일본어에 붙은 괄호와 쌍점만 전각으로 쓴다', () => {
    expect(ja('第1条(目的)')).toBe('第1条（目的）');
    expect(ja('甲(以下「甲」という。)')).toBe('甲（以下「甲」という。）');
    expect(ja('備考: なし')).toBe('備考：なし');
    expect(ja('税率(%)')).toBe('税率(%)');
    expect(ja('TEL (03) 1234-5678, 10:30')).toBe('TEL (03) 1234-5678, 10:30');
  });
  it('조각 사이에 걸친 괄호도 짝을 맞추고, 필드 표시는 그대로 둔다', () => {
    const src: Block[] = [{ id: 'p', type: 'paragraph', runs: [{ text: '株式会社A(' }, { text: '代表', field: 'x' }, { text: ')' }] }];
    const out = typeset(src, localePack('ja'));
    expect(out).toEqual([{ id: 'p', type: 'paragraph', runs: [{ text: '株式会社A（' }, { text: '代表', field: 'x' }, { text: '）' }] }]);
    expect(typeset(out, localePack('ja'))).toEqual(out);
  });
  it('한국어 문서는 건드리지 않는다', () => {
    const src: Block[] = [{ id: 'p', type: 'paragraph', runs: [{ text: '"갑"(이하)' }] }];
    expect(typeset(src, localePack('ko'))).toBe(src);
  });
});
