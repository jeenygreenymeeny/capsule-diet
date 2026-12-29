/* Food Capsule core: units, nutrition maths, backup reading. No DOM in this file. */
(function (root) {
'use strict';
const SCHEMA = 4;
const NUT = ['cal', 'p', 'c', 'f', 'fb', 'fm', 'na'];      // same order as the schema 3 "goals" list
const DEFAULT_GOALS = { cal: 1600, p: 110, c: 180, f: 50, fb: 30, fm: 5, na: 2300, water: 3000 };

// ---------- units ----------
const VOL = { tsp: 4.92892, tbsp: 14.7868, 'fl oz': 29.5735, cup: 236.588, ml: 1, L: 1000 };
const WT = { g: 1, oz: 28.3495, lb: 453.592 };
const ALIAS = { teaspoon: 'tsp', teaspoons: 'tsp', tablespoon: 'tbsp', tablespoons: 'tbsp', cups: 'cup', c: 'cup', ounce: 'oz', ounces: 'oz',
  pound: 'lb', pounds: 'lb', lbs: 'lb', gram: 'g', grams: 'g', milliliter: 'ml', milliliters: 'ml', mL: 'ml', liter: 'L', liters: 'L', l: 'L',
  'fluid ounce': 'fl oz', 'fluid ounces': 'fl oz', floz: 'fl oz', servings: 'serving', slices: 'slice' };
const unit = u => { u = String(u == null ? '' : u).trim(); return ALIAS[u] || ALIAS[u.toLowerCase()] || u || 'serving'; };
const dim = u => u in VOL ? 'vol' : u in WT ? 'wt' : 'count';

/* How many standard servings is (q, u) of this food? null when the units can't be compared. */
function servings(food, q, u) {
  u = unit(u); const s = food.serv, su = unit(s.u);
  if (u === su) return q / s.q;
  if (u === 'serving') return q;
  const a = dim(u), b = dim(su);
  if (a === 'vol' && b === 'vol') return q * VOL[u] / (s.q * VOL[su]);
  if (a === 'wt' && b === 'wt') return q * WT[u] / (s.q * WT[su]);
  if (a === 'wt' && food.grams > 0) return q * WT[u] / food.grams;
  return null;
}
function unitsFor(food) {
  const su = unit(food.serv.u), d = dim(su), out = [su];
  if (d === 'vol') out.push(...Object.keys(VOL));
  if (d === 'wt' || food.grams > 0) out.push(...Object.keys(WT));
  out.push('serving');
  return [...new Set(out)];
}
const STEP = { tsp: .25, tbsp: .5, cup: .25, 'fl oz': 1, ml: 25, L: .25, g: 5, oz: .5, lb: .25 };
const step = u => STEP[unit(u)] || .5;

const FR = [[1/8,'⅛'],[1/4,'¼'],[1/3,'⅓'],[3/8,'⅜'],[1/2,'½'],[5/8,'⅝'],[2/3,'⅔'],[3/4,'¾'],[7/8,'⅞']];
function parseQ(t) {
  if (typeof t === 'number') return isFinite(t) && t >= 0 ? t : NaN;
  let s = String(t == null ? '' : t).trim().replace(',', '.');
  if (!s) return NaN;
  for (const [v, ch] of FR) s = s.replace(ch, ' ' + (v === 1/3 ? '1/3' : v === 2/3 ? '2/3' : v));
  let sum = 0;
  for (const part of s.trim().split(/\s+/)) {
    let m;
    if (/^(\d+\.?\d*|\.\d+)$/.test(part)) sum += +part;
    else if ((m = part.match(/^(\d+)\/(\d+)$/)) && +m[2]) sum += m[1] / m[2];
    else return NaN;
  }
  return sum;
}
function fmtQ(q) {
  if (!isFinite(q)) return '';
  const w = Math.floor(q + 1e-6), r = q - w;
  if (r < .004) return String(w);
  for (const [v, ch] of FR) if (Math.abs(r - v) < .006) return (w ? w : '') + ch;
  return String(+q.toFixed(2));
}

// ---------- nutrition ----------
const zero = () => ({ cal: 0, p: 0, c: 0, f: 0, fb: 0, fm: 0, na: 0 });
const plus = (a, b, k = 1) => { for (const n of NUT) a[n] += (b[n] || 0) * k; return a; };
function perServing(food, get, trail = []) {
  if (!food) return zero();
  if (food.kind !== 'recipe') return plus(zero(), food.n || {});
  if (trail.includes(food.id)) return zero();                    // a recipe can never contain itself
  const t = zero(), next = trail.concat(food.id);
  for (const i of food.ings || []) plus(t, portion(get(i.food), i.q, i.u, null, get, next));
  const o = zero(); return plus(o, t, 1 / (food.yield > 0 ? food.yield : 1));
}
function portion(food, q, u, adds, get, trail) {
  const t = zero(); if (!food) return t;
  plus(t, perServing(food, get, trail), servings(food, q, u) || 0);
  for (const a of adds || []) plus(t, portion(get(a.food), a.q, a.u, null, get, trail));
  return t;
}
/* Would putting ingredient `id` inside recipe `rid` make a loop? */
function loops(rid, id, get, seen = []) {
  if (rid === id) return true; const f = get(id);
  if (!f || f.kind !== 'recipe' || seen.includes(id)) return false;
  return (f.ings || []).some(i => loops(rid, i.food, get, seen.concat(id)));
}
function totals(day, get) {
  const eaten = zero(), planned = zero();
  for (const e of day) plus(e.eaten ? eaten : planned, portion(get(e.food), e.q, e.u, e.adds, get));
  return { eaten, planned, all: plus(plus(zero(), eaten), planned) };
}

// ---------- reading data: every state, saved or imported, passes through here ----------
let n = 0;
const uid = () => Date.now().toString(36) + (n++).toString(36) + Math.random().toString(36).slice(2, 7);
const num = (v, d = 0) => { v = typeof v === 'string' ? parseFloat(v) : v; return typeof v === 'number' && isFinite(v) && v >= 0 ? v : d; };
const str = (v, max = 80) => typeof v === 'string' || typeof v === 'number' ? String(v).trim().slice(0, max) : '';
const list = v => Array.isArray(v) ? v : [];
const pick = (o, ...ks) => { for (const k of ks) if (o && o[k] != null) return o[k]; };
const okId = v => /^[\w.:-]{1,60}$/.test(String(v == null ? '' : v)) ? String(v) : '';

function readNut(src) {
  if (Array.isArray(src)) return Object.fromEntries(NUT.map((k, i) => [k, num(src[i])]));
  src = src && typeof src === 'object' ? src : {};
  return { cal: num(pick(src, 'cal', 'calories', 'kcal')), p: num(pick(src, 'p', 'protein')), c: num(pick(src, 'c', 'carbs', 'carbohydrates')),
    f: num(pick(src, 'f', 'fat')), fb: num(pick(src, 'fb', 'fiber', 'fibre')), fm: num(pick(src, 'fm', 'fermented', 'ferment', 'fermentedServings')),
    na: num(pick(src, 'na', 'sodium')) };
}
function readServ(f) {
  const s = pick(f, 'serv', 'serving', 'servingSize', 'portion');
  if (s && typeof s === 'object') return { q: num(pick(s, 'q', 'amount', 'qty', 'quantity'), 1) || 1, u: unit(str(pick(s, 'u', 'unit'), 24)) };
  const m = String(s == null ? '' : s).trim().match(/^([\d.\/\s⅛¼⅓⅜½⅝⅔¾⅞]+)\s*(.*)$/);
  if (m) { const q = parseQ(m[1]); if (q > 0) return { q, u: unit((m[2] || pick(f, 'unit') || '').replace(/\(.*$/, '').slice(0, 24)) }; }
  return { q: 1, u: unit(str(s, 24) || str(pick(f, 'unit'), 24)) };
}
const readRef = r => { if (typeof r === 'string' || typeof r === 'number') r = { food: r }; if (!r || typeof r !== 'object') return null;
  const id = pick(r, 'food', 'foodId', 'fid', 'id'); if (!okId(id)) return null;
  return { food: String(id), q: num(pick(r, 'q', 'qty', 'quantity', 'amount', 'servings'), 1), u: unit(str(pick(r, 'u', 'unit'), 24) || 'serving') }; };

function readFood(f, photos) {
  if (!f || typeof f !== 'object') return null;
  const name = str(pick(f, 'name', 'title')); if (!name) return null;
  const ings = list(pick(f, 'ings', 'ingredients')).map(readRef).filter(Boolean);
  const id = okId(f.id) || uid();
  let photo = okId(f.photo) || null;
  const pic = [f.photo, f.image, f.img, f.photoData].find(v => typeof v === 'string' && /^data:image\/(png|jpe?g|webp|gif);base64,/.test(v));
  if (pic && photos) { photo = 'p' + id; photos[photo] = pic; }
  const adds = list(pick(f, 'adds', 'additions', 'addons')).map(a => { const r = readRef(a); if (r) r.on = !!pick(a, 'on', 'selected', 'default', 'defaultOn'); return r; }).filter(Boolean);
  const isRecipe = f.kind === 'recipe' || f.type === 'recipe' || ings.length > 0;
  return { id, name, kind: isRecipe ? 'recipe' : 'food', serv: readServ(f), grams: num(f.grams), n: readNut(pick(f, 'n', 'nutrition', 'nutrients', 'values') || f),
    ings, yield: num(pick(f, 'yield', 'servings', 'yieldServings'), 1) || 1, ingOnly: !!pick(f, 'ingOnly', 'ingredientOnly', 'hidden'),
    addOn: pick(f, 'addOn', 'additionsEnabled', 'enableAdditions') != null ? !!pick(f, 'addOn', 'additionsEnabled', 'enableAdditions') : adds.length > 0, adds,
    glyph: str(f.glyph, 20) || 'star', color: str(f.color, 20) || 'foam', photo, note: str(f.note, 300), gone: !!f.gone };
}
const readEntry = e => { const r = readRef(e); if (!r) return null;
  return { id: okId(e.id) || uid(), ...r, adds: list(pick(e, 'adds', 'additions')).map(readRef).filter(Boolean), eaten: !!pick(e, 'eaten', 'done', 'checked') }; };

/* Turn any Food Capsule data (schema 1-4) into a clean schema 4 state. Throws with a plain message if it isn't ours. */
function read(raw) {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) throw new Error('This is not a Food Capsule backup.');
  if (!Array.isArray(raw.foods) || !(raw.goals && typeof raw.goals === 'object')) throw new Error('This is not a Food Capsule backup: it has no food list or no targets.');
  if (num(raw.schema, 3) > SCHEMA) throw new Error('This backup came from a newer version of Food Capsule. Update the app, then import it.');
  const photos = {};
  for (const [k, v] of Object.entries(raw.photos && typeof raw.photos === 'object' ? raw.photos : {}))
    if (okId(k) && typeof v === 'string' && /^data:image\/(png|jpe?g|webp|gif);base64,[A-Za-z0-9+/=]+$/.test(v)) photos[k] = v;
  const foods = [], seen = new Set(); let skipped = 0;
  for (const f of raw.foods) { const r = readFood(f, photos); if (!r) { skipped++; continue; } if (seen.has(r.id)) r.id = uid(); seen.add(r.id); foods.push(r); }
  const has = r => r && seen.has(r.food);
  for (const f of foods) { f.ings = f.ings.filter(has); f.adds = f.adds.filter(has); }
  const clean = e => { if (!has(e)) { skipped++; return null; } e.adds = e.adds.filter(has); return e; };
  const goals = Array.isArray(raw.goals)
    ? { ...Object.fromEntries(NUT.map((k, i) => [k, num(raw.goals[i], DEFAULT_GOALS[k])])), water: num(raw.waterGoal, DEFAULT_GOALS.water) }
    : Object.fromEntries(Object.keys(DEFAULT_GOALS).map(k => [k, num(raw.goals[k], DEFAULT_GOALS[k])]));
  const water = Array.isArray(raw.water) ? raw.water.map(w => ({ id: okId(w && w.id) || uid(), ml: num(w && w.ml) })).filter(w => w.ml > 0)
    : num(raw.water) > 0 ? [{ id: uid(), ml: num(raw.water) }] : [];
  const favs = list(raw.favs || raw.favorites).map(v => v && ({ id: okId(v.id) || uid(), name: str(v.name) || 'Favorite',
    items: list(v.items || v.foods).map(readEntry).map(e => e && clean(e)).filter(Boolean).map(({ eaten, ...r }) => r) })).filter(v => v && v.items.length);
  return { state: { schema: SCHEMA, rev: num(raw.rev), foods, day: list(raw.day).map(readEntry).map(e => e && clean(e)).filter(Boolean), dayStart: num(raw.dayStart) || null,
    water, favs, goals, prefs: raw.prefs && typeof raw.prefs === 'object' ? { filter: str(raw.prefs.filter, 20), lastBackup: num(raw.prefs.lastBackup), welcomed: !!raw.prefs.welcomed, seedVer: num(raw.prefs.seedVer, 1) } : { seedVer: num(raw.schema, 3) < 4 ? 9999 : 1 } }, photos, skipped };
}
root.FC = { SCHEMA, NUT, DEFAULT_GOALS, unit, dim, servings, unitsFor, step, parseQ, fmtQ, zero, plus, perServing, portion, loops, totals, read, uid, num, str };
})(typeof window !== 'undefined' ? window : globalThis);
