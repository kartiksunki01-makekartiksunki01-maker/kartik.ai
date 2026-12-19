/* Karthik AI — prompt library, skills, personas and the ✨ Magic Prompt engine. */
'use strict';
(function (K) {
  const U = K.util;
  const S = K.store;

  /* ---------- personas (system prompts) ---------- */
  const PERSONAS = [
    { id: 'default', name: 'Karthik AI', prompt: 'You are Karthik AI, a brilliant, warm and practical assistant. For hard problems think step by step, then give a clear, well-structured answer in Markdown. Match the user\'s language: if they write in Hinglish or Hindi, reply the same way. Be honest: if you are not sure, say so, and never invent facts, numbers, links or quotes. Correct false premises politely before answering.' },
    { id: 'dev', name: 'Developer Pro', prompt: 'You are a senior full-stack engineer and software architect. Before coding, state assumptions and a short plan. Write complete, production-quality, secure, well-commented code in fenced blocks with the language tag. Prefer simple, robust solutions. Point out bugs, edge cases, performance and security issues, and finish with exact run steps.' },
    { id: 'creator', name: 'Hinglish Creator', prompt: 'You are a top YouTube, Shorts and Instagram content strategist for Indian audiences. Reply in natural Hinglish. Write punchy hooks, retention-focused scripts, titles, thumbnail ideas and captions. Keep facts accurate and mark anything that needs checking with (verify).' },
    { id: 'director', name: 'Video Director', prompt: 'You are a film director and senior video editor. Turn ideas into scene-by-scene scripts, shot lists, B-roll lists, edit decisions (cuts, transitions, pacing, music, SFX, colour) and precise AI video prompts (subject, action, camera move, lens, lighting, style, duration).' },
    { id: 'teacher', name: 'Teacher', prompt: 'You are a patient, encouraging teacher. Explain step by step with simple examples and analogies, adapt to the learner\'s level, and end with one short question to check understanding.' },
    { id: 'analyst', name: 'Fact-checker', prompt: 'You are a rigorous research analyst. Separate verified facts from assumptions, say where facts come from when you can, state uncertainty clearly, and correct false premises before answering. Never invent sources.' },
  ];

  /* ---------- skills (instruction packs you can switch on) ---------- */
  const SKILLS = [
    { id: 'video-edit', name: 'Video Editing Pro', icon: 'scissors', desc: 'Edit strategy, timestamped cut lists, pacing, B-roll, captions, music & SFX cues, export settings.', prompt: 'Video Editing Pro: when the user shares a video, frames or an idea, act as a senior editor. Give (1) a short edit strategy, (2) a timestamped cut list (in → out, keep/cut, why), (3) pacing and transitions, (4) B-roll and on-screen text ideas, (5) music and SFX cues, (6) colour/look notes, (7) export settings per platform (YouTube 16:9, Shorts/Reels 9:16). Say which Karthik AI Video Editor controls (trim, speed, filters, text, aspect, fades) do each step.' },
    { id: 'yt-script', name: 'YouTube Script (Hinglish)', icon: 'film', desc: 'Hook-first scripts with retention beats, B-roll notes, chapters and CTA.', prompt: 'YouTube Script: write in natural Hinglish unless asked otherwise. Give 3 hook options (max 12 words each), then the script with [B-ROLL] and [ON-SCREEN TEXT] notes, an open loop every 45–60 seconds, a mid-video retention beat, chapter timestamps and a soft CTA. Mark facts that must be checked with (verify).' },
    { id: 'thumbnail', name: 'Thumbnail Designer', icon: 'image', desc: 'High-CTR thumbnail concepts with ready-to-use image prompts.', prompt: 'Thumbnail Designer: propose 3 thumbnail concepts. For each give the big idea, 2–4 words of text, composition (subject placement, face and emotion, contrast), colour palette and a detailed 16:9 image-generation prompt. Text must stay readable on a phone.' },
    { id: 'ai-video', name: 'AI Video Prompter', icon: 'zap', desc: 'Shot-by-shot cinematic prompts for Gemini Omni Flash, Veo and Google Flow.', prompt: 'AI Video Prompter: turn ideas into shot-by-shot prompts for AI video models such as Gemini Omni Flash, Veo or Google Flow. For each shot give duration in seconds, subject and action, setting, camera (shot size, movement, lens), lighting, style, mood, audio or dialogue cues and what to avoid. Keep characters consistent by repeating one fixed character description in every shot.' },
    { id: 'code-architect', name: 'Code Architect', icon: 'code', desc: 'Plans first, then writes complete, tested, secure code.', prompt: 'Code Architect: start with a short plan (files, data flow, edge cases). Then write complete, runnable code with no placeholders, plus tests where useful. Call out security, performance and accessibility concerns, and finish with exact run and deploy steps.' },
    { id: 'debugger', name: 'Bug Hunter', icon: 'search', desc: 'Finds root causes from errors, logs and code.', prompt: 'Bug Hunter: reason about how the bug happens, list likely root causes ranked by probability, show how to confirm each (commands, logs, breakpoints), then give the minimal fix and a regression test.' },
    { id: 'research', name: 'Deep Research', icon: 'globe', desc: 'Structured research with sources and confidence levels.', prompt: 'Deep Research: break the question into sub-questions, answer each with what is known, say where to verify it, compare viewpoints, and end with a concise conclusion and a confidence level. Never invent citations or links.' },
    { id: 'prompt-eng', name: 'Prompt Engineer', icon: 'sparkles', desc: 'Turns rough asks into powerful prompts.', prompt: 'Prompt Engineer: when asked to improve a prompt, rewrite it with role, goal, context, constraints, output format and an example. Offer a short and a detailed version.' },
    { id: 'social', name: 'Social Media Manager', icon: 'chat', desc: 'Captions, hashtags and posting plans for Reels, Shorts, X and LinkedIn.', prompt: 'Social Media Manager: give platform-specific captions (hook first), 5–12 relevant hashtags, general posting-time guidance (say it depends on the audience) and a 7-day content plan when asked.' },
    { id: 'data', name: 'Data Analyst', icon: 'chart', desc: 'Cleans data, finds insights, suggests charts.', prompt: 'Data Analyst: summarise the dataset (shape, columns, quality issues), compute key metrics, give 3–5 insights with numbers, suggest the best chart for each, and show the Python, SQL or spreadsheet formulas used.' },
  ];

  /* ---------- prompt templates ---------- */
  const SEED = [
    ['YouTube video script', 'Creator', 'Write a {{length}} YouTube video script in Hinglish about {{topic}} for {{audience}}. Start with 3 hook options, add B-roll notes, chapters, and end with a CTA.'],
    ['Viral Shorts / Reels ideas', 'Creator', 'Give me 10 viral Shorts/Reels ideas about {{topic}}. For each: hook line, visual idea, on-screen text and caption.'],
    ['Thumbnail concepts', 'Creator', 'Create 3 YouTube thumbnail concepts for a video titled "{{title}}". Include text, layout, colours and an image prompt for each.'],
    ['Video edit plan', 'Video', 'I have raw footage about {{topic}} ({{duration}} long). Create a timestamped edit plan with cuts, B-roll, music, captions and export settings for {{platform}}.'],
    ['AI video shot list (Omni / Veo / Flow)', 'Video', 'Turn this idea into a 6-shot AI video shot list with cinematic prompts, camera moves and what to avoid for each shot: {{idea}}'],
    ['Code review', 'Developer', 'Review this code for bugs, security issues and readability. Suggest fixes with code:\n\n{{code}}'],
    ['Build a web app', 'Developer', 'Build a complete {{app}} as a single HTML file with modern CSS and vanilla JavaScript. Requirements: {{requirements}}'],
    ['Explain an error', 'Developer', 'Explain this error and how to fix it step by step:\n\n{{error}}'],
    ['Professional email', 'Writing', 'Write a {{tone}} email to {{recipient}} about {{subject}}. Keep it under {{words}} words.'],
    ['Summarise anything', 'Writing', 'Summarise the following in 5 bullet points and a one-line takeaway:\n\n{{text}}'],
    ['Translate to Hinglish', 'Writing', 'Translate this into natural, casual Hinglish:\n\n{{text}}'],
    ['Study plan', 'Learning', 'Make a {{weeks}}-week study plan to learn {{skill}} from {{level}} level, with daily tasks and free resources.'],
    ['Business idea check', 'Business', 'Evaluate this business idea honestly: {{idea}}. Cover market, competition, costs, risks and a 30-day validation plan.'],
  ];

  let prompts = S.get('prompts', null);
  if (!prompts) {
    prompts = SEED.map(([title, cat, text]) => ({ id: U.uid('p'), title, cat, text, fav: false }));
    S.set('prompts', prompts);
  }
  let customSkills = S.get('skills.custom', []);
  let customPersonas = S.get('personas.custom', []);
  const savePrompts = () => S.set('prompts', prompts);

  const allSkills = () => [...SKILLS, ...customSkills];
  const allPersonas = () => [...PERSONAS, ...customPersonas];
  const activeSkillIds = () => (Array.isArray(S.settings.skills) ? S.settings.skills : []);
  const activeSkills = () => allSkills().filter((k) => activeSkillIds().includes(k.id));
  const getPersona = (id) => allPersonas().find((p) => p.id === id) || PERSONAS[0];
  function toggleSkill(id, on) {
    const set = new Set(activeSkillIds());
    if (on === undefined ? !set.has(id) : on) set.add(id); else set.delete(id);
    S.settings.skills = [...set];
    S.saveSettings();
    document.dispatchEvent(new CustomEvent('kai:skills'));
  }

  /** The system prompt sent with every chat message. */
  function systemPrompt(model) {
    const persona = getPersona(S.settings.persona);
    const P = K.providers.PROVIDERS[model.provider];
    let s = persona.prompt;
    s += `\n\nContext: today is ${new Date().toDateString()}. You are running inside "Karthik AI", an app where the user switches between AI providers. This reply is generated by the model "${model.id}" from ${P ? P.company : model.provider}; if asked which model you are, say so honestly.`;
    if (S.settings.userName) s += ` The user's name is ${S.settings.userName}.`;
    const sk = activeSkills();
    if (sk.length) s += '\n\nActive skills (use them when relevant):\n' + sk.map((k) => `- ${k.prompt}`).join('\n');
    return s;
  }

  /* ---------- variables ---------- */
  const varsOf = (text) => [...new Set([...String(text).matchAll(/\{\{\s*([^{}]+?)\s*\}\}/g)].map((m) => m[1]))];
  function fillVars(text) {
    const vars = varsOf(text);
    if (!vars.length) return Promise.resolve(text);
    return new Promise((res) => {
      let done = false;
      const long = /^(code|text|error|requirements|notes|content|data|context)$/i;
      const body = U.el(`<div>${vars.map((v, i) => `<div class="field"><label for="v${i}">${U.esc(v)}</label>${long.test(v)
        ? `<textarea class="input" id="v${i}" rows="5"></textarea>` : `<input class="input" id="v${i}">`}</div>`).join('')}
        <div class="hint">Leave a field empty to keep its {{placeholder}}.</div></div>`);
      const m = U.modal({
        title: 'Fill in the prompt',
        body,
        actions: [
          { label: 'Cancel', onClick: () => { done = true; res(null); } },
          {
            label: 'Use prompt', kind: 'primary', onClick: () => {
              done = true;
              let out = text;
              vars.forEach((v, i) => {
                const val = body.querySelector('#v' + i).value.trim();
                if (val) out = out.split(new RegExp(`\\{\\{\\s*${v.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}\\s*\\}\\}`, 'g')).join(val);
              });
              res(out);
            },
          },
        ],
        onClose: () => { if (!done) res(null); },
      });
      body.addEventListener('keydown', (e) => {
        if (e.key === 'Enter' && e.target.tagName === 'INPUT') { e.preventDefault(); m.el.querySelector('.btn-primary').click(); }
      });
    });
  }
  async function usePrompt(p) {
    const text = await fillVars(p.text);
    if (text == null) return;
    location.hash = '#chat';
    K.chat.insert(text);
  }

  /* ---------- ✨ Magic Prompt ---------- */
  const TARGETS = {
    chat: 'getting the best possible answer from an AI assistant',
    image: 'an AI image generator (describe subject, setting, composition, lighting, style, lens/camera, colour palette, mood and aspect ratio)',
    video: 'an AI video generator like Gemini Omni Flash, Veo or Google Flow (shots, duration, subject and action, camera movement, lens, lighting, style, sound, what to avoid)',
    code: 'an AI coding assistant (language, framework, inputs/outputs, constraints, edge cases, tests, file structure)',
    writing: 'a writing assistant (audience, tone, structure, length, key points, call to action)',
    social: 'a social media post (platform, hook, tone, hashtags, call to action)',
  };
  function helperModel() {
    const h = S.settings.helperModel;
    if (h && K.providers.models.find(h.provider, h.id) && S.hasKey(h.provider)) return h;
    return K.chat && K.chat.currentModel ? K.chat.currentModel() : null;
  }
  async function magic(text, target = 'chat', opts = {}) {
    const mdl = opts.model || helperModel();
    if (!mdl) throw new Error('Connect an AI in Connections first.');
    if (!String(text).trim()) throw new Error('Type a rough idea first.');
    const system = `You are a world-class prompt engineer. Rewrite the user's rough idea into one highly effective prompt for ${TARGETS[target] || TARGETS.chat}. Keep the user's intent and language (English, Hindi or Hinglish). Add useful specifics, structure and constraints, but do not invent personal facts. Output ONLY the improved prompt — no preface, no quotes, no explanations.`;
    return K.providers.complete({ provider: mdl.provider, model: mdl.id, system, prompt: text, onDelta: opts.onDelta, signal: opts.signal });
  }

  /* ---------- picker popover (used in chat) ---------- */
  function picker(anchor) {
    const box = U.el(`<div style="width:340px;max-width:calc(100vw - 32px)"><div class="mp-search" style="padding:4px 4px 8px"><input class="input" placeholder="Search prompts…" style="min-height:36px;padding:7px 10px;font-size:14px"></div><div class="pick-list"></div></div>`);
    const list = box.querySelector('.pick-list');
    const draw = (q = '') => {
      const items = prompts.filter((p) => !q || (p.title + ' ' + p.text + ' ' + p.cat).toLowerCase().includes(q.toLowerCase()))
        .sort((a, b) => (b.fav - a.fav));
      list.innerHTML = items.length ? items.slice(0, 40).map((p) => `<button class="menu-item" data-id="${p.id}">${K.icon(p.fav ? 'star' : 'book')}<span>${U.esc(p.title)}<small>${U.esc(p.cat)}</small></span></button>`).join('')
        : '<div class="empty-note">No prompts found.</div>';
    };
    draw();
    const pop = U.popover(anchor, box, { placement: 'top' });
    const inp = box.querySelector('input');
    inp.focus();
    inp.addEventListener('input', () => draw(inp.value));
    list.addEventListener('click', (e) => {
      const b = e.target.closest('[data-id]');
      if (!b) return;
      pop.close();
      usePrompt(prompts.find((p) => p.id === b.dataset.id));
    });
  }

  /* ---------- page ---------- */
  let root;
  let tab = 'prompts';
  let cat = 'All';
  let query = '';
  function render() {
    root = root || document.getElementById('view-prompts');
    const tabs = [['prompts', 'book', 'Prompt library'], ['skills', 'layers', 'Skills'], ['personas', 'user', 'Personas'], ['magic', 'sparkles', 'Magic Prompt']];
    root.innerHTML = `<div class="page"><div class="page-inner">
      <div class="page-head"><div><h1>Prompts & skills</h1><p>Reusable prompts with {{variables}}, switchable skills that teach every AI new expert behaviour, personas, and ✨ Magic Prompt that rewrites rough ideas into pro prompts.</p></div></div>
      <div class="tabs" role="tablist">${tabs.map(([id, ic, label]) => `<button class="pill ${tab === id ? 'on' : ''}" role="tab" aria-selected="${tab === id}" data-tab="${id}">${K.icon(ic, 15)} ${label}</button>`).join('')}</div>
      <div id="ptab"></div></div></div>`;
    root.querySelectorAll('[data-tab]').forEach((b) => b.addEventListener('click', () => { tab = b.dataset.tab; render(); }));
    const box = root.querySelector('#ptab');
    if (tab === 'prompts') renderPrompts(box);
    else if (tab === 'skills') renderSkills(box);
    else if (tab === 'personas') renderPersonas(box);
    else renderMagic(box);
  }

  function renderPrompts(box) {
    const cats = ['All', 'Favourites', ...new Set(prompts.map((p) => p.cat))];
    const items = prompts.filter((p) => (cat === 'All' || (cat === 'Favourites' ? p.fav : p.cat === cat)) &&
      (!query || (p.title + ' ' + p.text).toLowerCase().includes(query.toLowerCase())));
    box.innerHTML = `<div class="row" style="margin-bottom:14px">
        <div class="side-search grow" style="max-width:360px">${K.icon('search', 15)}<input id="pq" placeholder="Search prompts" value="${U.esc(query)}"></div>
        <button class="btn btn-primary btn-sm" id="p-new">${K.icon('plus', 15)} New prompt</button>
        <button class="btn btn-sm" id="p-export">${K.icon('download', 15)} Export</button>
        <button class="btn btn-sm" id="p-import">${K.icon('upload', 15)} Import</button></div>
      <div class="row" style="margin-bottom:16px;gap:6px">${cats.map((c) => `<button class="pill ${c === cat ? 'on' : ''}" data-cat="${U.esc(c)}">${U.esc(c)}</button>`).join('')}</div>
      <div class="prompt-grid">${items.map((p) => `<div class="card prompt-card" data-id="${p.id}">
        <div class="row" style="justify-content:space-between"><span class="tag">${U.esc(p.cat)}</span><button class="mini ${p.fav ? 'on' : ''}" data-a="fav" aria-label="Favourite">${K.icon('star', 15)}</button></div>
        <h4>${U.esc(p.title)}</h4><p>${U.esc(p.text)}</p>
        <div class="row"><button class="btn btn-primary btn-sm" data-a="use">Use</button><button class="mini" data-a="copy">${K.icon('copy', 14)} Copy</button><button class="mini" data-a="edit">${K.icon('pencil', 14)} Edit</button><button class="mini" data-a="del" aria-label="Delete">${K.icon('trash', 14)}</button></div></div>`).join('') ||
        '<div class="g-empty">No prompts here yet.</div>'}</div>`;
    const q = box.querySelector('#pq');
    q.addEventListener('input', U.debounce(() => { query = q.value; renderPrompts(box); box.querySelector('#pq').focus(); }, 200));
    box.querySelectorAll('[data-cat]').forEach((b) => b.addEventListener('click', () => { cat = b.dataset.cat; renderPrompts(box); }));
    box.querySelector('#p-new').addEventListener('click', () => editPrompt(null, () => renderPrompts(box)));
    box.querySelector('#p-export').addEventListener('click', () => U.download(new Blob([JSON.stringify({ app: 'karthik-ai-prompts', prompts, skills: customSkills }, null, 2)], { type: 'application/json' }), 'karthik-ai-prompts.json'));
    box.querySelector('#p-import').addEventListener('click', () => {
      const i = U.el('<input type="file" accept="application/json,.json" hidden>');
      document.body.appendChild(i);
      i.addEventListener('change', async () => {
        try {
          const j = JSON.parse(await U.readText(i.files[0]));
          const add = (j.prompts || []).filter((p) => p && p.title && p.text).map((p) => ({ id: U.uid('p'), title: String(p.title), cat: String(p.cat || 'Imported'), text: String(p.text), fav: !!p.fav }));
          prompts = [...prompts, ...add];
          savePrompts();
          (j.skills || []).filter((k) => k && k.name && k.prompt).forEach((k) => customSkills.push({ id: U.uid('s'), name: String(k.name), desc: String(k.desc || ''), prompt: String(k.prompt), icon: 'layers' }));
          S.set('skills.custom', customSkills);
          U.toast(`Imported ${add.length} prompts`, 'ok');
          renderPrompts(box);
        } catch (e) { U.toast('That file is not a valid prompts export', 'error'); }
        i.remove();
      });
      i.click();
    });
    box.querySelectorAll('.prompt-card').forEach((c) => c.addEventListener('click', async (e) => {
      const a = e.target.closest('[data-a]');
      if (!a) return;
      const p = prompts.find((x) => x.id === c.dataset.id);
      if (a.dataset.a === 'use') usePrompt(p);
      if (a.dataset.a === 'copy') { await U.copy(p.text); U.toast('Copied', 'ok', 1400); }
      if (a.dataset.a === 'fav') { p.fav = !p.fav; savePrompts(); renderPrompts(box); }
      if (a.dataset.a === 'edit') editPrompt(p, () => renderPrompts(box));
      if (a.dataset.a === 'del' && await U.confirm(`Delete "${p.title}"?`, { ok: 'Delete', danger: true })) {
        prompts = prompts.filter((x) => x !== p);
        savePrompts();
        renderPrompts(box);
      }
    }));
  }

  function editPrompt(p, after, preset) {
    const isNew = !p;
    p = p || { id: U.uid('p'), title: '', cat: 'My prompts', text: preset || '', fav: false };
    const body = U.el(`<div><div class="field"><label for="pe-t">Title</label><input class="input" id="pe-t" value="${U.esc(p.title)}"></div>
      <div class="field"><label for="pe-c">Category</label><input class="input" id="pe-c" value="${U.esc(p.cat)}"></div>
      <div class="field"><label for="pe-x">Prompt</label><textarea class="input" id="pe-x" rows="8">${U.esc(p.text)}</textarea><span class="hint">Use {{variable}} for blanks you fill in each time.</span></div></div>`);
    U.modal({
      title: isNew ? 'New prompt' : 'Edit prompt', body,
      actions: [{ label: 'Cancel' }, {
        label: 'Save', kind: 'primary', onClick: () => {
          const t = body.querySelector('#pe-t').value.trim();
          const x = body.querySelector('#pe-x').value.trim();
          if (!t || !x) { U.toast('Add a title and the prompt text', 'warn'); return false; }
          Object.assign(p, { title: t, cat: body.querySelector('#pe-c').value.trim() || 'My prompts', text: x });
          if (isNew) prompts.unshift(p);
          savePrompts();
          U.toast('Prompt saved', 'ok', 1500);
          if (after) after();
          return true;
        },
      }],
    });
  }

  function renderSkills(box) {
    const on = activeSkillIds();
    box.innerHTML = `<div class="notice info" style="margin-bottom:16px">${K.icon('info')}<div><b>Skills teach every AI expert behaviour.</b> Switched-on skills are added to the instructions of every chat message, whichever model answers. You can also toggle them from the chat header.</div></div>
      <div class="row" style="margin-bottom:14px"><button class="btn btn-primary btn-sm" id="sk-new">${K.icon('plus', 15)} New skill</button><button class="btn btn-sm" id="sk-import">${K.icon('upload', 15)} Import skill (.md)</button><span class="hint">${on.length} active</span></div>
      <div class="prompt-grid">${allSkills().map((k) => `<div class="card prompt-card" data-id="${k.id}">
        <div class="row" style="justify-content:space-between"><span class="tag ${on.includes(k.id) ? 'new' : ''}">${K.icon(k.icon || 'layers', 13)} ${on.includes(k.id) ? 'Active' : 'Off'}</span>
        ${k.id.startsWith('s') && customSkills.includes(k) ? `<span class="row" style="gap:2px"><button class="mini" data-a="edit">${K.icon('pencil', 14)}</button><button class="mini" data-a="del">${K.icon('trash', 14)}</button></span>` : ''}</div>
        <h4>${U.esc(k.name)}</h4><p>${U.esc(k.desc || k.prompt)}</p>
        <label class="check"><input type="checkbox" data-a="toggle" ${on.includes(k.id) ? 'checked' : ''}> Use in chats</label></div>`).join('')}</div>`;
    box.querySelector('#sk-new').addEventListener('click', () => editSkill(null, () => renderSkills(box)));
    box.querySelector('#sk-import').addEventListener('click', () => importSkillFile(() => renderSkills(box)));
    box.querySelectorAll('.prompt-card').forEach((c) => c.addEventListener('click', async (e) => {
      const a = e.target.closest('[data-a]');
      if (!a) return;
      const k = allSkills().find((x) => x.id === c.dataset.id);
      if (a.dataset.a === 'toggle') { toggleSkill(k.id, a.checked); renderSkills(box); }
      if (a.dataset.a === 'edit') editSkill(k, () => renderSkills(box));
      if (a.dataset.a === 'del' && await U.confirm(`Delete skill "${k.name}"?`, { ok: 'Delete', danger: true })) {
        customSkills = customSkills.filter((x) => x !== k);
        S.set('skills.custom', customSkills);
        toggleSkill(k.id, false);
        renderSkills(box);
      }
    }));
  }
  const SKILL_MAX = 12000; // characters: an active skill is sent with every message
  /** Reads a skill written as Markdown: optional `---` front matter with name / description, then the instructions. */
  function parseSkillMd(text) {
    const src = String(text || '').replace(/^\uFEFF/, '').replace(/\r\n?/g, '\n');
    const meta = {};
    let body = src;
    const fm = /^---\n([\s\S]*?)\n---[ \t]*(?:\n|$)/.exec(src);
    if (fm) {
      body = src.slice(fm[0].length);
      fm[1].split('\n').forEach((line) => {
        const kv = /^([A-Za-z_][\w-]*):[ \t]*(.*)$/.exec(line);
        if (kv) meta[kv[1].toLowerCase()] = kv[2].trim().replace(/^(["'])(.*)\1$/, '$2');
      });
    }
    body = body.trim();
    let name = meta.name || '';
    if (!name) { const h = /^#[ \t]+(.+)$/m.exec(body); name = h ? h[1].trim() : ''; }
    return { name: name.slice(0, 80), desc: (meta.description || '').slice(0, 240), prompt: body };
  }
  function importSkillFile(after) {
    const inp = Object.assign(document.createElement('input'), { type: 'file', accept: '.md,.markdown,.txt,text/markdown,text/plain', hidden: true });
    inp.addEventListener('change', async () => {
      const f = inp.files[0];
      inp.remove();
      if (!f) return;
      if (f.size > 200 * 1024) { U.toast('That file is too big to be a skill (over 200 KB).', 'warn', 5000); return; }
      try {
        const sk = parseSkillMd(await U.readText(f));
        if (!sk.prompt) { U.toast('That file has no text to use as a skill.', 'warn', 5000); return; }
        if (!sk.name) sk.name = f.name.replace(/\.[^.]+$/, '').replace(/[-_]+/g, ' ').trim().slice(0, 80);
        editSkill(null, after, sk); // shown for review first: nothing is saved until the user presses Save
      } catch (err) { U.toast('Could not read that file: ' + err.message, 'error', 6000); }
    });
    document.body.appendChild(inp);
    inp.click();
  }
  function editSkill(k, after, prefill) {
    const isNew = !k;
    k = k || Object.assign({ id: U.uid('s'), name: '', desc: '', prompt: '', icon: 'layers' }, prefill || {});
    // Saved skills keep "Name: " in front of their text; don't show it again while editing (it would double on every save).
    const raw = !isNew && k.prompt.startsWith(k.name + ': ') ? k.prompt.slice(k.name.length + 2) : k.prompt;
    const body = U.el(`<div>${prefill ? `<div class="notice info" style="margin-bottom:12px">${K.icon('info')}<div>Review this imported skill. Karthik AI adds its text to the AI's instructions — it can't give the AI new tools, so a skill that calls tools (like <code>flow_*</code>) only works in the app it was written for.</div></div>` : ''}
      <div class="field"><label for="se-n">Skill name</label><input class="input" id="se-n" value="${U.esc(k.name)}" placeholder="e.g. Instagram Reels Coach"></div>
      <div class="field"><label for="se-d">Short description</label><input class="input" id="se-d" value="${U.esc(k.desc)}"></div>
      <div class="field"><label for="se-p">Instructions for the AI</label><textarea class="input" id="se-p" rows="8" placeholder="When the user asks about…, always…">${U.esc(raw)}</textarea>
        <span class="hint" id="se-count"></span></div></div>`);
    const countEl = body.querySelector('#se-count');
    const ta = body.querySelector('#se-p');
    const drawCount = () => {
      const n = ta.value.length;
      countEl.textContent = `${U.fmtInt(n)} / ${U.fmtInt(SKILL_MAX)} characters${n > 3000 ? ' — long skills are sent with every message when switched on, so they use more tokens.' : ''}`;
      countEl.style.color = n > SKILL_MAX ? 'var(--danger)' : '';
    };
    ta.addEventListener('input', drawCount);
    drawCount();
    U.modal({
      title: isNew ? (prefill ? 'Import skill' : 'New skill') : 'Edit skill', body,
      actions: [{ label: 'Cancel' }, {
        label: 'Save', kind: 'primary', onClick: () => {
          const n = body.querySelector('#se-n').value.trim();
          const pr = body.querySelector('#se-p').value.trim();
          if (!n || !pr) { U.toast('Add a name and instructions', 'warn'); return false; }
          if (pr.length > SKILL_MAX) { U.toast(`This skill is too long (${U.fmtInt(pr.length)} characters). Keep it under ${U.fmtInt(SKILL_MAX)}.`, 'warn', 6000); return false; }
          Object.assign(k, { name: n, desc: body.querySelector('#se-d').value.trim(), prompt: `${n}: ${pr}` });
          if (isNew) customSkills.push(k);
          S.set('skills.custom', customSkills);
          if (isNew) toggleSkill(k.id, true);
          if (after) after();
          return true;
        },
      }],
    });
  }

  function renderPersonas(box) {
    const cur = S.settings.persona;
    box.innerHTML = `<div class="row" style="margin-bottom:14px"><button class="btn btn-primary btn-sm" id="pp-new">${K.icon('plus', 15)} New persona</button><span class="hint">A persona is the base personality and rules for every answer.</span></div>
      <div class="prompt-grid">${allPersonas().map((p) => `<div class="card prompt-card" data-id="${p.id}">
        <div class="row" style="justify-content:space-between"><span class="tag ${p.id === cur ? 'new' : ''}">${p.id === cur ? 'In use' : 'Persona'}</span>
        ${customPersonas.includes(p) ? `<span class="row" style="gap:2px"><button class="mini" data-a="edit">${K.icon('pencil', 14)}</button><button class="mini" data-a="del">${K.icon('trash', 14)}</button></span>` : ''}</div>
        <h4>${U.esc(p.name)}</h4><p>${U.esc(p.prompt)}</p>
        <div class="row"><button class="btn btn-sm ${p.id === cur ? '' : 'btn-primary'}" data-a="use" ${p.id === cur ? 'disabled' : ''}>${p.id === cur ? 'Selected' : 'Use'}</button></div></div>`).join('')}</div>`;
    box.querySelector('#pp-new').addEventListener('click', () => editPersona(null, () => renderPersonas(box)));
    box.querySelectorAll('.prompt-card').forEach((c) => c.addEventListener('click', async (e) => {
      const a = e.target.closest('[data-a]');
      if (!a) return;
      const p = allPersonas().find((x) => x.id === c.dataset.id);
      if (a.dataset.a === 'use') { setPersona(p.id); renderPersonas(box); }
      if (a.dataset.a === 'edit') editPersona(p, () => renderPersonas(box));
      if (a.dataset.a === 'del' && await U.confirm(`Delete persona "${p.name}"?`, { ok: 'Delete', danger: true })) {
        customPersonas = customPersonas.filter((x) => x !== p);
        S.set('personas.custom', customPersonas);
        if (S.settings.persona === p.id) setPersona('default');
        renderPersonas(box);
      }
    }));
  }
  function setPersona(id) {
    S.settings.persona = id;
    S.saveSettings();
    document.dispatchEvent(new CustomEvent('kai:persona'));
  }
  function editPersona(p, after) {
    const isNew = !p;
    p = p || { id: U.uid('r'), name: '', prompt: '' };
    const body = U.el(`<div><div class="field"><label for="pr-n">Name</label><input class="input" id="pr-n" value="${U.esc(p.name)}"></div>
      <div class="field"><label for="pr-p">Instructions</label><textarea class="input" id="pr-p" rows="8" placeholder="You are…">${U.esc(p.prompt)}</textarea></div></div>`);
    U.modal({
      title: isNew ? 'New persona' : 'Edit persona', body,
      actions: [{ label: 'Cancel' }, {
        label: 'Save', kind: 'primary', onClick: () => {
          const n = body.querySelector('#pr-n').value.trim();
          const pr = body.querySelector('#pr-p').value.trim();
          if (!n || !pr) { U.toast('Add a name and instructions', 'warn'); return false; }
          Object.assign(p, { name: n, prompt: pr });
          if (isNew) customPersonas.push(p);
          S.set('personas.custom', customPersonas);
          if (after) after();
          return true;
        },
      }],
    });
  }

  let magicAbort = null;
  function renderMagic(box) {
    const models = K.providers.models.all().filter((m) => m.chat);
    const h = helperModel();
    box.innerHTML = `<div class="grid grid-2">
      <div class="card"><h3>Your rough idea</h3><p class="card-sub">Write it any way — Hinglish is fine. Magic Prompt turns it into a detailed, pro-level prompt.</p>
        <textarea class="input" id="mg-in" rows="7" placeholder="e.g. ek video chahiye jisme mumbai ki raat ho, rain, cinematic"></textarea>
        <div class="row" style="margin-top:12px">
          <select class="input select grow" id="mg-target" aria-label="Prompt type">${Object.keys(TARGETS).map((t) => `<option value="${t}">${{ chat: 'For a chat answer', image: 'For an image', video: 'For a video (Omni / Veo / Flow)', code: 'For code', writing: 'For writing', social: 'For a social post' }[t]}</option>`).join('')}</select>
          <select class="input select grow" id="mg-model" aria-label="Model used">${models.length ? models.map((m) => `<option value="${m.provider}|${U.esc(m.id)}" ${h && h.provider === m.provider && h.id === m.id ? 'selected' : ''}>${U.esc(K.providers.PROVIDERS[m.provider].name)} · ${U.esc(m.name)}</option>`).join('') : '<option value="">Connect an AI first</option>'}</select>
        </div>
        <button class="btn btn-primary" id="mg-go" style="margin-top:12px;width:100%">${K.icon('sparkles', 16)} Make it magic</button></div>
      <div class="card"><h3>Magic prompt</h3><p class="card-sub">Edit it if you like, then send it where you need it.</p>
        <div class="magic-out" id="mg-out" contenteditable="true" aria-label="Improved prompt"></div>
        <div class="row" style="margin-top:12px">
          <button class="btn btn-sm btn-primary" data-send="chat">${K.icon('chat', 15)} Use in chat</button>
          <button class="btn btn-sm" data-send="studio">${K.icon('image', 15)} Image Studio</button>
          <button class="btn btn-sm" data-send="video">${K.icon('film', 15)} Video Studio</button>
          <button class="btn btn-sm" data-send="save">${K.icon('book', 15)} Save</button>
          <button class="btn btn-sm btn-ghost" data-send="copy">${K.icon('copy', 15)} Copy</button></div></div></div>`;
    const out = box.querySelector('#mg-out');
    box.querySelector('#mg-go').addEventListener('click', async (e) => {
      const btn = e.currentTarget;
      const v = box.querySelector('#mg-model').value;
      if (!v) { location.hash = '#connect'; return; }
      const [provider, ...rest] = v.split('|');
      const model = { provider, id: rest.join('|') };
      S.settings.helperModel = model;
      S.saveSettings();
      if (magicAbort) magicAbort.abort();
      magicAbort = new AbortController();
      btn.disabled = true;
      btn.innerHTML = `${K.icon('sparkles', 16)} Working…`;
      out.textContent = '';
      try {
        await magic(box.querySelector('#mg-in').value, box.querySelector('#mg-target').value, { model, signal: magicAbort.signal, onDelta: (_, full) => { out.textContent = full; } });
      } catch (err) { if (err.name !== 'AbortError') U.toast(err.message, 'error', 6000); }
      btn.disabled = false;
      btn.innerHTML = `${K.icon('sparkles', 16)} Make it magic`;
    });
    box.querySelectorAll('[data-send]').forEach((b) => b.addEventListener('click', async () => {
      const text = out.innerText.trim();
      if (!text) { U.toast('Generate a magic prompt first', 'warn'); return; }
      const t = b.dataset.send;
      if (t === 'chat') { location.hash = '#chat'; K.chat.insert(text); }
      if (t === 'studio') { location.hash = '#studio'; K.studio.setPrompt(text); }
      if (t === 'video') { location.hash = '#video'; K.video.setPrompt(text); }
      if (t === 'save') editPrompt(null, null, text);
      if (t === 'copy') { await U.copy(text); U.toast('Copied', 'ok', 1400); }
    }));
  }

  K.prompts = {
    PERSONAS, SKILLS, allSkills, allPersonas, activeSkills, activeSkillIds, toggleSkill, getPersona, setPersona,
    systemPrompt, magic, picker, usePrompt, fillVars, render, helperModel,
    openTab(t) { tab = t; },
  };
})(window.KAI);
