// Cursor-following image preview for the case study index (desktop only).
(function () {
  // Runs on load, and again when a password-protected page reveals its content.
  function init() {
  const rows = document.querySelectorAll('.work-row[data-preview]');
  if (!rows.length || !window.matchMedia('(hover: hover)').matches) return;

  const preview = document.createElement('div');
  preview.className = 'work-preview';
  const img = document.createElement('img');
  img.alt = '';
  preview.appendChild(img);
  document.body.appendChild(preview);

  let x = 0, y = 0, cx = 0, cy = 0, raf = null;
  // Sit the preview just right of the cursor, offset by its own size (which follows the type unit).
  const offset = () => preview.offsetWidth * 0.6;

  function tick() {
    cx += (x - cx) * 0.18;
    cy += (y - cy) * 0.18;
    preview.style.left = cx + 'px';
    preview.style.top = cy + 'px';
    raf = Math.abs(x - cx) + Math.abs(y - cy) > 0.5 ? requestAnimationFrame(tick) : null;
  }

  document.addEventListener('mousemove', function (e) {
    x = e.clientX + offset();
    y = e.clientY;
    if (!raf) raf = requestAnimationFrame(tick);
  });

  rows.forEach(function (row) {
    row.addEventListener('mouseenter', function (e) {
      img.src = row.dataset.preview;
      if (!preview.classList.contains('is-visible')) {
        cx = x = e.clientX + offset();
        cy = y = e.clientY;
      }
      preview.classList.add('is-visible');
    });
    row.addEventListener('mouseleave', function () {
      preview.classList.remove('is-visible');
    });
  });
  }

  init();
  document.addEventListener('cs-revealed', init);
})();
