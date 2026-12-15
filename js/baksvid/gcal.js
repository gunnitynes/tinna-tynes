/* Baksviðs ↔ her Google Calendar: what in the studio has a date goes into a calendar of its own,
   "Baksviðs", with Google's own reminders on it, so her phone tells her in time.
     rehearsal days (Sviðið → Æfingar)   the hours, the place, the scenes in order and when each person is called
                                           reminders: the day before and an hour before
     submission deadlines (Umsóknir)      a whole-day event on the deadline, until it is sent
                                           reminders: a week before and the day before, at nine in the morning
     answers expected (Umsóknir, sent)    a whole-day event, quietly (no reminder, does not make her busy)
   The studio may only make its own calendar and change what is in it (calendar.app.created): it never
   sees the rest of her calendar. Each event has a fixed id made from what it stands for, so the same
   rehearsal day is the same event on every computer; an event whose day or deadline is gone is deleted
   from that calendar. Nothing is ever written to any other calendar.
   Invites (only when she turns them on, and only to the people she has an email for in Sviðið → Æfingar):
   each rehearsal event has the people called that day as guests, so Google emails them an invitation
   from her address and the rehearsal is in their own calendar. Google emails them again only when the
   day, the hours, the place or who is called changes; a new scene order updates their copy quietly.
   A deleted rehearsal sends them a cancellation. Their yes/no stays when the event changes.
   A Meet link on each rehearsal, if she wants one (Google makes it, and keeps it while the event lives).
   The calendar's id is kept with her other notes ({kind:'gcal'}), so it travels with Drive to her
   other computers and they use the same calendar instead of making a second one. */
const API = 'https://www.googleapis.com/calendar/v3';
const TZ = (() => { try { return Intl.DateTimeFormat().resolvedOptions().timeZone || 'Atlantic/Reykjavik'; } catch { return 'Atlantic/Reykjavik'; } })();

/** a fixed event id from a key: Google allows the letters a–v and digits, so the key in hex */
export const eventId = key => 'bs' + [...new TextEncoder().encode(key)].map(b => b.toString(16).padStart(2, '0')).join('');
const hash = s => { let h = 2166136261; for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619); } return (h >>> 0).toString(36); };
const nextDay = d => { const t = new Date(d + 'T12:00'); t.setDate(t.getDate() + 1); return t.toISOString().slice(0, 10); };
const hm = m => String(Math.floor(m / 60) % 24).padStart(2, '0') + ':' + String(m % 60).padStart(2, '0');
const toMin = t => { const [a, b] = String(t || '0:0').split(':').map(Number); return (a || 0) * 60 + (b || 0); };

/** the events the studio wants in the calendar now: [{ key, body }]
    works: [{ sc, schedule(day) → { rows:[{title, from, to}], calls:{person: minute} }, mail:{person: email} }], subs: the submission notes */
export function wanted({ works, subs, L, opts = {}, titleOf = id => id }) {
  const out = [], link = location.origin + '/bak/';
  if (opts.reh !== false) for (const { sc, schedule, mail = {} } of works) for (const day of (sc.reh && sc.reh.days) || []) {
    if (!day.date) continue;
    const from = day.from || '10:00', to = toMin(day.to || '14:00') > toMin(from) ? day.to || '14:00' : hm(toMin(from) + 60);
    let plan = null; try { plan = schedule(day); } catch { }
    const desc = [];
    if (plan && plan.rows.length) desc.push(L('Atriðin:', 'Scenes:'), ...plan.rows.map(r => `${hm(r.from)}  ${r.title}`), '');
    const calls = plan ? Object.entries(plan.calls).sort((a, b) => a[1] - b[1]) : [];
    if (calls.length) desc.push(L('Boðun:', 'Called:'), ...calls.map(([p, m]) => `${hm(m)}  ${p}`), '');
    if (day.note) desc.push(day.note, '');
    desc.push(L('Úr Baksviðs: ', 'From Baksviðs: ') + link);
    const guests = opts.invite === true ? [...new Set(calls.map(([p]) => (mail[p] || '').trim().toLowerCase()).filter(okMail))].sort()
      .map(email => ({ email, displayName: calls.map(([p]) => p).find(p => (mail[p] || '').trim().toLowerCase() === email) })) : [];
    out.push({ key: `reh:${sc.id}:${day.id}`, meet: opts.meet === true, body: {
      ...(guests.length ? { attendees: guests, guestsCanInviteOthers: false } : {}),
      summary: L('Æfing — ', 'Rehearsal — ') + (sc.title || L('Án titils', 'Untitled')),
      location: day.place || undefined, description: desc.join('\n'),
      start: { dateTime: `${day.date}T${from}:00`, timeZone: TZ }, end: { dateTime: `${day.date}T${to}:00`, timeZone: TZ },
      reminders: { useDefault: false, overrides: [{ method: 'popup', minutes: 24 * 60 }, { method: 'popup', minutes: 60 }] },
    } });
  }
  for (const x of subs) {
    if (x.trashed) continue;
    const what = (x.to || L('Umsókn', 'Submission')) + (x.what ? ' — ' + x.what : '');
    const desc = [x.work && L('Verk: ', 'Work: ') + titleOf(x.work), x.amount && L('Upphæð: ', 'Amount: ') + x.amount, x.link, x.note, L('Úr Baksviðs: ', 'From Baksviðs: ') + link].filter(Boolean).join('\n');
    const notSent = ['Hugmynd', 'Í vinnslu'].includes(x.status || 'Hugmynd');
    if (opts.subs !== false && notSent && x.deadline) out.push({ key: `sub:${x.id}`, body: {
      summary: L('Skilafrestur: ', 'Deadline: ') + what, description: desc,
      start: { date: x.deadline }, end: { date: nextDay(x.deadline) }, transparency: 'transparent',
      // whole-day events: minutes before midnight, so 9:00 a week before and 9:00 the day before
      reminders: { useDefault: false, overrides: [{ method: 'popup', minutes: 7 * 1440 - 540 }, { method: 'popup', minutes: 1440 - 540 }] },
    } });
    if (opts.answers !== false && x.status === 'Send' && x.answerBy) out.push({ key: `ans:${x.id}`, body: {
      summary: L('Svar væntanlegt: ', 'Answer expected: ') + what, description: desc,
      start: { date: x.answerBy }, end: { date: nextDay(x.answerBy) }, transparency: 'transparent',
      reminders: { useDefault: false, overrides: [] },
    } });
  }
  return out.map(e => ({ ...e, id: eventId(e.key), h: hash(JSON.stringify(e.body) + (e.meet ? 'M' : '')),
    // what the guests are emailed about: the day, the hours, the place, the title, who is asked
    ih: hash(JSON.stringify([e.body.start, e.body.end, e.body.location || '', e.body.summary, (e.body.attendees || []).map(a => a.email)])) }));
}

export const okMail = m => /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(m || '');
/** a fingerprint of the whole set: when it has not changed since the last round, nothing is sent */
export const fingerprint = list => hash(list.map(e => e.id + e.h).join('|'));

/**
 * makes the Baksviðs calendar match `list`. api.gapi(url, opt) is a Google call with her pass.
 * getCal / setCal: the calendar's id, kept with her notes. Returns { made, changed, removed }.
 */
export async function push({ api, list, getCal, setCal, name = 'Baksviðs' }) {
  const j = async r => { if (!r.ok) throw new Error('Calendar ' + r.status + ': ' + (await r.text()).slice(0, 200)); return r.status === 204 ? null : r.json(); };
  let cal = await getCal(), have;
  const read = async () => {
    const all = []; let page = '';
    do {
      const r = await api.gapi(`${API}/calendars/${encodeURIComponent(cal)}/events?maxResults=2500&showDeleted=false&fields=${encodeURIComponent('nextPageToken,items(id,extendedProperties)')}${page ? '&pageToken=' + page : ''}`);
      if (r.status === 404 || r.status === 410) return null;
      const x = await j(r); all.push(...(x.items || [])); page = x.nextPageToken || '';
    } while (page);
    return all;
  };
  if (cal) have = await read();
  if (!cal || !have) {
    // first time (or she deleted the calendar in Google): a new one, in her own time zone
    const c = await j(await api.gapi(`${API}/calendars`, { method: 'POST', body: JSON.stringify({ summary: name, description: 'Æfingar og skilafrestir úr Baksviðs. Baksviðs heldur þessu dagatali við: það sem er breytt hér getur breyst aftur.', timeZone: TZ }) }));
    cal = c.id; await setCal(cal); have = [];
  }
  const now = new Map(have.map(e => [e.id, (e.extendedProperties && e.extendedProperties.private) || {}]));
  const ev = id => `${API}/calendars/${encodeURIComponent(cal)}/events/${id}`;
  let made = 0, changed = 0, removed = 0, invited = 0;
  for (const e of list) {
    const was = now.get(e.id);
    if (was && was.h === e.h) continue;
    const guests = e.body.attendees || [], hadGuests = !!(was && was.a === '1');
    // an event that is there and has guests or a Meet link: read it first, so their answers and the link stay
    let old = null;
    if (was && (guests.length || hadGuests || e.meet)) { const r = await api.gapi(ev(e.id)); if (r.ok) old = await r.json(); }
    const body = { ...e.body, id: e.id, status: 'confirmed', extendedProperties: { private: { baksvid: '1', h: e.h, ih: e.ih, a: guests.length ? '1' : '' } } };
    if (guests.length && old && old.attendees) body.attendees = guests.map(g => { const o = old.attendees.find(x => (x.email || '').toLowerCase() === g.email); return o && o.responseStatus ? { ...g, responseStatus: o.responseStatus, ...(o.comment ? { comment: o.comment } : {}) } : g; });
    if (e.meet) body.conferenceData = old && old.conferenceData ? old.conferenceData : { createRequest: { requestId: e.id + '-' + Date.now().toString(36), conferenceSolutionKey: { type: 'hangoutsMeet' } } };
    // Google emails the guests only when what they were asked to changes (or they are asked for the first time)
    const tell = (guests.length || hadGuests) && (!was || was.ih !== e.ih);
    const qs = `?conferenceDataVersion=1&sendUpdates=${tell ? 'all' : 'none'}`;
    if (was) { await j(await api.gapi(ev(e.id) + qs, { method: 'PUT', body: JSON.stringify(body) })); changed++; if (tell) invited++; continue; }
    let r = await api.gapi(`${API}/calendars/${encodeURIComponent(cal)}/events${qs}`, { method: 'POST', body: JSON.stringify(body) });
    // the id was used before and deleted since: Google keeps it, so the old one comes back with the new content
    if (r.status === 409) r = await api.gapi(ev(e.id) + qs, { method: 'PUT', body: JSON.stringify(body) });
    await j(r); made++; if (tell) invited++;
  }
  const keep = new Set(list.map(e => e.id));
  for (const id of now.keys()) {
    if (keep.has(id) || !id.startsWith('bs')) continue;
    const r = await api.gapi(ev(id) + (now.get(id).a === '1' ? '?sendUpdates=all' : ''), { method: 'DELETE' });
    if (!r.ok && r.status !== 404 && r.status !== 410) await j(r);
    removed++;
  }
  return { cal, made, changed, removed, invited };
}

/** the guests' answers: Map eventId → [{ email, name, answer: 'accepted'|'declined'|'tentative'|'needsAction' }] (only events with guests) */
export async function answers({ api, cal }) {
  const out = new Map(); if (!cal) return out;
  let page = '';
  do {
    const r = await api.gapi(`${API}/calendars/${encodeURIComponent(cal)}/events?maxResults=2500&fields=${encodeURIComponent('nextPageToken,items(id,attendees(email,displayName,responseStatus))')}${page ? '&pageToken=' + page : ''}`);
    if (!r.ok) return out;
    const x = await r.json();
    for (const e of x.items || []) if (e.attendees && e.attendees.length) out.set(e.id, e.attendees.map(a => ({ email: (a.email || '').toLowerCase(), name: a.displayName || '', answer: a.responseStatus || 'needsAction' })));
    page = x.nextPageToken || '';
  } while (page);
  return out;
}

/** Google Calendar, to open in a new tab */
export const CAL_URL = 'https://calendar.google.com/calendar/r';
