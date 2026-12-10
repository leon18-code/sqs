// Gemeinsamer Kern für App und Service Worker: lokale Datenbank, Verschlüsselung, Synchronisation.
// Klassisches Skript (kein Modul), damit es auch im Service Worker von iOS läuft.
(function (root) {
  'use strict';
  const enc = new TextEncoder(), dec = new TextDecoder();
  const b64u = {
    enc(buf) { let s = ''; new Uint8Array(buf).forEach(b => s += String.fromCharCode(b)); return btoa(s).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, ''); },
    dec(str) { str = str.replace(/-/g, '+').replace(/_/g, '/'); while (str.length % 4) str += '='; const s = atob(str); const a = new Uint8Array(s.length); for (let i = 0; i < s.length; i++) a[i] = s.charCodeAt(i); return a; }
  };
  const rnd = n => crypto.getRandomValues(new Uint8Array(n));
  const newId = () => b64u.enc(rnd(12)); // 16 Zeichen

  // ---------- IndexedDB ----------
  let dbp;
  function db() {
    if (dbp) return dbp;
    dbp = new Promise((resolve, reject) => {
      const r = indexedDB.open('sidequest', 1);
      r.onupgradeneeded = () => {
        const d = r.result;
        d.createObjectStore('kv');
        d.createObjectStore('groups', { keyPath: 'gid' });
        const ops = d.createObjectStore('ops', { keyPath: ['g', 'id'] }); ops.createIndex('g', 'g');
        const ob = d.createObjectStore('outbox', { keyPath: ['g', 'id'] }); ob.createIndex('g', 'g');
        d.createObjectStore('secrets', { keyPath: 'eid' });
      };
      r.onsuccess = () => resolve(r.result); r.onerror = () => reject(r.error);
    });
    return dbp;
  }
  async function tx(store, mode, fn) {
    const d = await db();
    return new Promise((resolve, reject) => {
      const t = d.transaction(store, mode), s = t.objectStore(store); let out;
      const r = fn(s); if (r && 'onsuccess' in r) r.onsuccess = () => { out = r.result; };
      t.oncomplete = () => resolve(out); t.onerror = () => reject(t.error); t.onabort = () => reject(t.error);
    });
  }
  const idb = {
    get: (s, k) => tx(s, 'readonly', st => st.get(k)),
    put: (s, v, k) => tx(s, 'readwrite', st => k === undefined ? st.put(v) : st.put(v, k)),
    del: (s, k) => tx(s, 'readwrite', st => st.delete(k)),
    all: (s) => tx(s, 'readonly', st => st.getAll()),
    byGroup: (s, g) => tx(s, 'readonly', st => st.index('g').getAll(g)),
    putMany: (s, list) => tx(s, 'readwrite', st => { list.forEach(v => st.put(v)); }),
    delMany: (s, keys) => tx(s, 'readwrite', st => { keys.forEach(k => st.delete(k)); }),
    clearGroup: async (g) => { for (const s of ['ops', 'outbox']) { const items = await idb.byGroup(s, g); await idb.delMany(s, items.map(i => [i.g, i.id])); } await idb.del('groups', g); }
  };

  // ---------- Schlüssel ----------
  // Aus dem Gruppenschlüssel (steht nur im Einladungslink) werden zwei Schlüssel abgeleitet:
  // einer zum Verschlüsseln, einer als Zugangsnachweis für den Server. Der Server sieht nie den Gruppenschlüssel.
  const keyCache = new Map();
  async function keys(rawB64) {
    if (keyCache.has(rawB64)) return keyCache.get(rawB64);
    const base = await crypto.subtle.importKey('raw', b64u.dec(rawB64), 'HKDF', false, ['deriveKey', 'deriveBits']);
    const salt = enc.encode('sidequest-sonntag-v1');
    const aes = await crypto.subtle.deriveKey({ name: 'HKDF', hash: 'SHA-256', salt, info: enc.encode('enc') }, base, { name: 'AES-GCM', length: 256 }, false, ['encrypt', 'decrypt']);
    const auth = b64u.enc(await crypto.subtle.deriveBits({ name: 'HKDF', hash: 'SHA-256', salt, info: enc.encode('auth') }, base, 256));
    const k = { aes, auth }; keyCache.set(rawB64, k); return k;
  }
  async function seal(g, op) {
    const { aes } = await keys(g.key), iv = rnd(12);
    const c = await crypto.subtle.encrypt({ name: 'AES-GCM', iv, additionalData: enc.encode(g.gid) }, aes, enc.encode(JSON.stringify(op)));
    return { id: op.id, iv: b64u.enc(iv), c: b64u.enc(c) };
  }
  async function open(g, rec) {
    const { aes } = await keys(g.key);
    const p = await crypto.subtle.decrypt({ name: 'AES-GCM', iv: b64u.dec(rec.iv), additionalData: enc.encode(g.gid) }, aes, b64u.dec(rec.c));
    return JSON.parse(dec.decode(p));
  }

  // ---------- Server ----------
  // Grobe Region (Zeitzone des Geräts, z. B. Europe/Berlin) für die anonyme Nutzungsstatistik des Betreibers. Keine IP, kein Name.
  const tz = () => { try { const t = Intl.DateTimeFormat().resolvedOptions().timeZone; return /^[A-Za-z0-9_\/+-]{1,40}$/.test(t || '') ? t : ''; } catch (e) { return ''; } };
  async function api(g, path, opts = {}) {
    const { auth } = await keys(g.key);
    const r = await fetch(g.server + '/api/groups/' + g.gid + path, { ...opts, headers: { Authorization: 'Bearer ' + auth, 'Content-Type': 'application/json', ...(tz() ? { 'X-Tz': tz() } : {}), ...(opts.headers || {}) }, cache: 'no-store' });
    if (!r.ok) { const e = new Error('HTTP ' + r.status); e.status = r.status; throw e; }
    return r.json();
  }
  async function createRemote(g) {
    const { auth } = await keys(g.key);
    const code = (await idb.get('kv', 'createCode')) || '';
    const r = await fetch(g.server + '/api/groups/' + g.gid, { method: 'PUT', headers: { Authorization: 'Bearer ' + auth, ...(code ? { 'X-Create-Code': code } : {}) } });
    if (r.status === 403) { const e = new Error('Einrichtungscode fehlt oder ist falsch'); e.status = 403; throw e; }
    if (r.status === 503) { const e = new Error('Der Server nimmt gerade keine neuen Gruppen an'); e.status = 503; throw e; }
    if (!r.ok && r.status !== 409) throw new Error('HTTP ' + r.status);
  }

  // Neue Aktion lokal speichern (sofort sichtbar, auch offline) und in den Postausgang legen.
  async function addOp(g, op) {
    const me = await idb.get('kv', 'me');
    const full = { id: newId(), a: op.a === 'anon' ? 'anon' : me, ts: Date.now(), ...op };
    if (op.a === 'anon') full.a = 'anon';
    await idb.put('ops', { g: g.gid, id: full.id, seq: 0, op: full });
    await idb.put('outbox', { g: g.gid, id: full.id, op: full });
    return full;
  }

  let syncing = Promise.resolve();
  function syncGroup(gid) { const p = syncing.then(() => doSync(gid)); syncing = p.catch(() => {}); return p; }
  async function doSync(gid) {
    const g = await idb.get('groups', gid); if (!g || !g.server) return [];
    if (g.pendingCreate) { await createRemote(g); g.pendingCreate = false; await idb.put('groups', g); }
    // 1. Postausgang hochladen
    const out = await idb.byGroup('outbox', gid);
    for (let i = 0; i < out.length; i += 50) {
      const chunk = out.slice(i, i + 50);
      const sealed = await Promise.all(chunk.map(o => seal(g, o.op)));
      const sub = await idb.get('kv', 'pushEndpoint');
      await api(g, '/ops', { method: 'POST', body: JSON.stringify({ ops: sealed, from: sub || undefined }) });
      await idb.delMany('outbox', chunk.map(o => [o.g, o.id]));
    }
    // 2. Neues herunterladen
    const fresh = [];
    for (;;) {
      const r = await api(g, '/ops?since=' + (g.lastSeq || 0));
      const recs = [];
      for (const rec of r.ops) {
        try { const op = await open(g, rec); recs.push({ g: gid, id: op.id, seq: rec.seq, op }); fresh.push(op); } catch (e) { /* nicht entschlüsselbar: ignorieren */ }
        g.lastSeq = rec.seq;
      }
      if (recs.length) await idb.putMany('ops', recs);
      await idb.put('groups', g);
      if (!r.ops.length || g.lastSeq >= r.last) break;
    }
    return fresh;
  }
  // Lokale Gruppe mit einem Server verbinden: alles bisher Gespeicherte wird verschlüsselt hochgeladen.
  async function connectServer(gid, server) {
    server = String(server).trim().replace(/\/+$/, '');
    if (!/^https:\/\/[^\s/]+/.test(server) && !/^http:\/\/(localhost|127\.0\.0\.1)(:\d+)?$/.test(server)) throw new Error('Adresse muss mit https:// beginnen');
    const r = await fetch(server + '/api/ping', { cache: 'no-store' }); const j = await r.json();
    if (!j || j.sqs !== 1) throw new Error('Das ist kein passender Server');
    const g = await idb.get('groups', gid); g.server = server; g.pendingCreate = true; g.lastSeq = 0;
    await idb.put('groups', g);
    const mine = await idb.byGroup('ops', gid);
    await idb.putMany('outbox', mine.map(r => ({ g: gid, id: r.id, op: r.op })));
    return syncGroup(gid);
  }
  async function syncAll() {
    const gs = await idb.all('groups'), res = {};
    for (const g of gs) { try { res[g.gid] = await syncGroup(g.gid); } catch (e) { res[g.gid] = null; } }
    return res;
  }

  // ---------- Zustand aus allen Aktionen berechnen ----------
  function fold(records) {
    const ops = records.map(r => r.op).sort((a, b) => a.ts - b.ts || (a.id < b.id ? -1 : 1));
    const st = { name: '', members: {}, events: {}, rsvp: {}, msgs: [], news: [], polls: {}, votes: {}, rides: {}, exps: [], react: {}, owner: null, gone: {}, dpolls: {}, dvotes: {}, mdel: {}, ideas: {}, ivotes: {}, away: {}, snds: [] };
    for (const o of ops) {
      if (st.gone[o.a]) continue; // wer entfernt wurde oder ausgetreten ist, zählt ab da nicht mehr
      if (o.t === 'group') { if (!st.owner) st.owner = o.a; st.name = String(o.name || '').slice(0, 60); }
      else if (o.t === 'kick') { if (o.a === st.owner && o.who && o.who !== st.owner) { const m = st.members[o.who]; st.gone[o.who] = 'kicked'; delete st.members[o.who]; st.news.push({ ts: o.ts, a: o.a, kind: 'leave', text: (m ? m.nick : 'Jemand') + ' wurde entfernt' }); } }
      else if (o.t === 'leave') { if (o.a !== st.owner) { const m = st.members[o.a]; st.gone[o.a] = 'left'; delete st.members[o.a]; st.news.push({ ts: o.ts, a: o.a, kind: 'leave', text: (m ? m.nick : 'Jemand') + ' ist ausgetreten' }); } }
      else if (o.t === 'member') { const isNew = !st.members[o.a]; st.members[o.a] = { nick: String(o.nick || '').slice(0, 30), since: st.members[o.a]?.since || o.ts }; if (isNew) st.news.push({ ts: o.ts, a: o.a, kind: 'join', text: (o.nick || 'Jemand') + ' ist der Gruppe beigetreten' }); }
      else if (o.t === 'event') { const ex = st.events[o.eid]; st.events[o.eid] = { ...o, owner: ex ? ex.owner : o.a, created: ex ? ex.created : o.ts }; if (!ex) st.news.push({ ts: o.ts, a: o.a, kind: 'event', eid: o.eid, date: o.date, secret: o.secret, title: o.title }); }
      else if (o.t === 'event-del') { delete st.events[o.eid]; }
      else if (o.t === 'reveal') { const e = st.events[o.eid]; if (e) { e.secret = false; e.title = o.title; e.notes = o.notes || ''; st.news.push({ ts: o.ts, a: o.a, kind: 'reveal', eid: o.eid, date: e.date, title: o.title }); } }
      else if (o.t === 'rsvp') { st.rsvp[o.eid + '|' + o.a] = { eid: o.eid, a: o.a, s: o.s }; }
      else if (o.t === 'poll') { const opts = (Array.isArray(o.opts) ? o.opts : []).slice(0, 6).map(x => String(x).slice(0, 60)); if (o.pid && opts.length >= 2 && !st.polls[o.pid]) st.polls[o.pid] = { pid: String(o.pid), date: String(o.date || ''), q: String(o.q || '').slice(0, 100), opts, owner: o.a, ts: o.ts }; }
      else if (o.t === 'poll-del') { const p = st.polls[o.pid]; if (p && p.owner === o.a) { delete st.polls[o.pid]; for (const k in st.votes) if (st.votes[k].pid === o.pid) delete st.votes[k]; } }
      else if (o.t === 'vote') { const p = st.polls[o.pid], i = Number(o.i), k = o.pid + '|' + o.a; if (p) { if (i >= 0 && i < p.opts.length) st.votes[k] = { pid: o.pid, a: o.a, i }; else delete st.votes[k]; } }
      else if (o.t === 'ride') { const k = o.eid + '|' + o.a; if (o.kind === 'offer' || o.kind === 'need') st.rides[k] = { eid: o.eid, a: o.a, kind: o.kind, seats: Math.min(8, Math.max(1, Number(o.seats) || 1)) }; else delete st.rides[k]; }
      else if (o.t === 'exp') { const c = Math.round(Number(o.cents)); if (o.eid && c >= 1 && c <= 1e7) st.exps.push({ id: o.id, eid: o.eid, a: o.a, what: String(o.what || '').slice(0, 60), cents: c }); }
      else if (o.t === 'exp-del') { st.exps = st.exps.filter(x => !(x.id === o.xid && x.a === o.a)); }
      else if (o.t === 'react') { const r = st.react[o.mid] || (st.react[o.mid] = {}); if (o.e === '👍' || o.e === '❤️' || o.e === '😂') r[o.a] = o.e; else delete r[o.a]; }
      else if (o.t === 'dpoll') { const ds = [...new Set((Array.isArray(o.dates) ? o.dates : []).map(String).filter(d => /^\d{4}-\d{2}-\d{2}$/.test(d)))].sort().slice(0, 6); if (o.pid && ds.length >= 2 && !st.dpolls[o.pid]) st.dpolls[o.pid] = { pid: String(o.pid), q: String(o.q || '').slice(0, 100), dates: ds, owner: o.a, ts: o.ts, meet: String(o.meet || '').slice(0, 100), cost: String(o.cost || '').slice(0, 30) }; }
      else if (o.t === 'dpoll-del') { const p = st.dpolls[o.pid]; if (p && p.owner === o.a) { delete st.dpolls[o.pid]; for (const k in st.dvotes) if (st.dvotes[k].pid === o.pid) delete st.dvotes[k]; } }
      else if (o.t === 'dvote') { const p = st.dpolls[o.pid], k = o.pid + '|' + o.d + '|' + o.a; if (p && p.dates.includes(o.d)) { if (o.s === 'ja' || o.s === 'nein') st.dvotes[k] = { pid: o.pid, d: o.d, a: o.a, s: o.s }; else delete st.dvotes[k]; } }
      else if (o.t === 'snd') { if (['horn', 'sad', 'drum', 'badum', 'boing', 'laser', 'applaus', 'bell'].includes(o.k)) { st.snds.push({ id: o.id, ts: o.ts, a: o.a, k: o.k }); if (st.snds.length > 30) st.snds.shift(); } }
      else if (o.t === 'idea') { const t = String(o.text || '').trim().slice(0, 80); if (o.iid && t && !st.ideas[o.iid] && Object.keys(st.ideas).length < 200) st.ideas[o.iid] = { iid: String(o.iid), text: t, a: o.a, ts: o.ts }; }
      else if (o.t === 'idea-del') { const i = st.ideas[o.iid]; if (i && (i.a === o.a || o.a === st.owner)) { delete st.ideas[o.iid]; for (const k in st.ivotes) if (k.startsWith(o.iid + '|')) delete st.ivotes[k]; } }
      else if (o.t === 'ivote') { if (st.ideas[o.iid]) { if (o.s) st.ivotes[o.iid + '|' + o.a] = 1; else delete st.ivotes[o.iid + '|' + o.a]; } }
      else if (o.t === 'away') { const re = /^\d{4}-\d{2}-\d{2}$/; if (o.aid && re.test(o.from) && re.test(o.to) && o.from <= o.to && !st.away[o.aid]) st.away[o.aid] = { aid: String(o.aid), a: o.a, from: o.from, to: o.to, note: String(o.note || '').slice(0, 60) }; }
      else if (o.t === 'away-del') { const x = st.away[o.aid]; if (x && x.a === o.a) delete st.away[o.aid]; }
      else if (o.t === 'mdel') { const mid = String(o.mid || ''); st.mdel[mid] = o.a; const m = st.msgs.find(x => x.id === mid); if (m && m.a === o.a && !m.del) { m.del = true; m.text = ''; st.news = st.news.filter(n => !(n.kind === 'ann' && n.ts === m.ts && n.a === m.a)); } }
      else if (o.t === 'msg') { const m = { ts: o.ts, a: o.a, kind: o.kind === 'ann' ? 'ann' : 'chat', text: String(o.text || '').slice(0, 4000), id: o.id, re: o.re ? String(o.re).slice(0, 60) : '' }; if (st.mdel[o.id] === o.a) { m.del = true; m.text = ''; } st.msgs.push(m); if (m.kind === 'ann') st.news.push({ ts: o.ts, a: o.a, kind: 'ann', text: m.text }); }
    }
    return st;
  }
  async function state(gid) { return fold(await idb.byGroup('ops', gid)); }

  root.SQ = { b64u, newId, rnd, idb, keys, addOp, syncGroup, syncAll, createRemote, connectServer, state, fold, api };
})(typeof self !== 'undefined' ? self : window);
