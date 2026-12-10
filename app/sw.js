// Service Worker: macht die App offline nutzbar und zeigt Mitteilungen.
// Ein Push vom Server enthält keinen Inhalt. Das Handy holt sich die neuen, verschlüsselten Daten selbst
// und baut die Mitteilung lokal: der Push-Dienst von Apple/Google erfährt so nie, worum es geht.
importScripts('core.js');
const CACHE = 'sqs-v19';
const SHELL = ['./', 'index.html', 'styles.css', 'core.js', 'app.js', 'qr.js', 'manifest.webmanifest', 'fonts/anton.woff2', 'icons/icon.svg', 'icons/icon-192.png', 'icons/icon-512.png', 'icons/apple-touch-icon.png'];

self.addEventListener('install', e => { e.waitUntil(caches.open(CACHE).then(c => c.addAll(SHELL)).then(() => self.skipWaiting())); });
self.addEventListener('activate', e => { e.waitUntil(caches.keys().then(ks => Promise.all(ks.filter(k => k !== CACHE).map(k => caches.delete(k)))).then(() => self.clients.claim())); });

self.addEventListener('fetch', e => {
  const url = new URL(e.request.url);
  if (e.request.method !== 'GET' || url.origin !== location.origin || url.pathname.includes('/api/')) return;
  // Erst das Netz (für Updates), bei Offline der Speicher. Seitenaufrufe landen immer bei der App.
  e.respondWith(fetch(e.request).then(r => { if (r.ok) { const copy = r.clone(); caches.open(CACHE).then(c => c.put(e.request, copy)); } return r; })
    .catch(() => caches.match(e.request).then(r => r || (e.request.mode === 'navigate' ? caches.match('index.html') : Response.error()))));
});

function describe(op, nick) {
  const who = op.a === 'anon' ? 'Jemand' : nick(op.a);
  if (op.t === 'msg') return { title: op.kind === 'ann' ? 'Ansage von ' + who : who, body: op.text };
  if (op.t === 'event') return { title: 'Neuer Sidequest', body: who + ' plant was für ' + ['Sonntag','Montag','Dienstag','Mittwoch','Donnerstag','Freitag','Samstag'][new Date(op.date + 'T12:00:00').getDay()] + ', ' + op.date.split('-').reverse().slice(0, 2).join('.') + '.' + (op.secret ? ' Überraschung!' : ' ' + op.title) };
  if (op.t === 'dpoll') return { title: 'Terminfindung', body: who + ' fragt: ' + op.q };
  if (op.t === 'snd') return { title: 'Soundboard', body: who + ' hat einen Sound gespielt' };
  if (op.t === 'reveal') return { title: 'Überraschung gelüftet', body: op.title };
  if (op.t === 'member') return { title: 'Neu in der Gruppe', body: op.nick + ' ist dabei' };
  return null;
}

self.addEventListener('push', e => {
  e.waitUntil((async () => {
    const me = await SQ.idb.get('kv', 'me');
    const res = await SQ.syncAll();
    const notes = [];
    for (const [gid, fresh] of Object.entries(res)) {
      if (!fresh) continue;
      const st = await SQ.state(gid);
      const nick = a => st.members[a]?.nick || 'Jemand';
      for (const op of fresh) if (op.a !== me) { const d = describe(op, nick); if (d) notes.push({ ...d, group: st.name }); }
      // Samstags-Weckruf: steht morgen etwas an?
      if (!fresh.length) {
        const t = new Date(); t.setDate(t.getDate() + 1);
        const tomorrow = t.getFullYear() + '-' + String(t.getMonth() + 1).padStart(2, '0') + '-' + String(t.getDate()).padStart(2, '0');
        const ev = Object.values(st.events).find(x => x.date === tomorrow);
        if (ev) notes.push({ title: 'Morgen ist Sonntag', body: (ev.secret ? 'Überraschung!' : ev.title) + (ev.clothing ? ' · Kleidung: ' + ev.clothing : ''), group: st.name });
      }
    }
    const clients = await self.clients.matchAll({ type: 'window' });
    clients.forEach(c => c.postMessage('synced'));
    if (clients.some(c => c.visibilityState === 'visible') && notes.length) return;
    if (!notes.length) notes.push({ title: 'Kommst du mit', body: 'Es gibt Neuigkeiten in deiner Gruppe.' });
    const n = notes.length > 1 ? { title: notes.length + ' Neuigkeiten in ' + (notes[0].group || 'Kommst du mit'), body: notes.slice(-3).map(x => x.title + ': ' + x.body).join('\n') } : { title: notes[0].title, body: notes[0].body };
    await self.registration.showNotification(n.title, { body: n.body.slice(0, 200), icon: 'icons/icon-192.png', badge: 'icons/icon-192.png', tag: 'sqs' });
  })());
});

self.addEventListener('notificationclick', e => {
  e.notification.close();
  e.waitUntil(self.clients.matchAll({ type: 'window' }).then(cs => cs[0] ? cs[0].focus() : self.clients.openWindow('./')));
});
