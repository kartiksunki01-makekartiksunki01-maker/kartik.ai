/* Karthik AI — app shell: router, sidebar, theme, connection status, command palette, shortcuts, boot. */
'use strict';
(function (K) {
  const U = K.util;
  const S = K.store;
  const PR = () => K.providers;

  const VIEWS = {
    chat: { title: 'Chat', icon: 'chat' },
    studio: { title: 'Image Studio', icon: 'image', mod: () => K.studio },
    video: { title: 'Video Studio', icon: 'film', mod: () => K.video },
    prompts: { title: 'Prompts & Skills', icon: 'sparkles', mod: () => K.prompts },
    agents: { title: 'Agents & Apps', icon: 'terminal', mod: () => K.hub },
    usage: { title: 'Usage & Limits', icon: 'gauge', mod: () => K.usage },
    signin: { title: 'Sign in', icon: 'user', mod: () => K.auth },
    connect: { title: 'Connections', icon: 'plug', mod: () => K.settings },
  };
  let current = null;
  const sidebar = () => document.getElementById('sidebar');
  const scrim = () => document.getElementById('scrim');

  /* ---------- router ---------- */
  function route() {
    let name = (location.hash || '#chat').slice(1).split('?')[0];
    if (!VIEWS[name]) name = 'chat';
    document.querySelectorAll('[data-view]').forEach((sec) => { sec.hidden = sec.dataset.view !== name; });
    document.querySelectorAll('[data-nav]').forEach((a) => {
      const on = a.dataset.nav === name;
      a.classList.toggle('active', on);
      if (on) a.setAttribute('aria-current', 'page'); else a.removeAttribute('aria-current');
    });
    document.title = name === 'chat' ? 'Karthik AI' : `${VIEWS[name].title} · Karthik AI`;
    U.closePopover();
    const mod = VIEWS[name].mod && VIEWS[name].mod();
    try {
      if (mod) (mod.show || mod.render)();
    } catch (e) {
      console.error(e);
      U.toast(`Something went wrong opening ${VIEWS[name].title}: ${e.message}`, 'error', 8000);
    }
    if (name === 'chat' && current !== 'chat' && !matchMedia('(pointer: coarse)').matches) setTimeout(() => K.chat.focus(), 30);
    current = name;
    closeNav();
  }

  /* ---------- sidebar (mobile drawer) ---------- */
  function openNav() { sidebar().classList.add('open'); scrim().classList.add('show'); }
  function closeNav() { sidebar().classList.remove('open'); scrim().classList.remove('show'); }

  /* ---------- theme ---------- */
  const mq = window.matchMedia ? matchMedia('(prefers-color-scheme: light)') : { matches: false, addEventListener() {} };
  function applyTheme() {
    const t = S.settings.theme === 'system' ? (mq.matches ? 'light' : 'dark') : (S.settings.theme === 'light' ? 'light' : 'dark');
    document.documentElement.dataset.theme = t;
    const meta = document.querySelector('meta[name="theme-color"]');
    if (meta) meta.setAttribute('content', t === 'light' ? '#f5f5f7' : '#0c0d10');
    const b = document.getElementById('theme-btn');
    if (b) {
      b.innerHTML = K.icon(t === 'light' ? 'moon' : 'sun', 17);
      b.setAttribute('aria-label', t === 'light' ? 'Switch to dark theme' : 'Switch to light theme');
      b.title = b.getAttribute('aria-label');
    }
  }
  function toggleTheme() {
    const now = document.documentElement.dataset.theme;
    S.settings.theme = now === 'light' ? 'dark' : 'light';
    S.saveSettings();
    applyTheme();
    if (current === 'connect') K.settings.render();
    if (current === 'signin') K.auth.render(); // the Google button follows the theme
  }
  if (mq.addEventListener) mq.addEventListener('change', () => { if (S.settings.theme === 'system') applyTheme(); });

  /* ---------- connection status ---------- */
  function drawStatus() {
    const box = document.getElementById('status-dots');
    if (!box) return;
    const P = PR().PROVIDERS;
    const ps = PR().ORDER.filter((p) => PR().MAIN.includes(p) || S.hasKey(p));
    box.innerHTML = ps.map((p) => `<a class="sdot ${S.hasKey(p) ? 'on' : ''}" href="#connect" data-focus="${p}" title="${P[p].name}: ${S.hasKey(p) ? 'connected' : 'not connected'}"><i></i>${P[p].name}</a>`).join('');
  }

  /* ---------- command palette (Ctrl/⌘ + K) ---------- */
  function paletteItems() {
    const items = [
      { label: 'New chat', hint: 'Ctrl+Shift+O', icon: 'plus', run: () => K.chat.newChat() },
      ...Object.entries(VIEWS).map(([k, v]) => ({ label: `Go to ${v.title}`, icon: v.icon, run: () => { location.hash = '#' + k; } })),
      { label: 'Switch AI model', icon: 'layers', run: () => { location.hash = '#chat'; setTimeout(() => { const b = document.getElementById('model-btn'); if (b) b.click(); }, 120); } },
      { label: 'Magic Prompt — turn a rough idea into a pro prompt', icon: 'sparkles', run: () => { K.prompts.openTab('magic'); if (current === 'prompts') K.prompts.render(); else location.hash = '#prompts'; } },
      { label: 'Skills — turn expert skills on or off', icon: 'layers', run: () => { K.prompts.openTab('skills'); if (current === 'prompts') K.prompts.render(); else location.hash = '#prompts'; } },
      { label: 'Sign in — Claude, ChatGPT & Gemini models without copying keys', icon: 'key', run: () => { location.hash = '#signin'; } },
      { label: 'Toggle light / dark theme', icon: 'sun', run: toggleTheme },
      { label: 'Open Google Flow (new tab)', icon: 'film', run: () => window.open('https://flow.google.com/', '_blank', 'noopener') },
      { label: 'Get a free Gemini API key', icon: 'key', run: () => window.open('https://aistudio.google.com/apikey', '_blank', 'noopener') },
    ];
    PR().models.all().filter((m) => m.chat).slice(0, 300).forEach((m) => items.push({
      label: `Use ${m.name}`, hint: PR().PROVIDERS[m.provider].name, icon: 'chat', model: true,
      run: () => { K.chat.setModel(m); location.hash = '#chat'; U.toast(`Now chatting with ${m.name}`, 'ok', 1600); },
    }));
    K.chat.list().slice(0, 80).forEach((c) => items.push({ label: c.title || 'New chat', hint: 'Chat', icon: 'book', run: () => K.chat.openChat(c.id) }));
    return items;
  }
  function palette() {
    if (document.querySelector('.cmdk')) return;
    const all = paletteItems();
    const body = U.el(`<div class="cmdk"><input class="input" placeholder="Type a command, a model or a chat…" aria-label="Command"><div class="cmdk-list" role="listbox"></div><p class="hint" style="margin:8px 2px 0">↑ ↓ to move · Enter to run · Esc to close</p></div>`);
    const input = body.querySelector('input');
    const list = body.querySelector('.cmdk-list');
    let shown = [];
    let sel = 0;
    const draw = () => {
      const words = input.value.toLowerCase().split(/\s+/).filter(Boolean);
      shown = all.filter((it) => {
        if (!words.length) return !it.model;
        const hay = (it.label + ' ' + (it.hint || '')).toLowerCase();
        return words.every((w) => hay.includes(w));
      }).slice(0, 60);
      sel = Math.min(sel, Math.max(0, shown.length - 1));
      list.innerHTML = shown.length ? shown.map((it, i) => `<button class="menu-item ${i === sel ? 'kb' : ''}" role="option" aria-selected="${i === sel}" data-i="${i}">${K.icon(it.icon || 'zap')}<span>${U.esc(it.label)}</span>${it.hint ? `<span class="tag">${U.esc(it.hint)}</span>` : ''}</button>`).join('')
        : '<div class="empty-note">Nothing found.</div>';
      const cur = list.querySelector('.kb');
      if (cur) cur.scrollIntoView({ block: 'nearest' });
    };
    const m = U.modal({ title: 'Command palette', body });
    const run = (i) => { const it = shown[i]; if (!it) return; m.close(); setTimeout(() => it.run(), 30); };
    input.addEventListener('input', () => { sel = 0; draw(); });
    input.addEventListener('keydown', (e) => {
      if (e.key === 'ArrowDown') { e.preventDefault(); sel = Math.min(shown.length - 1, sel + 1); draw(); }
      if (e.key === 'ArrowUp') { e.preventDefault(); sel = Math.max(0, sel - 1); draw(); }
      if (e.key === 'Enter') { e.preventDefault(); run(sel); }
    });
    list.addEventListener('click', (e) => { const b = e.target.closest('[data-i]'); if (b) run(Number(b.dataset.i)); });
    draw();
    input.focus(); // focus at once so fast typing after Ctrl+K never lands in the chat box
    setTimeout(() => { if (document.activeElement !== input) input.focus(); }, 30);
  }

  /* ---------- service worker (offline app shell) ---------- */
  function registerSW() {
    if (!('serviceWorker' in navigator) || !/^https?:$/.test(location.protocol)) return;
    navigator.serviceWorker.register('sw.js').catch(() => { /* optional */ });
  }

  function refreshStale() {
    PR().ORDER.forEach((p) => {
      if (!S.hasKey(p)) return;
      if (p === 'google' && K.auth.geminiNeedsRenew()) return; // never open a Google pop-up without a tap
      const c = PR().models.cache[p];
      if (c && Date.now() - c.at < 24 * 3600 * 1000) return;
      PR().models.refresh(p).catch(() => { /* quiet: shown when the user opens the model list */ });
    });
  }

  /* ---------- boot ---------- */
  async function boot() {
    document.querySelectorAll('[data-icon]').forEach((el) => { el.outerHTML = K.icon(el.dataset.icon, Number(el.dataset.size) || 18); });
    applyTheme();
    S.migrateKeys();
    K.attach.init();
    try { await K.chat.init(); } catch (e) { console.error(e); U.toast('Chat could not start: ' + e.message, 'error', 9000); }
    drawStatus();
    // A shorter composer hint on phones, so the placeholder fits on one line.
    const ta = document.getElementById('input');
    const narrow = matchMedia('(max-width: 600px)');
    const setHint = () => { if (ta) ta.placeholder = narrow.matches ? 'Message Karthik AI…' : 'Message Karthik AI…  (+ for files, camera, video)'; };
    setHint();
    if (narrow.addEventListener) narrow.addEventListener('change', setHint);
    // Before the first route: finishes an OpenRouter sign-in (?code=…) and moves the page to #signin.
    try { K.auth.init().catch((e) => console.error(e)); } catch (e) { console.error(e); }
    window.addEventListener('hashchange', route);
    route();

    document.getElementById('new-chat').addEventListener('click', () => K.chat.newChat());
    const top = document.getElementById('new-chat-top');
    if (top) top.addEventListener('click', () => K.chat.newChat());
    document.getElementById('theme-btn').addEventListener('click', toggleTheme);
    document.getElementById('cmdk-btn').addEventListener('click', palette);
    scrim().addEventListener('click', closeNav);
    document.addEventListener('click', (e) => {
      if (e.target.closest('[data-menu]')) { openNav(); return; }
      if (e.target.closest('[data-menu-close]')) { closeNav(); return; }
      const f = e.target.closest('a[data-focus]');
      if (f) {
        S.set('focusProvider', f.dataset.focus);
        if (current === 'connect') { e.preventDefault(); S.del('focusProvider'); K.settings.jumpTo(f.dataset.focus); }
      }
      const nav = e.target.closest('[data-nav]');
      if (nav && nav.dataset.nav === current) closeNav();
    });
    document.addEventListener('kai:navclose', closeNav);
    ['kai:keys', 'kai:models', 'kai:auth'].forEach((ev) => document.addEventListener(ev, drawStatus));
    document.addEventListener('keydown', (e) => {
      const mod = e.metaKey || e.ctrlKey;
      const k = (e.key || '').toLowerCase();
      if (mod && k === 'k') { e.preventDefault(); palette(); }
      else if (mod && e.shiftKey && k === 'o') { e.preventDefault(); K.chat.newChat(); }
      else if (e.key === 'Escape' && sidebar().classList.contains('open')) closeNav();
    });
    window.addEventListener('unhandledrejection', (e) => {
      const r = e.reason;
      if (r && r.name === 'AbortError') return;
      console.error('Unhandled:', r);
    });
    setTimeout(refreshStale, 1500);
    registerSW();
    document.documentElement.classList.add('ready');
  }

  K.app = { route, applyTheme, toggleTheme, palette, drawStatus };
  boot().catch((e) => {
    console.error(e);
    const box = document.getElementById('messages');
    if (box) box.innerHTML = `<div class="welcome"><h1>Karthik AI couldn't start</h1><p>${U.esc(e.message || String(e))}</p></div>`;
  });
})(window.KAI);
