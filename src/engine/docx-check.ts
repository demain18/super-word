/**
 * 워드 파일(document.xml)에서 화면에 잘려 보일 글과 인쇄할 때 끊겨 보일 선을 찾는다.
 * 워드는 줄 높이를 고정하면 그보다 큰 글자의 위쪽을 화면에서 자른다. PDF로 뽑으면 멀쩡해 보여서 PDF로는 찾을 수 없다.
 */

/** 줄 높이가 글자 크기의 이 배수보다 낮으면 글자가 잘린다 */
const MIN_LINE = 1.15;

const attr = (xml: string, tag: string, name: string) => new RegExp(`<w:${tag}\\b[^>]*\\bw:${name}="([^"]*)"`).exec(xml)?.[1];
const plain = (xml: string) => xml.replace(/<[^>]+>/g, '').trim();

/** 문단의 고정 줄 높이(pt). 고정이 아니면 undefined */
function fixedLine(p: string): number | undefined {
  return attr(p, 'spacing', 'lineRule') === 'exact' ? Number(attr(p, 'spacing', 'line')) / 20 : undefined;
}

/** 표 칸의 선. 선이 있는 빈 칸은 받은 사람이 글을 쓰는 자리다 */
function lined(tc: string): boolean {
  const b = /<w:tcBorders>([\s\S]*?)<\/w:tcBorders>/.exec(tc)?.[1] ?? '';
  const v = attr(b, 'bottom', 'val');
  return !!v && v !== 'none' && v !== 'nil';
}

/** 표 칸에 위아래 여백을 주면 워드가 세로선을 여백 높이에서 끊어 그려, PDF에서 칸마다 굵기가 달라 보인다 */
export function brokenLines(xml: string): string[] {
  const bad = (xml.match(/<w:tcMar>[\s\S]*?<\/w:tcMar>/g) ?? []).filter((m) => [...m.matchAll(/<w:(?:top|bottom) [^>]*w:w="(\d+)"/g)].some(([, w]) => w !== '0'));
  return bad.length ? [`칸 위아래 여백 때문에 세로선이 끊김: ${bad.length}칸`] : [];
}

export function clippedText(xml: string, bodyPt: number): string[] {
  const out: string[] = [];
  // 1. 글이 있는 문단
  for (const p of xml.match(/<w:p>(?:(?!<w:p>)[\s\S])*?<\/w:p>/g) ?? []) {
    const line = fixedLine(p);
    if (line === undefined) continue;
    for (const r of p.match(/<w:r>[\s\S]*?<\/w:r>/g) ?? []) {
      if (!/<w:t[ >]/.test(r) || !plain(r)) continue;
      const size = Number(attr(r, 'sz', 'val') ?? bodyPt * 2) / 2;
      if (line < size * MIN_LINE) out.push(`글이 위에서 잘림: '${plain(r).slice(0, 20)}' ${size}pt, 줄 높이 ${line}pt`);
    }
  }
  for (const tr of xml.match(/<w:tr>(?:(?!<w:tr>)[\s\S])*?<\/w:tr>/g) ?? []) {
    const cells = tr.match(/<w:tc>[\s\S]*?<\/w:tc>/g) ?? [];
    // 2. 높이를 고정한 행에 글이 넘침
    const row = attr(tr, 'trHeight', 'hRule') === 'exact' ? Number(attr(tr, 'trHeight', 'val')) / 20 : undefined;
    for (const tc of cells) {
      if (tc.includes('<w:vMerge w:val="continue"')) continue;
      const paras = tc.match(/<w:p>[\s\S]*?<\/w:p>/g) ?? [];
      if (row !== undefined && !tc.includes('<w:vMerge') && plain(tc)) {
        const need = paras.reduce((a, p) => a + (fixedLine(p) ?? bodyPt * 1.5) + (Number(attr(p, 'spacing', 'before') ?? 0) + Number(attr(p, 'spacing', 'after') ?? 0)) / 20, 0);
        if (need > row + 0.5) out.push(`행 높이가 모자라 글이 잘림: '${plain(tc).slice(0, 20)}' ${need.toFixed(1)}pt 필요, 행 ${row}pt`);
      }
      // 3. 받은 사람이 쓸 빈 칸
      if (!plain(tc) && !tc.includes('<w:drawing') && lined(tc)) {
        const line = paras.length ? fixedLine(paras[0] ?? '') : undefined;
        const high = row ?? Number(attr(tr, 'trHeight', 'val') ?? 0) / 20;
        const size = Number(attr(paras[0] ?? '', 'sz', 'val') ?? bodyPt * 2) / 2;
        // 글 한 줄도 못 쓸 만큼 낮은 행은 여백이다. 작은 글씨 표는 행이 13pt쯤 된다
        if (line !== undefined && line < size * MIN_LINE && high > 11) out.push(`빈칸에 글을 쓰면 잘림: 줄 높이 ${line}pt, 행 ${high}pt`);
      }
    }
  }
  return out;
}
