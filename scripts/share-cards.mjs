// 링크 공유 카드(public/og/ko.jpg, en.jpg, ja.jpg)를 실제 양식으로 다시 그린다. 크롬과 인터넷(웹 글꼴)이 있어야 한다.
//   node scripts/share-cards.mjs
// 문구는 CARDS에서 고친다. X가 왼쪽 아래에 제목을 덧씌우므로 그 자리는 비워 둔다. 그림을 바꾸면 src/lib/share-card.ts의 설명도 맞춘다.
import { execFile } from 'node:child_process';
import fs from 'node:fs';
import { createRequire } from 'node:module';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const CARDS = {
  ko: { font: 'Noto Sans KR', form: 'quotation', width: 794, size: 98, spacing: -4, title: ['업무 양식,', '칸만 채우면', '워드 파일로'] },
  en: { font: 'Figtree', form: 'us-invoice', width: 816, size: 100, spacing: -3.5, title: ['Business', 'forms, done', 'in Word'] },
  ja: { font: 'Noto Sans JP', form: 'jp-invoice', width: 794, size: 72, spacing: -3, title: ['ビジネス書類、', '入力するだけで', 'Wordファイルに'] },
};

const ROOT = fileURLToPath(new URL('..', import.meta.url));
const CHROME = process.env.CHROME_PATH ?? ['C:/Program Files/Google/Chrome/Application/chrome.exe', '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome', '/usr/bin/google-chrome'].find((p) => fs.existsSync(p));
if (!CHROME) throw new Error('크롬을 찾지 못했습니다. CHROME_PATH에 위치를 적어 주세요.');
const out = fs.mkdtempSync(path.join(os.tmpdir(), 'superword-cards-'));
const req = createRequire(path.join(ROOT, 'package.json'));
const sharp = req('sharp');

const vite = await import(pathToFileURL(createRequire(req.resolve('vitest/package.json')).resolve('vite/package.json').replace(/package\.json$/, 'dist/node/index.js')).href);
const server = await vite.createServer({ root: ROOT, configFile: false, logLevel: 'error', server: { middlewareMode: true, hmr: false, ws: false }, appType: 'custom', cacheDir: path.join(out, 'vite'), resolve: { alias: { '@': path.join(ROOT, 'src') } }, optimizeDeps: { noDiscovery: true } });
try {
  const { TEMPLATES, buildDoc } = await server.ssrLoadModule('/src/engine/index.ts');
  const { SAMPLE_VALUES } = await server.ssrLoadModule('/src/engine/samples.ts');
  const { renderHtml } = await server.ssrLoadModule('/src/engine/render-html.ts');
  for (const { form } of Object.values(CARDS)) {
    const t = TEMPLATES.find((x) => x.id === form);
    const html = renderHtml(buildDoc(t, { ...(t.country === 'US' ? { __region: 'CA' } : {}), ...SAMPLE_VALUES[form] }), { style: 'corporate' });
    fs.writeFileSync(path.join(out, `${form}.html`), html.replace('</head>', '<style>body{background:#fff!important}.page{box-shadow:none!important}</style></head>'));
  }
} finally {
  await server.close();
}
fs.copyFileSync(path.join(ROOT, 'public/brand/logo-en-dark.png'), path.join(out, 'logo.png'));
await sharp(path.join(ROOT, 'scripts/share-cards-icon.svg')).extract({ left: 162, top: 172, width: 700, height: 740 }).png().toFile(path.join(out, 'icon.png'));

const page = (c) => `<!DOCTYPE html><meta charset="utf-8"><link href="https://fonts.googleapis.com/css2?family=${c.font.replace(/ /g, '+')}:wght@900&display=block" rel="stylesheet">
<style>
*{margin:0;box-sizing:border-box}
body{width:1200px;height:630px;overflow:hidden;position:relative;background:#FFDA22}
.word{position:absolute;left:64px;top:50px;width:232.8px;height:64px;background:#141E2B;-webkit-mask:url(logo.png) -75.2px 0/auto 64px no-repeat}
h1{position:absolute;left:64px;top:142px;font:900 ${c.size}px/1.14 '${c.font}';letter-spacing:${c.spacing}px;color:#141E2B;white-space:nowrap}
.doc{position:absolute;left:704px;top:40px;width:${c.width}px;height:1056px;overflow:hidden;transform-origin:0 0;transform:rotate(5deg) scale(.92);border-radius:6px;background:#fff;box-shadow:0 30px 70px rgba(20,30,43,.34),0 4px 14px rgba(20,30,43,.2)}
iframe{display:block;width:${c.width + 32}px;height:1160px;margin:-16px 0 0 -16px;border:0}
.icon{position:absolute;left:944px;top:390px;width:236px}
</style>
<div class="doc"><iframe src="${c.form}.html" scrolling="no"></iframe></div><img class="icon" src="icon.png"><div class="word"></div><h1>${c.title.join('<br>')}</h1>`;

await Promise.all(
  Object.entries(CARDS).map(async ([lang, c]) => {
    const html = path.join(out, `card-${lang}.html`);
    const png = path.join(out, `card-${lang}.png`);
    fs.writeFileSync(html, page(c));
    await new Promise((ok, no) =>
      execFile(CHROME, ['--headless=new', '--disable-gpu', '--allow-file-access-from-files', `--user-data-dir=${path.join(out, `chrome-${lang}`)}`, '--hide-scrollbars', '--window-size=1200,630', '--virtual-time-budget=8000', `--screenshot=${png}`, pathToFileURL(html).href], (e) => (e ? no(e) : ok()))
    );
    await sharp(png).flatten().jpeg({ quality: 92, chromaSubsampling: '4:4:4' }).toFile(path.join(ROOT, 'public/og', `${lang}.jpg`));
  })
);
console.log(`public/og에 ${Object.keys(CARDS).length}장을 그렸습니다`);
fs.rmSync(out, { recursive: true, force: true, maxRetries: 5, retryDelay: 300 });
