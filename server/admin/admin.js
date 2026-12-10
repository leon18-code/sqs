'use strict';
const $ = s => document.querySelector(s);
const NAMES = { 'Europe/Berlin': 'Deutschland', 'Europe/Vienna': 'Österreich', 'Europe/Zurich': 'Schweiz', 'Europe/London': 'Vereinigtes Königreich', 'Europe/Paris': 'Frankreich', 'Europe/Madrid': 'Spanien', 'Europe/Rome': 'Italien', 'Europe/Amsterdam': 'Niederlande', 'Europe/Brussels': 'Belgien', 'Europe/Warsaw': 'Polen', 'Europe/Prague': 'Tschechien', 'Europe/Stockholm': 'Schweden', 'Europe/Copenhagen': 'Dänemark', 'Europe/Oslo': 'Norwegen', 'Europe/Helsinki': 'Finnland', 'Europe/Lisbon': 'Portugal', 'Europe/Athens': 'Griechenland', 'Europe/Istanbul': 'Türkei', 'Europe/Budapest': 'Ungarn', 'Europe/Dublin': 'Irland', 'America/New_York': 'USA (Osten)', 'America/Chicago': 'USA (Mitte)', 'America/Denver': 'USA (Berge)', 'America/Los_Angeles': 'USA (Westen)', 'America/Toronto': 'Kanada (Osten)', 'America/Sao_Paulo': 'Brasilien', 'America/Mexico_City': 'Mexiko', 'Asia/Tokyo': 'Japan', 'Asia/Dubai': 'Vereinigte Arabische Emirate', 'Asia/Kolkata': 'Indien', 'Asia/Shanghai': 'China', 'Australia/Sydney': 'Australien (Osten)', unbekannt: 'Unbekannt' };
let tok = '', timer = null;
const el = (t, txt, cls) => { const e = document.createElement(t); if (txt !== undefined) e.textContent = txt; if (cls) e.className = cls; return e; };
const fmtBytes = n => n > 1048576 ? (n / 1048576).toFixed(1).replace('.', ',') + ' MB' : Math.round(n / 1024) + ' KB';
async function load() {
  $('#err').textContent = '';
  try {
    const r = await fetch('/api/admin/stats', { headers: { Authorization: 'Bearer ' + tok }, cache: 'no-store' });
    if (r.status === 401) throw new Error('Zugangsschlüssel stimmt nicht.');
    if (r.status === 429) throw new Error('Zu viele Versuche. Kurz warten.');
    if (!r.ok) throw new Error('Keine Antwort vom Server.');
    render(await r.json());
    $('#login').hidden = true; $('#dash').hidden = false;
    if (!timer) timer = setInterval(load, 60000);
  } catch (e) { $('#err').textContent = e.message; $('#login').hidden = false; $('#dash').hidden = true; clearInterval(timer); timer = null; }
}
function render(d) {
  const today = d.days.find(x => x.d === d.now) || { newGroups: 0, ops: 0, active: 0, regions: {} };
  const last7 = d.days.slice(-7);
  const k = $('#kpis'); k.textContent = '';
  [[d.groups + ' / ' + d.maxGroups, 'Gruppen insgesamt'], [today.active, 'Aktive Gruppen heute'], [today.newGroups, 'Neue Gruppen heute'], [today.ops, 'Gesendete Pakete heute'], [Math.max(0, ...last7.map(x => x.active)), 'Aktive Gruppen, bester Tag (7 Tage)'], [fmtBytes(d.bytes), 'Speicher belegt']].forEach(([v, l]) => { const c = el('div', undefined, 'kpi'); c.append(el('b', String(v)), el('span', l)); k.append(c); });
  // Diagramm
  const W = 700, H = 180, pad = 24, svgNS = 'http://www.w3.org/2000/svg', max = Math.max(1, ...d.days.map(x => x.active));
  const svg = document.createElementNS(svgNS, 'svg'); svg.setAttribute('viewBox', `0 0 ${W} ${H + pad}`); svg.setAttribute('role', 'img'); svg.setAttribute('aria-label', 'Aktive Gruppen pro Tag');
  const bw = W / Math.max(30, d.days.length);
  d.days.forEach((x, i) => { const h = Math.round((x.active / max) * H), r = document.createElementNS(svgNS, 'rect'); r.setAttribute('class', 'bar'); r.setAttribute('x', String(i * bw + 2)); r.setAttribute('y', String(H - h)); r.setAttribute('width', String(bw - 4)); r.setAttribute('height', String(Math.max(h, x.active ? 2 : 0))); const t = document.createElementNS(svgNS, 'title'); t.textContent = x.d + ': ' + x.active + ' aktiv'; r.append(t); svg.append(r); });
  [[0, d.days[0]?.d], [d.days.length - 1, d.days[d.days.length - 1]?.d]].forEach(([i, lab], n) => { if (!lab) return; const t = document.createElementNS(svgNS, 'text'); t.setAttribute('class', 'axis'); t.setAttribute('x', String(n ? W : 0)); t.setAttribute('text-anchor', n ? 'end' : 'start'); t.setAttribute('y', String(H + 16)); t.textContent = lab; svg.append(t); });
  $('#chart').textContent = ''; $('#chart').append(svg);
  // Regionen
  const regs = new Set(); d.days.slice(-7).forEach(x => Object.keys(x.regions).forEach(r => regs.add(r)));
  const rows = [...regs].map(r => ({ r, today: today.regions[r] || 0, wk: Math.max(0, ...last7.map(x => x.regions[r] || 0)) })).sort((a, b) => b.wk - a.wk || b.today - a.today);
  const tb = $('#regions'); tb.textContent = '';
  if (!rows.length) { const tr = el('tr'); const td = el('td', 'Noch keine Nutzung.'); td.colSpan = 3; tr.append(td); tb.append(tr); }
  rows.forEach(x => { const tr = el('tr'); tr.append(el('td', NAMES[x.r] ? NAMES[x.r] + ' (' + x.r + ')' : x.r), el('td', String(x.today)), el('td', String(x.wk))); tb.append(tr); });
  $('#foot').textContent = 'Server läuft seit ' + d.uptimeH + ' Std. · Node ' + d.node + ' · aktualisiert ' + new Date().toLocaleTimeString('de-DE');
}
let delArm = false;
$('#del').addEventListener('submit', async e => {
  e.preventDefault(); const gid = $('#gid').value.trim(), btn = $('#delBtn'), msg = $('#delMsg');
  if (!/^[A-Za-z0-9_-]{16,64}$/.test(gid)) { msg.textContent = 'Das ist keine gültige Gruppenkennung.'; return; }
  if (!delArm) { delArm = true; btn.textContent = 'Wirklich endgültig löschen?'; msg.textContent = ''; return; }
  delArm = false; btn.textContent = 'Gruppe löschen';
  try { const r = await fetch('/api/admin/delete', { method: 'POST', headers: { Authorization: 'Bearer ' + tok, 'Content-Type': 'application/json' }, body: JSON.stringify({ gid }) }); msg.textContent = r.ok ? 'Gelöscht.' : r.status === 404 ? 'Diese Gruppe gibt es nicht.' : 'Das hat nicht geklappt.'; if (r.ok) { $('#gid').value = ''; load(); } } catch (e2) { msg.textContent = 'Keine Antwort vom Server.'; }
});
$('#login').addEventListener('submit', e => { e.preventDefault(); tok = $('#tok').value.trim(); $('#tok').value = ''; load(); });
