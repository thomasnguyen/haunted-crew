// Shared by the brand pages: seeded stars and the loop clock render.mjs steps (window.setT).
(function () {
  let s = 7;
  const rnd = () => ((s = (s * 16807) % 2147483647) / 2147483647);
  document.querySelectorAll('.stars').forEach((box) => {
    const n = +(box.dataset.n || 40), maxY = +(box.dataset.maxy || 60);
    for (let i = 0; i < n; i++) {
      const el = document.createElement('i');
      el.style.left = (rnd() * 100).toFixed(2) + '%';
      el.style.top = (rnd() * maxY).toFixed(2) + '%';
      el.style.setProperty('--o', (0.25 + rnd() * 0.6).toFixed(2));
      el.style.setProperty('--ph', Math.round(rnd() * 360) + 'deg');
      const z = rnd() < 0.15 ? 3 : 2;
      el.style.width = el.style.height = z + 'px';
      box.appendChild(el);
    }
  });
  window.setT = (t) => document.documentElement.style.setProperty('--t', String(t));
  const q = new URLSearchParams(location.search).get('t');
  if (q !== null) window.setT(+q);
})();
