/* Baksviðs — a link an actor can practise from (tinnatynes.com/linur/).
   The link carries the scenes themselves: the scenes the character is in, as turns (who, what, how),
   squeezed (deflate) into the part after the #. That part never goes to any server — not to the site,
   not to Google — so nothing is stored anywhere but in the link and on the actor's own phone.
   Whoever has the link can read those scenes; a new version of the play means a new link. */
import * as F from './fountain.js?v=20261211o';
import { scenesOf, sidesKeep } from './production.js?v=20261211o';
import { readingOf } from './tableread.js?v=20261211o';

const b64u = u8 => { let s = ''; for (let i = 0; i < u8.length; i += 0x8000) s += String.fromCharCode(...u8.subarray(i, i + 0x8000)); return btoa(s).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, ''); };
async function squeeze(obj) {
  const raw = new TextEncoder().encode(JSON.stringify(obj));
  const cs = new Blob([raw]).stream().pipeThrough(new CompressionStream('deflate-raw'));
  return b64u(new Uint8Array(await new Response(cs).arrayBuffer()));
}

/** what the actor needs: { v, t, au, who, actor, lang, d, s:[{ n, h, x:[[who, text, how?]] }] } — who '' is a stage direction */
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
  return { v: 1, t: sc.meta?.title || sc.title || '', au: sc.meta?.author || '', who, actor: actor.trim(), lang, d: new Date().toISOString().slice(0, 10), s };
}

/** the link, and how long it is (very long links can be cut short by some messaging apps) */
export async function actorLink(sc, types, who, opts = {}) {
  const data = actorSides(sc, types, who, opts);
  const url = location.origin + '/linur/#' + await squeeze(data);
  return { url, scenes: data.s.length, lines: data.s.reduce((n, s) => n + s.x.filter(x => x[0] === who).length, 0), size: url.length };
}
