// Renders a translation cut (Google-Translate-style split screen) frame by frame
// in headless Chrome and encodes with ffmpeg.
//
// Usage:
//   node scripts/render.mjs --preview 2.5   -> preview_2.5.png (single still)
//   node scripts/render.mjs --full          -> frames/ + <OUTPUT>.mp4
//
// Env:
//   OUT=<file>.mp4        override output filename
//   AUDIO=<file.wav>      audio bed (default: ./audio.wav; silent track if missing)
//   CHART=<rel>.mjs       alternative chart (default: ../chart.mjs), e.g. demo/foo.chart.mjs
//
// Audio is NOT synthesized here — supply your own licensed/get-cleared track as
// translation/audio.wav (or AUDIO=...). Lyrics + translation live in chart.mjs.
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { chromium } from 'playwright-core';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const chart = await import(process.env.CHART ? path.resolve(ROOT, process.env.CHART) : '../chart.mjs');
const { FPS, WIDTH, HEIGHT, DURATION } = chart;
const OUTPUT = process.env.OUT || chart.OUTPUT || 'translation-cut.mp4';
const CHART = process.env.CHART || '';   // e.g. CHART=demo/santa-lucia.chart.mjs
const AUDIO = process.env.AUDIO ? path.resolve(process.env.AUDIO) : path.join(ROOT, 'audio.wav');
const HAS_AUDIO = fs.existsSync(AUDIO);
const CHROME = '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome';
const framesDir = path.join(ROOT, 'frames');

const MIME = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.mjs': 'text/javascript; charset=utf-8',
  '.json': 'application/json',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.wav': 'audio/wav',
};

function startServer() {
  return new Promise((resolve) => {
    const server = http.createServer((req, res) => {
      const urlPath = decodeURIComponent(req.url.split('?')[0]);
      let file = urlPath === '/' ? 'index.html' : urlPath.replace(/^\/+/, '');
      file = path.join(ROOT, file);
      if (!file.startsWith(ROOT)) { res.writeHead(403); res.end(); return; }
      fs.readFile(file, (err, data) => {
        if (err) { res.writeHead(404); res.end('not found'); return; }
        res.writeHead(200, { 'Content-Type': MIME[path.extname(file)] || 'application/octet-stream' });
        res.end(data);
      });
    });
    server.listen(0, '127.0.0.1', () => resolve(server));
  });
}

const server = await startServer();
const port = server.address().port;
const browser = await chromium.launch({ executablePath: CHROME, headless: true });

async function openPage() {
  const page = await browser.newPage({ viewport: { width: WIDTH, height: HEIGHT }, deviceScaleFactor: 1 });
  page.on('console', (m) => { if (m.type() === 'error') console.error('[page]', m.text()); });
  page.on('pageerror', (e) => console.error('[pageerror]', e.message));
  const q = CHART ? `&chart=/${CHART.replace(/^\/+/, '')}` : '';
  await page.goto(`http://127.0.0.1:${port}/index.html?t=0${q}`, { waitUntil: 'load' });
  await page.waitForFunction('window.__READY__ === true', null, { timeout: 30000 });
  return page;
}

const args = process.argv.slice(2);
try {
  if (args[0] === '--preview' && args[1] !== undefined) {
    const page = await openPage();
    const t = parseFloat(args[1]);
    await page.evaluate((tt) => window.renderAt(tt), t);
    await page.evaluate(() => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r))));
    const out = path.join(ROOT, `preview_${t}.png`);
    await page.screenshot({ path: out });
    console.log('wrote', out);
  } else if (args[0] === '--full') {
    fs.mkdirSync(framesDir, { recursive: true });
    const page = await openPage();
    const total = Math.round(DURATION * FPS);
    const start = Date.now();
    for (let f = 0; f < total; f++) {
      const t = f / FPS;
      await page.evaluate((tt) => window.renderAt(tt), t);
      await page.evaluate(() => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r))));
      await page.screenshot({
        path: path.join(framesDir, `f${String(f).padStart(5, '0')}.jpg`),
        type: 'jpeg', quality: 98,
      });
      if (f % 90 === 0) {
        const el = (Date.now() - start) / 1000;
        console.log(`frame ${f}/${total}  (${(el / (f + 1) * 1000).toFixed(0)} ms/frame)`);
      }
    }
    console.log('frames done in', ((Date.now() - start) / 1000).toFixed(1), 's');
    console.log('encoding...');
    const audioArgs = HAS_AUDIO
      ? ['-i', AUDIO]
      : ['-f', 'lavfi', '-i', 'anullsrc=channel_layout=stereo:sample_rate=48000'];
    const r = spawnSync('ffmpeg', [
      '-y', '-v', 'error',
      '-framerate', String(FPS), '-i', path.join(framesDir, 'f%05d.jpg'),
      ...audioArgs,
      '-c:v', 'libx264', '-preset', 'slow', '-crf', '17', '-pix_fmt', 'yuv420p',
      '-profile:v', 'high', '-movflags', '+faststart',
      '-c:a', 'aac', '-b:a', '192k', '-ar', '48000',
      '-shortest',
      path.join(ROOT, OUTPUT),
    ], { stdio: 'inherit' });
    console.log('encode done', r.status, HAS_AUDIO ? `(audio: ${path.basename(AUDIO)})` : '(silent)');
  } else {
    console.log('use --preview <t> | --full');
  }
} finally {
  await browser.close();
  server.close();
}
