// Renders the falling-keys canvas frame by frame in headless Chrome, then encodes with ffmpeg.
// Usage:
//   node scripts/render.mjs --preview 12.3   -> preview_<t>.png (single still)
//   node scripts/render.mjs --sheet           -> 9-up contact sheet (sheet.png)
//   node scripts/render.mjs --full            -> frames/ + <OUTPUT>.mp4
// Env:
//   SONG=clair-de-lune selects songs/clair-de-lune.mjs + audio-clair-de-lune.wav
//   (omit SONG for the default Merry-Go-Round of Life chart / audio.wav)
//   HOOK="Watch the left hand"        big overlay text for the first seconds
//   HOOKDUR=3.4                       how long the hook stays up (seconds)
//   FOCUS=L|R                         dim the other hand (explainer mode)
//   CALLOUTS="4-8: Left hand waltz | 8-12: Melody enters"
//                                     timed captions (start-end: text, pipe-separated)
//   REVEAL=14.0                       quiz mode: hide the title card until this second
//   OUT=clair-de-lune-quiz.mp4        output filename override (variant renders)
//   QRY="hands=0"                     raw extra query params (as before)
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { chromium } from 'playwright-core';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const SONG = process.env.SONG || null;
const chart = await import(SONG ? `../songs/${SONG}.mjs` : '../chart.mjs');
const { FPS, WIDTH, HEIGHT, DURATION } = chart;
const OUTPUT = process.env.OUT || chart.OUTPUT || 'merry-go-round-of-life.mp4';
const AUDIO = path.join(ROOT, SONG ? `audio-${SONG}.wav` : 'audio.wav');
const CHROME = '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome';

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
      let file;
      if (urlPath === '/chart.mjs' && SONG) file = path.join(ROOT, 'songs', `${SONG}.mjs`);
      else file = path.join(ROOT, urlPath === '/' ? 'index.html' : urlPath);
      if (!file.startsWith(ROOT) || !fs.existsSync(file) || fs.statSync(file).isDirectory()) {
        res.writeHead(404); res.end('not found'); return;
      }
      res.writeHead(200, { 'Content-Type': MIME[path.extname(file)] || 'application/octet-stream' });
      fs.createReadStream(file).pipe(res);
    });
    server.listen(0, '127.0.0.1', () => resolve(server));
  });
}

async function launch() {
  return chromium.launch({
    executablePath: CHROME,
    headless: true,
    args: ['--use-angle=metal', '--ignore-gpu-blocklist', '--enable-webgl', '--hide-scrollbars'],
  });
}

async function openPage(browser, port) {
  const page = await browser.newPage({ viewport: { width: WIDTH, height: HEIGHT }, deviceScaleFactor: 1 });
  page.on('console', (m) => { if (m.type() === 'error') console.error('[page]', m.text()); });
  page.on('pageerror', (e) => console.error('[pageerror]', e.message));
  const xp = new URLSearchParams();
  if (process.env.HOOK) xp.set('hook', process.env.HOOK);
  if (process.env.HOOKDUR) xp.set('hookdur', process.env.HOOKDUR);
  if (process.env.FOCUS) xp.set('focus', process.env.FOCUS);
  if (process.env.CALLOUTS) xp.set('callouts', process.env.CALLOUTS);
  if (process.env.REVEAL) xp.set('reveal', process.env.REVEAL);
  let extra = process.env.QRY ? '&' + process.env.QRY : '';
  if (xp.toString()) extra += '&' + xp.toString();
  await page.goto(`http://127.0.0.1:${port}/index.html?t=0${extra}`, { waitUntil: 'load' });
  await page.waitForFunction('window.__READY__ === true', null, { timeout: 30000 });
  return page;
}

async function shoot(page, t, file, type = 'png') {
  await page.evaluate((tt) => window.renderAt(tt), t);
  // small settle for the compositor
  await page.evaluate(() => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r))));
  if (type === 'jpeg') {
    await page.screenshot({ path: file, type: 'jpeg', quality: 98 });
  } else {
    await page.screenshot({ path: file, type: 'png' });
  }
}

const args = process.argv.slice(2);
const server = await startServer();
const port = server.address().port;
const browser = await launch();

try {
  if (args[0] === '--preview') {
    const t = parseFloat(args[1] || '12');
    const page = await openPage(browser, port);
    const out = path.join(ROOT, `preview_${t}.png`);
    await shoot(page, t, out, 'png');
    console.log('wrote', out);
  } else if (args[0] === '--sheet') {
    const page = await openPage(browser, port);
    const dir = path.join(ROOT, 'preview');
    fs.mkdirSync(dir, { recursive: true });
    const times = [1.6, 7.0, 14.0, 24.5, 36.0, 46.0, 56.0, 60.5, 62.4];
    for (let i = 0; i < times.length; i++) {
      await shoot(page, times[i], path.join(dir, `s${String(i).padStart(2, '0')}.png`), 'png');
      console.log('still', times[i]);
    }
    const r = spawnSync('ffmpeg', [
      '-y', '-v', 'error', '-framerate', '1', '-i', path.join(dir, 's%02d.png'),
      '-vf', 'scale=360:-1,tile=3x3', '-frames:v', '1', path.join(ROOT, 'sheet.png'),
    ], { stdio: 'inherit' });
    console.log('sheet done', r.status);
  } else if (args[0] === '--full') {
    const framesDir = path.join(ROOT, 'frames');
    fs.rmSync(framesDir, { recursive: true, force: true });
    fs.mkdirSync(framesDir, { recursive: true });
    const page = await openPage(browser, port);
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
      if (f % 60 === 0) {
        const el = (Date.now() - start) / 1000;
        console.log(`frame ${f}/${total}  (${(el / (f + 1) * 1000).toFixed(0)} ms/frame)`);
      }
    }
    console.log('frames done in', ((Date.now() - start) / 1000).toFixed(1), 's');
    console.log('encoding...');
    const r = spawnSync('ffmpeg', [
      '-y', '-v', 'error',
      '-framerate', String(FPS), '-i', path.join(framesDir, 'f%05d.jpg'),
      '-i', AUDIO,
      '-c:v', 'libx264', '-preset', 'slow', '-crf', '17', '-pix_fmt', 'yuv420p',
      '-profile:v', 'high', '-movflags', '+faststart',
      '-c:a', 'aac', '-b:a', '192k', '-ar', '48000',
      '-shortest',
      path.join(ROOT, OUTPUT),
    ], { stdio: 'inherit' });
    console.log('encode done', r.status);
  } else {
    console.log('use --preview <t> | --sheet | --full');
  }
} finally {
  await browser.close();
  server.close();
}
