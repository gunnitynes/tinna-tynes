/* Baksviðs — Spyrja: the dramaturg. The one rule, decided with Gunnar: it ASKS. It never writes,
   suggests or rewrites a word of her play, and it does not judge.
   Stokkurinn   a deck of questions, here on the page, no connection, no AI: one at a time.
   Atriðið      Gemini reads the scene she is in and gives back three to five questions.
   Viðtal       she interviews a character, who answers as themself (never in script form).
   Samfella     Gemini reads the whole play and points at what does not agree with itself
                (names, ages, time, who knows what) — and only points.
   Gemini runs with her own key from Google AI Studio, kept only in this browser. The answers that
   must be questions come back as a list the page checks: anything that is not a question is dropped. */
import { $, h, fill, grow } from './ui.js?v=20261209g';
import * as F from './fountain.js?v=20261209g';

export const DECK = {
  'Persónan': [
    'Hvað vill persónan meira en nokkuð annað, og hvað stendur í veginum?',
    'Hvað myndi persónan aldrei segja upphátt?',
    'Hverju leynir persónan, og fyrir hverjum?',
    'Hvað gerði persónan daginn áður en verkið hefst?',
    'Hvað óttast persónan að aðrir sjái í henni?',
    'Hvernig talar persónan þegar enginn hlustar?',
    'Hvað er í vasanum hjá persónunni?',
    'Hvenær laug persónan síðast, og hvers vegna?',
    'Hvað hefur persónan misst sem hún nefnir aldrei?',
    'Hvaða hlut myndi persónan bjarga úr eldi?',
    'Hverju breytir persónan um sig þegar hún gengur inn í herbergi fullt af fólki?',
    'Hvað myndi persónan gera ef hún hefði engu að tapa?',
  ],
  'Atriðið': [
    'Hvað vill hver og einn í þessu atriði, og fær einhver það?',
    'Hvað er öðruvísi í lok atriðisins en í byrjun þess?',
    'Af hverju fer enginn út úr herberginu?',
    'Hvað gerist ef atriðið byrjar seinna, í miðju samtali?',
    'Hver ræður í atriðinu, og hvenær skiptir það um hendur?',
    'Hvað vita allir í atriðinu en enginn segir?',
    'Hvað veit áhorfandinn sem persónurnar vita ekki, eða öfugt?',
    'Hvað gerist ef ein persónan þegir allt atriðið?',
    'Hvar í atriðinu skiptir þögnin mestu?',
    'Hvaða orð í atriðinu þýðir eitthvað annað en það segir?',
    'Hvað kemur í veg fyrir að atriðið leysist strax?',
    'Hvaða mynd tekur áhorfandinn með sér úr atriðinu?',
  ],
  'Heimurinn': [
    'Hvaða reglur gilda í þessum heimi sem gilda ekki fyrir utan leikhúsið?',
    'Hvað heyrist fyrir utan gluggann?',
    'Hvað kostar eitthvað í þessum heimi, og hver borgar?',
    'Hvað er bannað hér, og hver passar að það sé bannað?',
    'Hvaða árstími er, og skiptir hann máli?',
    'Hvað tæki ókunnugur fyrst eftir ef hann gengi inn á sviðið?',
    'Hvaða hlutur á sviðinu ber mesta söguna?',
    'Hvað er nýbúið að gerast utan sviðs?',
  ],
  'Verkið': [
    'Um hvað er verkið, í einni setningu sem þú myndir ekki þora að segja upphátt?',
    'Hvaða spurningu spyr verkið án þess að svara henni?',
    'Af hverju á þetta að gerast á sviði en ekki á skjá?',
    'Hvað viltu að áhorfandinn finni þegar ljósin kvikna aftur?',
    'Hvar í verkinu ertu hrædd við að fara lengra?',
    'Hvaða atriði myndirðu klippa fyrst, og hvað segir það þér?',
    'Hvar er verkið fyndið og sárt á sama tíma?',
    'Hvaða setning í verkinu er sú sannasta?',
  ],
  'Þegar ekkert kemur': [
    'Hvað er það versta sem gæti gerst núna?',
    'Hvað ef þetta atriði gerðist tíu árum seinna?',
    'Hver er í herberginu sem hefur ekki enn sagt neitt?',
    'Hvað myndi persónan gera ef hún vissi að enginn sæi til?',
    'Hvað ertu að forðast að skrifa?',
    'Hvað gerist ef samtalið flytur á annan stað?',
    'Hvaða hljóð myndi breyta öllu í atriðinu?',
    'Hvað gerðist rétt áður en atriðið hófst?',
  ],
};
const recent = [];
export function drawQuestion(cat) {
  const pool = (cat ? DECK[cat] : Object.values(DECK).flat()).filter(q => !recent.includes(q));
  const q = pool[Math.floor(Math.random() * pool.length)] || Object.values(DECK).flat()[0];
  recent.push(q); if (recent.length > 20) recent.shift();
  return q;
}

/* ── Gemini ── */
const KEY = 'bs.gemini', MODEL_KEY = 'bs.geminiModel';
export const hasKey = () => !!localStorage.getItem(KEY);
// a named model, not "latest": an alias can move to a dearer model without notice
const model = () => localStorage.getItem(MODEL_KEY) || 'gemini-3.8-flash';
const RULE = `Þú ert dramatúrg sem vinnur með ungu leikskáldi, Tinnu. Mikilvægasta reglan, sem gildir alltaf: þú skrifar aldrei texta fyrir verkið. Þú stingur ekki upp á replikum, orðalagi, atriðum, endum, titlum eða lausnum, og endurskrifar ekkert. Þú dæmir ekki hvort eitthvað sé gott eða slæmt. Þú spyrð spurninga sem hjálpa henni að sjá eigið verk skýrar. Spurningarnar mega ekki fela tillögu (ekki „Hvað ef hún segði …?“). Ef hún biður þig að skrifa eitthvað, svararðu með spurningu í staðinn. Skrifaðu á eðlilegri, vandaðri íslensku.`;

async function gemini({ system, contents, schema, temperature = .8 }) {
  const key = localStorage.getItem(KEY);
  if (!key) throw new Error('Enginn lykill');
  const r = await fetch(`https://generativelanguage.googleapis.com/v1beta/models/${model()}:generateContent`, {
    method: 'POST', headers: { 'Content-Type': 'application/json', 'x-goog-api-key': key },
    body: JSON.stringify({ systemInstruction: { parts: [{ text: system }] }, contents, generationConfig: { temperature, thinkingConfig: { thinkingLevel: 'low' }, ...(schema ? { responseMimeType: 'application/json', responseSchema: schema } : {}) } }),
  });
  const j = await r.json().catch(() => ({}));
  if (!r.ok) {
    const m = (j.error && j.error.message) || r.status;
    if (r.status === 400 && /API key/i.test(m)) throw new Error('Gemini tók ekki við lyklinum. Athugaðu hann undir „Lykill“.');
    if (r.status === 429) throw new Error('Gemini segir: of margar beiðnir í bili. Reyndu aftur eftir smá stund.');
    throw new Error('Gemini: ' + m);
  }
  const text = (j.candidates?.[0]?.content?.parts || []).map(p => p.text || '').join('');
  if (!text) throw new Error('Gemini svaraði engu' + (j.promptFeedback?.blockReason ? ' (' + j.promptFeedback.blockReason + ')' : '') + '.');
  return schema ? JSON.parse(text) : text.trim();
}
const onlyQuestions = a => (a || []).map(s => String(s).trim()).filter(s => /\?\s*$/.test(s) && s.length < 400);
const LIST = { type: 'OBJECT', properties: { questions: { type: 'ARRAY', items: { type: 'STRING' } } }, required: ['questions'] };

export async function sceneQuestions({ play, cast, scene, focus }) {
  const j = await gemini({
    system: RULE, schema: LIST,
    contents: [{ role: 'user', parts: [{ text: `Verkið: ${play}\nPersónur: ${cast.join(', ') || '—'}\n\nAtriðið (handritssnið: nöfn persóna, replikur, sviðslýsingar):\n${scene}\n\nSpurðu 3 til 5 spurninga um þetta atriði${focus ? ', einkum um ' + focus : ''}. Hver spurning er ein setning, beint til höfundarins, um það sem stendur í textanum. Engar tillögur, enginn dómur. Skilaðu bara spurningunum.` }] }],
  });
  return onlyQuestions(j.questions);
}
export async function continuity({ play, text }) {
  const j = await gemini({
    system: RULE, temperature: .2,
    schema: { type: 'OBJECT', properties: { findings: { type: 'ARRAY', items: { type: 'OBJECT', properties: { where: { type: 'STRING' }, what: { type: 'STRING' } }, required: ['where', 'what'] } } }, required: ['findings'] },
    contents: [{ role: 'user', parts: [{ text: `Verkið: ${play}\n\n${text.slice(0, 180000)}\n\nLestu allt handritið og bentu á það sem stangast á við sjálft sig: nöfn skrifuð á tvo vegu, aldur, tíma og dagsetningar, hver veit hvað og hvenær, hluti eða fólk sem birtist eða hverfur án skýringar. Bentu bara á það sem stangast á, í einni setningu hvert; segðu aldrei hvernig á að laga það og stingdu ekki upp á texta. „where“ er atriðið eða staðurinn. Ef ekkert stangast á, skilaðu tómum lista.` }] }],
  });
  return (j.findings || []).filter(f => f && f.what);
}
/** what a character needs to know: the scenes they are in, whole; the rest as one line each
   (much less to send for every question than the whole play) */
export function castBrief(text, who) {
  const lines = text.split('\n'), types = F.classify(lines);
  const re = new RegExp('(^|[^\\p{L}])' + who.replace(/[.*+?^${}()|[\]\\]/g, '\\$&') + '([^\\p{L}]|$)', 'iu');
  const parts = F.outline(lines, types);
  if (!parts.some(p => p.type === 'scene')) return text.slice(0, 40000);
  const out = [];
  for (const p of parts) {
    const body = lines.slice(p.line, p.end);
    if (p.type === 'act') { out.push('# ' + p.title); continue; }
    if (p.speakers.includes(who) || body.some(l => re.test(l))) out.push(body.join('\n'));
    else out.push(`[Atriði án ${who}: ${p.title}${p.synopsis ? ' — ' + p.synopsis : ''}${p.speakers.length ? ' (' + p.speakers.join(', ') + ')' : ''}]`);
  }
  return out.join('\n\n').slice(0, 60000);
}
export async function interview({ play, text, who, history }) {
  return gemini({
    system: `${RULE}\n\nÍ þessu samtali talarðu sem persónan ${who} úr verkinu „${play}“, í fyrstu persónu, og svarar spurningum höfundarins svo hún kynnist persónunni betur. Byggðu á því sem handritið segir um persónuna. Þar sem handritið segir ekkert máttu svara eins og persónan myndi gera, stutt, og segja ef þú veist það ekki. Svaraðu aldrei í handritsformi og skrifaðu aldrei repliku eða atriði fyrir verkið. Hámark 120 orð. Ef höfundurinn biður um texta fyrir verkið, stígðu út úr persónunni í eina setningu og spurðu hana spurningar í staðinn.\n\nAtriðin sem ${who} er í, og hin í stuttu máli:\n${castBrief(text, who)}`,
    contents: history.map(m => ({ role: m.me ? 'user' : 'model', parts: [{ text: m.t }] })),
  });
}
/** a voice memo written out, word for word (her own words, nothing added) */
export async function transcribe(blob) {
  const data = await new Promise(ok => { const r = new FileReader(); r.onload = () => ok(String(r.result).split(',')[1]); r.readAsDataURL(blob); });
  return gemini({
    system: 'Þú skrifar upp hljóðupptökur orðrétt.', temperature: 0,
    contents: [{ role: 'user', parts: [{ inlineData: { mimeType: (blob.type || 'audio/webm').split(';')[0], data } }, { text: 'Skrifaðu upp nákvæmlega það sem er sagt á upptökunni, á íslensku. Ekkert annað: engar lagfæringar, engin samantekt, engar skýringar.' }] }],
  });
}

/* ── the panel ── */
/** ctx: { play(), text(), cast(), scene(), work(), keep(text, work), goto(line) } */
export function createAsk(ctx) {
  let tab = 'deck', cat = null, who = null, chat = [], busy = false;
  const panel = h('aside', { class: 'bs-ask', id: 'bsAsk', 'aria-label': 'Spyrja', hidden: true });
  document.body.append(panel);
  const keepBtn = q => h('button', { class: 'bs-link', type: 'button', title: 'Geyma í hugmyndum, merkt verkinu', onclick: e => { ctx.keep(q + ' #spurning', ctx.work()); e.target.textContent = 'Geymt ✓'; e.target.disabled = true; } }, 'Geyma');
  const run = async (box, fn) => {
    if (busy) return; busy = true;
    fill(box, h('p', { class: 'bs-ask__wait mono' }, 'Gemini les …'));
    try { await fn(); } catch (e) { fill(box, h('p', { class: 'bs-ask__err' }, e.message)); } finally { busy = false; }
  };

  function setup() {
    const inp = h('input', { type: 'password', autocomplete: 'off', placeholder: 'Lykillinn (byrjar á AIza…)', spellcheck: 'false' });
    return h('div', { class: 'bs-ask__setup' },
      h('p', {}, 'Gemini getur lesið atriði og spurt þig spurninga um það, leyft þér að taka viðtal við persónu, og fundið það sem stangast á í verkinu. Það skrifar aldrei neitt fyrir þig.'),
      h('p', { class: 'bs-hint' }, 'Til þess þarf lykil úr Google AI Studio, búinn til á Google-aðganginum þínum (aistudio.google.com → Get API key). Lykillinn er bara geymdur í þessum vafra og fer hvergi annað en til Google.'),
      h('div', { class: 'bs-row' }, inp, h('button', { class: 'bs-btn is-main', type: 'button', onclick: () => { const k = inp.value.trim(); if (!k) return; localStorage.setItem(KEY, k); render(); } }, 'Vista')),
      h('p', { class: 'bs-hint' }, 'Stokkurinn virkar án lykils.'));
  }
  const needKey = () => !hasKey();

  function deck(box) {
    const q = h('p', { class: 'bs-ask__q' }, drawQuestion(cat));
    const again = () => { q.textContent = drawQuestion(cat); k.replaceWith(k = keepBtn(q.textContent)); };
    let k = keepBtn(q.textContent);
    fill(box,
      h('div', { class: 'bs-chips' }, h('button', { class: 'bs-chip' + (!cat ? ' is-on' : ''), type: 'button', onclick: () => { cat = null; render(); } }, 'Allar'),
        ...Object.keys(DECK).map(c => h('button', { class: 'bs-chip' + (cat === c ? ' is-on' : ''), type: 'button', onclick: () => { cat = c; render(); } }, c))),
      h('div', { class: 'bs-ask__card' }, q, h('div', { class: 'bs-row bs-row--end' }, k, h('button', { class: 'bs-btn', type: 'button', onclick: again }, 'Önnur spurning'))),
      h('p', { class: 'bs-hint' }, 'Spurningar til að hugsa með, ekki til að svara hér. „Geyma“ setur spurninguna í hugmyndirnar, merkta verkinu.'));
  }
  function scene(box) {
    if (needKey()) return fill(box, setup());
    const sc = ctx.scene();
    const focus = h('select', { class: 'bs-sel' }, ...[['', 'Almennt'], ['hvað persónurnar vilja', 'Það sem persónurnar vilja'], ['það sem er ósagt', 'Það ósagða'], ['valdið og hver ræður', 'Hver ræður'], ['hvað breytist', 'Hvað breytist']].map(([v, l]) => h('option', { value: v }, l)));
    const out = h('div', { class: 'bs-ask__out' });
    fill(box,
      h('p', { class: 'bs-hint' }, sc ? h('span', {}, 'Atriðið sem þú ert í: ', h('b', {}, sc.title || 'Atriði')) : 'Settu bendilinn í atriði í handritinu.'),
      h('div', { class: 'bs-row' }, focus, h('button', { class: 'bs-btn is-main', type: 'button', disabled: !sc, onclick: () => run(out, async () => {
        const qs = await sceneQuestions({ play: ctx.play(), cast: ctx.cast(), scene: sc.text, focus: focus.value });
        fill(out, qs.length ? h('ol', { class: 'bs-qs' }, ...qs.map(q => h('li', {}, h('span', {}, q), keepBtn(q)))) : h('p', { class: 'bs-hint' }, 'Engin spurning kom til baka. Reyndu aftur.'));
      }) }, 'Spyrja um atriðið')),
      out);
  }
  function talk(box) {
    if (needKey()) return fill(box, setup());
    const cast = ctx.cast();
    if (!who || !cast.includes(who)) { who = cast[0] || null; chat = []; }
    const log = h('div', { class: 'bs-chat' }, ...chat.map(m => h('p', { class: m.me ? 'is-me' : '' }, m.t)));
    const inp = grow(h('textarea', { rows: 1, placeholder: who ? `Spurðu ${who} …` : '', spellcheck: 'true', lang: 'is', onkeydown: e => { if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); send(); } } }));
    const send = async () => {
      const t = inp.value.trim(); if (!t || busy || !who) return;
      chat.push({ me: true, t }); inp.value = ''; log.append(h('p', { class: 'is-me' }, t));
      const wait = h('p', { class: 'bs-ask__wait mono' }, who + ' hugsar …'); log.append(wait); log.scrollTop = 1e9;
      busy = true;
      try { const a = await interview({ play: ctx.play(), text: ctx.text(), who, history: chat }); chat.push({ me: false, t: a }); wait.replaceWith(h('p', {}, a)); }
      catch (e) { chat.pop(); wait.replaceWith(h('p', { class: 'bs-ask__err' }, e.message)); }
      finally { busy = false; log.scrollTop = 1e9; }
    };
    fill(box,
      cast.length ? h('div', { class: 'bs-row' }, h('select', { class: 'bs-sel', onchange: e => { who = e.target.value; chat = []; render(); } }, ...cast.map(c => h('option', { selected: c === who }, c))),
        chat.length ? h('button', { class: 'bs-link', type: 'button', onclick: () => { ctx.keep(`Viðtal við ${who}:\n\n` + chat.map(m => (m.me ? '— ' : `${who}: `) + m.t).join('\n\n') + '\n\n#viðtal', ctx.work()); chat = []; render(); } }, 'Geyma viðtalið') : null)
        : h('p', { class: 'bs-hint' }, 'Engin persóna talar enn í verkinu.'),
      h('p', { class: 'bs-hint' }, 'Persónan svarar sem hún sjálf, út frá handritinu, svo þú kynnist henni. Svörin fara aldrei inn í verkið.'),
      log, who ? h('div', { class: 'bs-chat__in' }, inp, h('button', { class: 'bs-btn is-main', type: 'button', onclick: send }, 'Spyrja')) : null);
    log.scrollTop = 1e9;
  }
  function cont(box) {
    if (needKey()) return fill(box, setup());
    const out = h('div', { class: 'bs-ask__out' });
    fill(box,
      h('p', { class: 'bs-hint' }, 'Gemini les allt verkið og bendir á það sem stangast á: nöfn, aldur, tíma, hver veit hvað. Það bendir bara á; það lagar ekkert.'),
      h('button', { class: 'bs-btn is-main', type: 'button', onclick: () => run(out, async () => {
        const f = await continuity({ play: ctx.play(), text: ctx.text() });
        fill(out, f.length ? h('ol', { class: 'bs-qs' }, ...f.map(x => h('li', {}, h('span', {}, h('b', { class: 'mono' }, x.where), ' ', x.what), keepBtn(x.where + ': ' + x.what)))) : h('p', {}, 'Ekkert fannst sem stangast á.'));
      }) }, 'Lesa allt verkið'),
      out);
  }
  function render() {
    const box = h('div', { class: 'bs-ask__body' });
    fill(panel,
      h('header', {}, h('h2', {}, 'Spyrja'), h('button', { class: 'bs-x', type: 'button', 'aria-label': 'Loka', onclick: () => toggle(false) }, '✕')),
      h('nav', { class: 'bs-ask__tabs' }, ...[['deck', 'Stokkurinn'], ['scene', 'Atriðið'], ['talk', 'Viðtal'], ['cont', 'Samfella']].map(([k, l]) => h('button', { type: 'button', 'aria-pressed': String(tab === k), onclick: () => { tab = k; render(); } }, l))),
      box,
      hasKey() && tab !== 'deck' ? h('footer', {}, h('button', { class: 'bs-link', type: 'button', onclick: () => { if (confirm('Gleyma Gemini-lyklinum í þessum vafra?')) { localStorage.removeItem(KEY); render(); } } }, 'Lykill: gleyma')) : null);
    ({ deck, scene, talk, cont })[tab](box);
  }
  function toggle(on = panel.hidden) {
    panel.hidden = !on; document.body.classList.toggle('is-asking', on);
    if (on) render();
  }
  return { toggle, refresh: () => { if (!panel.hidden && tab === 'scene' && !busy) render(); } };
}
