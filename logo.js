// Logo colour on pointer and scroll.
//
// logo-intro.js gives each spoke a hue (data-hue) from this load's random palette and
// defines window.logoColor(hue), the shared colour function (no browns, no darks).
// Here the whole palette turns around the colour wheel as the visitor moves: the
// spokes keep their spacing, so the mark stays legible on both backgrounds.
//
// Desktop: pointer position across the window plus scroll progress.
// Phones (≤600px): scroll progress only.
// Updates once per frame, and only when something moved.
// Runs once for each logo on the page (the homepage has one at the top and one at the bottom).
document.querySelectorAll('.logo-sidebar svg').forEach(function (svg) {
  const spokes = svg ? Array.from(svg.querySelectorAll('.spoke')) : [];
  if (!spokes.length) return;

  // ── Lean towards the pointer (on by default; data-logo-lean="off" on <html> disables) ──
  // Each spoke tilts a few degrees towards the cursor, around the mark's centre, and
  // eases back to rest when the pointer leaves. Tilts never take a spoke below the
  // baseline. A pointer below the mark is mirrored into the top half (otherwise the
  // diagonals would sag towards the bars and pinch the fan), and the lean fades with
  // distance: full near the mark, faint across the rest of the page. The tilt lives on each spoke's inner .lean layer, so it composes with
  // the moves (which animate the outer .spoke) instead of fighting them.
  const root = document.documentElement;
  const canLean = root.dataset.logoLean !== 'off'
    && matchMedia('(hover: hover)').matches
    && !matchMedia('(prefers-reduced-motion: reduce)').matches;
  if (canLean) {
    const MAX_TILT = 12;      // degrees
    const PULL = 0.15;        // share of the angular difference a spoke follows
    const EASE = 0.15;        // per-frame easing towards the target
    const NEAR = 120;         // px from the mark's centre: full strength within this
    const FAR = 700;          // px: faintest from here on
    const FAINT = 0.1;        // strength at FAR and beyond
    const leans = spokes.map(function (s) { return { el: s.querySelector('.lean'), angle: Number(s.dataset.angle), now: 0, target: 0 }; });
    let raf = null;
    const step = function () {
      let moving = false;
      leans.forEach(function (l) {
        l.now += (l.target - l.now) * EASE;
        if (Math.abs(l.target - l.now) > 0.05) moving = true; else l.now = l.target;
        if (l.el) l.el.style.transform = 'rotate(' + (-l.now).toFixed(2) + 'deg)';   // CSS rotate is clockwise
      });
      raf = moving ? requestAnimationFrame(step) : null;
    };
    const kick = function () { if (!raf) raf = requestAnimationFrame(step); };
    document.addEventListener('pointermove', function (e) {
      const box = svg.getBoundingClientRect();
      const cx = box.left + box.width * 0.5, cy = box.top + box.height * 0.95;   // the mark's centre (20, 19)
      // Direction counter-clockwise from right, mirrored into the top half (0–180°).
      const pointer = Math.abs(Math.atan2(cy - e.clientY, e.clientX - cx) * 180 / Math.PI);
      const dist = Math.hypot(e.clientX - cx, e.clientY - cy);
      const strength = Math.max(FAINT, Math.min(1, 1 - (1 - FAINT) * (dist - NEAR) / (FAR - NEAR)));
      const out = 'walking' in svg.dataset;   // the spokes are out following the pointer: no lean
      leans.forEach(function (l) {
        if (out) { l.target = 0; return; }
        const diff = pointer - l.angle;   // both in 0–180°, so no wrap-around
        let tilt = Math.max(-MAX_TILT, Math.min(MAX_TILT, diff * PULL)) * strength;
        tilt = Math.max(-l.angle, Math.min(180 - l.angle, tilt));   // stay in the top half
        l.target = tilt;
      });
      kick();
    }, { passive: true });
    document.addEventListener('pointerout', function (e) {
      if (e.relatedTarget) return;   // still inside the page
      leans.forEach(function (l) { l.target = 0; });
      kick();
    });
  }

  const mode = svg.dataset.colorMode || 'signature';
  if (mode !== 'multi') return;   // other modes: colour changes only as part of a move

  const color = window.logoColor || function (h) { return 'oklch(0.72 0.19 ' + h.toFixed(1) + ')'; };
  const rects = spokes.map(function (s) { return s.querySelector('rect'); });
  const hues = spokes.map(function (s, i) {
    const h = parseFloat(s.dataset.hue);
    return isNaN(h) ? (i * 360) / spokes.length : h;   // fallback if the intro didn't run
  });

  const isPhone = function () { return window.innerWidth <= 600; };
  let pointerX = 0;     // 0–1 across the window
  let queued = false;

  function scrollProgress() {
    const max = document.documentElement.scrollHeight - window.innerHeight;
    return max > 0 ? window.scrollY / max : 0;
  }

  function paint() {
    queued = false;
    const turn = (isPhone() ? 0 : pointerX) + scrollProgress();   // 1 = one full lap of the wheel
    const shift = turn * 360;
    rects.forEach(function (rect, i) {
      rect.setAttribute('fill', color(hues[i] + shift));
    });
  }

  function queue() {
    if (!queued) { queued = true; requestAnimationFrame(paint); }
  }

  document.addEventListener('pointermove', function (e) {
    if (isPhone()) return;
    pointerX = e.clientX / window.innerWidth;
    queue();
  }, { passive: true });
  window.addEventListener('scroll', queue, { passive: true });
});
