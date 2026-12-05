/* The opening journey: a corridor built from her words, flown through by scrolling.
   Walls, floor and ceiling are lines of text; her name, her line and a doorway hang in
   the air along the path. Plain CSS 3D: one perspective, camera = moving everything else.

   Journey.build(root, {first, last, meta, words:[{t, lean}], tags, gate:{cue, label}})
   → { set(p 0..1), look(x, y -1..1), size(), destroy() } */
(() => {
  const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const clamp = (v, a = 0, b = 1) => Math.min(b, Math.max(a, v));

  // where her words hang, as fractions of the corridor's width/height
  // side (-1 left of the path, 1 right) and height; neighbours never share a side, so they can't overlap
const SPOTS = [[-1, -.1], [1, .1], [-1, .17], [1, -.15], [-1, .03], [1, .19], [-1, -.19], [1, -.02]];

  function build(root, o) {
    root.innerHTML = '';
    const world = el('div', 'j-world'), cam = el('div', 'j-cam'), tube = el('div', 'j-tube'), path = el('div', 'j-path');
    cam.append(tube, path); world.append(cam); root.append(world);

    let W, H, P, L, items = [], walls = [], D = 0, cur = 0, lx = 0, ly = 0, tx = 0, ty = 0, raf = 0;

    const tagRun = k => { const t = o.tags.slice(k % o.tags.length).concat(o.tags.slice(0, k % o.tags.length)); return t.map((w, i) => `<span${(i + k) % 3 === 1 ? ' class="i"' : ''}>${esc(w)}</span>`).join(''); };

    function layout() {
      W = root.clientWidth; H = root.clientHeight;
      P = W < 700 ? 520 : 760;                 // perspective: shorter on phones = a steeper corridor
      L = W < 700 ? 2600 : 3600;               // how far down the corridor we can see
      world.style.perspective = P + 'px';
      tube.innerHTML = ''; path.innerHTML = ''; items = []; walls = [];
      // the corridor is a square as wide as the screen's diagonal, so it can turn without showing its edges
      const T = Math.hypot(W, H);

      // four walls. Each is a plane whose long side runs into the distance; its text slides toward us.
      const rowsSide = 6, rowsFlat = 9;
      const side = (cls, tf, origin, w, h, dir) => {
        const p = el('div', 'j-wall ' + cls);
        Object.assign(p.style, { width: w + 'px', height: h + 'px', transformOrigin: origin, transform: tf });
        const inner = el('div', 'j-in');
        p.append(inner); tube.append(p);
        walls.push({ inner, dir, p });
        return inner;
      };
      const fsSide = T / rowsSide * .78, fsFlat = T / 9;
      // left: plane x runs into the screen
      const lw = side('is-l', `translate3d(${-T / 2}px, ${-T / 2}px, 0) rotateY(90deg)`, '0 50%', L, T, 'x-');
      // right: mirrored so it reads from the inside
      const rw = side('is-r', `translate3d(${T / 2 - L}px, ${-T / 2}px, 0) rotateY(-90deg)`, '100% 50%', L, T, 'x+');
      // floor and ceiling: rows of words across the corridor, coming at us
      const fw = side('is-f', `translate3d(${-T / 2}px, ${T / 2 - L}px, 0) rotateX(90deg)`, '50% 100%', T, L, 'y+');
      const cw = side('is-c', `translate3d(${-T / 2}px, ${-T / 2}px, 0) rotateX(-90deg)`, '50% 0', T, L, 'y-');

      // side walls: horizontal rows, a long run of tags in each
      [lw, rw].forEach((inner, s) => {
        inner.classList.add('is-rows');
        for (let r = 0; r < rowsSide; r++) {
          const row = el('div', 'j-row' + ((r + s) % 4 === 2 ? ' is-hot' : ''));
          row.style.height = T / rowsSide + 'px'; row.style.fontSize = fsSide + 'px';
          row.innerHTML = `<div class="j-unit">${tagRun(r + s * 2)}</div>`;
          inner.append(row);
        }
      });
      // measure one unit of the pattern, then repeat it far enough to cover the wall + one period
      const unit = lw.querySelector('.j-unit');
      const uw = unit.getBoundingClientRect().width || 800;
      const copies = Math.ceil((L + uw) / uw) + 1;
      [lw, rw].forEach(inner => inner.querySelectorAll('.j-row').forEach(row => { row.innerHTML = row.innerHTML.repeat(copies); }));
      walls[0].period = walls[1].period = uw;
      // floor/ceiling: one line of tags per row, rows repeat with a fixed period
      const rowH = fsFlat * 1.5, per = rowH * o.tags.length;
      [fw, cw].forEach((inner, s) => {
        const n = Math.ceil((L + per) / rowH) + 1;
        let html = '';
        for (let r = 0; r < n; r++) html += `<div class="j-line${(r + s) % 5 === 3 ? ' is-hot' : ''}" style="height:${rowH}px;font-size:${fsFlat}px">${tagRun(r % o.tags.length)}</div>`;
        inner.innerHTML = html;
      });
      walls[2].period = walls[3].period = per;
      if (walls[1]) walls[1].inner.style.left = -uw + 'px';
      if (walls[2]) walls[2].inner.style.top = -per + 'px';

      // a dark far end swallows the corridor
      const end = el('div', 'j-end');
      Object.assign(end.style, { width: T * 1.02 + 'px', height: T * 1.02 + 'px', transform: `translate3d(-50%, -50%, ${-L + 4}px)` });
      tube.append(end);

      // things hanging in the air, at depth d along the path
      const S = Math.min(H, W * 1.25);
      let d = 520;
      add(`<span class="j-name">${esc(o.first)}</span>`, -.2, -.1, d, S * .3, 'is-name');
      add(`<span class="j-name is-last">${esc(o.last)}</span>`, .19, .13, d + 60, S * .3, 'is-name');
      d += 1500;
      o.words.forEach((w, i) => {
        const [side, y] = SPOTS[i % SPOTS.length];
        const it = add(`<span class="j-word${w.lean ? ' is-lean' : ''}">${esc(w.t)}</span>`, side * .03, y, d, S * (w.lean ? .27 : .21), 'is-word');
        it.ax = side < 0 ? '-100%' : '0%';   // left words end at the path, right words start at it
        d += W < 700 ? 420 : 520;
      });
      // the doorway at the end leads into the first section
      d += 500;
      const gate = add(`<div class="j-gate" style="width:${W * .62}px;height:${H * .7}px"><span class="j-gate__cue">${esc(o.gate.cue)}</span><span class="j-gate__label">${esc(o.gate.label)}</span></div>`, 0, 0, d, 0, 'is-gate');
      gate.fixed = true;
      D = d + 160;
      set(cur, true);
    }

    function add(html, x, y, d, fs, cls) {
      const n = el('div', 'j-item ' + cls);
      n.innerHTML = html;
      if (fs) n.style.fontSize = fs + 'px';
      path.append(n);
      const it = { n, x: x * W, y: y * H, d };
      items.push(it);
      return it;
    }

    // p: 0..1 along the whole journey
    function set(p, force) {
      cur = p;
      const z = p * D;
      // the corridor slowly turns as you travel (the words in the air stay upright)
      tube.style.transform = `rotateZ(${p * -38}deg)`;
      for (const w of walls) {
        const s = ((z % w.period) + w.period) % w.period;
        w.inner.style.transform = w.dir === 'x-' ? `translate3d(${-s}px,0,0)` : w.dir === 'x+' ? `translate3d(${s}px,0,0)` : w.dir === 'y+' ? `translate3d(0,${s}px,0)` : `translate3d(0,${-s}px,0)`;
      }
      for (const it of items) {
        const dist = it.d - z;                          // how far ahead of us it is
        const far = clamp((L * .5 - dist) / (L * .22)); // out of the dark
        const near = clamp((dist - 30) / (it.fixed ? 120 : 240)); // gone as we pass it
        const o = far * near;
        if (o <= 0.001) { if (it.vis !== false || force) { it.n.style.visibility = 'hidden'; it.vis = false; } continue; }
        if (it.vis === false || force) { it.n.style.visibility = ''; it.vis = true; }
        it.n.style.opacity = o.toFixed(3);
        it.n.style.transform = `translate3d(${it.x}px,${it.y}px,${-dist}px) translate(${it.ax || '-50%'},-50%)`;
        it.n.classList.toggle('is-close', dist < L * .28);
      }
    }

    // the head turns a little toward the pointer
    function look(x, y) { tx = x; ty = y; if (!raf) raf = requestAnimationFrame(tick); }
    function tick() {
      lx += (tx - lx) * .07; ly += (ty - ly) * .07;
      cam.style.transform = `rotateY(${lx * 5}deg) rotateX(${-ly * 4}deg)`;
      raf = Math.abs(tx - lx) + Math.abs(ty - ly) > .001 ? requestAnimationFrame(tick) : 0;
    }

    layout();
    return { set, look, size: layout, get length() { return D; }, destroy() { cancelAnimationFrame(raf); root.innerHTML = ''; } };
  }

  function el(tag, cls) { const n = document.createElement(tag); n.className = cls; return n; }
  window.Journey = { build };
})();
