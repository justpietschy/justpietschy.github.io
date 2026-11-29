// Emma's private Solar Pickle dashboard. Shows totals only: no names, emails or private answers.
const API = (window.HEARTH_API || '').replace(/\/$/, '') + '/hearth/api';
const app = document.getElementById('app');
const KEY = 'hearth.adminKey';
const esc = v => String(v ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const num = n => (n == null ? '–' : Number(n).toLocaleString('en-US'));
const pct = (a, b) => (b ? Math.round((a / b) * 100) : 0);
const shortDate = iso => new Date(iso + 'T12:00:00Z').toLocaleDateString('en-US', { month: 'short', day: 'numeric', timeZone: 'UTC' });
const bytes = n => n == null ? '–' : n < 1024 ? n + ' B' : n < 1024 ** 2 ? (n / 1024).toFixed(1) + ' KB' : n < 1024 ** 3 ? (n / 1024 ** 2).toFixed(1) + ' MB' : (n / 1024 ** 3).toFixed(2) + ' GB';
const when = t => new Date(t).toLocaleString('en-US', { month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' });

let key = null;
try { key = localStorage.getItem(KEY) || sessionStorage.getItem(KEY); } catch {}
let stats = null;

function toast(msg) {
  const t = document.getElementById('toast');
  t.textContent = msg; t.hidden = false;
  clearTimeout(toast.t); toast.t = setTimeout(() => { t.hidden = true; }, 3500);
}

async function call(path, method = 'GET') {
  const res = await fetch(API + path, { method, headers: { 'x-admin-key': key || '' } });
  let data = {};
  try { data = await res.json(); } catch {}
  if (!res.ok) { const e = new Error(data.error || 'Something went wrong.'); e.status = res.status; throw e; }
  return data;
}

function signIn(message) {
  app.innerHTML = `<section class="hero"><h1>Dashboard</h1><p class="muted">Only for you. Enter the admin key you set on Cloudflare.</p></section>
  <form class="card" id="f">
    <label class="field">Admin key<input type="text" id="k" autocomplete="off" spellcheck="false" required style="-webkit-text-security:disc"></label>
    <label class="chip"><input type="checkbox" id="remember" checked>Remember on this device</label>
    ${message ? `<p class="small">${esc(message)}</p>` : ''}
    <button>Open the dashboard</button>
  </form>`;
  document.getElementById('f').onsubmit = e => {
    e.preventDefault();
    key = document.getElementById('k').value.trim();
    try {
      (document.getElementById('remember').checked ? localStorage : sessionStorage).setItem(KEY, key);
    } catch {}
    load();
  };
}

function signOut() {
  try { localStorage.removeItem(KEY); sessionStorage.removeItem(KEY); } catch {}
  key = null; signIn();
}

async function load() {
  if (!key) return signIn();
  app.classList.add('loading');
  try {
    stats = await call('/admin/stats');
    render();
  } catch (e) {
    if (e.status === 401 || e.status === 429 || e.status === 404) { try { localStorage.removeItem(KEY); sessionStorage.removeItem(KEY); } catch {} return signIn(e.message); }
    if (!stats) app.innerHTML = `<div class="card"><h2>Couldn't load</h2><p>${esc(e.message)}</p><button id="again">Try again</button></div>`;
    const again = document.getElementById('again'); if (again) again.onclick = load;
    toast(e.message);
  } finally { app.classList.remove('loading'); }
}

// ---------- Pieces ----------

function tile(label, value, note) {
  return `<div class="tile"><span class="label">${esc(label)}</span><span class="value">${value}</span>${note ? `<span class="note">${note}</span>` : ''}</div>`;
}

function delta(now, before) {
  if (before == null) return '';
  const d = now - before;
  if (!d) return 'Same as the week before';
  return `<span class="delta ${d > 0 ? 'up' : ''}">${d > 0 ? '▲' : '▼'} ${Math.abs(d)}</span> vs the week before`;
}

// Weekly column chart. One series, so the title names it and there's no legend.
function columnChart(id, rows, field, unit) {
  return `<div class="chart" id="${id}" data-field="${field}" data-unit="${esc(unit)}"></div>
  <details class="tbl"><summary>Show as a table</summary><table><thead><tr><th>Week of</th><th>${esc(unit[0].toUpperCase() + unit.slice(1))}</th></tr></thead>
  <tbody>${rows.map(r => `<tr><td>${shortDate(r.week)}</td><td>${num(r[field])}</td></tr>`).join('')}</tbody></table></details>`;
}

function niceMax(v) {
  if (v <= 4) return 4;
  const p = 10 ** Math.floor(Math.log10(v)), n = v / p;
  return (n <= 1 ? 1 : n <= 2 ? 2 : n <= 5 ? 5 : 10) * p;
}

function drawColumns(el, rows) {
  const field = el.dataset.field, unit = el.dataset.unit;
  const W = Math.max(280, el.clientWidth), H = 190, L = 34, R = 8, T = 22, B = 26;
  const vals = rows.map(r => r[field] || 0), max = niceMax(Math.max(...vals, 1));
  const band = (W - L - R) / rows.length, bw = Math.min(24, band * 0.6);
  const y = v => T + (H - T - B) * (1 - v / max);
  const ticks = [0, max / 2, max];
  const top = vals.indexOf(Math.max(...vals)), last = vals.length - 1;
  const every = Math.max(1, Math.ceil(56 / band)); // room for each date label
  let s = `<svg viewBox="0 0 ${W} ${H}" height="${H}" role="img" aria-label="${esc(unit)} each week">`;
  for (const t of ticks) s += `<line x1="${L}" x2="${W - R}" y1="${y(t)}" y2="${y(t)}" stroke="var(--${t ? 'grid' : 'axis'})" stroke-width="1"/><text x="${L - 6}" y="${y(t) + 4}" text-anchor="end">${num(t)}</text>`;
  rows.forEach((r, i) => {
    const v = vals[i], x = L + band * i + (band - bw) / 2, yt = y(v), h = H - B - yt;
    if (v > 0) {
      const rr = Math.min(4, h);
      s += `<path class="bar" data-i="${i}" d="M${x},${H - B} V${yt + rr} Q${x},${yt} ${x + rr},${yt} H${x + bw - rr} Q${x + bw},${yt} ${x + bw},${yt + rr} V${H - B} Z"/>`;
    }
    if (v > 0 && (i === top || i === last)) s += `<text class="val" x="${x + bw / 2}" y="${yt - 6}" text-anchor="middle">${num(v)}</text>`;
    if ((last - i) % every === 0) s += `<text x="${x + bw / 2}" y="${H - 8}" text-anchor="middle">${shortDate(r.week)}</text>`;
    s += `<rect class="hit" data-i="${i}" tabindex="0" x="${L + band * i}" y="${T}" width="${band}" height="${H - T - B}" aria-label="Week of ${shortDate(r.week)}: ${num(v)} ${esc(unit)}"/>`;
  });
  el.innerHTML = s + '</svg><div class="tip" hidden></div>';
  const tip = el.querySelector('.tip');
  const show = (rect) => {
    const i = Number(rect.dataset.i);
    el.querySelectorAll('.bar').forEach(b => b.classList.toggle('on', Number(b.dataset.i) === i));
    tip.innerHTML = `<b>${num(vals[i])}</b><span>${esc(unit)}, week of ${shortDate(rows[i].week)}</span>`;
    tip.hidden = false;
    const x = L + band * i + band / 2, tw = tip.offsetWidth;
    tip.style.left = Math.min(Math.max(0, x - tw / 2), W - tw) + 'px';
    tip.style.top = Math.max(0, y(vals[i]) - 58) + 'px';
  };
  const hide = () => { tip.hidden = true; el.querySelectorAll('.bar').forEach(b => b.classList.remove('on')); };
  el.querySelectorAll('.hit').forEach(r => { r.onpointerenter = () => show(r); r.onfocus = () => show(r); r.onpointerleave = hide; r.onblur = hide; });
}

function funnel(steps) {
  const first = steps[0].n || 0;
  return `<div class="funnel">${steps.map((s, i) => `<div class="frow">
    <div class="top-line"><span>${esc(s.step)}</span><b>${num(s.n)}${i ? ` <span class="small">(${pct(s.n, first)}%)</span>` : ''}</b></div>
    <div class="fbar" style="width:${first ? Math.max(1, (s.n / first) * 100) : 0}%" role="presentation"></div>
    ${i ? `<span class="fstep">${pct(s.n, steps[i - 1].n)}% of the step before</span>` : ''}
  </div>`).join('')}</div>`;
}

// Retention cells: light to dark blue as more of the circles met.
const RAMP = ['#cce3fd', '#b6d5f8', '#9dc8f7', '#84b9f3', '#6aabf1', '#519ced', '#338ced', '#257de0', '#2370cd', '#1b64be', '#1757ac', '#0f4a96', '#0e3d7e'];
function cell(c) {
  if (!c) return '<td class="cell future">·</td>';
  const step = Math.round((c.pct || 0) / 100 * (RAMP.length - 1)), bg = RAMP[step];
  const ink = step >= 7 ? '#ffffff' : '#191919';
  return `<td class="cell" style="background:${bg};color:${ink}" title="${c.n} ${c.n === 1 ? 'circle' : 'circles'} met">${c.pct == null ? '–' : c.pct + '%'}</td>`;
}

function meter(label, used, limit, show) {
  const p = limit ? Math.min(100, (used / limit) * 100) : 0;
  const level = p >= 90 ? 'critical' : p >= 70 ? 'warning' : '';
  const word = p >= 90 ? 'At the limit' : p >= 70 ? 'Getting close' : 'Plenty of room';
  return `<div class="meter"><div class="top-line"><span>${esc(label)}</span><span><b>${show(used)}</b> <span class="small">of ${show(limit)}</span></span></div>
    <div class="track"><div class="fill ${level}" style="width:${Math.max(p, used ? 1 : 0)}%"></div></div>
    <span class="status ${level}"><i aria-hidden="true"></i>${word} (${p < 1 && used ? 'under 1' : Math.round(p)}%)</span></div>`;
}

// ---------- The page ----------

function render() {
  const s = stats, k = s.kpis, g = s.growth, thisW = g[g.length - 1], lastW = g[g.length - 2];
  const setup = s.setup, c = s.cost, inv = s.invites;
  const todo = [
    [setup.adminEmail, 'Your email for the Monday summary and error alerts (ADMIN_EMAIL)'],
    [setup.resend, 'Sending emails (Resend key)'],
    [setup.turnstile, 'Free spam check (Cloudflare Turnstile), optional'],
    [setup.backups, 'Weekly backups to storage (Cloudflare R2), optional'],
  ];
  const allSet = todo.every(t => t[0]);

  app.innerHTML = `
  <section class="hero tight"><div class="row between"><h1>Dashboard</h1>
    <div class="row"><button class="ghost" id="refresh">Refresh</button><button class="ghost" id="out">Sign out</button></div></div>
    <p class="small">Updated ${when(s.at)}. Totals only. Names, emails and private answers never show here.</p></section>

  ${allSet ? '' : `<div class="card"><h3>Setup</h3><div class="checklist">${todo.map(([ok, t]) => `<span class="${ok ? 'done' : 'todo'}">${ok ? '✓' : '○'} ${esc(t)}</span>`).join('')}</div></div>`}

  <div class="tiles">
    ${tile('People in circles', num(k.people), `${num(k.withEmail)} get emails`)}
    ${tile('Circles', num(k.circles), `${num(k.activeCircles30)} met in the last 30 days`)}
    ${tile('Opened Solar Pickle this week', num(k.activePeople7), 'People, last 7 days')}
    ${tile('Hangouts this week', num(k.hangouts7), 'With 2 or more people in')}
    ${tile('Average circle size', num(k.avgCircleSize), `${num(k.places)} places suggested`)}
    ${tile('Sign-up time', s.funnel.medianSetupMinutes == null ? '–' : num(s.funnel.medianSetupMinutes) + ' min', 'Middle time to answer the questions')}
  </div>

  <h2 class="section">Growth</h2>
  <div class="dash">
    <div class="card"><h3>New people each week</h3><p class="small">${lastW ? delta(lastW.newPeople, g[g.length - 3]?.newPeople) : ''}</p>${columnChart('c1', g, 'newPeople', 'new people')}</div>
    <div class="card"><h3>Hangouts each week</h3><p class="small">${lastW ? delta(lastW.hangouts, g[g.length - 3]?.hangouts) : ''}</p>${columnChart('c2', g, 'hangouts', 'hangouts')}</div>
    <div class="card"><h3>People who opened Solar Pickle each week</h3><p class="small">${lastW ? delta(lastW.activePeople, g[g.length - 3]?.activePeople) : ''}</p>${columnChart('c3', g, 'activePeople', 'people')}</div>
    <div class="card"><h3>New circles each week</h3><p class="small">This week so far: ${num(thisW.newCircles)}</p>${columnChart('c4', g, 'newCircles', 'new circles')}</div>
  </div>

  <h2 class="section">Sign-up funnel</h2>
  <p class="sub">Where people drop off. Someone in two circles counts twice here.</p>
  <div class="dash">
    <div class="card"><h3>People</h3>${funnel(s.funnel.people)}</div>
    <div class="card"><h3>Circles</h3>${funnel(s.funnel.circles)}</div>
  </div>

  <h2 class="section">Do circles keep meeting?</h2>
  <p class="sub">Each row is the circles started that week. Each box is the share that met up in that week after starting.</p>
  <div class="card ret"><table>
    <thead><tr><th>Started</th><th>Circles</th>${s.retention.cohorts[0].cells.map((_, i) => `<th style="text-align:center">Wk ${i}</th>`).join('')}</tr></thead>
    <tbody>${s.retention.cohorts.map(co => `<tr><td>${shortDate(co.week)}</td><td>${num(co.circles)}</td>${co.circles ? co.cells.map(cell).join('') : co.cells.map(x => x ? '<td class="cell future">–</td>' : '<td class="cell future">·</td>').join('')}</tr>`).join('')}</tbody>
  </table>
  <p class="small">${s.retention.oldCircles ? `${num(s.retention.stillMeeting)} of ${num(s.retention.oldCircles)} circles started 8+ weeks ago met in the last 3 weeks.` : 'Once circles are 8 weeks old, this shows how many still meet.'}</p></div>

  <h2 class="section">Invites and word of mouth</h2>
  <div class="tiles">
    ${tile('Invite links opened', num(inv.opens), `${num(inv.linksMade)} links made`)}
    ${tile('Joined from a link', num(inv.joins), inv.opens ? `${inv.openToJoin}% of opens` : 'No opens yet')}
    ${tile('Circles that grew', num(inv.circlesThatGrew), 'Added someone after starting')}
    ${tile('Started by word of mouth', num(inv.startedBySomeoneInACircle), `By someone already in a circle. ${num(inv.startedFresh)} by someone new.`)}
    ${tile('Sample circles tried', num(k.demos30), `Last 30 days. ${num(k.demos7)} this week. Left out of every other number.`)}
  </div>
  ${inv.trackedSince ? `<p class="small">Invite opens are counted from ${shortDate(inv.trackedSince)}.</p>` : ''}

  <h2 class="section">Free plan check</h2>
  <p class="sub">Solar Pickle costs $0 while every bar has room. Past a limit, Cloudflare's paid plan is $5 a month and Resend's is $20.</p>
  <div class="card">
    ${meter('Server requests today', c.requestsToday, c.requestsPerDay, num)}
    ${meter('Busiest day (last 40 days)', c.busiestDay, c.requestsPerDay, num)}
    ${c.dbBytes != null ? meter('Database size', c.dbBytes, c.dbLimit, bytes) : ''}
    ${meter('Emails today', c.emailsToday, c.emailsPerDay, num)}
    ${meter('Emails this month', c.emailsMonth, c.emailsPerMonth, num)}
    ${s.backups.on ? meter('Backup storage', c.backupBytes, c.backupLimit, bytes) : ''}
    ${c.emailFailedWeek ? `<span class="status critical"><i aria-hidden="true"></i>${num(c.emailFailedWeek)} emails failed to send this week</span>` : ''}
  </div>

  <div class="dash">
    <div class="card"><h3>Recent errors</h3>
      ${s.errors.length ? `<div class="errs">${s.errors.map(e => `<div class="err"><span class="when">${when(e.at)} · ${esc(e.source)}${e.path ? ' · ' + esc(e.path) : ''}</span><br>${esc(e.message)}</div>`).join('')}</div>` : '<p class="small">Nothing has gone wrong. 🎉</p>'}
    </div>
    <div class="card"><h3>Backups</h3>
      <p class="small">${s.backups.on ? (s.backups.last ? `Last backup: ${esc(s.backups.last)} (${bytes(s.backups.lastBytes)}). Keeping ${num(s.backups.count)}.` : 'The first weekly backup runs early next week.') : 'Cloudflare also keeps 7 days of history you can rewind to. Download a copy any time.'}</p>
      <div class="row"><button class="ghost" id="dl">Download a backup</button>${s.backups.on ? '<button class="ghost" id="bk">Back up now</button>' : ''}</div>
      <p class="small">The file has everyone's details, so keep it somewhere private.</p>
      <h3>Monday summary</h3>
      <p class="small">${setup.adminEmail ? 'Emailed to you every Monday morning.' : 'Add ADMIN_EMAIL to get it.'}</p>
      ${setup.adminEmail ? '<div class="row"><button class="ghost" id="sum">Send it to me now</button></div>' : ''}
    </div>
  </div>`;

  document.querySelectorAll('.chart').forEach(el => drawColumns(el, g));
  document.getElementById('refresh').onclick = load;
  document.getElementById('out').onclick = signOut;
  document.getElementById('dl').onclick = download;
  const bk = document.getElementById('bk');
  if (bk) bk.onclick = async () => { try { const r = await call('/admin/backup', 'POST'); toast(`Backed up (${bytes(r.bytes)}).`); load(); } catch (e) { toast(e.message); } };
  const sum = document.getElementById('sum');
  if (sum) sum.onclick = async () => { try { await call('/admin/test-summary', 'POST'); toast('Sent. Check your email.'); } catch (e) { toast(e.message); } };
}

async function download() {
  try {
    const res = await fetch(API + '/admin/backup', { headers: { 'x-admin-key': key } });
    if (!res.ok) throw new Error('The download didn\'t work.');
    const url = URL.createObjectURL(await res.blob());
    const a = Object.assign(document.createElement('a'), { href: url, download: `hearth-backup-${new Date().toISOString().slice(0, 10)}.json` });
    document.body.appendChild(a); a.click(); a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 5000);
  } catch (e) { toast(e.message); }
}

let resizeT;
window.addEventListener('resize', () => { clearTimeout(resizeT); resizeT = setTimeout(() => { if (stats) document.querySelectorAll('.chart').forEach(el => drawColumns(el, stats.growth)); }, 150); });

load();
