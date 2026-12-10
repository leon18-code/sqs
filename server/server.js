// Sidequest-Sonntag – kleiner, selbst gehosteter Sync-Server.
// Speichert nur verschlüsselte Datenpakete. Ohne Abhängigkeiten, nur Node.js >= 20.
// Der Server kennt weder Namen, Nachrichten noch Termine: alles wird auf dem Handy verschlüsselt.
'use strict';
const http = require('node:http');
const fs = require('node:fs');
const path = require('node:path');
const crypto = require('node:crypto');

const PORT = Number(process.env.PORT || 8080);
const HOST = process.env.HOST || '0.0.0.0';
const DATA = path.resolve(process.env.DATA_DIR || path.join(__dirname, 'data'));
const APP = path.resolve(process.env.APP_DIR || path.join(__dirname, '..', 'app'));
const CONTACT = process.env.PUSH_CONTACT || 'mailto:admin@localhost';
const MAX_BODY = 256 * 1024, MAX_OP = 96 * 1024, MAX_OPS_PER_GROUP = 100000;
const MAX_GROUP_BYTES = Number(process.env.MAX_GROUP_BYTES || 50 * 1024 * 1024); // Speicherdeckel pro Gruppe
const MAX_GROUPS = Number(process.env.MAX_GROUPS || 1000);                        // Deckel für Gruppen insgesamt
const MAX_NEW_PER_DAY = Number(process.env.MAX_NEW_GROUPS_PER_DAY || 200);
const ADMIN_HASH = /^[0-9a-f]{64}$/i.test(process.env.ADMIN_TOKEN_SHA256 || '') ? Buffer.from(process.env.ADMIN_TOKEN_SHA256, 'hex') : null;
const CREATE_HASH = /^[0-9a-f]{64}$/i.test(process.env.CREATE_CODE_SHA256 || '') ? Buffer.from(process.env.CREATE_CODE_SHA256, 'hex') : null; // wer Gruppen anlegen darf
const ALLOWED = (process.env.ALLOWED_ORIGINS || '').split(',').map(x => x.trim().replace(/\/+$/, '')).filter(Boolean);    // erlaubte App-Adressen für Browser
const STARTED = Date.now();
const ID_RE = /^[A-Za-z0-9_-]{16,64}$/;

fs.mkdirSync(DATA, { recursive: true, mode: 0o700 });

// ---------- Hilfsfunktionen ----------
const b64u = buf => Buffer.from(buf).toString('base64url');
const sha256 = s => crypto.createHash('sha256').update(s).digest();
function readJSON(file, fallback) { try { return JSON.parse(fs.readFileSync(file, 'utf8')); } catch { return fallback; } }
function writeJSON(file, obj) { const tmp = file + '.tmp'; fs.writeFileSync(tmp, JSON.stringify(obj), { mode: 0o600 }); fs.renameSync(tmp, file); }

// ---------- VAPID-Schlüssel für Push (einmalig erzeugt, bleibt auf deinem Server) ----------
const vapidFile = path.join(DATA, 'vapid.json');
let vapid = readJSON(vapidFile, null);
if (!vapid) {
  const { privateKey, publicKey } = crypto.generateKeyPairSync('ec', { namedCurve: 'prime256v1' });
  vapid = { priv: privateKey.export({ format: 'jwk' }), pub: b64u(publicKey.export({ format: 'der', type: 'spki' }).subarray(-65)) };
  writeJSON(vapidFile, vapid);
}
const vapidKey = crypto.createPrivateKey({ key: vapid.priv, format: 'jwk' });
function vapidAuth(endpoint) {
  const aud = new URL(endpoint).origin;
  const head = b64u(JSON.stringify({ typ: 'JWT', alg: 'ES256' }));
  const body = b64u(JSON.stringify({ aud, exp: Math.floor(Date.now() / 1000) + 12 * 3600, sub: CONTACT }));
  const sig = crypto.sign('sha256', Buffer.from(head + '.' + body), { key: vapidKey, dsaEncoding: 'ieee-p1363' });
  return `vapid t=${head}.${body}.${b64u(sig)}, k=${vapid.pub}`;
}

// ---------- Gruppen-Speicher ----------
// data/<gid>.meta.json  { tokenHash, created, subs: { <endpointHash>: endpoint } }
// data/<gid>.log        eine Zeile pro verschlüsseltem Paket { seq, id, iv, c }
const groups = new Map();
function loadGroup(gid) {
  if (groups.has(gid)) return groups.get(gid);
  const meta = readJSON(path.join(DATA, gid + '.meta.json'), null);
  if (!meta) return null;
  const ops = [], ids = new Set();
  try {
    for (const line of fs.readFileSync(path.join(DATA, gid + '.log'), 'utf8').split('\n')) {
      if (!line) continue; const o = JSON.parse(line); ops.push(o); ids.add(o.id);
    }
  } catch {}
  let bytes = 0; for (const o of ops) bytes += o.c.length + o.iv.length + 60;
  const g = { gid, meta, ops, ids, bytes, listeners: new Set() };
  groups.set(gid, g); return g;
}
function saveMeta(g) { writeJSON(path.join(DATA, g.gid + '.meta.json'), g.meta); }
function authOK(g, req) {
  const m = /^Bearer ([A-Za-z0-9_-]{20,100})$/.exec(req.headers.authorization || '');
  if (!m) return false;
  const a = sha256(m[1]), b = Buffer.from(g.meta.tokenHash, 'base64url');
  return a.length === b.length && crypto.timingSafeEqual(a, b);
}

// ---------- Einfaches Rate-Limit (pro Gruppe, ohne IP-Adressen zu speichern) ----------
const buckets = new Map();
function limited(key, perMin) {
  const now = Date.now(), b = buckets.get(key) || { n: 0, t: now };
  if (now - b.t > 60000) { b.n = 0; b.t = now; }
  b.n++; buckets.set(key, b); return b.n > perMin;
}
setInterval(() => { const now = Date.now(); for (const [k, b] of buckets) if (now - b.t > (b.w || 60000) + 60000) buckets.delete(k); }, 60000).unref();
// Limit pro Verbindung (nur im Arbeitsspeicher, die Adresse wird verwürfelt und nach spätestens einer Stunde vergessen, nie gespeichert).
const ipSalt = crypto.randomBytes(16);
function clientKey(req) { const xf = String(req.headers['x-forwarded-for'] || '').split(',').map(x => x.trim()).filter(Boolean); const ip = xf.length ? xf[xf.length - 1] : (req.socket.remoteAddress || ''); return crypto.createHmac('sha256', ipSalt).update(ip).digest('base64url').slice(0, 16); }
function ipLimited(key, max, windowMs) {
  const now = Date.now(); let b = buckets.get(key);
  if (!b || now - b.t > windowMs) { if (buckets.size > 50000) buckets.clear(); b = { n: 0, t: now, w: windowMs }; }
  b.n++; buckets.set(key, b); return b.n > max;
}

// ---------- Statistik (nur Zahlen, nie Namen, IP-Adressen oder Inhalte) ----------
// Pro Tag: wie viele verschiedene Gruppen waren aus welcher groben Region (Zeitzone des Geräts, z. B. Europe/Berlin) aktiv.
// Die Gruppenkennung wird nur für die Tageszählung mit einem täglich neuen, nur im Arbeitsspeicher liegenden Salz verwürfelt.
const statsFile = path.join(DATA, 'stats.json');
const stats = readJSON(statsFile, { days: {} }); if (!stats.days) stats.days = {};
const dayKey = () => new Date().toLocaleDateString('sv-SE', { timeZone: 'Europe/Berlin' });
const TZ_RE = /^(?:UTC|[A-Z][A-Za-z]+\/[A-Za-z0-9_+-]+(?:\/[A-Za-z0-9_+-]+)?)$/;
let saltDay = '', salt = null; const seen = new Map(); let dirty = false;
function dayStats(d) { return stats.days[d] || (stats.days[d] = { newGroups: 0, ops: 0, active: 0, regions: {} }); }
function markDirty() { if (dirty) return; dirty = true; setTimeout(() => { dirty = false; try { const keys = Object.keys(stats.days).sort(); while (keys.length > 400) delete stats.days[keys.shift()]; writeJSON(statsFile, stats); } catch {} }, 30000).unref(); }
function recordActive(gid, tzHeader) {
  const d = dayKey(); if (d !== saltDay) { saltDay = d; salt = crypto.randomBytes(16); seen.clear(); }
  const tz = TZ_RE.test(String(tzHeader || '')) && String(tzHeader).length <= 40 ? String(tzHeader) : 'unbekannt';
  const h = crypto.createHmac('sha256', salt).update(gid).digest('base64url').slice(0, 12), st = dayStats(d);
  const all = seen.get('*') || seen.set('*', new Set()).get('*'), reg = seen.get(tz) || seen.set(tz, new Set()).get(tz);
  let changed = false;
  if (!all.has(h)) { all.add(h); st.active = all.size; changed = true; }
  if (!reg.has(h)) { reg.add(h); st.regions[tz] = reg.size; changed = true; }
  if (changed) markDirty();
}
let groupCount = 0; try { groupCount = fs.readdirSync(DATA).filter(f => f.endsWith('.meta.json')).length; } catch {}
function dirBytes() { let n = 0; try { for (const f of fs.readdirSync(DATA)) { try { n += fs.statSync(path.join(DATA, f)).size; } catch {} } } catch {} return n; }
function adminOK(req) {
  if (!ADMIN_HASH) return false;
  const m = /^Bearer ([A-Za-z0-9_-]{20,100})$/.exec(req.headers.authorization || ''); if (!m) return false;
  return crypto.timingSafeEqual(sha256(m[1]), ADMIN_HASH);
}

// ---------- Push ----------
async function pushTo(g, exceptHash) {
  const subs = g.meta.subs || {};
  for (const [h, endpoint] of Object.entries(subs)) {
    if (h === exceptHash) continue;
    try {
      const r = await fetch(endpoint, { method: 'POST', headers: { Authorization: vapidAuth(endpoint), TTL: '86400', Urgency: 'normal', 'Content-Length': '0' } });
      if (r.status === 404 || r.status === 410) { delete subs[h]; saveMeta(g); }
    } catch {}
  }
}
// Samstags 18 Uhr (Serverzeit, TZ=Europe/Berlin setzen) ein Weckruf an alle: das Handy schaut selbst nach, was morgen ansteht.
let lastWeekly = '';
setInterval(() => {
  const d = new Date(), key = d.toDateString();
  if (d.getDay() === 6 && d.getHours() === 18 && lastWeekly !== key) {
    lastWeekly = key;
    for (const f of fs.readdirSync(DATA)) if (f.endsWith('.meta.json')) { const g = loadGroup(f.slice(0, -10)); if (g) pushTo(g, null); }
  }
}, 5 * 60000).unref();

// ---------- HTTP ----------
const SEC_HEADERS = {
  'Content-Security-Policy': "default-src 'self'; img-src 'self' data:; style-src 'self'; script-src 'self'; connect-src 'self' https:; manifest-src 'self'; worker-src 'self'; base-uri 'none'; form-action 'none'; frame-ancestors 'none'",
  'Referrer-Policy': 'no-referrer',
  'X-Content-Type-Options': 'nosniff',
  'X-Frame-Options': 'DENY',
  'Permissions-Policy': 'camera=(), microphone=(), geolocation=(), interest-cohort=()',
  'Cross-Origin-Opener-Policy': 'same-origin',
  'Cross-Origin-Resource-Policy': 'same-origin',
};
// Die App darf auch woanders liegen (z. B. GitHub Pages): CORS ist offen, Zugang läuft nur über den Gruppen-Token, nie über Cookies.
const CORS_BASE = { 'Access-Control-Allow-Headers': 'Authorization, Content-Type, X-Tz, X-Create-Code', 'Access-Control-Allow-Methods': 'GET, POST, PUT, OPTIONS', 'Access-Control-Max-Age': '86400' };
const originOK = req => !ALLOWED.length || !req.headers.origin || ALLOWED.includes(String(req.headers.origin).replace(/\/+$/, ''));
// Ohne ALLOWED_ORIGINS bleibt es offen (zum Testen). Mit Liste antworten Browser-Aufrufe nur für die erlaubten App-Adressen.
function corsFor(req) {
  if (!ALLOWED.length) return { ...CORS_BASE, 'Access-Control-Allow-Origin': '*' };
  const o = req && String(req.headers.origin || '').replace(/\/+$/, '');
  return o && ALLOWED.includes(o) ? { ...CORS_BASE, 'Access-Control-Allow-Origin': o, Vary: 'Origin' } : { ...CORS_BASE, Vary: 'Origin' };
}
function send(res, code, obj, extra) {
  const body = obj === undefined ? '' : JSON.stringify(obj);
  res.writeHead(code, { ...SEC_HEADERS, ...corsFor(res.req), 'Cross-Origin-Resource-Policy': 'cross-origin', 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store', ...extra });
  res.end(body);
}
function readBody(req) {
  return new Promise((resolve, reject) => {
    let size = 0; const chunks = [];
    req.on('data', c => { size += c.length; if (size > MAX_BODY) { reject(new Error('too big')); req.destroy(); } else chunks.push(c); });
    req.on('end', () => { try { resolve(JSON.parse(Buffer.concat(chunks).toString('utf8') || '{}')); } catch (e) { reject(e); } });
    req.on('error', reject);
  });
}
const TYPES = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8', '.svg': 'image/svg+xml', '.png': 'image/png', '.webmanifest': 'application/manifest+json', '.json': 'application/json', '.woff2': 'font/woff2' };
const ADMIN_FILES = { '/admin': ['admin.html', 'text/html; charset=utf-8'], '/admin.js': ['admin.js', 'text/javascript; charset=utf-8'], '/admin.css': ['admin.css', 'text/css; charset=utf-8'] };
function serveAdmin(res, pathname) {
  const f = ADMIN_HASH && ADMIN_FILES[pathname]; if (!f) return send(res, 404, { error: 'not found' });
  fs.readFile(path.join(__dirname, 'admin', f[0]), (err, data) => {
    if (err) return send(res, 404, { error: 'not found' });
    res.writeHead(200, { ...SEC_HEADERS, 'Content-Type': f[1], 'Cache-Control': 'no-store', 'X-Robots-Tag': 'noindex, nofollow' }); res.end(data);
  });
}
function serveStatic(req, res, pathname) {
  let p = decodeURIComponent(pathname); if (p === '/') p = '/index.html';
  const file = path.join(APP, path.normalize(p));
  if (!file.startsWith(APP + path.sep)) return send(res, 404, { error: 'not found' });
  fs.readFile(file, (err, data) => {
    if (err) return send(res, 404, { error: 'not found' });
    const ext = path.extname(file);
    res.writeHead(200, { ...SEC_HEADERS, 'Content-Type': TYPES[ext] || 'application/octet-stream', 'Cache-Control': ext === '.html' || p === '/sw.js' ? 'no-cache' : 'public, max-age=3600' });
    res.end(data);
  });
}

async function handleApi(req, res, url) {
  const parts = url.pathname.split('/').filter(Boolean); // api, ...
  if (!originOK(req)) return send(res, 403, { error: 'origin' });
  if (parts[1] === 'vapid' && req.method === 'GET') return send(res, 200, { key: vapid.pub });
  if (parts[1] === 'ping' && req.method === 'GET') return send(res, 200, { sqs: 1 });
  if (parts[1] === 'admin' && parts[2] === 'delete' && req.method === 'POST') {
    if (!ADMIN_HASH || limited('admin', 20)) return send(res, ADMIN_HASH ? 429 : 404, { error: 'no' });
    if (!adminOK(req)) return send(res, 401, { error: 'auth' });
    let body; try { body = await readBody(req); } catch { return send(res, 400, { error: 'bad body' }); }
    const gid = String(body.gid || '').trim(); if (!ID_RE.test(gid)) return send(res, 400, { error: 'bad id' });
    const g = loadGroup(gid); if (!g) return send(res, 404, { error: 'not found' });
    for (const l of g.listeners) { try { l(-1); } catch {} }
    groups.delete(gid); for (const f of ['.meta.json', '.log']) { try { fs.unlinkSync(path.join(DATA, gid + f)); } catch {} }
    groupCount = Math.max(0, groupCount - 1); return send(res, 200, { ok: true });
  }
  if (parts[1] === 'admin' && parts[2] === 'stats' && req.method === 'GET') {
    if (!ADMIN_HASH || limited('admin', 20)) return send(res, ADMIN_HASH ? 429 : 404, { error: 'no' });
    if (!adminOK(req)) return send(res, 401, { error: 'auth' });
    const keys = Object.keys(stats.days).sort().slice(-30), days = keys.map(d => ({ d, ...stats.days[d] }));
    return send(res, 200, { now: dayKey(), days, groups: groupCount, maxGroups: MAX_GROUPS, bytes: dirBytes(), uptimeH: Math.round((Date.now() - STARTED) / 36e5), node: process.version });
  }
  if (parts[1] !== 'groups' || !ID_RE.test(parts[2] || '')) return send(res, 404, { error: 'not found' });
  const gid = parts[2], action = parts[3] || '';

  // Gruppe anlegen: der erste, der einen Schlüssel-Hash hinterlegt, gründet sie.
  if (!action && req.method === 'PUT') {
    if (limited('create', 30) || ipLimited('c:' + clientKey(req), 10, 3600e3)) return send(res, 429, { error: 'slow down' });
    if (CREATE_HASH) {
      const code = String(req.headers['x-create-code'] || '').toUpperCase().replace(/[^A-Z0-9]/g, '');
      if (!code || !crypto.timingSafeEqual(sha256(code), CREATE_HASH)) return send(res, ipLimited('f:' + clientKey(req), 10, 3600e3) ? 429 : 403, { error: 'code' });
    }
    if (loadGroup(gid)) return send(res, 409, { error: 'exists' });
    if (groupCount >= MAX_GROUPS || dayStats(dayKey()).newGroups >= MAX_NEW_PER_DAY) return send(res, 503, { error: 'full' });
    const m = /^Bearer ([A-Za-z0-9_-]{20,100})$/.exec(req.headers.authorization || '');
    if (!m) return send(res, 401, { error: 'auth' });
    const meta = { tokenHash: b64u(sha256(m[1])), created: Date.now(), subs: {} };
    writeJSON(path.join(DATA, gid + '.meta.json'), meta);
    fs.writeFileSync(path.join(DATA, gid + '.log'), '', { mode: 0o600 });
    loadGroup(gid); groupCount++; dayStats(dayKey()).newGroups++; markDirty(); return send(res, 201, { ok: true });
  }

  const g = loadGroup(gid);
  if (!g || !authOK(g, req)) return send(res, 404, { error: 'not found' }); // gleiche Antwort: verrät nicht, ob es die Gruppe gibt
  if (limited('g:' + gid, 600)) return send(res, 429, { error: 'slow down' });

  if (action === 'ops') recordActive(gid, req.headers['x-tz']);
  if (action === 'ops' && req.method === 'GET') {
    const since = Math.max(0, Number(url.searchParams.get('since')) || 0);
    const out = g.ops.filter(o => o.seq > since).slice(0, 2000);
    return send(res, 200, { ops: out, last: g.ops.length });
  }
  if (action === 'ops' && req.method === 'POST') {
    let body; try { body = await readBody(req); } catch { return send(res, 400, { error: 'bad body' }); }
    const list = Array.isArray(body.ops) ? body.ops.slice(0, 100) : [];
    let added = 0, full = false; const lines = [];
    for (const o of list) {
      if (!o || !ID_RE.test(o.id || '') || typeof o.iv !== 'string' || typeof o.c !== 'string' || o.iv.length > 32 || o.c.length > MAX_OP) continue;
      if (g.ids.has(o.id)) continue;
      if (g.ops.length >= MAX_OPS_PER_GROUP || g.bytes + o.c.length + o.iv.length + 60 > MAX_GROUP_BYTES) { full = true; break; }
      const rec = { seq: g.ops.length + 1, id: o.id, iv: o.iv, c: o.c };
      g.bytes += o.c.length + o.iv.length + 60; g.ops.push(rec); g.ids.add(o.id); lines.push(JSON.stringify(rec)); added++;
    }
    if (lines.length) fs.appendFileSync(path.join(DATA, gid + '.log'), lines.join('\n') + '\n');
    if (added) dayStats(dayKey()).ops += added, markDirty();
    if (full && !added) return send(res, 413, { error: 'group full' });
    if (added) {
      for (const l of g.listeners) l(g.ops.length);
      pushTo(g, typeof body.from === 'string' ? b64u(sha256(body.from)) : null);
    }
    return send(res, 200, { added, last: g.ops.length });
  }
  if (action === 'push' && req.method === 'POST') {
    let body; try { body = await readBody(req); } catch { return send(res, 400, { error: 'bad body' }); }
    const ep = String(body.endpoint || '');
    if (!/^https:\/\//.test(ep) || ep.length > 1000) return send(res, 400, { error: 'bad endpoint' });
    g.meta.subs = g.meta.subs || {};
    if (body.remove) delete g.meta.subs[b64u(sha256(ep))]; else g.meta.subs[b64u(sha256(ep))] = ep;
    saveMeta(g); return send(res, 200, { ok: true });
  }
  if (action === 'stream' && req.method === 'GET') {
    if (g.listeners.size >= 100) return send(res, 429, { error: 'too many' });
    res.writeHead(200, { ...SEC_HEADERS, ...corsFor(req), 'Cross-Origin-Resource-Policy': 'cross-origin', 'Content-Type': 'text/event-stream', 'Cache-Control': 'no-store', Connection: 'keep-alive', 'X-Accel-Buffering': 'no' });
    res.write(`data: ${g.ops.length}\n\n`);
    const l = n => res.write(`data: ${n}\n\n`);
    const ping = setInterval(() => res.write(': ping\n\n'), 25000);
    g.listeners.add(l);
    req.on('close', () => { clearInterval(ping); g.listeners.delete(l); });
    return;
  }
  return send(res, 404, { error: 'not found' });
}

const server = http.createServer(async (req, res) => {
  // Absichtlich kein Logging von IP-Adressen, User-Agents oder Inhalten.
  try {
    const url = new URL(req.url, 'http://x');
    if (url.pathname.startsWith('/api/')) {
      if (req.method === 'OPTIONS') { res.writeHead(204, corsFor(req)); return res.end(); }
      return await handleApi(req, res, url);
    }
    if (req.method !== 'GET' && req.method !== 'HEAD') return send(res, 405, { error: 'method' });
    if (ADMIN_FILES[url.pathname]) return serveAdmin(res, url.pathname);
    return serveStatic(req, res, url.pathname);
  } catch (e) { if (!res.headersSent) send(res, 500, { error: 'server' }); }
});
server.listen(PORT, HOST, () => console.log(`Sidequest-Sonntag läuft auf Port ${PORT}`));
