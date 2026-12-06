/* Tinna Tynes — a programme (leikskrá) for one work: leikskra/?v=slug
   Everything comes from data/site.json → work.items[].programme; the next performance and the
   guestbook come from her Google script. ?preview = admin live preview (drafts by postMessage).
   The audience reaches it from a QR code in the theatre, or from the site. */
(() => {
  const Q = new URLSearchParams(location.search);
  const PREVIEW = Q.has('preview');
  const $ = (s, r = document) => r.querySelector(s);
  const $$ = (s, r = document) => [...r.querySelectorAll(s)];
  const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const rich = s => esc(s).replace(/\*([^*]+)\*/g, '<em>$1</em>');
  const plain = s => String(s || '').replace(/\*/g, '');
  const paras = s => String(s || '').split(/\n\s*\n/).map(p => p.trim()).filter(Boolean).map(p => `<p>${rich(p).replace(/\n/g, '<br>')}</p>`).join('');
  const SLUG_MAP = { 'þ': 'th', 'æ': 'ae', 'ð': 'd', 'ö': 'o', 'á': 'a', 'é': 'e', 'í': 'i', 'ó': 'o', 'ú': 'u', 'ý': 'y' };
  const slug = s => String(s || '').toLowerCase().replace(/\*/g, '').replace(/[þæðöáéíóúý]/g, c => SLUG_MAP[c]).normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 60);
  const progSlug = i => (i.programme && i.programme.slug) || slug(i.title);
  const scriptUrl = d => { const u = ((d.google || {}).script || '').trim(); return /^https:\/\/script\.google\.com\/macros\/s\/[\w-]+\/exec$/.test(u) ? u : ''; };
  const at = s => Date.parse(String(s) + (/[zZ]|[+-]\d\d:?\d\d$/.test(String(s)) ? '' : 'Z'));   // Iceland: UTC
  const NU = (() => { const t = Q.get('nu') ? at(Q.get('nu')) : NaN; return isFinite(t) ? t - Date.now() : 0; })();
  const now = () => Date.now() + NU;
  const DAYS = ['sunnudagur', 'mánudagur', 'þriðjudagur', 'miðvikudagur', 'fimmtudagur', 'föstudagur', 'laugardagur'];
  const MONTHS = ['janúar', 'febrúar', 'mars', 'apríl', 'maí', 'júní', 'júlí', 'ágúst', 'september', 'október', 'nóvember', 'desember'];
  const when = ms => { const d = new Date(ms); return `${DAYS[d.getUTCDay()]} ${d.getUTCDate()}. ${MONTHS[d.getUTCMonth()]} · kl. ${String(d.getUTCHours()).padStart(2, '0')}:${String(d.getUTCMinutes()).padStart(2, '0')}`; };
  const seatsText = n => `${n} ${n % 10 === 1 && n % 100 !== 11 ? 'sæti laust' : 'sæti laus'}`;
  let DATA = null, WORK = null, SLUG = Q.get('v') || '', born = Date.now();

  function theme(d) {
    const th = d.theme || {}, root = document.documentElement.style;
    if (th.accent) root.setProperty('--accent', th.accent);
    if (th.ink) root.setProperty('--ink', th.ink);
    if (th.paper) root.setProperty('--paper', th.paper);
    document.body.classList.add('type-' + (th.type || 'serif'));
    document.body.classList.toggle('no-grain', th.grain === false);
    $('meta[name=robots]').content = (d.meta || {}).indexable ? 'index,follow' : 'noindex';
  }

  function render(d) {
    DATA = d; theme(d);
    const h = d.hero || {}, name = `${h.first || ''} ${h.last || ''}`.trim() || 'Tinna Tynes';
    $('#home').textContent = name; $('#pgYear').textContent = `© ${new Date().getFullYear()} ${name}`;
    const works = ((d.work || {}).items || []).filter(i => i && i.title && i.programme && i.programme.on);
    WORK = works.find(i => progSlug(i) === SLUG) || null;
    const pg = $('#pg');
    if (!WORK) {
      document.title = `Leikskrár — ${name}`;
      pg.innerHTML = `<section class="pg-cover pg-cover--list"><p class="mono pg-kicker">Leikskrár</p>
        <h1 class="pg-title">${works.length ? 'Veldu <em>sýningu</em>' : 'Engin <em>leikskrá</em> hér'}</h1>
        ${works.length ? `<ul class="pg-index">${works.filter(i => !i.hidden).map(i => `<li><a href="?v=${encodeURIComponent(progSlug(i))}"><span class="mono">${esc(i.year)}</span><b>${rich(i.title)}</b><i>→</i></a></li>`).join('')}</ul>` : `<p class="pg-lead"><a class="pg-link" href="../">Á vefinn →</a></p>`}</section>`;
      return;
    }
    const w = WORK, p = w.programme || {};
    document.title = `${plain(w.title)} — Leikskrá — ${name}`;
    $('meta[property="og:title"]').content = `${plain(w.title)} — leikskrá`;
    // pictures saved by the admin are paths from the site's root; this page lives one folder down
    const photos = (p.photos || []).filter(Boolean).map(s => /^(https?:|data:|\/)/.test(s) ? s : '../' + s);
    if (photos[0]) $('meta[property="og:image"]').content = new URL(photos[0], location.href).href;
    const credits = (p.credits || []).filter(c => c && (c.role || c.name));
    pg.innerHTML = `
      <section class="pg-cover">
        <p class="mono pg-kicker"><span>Leikskrá</span>${w.year ? `<span>${esc(w.year)}</span>` : ''}</p>
        <h1 class="pg-title">${rich(w.title)}</h1>
        <p class="pg-sub">${[w.place].filter(Boolean).map(esc).join(' · ')}</p>
        <div class="pg-next" id="pgNext"></div>
        <a class="pg-down mono" href="#texti">Lesa ↓</a>
      </section>
      ${p.text ? `<section class="pg-text" id="texti">${paras(p.text)}</section>` : '<span id="texti"></span>'}
      ${photos.length ? `<section class="pg-photos">${photos.map((s, k) => `<figure class="pg-ph pg-ph--${k % 3}"><img src="${esc(s)}" alt="" loading="lazy"></figure>`).join('')}</section>` : ''}
      ${credits.length ? `<section class="pg-credits"><h2 class="pg-h2">Aðstandendur</h2>
        <ol class="pg-roll">${credits.map(c => `<li><span class="mono">${esc(c.role)}</span><b>${esc(c.name)}</b></li>`).join('')}</ol></section>` : ''}
      ${w.link ? `<p class="pg-more"><a class="pill" href="${esc(w.link)}" target="_blank" rel="noopener">Nánar um verkið ↗</a></p>` : ''}
      ${scriptUrl(d) && p.guestbook !== false ? `<section class="pg-gb" id="gestabok">
        <h2 class="pg-h2">Orð úr <em>salnum</em></h2>
        <p class="pg-gb__intro">${esc(p.guestbookText || 'Hvað situr eftir? Orð, mynd í huganum, spurning — skildu það eftir hér.')}</p>
        <form class="pg-gb__form" id="gbForm" novalidate>
          <label class="pg-gb__words"><span class="mono">Orðin þín</span><textarea name="words" rows="3" maxlength="400" required></textarea></label>
          <label><span class="mono">Nafn <em>(má sleppa)</em></span><input name="name" maxlength="60" autocomplete="name"></label>
          <input name="website" tabindex="-1" autocomplete="off" class="hp" aria-hidden="true">
          <div class="pg-gb__row"><button class="pill" type="submit">Skilja eftir</button><p class="pg-gb__msg mono" aria-live="polite"></p></div>
        </form>
        <div class="pg-wall" id="gbWall"><p class="mono pg-gb__wait">Sæki orðin…</p></div>
      </section>` : ''}`;
    reveal(); nextShow(); guestbook();
    if (location.hash) { const t = document.getElementById(location.hash.slice(1)); if (t) setTimeout(() => t.scrollIntoView(), 60); }
  }

  // things arrive as they come into view (credits roll by CSS where the browser can)
  function reveal() {
    const io = new IntersectionObserver(es => es.forEach(e => { if (e.isIntersecting) { e.target.classList.add('in'); io.unobserve(e.target); } }), { rootMargin: '0px 0px -8% 0px' });
    $$('.pg-text p, .pg-ph, .pg-h2, .pg-gb__intro, .pg-gb__form').forEach(el => io.observe(el));
  }

  // the next performance (or this one, if it is on now), from her calendar
  function nextShow() {
    const src = scriptUrl(DATA), box = $('#pgNext'); if (!src || !box) return;
    fetch(src + '?a=events').then(r => r.json()).then(j => {
      if (!j || !j.ok) return;
      const mine = j.events.filter(e => !e.allDay && (e.prog === SLUG || slug(e.title) === SLUG || slug(e.title).startsWith(SLUG + '-')) && at(e.end) > now())
        .sort((a, b) => at(a.start) - at(b.start));
      if (!mine.length) return;
      const e = mine[0], live = at(e.start) <= now();
      const left = e.seats > 0 ? (e.left > 0 ? seatsText(e.left) : 'Uppselt') : '';
      box.innerHTML = `<span class="mono pg-next__k">${live ? '● Í gangi núna' : mine.length > 1 ? `Næsta sýning · ${mine.length} á dagskrá` : 'Næsta sýning'}</span>
        <span class="pg-next__when">${when(at(e.start))}</span>
        <span class="mono pg-next__meta">${[e.place, left].filter(Boolean).map(esc).join(' · ')}</span>
        ${!live && e.seats > 0 && e.left > 0 ? `<a class="pill pg-next__go" href="../#events">Taka frá sæti →</a>` : ''}`;
      box.classList.add('in');
    }).catch(() => { });
  }

  /* the guestbook: words the audience leaves, shown as a wall; the newest stand out */
  function guestbook() {
    const src = scriptUrl(DATA), wall = $('#gbWall'), f = $('#gbForm'); if (!src || !wall) return;
    const draw = list => {
      if (!list.length) { wall.innerHTML = `<p class="pg-gb__none">Veggurinn er enn auður. Þín orð geta orðið þau fyrstu.</p>`; return; }
      wall.innerHTML = list.map((e, k) => {
        const n = String(e.words).length, size = n < 40 ? 'xl' : n < 110 ? 'l' : n < 220 ? 'm' : 's';
        return `<figure class="gb gb--${size}${k < 3 ? ' gb--new' : ''}"><blockquote>${esc(e.words)}</blockquote>${e.name ? `<figcaption class="mono">${esc(e.name)}</figcaption>` : ''}</figure>`;
      }).join('');
      const io = new IntersectionObserver(es => es.forEach(x => { if (x.isIntersecting) { x.target.classList.add('in'); io.unobserve(x.target); } }));
      $$('.gb', wall).forEach((el, i) => { el.style.transitionDelay = `${Math.min(i, 8) * 60}ms`; io.observe(el); });
    };
    let entries = [];
    fetch(`${src}?a=guestbook&w=${encodeURIComponent(SLUG)}`).then(r => r.json()).then(j => { entries = j && j.ok ? j.entries : []; draw(entries); })
      .catch(() => { wall.innerHTML = '<p class="mono pg-gb__wait">Gat ekki sótt orðin núna.</p>'; });
    f.addEventListener('submit', async ev => {
      ev.preventDefault();
      const v = Object.fromEntries(new FormData(f)), msg = $('.pg-gb__msg', f), btn = $('button', f);
      const say = (t, c = '') => { msg.textContent = t; msg.className = 'pg-gb__msg mono ' + c; };
      if (!v.words.trim()) return say('Skrifaðu eitthvað fyrst.', 'is-err');
      if (PREVIEW) return say('Forskoðun: ekkert sent.', 'is-err');
      btn.disabled = true; say('Sendi…');
      try {
        const r = await fetch(src, { method: 'POST', headers: { 'Content-Type': 'text/plain;charset=utf-8' }, body: JSON.stringify({ a: 'guest', w: SLUG, words: v.words, name: v.name, website: v.website, t: Date.now() - born }) });
        const j = await r.json();
        if (!j.ok) throw new Error(j.error);
        entries = [{ words: v.words.trim(), name: v.name.trim() }, ...entries]; draw(entries);
        f.reset(); say('Takk. Orðin þín eru komin á vegginn.', 'is-ok');
        const first = $('.gb', wall); if (first) first.classList.add('gb--mine');
      } catch (err) { say(err && err.message === 'busy' ? 'Mikið álag — reyndu aftur á eftir.' : 'Það tókst ekki að senda. Reyndu aftur.', 'is-err'); }
      btn.disabled = false;
    });
  }

  if (PREVIEW) {
    addEventListener('message', e => {
      if (e.origin !== location.origin || !e.data || e.data.type !== 'tt:draft' || !e.data.data) return;
      if (e.data.v) SLUG = e.data.v;
      const y = scrollY; render(e.data.data); requestAnimationFrame(() => scrollTo(0, y));
    });
    parent.postMessage({ type: 'tt:ready' }, location.origin);
  } else {
    fetch('../data/site.json', { cache: 'no-store' }).then(r => r.json()).then(render)
      .catch(() => { $('#pg').innerHTML = '<p class="pg-wait mono">Gat ekki opnað leikskrána.</p>'; });
  }
})();
