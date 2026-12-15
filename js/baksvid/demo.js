/* Baksviðs — Sýnisverkið: one short play with something in every corner of Baksviðs, to show what it
   can do. Made the first time Baksviðs opens on a computer (no works yet), so she starts in a full play, not an empty page.
   Everything it makes carries demo: true: it stays on that computer (never sent to Drive or to her Google Calendar),
   and putting the play in the bin takes its examples out of the rooms too.
   The script uses every kind of line; the stage has costumes, props, cues with sounds, ground plans
   with blocking, rehearsals with notes and timings, rooms for an immersive version, a translation and a
   programme; the rooms beside it have ideas, look boards, diary days, submissions and two sounds
   (made here, so nothing is fetched). */
import * as F from './fountain.js?v=20261215a';
import { scripts, versions, items, media, uid } from './store.js?v=20261215a';
import { scenesOf } from './production.js?v=20261215a';
import { piecesOf } from './translation.js?v=20261215a';

const OLD = `# FYRSTI ÞÁTTUR

.ELDHÚSIÐ — SEINT UM KVÖLD
= Anna bíður eftir Jóni sem kemur alltaf of seint. (Lína sem byrjar á = undir fyrirsögn er lýsing atriðisins: hún sést á spjöldunum en prentast ekki.)

{LJÓS 1: kvöld, eitt ljós yfir borðinu} {HLJÓÐ 1: Rigning} Eldhús. Eitt ljós yfir borðinu. ANNA situr við borðið með {bolla|bolli} af köldu tei. Klukkan tifar. Úti rignir.

@ANNA
(við sjálfa sig)
Hann kemur ekki. Hann kemur aldrei á réttum tíma.

[[Athugasemd: svona athugasemd sést bara hér, aldrei á prenti.]]

@JÓN
(í dyrunum, rennblautur)
Ég er hérna.

= Jón kemur, og allt breytist

Þögn. Hún lítur ekki upp. Hann leggur {regnhlífina|regnhlíf} frá sér.

@ANNA
Þú ert klukkutíma of seinn.

@JÓN
Það var umferð.

@ANNA
Ekki segja umferð.

@JÓN
Ég ætlaði að segja að umferðin var full af fólki sem var líka of seint.

@ANNA
Talaðu ekki á sama tíma og ég.

@JÓN ^
Ég er ekki að tala á sama tíma og þú.

{HLJÓÐ 1 ÚT} {LJÓS 2: hægt niður}

> MYRKUR

.STOFAN — UM NÓTTINA
= Sigga vaknar og heyrir allt.

{LJÓS 3: tunglsljós inn um gluggann} {MYND 1: regndropar renna niður gluggann} SIGGA, tíu ára, í náttfötum, stendur við gluggann með {vasaljós}.

@SIGGA
~Rigning, rigning, farðu burt,
~komdu aftur annan dag.

@SIGGA
(kallar)
Mamma? Eruð þið að rífast?

@ANNA
(utan sviðs)
Farðu að sofa, Sigga mín.

/* Gamla útgáfan: Sigga talaði lengi við tunglið. Geymt hér, í svæði sem prentast aldrei, ef ég vil það aftur. */

>SIGGA TALAR VIÐ TUNGLIÐ<

@SIGGA
Ég veit að þú ert þarna. Þú ert alltaf þarna, líka þegar það rignir.

{HLJÓÐ 2: Klukka} Klukkan slær tólf. SIGGA slekkur á vasaljósinu.

> SKIPTING

===

# ANNAR ÞÁTTUR

.ELDHÚSIÐ — MORGUNINN EFTIR
= Morguninn eftir: enginn segir neitt um gærkvöldið.

{LJÓS 4: bjartur morgunn} ANNA og JÓN við borðið. SIGGA borðar {hafragraut|hafragrautur}. PÉTUR, nágranninn, bankar og kemur inn án þess að bíða.

@PÉTUR
Góðan daginn! Ég sá ljós í glugganum hjá ykkur í alla nótt.

@JÓN
Við vorum að vinna.

@PÉTUR
Bæði tvö?

= Pétur sér í gegnum þau

@SIGGA
Pabbi kom of seint.

Þögn. ANNA hlær, fyrst lágt, svo upphátt. JÓN hlær líka. PÉTUR skilur ekki neitt.

@ANNA
Já. Hann kom of seint. En hann kom.

{LJÓS 5: allt upp} {HLJÓÐ 3: Klukka}

> TJALD
`;
// what the play says now: two lines changed since the version that went to the cast, so the revision marks show
const NOW = OLD
  .replace('@JÓN\nÞað var umferð.\n\n@ANNA\nEkki segja umferð.', '@JÓN\nStrætóinn —\n\n@ANNA\nEkki segja strætóinn.')
  .replace('að umferðin var full af fólki', 'að strætóinn var fullur af fólki')
  .replace('Bæði tvö?', 'Bæði tvö? Alla nóttina?');

/* two sounds made here: rain that can loop, and a clock bell */
function wav(secs, fn, rate = 22050) {
  const n = Math.round(secs * rate), buf = new ArrayBuffer(44 + n * 2), v = new DataView(buf);
  const w = (o, s) => [...s].forEach((c, i) => v.setUint8(o + i, c.charCodeAt(0)));
  w(0, 'RIFF'); v.setUint32(4, 36 + n * 2, true); w(8, 'WAVE'); w(12, 'fmt '); v.setUint32(16, 16, true); v.setUint16(20, 1, true); v.setUint16(22, 1, true);
  v.setUint32(24, rate, true); v.setUint32(28, rate * 2, true); v.setUint16(32, 2, true); v.setUint16(34, 16, true); w(36, 'data'); v.setUint32(40, n * 2, true);
  const st = {};
  for (let i = 0; i < n; i++) v.setInt16(44 + i * 2, Math.max(-1, Math.min(1, fn(i / rate, st))) * 32000, true);
  return new Blob([buf], { type: 'audio/wav' });
}
const rain = () => wav(8, (t, s) => {
  // soft noise, low-passed, with drops; faded at both ends so it loops without a click
  const x = Math.random() * 2 - 1; s.a = (s.a || 0) * .93 + x * .07; s.b = (s.b || 0) * .6 + x * .4;
  const drop = Math.random() < .0009 ? (s.d = 1) : (s.d = (s.d || 0) * .992);
  const edge = Math.min(1, t / .4, (8 - t) / .4);
  return (s.a * 1.6 + s.b * .08 + drop * s.b * .5) * .5 * edge;
});
const bell = () => wav(4, t => [[523.25, 1], [1046.5, .5], [1568, .25], [2637, .12]].reduce((a, [f, g]) => a + Math.sin(2 * Math.PI * f * t) * g * Math.exp(-t * (1.2 + f / 1200)), 0) * .35 * Math.min(1, t / .004));

/** makes the demo play and everything around it → the new script's id */
export async function makeDemo() {
  const now = Date.now(), day = 864e5, iso = t => new Date(t - new Date(t).getTimezoneOffset() * 6e4).toISOString().slice(0, 10);
  const lines = NOW.split('\n'), types = F.classify(lines), scenes = scenesOf(lines, types), K = scenes.map(s => s.key);
  const at = (txt, from = 0) => lines.findIndex((l, i) => i >= from && l.startsWith(txt));
  const id = uid(), I = () => uid();

  // the sounds first: the cues ask for them by id
  const snd = async (blob, title, secs, note) => {
    const m = { id: I(), type: 'audio/wav', blob, name: title + '.wav', created: now };
    await media.put(m);
    const it = { id: I(), kind: 'sound', src: 'own', title, by: 'Baksviðs', license: 'own', media: [m.id], secs, note, tags: ['sýnisverk'], work: id, demo: true, created: now, updated: now };
    await items.put(it); return it;
  };
  const sRain = await snd(rain(), 'Rigning', 8, 'Búið til í Baksviðs fyrir sýnisverkið');
  const sBell = await snd(bell(), 'Klukka', 4, 'Búið til í Baksviðs fyrir sýnisverkið');

  // the ground plans: a kitchen, a living room, the kitchen again; the characters move on lines
  const P = (t, x, y, more = {}) => ({ id: I(), t, x, y, ...more });
  const mv = (sceneIdx, txt, pos) => { const s = scenes[sceneIdx], i = at(txt, s.line); return { id: I(), off: i - s.line, snip: lines[i].slice(0, 30), pos }; };
  const k1 = { table: P('piece', 500, 330, { w: 200, h: 100, label: 'Borð', sym: 'table' }), c1: P('piece', 420, 420, { w: 54, h: 54, label: 'Stóll', sym: 'chair', rot: 180 }), c2: P('piece', 580, 420, { w: 54, h: 54, label: '', sym: 'chair', rot: 180 }),
    door: P('door', 140, 70, { w: 80, label: 'Útidyr' }), win: P('piece', 800, 70, { w: 170, h: 20, label: 'Gluggi', sym: 'window' }), stove: P('piece', 620, 85, { w: 76, h: 66, label: 'Eldavél', sym: 'stove' }), sink: P('piece', 470, 80, { w: 100, h: 60, label: 'Vaskur', sym: 'sink' }), lamp: P('piece', 650, 300, { w: 44, h: 44, label: 'Lampi', sym: 'lamp' }), clock: P('piece', 330, 70, { w: 40, h: 40, label: 'Klukka', sym: 'clock' }),
    anna: P('person', 420, 430, { label: 'ANNA' }), jon: P('person', 140, 120, { label: 'JÓN' }) };
  const plans = {
    [K[0]]: { board: null, items: Object.values(k1), moves: [
      mv(0, 'Þögn. Hún lítur ekki upp.', { [k1.jon.id]: { x: 300, y: 260 } }),
      mv(0, 'Talaðu ekki', { [k1.anna.id]: { x: 640, y: 250 } }),
      mv(0, 'Ég er ekki að tala', { [k1.jon.id]: { x: 560, y: 210 } }),
    ] },
  };
  const k2 = { win: P('piece', 760, 80, { w: 180, h: 24, label: 'Gluggi', sym: 'window' }), sofa: P('piece', 360, 380, { w: 260, h: 90, label: 'Sófi', sym: 'sofa' }), door: P('door', 120, 540, { w: 80, label: 'Í svefnherbergið' }),
    sigga: P('person', 760, 150, { label: 'SIGGA' }) };
  plans[K[1]] = { board: null, items: Object.values(k2), moves: [
    mv(1, 'Mamma? Eruð', { [k2.sigga.id]: { x: 200, y: 470 } }),
    mv(1, 'Ég veit að þú ert þarna', { [k2.sigga.id]: { x: 760, y: 150 } }),
  ] };
  const k3 = { table: P('piece', 500, 330, { w: 200, h: 100, label: 'Borð', sym: 'table' }), door: P('door', 140, 70, { w: 80, label: 'Útidyr' }),
    anna: P('person', 420, 430, { label: 'ANNA' }), jon: P('person', 580, 430, { label: 'JÓN' }), sigga: P('person', 500, 230, { label: 'SIGGA' }), petur: P('person', 140, 120, { label: 'PÉTUR' }) };
  plans[K[2]] = { board: null, items: Object.values(k3), moves: [
    mv(2, 'Góðan daginn!', { [k3.petur.id]: { x: 280, y: 300 } }),
    mv(2, 'Þögn. ANNA hlær', { [k3.anna.id]: { x: 400, y: 380 }, [k3.jon.id]: { x: 600, y: 380 } }),
  ] };

  const d1 = { id: I(), date: iso(now + 3 * day), from: '17:00', to: '20:00', place: 'Æfingasalurinn', free: { 'Kári Sveinsson': 'n' }, scenes: [K[0], K[1]], note: 'Komið í þægilegum fötum.' };
  const d2 = { id: I(), date: iso(now + 5 * day), from: '17:00', to: '19:00', place: 'Tjarnarbíó', free: { 'Embla Rós': 'm' }, scenes: [K[0], K[2]] };
  const rooms = [{ id: I(), name: 'Eldhúsið', cap: '20' }, { id: I(), name: 'Stofan', cap: '12' }, { id: I(), name: 'Gangurinn', cap: '30' }];
  const sc = {
    id, title: 'Ljósið í glugganum (sýnisverk)', text: NOW, created: now, updated: now, demo: true,
    meta: { title: 'Ljósið í glugganum', credit: 'Höfundur', author: 'Tinna Tynes', draft: '2. uppkast', contact: 'tinna@dæmi.is', source: '' },
    sceneNums: true,
    print: { paper: 'a4', title: true, cast: true, wm: 'DRÖG' },
    chars: {
      ANNA: { desc: 'Um fertugt. Bíður alltaf, og er orðin þreytt á því að bíða. Segir minna en hún meinar, hlær þegar hún ætti að gráta, og hefur ákveðið fyrir löngu að fyrirgefa en ekki enn sagt það upphátt.' },
      'JÓN': { desc: 'Maðurinn hennar. Seinn í allt nema að elska þau.' },
      SIGGA: { desc: 'Dóttir þeirra, tíu ára. Heyrir allt og segir það sem enginn annar þorir.' },
      'PÉTUR': { desc: 'Nágranninn. Kemur inn án þess að bíða eftir svari.' },
    },
    plot: {
      ANNA: { [K[0]]: 'Grá ullarpeysa, ullarsokkar', [K[2]]: 'Sama peysan, hárið upp' },
      'JÓN': { [K[0]]: 'Rennblautur frakki yfir jakkafötum', [K[2]]: 'Hvít skyrta, ermar uppbrettar' },
      SIGGA: { [K[1]]: 'Náttföt með stjörnum', [K[2]]: 'Skólabúningur' },
      'PÉTUR': { [K[2]]: 'Morgunsloppur yfir úlpu, inniskór' },
    },
    props: {
      bolli: { note: 'Hálffullur af köldu tei', source: 'Góði hirðirinn' },
      'regnhlíf': { note: 'Blaut: úða vatni á hana rétt fyrir innkomu', source: 'Leikmunadeild' },
      'vasaljós': { note: 'Kveikt allan tímann, nýjar rafhlöður á hverju kvöldi', source: 'Á eigin vegum' },
      hafragrautur: { note: 'Ekta, búinn til fyrir hverja sýningu', source: 'Eldhúsið' },
    },
    cuefx: {
      SQ1: { sound: sRain.id, vol: .6, loop: true, fade: 3 },
      SQ2: { sound: sBell.id, vol: .8, fade: 0 },
      SQ3: { sound: sBell.id, vol: .5, fade: 0, dip: .3 },
    },
    plans,
    reh: {
      cast: { ANNA: 'Guðrún Ósk', 'JÓN': 'Bjarni Freyr', SIGGA: 'Embla Rós', 'PÉTUR': 'Kári Sveinsson' }, factor: 4, days: [d1, d2],
      notes: [
        { id: I(), day: d1.id, line: at('Þú ert klukkutíma'), snip: 'Þú ert klukkutíma of seinn.', who: ['ANNA'], text: 'Bíða lengur áður en þú segir þetta. Láttu hann standa þarna.', done: false, at: now },
        { id: I(), day: d1.id, line: at('Strætóinn'), snip: 'Strætóinn —', who: ['JÓN'], text: 'Hraðar, hann veit að þetta er léleg afsökun.', done: true, at: now },
        { id: I(), day: d1.id, line: at('> MYRKUR'), snip: 'MYRKUR', who: ['*'], text: 'Allir: skiptingin í myrkrinu má ekki taka meira en tíu sekúndur.', done: false, at: now },
      ],
    },
    reads: [{ at: now - 2 * day, total: 410, scenes: { [K[0]]: 160, [K[1]]: 95, [K[2]]: 155 }, rate: 1, whole: true }],
    runs: [{ id: I(), at: now - day, scenes: { [K[0]]: 230, [K[1]]: 140, [K[2]]: 205 } }],
    scraps: [{ id: I(), at: now - 3 * day, scene: 'ELDHÚSIÐ — MORGUNINN EFTIR', text: '@PÉTUR\nÉg kom með kökur. Heimabakaðar. Eða næstum því.' }],
    imm: {
      len: 45, rooms,
      // one warning on purpose: the living room holds 12, group 1 is 15
      groups: [
        { id: I(), name: 'Hópur 1', size: 15, color: '#ff5a36', start: 0, route: [{ room: rooms[2].id, dur: 5 }, { room: rooms[0].id, dur: 20 }, { room: rooms[1].id, dur: 20 }] },
        { id: I(), name: 'Hópur 2', size: 10, color: '#5aa9ff', start: 0, route: [{ room: rooms[2].id, dur: 5 }, { room: rooms[1].id, dur: 20 }, { room: rooms[0].id, dur: 20 }] },
      ],
      blocks: [
        { id: I(), room: rooms[2].id, start: 0, dur: 5, title: 'Pétur tekur á móti', scene: '', who: ['PÉTUR'], must: true },
        { id: I(), room: rooms[0].id, start: 5, dur: 20, title: 'Anna bíður', scene: K[0], who: ['ANNA', 'JÓN'], must: false },
        { id: I(), room: rooms[1].id, start: 5, dur: 20, title: 'Sigga við gluggann', scene: K[1], who: ['SIGGA'], must: false },
        { id: I(), room: rooms[0].id, start: 25, dur: 20, title: 'Morgunninn', scene: K[2], who: ['ANNA', 'JÓN', 'PÉTUR'], must: false },
        { id: I(), room: rooms[1].id, start: 25, dur: 20, title: 'Sigga við gluggann, aftur', scene: K[1], who: ['SIGGA'], must: false },
      ],
    },
    prog: {
      sub: 'Leikrit í tveimur þáttum', venue: 'Tjarnarbíó', dates: 'Frumsýning 14. mars 2027',
      about: 'Þetta er sýnisverk: stutt leikrit sem sýnir allt sem Baksviðs getur.\n\nÞað fjallar um bið, um að koma of seint, og um ljósið sem einhver skilur eftir kveikt.',
      crew: 'Leikstjórn: Tinna Tynes\nLeikmynd og búningar: [nafn]\nLýsing: [nafn]\nHljóð: [nafn]', thanks: 'Takk, Gunnar frændi.', scenes: true, sounds: true,
    },
  };
  // the translation: the first piece done by hand, the second a machine draft to go over
  const pieces = piecesOf(lines, types);
  sc.tr = { lang: 'English', title: 'The Light in the Window', parts: {} };
  if (pieces[0]) sc.tr.parts[pieces[0].key] = { text: '# ACT ONE', src: pieces[0].text, at: now, auto: false };
  if (pieces[1]) sc.tr.parts[pieces[1].key] = { text: pieces[1].text.replace('ELDHÚSIÐ — SEINT UM KVÖLD', 'THE KITCHEN — LATE AT NIGHT').replace('Hann kemur ekki. Hann kemur aldrei á réttum tíma.', 'He isn’t coming. He never comes on time.').replace('Ég er hérna.', 'I’m here.'), src: pieces[1].text, at: now, auto: true };

  // the version that went to the cast, and the blue revision marked from it
  const vOld = await versions.add({ script: id, name: 'Til leikhópsins', text: OLD });
  await versions.add({ script: id, name: 'Fyrsta uppkast', text: OLD.replace(/\n\.STOFAN[^]*$/, '\n') });
  sc.rev = { base: vOld, name: 'Til leikhópsins', colour: 1, since: now };
  await scripts.put(sc);

  // the rooms beside the script
  const put = it => items.put({ created: now, updated: now, work: id, demo: true, ...it });
  const img = n => location.origin + '/img/prufa/prufa-' + n + '.jpg';
  await put({ id: I(), kind: 'idea', text: 'Hvað ef ljósið í glugganum er kveikt allan tímann, líka í öðrum þætti þegar það er orðið bjart? #ljós', media: [] });
  await put({ id: I(), kind: 'idea', text: 'Sigga gæti sungið rigningarlagið aftur í lokin, en öðruvísi. #sigga #tónlist', media: [] });
  await put({ id: I(), kind: 'idea', text: 'Pétur: kannski veit hann meira en hann segir? #persónur', media: [], drawer: true });
  await put({ id: I(), kind: 'board', title: 'Eldhúsið', about: 'Leikmynd', cards: [
    { id: I(), url: img(1), size: 2, note: 'Svona birta: eitt ljós, allt annað í skugga' }, { id: I(), url: img(2), size: 1 }, { id: I(), color: '#3b2f2a' }, { id: I(), color: '#c9a66b' },
    { id: I(), note: 'Gamalt eldhús, ekkert nýtt í því. Klukka á veggnum sem heyrist.' }] });
  await put({ id: I(), kind: 'board', title: 'Búningar Önnu', about: 'Búningar', for: 'ANNA', cards: [
    { id: I(), url: img(3), size: 1, note: 'Ullarpeysa, grá, of stór' }, { id: I(), color: '#8f8a84' }, { id: I(), color: '#5b6b7a' }, { id: I(), note: 'Hún hefur ekki keypt sér föt í mörg ár.' }] });
  await put({ id: I(), kind: 'board', title: 'Ljósið', about: 'Ljós', cards: [{ id: I(), color: '#f2c46b' }, { id: I(), color: '#1d2433' }, { id: I(), note: 'Hlýtt ljós yfir borðinu, kalt tunglsljós í stofunni.' }] });
  await put({ id: I(), kind: 'diary', day: iso(now - day), text: 'Skrifaði fyrsta atriðið í einum rykk. Anna er komin, en Jón er enn of óljós.', media: [] });
  await put({ id: I(), kind: 'diary', day: iso(now), text: 'Pétur kom inn í verkið án þess að ég byði honum, alveg eins og hann gerir í því. Ég held að hann megi vera.', media: [] });
  await put({ id: I(), kind: 'sub', type: 'Leikhús', to: 'Borgarleikhúsið', what: 'Handrit og stutt lýsing', deadline: iso(now + 6 * day), status: 'Í vinnslu', note: 'Senda 2. uppkast' });
  await put({ id: I(), kind: 'sub', type: 'Sjóður', to: 'Leiklistarráð', what: 'Umsókn um styrk', deadline: iso(now - 10 * day), sent: iso(now - 12 * day), answerBy: iso(now + 20 * day), status: 'Send', amount: '1.500.000 kr.' });
  return id;
}
