/* Karthik AI — AI provider adapters.
   Calls the official REST APIs straight from the browser with the user's own API key:
   - Anthropic Messages API      https://api.anthropic.com/v1/messages
   - OpenAI Responses API        https://api.openai.com/v1/responses
   - Google Gemini API           https://generativelanguage.googleapis.com/v1beta
   Model lists come live from each provider's /models endpoint, so you only ever see
   models your own key can use. */
'use strict';
(function (K) {
  const U = K.util;
  const S = K.store;

  const PROVIDERS = {
    anthropic: {
      id: 'anthropic', name: 'Claude', company: 'Anthropic', letter: 'C',
      keyHint: 'sk-ant-…',
      blurb: 'Claude models through the Claude Developer Platform (API).',
      links: {
        signup: 'https://platform.claude.com/',
        keys: 'https://platform.claude.com/settings/keys',
        usage: 'https://platform.claude.com/usage',
        billing: 'https://platform.claude.com/settings/billing',
        app: 'https://claude.ai/',
        pricing: 'https://claude.com/pricing',
        docs: 'https://platform.claude.com/docs',
      },
      subNote: 'A Claude Pro plan works inside claude.ai only. API usage is billed separately on the Claude Console.',
    },
    openai: {
      id: 'openai', name: 'ChatGPT', company: 'OpenAI', letter: 'G',
      keyHint: 'sk-…',
      blurb: 'GPT models through the OpenAI API platform.',
      links: {
        signup: 'https://platform.openai.com/signup',
        keys: 'https://platform.openai.com/api-keys',
        usage: 'https://platform.openai.com/usage',
        billing: 'https://platform.openai.com/settings/organization/billing/overview',
        app: 'https://chatgpt.com/',
        pricing: 'https://openai.com/api/pricing/',
        docs: 'https://platform.openai.com/docs',
      },
      subNote: 'ChatGPT Plus / Pro works inside chatgpt.com only. API usage is billed separately on platform.openai.com.',
    },
    google: {
      id: 'google', name: 'Gemini', company: 'Google', letter: 'G',
      keyHint: 'AIza…',
      blurb: 'Gemini models through the Gemini API (Google AI Studio). Has a free tier.',
      links: {
        signup: 'https://accounts.google.com/signup',
        keys: 'https://aistudio.google.com/apikey',
        usage: 'https://aistudio.google.com/',
        usageHint: 'In AI Studio open Dashboard → Usage.',
        app: 'https://gemini.google.com/',
        studio: 'https://aistudio.google.com/',
        pricing: 'https://ai.google.dev/gemini-api/docs/pricing',
        limits: 'https://ai.google.dev/gemini-api/docs/rate-limits',
        terms: 'https://ai.google.dev/gemini-api/terms',
        docs: 'https://ai.google.dev/gemini-api/docs',
      },
      subNote: 'The Gemini app plan is separate from the Gemini API key. On the free API tier, Google’s terms let it use your prompts to improve its products.',
    },
    deepseek: {
      id: 'deepseek', name: 'DeepSeek', company: 'DeepSeek', letter: 'D', compat: true, vision: false,
      baseUrl: 'https://api.deepseek.com', keyHint: 'sk-…',
      blurb: 'DeepSeek models through the DeepSeek API. Low cost, open-weight models.',
      links: {
        signup: 'https://platform.deepseek.com/', keys: 'https://platform.deepseek.com/api_keys',
        usage: 'https://platform.deepseek.com/usage', pricing: 'https://api-docs.deepseek.com/quick_start/pricing', docs: 'https://api-docs.deepseek.com/',
      },
      subNote: 'Pay-as-you-go API, separate from the free DeepSeek chat app.',
    },
    openrouter: {
      id: 'openrouter', name: 'OpenRouter', company: 'OpenRouter', letter: 'R', compat: true,
      baseUrl: 'https://openrouter.ai/api/v1', keyHint: 'sk-or-…',
      blurb: 'One key for hundreds of models, including free open-source ones (ids ending in :free).',
      links: {
        signup: 'https://openrouter.ai/', keys: 'https://openrouter.ai/keys', usage: 'https://openrouter.ai/activity',
        pricing: 'https://openrouter.ai/models', docs: 'https://openrouter.ai/docs',
      },
      subNote: 'Free models have their own rate limits set by OpenRouter.',
    },
    ollama: {
      id: 'ollama', name: 'Ollama', company: 'Ollama (local)', letter: 'L', compat: true, optionalKey: true, editableUrl: true,
      baseUrl: 'http://127.0.0.1:11434/v1', keyHint: 'not needed',
      blurb: 'Free open-source models running on your own computer. Nothing leaves your machine.',
      links: { signup: 'https://ollama.com/download', docs: 'https://docs.ollama.com/', pricing: 'https://ollama.com/download', usage: 'https://docs.ollama.com/faq' },
      subNote: 'Ollama accepts browser requests from 127.0.0.1 by default. Open Karthik AI at http://127.0.0.1:… or set OLLAMA_ORIGINS for other addresses.',
    },
    custom: {
      id: 'custom', name: 'Custom', company: 'OpenAI-compatible endpoint', letter: '+', compat: true, optionalKey: true, editableUrl: true,
      baseUrl: '', keyHint: 'optional',
      blurb: 'Any OpenAI-compatible server: LM Studio, vLLM, Groq, Together, a company gateway…',
      links: { signup: 'https://platform.openai.com/docs/api-reference/chat', docs: 'https://platform.openai.com/docs/api-reference/chat', pricing: 'https://platform.openai.com/docs/api-reference/chat', usage: 'https://platform.openai.com/docs/api-reference/chat' },
      subNote: 'The server must allow browser (CORS) requests from this page.',
    },
  };
  const ORDER = ['anthropic', 'openai', 'google', 'deepseek', 'openrouter', 'ollama', 'custom'];
  const MAIN = ['anthropic', 'openai', 'google'];
  const baseUrl = (p) => ((S.settings.baseUrls && S.settings.baseUrls[p]) || PROVIDERS[p].baseUrl || '').trim().replace(/\/+$/, '');
  const compatHeaders = (p, key) => {
    const h = { 'content-type': 'application/json' };
    if (key && key !== 'none') h.authorization = 'Bearer ' + key;
    if (p === 'openrouter') h['X-Title'] = 'Karthik AI';
    return h;
  };
  const GEM = 'https://generativelanguage.googleapis.com/v1beta';
  // Gemini also works with Google sign-in (an OAuth token, see js/auth.js). A saved Gemini API key is used first.
  const GOAUTH = '__google_sign_in__';
  const credOf = (p) => S.getKey(p) || (p === 'google' && S.geminiOAuthOn() ? GOAUTH : '');
  const googleSignInUsed = () => !S.getKey('google') && S.geminiOAuthOn();

  /* ---------- errors ---------- */
  class ApiError extends Error {
    constructor(message, status, provider) {
      super(message);
      this.status = status;
      this.provider = provider;
    }
  }
  async function readError(res, provider) {
    let text = '';
    try { text = await res.text(); } catch (e) { /* ignore */ }
    let msg = '';
    try {
      const j = JSON.parse(text);
      const e = Array.isArray(j) ? j[0] && j[0].error : j.error;
      msg = (e && (e.message || e.type)) || j.message || '';
    } catch (e) { msg = text.slice(0, 300); }
    const name = PROVIDERS[provider].name;
    let hint = '';
    if (provider === 'google' && googleSignInUsed() && (res.status === 401 || res.status === 403)) {
      if (res.status === 401 && K.auth) K.auth.expire(); // the token is no good any more: ask for a fresh sign-in
      hint = res.status === 401
        ? 'Your Google sign-in for Gemini expired or was refused. Press "Renew Google sign-in", then try again.'
        : 'Google refused the sign-in for Gemini. Check that the Generative Language API is turned on in your Cloud project, that the project ID on the Sign in page is right, and that you allowed Gemini access.';
    } else if (res.status === 401 || (res.status === 403 && provider !== 'google')) hint = `Your ${name} API key was rejected. Check it in Connections.`;
    else if (res.status === 403) hint = 'Gemini refused the key. Check the key and that the Gemini API is enabled for it.';
    else if (res.status === 404) hint = 'This model is not available for your key. Pick another model.';
    else if (res.status === 429) hint = `${name} rate limit or quota reached. Wait a bit, add credits, or switch model.`;
    else if (res.status === 529 || res.status === 503) hint = `${name} is overloaded right now. Try again in a moment.`;
    else if (res.status === 402) hint = `${name} says billing is needed. Add credits on the provider dashboard.`;
    return new ApiError([hint, msg].filter(Boolean).join(' — ') || `HTTP ${res.status}`, res.status, provider);
  }
  const netError = (e, provider) => {
    if (e && e.name === 'AbortError') return e;
    if (e instanceof ApiError) return e;
    if (provider === 'ollama') return new ApiError(`Could not reach Ollama at ${baseUrl('ollama')}. Make sure Ollama is running and allows this page (see the note in Connections).`, 0, provider);
    if (provider === 'custom') return new ApiError(`Could not reach ${baseUrl('custom') || 'the custom endpoint'}. Check the URL and that the server allows browser (CORS) requests.`, 0, provider);
    return new ApiError(`Could not reach ${PROVIDERS[provider].company}. Check your internet connection (or an ad/script blocker).`, 0, provider);
  };

  /* ---------- SSE reader ---------- */
  async function* sse(res) {
    const reader = res.body.getReader();
    const dec = new TextDecoder();
    let buf = '';
    for (;;) {
      const { value, done } = await reader.read();
      if (done) break;
      buf += dec.decode(value, { stream: true });
      let idx;
      while ((idx = buf.search(/\r?\n\r?\n/)) >= 0) {
        const raw = buf.slice(0, idx);
        buf = buf.slice(idx + (buf[idx] === '\r' ? 4 : 2));
        let event = 'message';
        const data = [];
        for (const line of raw.split(/\r?\n/)) {
          if (line.startsWith('event:')) event = line.slice(6).trim();
          else if (line.startsWith('data:')) data.push(line.slice(5).replace(/^ /, ''));
        }
        if (data.length) yield { event, data: data.join('\n') };
      }
    }
    if (buf.trim()) {
      const data = buf.split(/\r?\n/).filter((l) => l.startsWith('data:')).map((l) => l.slice(5).trim()).join('\n');
      if (data) yield { event: 'message', data };
    }
  }

  /* ---------- headers ---------- */
  const anthropicHeaders = (key) => ({
    'content-type': 'application/json',
    'x-api-key': key,
    'anthropic-version': '2023-06-01',
    'anthropic-dangerous-direct-browser-access': 'true',
  });
  const openaiHeaders = (key) => ({ 'content-type': 'application/json', authorization: 'Bearer ' + key });
  const googleAuth = (key) => {
    if (key !== GOAUTH) return { 'x-goog-api-key': key };
    if (!K.auth) throw new ApiError('Google sign-in is not available on this page. Add a Gemini API key in Connections.', 0, 'google');
    return K.auth.geminiAuthHeaders(); // Bearer token (+ x-goog-user-project); throws when the sign-in expired
  };
  const googleHeaders = (key) => Object.assign({ 'content-type': 'application/json' }, googleAuth(key));
  // A video link that plays without headers. Only possible with an API key: a sign-in token never goes into a URL.
  const keyedUrl = (uri, key) => (key === GOAUTH ? '' : uri + (uri.includes('?') ? '&' : '?') + 'key=' + encodeURIComponent(key));

  /* ---------- model lists ---------- */
  const OPENAI_SKIP = /(embedding|moderation|whisper|tts|transcribe|realtime|audio|dall-e|davinci|babbage|-instruct|search|computer-use|deep-research|sora|image)/i;
  function prettify(id) {
    return id.replace(/^models\//, '').replace(/-/g, ' ').replace(/\b(gpt|o\d|ai)\b/gi, (m) => m.toUpperCase())
      .replace(/\b([a-z])/g, (m) => m.toUpperCase()).replace(/GPT /, 'GPT-');
  }
  function geminiRank(id) {
    const m = /gemini-(\d+(?:\.\d+)?)/.exec(id);
    const g = /^gemma-(\d+)/.exec(id);
    let v = m ? parseFloat(m[1]) * 100 : (g ? parseFloat(g[1]) : 0);
    if (/latest/.test(id)) v += 40;
    if (/pro/.test(id)) v += 3;
    else if (/flash(?!-lite)/.test(id)) v += 2;
    if (/lite/.test(id)) v -= 1;
    if (/(preview|exp)/.test(id)) v -= 0.5;
    return v;
  }

  async function listModels(provider, key) {
    key = key || credOf(provider);
    if (!key) throw new ApiError('No API key saved', 0, provider);
    try {
      if (provider === 'anthropic') {
        const out = [];
        let after = '';
        for (let page = 0; page < 10; page++) {
          const res = await fetch(`https://api.anthropic.com/v1/models?limit=100${after ? '&after_id=' + encodeURIComponent(after) : ''}`, { headers: anthropicHeaders(key) });
          if (!res.ok) throw await readError(res, provider);
          const j = await res.json();
          (j.data || []).forEach((m) => out.push({
            provider, id: m.id, name: m.display_name || prettify(m.id),
            created: Date.parse(m.created_at) || 0, chat: true, image: false,
          }));
          if (!j.has_more || !j.last_id) break;
          after = j.last_id;
        }
        return out.sort((a, b) => b.created - a.created);
      }
      if (provider === 'openai') {
        const res = await fetch('https://api.openai.com/v1/models', { headers: openaiHeaders(key) });
        if (!res.ok) throw await readError(res, provider);
        const j = await res.json();
        const out = [];
        (j.data || []).forEach((m) => {
          const id = m.id;
          const isImage = /^(gpt-image|dall-e-[23]|chatgpt-image)/.test(id);
          const isChat = /^(gpt-|o\d|chatgpt-|codex)/.test(id) && !OPENAI_SKIP.test(id);
          if (!isImage && !isChat) return;
          out.push({ provider, id, name: prettify(id), created: (m.created || 0) * 1000, chat: isChat, image: isImage });
        });
        return out.sort((a, b) => b.created - a.created);
      }
      if (provider === 'google') {
        const out = [];
        let token = '';
        for (let page = 0; page < 10; page++) {
          const res = await fetch(`${GEM}/models?pageSize=1000${token ? '&pageToken=' + encodeURIComponent(token) : ''}`, { headers: googleHeaders(key) });
          if (!res.ok) throw await readError(res, provider);
          const j = await res.json();
          (j.models || []).forEach((m) => {
            const id = (m.name || '').replace(/^models\//, '');
            const methods = m.supportedGenerationMethods || [];
            const gen = methods.includes('generateContent');
            const isImage = (gen && /image/.test(id) && !/embedding/.test(id)) || (methods.includes('predict') && /^imagen/.test(id));
            const isOmni = /omni/i.test(id);
            const isVideo = isOmni || (methods.includes('predictLongRunning') && /veo|video/i.test(id));
            const isChat = gen && !isImage && !isOmni && !/(embedding|aqa|tts|live|native-audio|robotics|computer-use|veo|lyria)/i.test(id);
            if (!isChat && !isImage && !isVideo) return;
            out.push({
              provider, id, name: m.displayName || prettify(id), created: 0, rank: geminiRank(id),
              chat: isChat, image: isImage, video: isVideo, videoApi: isOmni ? 'interactions' : 'veo',
              imageMethod: methods.includes('predict') && /^imagen/.test(id) ? 'predict' : 'generate',
              inputLimit: m.inputTokenLimit, outputLimit: m.outputTokenLimit, description: m.description || '',
            });
          });
          if (!j.nextPageToken) break;
          token = j.nextPageToken;
        }
        return out.sort((a, b) => b.rank - a.rank || a.id.localeCompare(b.id));
      }
      if (PROVIDERS[provider].compat) {
        const base = baseUrl(provider);
        if (!base) throw new ApiError('Add the endpoint URL first.', 0, provider);
        const res = await fetch(`${base}/models`, { headers: compatHeaders(provider, key) });
        if (!res.ok) throw await readError(res, provider);
        const j = await res.json();
        const arr = Array.isArray(j) ? j : (j.data || j.models || []);
        return arr.map((m) => {
          const id = m.id || m.name || m.model;
          const free = /:free$/.test(id || '') || !!(m.pricing && Number(m.pricing.prompt) === 0 && Number(m.pricing.completion) === 0);
          const mods = m.architecture && m.architecture.input_modalities;
          return {
            provider, id, name: m.name && m.name !== id ? m.name : prettify(id || ''), created: (m.created || 0) * 1000,
            chat: true, image: false, free, vision: Array.isArray(mods) ? mods.includes('image') : PROVIDERS[provider].vision !== false,
          };
        }).filter((m) => m.id && !/(embed|whisper|tts|rerank|moderation)/i.test(m.id))
          .sort((a, b) => (b.created - a.created) || a.id.localeCompare(b.id));
      }
      return [];
    } catch (e) { throw netError(e, provider); }
  }

  /* ---------- model cache ---------- */
  const M = {
    cache: S.get('models', {}),
    all() { return ORDER.flatMap((p) => (S.hasKey(p) ? (M.cache[p] && M.cache[p].list) || [] : [])); },
    chat(p) { return ((M.cache[p] && M.cache[p].list) || []).filter((m) => m.chat); },
    image(p) { return ((M.cache[p] && M.cache[p].list) || []).filter((m) => m.image); },
    video(p) { return ((M.cache[p] && M.cache[p].list) || []).filter((m) => m.video); },
    find(provider, id) { return ((M.cache[provider] && M.cache[provider].list) || []).find((m) => m.id === id); },
    async refresh(provider) {
      const list = await listModels(provider);
      M.cache[provider] = { list, at: Date.now() };
      S.set('models', M.cache);
      document.dispatchEvent(new CustomEvent('kai:models'));
      return list;
    },
    clear(provider) {
      delete M.cache[provider];
      S.set('models', M.cache);
      document.dispatchEvent(new CustomEvent('kai:models'));
    },
    /** A sensible default chat model for a provider: its newest general model. */
    pickDefault(provider) {
      const list = M.chat(provider);
      if (!list.length) return null;
      if (provider === 'google') {
        return list.find((m) => /flash/.test(m.id) && !/lite|preview|exp|latest/.test(m.id)) || list[0];
      }
      if (provider === 'openai') {
        return list.find((m) => /^gpt-\d/.test(m.id) && !/(mini|nano|codex|chat-latest|-\d{4}-\d{2}-\d{2})/.test(m.id)) || list[0];
      }
      return list.find((m) => /sonnet/.test(m.id)) || list[0];
    },
    isNew(m) {
      if (m.provider !== 'google' && !m.created) return false;
      const list = m.chat ? M.chat(m.provider) : m.video ? M.video(m.provider) : M.image(m.provider);
      return list.findIndex((x) => x.id === m.id) < 3;
    },
  };

  /* ---------- message conversion ---------- */
  // Unified message: { role: 'user'|'assistant', text, attachments: [...] }
  const textOfFile = (a) => `File: ${a.name}\n\`\`\`\n${a.text}\n\`\`\``;
  const noteOf = (a, provider) => {
    if (a.kind === 'audio') return `[Audio file "${a.name}" attached. ${provider === 'google' ? 'It is too large to send inline.' : 'This model cannot listen to audio. Switch to a Gemini model to analyse audio.'}]`;
    if (a.kind === 'video') return `[Video "${a.name}" attached but no frames could be extracted.]`;
    return `[File "${a.name}" (${a.mime || 'unknown type'}, ${U.fmtBytes(a.size)}) attached. Its contents can't be read in the browser. Ask for PDF, text or image formats.]`;
  };
  const framesIntro = (a) => `[Video "${a.name}" (${U.fmtTime(a.duration)}) — ${a.frames.length} frames sampled at ${a.frames.map((f) => U.fmtTime(f.t)).join(', ')}]`;

  function anthropicContent(m) {
    const c = [];
    for (const a of m.attachments || []) {
      if (a.kind === 'image' && a.data) c.push({ type: 'image', source: { type: 'base64', media_type: a.mime, data: a.data } });
      else if (a.kind === 'pdf' && a.data) {
        c.push({ type: 'text', text: `[PDF: ${a.name}]` });
        c.push({ type: 'document', source: { type: 'base64', media_type: 'application/pdf', data: a.data } });
      } else if (a.kind === 'text') c.push({ type: 'text', text: textOfFile(a) });
      else if (a.kind === 'video' && a.frames && a.frames.length) {
        c.push({ type: 'text', text: framesIntro(a) });
        a.frames.forEach((f) => c.push({ type: 'image', source: { type: 'base64', media_type: 'image/jpeg', data: f.data } }));
      } else c.push({ type: 'text', text: noteOf(a, 'anthropic') });
    }
    if (m.text && m.text.trim()) c.push({ type: 'text', text: m.text });
    if (!c.length) c.push({ type: 'text', text: '(empty message)' });
    return c;
  }
  function openaiContent(m) {
    if (m.role === 'assistant') return m.text || ' ';
    const c = [];
    for (const a of m.attachments || []) {
      if (a.kind === 'image' && a.data) c.push({ type: 'input_image', image_url: U.dataURL(a.mime, a.data) });
      else if (a.kind === 'pdf' && a.data) c.push({ type: 'input_file', filename: a.name, file_data: U.dataURL('application/pdf', a.data) });
      else if (a.kind === 'text') c.push({ type: 'input_text', text: textOfFile(a) });
      else if (a.kind === 'video' && a.frames && a.frames.length) {
        c.push({ type: 'input_text', text: framesIntro(a) });
        a.frames.forEach((f) => c.push({ type: 'input_image', image_url: U.dataURL('image/jpeg', f.data) }));
      } else c.push({ type: 'input_text', text: noteOf(a, 'openai') });
    }
    if (m.text && m.text.trim()) c.push({ type: 'input_text', text: m.text });
    if (!c.length) c.push({ type: 'input_text', text: '(empty message)' });
    return c;
  }
  const GEMINI_INLINE_MAX = 14 * 1024 * 1024;
  function geminiParts(m) {
    if (m.role === 'assistant') return [{ text: m.text || ' ' }];
    const p = [];
    for (const a of m.attachments || []) {
      if ((a.kind === 'image' || a.kind === 'pdf') && a.data) p.push({ inlineData: { mimeType: a.kind === 'pdf' ? 'application/pdf' : a.mime, data: a.data } });
      else if (a.kind === 'text') p.push({ text: textOfFile(a) });
      else if (a.kind === 'video' && a.data && U.b64Size(a.data) <= GEMINI_INLINE_MAX) {
        p.push({ text: `[Video: ${a.name}]` });
        p.push({ inlineData: { mimeType: a.mime || 'video/mp4', data: a.data } });
      } else if (a.kind === 'video' && a.frames && a.frames.length) {
        p.push({ text: framesIntro(a) });
        a.frames.forEach((f) => p.push({ inlineData: { mimeType: 'image/jpeg', data: f.data } }));
      } else if (a.kind === 'audio' && a.data && U.b64Size(a.data) <= GEMINI_INLINE_MAX) {
        p.push({ text: `[Audio: ${a.name}]` });
        p.push({ inlineData: { mimeType: a.mime || 'audio/mpeg', data: a.data } });
      } else p.push({ text: noteOf(a, 'google') });
    }
    if (m.text && m.text.trim()) p.push({ text: m.text });
    if (!p.length) p.push({ text: '(empty message)' });
    return p;
  }

  /** Merge consecutive same-role turns and make sure the conversation starts with the user. */
  function normalize(messages) {
    const out = [];
    for (const m of messages) {
      const last = out[out.length - 1];
      if (last && last.role === m.role) {
        out[out.length - 1] = {
          role: m.role,
          text: [last.text, m.text].filter(Boolean).join('\n\n'),
          attachments: [...(last.attachments || []), ...(m.attachments || [])],
        };
      } else out.push({ role: m.role, text: m.text || '', attachments: m.attachments || [] });
    }
    while (out.length && out[0].role !== 'user') out.shift();
    return out;
  }

  /* ---------- streaming chat ---------- */
  /**
   * streamChat({ provider, model, system, messages, maxTokens, signal, onDelta })
   * resolves { text, usage: { input, output }, stop }
   */
  async function streamChat(opts) {
    const { provider } = opts;
    const key = credOf(provider);
    if (!key) throw new ApiError(`${PROVIDERS[provider].name} is not connected. Add an API key in Connections.`, 0, provider);
    const messages = normalize(opts.messages);
    try {
      if (provider === 'anthropic') return await anthropicStream(key, opts, messages);
      if (provider === 'openai') return await openaiStream(key, opts, messages);
      if (provider === 'google') return await geminiStream(key, opts, messages);
      if (PROVIDERS[provider].compat) return await compatStream(key, opts, messages);
    } catch (e) { throw netError(e, provider); }
    throw new Error('Unknown provider');
  }

  async function anthropicStream(key, opts, messages, retried) {
    const body = {
      model: opts.model,
      max_tokens: retried ? 4096 : (opts.maxTokens || 8192),
      messages: messages.map((m) => ({ role: m.role, content: anthropicContent(m) })),
      stream: true,
    };
    if (opts.system) body.system = opts.system;
    const res = await fetch('https://api.anthropic.com/v1/messages', {
      method: 'POST', headers: anthropicHeaders(key), body: JSON.stringify(body), signal: opts.signal,
    });
    if (!res.ok) {
      const err = await readError(res, 'anthropic');
      if (!retried && res.status === 400 && /max_tokens/i.test(err.message)) return anthropicStream(key, opts, messages, true);
      throw err;
    }
    let text = '';
    const usage = { input: 0, output: 0 };
    let stop = '';
    for await (const ev of sse(res)) {
      let d;
      try { d = JSON.parse(ev.data); } catch (e) { continue; }
      if (d.type === 'message_start' && d.message && d.message.usage) {
        const u = d.message.usage;
        usage.input = (u.input_tokens || 0) + (u.cache_read_input_tokens || 0) + (u.cache_creation_input_tokens || 0);
        usage.output = u.output_tokens || 0;
      } else if (d.type === 'content_block_delta' && d.delta && d.delta.type === 'text_delta') {
        text += d.delta.text;
        opts.onDelta && opts.onDelta(d.delta.text, text);
      } else if (d.type === 'message_delta') {
        if (d.usage) {
          if (d.usage.output_tokens != null) usage.output = d.usage.output_tokens;
          if (d.usage.input_tokens) usage.input = Math.max(usage.input, d.usage.input_tokens);
        }
        // end_turn / stop_sequence are normal endings; anything else (max_tokens, refusal…) is shown to the user.
        if (d.delta && d.delta.stop_reason && !/^(end_turn|stop_sequence)$/.test(d.delta.stop_reason)) stop = d.delta.stop_reason;
      } else if (d.type === 'error') {
        throw new ApiError((d.error && d.error.message) || 'Claude stream error', 500, 'anthropic');
      }
    }
    return { text, usage, stop };
  }

  async function openaiStream(key, opts, messages) {
    const body = {
      model: opts.model,
      input: messages.map((m) => ({ role: m.role, content: openaiContent(m) })),
      stream: true,
      store: false,
    };
    if (opts.system) body.instructions = opts.system;
    const res = await fetch('https://api.openai.com/v1/responses', {
      method: 'POST', headers: openaiHeaders(key), body: JSON.stringify(body), signal: opts.signal,
    });
    if (!res.ok) throw await readError(res, 'openai');
    let text = '';
    const usage = { input: 0, output: 0 };
    let stop = '';
    for await (const ev of sse(res)) {
      if (ev.data === '[DONE]') break;
      let d;
      try { d = JSON.parse(ev.data); } catch (e) { continue; }
      const t = d.type || ev.event;
      if (t === 'response.output_text.delta' || t === 'response.refusal.delta') {
        text += d.delta || '';
        opts.onDelta && opts.onDelta(d.delta || '', text);
      } else if (t === 'response.completed' || t === 'response.incomplete') {
        const u = d.response && d.response.usage;
        if (u) { usage.input = u.input_tokens || 0; usage.output = u.output_tokens || 0; }
        if (t === 'response.incomplete') stop = (d.response.incomplete_details && d.response.incomplete_details.reason) || 'incomplete';
      } else if (t === 'response.failed') {
        throw new ApiError((d.response && d.response.error && d.response.error.message) || 'OpenAI response failed', 500, 'openai');
      } else if (t === 'error') {
        throw new ApiError(d.message || (d.error && d.error.message) || 'OpenAI stream error', 500, 'openai');
      }
    }
    return { text, usage, stop };
  }

  async function geminiStream(key, opts, messages) {
    const noSystem = /^gemma/.test(opts.model);
    const contents = messages.map((m) => ({ role: m.role === 'assistant' ? 'model' : 'user', parts: geminiParts(m) }));
    if (opts.system && noSystem && contents.length) contents[0].parts.unshift({ text: `Instructions: ${opts.system}\n\n` });
    const body = { contents };
    if (opts.system && !noSystem) body.systemInstruction = { parts: [{ text: opts.system }] };
    const res = await fetch(`${GEM}/models/${encodeURIComponent(opts.model)}:streamGenerateContent?alt=sse`, {
      method: 'POST', headers: googleHeaders(key), body: JSON.stringify(body), signal: opts.signal,
    });
    if (!res.ok) throw await readError(res, 'google');
    let text = '';
    const usage = { input: 0, output: 0 };
    let stop = '';
    for await (const ev of sse(res)) {
      let d;
      try { d = JSON.parse(ev.data); } catch (e) { continue; }
      if (d.error) throw new ApiError(d.error.message || 'Gemini error', d.error.code || 500, 'google');
      if (d.promptFeedback && d.promptFeedback.blockReason) {
        throw new ApiError(`Gemini blocked this prompt (${d.promptFeedback.blockReason}).`, 400, 'google');
      }
      const cand = d.candidates && d.candidates[0];
      if (cand && cand.content && cand.content.parts) {
        for (const p of cand.content.parts) {
          if (p.text && !p.thought) {
            text += p.text;
            opts.onDelta && opts.onDelta(p.text, text);
          }
        }
      }
      if (cand && cand.finishReason && cand.finishReason !== 'STOP') stop = cand.finishReason;
      if (d.usageMetadata) {
        usage.input = d.usageMetadata.promptTokenCount || usage.input;
        usage.output = (d.usageMetadata.candidatesTokenCount || 0) + (d.usageMetadata.thoughtsTokenCount || 0) || usage.output;
      }
    }
    if (!text && stop) throw new ApiError(`Gemini stopped without an answer (${stop}).`, 400, 'google');
    return { text, usage, stop };
  }

  function compatContent(m, provider, vision) {
    if (m.role === 'assistant') return m.text || ' ';
    const atts = m.attachments || [];
    if (!atts.length) return m.text || ' ';
    const c = [];
    const note = (t) => c.push({ type: 'text', text: t });
    for (const a of atts) {
      if (a.kind === 'image' && a.data && vision) c.push({ type: 'image_url', image_url: { url: U.dataURL(a.mime, a.data) } });
      else if (a.kind === 'text') note(textOfFile(a));
      else if (a.kind === 'video' && a.frames && a.frames.length && vision) {
        note(framesIntro(a));
        a.frames.forEach((f) => c.push({ type: 'image_url', image_url: { url: U.dataURL('image/jpeg', f.data) } }));
      } else if (a.kind === 'image' || a.kind === 'video') note(`[${a.kind === 'image' ? 'Image' : 'Video'} "${a.name}" attached, but this model cannot see images. Switch to a vision model.]`);
      else if (a.kind === 'pdf') note(`[PDF "${a.name}" attached, but this model cannot read PDFs directly. Use Claude, GPT or Gemini for PDFs.]`);
      else note(noteOf(a, provider));
    }
    if (m.text && m.text.trim()) note(m.text);
    return c.every((x) => x.type === 'text') ? c.map((x) => x.text).join('\n\n') : c;
  }

  async function compatStream(key, opts, messages) {
    const provider = opts.provider;
    const info = M.find(provider, opts.model);
    const vision = info ? info.vision !== false : PROVIDERS[provider].vision !== false;
    const msgs = [];
    if (opts.system) msgs.push({ role: 'system', content: opts.system });
    messages.forEach((m) => msgs.push({ role: m.role, content: compatContent(m, provider, vision) }));
    const body = { model: opts.model, messages: msgs, stream: true, stream_options: { include_usage: true } };
    const res = await fetch(`${baseUrl(provider)}/chat/completions`, {
      method: 'POST', headers: compatHeaders(provider, key), body: JSON.stringify(body), signal: opts.signal,
    });
    if (!res.ok) throw await readError(res, provider);
    let text = '';
    const usage = { input: 0, output: 0 };
    let stop = '';
    for await (const ev of sse(res)) {
      if (ev.data === '[DONE]') break;
      let d;
      try { d = JSON.parse(ev.data); } catch (e) { continue; }
      if (d.error) throw new ApiError(d.error.message || 'Stream error', 500, provider);
      const ch = d.choices && d.choices[0];
      if (ch && ch.delta && typeof ch.delta.content === 'string' && ch.delta.content) {
        text += ch.delta.content;
        opts.onDelta && opts.onDelta(ch.delta.content, text);
      }
      if (ch && ch.finish_reason && ch.finish_reason !== 'stop') stop = ch.finish_reason;
      if (d.usage) { usage.input = d.usage.prompt_tokens || usage.input; usage.output = d.usage.completion_tokens || usage.output; }
    }
    return { text, usage, stop };
  }

  /* ---------- video generation (Gemini API) ----------
     Two Google APIs are supported, both called with the Gemini API key:
     - Gemini Omni Flash: POST /v1beta/interactions, synchronous, the video comes back inline (base64).
       Docs: https://ai.google.dev/gemini-api/docs/omni
     - Veo: POST /v1beta/models/{model}:predictLongRunning, then poll the operation and download the file.
       Docs: https://ai.google.dev/gemini-api/docs/veo  (Veo 3.1 Preview was shut down on 2026-10-22.) */
  const OMNI_DEFAULT = 'gemini-omni-1.2-flash';
  const isOmniModel = (model) => {
    const info = M.find('google', model);
    return (info && info.videoApi === 'interactions') || /omni/i.test(model);
  };
  const wait = (ms, signal) => new Promise((res, rej) => {
    const t = setTimeout(res, ms);
    if (signal) signal.addEventListener('abort', () => { clearTimeout(t); rej(new DOMException('Aborted', 'AbortError')); }, { once: true });
  });
  // Retry a request without optional fields when the API rejects one of them.
  const OPTIONAL_FIELD_ERR = /(unknown name|invalid json|cannot find field|not supported|unsupported|parameter|aspect|resolution|duration|negative|inline_?data|bytes_?base64|image)/i;

  async function omniVideo(key, { model, prompt, aspect, resolution, duration, image, video, signal, onStatus }) {
    const parts = [];
    if (video) parts.push({ type: 'video', mime_type: video.mime || 'video/mp4', data: video.data });
    if (image) parts.push({ type: 'image', mime_type: image.mime, data: image.data });
    parts.push({ type: 'text', text: prompt });
    const input = parts.length === 1 ? prompt : (video ? [{ type: 'user_input', content: parts }] : parts);
    const full = { type: 'video' };
    if (aspect) full.aspect_ratio = aspect;
    if (resolution) full.resolution = resolution;
    if (duration) full.duration = Math.round(duration) + 's';
    const variants = [full, { type: 'video' }];
    const t0 = Date.now();
    const tick = setInterval(() => onStatus && onStatus({ elapsed: (Date.now() - t0) / 1000 }), 1000);
    try {
      let res;
      for (let i = 0; i < variants.length; i++) {
        res = await fetch(`${GEM}/interactions`, {
          method: 'POST', headers: googleHeaders(key), signal,
          body: JSON.stringify({ model, input, response_format: variants[i] }),
        });
        if (res.ok || res.status !== 400 || i === variants.length - 1) break;
        const err = await readError(res.clone(), 'google');
        if (!OPTIONAL_FIELD_ERR.test(err.message)) break;
      }
      if (!res.ok) throw await readError(res, 'google');
      const j = await res.json();
      let out = null;
      for (const st of j.steps || []) {
        for (const c of st.content || []) if (c && c.type === 'video' && (c.data || c.uri)) out = c;
      }
      if (!out && j.output_video) out = j.output_video;
      if (!out) {
        const why = j.status && j.status !== 'completed' ? ` (status: ${j.status})` : '';
        throw new ApiError(`No video was returned${why}. Try another prompt.`, 400, 'google');
      }
      const usage = j.usage || {};
      if (out.data) return { blob: U.b64ToBlob(out.data, out.mime_type || 'video/mp4'), id: j.id, usage };
      const uri = out.uri;
      try {
        const v = await fetch(uri, { headers: googleAuth(key), signal });
        if (!v.ok) throw await readError(v, 'google');
        return { blob: await v.blob(), uri, id: j.id, usage };
      } catch (e) {
        if (e.name === 'AbortError') throw e;
        if (key === GOAUTH) throw new ApiError(`The video was made but could not be downloaded (${e.message}). Try again, or add a Gemini API key in Connections for video.`, e.status || 0, 'google');
        return { blob: null, uri, id: j.id, usage, playUrl: keyedUrl(uri, key) };
      }
    } finally { clearInterval(tick); }
  }

  async function veoVideo(key, { model, prompt, aspect, negative, resolution, image, signal, onStatus }) {
    const imgForms = image ? [
      { inlineData: { mimeType: image.mime, data: image.data } },
      { bytesBase64Encoded: image.data, mimeType: image.mime },
    ] : [null];
    const params = { aspectRatio: aspect };
    if (negative) params.negativePrompt = negative;
    if (resolution && resolution !== '360p') params.resolution = resolution;
    const paramForms = [params, { aspectRatio: aspect }, null];
    let res;
    outer:
    for (let a = 0; a < imgForms.length; a++) {
      for (let b = 0; b < paramForms.length; b++) {
        const inst = { prompt };
        if (imgForms[a]) inst.image = imgForms[a];
        const body = { instances: [inst] };
        if (paramForms[b]) body.parameters = paramForms[b];
        res = await fetch(`${GEM}/models/${encodeURIComponent(model)}:predictLongRunning`, {
          method: 'POST', headers: googleHeaders(key), signal, body: JSON.stringify(body),
        });
        if (res.ok || res.status !== 400) break outer;
        const err = await readError(res.clone(), 'google');
        if (!OPTIONAL_FIELD_ERR.test(err.message)) break outer;
        const imageErr = /(image|inline_?data|bytes_?base64)/i.test(err.message);
        if (imageErr && a < imgForms.length - 1) continue outer;
      }
    }
    if (!res.ok) throw await readError(res, 'google');
    let op = await res.json();
    const t0 = Date.now();
    while (!op.done) {
      onStatus && onStatus({ elapsed: (Date.now() - t0) / 1000 });
      await wait(10000, signal);
      if (Date.now() - t0 > 15 * 60 * 1000) throw new ApiError('Video generation timed out after 15 minutes.', 504, 'google');
      const r = await fetch(`${GEM}/${op.name}`, { headers: googleHeaders(key), signal });
      if (!r.ok) throw await readError(r, 'google');
      op = await r.json();
    }
    if (op.error) throw new ApiError(op.error.message || 'Video generation failed', op.error.code || 500, 'google');
    const resp = op.response || {};
    const gvr = resp.generateVideoResponse || resp;
    const samples = gvr.generatedSamples || gvr.generatedVideos || [];
    const uri = samples[0] && samples[0].video && samples[0].video.uri;
    if (!uri) {
      const why = gvr.raiMediaFilteredReasons;
      throw new ApiError(why && why.length ? `Blocked by Google's safety filters: ${why.join('; ')}` : 'No video was returned. Try another prompt.', 400, 'google');
    }
    try {
      const v = await fetch(uri, { headers: googleAuth(key), signal });
      if (!v.ok) throw await readError(v, 'google');
      return { blob: await v.blob(), uri };
    } catch (e) {
      if (e.name === 'AbortError') throw e;
      if (key === GOAUTH) throw new ApiError(`The video was made but could not be downloaded (${e.message}). Try again, or add a Gemini API key in Connections for video.`, e.status || 0, 'google');
      return { blob: null, uri, playUrl: keyedUrl(uri, key) };
    }
  }

  /**
   * generateVideo({ model, prompt, aspect, negative, resolution, duration, image, video, signal, onStatus })
   * image / video: { mime, data(base64) }. Resolves { blob, uri?, playUrl?, id? }.
   */
  async function generateVideo(opts) {
    const key = credOf('google');
    if (!key) throw new ApiError('Gemini is not connected. Add a Gemini API key in Connections, or sign in with Google on the Sign in page.', 0, 'google');
    const o = Object.assign({ aspect: '16:9' }, opts);
    if (!o.model) o.model = OMNI_DEFAULT;
    try {
      if (isOmniModel(o.model)) return await omniVideo(key, o);
      if (o.video) throw new ApiError('Editing a video with AI needs Gemini Omni Flash. Pick it in the model list.', 400, 'google');
      return await veoVideo(key, o);
    } catch (e) { throw netError(e, 'google'); }
  }

  /** One-shot completion (used by Magic Prompt, video captions, etc). Records usage. */
  async function complete({ provider, model, system, prompt, attachments, signal, onDelta }) {
    if (!K.usage.allow(provider)) throw new ApiError(K.usage.blockReason(provider), 0, provider);
    const r = await streamChat({ provider, model, system, messages: [{ role: 'user', text: prompt, attachments: attachments || [] }], signal, onDelta, maxTokens: 4096 });
    K.usage.record(provider, model, { input: r.usage.input, output: r.usage.output });
    return r.text.trim();
  }

  /* ---------- image generation ---------- */
  const OPENAI_SIZES = {
    gpt: { '1:1': '1024x1024', '16:9': '1536x1024', '4:3': '1536x1024', '9:16': '1024x1536', '3:4': '1024x1536' },
    dalle3: { '1:1': '1024x1024', '16:9': '1792x1024', '4:3': '1792x1024', '9:16': '1024x1792', '3:4': '1024x1792' },
  };
  async function generateImage({ provider, model, prompt, aspect = '1:1', n = 1, signal, image }) {
    const key = credOf(provider);
    if (!key) throw new ApiError(`${PROVIDERS[provider].name} is not connected.`, 0, provider);
    const images = [];
    const usage = { input: 0, output: 0 };
    let note = '';
    try {
      if (provider === 'openai') {
        const isGpt = !/^dall-e/.test(model);
        const size = /^dall-e-2/.test(model) ? '1024x1024' : (isGpt ? OPENAI_SIZES.gpt : OPENAI_SIZES.dalle3)[aspect] || '1024x1024';
        if (image) {
          const fd = new FormData();
          fd.append('model', model);
          fd.append('prompt', prompt);
          fd.append('image', U.b64ToBlob(image.data, image.mime), 'image.' + (image.mime.split('/')[1] || 'png'));
          fd.append('size', size);
          const res = await fetch('https://api.openai.com/v1/images/edits', { method: 'POST', headers: { authorization: 'Bearer ' + key }, body: fd, signal });
          if (!res.ok) throw await readError(res, provider);
          const j = await res.json();
          (j.data || []).forEach((d) => d.b64_json && images.push({ mime: 'image/png', data: d.b64_json }));
          if (j.usage) { usage.input += j.usage.input_tokens || 0; usage.output += j.usage.output_tokens || 0; }
        } else {
          const perCall = /^dall-e-3/.test(model) ? 1 : n;
          const calls = Math.ceil(n / perCall);
          for (let c = 0; c < calls; c++) {
            const body = { model, prompt, n: perCall, size };
            if (!isGpt) body.response_format = 'b64_json';
            const res = await fetch('https://api.openai.com/v1/images/generations', { method: 'POST', headers: openaiHeaders(key), body: JSON.stringify(body), signal });
            if (!res.ok) throw await readError(res, provider);
            const j = await res.json();
            (j.data || []).forEach((d) => d.b64_json && images.push({ mime: 'image/png', data: d.b64_json }));
            if (j.usage) { usage.input += j.usage.input_tokens || 0; usage.output += j.usage.output_tokens || 0; }
          }
        }
      } else if (provider === 'google') {
        const info = M.find('google', model);
        if ((info && info.imageMethod === 'predict') || /^imagen/.test(model)) {
          if (image) throw new ApiError('Imagen models cannot edit images here. Pick a Gemini image model.', 400, provider);
          const res = await fetch(`${GEM}/models/${encodeURIComponent(model)}:predict`, {
            method: 'POST', headers: googleHeaders(key), signal,
            body: JSON.stringify({ instances: [{ prompt }], parameters: { sampleCount: n, aspectRatio: aspect } }),
          });
          if (!res.ok) throw await readError(res, provider);
          const j = await res.json();
          (j.predictions || []).forEach((p) => p.bytesBase64Encoded && images.push({ mime: p.mimeType || 'image/png', data: p.bytesBase64Encoded }));
        } else {
          for (let c = 0; c < n; c++) {
            const parts = [{ text: image ? prompt : `${prompt}\n\nAspect ratio: ${aspect}.` }];
            if (image) parts.push({ inlineData: { mimeType: image.mime, data: image.data } });
            const mk = (withCfg) => {
              const generationConfig = { responseModalities: ['TEXT', 'IMAGE'] };
              if (withCfg && !image) generationConfig.imageConfig = { aspectRatio: aspect };
              return JSON.stringify({ contents: [{ role: 'user', parts }], generationConfig });
            };
            let res = await fetch(`${GEM}/models/${encodeURIComponent(model)}:generateContent`, { method: 'POST', headers: googleHeaders(key), body: mk(true), signal });
            if (res.status === 400) {
              const err = await readError(res, provider);
              if (!/image_?config|aspect/i.test(err.message)) throw err;
              res = await fetch(`${GEM}/models/${encodeURIComponent(model)}:generateContent`, { method: 'POST', headers: googleHeaders(key), body: mk(false), signal });
            }
            if (!res.ok) throw await readError(res, provider);
            const j = await res.json();
            const cand = j.candidates && j.candidates[0];
            ((cand && cand.content && cand.content.parts) || []).forEach((p) => {
              const d = p.inlineData || p.inline_data;
              if (d && d.data) images.push({ mime: d.mimeType || d.mime_type || 'image/png', data: d.data });
              else if (p.text && !p.thought) note += p.text;
            });
            if (j.usageMetadata) { usage.input += j.usageMetadata.promptTokenCount || 0; usage.output += j.usageMetadata.candidatesTokenCount || 0; }
          }
        }
      } else {
        throw new ApiError('Claude does not generate images. Use an OpenAI or Gemini image model.', 400, provider);
      }
    } catch (e) { throw netError(e, provider); }
    if (!images.length) throw new ApiError(note ? `No image returned. The model said: ${note.slice(0, 300)}` : 'No image was returned. Try a different prompt or model.', 500, provider);
    return { images, usage, note };
  }

  K.providers = { PROVIDERS, ORDER, MAIN, ApiError, listModels, streamChat, complete, generateImage, generateVideo, isOmniModel, OMNI_DEFAULT, baseUrl, models: M };
})(window.KAI);
