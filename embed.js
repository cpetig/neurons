// Only active when a lesson runs inside the slides (talk.html): hides the page header and passes the keys for changing slides on.
if (parent !== window) {
  const lang = new URLSearchParams(location.search).get('lang');
  if (lang) try { localStorage.setItem('lang', lang); } catch {}
  const style = document.createElement('style');
  style.textContent = 'header, .chapters, .scale, #netCard .hint:has(b), #presets + .hint { display: none !important; } .say { margin-top: 0 !important; }';
  document.head.append(style);
  addEventListener('keydown', e => {
    if (e.ctrlKey || e.altKey || e.metaKey) return;
    const always = ['PageDown', 'PageUp', 'f', 'n', 'o', '.', 'Escape'], arrows = ['ArrowLeft', 'ArrowRight'];
    if (always.includes(e.key) || arrows.includes(e.key) && !e.target.matches('input')) { e.preventDefault(); parent.postMessage({ key: e.key }, '*'); }
  });
}
