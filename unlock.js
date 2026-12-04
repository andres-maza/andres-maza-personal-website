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
  const STORE = 'cs-pass';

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

  async function attempt(password, remember) {
    try {
      reveal(await decrypt(password));
      if (remember) {
        try { sessionStorage.setItem(STORE, password); } catch (e) {}
      }
      return true;
    } catch (e) {
      return false;
    }
  }

  form.addEventListener('submit', async function (e) {
    e.preventDefault();
    if (!input.value) return;
    button.disabled = true;
    error.textContent = '';
    const ok = await attempt(input.value, true);
    if (!ok) {
      button.disabled = false;
      error.textContent = 'That password didn’t work. Try again?';
      field.classList.remove('is-wrong');
      void field.offsetWidth;            // restart the shake on every wrong try
      field.classList.add('is-wrong');
      input.select();
    }
  });

  // Unlock automatically if a password was entered earlier this session.
  let saved = null;
  try { saved = sessionStorage.getItem(STORE); } catch (e) {}
  const root = document.documentElement;
  if (saved) attempt(saved, false).then(function () { root.classList.remove('cs-unlocking'); });
  else root.classList.remove('cs-unlocking');
})();
