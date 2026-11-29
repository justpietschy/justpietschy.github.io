// Solar Pickle web app. Plain JavaScript, no build step.
// Where the Solar Pickle server lives. Set in index.html; empty means the same website.
const API = (window.HEARTH_API || '').replace(/\/$/, '') + '/hearth/api';
const SLOTS = [
  ['mon_eve', 'Mon', 'evening'], ['tue_eve', 'Tue', 'evening'], ['wed_eve', 'Wed', 'evening'], ['thu_eve', 'Thu', 'evening'],
  ['fri_eve', 'Fri', 'evening'], ['sat_brunch', 'Sat', 'brunch'], ['sat_eve', 'Sat', 'evening'], ['sun_brunch', 'Sun', 'brunch'], ['sun_eve', 'Sun', 'evening'],
];
const slotLabel = id => { const s = SLOTS.find(x => x[0] === id); return s ? `${s[1]} ${s[2]}` : id; };
// Each food gets its own tile color.
const FOOD = [
  ['Mexican', '#f4a259'], ['Thai', '#8cb369'], ['Indian', '#f6c453'], ['Chinese', '#e76f51'], ['Japanese and sushi', '#f28482'],
  ['Ramen', '#e9c46a'], ['Vietnamese', '#84a59d'], ['Korean', '#d1495b'], ['Mediterranean', '#5fa8d3'], ['Italian', '#7fb069'],
  ['Pizza', '#f08a5d'], ['American', '#6d98ba'], ['Brunch', '#f9c784'], ['Pub', '#b07d62'], ['Wine bar', '#9e4770'], ['Cocktail bar', '#5e6ad2'],
];
const FOOD_NAMES = FOOD.map(f => f[0]);
const QUICK = ['Running late', "I'm here", 'Save me a seat'];
const TABS = [['hangout', 'Hangout'], ['circle', 'Circle'], ['spots', 'Spots'], ['you', 'You']];

const app = document.getElementById('app');
const tabsEl = document.getElementById('tabs');
const fab = document.getElementById('fab');
const esc = v => String(v ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const initials = n => esc(String(n).trim().split(/\s+/).map(w => w[0]).join('').slice(0, 2).toUpperCase());
const todayIso = () => { const d = new Date(); return new Date(d.getTime() - d.getTimezoneOffset() * 60000).toISOString().slice(0, 10); };
const dayParts = iso => { const d = new Date(iso + 'T12:00:00'); return { day: d.toLocaleDateString(undefined, { weekday: 'long' }), date: d.toLocaleDateString(undefined, { month: 'short', day: 'numeric' }) }; };
const ago = t => { const m = Math.round((Date.now() - t) / 60000); return m < 1 ? 'just now' : m < 60 ? m + 'm ago' : m < 1440 ? Math.round(m / 60) + 'h ago' : Math.round(m / 1440) + 'd ago'; };
const ICON = {
  hangout: '<circle cx="12" cy="12" r="4"/><path d="M12 2.5v2M12 19.5v2M2.5 12h2M19.5 12h2M5.3 5.3l1.4 1.4M17.3 17.3l1.4 1.4M5.3 18.7l1.4-1.4M17.3 6.7l1.4-1.4"/>',
  circle: '<circle cx="9" cy="9" r="3"/><circle cx="17" cy="10" r="2.5"/><path d="M3 19c.5-3 3-5 6-5s5.5 2 6 5"/><path d="M15 15c2.5 0 4.5 1.5 5 4"/>',
  spots: '<path d="M12 21s-6-5.5-6-10a6 6 0 1 1 12 0c0 4.5-6 10-6 10z"/><circle cx="12" cy="11" r="2.2"/>',
  you: '<circle cx="12" cy="8" r="3.5"/><path d="M5 20c.7-4 3.5-6 7-6s6.3 2 7 6"/>',
};
const icon = k => `<svg viewBox="0 0 24 24" aria-hidden="true">${ICON[k]}</svg>`;

// Each circle's personal key lives only on this device.
const store = {
  get() { try { return JSON.parse(localStorage.getItem('hearth.circles') || '{}'); } catch { return {}; } },
  set(v) { try { localStorage.setItem('hearth.circles', JSON.stringify(v)); } catch {} },
  save(circleId, token, name, demo) { const s = this.get(); s[circleId] = { token, name: name || s[circleId]?.name || 'Your circle', ...((demo || s[circleId]?.demo) ? { demo: true } : {}) }; this.set(s); },
  token(circleId) { return this.get()[circleId]?.token; },
  drop(circleId) { const s = this.get(); delete s[circleId]; this.set(s); },
};
// Unfinished sign-up answers are kept on this device, so leaving the page doesn't lose them.
const drafts = {
  key: () => 'hearth.draft.' + current.circleId,
  load() { try { return JSON.parse(localStorage.getItem(this.key()) || 'null'); } catch { return null; } },
  save(v) { try { localStorage.setItem(this.key(), JSON.stringify(v)); } catch {} },
  clear() { try { localStorage.removeItem(this.key()); } catch {} },
};

function toast(msg) {
  const t = document.getElementById('toast');
  t.textContent = msg; t.hidden = false;
  clearTimeout(toast.t); toast.t = setTimeout(() => { t.hidden = true; }, 3500);
}

async function call(path, { method = 'GET', body, token } = {}) {
  const res = await fetch(API + path, {
    method, headers: { 'content-type': 'application/json', ...(token ? { 'x-hearth-token': token } : {}) },
    body: body ? JSON.stringify(body) : undefined,
  });
  let data = {};
  try { data = await res.json(); } catch {}
  if (!res.ok) throw new Error(data.error || 'Something went wrong. Please try again.');
  return data;
}

// ---------- Behind the scenes: error reports and the "are you a person?" check ----------
// If something breaks on someone's phone, tell Emma's dashboard (never the personal link).
let reported = 0;
function report(message) {
  if (reported++ >= 5) return;
  const where = location.hash.replace(/\/k\/.*/, '/k/…').replace(/#\/c\/[^/]+/, '#/c/…').replace(/#\/join\/.*/, '#/join/…');
  try { fetch(API + '/client-error', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ message: String(message).slice(0, 300), where }), keepalive: true }); } catch {}
}
window.addEventListener('error', e => report((e.message || 'Error') + (e.lineno ? ` (line ${e.lineno})` : '')));
window.addEventListener('unhandledrejection', e => report('Unhandled: ' + (e.reason && e.reason.message || e.reason)));

let configP;
const config = () => (configP ||= call('/config').catch(() => ({})));
// Shows Cloudflare's free check in a form, when it's turned on. Returns a function that gives the answer.
async function personCheck(boxId) {
  const { turnstile } = await config();
  const box = document.getElementById(boxId);
  if (!turnstile || !box) return () => null;
  if (!window.turnstile) await new Promise((ok, no) => {
    const sc = document.createElement('script');
    sc.src = 'https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit';
    sc.onload = ok; sc.onerror = no; document.head.appendChild(sc);
  }).catch(() => {});
  if (!window.turnstile) return () => null;
  const wid = window.turnstile.render(box, { sitekey: turnstile, theme: 'light' });
  return () => { const t = window.turnstile.getResponse(wid); window.turnstile.reset(wid); return t; };
}
const privacyLink = '<p class="small"><a href="/hearth/privacy.html">How Solar Pickle handles your info</a></p>';

// ---------- The solar system: the circle's sun in the middle, each person a planet ----------
// A planet lights up when that person is coming; the sun shines brighter the more people are in.
const PLANET_COLORS = ['#2a9d8f', '#7b61ff', '#3e7cb1', '#6a994e', '#d1495b', '#e9a03b', '#9e4770', '#457b9d', '#5fa8d3', '#8cb369', '#c77dff', '#f08a5d'];
function solarSystem(people, { small = false } = {}) {
  const shown = people.slice(0, 12), extra = people.length - shown.length;
  const W = 360, H = small ? 230 : 300, cx = W / 2, cy = H / 2 + (small ? 0 : 4), rx = 140, ry = small ? 78 : 104, r = small ? 20 : 24;
  const lit = people.filter(p => p.state === 'in').length;
  const share = people.length ? lit / people.length : 0;
  const sunR = (small ? 24 : 30) + share * (small ? 6 : 8);
  const planets = shown.map((p, i) => {
    const a = -Math.PI / 2 + i * 2 * Math.PI / Math.max(shown.length, 1);
    const x = cx + rx * Math.cos(a), y = cy + ry * Math.sin(a);
    const below = Math.sin(a) > -0.35;
    const color = PLANET_COLORS[i % PLANET_COLORS.length];
    const cls = p.state === 'in' ? 'planet in' : p.state === 'out' ? 'planet out' : 'planet';
    const name = esc(String(p.name).length > 10 ? String(p.name).slice(0, 9) + '…' : p.name);
    return `<g class="${cls}" style="--pc:${color}"><circle cx="${x}" cy="${y}" r="${r}"/>${p.me ? `<ellipse class="rings" cx="${x}" cy="${y}" rx="${r + 9}" ry="${r * 0.38}" transform="rotate(-18 ${x} ${y})"/>` : ''}
      <text x="${x}" y="${y + 5}" text-anchor="middle" class="ini">${initials(p.name)}</text>
      <text x="${x}" y="${below ? y + r + 15 : y - r - 7}" text-anchor="middle" class="nm">${p.me ? 'You' : name}</text></g>`;
  }).join('');
  const rays = [...Array(12)].map((_, i) => {
    const a = i * Math.PI / 6, r1 = sunR + 5, r2 = sunR + 11 + share * 6;
    return `<line x1="${(Math.cos(a) * r1).toFixed(1)}" y1="${(Math.sin(a) * r1).toFixed(1)}" x2="${(Math.cos(a) * r2).toFixed(1)}" y2="${(Math.sin(a) * r2).toFixed(1)}"/>`;
  }).join('');
  const stars = [[28, 22], [330, 30], [52, H - 30], [318, H - 22], [180, 12], [12, H / 2], [348, H / 2 + 20], [96, 40], [262, H - 14]]
    .map(([x, y], i) => `<circle class="star" cx="${x}" cy="${y}" r="${i % 3 ? 1.4 : 2}"/>`).join('');
  return `<svg class="solar" viewBox="0 0 ${W} ${H}" role="img" aria-label="${lit} of ${people.length} coming, shown as planets around the sun">
    <defs><radialGradient id="sunglow"><stop offset="0" stop-color="#ffc94d" stop-opacity="${(0.25 + 0.6 * share).toFixed(2)}"/><stop offset="1" stop-color="#ffc94d" stop-opacity="0"/></radialGradient>
      <radialGradient id="sunfill" cx=".4" cy=".38"><stop offset="0" stop-color="#ffe58a"/><stop offset=".6" stop-color="#ffb627"/><stop offset="1" stop-color="#f0782b"/></radialGradient></defs>
    ${stars}
    <ellipse cx="${cx}" cy="${cy}" rx="${rx * 0.72}" ry="${ry * 0.8}" fill="url(#sunglow)"/>
    <ellipse cx="${cx}" cy="${cy}" rx="${rx}" ry="${ry}" class="orbit"/>
    <g class="sun" transform="translate(${cx} ${cy})" style="opacity:${(0.6 + 0.4 * share).toFixed(2)}">
      <g class="rays">${rays}</g>
      <circle r="${sunR.toFixed(1)}" fill="url(#sunfill)"/>
    </g>
    ${planets}
    ${extra > 0 ? `<text x="${cx}" y="${H - 4}" text-anchor="middle" class="nm">+${extra} more</text>` : ''}
  </svg>`;
}

// ---------- Routing ----------
let current = null, poll = null, homeCache = {};
window.addEventListener('hashchange', route);

function chrome({ tabs = false, showFab = false } = {}) {
  tabsEl.hidden = !tabs;
  fab.hidden = !showFab;
  document.body.classList.toggle('has-tabs', tabs);
  if (tabs) {
    tabsEl.innerHTML = TABS.map(([k, l]) => `<a href="#/c/${esc(current.circleId)}/${k}" class="${current.tab === k ? 'on' : ''}" ${current.tab === k ? 'aria-current="page"' : ''}>${icon(k)}<span>${l}</span></a>`).join('');
  }
}

function route() {
  clearInterval(poll);
  closeSheet();
  const h = location.hash.replace(/^#\/?/, '');
  const parts = h.split('/');
  if (parts[0] === 'new') { current = null; chrome(); return newCircle(); }
  if (parts[0] === 'demo') { current = null; chrome(); return tryDemo(); }
  if (parts[0] === 'join' && parts[1]) { current = null; chrome(); return join(parts[1]); }
  if (parts[0] === 'c' && parts[1]) {
    if (parts[2] === 'k' && parts[3]) { store.save(parts[1], parts[3]); history.replaceState(null, '', '#/c/' + parts[1]); }
    const tab = TABS.some(t => t[0] === parts[2]) ? parts[2] : 'hangout';
    return circlePage(parts[1], tab);
  }
  current = null;
  home();
}

// ---------- Home: all your circles ----------
async function home() {
  const mine = Object.entries(store.get());
  chrome({ showFab: mine.length > 0 });
  if (!mine.length) {
    app.innerHTML = `
    <section class="hero"><h1>Keep your standing night with the people you love.</h1>
    <p class="muted">Start a circle, send the link to your friends, and Solar Pickle plans the next hangout so nobody is stuck organizing.</p></section>
    ${solarSystem([{ name: 'You', state: 'in' }, { name: 'Sam', state: 'in' }, { name: 'Priya', state: 'in' }, { name: 'Jo' }, { name: 'Marcus', state: 'in' }], { small: true })}
    <a class="btn wide" href="#/new">Start a circle</a>
    <a class="btn ghost wide" href="#/demo">Try a sample circle first</a>
    <p class="small center">Got an invite? Open the link your friend sent you.</p>`;
    return;
  }
  app.innerHTML = `<section class="hero"><h1>Your circles</h1><p class="muted">Who you're seeing next.</p></section>
    <div class="list" id="circles">${mine.map(([id, c]) => `<a class="ccard" href="#/c/${esc(id)}" id="cc-${esc(id)}"><b>${esc(c.name)}</b><span class="small">Loading…</span></a>`).join('')}</div>
    <a class="btn ghost wide" href="#/new">Start another circle</a>`;
  await Promise.all(mine.map(async ([id, c]) => {
    const el = document.getElementById('cc-' + id);
    try {
      const d = await call('/me/circle', { token: c.token });
      homeCache[id] = d; store.save(id, c.token, d.circle.name);
      const p = d.plan;
      const people = d.members.map(m => ({ name: m.name, state: p ? (p.answers.find(a => a.id === m.id) || {}).answer : null }));
      const out = d.outings[0];
      el.innerHTML = `<div class="row between"><b>${esc(d.circle.name)}</b><span class="small">${d.members.length === 1 ? 'Just you' : d.members.length + ' people'}</span></div>
        ${p ? `<p class="next">${esc(dayParts(p.date).day)} · ${esc(p.time)} · ${esc(p.place.name)}</p>` : `<p class="small">Nothing planned yet</p>`}
        <div class="minis">${people.slice(0, 8).map(x => `<i class="${x.state || ''}">${initials(x.name)}</i>`).join('')}${people.length > 8 ? `<span class="small">+${people.length - 8}</span>` : ''}</div>
        ${out ? `<p class="small flamey">${out.mine ? "You're" : esc(out.name) + ' is'} heading to ${esc(out.place)} ${esc(out.when)}</p>` : ''}`;
    } catch (err) {
      if (c.demo) { store.drop(id); el.remove(); return; } // sample circles clean themselves up
      el.outerHTML = `<div class="ccard"><b>${esc(c.name)}</b><p class="small">${esc(err.message)}</p><button class="link" data-forget="${esc(id)}">Remove from this device</button></div>`;
    }
  }));
  app.querySelectorAll('[data-forget]').forEach(b => b.onclick = () => { store.drop(b.dataset.forget); home(); });
}

function newCircle() {
  app.innerHTML = `<section class="hero"><h1>Start a circle</h1><p class="muted">A circle is a group of friends who already know each other. You'll get a link to send them.</p></section>
  <form class="card" id="f">
    <label class="field">Circle name<input type="text" id="cn" maxlength="60" placeholder="College friends" required></label>
    <label class="field">Your name<input type="text" id="yn" maxlength="40" placeholder="Emma" autocomplete="given-name" required></label>
    <label class="field">Email, for hangout updates (optional)<input type="email" id="em" maxlength="254" autocomplete="email" placeholder="you@example.com"></label>
    <div id="pc"></div>
    <button>Start it</button>
    ${privacyLink}
  </form>`;
  const check = personCheck('pc');
  document.getElementById('f').onsubmit = async e => {
    e.preventDefault();
    const circleName = document.getElementById('cn').value, yourName = document.getElementById('yn').value;
    try {
      const tz = Intl.DateTimeFormat().resolvedOptions().timeZone;
      const hadCircles = Object.keys(store.get()).length > 0;
      const r = await call('/circles', { method: 'POST', body: { circleName, yourName, email: document.getElementById('em').value.trim(), tz, hadCircles, turnstile: (await check)() } });
      store.save(r.circleId, r.token, circleName);
      location.hash = '#/c/' + r.circleId;
    } catch (err) { toast(err.message); }
  };
}

async function join(code) {
  app.innerHTML = '<p class="muted">Opening your invite…</p>';
  let info;
  try { info = await call('/invites/' + encodeURIComponent(code)); }
  catch (err) { app.innerHTML = `<div class="card"><h2>That link didn't work</h2><p>${esc(err.message)}</p></div>`; return; }
  app.innerHTML = `<section class="hero"><h1>Join ${esc(info.circleName)}</h1>
  <p class="muted">${info.needsApproval ? 'Everyone in the circle gets a private yes or no first. You will be in once they all say yes.' : "Solar Pickle plans your circle's hangouts so nobody has to organize. Setting up takes about a minute."}</p></section>
  <form class="card" id="f"><label class="field">Your name<input type="text" id="yn" maxlength="40" autocomplete="given-name" required></label>
  <label class="field">Email, for hangout updates (optional)<input type="email" id="em" maxlength="254" autocomplete="email" placeholder="you@example.com"></label>
  <p class="small">We'll email you when a hangout is planned or booked. Turn it off any time.</p><div id="pc"></div><button>Join</button>${privacyLink}</form>`;
  const check = personCheck('pc');
  document.getElementById('f').onsubmit = async e => {
    e.preventDefault();
    try {
      const r = await call('/invites/' + encodeURIComponent(code), { method: 'POST', body: { yourName: document.getElementById('yn').value, email: document.getElementById('em').value.trim(), turnstile: (await check)() } });
      store.save(r.circleId, r.token, info.circleName);
      location.hash = '#/c/' + r.circleId;
    } catch (err) { toast(err.message); }
  };
}

// A ready-made circle with made-up friends, so anyone can see how Solar Pickle works.
async function tryDemo() {
  const have = Object.entries(store.get()).find(([, c]) => c.demo);
  if (have) {
    try { await call('/me/circle', { token: have[1].token }); location.replace('#/c/' + have[0]); return; }
    catch { store.drop(have[0]); }
  }
  app.innerHTML = '<p class="muted">Setting the table…</p>';
  try {
    const r = await call('/demo', { method: 'POST', body: { today: todayIso(), tz: Intl.DateTimeFormat().resolvedOptions().timeZone } });
    store.save(r.circleId, r.token, r.name, true);
    location.replace('#/c/' + r.circleId);
  } catch (err) { app.innerHTML = `<div class="card"><h2>That didn't work</h2><p>${esc(err.message)}</p><a class="btn" href="#/demo">Try again</a></div>`; }
}

// ---------- A circle ----------
async function circlePage(circleId, tab) {
  const token = store.token(circleId);
  if (!token) {
    chrome();
    app.innerHTML = `<div class="card"><h2>Open your personal link</h2><p>This device doesn't have your key for this circle. Use the personal link you saved, or ask a friend for a new invite.</p><a class="btn ghost" href="#/">Back to your circles</a></div>`;
    return;
  }
  const keep = current && current.circleId === circleId ? current : null;
  current = { circleId, token, data: keep ? keep.data : null, tab, editing: false, inSetup: false };
  if (current.data) render();
  await load();
  // Refresh the hangout every 20 seconds, but never while someone is typing or answering.
  poll = setInterval(() => {
    const typing = document.activeElement && /INPUT|SELECT|TEXTAREA/.test(document.activeElement.tagName);
    if (!document.hidden && current && current.tab === 'hangout' && !current.editing && !current.inSetup && !sheetOpen() && !typing) load(true);
  }, 20000);
}

async function load(quiet) {
  const c = current; if (!c) return;
  try {
    c.data = await call('/me/circle', { token: c.token });
    store.save(c.circleId, c.token, c.data.circle.name);
    homeCache[c.circleId] = c.data;
    render();
  } catch (err) {
    if (!quiet) { chrome(); app.innerHTML = `<div class="card"><h2>We couldn't open this circle</h2><p>${esc(err.message)}</p><a class="btn ghost" href="#/">Back to your circles</a></div>`; }
  }
}

async function act(path, body, method = 'POST', okMsg) {
  try { await call(path, { method, body, token: current.token }); if (okMsg) toast(okMsg); await load(); }
  catch (err) { toast(err.message); }
}

function render() {
  const d = current.data, me = d.me;
  if (me.status === 'pending') {
    chrome();
    app.innerHTML = `<div class="card"><h2>Almost in</h2><p>Everyone in ${esc(d.circle.name)} is getting a private yes or no about adding you. Check back soon.</p></div>`;
    return;
  }
  if (!me.setup_done || current.editing) { if (current.inSetup) return; return setup(); }
  chrome({ tabs: true, showFab: true });
  const head = `<section class="hero tight"><p class="small"><a href="#/">Your circles</a></p><h1>${esc(d.circle.name)}</h1></section>`
    + (d.circle.demo ? `<div class="card calm demo-note"><p><b>This is a sample circle.</b> The friends are made up and nothing you do is sent to anyone. Tap around: say you're in, book the table, or tap Going out.</p><a class="btn" href="#/new">Start a real circle</a></div>` : '');
  const view = { hangout: hangoutTab, circle: circleTab, spots: spotsTab, you: youTab }[current.tab] || hangoutTab;
  app.innerHTML = head + view(d);
  wire();
}

const peopleFor = d => d.members.map(m => ({
  name: m.name, me: m.id === d.me.id,
  state: d.plan ? (d.plan.answers.find(a => a.id === m.id) || {}).answer : null,
}));

function hangoutTab(d) {
  const me = d.me, p = d.plan;
  const alerts = `
  ${d.pendingForMe.length ? `<a class="card calm alert" href="#/c/${esc(current.circleId)}/circle"><b>${d.pendingForMe.length === 1 ? esc(d.pendingForMe[0].name) + ' wants' : d.pendingForMe.length + ' people want'} to join.</b> Answer privately in Circle.</a>` : ''}
  ${me.missed >= 3 ? `<div class="card calm"><p>You've missed the last few get-togethers. Do you still want to be in this circle? No pressure either way, and nobody else sees your answer.</p>
    <div class="row"><button class="teal" id="stay">Yes, keep me in</button><button class="ghost" id="leave2">Leave quietly</button></div></div>` : ''}
  ${d.outings.map(o => `<div class="card outing"><p><b>${o.mine ? "You're" : esc(o.name) + ' is'} heading to ${esc(o.place)} ${esc(o.when)}.</b> ${o.mine ? '' : "Come by if you're around."}</p><p class="small">${esc(ago(o.at))} · disappears at midnight</p></div>`).join('')}`;
  if (!p) {
    return alerts + `<div class="card hot hangout">
      ${solarSystem(peopleFor(d), { small: true })}
      <h2>Get your circle going</h2>
      ${startSteps(d)}
      <button class="teal wide" id="plan">Plan our first hangout</button>
    </div>`;
  }
  const meAns = p.myAnswer, going = p.answers.filter(a => a.answer === 'in').length;
  const out = p.answers.filter(a => a.answer === 'out').map(a => a.name);
  const { day, date } = dayParts(p.date);
  const [latest, ...older] = p.updates;
  return alerts + `<div class="card hot hangout">
    <p class="small">Next hangout</p>
    <div class="bigday">${esc(day)}</div>
    <p class="when2">${esc(date)} · ${esc(p.time)}</p>
    <p class="place">${esc(p.place.name)} <span class="muted">· ${esc(p.place.kind)}</span></p>
    ${solarSystem(peopleFor(d))}
    <p class="center small">${going} coming${out.length ? ` · ${esc(out.join(', '))} can't make it` : ''}</p>
    ${meAns === 'in' ? `<div class="row center-row"><b class="ok">You're in.</b><button class="link" id="ansOut">I can't make it anymore</button></div>`
      : meAns === 'out' ? `<div class="row center-row"><span>You can't make this one.</span><button class="link" id="ansIn">Actually, I'm in</button></div>`
      : `<div class="two"><button id="ansIn">I'm in</button><button class="ghost" id="ansOut">Can't make it</button></div>`}
    ${bookLine(p)}
    ${meAns === 'in' ? `<div class="row center-row">${QUICK.map(q => `<button class="ghost sm" data-q="${esc(q)}">${esc(q)}</button>`).join('')}</div>` : ''}
    ${latest ? `<div class="updates"><p><time>${esc(ago(latest.at))}</time>${esc(latest.text)}</p>${older.slice(0, 4).map(u => `<p class="old"><time>${esc(ago(u.at))}</time>${esc(u.text)}</p>`).join('')}</div>` : ''}
    <details><summary>How Solar Pickle picked this</summary><div class="log">${p.log.map(l => `<p>${esc(l)}</p>`).join('')}</div></details>
  </div>
  <button class="ghost wide" id="plan">Plan the next hangout</button>
  <p class="small center">Use this after the hangout, or if plans change.</p>`;
}

function startSteps(d) {
  const ready = d.members.filter(m => m.ready).length, others = d.members.length - 1, id = esc(current.circleId);
  const steps = [
    [others > 0, 'Invite your friends', others ? `${others} ${others === 1 ? 'friend has' : 'friends have'} joined` : "You're the only one here so far", `#/c/${id}/circle`],
    [d.places.length > 0, 'Add a few places you like', d.places.length ? `${d.places.length} ${d.places.length === 1 ? 'place' : 'places'} added` : 'Anyone in the circle can add them', `#/c/${id}/spots`],
    [false, 'Plan your first hangout', ready > 1 && d.places.length ? 'Ready when you are' : `${ready} of ${d.members.length} have set their free times`, null],
  ];
  return `<div class="steps-list">${steps.map(([done, title, note, href], i) => `<${href ? `a href="${href}"` : 'div'} class="step ${done ? 'done' : ''}">
    <i>${done ? '✓' : i + 1}</i><div><b>${title}</b><div class="small">${esc(note)}</div></div>${href ? '<span class="chev">›</span>' : ''}</${href ? 'a' : 'div'}>`).join('')}</div>`;
}

function bookLine(p) {
  if (p.book.state === 'booked') return `<p class="center"><b class="ok">Booked by ${p.book.byMe ? 'you' : esc(p.book.by)} ✓</b></p>`;
  if (p.book.state === 'walkin') return `<p class="center"><b>Walk-in only.</b> Nothing to book, just show up.</p>`;
  if (p.book.state === 'claimed') return p.book.byMe
    ? `<div class="card calm"><p><b>You're booking it.</b> ${p.place.link ? `<a href="${esc(p.place.link)}" target="_blank" rel="noopener">Open ${esc(p.place.name)}'s website</a>, then` : 'Call or book online, then'} come back and confirm.</p>
       <label class="field">Booked time<input type="text" id="btime" value="${esc(p.time)}" placeholder="7:00pm"></label>
       <div class="row"><button class="teal" id="bdone">It's booked</button><button class="ghost" id="bfull">Couldn't get a table</button></div></div>`
    : `<p class="small center">${esc(p.book.by)} is booking the table.</p>`;
  return p.canBook
    ? `<div class="row center-row"><span class="small">Not booked yet.</span><button class="link" id="bclaim">Book it</button><button class="link" id="bwalk">It's walk-in only</button></div>`
    : `<p class="small center">Not booked yet.${p.myAnswer === 'in' ? '' : ' Only people who are coming can book it.'}</p>`;
}

function circleTab(d) {
  const c = d.circle, lonely = d.members.length < 3;
  return `
  ${d.pendingForMe.map(x => `<div class="card calm"><p><b>${esc(x.name)}</b> wants to join. Your answer is private, and nobody learns who said no.</p>
    <div class="row"><button class="teal" data-vote="yes" data-id="${esc(x.id)}">Yes, add them</button><button class="ghost" data-vote="no" data-id="${esc(x.id)}">No</button></div></div>`).join('')}
  <div class="card${lonely ? ' calm' : ''}"><h3>Invite friends</h3>
    <p class="small">${d.startInvite ? 'For the first 3 days, anyone with the link joins right away. There is no limit on how many people can join.' : 'Your circle has started, so everyone gets a private yes or no before someone new joins.'}</p>
    <div id="inviteBox"></div><button class="${lonely ? 'teal' : 'ghost'}" id="invite">Get the invite link</button></div>
  <div class="card"><h3>${d.members.length === 1 ? 'Just you so far' : d.members.length + ' people'}${d.hangouts ? ` · ${d.hangouts} ${d.hangouts === 1 ? 'hangout' : 'hangouts'}` : ''}</h3>
    <div class="people">${d.members.map(m => `<div class="person"><i>${initials(m.name)}</i><div><b>${m.id === d.me.id ? 'You' : esc(m.name)}</b><div class="small">${m.ready ? 'Ready' : "Hasn't set free times yet"}</div></div></div>`).join('')}</div></div>
  <div class="card"><h3>Circle settings</h3>
  <label class="field">Standing night<select id="st"><option value="none">No set night</option>${SLOTS.map(([id]) => `<option value="${id}" ${c.standing === id ? 'selected' : ''}>Most ${esc(slotLabel(id))}s</option>`).join('')}</select></label>
  <label class="field">Where we go<select id="sy"><option value="mix">Mix it up</option><option value="keep" ${c.style === 'keep' ? 'selected' : ''}>Keep our spot</option></select></label>
  <label class="field">Our spot<select id="fv"><option value="">Choose a place</option>${d.places.map(p => `<option value="${esc(p.id)}" ${c.fav_place === p.id ? 'selected' : ''}>${esc(p.name)}</option>`).join('')}</select></label>
  <button class="ghost" id="saveSettings">Save settings</button></div>`;
}

// The questions about a place, used both to add one and to fix one.
function placeFields(p = {}, x = 'p') {
  const sel = (v, x) => (v === x ? ' selected' : '');
  return `<label class="field">Name<input type="text" id="${x}n" maxlength="60" placeholder="Bangkok Basil" value="${esc(p.name || '')}" required></label>
    <label class="field">Kind of food<select id="${x}k">${FOOD_NAMES.map(f => `<option${sel(p.kind, f)}>${esc(f)}</option>`).join('')}</select></label>
    <label class="field">Open for<select id="${x}h"><option value="both"${sel(p.hours, 'both')}>Evenings and brunch</option><option value="evenings"${sel(p.hours, 'evenings')}>Evenings</option><option value="brunch"${sel(p.hours, 'brunch')}>Brunch</option></select></label>
    <div class="chips">
      <label class="chip"><input type="checkbox" id="${x}bar"${p.is_bar ? ' checked' : ''}>Mostly a bar</label>
      <label class="chip"><input type="checkbox" id="${x}step"${p.step_free === false ? '' : ' checked'}>Step-free entrance</label>
      <label class="chip"><input type="checkbox" id="${x}gf"${p.gluten_free === false ? '' : ' checked'}>Gluten-free options</label>
    </div>
    <label class="field">Website (optional)<input type="url" id="${x}l" placeholder="https://" value="${esc(p.link || '')}"></label>`;
}
const placeAnswers = (x = 'p') => {
  const $ = id => document.getElementById(x + id.slice(1));
  return { name: $('pn').value, kind: $('pk').value, hours: $('ph').value, is_bar: $('pbar').checked, step_free: $('pstep').checked, gluten_free: $('pgf').checked, link: $('pl').value.trim() };
};

function spotsTab(d) {
  const color = k => (FOOD.find(f => f[0] === k) || [0, '#ccc'])[1];
  return `<div class="card"><h3>Your spots</h3>
  <p class="small">Anyone can add a place. New suggestions get picked first. Tap a place to fix it.</p>
  <div>${d.places.length ? d.places.map(p => `<button type="button" class="place-row" data-place="${esc(p.id)}" aria-label="Edit ${esc(p.name)}"><span class="dot" style="background:${color(p.kind)}"></span><div><b>${esc(p.name)}</b><div class="small">${esc(p.kind)} · ${p.hours === 'both' ? 'evenings and brunch' : esc(p.hours)}${p.suggested_by ? ` · added by ${esc(p.suggested_by)}` : ''}</div></div>${p.visits ? `<span class="small">${p.visits}×</span>` : ''}<span class="edit-hint" aria-hidden="true">Edit</span></button>`).join('') : '<p class="muted">No places yet. Add the first one below.</p>'}</div></div>
  <form class="card" id="pf"><h3>Add a place</h3>
    ${placeFields()}
    <button>Add place</button>
  </form>`;
}

function openPlace(place) {
  const inPlan = current.data.plan && current.data.plan.place && current.data.plan.place.id === place.id;
  sheetEl.innerHTML = `<div class="sheet-card" role="dialog" aria-modal="true" aria-labelledby="eph">
    <div class="row between"><h2 id="eph">Fix this place</h2><button class="link" id="eclose">Close</button></div>
    <form id="epf" style="display:flex;flex-direction:column;gap:12px">
      ${placeFields(place, 'e')}
      <button>Save changes</button>
    </form>
    ${inPlan ? '<p class="small center">This is where the current hangout is, so it can be removed after the next plan.</p>' : '<button class="ghost danger" id="eremove">Remove this place</button>'}
  </div>`;
  sheetEl.hidden = false; document.body.classList.add('locked');
  document.getElementById('eclose').onclick = closeSheet;
  sheetEl.onclick = e => { if (e.target === sheetEl) closeSheet(); };
  document.getElementById('epf').onsubmit = async e => {
    e.preventDefault();
    const body = placeAnswers('e');
    closeSheet();
    await act('/places/' + place.id, body, 'PUT', 'Saved.');
  };
  const rm = document.getElementById('eremove');
  if (rm) rm.onclick = async () => {
    if (!window.confirm(`Remove ${place.name} from your spots?`)) return;
    closeSheet();
    await act('/places/' + place.id, null, 'DELETE', 'Removed.');
  };
}

function youTab(d) {
  const me = d.me;
  return `<div class="card"><h3>${esc(me.name)}</h3>
    <p class="small">Usually free: ${me.avail.length ? esc(me.avail.map(slotLabel).join(', ')) : 'no times set'}.</p>
    <p class="small">Likes: ${me.likes.length === FOOD_NAMES.length ? 'everything' : me.likes.length ? esc(me.likes.join(', ')) : 'nothing picked yet'}.</p>
    <button class="ghost" id="edit">Change my free times and answers</button></div>
  <form class="card" id="ef"><h3>Email updates</h3>
    <label class="field">Email<input type="email" id="eme" maxlength="254" autocomplete="email" value="${esc(me.email)}" placeholder="you@example.com"></label>
    <label class="chip"><input type="checkbox" id="emon" ${me.email_on ? 'checked' : ''}>Email me about new hangouts, bookings and reminders</label>
    <button class="ghost">Save</button></form>
  <div class="card"><h3>Use Solar Pickle on another device</h3>
    <p class="small">This is your personal link. Keep it private, since anyone with it can act as you.</p>
    <div class="code">${esc(location.origin + location.pathname + '#/c/' + current.circleId + '/k/' + current.token)}</div>
    <button class="ghost" id="copyKey">Copy my personal link</button></div>
  <div class="card"><h3>Leave this circle</h3><p class="small">Leaving is quiet. The others just see you're no longer in the circle.</p><button class="ghost" id="leave">Leave this circle</button></div>
  <div class="card"><h3>Delete everything about me</h3>
    <p class="small">Removes your name, email, answers and private needs from every circle on this device, for good. Hangout notes that mention you will say "Someone" instead.</p>
    <button class="ghost danger" id="wipe">Delete everything about me</button>
    ${privacyLink}</div>`;
}

function wire() {
  const $ = id => document.getElementById(id);
  const on = (id, fn) => { const el = $(id); if (el) el.onclick = fn; };
  app.querySelectorAll('[data-vote]').forEach(b => b.onclick = () => act('/approvals/' + b.dataset.id, { vote: b.dataset.vote }, 'POST', 'Thanks. Your answer is private.'));
  app.querySelectorAll('[data-q]').forEach(b => b.onclick = () => act('/plan/message', { text: b.dataset.q }, 'POST', 'Sent to everyone.'));
  on('stay', () => act('/me/stay', {}, 'POST', "Got it. You're staying."));
  on('plan', () => { if (current.data.plan && !window.confirm('Plan the next hangout? This closes the current plan for everyone.')) return; act('/plans', { today: todayIso() }, 'POST', 'New plan sent to everyone.'); });
  on('ansIn', () => act('/plan/answer', { answer: 'in' }, 'POST', "You're in."));
  on('ansOut', () => act('/plan/answer', { answer: 'out' }, 'POST', 'No problem. Your circle knows.'));
  on('bclaim', () => act('/plan/book', { action: 'claim' }, 'POST', "You're booking it. Confirm once it's done."));
  on('bwalk', () => act('/plan/book', { action: 'walkin' }));
  on('bdone', () => act('/plan/book', { action: 'done', time: $('btime').value.trim().toLowerCase().replace(/\s+/g, '') }, 'POST', 'Booked. Everyone knows.'));
  on('bfull', () => act('/plan/book', { action: 'release' }, 'POST', 'Anyone coming can try now.'));
  on('edit', () => { current.editing = true; render(); });
  on('invite', async () => {
    try {
      const r = await call('/invites', { method: 'POST', token: current.token });
      const link = location.origin + location.pathname + '#/join/' + r.code;
      $('inviteBox').innerHTML = `<div class="code">${esc(link)}</div><p class="small" style="margin-top:6px">${r.needsApproval ? 'Everyone gets a private yes or no before they join. ' : ''}Works for 3 days.</p>`;
      $('invite').textContent = navigator.share ? 'Share the link' : 'Copy the link';
      $('invite').onclick = async () => {
        if (navigator.share) { try { await navigator.share({ title: 'Join ' + current.data.circle.name + ' on Solar Pickle', url: link }); } catch {} }
        else { try { await navigator.clipboard.writeText(link); toast('Link copied.'); } catch { toast('Select the link above and copy it.'); } }
      };
    } catch (err) { toast(err.message); }
  });
  on('copyKey', async () => { try { await navigator.clipboard.writeText(location.origin + location.pathname + '#/c/' + current.circleId + '/k/' + current.token); toast('Copied. Keep it private.'); } catch { toast('Select the link above and copy it.'); } });
  const leave = async () => {
    if (!window.confirm('Leave this circle? You can rejoin with a new invite.')) return;
    try { await call('/me/leave', { method: 'POST', token: current.token }); store.drop(current.circleId); location.hash = '#/'; toast("You've left the circle."); }
    catch (err) { toast(err.message); }
  };
  on('leave', leave); on('leave2', leave);
  on('wipe', async () => {
    const n = Object.keys(store.get()).length;
    if (!window.confirm(`Delete everything about you from ${n === 1 ? 'this circle' : `all ${n} circles on this device`}? This can't be undone.`)) return;
    try {
      await call('/me/delete', { method: 'POST', body: { tokens: Object.values(store.get()).map(c => c.token) } });
      try { Object.keys(localStorage).filter(k => k.startsWith('hearth.')).forEach(k => localStorage.removeItem(k)); } catch {}
      location.hash = '#/'; toast('Everything about you is deleted.');
    } catch (err) { toast(err.message); }
  });
  on('saveSettings', () => act('/circle', { standing: $('st').value, style: $('sy').value, fav_place: $('fv').value || null }, 'PUT', 'Settings saved.'));
  const ef = $('ef');
  if (ef) ef.onsubmit = e => { e.preventDefault(); act('/me/email', { email: $('eme').value.trim(), email_on: $('emon').checked }, 'PUT', 'Email settings saved.'); };
  const pf = $('pf');
  if (pf) pf.onsubmit = e => { e.preventDefault(); act('/places', placeAnswers(), 'POST', 'Place added.'); };
  app.querySelectorAll('[data-place]').forEach(b => b.onclick = () => {
    const place = current.data.places.find(p => p.id === b.dataset.place);
    if (place) openPlace(place);
  });
}

// ---------- Sign-up: one question per screen, big tiles ----------
function setup() {
  const me = current.data.me;
  current.inSetup = true;
  chrome();
  const saved = drafts.load();
  let step = saved && Number.isInteger(saved.step) ? Math.min(Math.max(saved.step, 0), 2) : 0;
  const draft = saved && saved.draft ? saved.draft
    : { avail: [...me.avail], likes: [...me.likes], under21: me.under21, step_free: me.step_free, gluten_free: me.gluten_free, name: me.name };
  const tile = (name, value, label, sub, checked, style = '') =>
    `<label class="tile" style="${style}"><input type="checkbox" name="${name}" value="${esc(value)}" ${checked ? 'checked' : ''}><span>${label}</span>${sub ? `<small>${sub}</small>` : ''}</label>`;
  const steps = [
    () => `<h1>When are you usually free?</h1><p class="muted">Tap the times that often work. Your reasons for the rest stay private.</p>
      <div class="tiles three">${SLOTS.map(([id, d, part]) => tile('av', id, d, part, draft.avail.includes(id))).join('')}</div>`,
    () => `<h1>What do you like?</h1><p class="muted">Solar Pickle picks places the most people coming will enjoy.</p>
      <label class="tile all"><input type="checkbox" id="lkAll" ${draft.likes.length === FOOD.length ? 'checked' : ''}><span>I like it all</span></label>
      <div class="tiles">${FOOD.map(([f, c]) => tile('lk', f, esc(f), '', draft.likes.includes(f), `--tile:${c}`)).join('')}</div>`,
    () => `<h1>A few private questions</h1><p class="muted">Only Solar Pickle uses these, to rule out places that won't work for you. Your circle never sees your answers.</p>
      <div class="tiles one">
      <label class="tile"><input type="checkbox" id="q21" ${draft.under21 ? 'checked' : ''}><span>I'm under 21, so no bars</span></label>
      <label class="tile"><input type="checkbox" id="qstep" ${draft.step_free ? 'checked' : ''}><span>I need step-free or wheelchair access</span></label>
      <label class="tile"><input type="checkbox" id="qgf" ${draft.gluten_free ? 'checked' : ''}><span>I need gluten-free options</span></label>
      <label class="tile"><input type="checkbox" id="qnone" ${!draft.under21 && !draft.step_free && !draft.gluten_free ? 'checked' : ''}><span>None of these</span></label></div>`,
  ];
  const keep = () => {
    if (step === 0) draft.avail = [...app.querySelectorAll('[name=av]:checked')].map(x => x.value);
    if (step === 1) draft.likes = [...app.querySelectorAll('[name=lk]:checked')].map(x => x.value);
    if (step === 2) { draft.under21 = document.getElementById('q21').checked; draft.step_free = document.getElementById('qstep').checked; draft.gluten_free = document.getElementById('qgf').checked; }
    drafts.save({ step, draft });
  };
  const show = () => {
    app.innerHTML = `<div class="setup"><div class="row between"><span class="small">${esc(current.data.circle.name)} · ${step + 1} of ${steps.length}</span>${current.editing ? '<button class="link" id="cancel">Cancel</button>' : ''}</div>
    <div class="steps">${steps.map((_, i) => `<i class="${i <= step ? 'on' : ''}"></i>`).join('')}</div>
    <div class="q">${steps[step]()}</div>
    <div class="bar">${step ? '<button class="ghost" id="back">Back</button>' : '<span></span>'}<button id="next">${step < steps.length - 1 ? 'Next' : 'Done'}</button></div></div>`;
    const back = document.getElementById('back'), cancel = document.getElementById('cancel');
    if (back) back.onclick = () => { keep(); step--; drafts.save({ step, draft }); show(); };
    if (cancel) cancel.onclick = () => { drafts.clear(); current.editing = false; current.inSetup = false; render(); };
    app.querySelector('.q').addEventListener('change', keep);
    const all = document.getElementById('lkAll');
    if (all) {
      const boxes = [...app.querySelectorAll('[name=lk]')];
      all.onchange = () => boxes.forEach(b => { b.checked = all.checked; });
      boxes.forEach(b => b.onchange = () => { all.checked = boxes.every(x => x.checked); });
    }
    const none = document.getElementById('qnone');
    if (none) {
      const qs = ['q21', 'qstep', 'qgf'].map(id => document.getElementById(id));
      none.onchange = () => { if (none.checked) qs.forEach(q => { q.checked = false; }); };
      qs.forEach(q => q.onchange = () => { if (q.checked) none.checked = false; else if (qs.every(x => !x.checked)) none.checked = true; });
    }
    document.getElementById('next').onclick = async () => {
      keep();
      if (step === 0 && !draft.avail.length) return toast('Pick at least one time.');
      if (step < steps.length - 1) { step++; drafts.save({ step, draft }); window.scrollTo(0, 0); return show(); }
      try {
        await call('/me', { method: 'PUT', body: draft, token: current.token });
        drafts.clear(); current.editing = false; current.inSetup = false; toast('All set. Your agent knows what works for you.'); await load();
      } catch (err) { toast(err.message); }
    };
  };
  show();
}

// ---------- Going out now ----------
const sheetEl = document.getElementById('sheet');
const sheetOpen = () => !sheetEl.hidden;
function closeSheet() { sheetEl.hidden = true; sheetEl.innerHTML = ''; document.body.classList.remove('locked'); }
fab.onclick = openGoingOut;

function openGoingOut() {
  const mine = Object.entries(store.get());
  const spots = [...new Set(Object.values(homeCache).flatMap(d => (d.places || []).map(p => p.name)))];
  const times = [];
  const t = new Date(); t.setSeconds(0, 0); t.setMinutes(t.getMinutes() < 30 ? 30 : 60);
  for (let i = 0; i < 8; i++) {
    if (t.getDate() !== new Date().getDate() || t.getHours() >= 23) break;
    times.push(t.toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit' }).replace(' ', '').toLowerCase());
    t.setMinutes(t.getMinutes() + 30);
  }
  sheetEl.innerHTML = `<div class="sheet-card" role="dialog" aria-modal="true" aria-labelledby="goh">
    <div class="row between"><h2 id="goh">Heading out?</h2><button class="link" id="gclose">Close</button></div>
    <p class="muted">Tell your circles where you'll be. No planning, and nobody has to reply.</p>
    <form id="gf" style="display:flex;flex-direction:column;gap:12px">
      <label class="field">Where<input type="text" id="gp" maxlength="60" list="gspots" placeholder="The Copper Pig" required></label>
      <datalist id="gspots">${spots.map(s => `<option value="${esc(s)}">`).join('')}</datalist>
      <label class="field">When<select id="gw"><option value="now">Right now</option>${times.map(x => `<option value="at ${x}">${x}</option>`).join('')}</select></label>
      <div><span class="lab">Tell these circles</span><div class="tiles one">${mine.map(([id, c]) => `<label class="tile"><input type="checkbox" name="gc" value="${esc(id)}" ${current && current.circleId === id ? 'checked' : ''}><span>${esc(c.name)}</span></label>`).join('')}</div></div>
      <button>Let them know</button>
      <p class="small center">It disappears at midnight.</p>
    </form></div>`;
  sheetEl.hidden = false; document.body.classList.add('locked');
  document.getElementById('gclose').onclick = closeSheet;
  sheetEl.onclick = e => { if (e.target === sheetEl) closeSheet(); };
  document.getElementById('gf').onsubmit = async e => {
    e.preventDefault();
    const ids = [...sheetEl.querySelectorAll('[name=gc]:checked')].map(x => x.value);
    if (!ids.length) return toast('Pick at least one circle.');
    const midnight = new Date(); midnight.setHours(23, 59, 59, 0);
    try {
      const r = await call('/outings', { method: 'POST', body: { tokens: ids.map(id => store.token(id)), place: document.getElementById('gp').value.trim(), when: document.getElementById('gw').value, expiresAt: midnight.getTime() } });
      closeSheet();
      toast(r.told ? `Told ${r.told} ${r.told === 1 ? 'person' : 'people'}.` : 'Sent.');
      if (current) load(); else home();
    } catch (err) { toast(err.message); }
  };
  setTimeout(() => document.getElementById('gp').focus(), 50);
}
document.addEventListener('keydown', e => { if (e.key === 'Escape' && sheetOpen()) closeSheet(); });

route();
