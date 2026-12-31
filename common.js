// Shared by lessons 4 to 7: header, chapters, language switch and the message box.
const $ = id => document.getElementById(id);
const calm = matchMedia('(prefers-reduced-motion: reduce)').matches;
const Page = (() => {
  const CHAPTERS = [
    ['index.html', '1. Neuronen schauen', '1. Neurons look'], ['index.html#learn', '2. Neuronen lernen', '2. Neurons learn'], ['dots.html', '3. Mehr Neuronen', '3. More neurons'],
    ['shapes.html', '4. Bilder erkennen', '4. Recognising pictures'], ['forger.html', '5. Bilder erfinden', '5. Inventing pictures'],
    ['words.html', '6. Das nächste Wort', '6. The next word'], ['report.html', '7. Der Prüfbericht', '7. The inspection report'], ['links.html', 'Links', 'Links'],
  ];
  let lang = (navigator.language || 'en').startsWith('de') ? 'de' : 'en', text, render, message = ['hello'], mood = '';
  try { lang = localStorage.getItem('lang') || lang; } catch {}
  if (lang !== 'de') lang = 'en';
  const T = () => text[lang];
  function renderText() {
    const [key, ...rest] = message, args = rest.map(a => typeof a === 'function' ? a() : a);      // functions follow the language switch
    const e = typeof T()[key] === 'function' ? T()[key](...args) : T()[key];
    // Only touch the text when it changes, so that screen readers do not repeat it.
    if ($('say1').textContent !== e[0]) $('say1').textContent = e[0];
    if ($('say2').textContent !== e[1]) $('say2').textContent = e[1];
    $('say').className = 'say ' + mood;
  }
  function say(key, args = [], m = '') { message = [key, ...args]; mood = m; renderText(); }
  function refresh() {
    document.documentElement.lang = lang; document.title = T().title;
    document.querySelectorAll('[data-t]').forEach(e => e.textContent = T()[e.dataset.t]);
    document.querySelectorAll('[data-lang]').forEach(e => e.setAttribute('aria-pressed', e.dataset.lang === lang));
    const here = location.pathname.split('/').pop();
    $('chapters').replaceChildren(...CHAPTERS.map(([href, de, en]) => {
      const a = document.createElement('a'); a.href = href; a.textContent = lang === 'de' ? de : en;
      if (href === here) a.setAttribute('aria-current', 'page');
      return a;
    }));
    render(); renderText();
  }
  function start(t, r) {
    text = t; render = r;
    $('top').innerHTML = `<header><h1 data-t="title"></h1><div class="seg lang" role="group" aria-label="Sprache / Language">
      <button data-lang="de" lang="de" aria-label="Deutsch">DE</button><button data-lang="en" lang="en" aria-label="English">EN</button></div></header>
      <nav class="chapters" id="chapters"></nav>
      <div class="say" id="say" aria-live="polite"><strong id="say1"></strong><span id="say2"></span></div>`;
    document.querySelectorAll('[data-lang]').forEach(b => b.onclick = () => { lang = b.dataset.lang; try { localStorage.setItem('lang', lang); } catch {} refresh(); });
    refresh();
  }
  const number = v => v.toLocaleString(lang);
  const percent = p => { const n = Math.round(p * 100); return (n < 1 && p > 0 ? '< 1' : n) + (lang === 'de' ? ' %' : '%'); };
  return { T, say, start, refresh, number, percent, get lang() { return lang; } };
})();
// Bars for a list of [label, share], the largest one in bold.
function bars(box, list, columns) {
  const top = Math.max(...list.map(e => e[1]));
  if (box.children.length !== list.length) box.replaceChildren(...list.map(() => {
    const d = document.createElement('div'); d.className = 'bar'; d.innerHTML = '<span></span><div class="track"><i></i></div><span class="num"></span>'; return d;
  }));
  list.forEach(([label, p], i) => {
    const d = box.children[i], [name, track, num] = d.children;
    d.style.gridTemplateColumns = columns; d.classList.toggle('top', p === top);
    name.textContent = label; track.firstChild.style.width = `${p * 100}%`; num.textContent = Page.percent(p);
  });
}
// Shows brightness values (0 to 1) as a picture of coarse pixels.
function paint(canvas, n, value) {
  if (canvas.width !== n) canvas.width = canvas.height = n;
  const g = canvas.getContext('2d'), d = g.createImageData(n, n);
  for (let i = 0; i < n * n; i++) { const c = value(i); for (let k = 0; k < 3; k++) d.data[4 * i + k] = Array.isArray(c) ? c[k] : 17 + c * 238; d.data[4 * i + 3] = 255; }
  g.putImageData(d, 0, 0);
}
