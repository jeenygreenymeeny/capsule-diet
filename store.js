/* Permanent saving. Every change is written twice, at once:
   1. localStorage (synchronous: finished before the tap handler returns, so killing the app can't lose it)
   2. IndexedDB (the main copy, with photographs beside it)
   On opening, whichever copy has the higher revision number wins. */
(function (root) {
'use strict';
const DB = 'food-capsule', KEY = 'food-capsule-state';
let dbp = null;
const open = () => dbp || (dbp = new Promise((ok, no) => {
  const r = indexedDB.open(DB, 1);
  r.onupgradeneeded = () => { for (const s of ['kv', 'photos']) if (!r.result.objectStoreNames.contains(s)) r.result.createObjectStore(s); };
  r.onsuccess = () => { r.result.onversionchange = () => { r.result.close(); dbp = null; }; r.result.onclose = () => { dbp = null; }; ok(r.result); };
  r.onerror = () => no(r.error); r.onblocked = () => no(new Error('Storage is blocked by another window.'));
}).catch(e => { dbp = null; throw e; }));
async function tx(stores, mode, fn) {
  const db = await open();
  return new Promise((ok, no) => { let out; const t = db.transaction(stores, mode);
    t.oncomplete = () => ok(out && 'result' in out ? out.result : out); t.onabort = t.onerror = () => no(t.error || new Error('Storage write failed.'));
    out = fn(t); });
}
const kvGet = k => tx(['kv'], 'readonly', t => t.objectStore('kv').get(k));
const kvPut = (k, v) => tx(['kv'], 'readwrite', t => { t.objectStore('kv').put(v, k); });
const toBuf = async url => { const [h, b] = url.split(','), s = atob(b), a = new Uint8Array(s.length); for (let i = 0; i < s.length; i++) a[i] = s.charCodeAt(i); return { type: h.slice(5, h.indexOf(';')), buf: a.buffer }; };
const toUrl = p => { const a = new Uint8Array(p.buf); let s = ''; for (let i = 0; i < a.length; i += 8192) s += String.fromCharCode.apply(null, a.subarray(i, i + 8192)); return `data:${p.type};base64,` + btoa(s); };

const Store = {
  onfail: () => {}, onok: () => {},
  async load() {
    let a = null, b = null, dbErr = null, lsBad = false;
    try { const t = localStorage.getItem(KEY); if (t) a = JSON.parse(t); } catch (e) { lsBad = true; }
    try { b = await kvGet('state') || null; } catch (e) { dbErr = e; }
    const cands = [a, b].filter(Boolean).sort((x, y) => (y.rev || 0) - (x.rev || 0));
    let bad = null;
    for (const c of cands) { try { const r = FC.read(c); if (c.schema !== FC.SCHEMA) await kvPut('before-update', c).catch(() => {}); return { state: r.state, dbErr }; } catch (e) { bad = e; } }
    if (bad || dbErr || lsBad) throw bad || dbErr || new Error('Saved data could not be read.');   // never mistake a failure for a fresh install
    return { state: null, dbErr };
  },
  save(state) {
    let ls = true; const text = JSON.stringify(state);
    try { localStorage.setItem(KEY, text); } catch (e) { ls = false; }
    const rev = state.rev, copy = JSON.parse(text);
    return Store.last = kvPut('state', copy).then(() => { Store.onok(rev); return true; }, e => { Store.onfail(e, ls); return false; });
  },
  putPhoto: async (id, url) => { const v = await toBuf(url); return tx(['photos'], 'readwrite', t => { t.objectStore('photos').put(v, id); }); },
  async photos() { const db = await open(); return new Promise((ok, no) => { const o = {}, t = db.transaction('photos'), c = t.objectStore('photos').openCursor();
    c.onsuccess = () => { const r = c.result; if (r) { o[r.key] = r.value; r.continue(); } }; t.oncomplete = () => ok(o); t.onerror = () => no(t.error); }); },
  /* One transaction: either the whole import lands (state, photos, and an undo copy) or none of it does. */
  async replace(state, photos, old) {
    const bufs = []; for (const [k, v] of Object.entries(photos)) bufs.push([k, await toBuf(v)]);
    await tx(['kv', 'photos'], 'readwrite', t => { const kv = t.objectStore('kv'), ph = t.objectStore('photos');
      for (const [k, v] of bufs) ph.put(v, k); if (old) kv.put(JSON.parse(JSON.stringify(old)), 'before-import'); kv.put(JSON.parse(JSON.stringify(state)), 'state'); });
    try { localStorage.setItem(KEY, JSON.stringify(state)); } catch (e) { try { localStorage.removeItem(KEY); } catch (_) {} }
  },
  before: () => kvGet('before-import').catch(() => null),
  dropBefore: () => tx(['kv'], 'readwrite', t => { t.objectStore('kv').delete('before-import'); }),
  async tidy(state) { const b = await Store.before(), keep = new Set(); for (const s of [state, b]) for (const f of (s && s.foods) || []) if (f.photo) keep.add(f.photo);
    const all = await Store.photos(); const gone = Object.keys(all).filter(k => !keep.has(k)); if (gone.length) await tx(['photos'], 'readwrite', t => { for (const k of gone) t.objectStore('photos').delete(k); }); },
  peekRev() { try { return (JSON.parse(localStorage.getItem(KEY)) || {}).rev || 0; } catch (e) { return 0; } },
  KEY, toUrl, kvGet
};
root.Store = Store;
})(window);
