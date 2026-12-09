/* Explorations：夜桜の木。幹から枝を伸ばし、各紹介パネル（.fruit）を枝先の「実」としてつなぐ */
(() => {
  const reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  const grove = document.getElementById('grove');
  const svg = document.getElementById('tree');
  const fruits = [...document.querySelectorAll('.fruit')];
  if (!grove || !svg || !fruits.length) return;

  const NS = 'http://www.w3.org/2000/svg';
  const make = (name, attrs, parent) => {
    const el = document.createElementNS(NS, name);
    for (const k in attrs) el.setAttribute(k, attrs[k]);
    if (parent) parent.appendChild(el);
    return el;
  };
  // リサイズしても形が変わらないよう、固定シードの乱数を使う
  let seed = 7;
  const rnd = () => { seed = (seed * 16807) % 2147483647; return (seed - 1) / 2147483646; };
  const range = (a, b) => a + rnd() * (b - a);

  const defs = () => `
    <defs>
      <linearGradient id="bark" x1="0" x2="1">
        <stop offset="0" stop-color="#1e1524"/><stop offset=".45" stop-color="#4a3448"/><stop offset="1" stop-color="#1a1220"/>
      </linearGradient>
      <radialGradient id="petalG" cx=".5" cy=".8" r=".9">
        <stop offset="0" stop-color="#fff4f7"/><stop offset=".6" stop-color="#ffc9d8"/><stop offset="1" stop-color="#f19ab4"/>
      </radialGradient>
      <radialGradient id="haloG">
        <stop offset="0" stop-color="#f4a9bf" stop-opacity=".45"/><stop offset="1" stop-color="#f4a9bf" stop-opacity="0"/>
      </radialGradient>
      <g id="fl">
        ${[0, 72, 144, 216, 288].map(r => `<path transform="rotate(${r})" d="M0 0 C-4.5 -3 -4.5 -9 -1.6 -11 L0 -9.6 L1.6 -11 C4.5 -9 4.5 -3 0 0Z" fill="url(#petalG)"/>`).join('')}
        <circle r="1.8" fill="#e0567c"/>
      </g>
    </defs>`;

  // 花を1輪置く（外側で位置、内側で咲くアニメーション、さらに内側で向きと大きさ）
  const flower = (parent, x, y, scale, delay) => {
    const pos = make('g', { transform: `translate(${x.toFixed(1)} ${y.toFixed(1)})` }, parent);
    const bloom = make('g', { class: 'bloom', style: `transition-delay:${delay.toFixed(2)}s` }, pos);
    make('use', { href: '#fl', transform: `rotate(${range(0, 72).toFixed(0)}) scale(${scale.toFixed(2)})` }, bloom);
  };
  const cluster = (parent, x, y, n, spread, base, delay) => {
    make('circle', { class: 'halo', cx: x, cy: y, r: spread * 2.4, fill: 'url(#haloG)' }, parent);
    for (let i = 0; i < n; i++) {
      flower(parent, x + range(-spread, spread), y + range(-spread, spread * 0.7), base * range(0.7, 1.25), delay + i * 0.05);
    }
  };

  const draw = () => {
    seed = 7;
    const mobile = window.innerWidth < 760;
    const W = grove.clientWidth;
    const H = grove.scrollHeight;
    svg.setAttribute('width', W);
    svg.setAttribute('height', H);
    svg.setAttribute('viewBox', `0 0 ${W} ${H}`);
    svg.innerHTML = defs();

    const g = grove.getBoundingClientRect();
    const boxes = fruits.map(f => {
      const r = f.getBoundingClientRect();
      return { l: r.left - g.left, r: r.right - g.left, t: r.top - g.top, b: r.bottom - g.top };
    });

    const cx = mobile ? 12 : W / 2;
    const top = boxes[0].t - (mobile ? 40 : 110);
    const last = boxes[boxes.length - 1];
    const bottom = Math.min(H, Math.max(last.b, boxes[boxes.length - 2] ? boxes[boxes.length - 2].b : 0) + (mobile ? 30 : 110));
    const xAt = y => cx + (mobile ? 0 : Math.sin(y / 240) * 16);

    // 幹：下が太く、上に向かって細くなる
    const steps = 80, left = [], right = [];
    for (let i = 0; i <= steps; i++) {
      const t = i / steps;
      const y = top + (bottom - top) * t;
      const w = mobile ? 3 + t * 6 : 5 + Math.pow(t, 0.8) * 30 + Math.pow(t, 12) * 50; // 根元を広げる
      left.push(`${(xAt(y) - w / 2).toFixed(1)},${y.toFixed(1)}`);
      right.unshift(`${(xAt(y) + w / 2).toFixed(1)},${y.toFixed(1)}`);
    }
    make('path', { d: `M${left.join(' L')} L${right.join(' L')}Z`, fill: 'url(#bark)' }, svg);

    // 幹のてっぺんの花
    const crown = make('g', { class: 'branch in' }, svg);
    cluster(crown, xAt(top), top, mobile ? 6 : 12, mobile ? 14 : 30, mobile ? 1.1 : 1.5, 0.2);
    if (!mobile) {
      [[-1, 0.9], [1, 0.75]].forEach(([dir, k]) => {
        const bx = xAt(top + 40), by = top + 40;
        const tx = bx + dir * 90 * k, ty = by - 60 * k;
        make('path', { class: 'twig', pathLength: 1, 'stroke-width': 4, style: 'stroke-dashoffset:0', d: `M${bx},${by} Q${bx + dir * 30},${by - 10} ${tx},${ty}` }, crown);
        cluster(crown, tx, ty, 8, 22, 1.25, 0.4);
      });
    }
    // 根元の淡い光
    make('ellipse', { cx: xAt(bottom), cy: bottom, rx: mobile ? 30 : 160, ry: mobile ? 8 : 18, fill: 'url(#haloG)', opacity: 0.6 }, svg);

    boxes.forEach((b, i) => {
      const toLeft = !mobile && i % 2 === 0;
      const ex = toLeft ? b.r : b.l;
      const ey = b.t + (mobile ? 46 : 74);
      const sy = ey + (mobile ? 36 : 150);
      const sx = xAt(sy);
      const dx = ex - sx;

      const branch = make('g', { class: 'branch', 'data-i': i }, svg);
      if (fruits[i].classList.contains('in')) branch.classList.add('in');

      const limb = make('path', {
        class: 'limb', pathLength: 1, 'stroke-width': mobile ? 4 : 9,
        d: `M${sx},${sy} C${sx + dx * 0.35},${sy - 12} ${ex - dx * 0.4},${ey + 46} ${ex},${ey}`
      }, branch);
      const len = limb.getTotalLength();

      // 枝の途中から上へ伸びる小枝
      if (!mobile) {
        const p = limb.getPointAtLength(len * 0.5);
        const tx = p.x + dx * 0.18, ty = p.y - range(70, 110);
        make('path', {
          class: 'twig', pathLength: 1, 'stroke-width': 4,
          d: `M${p.x},${p.y} Q${p.x + dx * 0.04},${ty + 30} ${tx},${ty}`
        }, branch);
        cluster(branch, tx, ty, 7, 18, 1.15, 0.9);
      }

      // 枝に沿って咲く花
      const n = mobile ? 3 : 7;
      for (let k = 0; k < n; k++) {
        const t = 0.3 + (k / n) * 0.62;
        const p = limb.getPointAtLength(len * t);
        flower(branch, p.x + range(-8, 8), p.y + range(-12, 6), (mobile ? 0.8 : 1.05) * range(0.8, 1.2), 0.4 + t * 0.7);
      }
      // 実（パネル）の付け根
      cluster(branch, ex, ey, mobile ? 4 : 8, mobile ? 10 : 20, mobile ? 0.9 : 1.25, 1.0);
    });
  };

  const reveal = el => {
    el.classList.add('in');
    const br = svg.querySelector(`.branch[data-i="${fruits.indexOf(el)}"]`);
    if (br) br.classList.add('in');
  };

  draw();
  if (reduce) fruits.forEach(reveal);
  else {
    const io = new IntersectionObserver(entries => {
      entries.forEach(e => { if (e.isIntersecting) { reveal(e.target); io.unobserve(e.target); } });
    }, { threshold: 0.2 });
    fruits.forEach(f => io.observe(f));
  }

  let timer;
  window.addEventListener('resize', () => { clearTimeout(timer); timer = setTimeout(draw, 150); });
  window.addEventListener('load', draw);
  if (document.fonts) document.fonts.ready.then(draw);

  // 夜空に舞う花びら
  const petals = document.getElementById('nightPetals');
  if (petals && !reduce) {
    const count = window.innerWidth < 760 ? 14 : 26;
    const r = (a, b) => Math.random() * (b - a) + a;
    for (let i = 0; i < count; i++) {
      const p = document.createElement('span');
      p.className = 'petal';
      const t = r(10, 20);
      p.style.setProperty('--x', `${r(0, 100)}%`);
      p.style.setProperty('--s', `${r(8, 15)}px`);
      p.style.setProperty('--t', `${t}s`);
      p.style.setProperty('--delay', `${-r(0, t)}s`);
      p.style.setProperty('--drift', `${r(-120, 180)}px`);
      p.innerHTML = '<i></i>';
      petals.appendChild(p);
    }
  }
})();
