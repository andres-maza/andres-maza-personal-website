// Case-study loops (video.cs-loop): short muted screen recordings that play only while they're the
// piece in view (stage.js) and the tab is visible. A video in a separate encrypted file (data-cs-src) is fetched and
// decrypted as it nears the screen; an inlined data: one is turned into a blob URL (decoded by hand). Reduced motion shows the finished state, still.
// They carry autoplay too, so a browser's own muted-inline autoplay starts them as well.
// Each gets a player inside its picture: Pause / Play, Restart, a scrubber and the time,
// shown briefly as it comes into view, on hover or a tap, and while it's paused. A click or tap
// on the picture plays or pauses it. A loop the
// viewer paused stays paused; dragging the scrubber holds the frame, then carries on.
(function () {
  var still = matchMedia('(prefers-reduced-motion: reduce)');
  var queue = Promise.resolve();   // separate video files load one at a time
  function idle(done) { if (window.requestIdleCallback) requestIdleCallback(function () { done(); }, { timeout: 2000 }); else setTimeout(done, 300); }

  function start(v) {
    if (v.dataset.loop) return;
    v.dataset.loop = '1';
    v.muted = true;
    v.playsInline = true;
    v.loop = true;
    player(v);   // the controls come first, whatever happens to the video below
    var enc = v.getAttribute('data-cs-src');
    if (enc) {
      // A separate encrypted file, fetched and decrypted ahead of time: one after another, when the
      // browser is idle after unlocking (or as the loop nears the screen, if that comes first), so
      // the work never lands mid-scroll.
      var loaded = false;
      var load = function () {
        if (loaded) return;
        loaded = true;
        var go = window.csMedia ? window.csMedia(enc, v.getAttribute('data-cs-type')) : Promise.resolve(enc);
        return go.then(function (url) { v.src = url; watch(v); }, function () {});
      };
      var io = new IntersectionObserver(function (e) {
        if (!e[0].isIntersecting) return;
        io.disconnect();
        load();
      }, { rootMargin: '100% 0px' });
      io.observe(v);
      queue = queue.then(function () { return new Promise(idle); }).then(load);
      return;
    }
    var src = v.getAttribute('src');
    if (src && src.indexOf('data:') === 0) {
      // Decoded by hand rather than fetch(): some mobile browsers balk at fetching a data:
      // URL this large. If anything fails, the data: video plays as it is.
      try {
        var comma = src.indexOf(','), type = src.slice(5, src.indexOf(';')) || 'video/mp4';
        var bin = atob(src.slice(comma + 1)), n = bin.length, bytes = new Uint8Array(n);
        for (var i = 0; i < n; i++) bytes[i] = bin.charCodeAt(i);
        v.src = URL.createObjectURL(new Blob([bytes], { type: type }));
      } catch (e) {}
    }
    watch(v);
  }

  function watch(v) {
    var seen = false;
    v.held = v.held || false;   // the viewer paused it
    function finished() { if (v.duration) v.currentTime = Math.max(0, v.duration - 1); }
    function update() {
      if (still.matches && !v.chosen) {
        v.pause();
        if (v.readyState >= 1) finished();
        else v.addEventListener('loadedmetadata', finished, { once: true });
        return;
      }
      if (v.held) return;
      if (seen && !document.hidden) play(v);
      else v.pause();
    }
    // Plays only while it's the piece in view (stage.js: one motion at a time), or failing that while on screen.
    if (window.csStage) window.csStage(v.closest('.cs-hero') || v, function (on) { seen = on; update(); });
    else new IntersectionObserver(function (e) { seen = e[0].isIntersecting; update(); }, { threshold: 0.25 }).observe(v);
    document.addEventListener('visibilitychange', update);
    still.addEventListener('change', update);
    update();
  }

  // Some browsers refuse to start a video without a gesture (iOS in Low Power Mode, data
  // savers): try again once it can play, and failing that on the first touch or click.
  var waiting = [];
  function play(v) {
    var p = v.play();
    if (p && p.catch) p.catch(function () {
      v.addEventListener('canplay', function () { v.play().catch(function () { if (waiting.indexOf(v) < 0) waiting.push(v); }); }, { once: true });
      if (waiting.indexOf(v) < 0) waiting.push(v);
    });
  }
  function retry() {
    var vs = waiting; waiting = [];
    vs.forEach(function (v) {
      var r = v.getBoundingClientRect();
      if (r.bottom > 0 && r.top < innerHeight && !still.matches) play(v);
      else waiting.push(v);   // off screen: keep it for the next touch
    });
  }
  ['touchend', 'click'].forEach(function (t) { document.addEventListener(t, retry, { passive: true }); });

  function clock(t) { t = Math.max(0, Math.floor(t || 0)); return Math.floor(t / 60) + ':' + String(t % 60).padStart(2, '0'); }

  function player(v) {
    var fig = v.closest('.cs-media');
    if (!fig || fig.querySelector('.cs-player')) return;
    var bar = document.createElement('div');
    bar.className = 'cs-player';
    bar.innerHTML = '<button type="button" class="cs-player-play"></button>' +
      '<button type="button" class="cs-player-restart">Restart</button>' +
      '<input type="range" min="0" max="1000" step="1" value="0" aria-label="Position in the recording">' +
      '<span class="cs-player-time" aria-hidden="true">0:00</span>' +
      '<button type="button" class="cs-player-zoom">Enlarge</button>';   // presenting only (present.js does the enlarging)
    var frame = v.closest('.cs-hero') || fig;
    frame.appendChild(bar);
    var btn = bar.querySelector('.cs-player-play'), range = bar.querySelector('input'), time = bar.querySelector('.cs-player-time');
    var dragging = false, wasPlaying = false, raf = 0;
    function label() { btn.textContent = v.paused ? 'Play' : 'Pause'; }
    function show() {
      var d = v.duration || 0, k = d ? v.currentTime / d : 0;
      if (!dragging) range.value = Math.round(k * 1000);
      range.style.setProperty('--p', (k * 100).toFixed(2) + '%');
      time.textContent = clock(v.currentTime);
      range.setAttribute('aria-valuetext', clock(v.currentTime) + ' of ' + clock(d));
    }
    // The bar follows the video only while it's shown; hidden, it does nothing per frame and
    // catches up when it appears.
    function tick() { if (bar.classList.contains('is-shown')) show(); raf = v.paused ? 0 : requestAnimationFrame(tick); }
    v.addEventListener('play', function () { label(); if (!raf) raf = requestAnimationFrame(tick); });
    v.addEventListener('pause', function () { label(); show(); });
    v.addEventListener('loadedmetadata', show);
    v.addEventListener('seeked', show);
    btn.addEventListener('click', function () {
      if (v.paused) { v.held = false; v.chosen = true; play(v); } else { v.held = true; v.pause(); }
    });
    bar.querySelector('.cs-player-zoom').addEventListener('click', function () {
      fig.dispatchEvent(new CustomEvent('cs-zoom', { bubbles: true }));
    });
    bar.querySelector('.cs-player-restart').addEventListener('click', function () {
      v.currentTime = 0; v.held = false; v.chosen = true; play(v);
    });
    range.addEventListener('pointerdown', function () { dragging = true; wasPlaying = !v.paused; v.pause(); });
    range.addEventListener('input', function () {
      if (!dragging) { wasPlaying = !v.paused; v.pause(); }
      if (v.duration) v.currentTime = range.value / 1000 * v.duration;
      show();
    });
    range.addEventListener('change', function () {
      dragging = false;
      if (wasPlaying) { v.held = false; play(v); } else { v.held = true; }   // scrubbed while paused: stay on that frame
    });
    // Showing and hiding: a moment as the loop comes into view, on hover, on a tap (touch),
    // and for as long as it's paused, focused or being dragged.
    var hideT = 0, hover = matchMedia('(hover: hover)');
    function shown(on) { bar.classList.toggle('is-shown', on); if (on) show(); }
    function keep() { return v.paused || dragging || bar.matches(':focus-within') || (hover.matches && frame.matches(':hover')); }
    function flash(ms) { shown(true); clearTimeout(hideT); hideT = setTimeout(function () { if (!keep()) shown(false); }, ms); }
    frame.addEventListener('mouseenter', function () { if (hover.matches) { clearTimeout(hideT); shown(true); } });
    frame.addEventListener('mouseleave', function () { if (hover.matches && !keep()) flash(500); });
    // A click or tap on the picture plays or pauses it; pausing shows the controls.
    frame.addEventListener('click', function (e) {
      if (bar.contains(e.target)) return;
      if (v.paused) { v.held = false; v.chosen = true; play(v); flash(hover.matches ? 1500 : 3000); }
      else { v.held = true; v.pause(); }
    });
    bar.addEventListener('focusin', function () { clearTimeout(hideT); shown(true); });
    bar.addEventListener('focusout', function () { flash(1500); });
    v.addEventListener('pause', function () { if (!dragging) shown(true); });
    v.addEventListener('play', function () { if (!dragging) flash(1500); });
    range.addEventListener('change', function () { if (!v.paused) flash(1500); });
    new IntersectionObserver(function (e) { if (e[0].isIntersecting) flash(2200); }, { threshold: 0.5 }).observe(frame);

    label();
    show();
    if (!v.paused) raf = requestAnimationFrame(tick);   // already playing when the controls were built
  }

  function init() { document.querySelectorAll('video.cs-loop').forEach(start); }
  init();
  document.addEventListener('cs-revealed', init);
})();
