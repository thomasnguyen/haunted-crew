// The loops' clock: render(t) sets every style from the time alone, so the recorder can step it frame by frame.
// A page sets window.LOOP = { duration, seam, steps: [{ start, end }] } before loading this file.
// Step 0 starts at -seam, so at t = 0 it is already settled (the first frame is the still cover),
// and the last step ends at duration - seam, so the seam is a crossfade back to step 0.
(() => {
  const { duration: D, seam: SEAM, steps } = window.LOOP;
  const clamp = (x) => Math.max(0, Math.min(1, x));
  const outCubic = (p) => 1 - Math.pow(1 - p, 3);
  const inCubic = (p) => p * p * p;
  const inOutCubic = (p) => (p < 0.5 ? 4 * p * p * p : 1 - Math.pow(-2 * p + 2, 3) / 2);
  const outBack = (p) => { const c1 = 1.9, c3 = c1 + 1; return 1 + c3 * Math.pow(p - 1, 3) + c1 * Math.pow(p - 1, 2); };

  const scenes = [...document.querySelectorAll('.scene')];
  const nodes = [...document.querySelectorAll('.node')];
  const fill = document.querySelector('.rail__fill');
  const rail = document.querySelector('.rail');
  const n = nodes.length;
  nodes.forEach((el, i) => { el.style.left = `${(i / (n - 1)) * 100}%`; });
  const track = document.querySelector('.rail__track');
  if (track) { track.style.left = '0'; track.style.right = '0'; }

  // time as step i sees it: step 0 lives on both sides of the seam
  const local = (i, t) => (i === 0 && t >= D - SEAM ? t - D : t);
  // how far the line is reset during the seam (1 = not reset)
  const resetOf = (t) => 1 - inOutCubic(clamp((t - (D - SEAM)) / (SEAM * 0.9)));

  function render(tIn) {
    const t = ((tIn % D) + D) % D;
    scenes.forEach((sc, i) => {
      const { start, end } = steps[i];
      const tt = local(i, t);
      const a = outCubic(clamp((tt - start) / 0.42));
      const b = inCubic(clamp((tt - (end - 0.32)) / 0.32));
      const vis = a * (1 - b);
      sc.style.opacity = vis.toFixed(4);
      sc.style.visibility = vis <= 0.001 ? 'hidden' : 'visible';
      if (vis <= 0.001) return;
      sc.querySelectorAll('[data-d]').forEach((el) => {
        const d = parseFloat(el.dataset.d);
        const p = outCubic(clamp((tt - start - d) / 0.5));
        el.style.opacity = p.toFixed(4);
        el.style.transform = `translateY(${((1 - p) * 20 - b * 8).toFixed(2)}px)`;
      });
      sc.querySelectorAll('[data-hop]').forEach((el) => {
        const d = parseFloat(el.dataset.hop || '0');
        const p = clamp((tt - start - d) / 0.75);
        const k = outBack(p);
        el.style.transform = `translateY(${((1 - k) * 70).toFixed(2)}px) scale(${(0.8 + 0.2 * k).toFixed(4)})`;
        el.style.opacity = Math.min(1, p * 3).toFixed(4);
      });
      sc.querySelectorAll('[data-stamp]').forEach((el) => {
        const d = parseFloat(el.dataset.stamp);
        const p = clamp((tt - start - d) / 0.38);
        const k = outCubic(p);
        el.style.opacity = Math.min(1, p * 2.2).toFixed(4);
        el.style.transform = `rotate(-7deg) scale(${(1.7 - 0.7 * k).toFixed(4)})`;
      });
      sc.querySelectorAll('[data-pop]').forEach((el) => {
        const d = parseFloat(el.dataset.pop);
        const p = clamp((tt - start - d) / 0.55);
        const k = outBack(p);
        el.style.opacity = Math.min(1, p * 2.5).toFixed(4);
        el.style.transform = `scale(${(0.6 + 0.4 * k).toFixed(4)})`;
      });
    });

    // the rail: reached steps are lit, the current one wears the gold ring
    const R = resetOf(t);
    let fillTo = 0;
    nodes.forEach((el, i) => {
      const { start, end } = steps[i];
      const tt = local(i, t);
      let reached = outCubic(clamp((tt - start) / 0.45));
      if (i > 0) reached *= R;
      const leave = i === 0 && tt < 0 ? 0 : outCubic(clamp((tt - end) / 0.45));
      const active = reached * (1 - (i === n - 1 ? 1 - R : leave));
      const dot = el.querySelector('.node__dot');
      const ring = el.querySelector('.node__ring');
      el.style.opacity = (0.38 + 0.62 * reached).toFixed(4);
      dot.style.transform = `scale(${(1 + 0.16 * active).toFixed(4)})`;
      ring.style.opacity = active.toFixed(4);
      ring.style.transform = `scale(${(0.85 + 0.15 * active).toFixed(4)})`;
      if (i > 0) fillTo += reached;
    });
    const w = rail.clientWidth;
    fill.style.width = `${w}px`;
    fill.style.transform = `scaleX(${(fillTo / (n - 1)).toFixed(5)})`;
  }

  window.__render = render;
  window.__duration = D;
  const still = new URLSearchParams(location.search).get('t');
  if (still !== null) { render(parseFloat(still)); return; }
  if (new URLSearchParams(location.search).has('rec')) { render(0); return; }
  const t0 = performance.now();
  const tick = () => { render((performance.now() - t0) / 1000); requestAnimationFrame(tick); };
  requestAnimationFrame(tick);
})();
