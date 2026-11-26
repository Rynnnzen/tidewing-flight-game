#!/usr/bin/env node
'use strict';

// Captures the 4 final 1280x720 JPEG screenshots into screenshots/ using headless Chromium + SwiftShader WebGL
// over CDP (zero external npm dependencies; Node 24 stdlib only). Also verifies 0 console/page errors.

const http = require('node:http');
const fs = require('node:fs');
const path = require('node:path');
const os = require('node:os');
const { spawn } = require('node:child_process');

const ROOT = path.resolve(__dirname, '..');
const GAME_DIR = path.join(ROOT, 'game');
const SHOTS_DIR = path.join(ROOT, 'screenshots');
const MAX_BYTES = 262144;
const WIDTH = 1280;
const HEIGHT = 720;

const SHOTS = [
  { preset: 'cover', file: '1-cover-ring-run.jpg' },
  { preset: 'cockpit', file: '2-cockpit-approach.jpg' },
  { preset: 'drop', file: '3-supply-drop.jpg' },
  { preset: 'debrief', file: '4-debrief-landing.jpg' },
];

const MIME = {
  '.html': 'text/html; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.js': 'application/javascript; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.txt': 'text/plain; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
};

function findChromium() {
  const candidates = [
    process.env.CHROME_PATH,
    '/home/hatch/.cache/ms-playwright/chromium-1255/chrome-linux64/chrome',
    '/home/hatch/.cache/ms-playwright/chromium_headless_shell-1255/chrome-headless-shell-linux64/chrome-headless-shell',
    '/usr/bin/chromium',
    '/usr/bin/chromium-browser',
    '/usr/bin/google-chrome',
    '/usr/bin/google-chrome-stable',
  ].filter(Boolean);
  for (const p of candidates) {
    if (fs.existsSync(p)) return p;
  }
  throw new Error('Chromium binary not found. Set CHROME_PATH env var.');
}

function startStaticServer(rootDir) {
  return new Promise((resolve, reject) => {
    const server = http.createServer((req, res) => {
      const urlPath = (req.url || '/').split('?')[0].split('#')[0];
      const rel = urlPath === '/' ? 'index.html' : urlPath.replace(/^\/+/, '');
      const fullPath = path.resolve(rootDir, rel);
      if (!fullPath.startsWith(rootDir)) {
        res.writeHead(403);
        res.end('Forbidden');
        return;
      }
      fs.readFile(fullPath, (err, data) => {
        if (err) {
          res.writeHead(404);
          res.end('Not found: ' + rel);
          return;
        }
        const ext = path.extname(fullPath).toLowerCase();
        res.writeHead(200, { 'Content-Type': MIME[ext] || 'application/octet-stream' });
        res.end(data);
      });
    });
    server.on('error', reject);
    server.listen(0, '127.0.0.1', () => {
      resolve({ server, port: server.address().port });
    });
  });
}

function launchChromium(chromePath, userDataDir) {
  return new Promise((resolve, reject) => {
    const args = [
      '--headless=new',
      '--no-sandbox',
      '--disable-setuid-sandbox',
      '--disable-dev-shm-usage',
      '--disable-gpu-sandbox',
      '--use-gl=angle',
      '--use-angle=swiftshader',
      '--enable-webgl',
      '--enable-unsafe-swiftshader',
      '--ignore-gpu-blocklist',
      '--mute-audio',
      '--no-first-run',
      '--no-default-browser-check',
      `--window-size=${WIDTH},${HEIGHT}`,
      '--remote-debugging-port=0',
      `--user-data-dir=${userDataDir}`,
      'about:blank',
    ];
    const proc = spawn(chromePath, args, { stdio: ['ignore', 'pipe', 'pipe'] });
    let stderrBuf = '';
    let settled = false;

    const timer = setTimeout(() => {
      if (!settled) {
        settled = true;
        proc.kill('SIGKILL');
        reject(new Error('Timed out waiting for Chromium DevTools URL. stderr:\n' + stderrBuf));
      }
    }, 15000);

    proc.stderr.on('data', (chunk) => {
      stderrBuf += chunk.toString('utf8');
      const m = stderrBuf.match(/DevTools listening on (ws:\/\/[^\s]+)/);
      if (m && !settled) {
        settled = true;
        clearTimeout(timer);
        resolve({ proc, wsUrl: m[1] });
      }
    });

    proc.on('exit', (code) => {
      if (!settled) {
        settled = true;
        clearTimeout(timer);
        reject(new Error(`Chromium exited early with code ${code}. stderr:\n${stderrBuf}`));
      }
    });
  });
}

class CdpClient {
  constructor(wsUrl) {
    this.wsUrl = wsUrl;
    this.ws = null;
    this.nextId = 1;
    this.pending = new Map();
    this.listeners = [];
  }

  connect() {
    return new Promise((resolve, reject) => {
      const ws = new WebSocket(this.wsUrl);
      this.ws = ws;
      ws.addEventListener('open', () => resolve());
      ws.addEventListener('error', (err) => reject(err));
      ws.addEventListener('message', (ev) => {
        const msg = JSON.parse(typeof ev.data === 'string' ? ev.data : ev.data.toString('utf8'));
        if (msg.id && this.pending.has(msg.id)) {
          const { res, rej } = this.pending.get(msg.id);
          this.pending.delete(msg.id);
          if (msg.error) rej(new Error(msg.error.message || JSON.stringify(msg.error)));
          else res(msg.result);
        } else if (msg.method) {
          for (const fn of this.listeners) fn(msg);
        }
      });
    });
  }

  onEvent(fn) {
    this.listeners.push(fn);
    return () => {
      const idx = this.listeners.indexOf(fn);
      if (idx >= 0) this.listeners.splice(idx, 1);
    };
  }

  send(method, params, sessionId) {
    return new Promise((res, rej) => {
      const id = this.nextId++;
      this.pending.set(id, { res, rej });
      const payload = { id, method, params: params || {} };
      if (sessionId) payload.sessionId = sessionId;
      this.ws.send(JSON.stringify(payload));
    });
  }

  close() {
    if (this.ws) {
      try { this.ws.close(); } catch (_) {}
    }
  }
}

function sleep(ms) {
  return new Promise((r) => setTimeout(r, ms));
}

async function captureOne(cdp, url, outPath) {
  const { targetId } = await cdp.send('Target.createTarget', { url: 'about:blank' });
  const { sessionId } = await cdp.send('Target.attachToTarget', { targetId, flatten: true });
  const errors = [];

  const off = cdp.onEvent((msg) => {
    if (msg.sessionId !== sessionId) return;
    if (msg.method === 'Runtime.exceptionThrown') {
      const d = msg.params.exceptionDetails || {};
      errors.push('PageException: ' + (d.text || '') + ' ' + (d.exception ? d.exception.description : ''));
    } else if (msg.method === 'Runtime.consoleAPICalled' && msg.params.type === 'error') {
      const text = (msg.params.args || []).map((a) => a.value || a.description || '').join(' ');
      errors.push('ConsoleError: ' + text);
    } else if (msg.method === 'Log.entryAdded' && msg.params.entry && msg.params.entry.level === 'error') {
      errors.push('LogError: ' + msg.params.entry.text);
    }
  });

  try {
    await cdp.send('Page.enable', {}, sessionId);
    await cdp.send('Runtime.enable', {}, sessionId);
    await cdp.send('Log.enable', {}, sessionId);
    await cdp.send('Emulation.setDeviceMetricsOverride', {
      width: WIDTH,
      height: HEIGHT,
      deviceScaleFactor: 1,
      mobile: false,
    }, sessionId);

    await cdp.send('Page.navigate', { url }, sessionId);

    // Wait for PhotoMode freeze signal (__TIDEWING_SHOT_READY) or fallback 5 s
    const deadline = Date.now() + 18000;
    let ready = false;
    while (Date.now() < deadline) {
      await sleep(300);
      try {
        const evalRes = await cdp.send('Runtime.evaluate', {
          expression: 'Boolean(window.__TIDEWING_SHOT_READY)',
          returnByValue: true,
        }, sessionId);
        if (evalRes && evalRes.result && evalRes.result.value === true) {
          ready = true;
          break;
        }
      } catch (_) {}
    }
    // Settle for crisp final compositor frame
    await sleep(ready ? 700 : 1200);

    let finalBuf = null;
    let usedQuality = 82;
    const qualities = [82, 75, 68, 60, 50];
    for (const q of qualities) {
      const shot = await cdp.send('Page.captureScreenshot', {
        format: 'jpeg',
        quality: q,
        clip: { x: 0, y: 0, width: WIDTH, height: HEIGHT, scale: 1 },
      }, sessionId);
      const buf = Buffer.from(shot.data, 'base64');
      finalBuf = buf;
      usedQuality = q;
      if (buf.length <= MAX_BYTES) break;
    }

    fs.writeFileSync(outPath, finalBuf);
    return {
      bytes: finalBuf.length,
      quality: usedQuality,
      ready,
      errors,
    };
  } finally {
    off();
    try { await cdp.send('Target.closeTarget', { targetId }); } catch (_) {}
  }
}

async function main() {
  fs.mkdirSync(SHOTS_DIR, { recursive: true });
  const chromePath = findChromium();
  const userDataDir = fs.mkdtempSync(path.join(os.tmpdir(), 'tidewing-shots-'));
  const { server, port } = await startStaticServer(GAME_DIR);
  let proc = null;
  let cdp = null;

  try {
    const launched = await launchChromium(chromePath, userDataDir);
    proc = launched.proc;
    cdp = new CdpClient(launched.wsUrl);
    await cdp.connect();

    let allPass = true;
    for (const s of SHOTS) {
      const url = `http://127.0.0.1:${port}/index.html#shot=${s.preset}`;
      const outPath = path.join(SHOTS_DIR, s.file);
      const res = await captureOne(cdp, url, outPath);
      const ok = res.bytes <= MAX_BYTES && res.bytes > 5000 && res.errors.length === 0;
      if (!ok) allPass = false;
      console.log(
        `${ok ? 'PASS' : 'FAIL'}  ${s.file}  ${res.bytes} bytes (q=${res.quality}, ready=${res.ready}, errors=${res.errors.length})`
      );
      for (const e of res.errors) {
        console.error('  ', e);
      }
    }

    console.log(allPass ? 'CAPTURE: PASS (4/4)' : 'CAPTURE: FAIL');
    process.exitCode = allPass ? 0 : 1;
  } finally {
    if (cdp) cdp.close();
    if (proc) {
      try { proc.kill('SIGTERM'); } catch (_) {}
    }
    server.close();
    try { fs.rmSync(userDataDir, { recursive: true, force: true }); } catch (_) {}
  }
}

main().catch((err) => {
  console.error('CAPTURE ERROR:', err);
  process.exit(1);
});
