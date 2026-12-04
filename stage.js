// One motion at a time. Of a case study's moving pieces (the sky, the before / now loop, the
// screen recordings), only the one showing the largest share of itself in the window plays; the rest
// wait, still, where they are. Each piece hands over a function that starts or stops it:
//   window.csStage(element, function (on) { … })
// The before / now loops (.cs-flow) are handled here: .is-waiting pauses their CSS animation.
(function () {
  var parts = [], shown = new Map(), current = null, steps = [];
  for (var i = 0; i <= 20; i++) steps.push(i / 20);

  // The piece showing the largest share of itself wins; between two pieces wholly in view, the larger.
  function score(p) { var s = shown.get(p.el); return s ? s.ratio + s.area * 1e-9 : 0; }

  function pick() {
    var best = null, most = 0;
    parts.forEach(function (p) { var k = score(p); if (k > most) { best = p; most = k; } });
    // Hold on to what's playing until another piece clearly shows more of itself, so two pieces
    // half in view don't keep trading places as the page scrolls.
    var now = current ? score(current) : 0;
    if (best === current || (now && most < now + 0.1)) return;
    if (current) current.set(false);
    current = best;
    if (current) current.set(true);
  }

  var io = new IntersectionObserver(function (es) {
    es.forEach(function (e) {
      var r = e.intersectionRect;
      shown.set(e.target, e.isIntersecting ? { ratio: e.intersectionRatio, area: r.width * r.height } : null);
    });
    pick();
  }, { threshold: steps });

  window.csStage = function (el, set) {
    if (parts.some(function (p) { return p.el === el; })) return;
    parts.push({ el: el, set: set });
    set(false);
    io.observe(el);
  };

  function init() {
    document.querySelectorAll('.cs-flow').forEach(function (f) {
      window.csStage(f, function (on) { f.classList.toggle('is-waiting', !on); });
    });
  }
  init();
  document.addEventListener('cs-revealed', init);
})();
