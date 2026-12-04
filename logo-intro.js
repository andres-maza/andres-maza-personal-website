// Logo intro: the mark is half a spinner, five spokes around one centre point.
//
// Colours: every page load picks five new, clearly different hues: random positions
// on the colour wheel, at least MIN_GAP degrees apart from each other, in random order
// (so they never form a gradient). Colours are set in OKLCH at one lightness and
// chroma, so every spoke reads equally bright.
//
// Motion (moves live in logo-moves.js, which loads first):
// - Page load: the spokes tick into place one by one (logoMoves.intros.tick). The head
//   of each page hides them before first paint (class "logo-intro"), with a safety
//   timeout; skipped for reduced motion.
// - Loops: every now and then, as the visitor moves the pointer or scrolls, one move
//   plays, picked at random by weight, never the same one twice in a row. Triggered
//   by accumulated movement (a random threshold each time), at least MIN_GAP_MS apart,
//   never during the intro.
// Moves keep to the mark's top half and show only whole logo lines.
//
// Reduced motion: colours are still randomised; nothing moves.
// logo.js still recolours the spokes on pointer and scroll afterwards.
(function () {
  const root = document.documentElement;
  // Every logo on the page (the homepage has one at the top and one at the bottom).
  const logos = Array.from(document.querySelectorAll('.logo-sidebar svg'));
  const spokes = Array.from(document.querySelectorAll('.logo-sidebar svg .spoke'));
  if (!spokes.length) return;

  // ── Random palette ────────────────────────────────────────────────
  // Colour for a hue: one chroma, one lightness, except a smooth lift through
  // orange → yellow → lime (centred on 95°). At a single lightness those hues turn
  // mustard, ochre and olive (browns); lifted, they read as amber, gold and lime.
  // Never darker than L 0.72, so no near-black spokes. Shared with logo.js.
  const L = 0.72;              // base OKLCH lightness: bright on black, still visible on cream
  const C = 0.19;              // chroma: vivid but not neon
  const LIFT = 0.13;           // extra lightness at the centre of the yellow band
  const lightness = function (h) {
    const d = Math.min(Math.abs(h - 95), 360 - Math.abs(h - 95));
    const bump = Math.pow(Math.cos((Math.min(d, 60) / 60) * Math.PI / 2), 2);
    return L + LIFT * bump;
  };
  window.logoColor = function (h) {
    h = ((h % 360) + 360) % 360;
    return 'oklch(' + lightness(h).toFixed(3) + ' ' + C + ' ' + h.toFixed(1) + ')';
  };
  const MIN_GAP = 45;          // no two spokes closer than this on the colour wheel
  const oklch = window.logoColor;

  // Left to right: 180° (left bar) … 0° (right bar). Each logo gets the same palette.
  const byAngle = function (a, b) { return b.dataset.angle - a.dataset.angle; };
  const leftToRight = Array.from(logos[0].querySelectorAll('.spoke')).sort(byAngle);
  const gap = function (a, b) { const d = Math.abs(a - b) % 360; return Math.min(d, 360 - d); };
  let hues = [];
  for (let tries = 0; tries < 500 && hues.length < leftToRight.length; tries++) {
    const h = Math.random() * 360;
    if (hues.every(function (x) { return gap(x, h) >= MIN_GAP; })) hues.push(h);
  }
  if (hues.length < leftToRight.length) {   // fallback: evenly spaced from a random start
    const start = Math.random() * 360;
    hues = leftToRight.map(function (_, i) { return start + (i * 360) / leftToRight.length; });
  }
  // Colour mode (data-logo-color on <html>; the site default is "signature"):
  //   signature – the signature blue (--logo) at rest; the colour pass runs a random
  //               colour through the spokes and they settle back to blue
  //   multi  – five different colours, always (the palette above)
  //   moment – the text colour at rest; the palette appears while the logo moves
  //   single – one random colour per visit for all five spokes; the colour pass loop
  //            switches it to a new colour (no pointer/scroll colour shifting)
  //   mono   – the text colour, always
  //   monoWave  – the text colour at rest; the colour pass runs a random colour through
  //               the spokes, left to right, and they settle back to the text colour
  //   monoStart – starts in the text colour; the first colour pass sweeps in a colour,
  //               and later passes switch it, as in "single"
  const MODE = root.dataset.logoColor || 'signature';
  logos.forEach(function (el) { el.dataset.colorMode = MODE; });
  if (MODE === 'single' || MODE === 'monoWave' || MODE === 'monoStart' || MODE === 'signature') hues = hues.map(function () { return hues[0]; });
  logos.forEach(function (el) { Array.from(el.querySelectorAll('.spoke')).sort(byAngle).forEach(function (spoke, i) {
    const hue = hues[i];
    const rect = spoke.querySelector('rect');
    spoke.dataset.hue = hue;
    rect.setAttribute('fill', oklch(hue));               // the palette colour (used by moves)
    if (MODE === 'moment' || MODE === 'mono' || MODE === 'monoWave' || MODE === 'monoStart') rect.style.fill = 'var(--fg)';   // what shows at rest
    if (MODE === 'signature') rect.style.fill = 'var(--logo)';
  }); });

  // The logo moves act on (see logoMoves.use).
  let current = null;
  const use = function (el) { current = el; if (window.logoMoves) window.logoMoves.use(el); };

  // Which logos are on screen: loops only play on one you can see.
  const visible = new Set();
  if ('IntersectionObserver' in window) {
    const io = new IntersectionObserver(function (entries) {
      entries.forEach(function (e) { if (e.isIntersecting) visible.add(e.target); else visible.delete(e.target); });
    });
    logos.forEach(function (el) { io.observe(el); });
  } else logos.forEach(function (el) { visible.add(el); });

  // In "moment" mode, colour blooms in while a move plays and fades back as it lands.
  const fg = function () { return getComputedStyle(root).getPropertyValue('--fg').trim(); };
  const withMomentColour = function (start, arriveInColour) {
    const before = new Set(document.getAnimations());
    const run = start();
    if (MODE !== 'moment') return run;
    const mine = document.getAnimations().filter(function (a) { return !before.has(a); });
    const end = Math.max.apply(null, mine.map(function (a) { return a.effect.getComputedTiming().endTime; }).concat([600]));
    (current || logos[0]).querySelectorAll('.spoke').forEach(function (spoke) {
      const c = oklch(Number(spoke.dataset.hue));
      const frames = arriveInColour
        ? [{ fill: c }, { fill: c, offset: 0.7 }, { fill: fg() }]
        : [{ fill: fg() }, { fill: c, offset: 0.15 }, { fill: c, offset: 0.8 }, { fill: fg() }];
      spoke.querySelector('rect').animate(frames, { duration: end, easing: 'ease-in-out' });
    });
    return run;
  };

  // ── Occasional loops on pointer / scroll ─────────────────────────
  const reduced = matchMedia('(prefers-reduced-motion: reduce)').matches;
  if (spokes[0].animate && !reduced) {
    // How often each move comes up, relative to the others.
    const POOL = [
      ['wave', 3], ['breathe', 3], ['colourPass', 3],   // small, everyday
      ['fullTurn', 2], ['foldBack', 2],                 // bigger moments
    ].filter(function (m) {
      if (m[0] === 'colourPass' && (MODE === 'moment' || MODE === 'mono')) return false;   // needs colour at rest
      return window.logoMoves && window.logoMoves.moves[m[0]];
    });
    let lastMove = null;
    const pickMove = function () {
      const options = POOL.filter(function (m) { return m[0] !== lastMove; });
      let r = Math.random() * options.reduce(function (sum, m) { return sum + m[1]; }, 0);
      for (const m of options) { r -= m[1]; if (r < 0) return (lastMove = m[0]); }
      return (lastMove = options[options.length - 1][0]);
    };
    const MIN_GAP_MS = 3000;                                  // never more often than this
    const nextThreshold = function () { return innerHeight * (1 + Math.random() * 1.5); };   // 1–2.5 screens of movement
    let travelled = 0;
    let threshold = nextThreshold();
    let lastLoop = performance.now() - MIN_GAP_MS + 1000;     // first loop allowed 1s after load
    let spinning = false;
    let spinningDone = Promise.resolve();
    let lastX = null, lastY = null, lastScroll = scrollY;

    const play = function (name, el) {
      if (spinning || !POOL.length) return;
      el = el || logos.filter(function (l) { return visible.has(l); })[0];
      if (!el) return;                                          // no logo on screen: save it for later
      use(el);
      spinning = true;
      travelled = 0;
      threshold = nextThreshold();
      const move = (typeof name === 'string' && window.logoMoves.moves[name]) || window.logoMoves.moves[pickMove()];
      const run = withMomentColour(move, false);
      spinningDone = run.then(function () { spinning = false; lastLoop = performance.now(); }, function () { spinning = false; });
    };
    const maybeLoop = function (distance) {
      if (spinning) return;
      travelled += distance;
      if (travelled < threshold || performance.now() - lastLoop < MIN_GAP_MS) return;
      play(null);
    };

    // Hover the logo and the spokes come out to follow the pointer (on by default;
    // data-logo-hover="off" on <html> disables; never on touch screens). A short rest
    // after they get home, so chasing them back onto the logo doesn't call them out again.
    if (root.dataset.logoHover !== 'off' && matchMedia('(hover: hover)').matches) {
      let restUntil = 0;
      logos.forEach(function (el) {
        const comeOut = function () {
          if (performance.now() < restUntil) return;
          // A loop already playing: come out as soon as it ends, if the pointer is still here.
          if (spinning) { spinningDone.then(function () { if (el.matches(':hover')) comeOut(); }); return; }
          play('follow', el);
          spinningDone.then(function () { restUntil = performance.now() + 1000; });
        };
        el.addEventListener('pointerenter', comeOut);
      });
    }

    // Logos further down the page (.logo-end) tick in when they come fully into view, so
    // someone who scrolls to the end still sees the mark arrive. Hidden until then.
    logos.filter(function (el) { return el.closest('.logo-end'); }).forEach(function (el) {
      if (!root.classList.contains('logo-intro') || !('IntersectionObserver' in window)) return;
      const aside = el.closest('.logo-sidebar');
      aside.classList.add('logo-await');
      const io = new IntersectionObserver(function (entries) {
        if (!entries.some(function (e) { return e.isIntersecting; })) return;
        io.disconnect();
        const start = function () {
          if (spinning) { spinningDone.then(start); return; }   // let a move on another logo finish
          use(el);
          spinning = true;
          const run = window.logoMoves.intros.tick();           // holds each spoke hidden until its turn
          aside.classList.remove('logo-await');
          spinningDone = run.then(function () { spinning = false; lastLoop = performance.now(); });
        };
        setTimeout(start, 250);                                 // a beat after it lands on screen
      }, { threshold: 1 });
      io.observe(el);
    });

    addEventListener('pointermove', function (e) {
      if (lastX !== null) maybeLoop(Math.hypot(e.clientX - lastX, e.clientY - lastY));
      lastX = e.clientX; lastY = e.clientY;
    }, { passive: true });
    addEventListener('scroll', function () {
      maybeLoop(Math.abs(scrollY - lastScroll));
      lastScroll = scrollY;
    }, { passive: true });
  }

  window.logoPlay = function (move, arriveInColour) { use(first || logos[0]); return withMomentColour(move, arriveInColour); };

  // ── Page-load intro (the first logo that isn't waiting further down the page) ──
  const first = logos.filter(function (el) { return !el.closest('.logo-end'); })[0];
  if (root.classList.contains('logo-intro')) {
    if (first && spokes[0].animate && window.logoMoves) { use(first); window.logoMoves.intros.tick(); }
    // The class hid the spokes before first paint; the animation now holds that
    // starting state (fill: backwards), so the class can go.
    root.classList.remove('logo-intro');
  }

})();
