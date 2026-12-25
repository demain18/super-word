import { describe, it, expect } from 'vitest';
import { getTemplate } from '../templates';
import { buildDoc } from '../build';
import { outlineOf, OVERRIDE_KEY } from '../custom';

describe('결재란 칸 이름 덮어쓰기', () => {
  const tpl = getTemplate('field-work')!;
  const roles = (v: Record<string, unknown>) =>
    (buildDoc(tpl, v as never).blocks.find((b) => b.type === 'approval') as { roles: string[] }).roles;

  it('AI 개요에 결재란이 보인다', () => {
    expect(outlineOf(buildDoc(tpl, {}).blocks)).toContain('[approval] (approval) 보고자, 팀장');
  });
  it('쉼표로 나눈 이름으로 바뀌고, 비면 원래대로', () => {
    expect(roles({ [OVERRIDE_KEY]: [{ id: 'approval', text: '보고자, 담당자' }] })).toEqual(['보고자', '담당자']);
    expect(roles({ [OVERRIDE_KEY]: [{ id: 'approval', text: '작성\n검토\n승인' }] })).toEqual(['작성', '검토', '승인']);
    expect(roles({ [OVERRIDE_KEY]: [{ id: 'approval', text: ' , ' }] })).toEqual(['보고자', '팀장']);
  });
});

import { renderHtml } from '../render-html';
import { validateDoc } from '../validate';
import { SAMPLE_VALUES } from '../samples';
import { applyCompany, BRAND_KEY, chooseSide, companyFieldMap, removeCompany } from '../company';
import { sidesOf } from '../sides';
import type { Values } from '../types';

const html = (id: string, v: Record<string, unknown>) => renderHtml(buildDoc(getTemplate(id)!, v as never));

describe('문서 모양', () => {
  it('계약서, 거래 서류, 보고서로 나뉜다', () => {
    expect(buildDoc(getTemplate('employment-contract')!, {}).layout).toBe('contract');
    expect(buildDoc(getTemplate('purchase-order')!, {}).layout).toBe('form');
    expect(buildDoc(getTemplate('quotation')!, {}).layout).toBe('form');
    expect(buildDoc(getTemplate('weekly-monthly')!, {}).layout).toBe('report');
  });
  it('스타일마다 배치가 다르다', () => {
    const doc = buildDoc(getTemplate('quotation')!, SAMPLE_VALUES.quotation);
    expect(renderHtml(doc, { style: 'global-startup' })).toContain('border-left:none;border-right:none');
    expect(renderHtml(doc, { style: 'government' })).toContain('class="title boxed"');
  });
});

describe('근로계약서 단시간', () => {
  const base = { ...SAMPLE_VALUES['employment-contract'], termType: 'part', hourly: '11000' };
  it('요일별 시간 합으로 주 시간과 주휴를 계산한다', () => {
    const v = { ...base, partSchedule: [{ day: '월', hours: '5' }, { day: '수', hours: '5' }, { day: '금', hours: '5' }] };
    const h = html('employment-contract', v);
    expect(h).toContain('1주 소정근로시간은 15시간');
    expect(h).toContain('주휴 3시간');
    expect(validateDoc(getTemplate('employment-contract')!, v as never).some((i) => i.level === 'error')).toBe(false);
  });
  it('주 15시간 미만이면 주휴, 연차를 빼고 알린다', () => {
    const v = { ...base, partSchedule: [{ day: '토', hours: '8' }] };
    expect(html('employment-contract', v)).toContain('주휴일은 적용하지 않는다');
    expect(validateDoc(getTemplate('employment-contract')!, v as never).some((i) => i.field === 'partSchedule' && i.level === 'info')).toBe(true);
  });
  it('시급이 최저임금보다 낮으면 오류', () => {
    const v = { ...base, hourly: '9000', partSchedule: [{ day: '월', hours: '8' }] };
    expect(validateDoc(getTemplate('employment-contract')!, v as never).some((i) => i.field === 'hourly' && i.level === 'error')).toBe(true);
  });
});

describe('견적서 할인과 분할 지급', () => {
  it('할인 후 부가세와 선금, 잔금을 계산한다', () => {
    const h = html('quotation', SAMPLE_VALUES.quotation);
    // 품목 합계 5,400,000 - 할인 200,000 = 5,200,000, 부가세 520,000, 합계 5,720,000
    expect(h).toContain('5,720,000원');
    expect(h).toContain('1,716,000원'); // 선금 30%
    expect(h).toContain('4,004,000원'); // 잔금 70%
  });
});

describe('회사 정보', () => {
  const co = { name: '새벽솔루션', ceo: '박서준', bizNo: '220-81-62517', addr: '서울', tel: '021234567', email: '', seal: 'data:image/png;base64,iVBORw0KGgo=' };
  it('양식마다 우리 회사 칸을 찾는다', () => {
    expect(companyFieldMap(getTemplate('employment-contract')!)).toMatchObject({ name: 'employer', ceo: 'employerCeo' });
    expect(companyFieldMap(getTemplate('quotation')!)).toMatchObject({ name: 'supName', tel: 'supTel' });
  });
  it('빈 칸만 채우고 직인을 찍는다', async () => {
    const tpl = getTemplate('quotation')!;
    const v = applyCompany(tpl, { supCeo: '홍길동' }, co);
    expect(v.supName).toBe('새벽솔루션');
    expect(v.supCeo).toBe('홍길동');
    expect(v[BRAND_KEY]).toBeTruthy();
    expect(renderHtml(buildDoc(tpl, v))).toContain('class="stamp"');
  });
});

describe('워드 파일', () => {
  // 1×1 png
  const png = 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==';
  it.each(['quotation', 'weekly-monthly', 'employment-contract'])('%s: 로고, 직인, 스타일마다 만들어진다', async (id) => {
    const { renderDocxBuffer } = await import('../render-docx');
    const tpl = getTemplate(id)!;
    const v = applyCompany(tpl, { ...SAMPLE_VALUES[id] }, { name: '새벽솔루션', ceo: '', bizNo: '', addr: '', tel: '', email: '', logo: png, seal: png });
    for (const style of [null, 'corporate', 'global-startup', 'government'] as const) {
      const buf = await renderDocxBuffer(buildDoc(tpl, v), { style });
      expect(buf.length).toBeGreaterThan(5000);
    }
  });
});

describe('양쪽이 서명하는 문서의 우리 회사 쪽', () => {
  const co = { name: '새벽솔루션', ceo: '박서준', bizNo: '', addr: '서울', tel: '', email: '', seal: 'data:image/png;base64,iVBORw0KGgo=' };
  const IDS = ['nda', 'service-contract', 'settlement-agreement', 'lease-contract', 'loan-note', 'us-nda', 'us-contractor-agreement', 'us-bill-of-sale', 'us-promissory-note', 'us-service-agreement', 'jp-outsourcing-contract', 'jp-loan-note', 'jp-lease-agreement'];
  const stamps = (id: string, v: Values) => (renderHtml(buildDoc(getTemplate(id)!, v)).match(/class="stamp"/g) ?? []).length;

  it.each(IDS)('%s: 고른 쪽에만 회사 이름과 직인이 들어간다', (id) => {
    const tpl = getTemplate(id)!;
    const sides = sidesOf(tpl);
    expect(sides).toHaveLength(2);
    sides.forEach((s, i) => {
      const other = sides[1 - i].map.name;
      expect(tpl.fields.map((f) => f.id)).toContain(s.map.name);
      const v = chooseSide(tpl, {}, String(i), co);
      expect(v[s.map.name]).toBe('새벽솔루션');
      expect(v[other]).toBeUndefined();
      // 돈을 빌려준 쪽이 서명하지 않는 차용증에는 도장도 없다
      expect(stamps(id, v)).toBe(/loan-note$/.test(id) && i === 0 ? 0 : 1);
      // 쪽을 바꾸면 먼저 넣은 이름은 빠진다
      const w = chooseSide(tpl, v, String(1 - i), co);
      expect(w[s.map.name]).toBeUndefined();
      expect(w[other]).toBe('새벽솔루션');
    });
    expect(stamps(id, chooseSide(tpl, {}, 'none', co))).toBe(0);
  });

  it('고르지 않으면 어느 쪽에도 찍지 않는다', () => {
    const v = applyCompany(getTemplate('lease-contract')!, {}, co);
    expect(v.lessor).toBeUndefined();
    expect(v.lessee).toBeUndefined();
    expect(stamps('lease-contract', v)).toBe(0);
  });
});

describe('빈 서명 칸', () => {
  it('워드에서 서명 밑줄 위에 글을 써도 잘리지 않게 본문 줄 높이를 둔다', async () => {
    const { renderDocxBuffer } = await import('../render-docx');
    const { default: JSZip } = await import('jszip');
    for (const id of ['us-termination-letter', 'us-nda', 'us-promissory-note']) {
      for (const style of [null, 'corporate', 'global-startup', 'government'] as const) {
        const zip = await JSZip.loadAsync(await renderDocxBuffer(buildDoc(getTemplate(id)!, {}), { style }));
        const xml = await zip.file('word/document.xml')!.async('string');
        const cells = (xml.match(/<w:tc>[\s\S]*?<\/w:tc>/g) ?? []).filter((c) => /<w:bottom w:val="single"/.test(c) && !/<w:t[ >]/.test(c));
        expect(cells.length).toBeGreaterThan(0);
        for (const c of cells) expect(Number(/w:line="(\d+)"/.exec(c)![1])).toBeGreaterThan(240);
      }
    }
  });
  // 칸에 위아래 여백을 주면 워드가 인쇄할 때 세로선을 끊어 그려 PDF에서 칸마다 굵기가 달라 보인다
  it('표 칸의 위아래 여백은 문단 간격으로만 준다', async () => {
    const { renderDocxBuffer } = await import('../render-docx');
    const { default: JSZip } = await import('jszip');
    for (const id of ['quotation', 'us-invoice', 'jp-quotation', 'weekly-monthly', 'employment-contract']) {
      const zip = await JSZip.loadAsync(await renderDocxBuffer(buildDoc(getTemplate(id)!, SAMPLE_VALUES[id])));
      const xml = await zip.file('word/document.xml')!.async('string');
      const mars = xml.match(/<w:tcMar>[\s\S]*?<\/w:tcMar>/g) ?? [];
      expect(mars.length, id).toBeGreaterThan(0);
      for (const m of mars) for (const [, w] of m.matchAll(/<w:(?:top|bottom) [^>]*w:w="(\d+)"/g)) expect(w, id).toBe('0');
      // 워드가 위아래 칸 사이에도 적용해 여백을 없앤다
      expect(xml, id).not.toContain('<w:contextualSpacing');
      expect(xml, id).toMatch(/<w:spacing [^>]*w:before="[1-9]/);
    }
  });
});

describe('회사 정보 초기화', () => {
  it('회사 정보로 채운 칸과 직인만 빼고, 직접 고친 칸은 남긴다', () => {
    const tpl = getTemplate('quotation')!;
    const co = { name: '새벽솔루션', ceo: '박서준', bizNo: '', addr: '', tel: '', email: '', seal: 'data:image/png;base64,iVBORw0KGgo=' };
    const filled = { ...applyCompany(tpl, {}, co), supCeo: '홍길동', clientName: '한빛' };
    const v = removeCompany(tpl, filled, co);
    expect(v.supName).toBeUndefined();
    expect(v.supCeo).toBe('홍길동');
    expect(v.clientName).toBe('한빛');
    expect(v[BRAND_KEY]).toBeUndefined();
  });
});
