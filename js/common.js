/* Tinna Tynes — small things the site, the programmes and the press kit share.
   TTC.video(url)   → how to play a YouTube / Vimeo / file link ({ src } for a player, { file } for a video file)
   TTC.pickLang(d)  → 'en' or 'is': ?lang=en|is (remembered), else the last choice, else Icelandic;
                      English only when it is switched on in the admin (meta.english)
   TTC.localize(d)  → in English, every field "x_en" that has words replaces "x" (texts and lists)
   TTC.holiday(day) → is 'YYYY-MM-DD' a public holiday in Iceland (nobody books a chat on Christmas Eve)
   TTC.credit(c)    → a name in the credits, as a link when it has one (https://… or an Instagram @name)
   TTC.script(w)    → the excerpt from the script a work shows, or ''
   TTC.count(src, page) → one visit, counted by her script (no cookies, nothing about the visitor) */
(function () {
  const Q = new URLSearchParams(location.search);

  function video(u) {
    try {
      const x = new URL(String(u || '').trim()), h = x.hostname.replace(/^(www|m)\./, '');
      let id = '';
      if (h === 'youtu.be') id = x.pathname.slice(1).split('/')[0];
      else if (/(^|\.)youtube(-nocookie)?\.com$/.test(h)) id = x.searchParams.get('v') || (x.pathname.match(/\/(embed|shorts|live)\/([\w-]{6,})/) || [])[2] || '';
      if (id) return { src: `https://www.youtube-nocookie.com/embed/${id}?rel=0&modestbranding=1&playsinline=1`, thumb: `https://i.ytimg.com/vi/${id}/hqdefault.jpg` };
      if (/(^|\.)vimeo\.com$/.test(h)) {
        const m = x.pathname.match(/\/(?:video\/)?(\d+)(?:\/([\da-f]+))?/i);
        if (m) { const hash = m[2] || x.searchParams.get('h'); return { src: `https://player.vimeo.com/video/${m[1]}?dnt=1${hash ? '&h=' + hash : ''}` }; }
      }
      if (/\.(mp4|webm|mov|m4v)$/i.test(x.pathname)) return { file: x.href };
    } catch (e) { }
    return null;
  }

  function pickLang(d) {
    const on = !!(d && d.meta && d.meta.english);
    let l = (Q.get('lang') || '').toLowerCase();
    if (l === 'en' || l === 'is') { try { localStorage.setItem('tt.lang', l); } catch (e) { } }
    else { try { l = localStorage.getItem('tt.lang') || ''; } catch (e) { l = ''; } }
    return on && l === 'en' ? 'en' : 'is';
  }
  function setLang(l) { try { localStorage.setItem('tt.lang', l); } catch (e) { } }

  const filled = v => (Array.isArray(v) ? v.some(x => String(x || '').trim()) : v != null && String(v).trim() !== '');
  function localize(d, lang) {
    if (lang !== 'en') return d;
    const walk = o => {
      if (Array.isArray(o)) return o.map(walk);
      if (!o || typeof o !== 'object') return o;
      const r = {};
      for (const k of Object.keys(o)) {
        if (/_en$/.test(k)) continue;
        const en = o[k + '_en'];
        r[k] = filled(en) ? walk(en) : walk(o[k]);
      }
      return r;
    };
    return walk(d);
  }

  // a visit, counted: the page and where it came from (just the site's name), nothing else.
  // Not counted: the admin, its preview, her own browsers (switched off in the admin), robots.
  function count(src, page) {
    try {
      if (!src || Q.has('preview') || localStorage.getItem('tt.nocount') === '1' || navigator.webdriver) return;
      const key = 'tt.c:' + page; if (sessionStorage.getItem(key)) return; sessionStorage.setItem(key, '1');
      let ref = ''; try { const r = new URL(document.referrer); if (r.host !== location.host) ref = r.host.replace(/^www\./, ''); } catch (e) { }
      const body = JSON.stringify({ a: 'hit', p: page, r: ref, m: matchMedia('(max-width: 860px)').matches ? 's' : 't', l: document.documentElement.lang || 'is' });
      setTimeout(() => { if (navigator.sendBeacon) navigator.sendBeacon(src, new Blob([body], { type: 'text/plain;charset=utf-8' })); else fetch(src, { method: 'POST', body, keepalive: true, headers: { 'Content-Type': 'text/plain;charset=utf-8' } }).catch(() => { }); }, 1500);
    } catch (e) { }
  }

  // iPhone Safari ignores "no zoom" in the viewport tag: the pinch is stopped here (not on the printable CV page)
  if (!/\/(kynning|ferilskra)\//.test(location.pathname)) ['gesturestart', 'gesturechange'].forEach(t => document.addEventListener(t, e => e.preventDefault(), { passive: false }));

  /* Iceland's public holidays, worked out from the year (Easter and all that follows it); 24 and 31 December
     are holidays from one o'clock, and count as whole days here */
  const HOLY = {};
  function holidays(y) {
    if (HOLY[y]) return HOLY[y];
    const day = (m, d) => new Date(Date.UTC(y, m - 1, d)), plus = (d, n) => new Date(d.getTime() + n * 864e5);
    const a = y % 19, b = Math.floor(y / 100), c = y % 100, h = (19 * a + b - Math.floor(b / 4) - Math.floor((b - Math.floor((b + 8) / 25) + 1) / 3) + 15) % 30;
    const l = (32 + 2 * (b % 4) + 2 * Math.floor(c / 4) - h - (c % 4)) % 7, m = Math.floor((a + 11 * h + 22 * l) / 451), n = h + l - 7 * m + 114;
    const easter = day(Math.floor(n / 31), (n % 31) + 1);
    const next = (from, wd) => plus(from, (wd - from.getUTCDay() + 7) % 7);
    return HOLY[y] = new Set([
      day(1, 1), plus(easter, -3), plus(easter, -2), easter, plus(easter, 1),
      next(day(4, 19), 4),                                        // sumardagurinn fyrsti: the first Thursday after 18 April
      day(5, 1), plus(easter, 39), plus(easter, 49), plus(easter, 50), day(6, 17),
      next(day(8, 1), 1),                                         // frídagur verslunarmanna: the first Monday in August
      day(12, 24), day(12, 25), day(12, 26), day(12, 31),
    ].map(d => d.toISOString().slice(0, 10)));
  }
  const holiday = key => holidays(+String(key).slice(0, 4)).has(String(key).slice(0, 10));

  const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  function credit(c) {
    const s = String(c.link || '').trim(), at = s.match(/^@([\w.]{1,30})$/);
    let u = at ? 'https://www.instagram.com/' + at[1] + '/' : '';
    if (!u) try { const x = new URL(s); if (/^https?:$/.test(x.protocol)) u = x.href; } catch (e) { }
    return u ? `<a class="who" href="${esc(u)}" target="_blank" rel="noopener">${esc(c.name || '')}</a>` : esc(c.name || '');
  }
  const script = w => (w && w.script && w.script.on === true ? String(w.script.text || '').trim() : '');

  // the calm version, once chosen on the front page, holds on the inner pages too
  try { if (localStorage.getItem('tt.calm') === '1') document.documentElement.classList.add('calm'); } catch (e) { }

  window.TTC = { video, pickLang, setLang, localize, count, holiday, credit, script };
})();
