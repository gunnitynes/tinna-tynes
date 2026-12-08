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
 *   POST {a:'notify'} → "Láttu mig vita": an email address on the mailing list (tab "Póstlisti").
 *                      announceShows() then runs every morning (its trigger is made at the first sign-up)
 *                      and tells the list about shows that are new in the calendar; every email has a
 *                      leave-the-list link (GET ?a=unsub&k=…).
 *   POST {a:'wait'}  → the waiting list for a full show (tab "Biðlisti"); she gets an email.
 *   POST {a:'hit'}   → one visit: page, the site that sent them, phone/computer, language. No cookies,
 *                      no address, nothing that names the visitor (tab "Heimsóknir").
 *   GET  ?a=stats    → totals of the last 30 days for the admin (no single visit, no addresses).
 *   GET  ?a=past     → shows that have ended (last four years), one line per title: how many nights,
 *                      first and last, where. The admin offers each one as a new line in Verk.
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
  newsHour: 10,                 // new shows go out to the mailing list around this hour
  notifyPerDay: 200,            // mailing-list sign-ups per day
  hitsPerDay: 4000,             // visits counted per day (beyond that, the day is busy enough)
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
  if (a === 'unsub') return unsubscribe_(e.parameter.k);
  if (a === 'stats') { try { return json_(stats_()); } catch (err) { return json_({ ok: false, error: String(err.message || err) }); } }
  if (a === 'slots') { try { return json_(slots_(true)); } catch (err) { return json_({ ok: false, error: String(err.message || err) }); } }
  if (a === 'opens') { try { return json_(opens_()); } catch (err) { return json_({ ok: false, error: String(err.message || err) }); } }
  if (a === 'past') { try { return json_(past_()); } catch (err) { return json_({ ok: false, error: String(err.message || err) }); } }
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
  if (d.a === 'hit') { try { return json_(hit_(d)); } catch (err) { return json_({ ok: false }); } }
  if (d.a === 'notify') { try { return json_(notify_(d)); } catch (err) { return json_({ ok: false, error: 'fail', detail: String(err.message || err) }); } }
  if (d.a === 'wait') { try { return json_(wait_(d)); } catch (err) { return json_({ ok: false, error: 'fail', detail: String(err.message || err) }); } }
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
    minutes: n(b.minutes, 10, 240, 30), gap: n(b.gap, 0, 120, 15), notice: n(b.notice, 0, 24 * 21, 24), ahead: n(b.ahead, 1, 400, 28),
    meet: b.meet !== false, title: String(b.title || 'Spjall').slice(0, 80),
  };
}
// busy stretches in her own calendar and the shows calendar, as [start, end] in ms
function busy_(from, to) {
  const items = [{ id: 'primary' }];
  const shows = CalendarApp.getCalendarsByName(CONFIG.calendarName)[0];
  if (shows) items.push({ id: shows.getId() });
  // asked in pieces of 60 days: a year ahead is more than one free/busy question may cover
  const out = [], step = 60 * 864e5;
  for (let t = from.getTime(); t < to.getTime(); t += step) {
    const r = Calendar.Freebusy.query({ timeMin: new Date(t).toISOString(), timeMax: new Date(Math.min(t + step, to.getTime())).toISOString(), items });
    Object.keys(r.calendars || {}).forEach(k => (r.calendars[k].busy || []).forEach(b => out.push([new Date(b.start).getTime(), new Date(b.end).getTime()])));
  }
  return out;
}
function slots_(useCache) {
  const cache = CacheService.getScriptCache();
  if (useCache) { const hit = cache.get('slots'); if (hit) return JSON.parse(hit); }
  const R = rules_();
  // days: [["2027-01-04", [600, 630, …]], …] — minutes after midnight (Iceland = UTC); short enough to cache a year of them
  const out = { ok: true, on: R.on, minutes: R.minutes, meet: R.meet, title: R.title, tz: CONFIG.tz, days: [] };
  if (R.on && R.days.length) {
    const now = Date.now(), first = now + R.notice * 36e5;
    const t0 = new Date(); const day0 = Date.UTC(t0.getUTCFullYear(), t0.getUTCMonth(), t0.getUTCDate());   // Iceland is UTC
    const until = new Date(day0 + (R.ahead + 1) * 864e5);
    const busy = busy_(new Date(now), until), gap = R.gap * 6e4, len = R.minutes * 6e4;
    for (let k = 0; k <= R.ahead; k++) {
      const day = day0 + k * 864e5;
      if (R.days.indexOf(new Date(day).getUTCDay()) < 0) continue;
      const free = [];
      for (let m = R.from; m + R.minutes <= R.to; m += R.minutes) {
        const s = day + m * 6e4, e = s + len;
        if (s < first) continue;
        if (busy.some(b => s - gap < b[1] && e + gap > b[0])) continue;
        free.push(m);
      }
      if (free.length) out.days.push([new Date(day).toISOString().slice(0, 10), free]);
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
    const t = new Date(iso), key = iso.slice(0, 10), mins = t.getUTCHours() * 60 + t.getUTCMinutes();
    const open = free.days.some(x => x[0] === key && x[1].indexOf(mins) >= 0) && t.getUTCSeconds() === 0;
    if (!open) return { ok: false, error: 'taken' };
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

/* ---------- "Láttu mig vita": a mailing list for new shows ---------- */
function listSheet_() {
  const ss = sheet_().getParent();
  let sh = ss.getSheetByName('Póstlisti');
  if (!sh) {
    sh = ss.insertSheet('Póstlisti');
    sh.appendRow(['Hvenær', 'Netfang', 'Mál', 'Afskráð', 'Lykill']);
    sh.setFrozenRows(1); sh.getRange('A1:E1').setFontWeight('bold');
  }
  return sh;
}
function notify_(d) {
  if (d.website || (d.t && Number(d.t) < 2000)) return { ok: true };
  const email = clean_(d.email, 160).toLowerCase(), lang = d.l === 'en' ? 'en' : 'is';
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) return { ok: false, error: 'missing' };
  const props = PropertiesService.getScriptProperties(), cache = CacheService.getScriptCache();
  const today = Utilities.formatDate(new Date(), 'GMT', 'yyyy-MM-dd');
  const count = props.getProperty('nday') === today ? Number(props.getProperty('ncount') || 0) : 0;
  if (count >= CONFIG.notifyPerDay) return { ok: false, error: 'busy' };
  if (cache.get('nt:' + email)) return { ok: true, already: true };
  const lock = LockService.getScriptLock();
  lock.waitLock(10000);
  try {
    const sh = listSheet_(), rows = sh.getDataRange().getValues();
    for (let i = 1; i < rows.length; i++) {
      if (String(rows[i][1]).toLowerCase() !== email) continue;
      if (rows[i][3]) sh.getRange(i + 1, 4).setValue('');   // signed up again: back on the list
      cache.put('nt:' + email, '1', 3600);
      return { ok: true, already: true };
    }
    sh.appendRow([new Date(), email, lang, '', Utilities.getUuid()]);
    props.setProperties({ nday: today, ncount: String(count + 1) });
  } finally { lock.releaseLock(); }
  cache.put('nt:' + email, '1', 3600);
  ensureNews_();
  return { ok: true };
}
// the morning job that tells the list about new shows; made the first time someone signs up
function ensureNews_() {
  try {
    if (ScriptApp.getProjectTriggers().some(t => t.getHandlerFunction() === 'announceShows')) return;
    ScriptApp.newTrigger('announceShows').timeBased().everyDays(1).atHour(CONFIG.newsHour).inTimezone(CONFIG.tz).create();
    announceShows(true);   // everything already in the calendar counts as told
  } catch (err) { }
}
function unsubscribe_(k) {
  k = String(k || '').replace(/[^\w-]/g, '').slice(0, 64);
  let done = false;
  if (k) {
    const sh = listSheet_(), rows = sh.getDataRange().getValues();
    for (let i = 1; i < rows.length; i++) if (String(rows[i][4]) === k) { sh.getRange(i + 1, 4).setValue(new Date()); done = true; }
  }
  const msg = done ? 'Þú ert farin(n) af póstlistanum. Takk fyrir að fylgjast með.<br><small>You are off the list. Thank you for following.</small>'
                   : 'Fann ekki skráninguna — kannski ertu þegar farin(n) af listanum.<br><small>Not found — you may already be off the list.</small>';
  return HtmlService.createHtmlOutput('<meta name="viewport" content="width=device-width,initial-scale=1"><div style="font:18px/1.5 Georgia,serif;max-width:32em;margin:18vh auto;padding:0 24px;color:#222">' + msg + '<p><a href="' + CONFIG.site + '" style="color:#c2410c">tinnatynes.com</a></p></div>').setTitle('Tinna Tynes');
}
// every morning: shows that are new in the calendar since yesterday go out to the list, one email per person
function announceShows(silent) {
  const props = PropertiesService.getScriptProperties();
  let told = {}; try { told = JSON.parse(props.getProperty('told') || '{}'); } catch (err) { }
  const now = new Date(), until = new Date(now.getTime() + CONFIG.daysAhead * 864e5);
  const fresh = calendar_().getEvents(now, until).filter(ev => !told[showKey_(ev)] && !/prufusýning|\(dæmi\)/i.test(ev.getTitle()));
  fresh.forEach(ev => { told[showKey_(ev)] = Date.now(); });
  // forget shows that are long gone
  Object.keys(told).forEach(k => { if (Date.now() - told[k] > 500 * 864e5) delete told[k]; });
  props.setProperty('told', JSON.stringify(told));
  if (silent === true || !fresh.length) return;
  const sh = listSheet_(), rows = sh.getDataRange().getValues().slice(1).filter(r => !r[3] && /@/.test(String(r[1])));
  const lines = fresh.map(ev => '· ' + ev.getTitle() + ' — ' + Utilities.formatDate(ev.getStartTime(), CONFIG.tz, 'd.M.yyyy') +
    (ev.isAllDayEvent() ? '' : ' kl. ' + Utilities.formatDate(ev.getStartTime(), CONFIG.tz, 'HH:mm')) + (ev.getLocation() ? ', ' + ev.getLocation() : '')).join('\n');
  let self = ''; try { self = ScriptApp.getService().getUrl() || ''; } catch (err) { }
  let sent = 0;
  for (const r of rows) {
    if (MailApp.getRemainingDailyQuota() < 10) break;
    const off = /\/exec$/.test(self) ? self + '?a=unsub&k=' + r[4] : '';
    const en = String(r[2]) === 'en';
    MailApp.sendEmail({
      to: String(r[1]), name: 'Tinna Tynes',
      subject: en ? 'New: ' + fresh[0].getTitle() : 'Nýtt: ' + fresh[0].getTitle(),
      body: (en ? 'Hi,\n\nsomething new is coming up:\n\n' : 'Hæ,\n\nþað er eitthvað nýtt framundan:\n\n') + lines +
        '\n\n' + CONFIG.site + '/#events\n\n' + (en ? 'See you there,\nTinna' : 'Sjáumst,\nTinna') +
        (off ? '\n\n—\n' + (en ? 'You get this because you asked to hear about new shows on tinnatynes.com. Leave the list: ' : 'Þú færð þennan póst því þú skráðir þig á tinnatynes.com. Afskrá: ') + off : ''),
    });
    sent++;
  }
  Logger.log('Sagt frá %s nýjum sýningum, %s póstar.', fresh.length, sent);
}

/* ---------- waiting list for a full show ---------- */
function waitSheet_() {
  const ss = sheet_().getParent();
  let sh = ss.getSheetByName('Biðlisti');
  if (!sh) {
    sh = ss.insertSheet('Biðlisti');
    sh.appendRow(['Hvenær', 'Sýning', 'Dagsetning', 'Nafn', 'Netfang', 'Lykill']);
    sh.setFrozenRows(1); sh.getRange('A1:F1').setFontWeight('bold');
  }
  return sh;
}
function wait_(d) {
  if (d.website || (d.t && Number(d.t) < 2500)) return { ok: true };
  const name = clean_(d.name, 120), email = clean_(d.email, 160), key = clean_(d.key, 200);
  if (!name || !key || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) return { ok: false, error: 'missing' };
  const cache = CacheService.getScriptCache(), who = 'wait:' + email.toLowerCase() + ':' + key;
  if (cache.get(who)) return { ok: false, error: 'already' };
  const props = PropertiesService.getScriptProperties();
  const today = Utilities.formatDate(new Date(), 'GMT', 'yyyy-MM-dd');
  const count = props.getProperty('wday') === today ? Number(props.getProperty('wcount') || 0) : 0;
  if (count >= CONFIG.reservationsPerDay) return { ok: false, error: 'busy' };
  const lock = LockService.getScriptLock();
  lock.waitLock(15000);
  try {
    const now = new Date(), until = new Date(now.getTime() + CONFIG.daysAhead * 864e5);
    const ev = calendar_().getEvents(now, until).filter(e => showKey_(e) === key)[0];
    if (!ev) return { ok: false, error: 'gone' };
    const sh = waitSheet_(), rows = sh.getDataRange().getValues().slice(1);
    if (rows.some(r => String(r[5]) === key && String(r[4]).toLowerCase() === email.toLowerCase())) return { ok: false, error: 'already' };
    const when = Utilities.formatDate(ev.getStartTime(), CONFIG.tz, 'd.M.yyyy') + ' kl. ' + Utilities.formatDate(ev.getStartTime(), CONFIG.tz, 'HH:mm');
    sh.appendRow([new Date(), ev.getTitle(), when, name, email, key]);
    props.setProperties({ wday: today, wcount: String(count + 1) });
    cache.put(who, '1', 3600);
    const n = rows.filter(r => String(r[5]) === key).length + 1;
    MailApp.sendEmail({ to: Session.getEffectiveUser().getEmail(), replyTo: email, name: 'Vefsíðan þín',
      subject: 'Biðlisti: ' + ev.getTitle() + ' — ' + name,
      body: name + ' <' + email + '> er kominn á biðlistann fyrir ' + ev.getTitle() + ', ' + when + '. ' + n + (n === 1 ? ' manneskja er' : ' manneskjur eru') + ' á biðlistanum.\n\nEf sæti losnar: svaraðu þessum pósti til að láta ' + name + ' vita.\nListinn er í skjalinu „' + CONFIG.sheetName + '“, flipanum Biðlisti.' });
    return { ok: true, n };
  } finally { lock.releaseLock(); }
}

/* ---------- visits: counted without cookies; only the page, the site that sent them, phone or computer, language ---------- */
function hitSheet_() {
  const ss = sheet_().getParent();
  let sh = ss.getSheetByName('Heimsóknir');
  if (!sh) {
    sh = ss.insertSheet('Heimsóknir');
    sh.appendRow(['Hvenær', 'Síða', 'Kom frá', 'Tæki', 'Mál']);
    sh.setFrozenRows(1); sh.getRange('A1:E1').setFontWeight('bold');
  }
  return sh;
}
function hit_(d) {
  const page = clean_(d.p, 80).replace(/[^\w\/\-]/g, '');
  if (!page || page[0] !== '/') return { ok: false };
  const ref = clean_(d.r, 80).toLowerCase().replace(/[^a-z0-9.\-]/g, '');
  const props = PropertiesService.getScriptProperties();
  const today = Utilities.formatDate(new Date(), 'GMT', 'yyyy-MM-dd');
  const count = props.getProperty('hday') === today ? Number(props.getProperty('hcount') || 0) : 0;
  if (count >= CONFIG.hitsPerDay && page.indexOf('/mappa/') !== 0) return { ok: true };   // a portfolio being opened is always noted
  const lock = LockService.getScriptLock();
  if (!lock.tryLock(5000)) return { ok: true };
  try {
    hitSheet_().appendRow([new Date(), page, ref, d.m === 's' ? 'sími' : 'tölva', d.l === 'en' ? 'en' : 'is']);
    props.setProperties({ hday: today, hcount: String(count + 1) });
  } finally { lock.releaseLock(); }
  return { ok: true };
}
// the portfolios (mappa/?m=id): how often each was opened, first and last time, phone or computer.
// Nothing about who opened it. Cached 2 minutes.
function opens_() {
  const cache = CacheService.getScriptCache(), hit = cache.get('opens');
  if (hit) return JSON.parse(hit);
  const m = {};
  hitSheet_().getDataRange().getValues().slice(1).forEach(r => {
    const p = String(r[1] || '');
    if (p.indexOf('/mappa/') !== 0) return;
    const id = p.slice(7), t = (r[0] instanceof Date ? r[0] : new Date(r[0])).getTime();
    if (!id || !isFinite(t)) return;
    const o = m[id] || (m[id] = { n: 0, first: t, last: t, phone: 0 });
    o.n++; o.first = Math.min(o.first, t); o.last = Math.max(o.last, t); if (r[3] === 'sími') o.phone++;
  });
  const out = { ok: true, m };
  try { cache.put('opens', JSON.stringify(out), 120); } catch (err) { }
  return out;
}
// the admin's numbers: the last 30 days, totals only (cached 10 min)
function stats_() {
  const cache = CacheService.getScriptCache(), hit = cache.get('stats');
  if (hit) return JSON.parse(hit);
  const since = Date.now() - 30 * 864e5, days = {}, pages = {}, refs = {}, dev = { 'sími': 0, 'tölva': 0 }, lang = { is: 0, en: 0 };
  for (let i = 0; i < 30; i++) days[Utilities.formatDate(new Date(Date.now() - i * 864e5), CONFIG.tz, 'yyyy-MM-dd')] = 0;
  const rows = hitSheet_().getDataRange().getValues().slice(1);
  let total = 0;
  rows.forEach(r => {
    const t = r[0] instanceof Date ? r[0] : new Date(r[0]);
    if (!(t.getTime() >= since)) return;
    const day = Utilities.formatDate(t, CONFIG.tz, 'yyyy-MM-dd');
    if (day in days) days[day]++;
    total++;
    const p = String(r[1] || '/'); pages[p] = (pages[p] || 0) + 1;
    const f = String(r[2] || ''); if (f) refs[f] = (refs[f] || 0) + 1;
    if (r[3] in dev) dev[r[3]]++;
    if (r[4] in lang) lang[r[4]]++;
  });
  const top = o => Object.keys(o).map(k => [k, o[k]]).sort((a, b) => b[1] - a[1]).slice(0, 8);
  const list = listSheet_().getDataRange().getValues().slice(1).filter(r => !r[3]).length;
  const out = { ok: true, total, all: rows.length, days: Object.keys(days).sort().map(k => [k, days[k]]), pages: top(pages), refs: top(refs), dev, lang, list };
  try { cache.put('stats', JSON.stringify(out), 600); } catch (err) { }
  return out;
}

/* ---------- helpers ---------- */
/* ---------- shows that have ended: offered to the admin as works ---------- */
function past_() {
  const cache = CacheService.getScriptCache(), hit = cache.get('past');
  if (hit) return JSON.parse(hit);
  const cal = calendar_(), now = new Date(), tz = Session.getScriptTimeZone();
  const since = new Date(now.getTime() - 4 * 365 * 864e5);
  const by = {};
  cal.getEvents(since, now).forEach(ev => {
    if (ev.getEndTime() > now) return;
    const title = String(ev.getTitle() || '').trim(); if (!title) return;
    const k = title.toLowerCase().replace(/\s+/g, ' ');
    const day = Utilities.formatDate(ev.getStartTime(), tz, 'yyyy-MM-dd');
    const g = by[k] = by[k] || { title: title, first: day, last: day, count: 0, places: {}, prog: '' };
    g.count++; if (day < g.first) g.first = day; if (day > g.last) g.last = day;
    const pl = String(ev.getLocation() || '').trim(); if (pl) g.places[pl] = (g.places[pl] || 0) + 1;
    if (!g.prog) g.prog = progSafe_(ev);
  });
  const shows = Object.keys(by).map(k => {
    const g = by[k], places = Object.keys(g.places).sort((a, b) => g.places[b] - g.places[a]);
    return { title: g.title, first: g.first, last: g.last, count: g.count, place: places[0] || '', prog: g.prog };
  }).sort((a, b) => (a.last < b.last ? 1 : -1)).slice(0, 80);
  const out = { ok: true, shows: shows };
  cache.put('past', JSON.stringify(out), 3600);
  return out;
}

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
