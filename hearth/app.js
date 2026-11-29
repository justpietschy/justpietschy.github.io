// Hearth web app. Plain JavaScript, no build step.
// Where the Hearth server lives. Set in index.html; empty means the same website.
const API = (window.HEARTH_API || '').replace(/\/$/, '') + '/hearth/api';
const SLOTS = [
  ['mon_eve', 'Mon evening'], ['tue_eve', 'Tue evening'], ['wed_eve', 'Wed evening'], ['thu_eve', 'Thu evening'],
  ['fri_eve', 'Fri evening'], ['sat_brunch', 'Sat brunch'], ['sat_eve', 'Sat evening'], ['sun_brunch', 'Sun brunch'], ['sun_eve', 'Sun evening'],
];
const SLOT_DAY = { mon_eve: 'Monday', tue_eve: 'Tuesday', wed_eve: 'Wednesday', thu_eve: 'Thursday', fri_eve: 'Friday', sat_brunch: 'Saturday', sat_eve: 'Saturday', sun_brunch: 'Sunday', sun_eve: 'Sunday' };
const FOOD = ['Mexican', 'Thai', 'Indian', 'Chinese', 'Japanese and sushi', 'Ramen', 'Vietnamese', 'Korean', 'Mediterranean', 'Italian', 'Pizza', 'American', 'Brunch', 'Pub', 'Wine bar', 'Cocktail bar'];
const QUICK = ['Running late', "I'm here", 'Save me a seat'];

const app = document.getElementById('app');
const esc = v => String(v ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const initials = n => esc(String(n).trim().split(/\s+/).map(w => w[0]).join('').slice(0, 2).toUpperCase());
const todayIso = () => { const d = new Date(); return new Date(d.getTime() - d.getTimezoneOffset() * 60000).toISOString().slice(0, 10); };
const niceDate = iso => new Date(iso + 'T12:00:00').toLocaleDateString(undefined, { weekday: 'long', month: 'short', day: 'numeric' });
const ago = t => { const m = Math.round((Date.now() - t) / 60000); return m < 1 ? 'now' : m < 60 ? m + 'm ago' : m < 1440 ? Math.round(m / 60) + 'h ago' : Math.round(m / 1440) + 'd ago'; };

// Each circle's personal key lives only on this device.
const store = {
  get() { try { return JSON.parse(localStorage.getItem('hearth.circles') || '{}'); } catch { return {}; } },
  set(v) { try { localStorage.setItem('hearth.circles', JSON.stringify(v)); } catch {} },
  save(circleId, token, name) { const s = this.get(); s[circleId] = { token, name: name || s[circleId]?.name || 'Your circle' }; this.set(s); },
  token(circleId) { return this.get()[circleId]?.token; },
  drop(circleId) { const s = this.get(); delete s[circleId]; this.set(s); },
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

// ---------- Routing ----------
let current = null, poll = null;
window.addEventListener('hashchange', route);
route();

function route() {
  clearInterval(poll); current = null;
  const h = location.hash.replace(/^#\/?/, '');
  const parts = h.split('/');
  if (parts[0] === 'new') return newCircle();
  if (parts[0] === 'join' && parts[1]) return join(parts[1]);
  if (parts[0] === 'c' && parts[1]) {
    if (parts[2] === 'k' && parts[3]) { store.save(parts[1], parts[3]); history.replaceState(null, '', '#/c/' + parts[1]); }
    return circlePage(parts[1]);
  }
  home();
}

// ---------- Home ----------
function home() {
  const mine = Object.entries(store.get());
  app.innerHTML = `
  <section class="hero"><h1>Keep your standing night with the people you love.</h1>
  <p class="muted">Start a circle, send the link to your friends, and Hearth plans the next hangout so nobody is stuck organizing.</p></section>
  ${mine.length ? `<div class="card"><h2>Your circles</h2>${mine.map(([id, c]) => `<a class="btn ghost" style="color:var(--ink);border:1px solid var(--line);background:transparent" href="#/c/${esc(id)}">${esc(c.name)}</a>`).join('')}</div>` : ''}
  <a class="btn" href="#/new">Start a circle</a>
  <p class="small">Got an invite? Open the link your friend sent you.</p>`;
}

function newCircle() {
  app.innerHTML = `<section class="hero"><h1>Start a circle</h1><p class="muted">A circle is a group of friends who already know each other. You'll get a link to send them.</p></section>
  <form class="card" id="f">
    <label class="field">Circle name<input type="text" id="cn" maxlength="60" placeholder="College friends" required></label>
    <label class="field">Your name<input type="text" id="yn" maxlength="40" placeholder="Emma" autocomplete="given-name" required></label>
    <label class="field">Email, for hangout updates (optional)<input type="email" id="em" maxlength="254" autocomplete="email" placeholder="you@example.com"></label>
    <button>Start it</button>
  </form>`;
  document.getElementById('f').onsubmit = async e => {
    e.preventDefault();
    const circleName = document.getElementById('cn').value, yourName = document.getElementById('yn').value;
    try {
      const tz = Intl.DateTimeFormat().resolvedOptions().timeZone;
      const r = await call('/circles', { method: 'POST', body: { circleName, yourName, email: document.getElementById('em').value.trim(), tz } });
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
  <p class="muted">${info.needsApproval ? 'Everyone in the circle gets a private yes or no first. You will be in once they all say yes.' : "Your friends' agents will start planning as soon as you set your free times."}</p></section>
  <form class="card" id="f"><label class="field">Your name<input type="text" id="yn" maxlength="40" autocomplete="given-name" required></label><label class="field">Email, for hangout updates (optional)<input type="email" id="em" maxlength="254" autocomplete="email" placeholder="you@example.com"></label><p class="small">We'll email you when a hangout is planned or booked. Turn it off any time.</p><button>Join</button></form>`;
  document.getElementById('f').onsubmit = async e => {
    e.preventDefault();
    try {
      const r = await call('/invites/' + encodeURIComponent(code), { method: 'POST', body: { yourName: document.getElementById('yn').value, email: document.getElementById('em').value.trim() } });
      store.save(r.circleId, r.token, info.circleName);
      location.hash = '#/c/' + r.circleId;
    } catch (err) { toast(err.message); }
  };
}

// ---------- Circle ----------
async function circlePage(circleId) {
  const token = store.token(circleId);
  if (!token) {
    app.innerHTML = `<div class="card"><h2>Open your personal link</h2><p>This device doesn't have your key for this circle. Use the personal link you saved, or ask a friend for a new invite.</p><a class="btn ghost" href="#/" style="color:var(--ink);background:transparent;border:1px solid var(--line)">Back home</a></div>`;
    return;
  }
  current = { circleId, token, data: null, editing: false };
  await load();
  poll = setInterval(() => { if (!document.hidden && current && !current.editing && !current.inSetup) load(true); }, 20000);
}

async function load(quiet) {
  const c = current; if (!c) return;
  try {
    c.data = await call('/me/circle', { token: c.token });
    store.save(c.circleId, c.token, c.data.circle.name);
    render();
  } catch (err) {
    if (!quiet) app.innerHTML = `<div class="card"><h2>We couldn't open this circle</h2><p>${esc(err.message)}</p></div>`;
  }
}

async function act(path, body, method = 'POST', okMsg) {
  try { await call(path, { method, body, token: current.token }); if (okMsg) toast(okMsg); await load(); }
  catch (err) { toast(err.message); }
}

function render() {
  const d = current.data, me = d.me;
  if (me.status === 'pending') {
    app.innerHTML = `<div class="card"><h2>Almost in</h2><p>Everyone in ${esc(d.circle.name)} is getting a private yes or no about adding you. Check back soon.</p></div>`;
    return;
  }
  if (!me.setup_done || current.editing) { if (current.inSetup) return; return setup(); }
  const p = d.plan;
  app.innerHTML = `
  <section class="hero"><h1>${esc(d.circle.name)}</h1>
    <p class="muted">${d.members.length === 1 ? 'Just you so far' : `${d.members.length} people`}${d.hangouts ? ` · ${d.hangouts} ${d.hangouts === 1 ? 'hangout' : 'hangouts'} so far` : ''}</p></section>
  ${d.pendingForMe.map(x => `<div class="card calm"><p><b>${esc(x.name)}</b> wants to join. Your answer is private, and nobody learns who said no.</p>
    <div class="row"><button class="teal" data-vote="yes" data-id="${esc(x.id)}">Yes, add them</button><button class="ghost" data-vote="no" data-id="${esc(x.id)}">No</button></div></div>`).join('')}
  ${me.missed >= 3 ? `<div class="card calm"><p>You've missed the last few get-togethers. Do you still want to be in this circle? No pressure either way, and nobody else sees your answer.</p>
    <div class="row"><button class="teal" id="stay">Yes, keep me in</button><button class="ghost" id="leave2">Leave quietly</button></div></div>` : ''}
  ${p ? `${planCard(p, d)}
  <button class="ghost wide" id="plan">Plan the next hangout</button>
  <p class="small" style="margin-top:-8px">Use this after the hangout, or if plans change. It closes the current plan.</p>
  ${inviteCard(d)}
  ${placesCard(d)}` : `${startCard(d)}
  ${inviteCard(d)}
  ${placesCard(d)}
  <button class="teal wide" id="plan">Plan our first hangout</button>`}
  ${settingsCard(d)}
  <div class="card"><h3>You</h3>
    <p class="small">Free: ${me.avail.length ? esc(me.avail.map(s => SLOTS.find(x => x[0] === s)[1]).join(', ')) : 'no times set'}.</p>
    <div class="row"><button class="ghost" id="edit">Change my free times and answers</button></div>
    <details><summary>Email updates${me.email && me.email_on ? ': on' : ': off'}</summary>
    <form id="ef" style="display:flex;flex-direction:column;gap:10px;margin-top:10px">
      <label class="field">Email<input type="email" id="eme" maxlength="254" autocomplete="email" value="${esc(me.email)}" placeholder="you@example.com"></label>
      <label class="chip"><input type="checkbox" id="emon" ${me.email_on ? 'checked' : ''}>Email me about new hangouts, bookings and reminders</label>
      <button class="ghost">Save</button></form></details>
    <details><summary>Use Hearth on another device</summary><p class="small" style="margin:8px 0">This is your personal link. Keep it private, since anyone with it can act as you.</p>
    <div class="code">${esc(location.origin + '/hearth/#/c/' + current.circleId + '/k/' + current.token)}</div><button class="ghost" id="copyKey" style="margin-top:8px">Copy my personal link</button></details>
    <details><summary>Something not right?</summary><p class="small" style="margin:8px 0">Leaving is quiet. The others just see you're no longer in the circle.</p><button class="ghost" id="leave">Leave this circle</button></details>
  </div>`;
  wire();
}

function planCard(p, d) {
  const meAns = p.myAnswer;
  const going = p.answers.filter(a => a.answer === 'in').length;
  const out = p.answers.filter(a => a.answer === 'out').map(a => a.name);
  let book = '';
  if (p.book.state === 'booked') book = `<p><b style="color:var(--teal)">Booked by ${p.book.byMe ? 'you' : esc(p.book.by)} ✓</b></p>`;
  else if (p.book.state === 'walkin') book = `<p><b>Walk-in only.</b> Nothing to book, just show up.</p>`;
  else if (p.book.state === 'claimed') book = p.book.byMe
    ? `<div class="card calm"><p><b>You're booking it.</b> ${p.place.link ? `<a href="${esc(p.place.link)}" target="_blank" rel="noopener">Open ${esc(p.place.name)}'s website</a>, then` : 'Call or book online, then'} come back and confirm.</p>
       <label class="field">Booked time<input type="text" id="btime" value="${esc(p.time)}" inputmode="text" placeholder="7:00pm"></label>
       <div class="row"><button class="teal" id="bdone">It's booked</button><button class="ghost" id="bfull">Couldn't get a table</button></div></div>`
    : `<p class="small">${esc(p.book.by)} is booking the table.</p>`;
  else book = p.canBook
    ? `<div class="row"><span class="small">Not booked yet.</span><button class="link" id="bclaim">Book it</button><button class="link" id="bwalk">It's walk-in only</button></div>`
    : `<p class="small">Not booked yet. ${meAns === 'in' ? '' : "Only people who are coming can book it."}</p>`;
  const [latest, ...older] = p.updates;
  return `<div class="card hot">
    <p class="small">Next hangout</p>
    <div class="when">${esc(niceDate(p.date))}, ${esc(p.time)}</div>
    <p style="font-size:18px"><b>${esc(p.place.name)}</b> · ${esc(p.place.kind)}</p>
    <div class="faces">${p.answers.map(a => `<div class="face ${a.answer || ''}"><i>${initials(a.name)}</i>${esc(a.name)}</div>`).join('')}</div>
    <p class="small">${going} coming${out.length ? ` · ${esc(out.join(', '))} can't make it` : ''}</p>
    ${meAns === 'in' ? `<div class="row"><b style="color:var(--teal)">You're in.</b><button class="link" id="ansOut">I can't make it anymore</button></div>`
      : meAns === 'out' ? `<div class="row"><span>You can't make this one.</span><button class="link" id="ansIn">Actually, I'm in</button></div>`
      : `<div class="row"><button id="ansIn">I'm in</button><button class="ghost" id="ansOut">Can't make it</button></div>`}
    ${book}
    ${meAns === 'in' ? `<div class="row">${QUICK.map(q => `<button class="ghost" data-q="${esc(q)}">${esc(q)}</button>`).join('')}</div>` : ''}
    ${latest ? `<div class="updates"><p><time>${esc(ago(latest.at))}</time>${esc(latest.text)}</p>${older.slice(0, 5).map(u => `<p class="old"><time>${esc(ago(u.at))}</time>${esc(u.text)}</p>`).join('')}</div>` : ''}
    <details><summary>How Hearth picked this</summary><div class="log">${p.log.map(l => `<p>${esc(l)}</p>`).join('')}</div></details>
  </div>`;
}

function placesCard(d) {
  return `<div class="card"><h3>Your spots</h3>
  <p class="small">Anyone can add a place. Suggestions get picked first.</p>
  <div>${d.places.length ? d.places.map(p => `<div class="place"><div><b>${esc(p.name)}</b><div class="tags">${esc(p.kind)} · ${p.hours === 'both' ? 'evenings and brunch' : esc(p.hours)}${p.suggested_by ? ` · added by ${esc(p.suggested_by)}` : ''}</div></div>${p.visits ? `<span class="tags">${p.visits}×</span>` : ''}</div>`).join('') : '<p class="muted">No places yet.</p>'}</div>
  <details${d.places.length ? '' : ' open'}><summary>Add a place</summary>
  <form id="pf" style="display:flex;flex-direction:column;gap:10px;margin-top:10px">
    <label class="field">Name<input type="text" id="pn" maxlength="60" placeholder="Bangkok Basil" required></label>
    <label class="field">Kind of food<select id="pk">${FOOD.map(f => `<option>${esc(f)}</option>`).join('')}</select></label>
    <label class="field">Open for<select id="ph"><option value="both">Evenings and brunch</option><option value="evenings">Evenings</option><option value="brunch">Brunch</option></select></label>
    <div class="chips">
      <label class="chip"><input type="checkbox" id="pbar">Mostly a bar</label>
      <label class="chip"><input type="checkbox" id="pstep" checked>Step-free entrance</label>
      <label class="chip"><input type="checkbox" id="pgf" checked>Gluten-free options</label>
    </div>
    <label class="field">Website (optional)<input type="url" id="pl" placeholder="https://"></label>
    <button>Add place</button>
  </form></details></div>`;
}

// For a new circle: the three steps to the first hangout, in order.
function startCard(d) {
  const ready = d.members.filter(m => m.ready).length, others = d.members.length - 1;
  const steps = [
    [others > 0, 'Invite your friends', others ? `${others} ${others === 1 ? 'friend has' : 'friends have'} joined` : "You're the only one here so far"],
    [d.places.length > 0, 'Add a few places you like', d.places.length ? `${d.places.length} ${d.places.length === 1 ? 'place' : 'places'} added` : 'Anyone in the circle can add them'],
    [false, 'Plan your first hangout', ready > 1 && d.places.length ? 'Ready when you are' : `${ready} of ${d.members.length} have set their free times`],
  ];
  return `<div class="card hot"><h2>Get your circle going</h2>
  ${steps.map(([done, title, note], i) => `<div class="row" style="align-items:flex-start;gap:12px;flex-wrap:nowrap">
    <span class="face ${done ? 'in' : ''}" style="width:auto"><i style="width:36px;height:36px;font-size:15px">${done ? '✓' : i + 1}</i></span>
    <div><b>${title}</b><div class="small">${esc(note)}</div></div></div>`).join('')}</div>`;
}

function inviteCard(d) {
  const lonely = d.members.length < 3;
  return `<div class="card${lonely ? ' calm' : ''}"><h3>Invite friends</h3>
  <p class="small">${d.startInvite ? 'For the first 3 days, anyone with the link joins right away. There is no limit on how many people can join.' : 'Your circle has started, so everyone gets a private yes or no before someone new joins.'}</p>
  <div id="inviteBox"></div><button class="${lonely ? 'teal' : 'ghost'}" id="invite">Get the invite link</button></div>`;
}

function settingsCard(d) {
  const c = d.circle;
  return `<div class="card"><details><summary>Circle settings</summary>
  <div style="display:flex;flex-direction:column;gap:10px;margin-top:10px">
  <label class="field">Standing night<select id="st"><option value="none">No set night</option>${SLOTS.map(([id, l]) => `<option value="${id}" ${c.standing === id ? 'selected' : ''}>Most ${esc(l)}s</option>`).join('')}</select></label>
  <label class="field">Where we go<select id="sy"><option value="mix">Mix it up</option><option value="keep" ${c.style === 'keep' ? 'selected' : ''}>Keep our spot</option></select></label>
  <label class="field">Our spot<select id="fv"><option value="">Choose a place</option>${d.places.map(p => `<option value="${esc(p.id)}" ${c.fav_place === p.id ? 'selected' : ''}>${esc(p.name)}</option>`).join('')}</select></label>
  <button class="ghost" id="saveSettings">Save settings</button></div></details></div>`;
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
      const link = location.origin + '/hearth/#/join/' + r.code;
      $('inviteBox').innerHTML = `<div class="code">${esc(link)}</div><p class="small" style="margin-top:6px">${r.needsApproval ? 'Everyone gets a private yes or no before they join. ' : ''}Works for 3 days.</p>`;
      $('invite').textContent = navigator.share ? 'Share the link' : 'Copy the link';
      $('invite').onclick = async () => {
        if (navigator.share) { try { await navigator.share({ title: 'Join ' + current.data.circle.name + ' on Hearth', url: link }); } catch {} }
        else { try { await navigator.clipboard.writeText(link); toast('Link copied.'); } catch { toast('Select the link above and copy it.'); } }
      };
    } catch (err) { toast(err.message); }
  });
  on('copyKey', async () => { try { await navigator.clipboard.writeText(location.origin + '/hearth/#/c/' + current.circleId + '/k/' + current.token); toast('Copied. Keep it private.'); } catch { toast('Select the link above and copy it.'); } });
  const leave = async () => {
    if (!window.confirm('Leave this circle? You can rejoin with a new invite.')) return;
    try { await call('/me/leave', { method: 'POST', token: current.token }); store.drop(current.circleId); location.hash = '#/'; toast("You've left the circle."); }
    catch (err) { toast(err.message); }
  };
  on('leave', leave); on('leave2', leave);
  on('saveSettings', () => act('/circle', { standing: $('st').value, style: $('sy').value, fav_place: $('fv').value || null }, 'PUT', 'Settings saved.'));
  const ef = $('ef');
  if (ef) ef.onsubmit = e => { e.preventDefault(); act('/me/email', { email: $('eme').value.trim(), email_on: $('emon').checked }, 'PUT', 'Email settings saved.'); };
  const pf = $('pf');
  if (pf) pf.onsubmit = e => {
    e.preventDefault();
    act('/places', { name: $('pn').value, kind: $('pk').value, hours: $('ph').value, is_bar: $('pbar').checked, step_free: $('pstep').checked, gluten_free: $('pgf').checked, link: $('pl').value.trim() }, 'POST', 'Place added.');
  };
}

// ---------- Setup: free times, tastes, private questions ----------
// Unfinished sign-up answers are kept on this device, so leaving the page doesn't lose them.
const drafts = {
  key: () => 'hearth.draft.' + current.circleId,
  load() { try { return JSON.parse(localStorage.getItem(this.key()) || 'null'); } catch { return null; } },
  save(v) { try { localStorage.setItem(this.key(), JSON.stringify(v)); } catch {} },
  clear() { try { localStorage.removeItem(this.key()); } catch {} },
};

function setup() {
  const me = current.data.me;
  current.inSetup = true;
  const saved = drafts.load();
  let step = saved && Number.isInteger(saved.step) ? Math.min(Math.max(saved.step, 0), 2) : 0;
  const draft = saved && saved.draft ? saved.draft
    : { avail: [...me.avail], likes: [...me.likes], under21: me.under21, step_free: me.step_free, gluten_free: me.gluten_free, name: me.name };
  const steps = [
    () => `<h2>When are you usually free?</h2><p class="muted">Pick the times that often work. Your reasons for the rest stay private.</p>
      <div class="chips">${SLOTS.map(([id, l]) => `<label class="chip"><input type="checkbox" name="av" value="${id}" ${draft.avail.includes(id) ? 'checked' : ''}>${esc(l)}</label>`).join('')}</div>`,
    () => `<h2>What do you like?</h2><p class="muted">Hearth picks places that the most people coming will enjoy.</p>
      <label class="chip" style="align-self:flex-start"><input type="checkbox" id="lkAll" ${draft.likes.length === FOOD.length ? 'checked' : ''}><b>I like it all</b></label>
      <div class="chips">${FOOD.map(f => `<label class="chip"><input type="checkbox" name="lk" value="${esc(f)}" ${draft.likes.includes(f) ? 'checked' : ''}>${esc(f)}</label>`).join('')}</div>`,
    () => `<h2>A few private questions</h2><p class="muted">Only Hearth uses these, to rule out places that won't work for you. Your circle never sees your answers.</p>
      <label class="chip"><input type="checkbox" id="q21" ${draft.under21 ? 'checked' : ''}>I'm under 21, so no bars</label>
      <label class="chip"><input type="checkbox" id="qstep" ${draft.step_free ? 'checked' : ''}>I need step-free or wheelchair access</label>
      <label class="chip"><input type="checkbox" id="qgf" ${draft.gluten_free ? 'checked' : ''}>I need gluten-free options</label>
      <label class="chip"><input type="checkbox" id="qnone" ${!draft.under21 && !draft.step_free && !draft.gluten_free ? 'checked' : ''}>None of these</label>`,
  ];
  const keep = () => {
    if (step === 0) draft.avail = [...app.querySelectorAll('[name=av]:checked')].map(x => x.value);
    if (step === 1) draft.likes = [...app.querySelectorAll('[name=lk]:checked')].map(x => x.value);
    if (step === 2) { draft.under21 = document.getElementById('q21').checked; draft.step_free = document.getElementById('qstep').checked; draft.gluten_free = document.getElementById('qgf').checked; }
    drafts.save({ step, draft });
  };
  const show = () => {
    app.innerHTML = `<section class="hero"><p class="small">${esc(current.data.circle.name)}</p><div class="steps">${steps.map((_, i) => `<i class="${i <= step ? 'on' : ''}"></i>`).join('')}</div></section>
    <div class="card">${steps[step]()}
    <div class="row between" style="margin-top:6px">${step ? '<button class="ghost" id="back">Back</button>' : (current.editing ? '<button class="ghost" id="cancel">Cancel</button>' : '<span></span>')}<button id="next">${step < steps.length - 1 ? 'Next' : 'Done'}</button></div></div>`;
    const back = document.getElementById('back'), cancel = document.getElementById('cancel');
    if (back) back.onclick = () => { keep(); step--; drafts.save({ step, draft }); show(); };
    if (cancel) cancel.onclick = () => { drafts.clear(); current.editing = false; current.inSetup = false; render(); };
    app.querySelector('.card').addEventListener('change', keep);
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
      if (step < steps.length - 1) { step++; drafts.save({ step, draft }); return show(); }
      try {
        await call('/me', { method: 'PUT', body: draft, token: current.token });
        drafts.clear(); current.editing = false; current.inSetup = false; toast('All set. Your agent knows what works for you.'); await load();
      } catch (err) { toast(err.message); }
    };
  };
  show();
}
