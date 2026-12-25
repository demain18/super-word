// 양식을 워드로 직접 열어 쪽수를 세고, 뽑은 PDF에서 잘리거나 겹친 글과 끊긴 선을 찾는다(check-pdf.py).
// 윈도우, MS 워드, 파이썬(pymupdf)이 있어야 한다.
//   npm run check:word -- us-work-order,loan-note        네 스타일로 예시, 빈 양식, 빈칸에 글을 써 본 양식
//   npm run check:word -- all --country=US               한 나라 전체(오래 걸림)
//   npm run check:word -- selftest                       일부러 망가뜨린 문서를 검사가 잡는지 확인
// 문제가 있으면 "문제"로 적고 실패로 끝난다. 마지막 쪽에 내용이 조금만 남으면 "확인"으로 표시한다. PDF는 임시 폴더에 남는다.
import { execFile, execFileSync } from 'node:child_process';
import fs from 'node:fs';
import { createRequire } from 'node:module';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const ROOT = fileURLToPath(new URL('..', import.meta.url));
const [pick, ...rest] = process.argv.slice(2);
if (!pick) {
  console.error('사용법: npm run check:word -- <양식 id, 쉼표로 여러 개 | all | selftest> [--country=KR|US|JP]');
  process.exit(1);
}
const country = rest.find((a) => a.startsWith('--country='))?.slice(10);
const STYLES = [null, 'corporate', 'global-startup', 'government'];

const req = createRequire(path.join(ROOT, 'package.json'));
// vite는 vitest가 데려온다. 타입스크립트 엔진을 빌드 없이 불러오려고 쓴다
const vite = await import(pathToFileURL(createRequire(req.resolve('vitest/package.json')).resolve('vite/package.json').replace(/package\.json$/, 'dist/node/index.js')).href);
const out = fs.mkdtempSync(path.join(os.tmpdir(), 'superword-check-'));
const server = await vite.createServer({
  root: ROOT,
  configFile: false,
  logLevel: 'error',
  server: { middlewareMode: true, hmr: false, ws: false },
  appType: 'custom',
  cacheDir: path.join(out, '.vite'),
  resolve: { alias: { '@': path.join(ROOT, 'src') } },
  optimizeDeps: { noDiscovery: true },
});
/** 사람이 워드에서 빈칸을 채운 것처럼 빈 표 칸마다 네모를 써 넣는다. 네모가 잘리면 줄 높이가 모자란 칸이다 */
const typeInto = (xml) =>
  xml.replace(/<w:tc>(?:(?!<w:tc>)[\s\S])*?<\/w:tc>/g, (tc) => {
    if (tc.replace(/<[^>]+>/g, '').trim() || /<w:drawing|<w:tbl>|<w:vMerge w:val="continue"/.test(tc)) return tc;
    // 선도 없고 줄도 낮은 칸은 서명란 사이 간격이나 조직도 연결선이다. 선이 있는데 줄이 낮은 칸은 docx-check가 빈 양식에서 잡는다
    if (Number(/<w:spacing [^>]*w:line="(\d+)"[^>]*w:lineRule="exact"/.exec(tc)?.[1] ?? 999) < 100) return tc;
    return tc.replace(/<w:p\/>|<w:p>([\s\S]*?)<\/w:p>/, (_p, all = '') => {
      // 빈 글자가 든 칸도 빈칸이다. 워드는 여기에 쓸 때 문단에 정해 둔 글꼴과 크기를 쓴다
      const inner = all.replace(/<w:r>[\s\S]*?<\/w:r>/g, '');
      return `<w:p>${inner}<w:r>${/<w:pPr>[\s\S]*?(<w:rPr>[\s\S]*?<\/w:rPr>)/.exec(inner)?.[1] ?? ''}<w:t>\u25a0</w:t></w:r></w:p>`;
    });
  });

/** 화면 미리보기에 보이는 글. 워드에도 모두 있어야 한다. 안내 글 앞뒤는 끊어서 본다 */
const unescape = (t) => t.replace(/&nbsp;/g, ' ').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&#(?:39|x27);/g, "'").replace(/&amp;/g, '&');
const textsOf = (html) =>
  html
    .replace(/<span class="tc-r">/g, '\n')
    .replace(/<span class="ph"[^>]*>[^<]*<\/span>/g, '\n')
    .replace(/<i><\/i>|<br\s*\/?>|<\/?(?:p|li|ol|ul|td|th|tr|table|colgroup|col|thead|tbody|caption|h\d|div|section|header|footer|figure|img)\b[^>]*>/g, '\n')
    .replace(/<[^>]+>/g, '')
    .split('\n')
    .map((t) => unescape(t).trim())
    .filter(Boolean);

let count = 0;
let clippedText;
const expect = {};
const { default: JSZip } = await import('jszip');
const rewrite = async (buf, fn) => {
  const zip = await JSZip.loadAsync(buf);
  zip.file('word/document.xml', fn(await zip.file('word/document.xml').async('string')));
  return zip.generateAsync({ type: 'nodebuffer' });
};
const early = {};
const save = async (name, buf) => {
  fs.writeFileSync(path.join(out, `${name}.docx`), buf);
  count++;
  // 워드는 화면에서만 글을 자르고 PDF에는 다 그린다. 줄 높이는 워드 파일에서 바로 본다
  const zip = await JSZip.loadAsync(buf);
  const size = Number(/<w:sz w:val="(\d+)"/.exec(await zip.file('word/styles.xml').async('string'))?.[1] ?? 22) / 2;
  early[name] = [...new Set(clippedText(await zip.file('word/document.xml').async('string'), size))].slice(0, 3);
};
try {
  const { TEMPLATES, buildDoc } = await server.ssrLoadModule('/src/engine/index.ts');
  const { SAMPLE_VALUES } = await server.ssrLoadModule('/src/engine/samples.ts');
  const { renderDocxBuffer } = await server.ssrLoadModule('/src/engine/render-docx.ts');
  ({ clippedText } = await server.ssrLoadModule('/src/engine/docx-check.ts'));
  const { renderHtmlParts } = await server.ssrLoadModule('/src/engine/render-html.ts');
  const self = pick === 'selftest';
  const ids = self ? ['quotation'] : pick.split(',');
  const list = TEMPLATES.filter((t) => !t.retired && (pick === 'all' ? !country || (t.country ?? 'KR') === country : ids.includes(t.id)));
  const unknown = pick === 'all' ? [] : ids.filter((id) => !list.some((t) => t.id === id));
  if (unknown.length) throw new Error(`없는 양식: ${unknown.join(', ')}`);
  for (const t of list)
    for (const style of STYLES)
      for (const mode of self ? [] : ['sample', 'empty', 'typed']) {
        const region = t.country === 'US' ? { __region: 'CA' } : {};
        const doc = buildDoc(t, mode === 'sample' ? { ...region, ...SAMPLE_VALUES[t.id] } : region);
        const opts = style ? { style } : {};
        const name = `${t.id}~${style ?? 'classic'}~${mode}`;
        const buf = await renderDocxBuffer(doc, opts);
        let typed = 0;
        await save(name, mode === 'typed' ? await rewrite(buf, (x) => ((x = typeInto(x)), (typed = x.split('\u25a0').length - 1), x)) : buf);
        // [제목] 같은 안내 글은 미리보기에만 나오고 워드에는 넣지 않는다
        const seen = textsOf(renderHtmlParts(doc, opts).html);
        expect[name] = { texts: mode === 'sample' ? seen : seen.flatMap((x) => x.split(/\[[^\]]+\]/)).filter((x) => x.trim()), typed };
      }
  if (self) {
    const t = list[0];
    const doc = buildDoc(t, SAMPLE_VALUES[t.id]);
    const good = await renderDocxBuffer(doc, {});
    const form = await renderDocxBuffer(buildDoc(t, {}), {});
    const want = textsOf(renderHtmlParts(doc, {}).html);
    const add = async (name, fn, from = good) => {
      let typed = 0;
      await save(`selftest~${name}~sample`, await rewrite(from, (x) => ((x = fn(x)), (typed = x.split('\u25a0').length - 1), x)));
      expect[`selftest~${name}~sample`] = { texts: from === good ? want : [], typed };
    };
    await add('정상', (x) => x);
    await add('사라진글', (x) => x.replace('한빛디자인', ''));
    await add('끊긴선', (x) => x.replace(/(<w:tcMar>\s*<w:top [^>]*w:w=")0"/g, '$1120"'));
    await add('잘린글', (x) => typeInto(x).replace(/(<w:p>(?:(?!<\/w:p>)[\s\S])*?w:line=")\d+("(?:(?!<\/w:p>)[\s\S])*?\u25a0)/g, '$160$2'), form);
    await add('써본글', typeInto, form);
    await add('다른글꼴', (x) => typeInto(x).replace(/<w:r>(<w:t>\u25a0)/g, '<w:r><w:rPr><w:rFonts w:ascii="Arial" w:hAnsi="Arial" w:eastAsia="바탕"/><w:sz w:val="26"/></w:rPr>$1'), form);
    await add('겹친글', (x) => x.replace(/w:line="\d+"(?=[^>]*w:lineRule="exact")/g, 'w:line="60"').replace(/<w:trHeight[^>]*\/>/g, ''));
  }
} finally {
  await server.close();
}

fs.writeFileSync(path.join(out, 'expect.json'), JSON.stringify(expect));

// 워드 하나가 문서를 하나씩만 열 수 있어, 많으면 네 개를 띄워 나눠 연다
const ps = `
$ErrorActionPreference='Stop'; $ProgressPreference='SilentlyContinue'
[Console]::OutputEncoding=[Text.Encoding]::UTF8
$w=New-Object -ComObject Word.Application; $w.Visible=$false; $w.DisplayAlerts=0
try { Get-Content -LiteralPath $env:SW_LIST -Encoding UTF8 | ForEach-Object {
  $f=Join-Path $env:SW_DIR ($_+'.docx'); $x=$w.Documents.Open($f,$false,$true); $n=$x.ComputeStatistics(2)
  $x.ExportAsFixedFormat(($f -replace 'docx$','pdf'),17)
  $r=$x.Content; $r.Collapse(0); $y=[math]::Round($r.Information(6)*0.3528)
  Write-Output "$_~$n~$y"; $x.Close(0) } } finally { try { $w.Quit() } catch {} }`;
const openAll = (names, i) =>
  new Promise((done) => {
    const file = path.join(out, `list${i}.txt`);
    fs.writeFileSync(file, names.join('\r\n'));
    execFile('powershell.exe', ['-NoProfile', '-NonInteractive', '-EncodedCommand', Buffer.from(ps, 'utf16le').toString('base64')], { env: { ...process.env, SW_DIR: out, SW_LIST: file }, encoding: 'utf8', maxBuffer: 1 << 26 }, (err, stdout, stderr) => {
      if (err) console.error(`워드 오류(다시 시도): ${String(stderr).split('\n')[0]}`);
      done(stdout.split(/\r?\n/).filter((l) => l.includes('~')));
    });
  });
const names = Object.keys(expect).sort();
const lines = [];
for (let round = 0; round < 3; round++) {
  const left = names.filter((n) => !lines.some((l) => l.startsWith(`${n}~`)));
  if (!left.length) break;
  const n = Math.min(4, Math.ceil(left.length / 6));
  const size = Math.ceil(left.length / n);
  lines.push(...(await Promise.all(Array.from({ length: n }, (_, i) => openAll(left.slice(i * size, (i + 1) * size), i)))).flat());
}
lines.sort();

const found = JSON.parse(execFileSync('python', [path.join(ROOT, 'scripts', 'check-pdf.py'), out], { encoding: 'utf8', maxBuffer: 1 << 26, stdio: ['ignore', 'pipe', 'inherit'] }));
for (const [k, v] of Object.entries(early)) if (v.length) found[k] = [...(found[k] ?? []), ...v];
let look = 0;
let bad = 0;
for (const l of lines) {
  const [id, style, mode, pages, end] = l.split('~');
  // 마지막 쪽 끝이 위에서 90mm 안쪽이면 서명이나 몇 줄만 넘어간 것일 수 있다
  const flag = mode !== 'typed' && Number(pages) > 1 && Number(end) < 90;
  if (flag) look++;
  const issues = found[`${id}~${style}~${mode}`] ?? ['PDF를 읽지 못함'];
  if (issues.length) bad++;
  console.log(`${id.padEnd(30)} ${style.padEnd(15)} ${mode.padEnd(7)} ${pages}쪽, 끝 ${end}mm${flag ? '  <- 확인' : ''}`);
  for (const i of issues) console.log(`    문제: ${i}`);
}
console.log(`\n${lines.length}/${count}개 확인, 문제 ${bad}개, 눈으로 볼 것 ${look}개. PDF: ${out}`);
if (pick === 'selftest') {
  const need = { 정상: null, 써본글: null, 사라진글: 'PDF에 없는 글', 끊긴선: '끊김', 잘린글: '위에서 잘림', 다른글꼴: '다른 글꼴', 겹친글: '겹침' };
  const wrong = Object.entries(need).filter(([k, w]) => {
    const got = found[`selftest~${k}~sample`] ?? ['?'];
    return w ? !got.some((g) => g.includes(w)) : got.length > 0;
  });
  console.log(wrong.length ? `자체 시험 실패: ${wrong.map(([k]) => k).join(', ')}` : '자체 시험 통과: 망가뜨린 문서를 모두 잡았습니다');
  process.exit(wrong.length ? 1 : 0);
}
if (lines.length !== count || bad) process.exit(1);
