// 양식을 워드로 직접 열어 쪽수를 확인한다. 윈도우와 MS 워드가 있어야 한다.
//   npm run check:word -- us-work-order,loan-note        예시와 빈 양식을 네 스타일로
//   npm run check:word -- all --country=US               한 나라 전체(오래 걸림)
// 마지막 쪽에 내용이 조금만 남으면 "확인"으로 표시한다. PDF는 임시 폴더에 남는다.
import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import { createRequire } from 'node:module';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const ROOT = fileURLToPath(new URL('..', import.meta.url));
const [pick, ...rest] = process.argv.slice(2);
if (!pick) {
  console.error('사용법: npm run check:word -- <양식 id, 쉼표로 여러 개 | all> [--country=KR|US|JP]');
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
let count = 0;
try {
  const { TEMPLATES, buildDoc } = await server.ssrLoadModule('/src/engine/index.ts');
  const { SAMPLE_VALUES } = await server.ssrLoadModule('/src/engine/samples.ts');
  const { renderDocxBuffer } = await server.ssrLoadModule('/src/engine/render-docx.ts');
  const ids = pick.split(',');
  const list = TEMPLATES.filter((t) => !t.retired && (pick === 'all' ? !country || (t.country ?? 'KR') === country : ids.includes(t.id)));
  const unknown = pick === 'all' ? [] : ids.filter((id) => !list.some((t) => t.id === id));
  if (unknown.length) throw new Error(`없는 양식: ${unknown.join(', ')}`);
  for (const t of list)
    for (const style of STYLES)
      for (const mode of ['sample', 'empty']) {
        const region = t.country === 'US' ? { __region: 'CA' } : {};
        const doc = buildDoc(t, mode === 'sample' ? { ...region, ...SAMPLE_VALUES[t.id] } : region);
        fs.writeFileSync(path.join(out, `${t.id}~${style ?? 'classic'}~${mode}.docx`), await renderDocxBuffer(doc, style ? { style } : {}));
        count++;
      }
} finally {
  await server.close();
}

const ps = `
$ErrorActionPreference='Stop'; $ProgressPreference='SilentlyContinue'
$w=New-Object -ComObject Word.Application; $w.Visible=$false; $w.DisplayAlerts=0
try { Get-ChildItem -LiteralPath $env:SW_DIR -Filter *.docx | ForEach-Object {
  $x=$w.Documents.Open($_.FullName,$false,$true); $n=$x.ComputeStatistics(2)
  $x.ExportAsFixedFormat(($_.FullName -replace 'docx$','pdf'),17)
  $r=$x.Content; $r.Collapse(0); $y=[math]::Round($r.Information(6)*0.3528)
  Write-Output "$($_.BaseName)~$n~$y"; $x.Close(0) } } finally { $w.Quit() }`;
const lines = execFileSync('powershell.exe', ['-NoProfile', '-NonInteractive', '-EncodedCommand', Buffer.from(ps, 'utf16le').toString('base64')], { env: { ...process.env, SW_DIR: out }, encoding: 'utf8', stdio: ['ignore', 'pipe', 'inherit'] })
  .split(/\r?\n/)
  .filter((l) => l.includes('~'));
let look = 0;
for (const l of lines) {
  const [id, style, mode, pages, end] = l.split('~');
  // 마지막 쪽 끝이 위에서 90mm 안쪽이면 서명이나 몇 줄만 넘어간 것일 수 있다
  const flag = Number(pages) > 1 && Number(end) < 90;
  if (flag) look++;
  console.log(`${id.padEnd(30)} ${style.padEnd(15)} ${mode.padEnd(7)} ${pages}쪽, 끝 ${end}mm${flag ? '  <- 확인' : ''}`);
}
console.log(`\n${lines.length}/${count}개 확인, 눈으로 볼 것 ${look}개. PDF: ${out}`);
if (lines.length !== count) process.exit(1);
