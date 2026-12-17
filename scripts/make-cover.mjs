// 为文章生成卡片封面：截取文章页面首屏，输出 public/covers/<slug>.jpg
//
// 用法（先确保本地预览已启动：npm run dev）：
//   node scripts/make-cover.mjs                # 生成所有缺少封面的文章
//   node scripts/make-cover.mjs --all          # 重新生成全部文章的封面
//   node scripts/make-cover.mjs wan-li-shi-wu-nian da-li-yi   # 只生成指定 slug
//
// 依赖本机的 Edge 或 Chrome（不需要安装任何 npm 包）。
// 也可以用环境变量 BROWSER 指定浏览器可执行文件路径。

import { spawn } from 'node:child_process';
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { setTimeout as sleep } from 'node:timers/promises';

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const PORT = Number(process.env.PORT || 9333);
const BASE_URL = process.env.SITE_URL || 'http://localhost:8080';
const WIDTH = 960;
const HEIGHT = 540;
const QUALITY = 82;

const BROWSER_CANDIDATES = [
  process.env.BROWSER,
  'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe',
  'C:/Program Files/Microsoft/Edge/Application/msedge.exe',
  'C:/Program Files/Google/Chrome/Application/chrome.exe',
  'C:/Program Files (x86)/Google/Chrome/Application/chrome.exe',
  '/usr/bin/google-chrome',
  '/usr/bin/chromium',
  '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
  '/Applications/Microsoft Edge.app/Contents/MacOS/Microsoft Edge',
].filter(Boolean);

function findBrowser() {
  const hit = BROWSER_CANDIDATES.find((p) => existsSync(p));
  if (!hit) throw new Error('找不到 Edge/Chrome，请用环境变量 BROWSER 指定浏览器路径');
  return hit;
}

function loadProjects() {
  const src = readFileSync(join(ROOT, 'src/_data/projects.js'), 'utf8');
  const slugs = [...src.matchAll(/slug:\s*'([^']+)'/g)].map((m) => m[1]);
  const covered = new Set(
    [...src.matchAll(/slug:\s*'([^']+)'[^}]*?cover:\s*'\/covers\/([^']+)'/g)].map((m) => m[1]),
  );
  return { slugs, covered };
}

async function waitForJson(url, tries = 60) {
  for (let i = 0; i < tries; i += 1) {
    try {
      const res = await fetch(url);
      if (res.ok) return await res.json();
    } catch {
      /* 浏览器还没起来，继续等 */
    }
    await sleep(250);
  }
  throw new Error(`连接浏览器调试端口失败：${url}`);
}

class Cdp {
  constructor(ws) {
    this.ws = ws;
    this.nextId = 1;
    this.pending = new Map();
    this.listeners = new Map();
    ws.addEventListener('message', (event) => {
      const msg = JSON.parse(event.data);
      if (msg.id && this.pending.has(msg.id)) {
        const { resolve: ok, reject } = this.pending.get(msg.id);
        this.pending.delete(msg.id);
        if (msg.error) reject(new Error(msg.error.message));
        else ok(msg.result);
      } else if (msg.method) {
        const handlers = this.listeners.get(msg.method) || [];
        handlers.forEach((fn) => fn(msg.params));
      }
    });
  }

  on(method, fn) {
    const list = this.listeners.get(method) || [];
    list.push(fn);
    this.listeners.set(method, list);
  }

  once(method) {
    return new Promise((ok) => {
      const fn = (params) => {
        const list = this.listeners.get(method) || [];
        this.listeners.set(method, list.filter((f) => f !== fn));
        ok(params);
      };
      this.on(method, fn);
    });
  }

  send(method, params = {}, sessionId) {
    const id = this.nextId++;
    const payload = { id, method, params };
    if (sessionId) payload.sessionId = sessionId;
    return new Promise((ok, reject) => {
      this.pending.set(id, { resolve: ok, reject });
      this.ws.send(JSON.stringify(payload));
    });
  }
}

async function main() {
  const args = process.argv.slice(2);
  const all = args.includes('--all');
  const explicit = args.filter((a) => !a.startsWith('--'));
  const { slugs, covered } = loadProjects();

  let targets;
  if (explicit.length) targets = explicit;
  else targets = all ? slugs : slugs.filter((s) => !covered.has(s));

  if (!targets.length) {
    console.log('所有文章都已有封面；要重新生成请加 --all 或指定 slug。');
    return;
  }

  const coversDir = join(ROOT, 'public/covers');
  mkdirSync(coversDir, { recursive: true });

  try {
    const res = await fetch(`${BASE_URL}/`);
    if (!res.ok) throw new Error();
  } catch {
    throw new Error(`打不开 ${BASE_URL}，请先在另一个终端运行 npm run dev 启动本地预览`);
  }

  const browser = findBrowser();
  const profile = join(tmpdir(), 'gg-bond-cover-profile');
  const child = spawn(
    browser,
    [
      '--headless=new',
      '--disable-gpu',
      '--hide-scrollbars',
      `--remote-debugging-port=${PORT}`,
      `--user-data-dir=${profile}`,
      '--no-first-run',
      '--no-default-browser-check',
      'about:blank',
    ],
    { stdio: 'ignore' },
  );

  try {
    const version = await waitForJson(`http://127.0.0.1:${PORT}/json/version`);
    const ws = new WebSocket(version.webSocketDebuggerUrl);
    await new Promise((ok, reject) => {
      ws.addEventListener('open', ok, { once: true });
      ws.addEventListener('error', () => reject(new Error('无法连接浏览器 WebSocket')), { once: true });
    });
    const cdp = new Cdp(ws);

    for (const slug of targets) {
      const { targetId } = await cdp.send('Target.createTarget', { url: 'about:blank' });
      const { sessionId } = await cdp.send('Target.attachToTarget', { targetId, flatten: true });

      await cdp.send(
        'Emulation.setDeviceMetricsOverride',
        { width: WIDTH, height: HEIGHT, deviceScaleFactor: 1, mobile: false },
        sessionId,
      );
      await cdp.send('Page.enable', {}, sessionId);
      const loaded = cdp.once('Page.loadEventFired');
      const url = `${BASE_URL}/projects/${slug}/`;
      await cdp.send('Page.navigate', { url }, sessionId);
      await loaded;
      await sleep(2600); // 等字体、入场动画稳定

      const shot = await cdp.send(
        'Page.captureScreenshot',
        { format: 'jpeg', quality: QUALITY, captureBeyondViewport: false },
        sessionId,
      );
      const out = join(coversDir, `${slug}.jpg`);
      writeFileSync(out, Buffer.from(shot.data, 'base64'));
      console.log(`已生成 ${out}（${Math.round(Buffer.byteLength(shot.data, 'base64') / 1024)} KB）`);

      await cdp.send('Target.closeTarget', { targetId });
    }
    ws.close();
  } finally {
    child.kill();
  }
}

main().catch((err) => {
  console.error(err.message || err);
  process.exit(1);
});
