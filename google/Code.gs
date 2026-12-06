/**
 * Tinna Tynes — the website's small Google backend.
 *
 * Runs as Tinna's own Google account (tinnatynes@tinnatynes.com) as an Apps Script web app.
 * It does two things for the website:
 *
 *   GET  ?a=events   → her upcoming shows, read from a Google Calendar (default name "Sýningar"),
 *                      so she adds a show in Google Calendar and it appears on the site.
 *   POST (contact form) → emails her the message (reply goes straight to the sender) and keeps
 *                      a copy in a Google Sheet ("Vefsíða — skilaboð") in her Drive.
 *   GET  ?a=slots    → open booking times: her rules (days, hours, length, in data/site.json →
 *                      booking) minus everything busy in her Google Calendar.
 *   POST {a:'book'}  → books one of those times: an event in her calendar with the guest invited
 *                      (Google sends the invitation, with a Meet link), and a note to her.
 *
 *   GET  ?a=photos   → the pictures in her Drive folder "Vefsíða — myndir", in name order (01 …, 02 …);
 *                      the file name is the caption. She drops photos in, the site shows them.
 *   GET  ?a=cv       → her CV, the Google Doc "Ferilskrá — Tinna Tynes", as a fresh PDF.
 *   POST {a:'reserve'} → reserves seats for a show in "Sýningar" whose description has a line
 *                      "Sæti: 40". Kept in the sheet (tab "Sætapantanir"); she and the guest get an email.
 *   GET  ?a=guestbook&w=slug → the words the audience left in a show's programme (tab "Gestabók";
 *                      untick "Birta" in the sheet to hide one).
 *   POST {a:'guest'} → leaves words in a programme's guestbook; she gets an email.
 *   thankGuests()    → runs every morning (trigger made by `setupProgramme`): everyone who reserved
 *                      seats for a show that ended in the last day gets one thank-you email,
 *                      with a link to the show's programme and guestbook.
 *
 * Run `setupExtras` once to create the photo folder, the CV doc and a sample show (all samples,
 * named as such, for her to replace). Run `setupProgramme` once for the guestbook and the
 * morning thank-you emails.
 *
 * Needs the advanced "Google Calendar API" service (appsscript.json in this folder lists it).
 *
 * Setup (also in google/LEIÐBEININGAR.md and in the admin's Google tab):
 *   1. script.google.com → New project → paste this file → Save.
 *   2. Run `setup` once (approve the permissions). It creates the calendar and the sheet.
 *   3. Deploy → New deployment → Web app → Execute as: Me, Who has access: Anyone → Deploy.
 *   4. Copy the web app URL (ends in /exec) into the admin: Google → "Slóð á Google-tenginguna".
 *
 * Abuse protection: a hidden honeypot field, a minimum fill time, per-sender and daily caps,
 * length limits, and it only ever emails Tinna herself (never the address someone typed in).
 */

const CONFIG = {
  calendarName: 'Sýningar',     // her public shows live in this calendar
  sheetName: 'Vefsíða — skilaboð',
  maxEvents: 12,
  daysAhead: 400,
  dailyCap: 60,                 // messages per day, all senders together
  perSenderMinutes: 2,          // one message per sender per this many minutes
  siteData: 'https://tinnatynes.com/data/site.json',   // the booking rules live with the site
  tz: 'Atlantic/Reykjavik',     // Iceland: UTC all year
  bookingsPerDay: 20,           // bookings per day, all guests together
  photoFolder: 'Vefsíða — myndir',
  cvDoc: 'Ferilskrá — Tinna Tynes',
  seatsPerReservation: 6,       // most seats one person can take at once
  reservationsPerDay: 150,      // all shows together
  site: 'https://tinnatynes.com',
  guestPerDay: 300,             // guestbook entries per day, all shows together
  thankHour: 11,                // the thank-you emails go out around this hour, the morning after
};

function setup() {
  calendar_();
  sheet_();
  Logger.log('Tilbúið. Dagatal: %s · Skjal: %s', CONFIG.calendarName, sheet_().getParent().getUrl());
}

/* ---------- GET: upcoming shows ---------- */
function doGet(e) {
  const a = (e && e.parameter && e.parameter.a) || 'events';
  if (a === 'ping') return json_({ ok: true });
  if (a === 'photos') { try { return json_(photos_()); } catch (err) { return json_({ ok: false, error: String(err.message || err) }); } }
  if (a === 'cv') { try { return json_(cv_()); } catch (err) { return json_({ ok: false, error: String(err.message || err) }); } }
  if (a === 'guestbook') { try { return json_(guestbook_(String(e.parameter.w || ''))); } catch (err) { return json_({ ok: false, error: String(err.message || err) }); } }
  if (a === 'slots') { try { return json_(slots_(true)); } catch (err) { return json_({ ok: false, error: String(err.message || err) }); } }
  if (a !== 'events') return json_({ ok: false, error: 'unknown' });

  const cache = CacheService.getScriptCache();
  const hit = cache.get('events');
  if (hit) return ContentService.createTextOutput(hit).setMimeType(ContentService.MimeType.JSON);

  const cal = calendar_();
  const now = new Date(), until = new Date(now.getTime() + CONFIG.daysAhead * 864e5);
  const tz = Session.getScriptTimeZone();
  const taken = seatsTaken_();
  // shows that ended in the last 18 hours stay in the list, so the site can say thank you the night after
  const since = new Date(now.getTime() - 18 * 36e5);
  const events = cal.getEvents(since, until).slice(0, CONFIG.maxEvents).map(ev => ({
    key: showKey_(ev),
    seats: seatsOf_(ev),
    left: Math.max(0, seatsOf_(ev) - (taken[showKey_(ev)] || 0)),
    title: ev.getTitle(),
    start: Utilities.formatDate(ev.getStartTime(), tz, "yyyy-MM-dd'T'HH:mm:ss"),
    end: Utilities.formatDate(ev.getEndTime(), tz, "yyyy-MM-dd'T'HH:mm:ss"),
    allDay: ev.isAllDayEvent(),
    place: ev.getLocation() || '',
    // the description may hold a ticket/info link; the first URL in it becomes the button
    link: ((ev.getDescription() || '').match(/https?:\/\/[^\s<>"]+/) || [''])[0],
    note: stripHtml_(ev.getDescription() || '').replace(/https?:\/\/\S+/g, '').replace(/^\s*sæti\s*:?\s*\d+\s*$/gim, '').replace(/^\s*leikskr[áa]\s*:.*$/gim, '').trim().slice(0, 220),
    prog: progSafe_(ev),
  }));
  const out = JSON.stringify({ ok: true, events });
  cache.put('events', out, 300);   // five minutes, so a busy day never hits the calendar limits
  return ContentService.createTextOutput(out).setMimeType(ContentService.MimeType.JSON);
}

/* ---------- POST: the contact form ---------- */
function doPost(e) {
  let d = {};
  try { d = JSON.parse(e.postData.contents || '{}'); } catch (err) { return json_({ ok: false, error: 'bad' }); }
  if (d.a === 'reserve') { try { return json_(reserve_(d)); } catch (err) { return json_({ ok: false, error: 'fail', detail: String(err.message || err) }); } }
  if (d.a === 'guest') { try { return json_(guest_(d)); } catch (err) { return json_({ ok: false, error: 'fail', detail: String(err.message || err) }); } }
  if (d.a === 'book') { try { return json_(book_(d)); } catch (err) { return json_({ ok: false, error: 'fail', detail: String(err.message || err) }); } }

  // bots: the hidden field is filled, or the form was sent faster than a human types
  if (d.website || (d.t && Number(d.t) < 2500)) return json_({ ok: true });

  const name = clean_(d.name, 120), email = clean_(d.email, 160), subject = clean_(d.subject, 160), message = clean_(d.message, 5000);
  if (!name || !message || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) return json_({ ok: false, error: 'missing' });

  const props = PropertiesService.getScriptProperties();
  const today = Utilities.formatDate(new Date(), 'GMT', 'yyyy-MM-dd');
  const count = props.getProperty('day') === today ? Number(props.getProperty('count') || 0) : 0;
  if (count >= CONFIG.dailyCap) return json_({ ok: false, error: 'busy' });
  const cache = CacheService.getScriptCache(), key = 'from:' + email.toLowerCase();
  if (cache.get(key)) return json_({ ok: false, error: 'wait' });

  const lock = LockService.getScriptLock();
  lock.waitLock(10000);
  try {
    sheet_().appendRow([new Date(), name, email, subject, message]);
    props.setProperties({ day: today, count: String(count + 1) });
  } finally { lock.releaseLock(); }
  cache.put(key, '1', CONFIG.perSenderMinutes * 60);

  const me = Session.getEffectiveUser().getEmail();
  MailApp.sendEmail({
    to: me,
    replyTo: email,
    name: 'Vefsíðan þín',
    subject: 'Skilaboð af vefnum: ' + (subject || name),
    body: name + ' <' + email + '> skrifaði:\n\n' + message + '\n\n— Svaraðu þessum pósti til að svara ' + name + ' beint.',
  });
  return json_({ ok: true });
}

/* ---------- booking ---------- */
// her rules, from the site's data (cached 5 min); everything clamped to something sane
function rules_() {
  const cache = CacheService.getScriptCache();
  let j = cache.get('rules');
  if (!j) {
    const r = UrlFetchApp.fetch(CONFIG.siteData + '?t=' + Date.now(), { muteHttpExceptions: true });
    if (r.getResponseCode() !== 200) throw new Error('site data ' + r.getResponseCode());
    j = JSON.stringify(JSON.parse(r.getContentText()).booking || {});
    cache.put('rules', j, 300);
  }
  const b = JSON.parse(j);
  const n = (v, lo, hi, d) => { v = Number(v); return isFinite(v) ? Math.min(hi, Math.max(lo, Math.round(v))) : d; };
  const hm = (v, d) => { const m = /^(\d{1,2}):(\d{2})$/.exec(String(v || '')); return m ? Math.min(1440, Number(m[1]) * 60 + Number(m[2])) : d; };
  const days = (Array.isArray(b.days) ? b.days : [1, 2, 3, 4, 5]).map(Number).filter(x => x >= 0 && x <= 6);
  return {
    on: b.own !== false, days, from: hm(b.from, 600), to: hm(b.to, 960),
    minutes: n(b.minutes, 10, 240, 30), gap: n(b.gap, 0, 120, 15), notice: n(b.notice, 0, 24 * 21, 24), ahead: n(b.ahead, 1, 90, 28),
    meet: b.meet !== false, title: String(b.title || 'Spjall').slice(0, 80),
  };
}
// busy stretches in her own calendar and the shows calendar, as [start, end] in ms
function busy_(from, to) {
  const items = [{ id: 'primary' }];
  const shows = CalendarApp.getCalendarsByName(CONFIG.calendarName)[0];
  if (shows) items.push({ id: shows.getId() });
  const r = Calendar.Freebusy.query({ timeMin: from.toISOString(), timeMax: to.toISOString(), items });
  const out = [];
  Object.keys(r.calendars || {}).forEach(k => (r.calendars[k].busy || []).forEach(b => out.push([new Date(b.start).getTime(), new Date(b.end).getTime()])));
  return out;
}
function slots_(useCache) {
  const cache = CacheService.getScriptCache();
  if (useCache) { const hit = cache.get('slots'); if (hit) return JSON.parse(hit); }
  const R = rules_();
  const out = { ok: true, on: R.on, minutes: R.minutes, meet: R.meet, title: R.title, tz: CONFIG.tz, slots: [] };
  if (R.on && R.days.length) {
    const now = Date.now(), first = now + R.notice * 36e5;
    const t0 = new Date(); const day0 = Date.UTC(t0.getUTCFullYear(), t0.getUTCMonth(), t0.getUTCDate());   // Iceland is UTC
    const until = new Date(day0 + (R.ahead + 1) * 864e5);
    const busy = busy_(new Date(now), until), gap = R.gap * 6e4, len = R.minutes * 6e4;
    for (let k = 0; k <= R.ahead; k++) {
      const day = day0 + k * 864e5;
      if (R.days.indexOf(new Date(day).getUTCDay()) < 0) continue;
      for (let m = R.from; m + R.minutes <= R.to; m += R.minutes) {
        const s = day + m * 6e4, e = s + len;
        if (s < first) continue;
        if (busy.some(b => s - gap < b[1] && e + gap > b[0])) continue;
        out.slots.push(new Date(s).toISOString());
      }
    }
  }
  cache.put('slots', JSON.stringify(out), 60);
  return out;
}
function book_(d) {
  if (d.website || (d.t && Number(d.t) < 2500)) return { ok: true, start: d.start, fake: true };
  const name = clean_(d.name, 120), email = clean_(d.email, 160), note = clean_(d.note, 1500);
  if (!name || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) return { ok: false, error: 'missing' };
  const start = new Date(String(d.start || ''));
  if (isNaN(start)) return { ok: false, error: 'missing' };
  const iso = start.toISOString();
  const cache = CacheService.getScriptCache(), who = 'book:' + email.toLowerCase();
  if (cache.get(who)) return { ok: false, error: 'wait' };
  const props = PropertiesService.getScriptProperties();
  const today = Utilities.formatDate(new Date(), 'GMT', 'yyyy-MM-dd');
  const count = props.getProperty('bday') === today ? Number(props.getProperty('bcount') || 0) : 0;
  if (count >= CONFIG.bookingsPerDay) return { ok: false, error: 'busy' };

  const lock = LockService.getScriptLock();
  lock.waitLock(15000);
  try {
    const free = slots_(false);                       // fresh: someone may have just taken it
    if (free.slots.indexOf(iso) < 0) return { ok: false, error: 'taken' };
    const R = rules_(), end = new Date(start.getTime() + R.minutes * 6e4);
    const ev = {
      summary: R.title,
      description: (note ? note + '\n\n' : '') + 'Bókað á vefnum af ' + name + ' <' + email + '>.',
      start: { dateTime: iso, timeZone: CONFIG.tz }, end: { dateTime: end.toISOString(), timeZone: CONFIG.tz },
      attendees: [{ email: email, displayName: name }],
      reminders: { useDefault: true },
    };
    if (R.meet) ev.conferenceData = { createRequest: { requestId: Utilities.getUuid(), conferenceSolutionKey: { type: 'hangoutsMeet' } } };
    const made = Calendar.Events.insert(ev, 'primary', { conferenceDataVersion: R.meet ? 1 : 0, sendUpdates: 'all' });
    props.setProperties({ bday: today, bcount: String(count + 1) });
    cache.put(who, '1', 600);
    cache.remove('slots');
    const when = Utilities.formatDate(start, CONFIG.tz, 'd.M.yyyy') + ' kl. ' + Utilities.formatDate(start, CONFIG.tz, 'HH:mm');
    MailApp.sendEmail({
      to: Session.getEffectiveUser().getEmail(), replyTo: email, name: 'Vefsíðan þín',
      subject: 'Ný bókun: ' + name + ' — ' + when,
      body: name + ' <' + email + '> bókaði ' + R.title.toLowerCase() + ' ' + when + ' (' + R.minutes + ' mín).\n\n' + (note ? note + '\n\n' : '') +
        'Viðburðurinn er kominn í dagatalið þitt' + (made.hangoutLink ? ' með Meet-hlekk: ' + made.hangoutLink : '') + '.\nSvaraðu þessum pósti til að skrifa ' + name + '.',
    });
    return { ok: true, start: iso, minutes: R.minutes, meet: made.hangoutLink || '' };
  } finally { lock.releaseLock(); }
}

/* ---------- photos from Drive ---------- */
function folder_() {
  const props = PropertiesService.getScriptProperties(), id = props.getProperty('photoFolder');
  if (id) { try { const f = DriveApp.getFolderById(id); if (!f.isTrashed()) return f; } catch (err) { } }
  const it = DriveApp.getFoldersByName(CONFIG.photoFolder);
  const f = it.hasNext() ? it.next() : DriveApp.createFolder(CONFIG.photoFolder);
  try { f.setSharing(DriveApp.Access.ANYONE_WITH_LINK, DriveApp.Permission.VIEW); } catch (err) { }
  props.setProperty('photoFolder', f.getId());
  return f;
}
function photos_() {
  const cache = CacheService.getScriptCache(), hit = cache.get('photos');
  if (hit) return JSON.parse(hit);
  const files = [], it = folder_().getFiles();
  while (it.hasNext()) {
    const f = it.next();
    if (!/^image\//.test(f.getMimeType()) || f.isTrashed()) continue;
    // a picture has to be viewable by link for the site to show it
    try { if (f.getSharingAccess() !== DriveApp.Access.ANYONE_WITH_LINK) f.setSharing(DriveApp.Access.ANYONE_WITH_LINK, DriveApp.Permission.VIEW); } catch (err) { continue; }
    files.push({ name: f.getName(), id: f.getId() });
  }
  files.sort((a, b) => a.name.localeCompare(b.name, 'is', { numeric: true }));
  const out = { ok: true, photos: files.slice(0, 80).map(f => ({
    src: 'https://lh3.googleusercontent.com/d/' + f.id + '=w2000',
    // "03 Frumsýning — ljósm. Jón.jpg" → caption "Frumsýning", credit "Jón"
    caption: f.name.replace(/\.[a-z0-9]+$/i, '').replace(/^\s*\d+[\s._-]*/, '').replace(/[_]+/g, ' ').split(/\s+[—–-]\s+ljósm\.?\s*/i)[0].trim(),
    credit: ((f.name.replace(/\.[a-z0-9]+$/i, '').match(/ljósm\.?\s*(.+)$/i) || [])[1] || '').trim(),
  })) };
  cache.put('photos', JSON.stringify(out), 600);
  return out;
}

/* ---------- the CV, always the current version of the doc ---------- */
function cvFile_() {
  const id = PropertiesService.getScriptProperties().getProperty('cvDoc');
  if (id) { try { const f = DriveApp.getFileById(id); if (!f.isTrashed()) return f; } catch (err) { } }
  const it = DriveApp.getFilesByName(CONFIG.cvDoc);
  return it.hasNext() ? it.next() : null;
}
function cv_() {
  const f = cvFile_();
  if (!f) return { ok: false, error: 'nocv' };
  const pdf = f.getAs('application/pdf');
  return { ok: true, name: 'Tinna-Tynes-ferilskra.pdf', updated: f.getLastUpdated().toISOString(), pdf: Utilities.base64Encode(pdf.getBytes()) };
}

/* ---------- seats for a show ---------- */
// a showing is its event id plus its start time, so each night of a run is its own
function showKey_(ev) { return ev.getId().replace(/@.*/, '') + '_' + ev.getStartTime().getTime(); }
function seatsOf_(ev) { const m = /(^|\n|>)\s*sæti\s*:?\s*(\d+)/i.exec(stripHtml_(ev.getDescription() || '')); return m ? Math.min(2000, Number(m[2])) : 0; }
function seatSheet_() {
  const ss = sheet_().getParent();
  let sh = ss.getSheetByName('Sætapantanir');
  if (!sh) {
    sh = ss.insertSheet('Sætapantanir');
    sh.appendRow(['Hvenær', 'Sýning', 'Dagsetning', 'Nafn', 'Netfang', 'Fjöldi', 'Lykill']);
    sh.setFrozenRows(1); sh.getRange('A1:G1').setFontWeight('bold');
  }
  return sh;
}
function seatsTaken_() {
  const rows = seatSheet_().getDataRange().getValues().slice(1), out = {};
  rows.forEach(r => { const k = String(r[6] || ''); if (k) out[k] = (out[k] || 0) + Number(r[5] || 0); });
  return out;
}
function reserve_(d) {
  if (d.website || (d.t && Number(d.t) < 2500)) return { ok: true, fake: true };
  const name = clean_(d.name, 120), email = clean_(d.email, 160), key = clean_(d.key, 200);
  const n = Math.round(Number(d.count) || 1);
  if (!name || !key || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) || n < 1 || n > CONFIG.seatsPerReservation) return { ok: false, error: 'missing' };
  const cache = CacheService.getScriptCache(), who = 'seat:' + email.toLowerCase() + ':' + key;
  if (cache.get(who)) return { ok: false, error: 'already' };
  const props = PropertiesService.getScriptProperties();
  const today = Utilities.formatDate(new Date(), 'GMT', 'yyyy-MM-dd');
  const count = props.getProperty('rday') === today ? Number(props.getProperty('rcount') || 0) : 0;
  if (count >= CONFIG.reservationsPerDay) return { ok: false, error: 'busy' };

  const lock = LockService.getScriptLock();
  lock.waitLock(15000);
  try {
    const now = new Date(), until = new Date(now.getTime() + CONFIG.daysAhead * 864e5);
    const ev = calendar_().getEvents(now, until).filter(e => showKey_(e) === key)[0];
    if (!ev) return { ok: false, error: 'gone' };
    const seats = seatsOf_(ev);
    if (!seats) return { ok: false, error: 'closed' };
    const sh = seatSheet_(), rows = sh.getDataRange().getValues().slice(1);
    if (rows.some(r => String(r[6]) === key && String(r[4]).toLowerCase() === email.toLowerCase())) return { ok: false, error: 'already' };
    const used = rows.reduce((a, r) => a + (String(r[6]) === key ? Number(r[5] || 0) : 0), 0);
    if (used + n > seats) return { ok: false, error: 'full', left: Math.max(0, seats - used) };
    const when = Utilities.formatDate(ev.getStartTime(), CONFIG.tz, 'd.M.yyyy') + ' kl. ' + Utilities.formatDate(ev.getStartTime(), CONFIG.tz, 'HH:mm');
    sh.appendRow([new Date(), ev.getTitle(), when, name, email, n, key]);
    props.setProperties({ rday: today, rcount: String(count + 1) });
    cache.put(who, '1', 3600); cache.remove('events');
    const place = ev.getLocation() ? ' · ' + ev.getLocation() : '';
    const left = seats - used - n;
    MailApp.sendEmail({ to: Session.getEffectiveUser().getEmail(), replyTo: email, name: 'Vefsíðan þín',
      subject: 'Sæti frátekin: ' + ev.getTitle() + ' — ' + name + ' (' + n + ')',
      body: name + ' <' + email + '> tók frá ' + n + ' sæti á ' + ev.getTitle() + ', ' + when + place + '.\n\n' + left + ' af ' + seats + ' sætum eru enn laus.\nAllar pantanir eru í skjalinu „' + CONFIG.sheetName + '“, flipanum Sætapantanir.' });
    // the guest's confirmation: fixed words only, nothing they typed except their own name
    MailApp.sendEmail({ to: email, name: 'Tinna Tynes', replyTo: Session.getEffectiveUser().getEmail(),
      subject: 'Sætin þín: ' + ev.getTitle() + ', ' + when,
      body: 'Hæ ' + name + ',\n\n' + n + (n === 1 ? ' sæti er' : ' sæti eru') + ' frátekin fyrir þig á ' + ev.getTitle() + ', ' + when + place + '.\n\nEf þú kemst ekki, svaraðu þessum pósti svo einhver annar fái sætið.\n\nSjáumst!\nTinna' });
    return { ok: true, left };
  } finally { lock.releaseLock(); }
}

/* ---------- samples: swap the sample pictures for the newest ones on the site (to the trash, not deleted) ---------- */
function refreshSamples() {
  const f = folder_(), it = f.getFiles(), old = [];
  while (it.hasNext()) { const x = it.next(); if (/Prufumynd/.test(x.getName())) old.push(x); }
  old.forEach(x => {
    const m = x.getName().match(/^0(\d)/), r = m && UrlFetchApp.fetch('https://tinnatynes.com/img/prufa/prufa-' + m[1] + '.jpg?' + Date.now(), { muteHttpExceptions: true });
    if (!r || r.getResponseCode() !== 200) return;
    f.createFile(r.getBlob().setName(x.getName()));
    x.setTrashed(true);
  });
  CacheService.getScriptCache().remove('photos');
  Logger.log('Skipt um %s prufumyndir.', old.length);
}

/* ---------- samples: run once to make the folder, the CV and a sample show ---------- */
function setupExtras() {
  const f = folder_();
  if (!f.getFiles().hasNext()) {
    ['01 Prufumynd — æfing.jpg', '02 Prufumynd — frumsýning.jpg', '03 Prufumynd — baksviðs.jpg'].forEach((n, i) => {
      const r = UrlFetchApp.fetch('https://tinnatynes.com/img/prufa/prufa-' + (i + 1) + '.jpg', { muteHttpExceptions: true });
      if (r.getResponseCode() === 200) f.createFile(r.getBlob().setName(n));
    });
  }
  if (!cvFile_()) {
    const doc = DocumentApp.create(CONFIG.cvDoc), b = doc.getBody();
    b.clear();
    b.appendParagraph('Tinna Tynes').setHeading(DocumentApp.ParagraphHeading.TITLE);
    b.appendParagraph('Sviðshöfundur · Reykjavík · tinnatynes@tinnatynes.com').setHeading(DocumentApp.ParagraphHeading.SUBTITLE);
    b.appendParagraph('[Þetta er sýnishorn. Skrifaðu ferilskrána þína hér; vefurinn sækir alltaf nýjustu útgáfuna sem PDF.]').editAsText().setItalic(true);
    [['Menntun', ['2024– Listaháskóli Íslands, sviðshöfundabraut (BA, í námi)', '20XX Menntaskóli — stúdentspróf']],
     ['Verk', ['2026 Hryllingsverk — aðstoðarleikstjóri, LHÍ', '2026 Hið Fullkomna Ísland — búningar, LHÍ', '2026 Lof mér að tala — gestur, hlaðvarp']],
     ['Annað', ['Tungumál: íslenska, enska', 'Hæfni: handritaskrif, leikstjórn, búningagerð']]].forEach(([h, items]) => {
      b.appendParagraph(h).setHeading(DocumentApp.ParagraphHeading.HEADING2);
      items.forEach(t => b.appendListItem(t));
    });
    doc.saveAndClose();
    PropertiesService.getScriptProperties().setProperty('cvDoc', doc.getId());
  }
  const cal = calendar_(), now = new Date();
  if (!cal.getEvents(now, new Date(now.getTime() + 120 * 864e5)).some(e => /prufusýning/i.test(e.getTitle()))) {
    const s = new Date(now.getTime() + 21 * 864e5); s.setUTCHours(20, 0, 0, 0);
    cal.createEvent('Prufusýning (dæmi)', s, new Date(s.getTime() + 90 * 6e4), { location: 'Listaháskóli Íslands, Laugarnesi',
      description: 'Dæmi um sýningu sem tekur við sætapöntunum. Línan hér fyrir neðan segir síðunni hve mörg sæti eru í boði. Eyddu þessum viðburði þegar þú setur inn alvöru sýningu.\nSæti: 30' });
  }
  seatSheet_();
  CacheService.getScriptCache().removeAll(['photos', 'events']);
  Logger.log('Tilbúið. Myndamappa: %s · Ferilskrá: %s', f.getUrl(), (cvFile_() || { getUrl: () => '' }).getUrl());
}

/* ---------- programmes, guestbook, thank-you ---------- */
// the site's data (cached 10 min): which works have a programme page
function site_() {
  const cache = CacheService.getScriptCache();
  let j = cache.get('site');
  if (!j) {
    const r = UrlFetchApp.fetch(CONFIG.siteData + '?t=' + Date.now(), { muteHttpExceptions: true });
    if (r.getResponseCode() !== 200) throw new Error('site data ' + r.getResponseCode());
    j = r.getContentText();
    try { cache.put('site', j, 600); } catch (err) { /* too big to cache: fine */ }
  }
  return JSON.parse(j);
}
// the same as the site's slug(): lower case, Icelandic letters spelled out, dashes between words
function slug_(s) {
  const map = { 'þ': 'th', 'æ': 'ae', 'ð': 'd', 'ö': 'o', 'á': 'a', 'é': 'e', 'í': 'i', 'ó': 'o', 'ú': 'u', 'ý': 'y' };
  return String(s || '').toLowerCase().replace(/\*/g, '').replace(/[þæðöáéíóúý]/g, c => map[c])
    .normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 60);
}
function programmes_() {
  const items = ((site_().work || {}).items || []);
  return items.filter(i => i && i.title && i.programme && i.programme.on).map(i => ({ slug: i.programme.slug || slug_(i.title), title: String(i.title).replace(/\*/g, '') }));
}
// a show in the calendar belongs to a programme by a line "Leikskrá: slug", or by its title
function progFor_(title, desc) {
  const ps = programmes_(), m = String(desc || '').match(/leikskr[áa]\s*:\s*([a-z0-9-]+)/i);
  if (m) { const p = ps.filter(x => x.slug === m[1].toLowerCase())[0]; if (p) return p; }
  const t = slug_(title);
  return ps.filter(p => t === p.slug || t.indexOf(p.slug + '-') === 0).sort((a, b) => b.slug.length - a.slug.length)[0] || null;
}
function progSafe_(ev) { try { const p = progFor_(ev.getTitle(), ev.getDescription()); return p ? p.slug : ''; } catch (err) { return ''; } }
function guestSheet_() {
  const ss = sheet_().getParent();
  let sh = ss.getSheetByName('Gestabók');
  if (!sh) {
    sh = ss.insertSheet('Gestabók');
    sh.appendRow(['Hvenær', 'Verk', 'Nafn', 'Orð', 'Birta']);
    sh.setFrozenRows(1); sh.getRange('A1:E1').setFontWeight('bold');
    sh.setColumnWidth(4, 420);
  }
  return sh;
}
function guestbook_(w) {
  w = slug_(w);
  if (!w) return { ok: false, error: 'missing' };
  const cache = CacheService.getScriptCache(), hit = cache.get('gb:' + w);
  if (hit) return JSON.parse(hit);
  const rows = guestSheet_().getDataRange().getValues().slice(1);
  const entries = rows.filter(r => String(r[1]) === w && r[4] !== false && String(r[4]).toUpperCase() !== 'FALSE' && String(r[3]).trim())
    .map(r => ({ at: r[0] instanceof Date ? r[0].toISOString() : String(r[0]), name: String(r[2] || ''), words: String(r[3]) }))
    .reverse().slice(0, 300);
  const out = { ok: true, entries };
  try { cache.put('gb:' + w, JSON.stringify(out), 120); } catch (err) { }
  return out;
}
function guest_(d) {
  if (d.website || (d.t && Number(d.t) < 2500)) return { ok: true };
  const w = slug_(d.w), name = clean_(d.name, 60), words = clean_(d.words, 400);
  if (!w || !words) return { ok: false, error: 'missing' };
  const p = programmes_().filter(x => x.slug === w)[0];
  if (!p) return { ok: false, error: 'gone' };
  const props = PropertiesService.getScriptProperties(), cache = CacheService.getScriptCache();
  const today = Utilities.formatDate(new Date(), 'GMT', 'yyyy-MM-dd');
  const count = props.getProperty('gday') === today ? Number(props.getProperty('gcount') || 0) : 0;
  if (count >= CONFIG.guestPerDay) return { ok: false, error: 'busy' };
  const same = 'gw:' + Utilities.base64Encode(Utilities.computeDigest(Utilities.DigestAlgorithm.MD5, w + '|' + words.toLowerCase()));
  if (cache.get(same)) return { ok: true };   // the same words twice: once is enough
  const lock = LockService.getScriptLock();
  lock.waitLock(10000);
  try {
    const sh = guestSheet_();
    sh.appendRow([new Date(), w, name, words, true]);
    try { sh.getRange(sh.getLastRow(), 5).insertCheckboxes().check(); } catch (err) { }
    props.setProperties({ gday: today, gcount: String(count + 1) });
  } finally { lock.releaseLock(); }
  cache.put(same, '1', 21600); cache.remove('gb:' + w);
  MailApp.sendEmail({
    to: Session.getEffectiveUser().getEmail(), name: 'Vefsíðan þín',
    subject: 'Gestabók — ' + p.title,
    body: (name || 'Einhver') + ' skrifaði í gestabók „' + p.title + '“:\n\n' + words +
      '\n\n' + CONFIG.site + '/leikskra/?v=' + w + '#gestabok' +
      '\n\nViltu fela þetta? Opnaðu skjalið „' + CONFIG.sheetName + '“, flipann „Gestabók“, og taktu hakið úr „Birta“.',
  });
  return { ok: true };
}
// every morning: thank everyone who reserved seats for a show that ended in the last day
function thankGuests() {
  const now = new Date(), since = new Date(now.getTime() - 30 * 36e5);
  const ended = calendar_().getEvents(since, now).filter(ev => ev.getEndTime() <= now && ev.getEndTime() > since && seatsOf_(ev));
  if (!ended.length) return;
  const sh = seatSheet_(), values = sh.getDataRange().getValues();
  if (String(values[0][7] || '') !== 'Þakkað') sh.getRange(1, 8).setValue('Þakkað').setFontWeight('bold');
  let sent = 0;
  ended.forEach(ev => {
    const key = showKey_(ev), p = progFor_(ev.getTitle(), ev.getDescription()), done = {};
    const link = p ? CONFIG.site + '/leikskra/?v=' + p.slug + '#gestabok' : CONFIG.site;
    for (let i = 1; i < values.length; i++) {
      const r = values[i], email = String(r[4] || '').toLowerCase();
      if (String(r[6]) !== key || r[7] || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) continue;
      if (!done[email]) {
        if (MailApp.getRemainingDailyQuota() < 5) return;
        const first = String(r[3] || '').trim().split(/\s+/)[0] || '';
        MailApp.sendEmail({
          to: email, name: 'Tinna Tynes',
          subject: 'Takk fyrir komuna — ' + ev.getTitle(),
          body: 'Hæ' + (first ? ' ' + first : '') + ',\n\n' +
            'takk fyrir að koma á „' + ev.getTitle() + '“. Það skiptir öllu að hafa fólk í salnum.\n\n' +
            (p ? 'Ef eitthvað situr eftir — orð, mynd, spurning — máttu skilja það eftir í gestabók sýningarinnar:\n' + link + '\n\n'
               : 'Hér getur þú fylgst með því sem er framundan:\n' + link + '\n\n') +
            'Kær kveðja,\nTinna',
        });
        done[email] = true; sent++;
      }
      sh.getRange(i + 1, 8).setValue(new Date());
    }
  });
  if (sent) Logger.log('Þakkarpóstar sendir: %s', sent);
}
function setupProgramme() {
  guestSheet_();
  const sh = seatSheet_();
  if (String(sh.getRange(1, 8).getValue() || '') !== 'Þakkað') sh.getRange(1, 8).setValue('Þakkað').setFontWeight('bold');
  if (!ScriptApp.getProjectTriggers().some(t => t.getHandlerFunction() === 'thankGuests')) {
    ScriptApp.newTrigger('thankGuests').timeBased().everyDays(1).atHour(CONFIG.thankHour).inTimezone(CONFIG.tz).create();
  }
  CacheService.getScriptCache().removeAll(['site', 'events']);
  Logger.log('Tilbúið. Gestabók: %s · þakkarpóstar á hverjum morgni kl. %s', sh.getParent().getUrl(), CONFIG.thankHour);
}

/* ---------- helpers ---------- */
function calendar_() {
  const found = CalendarApp.getCalendarsByName(CONFIG.calendarName);
  if (found.length) return found[0];
  return CalendarApp.createCalendar(CONFIG.calendarName, { summary: 'Sýningar og viðburðir sem birtast á vefsíðunni.', color: CalendarApp.Color.RED });
}
function sheet_() {
  const props = PropertiesService.getScriptProperties();
  const id = props.getProperty('sheetId');
  if (id) { try { return SpreadsheetApp.openById(id).getSheets()[0]; } catch (err) { /* deleted: make a new one */ } }
  const ss = SpreadsheetApp.create(CONFIG.sheetName);
  const sh = ss.getSheets()[0];
  sh.appendRow(['Hvenær', 'Nafn', 'Netfang', 'Efni', 'Skilaboð']);
  sh.setFrozenRows(1);
  sh.getRange('A1:E1').setFontWeight('bold');
  props.setProperty('sheetId', ss.getId());
  return sh;
}
function clean_(s, max) { return String(s || '').replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F]/g, '').trim().slice(0, max); }
function stripHtml_(s) { return String(s).replace(/<br\s*\/?>/gi, '\n').replace(/<[^>]+>/g, '').replace(/&nbsp;/g, ' ').replace(/&amp;/g, '&'); }
function json_(o) { return ContentService.createTextOutput(JSON.stringify(o)).setMimeType(ContentService.MimeType.JSON); }
