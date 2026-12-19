/* Karthik AI — local storage: settings, API keys, IndexedDB for chats & gallery.
   Everything stays in this browser. Nothing is sent anywhere except the AI provider you call. */
'use strict';
(function (K) {
  const P = 'kai.';
  const S = {};
  const safe = (fn, def) => { try { return fn(); } catch (e) { return def; } };

  S.get = (k, def) => safe(() => {
    const v = localStorage.getItem(P + k);
    return v == null ? def : JSON.parse(v);
  }, def);
  S.set = (k, v) => safe(() => { localStorage.setItem(P + k, JSON.stringify(v)); return true; }, false);
  S.del = (k) => safe(() => localStorage.removeItem(P + k));

  const DEFAULTS = {
    theme: 'dark',
    userName: '',
    model: null, // { provider, id }
    persona: 'default',
    maxTokens: 8192,
    contextMessages: 40,
    sendOnEnter: true,
    voiceLang: 'en-IN',
    rememberKeys: true,
    helperModel: null,
    baseUrls: {},
  };
  S.settings = Object.assign({}, DEFAULTS, S.get('settings', {}));
  S.saveSettings = () => S.set('settings', S.settings);

  /* ---------- API keys ---------- */
  const keyName = (p) => P + 'key.' + p;
  S.getKey = (p) => safe(() => sessionStorage.getItem(keyName(p)) || localStorage.getItem(keyName(p)) || '', '');
  S.setKey = (p, key) => safe(() => {
    localStorage.removeItem(keyName(p));
    sessionStorage.removeItem(keyName(p));
    if (!key) return;
    (S.settings.rememberKeys ? localStorage : sessionStorage).setItem(keyName(p), key.trim());
  });
  /** Gemini can also run on Google sign-in instead of an API key (js/auth.js): on when switched on and a Client ID is saved. */
  S.geminiOAuthOn = () => {
    const g = S.get('gemini.oauth', null);
    return !!(g && g.on && S.get('gclient', ''));
  };
  S.hasKey = (p) => !!S.getKey(p) || (p === 'google' && S.geminiOAuthOn());
  S.KEY_PROVIDERS = ['anthropic', 'openai', 'google', 'deepseek', 'openrouter', 'ollama', 'custom'];
  S.migrateKeys = () => S.KEY_PROVIDERS.forEach((p) => {
    const k = S.getKey(p);
    if (k) S.setKey(p, k);
  });

  /* ---------- IndexedDB (falls back to memory) ----------
     chats: conversations · gallery: images (data URLs) · videos: generated/edited clips (Blobs) */
  const STORES = ['chats', 'gallery', 'videos'];
  const mem = { chats: new Map(), gallery: new Map(), videos: new Map() };
  let dbp = null;
  const openDB = () => dbp || (dbp = new Promise((res) => {
    try {
      const req = indexedDB.open('karthik-ai', 2);
      req.onupgradeneeded = () => {
        const db = req.result;
        STORES.forEach((name) => { if (!db.objectStoreNames.contains(name)) db.createObjectStore(name, { keyPath: 'id' }); });
      };
      req.onsuccess = () => res(req.result);
      req.onerror = () => res(null);
      req.onblocked = () => res(null);
    } catch (e) { res(null); }
  }));
  const run = async (store, mode, op) => {
    const db = await openDB();
    if (!db) return op(null, mem[store]);
    return new Promise((res, rej) => {
      const t = db.transaction(store, mode);
      const req = op(t.objectStore(store));
      let out;
      if (req) req.onsuccess = () => { out = req.result; };
      t.oncomplete = () => res(out);
      t.onerror = () => rej(t.error);
      t.onabort = () => rej(t.error || new Error('Storage aborted (browser storage may be full)'));
    });
  };
  S.db = {
    all: (s) => run(s, 'readonly', (os, m) => (m ? [...m.values()] : os.getAll())),
    get: (s, id) => run(s, 'readonly', (os, m) => (m ? m.get(id) : os.get(id))),
    put: (s, obj) => run(s, 'readwrite', (os, m) => (m ? void m.set(obj.id, obj) : os.put(obj))),
    del: (s, id) => run(s, 'readwrite', (os, m) => (m ? void m.delete(id) : os.delete(id))),
    clear: (s) => run(s, 'readwrite', (os, m) => (m ? void m.clear() : os.clear())),
  };

  /* ---------- backup ---------- */
  S.exportAll = async () => {
    const ls = {};
    for (let i = 0; i < localStorage.length; i++) {
      const k = localStorage.key(i);
      if (k.startsWith(P) && !k.startsWith(P + 'key.')) ls[k] = localStorage.getItem(k);
    }
    // Video clips are binary Blobs and can be huge, so they are not part of the JSON backup.
    return { app: 'karthik-ai', version: 1, exported: new Date().toISOString(), localStorage: ls, chats: await S.db.all('chats'), gallery: await S.db.all('gallery') };
  };
  S.importAll = async (data) => {
    if (!data || data.app !== 'karthik-ai') throw new Error('This is not a Karthik AI backup file');
    Object.entries(data.localStorage || {}).forEach(([k, v]) => {
      if (k.startsWith(P) && !k.startsWith(P + 'key.')) localStorage.setItem(k, v);
    });
    for (const c of data.chats || []) await S.db.put('chats', c);
    for (const g of data.gallery || []) await S.db.put('gallery', g);
  };

  K.store = S;
})(window.KAI);
