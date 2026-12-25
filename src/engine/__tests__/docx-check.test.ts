import JSZip from 'jszip';
import { describe, expect, it } from 'vitest';
import { buildDoc } from '../build';
import { brokenLines, clippedText } from '../docx-check';
import { renderDocxBuffer } from '../render-docx';
import { renderHtmlParts } from '../render-html';
import { SAMPLE_VALUES } from '../samples';
import { TEMPLATES } from '../templates';
import type { StyleType } from '@/types';

const STYLES: Array<StyleType | null> = [null, 'corporate', 'global-startup', 'government'];

async function open(buf: Buffer) {
  const zip = await JSZip.loadAsync(buf);
  const styles = await zip.file('word/styles.xml')!.async('string');
  return { xml: await zip.file('word/document.xml')!.async('string'), size: Number(/<w:sz w:val="(\d+)"/.exec(styles)?.[1]) / 2, font: /w:eastAsia="([^"]+)"/.exec(styles)?.[1] };
}

describe('워드 파일에서 잘리는 글과 끊기는 선', () => {
  it.each(TEMPLATES.map((t) => [t.id, t] as const))('%s: 네 스타일의 예시와 빈 양식에 없다', async (id, tpl) => {
    const base = tpl.country === 'US' ? { __region: 'CA' } : {};
    for (const style of STYLES)
      for (const values of [base, { ...base, ...SAMPLE_VALUES[id] }]) {
        const { xml, size, font } = await open(await renderDocxBuffer(buildDoc(tpl, values), style ? { style } : {}));
        // 빈칸에 직접 쓰는 글의 글꼴과 크기. 정해 두지 않으면 워드가 제 기본값으로 쓴다
        expect(size, `${id} ${style}`).toBeGreaterThan(8);
        expect(font, `${id} ${style}`).toBeTruthy();
        expect([...clippedText(xml, size), ...brokenLines(xml)], `${id} ${style}`).toEqual([]);
      }
  });

  it('잘리는 문서를 실제로 잡아낸다', () => {
    const p = (line: number, size: number, text = '글') => `<w:p><w:pPr><w:spacing w:before="0" w:after="0" w:line="${line * 20}" w:lineRule="exact"/></w:pPr>${text && `<w:r><w:rPr><w:sz w:val="${size * 2}"/></w:rPr><w:t>${text}</w:t></w:r>`}</w:p>`;
    const row = (rule: string, h: number, inner: string) => `<w:tr><w:trPr><w:trHeight w:val="${h * 20}" w:hRule="${rule}"/></w:trPr><w:tc><w:tcPr><w:tcBorders><w:bottom w:val="single"/></w:tcBorders></w:tcPr>${inner}</w:tc></w:tr>`;
    expect(clippedText(p(16, 10), 10)).toEqual([]);
    expect(clippedText(p(6, 10), 10)[0]).toContain('위에서 잘림');
    expect(clippedText(row('atLeast', 20, p(16, 10) + p(16, 10)), 10)).toEqual([]);
    expect(clippedText(row('exact', 20, p(16, 10) + p(16, 10)), 10)[0]).toContain('행 높이가 모자라');
    expect(clippedText(row('atLeast', 20, p(3, 10, '')), 10)[0]).toContain('빈칸에 글을 쓰면 잘림');
    expect(brokenLines('<w:tcMar><w:top w:type="dxa" w:w="40"/></w:tcMar>')).toHaveLength(1);
  });

  // 크롬은 휴대폰에서 글자를 제멋대로 키워 겹치게 한다
  it('미리보기는 휴대폰이 글자 크기를 바꾸지 못하게 막는다', () => {
    expect(renderHtmlParts(buildDoc(TEMPLATES[0], {})).css).toContain('-webkit-text-size-adjust:100%');
  });
});
