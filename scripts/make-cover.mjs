// 为文章生成卡片封面：截取文章页面首屏，输出多尺寸、多格式的封面到 public/covers/
//
// 用法（先确保本地预览已启动：npm run dev）：
//   node scripts/make-cover.mjs                # 生成所有缺少封面的文章
//   node scripts/make-cover.mjs --all          # 重新生成全部文章的封面
//   node scripts/make-cover.mjs wan-li-shi-wu-nian da-li-yi   # 只生成指定 slug
//
// 每个 slug 会生成 6 个文件（16:9 比例）：
//   <slug>.jpg / <slug>-800.jpg / <slug>-480.jpg      —— 1280 / 800 / 480 宽，兜底格式
//   <slug>.webp / <slug>-800.webp / <slug>-480.webp   —— 同尺寸，现代浏览器优先用，体积更小
// 卡片里通过 srcset + sizes 按屏幕宽度和像素密度自动挑选最合适的一张。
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
const VIEW_WIDTH = 1280;
const VIEW_HEIGHT = 720;
const WIDTHS = [1280, 800, 480]; // 截屏基准是 1280×720，其余尺寸按比例缩小
const JPG_QUALITY = 82;
const WEBP_QUALITY = 80;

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
        { width: VIEW_WIDTH, height: VIEW_HEIGHT, deviceScaleFactor: 1, mobile: false },
        sessionId,
      );
      await cdp.send('Page.enable', {}, sessionId);
      const loaded = cdp.once('Page.loadEventFired');
      const url = `${BASE_URL}/projects/${slug}/`;
      await cdp.send('Page.navigate', { url }, sessionId);
      await loaded;
      await sleep(2600); // 等字体、入场动画稳定

      // 有的文章首屏主视觉（hero）比 16:9 视口矮，下面会露出下一段的浅色背景。
      // 截图前临时把 hero 撑到视口高度，让背景铺满整张 16:9 封面，避免底部出现白边。
      await cdp.send(
        'Runtime.evaluate',
        {
          expression: `(() => {
            const el = document.querySelector('.hero, header.hero, [class*="hero"]');
            if (!el) return false;
            const r = el.getBoundingClientRect();
            if (r.top <= 1 && r.bottom > innerHeight * 0.55 && r.bottom < innerHeight - 4) {
              el.style.minHeight = innerHeight + 'px';
              return true;
            }
            return false;
          })()`,
          returnByValue: true,
        },
        sessionId,
      );
      await sleep(150); // 等样式重排

      const written = [];
      for (const width of WIDTHS) {
        const suffix = width === VIEW_WIDTH ? '' : `-${width}`;
        // 用同一张 1280×720 的画面按比例缩小，保证各尺寸构图一致且文字比二次压缩更清晰
        const clip = {
          x: 0,
          y: 0,
          width: VIEW_WIDTH,
          height: VIEW_HEIGHT,
          scale: width / VIEW_WIDTH,
        };

        const jpg = await cdp.send(
          'Page.captureScreenshot',
          { format: 'jpeg', quality: JPG_QUALITY, clip, captureBeyondViewport: false },
          sessionId,
        );
        const jpgOut = join(coversDir, `${slug}${suffix}.jpg`);
        writeFileSync(jpgOut, Buffer.from(jpg.data, 'base64'));
        written.push(`${slug}${suffix}.jpg ${Math.round(Buffer.byteLength(jpg.data, 'base64') / 1024)}KB`);

        const webp = await cdp.send(
          'Page.captureScreenshot',
          { format: 'webp', quality: WEBP_QUALITY, clip, captureBeyondViewport: false },
          sessionId,
        );
        const webpOut = join(coversDir, `${slug}${suffix}.webp`);
        writeFileSync(webpOut, Buffer.from(webp.data, 'base64'));
        written.push(`${slug}${suffix}.webp ${Math.round(Buffer.byteLength(webp.data, 'base64') / 1024)}KB`);
      }
      console.log(`${slug}: ${written.join(' / ')}`);

      await cdp.send('Target.closeTarget', { targetId });
    }
    // 先请浏览器自己退出，避免 Windows 上只杀掉启动器而留下后台进程占着端口
    await Promise.race([cdp.send('Browser.close').catch(() => {}), sleep(1500)]);
    ws.close();
  } finally {
    child.kill();
  }
}

main().catch((err) => {
  console.error(err.message || err);
  process.exit(1);
});
