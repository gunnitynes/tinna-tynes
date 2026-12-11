/* Baksviðs — Spyrja: the dramaturg. The one rule, decided with Gunnar: it ASKS. It never writes,
   suggests or rewrites a word of her play, and it does not judge.
   Stokkurinn   a deck of questions, here on the page, no connection, no AI: one at a time.
   Atriðið      Gemini reads the scene she is in and gives back three to five questions.
   Viðtal       she interviews a character, who answers as themself (never in script form).
   Samfella     Gemini reads the whole play and points at what does not agree with itself
                (names, ages, time, who knows what) — and only points.
   Gemini runs with her own key from Google AI Studio, kept only in this browser. The answers that
   must be questions come back as a list the page checks: anything that is not a question is dropped. */
import { $, h, fill, grow, L, EN, LANG } from './ui.js?v=20261211o';
import * as F from './fountain.js?v=20261211o';

const DECK_EN = {
  'The character': [
    'What does the character want more than anything, and what stands in the way?',
    'What would the character never say out loud?',
    'What is the character hiding, and from whom?',
    'What did the character do the day before the play begins?',
    'What is the character afraid others will see in them?',
    'How does the character talk when nobody is listening?',
    'What is in the character’s pocket?',
    'When did the character last lie, and why?',
    'What has the character lost that they never mention?',
    'Which object would the character save from a fire?',
    'What does the character change about themself when they walk into a room full of people?',
    'What would the character do if they had nothing to lose?',
  ],
  'The scene': [
    'What does each person in this scene want, and does anyone get it?',
    'What is different at the end of the scene from the beginning?',
    'Why does nobody leave the room?',
    'What happens if the scene starts later, in the middle of a conversation?',
    'Who has the power in the scene, and when does it change hands?',
    'What does everyone in the scene know that nobody says?',
    'What does the audience know that the characters don’t, or the other way round?',
    'What happens if one of the characters stays silent the whole scene?',
    'Where in the scene does the silence matter most?',
    'Which word in the scene means something other than what it says?',
    'What stops the scene from resolving straight away?',
    'Which image does the audience take away from the scene?',
  ],
  'The world': [
    'Which rules hold in this world that don’t hold outside the theatre?',
    'What can be heard outside the window?',
    'What does something cost in this world, and who pays?',
    'What is forbidden here, and who makes sure it stays forbidden?',
    'What time of year is it, and does it matter?',
    'What would a stranger notice first if they walked onto the stage?',
    'Which object on the stage carries the most story?',
    'What has just happened offstage?',
  ],
  'The play': [
    'What is the play about, in one sentence you wouldn’t dare say out loud?',
    'Which question does the play ask without answering it?',
    'Why does this have to happen on a stage and not on a screen?',
    'What do you want the audience to feel when the lights come back up?',
    'Where in the play are you afraid to go further?',
    'Which scene would you cut first, and what does that tell you?',
    'Where is the play funny and painful at the same time?',
    'Which line in the play is the truest?',
  ],
  'When nothing comes': [
    'What is the worst thing that could happen now?',
    'What if this scene happened ten years later?',
    'Who is in the room who hasn’t said anything yet?',
    'What would the character do if they knew nobody was watching?',
    'What are you avoiding writing?',
    'What happens if the conversation moves to another place?',
    'Which sound would change everything in the scene?',
    'What happened just before the scene began?',
  ],
};
const DECK_IS = {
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
export const DECK = EN ? DECK_EN : DECK_IS;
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
const RULE = `Þú ert dramatúrg sem vinnur með ungu leikskáldi, Tinnu. Mikilvægasta reglan, sem gildir alltaf: þú skrifar aldrei texta fyrir verkið. Þú stingur ekki upp á replikum, orðalagi, atriðum, endum, titlum eða lausnum, og endurskrifar ekkert. Þú dæmir ekki hvort eitthvað sé gott eða slæmt. Þú spyrð spurninga sem hjálpa henni að sjá eigið verk skýrar. Spurningarnar mega ekki fela tillögu (ekki „Hvað ef hún segði …?“). Ef hún biður þig að skrifa eitthvað, svararðu með spurningu í staðinn. Skrifaðu á eðlilegri, vandaðri íslensku. Kyn: þegar þú talar um persónu, leikara eða manneskju sem textinn gefur ekki kyn (með fornöfnum eins og hann, hún eða hán, eða nafni sem segir það skýrt), notaðu kynhlutlaust mál: þau, þeirra, þeim (t.d. „Hvað vilja þau?“, „línurnar þeirra“), aldrei „hann/hún“ eða „hans/hennar“. Ef textinn gefur kyn, fylgdu honum.`;
const RULE_EN = `You are a dramaturg working with a young playwright, Tinna. The most important rule, which always holds: you never write text for the play. You do not suggest lines, wording, scenes, endings, titles or solutions, and you rewrite nothing. You do not judge whether something is good or bad. You ask questions that help her see her own play more clearly. The questions must not hide a suggestion (not “What if she said …?”). If she asks you to write something, answer with a question instead. Write in natural, careful English. The play itself may be in Icelandic or English; always answer in English. Gender: when you refer to a character, actor or person whose gender the text does not give (by pronouns such as he, she or they, or by a name that makes it clear), use gender-neutral language: they, them, their, never “he/she” or “his/her”. Where the text gives a gender, follow it.`;
const rule = () => EN ? RULE_EN : RULE;

async function gemini({ system, contents, schema, temperature = .8 }) {
  const key = localStorage.getItem(KEY);
  if (!key) throw new Error(L('Enginn lykill', 'No key'));
  const r = await fetch(`https://generativelanguage.googleapis.com/v1beta/models/${model()}:generateContent`, {
    method: 'POST', headers: { 'Content-Type': 'application/json', 'x-goog-api-key': key },
    body: JSON.stringify({ systemInstruction: { parts: [{ text: system }] }, contents, generationConfig: { temperature, thinkingConfig: { thinkingLevel: 'low' }, ...(schema ? { responseMimeType: 'application/json', responseSchema: schema } : {}) } }),
  });
  const j = await r.json().catch(() => ({}));
  if (!r.ok) {
    const m = (j.error && j.error.message) || r.status;
    if (r.status === 400 && /API key/i.test(m)) throw new Error(L('Gemini tók ekki við lyklinum. Athugaðu hann undir „Lykill“.', 'Gemini did not accept the key. Check it under “Key”.'));
    if (r.status === 429) throw new Error(L('Gemini segir: of margar beiðnir í bili. Reyndu aftur eftir smá stund.', 'Gemini says: too many requests for now. Try again in a little while.'));
    throw new Error('Gemini: ' + m);
  }
  const text = (j.candidates?.[0]?.content?.parts || []).map(p => p.text || '').join('');
  if (!text) throw new Error(L('Gemini svaraði engu', 'Gemini gave no answer') + (j.promptFeedback?.blockReason ? ' (' + j.promptFeedback.blockReason + ')' : '') + '.');
  return schema ? JSON.parse(text) : text.trim();
}
const onlyQuestions = a => (a || []).map(s => String(s).trim()).filter(s => /\?\s*$/.test(s) && s.length < 400);
const LIST = { type: 'OBJECT', properties: { questions: { type: 'ARRAY', items: { type: 'STRING' } } }, required: ['questions'] };

export async function sceneQuestions({ play, cast, scene, focus }) {
  const j = await gemini({
    system: rule(), schema: LIST,
    contents: [{ role: 'user', parts: [{ text: EN ? `The play: ${play}\nCharacters: ${cast.join(', ') || '—'}\n\nThe scene (script form: character names, speeches, stage directions):\n${scene}\n\nAsk 3 to 5 questions about this scene${focus ? ', especially about ' + focus : ''}. Each question is one sentence, addressed to the author, about what is in the text. No suggestions, no judgement. Return only the questions.` : `Verkið: ${play}\nPersónur: ${cast.join(', ') || '—'}\n\nAtriðið (handritssnið: nöfn persóna, replikur, sviðslýsingar):\n${scene}\n\nSpurðu 3 til 5 spurninga um þetta atriði${focus ? ', einkum um ' + focus : ''}. Hver spurning er ein setning, beint til höfundarins, um það sem stendur í textanum. Engar tillögur, enginn dómur. Skilaðu bara spurningunum.` }] }],
  });
  return onlyQuestions(j.questions);
}
export async function continuity({ play, text }) {
  const j = await gemini({
    system: rule(), temperature: .2,
    schema: { type: 'OBJECT', properties: { findings: { type: 'ARRAY', items: { type: 'OBJECT', properties: { where: { type: 'STRING' }, what: { type: 'STRING' } }, required: ['where', 'what'] } } }, required: ['findings'] },
    contents: [{ role: 'user', parts: [{ text: EN ? `The play: ${play}\n\n${text.slice(0, 180000)}\n\nRead the whole script and point at what contradicts itself: names spelled two ways, ages, times and dates, who knows what and when, things or people that appear or vanish without explanation. Only point at what contradicts, one sentence each; never say how to fix it and never suggest text. “where” is the scene or place. If nothing contradicts, return an empty list.` : `Verkið: ${play}\n\n${text.slice(0, 180000)}\n\nLestu allt handritið og bentu á það sem stangast á við sjálft sig: nöfn skrifuð á tvo vegu, aldur, tíma og dagsetningar, hver veit hvað og hvenær, hluti eða fólk sem birtist eða hverfur án skýringar. Bentu bara á það sem stangast á, í einni setningu hvert; segðu aldrei hvernig á að laga það og stingdu ekki upp á texta. „where“ er atriðið eða staðurinn. Ef ekkert stangast á, skilaðu tómum lista.` }] }],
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
    else out.push(`[${EN ? 'Scene without' : 'Atriði án'} ${who}: ${p.title}${p.synopsis ? ' — ' + p.synopsis : ''}${p.speakers.length ? ' (' + p.speakers.join(', ') + ')' : ''}]`);
  }
  return out.join('\n\n').slice(0, 60000);
}
export async function interview({ play, text, who, history }) {
  return gemini({
    system: EN ? `${RULE_EN}\n\nIn this conversation you speak as the character ${who} from the play “${play}”, in the first person, and answer the author’s questions so she gets to know the character better. Build on what the script says about the character. Where the script says nothing you may answer as the character would, briefly, and say if you don’t know. Never answer in script form and never write a line or a scene for the play. At most 120 words. If the author asks for text for the play, step out of the character for one sentence and ask her a question instead.\n\nThe scenes ${who} is in, and the others in brief:\n${castBrief(text, who)}` : `${RULE}\n\nÍ þessu samtali talarðu sem persónan ${who} úr verkinu „${play}“, í fyrstu persónu, og svarar spurningum höfundarins svo hún kynnist persónunni betur. Byggðu á því sem handritið segir um persónuna. Þar sem handritið segir ekkert máttu svara eins og persónan myndi gera, stutt, og segja ef þú veist það ekki. Svaraðu aldrei í handritsformi og skrifaðu aldrei repliku eða atriði fyrir verkið. Hámark 120 orð. Ef höfundurinn biður um texta fyrir verkið, stígðu út úr persónunni í eina setningu og spurðu hana spurningar í staðinn.\n\nAtriðin sem ${who} er í, og hin í stuttu máli:\n${castBrief(text, who)}`,
    contents: history.map(m => ({ role: m.me ? 'user' : 'model', parts: [{ text: m.t }] })),
  });
}
/** the play's shape in short: each act and scene, with its line of synopsis and who is in it */
export function shapeOf(text) {
  const lines = text.split('\n'), parts = F.outline(lines, F.classify(lines));
  let n = 0;
  return parts.map(p => p.type === 'act' ? '# ' + p.title : `${++n}. ${p.title}${p.synopsis ? ' — ' + p.synopsis : ''}${p.speakers.length ? ' (' + p.speakers.join(', ') + ')' : ''} [${p.words} ${EN ? 'words' : 'orð'}]`).join('\n');
}
/** a whole act: questions about its structure, not about lines */
export async function actQuestions({ play, act, shape }) {
  const j = await gemini({
    system: rule(), schema: LIST,
    contents: [{ role: 'user', parts: [{ text: EN ? `The play: ${play}\n\nThe shape of the whole play (acts, scenes, synopsis, who is in each):\n${shape}\n\nThe act to read, in full (“${act.title}”):\n${act.text.slice(0, 150000)}\n\nRead the act as a whole and ask 4 to 6 questions about its structure: where it starts and where it ends up, what drives it forward, the order of the scenes, what each scene changes, where the weight lies, who is missing for long stretches, how it hands over to what comes after. Each question is one sentence to the author. Never propose a structure, a cut, a move or an addition, and never judge. Return only the questions.` : `Verkið: ${play}\n\nLögun alls verksins (þættir, atriði, lýsing, hver er í hverju):\n${shape}\n\nÞátturinn sem á að lesa, í heild („${act.title}“):\n${act.text.slice(0, 150000)}\n\nLestu þáttinn sem heild og spurðu 4 til 6 spurninga um byggingu hans: hvar hann byrjar og hvar hann endar, hvað knýr hann áfram, röð atriðanna, hverju hvert atriði breytir, hvar þunginn liggur, hver hverfur lengi, hvernig hann skilar af sér til þess sem kemur á eftir. Hver spurning er ein setning til höfundarins. Aldrei stinga upp á byggingu, niðurskurði, tilfærslu eða viðbót, og aldrei dæma. Skilaðu bara spurningunum.` }] }],
  });
  return onlyQuestions(j.questions);
}
/** a picture from a board: questions about what it does for the play, never what to do with it */
export async function pictureQuestions({ play, blob, about }) {
  const data = await new Promise(ok => { const r = new FileReader(); r.onload = () => ok(String(r.result).split(',')[1]); r.readAsDataURL(blob); });
  const j = await gemini({
    system: rule(), schema: LIST,
    contents: [{ role: 'user', parts: [{ inlineData: { mimeType: blob.type || 'image/jpeg', data } }, { text: EN ? `The play: ${play}\n${about ? 'Where the picture is kept: ' + about + '\n' : ''}\nThis picture is on one of the author’s mood boards. Ask 3 to 4 questions that help her see what she sees in it: what in it belongs to the play, the light, the material, the colour, the time, who would stand in it, what it leaves out. Look closely and name what is actually in the picture. One sentence each. Never suggest a design, never describe what the set or costume should be, never judge. Return only the questions.` : `Verkið: ${play}\n${about ? 'Hvar myndin er geymd: ' + about + '\n' : ''}\nÞessi mynd er á einu af útlitsborðum höfundarins. Spurðu 3 til 4 spurninga sem hjálpa henni að sjá hvað hún sér í henni: hvað í henni tilheyrir verkinu, birtan, efnið, liturinn, tíminn, hver myndi standa í henni, hvað vantar í hana. Horfðu vel og nefndu það sem raunverulega er á myndinni. Ein setning hver. Aldrei stinga upp á hönnun, aldrei lýsa því hvernig leikmynd eða búningur eigi að vera, aldrei dæma. Skilaðu bara spurningunum.` }] }],
  });
  return onlyQuestions(j.questions);
}
/** stopping for the day: one question to carry home, about what she wrote today */
export async function dayQuestion({ play, today, scene }) {
  const j = await gemini({
    system: rule(), schema: LIST, temperature: .9,
    contents: [{ role: 'user', parts: [{ text: EN ? `The play: ${play}\n\n${today ? 'What the author wrote or changed today:\n' + today.slice(0, 40000) : 'The scene she was working in:\n' + (scene || '').slice(0, 30000)}\n\nShe is stopping for the day. Ask her ONE question to carry with her until tomorrow: open, about what she wrote, the kind that works on its own in the back of the mind. One sentence. No suggestion, no judgement, no praise. Return a list with that one question.` : `Verkið: ${play}\n\n${today ? 'Það sem höfundurinn skrifaði eða breytti í dag:\n' + today.slice(0, 40000) : 'Atriðið sem hún var að vinna í:\n' + (scene || '').slice(0, 30000)}\n\nHún er að hætta í dag. Spurðu hana EINNAR spurningar til að bera með sér til morguns: opinnar, um það sem hún skrifaði, af því tagi sem vinnur sjálf aftast í huganum. Ein setning. Engin tillaga, enginn dómur, ekkert hrós. Skilaðu lista með þessari einu spurningu.` }] }],
  });
  return onlyQuestions(j.questions)[0] || null;
}

/** a sound she describes (often in Icelandic) → a few English search words for the sound libraries */
export async function soundWords(q) {
  const out = await gemini({ system: 'You turn a description of a sound, in any language (often Icelandic), into 2 to 5 English search keywords for a sound-effects library such as Freesound. Answer with the keywords only, separated by spaces, nothing else.', contents: [{ role: 'user', parts: [{ text: q }] }], temperature: .1 });
  return out.replace(/["'.,\n]+/g, ' ').trim().split(/\s+/).slice(0, 6).join(' ') || q;
}

/* ── A first draft of a translation, asked for by her, for her to go over and fix.
   This is the one place Gemini writes words for the play, and only as a translation of her own text:
   it keeps her play's form line for line, adds nothing, explains nothing. */
export async function translatePiece({ text, to, play, names }) {
  const system = `You are a literary translator of plays. Translate the playwright's text into the language she calls "${to}" (she may name it in Icelandic: enska = English, danska = Danish, sænska = Swedish, norska = Norwegian, þýska = German, franska = French, spænska = Spanish). The text is a play script in a plain-text screenplay format, one element per line:
- A line in CAPITALS on its own before speech is a CHARACTER NAME: keep it exactly as written, never translate or change it${names && names.length ? ` (the characters are: ${names.join(', ')})` : ''}.
- A line starting with "." is a SCENE HEADING and "#" an ACT heading: keep the mark, translate the words, keep capitals.
- A line in (round brackets) is how a line is said: translate inside, keep the brackets.
- [[double brackets]] are her private notes and /* */ comments: translate inside, keep the marks.
- Words in {curly brackets} are props or cues such as {LJÓS 4: …}: keep the brackets and any cue word and number exactly, translate only the description; for {word|name} translate both parts.
- "@", "=", ">" and "~" at the start of a line are format marks: keep them.
Gender: keep every pronoun and gendered form the play itself uses. Where the original does not show a character's gender (by pronouns or a name that makes it clear) and the target language forces a choice, use gender-neutral forms (in English they/them; in Icelandic þau/þeirra/þeim or hán) rather than guessing.
Keep EXACTLY the same lines in the same order, including empty lines: one translated line for each line. Add nothing, leave nothing out, explain nothing, no quotation marks around the answer. Translate for the stage: natural spoken language, keeping each character's voice, rhythm, register and any roughness or poetry as it is.`;
  const out = await gemini({ system, contents: [{ role: 'user', parts: [{ text: (play ? `(From the play “${play}”.)\n\n` : '') + text }] }], temperature: .3 });
  return out.replace(/^```[a-z]*\n?|\n?```$/g, '').replace(/^\(From the play[^\n]*\n+/, '');
}

/* ── Google's voices (gemini-3.8-flash-tts): one call per turn, WAV back, 24 kHz mono.
   Every clip is kept in the browser's cache, keyed by voice + style + words, so a line that has
   been read once is never paid for again. What new audio cost is counted per month. */
export const TTS_MODEL = 'gemini-3.8-flash-tts';
export const VOICES = [['Zephyr', 'Bright', 'Björt'], ['Puck', 'Upbeat', 'Hress'], ['Charon', 'Informative', 'Fræðandi'], ['Kore', 'Firm', 'Ákveðin'], ['Fenrir', 'Excitable', 'Æst'], ['Leda', 'Youthful', 'Ungleg'], ['Orus', 'Firm', 'Ákveðin'], ['Aoede', 'Breezy', 'Létt'], ['Callirrhoe', 'Easy-going', 'Afslöppuð'], ['Autonoe', 'Bright', 'Björt'], ['Enceladus', 'Breathy', 'Loftkennd'], ['Iapetus', 'Clear', 'Skýr'], ['Umbriel', 'Easy-going', 'Afslöppuð'], ['Algieba', 'Smooth', 'Mjúk'], ['Despina', 'Smooth', 'Mjúk'], ['Erinome', 'Clear', 'Skýr'], ['Algenib', 'Gravelly', 'Hrjúf'], ['Rasalgethi', 'Informative', 'Fræðandi'], ['Laomedeia', 'Upbeat', 'Hress'], ['Achernar', 'Soft', 'Lágvær'], ['Alnilam', 'Firm', 'Ákveðin'], ['Schedar', 'Even', 'Jöfn'], ['Gacrux', 'Mature', 'Þroskuð'], ['Pulcherrima', 'Forward', 'Framsækin'], ['Achird', 'Friendly', 'Vingjarnleg'], ['Zubenelgenubi', 'Casual', 'Óformleg'], ['Vindemiatrix', 'Gentle', 'Blíð'], ['Sadachbia', 'Lively', 'Lífleg'], ['Sadaltager', 'Knowledgeable', 'Fróð'], ['Sulafat', 'Warm', 'Hlý']];
/** dollars per second of new audio: 25 audio tokens a second, $9 per million in 2026, $18 from 2027 */
export const ttsPrice = (t = Date.now()) => 25 * (new Date(t).getFullYear() >= 2027 ? 18 : 9) / 1e6;
const SPEND = 'bs.ttsSpend';
export function ttsSpent() { try { const j = JSON.parse(localStorage.getItem(SPEND) || 'null'); const m = new Date().toISOString().slice(0, 7); return j && j.m === m ? j : { m, s: 0, usd: 0 }; } catch { return { m: '', s: 0, usd: 0 }; } }
const addSpend = sec => { const j = ttsSpent(); j.s += sec; j.usd += sec * ttsPrice(); localStorage.setItem(SPEND, JSON.stringify(j)); };
const hashStr = async s => [...new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(s)))].slice(0, 16).map(b => b.toString(16).padStart(2, '0')).join('');
const wavSeconds = buf => Math.max(0, (buf.byteLength - 44) / 48000);
/** a clip for these words in this voice: from the cache, or new from Google (and then kept) */
export async function speech({ text, voice, style = '' }) {
  const key = 'https://baksvid.voice/' + await hashStr([TTS_MODEL, voice, style, text].join('\u0001'));
  const cache = 'caches' in window ? await caches.open('bs-voices') : null;
  const hit = cache && await cache.match(key);
  if (hit) return { blob: await hit.blob(), cached: true };
  const k = localStorage.getItem(KEY);
  if (!k) throw new Error(L('Enginn Gemini-lykill (settu hann inn undir Spyrja).', 'No Gemini key (put it in under Ask).'));
  const r = await fetch('https://generativelanguage.googleapis.com/v1beta/interactions', {
    method: 'POST', headers: { 'Content-Type': 'application/json', 'x-goog-api-key': k },
    body: JSON.stringify({
      model: TTS_MODEL,
      input: [{ type: 'user_input', content: [{ type: 'text', text, ...(style ? { annotations: [{ type: 'speech_metadata', style }] } : {}) }] }],
      response_format: { type: 'audio' },
      generation_config: { speech_config: [{ voice }] },
    }),
  });
  const j = await r.json().catch(() => ({}));
  if (!r.ok) {
    const m = (j.error && j.error.message) || r.status;
    if (r.status === 429) throw new Error(L('Google segir: of margar beiðnir í bili. Bíddu smá og ýttu aftur á spila.', 'Google says: too many requests for now. Wait a little and press play again.'));
    if (/API key/i.test(String(m))) throw new Error(L('Google tók ekki við lyklinum.', 'Google did not accept the key.'));
    throw new Error('Google: ' + m);
  }
  const audio = (j.steps || []).filter(x => x.type === 'model_output').flatMap(x => x.content || []).filter(c => c.type === 'audio' && c.data).pop();
  if (!audio) throw new Error(L('Google skilaði engu hljóði.', 'Google returned no audio.'));
  const bytes = Uint8Array.from(atob(audio.data), c => c.charCodeAt(0));
  const blob = new Blob([bytes], { type: audio.mime_type || audio.mimeType || 'audio/wav' });
  addSpend(wavSeconds(bytes.buffer));
  if (cache) await cache.put(key, new Response(blob, { headers: { 'Content-Type': blob.type } })).catch(() => { });
  return { blob, cached: false };
}

/** a voice memo written out, word for word (her own words, nothing added) */
export async function transcribe(blob) {
  const data = await new Promise(ok => { const r = new FileReader(); r.onload = () => ok(String(r.result).split(',')[1]); r.readAsDataURL(blob); });
  return gemini({
    system: EN ? 'You transcribe audio recordings word for word.' : 'Þú skrifar upp hljóðupptökur orðrétt.', temperature: 0,
    contents: [{ role: 'user', parts: [{ inlineData: { mimeType: (blob.type || 'audio/webm').split(';')[0], data } }, { text: EN ? 'Write out exactly what is said in the recording, in the language it is spoken in. Nothing else: no corrections, no summary, no explanations.' : 'Skrifaðu upp nákvæmlega það sem er sagt á upptökunni, á íslensku. Ekkert annað: engar lagfæringar, engin samantekt, engar skýringar.' }] }],
  });
}

/* ── the panel ── */
/** ctx: { play(), text(), cast(), scene(), act(), work(), keep(text, work), goto(line) } */
export function createAsk(ctx) {
  let tab = 'deck', cat = null, who = null, chat = [], busy = false, scope = 'scene';
  const panel = h('aside', { class: 'bs-ask', id: 'bsAsk', 'aria-label': L('Spyrja', 'Ask'), hidden: true });
  document.body.append(panel);
  const keepBtn = q => h('button', { class: 'bs-link', type: 'button', title: L('Geyma í hugmyndum, merkt verkinu', 'Keep in ideas, tagged with the work'), onclick: e => { ctx.keep(q + L(' #spurning', ' #question'), ctx.work()); e.target.textContent = L('Geymt ✓', 'Kept ✓'); e.target.disabled = true; } }, L('Geyma', 'Keep'));
  const run = async (box, fn) => {
    if (busy) return; busy = true;
    fill(box, h('p', { class: 'bs-ask__wait mono' }, L('Gemini les …', 'Gemini is reading …')));
    try { await fn(); } catch (e) { fill(box, h('p', { class: 'bs-ask__err' }, e.message)); } finally { busy = false; }
  };

  function setup() {
    const inp = h('input', { type: 'password', autocomplete: 'off', placeholder: L('Lykillinn (byrjar á AIza…)', 'The key'), spellcheck: 'false' });
    return h('div', { class: 'bs-ask__setup' },
      h('p', {}, L('Gemini getur lesið atriði og spurt þig spurninga um það, leyft þér að taka viðtal við persónu, og fundið það sem stangast á í verkinu. Það skrifar aldrei neitt fyrir þig.', 'Gemini can read a scene and ask you questions about it, let you interview a character, and find what contradicts itself in the play. It never writes anything for you.')),
      h('p', { class: 'bs-hint' }, L('Til þess þarf lykil úr Google AI Studio, búinn til á Google-aðganginum þínum (aistudio.google.com → Get API key). Lykillinn er bara geymdur í þessum vafra og fer hvergi annað en til Google.', 'It needs a key from Google AI Studio, made on your Google account (aistudio.google.com → API Keys). The key is kept only in this browser and goes nowhere but to Google.')),
      h('div', { class: 'bs-row' }, inp, h('button', { class: 'bs-btn is-main', type: 'button', onclick: () => { const k = inp.value.trim(); if (!k) return; localStorage.setItem(KEY, k); render(); } }, L('Vista', 'Save'))),
      h('p', { class: 'bs-hint' }, L('Stokkurinn virkar án lykils.', 'The deck works without a key.')));
  }
  const needKey = () => !hasKey();

  function deck(box) {
    const q = h('p', { class: 'bs-ask__q' }, drawQuestion(cat));
    const again = () => { q.textContent = drawQuestion(cat); k.replaceWith(k = keepBtn(q.textContent)); };
    let k = keepBtn(q.textContent);
    fill(box,
      h('div', { class: 'bs-chips' }, h('button', { class: 'bs-chip' + (!cat ? ' is-on' : ''), type: 'button', onclick: () => { cat = null; render(); } }, L('Allar', 'All')),
        ...Object.keys(DECK).map(c => h('button', { class: 'bs-chip' + (cat === c ? ' is-on' : ''), type: 'button', onclick: () => { cat = c; render(); } }, c))),
      h('div', { class: 'bs-ask__card' }, q, h('div', { class: 'bs-row bs-row--end' }, k, h('button', { class: 'bs-btn', type: 'button', onclick: again }, L('Önnur spurning', 'Another question')))),
      h('p', { class: 'bs-hint' }, L('Spurningar til að hugsa með, ekki til að svara hér. „Geyma“ setur spurninguna í hugmyndirnar, merkta verkinu.', 'Questions to think with, not to answer here. “Keep” puts the question in your ideas, tagged with the work.')));
  }
  function scene(box) {
    if (needKey()) return fill(box, setup());
    const sc = ctx.scene(), act = ctx.act();
    const out = h('div', { class: 'bs-ask__out' });
    const scopes = h('div', { class: 'bs-chips' },
      h('button', { class: 'bs-chip' + (scope === 'scene' ? ' is-on' : ''), type: 'button', onclick: () => { scope = 'scene'; render(); } }, L('Atriðið', 'The scene')),
      h('button', { class: 'bs-chip' + (scope === 'act' ? ' is-on' : ''), type: 'button', onclick: () => { scope = 'act'; render(); } }, L('Allur þátturinn', 'The whole act')));
    const show = qs => fill(out, qs.length ? h('ol', { class: 'bs-qs' }, ...qs.map(q => h('li', {}, h('span', {}, q), keepBtn(q)))) : h('p', { class: 'bs-hint' }, L('Engin spurning kom til baka. Reyndu aftur.', 'No question came back. Try again.')));
    if (scope === 'act') return fill(box, scopes,
      h('p', { class: 'bs-hint' }, act ? h('span', {}, L('Gemini les ', 'Gemini reads '), h('b', {}, act.title), L(' í heild og spyr um bygginguna: röðina, hvað knýr hann áfram, hvar þunginn liggur. Ekki um einstakar línur.', ' whole and asks about its structure: the order, what drives it, where the weight lies. Not about single lines.')) : L('Skrifaðu eitthvað fyrst.', 'Write something first.')),
      h('button', { class: 'bs-btn is-main', type: 'button', disabled: !act, onclick: () => run(out, async () => show(await actQuestions({ play: ctx.play(), act, shape: shapeOf(ctx.text()) }))) }, L('Spyrja um þáttinn', 'Ask about the act')),
      out);
    const focus = h('select', { class: 'bs-sel' }, ...(EN ? [['', 'In general'], ['what the characters want', 'What the characters want'], ['what goes unsaid', 'The unsaid'], ['power and who is in charge', 'Who has the power'], ['what changes', 'What changes']] : [['', 'Almennt'], ['hvað persónurnar vilja', 'Það sem persónurnar vilja'], ['það sem er ósagt', 'Það ósagða'], ['valdið og hver ræður', 'Hver ræður'], ['hvað breytist', 'Hvað breytist']]).map(([v, l]) => h('option', { value: v }, l)));
    fill(box, scopes,
      h('p', { class: 'bs-hint' }, sc ? h('span', {}, L('Atriðið sem þú ert í: ', 'The scene you are in: '), h('b', {}, sc.title || L('Atriði', 'Scene'))) : L('Settu bendilinn í atriði í handritinu.', 'Put the cursor in a scene in the script.')),
      h('div', { class: 'bs-row' }, focus, h('button', { class: 'bs-btn is-main', type: 'button', disabled: !sc, onclick: () => run(out, async () => show(await sceneQuestions({ play: ctx.play(), cast: ctx.cast(), scene: sc.text, focus: focus.value }))) }, L('Spyrja um atriðið', 'Ask about the scene'))),
      out);
  }
  function talk(box) {
    if (needKey()) return fill(box, setup());
    const cast = ctx.cast();
    if (!who || !cast.includes(who)) { who = cast[0] || null; chat = []; }
    const log = h('div', { class: 'bs-chat' }, ...chat.map(m => h('p', { class: m.me ? 'is-me' : '' }, m.t)));
    const inp = grow(h('textarea', { rows: 1, placeholder: who ? L(`Spurðu ${who} …`, `Ask ${who} …`) : '', spellcheck: 'true', lang: LANG, onkeydown: e => { if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); send(); } } }));
    const send = async () => {
      const t = inp.value.trim(); if (!t || busy || !who) return;
      chat.push({ me: true, t }); inp.value = ''; log.append(h('p', { class: 'is-me' }, t));
      const wait = h('p', { class: 'bs-ask__wait mono' }, who + L(' hugsar …', ' is thinking …')); log.append(wait); log.scrollTop = 1e9;
      busy = true;
      try { const a = await interview({ play: ctx.play(), text: ctx.text(), who, history: chat }); chat.push({ me: false, t: a }); wait.replaceWith(h('p', {}, a)); }
      catch (e) { chat.pop(); wait.replaceWith(h('p', { class: 'bs-ask__err' }, e.message)); }
      finally { busy = false; log.scrollTop = 1e9; }
    };
    fill(box,
      cast.length ? h('div', { class: 'bs-row' }, h('select', { class: 'bs-sel', onchange: e => { who = e.target.value; chat = []; render(); } }, ...cast.map(c => h('option', { selected: c === who }, c))),
        chat.length ? h('button', { class: 'bs-link', type: 'button', onclick: () => { ctx.keep(L(`Viðtal við ${who}:\n\n`, `Interview with ${who}:\n\n`) + chat.map(m => (m.me ? '— ' : `${who}: `) + m.t).join('\n\n') + L('\n\n#viðtal', '\n\n#interview'), ctx.work()); chat = []; render(); } }, L('Geyma viðtalið', 'Keep the interview')) : null)
        : h('p', { class: 'bs-hint' }, L('Engin persóna talar enn í verkinu.', 'No character speaks in the play yet.')),
      h('p', { class: 'bs-hint' }, L('Persónan svarar sem hún sjálf, út frá handritinu, svo þú kynnist henni. Svörin fara aldrei inn í verkið.', 'The character answers as themself, from the script, so you get to know them. The answers never go into the play.')),
      log, who ? h('div', { class: 'bs-chat__in' }, inp, h('button', { class: 'bs-btn is-main', type: 'button', onclick: send }, L('Spyrja', 'Ask'))) : null);
    log.scrollTop = 1e9;
  }
  function cont(box) {
    if (needKey()) return fill(box, setup());
    const out = h('div', { class: 'bs-ask__out' });
    fill(box,
      h('p', { class: 'bs-hint' }, L('Gemini les allt verkið og bendir á það sem stangast á: nöfn, aldur, tíma, hver veit hvað. Það bendir bara á; það lagar ekkert.', 'Gemini reads the whole play and points at what contradicts itself: names, ages, time, who knows what. It only points; it fixes nothing.')),
      h('button', { class: 'bs-btn is-main', type: 'button', onclick: () => run(out, async () => {
        const f = await continuity({ play: ctx.play(), text: ctx.text() });
        fill(out, f.length ? h('ol', { class: 'bs-qs' }, ...f.map(x => h('li', {}, h('span', {}, h('b', { class: 'mono' }, x.where), ' ', x.what), keepBtn(x.where + ': ' + x.what)))) : h('p', {}, L('Ekkert fannst sem stangast á.', 'Nothing was found that contradicts itself.')));
      }) }, L('Lesa allt verkið', 'Read the whole play')),
      out);
  }
  function render() {
    const box = h('div', { class: 'bs-ask__body' });
    fill(panel,
      h('header', {}, h('h2', {}, L('Spyrja', 'Ask')), h('button', { class: 'bs-x', type: 'button', 'aria-label': L('Loka', 'Close'), onclick: () => toggle(false) }, '✕')),
      h('nav', { class: 'bs-ask__tabs' }, ...(EN ? [['deck', 'The deck'], ['scene', 'The scene'], ['talk', 'Interview'], ['cont', 'Continuity']] : [['deck', 'Stokkurinn'], ['scene', 'Atriðið'], ['talk', 'Viðtal'], ['cont', 'Samfella']]).map(([k, l]) => h('button', { type: 'button', 'aria-pressed': String(tab === k), onclick: () => { tab = k; render(); } }, l))),
      box,
      hasKey() && tab !== 'deck' ? h('footer', {}, h('button', { class: 'bs-link', type: 'button', onclick: () => { if (confirm(L('Gleyma Gemini-lyklinum í þessum vafra?', 'Forget the Gemini key in this browser?'))) { localStorage.removeItem(KEY); render(); } } }, L('Lykill: gleyma', 'Key: forget'))) : null);
    ({ deck, scene, talk, cont })[tab](box);
  }
  function toggle(on = panel.hidden) {
    panel.hidden = !on; document.body.classList.toggle('is-asking', on);
    if (on) render();
  }
  return { toggle, refresh: () => { if (!panel.hidden && tab === 'scene' && !busy) render(); } };
}

/* ── the ground plan: Gemini arranges the stage from the scene, with only the plan's own symbols.
   It places things; it writes nothing of hers. What comes back is a suggestion she takes or leaves. */
export async function stagePlan({ play, title, lines, names, syms, draft }) {
  const N = { type: 'NUMBER' }, S = { type: 'STRING' };
  const j = await gemini({
    temperature: .3,
    system: `You are an experienced stage manager drawing a simple top-down ground plan for one scene of a play, for rehearsal. The stage is a rectangle seen from above: x goes 0 (stage left as the audience sees it) to 100 (right), y goes 0 (the back wall, upstage) to 100 (the front edge, where the audience sits).
Rules:
- Use ONLY these symbols for pieces (sym): ${syms.join(', ')}, and "door" for an entrance. Never invent others; if the scene needs something not in the list, choose the closest one and put its real name in "label" (short, in the play's language).
- Put only what the scene's words ask for, or what is plainly needed to play it. Few pieces; no decoration.
- Doors and windows go on the back wall (y near 0-6) or the side edges (x near 0-4 or 96-100). Wall furniture (stove, sink, shelf, wardrobe, fireplace, tv, piano) stands against the back wall. Keep the front third of the stage (y 66-100) mostly open for acting.
- Chairs face their table; "rot" is degrees clockwise (0 = facing the audience).
- People: every character listed stands where the scene first needs them (at a door if they enter). They never stand on furniture, except sitting on a seat.
- Moves: only where a stage direction or a line clearly moves someone (enters, crosses, sits, stands, leaves). "line" is the first words of that line exactly as written in the scene. x,y is where they end up.`,
    schema: { type: 'OBJECT', properties: {
      pieces: { type: 'ARRAY', items: { type: 'OBJECT', properties: { sym: S, label: S, x: N, y: N, rot: N }, required: ['sym', 'x', 'y'] } },
      people: { type: 'ARRAY', items: { type: 'OBJECT', properties: { name: S, x: N, y: N }, required: ['name', 'x', 'y'] } },
      moves: { type: 'ARRAY', items: { type: 'OBJECT', properties: { line: S, name: S, x: N, y: N }, required: ['line', 'name', 'x', 'y'] } },
    }, required: ['pieces', 'people', 'moves'] },
    contents: [{ role: 'user', parts: [{ text: `Play: ${play || ''}\nScene: ${title || ''}\nCharacters in the scene: ${names.join(', ')}\n\nThe scene (NAME: line, or a stage direction):\n${lines.map(x => (x.who ? x.who + ': ' : '') + x.text).join('\n').slice(0, 12000)}\n\nA first guess made from its words, to improve on (x,y in 0-100):\n${JSON.stringify(draft)}` }] }],
  });
  return j;
}
