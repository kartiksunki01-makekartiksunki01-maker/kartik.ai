/* Karthik AI — chat: model switcher, streaming answers, versions, AI Council, skills, composer. */
'use strict';
(function (K) {
  const U = K.util;
  const S = K.store;
  const PR = () => K.providers;

  let chats = [];
  let chat = null;
  const controllers = new Set();
  let streaming = false;
  let councilOn = !!S.settings.councilOn;
  let renderQueued = new Set();
  let rafId = 0;
  let undoMagic = null;
  let els = {};

  /* ---------- models ---------- */
  const modelName = (p, id) => {
    const m = PR().models.find(p, id);
    return m ? m.name : id;
  };
  function currentModel() {
    const s = S.settings.model;
    if (s && S.hasKey(s.provider)) return s;
    for (const p of PR().ORDER) {
      if (!S.hasKey(p)) continue;
      const d = PR().models.pickDefault(p);
      if (d) {
        S.settings.model = { provider: p, id: d.id };
        S.saveSettings();
        return S.settings.model;
      }
    }
    return null;
  }
  function setModel(m) {
    S.settings.model = { provider: m.provider, id: m.id };
    S.saveSettings();
    updateHeader();
  }
  function councilModels() {
    const pick = (S.settings.council || []).filter((m) => S.hasKey(m.provider) && PR().models.find(m.provider, m.id));
    if (pick.length >= 2) return pick.slice(0, 4);
    const out = [];
    const cur = currentModel();
    if (cur) out.push(cur);
    for (const p of PR().ORDER) {
      if (out.length >= 3) break;
      if (!S.hasKey(p) || out.some((m) => m.provider === p)) continue;
      const d = PR().models.pickDefault(p);
      if (d) out.push({ provider: p, id: d.id });
    }
    return out;
  }

  // OpenRouter lists hundreds of models: show Claude, GPT and Gemini first (newest first inside each family).
  const orFamily = (id) => (/^anthropic\//.test(id) ? 0 : /^openai\//.test(id) ? 1 : /^google\//.test(id) ? 2 : 3);
  /** Model picker popover. onPick receives {provider, id}. */
  function openModelPicker(anchor, { onPick, selected, multi = false, chosen = [] } = {}) {
    const P = PR().PROVIDERS;
    const box = U.el(`<div><div class="mp-search"><input placeholder="Search models…" aria-label="Search models"><button class="icon-btn" data-refresh title="Reload model lists">${K.icon('refresh', 16)}</button></div><div class="mp-list"></div>${multi ? '<div class="mp-connect hint">Pick 2–4 models. The current chat model writes the final synthesis.</div>' : ''}</div>`);
    const list = box.querySelector('.mp-list');
    const picked = chosen.map((m) => m.provider + '|' + m.id);
    const draw = (q = '') => {
      q = q.toLowerCase();
      let html = '';
      for (const p of PR().ORDER) {
        const connected = S.hasKey(p);
        if (!connected) {
          if (PR().MAIN.includes(p) && !q) html += `<div class="menu-title"><span class="pdot ${p}"></span>${P[p].name}</div><a class="menu-item" href="#connect" data-close>${K.icon('plug')}<span>Connect ${P[p].name}<small>${p === 'google' ? 'API key or Google sign-in' : 'Add an API key in Connections'}</small></span></a>`;
          continue;
        }
        let ms = PR().models.chat(p).filter((m) => !q || (m.name + ' ' + m.id).toLowerCase().includes(q));
        if (p === 'openrouter' && !q) ms = ms.map((m, i) => [m, i]).sort((a, b) => orFamily(a[0].id) - orFamily(b[0].id) || a[1] - b[1]).map((x) => x[0]);
        if (!ms.length && q) continue;
        html += `<div class="menu-title"><span class="pdot ${p}"></span>${P[p].name}<span style="margin-left:auto">${ms.length}</span></div>`;
        if (!PR().models.chat(p).length) {
          html += `<button class="menu-item" data-load="${p}">${K.icon('refresh')}<span>Load ${P[p].name} models</span></button>`;
          continue;
        }
        html += ms.slice(0, q ? 80 : 40).map((m) => {
          const key = p + '|' + m.id;
          const sel = multi ? picked.includes(key) : selected && selected.provider === p && selected.id === m.id;
          return `<button class="model-item ${sel ? 'sel' : ''}" data-p="${p}" data-id="${U.esc(m.id)}">
            ${multi ? `<input type="checkbox" tabindex="-1" ${sel ? 'checked' : ''} style="accent-color:var(--accent)">` : `<span class="pdot ${p}"></span>`}
            <span class="mi-text"><span class="mi-name">${U.esc(m.name)}</span><span class="mi-id">${U.esc(m.id)}</span></span>
            ${m.free ? '<span class="tag ok">FREE</span>' : ''}${PR().models.isNew(m) ? '<span class="tag new">NEW</span>' : ''}${sel && !multi ? K.icon('check', 16) : ''}</button>`;
        }).join('');
        if (!q && ms.length > 40) html += `<div class="mp-connect">+${ms.length - 40} more — type to search</div>`;
      }
      list.innerHTML = html || '<div class="mp-connect">No models match. Connect an AI in Connections.</div>';
    };
    draw();
    const pop = U.popover(anchor, box, { className: 'model-pop' });
    const inp = box.querySelector('input');
    setTimeout(() => inp.focus(), 30);
    inp.addEventListener('input', () => { draw(inp.value); pop.place(); });
    box.querySelector('[data-refresh]').addEventListener('click', async () => {
      const ps = PR().ORDER.filter((p) => S.hasKey(p));
      list.innerHTML = '<div class="mp-connect">Loading the newest model lists…</div>';
      await Promise.allSettled(ps.map((p) => PR().models.refresh(p).catch((e) => U.toast(e.message, 'error', 6000))));
      draw(inp.value);
    });
    list.addEventListener('click', async (e) => {
      if (e.target.closest('[data-close]')) { pop.close(); return; }
      const ld = e.target.closest('[data-load]');
      if (ld) {
        ld.disabled = true;
        try { await PR().models.refresh(ld.dataset.load); } catch (err) { U.toast(err.message, 'error', 6000); }
        draw(inp.value);
        return;
      }
      const b = e.target.closest('.model-item');
      if (!b) return;
      const m = { provider: b.dataset.p, id: b.dataset.id };
      if (multi) {
        const key = m.provider + '|' + m.id;
        const i = picked.indexOf(key);
        if (i >= 0) picked.splice(i, 1);
        else if (picked.length < 4) picked.push(key);
        else U.toast('Up to 4 council members', 'warn', 1800);
        onPick(picked.map((k) => { const [provider, ...r] = k.split('|'); return { provider, id: r.join('|') }; }));
        draw(inp.value);
        return;
      }
      pop.close();
      onPick(m);
    });
    return pop;
  }

  /* ---------- storage ---------- */
  async function loadChats() {
    try { chats = (await S.db.all('chats')) || []; } catch (e) { chats = []; }
    chats.sort((a, b) => b.updated - a.updated);
  }
  async function saveChat() {
    if (!chat) return;
    chat.updated = Date.now();
    if (!chats.includes(chat)) chats.unshift(chat);
    chats.sort((a, b) => b.updated - a.updated);
    try {
      await S.db.put('chats', JSON.parse(JSON.stringify(chat, (k, v) => (k === 'streaming' ? undefined : v))));
    } catch (e) { U.toast('Could not save this chat (browser storage may be full).', 'error'); }
    renderList();
  }
  function newChat() {
    stopAll();
    chat = null;
    renderMessages();
    renderList();
    if (location.hash !== '#chat') location.hash = '#chat';
    setTimeout(() => els.ta && els.ta.focus(), 50);
  }
  function openChat(id) {
    stopAll();
    chat = chats.find((c) => c.id === id) || null;
    renderMessages(true);
    renderList();
    if (location.hash !== '#chat') location.hash = '#chat';
    document.dispatchEvent(new CustomEvent('kai:navclose'));
  }
  async function deleteChat(id) {
    const c = chats.find((x) => x.id === id);
    if (!c || !(await U.confirm(`Delete "${c.title}"?`, { ok: 'Delete', danger: true }))) return;
    chats = chats.filter((x) => x.id !== id);
    try { await S.db.del('chats', id); } catch (e) { /* ignore */ }
    if (chat && chat.id === id) { chat = null; renderMessages(); }
    renderList();
  }

  /* ---------- sidebar list ---------- */
  function renderList() {
    const box = document.getElementById('chat-list');
    if (!box) return;
    const q = (document.getElementById('chat-search') || {}).value || '';
    const items = chats.filter((c) => !q || (c.title || '').toLowerCase().includes(q.toLowerCase()));
    if (!items.length) { box.innerHTML = `<div class="empty-note">${q ? 'No chats match.' : 'Your chats will appear here.'}</div>`; return; }
    const now = new Date();
    const start = new Date(now.getFullYear(), now.getMonth(), now.getDate()).getTime();
    const group = (t) => (t >= start ? 'Today' : t >= start - 864e5 ? 'Yesterday' : t >= start - 7 * 864e5 ? 'Previous 7 days' : 'Older');
    let last = '';
    box.innerHTML = items.map((c) => {
      const g = group(c.updated);
      const head = g !== last ? `<div class="chat-group">${g}</div>` : '';
      last = g;
      return `${head}<div class="chat-item ${chat && chat.id === c.id ? 'active' : ''}" role="button" tabindex="0" data-open="${c.id}"><span>${U.esc(c.title || 'New chat')}</span><button class="del" data-del="${c.id}" aria-label="Delete chat">${K.icon('trash', 14)}</button></div>`;
    }).join('');
  }

  /* ---------- rendering ---------- */
  function activeText(m) {
    const v = m.versions && m.versions[m.active];
    return v && !v.error ? v.text : '';
  }
  function userHTML(m, isLast) {
    const atts = (m.attachments || []).map((a) => (a.kind === 'image' && a.data
      ? `<img class="att-img" src="data:${U.esc(a.mime)};base64,${a.data}" alt="${U.esc(a.name)}">`
      : `<div class="att-card">${a.thumb ? `<img src="${a.thumb}" alt="">` : `<span class="ai">${K.icon(K.attach.iconFor(a.kind), 18)}</span>`}<div><span class="nm">${U.esc(a.name)}</span><span class="sz">${U.esc(K.attach.describe(a))}</span></div></div>`)).join('');
    return `<div class="msg user" data-id="${m.id}"><div class="col">${atts ? `<div class="att-row">${atts}</div>` : ''}${m.text ? `<div class="bubble">${U.esc(m.text)}</div>` : ''}
      <div class="msg-meta"><div class="msg-actions"><button class="mini" data-act="copy-user" title="Copy">${K.icon('copy', 14)}</button>${isLast && !streaming ? `<button class="mini" data-act="edit-last" title="Edit and resend">${K.icon('pencil', 14)} Edit</button>` : ''}</div></div></div></div>`;
  }
  function stopNote(stop) {
    const s = String(stop);
    if (/^(max_tokens|max_output_tokens|length|MAX_TOKENS)$/.test(s)) return 'The answer hit the length limit and stopped. Ask "continue" to get the rest, or raise "Longest answer" in Connections → Settings.';
    if (/(refusal|safety|content_filter|prohibited|blocklist|recitation|spii)/i.test(s)) return `The model stopped this answer (${U.esc(s)}).`;
    return `The answer ended early (${U.esc(s)}). Ask "continue" to get the rest.`;
  }
  function assistantHTML(m, isLast) {
    const v = m.versions[m.active] || { text: '', streaming: true };
    const P = PR().PROVIDERS[v.provider] || { name: v.provider || 'AI', letter: 'K' };
    const synth = v.label === 'Synthesis';
    let body;
    if (v.error && !v.text) body = `<div class="msg-error"><b>Couldn't get an answer.</b> ${U.esc(v.error)}</div>`;
    else if (v.text) body = `<div class="md">${K.md.render(v.text)}</div>${v.error ? `<div class="msg-error">${U.esc(v.error)}</div>` : ''}`;
    else body = '<div class="typing" aria-label="Thinking"><i></i><i></i><i></i></div>';
    if (v.stop && !v.streaming && v.text) body += `<div class="hint" style="margin-top:6px">${stopNote(v.stop)}</div>`;
    const n = m.versions.length;
    const pending = m.versions.filter((x) => x.streaming).length;
    const tokens = v.usage ? `<span>${U.fmtNum(v.usage.input)} in · ${U.fmtNum(v.usage.output)} out</span>` : '';
    return `<div class="msg assistant" data-id="${m.id}">
      <div class="avatar ${synth ? 'council' : v.provider}" title="${U.esc(P.name)}">${synth ? 'K' : U.esc(P.letter || 'A')}</div>
      <div class="col">${body}
        <div class="msg-meta">
          <span class="who">${synth ? 'Council synthesis' : U.esc(P.name)} · ${U.esc(modelName(v.provider, v.model))}</span>
          ${m.council ? `<span class="tag new">Council${pending ? ` · ${pending} thinking` : ''}</span>` : ''}
          ${n > 1 ? `<span class="vnav"><button class="mini" data-act="vprev" aria-label="Previous version">${K.icon('chevLeft', 14)}</button>${m.active + 1}/${n}<button class="mini" data-act="vnext" aria-label="Next version">${K.icon('chevRight', 14)}</button></span>` : ''}
          ${tokens}
          <span class="msg-actions">
            ${v.text ? `<button class="mini" data-act="copy" title="Copy answer">${K.icon('copy', 14)}</button>` : ''}
            ${v.text ? `<button class="mini" data-act="speak" title="Read aloud">${K.icon('volume', 14)}</button>` : ''}
            ${isLast && !streaming ? `<button class="mini" data-act="regen" title="Regenerate">${K.icon('refresh', 14)}</button><button class="mini" data-act="other" title="Ask another model">${K.icon('layers', 14)} Ask another AI</button>` : ''}
          </span></div></div></div>`;
  }
  function msgHTML(m, i, arr) {
    const isLast = i === arr.length - 1 || (m.role === 'user' && i === arr.length - 2);
    return m.role === 'user' ? userHTML(m, isLast) : assistantHTML(m, i === arr.length - 1);
  }
  function nearBottom() {
    const b = els.msgs;
    return b.scrollHeight - b.scrollTop - b.clientHeight < 140;
  }
  function scrollBottom() { els.msgs.scrollTop = els.msgs.scrollHeight; }

  function renderMessages(jump) {
    if (!els.msgs) return;
    if (!chat || !chat.messages.length) { renderWelcome(); updateHeader(); return; }
    els.msgs.innerHTML = `<div class="msgs-inner">${chat.messages.map(msgHTML).join('')}</div>`;
    if (jump !== false) scrollBottom();
    updateHeader();
  }
  function renderMsg(m) {
    if (!chat) return;
    const arr = chat.messages;
    const i = arr.indexOf(m);
    const el = els.msgs.querySelector(`[data-id="${m.id}"]`);
    if (!el || i < 0) { renderMessages(); return; }
    const stick = nearBottom();
    el.outerHTML = msgHTML(m, i, arr);
    if (i === arr.length - 1 && arr[i - 1] && arr[i - 1].role === 'user') {
      const ue = els.msgs.querySelector(`[data-id="${arr[i - 1].id}"]`);
      if (ue) ue.outerHTML = msgHTML(arr[i - 1], i - 1, arr);
    }
    if (stick) scrollBottom();
  }
  function scheduleRender(m) {
    renderQueued.add(m);
    if (rafId) return;
    rafId = requestAnimationFrame(() => {
      rafId = 0;
      const q = [...renderQueued];
      renderQueued = new Set();
      q.forEach(renderMsg);
    });
  }

  function renderWelcome() {
    const P = PR().PROVIDERS;
    const anyKey = PR().ORDER.some((p) => S.hasKey(p));
    const name = S.settings.userName ? `, ${U.esc(S.settings.userName)}` : '';
    const tiles = PR().MAIN.map((p) => `<div class="ptile ${p === 'google' ? 'feature' : ''}">
      <div class="ptile-head"><span class="pdot ${p}"></span>${P[p].name}${p === 'google' ? '<span class="tag ok" style="margin-left:auto">Free tier</span>' : ''}</div>
      <p>${U.esc(P[p].blurb)}</p>
      <div class="row"><a class="btn btn-sm btn-primary" href="#connect" data-focus="${p}">Connect</a><a class="btn btn-sm btn-ghost" href="${P[p].links.signup}" target="_blank" rel="noopener noreferrer">Sign up ${K.icon('ext', 13)}</a></div></div>`).join('');
    const sugg = [
      ['YouTube script in Hinglish', 'Hooks, B-roll notes and chapters', 'Write a 6-minute YouTube video script in Hinglish about {{topic}}. Give 3 hook options first, add B-roll notes and chapter timestamps, and end with a CTA.'],
      ['Build me a web app', 'Complete code you can preview here', 'Build a complete, beautiful {{app idea}} as a single HTML file with modern CSS and vanilla JavaScript. Make it responsive.'],
      ['Plan a cinematic AI video', 'Shot list + Gemini Omni / Flow prompts', 'Plan a 30-second cinematic AI video about {{idea}}: a 5-shot list with camera moves, lighting, sound, and a ready-to-paste prompt for each shot (for Gemini Omni Flash or Google Flow).'],
      ['Explain anything simply', 'Step by step, with examples', 'Explain {{topic}} to me like I am 15, step by step with simple examples, then quiz me with 3 questions.'],
    ];
    els.msgs.innerHTML = `<div class="welcome">
      <h1>${anyKey ? `Namaste${name}! <span class="hl">What shall we create?</span>` : 'Welcome to <span class="hl">Karthik AI</span>'}</h1>
      <p>${anyKey ? 'Chat with any connected AI, switch models mid-conversation, attach files, photos, video or your camera, or turn on AI Council to get several AIs to answer and merge the best result.'
        : 'One place for Claude, ChatGPT, Gemini, DeepSeek, free open-source models and more. Connect at least one AI to start — Gemini has a free tier.'}</p>
      ${anyKey ? '' : `<div class="notice" style="margin-bottom:6px">${K.icon('info')}<div><b>Subscriptions vs API keys:</b> Claude Pro, ChatGPT Plus and Gemini app plans only work inside their own apps. Apps like this one connect with an API key from each company's developer site, or with a sign-in on the <a href="#signin">Sign in</a> page (separate pay-as-you-go billing; Gemini and OpenRouter have free options).</div></div>
      <div class="row signin-cta"><a class="btn btn-primary" href="#signin">${K.icon('key', 16)} Sign in instead of copying keys</a><span class="hint">One OpenRouter sign-in covers Claude, GPT and Gemini models · Gemini can also use your Google account</span></div>
      <div class="connect-tiles">${tiles}</div>`}
      <div class="suggest-grid">${sugg.map((s) => `<button class="suggest" data-suggest="${U.esc(s[2])}"><b>${U.esc(s[0])}</b><span>${U.esc(s[1])}</span></button>`).join('')}</div>
    </div>`;
  }

  /* ---------- header ---------- */
  function updateHeader() {
    if (!els.modelBtn) return;
    const m = currentModel();
    els.modelBtn.innerHTML = m
      ? `<span class="pdot ${m.provider}"></span><span class="mname">${U.esc(modelName(m.provider, m.id))}</span>${K.icon('chevDown', 16, 'chev')}`
      : `${K.icon('plug', 16)}<span class="mname">Connect an AI</span>${K.icon('chevDown', 16, 'chev')}`;
    const nSk = K.prompts.activeSkills().length;
    els.skillsBtn.innerHTML = `${K.icon('layers', 15)}<span class="hide-mobile">Skills</span>${nSk ? `<span class="tag new">${nSk}</span>` : ''}`;
    els.councilBtn.classList.toggle('on', councilOn);
    els.councilBtn.innerHTML = `${K.icon('users', 15)}<span class="hide-mobile">Council</span>${councilOn ? `<span class="tag new">${councilModels().length}</span>` : ''}`;
    const persona = K.prompts.getPersona(S.settings.persona);
    els.persona.innerHTML = K.prompts.allPersonas().map((p) => `<option value="${U.esc(p.id)}" ${p.id === persona.id ? 'selected' : ''}>${U.esc(p.name)}</option>`).join('');
    const note = [];
    if (m) note.push(`${PR().PROVIDERS[m.provider].name} · ${modelName(m.provider, m.id)}`);
    if (councilOn) note.push(`Council: ${councilModels().length} AIs`);
    if (nSk) note.push(`${nSk} skill${nSk > 1 ? 's' : ''} on`);
    note.push('AI can make mistakes — check important facts.');
    els.note.innerHTML = undoMagic ? `✨ Magic prompt applied · <button class="btn-link" data-undo-magic>Undo</button>` : U.esc(note.join(' · '));
    els.send.disabled = !streaming && !els.ta.value.trim() && !K.attach.pending.length;
  }
  function setStreaming(on) {
    streaming = on;
    els.send.classList.toggle('stop', on);
    els.send.innerHTML = on ? K.icon('stop', 18) : K.icon('send', 18);
    els.send.setAttribute('aria-label', on ? 'Stop' : 'Send');
    els.send.disabled = false;
    if (!on) updateHeader();
  }
  function stopAll() {
    controllers.forEach((c) => c.abort());
    controllers.clear();
  }

  /* ---------- sending ---------- */
  const history = (upto) => chat.messages.slice(0, upto).slice(-(S.settings.contextMessages || 40))
    .map((m) => (m.role === 'user' ? { role: 'user', text: m.text, attachments: m.attachments } : { role: 'assistant', text: activeText(m) }))
    .filter((m) => m.role === 'user' || m.text);

  async function streamInto(amsg, v, model, messages, system) {
    const ctrl = new AbortController();
    controllers.add(ctrl);
    setStreaming(true);
    try {
      if (!K.usage.allow(model.provider)) throw new Error(K.usage.blockReason(model.provider));
      const r = await PR().streamChat({
        provider: model.provider, model: model.id, system: system || K.prompts.systemPrompt(model), messages,
        maxTokens: S.settings.maxTokens, signal: ctrl.signal,
        onDelta: (d, full) => { v.text = full; scheduleRender(amsg); },
      });
      v.text = r.text;
      v.usage = r.usage;
      v.stop = r.stop;
      K.usage.record(model.provider, model.id, { input: r.usage.input, output: r.usage.output });
    } catch (e) {
      if (e.name === 'AbortError') { if (!v.text) v.error = 'Stopped.'; }
      else v.error = e.message || String(e);
    } finally {
      v.streaming = false;
      controllers.delete(ctrl);
      if (!controllers.size) setStreaming(false);
      scheduleRender(amsg);
    }
  }
  async function runVersion(amsg, model) {
    const idx = chat.messages.indexOf(amsg);
    const v = { text: '', provider: model.provider, model: model.id, time: Date.now(), streaming: true };
    amsg.versions.push(v);
    amsg.active = amsg.versions.length - 1;
    renderMsg(amsg);
    await streamInto(amsg, v, model, history(idx));
    await saveChat();
  }
  async function runCouncil(amsg) {
    const members = councilModels();
    const idx = chat.messages.indexOf(amsg);
    const hist = history(idx);
    amsg.council = true;
    const tasks = members.map((m) => {
      const v = { text: '', provider: m.provider, model: m.id, time: Date.now(), streaming: true };
      amsg.versions.push(v);
      return { m, v };
    });
    amsg.active = 0;
    renderMsg(amsg);
    await Promise.allSettled(tasks.map(({ m, v }) => streamInto(amsg, v, m, hist)));
    const good = tasks.filter((t) => t.v.text && !t.v.error);
    const main = currentModel();
    if (good.length >= 2 && main && amsg.versions.every((x) => x.error !== 'Stopped.')) {
      const lastUser = chat.messages[idx - 1];
      const prompt = `The user's latest message:\n"""\n${lastUser.text || '(see attachments)'}\n"""\n\n` +
        good.map((t, i) => `Answer ${i + 1} — from ${PR().PROVIDERS[t.m.provider].name} (${t.m.id}):\n"""\n${t.v.text}\n"""`).join('\n\n') +
        '\n\nWrite the single best final answer to the user now.';
      const system = K.prompts.systemPrompt(main) + '\n\nYou are the chair of an AI council. Several AI models answered the user\'s latest message (shown below). Compare them, check them against each other, fix mistakes, resolve disagreements (briefly say where they disagreed and which view is better supported), and write one complete, well-structured final answer in the user\'s language. Do not invent facts that none of them support.';
      const v = { text: '', provider: main.provider, model: main.id, time: Date.now(), streaming: true, label: 'Synthesis' };
      amsg.versions.push(v);
      amsg.active = amsg.versions.length - 1;
      renderMsg(amsg);
      await streamInto(amsg, v, main, [...hist.slice(0, -1), { role: 'user', text: prompt, attachments: lastUser.attachments || [] }], system);
    } else if (good.length) {
      amsg.active = amsg.versions.indexOf(good[0].v);
    }
    renderMsg(amsg);
    await saveChat();
  }

  async function send(textArg) {
    if (streaming) { stopAll(); return; }
    const text = (textArg != null ? textArg : els.ta.value).trim();
    if (K.attach.busy()) { U.toast('Wait a moment — still reading your files', 'warn'); return; }
    if (!text && !K.attach.pending.length) return;
    const model = currentModel();
    if (!model) { U.toast('Connect an AI first', 'warn'); location.hash = '#connect'; return; }
    if (!councilOn && !K.usage.allow(model.provider)) { U.toast(K.usage.blockReason(model.provider), 'error', 7000); return; }
    if (councilOn && councilModels().length < 2) { U.toast('AI Council needs at least 2 models. Connect another AI or pick members.', 'warn', 5000); return; }
    // Gemini on Google sign-in uses a short-lived token: renew it now, while this still counts as a tap (browsers block pop-ups otherwise).
    if ((councilOn ? councilModels() : [model]).some((m) => m.provider === 'google') && !(await K.auth.readyFor('google'))) return;
    const atts = K.attach.take();
    els.ta.value = '';
    undoMagic = null;
    autosize();
    if (!chat) chat = { id: U.uid('c'), title: '', created: Date.now(), updated: Date.now(), messages: [] };
    chat.messages.push({ id: U.uid('m'), role: 'user', text, attachments: atts, time: Date.now() });
    if (!chat.title) chat.title = (text || (atts[0] && atts[0].name) || 'New chat').replace(/\s+/g, ' ').slice(0, 60);
    const amsg = { id: U.uid('m'), role: 'assistant', versions: [], active: 0 };
    chat.messages.push(amsg);
    renderMessages();
    await saveChat();
    if (councilOn) await runCouncil(amsg);
    else await runVersion(amsg, model);
  }

  function lastAssistant() {
    const m = chat && chat.messages[chat.messages.length - 1];
    return m && m.role === 'assistant' ? m : null;
  }
  function editLast() {
    if (!chat || streaming) return;
    const n = chat.messages.length;
    const a = chat.messages[n - 1];
    const u = a && a.role === 'assistant' ? chat.messages[n - 2] : a;
    if (!u || u.role !== 'user') return;
    chat.messages = chat.messages.slice(0, chat.messages.indexOf(u));
    els.ta.value = u.text || '';
    (u.attachments || []).forEach((x) => K.attach.addObject(x));
    autosize();
    renderMessages();
    saveChat();
    els.ta.focus();
  }

  /* ---------- message actions ---------- */
  const EXT = { javascript: 'js', js: 'js', typescript: 'ts', ts: 'ts', python: 'py', py: 'py', html: 'html', css: 'css', json: 'json', bash: 'sh', sh: 'sh', shell: 'sh', sql: 'sql', java: 'java', c: 'c', cpp: 'cpp', csharp: 'cs', cs: 'cs', go: 'go', rust: 'rs', php: 'php', ruby: 'rb', swift: 'swift', kotlin: 'kt', yaml: 'yml', yml: 'yml', xml: 'xml', svg: 'svg', markdown: 'md', md: 'md', jsx: 'jsx', tsx: 'tsx' };
  function previewHTML(html) {
    const body = U.el(`<div><iframe class="preview-frame" title="Code preview" sandbox="allow-scripts allow-forms allow-modals" src="preview.html"></iframe>
      <p class="hint" style="margin:8px 0 0">Runs in a locked sandbox: it can't read your keys, chats or this page.</p></div>`);
    const fr = body.querySelector('iframe');
    fr.addEventListener('load', () => fr.contentWindow.postMessage({ type: 'kai-preview', html }, '*'), { once: true });
    U.modal({ title: 'Live preview', body, wide: true });
  }
  function speak(text) {
    if (!('speechSynthesis' in window)) { U.toast('Read aloud is not supported in this browser', 'warn'); return; }
    if (speechSynthesis.speaking) { speechSynthesis.cancel(); return; }
    const clean = text.replace(/```[\s\S]*?```/g, ' (code block) ').replace(/[#*_`>|-]+/g, ' ').replace(/\s+/g, ' ').slice(0, 6000);
    const u = new SpeechSynthesisUtterance(clean);
    u.lang = /[\u0900-\u097F]/.test(clean) ? 'hi-IN' : (S.settings.voiceLang || 'en-IN');
    speechSynthesis.speak(u);
  }
  async function onMsgClick(e) {
    const sugg = e.target.closest('[data-suggest]');
    if (sugg) { insert(sugg.dataset.suggest); return; }
    const focus = e.target.closest('[data-focus]');
    if (focus) { S.set('focusProvider', focus.dataset.focus); return; }
    const codeBtn = e.target.closest('[data-code]');
    if (codeBtn) {
      const box = codeBtn.closest('.code');
      const code = box.querySelector('pre code').textContent;
      const lang = box.dataset.lang || '';
      if (codeBtn.dataset.code === 'copy') {
        await U.copy(code);
        codeBtn.innerHTML = `${K.icon('check', 14)} Copied`;
        setTimeout(() => { codeBtn.innerHTML = `${K.icon('copy', 14)} Copy`; }, 1500);
      } else if (codeBtn.dataset.code === 'download') {
        U.download(new Blob([code], { type: 'text/plain' }), `karthik-ai-code.${EXT[lang] || 'txt'}`);
      } else previewHTML(code);
      return;
    }
    const act = e.target.closest('[data-act]');
    if (!act || !chat) return;
    const id = act.closest('.msg').dataset.id;
    const m = chat.messages.find((x) => x.id === id);
    if (!m) return;
    const a = act.dataset.act;
    if (a === 'copy-user') { await U.copy(m.text || ''); U.toast('Copied', 'ok', 1200); }
    if (a === 'edit-last') editLast();
    if (a === 'copy') { await U.copy(activeText(m) || m.versions[m.active].text); U.toast('Copied', 'ok', 1200); }
    if (a === 'speak') speak(m.versions[m.active].text);
    if (a === 'vprev' || a === 'vnext') {
      m.active = (m.active + (a === 'vnext' ? 1 : -1) + m.versions.length) % m.versions.length;
      renderMsg(m);
      saveChat();
    }
    if (a === 'regen' && !streaming) { const cm = currentModel(); if (cm) runVersion(m, cm); }
    if (a === 'other' && !streaming) openModelPicker(act, { onPick: (mm) => runVersion(m, mm) });
  }

  /* ---------- composer ---------- */
  function autosize() {
    const ta = els.ta;
    ta.style.height = 'auto';
    ta.style.height = Math.min(260, ta.scrollHeight) + 'px';
    updateHeader();
  }
  function insert(text) {
    if (!els.ta) return;
    els.ta.value = els.ta.value.trim() ? els.ta.value.trim() + '\n\n' + text : text;
    autosize();
    els.ta.focus();
    const i = els.ta.value.indexOf('{{');
    if (i >= 0) els.ta.setSelectionRange(i, els.ta.value.indexOf('}}', i) + 2);
  }
  async function doMagic() {
    const before = els.ta.value;
    if (!before.trim()) { U.toast('Type a rough idea first, then tap ✨', 'warn'); return; }
    els.magic.disabled = true;
    els.magic.classList.add('active');
    try {
      await K.prompts.magic(before, 'chat', { onDelta: (_, full) => { els.ta.value = full; autosize(); } });
      undoMagic = before;
      updateHeader();
      setTimeout(() => { if (undoMagic === before) { undoMagic = null; updateHeader(); } }, 20000);
    } catch (e) {
      els.ta.value = before;
      U.toast(e.message, 'error', 6000);
    }
    els.magic.disabled = false;
    els.magic.classList.remove('active');
    autosize();
  }
  function skillsPopover(anchor) {
    const on = K.prompts.activeSkillIds();
    const html = `<div class="menu-title">Skills — added to every message</div>` +
      K.prompts.allSkills().map((k) => `<label class="menu-item" style="cursor:pointer"><input type="checkbox" data-skill="${U.esc(k.id)}" ${on.includes(k.id) ? 'checked' : ''} style="accent-color:var(--accent);width:16px;height:16px">${K.icon(k.icon || 'layers')}<span>${U.esc(k.name)}<small>${U.esc(k.desc || '')}</small></span></label>`).join('') +
      `<div class="menu-sep"></div><a class="menu-item" href="#prompts" data-skills-page>${K.icon('plus')}<span>Create or edit skills</span></a>`;
    const pop = U.popover(anchor, html);
    pop.el.style.width = '340px';
    pop.place();
    pop.el.addEventListener('change', (e) => {
      const c = e.target.closest('[data-skill]');
      if (c) { K.prompts.toggleSkill(c.dataset.skill, c.checked); updateHeader(); }
    });
    pop.el.querySelector('[data-skills-page]').addEventListener('click', () => { K.prompts.openTab('skills'); pop.close(); });
  }
  function councilPopover(anchor) {
    const box = U.el(`<div style="width:320px;max-width:calc(100vw - 32px)">
      <div class="menu-title">AI Council</div>
      <p class="hint" style="margin:0 10px 10px">Your message goes to several AIs at once. Then your main model compares their answers, fixes mistakes and writes one best answer. Each member's answer stays viewable with ‹ ›. Uses tokens from every member.</p>
      <label class="menu-item"><input type="checkbox" id="cn-on" ${councilOn ? 'checked' : ''} style="accent-color:var(--accent);width:16px;height:16px"><span><b>Council mode</b><small>Applies to your next messages</small></span></label>
      <div class="menu-sep"></div><div class="menu-title">Members</div><div id="cn-list"></div>
      <button class="menu-item" id="cn-pick">${K.icon('users')}<span>Choose members…</span></button></div>`);
    const drawList = () => {
      box.querySelector('#cn-list').innerHTML = councilModels().map((m) => `<div class="menu-item"><span class="pdot ${m.provider}"></span><span>${U.esc(modelName(m.provider, m.id))}<small>${U.esc(PR().PROVIDERS[m.provider].name)}</small></span></div>`).join('') ||
        '<div class="mp-connect">Connect at least 2 AIs (or pick 2 models from one).</div>';
    };
    drawList();
    const pop = U.popover(anchor, box);
    box.querySelector('#cn-on').addEventListener('change', (e) => {
      councilOn = e.target.checked;
      S.settings.councilOn = councilOn;
      S.saveSettings();
      updateHeader();
    });
    box.querySelector('#cn-pick').addEventListener('click', () => {
      pop.close();
      openModelPicker(anchor, {
        multi: true, chosen: councilModels(),
        onPick: (list) => { S.settings.council = list; S.saveSettings(); updateHeader(); },
      });
    });
  }

  function exportChat() {
    if (!chat || !chat.messages.length) { U.toast('Nothing to export yet', 'warn'); return; }
    const lines = [`# ${chat.title}`, '', `_Exported from Karthik AI · ${new Date().toLocaleString()}_`, ''];
    chat.messages.forEach((m) => {
      if (m.role === 'user') {
        lines.push(`**You:** ${m.text || ''}`);
        (m.attachments || []).forEach((a) => lines.push(`> attached: ${a.name}`));
      } else {
        const v = m.versions[m.active] || {};
        lines.push(`**${(PR().PROVIDERS[v.provider] || {}).name || 'AI'} (${v.model || ''}):**`, '', v.text || v.error || '');
      }
      lines.push('');
    });
    U.download(new Blob([lines.join('\n')], { type: 'text/markdown' }), `${(chat.title || 'chat').replace(/[^\w\- ]+/g, '').slice(0, 50) || 'chat'}.md`);
  }

  /* ---------- init ---------- */
  async function init() {
    const root = document.getElementById('view-chat');
    els = {
      root,
      msgs: root.querySelector('#messages'),
      ta: root.querySelector('#input'),
      send: root.querySelector('#send-btn'),
      plus: root.querySelector('#plus-btn'),
      magic: root.querySelector('#magic-btn'),
      mic: root.querySelector('#mic-btn'),
      modelBtn: root.querySelector('#model-btn'),
      skillsBtn: root.querySelector('#skills-btn'),
      councilBtn: root.querySelector('#council-btn'),
      persona: root.querySelector('#persona-select'),
      note: root.querySelector('#composer-note'),
      drop: root.querySelector('#drop-overlay'),
    };
    await loadChats();
    els.ta.addEventListener('input', autosize);
    els.ta.addEventListener('keydown', (e) => {
      if (e.key === 'Enter' && !e.shiftKey && !e.isComposing && S.settings.sendOnEnter && !matchMedia('(pointer: coarse)').matches) { e.preventDefault(); send(); }
      if (e.key === 'Enter' && (e.ctrlKey || e.metaKey)) { e.preventDefault(); send(); }
    });
    els.ta.addEventListener('paste', (e) => {
      const files = e.clipboardData && e.clipboardData.files;
      if (files && files.length) { K.attach.add(files); if (!e.clipboardData.getData('text')) e.preventDefault(); }
    });
    els.send.addEventListener('click', () => send());
    els.plus.addEventListener('click', () => (U._pop && U._pop.el.isConnected && els.plus.classList.contains('open') ? U.closePopover() : K.attach.menu(els.plus)));
    root.querySelector('#prompt-pick').addEventListener('click', (e) => K.prompts.picker(e.currentTarget));
    els.magic.addEventListener('click', doMagic);
    els.mic.addEventListener('click', () => K.attach.toggleVoice(els.mic, els.ta));
    els.modelBtn.addEventListener('click', () => openModelPicker(els.modelBtn, { selected: currentModel(), onPick: setModel }));
    els.skillsBtn.addEventListener('click', () => skillsPopover(els.skillsBtn));
    els.councilBtn.addEventListener('click', () => councilPopover(els.councilBtn));
    els.persona.addEventListener('change', () => K.prompts.setPersona(els.persona.value));
    root.querySelector('#chat-export').addEventListener('click', exportChat);
    els.msgs.addEventListener('click', onMsgClick);
    els.note.addEventListener('click', (e) => {
      if (e.target.closest('[data-undo-magic]') && undoMagic != null) { els.ta.value = undoMagic; undoMagic = null; autosize(); }
    });
    let dragDepth = 0;
    root.addEventListener('dragenter', (e) => { if (e.dataTransfer && [...e.dataTransfer.types].includes('Files')) { dragDepth++; els.drop.classList.add('show'); } });
    root.addEventListener('dragleave', () => { dragDepth = Math.max(0, dragDepth - 1); if (!dragDepth) els.drop.classList.remove('show'); });
    root.addEventListener('dragover', (e) => { if (e.dataTransfer && [...e.dataTransfer.types].includes('Files')) e.preventDefault(); });
    root.addEventListener('drop', (e) => {
      dragDepth = 0;
      els.drop.classList.remove('show');
      if (e.dataTransfer && e.dataTransfer.files.length) { e.preventDefault(); K.attach.add(e.dataTransfer.files); }
    });
    const list = document.getElementById('chat-list');
    list.addEventListener('click', (e) => {
      const del = e.target.closest('[data-del]');
      if (del) { e.stopPropagation(); deleteChat(del.dataset.del); return; }
      const it = e.target.closest('[data-open]');
      if (it) openChat(it.dataset.open);
    });
    list.addEventListener('keydown', (e) => {
      const it = e.target.closest('[data-open]');
      if (it && (e.key === 'Enter' || e.key === ' ')) { e.preventDefault(); openChat(it.dataset.open); }
    });
    document.getElementById('chat-search').addEventListener('input', U.debounce(renderList, 150));
    ['kai:models', 'kai:skills', 'kai:persona', 'kai:attachments', 'kai:keys'].forEach((ev) => document.addEventListener(ev, () => {
      updateHeader();
      if (ev !== 'kai:attachments' && (!chat || !chat.messages.length)) renderWelcome();
    }));
    renderList();
    renderMessages();
  }

  K.chat = {
    init, newChat, openChat, currentModel, setModel, openModelPicker, insert, send,
    focus: () => els.ta && els.ta.focus(),
    list: () => chats,
    attachToChat(att) { K.attach.addObject(att); location.hash = '#chat'; },
  };
})(window.KAI);
