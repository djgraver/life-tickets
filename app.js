{
/* ---------- small helpers ---------- */
const $ = (q, el = document) => el.querySelector(q), $$ = (q, el = document) => [...el.querySelectorAll(q)];
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const uid = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 8);
const plural = (n, one, many = one + 's') => `${n} ${n === 1 ? one : many}`;

/* dates are local calendar days held as "YYYY-MM-DD" */
const p2 = n => String(n).padStart(2, '0');
const ymd = d => `${d.getFullYear()}-${p2(d.getMonth() + 1)}-${p2(d.getDate())}`;
const today = () => ymd(new Date());
const isDay = s => typeof s === 'string' && /^\d{4}-\d\d-\d\d$/.test(s);
const num = s => { const [y, m, d] = s.split('-').map(Number); return Math.round(Date.UTC(y, m - 1, d) / 864e5); };
const day = n => new Date(n * 864e5).toISOString().slice(0, 10);
const local = s => { const [y, m, d] = s.split('-').map(Number); return new Date(y, m - 1, d, 12); };
const fmt = s => { const o = { day: 'numeric', month: 'short' }; if (s.slice(0, 4) !== today().slice(0, 4)) o.year = 'numeric'; return local(s).toLocaleDateString(undefined, o); };
const ago = s => num(today()) - num(s);
const dueWord = s => { const n = -ago(s); return n < 0 ? `${plural(-n, 'day')} overdue` : n === 0 ? 'Due today' : n === 1 ? 'Due tomorrow' : n < 7 ? 'Due ' + local(s).toLocaleDateString(undefined, { weekday: 'long' }) : 'Due ' + fmt(s); };

/* repeats are "4w", "1m", "10d", "1y" or "" */
const UNITS = { d: 'day', w: 'week', m: 'month', y: 'year' };
const rep = s => { const m = /^(\d{1,3})([dwmy])$/.exec(s || ''); return m && +m[1] ? { n: +m[1], u: m[2] } : null; };
const every = s => { const r = rep(s); return r ? (r.n === 1 ? `every ${UNITS[r.u]}` : `every ${r.n} ${UNITS[r.u]}s`) : ''; };
const repDays = s => { const r = rep(s); return r ? Math.round(r.n * { d: 1, w: 7, m: 30.44, y: 365.25 }[r.u]) : 0; };
const step = (s, e) => {
  const r = rep(e); if (!r) return s;
  if (r.u === 'd' || r.u === 'w') return day(num(s) + r.n * (r.u === 'w' ? 7 : 1));
  const [y, m, d] = s.split('-').map(Number), t = m - 1 + r.n * (r.u === 'y' ? 12 : 1), yy = y + Math.floor(t / 12), mm = t % 12;
  return `${yy}-${p2(mm + 1)}-${p2(Math.min(d, new Date(yy, mm + 1, 0).getDate()))}`;
};

/* ---------- vocabulary ---------- */
const STATUS = [['open', 'Open'], ['doing', 'In progress'], ['waiting', 'Waiting'], ['done', 'Done']];
const VERSION = 'v3';
const PRI = ['Urgent', 'High', 'Normal', 'Low'];
const AREAS = ['Home', 'Garden', 'Car', 'Gifts', 'Family', 'Money', 'Health', 'Admin'];
const ANY = [...STATUS, ['wont', 'Won’t do'], ['new', 'New']], SHUT = ['done', 'wont'];
const REPS = [['', 'Just once'], ['1w', 'Weekly'], ['2w', '2 weeks'], ['4w', '4 weeks'], ['1m', 'Monthly'], ['3m', '3 months'], ['6m', '6 months'], ['1y', 'Yearly']];
const TODO_IDEAS = [['Change the bed sheets', '2w'], ['Water the plants', '1w'], ['Clean the fridge', '2m'], ['Test the smoke alarms', '1m'], ['Check tyres and oil', '1m'], ['Back up the photos', '1m'], ['Clean the gutters', '6m']];
const FUN_IDEAS = [['Dinner out', '1m'], ['Walk somewhere new', '2w'], ['Film night', '2w'], ['Board games', '1m'], ['Weekend away', '3m'], ['Have friends over', '1m'], ['Day trip', '2m']];
const VIEWS = { today: 1, tickets: 1, todos: 1, recreation: 1, graphs: 1 };
const KIND = { tickets: 'Ticket', todos: 'To-do', fun: 'Recreation' };

/* ---------- state ---------- */
const S = { live: { tickets: [], todos: [], fun: [], cfg: {} }, demo: null, ready: false, db: null, mode: '', owner: false, gate: '', msg: '' };
const F = { q: '', who: '', area: '', sort: 'pri', fun: '', range: '12w', allDone: false, pick: null, ask: null };
let view = 'today', ed = null, lastDay = today();
const D = () => S.demo || S.live;
const store = { get: k => { try { return localStorage.getItem(k); } catch { return null; } }, set: (k, v) => { try { localStorage.setItem(k, v); } catch { } } };
/* nobody signs in, so each device remembers who uses it */
const me = () => { const v = store.get('lt-me'); return v === 'a' || v === 'b' ? v : S.mode === 'fb' ? (S.demo ? 'a' : '') : S.owner ? 'a' : 'b'; };
const nameOf = k => k === 'a' ? D().cfg.a || 'Me' : k === 'b' ? D().cfg.b || 'Partner' : k === 'both' ? 'Both' : 'Either';

/* saved data is coerced once here, so the rest can trust types */
const map = (o, f) => o && typeof o === 'object' ? Object.entries(o).filter(([, v]) => v && typeof v === 'object').map(([id, v]) => ({ id, ...f(v) })) : [];
const T = s => typeof s === 'string' ? s : '', N = n => Number.isFinite(n) ? n : 0, W = s => ['a', 'b', 'both'].includes(s) ? s : '', DY = s => isDay(s) ? s : '';
const norm = {
  tickets: (id, d) => ({ id, n: N(d.n), title: T(d.title) || 'Untitled', notes: T(d.notes), status: ANY.some(s => s[0] === d.status) ? d.status : 'open', pri: [0, 1, 2, 3].includes(d.pri) ? d.pri : 2, area: T(d.area), who: W(d.who), due: DY(d.due), waiting: T(d.waiting), created: N(d.created), closed: SHUT.includes(d.status) ? N(d.closed) : 0,
    steps: map(d.steps, v => ({ t: T(v.t), d: !!v.d, o: N(v.o) })).sort((a, b) => a.o - b.o), log: map(d.log, v => ({ t: T(v.t), at: N(v.at), by: W(v.by) })).sort((a, b) => b.at - a.at) }),
  todos: (id, d) => ({ id, n: N(d.n), title: T(d.title) || 'Untitled', notes: T(d.notes), area: T(d.area), who: W(d.who), every: rep(d.every) ? d.every : '', from: d.from === 'due' ? 'due' : 'done', next: DY(d.next), created: N(d.created), ended: N(d.ended),
    done: map(d.done, v => ({ d: DY(v.d), due: DY(v.due), by: W(v.by) })).filter(v => v.d).sort((a, b) => a.d < b.d ? 1 : -1) }),
  fun: (id, d) => ({ id, n: N(d.n), title: T(d.title) || 'Untitled', notes: T(d.notes), who: W(d.who) || 'both', goal: rep(d.goal) ? d.goal : '', created: N(d.created),
    did: map(d.did, v => ({ d: DY(v.d), by: W(v.by) })).filter(v => v.d).sort((a, b) => a.d < b.d ? 1 : -1) })
};

/* ---------- saving ---------- */
const chain = {};
const failed = e => toast(/quota|exhausted/.test(e?.code || '') ? 'The storage is full or over today’s limit, so that was not saved.' : /invalid_argument|permission/.test(e?.code || '') ? 'Not saved. This account is only allowed to look.' : 'That did not save. Check your connection and try again.');
/* Claude's store wants one write at a time per document. Firestore orders and queues its own, offline included. */
const queue = (path, job) => {
  const p = S.mode === 'fb' ? Promise.resolve().then(job) : (chain[path] || Promise.resolve()).then(job);
  chain[path] = p.catch(() => { }); p.catch(failed); return p;
};
const merge = (o, x) => { for (const k in x) o[k] = x[k] && typeof x[k] === 'object' && o[k] && typeof o[k] === 'object' ? merge(o[k], x[k]) : x[k]; return o; };
const raw = { tickets: {}, todos: {}, fun: {} }, demoRaw = { tickets: {}, todos: {}, fun: {} }, hide = new Set();
const RAW = () => S.demo ? demoRaw : raw;
const demoSync = () => { for (const c in demoRaw) S.demo[c] = Object.entries(demoRaw[c]).map(([id, d]) => norm[c](id, d)); render(); };
const create = (c, d, id = uid()) => {
  if (S.demo) { demoRaw[c][id] = d; demoSync(); return id; }
  hide.delete(`${c}/${id}`); queue(`${c}/${id}`, () => S.db.doc(`${c}/${id}`).set(d)); return id;
};
const patch = (c, id, d) => {
  if (S.demo) { merge(demoRaw[c][id], structuredClone(d)); demoSync(); return; }
  queue(`${c}/${id}`, () => S.db.doc(`${c}/${id}`).update(d));
};
const erase = (c, id) => { if (S.demo) { delete demoRaw[c][id]; demoSync(); } else queue(`${c}/${id}`, () => S.db.doc(`${c}/${id}`).delete()); };
const remove = (c, id) => { const was = structuredClone(RAW()[c][id]); erase(c, id); toast('Deleted.', () => create(c, was, id)); };
/* move a record to another list: the new copy is saved before the old one goes */
const move = (c, id, to, d) => {
  if (S.demo) { delete demoRaw[c][id]; demoRaw[to][id] = d; demoSync(); return; }
  const from = `${c}/${id}`, dest = `${to}/${id}`; hide.add(from); hide.delete(dest);
  S.live[c] = S.live[c].filter(x => x.id !== id); raw[to][id] = d; S.live[to] = [...S.live[to].filter(x => x.id !== id), norm[to](id, d)]; render();
  (S.db.move ? queue(dest, () => S.db.move(from, dest, d)) : queue(dest, () => S.db.doc(dest).set(d)).then(() => queue(from, () => S.db.doc(from).delete()))).catch(() => { hide.delete(from); });
};
const can = () => { if (S.demo || (S.ready && S.db)) return true; toast('Still connecting to your saved data. Try again in a moment.'); return false; };

/* ---------- toast ---------- */
let toastT;
function toast(text, undo) {
  const t = $('#toast'); clearTimeout(toastT); t.textContent = '';
  t.append(Object.assign(document.createElement('span'), { textContent: text }));
  if (undo) { const b = Object.assign(document.createElement('button'), { type: 'button', textContent: 'Undo' }); b.onclick = () => { undo(); t.style.display = 'none'; }; t.append(b); }
  else t.append(Object.assign(document.createElement('span'), { textContent: '\u00a0' }));
  (ed ? $('#ed') : document.body).append(t);
  t.style.display = 'flex'; toastT = setTimeout(() => t.style.display = 'none', 7000);
}

/* ---------- actions ---------- */
const find = (c, id) => D()[c].find(x => x.id === id);
function setStatus(id, s) {
  const t = find('tickets', id); if (!t || t.status === s || !can()) return;
  const was = { status: t.status, closed: t.closed || null };
  patch('tickets', id, { status: s, closed: SHUT.includes(s) ? Date.now() : null });
  toast(s === 'done' ? `Ticket ${t.n} done.` : s === 'wont' ? 'Closed as won’t do.' : `Ticket ${t.n} is now ${ANY.find(x => x[0] === s)[1].toLowerCase()}.`, () => patch('tickets', id, was));
}
/* turn one kind of thing into another, keeping every field so it can be turned back */
function convert(c, id, to, extra = {}, edits = {}) {
  const was = structuredClone(RAW()[c][id]); if (!was || !can()) return false;
  const now = merge(structuredClone(was), edits);
  if (c === to) { patch(to, id, { ...edits, ...extra }); toast(`Now a ${KIND[to].toLowerCase()}.`, () => patch(to, id, { status: was.status, closed: was.closed ?? null })); return true; }
  const d = { ...blank[to](), ...now, ...extra };
  if (to === 'tickets') { d.status = 'open'; d.closed = null; } else if (d.status === 'new') delete d.status;
  if (to === 'todos' && !now.next) d.next = DY(now.due) || (now.next === undefined ? today() : '');
  move(c, id, to, d); toast(to === 'fun' ? 'Added to recreation.' : to === 'todos' ? (d.every ? `To-do, ${every(d.every)}.` : 'Now a to-do.') : 'Now a ticket.', () => move(to, id, c, was));
  return true;
}
function doTodo(id) {
  const t = find('todos', id); if (!t || !can()) return;
  if (t.ended) { patch('todos', id, { ended: null }); return; }
  const k = uid(), now = today(), was = { next: t.next, ended: null };
  let next = '';
  if (t.every) { next = step(t.from === 'due' && t.next ? t.next : now, t.every); while (next <= now) next = step(next, t.every); }
  patch('todos', id, { done: { [k]: { d: now, due: t.next, by: me() } }, next, ended: t.every ? null : Date.now() });
  toast(t.every ? `Done. Next one ${fmt(next)}.` : 'Done.', () => patch('todos', id, { ...was, done: { [k]: null } }));
}
function snooze(id, n) {
  const t = find('todos', id); if (!t || !can()) return;
  const was = t.next, next = day(num(today()) + n);
  patch('todos', id, { next }); toast(`Moved to ${fmt(next)}.`, () => patch('todos', id, { next: was }));
}
function didFun(id) {
  const f = find('fun', id); if (!f || !can()) return;
  const k = uid(); patch('fun', id, { did: { [k]: { d: today(), by: me() } } }); F.pick = null;
  toast(`Logged ${f.title}.`, () => patch('fun', id, { did: { [k]: null } }));
}
const nextNo = () => Math.max(0, ...['tickets', 'todos', 'fun'].flatMap(c => D()[c].map(t => t.n))) + 1;
const blank = {
  tickets: () => ({ n: nextNo(), title: '', notes: '', status: 'open', pri: 2, area: '', who: '', due: '', waiting: '', created: Date.now(), closed: null, steps: {}, log: {} }),
  todos: () => ({ n: nextNo(), title: '', notes: '', area: '', who: '', every: '', from: 'done', next: today(), created: Date.now(), ended: null, done: {} }),
  fun: () => ({ n: nextNo(), title: '', notes: '', who: 'both', goal: '', created: Date.now(), did: {} })
};
/* only a description is needed. From Today it lands in New, to be sorted later */
function add(c, text) {
  text = text.trim(); if (!text || !can()) return false;
  const isNew = !c, k = c || 'tickets', d = blank[k](), nl = text.indexOf('\n');
  d.title = (nl > 0 ? text.slice(0, nl) : text).trim().slice(0, 500); if (nl > 0) d.notes = text.slice(nl + 1).trim();
  if (isNew) d.status = 'new';
  if (k === 'todos') { const m = /\s+every\s+(\d{1,3})?\s*(day|week|month|year)s?$/i.exec(d.title); if (m) { d.every = (m[1] || 1) + m[2][0].toLowerCase(); d.title = d.title.slice(0, m.index); } }
  const id = uid(); if (k === 'todos' && !d.every) F.ask = { id, q: 'often' }; if (k === 'fun') F.ask = { id, q: 'who' };
  create(k, d, id);
  toast(isNew ? 'Got it. Sort it now or later.' : k === 'tickets' ? `Ticket ${d.n} added.` : k === 'todos' && d.every ? `Added, due today and then ${every(d.every)}.` : 'Added.', () => erase(k, id));
  return true;
}

/* ---------- pieces ---------- */
const PC = { a: '--pa', b: '--pb', both: '--both' };
const who = (k, fun) => k ? `<span class="who"><i style="--p:var(${PC[k]})"></i>${esc(k === 'both' && fun ? 'Together' : nameOf(k))}</span>` : '';
const due = s => s ? `<span class="${ago(s) > 0 ? 'late' : 'due'}">${dueWord(s)}</span>` : '';
const opts = (list, v) => list.map(([k, l]) => `<option value="${esc(k)}"${String(k) === String(v) ? ' selected' : ''}>${esc(l)}</option>`).join('');
const drag = matchMedia('(hover:hover) and (pointer:fine)').matches;
const btn = (label, act, id, x = '', cls = '') => `<button type="button" class="${cls}" data-act="${act}" data-id="${esc(id)}" ${x}>${esc(label)}</button>`;
const title = (c, t) => `<button class="ttl" type="button" data-act="open" data-c="${c}" data-id="${esc(t.id)}">${esc(t.title)}</button>`;
const editB = (c, t) => btn('Edit', 'open', t.id, `data-c="${c}" aria-label="Edit ${esc(t.title)}"`);
/* a question asked on the card itself, one tap to answer */
const ASK = {
  often: () => ['How often?', REPS],
  who: () => ['Who is it for?', [['both', 'Together'], ['a', nameOf('a')], ['b', nameOf('b')]]],
  later: () => ['When, then?', [['1', 'Tomorrow'], ['3', 'In 3 days'], ['7', 'In a week'], ['28', 'In 4 weeks']]]
};
const asking = id => F.ask && F.ask.id === id;
const question = (id, back = 'Back') => { const [q, a] = ASK[F.ask.q](); return `<p class="q">${q}</p><div class="act">${a.map(([k, l]) => btn(l, 'answer', id, `data-v="${esc(k)}"`)).join('')}${btn(back, 'unask', id, '', 'plain')}</div>`; };

const card = {
  new: t => `<article class="tk k-new" data-id="${esc(t.id)}"><div class="stub"><small>New</small>${t.n}</div><div class="bd">${title('tickets', t)}
${asking(t.id) ? question(t.id) : `<p class="q">What is it?</p><div class="act sort">${btn('Ticket', 'sort', t.id, 'data-v="tickets"', 'k-tickets')}${btn('To-do', 'sort', t.id, 'data-v="todos"', 'k-todos')}${btn('Recreation', 'sort', t.id, 'data-v="fun"', 'k-fun')}${btn('Won’t do', 'sort', t.id, 'data-v="wont"')}</div>`}</div></article>`,
  tickets: t => {
    const st = t.steps.filter(s => s.d).length, age = t.created ? ago(at(t.created)) : 0, shut = SHUT.includes(t.status), go = (s, l, cls) => btn(l, 'status', t.id, `data-v="${s}"`, cls);
    return `<article class="tk k-tickets${shut ? ' on' : ''}" data-id="${esc(t.id)}"${drag ? ' draggable="true"' : ''}><div class="stub"><small>No.</small>${t.n}</div><div class="bd">${title('tickets', t)}
<div class="meta">${shut ? `<span>${t.status === 'wont' ? 'Won’t do' : 'Done'}${t.closed ? ' ' + fmt(at(t.closed)) : ''}</span>` : `${t.pri !== 2 ? `<span class="pri">${PRI[t.pri]}</span>` : ''}${due(t.due)}${t.status === 'waiting' && t.waiting ? `<span>Waiting on ${esc(t.waiting)}</span>` : ''}`}${t.area ? `<span>${esc(t.area)}</span>` : ''}${who(t.who)}${t.steps.length ? `<span>${st} of ${t.steps.length} steps</span>` : ''}${!shut && age ? `<span>${plural(age, 'day')} old</span>` : ''}</div>
<div class="act">${shut ? go('open', 'Reopen') : go('done', 'Done', 'main') + (t.status === 'open' ? go('doing', 'Start') : t.status === 'doing' ? go('waiting', 'Waiting') : go('doing', 'Carry on'))}${editB('tickets', t)}</div></div></article>`;
  },
  todos: t => {
    const n = t.next ? -ago(t.next) : null;
    return `<article class="tk k-todos${t.ended ? ' on' : ''}"><div class="stub days">${t.ended ? '<small>Done</small>' : n === null ? '<small>Any<br>time</small>' : n === 0 ? '<small>Due<br>today</small>' : `${Math.abs(n)}<small>${n < 0 ? (n === -1 ? 'day late' : 'days late') : n === 1 ? 'day' : 'days'}</small>`}</div><div class="bd">${title('todos', t)}
<div class="meta">${t.ended ? `<span>Done ${fmt(at(t.ended))}</span>` : due(t.next)}${t.every ? `<span>Repeats ${every(t.every)}</span>` : ''}${t.done[0] && !t.ended ? `<span>Last done ${fmt(t.done[0].d)}</span>` : ''}${t.area ? `<span>${esc(t.area)}</span>` : ''}${who(t.who)}</div>
${asking(t.id) ? question(t.id, F.ask.q === 'often' ? 'Skip' : 'Back') : `<div class="act">${t.ended ? btn('Reopen', 'todo', t.id) : btn('Done', 'todo', t.id, '', 'main') + btn('Later', 'later', t.id)}${editB('todos', t)}</div>`}</div></article>`;
  },
  fun: (f, max) => {
    const d = f.did[0] ? Math.max(0, ago(f.did[0].d)) : null, g = repDays(f.goal);
    return `<article class="tk k-fun"><div class="stub days">${d === null ? '<small>Not<br>yet</small>' : d === 0 ? '<small>Today</small>' : `${d}<small>${d === 1 ? 'day' : 'days'}</small>`}</div><div class="bd">${title('fun', f)}
<div class="since" title="${d === null ? 'Not done yet' : plural(d, 'day') + ' since last time'}${g ? `, aiming for ${every(f.goal)}` : ''}"><b style="width:${d === null ? 0 : Math.max(.6, d / max * 100)}%"></b>${g ? `<u style="left:${Math.min(100, g / max * 100)}%"></u>` : ''}</div>
<div class="meta">${who(f.who, 1)}${f.did[0] ? `<span>Last ${fmt(f.did[0].d)}</span>` : '<span>Never logged</span>'}${g ? `<span class="${d !== null && d > g ? 'late' : ''}">Aim: ${every(f.goal)}</span>` : ''}</div>
${asking(f.id) ? question(f.id, 'Skip') : `<div class="act">${btn('Did it today', 'did', f.id, '', 'main')}${editB('fun', f)}</div>`}</div></article>`;
  }
};
const list = (a, f, wide) => `<div class="list${wide ? ' wide' : ''}">${a.map(x => f(x)).join('')}</div>`;
const sec = (h, small, body) => `<section class="sec"><h2>${h}${small !== '' ? ` <small>${small}</small>` : ''}</h2>${body}</section>`;

const openT = () => D().tickets.filter(t => t.status !== 'new' && !SHUT.includes(t.status));
const newT = () => D().tickets.filter(t => t.status === 'new').sort((a, b) => b.created - a.created);
const toSort = () => { const a = newT(); return a.length ? sec('New', `${a.length} to sort`, `<p class="expl">A <b>ticket</b> is a job with an end. A <b>to-do</b> is small, or comes round again. <b>Recreation</b> is for fun.</p>` + list(a, card.new, 1)) : ''; };
const liveTodo = () => D().todos.filter(t => !t.ended);
const byDue = (a, b) => (a.next || a.due || '9999') < (b.next || b.due || '9999') ? -1 : 1;
const byPri = (a, b) => (b.due && ago(b.due) > 0 ? 1 : 0) - (a.due && ago(a.due) > 0 ? 1 : 0) || a.pri - b.pri || (a.due || '9999').localeCompare(b.due || '9999') || a.created - b.created;
const funAge = f => f.did[0] ? ago(f.did[0].d) : Infinity;
const funMax = a => Math.max(30, ...a.map(f => Math.max(f.did[0] ? ago(f.did[0].d) : 0, repDays(f.goal)))) * 1.04;
const lastTogether = () => { const d = D().fun.filter(f => f.who === 'both').flatMap(f => f.did.map(x => x.d)).sort(); return d.length ? Math.max(0, ago(d[d.length - 1])) : null; };

/* ---------- heads (built once per view, numbers refreshed on each render) ---------- */
const cap = (c, label, ph, hint = '', big) => `<form class="cap" data-c="${c}">${big ? `<h1><label for="qa">${label}</label></h1>` : `<label for="qa">${label}</label>`}<div class="capr"><textarea id="qa" rows="1" maxlength="4000" enterkeyhint="done" placeholder="${ph}"></textarea><button>Add</button></div>${hint ? `<p class="hint">${hint}</p>` : ''}</form>`;
const heads = {
  today: () => `<p class="date" id="date"></p>${cap('', 'What’s on your mind?', 'e.g. the back gate squeaks', 'Just describe it. Decide what it is afterwards.', 1)}<div class="bigs" id="bigs"></div>`,
  tickets: () => `<h1>Tickets</h1><p class="sub">Jobs with a start and a finish.</p>${cap('tickets', 'Add a ticket', 'What needs sorting out?')}`,
  todos: () => `<h1>To-do</h1><p class="sub">Small jobs, and the ones that keep coming round.</p>${cap('todos', 'Add a to-do', 'What needs doing?')}`,
  recreation: () => `<div class="hd"><div><h1>Recreation</h1><p class="sub">What you enjoy, and how long since you last did it.</p>${cap('fun', 'Add something fun', 'What do you like doing?')}</div><div id="pick"></div></div>`,
  graphs: () => `<h1>Graphs</h1><p class="sub">How the two of you are getting on.</p><div class="seg" role="group" aria-label="Time range">${[['12w', '12 weeks'], ['6m', '6 months'], ['12m', '12 months']].map(([k, l]) => `<button type="button" data-act="range" data-v="${k}" aria-pressed="${F.range === k}">${l}</button>`).join('')}</div>`
};

/* ---------- bodies ---------- */
const filters = (c, extra = '') => `<div class="flt" id="flt"><input id="fq" type="search" placeholder="Search" aria-label="Search" value="${esc(F.q)}">${c === 'fun' ? '' : `<select id="fw" aria-label="Whose"></select>`}${extra}</div>`;
const hit = x => (!F.q || [x.title, x.notes, x.area, x.n && String(x.n), ...(x.log || []).map(l => l.t)].join(' ').toLowerCase().includes(F.q.toLowerCase())) && (!F.who || x.who === F.who || x.who === 'both') && (!F.area || x.area === F.area);
const ideas = (c, arr, have) => { const a = arr.filter(i => !have.some(h => h.title.toLowerCase() === i[0].toLowerCase())); return a.length && have.length < 8 ? sec('Ideas to add', 'tap one', `<div class="chips">${a.map(i => `<button type="button" class="chip" data-act="idea" data-c="${c}" data-t="${esc(i[0])}" data-e="${i[1]}">${esc(i[0])} <small>${every(i[1])}</small></button>`).join('')}</div>`) : ''; };

const bodies = {
  today: () => {
    const wk = num(today()) + 7, inWk = s => s && num(s) <= wk, now = [], soon = [], used = new Set();
    for (const t of openT()) if (inWk(t.due)) { (ago(t.due) >= 0 ? now : soon).push([t.due, card.tickets(t)]); used.add(t.id); } else if (t.pri === 0) { now.push([today(), card.tickets(t)]); used.add(t.id); }
    for (const t of liveTodo()) if (inWk(t.next)) (ago(t.next) >= 0 ? now : soon).push([t.next, card.todos(t)]);
    const S2 = a => a.sort((x, y) => x[0] < y[0] ? -1 : 1).map(x => x[1]), go = openT().filter(t => t.status === 'doing' && !used.has(t.id)).sort(byPri), rest = openT().filter(t => t.status === 'open' && !used.has(t.id)).sort(byPri).slice(0, 4);
    const nw = toSort(), fun = [...D().fun].sort((a, b) => funAge(b) - funAge(a)).slice(0, 4), mx = funMax(fun);
    return `${nw}<div class="two"><div>${sec('Needs you now', now.length || '', now.length ? list(S2(now), x => x) : `<p class="empty">Nothing is due.${rest.length || go.length ? ' Pick something from below, or go and have some fun.' : ''}</p>`)}${soon.length ? sec('Next 7 days', soon.length, list(S2(soon), x => x)) : ''}${go.length ? sec('In progress', go.length, list(go, card.tickets)) : ''}${rest.length ? sec('Next up', 'no date set', list(rest, card.tickets)) : ''}</div>
<div class="side"><div class="charts" style="margin-bottom:26px">${chart('ahead')}</div>${sec('Longest since', '', fun.length ? list(fun, f => card.fun(f, mx)) : '<p class="empty">Add the things you each enjoy under <a href="#recreation">Recreation</a> and the ones you have neglected longest show up here.</p>')}</div></div>`;
  },
  tickets: () => {
    const all = D().tickets.filter(hit), sorts = { pri: byPri, due: byDue, old: (a, b) => a.created - b.created, new: (a, b) => b.created - a.created };
    if (!D().tickets.length) return '<p class="empty">No tickets yet. Describe the first job in the box above and tap Add.</p>';
    return `${toSort()}<div class="board">${STATUS.map(([k, l]) => {
      let a = all.filter(t => t.status === k || (k === 'done' && t.status === 'wont')).sort(k === 'done' ? (x, y) => y.closed - x.closed : sorts[F.sort]); const n = a.length;
      if (k === 'done' && !F.allDone) a = a.slice(0, 5);
      return `<section class="col" data-status="${k}"><h2>${k === 'done' ? 'Closed' : l} <small>${n}</small></h2>${a.length ? list(a, card.tickets) : '<p class="nil">None</p>'}${n > a.length ? `<button class="link" type="button" data-act="alldone">Show all ${n}</button>` : ''}</section>`;
    }).join('')}</div>`;
  },
  todos: () => {
    const a = D().todos.filter(hit), just = a.filter(t => asking(t.id) && F.ask.q === 'often'), l = a.filter(t => !t.ended && !just.includes(t)).sort(byDue), wk = num(today()) + 7, g = [[], [], [], [], []];
    for (const t of l) g[!t.next ? 4 : ago(t.next) > 0 ? 0 : ago(t.next) === 0 ? 1 : num(t.next) <= wk ? 2 : 3].push(t);
    const done = a.filter(t => t.ended).sort((x, y) => y.ended - x.ended).slice(0, 6);
    return (just.length ? sec('Just added', '', list(just, card.todos, 1)) : '') + ['Overdue', 'Today', 'Next 7 days', 'Later', 'Any time'].map((h, i) => g[i].length ? sec(h, g[i].length, list(g[i], card.todos, 1)) : '').join('') + (l.length || just.length ? '' : `<p class="empty">${D().todos.length ? 'Nothing matches.' : 'Nothing here yet. Describe one in the box above and tap Add.'}</p>`) + ideas('todos', TODO_IDEAS, D().todos) + (done.length ? sec('Finished', '', list(done, card.todos, 1)) : '');
  },
  recreation: () => {
    const a = D().fun.filter(f => (!F.fun || f.who === F.fun) && hit(f)).sort((x, y) => funAge(y) - funAge(x)), mx = funMax(a);
    return (a.length ? sec('Longest since first', a.some(f => f.goal) ? 'dashed line marks how often you want it' : '', list(a, f => card.fun(f, mx), 1)) : `<p class="empty">${D().fun.length ? 'Nothing matches.' : 'Add what you each enjoy, and what you enjoy together. Tap “Did it today” whenever you do one, and this page counts the days since.'}</p>`) + ideas('fun', FUN_IDEAS, D().fun);
  },
  graphs: () => `<div class="charts">${['flow', 'backlog', 'age', 'chores', 'fun', 'ahead'].map(chart).join('')}</div>`
};

/* ---------- graphs ---------- */
function buckets() {
  const out = [], t = new Date();
  if (F.range === '12w') { const mon = num(today()) - (t.getDay() + 6) % 7; for (let i = 11; i >= 0; i--) { const s = day(mon - i * 7); out.push({ s, e: day(mon - i * 7 + 7), l: fmt(s).replace(/,? \d{4}$/, ''), long: 'Week of ' + fmt(s) }); } }
  else for (let i = parseInt(F.range) - 1; i >= 0; i--) { const a = new Date(t.getFullYear(), t.getMonth() - i, 1), b = new Date(t.getFullYear(), t.getMonth() - i + 1, 1); out.push({ s: ymd(a), e: ymd(b), l: a.toLocaleDateString(undefined, { month: 'short' }), long: a.toLocaleDateString(undefined, { month: 'long', year: 'numeric' }) }); }
  return out;
}
const count = (bs, days) => bs.map(b => days.filter(d => d >= b.s && d < b.e).length);
const sum = a => a.reduce((x, y) => x + y, 0);
const at = ms => ymd(new Date(ms));
const defs = {
  flow: () => {
    const b = buckets(), o = count(b, D().tickets.filter(t => t.created && t.status !== 'new').map(t => at(t.created))), c = count(b, D().tickets.filter(t => t.closed).map(t => at(t.closed))), x = sum(o), y = sum(c);
    return { h: 'Tickets raised and closed', p: x + y ? (y >= x ? `${y} closed against ${x} raised. You’re keeping up.` : `${x} raised against ${y} closed. The pile is growing.`) : '', type: 'cols', b, series: [['Raised', '--s-red', o], ['Closed', '--s-alt', c]] };
  },
  backlog: () => {
    const b = buckets(), v = b.map(k => D().tickets.filter(t => t.status !== 'new' && t.created && at(t.created) < k.e && (!t.closed || at(t.closed) >= k.e)).length), d = v[v.length - 1] - v[0];
    return { h: 'Open tickets over time', p: sum(v) ? `${v[v.length - 1]} open now, ${d === 0 ? 'the same as' : Math.abs(d) + (d > 0 ? ' more than' : ' fewer than')} at the start.` : '', type: 'line', b, series: [['Open', '--s-red', v]] };
  },
  age: () => {
    const a = openT(), g = [['Under a week', 0, 7], ['1 to 4 weeks', 7, 28], ['1 to 3 months', 28, 91], ['Over 3 months', 91, 1e9]], v = g.map(([, lo, hi]) => a.filter(t => { const n = ago(at(t.created || Date.now())); return n >= lo && n < hi; }).length), old = [...a].sort((x, y) => x.created - y.created)[0];
    return { h: 'Age of open tickets', p: old ? `Oldest: ${old.title}, ${plural(ago(at(old.created || Date.now())), 'day')}.` : '', type: 'bars', b: g.map(x => ({ l: x[0], long: x[0] })), series: [['Open', '--s-red', v]] };
  },
  chores: () => {
    const b = buckets(), e = D().todos.flatMap(t => t.done), on = count(b, e.filter(x => !x.due || x.d <= x.due).map(x => x.d)), late = count(b, e.filter(x => x.due && x.d > x.due).map(x => x.d)), n = sum(on) + sum(late);
    return { h: 'To-dos done', p: n ? `${n} done, ${Math.round(sum(on) / n * 100)}% of them on time.` : '', type: 'cols', stack: 1, b, series: [['On time', '--s-blue', on], ['Late', '--s-alt', late]] };
  },
  fun: () => {
    const b = buckets(), v = k => count(b, D().fun.filter(f => f.who === k).flatMap(f => f.did.map(x => x.d))), t = v('both'), n = sum(t);
    const s = [['Together', '--both', t], [nameOf('a'), '--pa', v('a')], [nameOf('b'), '--pb', v('b')]];
    return { h: 'Recreation', p: sum(s.flatMap(x => x[2])) ? `${plural(n, 'time')} together, ${sum(s[1][2])} for ${nameOf('a')}, ${sum(s[2][2])} for ${nameOf('b')}.` : '', type: 'cols', stack: 1, b, series: s };
  },
  ahead: () => {
    const t0 = num(today()), b = Array.from({ length: 8 }, (_, i) => { const s = day(t0 + i * 7); return { s, e: day(t0 + i * 7 + 7), l: i ? fmt(s).replace(/,? \d{4}$/, '') : 'Now', long: i ? `7 days from ${fmt(s)}` : 'Next 7 days and overdue' }; }), clamp = s => s < today() ? today() : s, end = day(t0 + 56), td = [];
    for (const t of liveTodo()) { if (!t.next) continue; let d = clamp(t.next), i = 0; while (d < end && i++ < 60) { td.push(d); if (!t.every) break; d = step(d, t.every); } }
    const s = [['Tickets', '--s-red', count(b, openT().filter(t => t.due).map(t => clamp(t.due)))], ['To-dos', '--s-blue', count(b, td)]], tot = b.map((_, i) => s[0][2][i] + s[1][2][i]), mx = Math.max(...tot), i = tot.indexOf(mx);
    return { h: 'The next 8 weeks', p: mx ? `${plural(sum(tot), 'thing')} due. ${tot.filter(v => v === mx).length === 1 ? `Busiest: ${i ? 'the week from ' + b[i].l : 'the next 7 days'}, with ${mx}.` : ''}` : '', type: 'cols', stack: 1, b, series: s };
  }
};
const emptyMsg = { flow: 'Fills in as you raise and close tickets.', backlog: 'Fills in once you have open tickets.', age: 'No open tickets.', chores: 'Fills in as you tick off to-dos.', fun: 'Fills in as you log recreation.', ahead: 'Nothing with a date in the next 8 weeks.' };
function chart(k) {
  const d = defs[k](), none = !sum(d.series.flatMap(s => s[2]));
  if (none) return `<section class="ch"><h2>${d.h}</h2><p style="padding:20px 0 26px">${emptyMsg[k]}</p></section>`;
  const lg = d.series.length > 1 ? `<div class="lg">${d.series.map(s => `<span><i style="--p:var(${s[1]})"></i>${esc(s[0])}</span>`).join('')}</div>` : '';
  const plot = d.type === 'bars' ? (() => { const v = d.series[0][2], m = Math.max(...v); return `<div class="hb">${d.b.map((b, i) => `<span>${b.l}</span><div><i style="--p:var(${d.series[0][1]});width:${v[i] / m * 82}%${v[i] ? '' : ';min-width:0'}"></i><b>${v[i]}</b></div>`).join('')}</div>`; })() : `<svg data-ch="${k}" height="200" tabindex="0" role="img" aria-label="${esc(d.h + '. ' + d.p + ' Use the arrow keys to read each value.')}"></svg>`;
  const tb = d.type === 'bars' ? '' : `<details class="tb" data-k="${k}"${tbOpen.has(k) ? ' open' : ''}><summary>Show the numbers</summary><div class="scroll"><table><thead><tr><th>Period</th>${d.series.map(s => `<th>${esc(s[0])}</th>`).join('')}</tr></thead><tbody>${d.b.map((b, i) => `<tr><td>${esc(b.long)}</td>${d.series.map(s => `<td>${s[2][i]}</td>`).join('')}</tr>`).join('')}</tbody></table></div></details>`;
  return `<section class="ch"><h2>${d.h}</h2><p>${esc(d.p)}</p>${lg}${plot}${tb}</section>`;
}
const tbOpen = new Set();
function draw(svg) {
  const d = defs[svg.dataset.ch](), w = svg.clientWidth, H = 200, L = 28, B = 24, T0 = 14; if (!w) return;
  const n = d.b.length, tot = d.b.map((_, i) => d.stack ? sum(d.series.map(s => s[2][i])) : Math.max(...d.series.map(s => s[2][i]))), hi = Math.max(...tot), stp = [1, 2, 5, 10, 20, 50, 100, 200, 500].find(s => hi / s <= 4) || 1000, top = Math.max(stp, Math.ceil(hi / stp) * stp), y = v => H - B - v / top * (H - B - T0), bw = (w - L) / n, X = i => L + bw * i;
  let g = ''; for (let v = 0; v <= top; v += stp) g += `<line x1="${L}" x2="${w}" y1="${y(v)}" y2="${y(v)}" stroke="var(--line)"/><text x="${L - 8}" y="${y(v) + 4}" text-anchor="end">${v}</text>`;
  const every = Math.ceil(n * 46 / (w - L)); d.b.forEach((b, i) => { if ((n - 1 - i) % every === 0) g += `<text x="${X(i) + bw / 2}" y="${H - 5}" text-anchor="middle">${esc(b.l)}</text>`; });
  const bar = (x, yy, ww, h, c, round) => { const r = round ? Math.min(4, h, ww / 2) : 0; return `<path d="M${x},${yy + h}V${yy + r}q0,${-r} ${r},${-r}h${ww - 2 * r}q${r},0 ${r},${r}V${yy + h}z" fill="var(${c})"/>`; };
  if (d.type === 'line') {
    const s = d.series[0], pt = s[2].map((v, i) => [X(i) + bw / 2, y(v)]), P = pt.map(p => p.join()).join('L'), e = pt[n - 1];
    g += `<path d="M${pt[0][0]},${y(0)}L${P}L${e[0]},${y(0)}z" fill="var(${s[1]})" opacity=".1"/><path d="M${P}" fill="none" stroke="var(${s[1]})" stroke-width="2" stroke-linejoin="round" stroke-linecap="round"/><circle cx="${e[0]}" cy="${e[1]}" r="5" fill="var(${s[1]})" stroke="var(--paper)" stroke-width="2"/><text class="v" x="${e[0]}" y="${e[1] - 11}" text-anchor="middle">${s[2][n - 1]}</text>`;
  } else if (d.stack) {
    const ww = Math.min(24, bw * .62); d.b.forEach((_, i) => { let v0 = 0; const last = d.series.map(s => s[2][i] > 0).lastIndexOf(true); d.series.forEach((s, j) => { const v = s[2][i]; if (!v) return; const h = y(v0) - y(v0 + v) - (v0 ? 2 : 0); g += bar(X(i) + (bw - ww) / 2, y(v0 + v), ww, h, s[1], j === last); v0 += v; }); });
  } else {
    const k = d.series.length, ww = Math.min(20, (bw * .74 - 2 * (k - 1)) / k); d.b.forEach((_, i) => d.series.forEach((s, j) => { const v = s[2][i]; if (v) g += bar(X(i) + (bw - (ww * k + 2 * (k - 1))) / 2 + j * (ww + 2), y(v), ww, y(0) - y(v), s[1], 1); }));
  }
  svg.innerHTML = g + `<line class="cur" y1="${T0}" y2="${H - B}" stroke="var(--mute)" visibility="hidden"/>`;
  let cur = n - 1;
  const show = i => { cur = i; const c = $('.cur', svg), x = X(i) + bw / 2, r = svg.getBoundingClientRect(), tip = $('#tip'); if (d.type === 'line') { c.setAttribute('x1', x); c.setAttribute('x2', x); c.setAttribute('visibility', 'visible'); } tip.innerHTML = `<div>${esc(d.b[i].long)}</div>` + d.series.map(s => `<div><i style="--p:var(${s[1]})"></i><b>${s[2][i]}</b> ${esc(s[0])}</div>`).join(''); tip.style.display = 'block'; const tw = tip.offsetWidth; tip.style.left = Math.max(8, Math.min(innerWidth - tw - 8, r.left + x - tw / 2)) + 'px'; tip.style.top = Math.max(8, r.top - tip.offsetHeight + 4) + 'px'; };
  const hide = () => { $('#tip').style.display = 'none'; $('.cur', svg)?.setAttribute('visibility', 'hidden'); };
  svg.onpointermove = svg.onpointerdown = e => { const i = Math.floor((e.clientX - svg.getBoundingClientRect().left - L) / bw); i >= 0 && i < n ? show(i) : hide(); };
  svg.onpointerleave = svg.onblur = hide; svg.onkeydown = e => { const m = { ArrowLeft: -1, ArrowRight: 1 }[e.key]; if (m) { e.preventDefault(); show(Math.max(0, Math.min(n - 1, cur + m))); } };
}
const chartRO = new ResizeObserver(es => es.forEach(e => draw(e.target)));

/* ---------- render ---------- */
function head() {
  document.body.dataset.view = view; $('#head').innerHTML = heads[view]();
  $$('#nav a').forEach(a => a.hash === '#' + view ? a.setAttribute('aria-current', 'page') : a.removeAttribute('aria-current'));
  const v = $('#view'), c = { tickets: 'tickets', todos: 'todos', recreation: 'fun' }[view];
  v.innerHTML = (c ? filters(c, c === 'fun' ? `<select id="ff" aria-label="Whose recreation"></select>` : `<select id="fa" aria-label="Area"></select>` + (c === 'tickets' ? `<select id="fs" aria-label="Sort by">${opts([['pri', 'Priority'], ['due', 'Due date'], ['old', 'Oldest'], ['new', 'Newest']], F.sort)}</select>` : '')) : '') + '<div id="body"></div>';
}
const gates = {
  passkey: () => `<form class="gate" id="lock"><h2>What’s the passkey?</h2><label for="pk">Type the same one on each device and they all show the same list.</label><input type="text" id="pk" autocomplete="off" autocapitalize="none" autocorrect="off" spellcheck="false" enterkeyhint="go" maxlength="200" required><button>Open</button><p id="pkMsg" role="alert"></p></form>`,
  fresh: () => `<section class="gate"><h2>Nothing is saved under that passkey yet</h2><p>If you’ve used it before, check the spelling. If this is your first time, start a new list with it.</p><div class="act">${btn('Try again', 'lock', '')}${btn('Start a new list', 'fresh', '')}</div></section>`,
  who: () => { const { a, b } = S.live.cfg; return `<form class="gate" id="whoami"><h2>Who’s using this device?</h2>${a && b ? `<p>Your notes and ticks will carry your name. You can change this in Settings.</p><div class="act">${btn(a, 'iam', '', 'data-v="a"')}${btn(b, 'iam', '', 'data-v="b"')}</div>` : `<label for="nmMe">Your first name</label><input type="text" id="nmMe" maxlength="24" autocomplete="off" required><label for="nmYou">Your partner’s first name</label><input type="text" id="nmYou" maxlength="24" autocomplete="off" required><button>Carry on</button>`}</form>`; },
  denied: () => `<section class="gate"><h2>The database said no</h2><p>In Firebase, check that everything from firestore.rules has been pasted into the Rules tab and published.</p>${btn('Try again', 'reload', '', '', 'main')}</section>`
};
/* a gate is drawn once, so nothing being typed into it is lost */
const showGate = () => { const el = $('#body'), k = S.gate + (S.gate === 'who' && S.live.cfg.a && S.live.cfg.b ? '2' : ''); if (el.dataset.gate !== k) { el.dataset.gate = k; el.innerHTML = gates[S.gate](); $('input', el)?.focus(); } };
function render() {
  if (S.mode === 'fb' && S.ready) S.gate = me() ? '' : 'who';
  const f = document.activeElement, n = $('#note'), loaded = S.demo || (S.ready && !S.gate);
  const key = f && f.closest('#body') ? [f.dataset.act, f.dataset.id, f.dataset.v] : null;
  document.body.classList.toggle('shut', !loaded);
  n.innerHTML = S.demo ? '<span>You’re looking at made-up example data. Nothing you do here is saved.</span><button type="button" data-act="undemo">Back to ours</button>' : S.msg ? `<span>${esc(S.msg)}</span>` : loaded && !S.live.cfg.b ? '<span>Add your partner’s name so tickets can be given to either of you.</span><button type="button" data-act="settings">Add names</button>' : '';
  if (!$('#body')) return;
  const w8 = $('#badge'), nn = loaded ? newT().length + liveTodo().filter(t => t.next && ago(t.next) >= 0).length + openT().filter(t => t.due && ago(t.due) >= 0).length : 0;
  w8.textContent = nn || ''; w8.setAttribute('aria-label', nn ? `${nn} need you` : '');
  if (!loaded && S.gate) showGate(); else delete $('#body').dataset.gate;
  if (!loaded) { if (!S.gate) $('#body').innerHTML = S.msg ? btn('See it with example data', 'demo', '', '', 'chip') : '<p class="empty">Loading your tickets…</p>'; if ($('#bigs')) $('#bigs').innerHTML = ''; if ($('#pick')) $('#pick').innerHTML = ''; if ($('#flt')) $('#flt').hidden = true; return; }
  if ($('#flt')) {
    const size = view === 'recreation' ? D().fun.length : view === 'todos' ? D().todos.length : D().tickets.length; $('#flt').hidden = size < 7;
    const w = $('#fw'), a = $('#fa'), ff = $('#ff');
    if (w && w !== f) w.innerHTML = opts([['', 'Everyone'], ['a', nameOf('a')], ['b', nameOf('b')]], F.who);
    if (a && a !== f) a.innerHTML = opts([['', 'All areas'], ...areas().map(x => [x, x])], F.area);
    if (ff && ff !== f) ff.innerHTML = opts([['', 'All recreation'], ['both', 'Together'], ['a', nameOf('a')], ['b', nameOf('b')]], F.fun);
  }
  const o = openT(), od = o.filter(t => t.due && ago(t.due) > 0).length, dueNow = liveTodo().filter(t => t.next && ago(t.next) >= 0).length, tg = lastTogether();
  if (view === 'today') {
    $('#date').textContent = local(today()).toLocaleDateString(undefined, { weekday: 'long', day: 'numeric', month: 'long' });
    $('#bigs').innerHTML = `<a class="big k-tickets" href="#tickets"><b>${o.length}</b><span>open ${o.length === 1 ? 'ticket' : 'tickets'}${od ? `, ${od} overdue` : ''}</span></a><a class="big k-todos" href="#todos"><b>${dueNow}</b><span>${dueNow === 1 ? 'to-do' : 'to-dos'} due now</span></a><a class="big k-fun" href="#recreation"><b>${tg ?? '–'}</b><span>${tg === null ? 'nothing logged together yet' : `${tg === 1 ? 'day' : 'days'} since fun together`}</span></a>`;
  }
  if (view === 'recreation') pick();
  if (view === 'graphs') $$('.seg button').forEach(b => b.setAttribute('aria-pressed', b.dataset.v === F.range));
  $('#body').innerHTML = bodies[view]();
  chartRO.disconnect(); $('#tip').style.display = 'none'; $$('svg[data-ch]').forEach(s => chartRO.observe(s));
  if (key && key[0]) $$(`#body [data-act="${key[0]}"]`).find(x => x.dataset.id === key[1] && x.dataset.v === key[2])?.focus({ preventScroll: true });
}
const areas = () => [...new Set([...AREAS, ...D().tickets.map(t => t.area), ...D().todos.map(t => t.area)])].filter(Boolean);
function pick() {
  const a = D().fun.filter(f => !F.fun || f.who === F.fun), el = $('#pick'); if (!a.length) { el.innerHTML = ''; return; }
  let f = a.find(x => x.id === F.pick);
  if (!f) { f = [...a].sort((x, y) => score(y) - score(x))[0]; F.pick = f.id; }
  const d = f.did[0] ? ago(f.did[0].d) : null;
  el.innerHTML = `<p class="date">How about this one?</p><div class="pick"><strong>Admit<br>${f.who === 'both' ? 'two' : 'one'}</strong><div><h2>${esc(f.title)}</h2><div class="meta">${who(f.who, 1)}<span>${d === null ? 'Never logged' : d === 0 ? 'Done today' : `${plural(d, 'day')} since last time`}</span></div><div class="act">${btn('Did it today', 'did', f.id, '', 'main')}${a.length > 1 ? btn('Another', 'repick', '') : ''}</div></div></div>`;
}
const score = f => (f.did[0] ? ago(f.did[0].d) : 120) / (repDays(f.goal) || 45);
function repick() {
  const a = D().fun.filter(f => (!F.fun || f.who === F.fun) && f.id !== F.pick), w = a.map(f => .15 + score(f)); let r = Math.random() * sum(w), i = 0;
  while (i < a.length - 1 && (r -= w[i]) > 0) i++; F.pick = a[i].id; pick();
}

/* ---------- editor ---------- */
const field = (id, label, inner, hint = '') => `<label class="f" for="${id}">${label}${hint ? ` <em>${hint}</em>` : ''}${inner}</label>`;
const inp = (id, v, x = '') => `<input id="${id}" name="${id}" value="${esc(v)}" ${x}>`;
/* a row of buttons that behaves like one field; the hidden input holds the answer */
const pickOne = (id, label, items, v) => `<fieldset><legend>${label}</legend><input type="hidden" id="${id}" name="${id}" value="${esc(v)}"><div class="opt">${items.map(([k, l]) => `<button type="button" data-act="opt" data-for="${id}" data-v="${esc(k)}" aria-pressed="${String(k) === String(v)}">${esc(l)}</button>`).join('')}</div></fieldset>`;
const whoOpts = fun => fun ? [['both', 'Together'], ['a', nameOf('a')], ['b', nameOf('b')]] : [['', 'Either of us'], ['a', nameOf('a')], ['b', nameOf('b')], ['both', 'Both of us']];
const repIn = (v, never) => { const x = rep(v) || { n: 1, u: '' }; return `<div class="row"><input type="text" inputmode="numeric" id="e_rn" name="e_rn" maxlength="3" value="${x.n}" aria-label="How many" class="short"><select id="e_ru" name="e_ru" aria-label="Unit">${opts([['', never], ['d', 'days'], ['w', 'weeks'], ['m', 'months'], ['y', 'years']], x.u)}</select></div>`; };
const areaIn = v => field('e_area', 'Area', inp('e_area', v, 'list="areas" maxlength="40" autocomplete="off" placeholder="Home, Car, Garden"')) + `<datalist id="areas">${areas().map(a => `<option value="${esc(a)}">`).join('')}</datalist>`;
const kindRow = (c, t) => `<fieldset><legend>What is it?</legend><div class="opt kinds">${Object.entries(KIND).map(([k, l]) => `<button type="button" class="k-${k}" data-act="kind" data-v="${k}" aria-pressed="${k === c && t.status !== 'new'}">${l}</button>`).join('')}${t.status === 'new' ? '<button type="button" data-act="kind" data-v="wont" aria-pressed="false">Won’t do</button>' : ''}</div></fieldset>`;
const desc = t => field('e_title', 'Description', `<textarea id="e_title" name="e_title" class="ti" rows="2" maxlength="500">${esc(t.title)}</textarea>`);
const more = (label, v) => field('e_notes', label, `<textarea id="e_notes" name="e_notes" maxlength="8000">${esc(v)}</textarea>`);
const forms = {
  tickets: t => desc(t) + kindRow('tickets', t) + (t.status === 'new' ? more('More detail', t.notes) : pickOne('e_status', 'Where is it up to?', [...STATUS, ['wont', 'Won’t do']], t.status) + `<div id="waitBox"${t.status === 'waiting' ? '' : ' hidden'}>${field('e_waiting', 'Waiting on', inp('e_waiting', t.waiting, 'maxlength="120"'))}</div>` + pickOne('e_pri', 'Priority', PRI.map((p, i) => [i, p]), t.pri) + pickOne('e_who', 'Whose job is it?', whoOpts(), t.who) + `<div class="g2">${field('e_due', 'Due', inp('e_due', t.due, 'type="date"'))}<div>${areaIn(t.area)}</div></div>` + more('More detail', t.notes)
    + `<fieldset><legend>Steps</legend><div id="steps"></div><div class="row"><input type="text" id="e_step" maxlength="200" placeholder="Add a step" aria-label="Add a step"><button type="button" data-act="addstep">Add</button></div></fieldset><fieldset><legend>Work notes</legend><div class="row"><input type="text" id="e_note" maxlength="1000" placeholder="What happened?" aria-label="New work note"><button type="button" data-act="addnote">Add</button></div><div id="log"></div></fieldset>`),
  todos: t => desc(t) + kindRow('todos', t) + `<fieldset><legend>How often?</legend>${repIn(t.every, 'Just once')}</fieldset><div class="g2">${field('e_next', 'Next due', inp('e_next', t.next, 'type="date"'))}<div>${areaIn(t.area)}</div></div>` + pickOne('e_who', 'Whose job is it?', whoOpts(), t.who) + pickOne('e_from', 'Count the next one from', [['done', 'The day it’s done'], ['due', 'The day it was due']], t.from) + more('More detail', t.notes) + '<fieldset><legend>Times it was done</legend><div id="hist"></div></fieldset>',
  fun: f => desc(f) + kindRow('fun', f) + pickOne('e_who', 'Who is it for?', whoOpts(1), f.who) + `<fieldset><legend>How often would you like to?</legend>${repIn(f.goal, 'No target')}</fieldset>` + more('Notes', f.notes)
    + `<fieldset><legend>Times you did it</legend><div class="row"><input type="date" id="e_did" max="${today()}" value="${today()}" aria-label="Date you did it"><button type="button" data-act="adddid">Add</button></div><div id="hist"></div></fieldset>`,
  cfg: c => `<p>Names show on tickets and graphs for both of you.</p><div class="g2">${field('e_a', me() === 'b' ? 'Your partner' : 'Your name', inp('e_a', c.a || '', 'maxlength="24"'))}${field('e_b', me() === 'b' ? 'Your name' : 'Your partner', inp('e_b', c.b || '', 'maxlength="24"'))}</div>`
    + pickOne('e_me', 'Who uses this device?', [['a', nameOf('a')], ['b', nameOf('b')]], me()) + (S.mode === 'fb' ? `<div class="row">${btn('Lock this device', 'lock', '')}</div>` : '')
    + `<fieldset><legend>Backup</legend><p>Copy everything as text to keep somewhere safe. Loading a backup adds what’s missing and leaves the rest alone.</p><div class="row wrap">${btn('Copy a backup', 'backup', '')}${btn('Load a backup', 'showload', '')}</div><div id="loadBox" hidden><textarea id="bk" class="box" aria-label="Backup text" placeholder="Paste the backup here"></textarea><div class="row">${btn('Load it', 'load', '')}</div></div></fieldset>`
    + (S.demo ? '' : `<fieldset><legend>Example data</legend><p>Fill the screens with a made-up household to see how the graphs look. Your own entries are left alone.</p><div class="row">${btn('See it with example data', 'demo', '')}</div></fieldset>`) + `<p class="nil">Life Tickets ${VERSION}</p>`
};
const TITLES = { tickets: t => t.status === 'new' ? `New, no. ${t.n}` : `Ticket ${t.n}`, todos: () => 'To-do', fun: () => 'Recreation', cfg: () => 'Settings' };
function edit(c, id, kept) {
  const x = c === 'cfg' ? D().cfg : find(c, id); if (!x) return;
  ed = { c, id, x, sub: {} }; const d = $('#ed'); d.className = x.status === 'new' ? 'k-new' : 'k-' + c;
  d.innerHTML = `<form novalidate><div class="dh"><h2 id="edT">${esc(TITLES[c](x))}</h2><button type="button" class="ghost" data-act="close">Close</button></div><div class="db">${forms[c](x)}</div><div class="df"><button class="go">Save</button><button type="button" class="no" data-act="close" id="cancel">Cancel</button>${c === 'cfg' ? '' : '<button type="button" class="no del" data-act="delete">Delete</button>'}</div></form>`;
  ed.was = vals(); if (kept) { for (const k in kept.v) setField(k, kept.v[k]); ed.sub = kept.sub || {}; toggleWait(); }
  subs(); if (!d.open) d.showModal(); $('#edT').tabIndex = -1; $('#edT').focus();
}
const setField = (id, v) => { const e = $('#' + id); if (!e) return; e.value = v; $$(`#ed [data-for="${id}"]`).forEach(b => b.setAttribute('aria-pressed', b.dataset.v === String(v))); if (id === 'e_status') toggleWait(); };
const vals = () => Object.fromEntries($$('#ed [name]').map(e => [e.name, e.value]));
const toggleWait = () => { const w = $('#waitBox'); if (w) w.hidden = $('#e_status').value !== 'waiting'; };
const cur = k => { const m = Object.fromEntries((ed.x[k] || []).map(({ id, ...v }) => [id, v])); for (const i in ed.sub[k] || {}) { if (ed.sub[k][i] === null) delete m[i]; else m[i] = { ...m[i], ...ed.sub[k][i] }; } return Object.entries(m); };
const setSub = (k, i, v) => { (ed.sub[k] ||= {})[i] = v && ed.sub[k][i] ? { ...ed.sub[k][i], ...v } : v; subs(); };
function subs() {
  const when = ms => new Date(ms).toLocaleString(undefined, { day: 'numeric', month: 'short', hour: 'numeric', minute: '2-digit' });
  if ($('#steps')) $('#steps').innerHTML = cur('steps').sort((a, b) => a[1].o - b[1].o).map(([i, s]) => `<div class="li"><label><input type="checkbox" data-step="${esc(i)}"${s.d ? ' checked' : ''}><span>${esc(s.t)}</span></label><button type="button" data-act="rm" data-k="steps" data-i="${esc(i)}" aria-label="Remove step ${esc(s.t)}">Remove</button></div>`).join('');
  if ($('#log')) $('#log').innerHTML = cur('log').sort((a, b) => b[1].at - a[1].at).map(([i, l]) => `<div class="li"><p>${esc(l.t)}<small>${esc(l.by ? nameOf(l.by) : '')} ${when(l.at)}</small></p><button type="button" data-act="rm" data-k="log" data-i="${esc(i)}" aria-label="Remove note">Remove</button></div>`).join('');
  if ($('#hist')) { const k = ed.c === 'fun' ? 'did' : 'done', a = cur(k).sort((x, y) => x[1].d < y[1].d ? 1 : -1); $('#hist').innerHTML = a.slice(0, 60).map(([i, h]) => `<div class="li"><p>${fmt(h.d)}<small>${esc(h.by ? 'Logged by ' + nameOf(h.by) : '')}${h.due && h.d > h.due ? `${h.by ? ', ' : ''}${plural(num(h.d) - num(h.due), 'day')} late` : ''}</small></p><button type="button" data-act="rm" data-k="${k}" data-i="${esc(i)}" aria-label="Remove ${fmt(h.d)}">Remove</button></div>`).join('') || '<p class="nil">Nothing logged yet.</p>'; }
}
const dirty = () => ed && (JSON.stringify(vals()) !== JSON.stringify(ed.was) || Object.keys(ed.sub).length || $('#e_note')?.value.trim() || $('#e_step')?.value.trim() || $('#bk')?.value.trim());
function closeEd(force) {
  if (!ed) return;
  if (!force && dirty() && !ed.warned) { ed.warned = true; $('#cancel').textContent = 'Discard changes'; $('#cancel').focus(); return; }
  document.body.append($('#toast')); ed = null; $('#ed').close(); $('#ed').innerHTML = '';
}
/* what the form changed, or null if it can't be saved yet */
function changes() {
  const v = vals(), { c, x } = ed; if (!v.e_title.trim()) { $('#e_title').focus(); toast('Add a description first.'); return null; }
  addNote(); addStep();
  const gap = () => { const n = parseInt(v.e_rn), u = v.e_ru; return u ? (n > 0 ? n : 1) + u : ''; }, w = { title: v.e_title.trim(), notes: v.e_notes };
  if (v.e_who !== undefined) w.who = v.e_who;
  if (c === 'tickets' && v.e_status) Object.assign(w, { status: v.e_status, pri: +v.e_pri, due: DY(v.e_due), area: v.e_area.trim(), waiting: v.e_waiting.trim() });
  if (c === 'todos') Object.assign(w, { every: gap(), next: DY(v.e_next), from: v.e_from, area: v.e_area.trim() });
  if (c === 'fun') w.goal = gap();
  const p = {}; for (const k in w) if (w[k] !== x[k]) p[k] = w[k];
  if (p.status) p.closed = SHUT.includes(p.status) ? Date.now() : null;
  if (c === 'todos' && (p.next || p.every)) p.ended = null;
  return Object.assign(p, ed.sub);
}
function save() {
  if (!ed || !can()) return; const { c, id, x } = ed;
  if (c === 'cfg') {
    const v = vals(), n = { a: v.e_a.trim(), b: v.e_b.trim() };
    if (S.demo) S.demo.cfg = { ...S.demo.cfg, ...n };
    else { store.set('lt-me', v.e_me); if (n.a !== (x.a || '') || n.b !== (x.b || '')) saveCfg(n); }
    closeEd(1); head(); render(); toast('Saved.'); return;
  }
  const p = changes(); if (!p) return; closeEd(1);
  if (Object.keys(p).length) { patch(c, id, p); toast('Saved.'); }
}
const saveCfg = n => queue('config/home', () => S.db.doc('config/home').set(n));
function setKind(to) {
  if (!ed) return; const { c, id, x } = ed; if (to === c && x.status !== 'new') return;
  const p = changes(); if (!p) return; closeEd(1);
  if (to === 'wont') { convert(c, id, c, { status: 'wont', closed: Date.now() }, p); return; }
  if (!convert(c, id, to, to === c ? { status: 'open' } : {}, p)) return;
  let n = 0; const go = () => { const y = find(to, id); if (y && y.status !== 'new') edit(to, id); else if (n++ < 60) setTimeout(go, 50); }; go();
}
const addNote = () => { const e = $('#e_note'); if (e && e.value.trim()) { setSub('log', uid(), { t: e.value.trim(), at: Date.now(), by: me() }); e.value = ''; } };
const addStep = () => { const e = $('#e_step'); if (e && e.value.trim()) { setSub('steps', uid(), { t: e.value.trim(), d: false, o: Date.now() }); e.value = ''; } };

/* ---------- backup ---------- */
async function backup() {
  if (!can()) return; const text = JSON.stringify({ app: 'life-tickets', v: 1, config: { a: D().cfg.a, b: D().cfg.b }, ...RAW() });
  try { await navigator.clipboard.writeText(text); toast('Copied. Paste it somewhere safe.'); }
  catch { $('#loadBox').hidden = false; $('#bk').value = text; $('#bk').select(); toast('Copy the text in the box.'); }
}
async function loadBackup() {
  if (!can()) return; let b; try { b = JSON.parse($('#bk').value); } catch { } if (!b || b.app !== 'life-tickets') { toast('That isn’t a Life Tickets backup. Paste the whole text.'); return; }
  /* the two people may be the other way round in the backup, so match them by name */
  const c = D().cfg, eq = (x, y) => x && y && T(x).toLowerCase() === T(y).toLowerCase(), swap = eq(b.config?.a, c.b) || eq(b.config?.b, c.a);
  const flip = o => Object.fromEntries(Object.entries(o).map(([k, v]) => [k, (k === 'who' || k === 'by') && (v === 'a' || v === 'b') ? (v === 'a' ? 'b' : 'a') : v && typeof v === 'object' ? flip(v) : v]));
  let n = 0; const LISTS = ['tickets', 'todos', 'fun'];
  for (const l of LISTS) for (const [id, d] of Object.entries(b[l] || {})) if (/^[\w-]{1,60}$/.test(id) && d && typeof d === 'object' && !LISTS.some(k => RAW()[k][id])) { n++; create(l, swap ? flip(d) : d, id); }
  if (!S.demo && !c.a && b.config?.a) saveCfg({ a: T(b.config.a), b: T(b.config.b) });
  closeEd(1); toast(n ? `${plural(n, 'entry', 'entries')} added.` : 'Everything in that backup is already here.');
}

/* ---------- example data: made up, held in memory only ---------- */
function demo() {
  closeEd(1); let seed = 7; const R = () => (seed = seed * 16807 % 2147483647) / 2147483647, t0 = num(today()), ms = n => Date.now() - n * 864e5, d = n => day(t0 + n);
  for (const c in demoRaw) demoRaw[c] = {};
  const tk = [['Find a present for the grandparents', 'Gifts', 1, 'open', 9, '', 6, 'both'], ['Fix the wheel bearing on the vintage car', 'Car', 2, 'doing', 41, '', '', 'a'], ['Renew the passports', 'Admin', 1, 'waiting', 23, '', 20, 'b', 'the passport office'], ['Fix the dripping kitchen tap', 'Home', 1, 'open', 5, '', -2, 'a'], ['Compare home insurance quotes', 'Money', 2, 'open', 13, '', 12, 'b'], ['Get a quote for the back fence', 'Garden', 3, 'waiting', 104, '', '', 'a', 'the fence company'], ['Sort out the spare room', 'Home', 3, 'open', 68, '', '', 'both'], ['Book the dentist', 'Health', 2, 'open', 2, '', 16, 'b'],
    ...['Replace the hall light', 'Return the parcel', 'Cancel the old phone plan', 'Hang the pictures', 'Lodge the tax return', 'Repair the garden gate', 'Birthday present for Mum', 'Service the lawn mower', 'New tyres', 'Update the wills', 'Fix the squeaky door', 'Book the carpet cleaner', 'Sell the old couch', 'Replace the car battery', 'Order new glasses', 'Fix the wifi in the garage', 'Clear the shed', 'Renew the car registration', 'Replace the shower head', 'Plan the anniversary dinner'].map((t, i) => { const c = 12 + i * 15 + Math.floor(R() * 12); return [t, AREAS[i % 8], 1 + i % 3, 'done', c, Math.max(1, c - 3 - Math.floor(R() * 34)), '', ['a', 'b', 'both'][i % 3]]; })];
  tk.push(['The back gate is squeaking', '', 2, 'new', 1, '', '', ''], ['Learn to make pasta', '', 2, 'new', 0, '', '', '']);
  tk.sort((a, b) => b[4] - a[4]).forEach((t, i) => demoRaw.tickets['t' + i] = { n: i + 1, title: t[0], area: t[1], pri: t[2], status: t[3], created: ms(t[4]), closed: t[5] === '' ? null : ms(t[5]), due: t[6] === '' ? '' : d(t[6]), who: t[7], waiting: t[8] || '', steps: /bearing/.test(t[0]) ? { a: { t: 'Order the bearing kit', d: true, o: 1 }, b: { t: 'Borrow a press', d: true, o: 2 }, c: { t: 'Fit it and torque the hub', d: false, o: 3 }, e: { t: 'Test drive', d: false, o: 4 } } : {}, log: /bearing/.test(t[0]) ? { a: { t: 'Kit arrived. The old one is well and truly seized.', at: ms(6), by: 'a' } } : {} });
  [['Mow the lawn', '4w', 'Garden', 'a', 3], ['Change the bed sheets', '2w', 'Home', 'both', 0], ['Water the plants', '1w', 'Garden', 'b', 2], ['Test the smoke alarms', '3m', 'Home', 'a', 24], ['Check tyres and oil', '1m', 'Car', 'a', -4], ['Clean the fridge', '2m', 'Home', 'b', 17], ['Back up the photos', '1m', 'Admin', 'b', 11], ['Clean the gutters', '6m', 'Home', 'a', 45]].forEach(([title, e, area, w, n], i) => {
    const done = {}, g = repDays(e); let x = n - g, k = 0; while (x > -365) { const late = R() < .28 ? 1 + Math.floor(R() * 4) : 0; if (x + late <= 0) done['h' + k++] = { d: d(x + late), due: d(x), by: w === 'both' ? (k % 2 ? 'a' : 'b') : w }; x -= g; }
    demoRaw.todos['d' + i] = { title, every: e, area, who: w, next: d(n), from: 'done', created: ms(365), done };
  });
  demoRaw.todos.o1 = { title: 'Return the library books', every: '', area: 'Family', who: 'b', next: d(1), created: ms(4), done: {} };
  [['Dinner out', 'both', '1m', 19, 34], ['Walk somewhere new', 'both', '2w', 31, 24], ['Film night', 'both', '2w', 6, 13], ['Weekend away', 'both', '3m', 118, 100], ['Board games', 'both', '1m', 52, 40], ['Drive the vintage car', 'a', '1m', 63, 38], ['Fishing', 'a', '2m', 27, 66], ['Yoga class', 'b', '1w', 4, 9], ['Lunch with friends', 'b', '1m', 22, 30], ['Pottery', 'b', '2m', 88, 55]].forEach(([title, w, goal, last, gap], i) => { const did = {}; let x = last, k = 0; while (x < 365) { did['h' + k++] = { d: d(-x), by: w === 'both' ? 'a' : w }; x += Math.max(2, Math.round(gap * (.6 + R() * .8))); } demoRaw.fun['f' + i] = { title, who: w, goal, created: ms(365), did }; });
  S.demo = { tickets: [], todos: [], fun: [], cfg: { a: S.live.cfg.a || 'Me', b: S.live.cfg.b || 'Partner' } }; F.pick = F.ask = null; F.who = F.area = F.fun = F.q = ''; head(); demoSync(); scrollTo(0, 0);
}

/* ---------- events ---------- */
const answer = b => {
  const id = b.dataset.id, v = b.dataset.v, q = F.ask?.q, isNew = !!D().tickets.find(t => t.id === id && t.status === 'new'); if (!can()) return; F.ask = null;
  if (q === 'often') isNew ? convert('tickets', id, 'todos', { every: v }) : patch('todos', id, { every: v });
  if (q === 'who') isNew ? convert('tickets', id, 'fun', { who: v }) : patch('fun', id, { who: v });
  if (q === 'later') snooze(id, +v); render();
};
async function unlock() {
  const say = t => { const m = $('#pkMsg'); if (m) m.textContent = t; }, b = $('#lock button'), typed = $('#pk').value; b.disabled = true; say('Looking…');
  try {
    if (!navigator.onLine) throw { code: 'unavailable' };
    const { key, found, short } = await S.fb.find(typed);
    if (found) return enter(key);
    if (short) say('Nothing is saved under that passkey. For a new list, use at least 8 characters, so a stranger can’t guess it.');
    else { S.fresh = key; S.gate = 'fresh'; render(); }
  } catch (e) {
    console.error(e);
    if (e.code === 'permission-denied') { S.gate = 'denied'; render(); }
    else say(e.code === 'unavailable' ? 'No connection. You need to be online the first time.' : 'That didn’t work. Try again.');
  }
  b.disabled = false; $('#pk')?.select();
}
function introduce() {
  const mine = $('#nmMe').value.trim(), other = $('#nmYou').value.trim(), c = S.live.cfg; if (!mine || !other) return;
  const same = (x, y) => x.toLowerCase() === y.toLowerCase(), k = same(mine, c.b) || same(other, c.a) ? 'b' : 'a';
  store.set('lt-me', k); saveCfg(k === 'a' ? { a: mine, b: other } : { a: other, b: mine });
}
const acts = {
  open: b => edit(b.dataset.c, b.dataset.id), todo: b => doTodo(b.dataset.id), did: b => didFun(b.dataset.id), status: b => setStatus(b.dataset.id, b.dataset.v), repick, settings: () => S.demo || (S.ready && !S.gate) ? edit('cfg') : S.gate || can(),
  sort: b => { const v = b.dataset.v, id = b.dataset.id; if (v === 'tickets') convert('tickets', id, 'tickets', { status: 'open' }); else if (v === 'wont') setStatus(id, 'wont'); else { F.ask = { id, q: v === 'todos' ? 'often' : 'who' }; render(); $(`[data-act=answer][data-id="${id}"]`)?.focus({ preventScroll: true }); } },
  answer, unask: () => { F.ask = null; render(); }, later: b => { F.ask = { id: b.dataset.id, q: 'later' }; render(); },
  opt: b => setField(b.dataset.for, b.dataset.v), kind: b => setKind(b.dataset.v),
  backup, showload: () => { $('#loadBox').hidden = false; $('#bk').focus(); }, load: loadBackup,
  iam: b => { store.set('lt-me', b.dataset.v); render(); }, lock: leave, fresh: () => enter(S.fresh), reload: () => location.reload(),
  demo, undemo: () => { S.demo = null; F.pick = F.ask = null; F.who = F.area = F.fun = F.q = ''; head(); render(); }, alldone: () => { F.allDone = true; render(); }, range: b => { F.range = b.dataset.v; render(); },
  idea: b => { if (!can()) return; const c = b.dataset.c, d = blank[c](); d.title = b.dataset.t; if (c === 'fun') d.goal = b.dataset.e; else d.every = b.dataset.e; const id = create(c, d); toast(`Added ${d.title}.`, () => erase(c, id)); },
  close: () => closeEd(), delete: () => { const { c, id } = ed; closeEd(1); if (can()) remove(c, id); }, addnote: addNote, addstep: addStep,
  adddid: () => { const v = $('#e_did').value; if (isDay(v) && v <= today()) setSub('did', uid(), { d: v, by: me() }); else toast('Pick a day up to today.'); }, rm: b => setSub(b.dataset.k, b.dataset.i, null)
};
document.addEventListener('click', e => {
  const b = e.target.closest('button[data-act]'); if (b) { acts[b.dataset.act]?.(b); return; }
  const t = e.target.closest('#body .tk'); if (t && !e.target.closest('button,a,input,select') && !String(getSelection())) $('.ttl', t)?.click();
});
$('#gear').onclick = acts.settings;
document.addEventListener('submit', e => {
  e.preventDefault(); const f = e.target; if (f.closest('#ed')) return save();
  if (f.id === 'lock') return unlock(); if (f.id === 'whoami') return introduce();
  if (!f.matches('.cap') || !add(f.dataset.c, $('#qa').value)) return;
  $('#qa').value = '';
  /* on a touch screen, put the keyboard away and bring the new card into view */
  if (drag) $('#qa').focus({ preventScroll: true }); else { $('#qa').blur(); setTimeout(() => $('#body .sec')?.scrollIntoView({ block: 'center' }), 250); }
});
document.addEventListener('change', e => {
  const t = e.target;
  if (t.dataset.step) setSub('steps', t.dataset.step, { d: t.checked });
  else if (t.id === 'fw') { F.who = t.value; render(); } else if (t.id === 'fa') { F.area = t.value; render(); } else if (t.id === 'fs') { F.sort = t.value; render(); } else if (t.id === 'ff') { F.fun = t.value; F.pick = null; render(); }
});
document.addEventListener('input', e => { if (e.target.id === 'fq') { F.q = e.target.value; render(); } });
document.addEventListener('toggle', e => { const k = e.target.dataset?.k; if (e.target.matches?.('details.tb')) e.target.open ? tbOpen.add(k) : tbOpen.delete(k); }, true);
document.addEventListener('keydown', e => {
  if (e.key !== 'Enter' || e.isComposing) return; const id = e.target.id;
  if (id === 'qa' && !e.shiftKey) { e.preventDefault(); e.target.form.requestSubmit(); }
  if (id === 'e_note' || id === 'e_step') { e.preventDefault(); id === 'e_note' ? addNote() : addStep(); }
});
$('#ed').addEventListener('cancel', e => { e.preventDefault(); closeEd(); });
$('#ed').addEventListener('click', e => { if (e.target === e.currentTarget) closeEd(); });
let dragId = null;
document.addEventListener('dragstart', e => { const t = e.target.closest?.('.tk[draggable]'); if (t) { dragId = t.dataset.id; e.dataTransfer.effectAllowed = 'move'; e.dataTransfer.setData('text/plain', ''); } });
document.addEventListener('dragover', e => { const c = dragId && e.target.closest?.('.col'); $$('.col.over').forEach(x => x !== c && x.classList.remove('over')); if (c) { e.preventDefault(); c.classList.add('over'); } });
document.addEventListener('drop', e => { const c = dragId && e.target.closest?.('.col'); if (c) { e.preventDefault(); setStatus(dragId, c.dataset.status); } });
document.addEventListener('dragend', () => { dragId = null; $$('.col.over').forEach(x => x.classList.remove('over')); });
const route = () => { const h = location.hash.slice(1), v = Object.hasOwn(VIEWS, h) ? h : 'today'; if (v !== view || !$('#body')) { view = v; F.q = ''; F.ask = null; head(); render(); scrollTo(0, 0); } };
addEventListener('hashchange', route);
const tickDay = () => { if (today() !== lastDay) { lastDay = today(); render(); } };
setInterval(tickDay, 60000); document.addEventListener('visibilitychange', () => document.hidden || tickDay());

/* ---------- start: keep what was being typed when the page updates itself ---------- */
const hot = window.claude?.hot;
hot?.snapshot?.(() => ({ view, F, demo: !!S.demo, qa: $('#qa')?.value || '', ed: ed && ed.c !== 'cfg' ? { c: ed.c, id: ed.id, v: vals(), sub: ed.sub } : null }));
let kept = null, stops = [];
const start = s => {
  if (s && s.F) { Object.assign(F, s.F); kept = s.ed; if (Object.hasOwn(VIEWS, s.view)) view = s.view; }
  if (Object.hasOwn(VIEWS, location.hash.slice(1))) view = location.hash.slice(1);
  head(); render(); if (s && s.qa && $('#qa')) $('#qa').value = s.qa; if (s && s.demo) demo(); window.claude?.use ? viaClaude() : viaFirebase();
};
const reopen = () => { if (kept && find(kept.c, kept.id)) edit(kept.c, kept.id, kept); kept = null; };

/* the page runs in two places: inside Claude, on its built-in store, or on Firebase Hosting, on Firestore */
async function viaClaude() {
  S.mode = 'claude'; let db = null, user = null;
  try { [db, user] = await Promise.all([window.claude.use('db'), window.claude.use('user')]); } catch { }
  try { S.owner = (await user?.isOwner()) ?? false; } catch { }
  if (!db) { S.msg = 'Sign in to Claude with an account that has been invited to see and change these tickets.'; render(); return; }
  listen(db);
}
/* the passkey picks which list this device syncs; the device then remembers it */
const clear = gate => {
  stops.forEach(f => f()); stops = []; S.ready = false; S.msg = ''; S.gate = gate; S.demo = null;
  S.live = { tickets: [], todos: [], fun: [], cfg: {} }; for (const c in raw) raw[c] = {}; closeEd(1); render();
};
function enter(key) { store.set('lt-key', key); clear(''); listen(S.fb.home(key)); }
function leave() { store.set('lt-key', ''); store.set('lt-me', ''); clear('passkey'); }
async function viaFirebase() {
  S.mode = 'fb';
  try { S.fb = await (await import('./firebase.js')).connect(); const key = store.get('lt-key'); if (key) enter(key); else clear('passkey'); }
  catch (e) { console.error(e); S.msg = e.message === 'no-config' ? 'This copy isn’t connected to Firebase yet. Add firebase-config.json, as the README describes.' : 'The app could not start. Check your connection and reload the page.'; render(); }
}
function listen(db) {
  S.db = db; const need = new Set(['tickets', 'todos', 'fun', 'cfg']);
  const slow = setTimeout(() => { S.msg = 'Your saved data can’t be reached yet. Still trying.'; render(); }, 10000);
  const got = (k, snap) => {
    /* a copy kept on this device is good enough to show on Firestore, which catches up by itself */
    if (!snap.metadata.fromCache || (S.mode === 'fb' && (snap.docs ? snap.docs.length : snap.data()))) need.delete(k); else if (S.mode === 'fb' && need.size < 4 && !navigator.onLine) need.clear();
    if (!need.size && !S.ready) { clearTimeout(slow); S.ready = true; S.msg = ''; setTimeout(reopen); }
    if (S.ready && !S.demo) render();
  };
  const fail = e => { clearTimeout(slow); S.ready = false; if (S.mode === 'fb' && e?.code === 'permission-denied') S.gate = 'denied'; else S.msg = 'The connection to your saved data was lost. Reopen the page to carry on.'; render(); };
  for (const c of ['tickets', 'todos', 'fun']) stops.push(db.collection(c).onSnapshot(q => {
    raw[c] = {}; const here = new Set(q.docs.map(x => x.id)); for (const h of [...hide]) if (h.startsWith(c + '/') && !here.has(h.slice(c.length + 1))) hide.delete(h);
    S.live[c] = q.docs.filter(x => !hide.has(`${c}/${x.id}`)).map(x => { const d = x.data() || {}; raw[c][x.id] = d; return norm[c](x.id, d); }); got(c, q);
  }, fail));
  stops.push(db.doc('config/home').onSnapshot(s => { const d = s.data() || {}; S.live.cfg = { a: T(d.a), b: T(d.b) }; got('cfg', s); }, fail));
}
hot?.ready ? hot.ready(start) : start(hot?.data);
}

