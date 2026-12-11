/* Baksviðs — pages for other people, made from what is already in the play.
   · Leikskrá (programme): title, her words about the play, characters and who plays them, the people behind it,
     the scenes, and the credits the sounds' licences ask for (CC BY: name, title, licence).
     Kept on the script: sc.prog = { sub, venue, dates, about, crew, thanks, scenes:bool, sounds:bool }
   · Umsóknarpakki (application package): one printout for a fund, a theatre or a festival — what the work is
     (her logline and synopsis), the facts (length, cast, scenes, pages), the characters, sample scenes, and her bio.
     Her words about the work are kept on the script (sc.pitch = { logline, synopsis, needs }) so the next application
     starts from them; her bio is kept on this computer (bs.bio), and what went into each package on the submission (x.pack).
   Nothing here is written for her: every text is hers, the rest is counted from the script. */
import * as F from './fountain.js?v=20261211m';
import * as LX from './layout.js?v=20261211m';
import { h, dialog, grow, L, LANG, dateLong, num } from './ui.js?v=20261211m';
import { bank } from './sounds.js?v=20261211m';
import { scenesOf, namesOf } from './production.js?v=20261211m';

const esc = s => String(s ?? '').replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
const para = s => String(s || '').trim().split(/\n\s*\n/).filter(Boolean).map(p => `<p>${esc(p).replace(/\n/g, '<br>')}</p>`).join('');
const LIC = l => ({ cc0: 'CC0', by: 'CC BY', 'by-sa': 'CC BY-SA', 'by-nc': 'CC BY-NC', 'by-nc-sa': 'CC BY-NC-SA', 'sampling+': 'Sampling+', 'nc-sampling+': 'NC Sampling+' })[l] || (l || '').toUpperCase();
const mins = x => { const n = Math.round(x); return x < 1 ? L('innan við mínúta', 'under a minute') : L(`um ${n} ${n % 10 === 1 && n % 100 !== 11 ? 'mínúta' : 'mínútur'}`, `about ${n} minute${n === 1 ? '' : 's'}`); };
const field = (o, k, label, { area = false, rows = 3, ph = '' } = {}) => h('label', { class: 'bs-f' }, h('span', {}, label),
  area ? grow(h('textarea', { rows, spellcheck: 'true', lang: LANG, placeholder: ph, oninput: e => { o[k] = e.target.value; } }, o[k] || ''))
    : h('input', { type: 'text', value: o[k] || '', placeholder: ph, oninput: e => { o[k] = e.target.value; } }));
const check = (o, k, label, def = true) => h('label', { class: 'bs-fx__chk' }, h('input', { type: 'checkbox', checked: (o[k] ?? def) || null, onchange: e => { o[k] = e.target.checked; } }), h('span', {}, label));

/** what the play is, counted: characters (with descriptions and actors), scenes, length */
function facts(sc, types) {
  const lines = sc.text.split('\n'); types = types || F.classify(lines);
  const scenes = scenesOf(lines, types), names = namesOf(lines, types, sc), m = F.measure(lines, types);
  m.pages = LX.layoutCached(sc.text, LX.printOpts(sc, types)).pages.length;
  const cast = (sc.reh && sc.reh.cast) || {};
  const read = (sc.reads || []).find(r => r.whole);
  return { lines, types, scenes, names, m, cast, read,
    chars: names.map(n => ({ name: n, desc: (sc.chars?.[n] || {}).desc || '', actor: (cast[n] || '').trim() })),
    actors: new Set(names.map(n => (cast[n] || '').trim() || n)).size };
}

/** the sounds the play uses (on its cues and on its board), with what their licences ask for */
async function soundCredits(sc) {
  const used = new Set([...Object.values(sc.cuefx || {}).map(f => f && f.sound), ...((sc.board || {}).pads || []).map(p => p.sound)].filter(Boolean));
  return (await bank()).filter(x => used.has(x.id) && x.license !== 'own').map(x => ({ title: x.title, by: x.by, license: x.license, page: x.page, nc: x.nc }));
}

/* ═════════ Leikskrá ═════════ */
export async function programmeDlg(sc, { types, touch, print }) {
  const p = sc.prog = sc.prog || {};
  const fx = facts(sc, types);
  const credits = await soundCredits(sc);
  const missing = fx.chars.filter(c => !c.actor).length;
  dialog(L('Leikskrá', 'Programme'), [
    h('p', { class: 'bs-hint' }, L('Leikskráin er búin til úr verkinu: persónurnar og hver leikur þær (úr Æfingum), atriðin og nöfnin sem hljóðin biðja um. Textana skrifar þú.', 'The programme is made from the play: the characters and who plays them (from Rehearsals), the scenes, and the names the sounds ask for. The texts are yours.')),
    field(p, 'sub', L('Undirtitill (valfrjálst)', 'Subtitle (optional)')),
    h('div', { class: 'bs-f2' }, field(p, 'venue', L('Hvar', 'Where'), { ph: L('t.d. Tjarnarbíó', 'e.g. the venue') }), field(p, 'dates', L('Hvenær', 'When'), { ph: L('t.d. frumsýning 14. mars 2027', 'e.g. opening 14 March 2027') })),
    field(p, 'about', L('Um verkið — frá þér', 'About the play — from you'), { area: true, rows: 5, ph: L('Nokkur orð til áhorfenda. Auð lína = ný efnisgrein.', 'A few words to the audience. A blank line = a new paragraph.') }),
    field(p, 'crew', L('Aðstandendur — ein lína á mann', 'The people behind it — one line each'), { area: true, rows: 5, ph: L('Leikstjórn: …\nLeikmynd og búningar: …\nLýsing: …\nHljóðmynd: …', 'Direction: …\nSet and costumes: …\nLighting: …\nSound: …') }),
    field(p, 'thanks', L('Þakkir (valfrjálst)', 'Thanks (optional)'), { area: true, rows: 2 }),
    h('div', { class: 'bs-row' }, check(p, 'scenes', L('Atriðin', 'The scenes'), false), check(p, 'sounds', L('Hljóðin sem eru notuð', 'The sounds used'), true)),
    missing ? h('p', { class: 'bs-hint' }, L(`${missing} persónur eru ekki með leikara enn. Þú skrifar hver leikur hvern í Sviðið → Æfingar.`, `${missing} characters have no actor yet. You write who plays whom in Stage → Rehearsals.`)) : null,
    credits.some(c => c.nc) ? h('p', { class: 'bs-hint is-warn' }, L('Athugaðu: sum hljóðin eru „NC“ (ekki í verki sem selt er inn á).', 'Note: some of the sounds are “NC” (not for a show with paid tickets).')) : null,
  ], [h('button', { class: 'bs-btn is-main', type: 'button', onclick: async e => { touch(); e.target.closest('dialog').close(); print(await programmeHTML(sc, types), (sc.title || '') + L(' — leikskrá', ' — programme')); } }, L('Prenta / vista sem PDF', 'Print / save as PDF'))], 'bs-dlg--wide');
}
export async function programmeHTML(sc, types) {
  const p = sc.prog || {}, fx = facts(sc, types), meta = sc.meta || {};
  const credits = p.sounds === false ? [] : await soundCredits(sc);
  const crew = String(p.crew || '').split('\n').map(l => l.trim()).filter(Boolean).map(l => { const m = l.match(/^([^:–—]+)[:–—]\s*(.+)$/); return m ? [m[1].trim(), m[2].trim()] : ['', l]; });
  return `<article class="pp-prog">
<section class="pp-prog__cover"><h1>${F.inline(meta.title || sc.title || '')}</h1>${p.sub ? `<p class="pp-prog__sub">${esc(p.sub)}</p>` : ''}
${meta.author ? `<p class="pp-prog__by">${esc(meta.credit || L('Höfundur', 'by'))}${/^höfundur/i.test(meta.credit || L('Höfundur', 'by')) ? '<br>' : ' '}${esc(meta.author)}</p>` : ''}${meta.source ? `<p class="pp-prog__src">${esc(meta.source)}</p>` : ''}
${p.venue || p.dates ? `<p class="pp-prog__when">${esc([p.venue, p.dates].filter(Boolean).join(' · '))}</p>` : ''}</section>
${p.about ? `<section class="pp-prog__about">${para(p.about)}</section>` : ''}
<section class="pp-prog__cast"><h2>${L('Persónur og leikendur', 'Characters and cast')}</h2><dl>${fx.chars.map(c => `<div><dt>${esc(c.name)}</dt><dd>${esc(c.actor || '')}</dd></div>`).join('')}</dl></section>
${crew.length ? `<section class="pp-prog__crew"><h2>${L('Aðstandendur', 'Creative team')}</h2><dl>${crew.map(([r, n]) => `<div><dt>${esc(r)}</dt><dd>${esc(n)}</dd></div>`).join('')}</dl></section>` : ''}
${p.scenes && fx.scenes.length ? `<section class="pp-prog__scenes"><h2>${L('Atriðin', 'Scenes')}</h2><ol>${fx.scenes.map(s => `<li>${F.inline(s.title || '')}</li>`).join('')}</ol></section>` : ''}
${p.thanks ? `<section class="pp-prog__thanks"><h2>${L('Þakkir', 'Thanks')}</h2>${para(p.thanks)}</section>` : ''}
${credits.length ? `<section class="pp-prog__credits"><h2>${L('Hljóð', 'Sounds')}</h2><ul>${credits.map(c => `<li>„${esc(c.title)}“${c.by ? ' — ' + esc(c.by) : ''} (${esc(LIC(c.license))})${c.page ? ' · ' + esc(c.page.replace(/^https?:\/\/(www\.)?/, '')) : ''}</li>`).join('')}</ul></section>` : ''}
</article>`;
}

/* ═════════ Umsóknarpakki ═════════ */
/** sub: the submission ({ to, what, pack }); sc: the script; save(sc) keeps her words on it; saveSub() keeps the choices */
export function packageDlg(sub, sc, { save, saveSub, print }) {
  const pt = sc.pitch = sc.pitch || {};
  const pk = sub.pack = sub.pack || { parts: { logline: true, synopsis: true, facts: true, chars: true, sample: true, bio: true, needs: false }, scenes: [] };
  const bio = { text: localStorage.getItem('bs.bio') || '' };
  const fx = facts(sc);
  if (!pk.scenes.length && fx.scenes.length) pk.scenes = [fx.scenes[0].key];
  const pages = s => Math.max(1, Math.round(F.measure(fx.lines.slice(s.line, s.end), fx.types.slice(s.line, s.end)).pages));
  const count = h('small', { class: 'mono' });
  const sampleSum = () => { const n = fx.scenes.filter(s => pk.scenes.includes(s.key)).reduce((a, s) => a + pages(s), 0); count.textContent = L(`um ${n} bls.`, `about ${n} pp.`); };
  const part = (k, label) => h('label', { class: 'bs-fx__chk' }, h('input', { type: 'checkbox', checked: pk.parts[k] || null, onchange: e => { pk.parts[k] = e.target.checked; } }), h('span', {}, label));
  sampleSum();
  dialog(L('Umsóknarpakki — ', 'Application package — ') + (sub.to || ''), [
    h('p', { class: 'bs-hint' }, L(`Allt í eina útprentun fyrir „${sub.to || '…'}“${sub.what ? ' (' + sub.what + ')' : ''}. Lýsingarnar eru þínar og geymast með verkinu, svo næsta umsókn byrjar á þeim. Staðreyndirnar eru taldar úr handritinu.`, `One printout for “${sub.to || '…'}”${sub.what ? ' (' + sub.what + ')' : ''}. The descriptions are yours and are kept with the play, so the next application starts from them. The facts are counted from the script.`)),
    h('div', { class: 'bs-row' }, part('logline', L('Í einni setningu', 'In one sentence')), part('synopsis', L('Ágrip', 'Synopsis')), part('facts', L('Staðreyndir', 'Facts')), part('chars', L('Persónur', 'Characters')), part('sample', L('Sýnishorn', 'Sample scenes')), part('needs', L('Hvað þarf', 'What it needs')), part('bio', L('Um mig', 'About me'))),
    field(pt, 'logline', L('Verkið í einni setningu', 'The play in one sentence'), { area: true, rows: 2 }),
    field(pt, 'synopsis', L('Ágrip', 'Synopsis'), { area: true, rows: 6, ph: L('Hvað gerist, og um hvað það er. Auð lína = ný efnisgrein.', 'What happens, and what it is about. A blank line = a new paragraph.') }),
    field(pt, 'needs', L('Hvað uppsetningin þarf (valfrjálst)', 'What a production needs (optional)'), { area: true, rows: 2, ph: L('t.d. lítið svið, engin leikmynd, tveir hljóðfæraleikarar', 'e.g. a small stage, no set, two musicians') }),
    h('label', { class: 'bs-f' }, h('span', {}, L('Um mig — geymt á þessari tölvu', 'About me — kept on this computer')), grow(h('textarea', { rows: 4, spellcheck: 'true', lang: LANG, oninput: e => { bio.text = e.target.value; } }, bio.text))),
    h('p', { class: 'bs-f' }, h('span', {}, L('Sýnishorn: atriði ', 'Sample: scenes '), count),
      h('span', { class: 'bs-chips' }, ...fx.scenes.map((s, i) => h('button', { class: 'bs-chip' + (pk.scenes.includes(s.key) ? ' is-on' : ''), type: 'button', title: L(`um ${pages(s)} bls.`, `about ${pages(s)} pp.`), onclick: e => { pk.scenes = pk.scenes.includes(s.key) ? pk.scenes.filter(k => k !== s.key) : [...pk.scenes, s.key]; e.currentTarget.classList.toggle('is-on'); sampleSum(); } }, `${i + 1}. ${s.title || ''}`)))),
  ], [h('button', { class: 'bs-btn is-main', type: 'button', onclick: e => { localStorage.setItem('bs.bio', bio.text); save(sc); saveSub(); e.target.closest('dialog').close(); print(packageHTML(sub, sc, bio.text), (sc.title || '') + ' — ' + (sub.to || L('umsókn', 'application'))); } }, L('Prenta / vista sem PDF', 'Print / save as PDF'))], 'bs-dlg--wide');
}
export function packageHTML(sub, sc, bio) {
  const pt = sc.pitch || {}, pk = sub.pack || { parts: {} }, P = pk.parts, fx = facts(sc), meta = sc.meta || {};
  const timed = fx.read ? fx.read.total / 60 : null;
  const out = [`<section class="pp-pack__cover"><h1>${F.inline(meta.title || sc.title || '')}</h1>${meta.author ? `<p class="pp-prog__by">${esc(meta.credit || L('Höfundur', 'by'))}${/^höfundur/i.test(meta.credit || L('Höfundur', 'by')) ? '<br>' : ' '}${esc(meta.author)}</p>` : ''}
<p class="pp-pack__for">${esc(L('Til: ', 'For: ') + (sub.to || ''))}${sub.what ? ' · ' + esc(sub.what) : ''}</p>${meta.contact ? `<p class="pp-pack__contact">${esc(meta.contact).replace(/\n/g, '<br>')}</p>` : ''}<p class="pp-pack__date">${esc(dateLong())}</p></section>`];
  if (P.logline && pt.logline) out.push(`<section><h2>${L('Í einni setningu', 'In one sentence')}</h2><p class="pp-pack__log">${esc(pt.logline)}</p></section>`);
  if (P.synopsis && pt.synopsis) out.push(`<section><h2>${L('Ágrip', 'Synopsis')}</h2>${para(pt.synopsis)}</section>`);
  if (P.facts) out.push(`<section><h2>${L('Staðreyndir', 'Facts')}</h2><dl class="pp-pack__facts">
<div><dt>${L('Lengd', 'Length')}</dt><dd>${esc(timed ? mins(timed) + L(' (tímamælt í samlestri)', ' (timed at a table read)') : mins(fx.m.minutes) + L(' (áætlað)', ' (estimated)'))}</dd></div>
<div><dt>${L('Persónur', 'Characters')}</dt><dd>${fx.names.length}${fx.actors < fx.names.length ? esc(L(` — ${fx.actors} leikarar`, ` — ${fx.actors} actors`)) : ''}</dd></div>
<div><dt>${L('Atriði', 'Scenes')}</dt><dd>${fx.scenes.length}</dd></div>
<div><dt>${L('Handrit', 'Script')}</dt><dd>${esc(L(`um ${Math.max(1, Math.round(fx.m.pages))} bls. · ${num(fx.m.words)} orð`, `about ${Math.max(1, Math.round(fx.m.pages))} pages · ${num(fx.m.words)} words`))}</dd></div>
${P.needs && pt.needs ? `<div><dt>${L('Uppsetning', 'Staging')}</dt><dd>${esc(pt.needs)}</dd></div>` : ''}</dl></section>`);
  else if (P.needs && pt.needs) out.push(`<section><h2>${L('Hvað uppsetningin þarf', 'What a production needs')}</h2>${para(pt.needs)}</section>`);
  if (P.chars && fx.chars.length) out.push(`<section><h2>${L('Persónur', 'Characters')}</h2><dl class="pp-pack__chars">${fx.chars.map(c => `<div><dt>${esc(c.name)}</dt><dd>${esc(c.desc)}</dd></div>`).join('')}</dl></section>`);
  if (P.bio && bio) out.push(`<section><h2>${L('Um höfundinn', 'About the writer')}</h2>${para(bio)}</section>`);
  let html = `<article class="pp-pack">${out.join('\n')}</article>`;
  if (P.sample) {
    const keep = fx.scenes.filter(s => (pk.scenes || []).includes(s.key)).map(s => [s.line, s.end]);
    if (keep.length) html += `<section class="pp-pack__sample"><header class="pp-dochead"><h1>${F.inline(meta.title || sc.title || '')}</h1><p>${esc(L('Sýnishorn', 'Sample scenes'))}</p></header>${F.toHTML(sc.text, {}, { keep, pageOf: i => F.pageAt(fx.lines, i, fx.types), pageLabel: L('bls. ', 'p. ') })}</section>`;
  }
  return html;
}
