/* Tinna Tynes — small things the site, the programmes and the press kit share.
   TTC.video(url)   → how to play a YouTube / Vimeo / file link ({ src } for a player, { file } for a video file)
   TTC.pickLang(d)  → 'en' or 'is': ?lang=en|is (remembered), else the last choice, else Icelandic;
                      English only when it is switched on in the admin (meta.english)
   TTC.localize(d)  → in English, every field "x_en" that has words replaces "x" (texts and lists)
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

  window.TTC = { video, pickLang, setLang, localize, count };
})();
