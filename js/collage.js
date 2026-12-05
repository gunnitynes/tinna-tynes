/* Free picture layout ("Frjálst"), shared by the site and the admin.
   Each picture keeps pos = { x, y, w, r, z }: left, top and width in percent of the board's
   width (so the whole arrangement scales with the screen), r = height / width of the picture,
   z = stacking order. Pictures without a place get one in a loose three-column collage below
   the ones that have. */
(function () {
  const COL = [{ x: 3, w: 30, dy: 0 }, { x: 38, w: 25, dy: 9 }, { x: 68, w: 29, dy: 3 }];
  const bottom = p => p.y + p.w * p.r;
  function place(items) {
    const out = items.map(it => (it.pos && isFinite(it.pos.x) ? { r: .75, z: 1, ...it.pos } : null));
    const base = out.reduce((m, p) => (p ? Math.max(m, bottom(p) + 5) : m), 0);
    const cols = COL.map(c => base + c.dy);
    let k = 0;
    out.forEach((p, i) => {
      if (p) return;
      const r = (items[i].pos && items[i].pos.r) || .75;
      const c = k % 3, C = COL[c]; k++;
      out[i] = { x: C.x, y: cols[c], w: C.w, r, z: 1 };
      cols[c] += C.w * r + 5;
    });
    return out.map(p => ({ ...p, w: Math.min(100, Math.max(6, p.w)), x: Math.min(100 - Math.min(100, p.w), Math.max(0, p.x)), y: Math.max(0, p.y) }));
  }
  const height = ps => ps.reduce((m, p) => Math.max(m, bottom(p)), 0);
  window.Collage = { place, height };
})();
