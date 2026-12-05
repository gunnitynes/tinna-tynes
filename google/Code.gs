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
  if (a === 'slots') { try { return json_(slots_(true)); } catch (err) { return json_({ ok: false, error: String(err.message || err) }); } }
  if (a !== 'events') return json_({ ok: false, error: 'unknown' });

  const cache = CacheService.getScriptCache();
  const hit = cache.get('events');
  if (hit) return ContentService.createTextOutput(hit).setMimeType(ContentService.MimeType.JSON);

  const cal = calendar_();
  const now = new Date(), until = new Date(now.getTime() + CONFIG.daysAhead * 864e5);
  const tz = Session.getScriptTimeZone();
  const events = cal.getEvents(now, until).slice(0, CONFIG.maxEvents).map(ev => ({
    title: ev.getTitle(),
    start: Utilities.formatDate(ev.getStartTime(), tz, "yyyy-MM-dd'T'HH:mm:ss"),
    end: Utilities.formatDate(ev.getEndTime(), tz, "yyyy-MM-dd'T'HH:mm:ss"),
    allDay: ev.isAllDayEvent(),
    place: ev.getLocation() || '',
    // the description may hold a ticket/info link; the first URL in it becomes the button
    link: ((ev.getDescription() || '').match(/https?:\/\/[^\s<>"]+/) || [''])[0],
    note: stripHtml_(ev.getDescription() || '').replace(/https?:\/\/\S+/g, '').trim().slice(0, 220),
  }));
  const out = JSON.stringify({ ok: true, events });
  cache.put('events', out, 300);   // five minutes, so a busy day never hits the calendar limits
  return ContentService.createTextOutput(out).setMimeType(ContentService.MimeType.JSON);
}

/* ---------- POST: the contact form ---------- */
function doPost(e) {
  let d = {};
  try { d = JSON.parse(e.postData.contents || '{}'); } catch (err) { return json_({ ok: false, error: 'bad' }); }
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
