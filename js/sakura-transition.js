/* サイト内の別ページへ移るリンクをクリックしたとき、桜吹雪を舞わせてから遷移する。
   全ページの <head> で読み込む（遷移先では桜色の幕が引いていく演出を出す）。 */
(() => {
  const KEY = 'sakuraNav';
  const root = document.documentElement;
  const reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches;

  const css = `
    .sakura-burst{position:fixed;inset:0;z-index:2147483000;pointer-events:none;overflow:hidden}
    .sakura-burst:before{content:"";position:absolute;inset:0;background:radial-gradient(circle at center,#fdf4f6 0%,#fbe0e8 100%);opacity:0;animation:sakuraVeilIn 1.15s ease-in forwards}
    .sakura-burst i{position:absolute;background:linear-gradient(135deg,#ffe4ec,#f3a3ba);border-radius:100% 0 100% 0;box-shadow:0 2px 6px #c8385e22;will-change:transform,opacity}
    @keyframes sakuraVeilIn{0%,45%{opacity:0}100%{opacity:1}}
    html.sakura-arrive body:after{content:"";position:fixed;inset:0;z-index:2147483000;pointer-events:none;background:radial-gradient(circle at center,#fdf4f6 0%,#fbe0e8 100%);animation:sakuraVeilOut 1s ease-out forwards}
    @keyframes sakuraVeilOut{to{opacity:0;visibility:hidden}}
  `;
  const style = document.createElement('style');
  style.textContent = css;
  document.head.appendChild(style);

  // 前のページから桜吹雪で移ってきたときだけ、幕が引く演出を出す
  try {
    if (sessionStorage.getItem(KEY)) {
      sessionStorage.removeItem(KEY);
      if (!reduce) root.classList.add('sakura-arrive');
    }
  } catch (_) { /* storage が使えない環境では何もしない */ }

  const isInternalPage = a => {
    if (!a.href || a.target === '_blank' || a.hasAttribute('download')) return false;
    const u = new URL(a.href, location.href);
    if (!/^https?:|^file:/.test(u.protocol)) return false;              // mailto: など
    if (u.protocol !== location.protocol || u.host !== location.host) return false; // 外部サイト
    return u.pathname !== location.pathname || u.search !== location.search;      // 同じページ内の移動は除く
  };

  let leaving = false;
  const burst = (x, y, href) => {
    leaving = true;
    const rand = (min, max) => Math.random() * (max - min) + min;
    const layer = document.createElement('div');
    layer.className = 'sakura-burst';
    layer.setAttribute('aria-hidden', 'true');
    document.body.appendChild(layer);

    const count = window.innerWidth < 760 ? 40 : 70;
    for (let i = 0; i < count; i++) {
      const p = document.createElement('i');
      const s = rand(10, 22);
      p.style.width = `${s}px`;
      p.style.height = `${s * 0.8}px`;
      p.style.left = `${x}px`;
      p.style.top = `${y}px`;
      layer.appendChild(p);
      const ang = rand(0, Math.PI * 2);
      const dist = rand(120, Math.max(window.innerWidth, window.innerHeight) * 0.6);
      const dx = Math.cos(ang) * dist;
      const dy = Math.sin(ang) * dist * 0.7 - rand(40, 160);
      const rot = rand(-540, 540);
      p.animate([
        { transform: 'translate(-50%,-50%) scale(.3) rotate(0deg)', opacity: 0 },
        { transform: `translate(calc(-50% + ${dx * 0.6}px), calc(-50% + ${dy * 0.6}px)) scale(1) rotate(${rot * 0.4}deg)`, opacity: 1, offset: 0.25 },
        { transform: `translate(calc(-50% + ${dx + rand(-60, 60)}px), calc(-50% + ${dy + rand(260, 520)}px)) scale(.9) rotate(${rot}deg)`, opacity: 0 }
      ], { duration: rand(1300, 2000), delay: rand(0, 160), easing: 'cubic-bezier(.22,1,.36,1)', fill: 'forwards' });
    }

    try { sessionStorage.setItem(KEY, '1'); } catch (_) {}
    setTimeout(() => { location.href = href; }, 1150);
  };

  document.addEventListener('click', e => {
    if (reduce || e.defaultPrevented || e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
    const a = e.target.closest && e.target.closest('a');
    if (!a || a.hasAttribute('data-zoom') || !isInternalPage(a)) return; // data-zoom は zoom-nav.js が受け持つ
    e.preventDefault();
    if (leaving) return;
    const r = a.getBoundingClientRect();
    const x = e.clientX || r.left + r.width / 2;
    const y = e.clientY || r.top + r.height / 2;
    burst(x, y, a.href);
  });

  // ブラウザの戻るボタンで戻ってきたときは状態をリセット
  window.addEventListener('pageshow', () => {
    leaving = false;
    document.querySelectorAll('.sakura-burst').forEach(el => el.remove());
  });
})();
