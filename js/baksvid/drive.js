import { L } from './ui.js?v=20261211o';
/* Baksviðs ↔ her Google Drive: the sign-in and the few Drive calls the sync needs.
   Sign-in is Google's own window (Google Identity Services); the site only ever holds a one-hour
   pass, kept in this tab, never stored on the server. The permission asked for is the narrowest
   Drive has (drive.file): the studio sees only the files it made itself, nothing else in her Drive.
   In her Drive:  Baksviðs/                      the folder
                    <Heiti>.baksvid.json         the work as the studio keeps it
                    <Heiti>.fountain             the same work, readable, for her and other software
                    Útgáfur/<Heiti> — <útgáfa>.json   saved versions (written once, never changed)
                    Minnisbók/…json              ideas, boards, diary pages
                    Myndir/…jpg / …webm          pictures and recordings */

// the site's key with Google: public by design (it says which site is asking, not who she is)
export const CLIENT_ID = '80111042367-eajfsve9ssban2e4n1ahsffe795u43es.apps.googleusercontent.com';
const SCOPE = 'https://www.googleapis.com/auth/drive.file';
// Google Calendar, only once she turns it on: the narrowest calendar permission there is — the studio
// may make its own calendar ("Baksviðs") and change what is in it, and sees nothing else in her calendar
export const CAL = 'https://www.googleapis.com/auth/calendar.app.created';
export const calWanted = () => localStorage.getItem('bs.calOn') === '1';
let calOk = false;
try { calOk = sessionStorage.getItem('bs.cal') === '1'; } catch { }
/** the pass in hand also opens her Baksviðs calendar */
export const calGranted = () => calOk && signedIn();
const API = 'https://www.googleapis.com/drive/v3', UP = 'https://www.googleapis.com/upload/drive/v3';
const FOLDER = 'application/vnd.google-apps.folder';

let token = null, expires = 0, client = null;
try { const t = JSON.parse(sessionStorage.getItem('bs.tok') || 'null'); if (t && t.exp > Date.now() + 60e3) { token = t.tok; expires = t.exp; } } catch { }

export const configured = () => !!CLIENT_ID;
export const signedIn = () => !!token && Date.now() < expires - 60e3;
/** how long the pass has left, in ms (0 when there is none) */
export const expiresIn = () => token ? Math.max(0, expires - Date.now()) : 0;

function gis() {
  if (window.google && google.accounts && google.accounts.oauth2) return Promise.resolve();
  return new Promise((ok, no) => {
    const s = document.createElement('script');
    s.src = 'https://accounts.google.com/gsi/client'; s.async = true;
    s.onload = ok; s.onerror = () => no(new Error(L('Náði ekki í innskráningu Google', 'Could not reach Google sign-in')));
    document.head.append(s);
  });
}
/** load Google's sign-in early, so the window can open straight from her click */
export const prepare = () => configured() ? gis().catch(() => { }) : Promise.resolve();

/** must run from a click: opens Google's window (it closes itself at once when she has said yes before) */
export async function signIn({ again = false } = {}) {
  await gis();
  return new Promise((ok, no) => {
    client = google.accounts.oauth2.initTokenClient({
      client_id: CLIENT_ID, scope: SCOPE + (calWanted() ? ' ' + CAL : ''), include_granted_scopes: true,
      callback: r => {
        if (r.error || !r.access_token) return no(new Error(r.error_description || r.error || L('Innskráning tókst ekki', 'Sign-in did not work')));
        if (!google.accounts.oauth2.hasGrantedAllScopes(r, SCOPE)) return no(new Error(L('Aðgangur að Drive var ekki veittur', 'Access to Drive was not given')));
        token = r.access_token; expires = Date.now() + (Number(r.expires_in) || 3600) * 1000;
        calOk = google.accounts.oauth2.hasGrantedAllScopes(r, CAL);
        try { sessionStorage.setItem('bs.tok', JSON.stringify({ tok: token, exp: expires })); sessionStorage.setItem('bs.cal', calOk ? '1' : '0'); } catch { }
        ok(true);
      },
      error_callback: e => no(new Error(e && e.type === 'popup_closed' ? L('Glugganum var lokað', 'The window was closed') : L('Innskráning tókst ekki', 'Sign-in did not work'))),
    });
    client.requestAccessToken({ prompt: again ? '' : 'consent' });
  });
}
export function signOut() {
  if (token && window.google) try { google.accounts.oauth2.revoke(token, () => { }); } catch { }
  token = null; expires = 0; calOk = false;
  try { sessionStorage.removeItem('bs.tok'); sessionStorage.removeItem('bs.cal'); } catch { }
}

export class AuthError extends Error { constructor(m) { super(m); this.name = 'AuthError'; } }
async function call(url, opt = {}) {
  if (!signedIn()) throw new AuthError('expired');
  const r = await fetch(url, { ...opt, headers: { Authorization: 'Bearer ' + token, ...(opt.headers || {}) } });
  if (r.status === 401) { token = null; throw new AuthError('expired'); }
  if (!r.ok) throw new Error('Drive ' + r.status + ': ' + (await r.text()).slice(0, 200));
  return r;
}
/** a Google call with the same pass, the answer as it came (the calendar reads its own statuses: 404, 409, 410) */
export async function gapi(url, opt = {}) {
  if (!signedIn()) throw new AuthError('expired');
  const r = await fetch(url, { ...opt, headers: { Authorization: 'Bearer ' + token, ...(opt.body ? { 'Content-Type': 'application/json' } : {}), ...(opt.headers || {}) } });
  if (r.status === 401) { token = null; throw new AuthError('expired'); }
  return r;
}
const q = s => "'" + String(s).replace(/\\/g, '\\\\').replace(/'/g, "\\'") + "'";

/** every file in a folder (with the studio's own labels on it) */
export async function list(folder) {
  const out = []; let page = '';
  do {
    const u = `${API}/files?q=${encodeURIComponent(`${q(folder)} in parents and trashed=false`)}&fields=${encodeURIComponent('nextPageToken,files(id,name,mimeType,modifiedTime,appProperties)')}&pageSize=1000&spaces=drive${page ? '&pageToken=' + page : ''}`;
    const j = await (await call(u)).json();
    out.push(...j.files); page = j.nextPageToken || '';
  } while (page);
  return out;
}
/** the folder by name (made by the studio), made if it is not there */
export async function folder(name, parent) {
  const u = `${API}/files?q=${encodeURIComponent(`name=${q(name)} and mimeType=${q(FOLDER)} and trashed=false${parent ? ` and ${q(parent)} in parents` : ''}`)}&fields=files(id)&spaces=drive`;
  const j = await (await call(u)).json();
  if (j.files.length) return j.files[0].id;
  const r = await call(`${API}/files?fields=id`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ name, mimeType: FOLDER, ...(parent ? { parents: [parent] } : {}) }) });
  return (await r.json()).id;
}
export const read = async id => (await call(`${API}/files/${id}?alt=media`)).text();

/** a new file, or new contents and labels for one that is there */
export async function write({ id, name, parent, mime = 'application/json', props = {}, body }) {
  const meta = { name, mimeType: mime, appProperties: props, ...(id ? {} : { parents: [parent] }) };
  const b = 'bs' + Math.random().toString(36).slice(2);
  const payload = `--${b}\r\nContent-Type: application/json; charset=UTF-8\r\n\r\n${JSON.stringify(meta)}\r\n--${b}\r\nContent-Type: ${mime}; charset=UTF-8\r\n\r\n${body}\r\n--${b}--`;
  const r = await call(`${UP}/files${id ? '/' + id : ''}?uploadType=multipart&fields=id,modifiedTime`, { method: id ? 'PATCH' : 'POST', headers: { 'Content-Type': 'multipart/related; boundary=' + b }, body: payload });
  return r.json();
}
/** a picture or recording: the file itself, so it opens in Drive like any other */
export async function writeBlob({ id, name, parent, mime, props = {}, blob }) {
  const meta = { name, mimeType: mime, appProperties: props, ...(id ? {} : { parents: [parent] }) };
  const b = 'bs' + Math.random().toString(36).slice(2);
  const payload = new Blob([`--${b}\r\nContent-Type: application/json; charset=UTF-8\r\n\r\n${JSON.stringify(meta)}\r\n--${b}\r\nContent-Type: ${mime}\r\n\r\n`, blob, `\r\n--${b}--`]);
  const r = await call(`${UP}/files${id ? '/' + id : ''}?uploadType=multipart&fields=id`, { method: id ? 'PATCH' : 'POST', headers: { 'Content-Type': 'multipart/related; boundary=' + b }, body: payload });
  return r.json();
}
export const readBlob = async id => (await call(`${API}/files/${id}?alt=media`)).blob();
/** into Drive's bin (she can still get it back there for 30 days) */
export const trash = id => call(`${API}/files/${id}?fields=id`, { method: 'PATCH', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ trashed: true }) });
export const folderUrl = id => 'https://drive.google.com/drive/folders/' + id;
