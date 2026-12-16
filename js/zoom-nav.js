/* Explorations ⇔ 詳細ページを、カメラが寄る／引くようなズームでつなぐ。
   <head> で読み込む。ズームさせる領域に data-zoom-stage、ズームで移るリンクに data-zoom を付ける。
   夜空（.sky）はズームさせないので、ページが替わっても月と星はそのまま残る。 */
window.ZoomNav = (() => {
  const KEY = 'zoomNav';
  const root = document.documentElement;
  const reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  const stage = () => document.querySelector('[data-zoom-stage]');

  const style = document.createElement('style');
  style.textContent = `
    html.zoom-arrive [data-zoom-stage]{opacity:0}
    body.night{overflow-x:clip}
  `;
  document.head.appendChild(style);

  // 前のページからズームで来たか（'in' = 寄ってきた / 'out' = 引いてきた）を一度だけ取り出す
  let arrival = null;
  try { arrival = sessionStorage.getItem(KEY); sessionStorage.removeItem(KEY); } catch (_) {}
  if (arrival && !reduce) {
    root.classList.add('zoom-arrive');
    setTimeout(() => root.classList.remove('zoom-arrive'), 2000); // 万一スクリプトが止まっても表示は戻す
  }

  // 到着：'in' は遠くから寄っていく、'out' は近くから引いていく
  const arrive = (origin, dir) => {
    const st = stage();
    root.classList.remove('zoom-arrive');
    if (!st || reduce || !dir) return;
    st.style.transformOrigin = origin;
    st.getAnimations().forEach(a => a.cancel());
    const from = dir === 'out' ? { transform: 'scale(2.4)', opacity: 0 } : { transform: 'scale(.5)', opacity: .2 };
    const over = dir === 'out' ? 'scale(.985)' : 'scale(1.03)';
    st.animate([from, { transform: over, opacity: 1, offset: .75 }, { transform: 'scale(1)', opacity: 1 }],
      { duration: 1500, easing: 'cubic-bezier(.22,1,.36,1)' });
  };

  // 出発：'in' はパネルへ飛び込む、'out' は奥へ遠ざかる
  let leaving = false;
  const leave = (origin, dir, href) => {
    const st = stage();
    if (!st || reduce) { location.href = href; return; }
    if (leaving) return;
    leaving = true;
    try { sessionStorage.setItem(KEY, dir); } catch (_) {}
    st.style.transformOrigin = origin;
    st.animate([{ transform: 'scale(1)', opacity: 1 }, { transform: dir === 'in' ? 'scale(2.4)' : 'scale(.5)', opacity: 0 }],
      { duration: 800, easing: 'cubic-bezier(.55,0,.8,.3)', fill: 'forwards' });
    setTimeout(() => { location.href = href; }, 760);
  };

  // ブラウザの戻る・進むでキャッシュから戻ったときは、ズームした状態を元に戻す
  window.addEventListener('pageshow', e => {
    if (!e.persisted) return;
    leaving = false;
    root.classList.remove('zoom-arrive');
    const st = stage();
    if (st) st.getAnimations().forEach(a => a.cancel());
  });

  return { arrival, arrive, leave, reduce };
})();
