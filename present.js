// Presentation mode for case studies: the page turned on its side. Its own pieces (intro,
// hero, each step, credits) become panels in a strip, left to right, with the next one
// peeking in, like the homepage's reel (the layout is in case-study.css, "Presenting").
// Nothing is copied, so the page and the deck can't drift apart. The top row and the © line
// stay put. Computers only: not on touch devices or narrow windows.
//
//   Start: Cmd+Option+Shift+P (Ctrl+Alt+Shift+P), or a link ending in #present or #present-3 (after unlocking); the link shows only as Exit
//   Move:  arrows, space, Page Up / Down (clickers), Home / End bring a panel to the left
//          margin; scrolling and dragging are free
//   Zoom:  click a picture, or Enter: it fills the window. Arrows step through the pictures
//   End:   Esc, P or Exit. Returns to the same spot on the page
(function () {
  const root = document.documentElement;
  const able = matchMedia('(min-width: 801px) and (hover: hover) and (pointer: fine)');
  const still = matchMedia('(prefers-reduced-motion: reduce)');
  let main, panels = [], figures = [], link, counter, live;
  let on = false, spot = 0, at = -1, gliding = false, rest = null, zoomed = -1;

  function init() {
    const topbar = document.querySelector('.topbar');
    main = document.querySelector('.cs');
    if (!main || !topbar || link || !main.querySelector('.cs-step')) return;   // only case studies, not the list
    panels = Array.from(main.querySelectorAll(':scope > .cs-header, :scope > .cs-chapter, :scope > .cs-group, :scope > .cs-media, :scope > .cs-step, :scope > .cs-credits'))
      .filter(function (p) { return p.dataset.present !== 'pair'; });   // data-present="pair": the recording shares the chapter's slide before it, no stop of its own
    figures = Array.from(main.querySelectorAll('.cs-media'));   // a recording zooms from its player's Enlarge or Enter; a click plays or pauses it in place (loops.js)

    // Loops hold still, with controls, for people who prefer less motion.
    if (still.matches) main.querySelectorAll('video[autoplay]').forEach(function (v) { v.autoplay = false; v.pause(); v.controls = true; });

    let nav = topbar.querySelector('[aria-label="Site"]');
    if (!nav) {
      nav = document.createElement('nav');
      nav.className = 'navlinks';
      nav.setAttribute('aria-label', 'Site');
      topbar.appendChild(nav);
    }
    link = document.createElement('a');
    link.href = '#present';
    link.className = 'cs-present-link';
    link.textContent = 'Present';
    link.addEventListener('click', function (e) { e.preventDefault(); if (on) stop(); else start(inView()); });
    nav.appendChild(link);

    counter = document.createElement('p');
    counter.className = 'cs-present-count';
    counter.setAttribute('aria-hidden', 'true');
    live = document.createElement('p');
    live.className = 'visually-hidden';
    live.setAttribute('aria-live', 'polite');
    document.body.append(counter, live);

    main.addEventListener('scroll', function () {
      if (!on) return;
      clearTimeout(rest);
      rest = setTimeout(function () { gliding = false; }, 160);
      mark();
    }, { passive: true });
    main.addEventListener('wheel', wheel, { passive: false });
    main.addEventListener('pointerdown', grab);
    main.addEventListener('dragstart', function (e) { if (on) e.preventDefault(); });
    main.addEventListener('click', click);
    main.addEventListener('load', function () { if (on) refit(); }, true);   // a picture arrives

    // Links within the story: the page scrolls to them; presenting, the strip goes to that panel.
    main.addEventListener('click', function (e) {
      const a = e.target.closest('a[href^="#"]');
      if (!on || !a) return;
      const i = panels.findIndex(function (p) { return p.matches(a.getAttribute('href')) || !!p.querySelector(a.getAttribute('href')); });
      if (i < 0) return;
      e.preventDefault();
      go(i);
    });
    // A link straight to a chapter: it only exists now, after unlocking.
    const to = /^#[\w-]+$/.test(location.hash) && main.querySelector(location.hash);
    if (to) to.scrollIntoView();

    const m = location.hash.match(/^#present(?:-(\d+))?$/);
    if (m) start(m[1] ? m[1] - 1 : 0);
  }

  // ── Fitting ──
  // Every picture in the strip has one height: as tall as it can be, up to the reel's four
  // columns wide, with the longest text still fitting under it.
  function fit() {
    main.classList.add('is-fitting');   // sized as they stack from the top; the recordings drop to the foot after (case-study.css)
    const unit = parseFloat(getComputedStyle(main).paddingLeft);   // the side margin is one line (the strip's gap is two)
    const between = parseFloat(getComputedStyle(main).columnGap);
    const inner = innerWidth - 2 * unit;
    const R = 100 / 64.275;   // a recording's frame in the deck: its browser window (case-study.css); the hero stays 2:1
    const H = main.clientHeight;
    const set = function (name, px) { main.style.setProperty(name, Math.floor(px) + 'px'); };
    set('--hero-h', Math.min(H, inner / 2));   // the 2:1 hero: the full width between the margins, if the height allows
    const height = function (el) { return Math.max.apply(null, Array.from(el.children).map(function (c) { return c.getBoundingClientRect().bottom; })) - el.getBoundingClientRect().top; };   // a panel whole: its label, picture and text
    const steps = Array.from(main.querySelectorAll(':scope > .cs-step'));
    const solo = steps.filter(function (p) { return (p.dataset.present === 'solo' || p.dataset.present === 'end') && p.querySelector('.cs-hero'); });
    const pair = steps.filter(function (p) { return p.dataset.present === 'pair' && p.querySelector('.cs-hero'); });
    const big = steps.filter(function (p) { return p.dataset.present === 'hero' && p.querySelector('.cs-hero'); });
    const beside = steps.filter(function (p) { return (p.dataset.present === 'beside' || p.dataset.present === 'after') && p.querySelector('.cs-hero'); });
    const tall = steps.filter(function (p) { return solo.indexOf(p) < 0 && pair.indexOf(p) < 0 && big.indexOf(p) < 0 && beside.indexOf(p) < 0; });
    // Recordings: one shared height, the largest that leaves every one room for its label above and text below,
    // four columns wide at most.
    const col4 = (inner - 11 * unit / 2) * 8 / 12 + 7 * unit / 2;
    let h = Math.min(col4 / R, H);
    for (; h > unit * 5; h -= unit / 4) {
      set('--pic-h', h);
      if (Math.max.apply(null, tall.map(height).concat(0)) <= H) break;
    }
    // data-present="solo": a slide of its own: one shared size for these, the largest (2:1) that leaves each room
    // for its label and paragraph and the next panel two lines of peek, at the left margin like any other panel.
    for (let fh = Math.min((inner - between - 2 * unit) / R, H); fh > unit * 5; fh -= unit / 4) {
      solo.forEach(function (p) { p.querySelector('.cs-hero').style.height = Math.floor(fh) + 'px'; });
      if (Math.max.apply(null, solo.map(height).concat(0)) <= H) break;
    }
    // data-present="pair": shares the chapter's slide before it, as large (2:1) as the width beside the chapter
    // and the height allow; nothing peeks in after it, the next panel waits for its own slide.
    pair.forEach(function (p) {
      const ch = p.previousElementSibling, cw = ch ? ch.offsetWidth + between : 0;
      for (let fh = Math.min((inner - cw) / R, H); fh > unit * 5; fh -= unit / 4) {
        p.querySelector('.cs-hero').style.height = Math.floor(fh) + 'px';
        if (height(p) <= H) break;
      }
      p.style.marginRight = Math.max(0, inner + unit - cw - p.offsetWidth - between) + 'px';
      // The recording just before that chapter matches it, as far as its own paragraph leaves room.
      const lead = ch && ch.previousElementSibling;
      if (lead && tall.indexOf(lead) >= 0) {
        const ph = p.querySelector('.cs-hero').offsetHeight, f = lead.querySelector('.cs-hero');
        for (let fh = ph; fh > unit * 5; fh -= unit / 4) { f.style.height = Math.floor(fh) + 'px'; if (height(lead) <= H) break; }
      }
    });
    // data-present="hero": a slide of its own sized like the hero: as large (2:1) as the width between the margins
    // and the height (with its label) allow, centred in the width with nothing else in view (the deck stops it there).
    big.forEach(function (p) {
      for (let fh = Math.min(inner / R, H); fh > unit * 5; fh -= unit / 4) {
        p.querySelector('.cs-hero').style.height = Math.floor(fh) + 'px';
        if (height(p) <= H) break;
      }
      p.style.marginLeft = p.style.marginRight = Math.max(0, (inner - p.offsetWidth) / 2) + 'px';   // room on both sides: centred, nothing else in view
    });
    // data-present="beside": its paragraph on the left, the recording as large as the width beside it and the
    // height allow; nothing peeks in after it.
    beside.forEach(function (p) {
      const tw = p.querySelector('.cs-step-text').offsetWidth + between;
      for (let fh = Math.min((inner - tw) / R, H); fh > unit * 5; fh -= unit / 4) {
        p.querySelector('.cs-hero').style.height = Math.floor(fh) + 'px';
        if (height(p) <= H) break;
      }
      p.style.marginRight = Math.max(0, inner + unit + 1 - p.offsetWidth - between) + 'px';
    });
    // The household and account overviews (solo) match the recording sharing a chapter's slide (pair).
    if (pair.length && solo.length) {
      const ph = pair[0].querySelector('.cs-hero').offsetHeight;
      solo.forEach(function (p) { const f = p.querySelector('.cs-hero'); if (f.offsetHeight > ph) f.style.height = ph + 'px'; });
    }
    // The last of a run of solo slides keeps what follows it off screen: the next panel waits for its own slide.
    solo.forEach(function (p) {
      const n = p.nextElementSibling;
      p.style.marginRight = n && solo.indexOf(n) < 0 ? Math.max(0, inner + unit - p.offsetWidth - between) + 'px' : '';
    });
    // Room after the last panel, so it too can come to the left margin (a window's width: its own width can
    // still settle after this runs, and the arrows never stop past it).
    set('--tail', inner);
    main.classList.remove('is-fitting');
  }
  function refit() { const i = at; fit(); jump(i); }

  // ── Moving ──
  function margin() { return parseFloat(getComputedStyle(main).paddingLeft); }
  function leftOf(i) {
    const p = panels[i];
    if (p.dataset.present === 'end') return p.offsetLeft + p.offsetWidth / 2 - main.clientWidth / 2;   // data-present="end": stops centred in the window, the slide before still in view
    return p.offsetLeft - (p.matches('.cs-hero, [data-present="hero"]') ? parseFloat(getComputedStyle(p).marginRight) : 0) - margin();
  }   // the hero stops centred: as far in from the left margin as its right margin is wide
  function nearest() {
    // The front panel: the last one to come within a quarter of its width of the margin.
    let i = 0;
    panels.forEach(function (p, k) { if (leftOf(k) <= main.scrollLeft + p.offsetWidth / 4) i = k; });
    return i;
  }
  function clamp(i) { return Math.max(0, Math.min(panels.length - 1, i)); }
  function jump(i) { main.style.scrollBehavior = 'auto'; main.scrollLeft = leftOf(clamp(i)); main.style.scrollBehavior = ''; mark(); }
  function go(i) {
    glide(leftOf(clamp(i)));
  }
  function glide(left) {
    stopCoast();
    target = left;
    gliding = true;              // quick presses count from where it's heading
    clearTimeout(rest);
    rest = setTimeout(function () { gliding = false; }, 400);
    main.scrollTo({ left: left, behavior: still.matches ? 'auto' : 'smooth' });
  }
  // Where arrows stop: each panel, and inside a panel wider than the window (a pair of
  // pictures) each picture that the panel's own stop cuts off.
  function stops() {
    const list = [];
    panels.forEach(function (p, i) {
      list.push(leftOf(i));
      const room = main.clientWidth - 2 * margin();
      p.querySelectorAll('.cs-media-grid > .cs-media').forEach(function (f, k) {
        if (k && f.offsetLeft + f.offsetWidth - p.offsetLeft > room) list.push(f.offsetLeft - margin());
      });
    });
    return list;
  }
  let target = 0;
  function by(d) {
    const from = gliding ? target : main.scrollLeft, list = stops();
    const next = d > 0 ? list.find(function (x) { return x > from + 2; })
                       : list.reverse().find(function (x) { return x < from - 2; });
    if (next === undefined) return;
    // Into a panel marked data-present-turn, and back out of it to the one before, the deck turns vertically: one
    // slide rises out as the other rises in (or both sink, going back).
    const to = d > 0 ? at + 1 : at - 1, turn = d > 0 ? panels[to] : panels[at];
    if (!still.matches && turn && turn.hasAttribute('data-present-turn') && next === leftOf(to)) return rise(next, d);
    glide(next);
  }
  let rising = false;
  function rise(left, d) {
    if (rising) return;
    rising = true;
    stopCoast();
    const view = function () { return Array.from(main.children).filter(function (p) { const r = p.getBoundingClientRect(); return r.right > 1 && r.left < innerWidth - 1; });   /* a pixel's grace: a panel waiting exactly at the edge isn't in view */ };
    const out = view(), was = out.map(function (p) { return p.getBoundingClientRect().left; });
    target = left;
    main.style.scrollBehavior = 'auto'; main.scrollLeft = left; main.style.scrollBehavior = '';
    mark();
    const into = view().filter(function (p) { return out.indexOf(p) < 0; });
    const shift = main.clientHeight + parseFloat(getComputedStyle(main).columnGap), ease = { duration: 900, easing: 'cubic-bezier(0.65, 0, 0.35, 1)' };
    let last;
    out.forEach(function (p, k) {
      const dx = was[k] - p.getBoundingClientRect().left;   // where it was before the strip moved under it
      last = p.animate([{ transform: 'translate(' + dx + 'px, 0)' }, { transform: 'translate(' + dx + 'px, ' + (-d * shift) + 'px)' }], ease);
    });
    into.forEach(function (p) { last = p.animate([{ transform: 'translateY(' + (d * shift) + 'px)' }, { transform: 'none' }], ease); });
    if (last) last.finished.then(function () { rising = false; }, function () { rising = false; }); else rising = false;
  }
  function mark() {
    const i = nearest();
    if (i === at) return;
    at = i;
    panels.forEach(function (p, k) { p.classList.toggle('is-current', k === i); });   // words peeking in from the next slide stay grey until it's the front one
    if (zoomed < 0) counter.textContent = (i + 1) + ' / ' + panels.length;   // zoomed on a recording, it shows the video count
    const title = panels[i].querySelector('h1, h2, strong');
    live.textContent = (i + 1) + ' of ' + panels.length + (title ? ': ' + title.textContent : '');
    history.replaceState(null, '', '#present-' + (i + 1));
  }
  // A mouse wheel only turns one way: up and down moves the strip.
  function wheel(e) {
    if (!on || e.ctrlKey) return;
    stopCoast();
    gliding = false;
    if (Math.abs(e.deltaY) <= Math.abs(e.deltaX)) return;
    const p = e.target.closest('.cs > *');
    if (p && p.scrollHeight > p.clientHeight + 1) return;     // a panel too tall for the window scrolls itself
    e.preventDefault();
    main.style.scrollBehavior = 'auto';
    main.scrollLeft += e.deltaY * (e.deltaMode === 1 ? 28 : 1);
    main.style.scrollBehavior = '';
  }
  // Dragging, as on the reel: 5px makes it a drag, and it coasts.
  let dragged = false, coasting = 0;
  function stopCoast() { cancelAnimationFrame(coasting); coasting = 0; }
  function grab(e) {
    dragged = false;
    if (!on || zoomed >= 0 || e.pointerType !== 'mouse' || e.button !== 0) return;
    stopCoast();
    if (!e.target.closest('.cs-media')) return;               // text stays selectable
    const x0 = e.clientX;
    let x = x0, t = e.timeStamp, v = 0, pos = main.scrollLeft;
    const move = function (e) {
      if (!dragged && Math.abs(e.clientX - x0) < 5) return;
      if (!dragged) { dragged = true; gliding = false; pos = main.scrollLeft; root.classList.add('is-dragging'); main.style.scrollBehavior = 'auto'; }
      const d = x - e.clientX, dt = e.timeStamp - t;
      pos += d; main.scrollLeft = pos;
      if (dt > 0) v = v * 0.6 + (d / dt) * 0.4;
      x = e.clientX; t = e.timeStamp;
    };
    const up = function (e) {
      removeEventListener('pointermove', move); removeEventListener('pointerup', up); removeEventListener('pointercancel', up);
      root.classList.remove('is-dragging');
      main.style.scrollBehavior = '';
      if (!dragged || e.type !== 'pointerup' || e.timeStamp - t > 80 || still.matches) return;
      let last = performance.now();
      const tick = function (now) {
        const dt = Math.max(0, now - last); last = now;
        pos += v * dt; v *= Math.pow(0.995, dt);
        main.style.scrollBehavior = 'auto'; main.scrollLeft = pos; main.style.scrollBehavior = '';
        coasting = Math.abs(v) > 0.1 ? requestAnimationFrame(tick) : 0;
      };
      coasting = requestAnimationFrame(tick);
    };
    addEventListener('pointermove', move); addEventListener('pointerup', up); addEventListener('pointercancel', up);
  }

  // ── Zoom ──
  function zoom(k) {
    if (zoomed >= 0) { figures[zoomed].classList.remove('is-zoomed'); const b = figures[zoomed].querySelector('.cs-player-zoom'); if (b) b.textContent = 'Enlarge'; }
    zoomed = k;
    root.classList.toggle('is-zooming', k >= 0);
    if (k < 0) { counter.textContent = (nearest() + 1) + ' / ' + panels.length; return; }
    figures[k].classList.add('is-zoomed');
    figures.forEach(function (f, i) { const b = f.querySelector('.cs-player-zoom'); if (b) b.textContent = i === k ? 'Shrink' : 'Enlarge'; });
    // An enlarged recording: the count reads "Video 2 / 9" (the panel count comes back on closing).
    const videos = figures.filter(function (f) { return f.querySelector('video.cs-loop'); });
    if (videos.indexOf(figures[k]) >= 0) counter.textContent = 'Video ' + (videos.indexOf(figures[k]) + 1) + ' / ' + videos.length;
    jump(panels.findIndex(function (p) { return p.contains(figures[k]); }));   // the strip keeps up behind it
  }
  function click(e) {
    if (!on) return;
    if (dragged) { dragged = false; e.preventDefault(); return; }
    if (e.target.closest('.cs-player')) return;   // the player's own buttons, Enlarge included
    if (zoomed >= 0) { if (!(figures[zoomed].querySelector('video.cs-loop') && e.target.closest('.cs-hero'))) zoom(-1); return; }   // a recording keeps its click for play / pause
    const f = e.target.closest('.cs-media');
    if (f && figures.indexOf(f) >= 0 && !f.querySelector('video.cs-loop') && !e.target.closest('a, video[controls]')) zoom(figures.indexOf(f));
  }

  // A recording's Enlarge (loops.js) fills the window with it, or closes it again.
  document.addEventListener('cs-zoom', function (e) {
    if (!on) return;
    const k = figures.indexOf(e.target);
    if (k >= 0) zoom(zoomed === k ? -1 : k);
  });

  // ── Start and end ──
  // The panel being read: the last one whose top is above the middle of the window.
  function inView() {
    let i = 0;
    panels.forEach(function (s, k) { if (s.getBoundingClientRect().top < innerHeight / 2) i = k; });
    return scrollY < 8 ? 0 : i;
  }
  function start(i) {
    if (on || !panels.length || !able.matches) return;
    on = true;
    spot = scrollY;
    root.classList.add('is-presenting');
    link.textContent = 'Exit';
    at = -1;
    fit();
    jump(i);
    // Full screen where the browser allows it, and Esc to the page where it can be had.
    if (root.requestFullscreen) root.requestFullscreen().then(function () {
      if (navigator.keyboard && navigator.keyboard.lock) navigator.keyboard.lock(['Escape']).catch(function () {});
    }).catch(function () {});
  }
  function stop() {
    if (!on) return;
    zoom(-1);
    stopCoast();
    on = false;
    root.classList.remove('is-presenting', 'is-dragging');
    main.querySelectorAll('.cs-step .cs-hero').forEach(function (f) { f.style.height = ''; });
    main.querySelectorAll(':scope > .cs-step, :scope > .cs-group').forEach(function (p) { p.style.marginLeft = ''; p.style.marginRight = ''; });
    panels.forEach(function (p) { p.classList.remove('is-current'); });
    link.textContent = 'Present';
    live.textContent = '';
    history.replaceState(null, '', location.pathname + location.search);
    if (document.fullscreenElement) document.exitFullscreen().catch(function () {});
    scrollTo({ top: spot, behavior: 'instant' });
    link.focus({ preventScroll: true });
  }
  // Leaving full screen (the browser's own Esc) closes the zoom, or ends presenting.
  let wasFull = false;
  document.addEventListener('fullscreenchange', function () {
    if (wasFull && !document.fullscreenElement && on) { if (zoomed >= 0) zoom(-1); else stop(); }
    wasFull = !!document.fullscreenElement;
  });
  addEventListener('resize', function () { if (on) refit(); });
  able.addEventListener('change', function () { if (!able.matches) stop(); });
  if (document.fonts) document.fonts.ready.then(function () { if (on) refit(); });

  addEventListener('keydown', function (e) {
    // Cmd+Option+Shift+P (Ctrl+Alt+Shift+P off a Mac) starts and ends presenting: a quiet shortcut,
    // with no link on the page. e.code, since Option changes the letter e.key reports.
    if (e.code === 'KeyP' && e.shiftKey && e.altKey && (e.metaKey || e.ctrlKey)) {
      if (!able.matches || !panels.length) return;
      e.preventDefault(); if (on) stop(); else start(inView()); return;
    }
    if (e.metaKey || e.ctrlKey || e.altKey || /^(INPUT|TEXTAREA|SELECT)$/.test(e.target.tagName)) return;
    const k = e.key;
    if (!on) return;
    if (k === 'Escape') { e.preventDefault(); if (zoomed >= 0) zoom(-1); else stop(); return; }
    if ((k === 'Enter' || k === ' ') && e.target.closest && e.target.closest('a, button')) return;   // a focused link or button (a recording's player)
    if (k === 'Enter') {
      const f = panels[nearest()].matches('.cs-media') ? panels[nearest()] : panels[nearest()].querySelector('.cs-media');
      if (zoomed >= 0) zoom(-1); else if (figures.indexOf(f) >= 0) zoom(figures.indexOf(f));
      e.preventDefault();
      return;
    }
    const d = k === 'ArrowRight' || k === 'ArrowDown' || k === 'PageDown' || (k === ' ' && !e.shiftKey) ? 1
            : k === 'ArrowLeft' || k === 'ArrowUp' || k === 'PageUp' || k === ' ' ? -1 : 0;
    if (zoomed >= 0) {   // zoomed: the arrows step through the same kind (recordings among recordings, pictures among pictures); Esc leaves
      if (d) {
        e.preventDefault();
        const kind = function (f) { return !!f.querySelector('video.cs-loop'); }, same = figures.filter(function (f) { return kind(f) === kind(figures[zoomed]); });
        const j = same.indexOf(figures[zoomed]) + d;
        if (j >= 0 && j < same.length) zoom(figures.indexOf(same[j]));
      }
      return;
    }
    if (d) by(d);
    else if (k === 'Home') go(0);
    else if (k === 'End') go(panels.length - 1);
    else return;
    e.preventDefault();
  });

  init();
  document.addEventListener('cs-revealed', init);
})();
