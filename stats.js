// Visit counts (GoatCounter: no cookies, nothing personal kept). Every page loads this one file; the
// site code lives here. It counts the page's path only, never the part after # (where a share link
// carries the password), and skips localhost and the home network (GoatCounter's own rule), so
// previews aren't counted.
//
// window.csTrack(name, title) counts an event: unlocking a case study (by link, by typing, or with a
// remembered password) and downloading the résumé PDF. Events wait for the counter to load.
(function () {
  var CODE = 'andresmaza';   // the GoatCounter site code: https://andresmaza.goatcounter.com
  var queue = [];
  window.csTrack = function (name, title) {
    if (!CODE) return;
    var e = { path: name, title: title || name, event: true };
    if (window.goatcounter && window.goatcounter.count) window.goatcounter.count(e);
    else queue.push(e);
  };
  if (!CODE) return;
  var s = document.createElement('script');
  s.async = true;
  s.src = 'https://gc.zgo.at/count.js';
  s.setAttribute('data-goatcounter', 'https://' + CODE + '.goatcounter.com/count');
  s.onload = function () {
    var wait = setInterval(function () {   // count.js sets itself up just after loading
      if (!window.goatcounter || !window.goatcounter.count) return;
      clearInterval(wait);
      queue.splice(0).forEach(function (e) { window.goatcounter.count(e); });
    }, 100);
    setTimeout(function () { clearInterval(wait); }, 10000);
  };
  document.head.appendChild(s);
})();
