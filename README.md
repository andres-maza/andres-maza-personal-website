# andresmaza.com

Static site on GitHub Pages. No build step, except for protected case studies.

## Case studies

The homepage has a single quiet “View case studies” link to `work/`, the page to share with people. That page is itself password protected: its source is `_private/index/index.html` and it builds to `work/index.html`. Add a row there for each new case study. One password unlocks the list and every case study for the rest of the browser session.

Each case study lives at `work/<slug>/index.html` and is listed on the case studies page (`_private/index/index.html`). Page styles are in `case-study.css`.

**Public case study:** write `work/<slug>/index.html` directly. Copy the markup from `_private/ai-reporting/index.html`, and wrap it in the page shell that `scripts/build-private.mjs` generates, minus the lock form and scripts.

**Password-protected case study:**

1. Write the article markup in `_private/<slug>/index.html`, with images next to it. `_private/` is git-ignored, so none of it is committed.
2. Build it:
   ```sh
   CASE_STUDY_PASSWORD='…' node scripts/build-private.mjs <slug>
   ```
   Images referenced from inside `_private/<slug>/` are inlined, and the whole article is encrypted (AES-256-GCM, PBKDF2 key). Only `work/<slug>/index.html` is committed: a lock screen plus ciphertext.
3. Add a row to the list in `_private/index/index.html`, then rebuild `index` too.

The title and description on the lock screen are public. Everything else is encrypted. Use one password for all protected case studies, so a visitor who unlocks one can read the rest in the same session. Keep `_private/` backed up somewhere other than this repo, since it isn't committed.

## Share links

A link can carry the password so the reader skips the lock: add `#k=` and the password to the homepage's or any protected page's address, e.g. `https://www.andresmaza.com/#k=…` (the homepage just remembers it, so Case studies opens unlocked). (A password with spaces or symbols needs them percent-encoded, as any URL does.)

The part after `#` is never sent to the server; `unlock.js` (or the homepage) reads it and takes it out of the address bar. Once the password works, by link or typed, it's remembered on that device (localStorage) for 30 days from the last visit, so coming back without the link opens the case studies straight away. Anyone the link is forwarded to gets in too, as with the password itself. Changing the password retires every link, and a remembered password that stops working is forgotten.

## Local preview

```sh
python3 -m http.server 8000   # then open http://localhost:8000
```
Decryption needs `localhost` or HTTPS. It won't work from `file://`.
