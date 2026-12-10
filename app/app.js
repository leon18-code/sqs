// Kommst du mit. Oberfläche. Daten liegen auf dem Handy (IndexedDB), Sync optional über einen eigenen Server.
(() => {
'use strict';
const { idb, addOp, syncGroup, b64u, rnd, newId } = SQ;
const $ = s => document.querySelector(s);
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const pad = n => String(n).padStart(2, '0');
const ymd = d => d.getFullYear() + '-' + pad(d.getMonth() + 1) + '-' + pad(d.getDate());
const parse = s => { const [y, m, d] = s.split('-').map(Number); return new Date(y, m - 1, d); };
const MON = ['Januar', 'Februar', 'März', 'April', 'Mai', 'Juni', 'Juli', 'August', 'September', 'Oktober', 'November', 'Dezember'];
const MS = MON.map(m => m.slice(0, 3));
const fmtTime = t => { const d = new Date(t), now = new Date(); const hm = pad(d.getHours()) + ':' + pad(d.getMinutes()); return d.toDateString() === now.toDateString() ? hm : pad(d.getDate()) + '.' + pad(d.getMonth() + 1) + '. ' + hm; };
const dayLabel = s => { const d = parse(s); return d.getDate() + '. ' + MON[d.getMonth()]; };
function today() { const d = new Date(); d.setHours(0, 0, 0, 0); return d; }
function nextSunday(from) { const d = new Date(from); d.setHours(0, 0, 0, 0); d.setDate(d.getDate() + (7 - d.getDay()) % 7); return d; }
function daysUntil(s) { return Math.round((parse(s) - today()) / 864e5); }
function countdown(s) { const n = daysUntil(s); return n === 0 ? 'Heute' : n === 1 ? 'Morgen' : n < 0 ? 'Vorbei' : 'In ' + n + ' Tagen'; }
function toast(t) { const el = $('#toast'); el.textContent = t; el.classList.add('on'); clearTimeout(toast.t); toast.t = setTimeout(() => el.classList.remove('on'), 2400); }

const S = { me: null, groups: [], g: null, st: null, secrets: {}, pending: new Set(), tab: 'start', sel: ymd(nextSunday(new Date())), month: null, form: null, kv: {} };
S.month = new Date(today().getFullYear(), today().getMonth(), 1);

// ---------- Laden ----------
async function load() {
  S.groups = await idb.all('groups');
  const last = await idb.get('kv', 'last');
  S.g = S.groups.find(g => g.gid === last) || S.groups[0] || null;
  S.secrets = {}; (await idb.all('secrets')).forEach(s => S.secrets[s.eid] = s);
  if (S.g) {
    S.st = await SQ.state(S.g.gid);
    S.pending = new Set((await idb.byGroup('outbox', S.g.gid)).map(o => o.id));
    S.kv.seenChat = (await idb.get('kv', 'seenChat_' + S.g.gid)) || 0;
    S.kv.seenNews = (await idb.get('kv', 'seenNews_' + S.g.gid)) || 0;
  }
}
async function refresh(soft) { await load(); render(soft); }
const nick = a => a === 'anon' ? 'Anonym' : (S.st?.members[a]?.nick || 'Jemand');
const mapUrl = m => { const t = String(m).trim(); return /^https?:[/][/]/i.test(t) ? t : 'https://www.google.com/maps/search/?api=1&query=' + encodeURIComponent(t); };
const events = () => Object.values(S.st?.events || {}).sort((a, b) => a.date < b.date ? -1 : a.date > b.date ? 1 : a.created - b.created);
const upcoming = () => events().filter(e => e.date >= ymd(today()));
const isMine = e => !!S.secrets[e.eid]?.own || (e.owner === S.me && e.owner !== 'anon');
const titleOf = e => e.secret ? (S.secrets[e.eid]?.title ? S.secrets[e.eid].title : 'Überraschung!') : e.title;

// ---------- Rendern ----------
// Merkt sich Eingaben, Fokus und Scrollposition, damit ein Hintergrund-Update nichts überschreibt.
function snapUi() {
  const m = $('#main'), box = $('#msgs'), a = document.activeElement, vals = {};
  m.querySelectorAll('input[id],textarea[id]').forEach(el => { if (!el.readOnly) vals[el.id] = el.type === 'checkbox' ? el.checked : el.value; });
  return { vals, act: a && m.contains(a) && a.id ? { id: a.id, s: a.selectionStart, e: a.selectionEnd } : null, y: window.scrollY, tab: S.tab, form: !!$('#qform'),
    msgs: box ? { top: box.scrollTop, bottom: box.scrollHeight - box.scrollTop - box.clientHeight < 60 } : null };
}
function restoreUi(u) {
  if (u.tab !== S.tab || u.form !== !!$('#qform')) return;
  for (const id in u.vals) { const el = document.getElementById(id); if (!el || el.readOnly) continue; if (el.type === 'checkbox') el.checked = u.vals[id]; else if (el.value !== u.vals[id]) el.value = u.vals[id]; }
  const box = $('#msgs'); if (box && u.msgs) box.scrollTop = u.msgs.bottom ? box.scrollHeight : u.msgs.top;
  window.scrollTo(0, u.y);
  if (u.act) { const el = document.getElementById(u.act.id); if (el) { el.focus({ preventScroll: true }); try { el.setSelectionRange(u.act.s, u.act.e); } catch (e) {} } }
}
function render(soft) {
  const ui = soft ? snapUi() : null;
  $('#gname').textContent = S.st?.name || 'Sonntag mit deinen Leuten';
  $('#tabs').hidden = !S.g;
  document.querySelectorAll('#tabs button').forEach(b => b.setAttribute('aria-selected', b.dataset.t === S.tab));
  if (!S.g) { $('#main').innerHTML = viewWelcome(); return; }
  badges();
  const m = $('#main');
  if (S.tab === 'start') m.innerHTML = viewStart();
  else if (S.tab === 'kal') m.innerHTML = viewCal();
  else if (S.tab === 'chat') { const draft = $('#msgIn')?.value || ''; m.innerHTML = viewChat(); $('#msgIn').value = draft; const box = $('#msgs'); box.scrollTop = box.scrollHeight; }
  else m.innerHTML = viewGroup();
  if (soft) restoreUi(ui); else { m.classList.remove('enter'); void m.offsetWidth; m.classList.add('enter'); }
}
function badges() {
  const st = S.st; if (!st) return;
  const c = st.msgs.filter(m => m.a !== S.me && m.ts > S.kv.seenChat).length;
  const n = st.news.filter(m => m.a !== S.me && m.ts > S.kv.seenNews).length;
  $('#bChat').hidden = !c || S.tab === 'chat'; $('#bChat').textContent = c;
  $('#bStart').hidden = !n || S.tab === 'start'; $('#bStart').textContent = n;
}
async function seen(which) {
  const k = which === 'chat' ? 'seenChat' : 'seenNews';
  const latest = Math.max(Date.now(), ...((which === 'chat' ? S.st?.msgs : S.st?.news) || []).map(x => x.ts));
  S.kv[k] = latest; await idb.put('kv', latest, k + '_' + S.g.gid); badges();
}

function sheet(dateStr) {
  const d = parse(dateStr);
  return `<div class="sheet"><div class="rings"><i></i><i></i><i></i></div><div class="wd">Sonntag</div><div class="big disp">${d.getDate()}</div><div class="mo">${MON[d.getMonth()]}</div></div>`;
}

function viewStart() {
  const up = upcoming(), next = up[0], st = S.st;
  let html = '';
  if (next && daysUntil(next.date) <= 2 && !st.rsvp[next.eid + '|' + S.me]) html += `<div class="banner">${countdown(next.date)} ist Sonntag. Sag kurz Bescheid, ob du dabei bist.</div>`;
  if (next) {
    html += `<div class="card hero-card"><div class="next">${sheet(next.date)}<div class="info"><span class="cd">${countdown(next.date)}</span><h2 class="disp">${esc(titleOf(next))}</h2>${next.secret ? '<div class="tag">Geheimer Sidequest</div>' : ''}<div class="by">${next.anon ? 'Anonym eingetragen' : 'von ' + esc(nick(next.owner))}</div></div></div>${questBody(next, true)}</div>`;
  } else {
    const ns = ymd(nextSunday(new Date()));
    html += `<div class="card hero-card"><div class="next">${sheet(ns)}<div class="info"><span class="cd">${countdown(ns)}</span><h2 class="disp">Noch nichts geplant</h2><p class="by">Such dir einen Sonntag aus und trag den ersten Sidequest ein.</p><button class="pri mt" data-plan="${ns}">Sidequest planen</button></div></div></div>`;
  }
  const later = up.slice(1, 5);
  if (later.length) html += `<section class="sec"><h3>Danach <small>${up.length - 1} geplant</small></h3>${later.map(e => `<button class="card row-btn" data-day="${e.date}"><span class="d">${parse(e.date).getDate()}<small>${MS[parse(e.date).getMonth()]}</small></span><span><b>${esc(titleOf(e))}</b><br><span class="by">${esc([e.cost, e.duration].filter(Boolean).join(' · ') || 'Details im Kalender')}</span></span></button>`).join('')}</section>`;
  const news = st.news.slice().sort((a, b) => b.ts - a.ts).slice(0, 5);
  html += `<section class="sec"><h3>Neuigkeiten</h3><div class="card">${news.length ? `<ul class="list">${news.map(n => `<li><span class="k${n.ts > S.kv.seenNews && n.a !== S.me ? ' new' : ''}">${n.kind === 'ann' ? 'Ansage' : n.kind === 'join' ? 'Neu dabei' : n.kind === 'reveal' ? 'Gelüftet' : 'Geplant'}</span><span class="tx">${newsText(n)}</span><span class="when">${fmtTime(n.ts)}</span></li>`).join('')}</ul>` : '<p class="by">Noch nichts passiert.</p>'}</div></section>`;
  return html;
}
function newsText(n) {
  if (n.kind === 'ann') return '<b>' + esc(nick(n.a)) + ':</b> ' + esc(n.text);
  if (n.kind === 'join') return esc(n.text);
  if (n.kind === 'reveal') return 'Überraschung am ' + esc(dayLabel(n.date)) + ': ' + esc(n.title);
  return esc(n.a === 'anon' ? 'Jemand' : nick(n.a)) + ' plant für den ' + esc(dayLabel(n.date)) + ' ' + (n.secret ? 'eine Überraschung' : '„' + esc(n.title) + '“');
}

function questBody(e, compact) {
  const st = S.st, rs = Object.values(st.rsvp).filter(r => r.eid === e.eid), yes = rs.filter(r => r.s === 'ja'), mine = st.rsvp[e.eid + '|' + S.me];
  const facts = [['Kosten', e.cost], ['Dauer', e.duration], ['Entfernung', e.distance], ['Treffen', e.time && e.time + ' Uhr']].filter(f => f[1]);
  const sec = S.secrets[e.eid];
  return `<div class="${compact ? '' : 'card q' + (e.secret ? ' secret' : '')}">
    ${compact ? '' : `${e.secret ? '<div class="tag">Geheimer Sidequest</div>' : ''}<h4>${esc(titleOf(e))}${e.secret && sec?.title ? ' <span class="by">(nur du siehst den Namen)</span>' : ''}</h4><div class="by">${e.anon ? 'Anonym eingetragen' : 'von ' + esc(nick(e.owner))}</div>`}
    ${facts.length ? `<div class="facts">${facts.map(f => `<div class="fact"><b>${f[0]}</b><span>${esc(f[1])}</span></div>`).join('')}</div>` : ''}
    ${e.meet ? `<p class="more"><b>Treffpunkt:</b> ${esc(e.meet)} <a href="${esc(mapUrl(e.meet))}" target="_blank" rel="noopener noreferrer">📍 Karte öffnen</a></p>` : ''}
    ${e.clothing ? `<p class="more"><b>Kleidung:</b> ${esc(e.clothing)}</p>` : ''}
    ${e.items ? `<p class="more"><b>Mitbringen:</b> ${esc(e.items)}</p>` : ''}
    ${!e.secret && e.notes ? `<p class="more">${esc(e.notes)}</p>` : ''}
    ${e.secret && sec?.notes ? `<p class="more"><b>Deine geheime Notiz:</b> ${esc(sec.notes)}</p>` : ''}
    <div class="acts"><button class="yes" data-rsvp="ja" data-e="${e.eid}" aria-pressed="${mine?.s === 'ja'}">Bin dabei</button><button class="no" data-rsvp="nein" data-e="${e.eid}" aria-pressed="${mine?.s === 'nein'}">Kann nicht</button>
    <span class="rs">${yes.length ? 'Dabei: ' + yes.map(r => esc(nick(r.a))).join(', ') : 'Noch keine Zusagen'}</span></div>
    <div class="acts"><button class="ghost" data-share="${e.eid}">Teilen</button>${isMine(e) ? `${e.secret ? `<button class="sky" data-reveal="${e.eid}">Überraschung lüften</button>` : ''}<button data-edit="${e.eid}">Bearbeiten</button><button class="ghost" data-del="${e.eid}">Löschen</button>` : ''}</div>
  </div>`;
}

function viewCal() {
  const y = S.month.getFullYear(), mo = S.month.getMonth(), t = ymd(today());
  const first = new Date(y, mo, 1), lead = (first.getDay() + 6) % 7, n = new Date(y, mo + 1, 0).getDate();
  const evDates = new Set(events().map(e => e.date));
  let cells = ['Mo', 'Di', 'Mi', 'Do', 'Fr', 'Sa', 'So'].map((h, i) => `<div class="h${i === 6 ? ' su' : ''}">${h}</div>`).join('');
  for (let i = 0; i < lead; i++) cells += '<div></div>';
  for (let d = 1; d <= n; d++) {
    const dt = new Date(y, mo, d), k = ymd(dt), su = dt.getDay() === 0;
    const cls = ['dd', su && 'su', k === S.sel && 'sel', k === t && 'today', k < t && 'past'].filter(Boolean).join(' ');
    cells += su ? `<button class="${cls}" data-day="${k}" aria-label="Sonntag, ${d}. ${MON[mo]}${evDates.has(k) ? ', etwas geplant' : ''}">${d}${evDates.has(k) ? '<span class="dot"></span>' : ''}</button>` : `<div class="${cls}">${d}</div>`;
  }
  const evs = events().filter(e => e.date === S.sel);
  return `<div class="card cal"><div class="hd"><button class="ghost" data-mon="-1" aria-label="Voriger Monat">‹</button><h3 class="disp">${MON[mo]} ${y}</h3><button class="ghost" data-mon="1" aria-label="Nächster Monat">›</button></div><div class="days">${cells}</div></div>
    <h3 class="disp dayh">Sonntag, ${dayLabel(S.sel)}</h3>
    ${S.form ? viewForm() : (S.sel >= t ? `<button class="pri wide mt" id="addQ">+ Sidequest eintragen</button>` : '')}
    ${evs.map(e => questBody(e, false)).join('')}
    ${!evs.length && !S.form ? '<p class="empty">Für diesen Sonntag ist noch nichts eingetragen.</p>' : ''}`;
}

function viewForm() {
  const f = S.form, v = k => esc(f[k] || '');
  return `<form class="card sheet-form" id="qform">
    <h3>${f.eid ? 'Sidequest bearbeiten' : 'Neuer Sidequest'}</h3>
    <label for="f_title">Was macht ihr?</label><input id="f_title" value="${v('title')}" placeholder="z. B. Bouldern und danach Döner" maxlength="80" required>
    <label class="chk"><input type="checkbox" id="f_secret" ${f.secret ? 'checked' : ''}> Geheim halten: die anderen sehen nur Datum, Kosten, Dauer und Randinfos</label>
    <label class="chk"><input type="checkbox" id="f_anon" ${f.anon ? 'checked' : ''}> Ohne meinen Namen eintragen</label>
    <div class="f2">
      <div><label for="f_cost">Kosten</label><input id="f_cost" value="${v('cost')}" placeholder="ca. 25 €" maxlength="30"></div>
      <div><label for="f_duration">Dauer</label><input id="f_duration" value="${v('duration')}" placeholder="3 Std." maxlength="30"></div>
      <div><label for="f_distance">Entfernung</label><input id="f_distance" value="${v('distance')}" placeholder="20 min / 15 km" maxlength="30"></div>
      <div><label for="f_time">Treffen um</label><input id="f_time" type="time" value="${v('time')}"></div>
    </div>
    <label for="f_meet">Treffpunkt</label><input id="f_meet" value="${v('meet')}" placeholder="Bahnhof, Gleis 3 oder Maps-Link" maxlength="100">
    <label for="f_clothing">Kleidung</label><input id="f_clothing" value="${v('clothing')}" placeholder="Sportsachen, wetterfest" maxlength="120">
    <label for="f_items">Mitbringen</label><input id="f_items" value="${v('items')}" placeholder="Handtuch, Wasser, Bargeld" maxlength="160">
    <label for="f_notes">Notizen <span class="by">(bei geheimen Sidequests nur für dich)</span></label><textarea id="f_notes" maxlength="1000">${v('notes')}</textarea>
    <div class="acts"><button class="pri" type="submit">Speichern</button><button type="button" id="cancelF">Abbrechen</button></div>
  </form>`;
}

function viewChat() {
  const list = S.st.msgs;
  return `<div class="chat"><div class="msgs" id="msgs">${list.length ? list.map(m => `<div class="m${m.a === S.me ? ' mine' : ''}${m.kind === 'ann' ? ' ann' : ''}${S.pending.has(m.id) ? ' pending' : ''}"><div class="who">${m.kind === 'ann' ? 'Ansage von ' : ''}${esc(nick(m.a))}</div><div class="t">${esc(m.text)}</div><div class="tm">${fmtTime(m.ts)}</div></div>`).join('') : `<p class="empty">Noch keine Nachrichten.${S.g.server ? ' Schreib die erste!' : ' Ohne Sync-Server bleiben Nachrichten nur auf diesem Handy.'}</p>`}</div>
  <form class="send" id="sendF"><textarea id="msgIn" placeholder="Nachricht …" aria-label="Nachricht" maxlength="4000"></textarea><button class="pri" type="submit">Senden</button></form>
  <label class="annt"><input type="checkbox" id="annChk"> Als Ankündigung senden (erscheint bei allen unter Neuigkeiten)</label></div>`;
}

function inviteLink() {
  const base = location.origin + location.pathname;
  return base + '#j=' + S.g.gid + '.' + S.g.key + '.' + b64u.enc(new TextEncoder().encode(S.g.server || ''));
}
function viewGroup() {
  const st = S.st, ids = Object.keys(st.members), g = S.g;
  const pushOk = 'Notification' in window && 'serviceWorker' in navigator && 'PushManager' in window;
  return `<section class="card"><h3>${esc(st.name)}</h3><p class="by">${ids.length} ${ids.length === 1 ? 'Person' : 'Leute'} dabei</p>
    <div class="mem">${ids.map(id => `<span>${esc(nick(id))}${id === S.me ? ' (du)' : ''}</span>`).join('')}</div></section>
  <section class="sec"><h3>App aufs Handy holen</h3><div class="card"><p class="note">Die App ist eine Web-App: nichts herunterladen oder aus dem App-Store installieren. Einfach die Adresse im Browser öffnen und zum Startbildschirm hinzufügen, dann läuft sie wie eine normale App.</p><p><b>iPhone (Safari):</b> Teilen-Symbol (Quadrat mit Pfeil) antippen, dann „Zum Home-Bildschirm“ und „Hinzufügen“. Nur Safari kann das.</p><p><b>Android (Chrome):</b> Menü mit den drei Punkten oben rechts öffnen, dann „App installieren“ oder „Zum Startbildschirm hinzufügen“.</p><p class="note">Tipp: Die Einladung schickst du mit dem Link oder dem QR-Code weiter. Wer sie öffnet, kann gleich beitreten.</p></div></section>
  <section class="sec"><h3>Leute einladen</h3><div class="card">
    ${g.server ? `<div class="link"><input id="inv" readonly value="${esc(inviteLink())}" aria-label="Einladungslink"><button class="pri" id="shareInv">Teilen</button><button id="qrInv">QR-Code</button></div><div id="qrBox" class="qrbox" hidden></div>
    <p class="note">Wer den Link öffnet, ist in der Gruppe. Der Link ist gleichzeitig der Schlüssel zur Gruppe: nur an Leute schicken, die rein sollen.</p>`
    : `<p>Damit andere mitplanen können, braucht die Gruppe einen Sync-Server. Bis dahin liegt alles nur auf diesem Handy. Einzelne Sidequests kannst du trotzdem über „Teilen“ per WhatsApp oder Signal verschicken.</p>`}
  </div></section>
  <section class="sec"><h3>Sync-Server <small>${g.server ? 'verbunden' : 'nicht verbunden'}</small></h3><form class="card" id="srvF">
    <label for="srvIn">Adresse</label><input id="srvIn" type="url" inputmode="url" placeholder="https://sync.deine-domain.de" value="${esc(g.server || '')}">
    <div class="acts"><button type="submit">${g.server ? 'Server ändern' : 'Verbinden'}</button></div>
    <p class="note">Der Server speichert nur verschlüsselte Daten. Namen, Nachrichten und Pläne kann er nicht lesen.</p></form></section>
  <section class="sec"><h3>Mitteilungen</h3><div class="card">
    ${pushOk ? `<button class="sky" id="pushBtn">${Notification.permission === 'granted' ? 'Mitteilungen sind an' : 'Mitteilungen aktivieren'}</button>` : '<p class="by">Dieses Gerät kann keine Mitteilungen. Auf dem iPhone geht das erst, wenn die App über „Teilen → Zum Home-Bildschirm“ installiert ist.</p>'}
    <p class="note">Du bekommst Bescheid bei neuen Nachrichten, Ansagen und neuen Sidequests, und am Samstagabend eine Erinnerung. Ohne Sync-Server gibt es nur Erinnerungen beim Öffnen der App.</p></div></section>
  <section class="sec"><h3>Ich</h3><form class="card" id="nickF"><label for="nickIn">Spitzname</label><input id="nickIn" value="${esc(st.members[S.me]?.nick || '')}" maxlength="30"><div class="acts"><button type="submit">Speichern</button></div></form></section>
  <section class="sec"><h3>Gruppen</h3><div class="card">
    ${S.groups.length > 1 ? S.groups.map(x => `<button class="row-btn" data-go="${esc(x.gid)}">${esc(x.name || 'Gruppe')}${x.gid === g.gid ? ' (offen)' : ''}</button>`).join('') : ''}
    <form id="newG"><label for="newGName">Neue Gruppe</label><input id="newGName" placeholder="Name der Gruppe" maxlength="40" required><div class="acts"><button type="submit">Gründen</button></div></form>
    <form id="joinPaste"><label for="joinIn">Einladungslink einfügen</label><input id="joinIn" placeholder="https://…#j=…" autocomplete="off"><div class="acts"><button type="submit">Beitreten</button></div></form>
    <div class="acts"><button class="ghost" id="leaveG">Gruppe auf diesem Handy löschen</button></div></div></section>`;
}

function viewWelcome() {
  return `<div class="center"><h1 class="disp hero">Kommst du mit?</h1><p>Plant entspannte Sonntage mit euren Leuten: Kalender, Sidequests mit allen Infos, Überraschungen und Chat. Alles bleibt verschlüsselt und auf euren Handys.</p>
  <form class="card mt" id="newG"><h3>Neue Gruppe gründen</h3><label for="newGName">Name der Gruppe</label><input id="newGName" placeholder="Die Sonntagsjungs" maxlength="40" required>
  <label for="nickStart">Dein Spitzname</label><input id="nickStart" maxlength="30" required><div class="acts"><button class="pri" type="submit">Los geht's</button></div></form>
  <form class="card mt" id="joinPaste"><h3>Eingeladen worden?</h3><p class="by">Öffne den Link oder füge ihn hier ein. Auf dem iPhone: erst die App zum Home-Bildschirm hinzufügen, dann den Link hier einfügen.</p>
  <label for="joinIn">Einladungslink</label><input id="joinIn" placeholder="https://…#j=…" autocomplete="off"><label for="joinNick">Dein Spitzname</label><input id="joinNick" maxlength="30"><div class="acts"><button type="submit">Beitreten</button></div></form></div>`;
}

// ---------- Aktionen ----------
async function op(o) { await addOp(S.g, o); await refresh(true); sync(); }
async function ensureMe() { let me = await idb.get('kv', 'me'); if (!me) { me = newId(); await idb.put('kv', me, 'me'); } S.me = me; }

async function createGroup(name, nickName) {
  const gid = b64u.enc(rnd(16)), key = b64u.enc(rnd(32));
  const server = (await idb.get('kv', 'defaultServer')) || '';
  const g = { gid, key, server, name, lastSeq: 0, pendingCreate: !!server };
  await idb.put('groups', g); await idb.put('kv', gid, 'last'); S.g = g;
  await addOp(g, { t: 'group', name }); await addOp(g, { t: 'member', nick: nickName });
  S.tab = 'gruppe'; await refresh(); sync();
}
function parseInvite(str) {
  const m = /#j=([A-Za-z0-9_-]{16,64})\.([A-Za-z0-9_-]{43})\.?([A-Za-z0-9_-]*)/.exec(str || '');
  if (!m) return null;
  let server = ''; try { server = new TextDecoder().decode(b64u.dec(m[3] || '')); } catch (e) {}
  return { gid: m[1], key: m[2], server };
}
async function joinGroup(inv, nickName) {
  let g = await idb.get('groups', inv.gid);
  if (!g) { g = { gid: inv.gid, key: inv.key, server: inv.server, name: '', lastSeq: 0 }; await idb.put('groups', g); }
  await idb.put('kv', inv.gid, 'last');
  S.g = g; await addOp(g, { t: 'member', nick: nickName || 'Neu' });
  S.tab = 'start'; await refresh(); await sync(); toast('Willkommen in der Gruppe!');
}

async function saveForm() {
  const val = k => $('#f_' + k).value.trim(), f = S.form;
  const title = val('title'); if (!title) return toast('Bitte sag, was ihr macht.');
  const secret = $('#f_secret').checked, anon = $('#f_anon').checked, eid = f.eid || newId();
  await idb.put('secrets', { eid, gid: S.g.gid, own: true, title, notes: secret ? val('notes') : '' });
  const o = { t: 'event', eid, date: f.date || S.sel, secret, anon, cost: val('cost'), duration: val('duration'), distance: val('distance'), time: val('time'), meet: val('meet'), clothing: val('clothing'), items: val('items'), title: secret ? '' : title, notes: secret ? '' : val('notes') };
  if (anon) o.a = 'anon';
  S.form = null; await op(o); toast('Gespeichert');
}

function shareText(e) {
  const lines = ['Kommst du mit – ' + dayLabel(e.date), titleOf(e) + (e.secret ? '' : ''),
    e.time && 'Treffen: ' + e.time + ' Uhr' + (e.meet ? ', ' + e.meet : ''), e.cost && 'Kosten: ' + e.cost, e.duration && 'Dauer: ' + e.duration,
    e.distance && 'Entfernung: ' + e.distance, e.clothing && 'Kleidung: ' + e.clothing, e.items && 'Mitbringen: ' + e.items];
  if (e.secret) lines[1] = 'Überraschung!';
  return lines.filter(Boolean).join('\n');
}
async function shareOrCopy(text, title) {
  try { if (navigator.share) { await navigator.share({ title, text }); return; } } catch (e) { if (e.name === 'AbortError') return; }
  try { await navigator.clipboard.writeText(text); toast('Kopiert'); } catch (e) { toast('Kopieren ging nicht'); }
}

document.addEventListener('click', async ev => {
  const b = ev.target.closest('button'); if (!b) return;
  const d = b.dataset;
  if (d.t) { if (S.g && S.st && S.tab !== d.t) { if (S.tab === 'chat') seen('chat'); if (S.tab === 'start') seen('news'); } S.tab = d.t; S.form = null; render(); window.scrollTo(0, 0); if (d.t === 'chat') seen('chat'); if (d.t === 'start') seen('news'); return; }
  if (d.mon) { S.month = new Date(S.month.getFullYear(), S.month.getMonth() + Number(d.mon), 1); render(); return; }
  if (d.day || d.plan) { S.sel = d.day || d.plan; const x = parse(S.sel); S.month = new Date(x.getFullYear(), x.getMonth(), 1); S.form = d.plan ? {} : null; S.tab = 'kal'; render(); if (d.plan) $('#f_title').focus(); return; }
  if (b.id === 'addQ') { S.form = {}; render(); $('#f_title').focus(); return; }
  if (b.id === 'cancelF') { S.form = null; render(); return; }
  if (d.edit) { const e = S.st.events[d.edit], s = S.secrets[d.edit] || {}; S.form = { ...e, title: s.title || e.title, notes: e.secret ? s.notes : e.notes }; S.sel = e.date; S.tab = 'kal'; render(); return; }
  if (d.del) { if (d.sure !== '1') { d.sure = '1'; b.textContent = 'Wirklich löschen?'; return; } await idb.del('secrets', d.del); await op({ t: 'event-del', eid: d.del }); toast('Gelöscht'); return; }
  if (d.reveal) { const s = S.secrets[d.reveal]; if (!s) return; if (d.sure !== '1') { d.sure = '1'; b.textContent = 'Jetzt für alle lüften?'; return; } await op({ t: 'reveal', eid: d.reveal, title: s.title, notes: s.notes || '' }); return; }
  if (d.rsvp) { await op({ t: 'rsvp', eid: d.e, s: d.rsvp }); return; }
  if (d.share) { const e = S.st.events[d.share]; shareOrCopy(shareText(e), 'Kommst du mit'); return; }
  if (d.go) { await idb.put('kv', d.go, 'last'); S.tab = 'start'; await refresh(); sync(); return; }
  if (b.id === 'qrInv') { const box = document.getElementById('qrBox'); if (!box.hidden) { box.hidden = true; box.innerHTML = ''; b.textContent = 'QR-Code'; return; } try { box.innerHTML = window.qrSvg(inviteLink()) + '<p class="note">Die andere Person scannt den Code mit der Kamera. Er enthält den Gruppenschlüssel: nur auf deinem Bildschirm zeigen, nicht fotografieren lassen.</p>'; box.hidden = false; b.textContent = 'QR-Code verbergen'; } catch (e) { toast('Link zu lang für einen QR-Code'); } return; }
  if (b.id === 'shareInv') { shareOrCopy('Kommst du mit? Unsere Gruppe „' + S.st.name + '“: ' + inviteLink(), 'Einladung'); return; }
  if (b.id === 'pushBtn') { enablePush(); return; }
  if (b.id === 'leaveG') { if (d.sure !== '1') { d.sure = '1'; b.textContent = 'Wirklich alles dieser Gruppe von diesem Handy löschen?'; return; } await SQ.idb.clearGroup(S.g.gid); await idb.del('kv', 'last'); S.tab = 'start'; await refresh(); return; }
});

document.addEventListener('submit', async ev => {
  ev.preventDefault(); const f = ev.target;
  try {
    if (f.id === 'qform') return await saveForm();
    if (f.id === 'sendF') { const v = $('#msgIn').value.trim(); if (!v) return; const ann = $('#annChk').checked; $('#msgIn').value = ''; await op({ t: 'msg', kind: ann ? 'ann' : 'chat', text: v }); seen('chat'); return; }
    if (f.id === 'nickF') { const n = $('#nickIn').value.trim(); if (n) { await op({ t: 'member', nick: n }); toast('Gespeichert'); } return; }
    if (f.id === 'newG') { const name = $('#newGName').value.trim(), n = ($('#nickStart')?.value || S.st?.members[S.me]?.nick || '').trim() || 'Ich'; if (name) await createGroup(name, n); return; }
    if (f.id === 'joinPaste') { const inv = parseInvite($('#joinIn').value); if (!inv) return toast('Das ist kein gültiger Einladungslink.'); await joinGroup(inv, ($('#joinNick')?.value || S.st?.members[S.me]?.nick || '').trim()); return; }
    if (f.id === 'srvF') { const url = $('#srvIn').value; toast('Verbinde …'); await SQ.connectServer(S.g.gid, url); await idb.put('kv', url.trim().replace(/\/+$/, ''), 'defaultServer'); await refresh(); toast('Verbunden. Jetzt kannst du Leute einladen.'); return; }
  } catch (e) { toast(e.message && !/^HTTP/.test(e.message) ? e.message : 'Das ging gerade nicht. Später nochmal versuchen.'); }
});
document.addEventListener('keydown', ev => { if (ev.target.id === 'msgIn' && ev.key === 'Enter' && !ev.shiftKey && window.matchMedia('(pointer:fine)').matches) { ev.preventDefault(); $('#sendF').requestSubmit(); } });

// ---------- Sync, Live-Verbindung, Mitteilungen ----------
let syncBusy = false;
async function sync() {
  if (!S.g?.server || syncBusy) { setNet(); return; }
  syncBusy = true;
  try { const before = S.pending.size, fresh = await syncGroup(S.g.gid); await load(); if (fresh.length || before !== S.pending.size) render(true); setNet(true); if ((!streamCtl || streamCtl.gid !== S.g.gid) && !document.hidden) stream(); }
  catch (e) { setNet(false); }
  finally { syncBusy = false; }
}
function setNet(ok) {
  const el = $('#net'); if (!S.g?.server) { el.className = 'net off'; el.title = 'Nur auf diesem Handy (kein Sync-Server)'; return; }
  const on = ok !== false && navigator.onLine; el.className = 'net' + (on ? '' : ' off'); el.title = on ? 'Verbunden' : 'Offline – wird nachgeholt';
}
let streamCtl = null;
async function stream() {
  if (streamCtl) streamCtl.abort(); streamCtl = null;
  const g = S.g; if (!g?.server || document.hidden) return;
  const ctl = new AbortController(); ctl.gid = g.gid; streamCtl = ctl;
  try {
    const { auth } = await SQ.keys(g.key);
    const r = await fetch(g.server + '/api/groups/' + g.gid + '/stream', { headers: { Authorization: 'Bearer ' + auth }, signal: ctl.signal, cache: 'no-store' });
    const rd = r.body.getReader(), dec = new TextDecoder(); let buf = '';
    for (;;) { const { value, done } = await rd.read(); if (done) break; buf += dec.decode(value, { stream: true }); if (buf.includes('\n\n')) { const parts = buf.split('\n\n'); buf = parts.pop(); if (parts.some(p => p.startsWith('data:'))) sync(); } }
  } catch (e) {}
  if (streamCtl === ctl && !ctl.signal.aborted) setTimeout(stream, 5000);
}
async function enablePush() {
  try {
    const perm = await Notification.requestPermission();
    if (perm !== 'granted') return toast('Mitteilungen wurden nicht erlaubt.');
    const reg = await navigator.serviceWorker.ready;
    const servers = [...new Set(S.groups.map(g => g.server).filter(Boolean))];
    if (servers.length) {
      const { key } = await (await fetch(servers[0] + '/api/vapid')).json();
      const sub = await reg.pushManager.getSubscription() || await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: b64u.dec(key) });
      await idb.put('kv', sub.endpoint, 'pushEndpoint');
      for (const g of S.groups.filter(x => x.server)) await SQ.api(g, '/push', { method: 'POST', body: JSON.stringify({ endpoint: sub.endpoint }) });
    }
    toast('Mitteilungen sind an'); render();
  } catch (e) { toast('Mitteilungen gingen nicht: ' + (e.message || e)); }
}
// Erinnerung beim Öffnen: einmal pro Sidequest, wenn er morgen oder heute ist.
async function remind() {
  const next = upcoming()[0]; if (!next || daysUntil(next.date) > 1) return;
  const key = 'reminded_' + next.eid + '_' + daysUntil(next.date); if (await idb.get('kv', key)) return;
  await idb.put('kv', 1, key);
  if ('Notification' in window && Notification.permission === 'granted') { const reg = await navigator.serviceWorker?.ready; reg?.showNotification('Kommst du mit: ' + countdown(next.date) + ' ist Sonntag', { body: titleOf(next) + (next.clothing ? ' · Kleidung: ' + next.clothing : ''), icon: 'icons/icon-192.png', tag: 'remind' }); }
}

window.addEventListener('online', () => { sync(); stream(); });
window.addEventListener('offline', () => setNet(false));
document.addEventListener('visibilitychange', () => { if (!document.hidden) { refresh(true).then(() => { sync(); stream(); }); } else if (streamCtl) { streamCtl.abort(); streamCtl = null; } });
navigator.serviceWorker?.addEventListener('message', ev => { if (ev.data === 'synced') refresh(true); });
setInterval(() => { if (!document.hidden) sync(); }, 60000);

// ---------- Start ----------
(async () => {
  if ('serviceWorker' in navigator) {
    const hadCtl = !!navigator.serviceWorker.controller;
    navigator.serviceWorker.addEventListener('controllerchange', () => {
      if (!hadCtl || document.getElementById('upd')) return;
      const u = document.createElement('button'); u.id = 'upd'; u.className = 'upd'; u.textContent = 'Neue Version bereit – tippen zum Neuladen';
      u.addEventListener('click', () => location.reload()); document.body.appendChild(u);
    });
    navigator.serviceWorker.register('sw.js').then(r => { document.addEventListener('visibilitychange', () => { if (!document.hidden) r.update().catch(() => {}); }); }).catch(() => {});
  }
  if (navigator.storage?.persist) navigator.storage.persist().catch(() => {});
  await ensureMe();
  // Ist die App selbst auf einem Sync-Server installiert? Dann ist das der Standard-Server.
  if (!(await idb.get('kv', 'defaultServer'))) { try { const r = await fetch('api/ping', { cache: 'no-store' }); if (r.ok && (await r.json()).sqs === 1) await idb.put('kv', new URL('.', location.href).href.replace(/\/+$/, ''), 'defaultServer'); } catch (e) {} }
  const inv = parseInvite(location.hash);
  if (inv) history.replaceState(null, '', location.pathname); // Schlüssel sofort aus der Adresszeile entfernen
  await load();
  if (inv && !S.groups.find(g => g.gid === inv.gid)) {
    S.g = null; render();
    $('#joinIn').value = '#j=' + inv.gid + '.' + inv.key + '.' + b64u.enc(new TextEncoder().encode(inv.server));
    $('#joinNick').focus(); toast('Du wurdest eingeladen. Spitzname eingeben und beitreten.');
  } else render();
  setNet(); sync(); stream(); remind();
})().catch(e => { $('#main').innerHTML = '<p class="empty">Die App kann auf diesem Gerät keine Daten speichern (privater Modus oder blockierter Speicher). Bitte im normalen Browser öffnen.</p>'; });
})();
