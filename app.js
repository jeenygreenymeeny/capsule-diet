/* Food Capsule interface. State lives in S; every change goes through change(), which saves at once. */
{
'use strict';
const APP_VERSION = '1.2.0';
const $ = s => document.querySelector(s);
const esc = s => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const clone = o => JSON.parse(JSON.stringify(o));
const { fmtQ, parseQ, unitsFor, step, portion, perServing, totals, uid, num } = FC;
const DRAFT = 'food-capsule-draft';
const PREVIEW = document.documentElement.hasAttribute('data-preview');
let S = null, PH = {}, URLS = {}, tab = 'today', query = '', filter = 'all', sheets = [], saved = true, fail = null, undoState = null, updateReg = null, askedUpdate = false, before = null, photoDone = null, persisted = null;

const get = id => S.foods.find(f => f.id === id);
const live = () => S.foods.filter(f => !f.gone);
const url = id => id && PH[id] ? URLS[id] || (URLS[id] = URL.createObjectURL(new Blob([PH[id].buf], { type: PH[id].type }))) : '';
const tile = f => ART.tile(f, url(f.photo));
const int = n => Math.round(n).toLocaleString('en-US');
const dec = n => String(+n.toFixed(1));
const show = (k, n) => k === 'fm' ? dec(n) : (k === 'cal' || k === 'na' || n >= 10 || n === 0) ? int(n) : dec(n);
const LABEL = { cal: 'Calories', p: 'Protein', c: 'Carbs', f: 'Fat', fb: 'Fiber', fm: 'Fermented', na: 'Sodium' };
const UNIT = { cal: 'kcal', p: 'g', c: 'g', f: 'g', fb: 'g', fm: 'servings', na: 'mg', water: 'mL' };
const plural = u => u;
const qText = (q, u) => u === 'serving' ? `${fmtQ(q)} ${q === 1 ? 'serving' : 'servings'}` : `${fmtQ(q)} ${plural(u)}`;
const when = t => t ? new Date(t).toLocaleDateString('en-US', { weekday: 'short', month: 'short', day: 'numeric' }) : '';
const ic = (n) => `<svg viewBox="0 0 48 48" aria-hidden="true">${ART.G[n]}</svg>`;
const CHECK = '<path d="M13 25l8 8 15-18" fill="none" stroke="#F9EEDB" stroke-width="5"/>';

// ---------- saving ----------
function change(fn, opts = {}) {
  fn(); S.rev++; saved = false; Store.save(S);
  if (!opts.quiet) render();
}
Store.onok = rev => { if (rev >= S.rev) { saved = true; if (fail) { fail = null; bar(); } savedDot(); } };
Store.onfail = (e, ls) => { fail = { ls, msg: (e && e.message) || 'unknown error' }; savedDot(); bar(); };
const savedDot = () => { const d = $('.saved'); if (d) { d.textContent = fail ? 'Not saved' : saved ? 'Saved' : 'Saving'; d.classList.toggle('bad', !!fail); } };
function bar() {
  const b = $('#bar');
  if (fail) { b.className = ''; b.innerHTML = `${fail.ls ? 'Your last change is only in backup storage, not the main copy.' : 'Your last change was not saved to this phone.'} Export a backup before closing. <br><small>${esc(fail.msg)}</small><br><button class="btn" data-a="retry">Try again</button><button class="btn" data-a="export">Export backup</button>`; }
  else if (updateReg) { b.className = 'info'; b.innerHTML = `An app update is ready. Your data stays as it is.<br><button class="btn" data-a="update">Update now</button><button class="btn" data-a="later">Later</button>`; }
  b.hidden = !(fail || updateReg);
}
function toast(msg, undo) {
  undoState = undo || null; clearTimeout(toast.t);
  $('#toast').innerHTML = `<div><span>${esc(msg)}</span>${undo ? '<button data-a="undo">Undo</button>' : ''}</div>`;
  toast.t = setTimeout(() => { $('#toast').innerHTML = ''; undoState = null; }, undo ? 7000 : 2600);
}

// ---------- today ----------
const track = (e, p, goal) => { const m = goal > 0 ? goal : 1, a = Math.min(100, e / m * 100), b = Math.min(100 - a, p / m * 100); return `<div class="track"><i style="width:${a}%"></i><i style="width:${b}%"></i></div>`; };
const zel = `style="background-image:url(&quot;data:image/svg+xml,${encodeURIComponent(`<svg xmlns='http://www.w3.org/2000/svg' width='36' height='18'><rect width='36' height='18' fill='#8C3626'/><path d='M0 0l9 9-9 9zM36 0l-9 9 9 9z' fill='#245569'/><path d='${ART.star8(18, 9, 9)}' fill='#D3A040'/><path d='${ART.star8(18, 9, 4)}' fill='#222236'/><circle cx='0' cy='9' r='3' fill='#F9EEDB'/><circle cx='36' cy='9' r='3' fill='#F9EEDB'/></svg>`)}&quot;)"`;
const head = (t, extra = '') => `<header class="head"><div class="row"><h1>${t}</h1><span class="saved ${fail ? 'bad' : ''}">${fail ? 'Not saved' : saved ? 'Saved' : 'Saving'}</span></div>${PREVIEW ? '<p style="font-size:13px;color:var(--dune);margin-top:2px">Preview copy. Anything entered here may not last.</p>' : ''}${extra}<div class="zel" ${zel}></div></header>`;
const CELL = { p: ['rose', 'ink'], c: ['saffron', 'ink'], f: ['rust', 'paper'], fb: ['emerald', 'paper'], fm: ['plum', 'paper'], na: ['spice', 'paper'] };
function cell(k, t) {
  const e = t.eaten[k], p = t.planned[k], g = S.goals[k], [bg, fg] = CELL[k], over = e + p - g;
  let meter = track(e, p, g);
  if (k === 'fm' && g >= 1 && g <= 6 && Number.isInteger(g)) meter = `<div class="pips">${Array.from({ length: g }, (_, i) => { const on = e >= i + .75, half = !on && e + p >= i + .75; return `<svg viewBox="0 0 14 14"><path d="${ART.star8(7, 7, 6)}" fill="${on ? 'var(--t)' : 'none'}" stroke="var(--t)" stroke-width="1.2" ${half ? 'stroke-dasharray="2 1.200"' : on ? '' : 'opacity=".5"'}/></svg>`; }).join('')}</div>`;
  const tail = k === 'na' ? (over > .5 ? `<p class="over">${int(over)} over limit</p>` : `<p>${int(-over)} left</p>`) : ['c', 'f'].includes(k) && over > .5 ? `<p class="over">${show(k, over)} g over</p>` : '';
  return `<div style="--k:${ART.C[bg]};--t:${ART.C[fg]}" data-n="${k}"><h3>${k === 'na' ? 'Sodium limit' : LABEL[k]}</h3><div class="v">${show(k, e)}<small> /${int(g)}${UNIT[k] === 'g' ? ' g' : ''}</small></div>${meter}<p>+${show(k, p)} planned</p>${tail}</div>`;
}
const waterSum = () => S.water.reduce((a, w) => a + w.ml, 0);
function entryRow(e) {
  const f = get(e.food); if (!f) return '';
  const n = portion(f, e.q, e.u, e.adds, get), extra = e.adds.map(a => get(a.food)).filter(Boolean).map(a => a.name.split(',')[0].toLowerCase()).join(', ');
  return `<div class="ent" data-id="${e.id}"><button class="chk" data-a="eat" data-id="${e.id}" role="checkbox" aria-checked="${e.eaten}" aria-label="${esc(f.name)} eaten"><svg viewBox="0 0 48 48">${e.eaten ? `<path d="${ART.star8(24, 24, 23)}" fill="#317048"/>${CHECK}` : `<path d="${ART.star8(24, 24, 21)}" fill="none" stroke="#222236" stroke-width="3"/>`}</svg></button>
  <button class="open" data-a="entry" data-id="${e.id}">${tile(f)}<span class="nm">${esc(f.name)}<small>${qText(e.q, e.u)}${extra ? ' with ' + esc(extra) : ''}</small></span><span class="kc">${int(n.cal)}<small>${show('p', n.p)} g pro</small></span></button></div>`;
}
function today() {
  const t = totals(S.day, get), g = S.goals, left = g.cal - t.all.cal, w = waterSum();
  const plan = S.day.filter(e => !e.eaten), ate = S.day.filter(e => e.eaten);
  return head('Food Capsule', `<div class="cal"><div><b data-cal>${int(t.eaten.cal)}</b><small>kcal eaten</small></div><ul><li>Still planned <b data-plan>${int(t.planned.cal)}</b></li><li>Day total <b>${int(t.all.cal)}</b> of ${int(g.cal)}</li><li><b>${int(Math.abs(left))}</b> ${left < -.5 ? 'over target' : 'left to plan'}</li></ul></div><div style="--fill:var(--saffron)">${track(t.eaten.cal, t.planned.cal, g.cal)}</div>`)
  + `<div class="nut">${['p', 'c', 'f', 'fb', 'fm', 'na'].map(k => cell(k, t)).join('')}</div>
  <div class="water"><button class="less" data-a="water" data-ml="-250" aria-label="Remove 250 mL of water">−</button><button class="mid" data-a="waterlog" aria-label="Correct water entries">Water <b data-w>${int(w)}</b> /${int(g.water)} mL${track(w, 0, g.water)}</button><button class="add" data-a="water" data-ml="250">+250</button><button class="add" data-a="water" data-ml="500">+500</button></div>`
  + (S.prefs.welcomed ? '' : `<section><div class="note"><h3>Your starter library is ready</h3><p>${live().length} foods and recipes are loaded with reference values. If you have a backup with foods in it, import it now.</p><div class="pair"><button class="btn" data-a="importpick">Import backup</button><button class="btn dk" data-a="welcomed">Start using it</button></div></div></section>`)
  + `<section><div class="shead"><h2>Meal board</h2><button class="btn go" data-a="tab" data-t="foods">+ Add food</button></div>`
  + (S.day.length ? `${plan.length ? `<div class="group"><span>Planned</span><span>${int(t.planned.cal)} kcal</span></div>${plan.map(entryRow).join('')}` : ''}${ate.length ? `<div class="group ate"><span>Eaten</span><span>${int(t.eaten.cal)} kcal</span></div>${ate.map(entryRow).join('')}` : ''}` : `<div class="empty">Nothing on the board yet. Pick foods to plan your day.</div>`)
  + `<div class="pair" style="margin-top:16px"><button class="btn" data-a="favnew" ${S.day.length ? '' : 'disabled'}>Save as favorite</button><button class="btn warn" data-a="clear" ${S.day.length || S.water.length ? '' : 'disabled'}>Clear &amp; Restart</button></div>${S.dayStart ? `<p style="font-size:13px;color:var(--soft);margin-top:10px">Board started ${when(S.dayStart)}. It stays until you clear it.</p>` : ''}</section>`;
}

// ---------- foods ----------
const match = (f, q) => q.toLowerCase().split(/\s+/).filter(Boolean).every(w => f.name.toLowerCase().includes(w));
const FILTERS = [['all', 'All'], ['food', 'Foods'], ['recipe', 'Recipes'], ['ing', 'Ingredients']];
function foodList() {
  const l = live().filter(f => match(f, query) && (query && filter === 'all' ? true : filter === 'ing' ? f.ingOnly : !f.ingOnly && (filter === 'all' || f.kind === filter)));
  return l.length ? l.map(f => { const n = perServing(f, get); return `<button class="tilebtn" data-a="pick" data-id="${f.id}"><span class="pic">${tile(f)}${f.addOn && f.adds.length ? '<span class="tag" title="Has additions">+</span>' : ''}</span><span class="nm">${esc(f.name)}</span><span class="sub">${int(n.cal)} kcal, ${show('p', n.p)} g pro</span></button>`; }).join('')
    : `<p class="empty" style="grid-column:1/-1">No matches.${query ? ` <br><button class="btn" data-a="newfood" data-name="1">Create “${esc(query)}”</button>` : ''}</p>`;
}
function foods() {
  return head('Foods') + `<div class="tools"><input class="search" id="q" type="search" placeholder="Search foods" aria-label="Search foods" value="${esc(query)}" data-i="search" autocomplete="off"><div class="chips">${FILTERS.map(([k, n]) => `<button data-a="filter" data-f="${k}" aria-pressed="${filter === k}">${n}</button>`).join('')}</div></div>
  <div class="pair" style="padding:2px 16px 12px"><button class="btn" data-a="newfood">+ New food</button><button class="btn" data-a="newrecipe">+ New recipe</button></div><div class="grid" id="grid">${foodList()}</div>`;
}

// ---------- favorites ----------
const favSum = v => v.items.reduce((a, i) => FC.plus(a, portion(get(i.food), i.q, i.u, i.adds, get)), FC.zero());
function favs() {
  return head('Favorites') + `<section>${S.favs.length ? S.favs.map(v => { const n = favSum(v); return `<div class="fav"><h3>${esc(v.name)}</h3><p>${int(n.cal)} kcal, ${show('p', n.p)} g protein, ${show('fb', n.fb)} g fiber</p><div class="pics">${v.items.slice(0, 7).map(i => get(i.food) ? tile(get(i.food)) : '').join('')}</div><p>${v.items.map(i => esc((get(i.food) || {}).name)).join(' · ')}</p><div class="pair" style="margin-top:8px"><button class="btn go" data-a="favadd" data-id="${v.id}">Add to board</button><button class="btn" data-a="favedit" data-id="${v.id}">Edit</button></div></div>`; }).join('')
    : `<div class="empty">No favorites yet. Put a combination on your board, then save it here to add it again in one tap.<br><button class="btn" data-a="favnew" ${S.day.length ? '' : 'disabled'}>Save from today’s board</button></div>`}</section>`;
}

// ---------- settings ----------
function settings() {
  const standalone = navigator.standalone || matchMedia('(display-mode: standalone)').matches;
  return head('Settings') + `<section class="set"><h2>Daily targets</h2><p>Sodium is a limit. Changes save as you type.</p><div class="two">${Object.keys(FC.DEFAULT_GOALS).map(k => `<label class="f"><span>${LABEL[k] || 'Water'}${k === 'na' ? ' limit' : ''} (${UNIT[k]})</span><input inputmode="decimal" id="goal-${k}" data-i="goal" data-k="${k}" value="${S.goals[k]}" autocomplete="off"></label>`).join('')}</div></section>
  <section class="set"><h2>Backup</h2><p>Your data exists only on this device. A backup file is the one thing that survives a lost phone or a deleted app. It includes your board, library, recipes, photographs, favorites and targets.</p>
  <dl class="facts"><div><dt>Last backup</dt><dd>${S.prefs.lastBackup ? when(S.prefs.lastBackup) : 'Never'}</dd></div></dl>
  <div class="pair"><button class="btn go" data-a="export">Export backup</button><button class="btn" data-a="importpick">Import file</button></div><div class="pair"><button class="btn" data-a="copy">Copy as text</button><button class="btn" data-a="paste">Paste text</button></div>${before ? '<div class="pair"><button class="btn warn" data-a="unimport">Undo last import</button></div>' : ''}</section>
  <section class="set"><h2>Storage on this device</h2><dl class="facts"><div><dt>Saving</dt><dd>${fail ? 'Failing. See the message above.' : 'Working'}</dd></div><div><dt>Protected from cleanup</dt><dd>${persisted === null ? 'Unknown' : persisted ? 'Yes' : 'Not granted'}</dd></div><div><dt>Opened as an app</dt><dd>${standalone ? 'Yes' : 'No, in a browser'}</dd></div><div><dt>Version</dt><dd>${APP_VERSION}</dd></div></dl>
  <p>Deleting the app from your Home Screen, or clearing website data in iPhone Settings, erases everything here. The Home Screen app and Safari keep separate data, so use only the Home Screen app.</p></section>`;
}

const VIEWS = { today, foods, favs, settings };
const TABS = [['today', 'Today', 'star'], ['foods', 'Foods', 'bowl'], ['favs', 'Favorites', 'jar'], ['settings', 'Settings', 'shaker']];
function render() {
  const y = scrollY; $('#view').innerHTML = VIEWS[tab]();
  $('#tabs').innerHTML = TABS.map(([k, n, i]) => `<button data-a="tab" data-t="${k}" ${tab === k ? 'aria-current="page"' : ''}>${ic(i)}${n}</button>`).join('');
  scrollTo(0, y); drawSheet();
}

// ---------- sheets ----------
const top = () => sheets[sheets.length - 1];
function push(s) { const t = top(); if (t) keepScroll(); s.opener = document.activeElement; sheets.push(s); drawSheet(true); }
function pop() { sheets.pop(); render(); if (!sheets.length) $('#view').focus({ preventScroll: true }); }
const keepScroll = () => { const b = $('.pbody'); if (b && top() && b.dataset.k === top().k) top().y = b.scrollTop; };
let sk = 0;
function drawSheet(fresh) {
  const s = top(), box = $('#sheets'); document.body.style.overflow = s ? 'hidden' : '';
  if (!s) { box.innerHTML = ''; return; }
  s.k = s.k || 's' + (++sk); keepScroll();
  const r = s.view();
  box.innerHTML = `<div class="ov" data-ov><div class="panel" role="dialog" aria-modal="true" aria-label="${esc(r.title)}"><div class="ptop"><h2 tabindex="-1">${esc(r.title)}</h2>${r.right || ''}<button class="x" data-a="close" aria-label="Close">×</button></div><div class="pbody" data-k="${s.k}">${r.body}</div>${r.foot ? `<div class="pfoot">${r.foot}</div>` : ''}</div></div>`;
  $('.pbody').scrollTop = s.y || 0; if (fresh) $('.ptop h2').focus({ preventScroll: true });
}
function ask(title, text, yes, cls = 'go', no = 'Cancel') {
  return new Promise(ok => push({ type: 'ask', done: v => { pop(); ok(v); }, view: () => ({ title, body: `<p>${text}</p>`, foot: `<button class="btn" data-a="no">${no}</button><button class="btn ${cls}" data-a="yes">${yes}</button>` }) }));
}

// portion sheet: used to add, to edit an entry and to edit a favorite's item
const liveBox = n => `<div class="live" id="live"><div class="big"><b>${int(n.cal)}</b>kcal</div>${['p', 'c', 'f', 'fb', 'fm', 'na'].map(k => `<div>${LABEL[k]}<b>${show(k, n[k])}${UNIT[k] === 'g' ? ' g' : k === 'na' ? ' mg' : ''}</b></div>`).join('')}</div>`;
const unitSel = (f, u, attrs) => { const l = unitsFor(f); if (!l.includes(u)) l.unshift(u); return `<select ${attrs}>${l.map(x => `<option ${x === u ? 'selected' : ''}>${esc(x)}</option>`).join('')}</select>`; };
function openPortion(f, o) {
  const p = { food: f.id, q: o.q, u: o.u, eaten: !!o.eaten, adds: [] };
  const mine = o.adds, offered = f.addOn ? f.adds : [];
  p.adds = offered.map(a => { const m = mine && mine.find(x => x.food === a.food); return m ? { ...m, on: true } : { food: a.food, q: a.q, u: a.u, on: mine ? false : !!a.on }; });
  for (const m of mine || []) if (!p.adds.some(a => a.food === m.food)) p.adds.push({ ...m, on: true });
  p.adds = p.adds.filter(a => get(a.food));
  const on = () => p.adds.filter(a => a.on).map(({ food, q, u }) => ({ food, q, u }));
  const calc = () => portion(get(p.food), p.q, p.u, on(), get);
  push({ type: 'portion', p, calc, take: () => ({ food: p.food, q: p.q, u: p.u, adds: on() }), o, view: () => {
    const f = get(p.food), quick = [.25, .5, 1, 1.5, 2, 3];
    return { title: f.name, right: `<button data-a="editfood" data-id="${f.id}">Edit</button>`,
      body: `<div class="intro">${tile(f)}<p>${f.kind === 'recipe' ? f.ings.length > 6 ? `${f.ings.length} ingredients. ` : esc(f.ings.map(i => (get(i.food) || {}).name).filter(Boolean).map(n => n.split(',')[0]).join(', ')) + '. ' : ''}${f.serv.u === 'serving' && f.serv.q === 1 ? '' : `Standard serving: ${qText(f.serv.q, f.serv.u)}. `}${f.note ? esc(f.note) : ''}</p></div>${liveBox(calc())}
      <div class="qty"><button data-a="pq" data-d="-1" aria-label="Less">−</button><input id="pq" data-i="pq" value="${fmtQ(p.q)}" aria-label="Quantity" autocomplete="off"><button data-a="pq" data-d="1" aria-label="More">+</button>${unitSel(f, p.u, 'data-i="pu" aria-label="Unit"')}</div>
      <div class="quick">${quick.map(q => `<button data-a="pset" data-q="${q}" aria-pressed="${Math.abs(p.q - q) < .001}">${fmtQ(q)}</button>`).join('')}</div>
      ${p.adds.length ? `<h3 class="sub2">Additions</h3><div class="adds">${p.adds.map((a, i) => { const x = get(a.food); return `<div class="add1 ${a.on ? 'on' : ''}"><button class="tog" data-a="atog" data-n="${i}" role="checkbox" aria-checked="${a.on}"><span class="pic">${tile(x)}${a.on ? `<span class="mark"><svg viewBox="0 0 48 48">${CHECK}</svg></span>` : ''}</span><span><b>${esc(x.name)}</b><small>${a.on ? '' : qText(a.q, a.u) + ', '}${int(portion(x, a.q, a.u, null, get).cal)} kcal</small></span></button>${a.on ? `<div class="st"><button data-a="aq" data-n="${i}" data-d="-1" aria-label="Less ${esc(x.name)}">−</button><input data-i="aq" data-n="${i}" value="${fmtQ(a.q)}" aria-label="${esc(x.name)} quantity" autocomplete="off"><button data-a="aq" data-n="${i}" data-d="1" aria-label="More ${esc(x.name)}">+</button></div>${unitSel(x, a.u, `data-i="au" data-n="${i}" aria-label="${esc(x.name)} unit"`)}` : ''}</div>`; }).join('')}</div>` : ''}`,
      foot: o.mode === 'new' ? `<button class="btn dk" data-a="padd">Plan it</button><button class="btn ok" data-a="padd" data-e="1">Ate it</button>` : `<button class="btn warn" data-a="premove">Remove</button><button class="btn go" data-a="psave">Save changes</button>` };
  } });
}
const bump = (q, u, d) => { const s = step(u); let v = d > 0 ? Math.floor(q / s + 1e-6) * s + s : Math.ceil(q / s - 1e-6) * s - s; if (v < s / 2) v = q > s ? s : q; return +v.toFixed(4); };
const liveUpdate = () => { const l = $('#live'); if (l) l.outerHTML = liveBox(top().calc()); };

// food and recipe editor
const blank = kind => ({ id: uid(), name: '', kind, serv: { q: 1, u: kind === 'recipe' ? 'serving' : 'cup' }, grams: 0, n: FC.zero(), ings: [], yield: 1, ingOnly: false, addOn: false, adds: [], glyph: kind === 'recipe' ? 'bowl' : 'star', color: kind === 'recipe' ? 'saffron' : 'cobalt', photo: null, note: '', gone: false });
const saveDraft = () => { const e = sheets.find(s => s.type === 'edit'); try { e ? localStorage.setItem(DRAFT, JSON.stringify({ d: e.d, isNew: e.isNew })) : localStorage.removeItem(DRAFT); } catch (_) {} };
const field = (label, k, v, extra = '', hint = '') => `<label class="f"><span>${label}</span><input data-i="d" data-k="${k}" value="${esc(v)}" autocomplete="off" ${extra}>${hint ? `<small>${hint}</small>` : ''}</label>`;
const nv = v => v ? String(+(+v).toFixed(3)) : v === 0 ? '0' : '';
function openEditor(food, isNew) {
  const s = { type: 'edit', d: clone(food), isNew, dirty: false, err: '' }, d = s.d;
  s.calc = () => perServing({ ...d, id: '~draft' }, get);
  const lines = (key) => d[key].map((r, i) => { const f = get(r.food); if (!f) return ''; return `<div class="line"><div class="t">${tile(f)}<span>${esc(f.name)}<small data-lk="${key}${i}">${int(portion(f, r.q, r.u, null, get).cal)} kcal</small></span><button data-a="ldel" data-l="${key}" data-n="${i}" aria-label="Remove ${esc(f.name)}">×</button></div><div class="u ${key === 'adds' ? 'three' : ''}"><input data-i="lq" data-l="${key}" data-n="${i}" value="${fmtQ(r.q)}" aria-label="${esc(f.name)} quantity" autocomplete="off">${unitSel(f, r.u, `data-i="lu" data-l="${key}" data-n="${i}" aria-label="${esc(f.name)} unit"`)}${key === 'adds' ? `<button data-a="lon" data-n="${i}" aria-pressed="${!!r.on}">${r.on ? 'Starts on' : 'Starts off'}</button>` : ''}</div></div>`; }).join('');
  s.view = () => ({ title: isNew ? (d.kind === 'recipe' ? 'New recipe' : 'New food') : 'Edit ' + (d.kind === 'recipe' ? 'recipe' : 'food'),
    body: `${s.err ? `<p class="err" role="alert">${esc(s.err)}</p>` : ''}${field('Name', 'name', d.name, 'maxlength="80"')}
    ${d.kind === 'recipe' ? `<h3 class="sub2" style="margin-top:4px">Ingredients</h3>${lines('ings')}<button class="btn" style="width:100%;margin:10px 0 14px" data-a="addref" data-l="ings">+ Add ingredient</button>
      ${field('The whole batch makes', 'yield', fmtQ(d.yield), 'inputmode="text"', 'Number of servings')}<div class="two">${field('One serving is', 'serv.q', fmtQ(d.serv.q))}${field('Unit', 'serv.u', d.serv.u, 'list="units" autocapitalize="off"')}</div><h3 class="sub2" style="margin-top:0">Per serving</h3>${liveBox(s.calc())}<div style="height:14px"></div>`
      : `<div class="two">${field('Standard serving', 'serv.q', fmtQ(d.serv.q))}${field('Unit', 'serv.u', d.serv.u, 'list="units" autocapitalize="off"')}</div>${field('Weight of one serving, in grams (optional)', 'grams', d.grams ? nv(d.grams) : '', 'inputmode="decimal"', 'Lets you enter this food by weight as well.')}
      <h3 class="sub2" style="margin-top:4px">Nutrition per serving</h3><div class="two">${FC.NUT.map(k => field(`${LABEL[k]} (${UNIT[k]})`, 'n.' + k, isNew && !d.n[k] ? '' : nv(d.n[k]), 'inputmode="decimal"')).join('')}</div>`}
    <datalist id="units">${['serving', 'cup', 'tbsp', 'tsp', 'fl oz', 'ml', 'g', 'oz', 'slice', 'medium', 'large', 'pack'].map(u => `<option>${u}</option>`).join('')}</datalist>
    <button class="sw2" role="switch" aria-checked="${d.ingOnly}" data-a="dtog" data-k="ingOnly"><span><b>Ingredient only</b><small>Keep it off the main food screen, but available in recipes, additions and search.</small></span><i></i></button>
    <button class="sw2" role="switch" aria-checked="${d.addOn}" data-a="dtog" data-k="addOn"><span><b>Enable Additions</b><small>Offer optional extras when I pick this.</small></span><i></i></button>
    ${d.addOn ? `${lines('adds')}<button class="btn" style="width:100%;margin:10px 0" data-a="addref" data-l="adds">+ Add an addition</button>` : ''}
    <h3 class="sub2">Tile</h3><div class="intro">${tile(d)}<div class="pair"><button class="btn" data-a="photo">${d.photo ? 'Change photo' : 'Use a photo'}</button>${d.photo ? '<button class="btn" data-a="nophoto">Use drawing</button>' : ''}</div></div>
    ${d.photo ? '' : `<div class="swrow">${ART.COLORS.map(c => `<button data-a="color" data-c="${c}" aria-label="${c}" aria-pressed="${d.color === c}" style="background:${ART.C[c]}"></button>`).join('')}</div><div class="pickg">${ART.NAMES.map(g => `<button data-a="glyph" data-g="${g}" aria-label="${g}" aria-pressed="${d.glyph === g}">${ART.tile({ glyph: g, color: d.color })}</button>`).join('')}</div>`}
    <label class="f"><span>Note (optional)</span><textarea data-i="d" data-k="note" maxlength="300">${esc(d.note)}</textarea></label>
    ${isNew ? '' : `<div class="links"><button class="link" data-a="dup">Duplicate</button><button class="link" style="color:var(--spice)" data-a="delfood">Delete</button></div>`}`,
    foot: `<button class="btn go" data-a="dsave">Save ${d.kind === 'recipe' ? 'recipe' : 'food'}</button>` });
  push(s);
}
function openChooser(title, ok, done) {
  const s = { type: 'choose', q: '', done }; const l = () => live().filter(f => ok(f) && match(f, s.q)).sort((a, b) => a.name.localeCompare(b.name));
  s.list = () => l().map(f => `<button class="res" data-a="chosen" data-id="${f.id}">${tile(f)}<span>${esc(f.name)}<small>${qText(f.serv.q, f.serv.u)}</small></span><span>${int(perServing(f, get).cal)}</span></button>`).join('') || '<p class="empty">No matches. Close this and add the food to your library first.</p>';
  s.view = () => ({ title, body: `<input class="search" data-i="cq" type="search" placeholder="Search your library" aria-label="Search your library" value="${esc(s.q)}" autocomplete="off"><div id="clist" style="min-height:50vh">${s.list()}</div>` });
  push(s);
}
function openWater() {
  push({ type: 'water', view: () => ({ title: 'Water entries', body: `<p style="margin-bottom:8px"><b id="wsum">${int(waterSum())} mL</b> of ${int(S.goals.water)} mL</p>${S.water.map((w, i) => `<div class="line"><div class="u three" style="grid-template-columns:1fr auto auto;align-items:center"><input inputmode="numeric" data-i="wml" data-id="${w.id}" value="${w.ml}" aria-label="Entry ${i + 1} in mL"><span>mL</span><button data-a="wdel" data-id="${w.id}" aria-label="Delete entry ${i + 1}">Delete</button></div></div>`).join('') || '<p class="empty">No water logged yet.</p>'}
    <h3 class="sub2">Add another amount</h3><div class="line" style="border:0"><div class="u"><input id="wnew" inputmode="numeric" placeholder="mL" aria-label="Amount in mL"><button class="btn dk" data-a="wadd">Add</button></div></div>` }) });
}
function openFavNew() {
  const s = { type: 'favnew', name: '', on: new Set(S.day.map(e => e.id)) };
  s.view = () => ({ title: 'Save as favorite', body: `${s.err ? `<p class="err" role="alert">${s.err}</p>` : ''}<label class="f"><span>Name</span><input id="favname" data-i="favname" value="${esc(s.name)}" maxlength="80" placeholder="Workday breakfast" autocomplete="off"></label>${S.day.map(e => { const f = get(e.food); return f ? `<button class="sw2" role="switch" aria-checked="${s.on.has(e.id)}" data-a="favtog" data-id="${e.id}"><span><b>${esc(f.name)}</b><small>${qText(e.q, e.u)}${e.adds.length ? `, ${e.adds.length} addition${e.adds.length > 1 ? 's' : ''}` : ''}</small></span><i></i></button>` : ''; }).join('')}`, foot: `<button class="btn go" data-a="favsave">Save favorite</button>` });
  push(s);
}
function openFavEdit(id) {
  push({ type: 'favedit', id, view: () => { const v = S.favs.find(x => x.id === id); return { title: 'Edit favorite', body: `<label class="f"><span>Name</span><input data-i="favren" value="${esc(v.name)}" maxlength="80" autocomplete="off"></label>${v.items.map((i, n) => { const f = get(i.food); return f ? `<button class="res" data-a="favitem" data-n="${n}">${tile(f)}<span>${esc(f.name)}<small>${qText(i.q, i.u)}${i.adds.length ? ' with ' + i.adds.map(a => esc((get(a.food) || {}).name)).join(', ') : ''}</small></span><span>${int(portion(f, i.q, i.u, i.adds, get).cal)}</span></button>` : ''; }).join('')}`, foot: `<button class="btn warn" data-a="favdel">Delete favorite</button><button class="btn dk" data-a="close">Done</button>` }; } });
}

// ---------- backups ----------
const backupText = () => { const photos = {}; for (const f of S.foods) if (f.photo && PH[f.photo]) photos[f.photo] = Store.toUrl(PH[f.photo]); return JSON.stringify({ app: 'food-capsule', exportedAt: new Date().toISOString(), ...S, photos }); };
const markBackup = () => { change(() => { S.prefs.lastBackup = Date.now(); }); };
async function exportBackup() {
  const d = new Date(), name = `food-capsule-backup-${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}.json`, text = backupText();
  if (PREVIEW) return copyBackup(text);
  const file = new File([text], name, { type: 'application/json' });
  if (matchMedia('(pointer:coarse)').matches && navigator.canShare && navigator.canShare({ files: [file] })) {
    try { await navigator.share({ files: [file] }); markBackup(); toast('Backup exported'); return; } catch (e) { if (e.name === 'AbortError') return toast('Backup canceled. Nothing was exported.'); }
  }
  const a = document.createElement('a'); a.href = URL.createObjectURL(file); a.download = name; document.body.append(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(a.href), 60000); markBackup(); toast('Backup file created');
}
async function copyBackup(text = backupText()) {
  try { await navigator.clipboard.writeText(text); markBackup(); toast('Backup copied. Paste it somewhere safe.'); }
  catch (e) { push({ type: 'x', view: () => ({ title: 'Backup text', body: `<p style="margin-bottom:8px">Copying was blocked. Select all of this and copy it.</p><label class="f"><textarea readonly style="min-height:40vh">${esc(text)}</textarea></label>` }) }); }
}
async function importText(text) {
  let r; try { if (text.length > 80e6) throw new Error('This file is too large to be a Food Capsule backup.'); let j; try { j = JSON.parse(text); } catch (e) { throw new Error('This file is not readable. It may be cut short, or it isn’t a backup.'); } r = FC.read(j); }
  catch (e) { await ask('Can’t import this', esc(e.message) + ' Nothing was changed.', 'OK', 'dk', 'Close'); return false; }
  const n = r.state, empty = !n.foods.length, ph = Object.keys(r.photos).length;
  const g = `${int(n.goals.cal)} kcal, ${int(n.goals.p)} g protein, ${int(n.goals.fb)} g fiber, ${int(n.goals.na)} mg sodium, ${int(n.goals.water)} mL water`;
  const txt = empty ? `This backup has <b>no foods, recipes or favorites</b> in it. It does have daily targets: ${g}.<br><br>Importing will update your targets and leave your library, favorites and board as they are.`
    : `This backup contains <b>${n.foods.filter(f => f.kind === 'food').length} foods, ${n.foods.filter(f => f.kind === 'recipe').length} recipes, ${n.favs.length} favorites, ${n.day.length} board entries and ${ph} photographs</b>.${r.skipped ? `<br><br>${r.skipped} item${r.skipped > 1 ? 's' : ''} in the file could not be read and will be left out.` : ''}<br><br>Importing replaces everything in the app now. You can undo it in Settings.`;
  if (!await ask('Import this backup?', txt, empty ? 'Import targets' : 'Replace my data', 'go')) return false;
  const old = clone(S), next = empty ? { ...clone(S), goals: n.goals } : n; next.rev = Math.max(S.rev, n.rev, Store.peekRev()) + 1; next.prefs = { ...S.prefs, ...next.prefs, welcomed: true };
  try { await Store.replace(next, r.photos, old); } catch (e) { await ask('Import failed', `The phone would not store it (${esc(e.message)}). Your existing data is unchanged.`, 'OK', 'dk', 'Close'); return false; }
  S = next; before = old; await loadPhotos(); saved = true; sheets = []; render(); toast(empty ? 'Targets imported' : 'Backup imported'); return true;
}
async function loadPhotos() { try { PH = await Store.photos(); for (const u of Object.values(URLS)) URL.revokeObjectURL(u); URLS = {}; } catch (e) { fail = { ls: true, msg: 'Photographs could not be read: ' + e.message }; bar(); } }
async function takePhoto(file) {
  const u = URL.createObjectURL(file);
  try { const im = new Image(); await new Promise((ok, no) => { im.onload = ok; im.onerror = () => no(new Error('That picture could not be opened.')); im.src = u; });
    const z = Math.min(im.naturalWidth, im.naturalHeight), px = Math.min(480, z), c = document.createElement('canvas'); c.width = c.height = px;
    c.getContext('2d').drawImage(im, (im.naturalWidth - z) / 2, (im.naturalHeight - z) / 2, z, z, 0, 0, px, px);
    const data = c.toDataURL('image/jpeg', .82), id = 'p' + uid(); await Store.putPhoto(id, data); await loadPhotos(); photoDone && photoDone(id);
  } catch (e) { await ask('Photo not saved', esc(e.message), 'OK', 'dk', 'Close'); } finally { URL.revokeObjectURL(u); }
}

// ---------- actions ----------
const used = id => { const inR = S.foods.filter(f => !f.gone && f.id !== id && ((f.ings || []).some(i => i.food === id) || f.adds.some(a => a.food === id))).map(f => f.name); return { inR, day: S.day.some(e => e.food === id || e.adds.some(a => a.food === id)), fav: S.favs.some(v => v.items.some(e => e.food === id || e.adds.some(a => a.food === id))) }; };
const prune = () => { for (let again = true; again;) { again = false; for (const f of S.foods.filter(f => f.gone)) { const r = S.foods.some(x => x.id !== f.id && ((x.ings || []).some(i => i.food === f.id) || x.adds.some(a => a.food === f.id))), u = used(f.id); if (!r && !u.day && !u.fav) { S.foods = S.foods.filter(x => x !== f); again = true; } } } };
const addEntry = o => { if (!S.day.length) S.dayStart = Date.now(); S.day.push({ id: uid(), food: o.food, q: o.q, u: o.u, adds: clone(o.adds || []), eaten: !!o.eaten }); };
const go = t => { tab = t; scrollTo(0, 0); render(); };
async function closeTop() {
  const s = top(); if (!s) return; if (s.type === 'ask') return s.done(false);
  if (s.type === 'edit' && s.dirty && !await ask('Discard your edits?', 'Changes to this food have not been saved.', 'Discard', 'warn', 'Keep editing')) return;
  pop(); saveDraft();
}
const A = {
  tab: d => go(d.t), close: closeTop, yes: () => top().done(true), no: () => top().done(false),
  retry: () => change(() => {}), export: exportBackup, copy: () => copyBackup(), later: () => { updateReg = null; bar(); },
  update: () => { askedUpdate = true; updateReg.waiting ? updateReg.waiting.postMessage('update') : location.reload(); },
  undo: () => { if (!undoState) return; const u = undoState; change(() => { const r = S.rev; S = u; S.rev = r; }); toast('Undone'); },
  welcomed: () => change(() => { S.prefs.welcomed = true; }),
  eat: d => change(() => { const e = S.day.find(x => x.id === d.id); e.eaten = !e.eaten; }),
  entry: d => { const e = S.day.find(x => x.id === d.id); openPortion(get(e.food), { mode: 'edit', id: e.id, ...clone(e) }); },
  water: d => change(() => { let ml = +d.ml; if (ml > 0) { if (!S.day.length && !S.water.length) S.dayStart = Date.now(); S.water.push({ id: uid(), ml }); } else { ml = -ml; while (ml > 0 && S.water.length) { const w = S.water[S.water.length - 1], t = Math.min(ml, w.ml); w.ml -= t; ml -= t; if (w.ml <= 0) S.water.pop(); } } }),
  waterlog: openWater, wdel: d => change(() => { S.water = S.water.filter(w => w.id !== d.id); }),
  wadd: () => { const v = Math.round(parseQ($('#wnew').value)); if (v > 0 && v <= 5000) change(() => { S.water.push({ id: uid(), ml: v }); }); else toast('Enter an amount from 1 to 5,000 mL'); },
  clear: async () => { if (!await ask('Clear &amp; Restart?', 'This clears your meal board and water. Your foods, recipes, photographs, favorites, targets and preferences stay.', 'Clear board', 'warn')) return; const u = clone(S); change(() => { S.day = []; S.water = []; S.dayStart = null; prune(); }); scrollTo(0, 0); toast('Board and water cleared', u); },
  filter: d => { filter = d.f; change(() => { S.prefs.filter = filter; }); },
  pick: d => { const f = get(d.id); openPortion(f, { mode: 'new', q: f.serv.q, u: f.serv.u, adds: null }); },
  pq: d => { const p = top().p; p.q = bump(p.q, p.u, +d.d); drawSheet(); }, pset: d => { const p = top().p, f = get(p.food); p.q = +d.q; drawSheet(); },
  atog: d => { const a = top().p.adds[d.n]; a.on = !a.on; drawSheet(); }, aq: d => { const a = top().p.adds[d.n]; a.q = bump(a.q, a.u, +d.d); drawSheet(); },
  padd: d => { const s = top(); if (bad(s)) return; const n = get(s.p.food).name; pop(); change(() => addEntry({ ...s.take(), eaten: !!d.e })); toast(`${n} ${d.e ? 'marked eaten' : 'planned'}`); },
  psave: () => { const s = top(); if (bad(s)) return; pop(); change(() => { const t = s.o.fav ? S.favs.find(v => v.id === s.o.fav).items : S.day, i = t.findIndex(x => x.id === s.o.id); if (i >= 0) t[i] = { ...t[i], ...s.take() }; }); toast('Changes saved'); },
  premove: () => { const s = top(), u = clone(S); pop(); if (s.o.fav) { const v = S.favs.find(v => v.id === s.o.fav); if (v.items.length < 2) return toast('A favorite needs at least one food'); change(() => { v.items = v.items.filter(x => x.id !== s.o.id); }); } else change(() => { S.day = S.day.filter(x => x.id !== s.o.id); prune(); }); toast('Removed', u); },
  newfood: d => { const b = blank('food'); if (d.name) b.name = query; openEditor(b, true); }, newrecipe: () => openEditor(blank('recipe'), true),
  editfood: d => openEditor(get(d.id), false),
  dtog: d => { const s = top(); s.d[d.k] = !s.d[d.k]; touch(s); drawSheet(); }, color: d => { const s = top(); s.d.color = d.c; touch(s); drawSheet(); }, glyph: d => { const s = top(); s.d.glyph = d.g; touch(s); drawSheet(); },
  ldel: d => { const s = top(); s.d[d.l].splice(+d.n, 1); touch(s); drawSheet(); }, lon: d => { const s = top(), a = s.d.adds[d.n]; a.on = !a.on; touch(s); drawSheet(); },
  addref: d => { const e = top(); openChooser(d.l === 'ings' ? 'Add ingredient' : 'Add an addition', f => !e.d[d.l].some(x => x.food === f.id) && f.id !== e.d.id && (d.l === 'adds' || !FC.loops(e.d.id, f.id, get)), f => { e.d[d.l].push({ food: f.id, q: f.serv.q, u: f.serv.u, ...(d.l === 'adds' ? { on: false } : {}) }); touch(e); }); },
  chosen: d => { const s = top(); pop(); s.done(get(d.id)); drawSheet(); },
  photo: () => { const s = top(); photoDone = id => { s.d.photo = id; touch(s); drawSheet(); }; $('#pickPhoto').click(); }, nophoto: () => { const s = top(); s.d.photo = null; touch(s); drawSheet(); },
  dsave: () => {
    const s = top(), d = s.d; s.err = ''; const no = m => { s.err = m; s.y = 0; $('.pbody').scrollTop = 0; drawSheet(); };
    d.name = d.name.trim(); d.serv.u = FC.unit(d.serv.u);
    if (!d.name) return no('Give it a name.'); if (!(d.serv.q > 0)) return no('The serving amount must be more than zero. Fractions like 1/2 work.');
    if (d.kind === 'recipe' && !d.ings.length) return no('Add at least one ingredient.'); if (d.kind === 'recipe' && !(d.yield > 0)) return no('Say how many servings the batch makes.');
    if (FC.NUT.some(k => !isFinite(d.n[k]) || d.n[k] < 0) || !isFinite(d.grams)) return no('Nutrition values must be numbers.');
    if ([...d.ings, ...(d.addOn ? d.adds : [])].some(r => !(r.q > 0))) return no('Every ingredient and addition needs an amount above zero.');
    const old = get(d.id), refs = () => [...S.day.flatMap(e => [e, ...e.adds]), ...S.favs.flatMap(v => v.items.flatMap(e => [e, ...e.adds])), ...S.foods.flatMap(f => [...(f.ings || []), ...f.adds])].filter(r => r.food === d.id);
    pop(); saveDraftClear();
    change(() => {
      // if the serving unit changed so that saved amounts no longer convert, keep them as the same number of servings
      if (old) for (const r of refs()) if (FC.servings(d, r.q, r.u) === null) { r.q = +(FC.servings(old, r.q, r.u) || 0).toFixed(4); r.u = 'serving'; }
      if (old) S.foods[S.foods.indexOf(old)] = d; else S.foods.push(d);
    });
    toast(`${d.name} saved`);
  },
  dup: () => { const s = top(); pop(); const c = clone(s.d); c.id = uid(); c.name = (c.name + ' copy').slice(0, 80); sheets = []; saveDraftClear(); change(() => S.foods.push(c)); openEditor(c, false); toast('Duplicated. You are editing the copy.'); },
  delfood: async () => { const s = top(), f = get(s.d.id), u = used(f.id), w = []; if (u.day) w.push('your board'); if (u.fav) w.push('a favorite'); if (u.inR.length) w.push(u.inR.join(', '));
    if (!await ask(`Delete ${esc(f.name)}?`, w.length ? `It is used in ${esc(w.join(' and '))}. Those keep their numbers; it only leaves your library.` : 'It will leave your library.', 'Delete', 'warn')) return;
    const old = clone(S); sheets = []; saveDraftClear(); change(() => { get(f.id).gone = true; prune(); }); toast(`${f.name} deleted`, old); },
  favnew: openFavNew, favtog: d => { const s = top(); s.on.has(d.id) ? s.on.delete(d.id) : s.on.add(d.id); drawSheet(); },
  favsave: () => { const s = top(), items = S.day.filter(e => s.on.has(e.id)); if (!s.name.trim() || !items.length) { s.err = !items.length ? 'Pick at least one food.' : 'Give it a name.'; return drawSheet(); } pop(); change(() => S.favs.push({ id: uid(), name: s.name.trim(), items: items.map(e => ({ id: uid(), food: e.food, q: e.q, u: e.u, adds: clone(e.adds) })) })); toast('Favorite saved'); },
  favadd: d => { const v = S.favs.find(x => x.id === d.id), u = clone(S); change(() => v.items.forEach(i => addEntry(i))); toast(`${v.name} added to your board`, u); },
  favedit: d => openFavEdit(d.id), favitem: d => { const v = S.favs.find(x => x.id === top().id), i = v.items[d.n]; openPortion(get(i.food), { mode: 'edit', fav: v.id, ...clone(i), id: i.id }); },
  favdel: () => { const id = top().id, u = clone(S); pop(); change(() => { S.favs = S.favs.filter(v => v.id !== id); prune(); }); toast('Favorite deleted', u); },
  importpick: () => $('#pickBackup').click(),
  paste: () => push({ type: 'paste', view: () => ({ title: 'Paste backup text', body: `<label class="f"><span>Backup text</span><textarea id="ptext" style="min-height:36vh" autocomplete="off"></textarea></label>`, foot: '<button class="btn go" data-a="pasted">Check it</button>' }) }),
  pasted: () => { const t = $('#ptext').value.trim(); if (t) importText(t); },
  unimport: async () => { const b = await Store.before(); if (!b) return; if (!await ask('Undo the last import?', 'This puts back everything as it was just before you imported. Changes made since then are lost.', 'Put it back', 'warn')) return;
    b.rev = Math.max(S.rev, Store.peekRev()) + 1; try { await Store.replace(b, {}, null); await Store.dropBefore(); } catch (e) { return toast('That failed. Nothing was changed.'); } S = FC.read(b).state; before = null; await loadPhotos(); render(); toast('Import undone'); }
};
const bad = s => { if (!(s.p.q > 0) || s.p.adds.some(a => a.on && !(a.q > 0))) { toast('Amounts must be more than zero'); return true; } };
const touch = s => { s.dirty = true; saveDraft(); };
const saveDraftClear = () => { try { localStorage.removeItem(DRAFT); } catch (_) {} };
const conv = (r, f, u) => { const n = FC.servings(f, r.q, r.u), one = FC.servings(f, 1, u); r.u = u; if (n !== null && one) r.q = +(n / one).toFixed(u === 'g' || u === 'ml' ? 0 : 3) || r.q; };
const I = {
  search: el => { query = el.value; $('#grid').innerHTML = foodList(); },
  cq: el => { top().q = el.value; $('#clist').innerHTML = top().list(); },
  pq: el => { top().p.q = parseQ(el.value); liveUpdate(); }, pu: el => { const p = top().p; conv(p, get(p.food), el.value); drawSheet(); },
  aq: el => { top().p.adds[el.dataset.n].q = parseQ(el.value); liveUpdate(); }, au: el => { const a = top().p.adds[el.dataset.n]; conv(a, get(a.food), el.value); drawSheet(); },
  d: el => { const s = top(), [a, b] = el.dataset.k.split('.'), v = el.value, textual = ['name', 'note', 'serv.u'].includes(el.dataset.k); const x = textual ? v : v.trim() === '' && a !== 'serv' && a !== 'yield' ? 0 : parseQ(v); if (b) s.d[a][b] = x; else s.d[a] = x; touch(s); liveUpdate(); },
  lq: el => { const s = top(), r = s.d[el.dataset.l][el.dataset.n]; r.q = parseQ(el.value); touch(s); liveUpdate(); const m = $(`[data-lk="${el.dataset.l}${el.dataset.n}"]`); if (m) m.textContent = int(portion(get(r.food), r.q, r.u, null, get).cal) + ' kcal'; },
  lu: el => { const s = top(), r = s.d[el.dataset.l][el.dataset.n]; conv(r, get(r.food), el.value); touch(s); drawSheet(); },
  goal: el => { const v = parseQ(el.value), ok = isFinite(v) && v > 0; el.closest('.f').classList.toggle('bad', !ok); if (ok) change(() => { S.goals[el.dataset.k] = v; }, { quiet: true }); },
  wml: el => { const v = Math.round(parseQ(el.value)); if (v > 0) change(() => { S.water.find(w => w.id === el.dataset.id).ml = v; }, { quiet: true }); $('#wsum').textContent = int(waterSum()) + ' mL'; },
  favname: el => { top().name = el.value; }, favren: el => { const v = el.value.trim(); if (v) change(() => { S.favs.find(x => x.id === top().id).name = v; }, { quiet: true }); }
};
document.addEventListener('click', e => { const b = e.target.closest('[data-a]'); if (b) { if (b.disabled) return; const r = A[b.dataset.a](b.dataset, b); if (r && r.catch) r.catch(crash); } else if (e.target.matches('[data-ov]')) closeTop(); });
document.addEventListener('input', e => { const h = e.target.dataset && e.target.dataset.i; if (h) I[h](e.target); });
document.addEventListener('focusin', e => { if (e.target.matches('.qty input,.st input,.line input')) setTimeout(() => { try { e.target.select(); } catch (_) {} }, 0); });
document.addEventListener('keydown', e => { if (e.key === 'Escape') closeTop(); if (e.key === 'Tab' && top()) { const f = [...document.querySelectorAll('.panel button:not(:disabled),.panel input,.panel select,.panel textarea')]; if (!f.length) return; const i = f.indexOf(document.activeElement); if (e.shiftKey && i <= 0) { e.preventDefault(); f[f.length - 1].focus(); } else if (!e.shiftKey && i === f.length - 1) { e.preventDefault(); f[0].focus(); } } });
$('#pickPhoto').addEventListener('change', e => { const f = e.target.files[0]; e.target.value = ''; if (f) takePhoto(f); });
$('#pickBackup').addEventListener('change', async e => { const f = e.target.files[0]; e.target.value = ''; if (f) importText(await f.text()); });
function crash(e) { console.error(e); fail = { ls: true, msg: e && e.message }; bar(); }
window.addEventListener('unhandledrejection', e => crash(e.reason));
// another window of the app saved something newer: pick it up instead of overwriting it
const refresh = async () => { if (!S || sheets.length || Store.peekRev() <= S.rev) return; const r = await Store.load(); if (r.state && r.state.rev > S.rev) { S = r.state; await loadPhotos(); render(); } };
window.addEventListener('storage', e => { if (e.key === Store.KEY) refresh(); });
document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible') { refresh(); if (swReg) swReg.update().catch(() => {}); } });

// ---------- start ----------
let swReg = null;
/* Foods added to the starter library after this phone was set up. Never overwrites, and never brings back something deleted. */
function newLibrary() {
  const have = S.prefs.seedVer || 1; if (have >= FC_SEED.ver) return [];
  const seed = FC.read(FC_SEED).state.foods, want = new Set(FC_SEED.foods.filter(f => (f.since || 1) > have && !get(f.id)).map(f => f.id));
  for (const id of [...want]) for (const r of seed.find(f => f.id === id).ings) if (!get(r.food)) want.add(r.food);
  return seed.filter(f => want.has(f.id));
}
async function boot() {
  let r;
  try { r = await Store.load(); }
  catch (e) { let raw = ''; try { raw = localStorage.getItem(Store.KEY) || ''; } catch (_) {}
    $('#view').innerHTML = `${head('Food Capsule')}<section><div class="note"><h3>Your data could not be opened</h3><p>Nothing has been erased or replaced. Close the app fully and open it again. If this keeps happening, copy the text below and keep it.</p><p><small>${esc(e && e.message)}</small></p><div class="pair"><button class="btn dk" onclick="location.reload()">Try again</button></div>${raw ? `<label class="f" style="margin-top:12px"><span>Raw saved data</span><textarea readonly>${esc(raw)}</textarea></label>` : ''}</div></section>`; return; }
  const first = !r.state; S = r.state || FC.read(FC_SEED).state; filter = S.prefs.filter || 'all';
  const fresh = newLibrary(), soup = get('soup'), fix = (S.prefs.seedVer || 1) < 3 && soup && soup.name === 'Spiced vegetable soup' && !soup.adds.length;
  if (fresh.length || fix) change(() => { S.foods.push(...fresh); if (fix) { const n = FC.read(FC_SEED).state.foods.find(f => f.id === 'soup'); Object.assign(soup, { name: n.name, note: n.note, addOn: true, adds: n.adds }); } S.prefs.seedVer = FC_SEED.ver; }, { quiet: true });
  await loadPhotos(); before = await Store.before();
  if (first) { S.rev = 1; await Store.save(S); }
  if (r.dbErr) Store.onfail(r.dbErr, true);
  try { if (navigator.storage && navigator.storage.persist) persisted = await navigator.storage.persisted() || await navigator.storage.persist(); } catch (_) {}
  render();
  try { const d = JSON.parse(localStorage.getItem(DRAFT)); if (d && d.d) { openEditor(FC.read({ foods: [...S.foods.filter(f => f.id !== d.d.id), d.d], goals: {} }).state.foods.find(f => f.id === d.d.id) || d.d, d.isNew); top().dirty = true; toast('Restored your unsaved edit'); } } catch (_) {}
  Store.tidy({ foods: [...S.foods, ...sheets.filter(s => s.d).map(s => s.d)] }).catch(() => {});
  if (!PREVIEW && 'serviceWorker' in navigator) {
    navigator.serviceWorker.addEventListener('controllerchange', () => { if (askedUpdate) location.reload(); });
    navigator.serviceWorker.register('sw.js', { updateViaCache: 'none' }).then(g => { swReg = g; const ready = () => { if (g.waiting && navigator.serviceWorker.controller) { updateReg = g; bar(); } }; ready(); g.addEventListener('updatefound', () => { const w = g.installing; w && w.addEventListener('statechange', () => { if (w.state === 'installed') ready(); }); }); }).catch(() => {});
  }
}
boot();
}
