/* Karthik AI — Connections (API keys, sign-up links) and Settings (preferences, privacy, backup). */
'use strict';
(function (K) {
  const U = K.util;
  const S = K.store;
  const PR = () => K.providers;
  let root = null;

  const VOICE_LANGS = [
    ['en-IN', 'English (India)'], ['hi-IN', 'Hindi'], ['en-US', 'English (US)'], ['en-GB', 'English (UK)'],
    ['bn-IN', 'Bengali'], ['gu-IN', 'Gujarati'], ['kn-IN', 'Kannada'], ['ml-IN', 'Malayalam'], ['mr-IN', 'Marathi'],
    ['pa-IN', 'Punjabi'], ['ta-IN', 'Tamil'], ['te-IN', 'Telugu'], ['ur-IN', 'Urdu'],
  ];
  const AUTH_ERR = /(api key not valid|invalid api key|incorrect api key|invalid x-api-key|authentication|unauthori[sz]ed|key was rejected)/i;

  function maskedKey(p) {
    const k = S.getKey(p);
    if (!k && p === 'google' && S.geminiOAuthOn()) return 'Using your Google sign-in instead of a key · <a href="#signin">Manage</a>';
    if (!k) return '';
    if (k === 'none') return 'No key (local server)';
    return `Saved key ending in …${U.esc(k.slice(-4))}`;
  }
  function modelsLine(p) {
    if (!S.hasKey(p)) return '';
    const c = PR().models.cache[p];
    if (!c) return 'Models not loaded yet — press Test.';
    const chat = PR().models.chat(p);
    const img = PR().models.image(p).length;
    const vid = PR().models.video(p).length;
    const bits = [`${chat.length} chat`];
    if (img) bits.push(`${img} image`);
    if (vid) bits.push(`${vid} video`);
    return `${bits.join(' · ')} models${chat[0] ? ` · e.g. ${U.esc(chat[0].name)}` : ''} · checked ${new Date(c.at).toLocaleString()}`;
  }
  function linkBtns(P) {
    const L = P.links;
    const out = [];
    if (L.signup) out.push([P.id === 'google' ? 'Create Google account' : P.optionalKey ? 'Download' : 'Sign up', L.signup]);
    if (L.keys) out.push(['Get API key', L.keys]);
    if (L.usage && L.usage !== L.signup) out.push(['Usage', L.usage]);
    if (L.billing) out.push(['Billing', L.billing]);
    if (L.pricing && L.pricing !== L.signup) out.push(['Pricing', L.pricing]);
    if (L.docs && L.docs !== L.signup) out.push(['Docs', L.docs]);
    if (L.app) out.push([`Open ${P.name} app`, L.app]);
    const seen = new Set();
    return out.filter(([, u]) => (seen.has(u) ? false : seen.add(u))).map(([l, u]) => `<a class="btn btn-sm btn-ghost" href="${u}" target="_blank" rel="noopener noreferrer">${U.esc(l)} ${K.icon('ext', 13)}</a>`).join('');
  }
  function providerCard(p) {
    const P = PR().PROVIDERS[p];
    const has = S.hasKey(p);
    // "Connected" only once the provider answered; a saved key that hasn't worked yet says so.
    const [tagCls, tagText] = !has ? ['', 'Not connected'] : PR().models.cache[p] ? ['ok', 'Connected'] : ['warn', 'Saved · not verified'];
    const url = (S.settings.baseUrls && S.settings.baseUrls[p]) || P.baseUrl || '';
    const local = /^(127\.0\.0\.1|localhost|\[::1\])$/.test(location.hostname);
    return `<div class="card pcard ${p}" id="pc-${p}" data-p="${p}">
      <div class="pcard-head"><span class="pdot ${p}"></span><div><h3>${U.esc(P.name)}</h3><span class="hint">${U.esc(P.company)}</span></div>
        <span class="tag ${tagCls}">${tagText}</span></div>
      <p class="sub">${U.esc(P.blurb)}</p>
      ${P.editableUrl ? `<div class="field" style="margin:0"><label for="url-${p}">Server URL</label><input class="input" id="url-${p}" data-url value="${U.esc(url)}" placeholder="${U.esc(P.baseUrl || 'https://api.example.com/v1')}" spellcheck="false" autocomplete="off"></div>` : ''}
      <div class="field" style="margin:0"><label for="key-${p}">${P.optionalKey ? 'API key (optional)' : 'API key'}</label>
        <div class="key-field"><input class="input" id="key-${p}" data-key type="password" autocomplete="off" spellcheck="false" placeholder="${has ? 'Paste a new key to replace the saved one' : U.esc(P.keyHint)}"><button class="icon-btn" data-eye aria-label="Show key" type="button">${K.icon('eye', 16)}</button></div>
        ${has ? `<span class="hint">${maskedKey(p)}</span>` : ''}</div>
      <div class="row" style="gap:6px"><button class="btn btn-sm btn-primary" data-save>${K.icon('check', 15)} ${has ? 'Save & test' : 'Save & connect'}</button>
        ${has ? `<button class="btn btn-sm" data-test>${K.icon('refresh', 15)} Test & reload models</button>` : ''}${S.getKey(p) ? `<button class="btn btn-sm btn-danger" data-remove>${K.icon('trash', 15)} Remove</button>` : ''}</div>
      <div class="models-line" data-models>${modelsLine(p)}</div>
      ${p === 'ollama' && !local && location.protocol.startsWith('http') ? `<div class="cmd-label">Allow this page in Ollama (macOS / Linux terminal)</div><div class="cmd"><code>OLLAMA_ORIGINS="${U.esc(location.origin)}" ollama serve</code><button class="mini" data-copy='OLLAMA_ORIGINS="${U.esc(location.origin)}" ollama serve'>${K.icon('copy', 14)} Copy</button></div>` : ''}
      <div class="links">${linkBtns(P)}</div>
      <p class="hint" style="margin:0">${U.esc(P.subNote)}${P.links.usageHint ? ' ' + U.esc(P.links.usageHint) : ''}</p>
    </div>`;
  }

  function render() {
    root = document.getElementById('view-connect');
    if (!root) return;
    const Pv = PR();
    const s = S.settings;
    const G = Pv.PROVIDERS.google.links;
    root.innerHTML = `<div class="page"><div class="page-inner">
      <div class="page-head"><div><h1>Connections</h1><p>Connect your AIs with API keys. Keys stay in this browser and go only to that company's official API.</p></div></div>
      <div class="notice">${K.icon('info')}<div><b>Why API keys and not your Pro / Plus login?</b> Claude Pro, ChatGPT Plus / Pro and Gemini app plans work only inside their own apps — the companies don't let other apps sign in with them. Apps like Karthik AI use an <b>API key</b> from each company's developer site, billed separately (pay as you go; Gemini and OpenRouter have free options). Your plans still work in the official tools — see <a href="#agents">Agents & Apps</a>.
        Sources: <a href="https://support.claude.com/en/articles/9876003" target="_blank" rel="noopener noreferrer">Anthropic</a> · <a href="https://help.openai.com/en/articles/8156019" target="_blank" rel="noopener noreferrer">OpenAI</a> · <a href="https://ai.google.dev/gemini-api/terms" target="_blank" rel="noopener noreferrer">Google</a></div></div>
      <div class="notice info" style="margin-top:12px">${K.icon('key')}<div><b>Prefer signing in to copying keys?</b> On the <a href="#signin">Sign in</a> page, one OpenRouter sign-in gives you Claude, GPT and Gemini models, and Gemini can run on your Google account. Keys below keep working side by side.
        <div style="margin-top:8px"><a class="btn btn-sm" href="#signin">${K.icon('user', 15)} Open Sign in</a></div></div></div>

      <div class="card gcta">
        <div class="gcta-head"><span class="glogo" aria-hidden="true">G</span><div><h3>Start free with Gemini — 3 steps</h3><p class="card-sub" style="margin:0">The Gemini API has a free tier, so it's the quickest way to try Karthik AI.</p></div></div>
        <ol class="steps">
          <li><div><b>Create or sign in to your Google account</b><div class="row" style="gap:6px;margin-top:8px">
            <a class="btn google-btn" href="${G.signup}" target="_blank" rel="noopener noreferrer"><span class="g-mark" aria-hidden="true">G</span> Sign up with Google</a>
            <a class="btn btn-sm btn-ghost" href="https://accounts.google.com/" target="_blank" rel="noopener noreferrer">I already have one — sign in ${K.icon('ext', 13)}</a></div></div></li>
          <li><div><b>Open Google AI Studio and create an API key</b><div class="row" style="gap:6px;margin-top:8px">
            <a class="btn btn-sm btn-primary" href="${G.keys}" target="_blank" rel="noopener noreferrer">${K.icon('key', 15)} Get my Gemini API key ${K.icon('ext', 13)}</a></div></div></li>
          <li><div><b>Paste the key in the Gemini card below</b> and press <i>Save &amp; connect</i>.<div class="row" style="gap:6px;margin-top:8px"><button class="btn btn-sm" data-jump="google">${K.icon('chevDown', 15)} Take me there</button></div></div></li>
        </ol>
        <p class="hint" style="margin:12px 0 0">On the free tier Google's terms let it use your prompts and answers to improve its products, so don't send private data — or turn on billing for the paid tier. <a href="${G.terms}" target="_blank" rel="noopener noreferrer">Terms</a> · <a href="${G.limits}" target="_blank" rel="noopener noreferrer">Free-tier limits</a> · <a href="${G.pricing}" target="_blank" rel="noopener noreferrer">Pricing</a></p>
      </div>

      <h2 class="section-title">Main AIs</h2>
      <div class="provider-grid">${Pv.MAIN.map(providerCard).join('')}</div>
      <h2 class="section-title">More AIs — low-cost, free & open-source options</h2>
      <div class="provider-grid">${Pv.ORDER.filter((p) => !Pv.MAIN.includes(p)).map(providerCard).join('')}</div>

      <h2 class="section-title">Settings</h2>
      <div class="sett-grid">
        <div class="card"><h3>Preferences</h3><p class="card-sub">Saved in this browser.</p>
          <div class="field"><label for="set-name">Your name</label><input class="input" id="set-name" value="${U.esc(s.userName)}" placeholder="e.g. Karthik"></div>
          <div class="field"><span class="lbl">Theme</span><div class="seg" id="set-theme">${[['dark', 'Dark'], ['light', 'Light'], ['system', 'System']].map(([v, l]) => `<button data-theme="${v}" class="${s.theme === v ? 'on' : ''}">${l}</button>`).join('')}</div></div>
          <div class="field"><label for="set-voice">Voice typing language</label><select class="input select" id="set-voice">${VOICE_LANGS.map(([v, l]) => `<option value="${v}" ${s.voiceLang === v ? 'selected' : ''}>${l}</option>`).join('')}</select></div>
          <div class="grid grid-2" style="gap:12px">
            <div class="field"><label for="set-max">Longest answer (tokens)</label><input class="input" id="set-max" type="number" min="256" max="128000" step="256" value="${s.maxTokens}"></div>
            <div class="field"><label for="set-ctx">Past messages sent</label><input class="input" id="set-ctx" type="number" min="2" max="200" value="${s.contextMessages}"></div>
          </div>
          <label class="check"><input type="checkbox" id="set-enter" ${s.sendOnEnter ? 'checked' : ''}> Send with Enter (Shift+Enter for a new line)</label>
        </div>
        <div class="card"><h3>Privacy & keys</h3><p class="card-sub">Karthik AI has no server of its own and no tracking.</p>
          <ul class="mini-list">
            <li><b>API keys</b> are stored only in this browser and sent only to that provider's official API address.</li>
            <li><b>Chats, images and videos</b> are stored in this browser (IndexedDB). Clearing site data deletes them.</li>
            <li><b>What you send</b> (messages, files) goes only to the AI you are using, under that company's terms.</li>
            <li>Backups never include your API keys.</li>
          </ul>
          <label class="check" style="margin-top:6px"><input type="checkbox" id="set-remember" ${s.rememberKeys ? 'checked' : ''}> Remember API keys on this device</label>
          <p class="hint" style="margin:6px 0 0">Turn this off on a shared computer: keys are then forgotten when you close the tab.</p>
        </div>
        <div class="card"><h3>Backup</h3><p class="card-sub">Move your chats, prompts, skills and images to another browser.</p>
          <div class="row" style="gap:8px"><button class="btn btn-sm" id="set-export">${K.icon('download', 15)} Download backup</button><button class="btn btn-sm" id="set-import">${K.icon('upload', 15)} Restore backup</button></div>
          <p class="hint" style="margin:8px 0 0">Video clips are not included (they can be very large) — download the ones you want to keep.</p></div>
        <div class="card"><h3>Clean up</h3><p class="card-sub">These can't be undone.</p>
          <div class="row" style="gap:8px"><button class="btn btn-sm btn-danger" data-clear="chats">Delete all chats</button><button class="btn btn-sm btn-danger" data-clear="gallery">Delete all images</button><button class="btn btn-sm btn-danger" data-clear="videos">Delete all clips</button></div>
          <button class="btn btn-sm btn-danger" id="set-reset" style="margin-top:10px">${K.icon('alert', 15)} Reset everything (keys too)</button></div>
      </div>
      <p class="hint" style="margin-top:22px;text-align:center">Karthik AI · runs entirely in your browser · <a href="#agents">Agents & Apps</a> · <a href="#usage">Usage & Limits</a></p>
    </div></div>`;
    wire();
    const f = S.get('focusProvider');
    if (f) {
      S.del('focusProvider');
      setTimeout(() => jumpTo(f), 80);
    }
  }
  function jumpTo(p) {
    const card = root && root.querySelector(`#pc-${p}`);
    if (!card) return;
    card.scrollIntoView({ behavior: 'smooth', block: 'center' });
    card.classList.remove('flash');
    void card.offsetWidth;
    card.classList.add('flash');
    const inp = card.querySelector('[data-key]');
    if (inp && !S.hasKey(p)) setTimeout(() => inp.focus({ preventScroll: true }), 350);
  }

  function wire() {
    const page = root.firstElementChild;
    page.addEventListener('click', async (e) => {
      const jump = e.target.closest('[data-jump]');
      if (jump) { jumpTo(jump.dataset.jump); return; }
      const copy = e.target.closest('[data-copy]');
      if (copy) { await U.copy(copy.dataset.copy); U.toast('Copied', 'ok', 1200); return; }
      const card = e.target.closest('.pcard');
      if (!card) return;
      const p = card.dataset.p;
      if (e.target.closest('[data-eye]')) {
        const inp = card.querySelector('[data-key]');
        const show = inp.type === 'password';
        inp.type = show ? 'text' : 'password';
        e.target.closest('[data-eye]').innerHTML = K.icon(show ? 'eyeOff' : 'eye', 16);
        return;
      }
      if (e.target.closest('[data-save]')) save(p, card, e.target.closest('[data-save]'));
      if (e.target.closest('[data-test]')) save(p, card, e.target.closest('[data-test]'), true);
      if (e.target.closest('[data-remove]')) removeKey(p);
    });
    page.addEventListener('keydown', (e) => {
      if (e.key === 'Enter' && e.target.matches('[data-key], [data-url]')) {
        e.preventDefault();
        const card = e.target.closest('.pcard');
        save(card.dataset.p, card, card.querySelector('[data-save]'));
      }
    });
    const s = S.settings;
    const q = (id) => root.querySelector(id);
    q('#set-name').addEventListener('change', (e) => { s.userName = e.target.value.trim().slice(0, 60); S.saveSettings(); document.dispatchEvent(new CustomEvent('kai:keys')); });
    q('#set-theme').addEventListener('click', (e) => {
      const b = e.target.closest('[data-theme]');
      if (!b) return;
      s.theme = b.dataset.theme;
      S.saveSettings();
      K.app && K.app.applyTheme();
      q('#set-theme').querySelectorAll('button').forEach((x) => x.classList.toggle('on', x === b));
    });
    q('#set-voice').addEventListener('change', (e) => { s.voiceLang = e.target.value; S.saveSettings(); });
    q('#set-max').addEventListener('change', (e) => { s.maxTokens = U.clamp(Math.round(Number(e.target.value) || 8192), 256, 128000); e.target.value = s.maxTokens; S.saveSettings(); });
    q('#set-ctx').addEventListener('change', (e) => { s.contextMessages = U.clamp(Math.round(Number(e.target.value) || 40), 2, 200); e.target.value = s.contextMessages; S.saveSettings(); });
    q('#set-enter').addEventListener('change', (e) => { s.sendOnEnter = e.target.checked; S.saveSettings(); });
    q('#set-remember').addEventListener('change', (e) => {
      s.rememberKeys = e.target.checked;
      S.saveSettings();
      S.migrateKeys();
      U.toast(s.rememberKeys ? 'Keys will be remembered on this device' : 'Keys will be forgotten when you close this tab', 'ok', 2600);
    });
    q('#set-export').addEventListener('click', async () => {
      try {
        const data = await S.exportAll();
        U.download(new Blob([JSON.stringify(data)], { type: 'application/json' }), `karthik-ai-backup-${U.dayKey()}.json`);
      } catch (err) { U.toast(err.message, 'error'); }
    });
    q('#set-import').addEventListener('click', () => {
      const inp = Object.assign(document.createElement('input'), { type: 'file', accept: 'application/json,.json', hidden: true });
      inp.addEventListener('change', async () => {
        const f = inp.files[0];
        inp.remove();
        if (!f) return;
        try {
          const data = JSON.parse(await U.readText(f));
          if (!(await U.confirm('Restore this backup? It adds its chats and images and replaces your settings, prompts and skills.', { ok: 'Restore' }))) return;
          await S.importAll(data);
          U.toast('Backup restored — reloading…', 'ok', 1800);
          setTimeout(() => location.reload(), 900);
        } catch (err) { U.toast(err.message || 'That file could not be read', 'error', 6000); }
      });
      document.body.appendChild(inp);
      inp.click();
    });
    root.querySelectorAll('[data-clear]').forEach((b) => b.addEventListener('click', async () => {
      const what = { chats: 'all chats', gallery: 'all images in Image Studio', videos: 'all saved video clips' }[b.dataset.clear];
      if (!(await U.confirm(`Delete ${what}? This can't be undone.`, { ok: 'Delete', danger: true }))) return;
      try { await S.db.clear(b.dataset.clear); } catch (err) { /* ignore */ }
      U.toast('Deleted — reloading…', 'ok', 1500);
      setTimeout(() => location.reload(), 700);
    }));
    q('#set-reset').addEventListener('click', async () => {
      if (!(await U.confirm('Reset Karthik AI? This deletes your API keys, chats, images, clips, prompts and settings from this browser.', { ok: 'Reset everything', danger: true }))) return;
      try {
        for (const store of ['chats', 'gallery', 'videos']) await S.db.clear(store);
        [localStorage, sessionStorage].forEach((st) => {
          for (let i = st.length - 1; i >= 0; i--) { const k = st.key(i); if (k && k.startsWith('kai.')) st.removeItem(k); }
        });
      } catch (err) { /* ignore */ }
      location.hash = '#chat';
      location.reload();
    });
  }

  async function save(p, card, btn, testOnly) {
    const P = PR().PROVIDERS[p];
    const input = card.querySelector('[data-key]');
    const urlIn = card.querySelector('[data-url]');
    if (urlIn) {
      const url = urlIn.value.trim().replace(/\/+$/, '');
      if (url && !/^https?:\/\/[^\s/]+/i.test(url)) { U.toast('The server URL must start with http:// or https://', 'warn'); urlIn.focus(); return; }
      if (p === 'custom' && !url) { U.toast('Enter the server URL first (for example https://api.groq.com/openai/v1)', 'warn', 5000); urlIn.focus(); return; }
      const urls = Object.assign({}, S.settings.baseUrls);
      if (url && url !== P.baseUrl) urls[p] = url; else delete urls[p];
      S.settings.baseUrls = urls;
      S.saveSettings();
    }
    let key = testOnly ? '' : input.value.trim();
    if (/\s/.test(key)) { U.toast('That key contains spaces — copy it again from the provider site', 'warn', 5000); return; }
    if (!key) {
      if (S.hasKey(p)) key = S.getKey(p);
      else if (P.optionalKey) key = 'none';
      else { U.toast(`Paste your ${P.name} API key first`, 'warn'); input.focus(); return; }
    }
    const prev = S.getKey(p);
    const label = btn.innerHTML;
    btn.disabled = true;
    btn.innerHTML = `${K.icon('refresh', 15)} Testing…`;
    S.setKey(p, key);
    try {
      const list = await PR().models.refresh(p);
      U.toast(`${P.name} connected — ${list.length} models available to your key`, 'ok', 3500);
      document.dispatchEvent(new CustomEvent('kai:keys'));
      render();
      const c = root.querySelector(`#pc-${p}`);
      if (c) { c.classList.add('flash'); }
    } catch (e) {
      const authFail = e.status === 401 || (e.status === 403 && p !== 'google') || AUTH_ERR.test(e.message || '');
      if (authFail && !testOnly) {
        S.setKey(p, prev);
        U.toast(`${P.name} rejected this key. ${e.message}`, 'error', 9000);
      } else if (authFail) {
        U.toast(e.message, 'error', 9000);
      } else {
        U.toast(`Saved, but the test didn't work: ${e.message}`, 'warn', 9000);
        if (key !== prev) PR().models.clear(p); // the old model list belonged to the old key
        document.dispatchEvent(new CustomEvent('kai:keys'));
        render();
        card = root.querySelector(`#pc-${p}`) || card;
      }
      btn.disabled = false;
      btn.innerHTML = label;
      const ml = card.querySelector('[data-models]');
      if (ml) ml.innerHTML = `<span style="color:var(--danger)">${U.esc(e.message)}</span>`;
    }
  }
  async function removeKey(p) {
    const P = PR().PROVIDERS[p];
    if (!(await U.confirm(`Remove your ${P.name} key from this browser?`, { ok: 'Remove', danger: true }))) return;
    const keepSignIn = p === 'google' && S.geminiOAuthOn(); // Gemini can keep running on Google sign-in
    S.setKey(p, '');
    if (!keepSignIn) {
      PR().models.clear(p);
      if (S.settings.model && S.settings.model.provider === p) { S.settings.model = null; S.saveSettings(); }
    }
    document.dispatchEvent(new CustomEvent('kai:keys'));
    render();
    U.toast(keepSignIn ? 'Gemini API key removed — Gemini keeps working with your Google sign-in' : `${P.name} disconnected`, 'ok', 2600);
  }

  K.settings = { render, show: render, jumpTo };
})(window.KAI);
