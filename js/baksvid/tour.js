/* Baksviðs — the welcome tour: the first time she opens the room, a few short steps that point at the real buttons.
   A light falls on one thing at a time (the rest dims), a small card beside it says what it is.
   → / Enter: next · ← : back · Esc or "Sleppa": stop. It can be taken again from the ⋯ menu.
   steps: [{ at: selector | () => element | null (a card in the middle), title, text, before?: () => void }] */
import { h, L } from './ui.js?v=20261210zl';

export function runTour(steps, { done = () => { } } = {}) {
  // a step whose button this screen does not show (it lives in a menu here) is left out
  steps = steps.filter(s => !s.at || typeof s.at === 'function' || (el => el && (el.offsetParent || el.closest('.bs-side')))(document.querySelector(s.at)));
  let i = 0, ended = false;
  const light = h('div', { class: 'bs-tour__light', 'aria-hidden': 'true' });
  const dim = h('div', { class: 'bs-tour__dim', 'aria-hidden': 'true' });
  const card = h('div', { class: 'bs-tour__card', role: 'dialog', 'aria-modal': 'true', 'aria-live': 'polite' });
  document.body.append(dim, light, card);
  const visible = el => { if (!el) return false; const r = el.getBoundingClientRect(); return r.width > 4 && r.height > 4 && getComputedStyle(el).visibility !== 'hidden' && r.bottom > 0 && r.top < innerHeight; };
  const target = s => !s.at ? null : typeof s.at === 'function' ? s.at() : document.querySelector(s.at);

  function place() {
    const s = steps[i], el = target(s);
    if (!visible(el)) {
      light.hidden = true; dim.hidden = false; card.classList.add('is-mid');
      card.style.left = card.style.top = ''; return;
    }
    dim.hidden = true; light.hidden = false; card.classList.remove('is-mid');
    const b = el.getBoundingClientRect(), pad = 6;
    // only the part that is on screen (a long page runs past the window)
    const top0 = Math.max(b.top, pad + 2), bot0 = Math.min(b.bottom, innerHeight - pad - 2);
    const r = { left: b.left, right: b.right, width: b.width, top: top0, bottom: bot0, height: Math.max(0, bot0 - top0) };
    Object.assign(light.style, { left: r.left - pad + 'px', top: r.top - pad + 'px', width: r.width + pad * 2 + 'px', height: r.height + pad * 2 + 'px' });
    // the card: below the thing if there is room, else above, else beside it; always inside the window
    const w = card.offsetWidth, ch = card.offsetHeight, gap = 14;
    let top = r.bottom + pad + gap, left = r.left + r.width / 2 - w / 2;
    if (top + ch > innerHeight - 10) top = r.top - pad - gap - ch;
    if (top < 10) { top = Math.max(10, Math.min(innerHeight - ch - 10, r.top + r.height / 2 - ch / 2)); left = r.right + pad + gap + w < innerWidth - 10 ? r.right + pad + gap : r.left - pad - gap - w; }
    // a thing that fills the screen (the page on a tablet) and no room beside it: the card rests at its foot
    if (left < 10 && r.left - pad - gap - w < 10 && r.right + pad + gap + w > innerWidth - 10) { left = innerWidth / 2 - w / 2; top = innerHeight - ch - 24; }
    card.style.left = Math.max(10, Math.min(innerWidth - w - 10, left)) + 'px';
    card.style.top = Math.max(10, Math.min(innerHeight - ch - 10, top)) + 'px';
  }
  function go(n) {
    if (n < 0) return;
    if (n >= steps.length) return end();
    i = n;
    const s = steps[i];
    try { s.before && s.before(); } catch { }
    const last = i === steps.length - 1;
    card.replaceChildren(
      h('p', { class: 'bs-tour__n mono' }, `${i + 1} / ${steps.length}`),
      h('h3', {}, s.title),
      ...[].concat(s.text).map(t => h('p', {}, t)),
      h('div', { class: 'bs-tour__acts' },
        !last ? h('button', { class: 'bs-link', type: 'button', onclick: end }, L('Sleppa', 'Skip')) : h('span'),
        h('span', { class: 'bs-row' },
          i > 0 ? h('button', { class: 'bs-btn', type: 'button', onclick: () => go(i - 1) }, L('Til baka', 'Back')) : null,
          h('button', { class: 'bs-btn is-main', type: 'button', onclick: () => go(i + 1) }, last ? L('Byrjum', 'Let’s begin') : i === 0 ? L('Sýndu mér', 'Show me') : L('Áfram', 'Next')))));
    // after the view has changed (a room, a view), and once more when fonts and layout have settled
    requestAnimationFrame(() => { place(); card.querySelector('.is-main').focus(); });
    setTimeout(place, 250);
  }
  const key = e => {
    if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); end(); }
    else if (e.key === 'ArrowRight') { e.preventDefault(); e.stopPropagation(); go(i + 1); }
    else if (e.key === 'ArrowLeft') { e.preventDefault(); e.stopPropagation(); go(i - 1); }
  };
  const block = e => { if (!card.contains(e.target)) { e.preventDefault(); e.stopPropagation(); } };
  function end() {
    if (ended) return; ended = true;
    removeEventListener('keydown', key, true); removeEventListener('resize', place); removeEventListener('pointerdown', block, true);
    dim.remove(); light.remove(); card.remove();
    done();
  }
  addEventListener('keydown', key, true); addEventListener('resize', place); addEventListener('pointerdown', block, true);
  go(0);
  return { end };
}
