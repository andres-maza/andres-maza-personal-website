// Logo moves: short animations of the five spokes, used for the occasional loops
// (and, optionally, page-load intro variants). Every move keeps the spokes in the
// mark's top half and shows only whole logo lines.
//
// Spokes are <g class="spoke" data-angle="…"> rotating around the mark's centre
// (20, 19 in the 40×20 viewBox). data-angle is the spoke's direction in degrees,
// counter-clockwise from pointing right: 180 left bar … 0 right bar.
// CSS rotate() is clockwise-positive, so rotate(θ) shows a spoke at (angle − θ).
//
// Each move returns a Promise that resolves when it has finished. Which moves play on
// the site, and how often, is set in logo-intro.js (closeToCentre, mirrorFlip, wholeSpin
// and the fromLeft/fromRight/fromCentre intros are kept for the local preview only; the
// site's page-load intro is intros.tick).
window.logoMoves = (function () {
  // A page can have more than one logo (the homepage has one at the top and one at the
  // bottom). Moves act on the current one: logoMoves.use(svg) picks it; the first by default.
  let current = null;
  const svg = function () { return current || document.querySelector('.logo-sidebar svg'); };
  const spokes = function () {
    // Left to right.
    return Array.from(svg().querySelectorAll('.spoke'))
      .sort(function (a, b) { return b.dataset.angle - a.dataset.angle; });
  };
  const angle = function (s) { return Number(s.dataset.angle); };
  const rot = function (d) { return 'rotate(' + d + 'deg)'; };
  const done = function (anims) { return Promise.all(anims.map(function (a) { return a.finished; })).catch(function () {}); };

  const EASE_OUT = 'cubic-bezier(0.25, 0.8, 0.25, 1)';
  const EASE_IN = 'cubic-bezier(0.5, 0, 0.75, 0)';
  const EASE_IN_OUT = 'cubic-bezier(0.65, 0, 0.35, 1)';

  const moves = {
    // Each spoke turns 360° clockwise: out over the top to the right bar, round the
    // bottom hidden, back in from the left bar as on page load.
    fullTurn: function () {
      return done(spokes().reverse().map(function (s, i) {
        const a = angle(s);
        return s.animate([
          { transform: rot(0), opacity: 1, easing: EASE_IN },
          { transform: rot(a), opacity: 1, offset: 0.4 },
          { transform: rot(a), opacity: 0, offset: 0.401 },
          { transform: rot(a + 180), opacity: 0, offset: 0.5 },
          { transform: rot(a + 180), opacity: 1, offset: 0.501, easing: EASE_OUT },
          { transform: rot(360), opacity: 1 },
        ], { duration: 1600, delay: i * 50 });
      }));
    },

    // A ripple left to right: each spoke nudges towards the vertical and back.
    wave: function () {
      return done(spokes().map(function (s, i) {
        const a = angle(s);
        const nudge = a > 90 ? 16 : a < 90 ? -16 : 10;   // always upwards, never below the baseline
        return s.animate(
          [{ transform: rot(0) }, { transform: rot(nudge), offset: 0.4 }, { transform: rot(0) }],
          { duration: 560, delay: i * 80, easing: EASE_IN_OUT }
        );
      }));
    },

    // All spokes swing to the vertical, closing like a fan, then open again.
    closeToCentre: function () {
      return done(spokes().map(function (s) {
        const a = angle(s);
        return s.animate([
          { transform: rot(0), easing: EASE_IN_OUT },
          { transform: rot(a - 90), offset: 0.42 },
          { transform: rot(a - 90), offset: 0.52, easing: EASE_OUT },
          { transform: rot(0) },
        ], { duration: 1100 });
      }));
    },

    // Every spoke swings to its mirror angle over the top, crossing at the vertical, and back.
    mirrorFlip: function () {
      return done(spokes().map(function (s, i) {
        const a = angle(s);
        const to = 2 * a - 180;   // from a to 180 − a
        return s.animate([
          { transform: rot(0), easing: EASE_IN_OUT },
          { transform: rot(to), offset: 0.45 },
          { transform: rot(to), offset: 0.55, easing: EASE_IN_OUT },
          { transform: rot(0) },
        ], { duration: 1400, delay: i * 30 });
      }));
    },

    // Spokes get shorter towards the centre and grow back, staggered like an equaliser.
    // Each line scales along its own length only, anchored at the end nearest the
    // centre, so it keeps its thickness.
    breathe: function () {
      return done(spokes().map(function (s, i) {
        const a = angle(s);
        const rect = s.querySelector('rect');
        // Vertical: length runs along y, anchored near its foot (the centre is at y 19 of 0–20).
        // Bars and diagonals: length runs along the rect's own x; the centre end is
        // the right end for the left bar and both diagonals, the left end for the right bar.
        const axis = a === 90 ? 'scaleY' : 'scaleX';
        rect.style.transformBox = 'fill-box';
        rect.style.transformOrigin = a === 90 ? '50% 95%' : a === 0 ? '0% 50%' : '100% 50%';
        return rect.animate(
          [{ transform: axis + '(1)' }, { transform: axis + '(0.35)', offset: 0.45 }, { transform: axis + '(1)' }],
          { duration: 700, delay: i * 70, easing: EASE_IN_OUT }
        );
      }));
    },

    // Nothing moves: the colours chase once along the fan and land back where they were.
    // Hues travel around the colour wheel (via window.logoColor) rather than blending
    // straight across, which would pass through greys and browns.
    colourPass: function () {
      const el = svg();
      const mode = el && el.dataset.colorMode;
      if (mode === 'single' || mode === 'monoStart') return colourSwitch();
      if (mode === 'monoWave' || mode === 'signature') return colourWave();
      const rects = spokes().map(function (s) { return s.querySelector('rect'); });
      const color = window.logoColor || function (h) { return 'oklch(0.72 0.19 ' + h + ')'; };
      const hue = function (fill) { const m = /oklch\(\s*[\d.]+\s+[\d.]+\s+([\d.]+)/.exec(fill || ''); return m ? parseFloat(m[1]) : null; };
      const hues = rects.map(function (r) { return hue(r.getAttribute('fill')); });
      if (hues.some(function (h) { return h === null; })) return Promise.resolve();
      const n = rects.length;
      const STEPS = 8;   // sub-steps per hop, so the colour sweeps rather than jumps
      return done(rects.map(function (r, i) {
        const frames = [];
        for (let k = 0; k < n; k++) {
          const from = hues[(i - k + n * 2) % n];
          const to = hues[(i - k - 1 + n * 2) % n];
          const d = ((to - from + 540) % 360) - 180;   // shortest way round the wheel
          for (let j = 0; j < STEPS; j++) frames.push({ fill: color(from + (d * j) / STEPS) });
        }
        frames.push({ fill: color(hues[i]) });
        return r.animate(frames, { duration: 1600, easing: 'linear' });
      }));
    },

    // The whole mark turns once as a rigid shape.
    wholeSpin: function () {
      const el = svg();
      el.style.transformOrigin = '50% 95%';
      return done([el.animate(
        [{ transform: rot(0) }, { transform: rot(Math.random() < 0.5 ? 360 : -360) }],
        { duration: 900, easing: EASE_IN_OUT }
      )]);
    },

    // The spokes stand up like little people, line up along the baseline and walk to
    // the right. They stop and lean in, peering at something; then they get a fright,
    // jump in place and scramble back into their places.
    walk: function () {
      const el = svg();
      const list = spokes();                         // left to right
      // How far each spoke's near end sits from the centre (20, 19): standing upright, it
      // is lifted by that much, so each is moved down to put its "feet" on the baseline.
      const footGap = { 180: 3, 135: 3.7, 90: -1, 45: 3.7, 0: 3 };
      // The diagonals' lines pass ~2.4 units to the side of the centre, so upright they
      // stand off-axis; shift them back so the row is evenly spaced.
      const sideFix = { 180: 0, 135: 2.4, 90: 0, 45: -2.4, 0: 0 };
      const SLOT = 8;                                 // spacing in the row (viewBox units)
      const STEPS = 6, STRIDE = 2.5, SWAY = 9;        // walking: steps, distance per step, waddle
      const UP = 280, STEP_MS = 150;                  // stand up; each step
      const LOOK = 950;                               // stop and peer (lean in, lean further, hold)
      const FLINCH = 110;                             // the fright
      const DASH = 440, BOLT = 90;                    // each hop home, and the gap between them
      const DUR = UP + STEPS * STEP_MS + LOOK + FLINCH + (list.length - 1) * BOLT + DASH;
      let at = 0;
      const t = function (ms) { return ms / DUR; };
      const pose = function (dx, dy, deg) { return 'translate(' + dx + 'px, ' + dy + 'px) rotate(' + deg + 'deg)'; };
      el.style.overflow = 'visible';                  // the walk goes past the mark's box
      const runs = list.map(function (s, i) {
        const a = angle(s);
        const upright = a - 90;                       // rotate(θ) shows the spoke at (a − θ)
        const dx0 = (i - 2) * SLOT + sideFix[a];      // place in the row
        const dy0 = 1 + footGap[a];                   // feet on the baseline (y 20)
        const frames = [
          { transform: pose(0, 0, 0), easing: 'cubic-bezier(0.25, 0.8, 0.25, 1)' },
          { transform: pose(dx0, dy0, upright), offset: t(UP) },
        ];
        // Walk: each step lifts a little and sways, then lands upright.
        for (let k = 1; k <= STEPS; k++) {
          const sway = (k % 2 ? 1 : -1) * SWAY;
          frames.push({ transform: pose(dx0 + STRIDE * (k - 0.5), dy0 - 0.8, upright + sway), offset: t(UP + STEP_MS * (k - 0.5)), easing: 'ease-in-out' });
          frames.push({ transform: pose(dx0 + STRIDE * k, dy0, upright), offset: t(UP + STEP_MS * k), easing: 'ease-out' });
        }
        const x = dx0 + STRIDE * STEPS;
        const lookStart = UP + STEPS * STEP_MS;
        // Look: lean forward (top towards the right), hold, lean a little further, hold.
        frames.push({ transform: pose(x, dy0, upright + 8), offset: t(lookStart + LOOK * 0.17), easing: 'linear' });
        frames.push({ transform: pose(x, dy0, upright + 8), offset: t(lookStart + LOOK * 0.38), easing: 'ease-in-out' });
        frames.push({ transform: pose(x, dy0, upright + 13), offset: t(lookStart + LOOK * 0.52), easing: 'linear' });   // then a long, still stare
        frames.push({ transform: pose(x, dy0, upright + 13), offset: t(lookStart + LOOK), easing: 'cubic-bezier(0.1, 0.9, 0.2, 1)' });
        // Fright: a sharp jump straight up, flinching back (top towards the left).
        frames.push({ transform: pose(x + 0.5, dy0 - 5, upright - 10), offset: t(lookStart + LOOK + FLINCH), easing: 'cubic-bezier(0.4, 0, 0.6, 1)' });
        // Scramble home one by one, left to right (the order they read in), BOLT ms apart.
        // Each waits in its startled pose, then hops home in a smooth ease-in-out arc.
        const leave = lookStart + LOOK + FLINCH + i * BOLT;
        const EASE_HOP = 'cubic-bezier(0.45, 0, 0.55, 1)';
        frames.push({ transform: pose(x + 0.5, dy0 - 5, upright - 10), offset: t(leave), easing: EASE_HOP });
        frames.push({ transform: pose(x * 0.45, dy0 - 11, upright * 0.4), offset: t(leave + DASH * 0.5), easing: EASE_HOP });
        frames.push({ transform: pose(0, 0, 0), offset: t(leave + DASH) });
        frames.push({ transform: pose(0, 0, 0) });                                   // home until the last one lands
        return s.animate(frames, { duration: DUR, delay: 0, easing: 'linear' });
      });
      return done(runs).then(function () { el.style.overflow = ''; });
    },

    // Hover: the spokes stand up and follow the pointer along the baseline, like
    // ducklings: the one nearest the pointer sets off first and the rest catch up, so the
    // line stretches and bunches. They keep a polite distance and stop when it stops. If
    // the pointer comes at them, they jump and scurry home, the closest first. Left alone
    // for a few seconds (or if the pointer leaves the page) they wander home calmly.
    // Driven frame by frame (it reacts to the pointer), so it sets style.transform rather
    // than using the Web Animations API. They walk within --logo-stage (from the mark's
    // left edge), and never past the closest [data-logo-stage] or the
    // .logo-sidebar; if it leaves no room to walk, the scripted walk plays instead.
    follow: function () {
      const el = svg();
      if (!el) return Promise.resolve();
      const stage = el.closest('[data-logo-stage]') || el.closest('.logo-sidebar') || el.parentElement;
      const probe = document.createElement('div');    // resolve --logo-stage to px
      probe.style.cssText = 'position:absolute;visibility:hidden;width:var(--logo-stage, 192px)';
      document.body.appendChild(probe);
      const STAGE_PX = probe.getBoundingClientRect().width;
      probe.remove();
      // Room to walk, in px, to the right of the mark (or, mirrored, to its left).
      const room = function (box, dir) {
        const st = stage.getBoundingClientRect();
        return dir > 0 ? Math.min(st.right, box.left + STAGE_PX) - box.right
                       : box.left - Math.max(st.left, box.right - STAGE_PX);
      };
      const box0 = el.getBoundingClientRect();
      // Walk right if there's room, else left (a logo at the page's right edge): the
      // scene is worked out walking right and mirrored on the way out (M = −1).
      const M = room(box0, 1) / (box0.height / 20) >= 40 ? 1 : -1;
      if (room(box0, M) / (box0.height / 20) < 40) return moves.walk();

      const footGap = { 180: 3, 135: 3.7, 90: -1, 45: 3.7, 0: 3 };   // as in walk
      const sideFix = { 180: 0, 135: 2.4, 90: 0, 45: -2.4, 0: 0 };
      const SLOT = 8;
      const UP = 280, LAND = 340;            // stand up; hop back into the mark (ms)
      const WALK = 45, RUN = 150;            // speeds, viewBox units per second
      const STRIDE = 3.5, SWAY = 9;          // a step every STRIDE units; waddle (deg)
      const KEEP = 26;                       // how far behind the pointer they stop
      const SCARE = 17;                      // pointer this close, and coming closer: fright
      // Aim: each figure tilts on its feet so its line points at the pointer, exaggerated
      // (GAIN), so with the pointer below the row they lean in from both sides: \\|//.
      // Capped at AIM; fades out as the pointer comes level with them (where "towards"
      // would flip from bottom to top) and as it gets far away.
      const AIM = 30, GAIN = 1.5, LEVEL = 12;        // max degrees; exaggeration; fade-out band (units)
      const AIM_NEAR = 60, AIM_FAR = 250;            // full within NEAR units, faint by FAR
      const FLINCH = 150, REACT = 55;        // the jump, then each bolts this much after the last
      const BORED = 3000, BORED_HOME = 1400; // nothing happening: go home (sooner if never left)

      const list = M > 0 ? spokes() : spokes().reverse();   // front to back, in walking order
      const n = list.length;
      const figs = list.map(function (s, i) {
        const a = M > 0 ? angle(s) : 180 - angle(s);         // its angle in the mirrored scene
        return { s: s, upright: a - 90, dx0: (i - 2) * SLOT + sideFix[a], dy0: 1 + footGap[a],
                 sx: -sideFix[a], g: footGap[a], x: 0, v: 0, phase: 0, aim: 0, moving: false, go: 0, land: 0, done: false };
      });
      const clamp = function (v, lo, hi) { return Math.max(lo, Math.min(hi, v)); };
      const easeOut = function (u) { return 1 - Math.pow(1 - u, 3); };
      const easeInOut = function (u) { return u < 0.5 ? 4 * u * u * u : 1 - Math.pow(-2 * u + 2, 3) / 2; };
      const pose = function (f, dx, dy, deg) {
        f.s.style.transform = 'translate(' + (M * dx).toFixed(2) + 'px, ' + dy.toFixed(2) + 'px) rotate(' + (M * deg).toFixed(2) + 'deg)';
      };

      let ptr = null, moved = 0, left = false;
      const onMove = function (e) { ptr = { x: e.clientX, y: e.clientY }; moved = performance.now(); };
      const onOut = function (e) { if (!e.relatedTarget) left = true; };
      document.addEventListener('pointermove', onMove, { passive: true });
      document.addEventListener('pointerout', onOut);
      el.style.overflow = 'visible';
      el.dataset.walking = '';               // logo.js holds the lean while they're out

      const start = performance.now();
      let last = start, phase = 'up', target = 0, armed = false, prevD = Infinity, active = start, fled = 0, everLeft = false;

      return new Promise(function (resolve) {
        const frame = function (now) {
          const dt = Math.min(0.05, (now - last) / 1000);
          last = now;
          const box = el.getBoundingClientRect();
          const k = box.height / 20;                                   // px per viewBox unit
          const maxX = Math.max(0, room(box, M) / k);
          const px = ptr && (ptr.x - box.left) / k;
          const p = ptr && { x: M > 0 ? px : 40 - px, y: (ptr.y - box.top) / k };   // mirrored when walking left
          const fx = function (f) { return 20 + f.dx0 + f.x; };        // a figure's x, unit coords
          const dist = function (f) { return p ? Math.hypot(p.x - fx(f), p.y - 12) : Infinity; };

          // ── Stand up ──
          if (phase === 'up') {
            const e = easeOut(Math.min(1, (now - start) / UP));
            figs.forEach(function (f) { pose(f, f.dx0 * e, f.dy0 * e, f.upright * e); });
            if (e >= 1) phase = 'follow';
            requestAnimationFrame(frame);
            return;
          }

          // ── Decide where the group is heading ──
          const dMin = Math.min.apply(null, figs.map(dist));
          if (phase === 'follow') {
            if (p) {
              const toRight = p.x - KEEP - (20 + figs[n - 1].dx0);    // front figure KEEP behind, pointer to the right
              const toLeft = p.x + KEEP - (20 + figs[0].dx0);          // … pointer to the left
              const mean = figs.reduce(function (sum, f) { return sum + f.x; }, 0) / n;
              if (mean < toRight) target = toRight; else if (mean > toLeft) target = toLeft;
              target = clamp(target, 0, maxX);
            }
            if (dMin > SCARE + 10) armed = true;
            if (armed && dMin < SCARE && dMin < prevD - 0.05) {
              phase = 'flee'; fled = now;
              // Closest to the pointer bolts first.
              figs.slice().sort(function (a, b) { return dist(a) - dist(b); })
                .forEach(function (f, r) { f.go = now + FLINCH + r * REACT; f.away = Math.sign(fx(f) - p.x) || -1; });
            }
            const out = figs.some(function (f) { return f.x > 1; });
            if (out) everLeft = true;
            if (moved > active || figs.some(function (f) { return Math.abs(f.v) > 1; })) active = Math.max(moved, now - 1);
            const bored = everLeft ? now - active > BORED : now - Math.max(start + UP, moved) > BORED_HOME;   // still at home: wait while the pointer moves
            if (left || bored) phase = 'home';
          }
          prevD = dMin;
          if (phase !== 'follow') target = 0;

          // ── Move each figure ──
          figs.forEach(function (f, i) {
            if (f.done) return;
            if (f.land) {                                              // hopping back into the mark
              const u = Math.min(1, (now - f.land) / LAND), e = easeInOut(u);
              pose(f, f.dx0 * (1 - e), f.dy0 * (1 - e) - Math.sin(Math.PI * u) * 4, (f.upright + f.aim) * (1 - e));
              if (u >= 1) { f.done = true; f.s.style.transform = ''; }
              return;
            }
            const d = target - f.x;
            const fleeing = phase === 'flee';
            // Far behind, they hurry (a jog, up to 60% of a run); close by, they walk.
            const max = fleeing ? RUN : WALK + clamp((Math.abs(d) - 20) / 40, 0, 1) * (RUN * 0.6 - WALK);
            if (fleeing) f.moving = now >= f.go;
            else {
              const rank = d > 0 ? n - 1 - i : i;                      // 0 = at the front
              if (!f.moving && Math.abs(d) > 0.6 + rank * 2.2) f.moving = true;
              if (f.moving && Math.abs(d) < 0.3) f.moving = false;
            }
            const want = f.moving ? Math.sign(d) * Math.min(max, Math.abs(d) * 5 + (fleeing ? 40 : 0)) : 0;
            f.v += (want - f.v) * Math.min(1, dt * (fleeing ? 14 : 9));
            f.x += f.v * dt;
            if (f.x < 0) { f.x = 0; f.v = Math.max(0, f.v); }
            f.phase += Math.abs(f.v) * dt / STRIDE * Math.PI;
          });
          // Nobody walks through anybody: keep at least half a slot between neighbours.
          for (let i = 1; i < n; i++) if (figs[i].x < figs[i - 1].x - SLOT / 2) figs[i].x = figs[i - 1].x - SLOT / 2;
          for (let i = n - 2; i >= 0; i--) if (figs[i].x > figs[i + 1].x + SLOT / 2) figs[i].x = figs[i + 1].x + SLOT / 2;

          // ── Draw ──
          figs.forEach(function (f) {
            if (f.done || f.land) return;
            if (phase !== 'follow' && f.x < 0.3 && Math.abs(f.v) < 30 && now >= f.go) { f.x = 0; f.land = now; }
            const speed = Math.abs(f.v);
            const walking = Math.min(1, speed / WALK);
            const running = clamp((speed - WALK) / (RUN - WALK), 0, 1);
            const sway = Math.sin(f.phase) * SWAY * walking * (1 - 0.45 * running);
            const lift = Math.abs(Math.sin(f.phase)) * walking * (0.8 + 0.6 * running);
            let lean = clamp(f.v / RUN, -1, 1) * 14;                   // into the direction of travel
            let jump = 0;
            if (phase === 'flee') {                                    // the fright: up and away from the pointer
              const u = Math.min(1, (now - fled) / (FLINCH * 1.6));
              jump = Math.sin(Math.PI * u) * 6;
              lean += f.away * 12 * (1 - easeOut(Math.min(1, (now - fled) / (f.go - fled + 120))));
            }
            // Aim at the pointer (eased; let go while fleeing), pivoting on the feet: the
            // spoke turns around the mark's centre, so shift it back by where its foot moved.
            let want = 0;
            if (p && phase === 'follow') {
              const dx = p.x - fx(f), dy = p.y - 12;
              const near = clamp(1 - (Math.hypot(dx, dy) - AIM_NEAR) / (AIM_FAR - AIM_NEAR), 0.25, 1);
              const level = clamp(Math.abs(dy) / LEVEL, 0, 1);
              const towards = Math.atan(dx / Math.max(Math.abs(dy), 0.01)) * 180 / Math.PI;   // off the vertical
              // Pointer below: bottom towards it (tilt anticlockwise for a pointer to the right); above: top towards it.
              want = -Math.sign(dy) * clamp(towards * GAIN, -AIM, AIM) * level * near;
            }
            f.aim += (want - f.aim) * Math.min(1, dt * 8);
            const r = f.aim * Math.PI / 180, c = Math.cos(r), sn = Math.sin(r);
            const footX = f.sx * (c - 1) + f.g * sn, footY = f.sx * sn + f.g * (1 - c);
            pose(f, f.dx0 + f.x - footX, f.dy0 - lift - jump - footY, f.upright + sway + lean + f.aim);
          });

          if (figs.every(function (f) { return f.done; })) {
            document.removeEventListener('pointermove', onMove);
            document.removeEventListener('pointerout', onOut);
            el.style.overflow = '';
            delete el.dataset.walking;
            resolve();
            return;
          }
          requestAnimationFrame(frame);
        };
        requestAnimationFrame(frame);
      });
    },

    // Spokes fold back anticlockwise onto the left bar, then fan out again.
    foldBack: function () {
      return done(spokes().reverse().map(function (s, i) {
        const travel = 180 - angle(s);
        return s.animate([
          { transform: rot(0), easing: EASE_IN },
          { transform: rot(-travel), offset: 0.4, easing: EASE_OUT },
          { transform: rot(0) },
        ], { duration: 1100, delay: i * 50 });
      }));
    },
  };

  // One-colour mode's colour pass: a new colour sweeps through the spokes, left to
  // right, and the logo stays in it. The new hue is 90–270° away from the current one,
  // so every switch is clearly visible; each spoke travels round the colour wheel
  // (via window.logoColor), so the sweep never passes through greys or browns.
  const fg = function () { return getComputedStyle(document.documentElement).getPropertyValue('--fg').trim(); };
  const colourSwitch = function () {
    const list = spokes();
    const color = window.logoColor || function (h) { return 'oklch(0.72 0.19 ' + h + ')'; };
    const from = Number(list[0].dataset.hue) || 0;
    const to = from + (Math.random() < 0.5 ? 1 : -1) * (90 + Math.random() * 180);
    const STEPS = 12;
    const fromMono = !!list[0].querySelector('rect').style.fill;   // monoStart, still in the text colour
    const anims = list.map(function (s, i) {
      const frames = [];
      if (fromMono) frames.push({ fill: fg() }, { fill: color(to) });   // text colour → the new colour
      else for (let k = 0; k <= STEPS; k++) frames.push({ fill: color(from + ((to - from) * k) / STEPS) });
      return s.querySelector('rect').animate(frames, { duration: 520, delay: i * 110, easing: EASE_IN_OUT, fill: 'forwards' });
    });
    return done(anims).then(function () {
      list.forEach(function (s) {
        const rect = s.querySelector('rect');
        s.dataset.hue = ((to % 360) + 360) % 360;
        rect.setAttribute('fill', color(to));
        rect.style.fill = '';   // from now on the colour shows
      });
      anims.forEach(function (a) { a.cancel(); });
    });
  };

  // monoWave's and signature's colour pass: a random colour runs through the spokes,
  // left to right, like a light passing along them; each spoke returns to its resting
  // colour (the text colour, or the signature blue) behind it.
  // The fades in and out are short (~70ms): a slow blend between the text colour and a
  // vivid one passes through muddy browns (dark text on light backgrounds especially).
  const colourWave = function () {
    const list = spokes();
    const color = window.logoColor || function (h) { return 'oklch(0.72 0.19 ' + h + ')'; };
    // In signature mode, skip hues within 70° of the blue (≈265°) so the flash always shows.
    const signature = svg() && svg().dataset.colorMode === 'signature';
    let h = Math.random() * 360;
    if (signature) h = (265 + 70 + Math.random() * 220) % 360;
    const c = color(h);
    return done(list.map(function (s, i) {
      const rect = s.querySelector('rect');
      const rest = getComputedStyle(rect).fill;   // the colour it shows at rest
      return rect.animate(
        [
          { fill: rest },
          { fill: c, offset: 0.12 },    // quick in
          { fill: c, offset: 0.6 },     // hold
          { fill: rest, offset: 0.72 }, // quick out
          { fill: rest },
        ],
        { duration: 600, delay: i * 110, easing: 'linear' }
      );
    }));
  };

  // Page-load intro variants: spokes start stacked and sweep into place over the top.
  const intro = function (from) {
    return function () {
      const list = from === 'right' ? spokes() : spokes().reverse();
      return done(list.map(function (s, i) {
        const a = angle(s);
        const start = from === 'left' ? -(180 - a) : from === 'right' ? a : a - 90;
        return s.animate([
          { transform: rot(start), opacity: 0 },
          { opacity: 1, offset: 0.12 },
          { transform: rot(0), opacity: 1 },
        ], { duration: 1000, delay: from === 'centre' ? 0 : i * 50, easing: EASE_OUT, fill: 'backwards' });
      }));
    };
  };

  // Page-load intro: the spokes tick into place one by one, left to right like a clock
  // hand. Each appears already tilted towards the vertical (never below the baseline),
  // then makes one decisive tick to its angle: a quick snap a couple of degrees past it
  // and a short settle back, like a watch's second hand.
  const tick = function () {
    const TILT = 16, OVERSHOOT = 2, STEP = 110, SNAP = 120, SETTLE = 90;
    const DUR = SNAP + SETTLE;
    return done(spokes().map(function (s, i) {
      const a = angle(s);
      const dir = a > 90 ? 1 : a < 90 ? -1 : (i % 2 ? 1 : -1) / 2;   // tilt towards the vertical
      const from = dir * TILT;
      const past = -dir * OVERSHOOT;                                   // just beyond its angle
      // Hidden until its turn (fill: backwards holds the first frame), then it appears at once.
      return s.animate(
        [
          { transform: rot(from), opacity: 0, easing: 'linear' },
          { transform: rot(from), opacity: 1, offset: 0.001, easing: 'cubic-bezier(0.2, 0.9, 0.3, 1)' },
          { transform: rot(past), opacity: 1, offset: SNAP / DUR, easing: 'ease-out' },
          { transform: rot(0), opacity: 1 },
        ],
        { duration: DUR, delay: i * STEP, fill: 'backwards' }
      );
    }));
  };

  return {
    moves: moves,
    use: function (el) { current = el || null; },
    intros: { tick: tick, fromLeft: intro('left'), fromRight: intro('right'), fromCentre: intro('centre') },
  };
})();
