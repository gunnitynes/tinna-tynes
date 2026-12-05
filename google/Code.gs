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
