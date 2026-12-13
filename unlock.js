// Decrypts a password-protected case study in the browser.
// The page ships only ciphertext (AES-256-GCM, key from PBKDF2-SHA256),
// produced by scripts/build-private.mjs. Without the password there is
// nothing readable in the page source or in its separate (encrypted) media files.
(function () {
  const payloadEl = document.getElementById('cs-payload');
  const main = document.getElementById('cs-content');
  const form = document.querySelector('.cs-lock');
  if (!payloadEl || !main || !form) return;

  const payload = JSON.parse(payloadEl.textContent);
  const input = form.querySelector('input');
  const button = form.querySelector('button');
  const error = form.querySelector('.cs-lock-error');
  const field = form.querySelector('.cs-lock-field');
  // Once the password works it's remembered on this device (localStorage) for 30 days from the
  // last visit, so coming back, even without a share link, opens the case studies straight away.
  // The homepage's share link (index.html) saves it the same way.
  const STORE = 'cs-pass';
  const KEEP = 30 * 864e5;
  function keep(password) {
    try { localStorage.setItem(STORE, JSON.stringify({ p: password, until: Date.now() + KEEP })); } catch (e) {}
  }
  function recall() {
    try {
      const s = JSON.parse(localStorage.getItem(STORE) || 'null');
      if (s && s.until > Date.now()) return s.p;
      localStorage.removeItem(STORE);
    } catch (e) {}
    try { return sessionStorage.getItem(STORE); } catch (e) { return null; }   // saved before this change
  }
  function forget() {
    try { localStorage.removeItem(STORE); sessionStorage.removeItem(STORE); } catch (e) {}
  }

  const b64 = (s) => Uint8Array.from(atob(s), (c) => c.charCodeAt(0));

  let pageKey = null;   // kept once the password works, to open the page's separate media files

  async function decrypt(password) {
    const base = await crypto.subtle.importKey(
      'raw', new TextEncoder().encode(password), 'PBKDF2', false, ['deriveKey']
    );
    const key = await crypto.subtle.deriveKey(
      { name: 'PBKDF2', salt: b64(payload.salt), iterations: payload.iterations, hash: 'SHA-256' },
      base, { name: 'AES-GCM', length: 256 }, false, ['decrypt']
    );
    const plain = await crypto.subtle.decrypt(
      { name: 'AES-GCM', iv: b64(payload.iv) }, key, b64(payload.data)
    );
    pageKey = key;
    return new TextDecoder().decode(plain);
  }

  // Videos ship as separate encrypted files (the IV, then the ciphertext): fetch one, decrypt it
  // with the page's key and hand back a blob URL. Used by loops.js, only after unlocking.
  window.csMedia = async function (url, type) {
    if (!pageKey) throw new Error('locked');
    const buf = await (await fetch(url)).arrayBuffer();
    const plain = await crypto.subtle.decrypt({ name: 'AES-GCM', iv: new Uint8Array(buf, 0, 12) }, pageKey, new Uint8Array(buf, 12));
    return URL.createObjectURL(new Blob([plain], { type: type || 'video/mp4' }));
  };

  function reveal(html) {
    main.classList.add('cs');
    main.innerHTML = html;
    window.scrollTo(0, 0);
    document.dispatchEvent(new Event('cs-revealed'));
  }

  async function attempt(password, how) {
    try {
      reveal(await decrypt(password));
      keep(password);   // (re)starts the 30 days
      if (how && window.csTrack) window.csTrack('unlock/' + how + location.pathname, 'Unlocked (' + how + '): ' + document.title);   // stats.js
      return true;
    } catch (e) {
      return false;
    }
  }

  form.addEventListener('submit', async function (e) {
    e.preventDefault();
    const typed = input.value.trim();   // a shared phrase, shown as typed: stray spaces (from a copied PDF) don’t count
    if (!typed) return;
    button.disabled = true;
    error.textContent = '';
    const ok = await attempt(typed, 'typed');
    if (!ok) {
      button.disabled = false;
      error.textContent = 'That password didn’t work. Try again?';
      field.classList.remove('is-wrong');
      void field.offsetWidth;            // restart the shake on every wrong try
      field.classList.add('is-wrong');
      input.select();
    }
  });

  // A share link carries the password after the # (#k=the-password): the part of a URL
  // browsers never send to the server. Read it, then take it out of the address bar straight away,
  // so it isn't left in screenshots or copied on with the page's address.
  function fromLink() {
    const m = location.hash.match(/^#(?:.*&)?k=([^&]+)/);
    if (!m) return null;
    history.replaceState(null, '', location.pathname + location.search);
    try { return decodeURIComponent(m[1]); } catch (e) { return m[1]; }
  }

  // Unlock automatically from a share link, or with the password remembered on this device
  // (forgotten if it no longer works, e.g. after a password change).
  const linked = fromLink();
  const saved = recall();
  const root = document.documentElement;
  const done = function () { root.classList.remove('cs-unlocking'); };
  const trySaved = function () {
    if (!saved || saved === linked) return done();
    attempt(saved, 'remembered').then(function (ok) { if (!ok) forget(); done(); });
  };
  if (linked) attempt(linked, 'link').then(function (ok) { if (ok) done(); else trySaved(); });
  else trySaved();
})();
