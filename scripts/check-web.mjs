// 미리보기와 사이트 화면을 크롬으로 열어 넘치거나 겹치거나 잘린 글을 찾는다. 크롬이 있어야 한다.
//   npm run check:web                                     모든 양식의 미리보기 + localhost:3000의 화면
//   npm run check:web -- quotation,travel-policy          고른 양식만
//   npm run check:web -- all --site=https://www.superword.net   다른 주소의 화면
//   npm run check:web -- all --part=docs               미리보기만(--part=site는 화면만). 둘을 동시에 돌리면 빨리 끝난다
//   npm run check:web -- selftest                         일부러 망가뜨린 화면을 검사가 잡는지 확인
// 아이폰(사파리 엔진)에서만 나는 문제는 PC에서 볼 수 없다. 배포한 뒤 아이폰으로 직접 본다.
import { spawn } from 'node:child_process';
import fs from 'node:fs';
import { createRequire } from 'node:module';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const ROOT = fileURLToPath(new URL('..', import.meta.url));
const args = process.argv.slice(2);
const pick = args.find((a) => !a.startsWith('--')) ?? 'all';
const site = (args.find((a) => a.startsWith('--site='))?.slice(7) ?? 'http://localhost:3000').replace(/\/$/, '');
const part = args.find((a) => a.startsWith('--part='))?.slice(7);
const CHROME = process.env.CHROME_PATH ?? ['C:/Program Files/Google/Chrome/Application/chrome.exe', '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome', '/usr/bin/google-chrome'].find((p) => fs.existsSync(p));
if (!CHROME) throw new Error('크롬을 찾지 못했습니다. CHROME_PATH에 위치를 적어 주세요.');
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

/* ---------- 브라우저 안에서 도는 검사 ---------- */

/** 문서 미리보기: 글이 칸이나 종이 밖으로 나가거나 서로 겹치는지 */
const docProbe = () => {
  const out = [];
  const root = document.querySelector('.sw-root') ?? document.body;
  const lines = [];
  const walk = document.createTreeWalker(root, NodeFilter.SHOW_TEXT);
  while (walk.nextNode()) {
    const n = walk.currentNode;
    const host = n.parentElement;
    if (!n.data.trim() || host.closest('style')) continue;
    const range = document.createRange();
    range.selectNodeContents(n);
    const box = (host.closest('td,th') ?? host.closest('.page') ?? root).getBoundingClientRect();
    const em = parseFloat(getComputedStyle(host).fontSize);
    for (const r of range.getClientRects()) {
      if (r.width < 1) continue;
      if (r.left < box.left - 1.5 || r.right > box.right + 1.5) out.push(`칸 밖으로 나감: '${n.data.trim().slice(0, 24)}'`);
      const mid = (r.top + r.bottom) / 2;
      lines.push({ n, l: r.left, r: r.right, t: mid - em * 0.35, b: mid + em * 0.35 });
    }
    for (let p = host; p && p !== root.parentElement; p = p.parentElement) {
      const cs = getComputedStyle(p);
      if (cs.overflow !== 'visible' && (p.scrollHeight > p.clientHeight + 2 || p.scrollWidth > p.clientWidth + 2)) out.push(`가려짐: '${n.data.trim().slice(0, 24)}'`);
    }
  }
  lines.sort((a, b) => a.t - b.t);
  lines.forEach((a, i) => {
    for (let k = i + 1; k < lines.length && lines[k].t < a.b; k++) {
      const c = lines[k];
      const w = Math.min(a.r, c.r) - Math.max(a.l, c.l);
      const h = Math.min(a.b, c.b) - Math.max(a.t, c.t);
      if (a.n !== c.n && w > 2 && h > 2) out.push(`글자가 겹침: '${a.n.data.trim().slice(0, 16)}'와 '${c.n.data.trim().slice(0, 16)}'`);
    }
  });
  return [...new Set(out)].slice(0, 4);
};

/** 사이트 화면: 가로로 넘치는지, 글이 잘렸는지 */
const siteProbe = () => {
  document.querySelector('nextjs-portal')?.remove();
  const W = document.documentElement.clientWidth;
  const out = [];
  const name = (e) => `${e.tagName.toLowerCase()} '${(e.getAttribute('aria-label') || e.textContent || '').trim().replace(/\s+/g, ' ').slice(0, 24)}'`;
  if (document.documentElement.scrollWidth > W + 1) out.push(`화면이 가로로 밀림: ${document.documentElement.scrollWidth}px (화면 ${W}px)`);
  for (const e of document.querySelectorAll('body *')) {
    const r = e.getBoundingClientRect();
    const cs = getComputedStyle(e);
    if (!r.width || !r.height || e.closest('svg,[data-feedback-toolbar],[data-agentation-root]') || cs.visibility === 'hidden' || cs.opacity === '0') continue;
    const words = [...e.childNodes].some((n) => n.nodeType === 3 && n.data.trim());
    if (!words) continue;
    if (cs.textOverflow !== 'ellipsis' && !cs.webkitLineClamp.match(/\d/) && /hidden|clip/.test(cs.overflow) && r.width > 4 && r.height > 4 && (e.scrollWidth > e.clientWidth + 2 || e.scrollHeight > e.clientHeight + 4)) out.push(`글이 잘림: ${name(e)}`);
    for (let p = e.parentElement; p; p = p.parentElement) {
      const ps = getComputedStyle(p);
      if (/auto|scroll/.test(ps.overflowX)) break;
      const pr = p.getBoundingClientRect();
      if (p === document.body ? r.right > W + 1 : /hidden|clip/.test(ps.overflowX) && r.left < pr.right && r.right > pr.right + 2 && cs.textOverflow !== 'ellipsis') {
        out.push(`오른쪽이 잘림: ${name(e)}`);
        break;
      }
    }
  }
  return [...new Set(out)].slice(0, 5);
};

/* ---------- 크롬 연결 ---------- */

const profile = fs.mkdtempSync(path.join(os.tmpdir(), 'superword-web-'));
const chrome = spawn(CHROME, ['--headless=new', '--remote-debugging-port=0', `--user-data-dir=${profile}`, '--no-first-run', '--hide-scrollbars', 'about:blank'], { stdio: 'ignore' });
const portFile = path.join(profile, 'DevToolsActivePort');
for (let i = 0; i < 120 && !fs.existsSync(portFile); i++) await sleep(250);
await sleep(100);
const [port, wsPath] = fs.readFileSync(portFile, 'utf8').trim().split(/\r?\n/);
const ws = new WebSocket(`ws://127.0.0.1:${port}${wsPath}`);
await new Promise((ok, no) => ((ws.onopen = ok), (ws.onerror = no)));
let seq = 0;
const waiting = new Map();
const events = new Map();
ws.onmessage = (e) => {
  const m = JSON.parse(e.data);
  if (m.id) {
    const [ok, no] = waiting.get(m.id);
    waiting.delete(m.id);
    if (m.error) no(new Error(m.error.message));
    else ok(m.result);
  } else events.get(m.sessionId)?.(m);
};
const send = (method, params = {}, sessionId) => new Promise((ok, no) => (waiting.set(++seq, [ok, no]), ws.send(JSON.stringify({ id: seq, method, params, sessionId }))));
async function tab() {
  const { browserContextId } = await send('Target.createBrowserContext');
  const { targetId } = await send('Target.createTarget', { url: 'about:blank', browserContextId });
  const { sessionId } = await send('Target.attachToTarget', { targetId, flatten: true });
  const call = (method, params) => send(method, params, sessionId);
  await call('Page.enable');
  const { frameTree } = await call('Page.getFrameTree');
  const run = async (fn) => {
    const r = await call('Runtime.evaluate', { returnByValue: true, awaitPromise: true, expression: `(${fn})()` });
    if (r.exceptionDetails) throw new Error(r.exceptionDetails.exception?.description ?? r.exceptionDetails.text);
    return r.result.value;
  };
  return { call, run, frameId: frameTree.frame.id, on: (fn) => events.set(sessionId, fn), close: () => send('Target.disposeBrowserContext', { browserContextId }) };
}
/** 탭 n개가 일감을 나눠 처리한다 */
async function pool(n, jobs, work) {
  let i = 0;
  await Promise.all(
    Array.from({ length: Math.min(n, jobs.length) }, async () => {
      const t = await tab();
      while (i < jobs.length) await work(t, jobs[i++]);
      await t.close();
    })
  );
}

const problems = new Map();
const note = (where, list) => list.length && problems.set(where, list);
let docs = 0;
let screens = 0;
let siteSkipped = '';
const retried = [];
let selfFail = [];

try {
  const measure = async (t, html) => {
    await t.call('Page.setDocumentContent', { frameId: t.frameId, html });
    await t.run(() => document.fonts.ready.then(() => 1));
    return t.run(docProbe);
  };

  if (pick === 'selftest') {
    const page = (body) => `<!DOCTYPE html><div class="sw-root"><div class="page" style="width:300px;font-size:16px">${body}</div></div>`;
    const cases = [
      ['정상', page('<table><tr><td>가나다</td><td>라마바</td></tr></table>'), null],
      ['칸 밖', page('<table style="table-layout:fixed;width:60px"><tr><td style="white-space:nowrap">가나다라마바사아자차</td></tr></table>'), '칸 밖'],
      ['가려짐', page('<div style="height:10px;overflow:hidden">가나다<br>라마바</div>'), '가려짐'],
      ['겹침', page('<p style="margin:0">가나다</p><p style="margin:-20px 0 0">라마바</p>'), '겹침'],
    ];
    const t = await tab();
    for (const [name, html, want] of cases) {
      const got = await measure(t, html);
      if (want ? !got.some((g) => g.includes(want)) : got.length) selfFail.push(`${name} ${JSON.stringify(got)}`);
    }
    await t.call('Emulation.setDeviceMetricsOverride', { width: 390, height: 740, deviceScaleFactor: 1, mobile: true });
    for (const [name, body, want] of [
      ['화면 정상', '<p>가나다</p>', null],
      ['가로 밀림', '<p style="width:600px">가나다</p>', '가로로 밀림'],
      ['글 잘림', '<p style="width:50px;overflow:hidden;white-space:nowrap">가나다라마바사아자차</p>', '잘림'],
    ]) {
      await t.call('Page.setDocumentContent', { frameId: t.frameId, html: `<!DOCTYPE html><meta name="viewport" content="width=device-width">${body}` });
      const got = await t.run(siteProbe);
      if (want ? !got.some((g) => g.includes(want)) : got.length) selfFail.push(`${name} ${JSON.stringify(got)}`);
    }
  } else {
    // 1. 문서 미리보기
    const req = createRequire(path.join(ROOT, 'package.json'));
    const vite = await import(pathToFileURL(createRequire(req.resolve('vitest/package.json')).resolve('vite/package.json').replace(/package\.json$/, 'dist/node/index.js')).href);
    const server = await vite.createServer({ root: ROOT, configFile: false, logLevel: 'error', server: { middlewareMode: true, hmr: false, ws: false }, appType: 'custom', cacheDir: path.join(profile, 'vite'), resolve: { alias: { '@': path.join(ROOT, 'src') } }, optimizeDeps: { noDiscovery: true } });
    const jobs = [];
    try {
      const { TEMPLATES, buildDoc } = await server.ssrLoadModule('/src/engine/index.ts');
      const { SAMPLE_VALUES } = await server.ssrLoadModule('/src/engine/samples.ts');
      const { renderHtml } = await server.ssrLoadModule('/src/engine/render-html.ts');
      const ids = pick.split(',');
      const list = TEMPLATES.filter((t) => !t.retired && (pick === 'all' || ids.includes(t.id)));
      const unknown = pick === 'all' ? [] : ids.filter((id) => !list.some((t) => t.id === id));
      if (unknown.length) throw new Error(`없는 양식: ${unknown.join(', ')}`);
      for (const t of list)
        for (const style of [null, 'corporate', 'global-startup', 'government'])
          for (const mode of ['예시', '빈 양식']) {
            const base = t.country === 'US' ? { __region: 'CA' } : {};
            jobs.push([`${t.id} ${style ?? 'classic'} ${mode}`, renderHtml(buildDoc(t, mode === '예시' ? { ...base, ...SAMPLE_VALUES[t.id] } : base), style ? { style } : {})]);
          }
    } finally {
      await server.close();
    }
    if (part === 'site') jobs.length = 0;
    docs = jobs.length;
    await pool(4, jobs, async (t, [name, html]) => note(`미리보기 ${name}`, await measure(t, html)));

    // 2. 사이트 화면
    const up = part !== 'docs' && await fetch(site, { signal: AbortSignal.timeout(20000) }).then((r) => r.ok, () => false);
    if (part === 'docs') screens = 0;
    else if (!up) siteSkipped = `사이트 화면은 확인하지 못함: ${site}이 응답하지 않습니다`;
    else {
      const views = [];
      for (const [lang, region, form] of [['ko', 'KR', 'quotation'], ['en', 'US', 'us-invoice'], ['ja', 'JP', 'jp-quotation']])
        for (const width of [360, 390, 820, 1024, 1280]) {
          const paths = ['/', `/?form=${form}&step=style`, `/?form=${form}&step=write`, `/templates/${form}`, '/point', '/terms', '/privacy', '/refund', ...(lang === 'ko' ? [] : ['/' + lang])];
          for (const p of paths) views.push({ lang, region, width, p });
        }
      screens = views.length;
      const host = new URL(site).hostname;
      await pool(5, views, async (t, { lang, region, width, p }) => {
        const errors = [];
        let status = 0;
        t.on((m) => {
          if (m.method === 'Runtime.exceptionThrown') errors.push(`스크립트 오류: ${(m.params.exceptionDetails.exception?.description ?? m.params.exceptionDetails.text).split('\n')[0].slice(0, 120)}`);
          if (m.method === 'Network.responseReceived' && m.params.type === 'Document' && m.params.response.url.startsWith(site)) status = m.params.response.status;
        });
        await t.call('Network.enable');
        // 검사가 방문 통계에 잡히거나 AI를 부르지 않게 한다
        await t.call('Network.setBlockedURLs', { urls: ['*google-analytics*', '*googletagmanager*', '*/api/engine*', '*/api/projects*', '*/api/generate*'] });
        await t.call('Runtime.enable');
        await t.call('Emulation.setDeviceMetricsOverride', { width, height: width < 800 ? 740 : 900, deviceScaleFactor: 1, mobile: width < 800 });
        for (const [name, value] of [['sw_lang', lang], ['sw_region', region]]) await t.call('Network.setCookie', { name, value, domain: host, path: '/' });
        // 개발 서버는 파일을 고친 직후 새로 읽다가 500을 한 번 내기도 한다. 다시 열어도 그러면 문제다
        for (let tries = 0; tries < 2 && (!status || status >= 500); tries++) {
          if (tries) retried.push(`${lang} ${width}px ${p} (${status || '응답 없음'})`);
          await t.call('Page.navigate', { url: site + p });
          await sleep(300);
        }
        // 화면이 다 그려져 글자 수가 더 바뀌지 않을 때까지 기다린다
        let last = -1;
        let same = 0;
        for (let i = 0; i < 100 && same < 4; i++) {
          await sleep(250);
          const now = await t.run(() => (document.readyState === 'complete' ? document.body.innerText.length : -1)).catch(() => -1);
          same = now > 80 && now === last ? same + 1 : 0;
          last = now;
        }
        const seen = await t.run(siteProbe);
        note(`화면 ${lang} ${width}px ${p}`, [...(status && status < 400 ? [] : [`응답 ${status || '없음'}`]), ...(same < 4 ? ['화면이 다 뜨지 않음'] : []), ...seen, ...new Set(errors)]);
      });
    }
  }
} finally {
  await send('Browser.close').catch(() => {});
  ws.close();
  chrome.kill();
  await sleep(400);
  fs.rmSync(profile, { recursive: true, force: true, maxRetries: 5, retryDelay: 300 });
}

if (pick === 'selftest') {
  console.log(selfFail.length ? `자체 시험 실패: ${selfFail.join(' / ')}` : '자체 시험 통과: 망가뜨린 화면을 모두 잡았습니다');
  process.exit(selfFail.length ? 1 : 0);
}
for (const [where, list] of [...problems].sort()) {
  console.log(where);
  for (const l of list) console.log(`    문제: ${l}`);
}
if (siteSkipped) console.log(siteSkipped);
if (retried.length) console.log(`참고: 한 번 실패해 다시 연 화면 ${retried.join(', ')}`);
console.log(`\n미리보기 ${docs}개, 사이트 화면 ${screens}개 확인. 문제 ${problems.size}개`);
process.exit(problems.size || siteSkipped ? 1 : 0);
