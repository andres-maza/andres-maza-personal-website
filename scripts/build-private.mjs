#!/usr/bin/env node
// Builds password-protected case studies.
//
//   _private/<slug>/index.html  (git-ignored source: article markup + local images)
//        ↓  images inlined, then AES-256-GCM encrypted
//   work/<slug>/index.html      (committed: a lock screen plus ciphertext)
//
// Usage:
//   CASE_STUDY_PASSWORD='…' node scripts/build-private.mjs            # all
//   CASE_STUDY_PASSWORD='…' node scripts/build-private.mjs ai-reporting
//
// Source files start with metadata comments, which stay public on the lock screen:
//   <!-- title: Generative reporting for advisors -->
//   <!-- description: One line for the lock screen and link previews -->

import { readFile, writeFile, mkdir, readdir, stat, rm } from 'node:fs/promises';
import { existsSync } from 'node:fs';
import { join, dirname, extname, resolve, relative, sep } from 'node:path';
import { fileURLToPath } from 'node:url';
import { webcrypto as crypto } from 'node:crypto';
import { createInterface } from 'node:readline/promises';

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const SRC = join(ROOT, '_private');
const OUT = join(ROOT, 'work');
const ITERATIONS = 600_000;

const MIME = {
  '.png': 'image/png', '.jpg': 'image/jpeg', '.jpeg': 'image/jpeg', '.webp': 'image/webp',
  '.gif': 'image/gif', '.svg': 'image/svg+xml', '.avif': 'image/avif',
  '.mp4': 'video/mp4', '.webm': 'video/webm',   // videos go to separate encrypted files (separateMedia)
};

async function getPassword() {
  if (process.env.CASE_STUDY_PASSWORD) return process.env.CASE_STUDY_PASSWORD;
  const rl = createInterface({ input: process.stdin, output: process.stdout });
  const pw = await rl.question('Case study password: ');
  rl.close();
  return pw;
}

const meta = (html, key) =>
  (html.match(new RegExp(`<!--\\s*${key}:\\s*([\\s\\S]*?)\\s*-->`)) || [])[1] || '';

const escapeHtml = (s) =>
  s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');

// Replace src/poster paths that point at files inside the private folder with data URIs,
// so protected images are encrypted along with the text.
async function inlineAssets(html, dir) {
  const re = /\b(src|poster)="([^"]+)"/g;
  const jobs = [];
  for (const m of html.matchAll(re)) {
    const ref = m[2];
    if (/^(data:|https?:|\/\/|#)/.test(ref)) continue;
    const file = resolve(dir, ref);
    if (!file.startsWith(dir + sep) || !existsSync(file)) continue;
    const type = MIME[extname(file).toLowerCase()];
    if (!type) continue;
    jobs.push(readFile(file).then((buf) => [m[0], `${m[1]}="data:${type};base64,${buf.toString('base64')}"`]));
  }
  for (const [from, to] of await Promise.all(jobs)) html = html.split(from).join(to);
  return html;
}

// Bind short words to the word that follows with a non-breaking space, so a line never
// ends on "a", "the", "I"… Applies to text only, never inside tags or attributes.
const SHORT_WORDS = /(^|[\s(“‘])(a|an|the|i|it|to|of|in|on|as|at|by|or|if|is|we|my)\s+(?=\S)/gi;
export function bindShortWords(html) {
  return html
    .split(/(<[^>]+>)/)
    .map((part) => (part.startsWith('<') ? part : part.replace(SHORT_WORDS, (m, pre, word) => `${pre}${word} `)))
    .join('');
}

async function deriveKey(password, salt) {
  const base = await crypto.subtle.importKey('raw', new TextEncoder().encode(password), 'PBKDF2', false, ['deriveKey']);
  return crypto.subtle.deriveKey(
    { name: 'PBKDF2', salt, iterations: ITERATIONS, hash: 'SHA-256' },
    base, { name: 'AES-GCM', length: 256 }, false, ['encrypt']
  );
}

async function encrypt(text, key, salt) {
  const iv = crypto.getRandomValues(new Uint8Array(12));
  const data = new Uint8Array(await crypto.subtle.encrypt({ name: 'AES-GCM', iv }, key, new TextEncoder().encode(text)));
  const b64 = (u8) => Buffer.from(u8).toString('base64');
  return { salt: b64(salt), iv: b64(iv), iterations: ITERATIONS, data: b64(data) };
}

// Videos are too large to inline: each is encrypted on its own with the page's key (a fresh IV,
// stored as the file's first 12 bytes) and written beside the page as an opaque .bin. The page
// points to it with data-cs-src; unlock.js decrypts it once someone has the password.
const SEPARATE = new Set(['.mp4', '.webm']);
async function separateMedia(html, dir, outDir, key) {
  const files = new Map();
  for (const m of html.matchAll(/\bsrc="([^"]+)"/g)) {
    const ref = m[1];
    if (/^(data:|https?:|\/\/|#)/.test(ref)) continue;
    const file = resolve(dir, ref);
    const ext = extname(file).toLowerCase();
    if (!SEPARATE.has(ext) || !file.startsWith(dir + sep) || !existsSync(file) || files.has(ref)) continue;
    const iv = crypto.getRandomValues(new Uint8Array(12));
    const data = new Uint8Array(await crypto.subtle.encrypt({ name: 'AES-GCM', iv }, key, await readFile(file)));
    const bytes = Buffer.concat([Buffer.from(iv), Buffer.from(data)]);
    const digest = await crypto.subtle.digest('SHA-256', bytes);
    const name = 'm-' + Buffer.from(digest).toString('hex').slice(0, 12) + '.bin';
    await writeFile(join(outDir, name), bytes);
    files.set(ref, { name, type: MIME[ext] });
  }
  for (const [ref, { name, type }] of files) html = html.split(`src="${ref}"`).join(`data-cs-src="${name}" data-cs-type="${type}"`);
  // remove media from earlier builds that this one no longer uses
  const keep = new Set([...files.values()].map((f) => f.name));
  for (const f of await readdir(outDir)) if (/^m-[0-9a-f]{12}\.bin$/.test(f) && !keep.has(f)) await rm(join(outDir, f));
  return html;
}

// A short hash of each shared file, added to its link, so a changed stylesheet or script is
// never served stale from a browser's cache.
const SHARED = ['styles.css', 'case-study.css', 'stats.js', 'unlock.js', 'present.js', 'name.js', 'work.js', 'stage.js', 'sky.js', 'loops.js'];
const ver = Object.fromEntries(await Promise.all(SHARED.map(async (f) => {
  const digest = await crypto.subtle.digest('SHA-256', await readFile(join(ROOT, f)));
  return [f, Buffer.from(digest).toString('hex').slice(0, 8)];
})));
const v = (f) => `${f}?v=${ver[f]}`;

const shell = ({ title, description, payload, base, up, lockText, current, teaser }) => `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <meta name="robots" content="noindex" />
  <title>${escapeHtml(title)} — Andres Maza</title>
  <meta name="description" content="${escapeHtml(description)}" />
  <link rel="icon" href="data:image/svg+xml,<svg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 64 64'><style>path{fill:%23000}@media (prefers-color-scheme:dark){path{fill:%23FFF}}</style><path d='M14.14 60.16Q12.98 60.16 12.98 59.39Q12.98 58.62 14.06 58.39L15.22 58.15Q16.76 57.85 17.53 56.65Q18.31 55.45 18.85 53.29L30.8 5.07Q30.96 4.3 31.31 4.07Q31.65 3.84 31.96 3.84Q32.35 3.84 32.69 4.07Q33.04 4.3 33.2 5.07L45.39 53.99Q45.93 56.15 46.62 57Q47.31 57.85 48.78 58.15L49.94 58.39Q51.02 58.62 51.02 59.39Q51.02 60.16 49.86 60.16H36.67Q35.59 60.16 35.59 59.31Q35.59 58.46 36.9 58.39L38.36 58.23Q39.68 58.08 40.02 57.38Q40.37 56.69 39.99 54.99L37.05 43.03Q36.59 41.03 34.51 41.03H26.41Q24.4 41.03 23.86 43.03L21.24 53.37Q20.08 57.77 23.55 58.23L24.71 58.39Q26.02 58.62 26.02 59.31Q26.02 60.16 24.94 60.16ZM26.18 38.71H34.66Q35.9 38.71 35.66 37.4L30.73 16.72H30.34L25.17 37.4Q24.94 38.71 26.18 38.71Z'/></svg>">
  <link rel="preconnect" href="https://fonts.googleapis.com" />
  <link rel="preconnect" href="https://fonts.gstatic.com" crossorigin />
  <link rel="stylesheet" href="https://fonts.googleapis.com/css2?family=Geist:wght@350..400&display=swap" />
  <link rel="stylesheet" href="https://fonts.googleapis.com/css2?family=Geist+Mono:ital,wght@0,400;1,400&family=Instrument+Serif:ital@0;1&family=Pixelify+Sans&text=AaNnDdRrEeSs4%40%CE%9B%D0%98%C5%8B%C3%B0%C3%90%D0%AF%CA%803%C9%99%E2%82%AC5%24%CA%83&display=swap" />
  <link rel="stylesheet" href="${base}${v('styles.css')}" />
  <link rel="stylesheet" href="${base}${v('case-study.css')}" />
  <!-- Password remembered on this device, or opened from a share link (#k=…): keep the lock screen hidden while unlock.js opens the page -->
  <script>try { if (localStorage.getItem('cs-pass') || sessionStorage.getItem('cs-pass') || /^#(?:.*&)?k=/.test(location.hash)) document.documentElement.classList.add('cs-unlocking'); } catch (e) {}</script>
</head>
<body>
  <!-- Generated by scripts/build-private.mjs. Edit _private/ and rebuild. -->
  <div class="home">
    <!-- Top row: the way home, then the case studies (on the list, itself; its contact links are in the footer). -->
    <header class="topbar">${current ? `
      <a class="nav-home" href="${base}">← Home</a>
      <nav class="navlinks" aria-label="Site">
        <a href="./" aria-current="page">Case studies</a>
      </nav>` : `
      <a class="nav-home" href="${base}">← Home</a>${up ? `
      <nav class="navlinks" aria-label="Site">
        <a href="${up}">Case studies</a>
      </nav>` : ''}`}
    </header>
    <main class="cs-frame${teaser ? ' has-teaser' : ''}" id="cs-content">${teaser ? `
      <!-- The top of the page, NOT encrypted (opted in with "teaser: yes"), fading out behind the lock -->
      <div class="cs cs-teaser" aria-hidden="true" inert>${teaser}</div>` : ''}
      <form class="cs-lock" autocomplete="off">
        <h1${teaser || current ? ' class="visually-hidden"' : ''}>${escapeHtml(title)}</h1>
        <p>${lockText} If&nbsp;I’ve sent you my résumé, the password is on&nbsp;it. Otherwise, email <a href="mailto:hello@andresmaza.com">hello@andresmaza.com</a>.</p>
        <div class="cs-lock-field">
          <input type="text" name="access" placeholder="Password" aria-label="Password" autocomplete="off" autocapitalize="none" autocorrect="off" spellcheck="false"${teaser ? '' : ' autofocus'} />
          <button type="submit">Unlock →</button>
        </div>
        <p class="cs-lock-error" role="alert"></p>
      </form>
    </main>
    <!-- As on the homepage; here the name is also the way home -->
    <footer class="contact">
      <p class="wordmark-end"><span class="muted">©&nbsp;<span data-year>${new Date().getFullYear()}</span></span>&nbsp;<a href="${base}" aria-label="Andres Maza, home"><span data-scramble="bottom">Andres</span></a></p>${current ? `
      <nav class="navlinks" aria-label="Contact">
        <a href="https://linkedin.com/in/andres-maza" target="_blank" rel="noopener noreferrer">LinkedIn</a>
        <a href="https://github.com/andres-maza" target="_blank" rel="noopener noreferrer">GitHub</a>
      </nav>` : ''}
    </footer>
  </div>
  <script type="application/json" id="cs-payload">${JSON.stringify(payload)}</script>
  <script src="${base}${v('stats.js')}"></script>
  <script src="${base}${v('unlock.js')}"></script>
  <script src="${base}${v('present.js')}"></script>
  <script src="${base}${v('name.js')}"></script>
  <script src="${base}${v('work.js')}"></script>
  <script src="${base}${v('stage.js')}"></script>
  <script src="${base}${v('sky.js')}"></script>
  <script src="${base}${v('loops.js')}"></script>
  <script>document.querySelectorAll('[data-year]').forEach(function (el) { el.textContent = new Date().getFullYear(); });</script>
</body>
</html>
`;

async function build(slug, password) {
  const dir = join(SRC, slug);
  const source = await readFile(join(dir, 'index.html'), 'utf8');
  const title = meta(source, 'title') || slug;
  const description = meta(source, 'description');
  // _private/index/ is the case studies list itself, published at work/index.html.
  const isList = slug === 'index';
  const outDir = isList ? OUT : join(OUT, slug);
  await mkdir(outDir, { recursive: true });
  const salt = crypto.getRandomValues(new Uint8Array(16));
  const key = await deriveKey(password, salt);
  let body = bindShortWords(source.replace(/<!--[\s\S]*?-->\s*/g, ''));
  body = await separateMedia(body, dir, outDir, key);
  body = await inlineAssets(body, dir);
  const payload = await encrypt(body, key, salt);
  // "<!-- teaser: yes -->": the page's header and first hero go out unencrypted, behind the lock.
  const top = meta(source, 'teaser') === 'yes' && source.match(/<header class="cs-header">[\s\S]*?<\/header>\s*<figure class="cs-media cs-hero">[\s\S]*?<\/figure>/);
  const teaser = top ? await inlineAssets(bindShortWords(top[0]), dir) : '';
  const outFile = join(outDir, 'index.html');
  await writeFile(outFile, shell({
    title,
    description,
    payload,
    base: isList ? '../' : '../../',
    up: isList ? '' : '../',
    lockText: isList
      ? 'The work here isn’t public yet, so it’s password protected.'
      : 'This project isn’t public yet, so it’s password protected.',
    current: isList,
    teaser,
  }));
  const kb = Math.round((await stat(outFile)).size / 1024);
  console.log(`✓ ${relative(ROOT, outFile)}  (${kb} KB)`);
}

if (process.argv[1] && import.meta.url === `file://${process.argv[1]}`) {
const password = await getPassword();
// ALLOW_WEAK_PASSWORD=1 is for local previews only: a short password on a published page
// can be guessed offline in no time, since the ciphertext is public.
if (!password || (password.length < 8 && !process.env.ALLOW_WEAK_PASSWORD)) {
  console.error('Use a password of at least 8 characters.');
  process.exit(1);
}

const wanted = process.argv.slice(2);
const slugs = wanted.length
  ? wanted
  : (await readdir(SRC, { withFileTypes: true }))
      .filter((d) => d.isDirectory() && existsSync(join(SRC, d.name, 'index.html')))
      .map((d) => d.name);

for (const slug of slugs) await build(slug, password);
}
