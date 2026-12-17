/* Baksviðs — a link an actor can practise from (tinnatynes.com/linur/).
   The link carries the scenes themselves: the scenes the character is in, as turns (who, what, how),
   squeezed (deflate) into the part after the #. That part never goes to any server — not to the site,
   not to Google — so nothing is stored anywhere but in the link and with the actor.
   Whoever has the link can read those scenes; a new version of the play means a new link. */
import * as F from './fountain.js?v=20261217a';
import { scenesOf, sidesKeep, presence, namesOf } from './production.js?v=20261217a';
import { daySchedule } from './spaces.js?v=20261217a';
import { readingOf } from './tableread.js?v=20261217a';

const b64u = u8 => { let s = ''; for (let i = 0; i < u8.length; i += 0x8000) s += String.fromCharCode(...u8.subarray(i, i + 0x8000)); return btoa(s).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, ''); };
async function squeeze(obj) {
  const raw = new TextEncoder().encode(JSON.stringify(obj));
  const cs = new Blob([raw]).stream().pipeThrough(new CompressionStream('deflate-raw'));
  return b64u(new Uint8Array(await new Response(cs).arrayBuffer()));
}

const hhmm = m => m == null ? '' : String(Math.floor(m / 60)).padStart(2, '0') + ':' + String(m % 60).padStart(2, '0');
const todayISO = () => { const n = new Date(); return new Date(n - n.getTimezoneOffset() * 60000).toISOString().slice(0, 10); };
/** the coming rehearsals this person is called to (from Æfingar): [{ d date, f from, t to, p place, c call time, s:[scene numbers] }].
    The person is the actor when the cast list names one (so an actor with two parts is called once), else the character. */
export function callsFor(sc, types, who, scenes) {
  const reh = sc.reh;
  if (!reh || !(reh.days || []).length) return [];
  const lines = sc.text.split('\n'), names = namesOf(lines, types, sc);
  const d = { sc, lines, types, scenes, names, presence: presence(lines, types, names, scenes) };
  const person = ((reh.cast || {})[who] || '').trim() || who, today = todayISO();
  return reh.days.filter(x => x.date && x.date >= today && (x.scenes || []).length)
    .sort((a, b) => (a.date + (a.from || '')).localeCompare(b.date + (b.from || '')))
    .map(day => {
      const sch = daySchedule(d, day), mine = sch.rows.filter(r => r.need.includes(person));
      if (!mine.length) return null;
      const r = { d: day.date, f: day.from || '10:00', t: day.to || '14:00', c: hhmm(sch.calls[person]), s: mine.map(x => x.i + 1) };
      if (day.place) r.p = day.place;
      return r;
    }).filter(Boolean).slice(0, 12);
}

/** what the actor needs: { v, t, au, who, actor, lang, d, s:[{ n, h, x:[[who, text, how?]] }], r:[rehearsals, see callsFor] } — who '' is a stage direction */
export function actorSides(sc, types, who, { actor = '', lang = 'is' } = {}) {
  const lines = sc.text.split('\n'), scenes = scenesOf(lines, types);
  const keep = sidesKeep(sc, types, who);
  const turns = readingOf(sc.text, types, { directions: true }).filter(t => !t.head);
  const s = scenes.map((p, i) => ({ p, i })).filter(({ p }) => keep.some(([a]) => a === p.line)).map(({ p, i }) => ({
    n: i + 1, h: p.title || '',
    x: turns.filter(t => t.line >= p.line && t.line < p.end).map(t => {
      const text = t.who ? t.text : (t.text.length > 260 ? t.text.slice(0, 257).replace(/\s+\S*$/, '') + ' …' : t.text);
      return t.style ? [t.who || '', text, t.style] : [t.who || '', text];
    }),
  })).filter(x => x.x.length);
  const out = { v: 1, t: sc.meta?.title || sc.title || '', au: sc.meta?.author || '', who, actor: actor.trim(), lang, d: todayISO(), s };
  const r = callsFor(sc, types, who, scenes);
  if (r.length) out.r = r;
  return out;
}

/** the link, and how long it is (very long links can be cut short by some messaging apps) */
export async function actorLink(sc, types, who, opts = {}) {
  const data = actorSides(sc, types, who, opts);
  const url = location.origin + '/linur/#' + await squeeze(data);
  return { url, rehearsals: (data.r || []).length, scenes: data.s.length, lines: data.s.reduce((n, s) => n + s.x.filter(x => x[0] === who).length, 0), size: url.length };
}
