/* Karthik AI — Sign in.
   1) Sign in with Google: shows your Google profile in Karthik AI (Google Identity Services, your own OAuth Client ID).
   2) Gemini with your Google account: an OAuth access token instead of a Gemini API key
      (scopes from Google's Gemini API OAuth guide: https://aistudio.google.com/docs/oauth).
   3) OpenRouter sign-in (OAuth PKCE): one sign-in gives Karthik AI a key for your OpenRouter account,
      which can call Claude, GPT and Gemini models (https://openrouter.ai/docs/use-cases/oauth-pkce).
   4) Official sign-in pages for ChatGPT, Claude and Gemini (their own sites, new tab).
   Claude Pro, ChatGPT Plus/Pro and Gemini app plans can't be used by other apps, so none of this uses them.
   There is no Karthik AI server: tokens and keys stay in this browser. */
'use strict';
(function (K) {
  const U = K.util;
  const S = K.store;
  const PR = () => K.providers;

  const GSI_SRC = 'https://accounts.google.com/gsi/client';
  // Exactly the scopes Google's Gemini API OAuth guide uses (aistudio.google.com/docs/oauth).
  const GEMINI_SCOPES = ['https://www.googleapis.com/auth/cloud-platform', 'https://www.googleapis.com/auth/generative-language.retriever'];
  const CLIENT_RE = /^[\w.-]+\.apps\.googleusercontent\.com$/;
  const OR_EXPIRY = [['1-day', '1 day'], ['7-days', '7 days'], ['30-days', '30 days'], ['90-days', '90 days'], ['1-year', '1 year'], ['never', 'Never']];
  const TOKEN_KEY = 'kai.gtoken';
  const PKCE_KEY = 'kai.orpkce';

  let root = null;
  let gisP = null;
  let tokenClient = null;
  let tokenClientFor = '';
  let pendingToken = null;
  let idInitFor = '';
  let orCodeMode = false;

  const canSignIn = () => /^https?:$/.test(location.protocol);
  const onLoopbackIP = () => location.hostname === '127.0.0.1' || location.hostname === '[::1]';
  const callbackUrl = () => location.origin + location.pathname;
  const ss = {
    get(k) { try { return JSON.parse(sessionStorage.getItem(k) || 'null'); } catch (e) { return null; } },
    set(k, v) { try { sessionStorage.setItem(k, JSON.stringify(v)); } catch (e) { /* storage blocked */ } },
    del(k) { try { sessionStorage.removeItem(k); } catch (e) { /* ignore */ } },
  };

  /* ======================= Google: shared ======================= */
  const clientId = () => S.get('gclient', '');
  function loadGis() {
    if (window.google && google.accounts && google.accounts.id) return Promise.resolve();
    if (gisP) return gisP;
    gisP = new Promise((res, rej) => {
      const s = document.createElement('script');
      s.src = GSI_SRC; // Google says this script must be loaded from Google, not self-hosted
      s.async = true;
      s.onload = () => (window.google && google.accounts ? res() : rej(new Error('Google sign-in did not start.')));
      s.onerror = () => { gisP = null; s.remove(); rej(new Error('Could not load Google sign-in. Check your internet connection or an ad / script blocker.')); };
      document.head.appendChild(s);
    });
    return gisP;
  }

  /* ======================= Google: profile ======================= */
  function decodeJwt(t) {
    const part = String(t || '').split('.')[1] || '';
    const b64 = part.replace(/-/g, '+').replace(/_/g, '/').padEnd(Math.ceil(part.length / 4) * 4, '=');
    const bytes = Uint8Array.from(atob(b64), (c) => c.charCodeAt(0));
    return JSON.parse(new TextDecoder().decode(bytes));
  }
  const profile = () => S.get('profile', null);
  function onCredential(resp) {
    try {
      const p = decodeJwt(resp && resp.credential);
      if (p.aud !== clientId()) throw new Error('this sign-in was made for a different app');
      // Display only: with no server, Karthik AI shows who you are but doesn't use this as a login to anything else.
      const prof = {
        sub: p.sub, name: p.name || '', given: p.given_name || '', email: p.email || '',
        picture: /^https:\/\/[\w.-]+\.googleusercontent\.com\//.test(p.picture || '') ? p.picture : '', at: Date.now(),
      };
      S.set('profile', prof);
      if (!S.settings.userName && prof.given) { S.settings.userName = prof.given.slice(0, 60); S.saveSettings(); }
      U.toast(`Signed in as ${prof.name || prof.email}`, 'ok', 2600);
      changed();
    } catch (e) { U.toast('Google sign-in failed: ' + e.message, 'error', 6000); }
  }
  function initId() {
    const id = clientId();
    if (idInitFor === id) return;
    google.accounts.id.initialize({ client_id: id, callback: onCredential, auto_select: false, context: 'signin', ux_mode: 'popup' });
    idInitFor = id;
  }
  async function renderGoogleButton(el) {
    if (!el) return;
    el.innerHTML = '<span class="spinner"></span>';
    try {
      await loadGis();
      initId();
      el.innerHTML = '';
      const dark = document.documentElement.dataset.theme !== 'light';
      google.accounts.id.renderButton(el, { type: 'standard', theme: dark ? 'filled_black' : 'outline', size: 'large', text: 'signin_with', shape: 'pill', logo_alignment: 'left', width: 280 });
    } catch (e) { el.innerHTML = `<div class="msg-error">${U.esc(e.message)}</div>`; }
  }
  function signOut() {
    S.del('profile');
    try { if (window.google && google.accounts && google.accounts.id) google.accounts.id.disableAutoSelect(); } catch (e) { /* ignore */ }
    U.toast('Signed out of your Google profile', 'ok', 1800);
    changed();
  }

  /* ======================= Google: Gemini without an API key ======================= */
  const gem = () => S.get('gemini.oauth', null) || { on: false, project: '' };
  const geminiOn = () => S.geminiOAuthOn();
  function geminiToken() {
    const t = ss.get(TOKEN_KEY);
    return t && t.token && t.exp > Date.now() + 60 * 1000 ? t : null;
  }
  const geminiNeedsRenew = () => geminiOn() && !S.getKey('google') && !geminiToken();
  function saveToken(r) {
    // expires_in is the token lifetime in seconds (Google docs); 3600 is only a fallback if it's missing.
    ss.set(TOKEN_KEY, { token: r.access_token, exp: Date.now() + (Number(r.expires_in) || 3600) * 1000 });
    hideRenew();
  }
  function finishToken(fn) { const p = pendingToken; pendingToken = null; if (p) fn(p); }
  /** Opens Google's small pop-up. Call it straight from a click or tap, or the browser may block the pop-up. */
  function requestToken() {
    return new Promise((resolve, reject) => {
      if (!(window.google && google.accounts && google.accounts.oauth2)) {
        loadGis().catch(() => {});
        reject(new Error('Google sign-in is still loading — tap again in a second.'));
        return;
      }
      if (!tokenClient || tokenClientFor !== clientId()) {
        tokenClient = google.accounts.oauth2.initTokenClient({
          client_id: clientId(),
          scope: GEMINI_SCOPES.join(' '),
          prompt: '', // Google: ask only the first time
          callback: (r) => finishToken((p) => {
            if (r.error) { p.reject(new Error(r.error_description || r.error)); return; }
            if (!google.accounts.oauth2.hasGrantedAllScopes(r, ...GEMINI_SCOPES)) { p.reject(new Error('Gemini access was not allowed. Sign in again and tick the permission boxes.')); return; }
            saveToken(r);
            p.resolve(geminiToken());
          }),
          error_callback: (err) => finishToken((p) => p.reject(new Error(
            err && err.type === 'popup_failed_to_open' ? 'The Google pop-up was blocked. Allow pop-ups for this site and try again.'
              : err && err.type === 'popup_closed' ? 'The Google window was closed before sign-in finished.' : 'Google sign-in did not finish.',
          ))),
        });
        tokenClientFor = clientId();
      }
      if (pendingToken) pendingToken.reject(new Error('A newer sign-in replaced this one.'));
      pendingToken = { resolve, reject };
      tokenClient.requestAccessToken();
    });
  }
  /** For buttons that are about to call Gemini: refreshes an expired sign-in first (needs the click). */
  function ensureGemini() {
    return geminiNeedsRenew() ? requestToken() : Promise.resolve();
  }
  /** For buttons about to use an AI: renews an expired Google sign-in first (still inside the tap).
      Resolves false, after showing why, when that didn't work. */
  async function readyFor(provider) {
    if (provider !== 'google' || !geminiNeedsRenew()) return true;
    try { await requestToken(); return true; } catch (e) { U.toast('Google sign-in for Gemini: ' + e.message, 'error', 7000); return false; }
  }
  /** Headers for Gemini API calls made with Google sign-in. Throws a clear error when the sign-in expired. */
  function geminiAuthHeaders() {
    const t = geminiToken();
    if (!t) {
      showRenew();
      const e = new (PR().ApiError)('Your Google sign-in for Gemini has expired. Press "Renew Google sign-in" at the top, then try again.', 401, 'google');
      e.code = 'GOOGLE_RENEW';
      throw e;
    }
    const h = { authorization: 'Bearer ' + t.token };
    const project = (gem().project || '').trim();
    if (project) h['x-goog-user-project'] = project;
    return h;
  }
  async function connectGemini(project, btn) {
    const before = gem();
    S.set('gemini.oauth', { on: true, project: (project || '').trim() });
    if (btn) { btn.disabled = true; btn.innerHTML = `${K.icon('refresh', 15)} Waiting for Google…`; }
    try {
      await requestToken();
      if (btn) btn.innerHTML = `${K.icon('refresh', 15)} Checking Gemini…`;
      const list = await PR().models.refresh('google');
      U.toast(`Gemini connected with your Google account — ${list.length} models`, 'ok', 3800);
      document.dispatchEvent(new CustomEvent('kai:keys'));
    } catch (e) {
      S.set('gemini.oauth', { on: false, project: (project || before.project || '').trim() });
      if (!S.getKey('google')) PR().models.clear('google');
      U.toast(geminiHelp(e), 'error', 12000);
    }
    changed();
  }
  function geminiHelp(e) {
    const m = (e && e.message) || String(e);
    if (/has not been used|is disabled|SERVICE_DISABLED|not been enabled/i.test(m)) return 'Turn on the "Generative Language API" in the same Google Cloud project (link in step 5), wait a minute, then connect again. Google said: ' + m;
    if (/access_denied|not completed the Google verification|test user/i.test(m)) return 'Google blocked the sign-in. Add your Google account as a test user (step 2), then try again. Google said: ' + m;
    return m;
  }
  function disconnectGemini() {
    const t = ss.get(TOKEN_KEY);
    S.set('gemini.oauth', { on: false, project: gem().project || '' });
    ss.del(TOKEN_KEY);
    try { if (t && window.google && google.accounts && google.accounts.oauth2) google.accounts.oauth2.revoke(t.token, () => {}); } catch (e) { /* ignore */ }
    if (!S.getKey('google')) PR().models.clear('google');
    hideRenew();
    document.dispatchEvent(new CustomEvent('kai:keys'));
    U.toast('Gemini sign-in removed from this browser', 'ok', 2000);
    changed();
  }
  function showRenew() {
    if (document.getElementById('renew-bar')) return;
    const bar = U.el(`<div class="renew-bar" id="renew-bar" role="alert">${K.icon('key', 16)}<span>Your Google sign-in for Gemini needs a refresh — Google sign-in tokens are short-lived.</span>
      <button class="btn btn-sm btn-primary" data-renew>Renew Google sign-in</button><button class="icon-btn" data-x aria-label="Dismiss">${K.icon('x', 16)}</button></div>`);
    document.body.appendChild(bar);
    bar.querySelector('[data-renew]').addEventListener('click', async () => {
      try { await requestToken(); U.toast('Gemini is ready again — try your request once more', 'ok', 3200); } catch (e) { U.toast(e.message, 'error', 7000); }
    });
    bar.querySelector('[data-x]').addEventListener('click', hideRenew);
  }
  function hideRenew() { const b = document.getElementById('renew-bar'); if (b) b.remove(); }
  /** Google answered 401: the saved token is no good any more, so drop it and offer a fresh sign-in. */
  function expire() { ss.del(TOKEN_KEY); showRenew(); }

  /* ======================= OpenRouter: one sign-in (OAuth PKCE) ======================= */
  const b64url = (bytes) => btoa(String.fromCharCode(...bytes)).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
  async function startOpenRouter({ limit, expiration, codeMode } = {}) {
    if (!(window.crypto && crypto.subtle)) throw new Error('Sign-in needs a secure page: open Karthik AI at https:// or http://localhost.');
    const verifier = b64url(crypto.getRandomValues(new Uint8Array(32)));
    const challenge = b64url(new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(verifier))));
    const state = b64url(crypto.getRandomValues(new Uint8Array(16)));
    ss.set(PKCE_KEY, { verifier, state, at: Date.now() });
    const q = new URLSearchParams({ code_challenge: challenge, code_challenge_method: 'S256', key_label: 'Karthik AI', state });
    if (!codeMode) q.set('callback_url', callbackUrl()); // without it, OpenRouter shows a code to copy instead
    if (limit) q.set('limit', String(limit));
    if (expiration) q.set('expiration', expiration);
    const url = `https://openrouter.ai/auth?${q}`;
    if (codeMode) { window.open(url, '_blank', 'noopener'); return; }
    location.assign(url);
  }
  function familyCounts(list) {
    const c = { Claude: 0, GPT: 0, Gemini: 0 };
    list.forEach((m) => {
      if (/^anthropic\//.test(m.id)) c.Claude += 1;
      else if (/^openai\/(gpt|o\d|chatgpt)/.test(m.id)) c.GPT += 1;
      else if (/^google\/gemini/.test(m.id)) c.Gemini += 1;
    });
    return Object.entries(c).filter(([, n]) => n).map(([k, n]) => `${n} ${k}`).join(' · ');
  }
  async function exchangeOpenRouter(code) {
    const saved = ss.get(PKCE_KEY);
    if (!saved) throw new Error('No sign-in was started in this tab — start again.');
    if (Date.now() - saved.at > 10 * 60 * 1000) { ss.del(PKCE_KEY); throw new Error('The sign-in code expired (OpenRouter codes last 10 minutes) — start again.'); }
    const res = await fetch('https://openrouter.ai/api/v1/auth/keys', {
      method: 'POST', headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ code: String(code).trim(), code_verifier: saved.verifier, code_challenge_method: 'S256' }),
    });
    let j = {};
    try { j = await res.json(); } catch (e) { /* not JSON */ }
    if (!res.ok || !j.key) throw new Error((j.error && j.error.message) || `OpenRouter answered ${res.status}`);
    ss.del(PKCE_KEY);
    S.setKey('openrouter', j.key);
    let list = [];
    try { list = await PR().models.refresh('openrouter'); } catch (e) { /* shown on the card */ }
    const cur = K.chat.currentModel();
    if (!cur && list.length) {
      const pick = list.find((m) => /^anthropic\/claude.*sonnet/.test(m.id)) || list.find((m) => /^anthropic\//.test(m.id)) || list[0];
      K.chat.setModel({ provider: 'openrouter', id: pick.id });
    }
    document.dispatchEvent(new CustomEvent('kai:keys'));
    return list;
  }
  /** Called once at start-up: finishes an OpenRouter sign-in when OpenRouter sends the user back with ?code=… */
  async function handleRedirect() {
    const qs = new URLSearchParams(location.search);
    if (!qs.has('code')) return;
    const code = qs.get('code');
    const state = qs.get('state');
    const saved = ss.get(PKCE_KEY);
    history.replaceState(null, '', location.pathname + '#signin'); // take the code out of the address bar at once
    if (!saved) { U.toast('A sign-in code arrived, but no sign-in was started in this tab. Start again on this page.', 'warn', 8000); return; }
    if (saved.state && state !== saved.state) { ss.del(PKCE_KEY); U.toast('Sign-in check failed (the code did not match this tab). Please start again.', 'error', 8000); return; }
    try {
      const list = await exchangeOpenRouter(code);
      const fam = familyCounts(list);
      U.toast(`Signed in with OpenRouter — ${list.length} models${fam ? ` (${fam})` : ''}`, 'ok', 5500);
    } catch (e) { U.toast('OpenRouter sign-in failed: ' + e.message, 'error', 9000); }
    changed();
  }
  async function signOutOpenRouter() {
    if (!(await U.confirm('Remove the OpenRouter key from this browser? To cancel the key itself, delete "Karthik AI" in your OpenRouter keys page.', { ok: 'Remove', danger: true }))) return;
    S.setKey('openrouter', '');
    PR().models.clear('openrouter');
    if (S.settings.model && S.settings.model.provider === 'openrouter') { S.settings.model = null; S.saveSettings(); }
    document.dispatchEvent(new CustomEvent('kai:keys'));
    changed();
  }

  /* ======================= page ======================= */
  function changed() {
    drawProfile();
    document.dispatchEvent(new CustomEvent('kai:auth'));
    const sec = document.getElementById('sec-signin');
    if (root && root.isConnected && sec && !sec.hidden) render();
  }
  function drawProfile() {
    const p = profile();
    const sub = document.querySelector('.brand-text span');
    if (sub) sub.textContent = p ? `Hi, ${p.given || p.name || 'there'}` : 'All your AIs in one place';
    const nav = document.querySelector('[data-nav="signin"]');
    if (nav) {
      nav.innerHTML = p && p.picture
        ? `<img class="nav-avatar" src="${U.esc(p.picture)}" alt="" referrerpolicy="no-referrer">Account`
        : `${K.icon(p ? 'user' : 'key', 18)}${p ? 'Account' : 'Sign in'}`;
    }
  }
  const ext = (label, url, cls = 'btn btn-sm') => `<a class="${cls}" href="${url}" target="_blank" rel="noopener noreferrer">${label} ${K.icon('ext', 13)}</a>`;
  const copyBtn = (text) => `<button class="mini" data-copy="${U.esc(text)}">${K.icon('copy', 14)} Copy</button>`;

  function orCard() {
    const has = S.hasKey('openrouter');
    const list = PR().models.chat('openrouter');
    const fam = familyCounts(list);
    const k = S.getKey('openrouter');
    if (has) {
      return `<div class="card si-card"><div class="si-head"><span class="si-ico or">R</span><div><h3>Claude, ChatGPT &amp; Gemini models — one sign-in</h3><span class="tag ok">Signed in</span></div></div>
        <p class="sub">Karthik AI has an OpenRouter key ending in …${U.esc(k.slice(-4))}. ${list.length ? `${list.length} models${fam ? ` — ${fam}` : ''}.` : 'Models not loaded yet.'}</p>
        <div class="row"><a class="btn btn-sm btn-primary" href="#chat" data-pick-or>${K.icon('chat', 15)} Start chatting</a>${ext('Credits & keys', 'https://openrouter.ai/keys')}<button class="btn btn-sm btn-danger" data-or-out>${K.icon('trash', 15)} Sign out</button></div>
        <p class="hint">Pay-as-you-go with your OpenRouter credits (some models are free). This is not your Claude Pro or ChatGPT Plus plan.</p></div>`;
    }
    return `<div class="card si-card feature"><div class="si-head"><span class="si-ico or">R</span><div><h3>Claude, ChatGPT &amp; Gemini models — one sign-in</h3><span class="tag new">Easiest · no setup</span></div></div>
      <p class="sub">Sign in on OpenRouter's own page (you can use your Google account if it offers that option). OpenRouter then gives Karthik AI a key for your account, which can call Claude, GPT, Gemini, DeepSeek, Llama and more — no key to copy.</p>
      <div class="or-opts">
        <label>Spending limit (USD, optional)<input class="input" id="or-limit" type="number" min="1" max="999999" step="1" placeholder="e.g. 5"></label>
        <label>Key expires after<select class="input select" id="or-exp">${OR_EXPIRY.map(([v, l]) => `<option value="${v}" ${v === '30-days' ? 'selected' : ''}>${l}</option>`).join('')}</select></label>
      </div>
      <button class="btn btn-primary si-main" id="or-go">${K.icon('key', 16)} Sign in with OpenRouter</button>
      <div class="row" style="gap:6px;margin-top:8px"><button class="btn-link" id="or-code">Page didn't come back? Use a one-time code</button></div>
      ${orCodeMode ? `<div class="field" style="margin:10px 0 0"><label for="or-code-in">Paste the code OpenRouter showed you</label><div class="row" style="gap:6px;flex-wrap:nowrap"><input class="input" id="or-code-in" placeholder="code" autocomplete="off" spellcheck="false"><button class="btn btn-sm btn-primary" id="or-code-go">Finish</button></div></div>` : ''}
      <p class="hint">OpenRouter's docs advise keeping keys out of browser storage; Karthik AI has no server, so the key is kept in this browser like your other keys. A spending limit and an expiry keep it safe. Billing is your OpenRouter credits — not your Claude Pro / ChatGPT Plus plan.</p></div>`;
  }

  function googleSetupSteps() {
    const origin = location.origin;
    const port = location.port;
    const localOrigins = location.hostname === 'localhost' && port ? `<div class="cmd"><code>http://localhost</code>${copyBtn('http://localhost')}</div>` : '';
    return `<ol class="steps setup">
      <li><div><b>Create or pick a Google Cloud project</b> (free). ${ext('Open Google Cloud', 'https://console.cloud.google.com/projectcreate', 'btn-link')}</div></li>
      <li><div><b>Google Auth platform → set up the app</b> with user type <b>External</b>, then under <b>Audience → Test users</b> add your Google account. ${ext('Open Google Auth platform', 'https://console.cloud.google.com/auth/overview', 'btn-link')}</div></li>
      <li><div><b>Clients → Create client → Web application.</b> Under <i>Authorized JavaScript origins</i> add this exact address:
        <div class="cmd"><code>${U.esc(origin)}</code>${copyBtn(origin)}</div>${localOrigins}
        ${ext('Open Clients', 'https://console.cloud.google.com/auth/clients', 'btn-link')}</div></li>
      <li><div><b>Copy the Client ID</b> (it ends in <code>.apps.googleusercontent.com</code>) and paste it below.</div></li>
      <li><div><b>Only for Gemini without a key:</b> in the same project turn on the <b>Generative Language API</b>. ${ext('Open the API page', 'https://console.cloud.google.com/apis/library/generativelanguage.googleapis.com', 'btn-link')}</div></li>
    </ol>`;
  }
  function googleCard() {
    const id = clientId();
    const p = profile();
    let body;
    if (p) {
      body = `<div class="si-profile">${p.picture ? `<img src="${U.esc(p.picture)}" alt="" referrerpolicy="no-referrer">` : `<span class="si-ava">${U.esc((p.name || p.email || '?').slice(0, 1).toUpperCase())}</span>`}
        <div><b>${U.esc(p.name || 'Google account')}</b><span class="hint">${U.esc(p.email)}</span></div></div>
        <div class="row"><button class="btn btn-sm" id="g-out">${K.icon('x', 15)} Sign out</button></div>
        <p class="hint">Karthik AI uses this to greet you. Your chats stay in this browser — signing in uploads nothing.</p>`;
    } else if (id) {
      body = `<div class="gsi-slot" id="gsi-btn"></div>
        <p class="hint">Button shows an error? Check that <code>${U.esc(location.origin)}</code> is in the client's <i>Authorized JavaScript origins</i> (changes can take a few minutes).</p>`;
    } else {
      body = `<p class="sub">Google needs every app to have its own free <b>OAuth Client ID</b>. Karthik AI has no server, so you make one for yourself once (about 5 minutes):</p>${googleSetupSteps()}`;
    }
    return `<div class="card si-card tall"><div class="si-head"><span class="si-ico g">G</span><div><h3>Sign in with Google</h3>${p ? '<span class="tag ok">Signed in</span>' : id ? '<span class="tag">Ready</span>' : '<span class="tag warn">One-time setup</span>'}</div></div>
      ${body}
      <div class="field" style="margin:12px 0 0"><label for="g-client">Your Google OAuth Client ID</label>
        <div class="row" style="gap:6px;flex-wrap:nowrap"><input class="input" id="g-client" value="${U.esc(id)}" placeholder="1234567890-abc123.apps.googleusercontent.com" spellcheck="false" autocomplete="off"><button class="btn btn-sm" id="g-client-save">${id ? 'Update' : 'Save'}</button></div>
        ${id && !p ? '<button class="btn-link" id="g-setup" style="margin-top:6px">Show the setup steps</button>' : ''}</div>
    </div>`;
  }
  function geminiCard() {
    const id = clientId();
    const on = geminiOn();
    const t = geminiToken();
    const hasKey = !!S.getKey('google');
    const project = gem().project || '';
    let status;
    if (on) status = `<span class="tag ok">${hasKey ? 'Signed in · API key in use' : 'Connected'}</span>`;
    else status = id ? '<span class="tag">Not connected</span>' : '<span class="tag warn">Needs a Client ID</span>';
    const scopes = GEMINI_SCOPES.map((s) => `<code>${U.esc(s.replace('https://www.googleapis.com/auth/', ''))}</code>`).join(' + ');
    return `<div class="card si-card"><div class="si-head"><span class="si-ico gem">✦</span><div><h3>Gemini with your Google account</h3>${status}</div></div>
      <p class="sub">Use the Gemini API by signing in with Google instead of pasting a Gemini API key. It uses the Client ID from <i>Sign in with Google</i> and your Google Cloud project.</p>
      ${on ? `<p class="hint">${t ? `Signed in — this sign-in lasts until ${new Date(t.exp).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}, then a tap renews it.` : 'Sign-in expired — Karthik AI asks you to renew it when you next use Gemini.'}${hasKey ? ' You also saved a Gemini API key; the key is used first.' : ''}</p>` : ''}
      <div class="field" style="margin:0"><label for="gm-project">Google Cloud project ID <span class="hint">(optional)</span></label>
        <input class="input" id="gm-project" value="${U.esc(project)}" placeholder="my-project-123" spellcheck="false" autocomplete="off" ${id ? '' : 'disabled'}>
        <span class="hint">Leave it empty at first. If Google answers that a "quota project" is needed, enter your project ID here — it is sent as <code>x-goog-user-project</code>, and your account needs permission to use that project.</span></div>
      <div class="row" style="gap:6px">
        ${on ? `<button class="btn btn-sm" id="gm-renew">${K.icon('refresh', 15)} Renew now</button><button class="btn btn-sm btn-danger" id="gm-off">${K.icon('trash', 15)} Disconnect</button>`
          : `<button class="btn btn-primary si-main" id="gm-on" ${id && canSignIn() ? '' : 'disabled'}>${K.icon('sparkles', 16)} Connect Gemini with Google</button>`}
      </div>
      <p class="hint">Google's Gemini API OAuth guide uses the scopes ${scopes}. <b>cloud-platform is broad</b> (it can act on your Google Cloud projects while the sign-in lasts), so only use your own Client ID, in Testing mode. Google may show "Google hasn't verified this app" for your own test app — that is expected. ${ext('Google\'s guide', 'https://aistudio.google.com/docs/oauth', 'btn-link')}</p>
    </div>`;
  }
  function officialCard() {
    const P = PR().PROVIDERS;
    const row = (name, dot, app, appUrl, consoleLabel, consoleUrl) => `<div class="si-off">
      <div class="si-off-name"><span class="pdot ${dot}"></span><b>${name}</b></div>
      <div class="row" style="gap:6px">${ext(app, appUrl, 'btn btn-sm')}${ext(consoleLabel, consoleUrl, 'btn btn-sm btn-ghost')}</div></div>`;
    return `<div class="card si-card wide"><div class="si-head"><span class="si-ico off">${K.icon('ext', 18)}</span><div><h3>Your Plus / Pro plans — in the official apps</h3><span class="tag">Opens their sites</span></div></div>
      <p class="sub">ChatGPT and Claude sign-in pages offer <b>Continue with Google</b>; Gemini uses your Google account. Your paid plans work there. The developer consoles (right buttons) are where you sign in to create API keys for Karthik AI.</p>
      ${row('ChatGPT', 'openai', 'Sign in to ChatGPT', 'https://chatgpt.com/auth/login', 'OpenAI API keys', P.openai.links.keys)}
      ${row('Claude', 'anthropic', 'Sign in to Claude', 'https://claude.ai/login', 'Claude Console keys', P.anthropic.links.keys)}
      ${row('Gemini', 'google', 'Open Gemini', 'https://gemini.google.com/', 'AI Studio API keys', P.google.links.keys)}
      <p class="hint">Why Karthik AI can't sign in with your plan: the companies don't let other apps use Claude Pro, ChatGPT Plus / Pro or Gemini app plans. Sources: ${ext('Anthropic', 'https://support.claude.com/en/articles/9876003', 'btn-link')} · ${ext('OpenAI', 'https://help.openai.com/en/articles/8156019', 'btn-link')} · ${ext('Google', 'https://ai.google.dev/gemini-api/terms', 'btn-link')}</p>
    </div>`;
  }

  let showSteps = false;
  function render() {
    root = document.getElementById('view-signin');
    if (!root) return;
    const local = !canSignIn()
      ? `<div class="notice warn">${K.icon('alert')}<div><b>Sign-in needs Karthik AI opened from a web address.</b> It can't work from a file. Start it with <code>python3 -m http.server 8080 --bind 127.0.0.1</code> and open <code>http://localhost:8080</code>.</div></div>`
      : onLoopbackIP()
        ? `<div class="notice">${K.icon('info')}<div><b>Tip:</b> Google's guide lists <code>http://localhost</code> for local testing, so for Google sign-in open <a href="http://localhost${location.port ? ':' + location.port : ''}${U.esc(location.pathname)}#signin">http://localhost${location.port ? ':' + location.port : ''}</a>. Each address keeps its own data: to move your chats and settings, make a backup (Connections → Backup) and restore it there. Backups never include API keys, so paste those again.</div></div>`
        : '';
    root.innerHTML = `<div class="page"><div class="page-inner">
      <div class="page-head"><div><h1>Sign in</h1><p>Sign in instead of copying API keys — or keep using keys in <a href="#connect">Connections</a>. Both work, side by side.</p></div></div>
      ${local}
      <div class="signin-grid">${orCard()}${googleCard()}${geminiCard()}${officialCard()}</div>
      ${showSteps && clientId() && !profile() ? `<div class="card" style="margin-top:16px"><h3>Google Client ID setup</h3>${googleSetupSteps()}</div>` : ''}
      <p class="hint" style="text-align:center;margin-top:20px">Prefer API keys? <a href="#connect">Connections</a> has every provider, including Claude, ChatGPT, Gemini, DeepSeek, Ollama and custom servers.</p>
    </div></div>`;
    wire();
  }
  function wire() {
    const page = root.firstElementChild;
    const q = (sel) => root.querySelector(sel);
    page.addEventListener('click', async (e) => {
      const c = e.target.closest('[data-copy]');
      if (c) { await U.copy(c.dataset.copy); U.toast('Copied', 'ok', 1200); }
    });
    // OpenRouter
    const go = q('#or-go');
    if (go) go.addEventListener('click', async () => {
      const lim = Number(q('#or-limit').value);
      if (q('#or-limit').value && !(lim > 0 && lim < 1000000)) { U.toast('Spending limit must be a positive number of dollars', 'warn'); return; }
      try { await startOpenRouter({ limit: lim ? Math.round(lim * 100) / 100 : 0, expiration: q('#or-exp').value }); } catch (err) { U.toast(err.message, 'error', 7000); }
    });
    const codeLink = q('#or-code');
    if (codeLink) codeLink.addEventListener('click', async () => {
      const lim = Number(q('#or-limit').value);
      try {
        await startOpenRouter({ limit: lim > 0 ? Math.round(lim * 100) / 100 : 0, expiration: q('#or-exp').value, codeMode: true });
        orCodeMode = true;
        render();
        const inp = q('#or-code-in');
        if (inp) inp.focus();
        U.toast('Sign in on the OpenRouter tab, copy the code it shows, and paste it here', 'info', 6000);
      } catch (err) { U.toast(err.message, 'error', 7000); }
    });
    const codeGo = q('#or-code-go');
    if (codeGo) {
      const finish = async () => {
        const v = q('#or-code-in').value.trim();
        if (!v) { U.toast('Paste the code first', 'warn'); return; }
        codeGo.disabled = true;
        try {
          const list = await exchangeOpenRouter(v);
          orCodeMode = false;
          U.toast(`Signed in with OpenRouter — ${list.length} models`, 'ok', 4000);
          changed();
        } catch (err) { codeGo.disabled = false; U.toast('OpenRouter sign-in failed: ' + err.message, 'error', 8000); }
      };
      codeGo.addEventListener('click', finish);
      q('#or-code-in').addEventListener('keydown', (e) => { if (e.key === 'Enter') { e.preventDefault(); finish(); } });
    }
    const orOut = q('[data-or-out]');
    if (orOut) orOut.addEventListener('click', signOutOpenRouter);
    const pickOr = q('[data-pick-or]');
    if (pickOr) pickOr.addEventListener('click', () => {
      const cur = K.chat.currentModel();
      if (cur && cur.provider === 'openrouter') return;
      const list = PR().models.chat('openrouter');
      const m = list.find((x) => /^anthropic\/claude.*sonnet/.test(x.id)) || list[0];
      if (m) K.chat.setModel({ provider: 'openrouter', id: m.id });
    });
    // Google
    const save = q('#g-client-save');
    save.addEventListener('click', () => {
      const v = q('#g-client').value.trim();
      if (v && !CLIENT_RE.test(v)) { U.toast('That doesn\'t look like a Google Client ID — it ends in .apps.googleusercontent.com', 'warn', 6000); return; }
      if (v) S.set('gclient', v); else S.del('gclient');
      idInitFor = '';
      tokenClient = null;
      if (!v) { S.del('profile'); if (geminiOn()) disconnectGemini(); }
      U.toast(v ? 'Client ID saved' : 'Client ID removed', 'ok', 1600);
      document.dispatchEvent(new CustomEvent('kai:keys'));
      changed();
      if (v) loadGis().catch(() => {});
    });
    const steps = q('#g-setup');
    if (steps) steps.addEventListener('click', () => { showSteps = !showSteps; render(); });
    const out = q('#g-out');
    if (out) out.addEventListener('click', signOut);
    const slot = q('#gsi-btn');
    if (slot && canSignIn()) renderGoogleButton(slot);
    else if (clientId() && canSignIn()) loadGis().catch(() => {});
    // Gemini
    const gmOn = q('#gm-on');
    if (gmOn) gmOn.addEventListener('click', () => connectGemini(q('#gm-project').value, gmOn));
    const gmRenew = q('#gm-renew');
    if (gmRenew) gmRenew.addEventListener('click', async () => {
      try { await requestToken(); U.toast('Google sign-in renewed', 'ok', 1800); } catch (err) { U.toast(err.message, 'error', 7000); }
      changed();
    });
    const gmOff = q('#gm-off');
    if (gmOff) gmOff.addEventListener('click', disconnectGemini);
    const proj = q('#gm-project');
    if (proj) proj.addEventListener('change', () => { const g = gem(); S.set('gemini.oauth', { on: g.on, project: proj.value.trim() }); });
  }

  /** Start-up: draw the profile, finish an OpenRouter redirect, and preload Google sign-in when it's set up
      (Google's pop-up must open straight from a click, so the library has to be ready beforehand). */
  async function init() {
    drawProfile();
    if (geminiOn() && canSignIn()) setTimeout(() => loadGis().catch(() => {}), 1200);
    await handleRedirect();
  }

  K.auth = {
    init, render, show: render, profile, clientId,
    geminiOn, geminiToken, geminiNeedsRenew, ensureGemini, readyFor, geminiAuthHeaders, showRenew, hideRenew, expire,
    startOpenRouter, exchangeOpenRouter, handleRedirect,
  };
  document.addEventListener('kai:models', () => {
    const sec = document.getElementById('sec-signin');
    if (root && root.isConnected && sec && !sec.hidden) render();
  });
})(window.KAI);
