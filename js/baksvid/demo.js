/* Baksviðs — Sýnisverkið: one short play with something in every corner of Baksviðs, to show what it
   can do. Made the first time Baksviðs opens on a computer (no works yet), so she starts in a full play, not an
   empty page. An older demo play on a computer is replaced by this one (app.js freshDemo).
   Everything it makes carries demo: true: it stays on that computer (never sent to Drive or to her Google Calendar),
   and putting the play in the bin takes its examples out of the rooms too.
   The play: a writer, an actor, a cell and two suitcases nobody wrote in. The idea comes from Benóný Ægisson's
   „Tvíleikur fyrir höfund og leikara“ (credited on the title page); every line here is new, and so are Ólöf and Magnea.
   The script uses every kind of line; the stage has costumes, props, sound, light and video cues (with fades, a level
   cue, a crossfade, a sound that carries over), ground plans with blocking, rehearsals with notes and timings, a half-done translation, a programme and a pitch; the rooms beside it have
   ideas, look boards, diary days, submissions in every state, a draft for the website and six sounds.
   The sounds and the pictures are made here, in code, so nothing is fetched. */
import * as F from './fountain.js?v=20261216a';
import { scripts, versions, items, media, uid } from './store.js?v=20261216a';
import { addImage } from './media.js?v=20261216a';
import { scenesOf } from './production.js?v=20261216a';
import { piecesOf } from './translation.js?v=20261216a';
import { readingOf } from './tableread.js?v=20261216a';

/** which demo this is: an older one gives its place to it */
export const DEMO_V = 2;

const NOW = `# FYRSTI ÞÁTTUR

.KLEFINN — ÆFING, EFTIR MIÐNÆTTI
= Höfundur les og Leikari hlýðir, þangað til Leikari fer að spyrja. (Lína sem byrjar á = undir fyrirsögn er lýsing atriðisins: hún sést á spjöldunum en prentast ekki.)

{LJÓS 1: ein pera yfir rúminu} {HLJÓÐ 1: Suð í peru} Fangaklefi úr krossviði á leiksviði. Rúm, borð og stóll. HÖFUNDUR situr á háum kolli og heldur á {handriti|handrit}. LEIKARI liggur í rúminu undir {teppi}. Fremst á sviðinu standa tvær {ferðatöskur} sem enginn virðist taka eftir.

@HÖFUNDUR
(les)
Nóttin er löng. Fanginn telur sprungurnar í loftinu.

@LEIKARI
Fjórtán.

@HÖFUNDUR
Þú átt ekki að segja töluna. Þú átt að telja.

@LEIKARI
Ég er búinn að telja. Þær eru fjórtán.

[[Ábending: svona athugasemd sést bara hér, aldrei á prenti. Veldu texta og ýttu á ⌘' til að gera eina.]]

@HÖFUNDUR
Fanginn þjáist í hljóði.

@LEIKARI
Hvað lengi?

@HÖFUNDUR
Í fimmtíu mínútur. Svo kemur hlé.

= Leikari hættir að hlýða

Þögn. Peran suðar. LEIKARI sest upp.

@LEIKARI
Má ég spyrja að einu? Hvað gerði hann af sér?

@HÖFUNDUR
Það skiptir ekki máli.

@LEIKARI
Það skiptir hann máli.

HÖFUNDUR flettir í handritinu, fyrst fram og svo til baka.

@HÖFUNDUR
Hann er tákn.

@LEIKARI
Um hvað?

@HÖFUNDUR
Um alla sem þora ekki að spyrja.

@LEIKARI
Jæja. Hver á þessar töskur?

@HÖFUNDUR
Hvaða töskur?

@LEIKARI
Þessar tvær. Þær hafa staðið þarna síðan við byrjuðum.

@HÖFUNDUR
Það eru engar töskur í handritinu.

@LEIKARI ^
Það eru samt töskur á sviðinu.

{HLJÓÐ 2: Spiladós} Einhvers staðar kviknar á útvarpi. Þeir hlusta báðir og hvorugur viðurkennir það.

@RÖDDIN
(í útvarpinu)
~Ég pakkaði ljósinu niður í tösku
~og læsti, en man ekki hvar lykillinn er.

{HLJÓÐ 1 ÚT} Peran deyr.

> MYRKUR

.LJÓSABÚRIÐ — Á SAMA TÍMA
= Ólöf ræður hvenær myrkrið kemur. Hún á samt ekki töskurnar.

{LJÓS 2: blár bjarmi af skjá} {MYND 1: öryggismyndavél, klefinn séður ofan frá} ÓLÖF situr við ljósaborðið með {kaffibolla|kaffibolli} sem er löngu orðinn kaldur. MAGNEA kemur inn með {skúringafötu|skúringafata}.

@MAGNEA
Eru þeir enn í fangelsinu?

@ÓLÖF
Síðan klukkan átta.

@MAGNEA
Hver lokaði þá inni?

@ÓLÖF
Þeir gerðu það sjálfir. Ég er bara með takkann.

@MAGNEA
En töskurnar?

= Enginn á töskurnar

@ÓLÖF
Ég hélt að þú ættir þær.

@MAGNEA ^
Ég hélt að þú ættir þær.

{HLJÓÐ 3: tónlistin niður} ÓLÖF hallar sér að hljóðnemanum.

@ÓLÖF
(í hátalarann)
Gott kvöld. Húsið lokar eftir tíu mínútur. Fangar eru líka beðnir um að fara heim.

{HLJÓÐ 4: tónlistin aftur upp} Á skjánum sést LEIKARI standa upp, líta beint í myndavélina og ganga út úr klefanum.

@MAGNEA
Hann fór út um vegginn.

@ÓLÖF
Það er engin hurð. Það stóð ekkert um hurð í handritinu.

/* Gamla útgáfan: hér talaði Ólöf lengi um ljósin í gamla húsinu. Geymt í svæði sem prentast aldrei, ef ég vil það aftur. */

>HLÉ<

> SKIPTING

===

# ANNAR ÞÁTTUR

.LEIKMUNAGEYMSLAN — SKÖMMU SÍÐAR
= Leikari leitar að eiganda og finnur Magneu.

{LJÓS 3: vasaljós, annars myrkur} {HLJÓÐ 5: Rigning} Hillur upp í loft: kórónur, símar, gerviblóm. Rigning á þakinu. LEIKARI lýsir upp hverja hilluna á fætur annarri með {vasaljósi|vasaljós}. MAGNEA skúrar.

@LEIKARI
Er einhver hér?

@MAGNEA
Nei. Bara ég.

@LEIKARI
Átt þú tvær töskur?

@MAGNEA
Ég á eina. Hún er heima, full af því sem ég ætlaði að taka með mér.

@LEIKARI
Hvert?

@MAGNEA
Það stendur ekki á henni.

= Lykillinn

MAGNEA dregur {lykil|lykill} upp úr svuntuvasanum og réttir honum.

@MAGNEA
Þessi lá undir rúminu í klefanum. Ég skúra þar líka, þó að enginn skrifi það niður.

@LEIKARI
Þá hefur alltaf verið hægt að opna.

@MAGNEA
Elskan mín. Veggirnir eru úr krossviði.

{HLJÓÐ 6: Skellur} Hurð skellur einhvers staðar í húsinu. Þau líta bæði í sömu átt.

> BEINT Í NÆSTA ATRIÐI

.KLEFINN — UNDIR MORGUN
= Önnur taskan er opnuð, og handritið nær ekki lengra.

{LJÓS 4: grá morgunskíma} {MYND 2: götur borgarinnar, tómar, snemma morguns} HÖFUNDUR situr nú sjálfur á rúminu og skrifar. LEIKARI stendur í gættinni þar sem engin gætt er, með lykilinn.

@HÖFUNDUR
(skrifar)
Fanginn snýr aftur. Af fúsum og frjálsum vilja.

@LEIKARI
Nei. Hann er að sækja töskuna sína.

@HÖFUNDUR
Þá er leikritið búið.

@LEIKARI
Er það slæmt?

LEIKARI opnar aðra töskuna. Hún er tóm, fyrir utan {miða|miði}.

@LEIKARI
(les)
„Hér er pláss.“

@HÖFUNDUR
Hvað er í hinni?

@LEIKARI
Það veit ég ekki. Þú átt hana.

= Höfundur leggur frá sér handritið

Löng þögn. HÖFUNDUR leggur handritið í rúmið og breiðir teppið yfir það.

@HÖFUNDUR
Ég kann engan endi sem byrjar á því að fara.

@LEIKARI
Þá skrifum við hann á leiðinni.

@ÓLÖF
(í hátalaranum)
Á ég að setja myrkur?

@HÖFUNDUR
Nei. Hafðu kveikt.

{LJÓS 5: allt upp, líka í salnum} {HLJÓÐ 7: Spiladós} Þeir taka hvor sína töskuna og ganga fram af sviðinu, upp salinn og út. MAGNEA kemur inn með skúringafötuna. Hún sér rúmið, lyftir teppinu og tekur upp handritið.

@MAGNEA
(les)
Nóttin er löng.
(lítur upp)
Nei. Hún er búin.

> TJALD
`;
// the version that went to the cast, before four changes: so the revision marks have something to show
const was = (s, a, b) => { if (!s.includes(a)) console.warn('demo: missing', a); return s.replace(a, b); };
const OLD = [
  ['Í fimmtíu mínútur. Svo kemur hlé.', 'Alveg fram að hléi.'],
  ['Um alla sem þora ekki að spyrja.', 'Um alla menn.'],
  ['Gott kvöld. Húsið lokar eftir tíu mínútur. Fangar eru líka beðnir um að fara heim.', 'Húsið lokar eftir tíu mínútur.'],
  ['Elskan mín. Veggirnir eru úr krossviði.', 'Þetta er nú bara krossviður.'],
].reduce((s, [a, b]) => was(s, a, b), NOW);

/* the translation: scene 1 done by hand, scene 2 a machine draft to go over, scene 3 done before the original changed, scene 4 not yet */
const EN1 = `.THE CELL — REHEARSAL, PAST MIDNIGHT
= The Writer reads and the Actor obeys, until the Actor starts asking.

{LX 1: a single bulb over the bed} {SQ 1: The bulb hums} A prison cell made of plywood, on a stage. A bed, a table, a chair. THE WRITER sits on a high stool holding a {script}. THE ACTOR lies in the bed under a {blanket}. Downstage stand two {suitcases} nobody seems to notice.

@THE WRITER
(reading)
The night is long. The prisoner counts the cracks in the ceiling.

@THE ACTOR
Fourteen.

@THE WRITER
You’re not supposed to say the number. You’re supposed to count.

@THE ACTOR
I have counted. There are fourteen.

@THE WRITER
The prisoner suffers in silence.

@THE ACTOR
For how long?

@THE WRITER
Fifty minutes. Then there’s an interval.

Silence. The bulb hums. THE ACTOR sits up.

@THE ACTOR
Can I ask one thing? What did he do?

@THE WRITER
It doesn’t matter.

@THE ACTOR
It matters to him.

THE WRITER leafs through the script, first forwards, then back.

@THE WRITER
He’s a symbol.

@THE ACTOR
Of what?

@THE WRITER
Of everyone who’s afraid to ask.

@THE ACTOR
Right. Whose suitcases are these?

@THE WRITER
What suitcases?

@THE ACTOR
These two. They’ve been standing there since we started.

@THE WRITER
There are no suitcases in the script.

@THE ACTOR ^
There are suitcases on the stage.

{SQ 2: Music box} Somewhere a radio comes on. Both of them listen and neither admits it.

@THE VOICE
(on the radio)
~I folded the light up and laid it in a suitcase
~and locked it, and can’t think where I put the key.

{SQ 1 OUT} The bulb dies.

> BLACKOUT
`;
const EN2 = `.THE LIGHTING BOX — AT THE SAME TIME
= Ólöf decides when the dark comes. Still, the suitcases aren’t hers.

{LX 2: the blue glow of a screen} {AV 1: security camera, the cell from above} ÓLÖF sits at the lighting desk with a {cup of coffee|coffee cup} long gone cold. MAGNEA comes in with a {bucket}.

@MAGNEA
Are they still in prison?

@ÓLÖF
Since eight o’clock.

@MAGNEA
Who locked them in?

@ÓLÖF
They did it themselves. I only have the button.

@MAGNEA
And the suitcases?

@ÓLÖF
I thought they were yours.

@MAGNEA ^
I thought they were yours.
`;
const EN3 = `.THE PROP STORE — SHORTLY AFTER
= The Actor looks for an owner and finds Magnea.

{LX 3: a torch, otherwise dark} {SQ 5: Rain} Shelves to the ceiling: crowns, telephones, artificial flowers. Rain on the roof. THE ACTOR lights up one shelf after another with a {torch}. MAGNEA mops.

@THE ACTOR
Is anyone here?

@MAGNEA
No. Only me.

@THE ACTOR
Do you own two suitcases?

@MAGNEA
I own one. It’s at home, full of things I meant to take with me.

@THE ACTOR
Where to?

@MAGNEA
It doesn’t say.
`;

/* ── the sounds, made here ── */
const RATE = 22050, TAU = 2 * Math.PI;
function wav(secs, fn) {
  const n = Math.round(secs * RATE), buf = new ArrayBuffer(44 + n * 2), v = new DataView(buf);
  const w = (o, s) => [...s].forEach((c, i) => v.setUint8(o + i, c.charCodeAt(0)));
  w(0, 'RIFF'); v.setUint32(4, 36 + n * 2, true); w(8, 'WAVE'); w(12, 'fmt '); v.setUint32(16, 16, true); v.setUint16(20, 1, true); v.setUint16(22, 1, true);
  v.setUint32(24, RATE, true); v.setUint32(28, RATE * 2, true); v.setUint16(32, 2, true); v.setUint16(34, 16, true); w(36, 'data'); v.setUint32(40, n * 2, true);
  const st = {};
  for (let i = 0; i < n; i++) v.setInt16(44 + i * 2, Math.max(-1, Math.min(1, fn(i / RATE, st))) * 32000, true);
  return new Blob([buf], { type: 'audio/wav' });
}
const sin = (f, t) => Math.sin(TAU * f * t);
const rain = () => wav(8, (t, s) => {
  // soft noise, low-passed, with drops; faded at both ends so it loops without a click
  const x = Math.random() * 2 - 1; s.a = (s.a || 0) * .93 + x * .07; s.b = (s.b || 0) * .6 + x * .4;
  const drop = Math.random() < .0009 ? (s.d = 1) : (s.d = (s.d || 0) * .992);
  return (s.a * 1.6 + s.b * .08 + drop * s.b * .5) * .5 * Math.min(1, t / .4, (8 - t) / .4);
});
// a bulb on old wiring: whole cycles only, so the loop has no seam
const hum = () => wav(6, t => (sin(50, t) * .3 + sin(100, t) * .5 + sin(200, t) * .16 + sin(300, t) * .12 + sin(700, t) * .03) * .3 * (.85 + .15 * sin(.5, t)));
const slam = () => wav(1.8, (t, s) => { const x = Math.random() * 2 - 1; s.a = (s.a || 0) * .86 + x * .14; return (s.a * 2.2 * Math.exp(-t * 16) + sin(62 - 14 * t, t) * .8 * Math.exp(-t * 9) + (t > .16 ? s.a * .7 * Math.exp(-(t - .16) * 5) : 0)) * .8; });
const steps = () => wav(5, (t, s) => { const x = Math.random() * 2 - 1; s.a = (s.a || 0) * .8 + x * .2; const u = t % .625, near = .3 + .7 * (t / 5); return (s.a * 1.5 * Math.exp(-u * 45) + sin(95, u) * .5 * Math.exp(-u * 30)) * .7 * near * Math.min(1, (5 - t) / .2); });
const bell = () => wav(4, t => [[523.25, 1], [1046.5, .5], [1568, .25], [2637, .12]].reduce((a, [f, g]) => a + sin(f, t) * g * Math.exp(-t * (1.2 + f / 1200)), 0) * .35 * Math.min(1, t / .004));
// a small tune of its own, in three, on a music box; the tails run over the seam so it loops
const TUNE = [[0, 76], [1, 72], [2, 69], [3, 71], [5, 72], [6, 74], [7, 71], [8, 67], [9, 69], [12, 77], [13, 74], [14, 71], [15, 72], [17, 69], [18, 71], [19, 68], [20, 64], [21, 69], [0, 45], [3, 52], [6, 43], [9, 45], [12, 50], [15, 45], [18, 40], [21, 45]];
const musicBox = () => { const beat = .42, len = 24 * beat; return wav(len, t => TUNE.reduce((a, [b, m]) => { const u = (t - b * beat + len) % len, f = 440 * 2 ** ((m - 69) / 12); return u > 4 ? a : a + (sin(f, u) + .35 * sin(f * 3.01, u) * Math.exp(-u * 6) + .2 * sin(f * 5.4, u) * Math.exp(-u * 14)) * Math.exp(-u * 1.7) * Math.min(1, u / .003); }, 0) * .17); };
// the same tune hummed, as a voice memo would have it
const hummed = () => { const N = [[0, 1, 57], [1, 1, 60], [2, 1, 64], [3, 2, 62], [5, 1, 60], [6, 1, 59], [7, 1, 55], [8, 3, 57]]; let ph = 0, f = 220; return wav(6.2, t => { const b = t / .52, n = N.find(([s, d]) => b >= s && b < s + d); if (n) f += (440 * 2 ** ((n[2] - 69) / 12) - f) * .0015; ph += TAU * f * (1 + .006 * Math.sin(TAU * 5.2 * t)) / RATE; const on = n ? Math.min(1, (b - n[0]) / .18, (n[0] + n[1] - b) / .22) : 0; return (Math.sin(ph) + .4 * Math.sin(2 * ph) + .12 * Math.sin(3 * ph)) * .28 * on; }); };

/* ── the pictures, drawn here: flat shapes and light, like quick sketches for a set ── */
async function draw(name, fn) {
  const W = 1200, H = 800, c = new OffscreenCanvas(W, H), g = c.getContext('2d');
  const box = (x, y, w, h, col, r = 0) => { g.fillStyle = col; g.beginPath(); g.roundRect(x, y, w, h, r); g.fill(); };
  const glow = (x, y, r, col) => { const q = g.createRadialGradient(x, y, 0, x, y, r); q.addColorStop(0, col); q.addColorStop(1, 'rgba(0,0,0,0)'); g.fillStyle = q; g.fillRect(0, 0, W, H); };
  const poly = (pts, col) => { g.fillStyle = col; g.beginPath(); pts.forEach(([x, y], i) => i ? g.lineTo(x, y) : g.moveTo(x, y)); g.closePath(); g.fill(); };
  const suitcase = (x, y, w, h, col, dark) => { g.strokeStyle = dark; g.lineWidth = 12; g.beginPath(); g.roundRect(x + w * .36, y - 34, w * .28, 50, 16); g.stroke(); box(x, y, w, h, col, 16); box(x + w * .16, y, w * .07, h, dark); box(x + w * .77, y, w * .07, h, dark); box(x + w * .45, y + 14, w * .1, 22, '#d8b25a', 4); };
  fn({ g, W, H, box, glow, poly, suitcase });
  // a little paper grain, so the flat colours do not look printed
  const d = g.getImageData(0, 0, W, H); for (let i = 0; i < d.data.length; i += 4) { const n = (Math.random() - .5) * 11; d.data[i] += n; d.data[i + 1] += n; d.data[i + 2] += n; } g.putImageData(d, 0, 0);
  return addImage(new File([await c.convertToBlob({ type: 'image/png' })], name + '.png', { type: 'image/png' }));
}
const PICS = {
  klefi: p => { p.box(0, 0, 1200, 800, '#1d1813'); p.poly([[180, 90], [1020, 90], [1020, 560], [180, 560]], '#8a6238'); for (let x = 180; x < 1020; x += 140) p.box(x, 90, 4, 470, '#6f4c29'); p.poly([[180, 560], [1020, 560], [1200, 800], [0, 800]], '#4b3623'); p.box(600, 0, 5, 190, '#0d0a08'); p.glow(602, 215, 430, 'rgba(255,214,140,.75)'); p.box(586, 188, 34, 46, '#fff3cf', 17); p.box(240, 470, 400, 46, '#c9c0ae', 8); p.box(240, 512, 400, 66, '#58636b', 6); p.box(252, 430, 110, 50, '#e8e0cf', 14); p.box(800, 440, 170, 14, '#3b2817'); p.box(812, 454, 12, 110, '#3b2817'); p.box(946, 454, 12, 110, '#3b2817'); p.suitcase(330, 640, 190, 130, '#7c2f22', '#4b1a12'); p.suitcase(560, 652, 170, 118, '#2f4a56', '#1b2c34'); },
  toskur: p => { p.box(0, 0, 1200, 800, '#15110f'); p.poly([[470, 0], [730, 0], [1130, 800], [70, 800]], 'rgba(240,206,150,.22)'); p.glow(600, 640, 520, 'rgba(240,200,140,.45)'); p.suitcase(300, 380, 300, 220, '#8c3524', '#541c12'); p.suitcase(640, 410, 260, 190, '#34545f', '#1d3138'); p.g.fillStyle = 'rgba(0,0,0,.45)'; p.g.beginPath(); p.g.ellipse(600, 608, 350, 24, 0, 0, TAU); p.g.fill(); },
  geymsla: p => { p.box(0, 0, 1200, 800, '#0d1014'); const cols = ['#5b3a2a', '#a1493a', '#3f5560', '#b08d4a', '#6f7d62', '#8a8478']; let k = 0; for (let y = 120; y < 760; y += 160) { for (let x = 60; x < 1120; x += 96) { const h = 46 + (k * 37) % 70, w = 44 + (k * 23) % 40; p.box(x, y + 104 - h, w, h, cols[k++ % 6], k % 3 ? 4 : 30); } p.box(30, y + 104, 1140, 14, '#2c2018'); } p.g.globalCompositeOperation = 'multiply'; const q = p.g.createRadialGradient(760, 330, 40, 760, 330, 420); q.addColorStop(0, '#fff6dc'); q.addColorStop(.45, '#8d8064'); q.addColorStop(1, '#0c1016'); p.g.fillStyle = q; p.g.fillRect(0, 0, 1200, 800); p.g.globalCompositeOperation = 'source-over'; },
  bur: p => { p.box(0, 0, 1200, 800, '#070b14'); p.glow(600, 300, 620, 'rgba(60,110,220,.6)'); p.box(330, 130, 540, 320, '#12244a', 10); p.box(350, 150, 500, 280, '#3567b8', 6); p.box(470, 230, 150, 70, '#9fc2f2', 4); p.box(690, 260, 60, 90, '#1b3870', 4); p.box(160, 560, 880, 130, '#141a26', 12); for (let i = 0; i < 16; i++) { p.box(200 + i * 52, 590, 6, 76, '#2b3548', 3); p.box(190 + i * 52, 600 + (i * 29) % 50, 26, 14, i % 5 ? '#8aa0c4' : '#ff6a3d', 3); } },
  morgunn: p => { const q = p.g.createLinearGradient(0, 0, 0, 800); q.addColorStop(0, '#8d9aa6'); q.addColorStop(.6, '#d5cfc4'); q.addColorStop(1, '#b7aa98'); p.g.fillStyle = q; p.g.fillRect(0, 0, 1200, 800); [[0, 360, 210], [190, 300, 170], [340, 420, 240], [560, 340, 160], [700, 390, 260], [940, 310, 280]].forEach(([x, y, w], i) => { p.box(x, y, w, 340, i % 2 ? '#5f6a73' : '#6f7a82'); for (let a = x + 24; a < x + w - 30; a += 44) for (let b = y + 30; b < 600; b += 56) p.box(a, b, 18, 26, (a + b) % 5 ? '#4d565e' : '#f0cf8e'); }); p.poly([[0, 680], [1200, 640], [1200, 800], [0, 800]], '#8b7f70'); },
  efni: p => { p.box(0, 0, 1200, 800, '#b9b2a4'); for (let x = 0; x < 1200; x += 110) p.box(x, 0, 46, 800, '#5d6770'); p.g.globalAlpha = .14; for (let i = 0; i < 1200; i += 6) p.box(i, 0, 2, 800, '#000'); for (let i = 0; i < 800; i += 6) p.box(0, i, 1200, 2, '#fff'); p.g.globalAlpha = 1; p.g.save(); p.g.translate(880, 560); p.g.rotate(-.12); p.box(-170, -120, 340, 240, '#8c3524', 6); p.g.setLineDash([16, 12]); p.g.strokeStyle = '#e6c9a0'; p.g.lineWidth = 5; p.g.strokeRect(-150, -100, 300, 200); p.g.restore(); },
};

/** makes the demo play and everything around it → the new script's id */
export async function makeDemo() {
  const now = Date.now(), day = 864e5, iso = t => new Date(t - new Date(t).getTimezoneOffset() * 6e4).toISOString().slice(0, 10);
  const lines = NOW.split('\n'), types = F.classify(lines), scenes = scenesOf(lines, types), K = scenes.map(s => s.key);
  const at = (txt, from = 0) => { const i = lines.findIndex((l, i) => i >= from && l.startsWith(txt)); if (i < 0) console.warn('demo: no line', txt); return i; };
  const id = uid(), I = () => uid();
  const put = it => items.put({ created: now, updated: now, work: id, demo: true, ...it });

  // the sounds first: the cues and the soundboard ask for them by id
  const snd = async (blob, title, secs, tags) => {
    const m = { id: I(), type: 'audio/wav', blob, name: title + '.wav', created: now };
    await media.put(m);
    const it = { id: I(), kind: 'sound', src: 'own', title, by: 'Baksviðs', license: 'own', media: [m.id], secs, note: 'Búið til í Baksviðs fyrir sýnisverkið', tags: ['sýnisverk', ...tags], work: id, demo: true, created: now, updated: now };
    await items.put(it); return it.id;
  };
  const S = {
    hum: await snd(hum(), 'Suð í peru', 6, ['stemning']), box: await snd(musicBox(), 'Spiladós', 10, ['tónlist']), rain: await snd(rain(), 'Rigning', 8, ['stemning', 'veður']),
    slam: await snd(slam(), 'Skellur', 2, ['brella', 'hurð']), steps: await snd(steps(), 'Fótatak á gangi', 5, ['brella']), bell: await snd(bell(), 'Klukka', 4, ['brella']),
  };
  const pic = {}; for (const k of Object.keys(PICS)) pic[k] = await draw(k, PICS[k]);

  // the look boards (the plans take their floor colour from one)
  const img = (p, size = 1, note = '') => ({ id: I(), media: p.id, a: +(p.w / p.h).toFixed(3), colors: p.colors, size, ...(note ? { note } : {}) });
  const bSet = I();
  await put({ id: bSet, kind: 'board', title: 'Klefinn', about: 'Leikmynd', cards: [
    img(pic.klefi, 2, 'Krossviður, og það má sjást. Engin hurð.'), img(pic.toskur, 1, 'Töskurnar fremst, alltaf í smá ljósi'), img(pic.morgunn, 1, 'Út um vegginn í lokin'),
    { id: I(), note: 'Allt í klefanum er falsað nema rúmið. Það er alvöru og það brakar.' }, { id: I(), color: '#8a6238', note: 'viðurinn' }, { id: I(), color: '#1d1813' },
    { id: I(), url: 'https://is.wikipedia.org/wiki/Leikhús', title: 'Hlekkur: hann má líka vera á borði' }] });
  await put({ id: I(), kind: 'board', title: 'Leikmunageymslan', about: 'Leikmynd', for: '2. þáttur', cards: [img(pic.geymsla, 2, 'Bara það sem vasaljósið lendir á sést'), { id: I(), color: '#b08d4a' }, { id: I(), color: '#3f5560' }, { id: I(), note: 'Dót úr öllum leikritum sem hafa verið sýnd hér.' }] });
  await put({ id: I(), kind: 'board', title: 'Fangabúningurinn', about: 'Búningar', for: 'LEIKARI', cards: [img(pic.efni, 2, 'Rendurnar eru saumaðar úr gömlum sængurverum. Rauð bót.'), { id: I(), color: '#b9b2a4' }, { id: I(), color: '#5d6770' }, { id: I(), color: '#8c3524' }, { id: I(), note: 'Undir búningnum er hann í sínum eigin fötum. Það sést ekki fyrr en í lokin.' }] });
  await put({ id: I(), kind: 'board', title: 'Ljósin fimm', about: 'Ljós', cards: [img(pic.bur, 1, 'LJÓS 2: ljósabúrið, bara skjárinn'), { id: I(), color: '#ffd08a', note: 'LJÓS 1: peran' }, { id: I(), color: '#3567b8', note: 'LJÓS 2' }, { id: I(), color: '#fff1c9', note: 'LJÓS 3: vasaljós' }, { id: I(), color: '#b8c3cd', note: 'LJÓS 4: morgunn' }, { id: I(), note: 'LJÓS 5 er ljósin í salnum. Áhorfendur sjá hver annan.' }] });

  // the ground plans, with the characters moving on their lines
  const P = (t, x, y, more = {}) => ({ id: I(), t, x, y, ...more });
  const who = (label, x, y) => P('person', x, y, { label });
  const mv = (n, txt, pos) => { const s = scenes[n], i = at(txt, s.line); return { id: I(), off: i - s.line, snip: (lines[i] || '').slice(0, 30), pos }; };
  const cell = () => ({
    wall: P('piece', 500, 72, { w: 640, h: 30, label: 'Krossviðarveggur', color: '#b98a54' }), bed: P('piece', 290, 220, { w: 130, h: 190, label: 'Rúm', sym: 'bed' }), table: P('piece', 660, 200, { w: 150, h: 80, label: 'Borð', sym: 'table' }), chair: P('piece', 660, 310, { w: 54, h: 54, label: 'Stóll', sym: 'chair', rot: 180 }),
    lamp: P('piece', 420, 150, { w: 40, h: 40, label: 'Pera', sym: 'lamp' }), c1: P('piece', 430, 480, { w: 70, h: 50, label: 'Taska', sym: 'box' }), c2: P('piece', 540, 480, { w: 70, h: 50, label: 'Taska', sym: 'box' }) });
  const p1 = { ...cell(), stool: P('piece', 850, 420, { w: 50, h: 50, label: '', sym: 'round' }), h: who('HÖFUNDUR', 850, 420), l: who('LEIKARI', 290, 250) };
  const p2 = { desk: P('piece', 500, 260, { w: 320, h: 80, label: 'Ljósaborð', sym: 'desk' }), tv: P('piece', 500, 90, { w: 200, h: 26, label: 'Skjár (MYND 1)', sym: 'tv' }), chair: P('piece', 500, 350, { w: 54, h: 54, label: '', sym: 'chair', rot: 180 }), door: P('door', 130, 470, { w: 80, label: 'Inn' }), o: who('ÓLÖF', 500, 355), m: who('MAGNEA', 130, 440) };
  const p3 = { s1: P('piece', 270, 90, { w: 300, h: 36, label: 'Hillur', sym: 'shelf' }), s2: P('piece', 700, 90, { w: 300, h: 36, label: 'Hillur', sym: 'shelf' }), s3: P('piece', 90, 300, { w: 260, h: 36, label: '', sym: 'shelf', rot: 90 }), box: P('piece', 820, 260, { w: 70, h: 70, label: 'Kassi', sym: 'box' }), door: P('door', 880, 470, { w: 80, label: 'Frá sviðinu' }), t: P('text', 500, 250, { label: 'hér lendir vasaljósið fyrst' }), l: who('LEIKARI', 860, 430), m: who('MAGNEA', 300, 360) };
  const p4 = { ...cell(), h: who('HÖFUNDUR', 300, 290), l: who('LEIKARI', 840, 160), m: who('MAGNEA', 910, 110) };
  const plans = {
    [K[0]]: { board: bSet, items: Object.values(p1), moves: [
      mv(0, 'Þögn. Peran suðar', { [p1.l.id]: { x: 390, y: 300 } }),
      mv(0, 'HÖFUNDUR flettir', { [p1.h.id]: { x: 760, y: 380 } }),
      mv(0, 'Þessar tvær.', { [p1.l.id]: { x: 400, y: 420 } }),
      mv(0, 'Það eru engar töskur', { [p1.h.id]: { x: 620, y: 430 } }),
    ] },
    [K[1]]: { board: null, items: Object.values(p2), moves: [mv(1, 'Eru þeir enn', { [p2.m.id]: { x: 330, y: 400 } }), mv(1, 'Hann fór út', { [p2.m.id]: { x: 420, y: 200 } })] },
    [K[2]]: { board: null, items: Object.values(p3), moves: [mv(2, 'Átt þú tvær', { [p3.l.id]: { x: 620, y: 330 } }), mv(2, 'MAGNEA dregur', { [p3.m.id]: { x: 450, y: 350 }, [p3.l.id]: { x: 540, y: 340 } })] },
    [K[3]]: { board: bSet, items: Object.values(p4), moves: [
      mv(3, 'LEIKARI opnar', { [p4.l.id]: { x: 430, y: 425 } }),
      mv(3, 'Ég kann engan', { [p4.h.id]: { x: 540, y: 400 } }),
      mv(3, '{LJÓS 5', { [p4.h.id]: { x: 560, y: 530 }, [p4.l.id]: { x: 430, y: 530 }, [p4.m.id]: { x: 330, y: 330 } }),
    ] },
  };

  // rehearsals: yesterday's with notes, two ahead
  const C = { h: 'Bjarni Freyr', l: 'Kári Sveinsson', o: 'Guðrún Ósk', m: 'Embla Rós' };
  const d0 = { id: I(), date: iso(now - day), from: '17:00', to: '20:00', place: 'Æfingasalurinn', free: {}, scenes: [K[0], K[1]], note: 'Fyrsta rennsli á fyrsta þætti.' };
  const d1 = { id: I(), date: iso(now + 3 * day), from: '17:00', to: '20:00', place: 'Æfingasalurinn', free: { [C.o]: 'n' }, scenes: [K[0], K[2]], note: 'Komið í þægilegum fötum. Töskurnar verða komnar.' };
  const d2 = { id: I(), date: iso(now + 5 * day), from: '16:00', to: '21:00', place: 'Stóra sviðið', free: { [C.m]: 'm' }, scenes: [...K], note: 'Rennsli með ljósum og hljóði.' };
  const note = (txt, whoN, text, done = false) => { const i = at(txt); return { id: I(), day: d0.id, line: i, snip: (lines[i] || '').slice(0, 40), who: whoN, text, done, at: now - day }; };

  // what the actor playing LEIKARI already knows by heart: the first half
  const mine = readingOf(NOW, types, { directions: true }).filter(t => t.who === 'LEIKARI');
  const learn = { LEIKARI: Object.fromEntries(mine.slice(0, Math.ceil(mine.length / 2)).map(t => [t.line + ':' + t.text.slice(0, 24), 1])) };

  const pads = [['fx', S.slam, .9], ['fx', S.steps, .8], ['fx', S.bell, .8], ['mood', S.hum, .6], ['mood', S.rain, .6], ['music', S.box, .7]]
    .map(([kind, sound, vol]) => ({ id: I(), sound, kind, vol, loop: kind === 'mood', fade: { fx: 0, mood: 3, music: 2 }[kind] }));

  const sc = {
    id, title: 'Tvær töskur (sýnisverk)', text: NOW, created: now, updated: now, demo: true, demoV: DEMO_V,
    meta: { title: 'Tvær töskur', credit: 'Höfundur', author: 'Sýnisverk Baksviðs', draft: '3. uppkast', contact: 'nafn@example.com', source: 'Hugmyndin er sótt í „Tvíleik fyrir höfund og leikara“ eftir Benóný Ægisson. Textinn er nýr.' },
    sceneNums: true,
    print: { paper: 'a4', title: true, cast: true, wm: 'DRÖG' },
    chars: {
      'HÖFUNDUR': { desc: 'Um fimmtugt. Hefur skrifað sama leikritið í fimmtán ár og haldið allan tímann að það væri um einhvern annan.' },
      LEIKARI: { desc: 'Gerir það sem stendur í handritinu, þangað til hann les það.' },
      'ÓLÖF': { desc: 'Sýningarstjóri. Ræður yfir ljósi og myrkri og hefur aldrei verið spurð hvort sé betra.' },
      MAGNEA: { desc: 'Þrífur húsið á nóttunni. Eina manneskjan sem veit hvað er undir rúminu.' },
      'RÖDDIN': { desc: 'Úr útvarpinu. Sést aldrei. Sama leikkona og leikur Magneu.' },
    },
    plot: {
      'HÖFUNDUR': { [K[0]]: 'Brún peysa, lesgleraugu í bandi', [K[3]]: 'Sama peysa, gleraugun á nefinu, sokkaleistar' },
      LEIKARI: { [K[0]]: 'Röndóttur fangabúningur, rauð bót', [K[1]]: 'Sami búningur (bara á skjánum)', [K[2]]: 'Fangabúningur, yfirhöfn úr geymslunni', [K[3]]: 'Eigin föt undir opnum búningnum' },
      'ÓLÖF': { [K[1]]: 'Svört föt, heyrnartól um hálsinn', [K[3]]: 'Sést ekki (bara röddin)' },
      'RÖDDIN': { [K[0]]: 'Sést ekki (upptaka)' },
      MAGNEA: { [K[1]]: 'Blá svunta með vösum, gúmmístígvél', [K[2]]: 'Sama', [K[3]]: 'Svuntan komin af, kápa' },
    },
    props: {
      handrit: { note: 'Slitið, límt saman á kjölnum. Magnea les af því í lokin: fyrsta síðan verður að vera rétt.', source: 'Búið til' },
      teppi: { note: 'Grátt ullarteppi, þarf að hylja handritið alveg', source: 'Leikmunadeild' },
      'ferðatöskur': { note: 'Tvær, gamlar, ein rauð og ein blá. Verða að standa sjálfar.', source: 'Góði hirðirinn' },
      kaffibolli: { note: 'Kalt kaffi, ekki leikið', source: 'Kaffistofan' },
      'skúringafata': { note: 'Með vatni í 1. þætti, tóm í lokin', source: 'Húsið á hana' },
      'vasaljós': { note: 'Nýjar rafhlöður á hverju kvöldi', source: 'Ljósadeild' },
      lykill: { note: 'Stór, svo hann sjáist frá aftasta bekk', source: 'Leikmunadeild' },
      miði: { note: 'Nýr á hverri sýningu', source: 'Búið til' },
    },
    cuefx: {
      SQ1: { sound: S.hum, vol: .5, loop: true, fade: 2, out: 1 },
      SQ2: { sound: S.box, vol: .6, loop: true, fade: 2, carry: true },
      SQ3: { dip: .25, dipOf: 'SQ2', fade: 1 },
      SQ4: { dip: 1, dipOf: 'SQ2', fade: 2 },
      SQ5: { sound: S.rain, vol: .6, loop: true, fade: 3, stop: true },
      SQ6: { sound: S.slam, vol: .9, fade: 0, dip: .4 },
      SQ7: { sound: S.box, vol: .8, loop: false, fade: 1 },
      LX1: { color: '#ffd08a', level: .45, fade: 3 }, LX2: { color: '#3f6fd0', level: .45, fade: 1 }, LX3: { color: '#fff1c9', level: .25, fade: 1 }, LX4: { color: '#b8c3cd', level: .65, fade: 5 }, LX5: { color: '#ffffff', level: 1, fade: 4 },
    },
    board: { pads, master: .9, fade: 2 },
    plans, learn,
    reh: {
      cast: { 'HÖFUNDUR': C.h, LEIKARI: C.l, 'ÓLÖF': C.o, MAGNEA: C.m, 'RÖDDIN': C.m }, factor: 10, days: [d0, d1, d2],
      mail: { [C.h]: 'bjarni@example.com', [C.l]: 'kari@example.com', [C.m]: 'embla@example.com' },
      notes: [
        note('Fjórtán.', ['LEIKARI'], 'Ekki fyndið. Hann taldi þær í alvöru.'),
        note('Hvaða töskur?', ['HÖFUNDUR'], 'Lengri þögn á undan. Hann sér þær og ákveður að sjá þær ekki.'),
        note('Það eru samt töskur', ['HÖFUNDUR', 'LEIKARI'], 'Alveg á sama tíma. Enn of mikið eins og samtal.', true),
        note('Hann fór út um vegginn', ['MAGNEA'], 'Ekki hissa. Henni finnst þetta eðlilegt.'),
        note('> MYRKUR', ['*'], 'Öll: skiptingin í ljósabúrið má ekki taka meira en átta sekúndur.'),
      ],
    },
    reads: [{ at: now - 4 * day, total: 412, scenes: { [K[0]]: 142, [K[1]]: 84, [K[2]]: 76, [K[3]]: 110 }, rate: 1, whole: true }],
    runs: [{ id: I(), at: now - day, scenes: { [K[0]]: 205, [K[1]]: 96, [K[2]]: 88, [K[3]]: 176 } }],
    scraps: [
      { id: I(), at: now - 2 * day, scene: 'KLEFINN — UNDIR MORGUN', text: '@LEIKARI\nHvað ef hin taskan er full?\n\n@HÖFUNDUR\nÞá er hún þung. Það er allt og sumt.' },
      { id: I(), at: now - 6 * day, scene: 'LJÓSABÚRIÐ — Á SAMA TÍMA', text: '@ÓLÖF\nÉg hef slökkt ljósin hér fjögur þúsund sinnum. Enginn hefur sagt góða nótt.' },
    ],
    pitch: {
      logline: 'Höfundur og leikari loka sig inni í fangaklefa úr krossviði til að æfa leikrit, en á sviðinu standa tvær ferðatöskur sem enginn skrifaði.',
      synopsis: 'Það er komið fram yfir miðnætti og æfingin gengur illa. Höfundurinn les fyrir, leikarinn þjáist eftir pöntun. Svo spyr leikarinn einfaldrar spurningar: hver á þessar töskur?\n\nEnginn vill kannast við þær, hvorki sýningarstjórinn í ljósabúrinu né konan sem þrífur húsið á nóttunni. Hún er þó sú eina sem veit að klefinn hefur aldrei verið læstur.\n\n„Tvær töskur“ er stutt gamanleikrit um það hver ræður því hvenær sögu lýkur.',
      needs: 'Lítið svið, fjórir leikarar, eitt rúm sem brakar, skjár eða skjávarpi og tvær töskur.',
    },
    prog: {
      sub: 'Gamanleikrit í tveimur þáttum', venue: 'Stóra sviðið', dates: 'Frumsýning 14. mars 2027',
      about: 'Þetta er sýnisverk: stutt leikrit sem sýnir það sem Baksviðs getur.\n\nHugmyndin kemur úr „Tvíleik fyrir höfund og leikara“ eftir Benóný Ægisson: höfundur, leikari, klefi og tvær töskur sem eru ekki í handritinu. Hér fá þeir félagsskap.',
      crew: 'Leikstjórn: [nafn]\nLeikmynd og búningar: [nafn]\nLýsing: [nafn]\nHljóðmynd: Baksviðs\nSýningarstjórn: [nafn]', thanks: 'Þakkir fá allir sem hafa spurt hver eigi töskurnar.', scenes: true, sounds: true,
    },
  };
  // the translation, with a piece in each state: by hand, a machine draft, done before the original changed, not yet
  const pieces = piecesOf(lines, types), tr = sc.tr = { lang: 'English', title: 'Two Suitcases', parts: {} };
  const piece = (start, text, more = {}) => { const p = pieces.find(p => p.text.trimStart().startsWith(start)); if (!p) return console.warn('demo: no piece', start); tr.parts[p.key] = { text, src: p.text, at: now, auto: false, ...more }; };
  piece('# FYRSTI', '# ACT ONE'); piece('# ANNAR', '# ACT TWO');
  piece('.KLEFINN — ÆFING', EN1); piece('.LJÓSABÚRIÐ', EN2, { auto: true });
  piece('.LEIKMUNAGEYMSLAN', EN3, { src: piecesOf(OLD.split('\n'), F.classify(OLD.split('\n'))).find(p => p.text.trimStart().startsWith('.LEIKMUNAGEYMSLAN'))?.text || '' });

  // the versions: the first draft, the one that went to the cast, and the blue revision marked from it
  await versions.add({ script: id, name: 'Fyrsta uppkast (bara klefinn)', text: OLD.slice(0, OLD.indexOf('.LJÓSABÚRIÐ')), at: now - 20 * day });
  const vOld = await versions.add({ script: id, name: 'Til leikhópsins', text: OLD, at: now - 5 * day });
  sc.rev = { base: vOld, name: 'Til leikhópsins', colour: 1, since: now - 5 * day };
  await scripts.put(sc);

  // Hugmyndir: pinned, tagged, with a picture, a hummed tune, loose, in the drawer, in the bin
  const tune = { id: I(), type: 'audio/wav', blob: hummed(), name: 'stef.wav', created: now }; await media.put(tune);
  const idea = (text, ago, more = {}) => put({ id: I(), kind: 'idea', text, media: [], created: now - ago * 36e5, updated: now - ago * 36e5, ...more });
  await idea('Hvað ef töskurnar standa á sviðinu þegar áhorfendur koma inn, og einhver þeirra spyr hver eigi þær? #töskur #upphaf', 2, { pinned: true });
  await idea('Stefið úr spiladósinni, raulað í símann á leiðinni heim. #tónlist', 20, { audio: tune.id });
  await idea('Taskan má vera rauð. Það eina rauða í verkinu þangað til bótin sést á búningnum. #töskur #búningar', 26, { media: [pic.toskur.id] });
  await idea('Magnea er sú eina sem segir satt allan tímann. Taka eftir því í næstu umferð. #persónur', 50);
  await idea('Heyrt í strætó: „Ég er ekki týnd, ég er bara ekki komin.“ #setningar', 75, { work: null });
  await idea('Annað leikrit: allt gerist í leikmunageymslunni og hlutirnir muna eftir sýningunum. #næst', 120, { drawer: true });
  await idea('Fangavörður sem kemur aldrei, bara nefndur. (Nei, það er annað leikrit.)', 160, { trashed: true });

  // Dagbók: the work's own pages, and one general
  const diary = (ago, text, more = {}) => put({ id: I(), kind: 'diary', day: iso(now - ago * day), text, media: [], created: now - ago * day, ...more });
  await diary(0, 'Breytti fjórum línum eftir æfinguna í gær. Þær eru merktar með bláu á spássíunni, svo leikhópurinn sjái þær strax.');
  await diary(1, 'Fyrsta rennsli á fyrsta þætti: rúmlega fimm mínútur, mínútu lengra en í samlestrinum. Þögnin á undan „Hvaða töskur?“ er orðin fyndin án þess að neinn reyni.\n\nMuna: Ólöf þarf að sjá á klukku.', { media: [pic.klefi.id] });
  await diary(4, 'Samlestur við eldhúsborðið. Allir hlógu að krossviðnum nema sá sem á að smíða hann.');
  await diary(2, 'Þetta er almenna dagbókin, fyrir allt sem tilheyrir engu verki. Dagbók sýnisverksins er í listanum til hliðar.\n\nSá leiksýningu í kvöld þar sem allt gerðist í einum stiga. Hugsaði alla leiðina heim um hvað einn hlutur getur borið mikið.', { work: null, media: [pic.morgunn.id] });

  // Umsóknir: something in every state
  const sub = more => put({ id: I(), kind: 'sub', ...more });
  await sub({ type: 'Leikhús', to: 'Leikhúsið við höfnina (dæmi)', what: 'Handrit og stutt lýsing', deadline: iso(now + 6 * day), status: 'Í vinnslu', note: 'Senda 3. uppkast, ekki 2.', link: 'https://example.com',
    pack: { parts: { logline: true, synopsis: true, facts: true, chars: true, sample: true, bio: true, needs: true }, scenes: [K[0]] } });
  await sub({ type: 'Keppni', to: 'Stuttverkakeppnin (dæmi)', what: 'Verk undir 15 mínútum', deadline: iso(now + 40 * day), status: 'Hugmynd' });
  await sub({ type: 'Styrkur', to: 'Sviðslistasjóður (dæmi)', what: 'Umsókn um styrk', deadline: iso(now - 10 * day), sent: iso(now - 12 * day), answerBy: iso(now + 20 * day), status: 'Send', amount: '1.500.000 kr.' });
  await sub({ type: 'Hátíð', to: 'Leiklistarhátíð að vori (dæmi)', what: 'Leiklestur, 10 mínútur', sent: iso(now - 45 * day), status: 'Já', note: 'Leiklestur með fjórum leikurum.' });
  await sub({ type: 'Leikhús', to: 'Kjallaraleikhúsið (dæmi)', what: 'Handrit', sent: iso(now - 60 * day), status: 'Biðlisti' });
  await sub({ type: 'Styrkur', to: 'Ferðastyrkur (dæmi)', what: 'Vinnustofa erlendis', sent: iso(now - 70 * day), status: 'Nei', amount: '200.000 kr.' });

  // a draft for the website, waiting in /admin: nothing is published from here
  await put({ id: I(), kind: 'post', status: 'draft', title: 'Hver á töskurnar? (sýnisdæmi)', text: 'Í gær renndum við fyrsta þætti í fyrsta sinn. *Töskurnar* voru ekki komnar, svo við notuðum tvo stóla.\n\nÞað var næstum betra.' });
  return id;
}
