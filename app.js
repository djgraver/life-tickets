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
/* index.html asks for style.css and app.js by this version too, so a page never mixes new and old files. Change all three */
const VERSION = 'v19';
const PRI = ['Urgent', 'High', 'Normal', 'Low'];
const AREAS = ['Home', 'Garden', 'Car', 'Gifts', 'Family', 'Money', 'Health', 'Admin'];
const ANY = [...STATUS, ['wont', 'Won’t do'], ['new', 'New']], SHUT = ['done', 'wont'];
const REPS = [['', 'Just once'], ['1w', 'Weekly'], ['2w', '2 weeks'], ['4w', '4 weeks'], ['1m', 'Monthly'], ['3m', '3 months'], ['6m', '6 months'], ['1y', 'Yearly']];
const TODO_IDEAS = [['Change the bed sheets', '2w'], ['Water the plants', '1w'], ['Clean the fridge', '2m'], ['Test the smoke alarms', '1m'], ['Check tyres and oil', '1m'], ['Back up the photos', '1m'], ['Clean the gutters', '6m']];
const FUN_IDEAS = [['Dinner out', '1m'], ['Walk somewhere new', '2w'], ['Film night', '2w'], ['Board games', '1m'], ['Weekend away', '3m'], ['Have friends over', '1m'], ['Day trip', '2m']];
const VIEWS = { today: 1, tickets: 1, todos: 1, recreation: 1, graphs: 1 };
const SECTION = { tickets: 'tickets', todos: 'todos', fun: 'recreation' };
const KIND = { tickets: 'Ticket', todos: 'To-do', fun: 'Recreation' };

/* ---------- state ---------- */
const S = { live: { tickets: [], todos: [], fun: [], cfg: {} }, demo: null, ready: false, db: null, mode: '', owner: false, gate: '', msg: '' };
const F = { q: '', who: '', area: '', sort: { tickets: 'new', todos: 'due', fun: 'next' }, fun: '', range: '12w', allDone: false, ask: null, hot: null, fold: {} };
let view = 'today', ed = null, lastDay = today();
const D = () => S.demo || S.live;
/* for this visit only, so it lasts through a reload */
const visit = { get: k => { try { return sessionStorage.getItem(k); } catch { return null; } }, set: (k, v) => { try { sessionStorage.setItem(k, v); } catch { } } };
/* F.fold: which status groups are folded away on Tickets. Each device remembers its own */
const store = { get: k => { try { return localStorage.getItem(k); } catch { return null; } }, set: (k, v) => { try { localStorage.setItem(k, v); } catch { } } };
/* nobody signs in, so each device remembers who uses it */
const me = () => { const v = store.get('lt-me'); return v === 'a' || v === 'b' ? v : S.mode === 'fb' ? (S.demo ? 'a' : '') : S.owner ? 'a' : 'b'; };
const nameOf = k => k === 'a' ? D().cfg.a || 'Me' : k === 'b' ? D().cfg.b || 'Partner' : kids().find(x => x.id === k)?.name || '';

/* who something is for: '' (nobody yet), one person, 'both' adults, 'all', or a few joined up like "a+k3f" */
const kids = () => D().cfg.kids || [];
const crew = () => ['a', 'b', ...kids().map(k => k.id)];
const folk = w => w === 'all' ? crew() : w === 'both' ? ['a', 'b'] : w ? crew().filter(p => w.split('+').includes(p)) : [];
const joinUp = list => { const p = crew().filter(x => list.includes(x)); return p.length > 2 && p.length === crew().length ? 'all' : p.join() === 'a,b' ? 'both' : p.join('+'); };
const whoWord = (w, fun) => { const p = folk(w); return p.length > 2 && p.length === crew().length ? 'Everyone' : p.join() !== 'a,b' ? p.map(nameOf).join(', ') : kids().length ? `${nameOf('a')} and ${nameOf('b')}` : fun ? 'Together' : 'Both'; };

/* saved data is coerced once here, so the rest can trust types */
const map = (o, f) => o && typeof o === 'object' ? Object.entries(o).filter(([, v]) => v && typeof v === 'object').map(([id, v]) => ({ id, ...f(v) })) : [];
const T = s => typeof s === 'string' ? s : '', N = n => Number.isFinite(n) ? n : 0, W = s => typeof s === 'string' && /^(all|both|(a|b|k\w{1,40})(\+(a|b|k\w{1,40}))*)$/.test(s) ? s : '', DY = s => isDay(s) ? s : '';
const stepsOf = o => map(o, v => ({ t: T(v.t), d: !!v.d, o: N(v.o) })).sort((a, b) => a.o - b.o);
const logOf = o => map(o, v => ({ t: T(v.t), at: N(v.at), by: W(v.by) })).sort((a, b) => b.at - a.at);
const norm = {
  tickets: (id, d) => ({ id, n: N(d.n), title: T(d.title) || 'Untitled', notes: T(d.notes), status: ANY.some(s => s[0] === d.status) ? d.status : 'open', pri: [0, 1, 2, 3].includes(d.pri) ? d.pri : 2, area: T(d.area), who: W(d.who), due: DY(d.due), waiting: T(d.waiting), created: N(d.created), closed: SHUT.includes(d.status) ? N(d.closed) : 0,
    steps: stepsOf(d.steps), log: logOf(d.log) }),
  todos: (id, d) => ({ id, n: N(d.n), title: T(d.title) || 'Untitled', notes: T(d.notes), area: T(d.area), who: W(d.who), every: rep(d.every) ? d.every : '', from: d.from === 'due' ? 'due' : 'done', next: DY(d.next), created: N(d.created), ended: N(d.ended), steps: stepsOf(d.steps), log: logOf(d.log),
    done: map(d.done, v => ({ d: DY(v.d), due: DY(v.due), by: W(v.by) })).filter(v => v.d).sort((a, b) => a.d < b.d ? 1 : -1) }),
  fun: (id, d) => ({ id, n: N(d.n), title: T(d.title) || 'Untitled', notes: T(d.notes), who: W(d.who) || 'both', goal: rep(d.goal) ? d.goal : '', created: N(d.created),
    did: map(d.did, v => ({ d: DY(v.d), by: W(v.by) })).filter(v => v.d).sort((a, b) => a.d < b.d ? 1 : -1) })
};

/* ---------- colours: each person's own choice, saved with the data ---------- */
const PAINT = [['night', 'Today and Graphs'], ['tickets', 'Tickets'], ['todos', 'To-do'], ['fun', 'Recreation']];
const BRIGHT = [['#d9402b', 'Red'], ['#f5b81f', 'Gold'], ['#2e8b45', 'Green'], ['#2b62d9', 'Blue'], ['#7a3fc2', 'Purple'], ['#d0357f', 'Pink']];
const DARK = [['#211d2b', 'Charcoal'], ['#1c3a6b', 'Navy'], ['#1d4a38', 'Forest'], ['#5a2150', 'Plum'], ['#5c3420', 'Brown'], ['#475569', 'Slate']];
/* ready-made sets of soft colours, each with a darker shade to match for Today and Graphs */
const SCHEMES = [
  ['Autumn', { tickets: '#eba288', todos: '#93bfae', fun: '#f2d08f', night: '#4d3327' }],
  ['Cooler', { tickets: '#a8bff0', todos: '#9fd8cc', fun: '#d0b8ea', night: '#2c3a5c' }],
  ['Summer', { tickets: '#f9a6a8', todos: '#98d3ee', fun: '#fbe18c', night: '#1d4b57' }]
];
const USUAL = { night: '#211d2b', tickets: '#d9402b', todos: '#2b62d9', fun: '#f5b81f' };
const swatches = k => k === 'night' ? DARK : BRIGHT;
const HEX = s => typeof s === 'string' && /^#[0-9a-f]{6}$/i.test(s) ? s.toLowerCase() : '';
const lookFrom = d => Object.fromEntries(PAINT.map(([k]) => [k, HEX(d?.[k])]).filter(x => x[1]));
const lookOf = p => ({ ...USUAL, ...(D().cfg.look?.[p] || {}) });
const rgb = h => [1, 3, 5].map(i => parseInt(h.slice(i, i + 2), 16));
const mix = (h, to, k) => '#' + rgb(h).map((v, i) => Math.round(v + (rgb(to)[i] - v) * k).toString(16).padStart(2, '0')).join('');
const lum = h => { const [r, g, b] = rgb(h).map(v => (v /= 255) <= .04045 ? v / 12.92 : ((v + .055) / 1.055) ** 2.4); return .2126 * r + .7152 * g + .0722 * b; };
const contrast = (x, y) => { const a = lum(x), b = lum(y); return (Math.max(a, b) + .05) / (Math.min(a, b) + .05); };
const toHsl = h => { const [r, g, b] = rgb(h).map(v => v / 255), x = Math.max(r, g, b), n = Math.min(r, g, b), d = x - n, l = (x + n) / 2; return [d ? (x === r ? (g - b) / d + 6 : x === g ? (b - r) / d + 2 : (r - g) / d + 4) * 60 % 360 : 0, d ? d / (1 - Math.abs(2 * l - 1)) * 100 : 0, l * 100].map(Math.round); };
const fromHsl = ([h, s, l]) => { s /= 100; l /= 100; const a = s * Math.min(l, 1 - l); return '#' + [0, 8, 4].map(n => { const k = (n + h / 30) % 12; return Math.round((l - a * Math.max(-1, Math.min(k - 3, 9 - k, 1))) * 255).toString(16).padStart(2, '0'); }).join(''); };
const alike = (x, y) => Math.hypot(...rgb(x).map((v, i) => (v - rgb(y)[i]) * [.55, .77, .33][i])) < 45;
/* any colour can be picked, so the writing on it, the current tab and the graphs each get a shade that can be read */
const shades = h => {
  const W1 = '#ffffff', K1 = '#1d1a26', on = contrast(h, W1) >= contrast(h, K1) ? W1 : K1, dk = mix(h, '#000000', on === W1 ? .22 : .14), onD = contrast(dk, W1) >= contrast(dk, K1) ? W1 : K1;
  /* a pale colour is deepened for graphs, not just dimmed, so it still looks like itself */
  let s = h; const v = toHsl(h); v[1] = Math.max(...rgb(h)) - Math.min(...rgb(h)) > 24 ? Math.max(v[1], 55) : Math.min(v[1], 10); while (contrast(s, W1) < 3) { v[2] -= 2; s = fromHsl(v); } let sd = s; while (contrast(sd, '#24212c') < 3.5) sd = mix(sd, W1, .08);
  const ld = (x, y) => `light-dark(${x},${y})`;
  return { line: s, css: { '': ld(h, dk), '-on': ld(on, onD), '-nav': ld(on === W1 ? h : W1, onD === W1 ? dk : W1), '-line': ld(s, sd) } };
};
let painted = '';
function paint(look = ed?.look || (S.ready || S.demo ? lookOf(me()) : null)) {
  if (!look) { try { look = JSON.parse(store.get('lt-look')); } catch { } }
  look = { ...USUAL, ...look }; const key = JSON.stringify(look); if (key === painted) return; painted = key;
  const css = document.documentElement.style;
  for (const [k] of PAINT) { const h = HEX(look[k]) || USUAL[k], s = shades(h).css; for (const x in s) h === USUAL[k] ? css.removeProperty(`--${k}${x}`) : css.setProperty(`--${k}${x}`, s[x]); }
  if (alike(shades(look.tickets).line, shades(look.todos).line)) css.setProperty('--todos-line', 'var(--s-alt)');
  $('meta[name=theme-color]')?.setAttribute('content', HEX(look.night) || USUAL.night);
  /* kept on the device too, so the page opens in the right colours */
  if (S.mode === 'fb' && S.ready && !S.demo && !ed) store.set('lt-look', key);
}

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
for (const k of (store.get('lt-fold') || '').split(',')) if (k) F.fold[k] = true;
const fold = (k, on) => { F.fold[k] = on; store.set('lt-fold', Object.keys(F.fold).filter(x => F.fold[x]).join()); };
function toast(text, undo) {
  const t = $('#toast'); clearTimeout(toastT); t.textContent = '';
  t.append(Object.assign(document.createElement('span'), { textContent: text }));
  if (undo) { const b = Object.assign(document.createElement('button'), { type: 'button', textContent: 'Undo' }); b.onclick = () => { undo(); t.style.display = 'none'; }; t.append(b); }
  else t.append(Object.assign(document.createElement('span'), { textContent: '\u00a0' }));
  (ed ? $('#ed') : front()).append(t);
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
  if (to === 'tickets') { d.status = ['doing', 'waiting'].includes(now.status) ? now.status : 'open'; d.closed = null; if (c === 'todos') d.due = DY(now.next); } else if (d.status === 'new') delete d.status;
  if (to === 'todos') { d.ended = null; if (c === 'tickets' || !now.next) d.next = DY(now.due) || (now.next === undefined ? today() : ''); }
  move(c, id, to, d); toast(to === 'fun' ? 'Added to recreation.' : to === 'todos' ? (d.every ? `To-do, ${every(d.every)}.` : 'Now a to-do.') : 'Now a ticket.', () => move(to, id, c, was));
  return true;
}
function doTodo(id, t = find('todos', id)) {
  if (!t || !can()) return;
  if (t.ended) { patch('todos', id, { ended: null }); return; }
  const k = uid(), now = today(), was = { next: t.next, ended: null };
  let next = '';
  if (t.every) { next = step(t.from === 'due' && t.next ? t.next : now, t.every); while (next <= now) next = step(next, t.every); }
  /* one that comes round again starts with its steps unticked */
  const ticked = t.every ? t.steps.filter(s => s.d) : [], tick = d => ticked.length ? { steps: Object.fromEntries(ticked.map(s => [s.id, { d }])) } : {};
  patch('todos', id, { done: { [k]: { d: now, due: t.next, by: me() } }, next, ended: t.every ? null : Date.now(), ...tick(false) });
  toast(t.every ? `Done. Next one ${fmt(next)}.` : 'Done.', () => patch('todos', id, { ...was, ...tick(true), done: { [k]: null } }));
}
function snooze(id, n) {
  const t = find('todos', id); if (!t || !can()) return;
  const was = t.next, next = day(num(today()) + n);
  patch('todos', id, { next }); toast(`Moved to ${fmt(next)}.`, () => patch('todos', id, { next: was }));
}
function didFun(id, f = find('fun', id)) {
  if (!f || !can()) return;
  const k = uid(); patch('fun', id, { did: { [k]: { d: today(), by: me() } } });
  toast(`Logged ${f.title}.`, () => patch('fun', id, { did: { [k]: null } }));
}
const nextNo = () => Math.max(0, ...['tickets', 'todos', 'fun'].flatMap(c => D()[c].map(t => t.n))) + 1;
const blank = {
  tickets: () => ({ n: nextNo(), title: '', notes: '', status: 'open', pri: 2, area: '', who: '', due: '', waiting: '', created: Date.now(), closed: null, steps: {}, log: {} }),
  todos: () => ({ n: nextNo(), title: '', notes: '', area: '', who: '', every: '', from: 'done', next: today(), created: Date.now(), ended: null, steps: {}, log: {}, done: {} }),
  fun: () => ({ n: nextNo(), title: '', notes: '', who: 'both', goal: '', created: Date.now(), did: {} })
};
/* ---------- pieces ---------- */
const who = (w, fun) => { const p = folk(w); return p.length ? `<span class="who"><i style="--p:var(${p.length > 1 ? '--both' : p[0] === 'a' ? '--pa' : p[0] === 'b' ? '--pb' : '--pk'})"></i>${esc(whoWord(w, fun))}</span>` : ''; };
/* a thing is marked New for a day after it's added */
const fresh = x => x.created > Date.now() - 864e5 && x.status !== 'new' && !SHUT.includes(x.status) && !x.ended;
const tag = x => fresh(x) ? '<span class="nw">New</span>' : '';
const mark = x => `${x.id === F.hot ? ' hot' : ''}" data-id="${esc(x.id)}"`;
const due = s => s ? `<span class="${ago(s) > 0 ? 'late' : 'due'}">${dueWord(s)}</span>` : '';
const opts = (list, v) => list.map(([k, l]) => `<option value="${esc(k)}"${String(k) === String(v) ? ' selected' : ''}>${esc(l)}</option>`).join('');
const drag = matchMedia('(hover:hover) and (pointer:fine)').matches;
const btn = (label, act, id, x = '', cls = '') => `<button type="button" class="${cls}" data-act="${act}" data-id="${esc(id)}" ${x}>${esc(label)}</button>`;
const title = (c, t, after = '') => `<button class="ttl" type="button" data-act="open" data-c="${c}" data-id="${esc(t.id)}">${esc(t.title)}${after}</button>`;
const editB = (c, t) => btn('Edit', 'open', t.id, `data-c="${c}" aria-label="Edit ${esc(t.title)}"`);
/* a question asked on the card itself, one tap to answer */
const ASK = {
  often: () => ['How often?', REPS],
  who: () => ['Who is it for?', [...(kids().length ? [['all', 'Everyone']] : []), ['both', whoWord('both', 1)], ...crew().map(p => [p, nameOf(p)])]],
  later: () => ['When, then?', [['1', 'Tomorrow'], ['3', 'In 3 days'], ['7', 'In a week'], ['28', 'In 4 weeks']]]
};
const asking = id => F.ask && F.ask.id === id;
const question = (id, back = 'Back') => { const [q, a] = ASK[F.ask.q](); return `<p class="q">${q}</p><div class="act">${a.map(([k, l]) => btn(l, 'answer', id, `data-v="${esc(k)}"`)).join('')}${btn(back, 'unask', id, '', 'plain')}</div>`; };

/* on Today a card is only a line to read: no buttons, and tapping it opens the item */
const glance = () => view === 'today';
const line = (cls, x, c, stub, m) => `<article class="tk ${cls}${mark(x)}>${stub}<div class="bd">${title(c, x)}${meta(m)}${x.why || ''}</div></article>`;
const prio = t => t.pri !== 2 ? `<span class="pri">${PRI[t.pri]}</span>` : '';
const held = t => t.status === 'waiting' && t.waiting ? `<span>Waiting on ${esc(t.waiting)}</span>` : '';
const steps = t => t.steps.length ? `<span class="st">${t.steps.filter(s => s.d).length} of ${plural(t.steps.length, 'step')}</span>` : '';
const over = t => `<span>${t.status === 'wont' ? 'Won’t do' : 'Done'}${t.closed ? ' ' + fmt(at(t.closed)) : ''}</span>`;
const meta = (s, cls = '') => s ? `<div class="meta${cls}">${s}</div>` : '';
const card = {
  new: t => glance() ? line('k-new', t, 'tickets', `<div class="stub"><small>No.</small>${t.n}</div>`, '<span>Is it a ticket, a to-do or recreation?</span>') : `<article class="tk k-new" data-id="${esc(t.id)}"><div class="stub"><small>No.</small>${t.n}</div><div class="bd">${title('tickets', t)}
${asking(t.id) ? question(t.id) : `<p class="q">What is it?</p><div class="act sort">${btn('Ticket', 'sort', t.id, 'data-v="tickets"', 'k-tickets')}${btn('To-do', 'sort', t.id, 'data-v="todos"', 'k-todos')}${btn('Recreation', 'sort', t.id, 'data-v="fun"', 'k-fun')}${btn('Won’t do', 'sort', t.id, 'data-v="wont"')}</div>`}</div></article>`,
  tickets: t => {
    const age = t.created ? ago(at(t.created)) : 0, shut = SHUT.includes(t.status), go = (s, l, cls) => btn(l, 'status', t.id, `data-v="${s}"`, cls);
    if (glance()) return line(`k-tickets${shut ? ' on' : ''}`, t, 'tickets', `<div class="stub"><small>No.</small>${t.n}</div>`, (shut ? over(t) : tag(t) + prio(t) + due(t.due) + held(t)) + who(t.who) + steps(t) + (t.aged ? `<span>${age ? `${plural(age, 'day')} old` : 'Added today'}</span>` : ''));
    return `<article class="tk k-tickets${shut ? ' on' : ''}${mark(t)}${drag ? ' draggable="true"' : ''}><div class="stub"><small>No.</small>${t.n}</div><div class="bd">${title('tickets', t)}
<div class="meta">${tag(t)}${shut ? over(t) : `${prio(t)}${due(t.due)}${held(t)}`}${t.area ? `<span>${esc(t.area)}</span>` : ''}${who(t.who)}${steps(t)}${!shut && age ? `<span>${plural(age, 'day')} old</span>` : ''}</div>
<div class="act">${shut ? go('open', 'Reopen') : go('done', 'Done', 'main') + (t.status === 'open' ? go('doing', 'Start') : t.status === 'doing' ? go('waiting', 'Waiting') : go('doing', 'Carry on'))}${editB('tickets', t)}</div></div></article>`;
  },
  todos: t => {
    const n = t.next ? -ago(t.next) : null, stub = `<div class="stub days">${t.ended ? '<small>Done</small>' : n === null ? '<small>Any<br>time</small>' : n === 0 ? '<small>Due<br>today</small>' : `${Math.abs(n)}<small>${n < 0 ? (n === -1 ? 'day late' : 'days late') : n === 1 ? 'day' : 'days'}</small>`}</div>`;
    if (glance()) return line(`k-todos${t.ended ? ' on' : ''}`, t, 'todos', stub, tag(t) + who(t.who) + steps(t));
    return `<article class="tk k-todos${t.ended ? ' on' : ''}${mark(t)}>${stub}<div class="bd">${title('todos', t, tag(t))}${meta(who(t.who) + (t.area ? `<span>${esc(t.area)}</span>` : '') + steps(t), ' one')}
${asking(t.id) ? question(t.id) : `<div class="act">${t.ended ? btn('Reopen', 'todo', t.id) : btn('Done', 'todo', t.id, '', 'main') + btn('Later', 'later', t.id)}${editB('todos', t)}</div>`}</div></article>`;
  },
  fun: (f, max) => {
    const d = f.did[0] ? Math.max(0, ago(f.did[0].d)) : null, g = repDays(f.goal), when = g && d !== null ? due(funNext(f)) : '', stub = `<div class="stub days">${d === null ? '<small>Not<br>yet</small>' : d === 0 ? '<small>Today</small>' : `${d}<small>${d === 1 ? 'day' : 'days'}</small>`}</div>`;
    if (glance()) return line('k-fun', f, 'fun', stub, tag(f) + who(f.who, 1) + when);
    return `<article class="tk k-fun${mark(f)}>${stub}<div class="bd">${title('fun', f)}
<div class="since" title="${d === null ? 'Not done yet' : plural(d, 'day') + ' since last time'}${g ? `, aiming for ${every(f.goal)}` : ''}"><b style="width:${d === null ? 0 : Math.max(.6, d / max * 100)}%"></b>${g ? `<u style="left:${Math.min(100, g / max * 100)}%"></u>` : ''}</div>
<div class="meta">${tag(f)}${who(f.who, 1)}${when}${d === null ? '<span>Never logged</span>' : g ? '' : `<span>Last ${fmt(f.did[0].d)}</span>`}${g ? `<span>Aim: ${every(f.goal)}</span>` : ''}</div>
${asking(f.id) ? question(f.id, 'Skip') : `<div class="act">${btn('Did it today', 'did', f.id, '', 'main')}${editB('fun', f)}</div>`}</div></article>`;
  }
};
const list = (a, f, wide) => `<div class="list${wide ? ' wide' : ''}">${a.map(x => f(x)).join('')}</div>`;
const sec = (h, small, body) => `<section class="sec"><h2>${h}${small !== '' ? ` <small>${small}</small>` : ''}</h2>${body}</section>`;

const openT = () => D().tickets.filter(t => t.status !== 'new' && !SHUT.includes(t.status));
const newT = () => D().tickets.filter(t => t.status === 'new').sort((a, b) => b.created - a.created);
const toSort = (a = newT()) => { return a.length ? sec('Still to sort', a.length, (glance() ? '' : `<p class="expl">A <b>ticket</b> is a job with an end. A <b>to-do</b> is small, or comes round again. <b>Recreation</b> is for fun.</p>`) + list(a, card.new, !glance())) : ''; };
const liveTodo = () => D().todos.filter(t => !t.ended);
const byDue = (a, b) => (a.next || a.due || '9999') < (b.next || b.due || '9999') ? -1 : 1;
const byPri = (a, b) => (b.due && ago(b.due) > 0 ? 1 : 0) - (a.due && ago(a.due) > 0 ? 1 : 0) || a.pri - b.pri || (a.due || '9999').localeCompare(b.due || '9999') || a.created - b.created;
/* recreation with an aim is next due that long after the last time, or from the day it was added if it's never been done */
const funNext = f => !f.goal ? '' : f.did[0] ? step(f.did[0].d, f.goal) : f.created ? at(f.created) : today();
const funAge = f => f.did[0] ? ago(f.did[0].d) : Infinity;
const funMax = a => Math.max(30, ...a.map(f => Math.max(f.did[0] ? ago(f.did[0].d) : 0, repDays(f.goal)))) * 1.04;


/* ---------- heads (built once per view, numbers refreshed on each render) ---------- */
const newB = (c, label) => `<button type="button" class="newb" data-act="new" data-c="${c}"><span aria-hidden="true">+</span> ${label}</button>`;
const heads = {
  today: () => `<div class="hrow"><div><h1>Today</h1><p class="sub" id="date"></p></div><div class="hb2"><button type="button" class="seek" data-act="seek" aria-label="Search everything" title="Search everything"><svg viewBox="0 0 24 24" width="24" height="24" aria-hidden="true"><path d="M10.5 4a6.5 6.5 0 1 1 0 13a6.5 6.5 0 0 1 0-13M15.4 15.4L21 21" fill="none" stroke="currentColor" stroke-width="2.8" stroke-linecap="round"/></svg></button>${newB('tickets', 'New')}</div></div>`,
  tickets: () => `<div class="hrow"><div><h1>Tickets</h1><p class="sub">Jobs with a start and a finish.</p></div>${newB('tickets', 'New ticket')}</div>`,
  todos: () => `<div class="hrow"><div><h1>To-do</h1><p class="sub">Small jobs, and the ones that keep coming round.</p></div>${newB('todos', 'New to-do')}</div>`,
  recreation: () => `<div class="hrow"><div><h1>Recreation</h1><p class="sub">What you enjoy, and how long since you last did it.</p></div>${newB('fun', 'New recreation')}</div>`,
  graphs: () => `<h1>Graphs</h1><p class="sub">How you’re getting on.</p><div class="seg" role="group" aria-label="Time range">${[['12w', '12 weeks'], ['6m', '6 months'], ['12m', '12 months']].map(([k, l]) => `<button type="button" data-act="range" data-v="${k}" aria-pressed="${F.range === k}">${l}</button>`).join('')}</div>`
};

/* ---------- bodies ---------- */
const findBox = (id, hint, v = '') => `<div class="find"><input id="${id}" type="search" enterkeyhint="search" autocomplete="off" placeholder="${hint}" aria-label="${hint}" value="${esc(v)}"><button type="button" data-act="unfind" aria-label="Clear the search" title="Clear">×</button></div>`;
const filters = extra => `<div class="flt" id="flt">${findBox('fq', 'Search', F.q)}${extra}</div>`;
const SORTS = { tickets: [['new', 'Newest'], ['old', 'Oldest'], ['pri', 'Priority'], ['due', 'Due date']], todos: [['due', 'Due date'], ['new', 'Newest'], ['old', 'Oldest']], fun: [['next', 'Next due'], ['since', 'Longest since'], ['new', 'Newest'], ['old', 'Oldest']] };
const sorts = { new: (a, b) => b.created - a.created || b.n - a.n, old: (a, b) => a.created - b.created || a.n - b.n, pri: byPri, due: byDue, since: (a, b) => funAge(b) - funAge(a), next: (a, b) => (funNext(a) || '9999').localeCompare(funNext(b) || '9999') || funAge(b) - funAge(a) || b.created - a.created };
/* a search finds things that hold every word, in any order. iPhones type a curly apostrophe and Android a straight one, so they count as the same */
const plain = s => s.toLowerCase().replace(/[‘’]/g, "'"), words = q => plain(q).split(/\s+/).filter(Boolean);
const parts = x => [['', x.title], ['More detail', x.notes], ['Area', x.area], ['Waiting on', x.status === 'waiting' && x.waiting], ...(x.steps || []).map(s => ['Step', s.t]), ...(x.log || []).map(l => ['Work note', l.t])].filter(p => p[1]);
const numbered = (x, w) => !!x.status && w.replace('#', '') === String(x.n), named = (x, w) => folk(x.who).some(p => plain(nameOf(p)).startsWith(w));
const has = (x, ws, names) => { const s = plain(parts(x).map(p => p[1]).join('\n')); return ws.every(w => s.includes(w) || numbered(x, w) || (names && named(x, w))); };
/* BLANK in the area filter means the ones without an area. Areas are trimmed, so none can have this name */
const BLANK = ' ', hit = x => has(x, words(F.q)) && (!F.who || folk(x.who).includes(F.who)) && (!F.area || (x.area || BLANK) === F.area);
const forWho = f => !F.fun || (F.fun === 'many' ? folk(f.who).length > 1 : folk(f.who).includes(F.fun));
/* an idea that was crossed off comes back a month later. The day it was crossed off is saved for everyone */
const ideaKey = (c, t) => `${c}-${t.toLowerCase().replace(/[^a-z0-9]+/g, '-')}`;
const resting = (c, t) => { const d = D().cfg.ideas?.[ideaKey(c, t)]; return !!d && step(d, '1m') > today(); };
function restIdea(c, t) {
  if (!can()) return; const k = ideaKey(c, t), put = d => {
    const all = Object.fromEntries(Object.entries({ ...D().cfg.ideas, [k]: d }).filter(([, v]) => v && step(v, '1m') > today())); D().cfg.ideas = all;
    if (!S.demo) queue('config/ideas', () => S.db.doc('config/ideas').set(all)); render();
  };
  put(today()); toast(`${t} is hidden for a month.`, () => put(''));
}
const ideas = (c, arr, have) => { const a = arr.filter(i => !have.some(h => h.title.toLowerCase() === i[0].toLowerCase()) && !resting(c, i[0])); return a.length ? sec('Ideas to add', 'tap one', `<div class="chips">${a.map(i => `<span class="chip"><button type="button" data-act="idea" data-c="${c}" data-t="${esc(i[0])}" data-e="${i[1]}">${esc(i[0])} <small>${every(i[1])}</small></button><button type="button" class="x" data-act="noidea" data-c="${c}" data-t="${esc(i[0])}" aria-label="Hide ${esc(i[0])} for a month" title="Hide for a month">×</button></span>`).join('')}</div>`) : ''; };

const bodies = {
  today: () => {
    const wk = num(today()) + 7, inWk = s => s && num(s) <= wk, now = [], soon = [];
    for (const t of openT()) if (inWk(t.due)) (ago(t.due) >= 0 ? now : soon).push([t.due, card.tickets(t)]); else if (t.pri === 0) now.push([today(), card.tickets(t)]);
    for (const t of liveTodo()) if (inWk(t.next)) (ago(t.next) >= 0 ? now : soon).push([t.next, card.todos(t)]);
    const S2 = a => a.sort((x, y) => x[0] < y[0] ? -1 : 1).map(x => x[1]), ars = areaBoxes(), fun = [...D().fun].sort(sorts.next).slice(0, 4);
    return `<div class="two"><div>${toSort()}${sec('Needs you now', now.length || '', now.length ? list(S2(now), x => x) : `<p class="empty">Nothing is due.${ars ? ' Pick something from below, or go and have some fun.' : ''}</p>`)}${soon.length ? sec('Next 7 days', soon.length, list(S2(soon), x => x)) : ''}${ars ? sec('Areas', 'open tickets', ars) : ''}</div>
<div class="side">${sec('Recreation', 'next due', fun.length ? list(fun, card.fun) : '<p class="empty">Add the things you enjoy under <a href="#recreation">Recreation</a> and the ones that are due show up here.</p>')}<div class="charts">${chart('ahead')}</div></div></div>`;
  },
  tickets: () => {
    const all = D().tickets.filter(hit), how = F.sort.tickets, shut = { ...sorts, new: (x, y) => y.closed - x.closed, old: (x, y) => x.closed - y.closed };
    if (!D().tickets.length) return '<p class="empty">No tickets yet. Tap New ticket to add the first one.</p>';
    return `${toSort(all.filter(t => t.status === 'new').sort(sorts[how]))}<div class="board">${STATUS.map(([k, l]) => {
      let a = all.filter(t => t.status === k || (k === 'done' && t.status === 'wont')).sort((k === 'done' ? shut : sorts)[how]); const n = a.length;
      if (k === 'done' && !F.allDone) a = a.slice(0, 5);
      /* a search looks in every group, so nothing it finds is folded out of sight */
      const name = `${k === 'done' ? 'Closed' : l} <small>${n}</small>`, shown = F.q || !F.fold[k];
      return `<section class="col" data-status="${k}"><h2>${F.q ? name : `<button type="button" class="fold" data-act="fold" data-v="${k}" aria-expanded="${shown}">${name}</button>`}</h2>${!shown ? '' : a.length ? list(a, card.tickets) : '<p class="nil">None</p>'}${shown && n > a.length ? `<button class="link" type="button" data-act="alldone">Show all ${n}</button>` : ''}</section>`;
    }).join('')}</div>`;
  },
  todos: () => {
    const a = D().todos.filter(hit), how = F.sort.todos, live = a.filter(t => !t.ended).sort(sorts[how]), wk = num(today()) + 7, g = [[], [], [], [], []];
    for (const t of live) g[!t.next ? 4 : ago(t.next) > 0 ? 0 : ago(t.next) === 0 ? 1 : num(t.next) <= wk ? 2 : 3].push(t);
    const done = a.filter(t => t.ended).sort((x, y) => y.ended - x.ended).slice(0, 6);
    return (how === 'due' ? ['Overdue', 'Today', 'Next 7 days', 'Later', 'Any time'].map((h, i) => g[i].length ? sec(h, g[i].length, list(g[i], card.todos, 1)) : '').join('') : live.length ? sec('Still to do', live.length, list(live, card.todos, 1)) : '')
      + (live.length ? '' : `<p class="empty">${D().todos.length ? 'Nothing matches.' : 'Nothing here yet. Tap New to-do to add the first one.'}</p>`) + ideas('todos', TODO_IDEAS, D().todos) + (done.length ? sec('Finished', '', list(done, card.todos, 1)) : '');
  },
  recreation: () => {
    const a = D().fun.filter(f => forWho(f) && has(f, words(F.q))).sort(sorts[F.sort.fun]), mx = funMax(a);
    return (a.length ? sec('Your list', a.some(f => f.goal) ? 'dashed line marks how often you want it' : a.length, list(a, f => card.fun(f, mx), 1)) : `<p class="empty">${D().fun.length ? 'Nothing matches.' : 'Tap New recreation to add what you enjoy, on your own or together. Tap “Did it today” whenever you do one, and this page counts the days since.'}</p>`) + ideas('fun', FUN_IDEAS, D().fun);
  },
  graphs: () => `<div class="charts">${['flow', 'backlog', 'age', 'chores', 'fun', 'ahead'].map(chart).join('')}</div>`
};

/* ---------- what opens over Today: a search of everything, or an area's tickets ---------- */
const box = document.body.appendChild(Object.assign(document.createElement('dialog'), { id: 'sr' })), front = () => box.open ? box : document.body, MOST = 30;
let fill;
function pop(name, top, what) {
  box.setAttribute('aria-label', name); box.innerHTML = `<div class="srb"><div class="srh">${top}<button type="button" data-act="unseek">Close</button></div><div id="res"></div></div>`;
  fill = what; box.showModal(); fit(); refill(); $('input,h2', box).focus();
}
/* drawn again whenever something changes, keeping your place */
function refill() {
  const f = document.activeElement, id = f?.closest('#res') && f.dataset.id; $('#res').innerHTML = fill();
  if (id) $$('#res .ttl').find(b => b.dataset.id === id)?.focus({ preventScroll: true });
}
const seek = () => pop('Search everything', findBox('sq', 'Search everything'), results);
/* nine boxes: the eight areas with the most open tickets, then the oldest of them all. With fewer areas in use, the tickets without one get a box */
const areaBoxes = () => {
  const all = openT(), n = new Map(); for (const t of all) if (t.area) n.set(t.area, (n.get(t.area) || 0) + 1);
  const top = [...n].sort((x, y) => y[1] - x[1] || x[0].localeCompare(y[0])).slice(0, 8), none = top.length < 8 ? all.filter(t => !t.area).length : 0;
  const one = (act, name, n) => n ? `<button type="button" class="ar k-tickets" data-act="${act}" data-v="${esc(name)}" aria-label="${esc(name)}, ${plural(n, 'open ticket')}"><b>${n}</b><span>${esc(name)}</span></button>` : '';
  return all.length ? `<div class="ars">${top.map(([a, n]) => one('area', a, n)).join('')}${one('noarea', 'No area', none)}${one('oldest', 'Oldest…', all.length)}</div>` : '';
};
const popTickets = (name, what) => pop(`${name}, open tickets`, `<h2 tabindex="-1">${esc(name)}</h2>`, () => what() || '<p class="empty" role="status">No open tickets here.</p>');
const openArea = (a, name = a) => popTickets(name, () => STATUS.map(([k, l]) => { const g = openT().filter(t => t.area === a && t.status === k).sort(sorts[F.sort.tickets]); return g.length ? sec(l, g.length, list(g, card.tickets)) : ''; }).join(''));
const openOldest = () => popTickets('Oldest', () => { const g = openT().sort(sorts.old); return g.length && list(g.map(t => ({ ...t, aged: true })), card.tickets); });
/* the part of the screen the keyboard leaves free */
const fit = () => { if (box.open && window.visualViewport) box.style.setProperty('--free', Math.round(visualViewport.height) + 'px'); };
window.visualViewport?.addEventListener('resize', fit);
/* if the words aren't in the description, show where they were found */
function why(x, ws) {
  const off = ws.filter(w => !plain(x.title).includes(w) && !numbered(x, w)), p = off.length && parts(x).slice(1).find(p => off.some(w => plain(p[1]).includes(w))); if (!p) return '';
  const s = p[1].replace(/\s+/g, ' '), low = plain(s), [i, w] = off.map(w => [low.indexOf(w), w]).filter(a => a[0] >= 0).sort((a, b) => a[0] - b[0])[0], from = i > 24 ? s.lastIndexOf(' ', i - 12) + 1 : 0;
  return `<p class="why">${p[0]}: ${from ? '…' : ''}${esc(s.slice(from, i))}<mark>${esc(s.slice(i, i + w.length))}</mark>${esc(s.slice(i + w.length, i + 120))}</p>`;
}
function results() {
  const ws = words($('#sq').value); if (!ws.length) return '<p class="empty" role="status">Tickets, to-dos and recreation, along with their steps and notes. Finished ones too.</p>';
  const rank = x => (SHUT.includes(x.status) || x.ended ? 2 : 0) + (ws.every(w => plain(x.title).includes(w)) ? 0 : 1);
  return [['tickets', 'Tickets'], ['todos', 'To-do'], ['fun', 'Recreation']].map(([c, name]) => {
    const a = D()[c].filter(x => has(x, ws, true)).sort((x, y) => rank(x) - rank(y) || sorts.new(x, y));
    return a.length ? sec(name, a.length, list(a.slice(0, MOST).map(x => ({ ...x, why: why(x, ws) })), x => card[x.status === 'new' ? 'new' : c](x)) + (a.length > MOST ? `<p class="nil">These are the first ${MOST}. Add another word to narrow it down.</p>` : '')) : '';
  }).join('') || '<p class="empty" role="status">Nothing matches.</p>';
}
box.addEventListener('close', () => { document.body.append($('#toast')); box.innerHTML = ''; });
box.addEventListener('click', e => { if (e.target === box) box.close(); });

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
    return { h: 'Tickets raised and closed', p: x + y ? (y >= x ? `${y} closed against ${x} raised. You’re keeping up.` : `${x} raised against ${y} closed. The pile is growing.`) : '', type: 'cols', b, series: [['Raised', '--tickets-line', o], ['Closed', '--s-alt', c]] };
  },
  backlog: () => {
    const b = buckets(), v = b.map(k => D().tickets.filter(t => t.status !== 'new' && t.created && at(t.created) < k.e && (!t.closed || at(t.closed) >= k.e)).length), d = v[v.length - 1] - v[0];
    return { h: 'Open tickets over time', p: sum(v) ? `${v[v.length - 1]} open now, ${d === 0 ? 'the same as' : Math.abs(d) + (d > 0 ? ' more than' : ' fewer than')} at the start.` : '', type: 'line', b, series: [['Open', '--tickets-line', v]] };
  },
  age: () => {
    const a = openT(), g = [['Under a week', 0, 7], ['1 to 4 weeks', 7, 28], ['1 to 3 months', 28, 91], ['Over 3 months', 91, 1e9]], v = g.map(([, lo, hi]) => a.filter(t => { const n = ago(at(t.created || Date.now())); return n >= lo && n < hi; }).length), old = [...a].sort((x, y) => x.created - y.created)[0];
    return { h: 'Age of open tickets', p: old ? `Oldest: ${old.title}, ${plural(ago(at(old.created || Date.now())), 'day')}.` : '', type: 'bars', b: g.map(x => ({ l: x[0], long: x[0] })), series: [['Open', '--tickets-line', v]] };
  },
  chores: () => {
    const b = buckets(), e = D().todos.flatMap(t => t.done), on = count(b, e.filter(x => !x.due || x.d <= x.due).map(x => x.d)), late = count(b, e.filter(x => x.due && x.d > x.due).map(x => x.d)), n = sum(on) + sum(late);
    return { h: 'To-dos done', p: n ? `${n} done, ${Math.round(sum(on) / n * 100)}% of them on time.` : '', type: 'cols', stack: 1, b, series: [['On time', '--todos-line', on], ['Late', '--s-alt', late]] };
  },
  fun: () => {
    const b = buckets(), n = f => folk(f.who), v = ok => count(b, D().fun.filter(ok).flatMap(f => f.did.map(x => x.d))), solo = p => v(f => n(f).length === 1 && n(f)[0] === p), t = v(f => n(f).length > 1 || !n(f).length), little = kids();
    const s = [['Together', '--both', t], [nameOf('a'), '--pa', solo('a')], [nameOf('b'), '--pb', solo('b')]];
    if (little.length) s.push([little.length === 1 ? little[0].name : 'Children', '--pk', v(f => n(f).length === 1 && n(f)[0][0] === 'k')]);
    return { h: 'Recreation', p: sum(s.flatMap(x => x[2])) ? `${plural(sum(t), 'time')} together, ${s.slice(1).map(x => `${sum(x[2])} for ${x[0] === 'Children' ? 'the children' : x[0]}`).join(', ')}.` : '', type: 'cols', stack: 1, b, series: s };
  },
  ahead: () => {
    const t0 = num(today()), b = Array.from({ length: 8 }, (_, i) => { const s = day(t0 + i * 7); return { s, e: day(t0 + i * 7 + 7), l: i ? fmt(s).replace(/,? \d{4}$/, '') : 'Now', long: i ? `7 days from ${fmt(s)}` : 'Next 7 days and overdue' }; }), clamp = s => s < today() ? today() : s, end = day(t0 + 56), td = [];
    for (const t of liveTodo()) { if (!t.next) continue; let d = clamp(t.next), i = 0; while (d < end && i++ < 60) { td.push(d); if (!t.every) break; d = step(d, t.every); } }
    const s = [['Tickets', '--tickets-line', count(b, openT().filter(t => t.due).map(t => clamp(t.due)))], ['To-dos', '--todos-line', count(b, td)]], tot = b.map((_, i) => s[0][2][i] + s[1][2][i]), mx = Math.max(...tot), i = tot.indexOf(mx);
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
  v.innerHTML = (c ? filters(`<select id="fs" data-c="${c}" aria-label="Sort by">${opts(SORTS[c], F.sort[c])}</select>` + (c === 'fun' ? `<select id="ff" aria-label="Whose recreation"></select>` : `<select id="fw" aria-label="Whose"></select><select id="fa" aria-label="Area"></select>`)) : '') + '<div id="body"></div>';
}
const gates = {
  passkey: () => `<form class="gate" id="lock"><h2>What’s the passkey?</h2><label for="pk">Type the same one on each device and they all show the same list.</label><input type="text" id="pk" autocomplete="off" autocapitalize="none" autocorrect="off" spellcheck="false" enterkeyhint="go" maxlength="200" required><button>Open</button><p id="pkMsg" role="alert"></p></form>`,
  fresh: () => `<section class="gate"><h2>Nothing is saved under that passkey yet</h2><p>If you’ve used it before, check the spelling. If this is your first time, start a new list with it.</p><div class="act">${btn('Try again', 'lock', '')}${btn('Start a new list', 'fresh', '')}</div></section>`,
  who: () => { const { a, b } = S.live.cfg; return `<form class="gate" id="whoami"><h2>Who’s using this device?</h2>${a && b ? `<p>Your notes and ticks will carry your name, and you’ll see your own colours. You can change this in Settings.</p><div class="act">${btn(a, 'iam', '', 'data-v="a"')}${btn(b, 'iam', '', 'data-v="b"')}</div>` : `<label for="nmMe">Your first name</label><input type="text" id="nmMe" maxlength="24" autocomplete="off" required><label for="nmYou">Your partner’s first name</label><input type="text" id="nmYou" maxlength="24" autocomplete="off" required><button>Carry on</button>`}</form>`; },
  denied: () => `<section class="gate"><h2>The database said no</h2><p>In Firebase, check that everything from firestore.rules has been pasted into the Rules tab and published.</p>${btn('Try again', 'reload', '', '', 'main')}</section>`
};
/* a gate is drawn once, so nothing being typed into it is lost */
const showGate = () => { const el = $('#body'), k = S.gate + (S.gate === 'who' && S.live.cfg.a && S.live.cfg.b ? '2' : ''); if (el.dataset.gate !== k) { el.dataset.gate = k; el.innerHTML = gates[S.gate](); $('input', el)?.focus(); } };
function render() {
  if (S.mode === 'fb' && S.ready) S.gate = me() ? '' : 'who';
  paint();
  const f = document.activeElement, n = $('#note'), loaded = S.demo || (S.ready && !S.gate);
  const key = f && f.closest('#body') ? [f.dataset.act, f.dataset.id, f.dataset.v] : null;
  document.body.classList.toggle('shut', !loaded);
  n.innerHTML = S.demo ? '<span>You’re looking at made-up example data. Nothing you do here is saved.</span><button type="button" data-act="undemo">Back to ours</button>' : S.msg ? `<span>${esc(S.msg)}</span>` : loaded && !S.live.cfg.b ? '<span>Add your partner’s name so tickets can be given to either of you.</span><button type="button" data-act="settings">Add names</button>' : '';
  if (!$('#body')) return;
  const w8 = $('#badge'), nn = loaded ? newT().length + liveTodo().filter(t => t.next && ago(t.next) >= 0).length + openT().filter(t => t.due && ago(t.due) >= 0).length : 0;
  w8.textContent = nn || ''; w8.setAttribute('aria-label', nn ? `${nn} need you` : '');
  if (!loaded && S.gate) showGate(); else delete $('#body').dataset.gate;
  if (!loaded) { if (!S.gate) $('#body').innerHTML = S.unset ? btn('See it with example data', 'demo', '', '', 'chip') : S.msg ? '' : '<p class="empty">Loading your tickets…</p>'; if ($('#flt')) $('#flt').hidden = true; return; }
  if ($('#flt')) {
    const size = view === 'recreation' ? D().fun.length : view === 'todos' ? D().todos.length : D().tickets.length; $('#flt').hidden = size < 2;
    const w = $('#fw'), a = $('#fa'), ff = $('#ff'); if (F.area !== BLANK && !areas().includes(F.area)) F.area = '';
    if (w && w !== f) w.innerHTML = opts([['', 'Everyone'], ...crew().map(p => [p, nameOf(p)])], F.who);
    if (a && a !== f) a.innerHTML = opts([['', 'All areas'], [BLANK, '(blank)'], ...areas().map(x => [x, x])], F.area);
    if (ff && ff !== f) ff.innerHTML = opts([['', 'All recreation'], ['many', 'Together'], ...crew().map(p => [p, nameOf(p)])], F.fun);
  }
  if (view === 'today') $('#date').textContent = local(today()).toLocaleDateString(undefined, { weekday: 'long', day: 'numeric', month: innerWidth < 760 ? 'short' : 'long' });
  if (view === 'graphs') $$('.seg button').forEach(b => b.setAttribute('aria-pressed', b.dataset.v === F.range));
  $('#body').innerHTML = bodies[view]();
  chartRO.disconnect(); $('#tip').style.display = 'none'; $$('svg[data-ch]').forEach(s => chartRO.observe(s));
  if (box.open) refill();
  if (key && key[0]) $$(`#body [data-act="${key[0]}"]`).find(x => x.dataset.id === key[1] && x.dataset.v === key[2])?.focus({ preventScroll: true });
}
/* ---------- areas: the usual ones, and the ones the household has added, which are one list for everybody ---------- */
const az = (a, b) => a.localeCompare(b, undefined, { sensitivity: 'base' }), low = s => s.toLowerCase();
const usedAreas = () => [...D().tickets, ...D().todos].map(t => t.area).filter(Boolean), ownAreas = () => D().cfg.areas || [];
const areas = () => [...new Set([...AREAS, ...ownAreas().map(a => a.name), ...usedAreas()])].sort(az);
/* each one is its own record, named after the area, so two people adding at once can't undo each other or make it twice */
const areaId = name => 'a' + [...low(name)].map(c => /[a-z0-9]/.test(c) ? c : `-${c.codePointAt(0).toString(36)}-`).join('');
/* an area joins the list once something is saved with it, and stays when nothing uses it any more */
function keepAreas(names = usedAreas()) {
  const have = new Set([...AREAS, ...ownAreas().map(a => a.name)].map(low));
  for (const name of names) if (!have.has(low(name)) && name.length <= 40) { have.add(low(name)); const id = areaId(name); S.live.cfg.areas = [...ownAreas(), { id, name }]; queue(`config/area-${id}`, () => S.db.doc(`config/area-${id}`).set({ name })); }
}

/* ---------- editor ---------- */
const field = (id, label, inner, hint = '') => `<label class="f" for="${id}">${label}${hint ? ` <em>${hint}</em>` : ''}${inner}</label>`;
const inp = (id, v, x = '') => `<input id="${id}" name="${id}" value="${esc(v)}" ${x}>`;
/* a row of buttons that behaves like one field; the hidden input holds the answer */
const pickOne = (id, label, items, v) => `<fieldset><legend>${label}</legend><input type="hidden" id="${id}" name="${id}" value="${esc(v)}"><div class="opt">${items.map(([k, l]) => `<button type="button" data-act="opt" data-for="${id}" data-v="${esc(k)}" aria-pressed="${String(k) === String(v)}">${esc(l)}</button>`).join('')}</div></fieldset>`;
/* tap as many people as it's for */
const whoIn = (label, v, fun) => { const family = kids().length > 0; return `<fieldset><legend>${label} <em>Tap one or more.</em></legend><input type="hidden" id="e_who" name="e_who" value="${esc(v)}" data-fun="${fun ? 1 : ''}"><div class="opt" id="whos">${[...(fun ? [] : [['', family ? 'Anyone' : 'Either of us']]), ...crew().map(p => [p, nameOf(p)]), ...(family ? [['all', 'Everyone']] : [])].map(([k, l]) => `<button type="button" data-act="who" data-v="${esc(k)}">${esc(l)}</button>`).join('')}</div></fieldset>`; };
const showWho = () => { const e = $('#e_who'); if (!e) return; const p = folk(e.value), all = p.length === crew().length; $$('#whos button').forEach(b => b.setAttribute('aria-pressed', b.dataset.v === '' ? !p.length : b.dataset.v === 'all' ? all : p.includes(b.dataset.v))); };
function tapWho(v) {
  const e = $('#e_who'), p = folk(e.value), next = v === '' ? [] : v === 'all' ? crew() : p.includes(v) ? p.filter(x => x !== v) : [...p, v];
  e.value = joinUp(next); showWho();
}
/* the colour rows in Settings, then the ready-made schemes. Custom opens sliders in the page, not the phone's own popup */
const ready = (k, h) => swatches(k).find(s => s[0] === h)?.[1], colourName = (k, h) => ready(k, h) || SCHEMES.find(s => s[1][k] === h)?.[0] || 'Custom';
const colourRow = ([k, label]) => `<fieldset class="paint" data-row="${k}"><legend>${label} <em></em></legend><div class="sws">${swatches(k).map(([h, n]) => `<button type="button" class="sw" style="--p:${h}" data-act="paint" data-k="${k}" data-v="${h}" aria-label="${n}" title="${n}"></button>`).join('')}<button type="button" class="sw own" data-act="mix" data-k="${k}" aria-label="Custom colour for ${label}" title="Custom"></button></div>${ed.mixing === k ? `<div class="mixer">${[['h', 'Colour', 359], ['s', 'Strength', 100], ['l', 'Brightness', 96]].map(([m, l, max]) => `<label>${l}<input type="range" data-mix="${m}" min="${m === 'l' ? 6 : 0}" max="${max}"></label>`).join('')}<div class="row"><b style="background:var(--${k});color:var(--${k}-on)">${label}</b><input type="text" data-mix="hex" maxlength="7" autocomplete="off" autocapitalize="none" spellcheck="false" aria-label="Colour code"></div></div>` : ''}</fieldset>`;
const showColours = () => {
  $('#colours').innerHTML = PAINT.map(colourRow).join('') + `<fieldset><legend>Or pick a scheme</legend><div class="schemes">${SCHEMES.map(([n, s], i) => `<button type="button" class="scheme" data-act="scheme" data-v="${i}"><span style="background:${s.night}">${['tickets', 'todos', 'fun'].map(k => `<i style="background:${s[k]}"></i>`).join('')}</span>${n}</button>`).join('')}</div></fieldset>`;
  syncColours();
};
/* updates what's already on screen, so a slider isn't replaced while it's being dragged */
function syncColours(typing) {
  for (const [k] of PAINT) {
    const row = $(`#colours [data-row=${k}]`), h = ed.look[k], name = colourName(k, h), own = $('.own', row);
    $('legend em', row).textContent = name; $$('[data-act=paint]', row).forEach(b => b.setAttribute('aria-pressed', b.dataset.v === h));
    own.classList.toggle('set', !ready(k, h)); own.style.setProperty('--p', h); own.setAttribute('aria-expanded', ed.mixing === k);
    if (ed.mixing !== k) continue;
    const [a, s, l] = ed.hsl, m = $('.mixer', row), put = (x, v, g) => { const e = $(`[data-mix=${x}]`, m); e.value = v; e.style.setProperty('--g', g); };
    put('h', a, `linear-gradient(90deg,${[0, 60, 120, 180, 240, 300, 359].map(x => fromHsl([x, Math.max(s, 40), l < 25 ? 35 : l > 85 ? 80 : l])).join()})`);
    put('s', s, `linear-gradient(90deg,${fromHsl([a, 0, l])},${fromHsl([a, 100, l])})`); put('l', l, `linear-gradient(90deg,${[6, 50, 96].map(x => fromHsl([a, s, x])).join()})`);
    if (!typing) $('[data-mix=hex]', m).value = h;
  }
  $$('#colours .scheme').forEach((b, i) => b.setAttribute('aria-pressed', PAINT.every(([k]) => SCHEMES[i][1][k] === ed.look[k])));
  paint();
}
function setColours(some) { ed.look = { ...ed.look, ...some }; ed.painted = true; if (some[ed.mixing]) ed.hsl = toHsl(some[ed.mixing]); syncColours(); }
function openMixer(k) { ed.mixing = ed.mixing === k ? '' : k; ed.hsl = toHsl(ed.look[k]); showColours(); (ed.mixing ? $('#colours [data-mix=h]') : $(`#colours .own[data-k=${k}]`)).focus({ preventScroll: true }); $(`#colours [data-row=${k}]`).scrollIntoView({ block: 'nearest' }); }
function mixing(e) {
  const m = e.dataset.mix, k = ed.mixing; if (m === 'hex') { const h = HEX(e.value.trim().replace(/^#?/, '#')); if (!h) return; ed.hsl = toHsl(h); ed.look = { ...ed.look, [k]: h }; }
  else { ed.hsl['hsl'.indexOf(m)] = +e.value; ed.look = { ...ed.look, [k]: fromHsl(ed.hsl) }; }
  ed.painted = true; syncColours(m === 'hex');
}
const repIn = (v, never) => { const x = rep(v) || { n: 1, u: '' }; return `<div class="row"><input type="text" inputmode="numeric" id="e_rn" name="e_rn" maxlength="3" value="${x.n}" aria-label="How many" class="short"><select id="e_ru" name="e_ru" aria-label="Unit">${opts([['', never], ['d', 'days'], ['w', 'weeks'], ['m', 'months'], ['y', 'years']], x.u)}</select></div>`; };
/* a real list, since iPhones don't drop down suggestions for a text box. The hidden field holds the answer */
const areaList = v => opts([['', 'None'], ...[...new Set([...areas(), v])].filter(Boolean).sort(az).map(a => [a, a]), ['+', 'Add a new one…']], v);
const areaIn = v => `<div class="f"><label for="e_areas">Area</label><select id="e_areas">${areaList(v)}</select><input type="text" id="e_new" maxlength="40" autocomplete="off" placeholder="Its name" aria-label="Name of the new area" hidden><input type="hidden" id="e_area" name="e_area" value="${esc(v)}"></div>`;
const showArea = v => { $('#e_areas').innerHTML = areaList(v); $('#e_new').hidden = true; };
const areaOf = v => { const s = v.trim(); return areas().find(a => a.toLowerCase() === s.toLowerCase()) || s; };
const kindRow = (c, t) => `<fieldset><legend>What is it?</legend><div class="opt kinds">${Object.entries(KIND).map(([k, l]) => `<button type="button" class="k-${k}" data-act="kind" data-v="${k}" aria-pressed="${k === c && t.status !== 'new'}">${l}</button>`).join('')}${t.status === 'new' ? '<button type="button" data-act="kind" data-v="wont" aria-pressed="false">Won’t do</button>' : ''}</div></fieldset>`;
const desc = t => field('e_title', 'Description', `<textarea id="e_title" name="e_title" class="ti" rows="2" maxlength="500">${esc(t.title)}</textarea>`);
const more = (label, v) => field('e_notes', label, `<textarea id="e_notes" name="e_notes" maxlength="8000">${esc(v)}</textarea>`);
const timesIn = (label, ask) => `<fieldset><legend>${label}</legend><div class="row"><input type="date" id="e_did" max="${today()}" value="${today()}" aria-label="${ask}"><button type="button" data-act="addtime">Add</button></div><div id="hist"></div></fieldset>`;
const stepsIn = '<fieldset><legend>Steps</legend><div id="steps"></div><div class="row"><input type="text" id="e_step" maxlength="200" placeholder="Add a step" aria-label="Add a step"><button type="button" data-act="addstep">Add</button></div></fieldset>';
/* one tap to finish what's open, since the lines on Today have no buttons */
const doneB = (t, label) => t.id ? `<button type="button" class="doit" data-act="edone">${label}</button>` : '';
/* tickets and to-dos share one layout. Only tickets have a status and a priority; only to-dos come round again */
const job = (c, t) => desc(t) + kindRow(c, t) + (c === 'todos' ? '' : pickOne('e_status', 'Where is it up to?', [...STATUS, ['wont', 'Won’t do']], t.status) + `<div id="waitBox"${t.status === 'waiting' ? '' : ' hidden'}>${field('e_waiting', 'Waiting on', inp('e_waiting', t.waiting, 'maxlength="120"'))}</div>`
  + pickOne('e_pri', 'Priority', PRI.map((p, i) => [i, p]), t.pri)) + whoIn('Whose job is it?', t.who) + `<div class="g2">${field('e_due', 'Due', inp('e_due', c === 'todos' ? t.next : t.due, 'type="date"'))}${areaIn(t.area)}</div>`
  + (c === 'todos' ? `<fieldset><legend>How often?</legend>${repIn(t.every, 'Just once')}</fieldset><div id="fromBox"${t.every ? '' : ' hidden'}>${pickOne('e_from', 'Count the next one from', [['done', 'The day it’s done'], ['due', 'The day it was due']], t.from)}</div>` : '')
  + more('More detail', t.notes) + stepsIn + `<fieldset><legend>Work notes</legend><div class="row"><input type="text" id="e_note" maxlength="1000" placeholder="What happened?" aria-label="New work note"><button type="button" data-act="addnote">Add</button></div><div id="log"></div></fieldset>`
  + (c === 'todos' ? timesIn('Times it was done', 'Date it was done') : '');
const forms = {
  tickets: t => t.status === 'new' ? desc(t) + kindRow('tickets', t) + more('More detail', t.notes) : job('tickets', t),
  todos: t => doneB(t, t.ended ? 'Reopen' : 'Done') + job('todos', t),
  fun: f => doneB(f, 'Did it today') + desc(f) + kindRow('fun', f) + whoIn('Who is it for?', f.who, 1) + `<fieldset><legend>How often would you like to?</legend>${repIn(f.goal, 'No target')}</fieldset>` + more('Notes', f.notes)
    + timesIn('Times you did it', 'Date you did it'),
  cfg: c => `<div class="g2">${field('e_a', me() === 'b' ? 'Your partner' : 'Your name', inp('e_a', c.a || '', 'maxlength="24"'))}${field('e_b', me() === 'b' ? 'Your name' : 'Your partner', inp('e_b', c.b || '', 'maxlength="24"'))}</div>`
    + `<fieldset><legend>Children</legend><p>They don’t use the app themselves, but you can give them jobs and pick them for recreation.</p><div id="kids"></div><div class="row"><input type="text" id="e_kid" maxlength="24" autocomplete="off" placeholder="Child’s first name" aria-label="Child’s first name"><button type="button" data-act="addkid">Add</button></div></fieldset>`
    + (c.areas?.length ? `<fieldset><legend>Areas you’ve added</legend><p>Everyone here can pick these. You can remove one when nothing uses it.</p><div id="areas"></div></fieldset>` : '')
    + pickOne('e_me', 'Who uses this device?', [['a', nameOf('a')], ['b', nameOf('b')]], me())
    + `<section class="colours"><h3 id="colT"></h3><p>Only you see these. They follow you to any device where you pick your name.</p><div id="colours"></div></section>`
    + (S.mode === 'fb' ? `<fieldset><legend>Lock</legend><p>Asks for the passkey again on this device.</p><div class="row">${btn('Lock this device', 'lock', '')}</div></fieldset>` : '')
    + `<fieldset><legend>Backup</legend><p>Copy everything as text to keep somewhere safe. Loading a backup adds what’s missing and leaves the rest alone.</p><div class="row wrap">${btn('Copy a backup', 'backup', '')}${btn('Load a backup', 'showload', '')}</div><div id="loadBox" hidden><textarea id="bk" class="box" aria-label="Backup text" placeholder="Paste the backup here"></textarea><div class="row">${btn('Load it', 'load', '')}</div></div></fieldset>`
    + `<p class="nil">Life Tickets ${VERSION}</p>`
};
const TITLES = { tickets: t => t.status === 'new' ? `Still to sort, no. ${t.n}` : `Ticket ${t.n}`, todos: () => 'To-do', fun: () => 'Recreation', cfg: () => 'Settings' };
function edit(c, id, kept) {
  const x = c === 'cfg' ? { ...D().cfg, kids: [...kids()], areas: ownAreas() } : id ? find(c, id) : norm[c]('', { ...blank[c](), title: ' ' }); if (!x) return;
  if (!id && c !== 'cfg') x.title = '';
  ed = { c, id, x, sub: {} }; const d = $('#ed'), isNew = !id && c !== 'cfg', name = KIND[c]?.toLowerCase(); d.className = x.status === 'new' ? 'k-new' : 'k-' + c;
  d.innerHTML = `<form novalidate><div class="dh"><h2 id="edT">${esc(isNew ? `New ${name}` : TITLES[c](x))}</h2></div><div class="db">${forms[c](x)}</div><div class="df"></div></form>`; foot();
  if (c === 'cfg') { ed.look = lookOf(me()); colourTitle(); showColours(); }
  ed.was = vals(); if (kept) { for (const k in kept.v) setField(k, kept.v[k]); ed.sub = kept.sub || {}; ed.keep = kept.keep; reveal(); }
  subs(); showWho(); if (!d.open) d.showModal(); if (isNew) $('#e_title').focus(); else { $('#edT').tabIndex = -1; $('#edT').focus(); }
}
/* the buttons at the bottom. Leaving with unsaved changes swaps them all for one question */
function foot(leaving = false) {
  const isNew = !ed.id && ed.c !== 'cfg', yes = isNew ? `Add ${KIND[ed.c].toLowerCase()}` : 'Save', b = (label, act, cls = 'no') => `<button type="button" class="${cls}" data-act="${act}">${label}</button>`;
  ed.leaving = leaving;
  $('#ed .df').innerHTML = leaving ? `<p role="alert">${isNew ? 'You haven’t added this yet.' : 'You have unsaved changes.'}</p><button class="go">${yes}</button>${b('Discard', 'discard')}${b('Keep editing', 'stay')}`
    : `<button class="go">${yes}</button>${b('Cancel', 'close')}${ed.id ? b('Delete', 'delete', 'no del') : ''}`;
}
const colourTitle = () => { $('#colT').textContent = `Colours for ${nameOf($('#e_me').value || 'a')}`; };
const setField = (id, v) => {
  const e = $('#' + id); if (!e) return; e.value = v; $$(`#ed [data-for="${id}"]`).forEach(b => b.setAttribute('aria-pressed', b.dataset.v === String(v)));
  if (id === 'e_status') reveal(); if (id === 'e_area') showArea(v); if (id === 'e_who') showWho();
  if (id === 'e_me' && ed?.look) { ed.look = lookOf(v); ed.painted = false; colourTitle(); showColours(); }
};
const vals = () => Object.fromEntries($$('#ed [name]').map(e => [e.name, e.value]));
const reveal = () => { const w = $('#waitBox'), f = $('#fromBox'); if (w) w.hidden = $('#e_status').value !== 'waiting'; if (f) f.hidden = !$('#e_ru').value; };
const cur = k => { const m = Object.fromEntries((ed.x[k] || []).map(({ id, ...v }) => [id, v])); for (const i in ed.sub[k] || {}) { if (ed.sub[k][i] === null) delete m[i]; else m[i] = { ...m[i], ...ed.sub[k][i] }; } return Object.entries(m); };
const setSub = (k, i, v) => { (ed.sub[k] ||= {})[i] = v && ed.sub[k][i] ? { ...ed.sub[k][i], ...v } : v; subs(); };
function subs() {
  keepStep();
  const when = ms => new Date(ms).toLocaleString(undefined, { day: 'numeric', month: 'short', hour: 'numeric', minute: '2-digit' });
  if ($('#steps')) $('#steps').innerHTML = cur('steps').sort((a, b) => a[1].o - b[1].o).map(([i, s]) => `<div class="li step" data-i="${esc(i)}"><button type="button" class="grip" aria-label="Move ${esc(s.t)}. Drag it, or use the up and down arrow keys."></button>${ed.step === i ? `<input type="text" id="e_text" maxlength="200" enterkeyhint="done" value="${esc(s.t)}" aria-label="Step"><button type="button" data-act="stepok">OK</button>` : `<label><input type="checkbox" data-step="${esc(i)}"${s.d ? ' checked' : ''}><span>${esc(s.t)}</span></label><button type="button" data-act="stepedit" aria-label="Edit ${esc(s.t)}">Edit</button>`}<button type="button" class="x" data-act="rm" data-k="steps" data-i="${esc(i)}" aria-label="Remove ${esc(s.t)}" title="Remove">×</button></div>`).join('');
  if ($('#log')) $('#log').innerHTML = cur('log').sort((a, b) => b[1].at - a[1].at).map(([i, l]) => `<div class="li"><p>${esc(l.t)}<small>${esc(l.by ? nameOf(l.by) : '')} ${when(l.at)}</small></p><button type="button" data-act="rm" data-k="log" data-i="${esc(i)}" aria-label="Remove note">Remove</button></div>`).join('');
  if ($('#kids')) $('#kids').innerHTML = cur('kids').sort((a, b) => a[1].o - b[1].o).map(([i, k]) => `<div class="li"><input type="text" data-kid="${esc(i)}" maxlength="24" value="${esc(k.name)}" aria-label="Child’s name"><button type="button" data-act="rm" data-k="kids" data-i="${esc(i)}" aria-label="Remove ${esc(k.name)}">Remove</button></div>`).join('');
  if ($('#areas')) $('#areas').innerHTML = cur('areas').sort((a, b) => az(a[1].name, b[1].name)).map(([i, a]) => { const n = usedAreas().filter(u => low(u) === low(a.name)).length; return `<div class="li"><p>${esc(a.name)}${n ? `<small>Used by ${plural(n, 'entry', 'entries')}</small>` : ''}</p>${n ? '' : `<button type="button" data-act="rm" data-k="areas" data-i="${esc(i)}" aria-label="Remove ${esc(a.name)}">Remove</button>`}</div>`; }).join('') || '<p class="nil">None left.</p>';
  if ($('#hist')) { const k = ed.c === 'fun' ? 'did' : 'done', a = cur(k).sort((x, y) => x[1].d < y[1].d ? 1 : -1); $('#hist').innerHTML = a.slice(0, 60).map(([i, h]) => `<div class="li"><p>${fmt(h.d)}<small>${esc(h.by ? 'Logged by ' + nameOf(h.by) : '')}${h.due && h.d > h.due ? `${h.by ? ', ' : ''}${plural(num(h.d) - num(h.due), 'day')} late` : ''}</small></p><button type="button" data-act="rm" data-k="${k}" data-i="${esc(i)}" aria-label="Remove ${fmt(h.d)}">Remove</button></div>`).join('') || '<p class="nil">Nothing logged yet.</p>'; }
}
const dirty = () => ed && (keepStep(), JSON.stringify(vals()) !== JSON.stringify(ed.was) || Object.keys(ed.sub).length || $('#e_note')?.value.trim() || $('#e_step')?.value.trim() || $('#e_kid')?.value.trim() || ed.painted || $('#bk')?.value.trim());
function closeEd(force) {
  if (!ed) return;
  if (!force && ed.leaving) { foot(); return; }
  if (!force && dirty()) { foot(true); $('#ed .go').focus(); return; }
  front().append($('#toast')); ed = null; $('#ed').close(); $('#ed').innerHTML = ''; paint();
}
const gap = v => { const n = parseInt(v.e_rn), u = v.e_ru; return u ? (n > 0 ? n : 1) + u : ''; };
/* what the form changed, or null if it can't be saved yet */
function changes() {
  const v = vals(), { c, x } = ed; if (!v.e_title.trim()) { $('#e_title').focus(); toast('Add a description first.'); return null; }
  if (c === 'fun' && !v.e_who) { $('#whos button').focus(); toast('Pick who it’s for first.'); return null; }
  keepStep(); addNote(); addStep();
  const w = { title: v.e_title.trim(), notes: v.e_notes };
  if (v.e_who !== undefined) w.who = v.e_who;
  if (c === 'tickets' && v.e_status) Object.assign(w, { status: v.e_status, pri: +v.e_pri, due: DY(v.e_due), area: areaOf(v.e_area), waiting: v.e_waiting.trim() });
  if (c === 'todos') Object.assign(w, { every: gap(v), next: DY(v.e_due), from: v.e_from, area: areaOf(v.e_area) });
  if (c === 'fun') w.goal = gap(v);
  const p = {}; for (const k in w) if (w[k] !== x[k]) p[k] = w[k];
  if (p.status) p.closed = SHUT.includes(p.status) ? Date.now() : null;
  if (x.ended && (p.next || p.every)) p.ended = null;
  /* a one-off that has been done is finished, as of that day */
  const did = c === 'todos' && !w.every && !x.ended && Object.values(ed.sub.done || {}).filter(Boolean).map(h => h.d).sort().pop(); if (did) Object.assign(p, { next: '', ended: +local(did) });
  return Object.assign(p, ed.sub);
}
function save() {
  if (!ed || !can()) return; const { c, id, x } = ed; if (ed.leaving) foot();
  if (c === 'cfg') {
    addKid(); const v = vals(), n = { a: v.e_a.trim(), b: v.e_b.trim() }, few = cur('kids').map(([id, k]) => ({ id, name: k.name, o: k.o })), own = cur('areas').map(([id, a]) => ({ id, name: a.name })), c2 = S.demo ? S.demo.cfg : S.live.cfg;
    if (!S.demo) {
      store.set('lt-me', v.e_me); if (n.a !== (x.a || '') || n.b !== (x.b || '')) saveCfg(n);
      for (const id in ed.sub.areas) queue(`config/area-${id}`, () => S.db.doc(`config/area-${id}`).delete());
      if (ed.sub.kids) saveKids(few); if (ed.painted) saveLook(v.e_me, ed.look);
    }
    Object.assign(c2, n, { kids: few, areas: own, look: { ...c2.look, ...(ed.painted && { [v.e_me]: ed.look }) } });
    closeEd(1); head(); render(); toast('Saved.'); return;
  }
  const p = changes(); if (!p) return;
  if (!id) { addNew(c, p); return; }
  closeEd(1);
  if (Object.keys(p).length) { patch(c, id, p); toast('Saved.'); }
}
const saveCfg = n => queue('config/home', () => S.db.doc('config/home').set(n));
const saveKids = list => queue('config/kids', () => S.db.doc('config/kids').set(Object.fromEntries(list.map(({ id, name, o }) => [id, { name, o }]))));
const saveLook = (p, look) => queue(`config/look-${p}`, () => S.db.doc(`config/look-${p}`).set(look));
function addNew(c, p) {
  const d = blank[c](), id = uid(); for (const k in p) d[k] = p[k];
  for (const k of ['steps', 'log', 'done', 'did']) if (d[k]) { if (!(k in blank[c]())) delete d[k]; else for (const i in d[k]) if (d[k][i] === null) delete d[k][i]; }
  closeEd(1); F.ask = null; F.q = F.who = F.area = F.fun = ''; F.hot = id; if (c === 'tickets') fold(d.status, false); create(c, d, id);
  if (S.live[c] && !S.demo && !find(c, id)) { raw[c][id] = d; S.live[c] = [...S.live[c], norm[c](id, d)]; }
  head(); render();
  /* Today only lists what needs doing soon. If the new one isn't there, go to where it is */
  if (view !== SECTION[c] && !(view === 'today' && $('#body .hot'))) { view = SECTION[c]; history.pushState(null, '', '#' + view); head(); render(); }
  toast(`${KIND[c]} added.`, () => erase(c, id)); showHot();
}
/* bring what was just added into view, and light it up for a moment */
let hotT;
function showHot() {
  const el = $('#body .hot'); if (el) el.scrollIntoView({ block: 'center', behavior: matchMedia('(prefers-reduced-motion:reduce)').matches ? 'auto' : 'smooth' });
  clearTimeout(hotT); hotT = setTimeout(() => { F.hot = null; $$('.hot').forEach(x => x.classList.remove('hot')); }, 5000);
}
/* changing what a new one is keeps whatever has been filled in, even if you change it back */
function switchNew(to) {
  const v = vals(), keep = { ...ed.keep }, sub = ed.sub; for (const k in v) if (v[k] !== ed.was[k] || k in keep) keep[k] = v[k];
  if (to === 'fun' && !keep.e_who) delete keep.e_who;
  edit(to, null, { v: keep, sub, keep }); $('#e_title').blur(); $(`.kinds [data-v=${to}]`).focus();
}
function setKind(to) {
  if (!ed) return; const { c, id, x } = ed; if (to === c && x.status !== 'new') return;
  if (!id) { switchNew(to); return; }
  const p = changes(); if (!p) return; closeEd(1);
  if (to === 'wont') { convert(c, id, c, { status: 'wont', closed: Date.now() }, p); return; }
  if (!convert(c, id, to, to === c ? { status: 'open' } : {}, p)) return;
  let n = 0; const go = () => { const y = find(to, id); if (y && y.status !== 'new') edit(to, id); else if (n++ < 60) setTimeout(go, 50); }; go();
}
const addNote = () => { const e = $('#e_note'); if (e && e.value.trim()) { setSub('log', uid(), { t: e.value.trim(), at: Date.now(), by: me() }); e.value = ''; } };
const addKid = () => { const e = $('#e_kid'), name = e?.value.trim(); if (name) { setSub('kids', 'k' + uid(), { name, o: Date.now() }); e.value = ''; } };
/* finishing a step puts an open ticket in progress. Unticking it again before saving puts the ticket back */
function tickStep(i, d) {
  setSub('steps', i, { d }); if (ed.c !== 'tickets') return;
  const now = $('#e_status').value, ticked = cur('steps').some(([k, s]) => s.d && !ed.x.steps.find(x => x.id === k)?.d);
  if (d && now === 'open') { setField('e_status', 'doing'); ed.moved = true; toast('This ticket is now in progress.'); }
  else if (ed.moved && !ticked) { setField('e_status', 'open'); ed.moved = false; toast('This ticket is open again.'); }
}
/* log a time it was done, today or in the past. For a to-do that comes round again, that can move when it's next due */
function addTime() {
  const d = $('#e_did').value, i = uid(); if (!isDay(d) || d > today()) { toast('Pick a day up to today.'); return; }
  if (ed.c === 'fun') { setSub('did', i, { d, by: me() }); return; }
  const due = DY($('#e_due').value), every = gap(vals()), to = every && !ed.x.ended && cur('done').every(([, h]) => h.d <= d) ? dueAfter(d, due, every, $('#e_from').value) : '', now = to || !every;
  setSub('done', i, { d, due: now ? due : '', by: me() });
  if (to) {
    const ticked = cur('steps').filter(([, s]) => s.d).map(([k]) => k); ed.rolled = { i, due, to, ticked };
    setField('e_due', to); ticked.forEach(k => setSub('steps', k, { d: false })); toast(`Next due ${fmt(to)}.`);
  } else if (!every && !ed.x.ended) toast('This will be finished when you save.');
}
/* the due date that follows from it being done on a day, or '' if that was too long ago to change anything */
function dueAfter(d, due, every, from) {
  if (from === 'due' && due && num(d) <= num(due) - repDays(every)) return '';
  let n = step(from === 'due' && due ? due : d, every); while (n <= d) n = step(n, every);
  return n > due ? n : '';
}
function rollBack() {
  const { due, to, ticked } = ed.rolled; ed.rolled = null; if ($('#e_due').value === to) setField('e_due', due);
  const left = cur('steps').map(([k]) => k); ticked.filter(k => left.includes(k)).forEach(k => setSub('steps', k, { d: true }));
}
/* a step being reworded: hold on to what's typed, even if something else redraws the list */
const keepStep = () => { const e = $('#e_text'), i = e?.closest('.step').dataset.i, t = e?.value.trim(), x = t && cur('steps').find(s => s[0] === i); if (x && t !== x[1].t) (ed.sub.steps ||= {})[i] = { ...ed.sub.steps[i], t }; };
const stepRow = i => $(`#steps [data-i="${CSS.escape(i)}"]`);
function editStep(i) { keepStep(); const was = ed.step; ed.step = i; subs(); if (i) { const e = $('#e_text'); e.focus(); e.setSelectionRange(e.value.length, e.value.length); } else stepRow(was)?.querySelector('[data-act=stepedit]')?.focus(); }
function orderSteps(ids) {
  const at = Object.fromEntries(cur('steps')); keepStep();
  ids.forEach((i, n) => { if (at[i].o !== n + 1) (ed.sub.steps ||= {})[i] = { ...ed.sub.steps[i], o: n + 1 }; }); subs();
}
/* press the handle and drag. The neighbours move around the row, so the finger never loses it */
function dragStep(e, grip) {
  const row = grip.closest('.step'), list = row.parentNode, pane = $('#ed .db'), order = () => [...list.children].map(x => x.dataset.i), was = order().join();
  const from = e.clientY; let y = from, y0 = y + pane.scrollTop, frame; e.preventDefault(); keepStep(); grip.focus({ preventScroll: true }); grip.setPointerCapture(e.pointerId); row.classList.add('lift');
  const place = () => {
    let d = y + pane.scrollTop - y0;
    for (;;) {
      const n = row.nextElementSibling, p = row.previousElementSibling;
      if (n && d > n.offsetHeight / 2) { row.before(n); y0 += n.offsetHeight; d -= n.offsetHeight; }
      else if (p && d < -p.offsetHeight / 2) { row.after(p); y0 -= p.offsetHeight; d += p.offsetHeight; } else break;
    }
    row.style.transform = `translateY(${d}px)`;
  };
  const roll = () => { const r = pane.getBoundingClientRect(), by = y < Math.min(from, r.top + 48) ? -7 : y > Math.max(from, r.bottom - 48) ? 7 : 0; if (by) { pane.scrollTop += by; place(); } frame = requestAnimationFrame(roll); };
  const end = () => {
    cancelAnimationFrame(frame); grip.onpointermove = grip.onpointerup = grip.onpointercancel = null; row.classList.remove('lift'); row.style.transform = '';
    if (ed && order().join() !== was) { const i = row.dataset.i; orderSteps(order()); $('.grip', stepRow(i)).focus({ preventScroll: true }); }
  };
  grip.onpointermove = v => { y = v.clientY; place(); }; grip.onpointerup = grip.onpointercancel = end; roll();
}
const addStep = () => { const e = $('#e_step'); if (e && e.value.trim()) { setSub('steps', uid(), { t: e.value.trim(), d: false, o: Date.now() }); e.value = ''; } };

/* ---------- backup ---------- */
async function backup() {
  if (!can()) return; const text = JSON.stringify({ app: 'life-tickets', v: 1, config: { a: D().cfg.a, b: D().cfg.b, kids: kids(), look: D().cfg.look || {}, areas: ownAreas().map(a => a.name) }, ...RAW() });
  try { await navigator.clipboard.writeText(text); toast('Copied. Paste it somewhere safe.'); }
  catch { $('#loadBox').hidden = false; $('#bk').value = text; $('#bk').select(); toast('Copy the text in the box.'); }
}
async function loadBackup() {
  if (!can()) return; let b; try { b = JSON.parse($('#bk').value); } catch { } if (!b || b.app !== 'life-tickets') { toast('That isn’t a Life Tickets backup. Paste the whole text.'); return; }
  /* the two people may be the other way round in the backup, so match them by name */
  const c = D().cfg, eq = (x, y) => x && y && T(x).toLowerCase() === T(y).toLowerCase(), swap = eq(b.config?.a, c.b) || eq(b.config?.b, c.a);
  /* children already here under the same name are the same child */
  const other = { a: 'b', b: 'a' }, same = {}, few = [...kids()];
  for (const k of Array.isArray(b.config?.kids) ? b.config.kids : []) { const name = T(k?.name).trim().slice(0, 24); if (!name || !/^k\w{1,40}$/.test(k.id)) continue; const have = few.find(x => x.id === k.id || eq(x.name, name)); have ? same[k.id] = have.id : few.push({ id: k.id, name, o: N(k.o) }); }
  const person = p => swap && other[p] || same[p] || p;
  const flip = o => Object.fromEntries(Object.entries(o).map(([k, v]) => [k, (k === 'who' || k === 'by') && W(v) ? v.split('+').map(person).join('+') : v && typeof v === 'object' ? flip(v) : v]));
  let n = 0; const LISTS = ['tickets', 'todos', 'fun'];
  for (const l of LISTS) for (const [id, d] of Object.entries(b[l] || {})) if (/^[\w-]{1,60}$/.test(id) && d && typeof d === 'object' && !LISTS.some(k => RAW()[k][id])) { n++; create(l, flip(d), id); }
  if (!S.demo) {
    if (!c.a && b.config?.a) saveCfg({ a: T(b.config.a), b: T(b.config.b) });
    if (few.length > kids().length) saveKids(few);
    keepAreas((Array.isArray(b.config?.areas) ? b.config.areas : []).map(a => T(a).trim()).filter(Boolean));
    for (const p of ['a', 'b']) { const l = lookFrom(b.config?.look?.[p]), q = person(p); if (Object.keys(l).length && !Object.keys(c.look?.[q] || {}).length) saveLook(q, l); }
  }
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
  S.demo = { tickets: [], todos: [], fun: [], cfg: { a: S.live.cfg.a || 'Me', b: S.live.cfg.b || 'Partner', kids: S.live.cfg.kids || [], areas: S.live.cfg.areas || [], look: S.live.cfg.look || {} } }; F.ask = null; F.who = F.area = F.fun = F.q = ''; head(); demoSync(); scrollTo(0, 0);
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
  open: b => { if (box.open) b.focus({ preventScroll: true }); edit(b.dataset.c, b.dataset.id); }, seek, area: b => openArea(b.dataset.v), noarea: () => openArea('', 'No area'), oldest: openOldest, unseek: () => box.close(), todo: b => doTodo(b.dataset.id), did: b => didFun(b.dataset.id), status: b => setStatus(b.dataset.id, b.dataset.v), settings: () => S.demo || (S.ready && !S.gate) ? edit('cfg') : S.gate || can(),
  sort: b => { const v = b.dataset.v, id = b.dataset.id; if (v === 'tickets') convert('tickets', id, 'tickets', { status: 'open' }); else if (v === 'wont') setStatus(id, 'wont'); else { F.ask = { id, q: v === 'todos' ? 'often' : 'who' }; render(); $(`[data-act=answer][data-id="${id}"]`)?.focus({ preventScroll: true }); } },
  answer, unask: () => { F.ask = null; render(); }, later: b => { F.ask = { id: b.dataset.id, q: 'later' }; render(); },
  new: b => can() && edit(b.dataset.c, null), who: b => tapWho(b.dataset.v), paint: b => setColours({ [b.dataset.k]: b.dataset.v }), mix: b => openMixer(b.dataset.k), scheme: b => setColours(SCHEMES[b.dataset.v][1]), addkid: () => { addKid(); $('#e_kid').focus(); },
  opt: b => { if (b.dataset.for === 'e_status') ed.moved = false; setField(b.dataset.for, b.dataset.v); }, kind: b => setKind(b.dataset.v),
  backup, showload: () => { $('#loadBox').hidden = false; $('#bk').focus(); }, load: loadBackup,
  iam: b => { store.set('lt-me', b.dataset.v); render(); }, lock: leave, fresh: () => enter(S.fresh), reload: () => location.reload(),
  demo, undemo: () => { S.demo = null; F.ask = null; F.who = F.area = F.fun = F.q = ''; head(); render(); }, unfind: b => { const q = $('input', b.parentNode); q.value = ''; q.dispatchEvent(new Event('input', { bubbles: true })); if (drag || box.open) q.focus(); }, fold: b => { fold(b.dataset.v, !F.fold[b.dataset.v]); render(); }, alldone: () => { F.allDone = true; render(); }, range: b => { F.range = b.dataset.v; render(); },
  noidea: b => restIdea(b.dataset.c, b.dataset.t), idea: b => { if (!can()) return; const c = b.dataset.c, d = blank[c](); d.title = b.dataset.t; if (c === 'fun') d.goal = b.dataset.e; else d.every = b.dataset.e; const id = create(c, d); toast(`Added ${d.title}.`, () => erase(c, id)); },
  close: () => closeEd(), discard: () => closeEd(1), stay: () => foot(), delete: () => { const { c, id } = ed; closeEd(1); if (can()) remove(c, id); }, addnote: addNote, addstep: addStep, stepedit: b => editStep(b.closest('.step').dataset.i), stepok: () => editStep(''),
  edone: () => {
    const { c, id, x, rolled } = ed, p = changes(); if (!p || !can()) return; if (x.ended) p.ended = null;
    const y = norm[c](id, merge(structuredClone(RAW()[c][id]), structuredClone(p))); closeEd(1); if (Object.keys(p).length) patch(c, id, p);
    if (!x.ended && !y.ended && !rolled) (c === 'todos' ? doTodo : didFun)(id, y);
  },
  addtime: addTime, rm: b => { const { k, i } = b.dataset; if (ed.step === i) ed.step = ''; if (ed.rolled?.i === i) rollBack(); setSub(k, i, null); }
};
document.addEventListener('click', e => {
  const b = e.target.closest('button[data-act]'); if (b) { acts[b.dataset.act]?.(b); return; }
  const t = e.target.closest('#body .tk,#res .tk'); if (t && !e.target.closest('button,a,input,select') && !String(getSelection())) $('.ttl', t)?.click();
});
$('#gear').onclick = acts.settings;
document.addEventListener('submit', e => {
  e.preventDefault(); const f = e.target; if (f.closest('#ed')) return save();
  if (f.id === 'lock') return unlock(); if (f.id === 'whoami') return introduce();
});
document.addEventListener('change', e => {
  const t = e.target;
  if (t.dataset.mix) syncColours();
  else if (t.id === 'e_ru') reveal();
  else if (t.id === 'e_areas') { const n = $('#e_new'), add = t.value === '+'; n.hidden = !add; n.value = ''; $('#e_area').value = add ? '' : t.value; if (add) n.focus(); }
  else if (t.dataset.kid) { const name = t.value.trim(); if (name) setSub('kids', t.dataset.kid, { name, o: cur('kids').find(k => k[0] === t.dataset.kid)?.[1].o || 0 }); else subs(); }
  else if (t.dataset.step) tickStep(t.dataset.step, t.checked);
  else if (t.id === 'fw') { F.who = t.value; render(); } else if (t.id === 'fa') { F.area = t.value; render(); } else if (t.id === 'fs') { F.sort[t.dataset.c] = t.value; render(); } else if (t.id === 'ff') { F.fun = t.value; render(); }
});
document.addEventListener('input', e => { if (ed?.leaving) foot(); if (e.target.dataset.mix) mixing(e.target); if (e.target.id === 'e_new') $('#e_area').value = e.target.value; if (e.target.id === 'fq') { F.q = e.target.value; render(); } if (e.target.id === 'sq') { refill(); $('#res').scrollTop = 0; } });
document.addEventListener('toggle', e => { const k = e.target.dataset?.k; if (e.target.matches?.('details.tb')) e.target.open ? tbOpen.add(k) : tbOpen.delete(k); }, true);
document.addEventListener('pointerdown', e => { const g = e.target.closest?.('.grip'); if (g && !e.button) dragStep(e, g); });
document.addEventListener('keydown', e => {
  const g = e.target.closest?.('.grip'), by = { ArrowUp: -1, ArrowDown: 1 }[e.key];
  if (g && by) { e.preventDefault(); const i = g.closest('.step').dataset.i, a = $$('#steps .step').map(x => x.dataset.i), n = a.indexOf(i), m = n + by; if (a[m]) { [a[n], a[m]] = [a[m], a[n]]; orderSteps(a); $('.grip', stepRow(i)).focus(); } return; }
  if (e.target.id === 'e_text' && (e.key === 'Escape' || e.key === 'Enter') && !e.isComposing) { e.preventDefault(); e.stopPropagation(); if (e.key === 'Escape') e.target.value = ''; editStep(''); return; }
  if (e.key !== 'Enter' || e.isComposing) return; const id = e.target.id;
  /* Search on a phone's keyboard puts the keyboard away. With a real keyboard, Enter goes to the first thing found */
  if (id === 'sq') { e.preventDefault(); const t = drag && $('#res .ttl'); if (t) t.focus(); else if (!drag) e.target.blur(); }
  if (id === 'e_note' || id === 'e_step' || id === 'e_kid') { e.preventDefault(); ({ e_note: addNote, e_step: addStep, e_kid: addKid })[id](); }
});
$('#ed').addEventListener('cancel', e => { e.preventDefault(); closeEd(); });
$('#ed').addEventListener('click', e => { if (e.target === e.currentTarget) closeEd(); });
let dragId = null;
document.addEventListener('dragstart', e => { const t = e.target.closest?.('.tk[draggable]'); if (t) { dragId = t.dataset.id; e.dataTransfer.effectAllowed = 'move'; e.dataTransfer.setData('text/plain', ''); } });
document.addEventListener('dragover', e => { const c = dragId && e.target.closest?.('.col'); $$('.col.over').forEach(x => x !== c && x.classList.remove('over')); if (c) { e.preventDefault(); c.classList.add('over'); } });
document.addEventListener('drop', e => { const c = dragId && e.target.closest?.('.col'); if (c) { e.preventDefault(); setStatus(dragId, c.dataset.status); } });
document.addEventListener('dragend', () => { dragId = null; $$('.col.over').forEach(x => x.classList.remove('over')); });
const route = () => { const h = location.hash.slice(1), v = Object.hasOwn(VIEWS, h) ? h : 'today'; if (v !== view || !$('#body')) { view = v; F.q = ''; F.ask = null; box.close(); head(); render(); scrollTo(0, 0); } };
addEventListener('hashchange', route);
const tickDay = () => { if (today() !== lastDay) { lastDay = today(); render(); } };
setInterval(tickDay, 60000);

/* ---------- staying up to date ---------- */
/* a reload brings the newest version of the app as well as the newest entries */
const reload = () => { visit.set('lt-from', VERSION); location.reload(); };
const reloaded = ok => { const from = visit.get('lt-from'); if (!from) return; visit.set('lt-from', ''); toast(!ok ? 'No connection. This is the last copy.' : from === VERSION ? 'Up to date.' : `Updated to ${VERSION}.`); };
/* if a new version is out, move to it, unless something is being written. Once each, in case an old copy comes back */
async function update() {
  const v = await fetch('app.js', { cache: 'no-cache' }).then(r => r.ok ? r.text() : '').then(s => /^const VERSION = '(\w+)';/m.exec(s)?.[1]).catch(() => '');
  if (!v || v === VERSION || v === visit.get('lt-tried') || ed || box.open || S.demo || document.hidden) return;
  visit.set('lt-tried', v); reload();
}
const IPHONE = 'standalone' in navigator;
/* when the app was last in front of someone. Not every iPhone says so on the way back, so getting focus counts too, less often */
let seen = Date.now();
const back = gap => {
  if (document.hidden || Date.now() - seen < gap) return; seen = Date.now(); tickDay(); if (S.mode !== 'fb') return;
  if (IPHONE) S.fb?.wake?.().catch(() => { /* it carries on trying by itself */ });
  update();
};
document.addEventListener('visibilitychange', () => { if (document.hidden) seen = Date.now(); else { tickDay(); back(5000); } });
for (const e of ['focus', 'pageshow']) addEventListener(e, () => back(60000));
/* an iPhone's home screen apps have no pull to refresh, only the page moving down, so this adds it */
if (navigator.standalone) {
  const chip = document.body.appendChild(document.createElement('div')), FAR = 90; let x0, y0 = null, d = 0; chip.id = 'pull';
  chip.innerHTML = '<svg viewBox="0 0 24 24" width="24" height="24" aria-hidden="true"><path d="M19 12a7 7 0 1 1-2.1-5M17.5 2v5h-5" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round"/></svg>';
  const show = n => { d = n; chip.style.transform = n ? `translate(-50%,${Math.min(n * .7, 84)}px) rotate(${n * 3}deg)` : ''; chip.classList.toggle('far', n >= FAR); };
  document.addEventListener('touchstart', e => { y0 = null; if (e.touches.length === 1 && scrollY <= 0 && !ed && !box.open) { x0 = e.touches[0].clientX; y0 = e.touches[0].clientY; } }, { passive: true });
  document.addEventListener('touchmove', e => {
    if (y0 === null) return; const t = e.touches[0], n = t.clientY - y0;
    if (e.touches.length > 1 || scrollY > 0 || n < -4 || (!d && Math.abs(t.clientX - x0) > Math.max(n, 8))) { y0 = null; show(0); } else show(n < 8 ? 0 : n);
  }, { passive: true });
  const end = go => { if (y0 === null) return; y0 = null; if (go && d >= FAR) { chip.classList.add('spin'); reload(); } else show(0); };
  document.addEventListener('touchend', () => end(true)); document.addEventListener('touchcancel', () => end(false));
}

/* ---------- start: keep what was being typed when the page updates itself ---------- */
const hot = window.claude?.hot;
hot?.snapshot?.(() => ({ view, F, demo: !!S.demo, ed: ed && ed.c !== 'cfg' ? { c: ed.c, id: ed.id, v: vals(), sub: ed.sub, keep: ed.keep } : null }));
let kept = null, stops = [];
const start = s => {
  if (s && s.F) { Object.assign(F, s.F); kept = s.ed; if (Object.hasOwn(VIEWS, s.view)) view = s.view; }
  if (Object.hasOwn(VIEWS, location.hash.slice(1))) view = location.hash.slice(1);
  head(); render(); if (s && s.demo) demo(); window.claude?.use ? viaClaude() : viaFirebase();
};
const reopen = () => { if (kept && (!kept.id || find(kept.c, kept.id))) edit(kept.c, kept.id, kept); kept = null; };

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
function leave() { for (const k of ['lt-key', 'lt-me', 'lt-look']) store.set(k, ''); clear('passkey'); }
async function viaFirebase() {
  S.mode = 'fb';
  try { S.fb = await (await import(`./firebase.js?${VERSION}`)).connect(); const key = store.get('lt-key'); if (key) enter(key); else clear('passkey'); }
  catch (e) { console.error(e); S.unset = e.message === 'no-config'; S.msg = S.unset ? 'This copy isn’t connected to Firebase yet. Add firebase-config.json, as the README describes.' : 'The app could not start. Check your connection and reload the page.'; render(); }
}
function listen(db) {
  S.db = db; const need = new Set(['tickets', 'todos', 'fun', 'cfg']), sure = new Set();
  const slow = setTimeout(() => { S.msg = 'Your saved data can’t be reached yet. Still trying.'; render(); }, 10000);
  if (visit.get('lt-from')) setTimeout(() => reloaded(false), 8000);
  const got = (k, snap) => {
    /* a copy kept on this device is good enough to show on Firestore, which catches up by itself */
    if (!snap.metadata.fromCache || (S.mode === 'fb' && (snap.docs ? snap.docs.length : snap.data()))) need.delete(k); else if (S.mode === 'fb' && need.size < 4 && !navigator.onLine) need.clear();
    if (!need.size && !S.ready) { clearTimeout(slow); S.ready = true; S.msg = ''; setTimeout(reopen); }
    if (S.ready && !S.demo) render();
    /* only once this device has seen what everyone else saved, so an old copy can't bring back an area that was removed */
    if (!snap.metadata.fromCache) sure.add(k); if (S.mode === 'fb' && !S.demo && ['tickets', 'todos', 'cfg'].every(x => sure.has(x))) keepAreas();
    if (S.mode === 'fb' && S.ready) { if (!navigator.onLine) reloaded(false); else if (k === 'tickets' && !snap.metadata.fromCache) reloaded(true); }
  };
  const fail = e => { clearTimeout(slow); S.ready = false; if (S.mode === 'fb' && e?.code === 'permission-denied') S.gate = 'denied'; else S.msg = 'The connection to your saved data was lost. Reopen the page to carry on.'; render(); };
  for (const c of ['tickets', 'todos', 'fun']) stops.push(db.collection(c).onSnapshot(q => {
    raw[c] = {}; const here = new Set(q.docs.map(x => x.id)); for (const h of [...hide]) if (h.startsWith(c + '/') && !here.has(h.slice(c.length + 1))) hide.delete(h);
    S.live[c] = q.docs.filter(x => !hide.has(`${c}/${x.id}`)).map(x => { const d = x.data() || {}; raw[c][x.id] = d; return norm[c](x.id, d); }); got(c, q);
  }, fail));
  stops.push(db.collection('config').onSnapshot(q => {
    const d = Object.fromEntries(q.docs.map(x => [x.id, x.data() || {}]));
    S.live.cfg = { a: T(d.home?.a), b: T(d.home?.b), kids: map(d.kids, k => ({ name: T(k.name) || 'Child', o: N(k.o) })).filter(k => /^k\w{1,40}$/.test(k.id)).sort((x, y) => x.o - y.o), look: { a: lookFrom(d['look-a']), b: lookFrom(d['look-b']) }, areas: Object.keys(d).filter(k => k.startsWith('area-') && T(d[k].name)).map(k => ({ id: k.slice(5), name: d[k].name })), ideas: Object.fromEntries(Object.entries(d.ideas || {}).filter(x => isDay(x[1]))) };
    got('cfg', q);
  }, fail));
}
hot?.ready ? hot.ready(start) : start(hot?.data);
}

