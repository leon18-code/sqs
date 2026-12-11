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
const WDN = ['Sonntag', 'Montag', 'Dienstag', 'Mittwoch', 'Donnerstag', 'Freitag', 'Samstag'];
const wdName = s => WDN[parse(s).getDay()];
const fmtTime = t => { const d = new Date(t), now = new Date(); const hm = pad(d.getHours()) + ':' + pad(d.getMinutes()); return d.toDateString() === now.toDateString() ? hm : pad(d.getDate()) + '.' + pad(d.getMonth() + 1) + '. ' + hm; };
const dayLabel = s => { const d = parse(s); return d.getDate() + '. ' + MON[d.getMonth()]; };
function today() { const d = new Date(); d.setHours(0, 0, 0, 0); return d; }
function nextSunday(from) { const d = new Date(from); d.setHours(0, 0, 0, 0); d.setDate(d.getDate() + (7 - d.getDay()) % 7); return d; }
function daysUntil(s) { return Math.round((parse(s) - today()) / 864e5); }
function countdown(s) { const n = daysUntil(s); return n === 0 ? 'Heute' : n === 1 ? 'Morgen' : n < 0 ? 'Vorbei' : 'In ' + n + ' Tagen'; }
function toast(t) { const el = $('#toast'); el.textContent = t; el.classList.add('on'); clearTimeout(toast.t); toast.t = setTimeout(() => el.classList.remove('on'), 2400); }

const VER = '2026-12-23';
// Server des Betreibers: neue Gruppen verbinden sich damit automatisch. Wer will, kann in der Gruppe einen anderen Server eintragen.
const DEFAULT_SERVER = 'https://sqs-675yfjs.duckdns.org';
const NEWS = [{ v: '2026-12-23', items: [
  'Im Kalender siehst du jetzt, wer abwesend ist: kleine farbige Punkte unter dem Tag, eine Farbe pro Person, dazu eine Übersicht unter dem Kalender.'] }, { v: '2026-12-22', items: [
  'Kalender: Wische nach links oder rechts, um den Monat zu wechseln. Außerdem sind die Häkchen im Formular wieder gut sichtbar.'] }, { v: '2026-12-21', items: [
  'Das Sidequest-Formular zeigt wieder alle Felder auf einen Blick: Kosten, Dauer, Entfernung, Treffzeit und Treffpunkt.',
  'Bei „Termin finden“ kannst du jetzt auch Treffpunkt und Kosten angeben.'] }, { v: '2026-12-20', items: [
  'Abwesend und Terminfindung: Die Datumsfelder zeigen jetzt das gewählte Datum gut lesbar an, und bei Abwesenheiten steht „von … bis …“ mit der Anzahl der Tage.'] }, { v: '2026-12-19', items: [
  'Soundboard im Chat: Spiel Sounds ab, die alle mit offener App hören können.',
  'Und ein paar Kleinigkeiten zum Entdecken … 🎉'] }, { v: '2026-12-18', items: [
  'Ideen-Topf: Sammelt Ideen, stimmt mit 👍 ab und lasst euch mit „Überrasch uns“ eine vorschlagen.',
  'Abwesend: Trag ein, wann du nicht da bist. Die anderen sehen es bei der Terminfindung.'] }, { v: '2026-12-17', items: [
  'Neue Gruppen zeigen auf der Startseite drei einfache Schritte: Freunde einladen, erste Sidequest eintragen, Mitteilungen einschalten.'] }, { v: '2026-12-16', items: [
  'Chat: Halte eine Nachricht gedrückt, dann kannst du darauf antworten. Eigene Nachrichten kannst du für alle löschen.'] }, { v: '2026-12-15', items: [
  'Im Chat erscheinen die Reaktionen (👍 ❤️ 😂) erst, wenn du eine Nachricht länger gedrückt hältst.'] }, { v: '2026-12-14', items: [
  'Einfacher: Im Kalender gibt es nur noch einen Knopf „+ Neu“, über den du alles Neue anlegst.'] }, { v: '2026-12-13', items: [
  'Termin finden: Schlag mehrere Tage vor, alle tippen „Passt“ oder „Passt nicht“, und der Ersteller legt den besten Tag fest.'] }, { v: '2026-12-12', items: [
  'Jeden Tag wählbar: Im Kalender kannst du jetzt jeden Tag antippen, nicht nur Sonntage. Sonntage bleiben rot markiert und sind der Standard.',
  'Im Kalender steht bei jedem Tag mit Termin gleich, was geplant ist.'] }, { v: '2026-12-11', items: [
  'Gruppe verwalten: Der Gründer kann Leute entfernen, jeder kann selbst austreten.'] }, { v: '2026-12-10', items: [
  'Abstimmungen im Kalender: Frage stellen, alle stimmen ab.',
  'Mitfahren: eintragen, wer fährt (mit freien Plätzen) und wer eine Mitfahrt sucht.',
  'Kosten teilen: Ausgaben eintragen, die App rechnet aus, wer wem wie viel gibt.',
  '„In Kalender“: den Termin im Handy-Kalender speichern.',
  'Sicherung: verschlüsselte Datei fürs neue Handy (im Reiter „Gruppe“).',
  'Reaktionen im Chat: 👍 ❤️ 😂',
  'Rückblick auf der Startseite.',
  '„Verbindung prüfen“ beim Sync-Server zeigt, was klemmt.',
  'Neue Gruppen verbinden sich automatisch mit dem Sync-Server, du musst nichts eintragen.',
  'Datenschutz-Hinweis im Reiter „Gruppe“.',
  'Neue Gruppen auf dem Server brauchen einen Einrichtungscode vom Betreiber. Mitmachen per Einladung geht ohne.',
  'Behoben: Eingaben gehen bei Hintergrund-Updates nicht mehr verloren. Dazu sanfte Animationen.'] }];
const S = { needCode: false, me: null, groups: [], g: null, st: null, secrets: {}, pending: new Set(), tab: 'start', sel: ymd(nextSunday(new Date())), month: null, form: null, pollForm: false, menu: false, rxOpen: null, reply: null, rand: null, sbOpen: false, sndListen: undefined, kv: {} };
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
    S.kv.hideGuide = !!(await idb.get('kv', 'hideGuide_' + S.g.gid));
    if (S.sndListen === undefined) S.sndListen = !!(await idb.get('kv', 'sndListen'));
    S.kv.seenNews = (await idb.get('kv', 'seenNews_' + S.g.gid)) || 0;
  }
}
async function refresh(soft) { await load(); liveCheck(); render(soft); }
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
  m.querySelectorAll('input[id],textarea[id],select[id]').forEach(el => { if (!el.readOnly) vals[el.id] = el.type === 'checkbox' ? el.checked : el.value; });
  return { vals, act: a && m.contains(a) && a.id ? { id: a.id, s: a.selectionStart, e: a.selectionEnd } : null, y: window.scrollY, tab: S.tab, form: !!$('#qform,#pollF'),
    msgs: box ? { top: box.scrollTop, bottom: box.scrollHeight - box.scrollTop - box.clientHeight < 60 } : null };
}
function restoreUi(u) {
  if (u.tab !== S.tab || u.form !== !!$('#qform,#pollF')) return;
  for (const id in u.vals) { const el = document.getElementById(id); if (!el || el.readOnly) continue; if (el.type === 'file') continue; if (el.type === 'checkbox') el.checked = u.vals[id]; else if (el.value !== u.vals[id]) el.value = u.vals[id]; }
  const box = $('#msgs'); if (box && u.msgs) box.scrollTop = u.msgs.bottom ? box.scrollHeight : u.msgs.top;
  window.scrollTo(0, u.y);
  if (u.act) { const el = document.getElementById(u.act.id); if (el) { el.focus({ preventScroll: true }); try { el.setSelectionRange(u.act.s, u.act.e); } catch (e) {} } }
}
function render(soft) { setTimeout(syncDp, 0);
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
  return `<div class="sheet"><div class="rings"><i></i><i></i><i></i></div><div class="wd">${wdName(dateStr)}</div><div class="big disp">${d.getDate()}</div><div class="mo">${MON[d.getMonth()]}</div></div>`;
}

// ---------- Soundboard und Easter Eggs ----------
function ac() { if (!S.ctx) { const C = window.AudioContext || window.webkitAudioContext; if (!C) return null; S.ctx = new C(); } if (S.ctx.state === 'suspended') S.ctx.resume(); return S.ctx; }
function tone(c, f, t, d, type, g, to) { const o = c.createOscillator(), v = c.createGain(); o.type = type; o.frequency.setValueAtTime(f, t); if (to) o.frequency.exponentialRampToValueAtTime(to, t + d); v.gain.setValueAtTime(0.0001, t); v.gain.exponentialRampToValueAtTime(g, t + 0.02); v.gain.exponentialRampToValueAtTime(0.0001, t + d); o.connect(v); v.connect(c.destination); o.start(t); o.stop(t + d + 0.05); }
function noise(c, t, d, g, hp) { const n = Math.floor(c.sampleRate * d), b = c.createBuffer(1, n, c.sampleRate), a = b.getChannelData(0); for (let i = 0; i < n; i++) a[i] = Math.random() * 2 - 1; const s = c.createBufferSource(); s.buffer = b; const f = c.createBiquadFilter(); f.type = 'highpass'; f.frequency.value = hp || 500; const v = c.createGain(); v.gain.setValueAtTime(g, t); v.gain.exponentialRampToValueAtTime(0.0001, t + d); s.connect(f); f.connect(v); v.connect(c.destination); s.start(t); }
const SOUNDS = {
  horn: ['📯', 'Hupe', c => { const t = c.currentTime; [440, 554, 659].forEach(f => tone(c, f, t, 0.9, 'sawtooth', 0.12, f * 0.93)); }],
  sad: ['🎺', 'Posaune', c => { const t = c.currentTime; [[233, 0], [220, 0.4], [208, 0.8]].forEach(([f, o]) => tone(c, f, t + o, 0.38, 'sawtooth', 0.2)); tone(c, 196, t + 1.2, 1, 'sawtooth', 0.2, 150); }],
  drum: ['🥁', 'Trommel', c => { const t = c.currentTime; for (let i = 0; i < 14; i++) noise(c, t + i * 0.07, 0.06, 0.5, 200); tone(c, 120, t + 1, 0.4, 'sine', 0.6, 50); noise(c, t + 1, 0.8, 0.4, 3000); }],
  badum: ['😏', 'Ba-dum-tss', c => { const t = c.currentTime; tone(c, 150, t, 0.2, 'sine', 0.7, 60); tone(c, 150, t + 0.25, 0.2, 'sine', 0.7, 60); noise(c, t + 0.55, 0.9, 0.5, 5000); }],
  boing: ['🌀', 'Boing', c => { const t = c.currentTime, o = c.createOscillator(), v = c.createGain(), l = c.createOscillator(), lg = c.createGain(); o.type = 'sine'; o.frequency.setValueAtTime(200, t); o.frequency.exponentialRampToValueAtTime(700, t + 0.15); o.frequency.exponentialRampToValueAtTime(150, t + 0.7); l.frequency.value = 22; lg.gain.value = 60; l.connect(lg); lg.connect(o.frequency); v.gain.setValueAtTime(0.5, t); v.gain.exponentialRampToValueAtTime(0.001, t + 0.75); o.connect(v); v.connect(c.destination); o.start(t); l.start(t); o.stop(t + 0.8); l.stop(t + 0.8); }],
  laser: ['✨', 'Laser', c => { const t = c.currentTime; tone(c, 1500, t, 0.3, 'square', 0.15, 120); tone(c, 1200, t + 0.35, 0.3, 'square', 0.15, 100); }],
  applaus: ['👏', 'Applaus', c => { const t = c.currentTime; for (let i = 0; i < 40; i++) noise(c, t + Math.random() * 1.8, 0.05 + Math.random() * 0.05, 0.35, 1500); }],
  bell: ['🔔', 'Glocke', c => { const t = c.currentTime; tone(c, 1318, t, 1.2, 'sine', 0.3); tone(c, 1760, t, 0.9, 'sine', 0.2); tone(c, 2637, t, 0.6, 'sine', 0.1); }]
};
function playSnd(k) { const c = ac(); if (c && SOUNDS[k]) SOUNDS[k][2](c); }
function fx(kind) {
  if (matchMedia('(prefers-reduced-motion:reduce)').matches) return;
  const cv = document.createElement('canvas'); cv.width = innerWidth; cv.height = innerHeight; cv.className = 'fxc'; cv.setAttribute('aria-hidden', 'true'); document.body.appendChild(cv);
  const x = cv.getContext('2d'), em = ['🎉', '🚀', '🔥', '⭐', '🎈'];
  const ps = Array.from({ length: kind === 'confetti' ? 120 : 40 }, () => ({ x: Math.random() * cv.width, y: -20 - Math.random() * cv.height * 0.5, vy: 2 + Math.random() * 4, vx: Math.random() * 2 - 1, r: Math.random() * 6.28, c: 'hsl(' + Math.floor(Math.random() * 360) + ' 90% 55%)', e: em[Math.floor(Math.random() * em.length)] }));
  const t0 = performance.now();
  (function f(t) { x.clearRect(0, 0, cv.width, cv.height); ps.forEach(p => { p.x += p.vx; p.y += p.vy; p.r += 0.1; if (kind === 'confetti') { x.save(); x.translate(p.x, p.y); x.rotate(p.r); x.fillStyle = p.c; x.fillRect(-4, -2, 8, 4); x.restore(); } else { x.font = '26px serif'; x.fillText(p.e, p.x, p.y); } }); if (t - t0 < 2800) requestAnimationFrame(f); else cv.remove(); })(t0);
}
const RAIN = /sidequest!|auf geht[’'`]?s/i;
function liveCheck() {
  const st = S.st; if (!st || !S.g) return;
  if (S.liveGid !== S.g.gid) { S.liveGid = S.g.gid; S.sndSeen = new Set(st.snds.map(x => x.id)); S.msgSeen = new Set(st.msgs.map(x => x.id)); return; }
  let n = 0;
  for (const x of st.snds) { if (S.sndSeen.has(x.id)) continue; S.sndSeen.add(x.id); if (x.a !== S.me && S.sndListen && S.ctx && Date.now() - x.ts < 20000 && n++ < 3) playSnd(x.k); }
  for (const m of st.msgs) { if (S.msgSeen.has(m.id)) continue; S.msgSeen.add(m.id); if (!m.del && RAIN.test(m.text) && Date.now() - m.ts < 20000) fx('rain'); }
}
function soundPanel() {
  return `<div class="sboard card"><div class="sgrid">${Object.entries(SOUNDS).map(([k, v]) => `<button class="sbtn" data-snd="${k}"><span>${v[0]}</span>${v[1]}</button>`).join('')}</div>
  <button class="${S.sndListen ? 'sky' : ''}" id="sndListenBtn" aria-pressed="${!!S.sndListen}">${S.sndListen ? 'Sounds der anderen: an' : 'Sounds der anderen hören'}</button>
  <p class="note">Gespielte Sounds hören alle in der Gruppe, deren App gerade offen ist und die „Sounds der anderen“ eingeschaltet haben. Bitte nicht im Dauerfeuer.</p></div>`;
}
function ideasHtml() {
  const st = S.st, cnt = i => Object.keys(st.ivotes).filter(k => k.startsWith(i.iid + '|')).length;
  const list = Object.values(st.ideas).sort((a, b) => cnt(b) - cnt(a) || a.ts - b.ts);
  const r = S.rand && st.ideas[S.rand];
  return `<section class="sec"><h3>Ideen-Topf <small>${list.length}</small></h3><div class="card">
    ${r ? `<div class="randbox"><b>Wie wäre es mit „${esc(r.text)}“?</b><div class="acts"><button class="pri sm" data-iplan="${r.iid}">Als Termin eintragen</button><button class="sm" id="randIdea">Nochmal</button></div></div>` : ''}
    ${list.length ? `<ul class="list">${list.map(i => `<li><span class="tx">${esc(i.text)} <span class="by">von ${esc(nick(i.a))}</span></span><span class="acts"><button class="sm" data-ivote="${i.iid}" aria-pressed="${!!st.ivotes[i.iid + '|' + S.me]}">👍 ${cnt(i)}</button><button class="ghost sm" data-iplan="${i.iid}">Planen</button>${i.a === S.me || st.owner === S.me ? `<button class="ghost sm" data-idel="${i.iid}" aria-label="Idee löschen">✕</button>` : ''}</span></li>`).join('')}</ul>` : '<p class="note">Sammelt hier Ideen, auf die ihr mal Lust habt.</p>'}
    <form id="ideaF" class="exp"><input id="ideaIn" placeholder="Neue Idee, z. B. Minigolf" maxlength="80" aria-label="Neue Idee"><button type="submit">Eintragen</button></form>
    ${list.length > 1 ? '<button class="ghost sm" id="randIdea">🎲 Überrasch uns</button>' : ''}</div></section>`;
}
function awayHtml() {
  const st = S.st, t = ymd(today()), list = Object.values(st.away).filter(x => x.to >= t).sort((a, b) => a.from.localeCompare(b.from));
  const f = d => dayLabel(d);
  return `<section class="sec"><h3>Abwesend</h3><div class="card">
    ${list.length ? `<ul class="list">${list.map(x => { const n = Math.round((parse(x.to) - parse(x.from)) / 864e5) + 1; return `<li class="awrow"><div><b>${esc(nick(x.a))}</b><br><span class="by">${esc(x.from === x.to ? dshort(x.from) : dshort(x.from) + ' bis ' + dshort(x.to))} · ${n} ${n === 1 ? 'Tag' : 'Tage'}${x.note ? ' · ' + esc(x.note) : ''}</span></div>${x.a === S.me ? `<button class="ghost sm" data-adel="${x.aid}" aria-label="Eintrag löschen">Löschen</button>` : ''}</li>`; }).join('')}</ul>` : '<p class="note">Niemand hat sich abgemeldet. Bist du im Urlaub? Trag es ein, dann sehen es die anderen bei der Terminfindung.</p>'}
    <form id="awayF"><div class="f2"><div><label>Von</label>${dpick('aw_f', 'Abwesend von', t)}</div><div><label>Bis</label>${dpick('aw_t', 'Abwesend bis', t)}</div></div><p class="note" id="awPrev">Wähle Anfang und Ende deiner Abwesenheit.</p><input id="aw_n" maxlength="60" placeholder="Grund (freiwillig)" aria-label="Grund"><div class="acts"><button type="submit">Abwesenheit eintragen</button></div></form></div></section>`;
}
const dpick = (id, aria, min) => `<label class="dpick"><span class="dv" aria-hidden="true">Datum wählen</span><input id="${id}" type="date" min="${min}" aria-label="${aria}"></label>`;
const dshort = v => wdName(v).slice(0, 2) + ', ' + parse(v).getDate() + '. ' + MON[parse(v).getMonth()].slice(0, 3) + (parse(v).getFullYear() !== today().getFullYear() ? ' ' + parse(v).getFullYear() : '');
function syncDp() {
  document.querySelectorAll('.dpick').forEach(l => { const i = l.querySelector('input'), sp = l.querySelector('.dv'); sp.textContent = i.value ? dshort(i.value) : 'Datum wählen'; l.classList.toggle('set', !!i.value); });
  const pv = $('#awPrev'); if (pv) { const a = $('#aw_f').value, z = $('#aw_t').value; if (a && z) { const n = Math.round((parse(z) - parse(a)) / 864e5) + 1; pv.textContent = n < 1 ? 'Das Ende liegt vor dem Anfang. Bitte prüfen.' : 'Du bist abwesend von ' + dshort(a) + ' bis ' + dshort(z) + ' (' + n + (n === 1 ? ' Tag' : ' Tage') + ').'; } else pv.textContent = 'Wähle Anfang und Ende deiner Abwesenheit.'; }
}
document.addEventListener('input', ev => { if (ev.target.type === 'date') syncDp(); });
document.addEventListener('change', ev => { if (ev.target.type === 'date') syncDp(); });
const AWC = a => 'm' + ([...String(a)].reduce((h, c) => (h * 31 + c.charCodeAt(0)) >>> 0, 7) % 6);
function awayIds(d) { return [...new Set(Object.values(S.st.away).filter(x => x.from <= d && d <= x.to).map(x => x.a))]; }
function awayOn(d) { return Object.values(S.st.away).filter(x => x.from <= d && d <= x.to).map(x => esc(nick(x.a))); }
function startGuide() {
  if (S.kv.hideGuide) return '';
  const st = S.st, pushOk = 'Notification' in window && 'serviceWorker' in navigator && 'PushManager' in window;
  const ns = ymd(nextSunday(new Date()));
  const steps = [
    [Object.keys(st.members).length > 1, 'Freunde einladen', S.g.server ? '<button class="pri sm" id="shareInv">Link teilen</button>' : '<span class="by">Dafür brauchst du einen Sync-Server (Gruppe → Sync-Server).</span>'],
    [!!Object.keys(st.events).length, 'Erste Sidequest eintragen', `<button class="sm" data-plan="${ns}">Eintragen</button>`],
    [!pushOk || Notification.permission === 'granted', 'Mitteilungen einschalten', '<button class="sm" id="pushBtn">Einschalten</button>']
  ];
  if (steps.every(x => x[0])) return '';
  return `<section class="card guide"><h3>So legst du los</h3><ol class="list">${steps.map(x => `<li class="${x[0] ? 'done' : ''}"><span>${x[0] ? '✓ ' : ''}${x[1]}</span>${x[0] ? '' : x[2]}</li>`).join('')}</ol><button class="ghost sm" id="hideGuide">Ausblenden</button></section>`;
}
function viewStart() {
  const up = upcoming(), next = up[0], st = S.st;
  let html = '';
  if (S.needCode) html += `<div class="banner">Dein Sync-Server braucht einen Einrichtungscode, damit die Gruppe dort angelegt wird. Trage ihn unter Gruppe → Sync-Server ein.</div>`;
  if (next && daysUntil(next.date) <= 2 && !st.rsvp[next.eid + '|' + S.me]) html += `<div class="banner">${countdown(next.date)} ist ${wdName(next.date)}. Sag kurz Bescheid, ob du dabei bist.</div>`;
  if (next) {
    html += `<div class="card hero-card"><div class="next">${sheet(next.date)}<div class="info"><span class="cd">${countdown(next.date)}</span><h2 class="disp">${esc(titleOf(next))}</h2>${next.secret ? '<div class="tag">Geheime Sidequest</div>' : ''}<div class="by">${next.anon ? 'Anonym eingetragen' : 'von ' + esc(nick(next.owner))}</div></div></div>${questBody(next, true)}</div>`;
  } else {
    const ns = ymd(nextSunday(new Date()));
    html += `<div class="card hero-card"><div class="next">${sheet(ns)}<div class="info"><span class="cd">${countdown(ns)}</span><h2 class="disp">Noch nichts geplant</h2><p class="by">Such dir einen Tag aus (am liebsten einen Sonntag) und trag die erste Sidequest ein.</p><button class="pri mt" data-plan="${ns}">Sidequest planen</button></div></div></div>`;
  }
  html += startGuide() + ideasHtml() + awayHtml();
  const later = up.slice(1, 5);
  if (later.length) html += `<section class="sec"><h3>Danach <small>${up.length - 1} geplant</small></h3>${later.map(e => `<button class="card row-btn" data-day="${e.date}"><span class="d">${parse(e.date).getDate()}<small>${MS[parse(e.date).getMonth()]}</small></span><span><b>${esc(titleOf(e))}</b><br><span class="by">${esc([e.cost, e.duration].filter(Boolean).join(' · ') || 'Details im Kalender')}</span></span></button>`).join('')}</section>`;
  const news = st.news.slice().sort((a, b) => b.ts - a.ts).slice(0, 5);
  html += `<section class="sec"><h3>Neuigkeiten</h3><div class="card">${news.length ? `<ul class="list">${news.map(n => `<li><span class="k${n.ts > S.kv.seenNews && n.a !== S.me ? ' new' : ''}">${n.kind === 'ann' ? 'Ansage' : n.kind === 'join' ? 'Neu dabei' : n.kind === 'reveal' ? 'Gelüftet' : 'Geplant'}</span><span class="tx">${newsText(n)}</span><span class="when">${fmtTime(n.ts)}</span></li>`).join('')}</ul>` : '<p class="by">Noch nichts passiert.</p>'}</div></section>`;
  const today0 = ymd(today()), past = events().filter(e => e.date < today0);
  if (past.length) {
    const yes = {}; Object.values(st.rsvp).forEach(r => { if (r.s === 'ja' && past.some(e => e.eid === r.eid)) yes[r.a] = (yes[r.a] || 0) + 1; });
    const top = Object.entries(yes).sort((a, b) => b[1] - a[1])[0];
    html += `<section class="sec"><h3>Rückblick</h3><div class="card"><p><b>${past.length}</b> ${past.length === 1 ? 'Sidequest liegt' : 'Sidequests liegen'} hinter euch.</p>${top ? `<p class="by">Meiste Zusagen: ${esc(nick(top[0]))} (${top[1]}×)</p>` : ''}<ul class="list">${past.slice(-3).reverse().map(e => `<li><span class="tx"><b>${esc(titleOf(e))}</b></span><span class="when">${esc(dayLabel(e.date))}</span></li>`).join('')}</ul></div></section>`;
  }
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
    ${compact ? '' : `${e.secret ? '<div class="tag">Geheime Sidequest</div>' : ''}<h4>${esc(titleOf(e))}${e.secret && sec?.title ? ' <span class="by">(nur du siehst den Namen)</span>' : ''}</h4><div class="by">${e.anon ? 'Anonym eingetragen' : 'von ' + esc(nick(e.owner))}</div>`}
    ${facts.length ? `<div class="facts">${facts.map(f => `<div class="fact"><b>${f[0]}</b><span>${esc(f[1])}</span></div>`).join('')}</div>` : ''}
    ${e.meet ? `<p class="more"><b>Treffpunkt:</b> ${esc(e.meet)} <a href="${esc(mapUrl(e.meet))}" target="_blank" rel="noopener noreferrer">📍 Karte öffnen</a></p>` : ''}
    ${e.clothing ? `<p class="more"><b>Kleidung:</b> ${esc(e.clothing)}</p>` : ''}
    ${e.items ? `<p class="more"><b>Mitbringen:</b> ${esc(e.items)}</p>` : ''}
    ${!e.secret && e.notes ? `<p class="more">${esc(e.notes)}</p>` : ''}
    ${e.secret && sec?.notes ? `<p class="more"><b>Deine geheime Notiz:</b> ${esc(sec.notes)}</p>` : ''}
    <div class="acts"><button class="yes" data-rsvp="ja" data-e="${e.eid}" aria-pressed="${mine?.s === 'ja'}">Bin dabei</button><button class="no" data-rsvp="nein" data-e="${e.eid}" aria-pressed="${mine?.s === 'nein'}">Kann nicht</button>
    <span class="rs">${yes.length ? 'Dabei: ' + yes.map(r => esc(nick(r.a))).join(', ') : 'Noch keine Zusagen'}</span></div>
    <div class="acts"><button class="ghost" data-share="${e.eid}">Teilen</button><button class="ghost" data-ics="${e.eid}">In Kalender</button>${isMine(e) ? `${e.secret ? `<button class="sky" data-reveal="${e.eid}">Überraschung lüften</button>` : ''}<button data-edit="${e.eid}">Bearbeiten</button><button class="ghost" data-del="${e.eid}">Löschen</button>` : ''}</div>
    ${compact ? '' : ridesHtml(e) + expHtml(e)}
  </div>`;
}

function viewCal() {
  const y = S.month.getFullYear(), mo = S.month.getMonth(), t = ymd(today());
  const first = new Date(y, mo, 1), lead = (first.getDay() + 6) % 7, n = new Date(y, mo + 1, 0).getDate();
  const evDates = new Set(events().map(e => e.date)), evBy = {};
  events().forEach(e => (evBy[e.date] = evBy[e.date] || []).push(e));
  let cells = ['Mo', 'Di', 'Mi', 'Do', 'Fr', 'Sa', 'So'].map((h, i) => `<div class="h${i === 6 ? ' su' : ''}">${h}</div>`).join('');
  for (let i = 0; i < lead; i++) cells += '<div></div>';
  for (let d = 1; d <= n; d++) {
    const dt = new Date(y, mo, d), k = ymd(dt), su = dt.getDay() === 0;
    const ab = awayIds(k);
    const cls = ['dd', su && 'su', k === S.sel && 'sel', k === t && 'today', k < t && 'past', evBy[k] && 'ev', ab.length && 'hasab'].filter(Boolean).join(' ');
    cells += `<button class="${cls}" data-day="${k}" aria-label="${WDN[dt.getDay()]}, ${d}. ${MON[mo]}${evDates.has(k) ? ', etwas geplant' : ''}${ab.length ? ', abwesend: ' + ab.map(a => nick(a)).join(', ') : ''}">${d}${ab.length ? `<span class="ab">${ab.slice(0, 4).map(a => `<i class="${AWC(a)}"></i>`).join('')}</span>` : ''}${evBy[k] ? `<span class="et">${esc(titleOf(evBy[k][0]))}${evBy[k].length > 1 ? ' +' + (evBy[k].length - 1) : ''}</span>` : ''}</button>`;
  }
  const mFrom = ymd(first), mTo = ymd(new Date(y, mo, n));
  const awM = [...new Set(Object.values(S.st.away).filter(x => x.from <= mTo && x.to >= mFrom).map(x => x.a))];
  const awLegend = awM.length ? `<div class="awleg"><span>Abwesend:</span>${awM.map(a => `<span class="awc"><i class="${AWC(a)}"></i>${esc(nick(a))}</span>`).join('')}</div>` : '';
  const selAb = awayIds(S.sel);
  const evs = events().filter(e => e.date === S.sel);
  return `<div class="card cal"><div class="hd"><button class="ghost" data-mon="-1" aria-label="Voriger Monat">‹</button><h3 class="disp">${MON[mo]} ${y}</h3><button class="ghost" data-mon="1" aria-label="Nächster Monat">›</button></div><div class="days">${cells}</div>${awLegend}</div>
    <h3 class="disp dayh">${wdName(S.sel)}, ${dayLabel(S.sel)}</h3>
    ${selAb.length ? `<p class="awline">Abwesend: ${selAb.map(a => `<span class="awc"><i class="${AWC(a)}"></i>${esc(nick(a))}</span>`).join(' ')}</p>` : ''}
    ${S.form ? viewForm() : S.pollForm ? viewPollForm() : (S.sel >= t ? `<div class="acts mt">${S.menu ? `<button class="pri" id="addQ">Sidequest eintragen</button><button id="addDPoll">Termin finden</button><button id="addPoll">Abstimmung</button><button class="ghost" id="addNew">Schließen</button>` : `<button class="pri big" id="addNew">+ Neu</button>`}</div>` : '')}
    ${dpollsHtml()}${pollsHtml()}
    ${evs.map(e => questBody(e, false)).join('')}
    ${!evs.length && !S.form && !S.pollForm && !pollsHtml() ? '<p class="empty">Für diesen Tag ist noch nichts eingetragen. Sonntage sind rot markiert, aber du kannst jeden Tag wählen.</p>' : ''}`;
}

function viewForm() {
  const f = S.form, v = k => esc(f[k] || '');
  return `<form class="card sheet-form" id="qform">
    <h3>${f.eid ? 'Sidequest bearbeiten' : 'Neue Sidequest'}</h3>
    <label for="f_title">Was macht ihr?</label><input id="f_title" value="${v('title')}" placeholder="z. B. Bouldern und danach Döner" maxlength="80" required>
    <label class="chk"><input type="checkbox" id="f_secret" ${f.secret ? 'checked' : ''}> Geheim halten: Die anderen sehen nur Datum, Kosten, Dauer und Randinfos</label>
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
  return `<div class="chat"><div class="msgs" id="msgs">${list.length ? list.map(m => { if (m.del) return `<div class="m del${m.a === S.me ? ' mine' : ''}"><div class="t">Nachricht gelöscht</div></div>`; const q = m.re && list.find(x => x.id === m.re); return `<div data-mid="${m.id}" class="m${m.a === S.me ? ' mine' : ''}${m.kind === 'ann' ? ' ann' : ''}${S.pending.has(m.id) ? ' pending' : ''}"><div class="who">${m.kind === 'ann' ? 'Ansage von ' : ''}${esc(nick(m.a))}</div>${m.re ? `<div class="quote">${q && !q.del ? `<b>${esc(nick(q.a))}</b> ${esc(q.text.slice(0, 80))}` : 'Nachricht gelöscht'}</div>` : ''}<div class="t">${esc(m.text)}</div><div class="tm">${fmtTime(m.ts)}</div><div class="rx">${S.rxOpen === m.id ? `<button class="rxb" data-reply="${m.id}">Antworten</button>${m.a === S.me ? `<button class="rxb" data-mdel="${m.id}">Löschen</button>` : ''}` : ''}${['👍', '❤️', '😂'].map(em => { const rx = S.st.react[m.id] || {}, c = Object.values(rx).filter(x => x === em).length; if (!c && S.rxOpen !== m.id) return ''; return `<button class="rxb${rx[S.me] === em ? ' on' : ''}" data-react="${em}" data-m="${m.id}" aria-pressed="${rx[S.me] === em}">${em}${c ? ' <span>' + c + '</span>' : ''}</button>`; }).join('')}</div></div>`; }).join('') : `<p class="empty">Noch keine Nachrichten.${S.g.server ? ' Schreib die erste!' : ' Ohne Sync-Server bleiben Nachrichten nur auf diesem Handy.'}</p>`}</div>
  <div class="sbar"><button class="ghost sm" id="sbToggle">🔊 Soundboard</button></div>${S.sbOpen ? soundPanel() : ''}
  ${S.reply ? (() => { const q = list.find(x => x.id === S.reply); return q && !q.del ? `<div class="replybar"><span><b>Antwort an ${esc(nick(q.a))}:</b> ${esc(q.text.slice(0, 60))}</span><button type="button" class="ghost" id="noReply" aria-label="Antwort abbrechen">✕</button></div>` : ''; })() : ''}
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
    <div class="mem">${ids.map(id => `<span>${esc(nick(id))}${id === S.me ? ' (du)' : id === st.owner ? ' (Gründer)' : ''}${S.me === st.owner && id !== S.me ? ` <button class="x" data-kick="${esc(id)}" aria-label="${esc(nick(id))} entfernen">Entfernen</button>` : ''}</span>`).join('')}</div>
    ${st.gone[S.me] ? '<p class="note"><b>Du bist nicht mehr in dieser Gruppe.</b> Deine Einträge werden nicht mehr angezeigt.</p>' : ''}
    <p class="note">${S.me === st.owner ? 'Du bist der Gründer und kannst Leute entfernen. Wichtig: Wer den Einladungslink kennt, kennt auch den Gruppenschlüssel und kann weiter mitlesen. Entfernen blendet die Person nur in der Gruppe aus. Wenn der Link in falsche Hände geraten ist, lege besser eine neue Gruppe an.' : ''}</p>
    ${S.me !== st.owner && !st.gone[S.me] ? '<div class="acts"><button class="ghost" id="leaveMem">Aus der Gruppe austreten</button></div>' : ''}</section>
  <section class="sec"><h3>App aufs Handy holen</h3><div class="card"><p class="note">Die App ist eine Web-App: nichts herunterladen oder aus dem App-Store installieren. Einfach die Adresse im Browser öffnen und zum Startbildschirm hinzufügen, dann läuft sie wie eine normale App.</p><p><b>iPhone (Safari):</b> Teilen-Symbol (Quadrat mit Pfeil) antippen, dann „Zum Home-Bildschirm“ und „Hinzufügen“. Nur Safari kann das.</p><p><b>Android (Chrome):</b> Menü mit den drei Punkten oben rechts öffnen, dann „App installieren“ oder „Zum Startbildschirm hinzufügen“.</p><p class="note">Tipp: Die Einladung schickst du mit dem Link oder dem QR-Code weiter. Wer sie öffnet, kann gleich beitreten.</p></div></section>
  <section class="sec"><h3>Leute einladen</h3><div class="card">
    ${g.server ? `<div class="link"><input id="inv" readonly value="${esc(inviteLink())}" aria-label="Einladungslink"><button class="pri" id="shareInv">Teilen</button><button id="qrInv">QR-Code</button></div><div id="qrBox" class="qrbox" hidden></div>
    <p class="note">Wer den Link öffnet, ist in der Gruppe. Der Link ist gleichzeitig der Schlüssel zur Gruppe: nur an Leute schicken, die rein sollen.</p>`
    : `<p>Damit andere mitplanen können, braucht die Gruppe einen Sync-Server. Bis dahin liegt alles nur auf diesem Handy. Einzelne Sidequests kannst du trotzdem über „Teilen“ per WhatsApp oder Signal verschicken.</p>`}
  </div></section>
  <section class="sec"><h3>Sync-Server <small>${g.server ? 'verbunden' : 'nicht verbunden'}</small></h3><form class="card" id="srvF">
    <label for="srvIn">Adresse</label><input id="srvIn" type="url" inputmode="url" placeholder="https://sync.deine-domain.de" value="${esc(g.server || DEFAULT_SERVER)}">
    <label for="codeIn">Einrichtungscode <span class="by">(nur zum Gründen neuer Gruppen nötig, du bekommst ihn vom Betreiber)</span></label><input id="codeIn" autocomplete="off" autocapitalize="characters" placeholder="XXXX-XXXX-XXXX" maxlength="20">${S.needCode ? '<p class="note"><b>Dieser Server braucht einen Einrichtungscode, damit deine Gruppe dort angelegt wird.</b> Trage ihn oben ein und tippe auf Verbinden.</p>' : ''}<div class="acts"><button type="submit">${g.server ? 'Server ändern' : 'Verbinden'}</button>${g.server ? '<button type="button" id="chkSrv">Verbindung prüfen</button>' : ''}</div><p class="note pre" id="chkOut"></p>
    <p class="note">Der Server speichert nur verschlüsselte Daten. Namen, Nachrichten und Pläne kann er nicht lesen.</p></form></section>
  <section class="sec"><h3>Mitteilungen</h3><div class="card">
    ${pushOk ? `<button class="sky" id="pushBtn">${Notification.permission === 'granted' ? 'Mitteilungen sind an' : 'Mitteilungen aktivieren'}</button>` : '<p class="by">Dieses Gerät kann keine Mitteilungen. Auf dem iPhone geht das erst, wenn die App über „Teilen → Zum Home-Bildschirm“ installiert ist.</p>'}
    <p class="note">Du bekommst Bescheid bei neuen Nachrichten, Ansagen und neuen Sidequests, und am Samstagabend eine Erinnerung. Ohne Sync-Server gibt es nur Erinnerungen beim Öffnen der App.</p></div></section>
  <section class="sec"><h3>Sicherung</h3><div class="card"><p class="note">Alles liegt nur auf diesem Handy. Mit einer Sicherung holst du es auf einem neuen Handy zurück. Die Datei ist mit deinem Passwort verschlüsselt. Ohne das Passwort ist sie wertlos und lässt sich nicht retten.</p>
    <label for="bkPw">Passwort (mindestens 8 Zeichen)</label><input id="bkPw" type="password" autocomplete="new-password">
    <div class="acts"><button class="pri" id="bkMake">Sicherung speichern</button></div>
    <label for="bkFile" class="mt">Sicherung wiederherstellen</label><input id="bkFile" type="file" accept=".kdm">
    <div class="acts"><button id="bkRestore">Wiederherstellen</button></div><p class="note pre" id="bkMsg"></p></div></section>
  <section class="sec"><h3>Datenschutz</h3><div class="card"><p class="note">Alles, was du einträgst, wird auf deinem Handy verschlüsselt, bevor es den Sync-Server erreicht. Der Server und sein Betreiber können Namen, Nachrichten und Pläne nicht lesen.</p><p class="note">Der Server sieht technisch, dass eine Gruppe (zufällige Kennung) zu einer bestimmten Zeit Daten abgleicht und wie groß die Pakete sind. Für eine anonyme Nutzungszählung wird zusätzlich die grobe Region deines Geräts (die Zeitzone, z. B. Europe/Berlin) gezählt. IP-Adressen, Namen, Cookies und Werbe-Kennungen werden nicht gespeichert. Mit „Gruppe auf diesem Handy löschen“ entfernst du deine lokalen Daten.</p></div></section>
  <section class="sec"><h3>Ich</h3><form class="card" id="nickF"><label for="nickIn">Spitzname</label><input id="nickIn" value="${esc(st.members[S.me]?.nick || '')}" maxlength="30"><div class="acts"><button type="submit">Speichern</button></div></form></section>
  <section class="sec"><h3>Gruppen</h3><div class="card">
    ${S.groups.length > 1 ? S.groups.map(x => `<button class="row-btn" data-go="${esc(x.gid)}">${esc(x.name || 'Gruppe')}${x.gid === g.gid ? ' (offen)' : ''}</button>`).join('') : ''}
    <form id="newG"><label for="newGName">Neue Gruppe</label><input id="newGName" placeholder="Name der Gruppe" maxlength="40" required><div class="acts"><button type="submit">Gründen</button></div></form>
    <form id="joinPaste"><label for="joinIn">Einladungslink einfügen</label><input id="joinIn" placeholder="https://…#j=…" autocomplete="off"><div class="acts"><button type="submit">Beitreten</button></div></form>
    <div class="acts"><button id="wnBtn">Was ist neu?</button><button class="ghost" id="leaveG">Gruppe auf diesem Handy löschen</button></div></div></section>`;
}

function viewWelcome() {
  return `<div class="center"><h1 class="disp hero">Kommst du mit?</h1><p>Plant entspannte Sonntage mit euren Leuten: Kalender, Sidequests mit allen Infos, Überraschungen und Chat. Alles bleibt verschlüsselt und auf euren Handys.</p>
  <form class="card mt" id="newG"><h3>Neue Gruppe gründen</h3><label for="newGName">Name der Gruppe</label><input id="newGName" placeholder="Die Sonntagsjungs" maxlength="40" required>
  <label for="nickStart">Dein Spitzname</label><input id="nickStart" maxlength="30" required><div class="acts"><button class="pri" type="submit">Los geht's</button></div></form>
  <form class="card mt" id="joinPaste"><h3>Eingeladen worden?</h3><p class="by">Öffne den Link oder füge ihn hier ein. Auf dem iPhone: erst die App zum Home-Bildschirm hinzufügen, dann den Link hier einfügen.</p>
  <label for="joinIn">Einladungslink</label><input id="joinIn" placeholder="https://…#j=…" autocomplete="off"><label for="joinNick">Dein Spitzname</label><input id="joinNick" maxlength="30"><div class="acts"><button type="submit">Beitreten</button></div></form></div>`;
}

// ---------- Abstimmung, Mitfahren, Kosten ----------
const money = c => (c / 100).toFixed(2).replace('.', ',') + ' €';
function viewDatePollForm() {
  const t = ymd(today());
  return `<form class="card sheet-form" id="pollF"><h3>Termin finden</h3>
  <label for="p_q">Was wollt ihr machen?</label><input id="p_q" maxlength="100" placeholder="z. B. Brunch" required>
  <label for="p_meet">Treffpunkt <span class="by">(freiwillig)</span></label><input id="p_meet" maxlength="100" placeholder="Bahnhof, Gleis 3 oder Maps-Link">
  <label for="p_cost">Kosten <span class="by">(freiwillig)</span></label><input id="p_cost" maxlength="30" placeholder="ca. 25 €">
  <label>Mögliche Tage (mindestens 2, höchstens 5)</label>
  ${[0, 1, 2, 3, 4].map(i => dpick('dd_' + i, 'Tag ' + (i + 1), t)).join('')}
  <div class="acts"><button class="pri" type="submit">Starten</button><button type="button" id="cancelP">Abbrechen</button></div></form>`;
}
function dpollsHtml() {
  const st = S.st, ps = Object.values(st.dpolls).sort((a, b) => a.ts - b.ts);
  return ps.map(p => {
    const vs = Object.values(st.dvotes).filter(v => v.pid === p.pid), yes = d => vs.filter(v => v.d === d && v.s === 'ja'), no = d => vs.filter(v => v.d === d && v.s === 'nein');
    const top = Math.max(0, ...p.dates.map(d => yes(d).length));
    return `<div class="card poll"><h4>${esc(p.q)}</h4><div class="by">Terminfindung von ${esc(nick(p.owner))}. Tippe bei jedem Tag, ob es passt.</div>${p.meet || p.cost ? `<p class="more">${p.meet ? '<b>Treffpunkt:</b> ' + esc(p.meet) : ''}${p.meet && p.cost ? ' · ' : ''}${p.cost ? '<b>Kosten:</b> ' + esc(p.cost) : ''}</p>` : ''}
    ${p.dates.map(d => { const y = yes(d), n = no(d), mine = st.dvotes[p.pid + '|' + d + '|' + S.me]?.s; return `<div class="opt dp${top && y.length === top ? ' lead' : ''}"><span class="ot">${esc(wdName(d))}, ${esc(dayLabel(d))}</span><span class="oc">${y.length} ja</span>${y.length ? `<span class="ov">${y.map(v => esc(nick(v.a))).join(', ')}</span>` : ''}${n.length ? `<span class="ov">Nein: ${n.map(v => esc(nick(v.a))).join(', ')}</span>` : ''}${awayOn(d).length ? `<span class="ov">Abwesend: ${awayOn(d).join(', ')}</span>` : ''}
      <span class="acts"><button class="sm" data-dvote="ja" data-dp="${p.pid}" data-dd="${d}" aria-pressed="${mine === 'ja'}">Passt</button><button class="sm" data-dvote="nein" data-dp="${p.pid}" data-dd="${d}" aria-pressed="${mine === 'nein'}">Passt nicht</button>${p.owner === S.me ? `<button class="sm ghost" data-dfix="${d}" data-dp="${p.pid}">Festlegen</button>` : ''}</span></div>`; }).join('')}
    ${p.owner === S.me ? `<div class="acts"><button class="ghost" data-ddel="${p.pid}">Terminfindung löschen</button></div>` : ''}</div>`;
  }).join('');
}
function viewPollForm() {
  if (S.pollForm === 'date') return viewDatePollForm();
  return `<form class="card sheet-form" id="pollF"><h3>Abstimmung für den ${esc(dayLabel(S.sel))}</h3>
  <label for="p_q">Frage</label><input id="p_q" maxlength="100" placeholder="Was machen wir?" required>
  <label for="p_opts">Antworten (eine pro Zeile, 2 bis 6)</label><textarea id="p_opts" maxlength="400" placeholder="Bouldern&#10;Minigolf&#10;Kino"></textarea>
  <div class="acts"><button class="pri" type="submit">Starten</button><button type="button" id="cancelP">Abbrechen</button></div></form>`;
}
function pollsHtml() {
  const st = S.st, ps = Object.values(st.polls).filter(p => p.date === S.sel).sort((a, b) => a.ts - b.ts);
  return ps.map(p => {
    const votes = Object.values(st.votes).filter(v => v.pid === p.pid), cnt = p.opts.map((_, i) => votes.filter(v => v.i === i).length);
    const tot = votes.length, top = Math.max(...cnt), mine = st.votes[p.pid + '|' + S.me]?.i;
    return `<div class="card poll"><h4>${esc(p.q)}</h4><div class="by">Abstimmung von ${esc(nick(p.owner))} · ${tot} ${tot === 1 ? 'Stimme' : 'Stimmen'}</div>
    ${p.opts.map((o, i) => `<button class="opt${mine === i ? ' on' : ''}${tot && cnt[i] === top ? ' lead' : ''}" data-vote="${i}" data-p="${p.pid}" aria-pressed="${mine === i}"><span class="ot">${esc(o)}</span><span class="oc">${cnt[i]}</span><progress max="${tot || 1}" value="${cnt[i]}" aria-hidden="true"></progress>${cnt[i] ? `<span class="ov">${votes.filter(v => v.i === i).map(v => esc(nick(v.a))).join(', ')}</span>` : ''}</button>`).join('')}
    ${p.owner === S.me ? `<div class="acts"><button class="ghost" data-pdel="${p.pid}">Abstimmung löschen</button></div>` : ''}</div>`;
  }).join('');
}
function ridesHtml(e) {
  const rs = Object.values(S.st.rides).filter(r => r.eid === e.eid), offers = rs.filter(r => r.kind === 'offer'), needs = rs.filter(r => r.kind === 'need'), mine = S.st.rides[e.eid + '|' + S.me];
  const lines = [offers.length && '<b>Fahren:</b> ' + offers.map(r => esc(nick(r.a)) + ' (' + r.seats + (r.seats === 1 ? ' Platz' : ' Plätze') + ')').join(', '), needs.length && '<b>Suchen eine Mitfahrt:</b> ' + needs.map(r => esc(nick(r.a))).join(', ')].filter(Boolean);
  return `<div class="sub"><h5>Mitfahren</h5>${lines.length ? `<p class="more">${lines.join('<br>')}</p>` : '<p class="note">Noch niemand eingetragen.</p>'}
  <div class="acts"><label class="sr" for="seat_${e.eid}">Freie Plätze</label><select id="seat_${e.eid}">${[1, 2, 3, 4, 5, 6, 7].map(n => `<option value="${n}"${mine?.seats === n ? ' selected' : ''}>${n} ${n === 1 ? 'Platz' : 'Plätze'}</option>`).join('')}</select><button data-ride="offer" data-e="${e.eid}" aria-pressed="${mine?.kind === 'offer'}">Ich fahre</button><button data-ride="need" data-e="${e.eid}" aria-pressed="${mine?.kind === 'need'}">Suche Mitfahrt</button>${mine ? `<button class="ghost" data-ride="none" data-e="${e.eid}">Zurücknehmen</button>` : ''}</div></div>`;
}
function expHtml(e) {
  const xs = S.st.exps.filter(x => x.eid === e.eid), yes = Object.values(S.st.rsvp).filter(r => r.eid === e.eid && r.s === 'ja').map(r => r.a);
  const people = [...new Set([...yes, ...xs.map(x => x.a)])], total = xs.reduce((n, x) => n + x.cents, 0);
  let settle = '';
  if (xs.length && people.length > 1) {
    const share = total / people.length, bal = people.map(a => ({ a, b: Math.round(xs.filter(x => x.a === a).reduce((n, x) => n + x.cents, 0) - share) }));
    const debt = bal.filter(x => x.b < 0).map(x => ({ ...x })).sort((p, q) => p.b - q.b), cred = bal.filter(x => x.b > 0).map(x => ({ ...x })).sort((p, q) => q.b - p.b), pay = [];
    let i = 0, j = 0;
    while (i < debt.length && j < cred.length) { const m = Math.min(-debt[i].b, cred[j].b); pay.push(`${esc(nick(debt[i].a))} gibt ${esc(nick(cred[j].a))} ${money(m)}`); debt[i].b += m; cred[j].b -= m; if (debt[i].b === 0) i++; if (cred[j].b === 0) j++; }
    settle = pay.length ? `<p class="more"><b>Ausgleich:</b> ${pay.join(' · ')}</p>` : '<p class="more">Alles ausgeglichen.</p>';
  }
  return `<div class="sub"><h5>Kosten teilen</h5>${xs.length ? `<ul class="list">${xs.map(x => `<li><span class="tx">${esc(x.what || 'Ausgabe')} · ${money(x.cents)} · ${esc(nick(x.a))}</span>${x.a === S.me ? `<button class="ghost sm" data-xdel="${x.id}">Löschen</button>` : ''}</li>`).join('')}</ul><p class="by">Gesamt ${money(total)} · geteilt durch ${people.length}</p>${settle}` : '<p class="note">Noch keine Ausgaben.</p>'}
  <form class="exp" data-e="${e.eid}"><input id="xw_${e.eid}" placeholder="Was?" maxlength="60" aria-label="Wofür"><input id="xa_${e.eid}" inputmode="decimal" placeholder="Betrag in €" maxlength="9" aria-label="Betrag in Euro"><button type="submit">Eintragen</button></form>
  <p class="note">Geteilt wird durch alle, die „Bin dabei“ gedrückt haben, und alle, die etwas bezahlt haben.</p></div>`;
}

// ---------- Kalender-Datei, Dateien speichern ----------
const te = new TextEncoder();
const icsEsc = t => String(t).replace(/\\/g, '\\\\').replace(/;/g, '\;').replace(/,/g, '\\,').replace(/\r?\n/g, '\\n');
function icsFold(l) { const out = []; let cur = ''; for (const ch of l) { if (te.encode(cur + ch).length > 73) { out.push(cur); cur = ' ' + ch; } else cur += ch; } out.push(cur); return out.join('\r\n'); }
function icsFor(e) {
  const d = e.date.replace(/-/g, ''), now = new Date().toISOString().replace(/[-:]/g, '').replace(/\.\d+Z$/, 'Z');
  const title = e.secret ? 'Überraschung (Kommst du mit)' : titleOf(e);
  const L = ['BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//Kommst du mit//DE', 'CALSCALE:GREGORIAN', 'BEGIN:VEVENT', 'UID:' + e.eid + '@kommst-du-mit', 'DTSTAMP:' + now];
  if (/^\d{2}:\d{2}$/.test(e.time || '')) {
    let mins = 180; const h = /(\d+(?:[.,]\d+)?)\s*(?:std|h\b|stunde)/i.exec(e.duration || ''), mi = /(\d+)\s*min/i.exec(e.duration || '');
    if (h) mins = Math.round(parseFloat(h[1].replace(',', '.')) * 60); else if (mi) mins = Number(mi[1]);
    mins = Math.min(720, Math.max(15, mins));
    L.push('DTSTART:' + d + 'T' + e.time.replace(':', '') + '00', 'DURATION:PT' + Math.floor(mins / 60) + 'H' + (mins % 60) + 'M');
  } else { const n = parse(e.date); n.setDate(n.getDate() + 1); L.push('DTSTART;VALUE=DATE:' + d, 'DTEND;VALUE=DATE:' + ymd(n).replace(/-/g, '')); }
  L.push('SUMMARY:' + icsEsc(title));
  if (e.meet && !/^https?:/i.test(e.meet)) L.push('LOCATION:' + icsEsc(e.meet));
  L.push('DESCRIPTION:' + icsEsc(shareText(e) + (e.notes && !e.secret ? '\n' + e.notes : '')), 'BEGIN:VALARM', 'ACTION:DISPLAY', 'DESCRIPTION:Kommst du mit', 'TRIGGER:-PT1H', 'END:VALARM', 'END:VEVENT', 'END:VCALENDAR');
  return L.map(icsFold).join('\r\n') + '\r\n';
}
async function saveFile(name, type, data) {
  const blob = new Blob([data], { type }), file = new File([blob], name, { type });
  try { if (navigator.canShare?.({ files: [file] })) { await navigator.share({ files: [file], title: name }); return true; } } catch (e) { if (e.name === 'AbortError') return false; }
  const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = name; document.body.appendChild(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(a.href), 4000); return true;
}

// ---------- Sicherung (mit Passwort verschlüsselt) ----------
async function bkKey(pw, salt) { const km = await crypto.subtle.importKey('raw', te.encode(pw), 'PBKDF2', false, ['deriveKey']); return crypto.subtle.deriveKey({ name: 'PBKDF2', salt, iterations: 300000, hash: 'SHA-256' }, km, { name: 'AES-GCM', length: 256 }, false, ['encrypt', 'decrypt']); }
async function makeBackup(pw) {
  const data = { v: 1, me: await idb.get('kv', 'me'), defaultServer: (await idb.get('kv', 'defaultServer')) || '', groups: await idb.all('groups'), ops: await idb.all('ops'), secrets: await idb.all('secrets') };
  const salt = rnd(16), iv = rnd(12), key = await bkKey(pw, salt), ct = new Uint8Array(await crypto.subtle.encrypt({ name: 'AES-GCM', iv }, key, te.encode(JSON.stringify(data))));
  const out = new Uint8Array(32 + ct.length); out.set(te.encode('KDM1'), 0); out.set(salt, 4); out.set(iv, 20); out.set(ct, 32); return out;
}
async function restoreBackup(buf, pw) {
  const u = new Uint8Array(buf);
  if (u.length < 48 || new TextDecoder().decode(u.slice(0, 4)) !== 'KDM1') throw new Error('Das ist keine Sicherungsdatei von dieser App.');
  let data; try { const key = await bkKey(pw, u.slice(4, 20)); data = JSON.parse(new TextDecoder().decode(await crypto.subtle.decrypt({ name: 'AES-GCM', iv: u.slice(20, 32) }, key, u.slice(32)))); } catch (e) { throw new Error('Passwort falsch oder Datei beschädigt.'); }
  if (!data || data.v !== 1 || !Array.isArray(data.groups) || !Array.isArray(data.ops) || !Array.isArray(data.secrets)) throw new Error('Die Sicherung ist unvollständig.');
  const groups = data.groups.filter(g => g && typeof g.gid === 'string' && typeof g.key === 'string');
  const ops = data.ops.filter(r => r && typeof r.g === 'string' && typeof r.id === 'string' && r.op && typeof r.op === 'object');
  const secrets = data.secrets.filter(x => x && typeof x.eid === 'string');
  await idb.putMany('groups', groups); await idb.putMany('ops', ops); await idb.putMany('secrets', secrets);
  if (typeof data.me === 'string' && data.me) await idb.put('kv', data.me, 'me');
  if (data.defaultServer) await idb.put('kv', data.defaultServer, 'defaultServer');
  if (groups[0]) await idb.put('kv', groups[0].gid, 'last');
  await ensureMe(); return groups.length;
}

// ---------- Verbindung prüfen, Was ist neu ----------
async function checkServer() {
  const out = $('#chkOut'), g = S.g, L = [], show = () => { out.textContent = L.join('\n'); };
  if (!g.server) { L.push('Noch kein Server eingetragen.'); return show(); }
  L.push('Prüfe …'); show(); L.length = 0;
  try { const j = await (await fetch(g.server + '/api/ping', { cache: 'no-store' })).json(); if (j && j.sqs === 1) L.push('✓ Server antwortet'); else { L.push('✗ Die Adresse antwortet, ist aber kein passender Server'); return show(); } }
  catch (e) { L.push('✗ Server nicht erreichbar. Internet, Adresse oder Server prüfen.'); return show(); }
  try { await SQ.api(g, '/ops?since=' + (g.lastSeq || 0)); L.push('✓ Gruppe und Schlüssel passen'); }
  catch (e) { L.push(e.status === 404 ? '✗ Der Server kennt diese Gruppe nicht (oder der Schlüssel passt nicht). Du brauchst einen neuen Einladungslink, oder der Server muss neu verbunden werden.' : '✗ Gruppe nicht abrufbar (' + (e.message || 'Fehler') + ')'); }
  L.push(S.pending.size ? '… ' + S.pending.size + ' Aktion(en) warten aufs Senden' : '✓ Nichts wartet aufs Senden');
  show();
}
function showNews(all, since) {
  if (document.getElementById('wn')) return;
  const list = NEWS.filter(n => all || !since || n.v > since).slice(0, all ? 5 : 3); if (!list.length) return;
  const w = document.createElement('div'); w.id = 'wn'; w.className = 'wn'; w.setAttribute('role', 'dialog'); w.setAttribute('aria-modal', 'true'); w.setAttribute('aria-labelledby', 'wnT');
  w.innerHTML = `<div class="wnc"><h3 class="disp" id="wnT">Was ist neu?</h3>${list.map(n => `<p class="by">Stand ${esc(dayLabel(n.v))} ${esc(n.v.slice(0, 4))}</p><ul>${n.items.map(i => `<li>${esc(i)}</li>`).join('')}</ul>`).join('')}<button class="pri" id="wnOk">Verstanden</button></div>`;
  document.body.appendChild(w); $('#wnOk').focus();
}
async function closeNews() { document.getElementById('wn')?.remove(); await idb.put('kv', VER, 'seenVer'); }

// ---------- Aktionen ----------
async function op(o) { await addOp(S.g, o); await refresh(true); sync(); }
async function ensureMe() { let me = await idb.get('kv', 'me'); if (!me) { me = newId(); await idb.put('kv', me, 'me'); } S.me = me; }

async function createGroup(name, nickName) {
  const gid = b64u.enc(rnd(16)), key = b64u.enc(rnd(32));
  const server = (await idb.get('kv', 'defaultServer')) || DEFAULT_SERVER;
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
  if (d.t) { if (S.g && S.st && S.tab !== d.t) { if (S.tab === 'chat') seen('chat'); if (S.tab === 'start') seen('news'); } S.tab = d.t; S.form = null; S.pollForm = false; render(); window.scrollTo(0, 0); if (d.t === 'chat') seen('chat'); if (d.t === 'start') seen('news'); return; }
  if (b.id === 'wnOk') { await closeNews(); return; }
  if (b.id === 'wnBtn') { showNews(true); return; }
  if (b.id === 'addNew') { S.menu = !S.menu; render(); return; }
  if (b.id === 'addDPoll') { S.menu = false; S.pollForm = 'date'; S.form = null; render(); $('#p_q').focus(); return; }
  if (b.id === 'addPoll') { S.menu = false; S.pollForm = true; render(); $('#p_q').focus(); return; }
  if (b.id === 'cancelP') { S.pollForm = false; render(); return; }
  if (d.dvote) { const k = d.dp + '|' + d.dd + '|' + S.me, cur = S.st.dvotes[k]?.s; await op({ t: 'dvote', pid: d.dp, d: d.dd, s: cur === d.dvote ? '' : d.dvote }); return; }
  if (d.ddel) { if (d.sure !== '1') { d.sure = '1'; b.textContent = 'Wirklich löschen?'; return; } await op({ t: 'dpoll-del', pid: d.ddel }); toast('Gelöscht'); return; }
  if (d.dfix) { const p = S.st.dpolls[d.dp]; if (!p) return; if (d.sure !== '1') { d.sure = '1'; b.textContent = 'Wirklich festlegen?'; return; } S.sel = d.dfix; await op({ t: 'event', eid: newId(), date: d.dfix, secret: false, anon: false, cost: p.cost || '', duration: '', distance: '', time: '', meet: p.meet || '', clothing: '', items: '', title: p.q, notes: '' }); await op({ t: 'dpoll-del', pid: d.dp }); toast('Termin festgelegt'); return; }
  if (d.vote !== undefined) { const mine = S.st.votes[d.p + '|' + S.me]?.i, i = Number(d.vote); await op({ t: 'vote', pid: d.p, i: mine === i ? -1 : i }); return; }
  if (d.pdel) { if (d.sure !== '1') { d.sure = '1'; b.textContent = 'Wirklich löschen?'; return; } await op({ t: 'poll-del', pid: d.pdel }); toast('Gelöscht'); return; }
  if (d.ride) { await op({ t: 'ride', eid: d.e, kind: d.ride, seats: Number(document.getElementById('seat_' + d.e)?.value) || 1 }); return; }
  if (d.xdel) { if (d.sure !== '1') { d.sure = '1'; b.textContent = 'Wirklich?'; return; } await op({ t: 'exp-del', xid: d.xdel }); return; }
  if (d.reply) { S.reply = d.reply; S.rxOpen = null; render(); $('#msgIn')?.focus(); return; }
  if (b.id === 'noReply') { S.reply = null; render(); return; }
  if (d.mdel) { if (d.sure !== '1') { d.sure = '1'; b.textContent = 'Wirklich löschen?'; return; } S.rxOpen = null; await op({ t: 'mdel', mid: d.mdel }); toast('Nachricht gelöscht'); return; }
  if (d.react) { S.rxOpen = null; const cur = S.st.react[d.m]?.[S.me]; await op({ t: 'react', mid: d.m, e: cur === d.react ? '' : d.react }); return; }
  if (d.kick) { if (d.sure !== '1') { d.sure = '1'; b.textContent = 'Wirklich?'; return; } await op({ t: 'kick', who: d.kick }); toast('Entfernt'); return; }
  if (b.id === 'leaveMem') { if (b.dataset.sure !== '1') { b.dataset.sure = '1'; b.textContent = 'Wirklich austreten?'; return; } await op({ t: 'leave' }); toast('Du bist ausgetreten'); return; }
  if (d.ics) { const e = S.st.events[d.ics]; if (e) await saveFile('Termin-' + e.date + '.ics', 'text/calendar', icsFor(e)); return; }
  if (b.id === 'chkSrv') { await checkServer(); return; }
  if (b.id === 'bkMake') {
    const pw = $('#bkPw').value, msg = $('#bkMsg');
    if (pw.length < 8) { msg.textContent = 'Das Passwort braucht mindestens 8 Zeichen.'; return; }
    msg.textContent = 'Wird verschlüsselt …';
    try { const ok = await saveFile('Kommst-du-mit-Sicherung-' + ymd(new Date()) + '.kdm', 'application/octet-stream', await makeBackup(pw)); msg.textContent = ok ? 'Sicherung erstellt. Bewahre Datei und Passwort getrennt und sicher auf.' : ''; } catch (e) { msg.textContent = 'Das hat nicht geklappt.'; }
    return;
  }
  if (b.id === 'bkRestore') {
    const f = $('#bkFile').files[0], pw = $('#bkPw').value, msg = $('#bkMsg');
    if (!f) { msg.textContent = 'Bitte zuerst die Sicherungsdatei auswählen.'; return; }
    if (!pw) { msg.textContent = 'Bitte das Passwort eintragen.'; return; }
    if (S.groups.length && d.sure !== '1') { d.sure = '1'; b.textContent = 'Wirklich? Das ersetzt dein Profil auf diesem Handy'; return; }
    msg.textContent = 'Wird entschlüsselt …';
    try { const n = await restoreBackup(await f.arrayBuffer(), pw); S.tab = 'start'; await refresh(); toast(n + (n === 1 ? ' Gruppe' : ' Gruppen') + ' wiederhergestellt'); } catch (e) { msg.textContent = e.message; }
    return;
  }
  if (d.mon) { S.month = new Date(S.month.getFullYear(), S.month.getMonth() + Number(d.mon), 1); render(); return; }
  if (d.day || d.plan) { S.sel = d.day || d.plan; const x = parse(S.sel); S.month = new Date(x.getFullYear(), x.getMonth(), 1); S.pollForm = false; S.form = d.plan ? {} : null; S.tab = 'kal'; render(); if (d.plan) $('#f_title').focus(); return; }
  if (b.id === 'addQ') { S.menu = false; S.pollForm = false; S.form = {}; render(); $('#f_title').focus(); return; }
  if (b.id === 'cancelF') { S.form = null; render(); return; }
  if (d.edit) { const e = S.st.events[d.edit], s = S.secrets[d.edit] || {}; S.pollForm = false; S.form = { ...e, title: s.title || e.title, notes: e.secret ? s.notes : e.notes }; S.sel = e.date; S.tab = 'kal'; render(); return; }
  if (d.del) { if (d.sure !== '1') { d.sure = '1'; b.textContent = 'Wirklich löschen?'; return; } await idb.del('secrets', d.del); await op({ t: 'event-del', eid: d.del }); toast('Gelöscht'); return; }
  if (d.reveal) { const s = S.secrets[d.reveal]; if (!s) return; if (d.sure !== '1') { d.sure = '1'; b.textContent = 'Jetzt für alle lüften?'; return; } await op({ t: 'reveal', eid: d.reveal, title: s.title, notes: s.notes || '' }); return; }
  if (d.rsvp) { await op({ t: 'rsvp', eid: d.e, s: d.rsvp }); return; }
  if (d.share) { const e = S.st.events[d.share]; shareOrCopy(shareText(e), 'Kommst du mit'); return; }
  if (d.go) { await idb.put('kv', d.go, 'last'); S.tab = 'start'; await refresh(); sync(); return; }
  if (b.id === 'qrInv') { const box = document.getElementById('qrBox'); if (!box.hidden) { box.hidden = true; box.innerHTML = ''; b.textContent = 'QR-Code'; return; } try { box.innerHTML = window.qrSvg(inviteLink()) + '<p class="note">Die andere Person scannt den Code mit der Kamera. Er enthält den Gruppenschlüssel: nur auf deinem Bildschirm zeigen, nicht fotografieren lassen.</p>'; box.hidden = false; b.textContent = 'QR-Code verbergen'; } catch (e) { toast('Link zu lang für einen QR-Code'); } return; }
  if (b.id === 'shareInv') { shareOrCopy('Kommst du mit? Unsere Gruppe „' + S.st.name + '“: ' + inviteLink(), 'Einladung'); return; }
  if (b.id === 'sbToggle') { S.sbOpen = !S.sbOpen; if (S.sbOpen) ac(); render(); return; }
  if (b.id === 'sndListenBtn') { S.sndListen = !S.sndListen; await idb.put('kv', S.sndListen ? 1 : 0, 'sndListen'); if (S.sndListen) { ac(); playSnd('bell'); } render(); return; }
  if (d.snd) { if (Date.now() - (S.lastSnd || 0) < 1500) return; S.lastSnd = Date.now(); playSnd(d.snd); await op({ t: 'snd', k: d.snd }); return; }
  if (b.id === 'randIdea') { const ids = Object.keys(S.st.ideas).filter(i => i !== S.rand); if (ids.length) S.rand = ids[Math.floor(Math.random() * ids.length)]; render(); return; }
  if (d.ivote) { await op({ t: 'ivote', iid: d.ivote, s: S.st.ivotes[d.ivote + '|' + S.me] ? 0 : 1 }); return; }
  if (d.idel) { if (d.sure !== '1') { d.sure = '1'; b.textContent = 'Löschen?'; return; } await op({ t: 'idea-del', iid: d.idel }); return; }
  if (d.iplan) { const i = S.st.ideas[d.iplan]; if (!i) return; S.rand = null; S.sel = ymd(nextSunday(new Date())); const x = parse(S.sel); S.month = new Date(x.getFullYear(), x.getMonth(), 1); S.pollForm = false; S.menu = false; S.form = { title: i.text }; S.tab = 'kal'; render(); $('#f_title')?.focus(); return; }
  if (d.adel) { await op({ t: 'away-del', aid: d.adel }); return; }
  if (b.id === 'hideGuide') { S.kv.hideGuide = true; await idb.put('kv', 1, 'hideGuide_' + S.g.gid); render(); return; }
  if (b.id === 'pushBtn') { enablePush(); return; }
  if (b.id === 'leaveG') { if (d.sure !== '1') { d.sure = '1'; b.textContent = 'Wirklich alles dieser Gruppe von diesem Handy löschen?'; return; } await SQ.idb.clearGroup(S.g.gid); await idb.del('kv', 'last'); S.tab = 'start'; await refresh(); return; }
});

let logoTaps = [], kbuf = [];
const KONAMI = 'UUDDLRLR';
async function konamiStep(c) { kbuf.push(c); kbuf = kbuf.slice(-8); if (kbuf.join('') === KONAMI) { kbuf = []; const on = !document.body.classList.contains('neon'); document.body.classList.toggle('neon', on); await idb.put('kv', on ? 1 : 0, 'neon'); fx('confetti'); toast(on ? 'Geheimes Farbthema freigeschaltet 🎉' : 'Farbthema wieder normal'); } }
document.addEventListener('click', ev => { if (!ev.target.closest?.('.logo')) return; const n = Date.now(); logoTaps = logoTaps.filter(t => n - t < 2000); logoTaps.push(n); if (logoTaps.length >= 5) { logoTaps = []; fx('confetti'); } });
document.addEventListener('keydown', ev => { const m = { ArrowUp: 'U', ArrowDown: 'D', ArrowLeft: 'L', ArrowRight: 'R' }[ev.key]; if (m && !/INPUT|TEXTAREA/.test(ev.target.tagName)) konamiStep(m); });
let tsx = 0, tsy = 0;
document.addEventListener('touchstart', ev => { tsx = ev.changedTouches[0].clientX; tsy = ev.changedTouches[0].clientY; }, { passive: true });
document.addEventListener('touchend', ev => { const dx = ev.changedTouches[0].clientX - tsx, dy = ev.changedTouches[0].clientY - tsy; if (Math.max(Math.abs(dx), Math.abs(dy)) < 60) return;
  if (ev.target.closest && ev.target.closest('.cal') && Math.abs(dx) > 60 && Math.abs(dx) > 1.5 * Math.abs(dy)) { S.month = new Date(S.month.getFullYear(), S.month.getMonth() + (dx < 0 ? 1 : -1), 1); render(); return; } konamiStep(Math.abs(dx) > Math.abs(dy) ? (dx > 0 ? 'R' : 'L') : (dy > 0 ? 'D' : 'U')); }, { passive: true });
idb.get('kv', 'neon').then(v => document.body.classList.toggle('neon', !!v)).catch(() => {});
let lpT = null;
document.addEventListener('pointerdown', ev => {
  const m = ev.target.closest?.('#msgs .m'); if (!m || ev.target.closest('button')) return;
  const id = m.dataset.mid; if (!id) return;
  clearTimeout(lpT); lpT = setTimeout(() => { S.rxOpen = S.rxOpen === id ? null : id; render(); }, 500);
});
['pointerup', 'pointermove', 'pointercancel', 'scroll'].forEach(t => document.addEventListener(t, () => clearTimeout(lpT), true));
document.addEventListener('contextmenu', ev => { if (ev.target.closest?.('#msgs .m')) ev.preventDefault(); });
document.addEventListener('submit', async ev => {
  ev.preventDefault(); const f = ev.target;
  try {
    if (f.id === 'qform') return await saveForm();
    if (f.id === 'ideaF') { const v = $('#ideaIn').value.trim(); if (!v) return; $('#ideaIn').value = ''; await op({ t: 'idea', iid: newId(), text: v }); return; }
    if (f.id === 'awayF') { const a = $('#aw_f').value, z = $('#aw_t').value; if (!a || !z || a > z) return toast('Bitte „Von“ und „Bis“ prüfen.'); const note = $('#aw_n').value.trim(); $('#aw_f').value = ''; $('#aw_t').value = ''; $('#aw_n').value = ''; await op({ t: 'away', aid: newId(), from: a, to: z, note }); return; }
    if (f.id === 'pollF' && S.pollForm === 'date') {
      const q = $('#p_q').value.trim(), t0 = ymd(today()), dates = [...new Set([0, 1, 2, 3, 4].map(i => $('#dd_' + i).value).filter(x => /^\d{4}-\d{2}-\d{2}$/.test(x) && x >= t0))];
      if (!q) return toast('Bitte eintragen, was ihr machen wollt.'); if (dates.length < 2) return toast('Bitte mindestens zwei Tage auswählen.');
      S.pollForm = false; await op({ t: 'dpoll', pid: newId(), q, dates, meet: $('#p_meet').value.trim(), cost: $('#p_cost').value.trim() }); toast('Terminfindung gestartet'); return;
    }
    if (f.id === 'pollF') {
      const q = $('#p_q').value.trim(), opts = [...new Set($('#p_opts').value.split('\n').map(x => x.trim()).filter(Boolean))].slice(0, 6);
      if (!q) return toast('Bitte eine Frage eintragen.'); if (opts.length < 2) return toast('Bitte mindestens zwei Antworten eintragen.');
      S.pollForm = false; await op({ t: 'poll', pid: newId(), date: S.sel, q, opts }); toast('Abstimmung gestartet'); return;
    }
    if (f.classList.contains('exp')) {
      const [w, a] = f.querySelectorAll('input'), cents = Math.round(parseFloat(String(a.value).replace(/\s/g, '').replace(',', '.')) * 100);
      if (!(cents >= 1 && cents <= 1e7)) return toast('Bitte einen Betrag eingeben, z. B. 12,50.');
      const what = w.value.trim() || 'Ausgabe'; w.value = ''; a.value = ''; await op({ t: 'exp', eid: f.dataset.e, what, cents }); return;
    }
    if (f.id === 'sendF') { const v = $('#msgIn').value.trim(); if (!v) return; const ann = $('#annChk').checked; $('#msgIn').value = ''; const re = S.reply || ''; S.reply = null; await op({ t: 'msg', kind: ann ? 'ann' : 'chat', text: v, re }); seen('chat'); return; }
    if (f.id === 'nickF') { const n = $('#nickIn').value.trim(); if (n) { await op({ t: 'member', nick: n }); toast('Gespeichert'); } return; }
    if (f.id === 'newG') { const name = $('#newGName').value.trim(), n = ($('#nickStart')?.value || S.st?.members[S.me]?.nick || '').trim() || 'Ich'; if (name) await createGroup(name, n); return; }
    if (f.id === 'joinPaste') { const inv = parseInvite($('#joinIn').value); if (!inv) return toast('Das ist kein gültiger Einladungslink.'); await joinGroup(inv, ($('#joinNick')?.value || S.st?.members[S.me]?.nick || '').trim()); return; }
    if (f.id === 'srvF') { const url = $('#srvIn').value, code = $('#codeIn').value.trim(); if (code) await idb.put('kv', code, 'createCode'); toast('Verbinde …'); await SQ.connectServer(S.g.gid, url); await idb.put('kv', url.trim().replace(/\/+$/, ''), 'defaultServer'); S.needCode = false; await refresh(); sync(); toast('Verbunden. Jetzt kannst du Leute einladen.'); return; }
  } catch (e) { toast(e.message && !/^HTTP/.test(e.message) ? e.message : 'Das ging gerade nicht. Versuch es später noch einmal.'); }
});
document.addEventListener('keydown', ev => { if (ev.key === 'Escape' && document.getElementById('wn')) closeNews(); if (ev.target.id === 'msgIn' && ev.key === 'Enter' && !ev.shiftKey && window.matchMedia('(pointer:fine)').matches) { ev.preventDefault(); $('#sendF').requestSubmit(); } });

// ---------- Sync, Live-Verbindung, Mitteilungen ----------
let syncBusy = false;
async function sync() {
  if (!S.g?.server || syncBusy) { setNet(); return; }
  syncBusy = true;
  try { const before = S.pending.size, fresh = await syncGroup(S.g.gid); await load(); if (fresh.length || before !== S.pending.size) render(true); setNet(true); if ((!streamCtl || streamCtl.gid !== S.g.gid) && !document.hidden) stream(); }
  catch (e) { setNet(false); const nc = e.status === 403 && /Einrichtungscode/.test(e.message || ''); if (nc !== S.needCode) { S.needCode = nc; render(true); } }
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
  } catch (e) { toast('Mitteilungen konnten nicht eingeschaltet werden: ' + (e.message || e)); }
}
// Erinnerung beim Öffnen: einmal pro Sidequest, wenn sie morgen oder heute ist.
async function remind() {
  const next = upcoming()[0]; if (!next || daysUntil(next.date) > 1) return;
  const key = 'reminded_' + next.eid + '_' + daysUntil(next.date); if (await idb.get('kv', key)) return;
  await idb.put('kv', 1, key);
  if ('Notification' in window && Notification.permission === 'granted') { const reg = await navigator.serviceWorker?.ready; reg?.showNotification('Kommst du mit: ' + countdown(next.date) + ' ist ' + wdName(next.date), { body: titleOf(next) + (next.clothing ? ' · Kleidung: ' + next.clothing : ''), icon: 'icons/icon-192.png', tag: 'remind' }); }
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
  const sv = await idb.get('kv', 'seenVer'); if (sv !== VER) { if (!sv && !S.groups.length) await idb.put('kv', VER, 'seenVer'); else showNews(false, sv); }
})().catch(e => { $('#main').innerHTML = '<p class="empty">Die App kann auf diesem Gerät keine Daten speichern (privater Modus oder blockierter Speicher). Bitte im normalen Browser öffnen.</p>'; });
})();
