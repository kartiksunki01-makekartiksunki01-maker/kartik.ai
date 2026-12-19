/* Karthik AI — Video Studio.
   1) Generate: text/image → video with Google's Gemini API (Gemini Omni Flash, or any Veo model your key still lists).
   2) Edit: an in-browser editor — trim, speed, frame (16:9 · 9:16 · 1:1 · 4:5 with blur fill), looks, text, fades,
      volume, snapshot, export (MP4 when the browser can record it, otherwise WebM). Nothing is uploaded for editing.
   3) AI tools: titles/hashtags from frames (any vision model) and "edit with AI" (Gemini Omni Flash). */
'use strict';
(function (K) {
  const U = K.util;
  const S = K.store;
  const PR = () => K.providers;

  const st = {
    tab: 'generate',
    prompt: '', negative: '', aspect: '16:9', duration: 8, resolution: '720p',
    model: S.get('video.model', null), customModel: S.get('video.customModel', ''),
    startImage: null, gen: null, last: null, clips: [], loaded: false,
  };
  let root = null;
  let els = {};
  const urls = new Map(); // clip id -> object URL

  /* ---------- models ---------- */
  function videoModels() {
    if (!S.hasKey('google')) return [];
    const listed = PR().models.video('google');
    const out = [];
    if (!listed.some((m) => m.id === PR().OMNI_DEFAULT)) out.push({ provider: 'google', id: PR().OMNI_DEFAULT, name: 'Gemini Omni Flash 1.2', videoApi: 'interactions' });
    return out.concat(listed);
  }
  function selectedModelId() {
    if (st.model === 'custom') return (st.customModel || '').trim();
    const list = videoModels();
    if (st.model && list.some((m) => m.id === st.model)) return st.model;
    return list[0] ? list[0].id : PR().OMNI_DEFAULT;
  }
  const isOmni = (id) => PR().isOmniModel(id || selectedModelId());

  /* ---------- clips (IndexedDB "videos") ---------- */
  async function loadClips() {
    if (st.loaded) return;
    try { st.clips = (await S.db.all('videos')) || []; } catch (e) { st.clips = []; }
    st.clips = st.clips.filter((c) => c && c.blob);
    st.clips.sort((a, b) => b.created - a.created);
    st.loaded = true;
  }
  function clipURL(clip) {
    if (!urls.has(clip.id)) urls.set(clip.id, URL.createObjectURL(clip.blob));
    return urls.get(clip.id);
  }
  async function saveClip(blob, meta = {}) {
    await loadClips();
    let poster = '';
    let duration = 0;
    try {
      const f = await K.attach.frames(blob, 1, 480);
      duration = f.duration;
      if (f.frames[0]) poster = U.dataURL('image/jpeg', f.frames[0].data);
    } catch (e) { /* poster is optional */ }
    const clip = Object.assign({ id: U.uid('v'), blob, mime: blob.type || 'video/mp4', created: Date.now(), duration, poster, size: blob.size, prompt: '', kind: 'generated' }, meta);
    try { await S.db.put('videos', clip); } catch (e) { U.toast('Could not save the clip (browser storage may be full).', 'error'); }
    st.clips.unshift(clip);
    drawClips();
    return clip;
  }
  async function deleteClip(id) {
    if (!(await U.confirm('Delete this clip from Your clips?', { ok: 'Delete', danger: true }))) return;
    st.clips = st.clips.filter((c) => c.id !== id);
    try { await S.db.del('videos', id); } catch (e) { /* ignore */ }
    if (urls.has(id)) { URL.revokeObjectURL(urls.get(id)); urls.delete(id); }
    if (st.last && st.last.clip && st.last.clip.id === id) { st.last = null; drawStage(); }
    drawClips();
  }
  const extFor = (mime) => (/mp4/.test(mime || '') ? 'mp4' : /webm/.test(mime || '') ? 'webm' : /quicktime/.test(mime || '') ? 'mov' : 'mp4');
  const safeName = (s, fb) => (String(s || '').replace(/[^\w\- ]+/g, '').trim().slice(0, 40).replace(/\s+/g, '-') || fb);
  async function sendVideoToChat(blob, name) {
    U.toast('Preparing the clip for chat…', 'info', 1800);
    try {
      const att = await K.attach.process(new File([blob], name, { type: blob.type || 'video/mp4' }));
      K.chat.attachToChat(att);
    } catch (e) { U.toast(e.message, 'error'); }
  }

  /* ---------- page ---------- */
  function render() {
    root = document.getElementById('view-video');
    if (!root) return;
    root.innerHTML = `<div class="page"><div class="page-inner">
      <div class="page-head"><div><h1>Video Studio</h1>
        <p>Make AI videos from words or a picture with Google's Gemini API, then cut, frame, caption and export them — for YouTube, Shorts and Reels — right in your browser.</p></div></div>
      <div class="tabs" role="tablist">
        <button class="pill" role="tab" data-tab="generate">${K.icon('sparkles', 15)} Generate with AI</button>
        <button class="pill" role="tab" data-tab="edit">${K.icon('scissors', 15)} Edit a video</button>
      </div>
      <div id="vtab-generate"></div><div id="vtab-edit" hidden></div></div></div>`;
    root.querySelectorAll('[data-tab]').forEach((b) => b.addEventListener('click', () => setTab(b.dataset.tab)));
    els.gen = root.querySelector('#vtab-generate');
    els.edit = root.querySelector('#vtab-edit');
    renderGenerate();
    renderEditor();
    setTab(st.tab);
    loadClips().then(drawClips);
  }
  function setTab(t) {
    st.tab = t;
    if (!root) return;
    root.querySelectorAll('[data-tab]').forEach((b) => { b.classList.toggle('on', b.dataset.tab === t); b.setAttribute('aria-selected', String(b.dataset.tab === t)); });
    els.gen.hidden = t !== 'generate';
    els.edit.hidden = t !== 'edit';
    if (t !== 'edit' && v && !v.paused) v.pause();
  }
  function show() {
    if (!root || !root.isConnected || !root.firstElementChild) render();
    else drawGenPanel();
  }

  /* ======================= GENERATE ======================= */
  function renderGenerate() {
    els.gen.innerHTML = `<div class="video-grid">
      <div>
        <div class="video-stage gen-stage" id="vg-stage"></div>
        <div class="row" id="vg-actions" style="margin-top:12px"></div>
        <h3 class="section-title">Your clips <span class="tag" id="vg-count"></span></h3>
        <div class="clip-grid" id="vg-clips"></div>
      </div>
      <div class="vside">
        <div class="card" id="vg-panel"></div>
        <div class="card"><h4>${K.icon('ext', 16)} Google Flow</h4>
          <p class="hint" style="margin:0 0 10px">Flow is Google's AI filmmaking app. Google says it's for Google AI Pro and Ultra plans, and it has no public API — so it can't run inside Karthik AI. Write your prompt here (✨ helps), then copy it into Flow.</p>
          <div class="row"><button class="btn btn-sm btn-primary" id="vg-flow">${K.icon('copy', 15)} Copy prompt & open Flow</button>
          <a class="btn btn-sm btn-ghost" href="https://flow.google.com/" target="_blank" rel="noopener noreferrer">Open Flow ${K.icon('ext', 13)}</a></div></div>
        <div class="card"><h4>${K.icon('info', 16)} Good to know</h4>
          <ul class="mini-list">
            <li>Video generation is paid per use on most Google plans — check <a href="https://ai.google.dev/gemini-api/docs/pricing" target="_blank" rel="noopener noreferrer">Gemini API pricing</a> before you start.</li>
            <li>Google shut down the Veo 3.1 Preview models in the Gemini API on 22 Oct 2026. Gemini Omni Flash is the model Google points to now; older Veo models show up here only if your key can still use them.</li>
            <li>Gemini Omni Flash makes 3–15 second clips in 16:9 or 9:16, with sound.</li>
            <li>Your clips are saved only in this browser.</li>
          </ul></div>
      </div></div>`;
    els.stage = els.gen.querySelector('#vg-stage');
    els.actions = els.gen.querySelector('#vg-actions');
    els.clips = els.gen.querySelector('#vg-clips');
    els.count = els.gen.querySelector('#vg-count');
    els.panel = els.gen.querySelector('#vg-panel');
    els.gen.querySelector('#vg-flow').addEventListener('click', async () => {
      const text = (els.prompt && els.prompt.value.trim()) || st.prompt;
      if (text) { await U.copy(text); U.toast('Prompt copied — paste it into Flow', 'ok', 2600); }
      window.open('https://flow.google.com/', '_blank', 'noopener');
    });
    els.clips.addEventListener('click', onClipClick);
    drawGenPanel();
    drawStage();
  }

  function drawGenPanel() {
    if (!els.panel) return;
    if (!S.hasKey('google')) {
      els.panel.innerHTML = `<h4>${K.icon('film', 16)} Create a video</h4>
        <div class="notice">${K.icon('info')}<div>AI video here uses <b>Gemini</b> — with a Gemini API key (Google AI Studio) or your Google sign-in. OpenAI's Sora video API was shut down on 24 Sept 2026, so it isn't offered.</div></div>
        <div class="big-cta" style="margin-top:12px"><a class="btn btn-primary" href="#connect" data-focus="google">${K.icon('plug', 16)} Connect Gemini</a>
        <a class="btn" href="#signin">${K.icon('user', 16)} Sign in with Google</a>
        <a class="btn" href="https://aistudio.google.com/apikey" target="_blank" rel="noopener noreferrer">Get a Gemini API key ${K.icon('ext', 13)}</a></div>
        <p class="hint" style="margin-top:12px">The editor tab works without any key.</p>`;
      els.panel.querySelectorAll('[data-focus]').forEach((a) => a.addEventListener('click', () => S.set('focusProvider', a.dataset.focus)));
      return;
    }
    const models = videoModels();
    const sel = selectedModelId();
    const omni = isOmni(sel);
    const img = st.startImage;
    els.panel.innerHTML = `<h4>${K.icon('film', 16)} Create a video</h4>
      <div class="field"><textarea class="input" id="vg-prompt" rows="5" placeholder="Describe the shot: subject, action, camera move, lighting, mood, sound… e.g. slow drone shot over the Varanasi ghats at sunrise, diyas floating, temple bells" aria-label="Video prompt">${U.esc(st.prompt)}</textarea>
        <div class="row"><button class="btn btn-sm" id="vg-magic">${K.icon('sparkles', 15)} Magic prompt</button><span class="hint" id="vg-magic-note"></span></div></div>
      <div class="field"><label for="vg-model">Model</label>
        <select class="input select" id="vg-model">
          ${models.map((m) => `<option value="${U.esc(m.id)}" ${st.model !== 'custom' && m.id === sel ? 'selected' : ''}>${U.esc(m.name)}${m.videoApi === 'interactions' ? '' : ' (Veo)'}</option>`).join('')}
          <option value="custom" ${st.model === 'custom' ? 'selected' : ''}>Other model id…</option>
        </select>
        ${st.model === 'custom' ? `<input class="input" id="vg-custom" placeholder="e.g. gemini-omni-1.2-flash or a Veo model id" value="${U.esc(st.customModel)}" style="margin-top:6px">` : ''}
        <div class="row" style="gap:6px"><span class="hint grow">${omni ? 'Gemini Omni Flash — text or image to video, with audio.' : 'Veo model from your key’s live list.'}</span><button class="btn-link" id="vg-reload">Reload list</button></div></div>
      <div class="field"><span class="lbl">Shape</span><div class="seg" role="group" aria-label="Aspect ratio">
        <button data-aspect="16:9" class="${st.aspect === '16:9' ? 'on' : ''}">16:9 YouTube</button><button data-aspect="9:16" class="${st.aspect === '9:16' ? 'on' : ''}">9:16 Shorts / Reels</button></div></div>
      ${omni ? `<div class="field"><span class="lbl">Length</span><div class="seg" role="group" aria-label="Length in seconds">${[4, 6, 8, 10, 15].map((d) => `<button data-dur="${d}" class="${st.duration === d ? 'on' : ''}">${d}s</button>`).join('')}</div></div>` : ''}
      <div class="field"><span class="lbl">Resolution</span><div class="seg" role="group" aria-label="Resolution">${(omni ? ['360p', '720p', '1080p', '4k'] : ['720p', '1080p']).map((r) => `<button data-res="${r}" class="${st.resolution === r ? 'on' : ''}">${r}</button>`).join('')}</div>
        ${omni ? '<span class="hint">Google says 1080p and 4k are upscaled.</span>' : ''}</div>
      ${omni ? '' : `<div class="field"><label for="vg-neg">Avoid (optional)</label><input class="input" id="vg-neg" placeholder="e.g. text, watermark, blurry" value="${U.esc(st.negative)}"></div>`}
      <div class="field"><span class="lbl">Start from a picture (optional)</span>
        ${img ? `<div class="ref-slot"><img src="${img.src}" alt="Start image"><div><b>Start image set</b><span class="hint">The video begins from this picture.</span></div><button class="icon-btn" id="vg-img-x" aria-label="Remove start image">${K.icon('x', 16)}</button></div>`
          : `<div class="row" style="gap:6px"><button class="btn btn-sm" id="vg-img-up">${K.icon('upload', 15)} Upload</button><button class="btn btn-sm" id="vg-img-gal">${K.icon('image', 15)} From Image Studio</button></div>`}</div>
      <button class="btn btn-primary" id="vg-go" style="width:100%"></button>
      <p class="hint" id="vg-status" style="margin:8px 0 0"></p>`;
    els.prompt = els.panel.querySelector('#vg-prompt');
    els.go = els.panel.querySelector('#vg-go');
    els.prompt.addEventListener('input', () => { st.prompt = els.prompt.value; });
    els.prompt.addEventListener('keydown', (e) => { if (e.key === 'Enter' && (e.ctrlKey || e.metaKey)) { e.preventDefault(); generate(); } });
    els.go.addEventListener('click', generate);
    els.panel.querySelector('#vg-magic').addEventListener('click', magic);
    els.panel.querySelector('#vg-model').addEventListener('change', (e) => {
      st.model = e.target.value;
      S.set('video.model', st.model);
      if (st.model !== 'custom' && !isOmni(st.model) && !['720p', '1080p'].includes(st.resolution)) st.resolution = '720p';
      drawGenPanel();
    });
    const cm = els.panel.querySelector('#vg-custom');
    if (cm) cm.addEventListener('input', () => { st.customModel = cm.value; S.set('video.customModel', st.customModel); });
    els.panel.querySelector('#vg-reload').addEventListener('click', async (e) => {
      e.target.disabled = true;
      try { await PR().models.refresh('google'); U.toast('Model list updated', 'ok', 1500); } catch (err) { U.toast(err.message, 'error', 6000); }
      drawGenPanel();
    });
    els.panel.querySelectorAll('[data-aspect]').forEach((b) => b.addEventListener('click', () => { st.aspect = b.dataset.aspect; drawGenPanel(); }));
    els.panel.querySelectorAll('[data-dur]').forEach((b) => b.addEventListener('click', () => { st.duration = Number(b.dataset.dur); drawGenPanel(); }));
    els.panel.querySelectorAll('[data-res]').forEach((b) => b.addEventListener('click', () => { st.resolution = b.dataset.res; drawGenPanel(); }));
    const neg = els.panel.querySelector('#vg-neg');
    if (neg) neg.addEventListener('input', () => { st.negative = neg.value; });
    const x = els.panel.querySelector('#vg-img-x');
    if (x) x.addEventListener('click', () => { st.startImage = null; drawGenPanel(); });
    const up = els.panel.querySelector('#vg-img-up');
    if (up) up.addEventListener('click', uploadStartImage);
    const gal = els.panel.querySelector('#vg-img-gal');
    if (gal) gal.addEventListener('click', pickFromGallery);
    drawGenButton();
  }
  function drawGenButton() {
    if (!els.go || !els.go.isConnected) return;
    const status = els.panel.querySelector('#vg-status');
    if (st.gen) {
      const s = Math.round((Date.now() - st.gen.t0) / 1000);
      els.go.innerHTML = `${K.icon('stop', 16)} Cancel (${U.fmtTime(s).replace(/\.\d$/, '')})`;
      els.go.classList.remove('btn-primary');
      if (status) status.textContent = 'Creating your video. This can take a few minutes — you can use other sections meanwhile.';
    } else {
      els.go.innerHTML = `${K.icon('sparkles', 16)} Generate video`;
      els.go.classList.add('btn-primary');
      if (status) status.textContent = '';
    }
  }
  async function magic() {
    const text = (els.prompt.value || '').trim();
    if (!text) { U.toast('Type a rough idea first, then tap Magic prompt', 'warn'); return; }
    const btn = els.panel.querySelector('#vg-magic');
    btn.disabled = true;
    try {
      await K.prompts.magic(text, 'video', { onDelta: (_, full) => { els.prompt.value = full; } });
      st.prompt = els.prompt.value;
      const note = els.panel.querySelector('#vg-magic-note');
      note.innerHTML = '<button class="btn-link">Undo</button>';
      note.firstChild.addEventListener('click', () => { els.prompt.value = text; st.prompt = text; note.innerHTML = ''; });
    } catch (e) { els.prompt.value = text; U.toast(e.message, 'error', 6000); }
    btn.disabled = false;
  }

  async function normalizeImage(src) {
    const img = await U.loadImage(src);
    const { mime } = U.splitDataURL(src);
    const big = Math.max(img.naturalWidth, img.naturalHeight) > 1920 || src.length > 4 * 1024 * 1024 || !/^image\/(png|jpeg|webp)$/.test(mime);
    const out = big ? U.toCanvas(img, 1920).toDataURL('image/jpeg', 0.9) : src;
    const p = U.splitDataURL(out);
    return { src: U.toCanvas(img, 320).toDataURL('image/jpeg', 0.8), mime: p.mime, data: p.data };
  }
  async function setStartImage(im) {
    try {
      st.startImage = im.data && im.mime ? await normalizeImage(U.dataURL(im.mime, im.data)) : null;
      if (im.prompt && !st.prompt) st.prompt = `Bring this picture to life: ${im.prompt}`;
      st.tab = 'generate';
      if (root) { setTab('generate'); drawGenPanel(); }
    } catch (e) { U.toast(e.message, 'error'); }
  }
  let imgInput = null;
  function uploadStartImage() {
    if (!imgInput) {
      imgInput = Object.assign(document.createElement('input'), { type: 'file', accept: 'image/*', hidden: true });
      imgInput.addEventListener('change', async () => {
        const f = imgInput.files[0];
        imgInput.value = '';
        if (!f) return;
        try {
          const url = await U.readDataURL(f);
          st.startImage = await normalizeImage(url);
          drawGenPanel();
        } catch (e) { U.toast(e.message, 'error'); }
      });
      document.body.appendChild(imgInput);
    }
    imgInput.click();
  }
  async function pickFromGallery() {
    if (!K.studio) return;
    await K.studio.loadItems();
    const items = K.studio.items();
    if (!items.length) { U.toast('Your Image Studio gallery is empty — create or upload a picture there first', 'warn', 4000); return; }
    const body = U.el(`<div class="gallery picker">${items.slice(0, 80).map((it) => `<button class="g-item" data-id="${it.id}" aria-label="${U.esc(it.prompt || 'Image')}"><img src="${it.thumb || it.src}" alt=""></button>`).join('')}</div>`);
    const m = U.modal({ title: 'Pick a start image', body, wide: true });
    body.addEventListener('click', async (e) => {
      const b = e.target.closest('[data-id]');
      if (!b) return;
      const it = items.find((x) => x.id === b.dataset.id);
      m.close();
      const { mime, data } = U.splitDataURL(it.src);
      await setStartImage({ mime, data });
    });
  }

  async function generate() {
    if (st.gen) { st.gen.ctrl.abort(); return; }
    const prompt = (els.prompt.value || '').trim();
    if (!prompt) { U.toast('Describe the video first', 'warn'); els.prompt.focus(); return; }
    const model = selectedModelId();
    if (!model) { U.toast('Type a model id first', 'warn'); return; }
    if (!K.usage.allow('google')) { U.toast(K.usage.blockReason('google'), 'error', 7000); return; }
    if (!(await K.auth.readyFor('google'))) return; // Gemini on Google sign-in: renew inside the tap
    const omni = isOmni(model);
    const ctrl = new AbortController();
    st.gen = { ctrl, t0: Date.now(), model, omni };
    drawStage();
    drawGenButton();
    const timer = setInterval(() => {
      drawGenButton();
      const el = els.stage && els.stage.querySelector('[data-elapsed]');
      if (el && st.gen) el.textContent = U.fmtTime((Date.now() - st.gen.t0) / 1000).replace(/\.\d$/, '');
    }, 1000);
    try {
      const r = await PR().generateVideo({
        model, prompt, aspect: st.aspect, resolution: st.resolution,
        duration: omni ? st.duration : 0, negative: omni ? '' : (st.negative || '').trim(),
        image: st.startImage ? { mime: st.startImage.mime, data: st.startImage.data } : undefined,
        signal: ctrl.signal,
      });
      const u = r.usage || {};
      K.usage.record('google', model, { input: Number(u.input_tokens || u.total_input_tokens) || 0, output: Number(u.output_tokens || u.total_output_tokens) || 0, videos: 1 });
      st.gen = null;
      if (r.blob) {
        const clip = await saveClip(r.blob, { prompt, model, kind: 'generated', aspect: st.aspect });
        st.last = { clip };
      } else {
        st.last = { playUrl: r.playUrl, uri: r.uri, prompt, model };
      }
      U.toast('Your video is ready', 'ok', 2600);
    } catch (e) {
      if (e.name !== 'AbortError') U.toast(e.message || String(e), 'error', 10000);
    } finally {
      clearInterval(timer);
      st.gen = null;
      drawStage();
      drawGenButton();
    }
  }

  function drawStage() {
    const box = els.stage;
    if (!box) return;
    els.actions.innerHTML = '';
    if (st.gen) {
      box.innerHTML = `<div class="vstatus"><div class="spinner lg"></div><b>Creating your video…</b><span class="vtime" data-elapsed>0:00</span>
        <span class="hint">${st.gen.omni ? 'Gemini Omni Flash' : 'Veo'} is working. It keeps going while you use other sections.</span></div>`;
      return;
    }
    const last = st.last;
    if (!last) {
      box.innerHTML = `<div class="vstatus">${K.icon('film', 34)}<b>Your video will play here</b>
        <span class="hint">Tip: name the camera move, lighting, mood and sound — e.g. “handheld close-up of chai being poured, steam rising, morning light, café sounds”.</span></div>`;
      return;
    }
    const src = last.clip ? clipURL(last.clip) : last.playUrl;
    box.innerHTML = `<video src="${U.esc(src)}" controls autoplay loop playsinline></video>`;
    const prompt = last.clip ? last.clip.prompt : last.prompt;
    if (last.clip) {
      els.actions.innerHTML = `<button class="btn btn-sm btn-primary" data-a="edit">${K.icon('scissors', 15)} Edit</button>
        <button class="btn btn-sm" data-a="download">${K.icon('download', 15)} Download</button>
        <button class="btn btn-sm" data-a="chat">${K.icon('chat', 15)} Send to chat</button>
        ${prompt ? `<button class="btn btn-sm btn-ghost" data-a="copy">${K.icon('copy', 15)} Copy prompt</button>` : ''}`;
    } else {
      els.actions.innerHTML = `<a class="btn btn-sm btn-primary" href="${U.esc(last.playUrl)}" target="_blank" rel="noopener noreferrer">${K.icon('download', 15)} Open / download</a>
        <span class="hint">The browser couldn't fetch the file directly, so it plays from Google. Download it soon — Google keeps generated files only for a limited time.</span>`;
    }
    els.actions.querySelectorAll('[data-a]').forEach((b) => b.addEventListener('click', () => clipAction(b.dataset.a, last.clip)));
  }
  function clipAction(a, clip) {
    if (!clip) return;
    const name = `${safeName(clip.prompt, 'karthik-ai-video')}.${extFor(clip.mime)}`;
    if (a === 'play') { st.last = { clip }; setTab('generate'); drawStage(); els.stage.scrollIntoView({ behavior: 'smooth', block: 'center' }); }
    if (a === 'edit') { loadSource(clip.blob, clip.prompt || 'clip'); }
    if (a === 'download') U.download(clip.blob, name);
    if (a === 'chat') sendVideoToChat(clip.blob, name);
    if (a === 'copy') U.copy(clip.prompt || '').then(() => U.toast('Prompt copied', 'ok', 1400));
    if (a === 'del') deleteClip(clip.id);
  }
  function drawClips() {
    if (!els.clips || !els.clips.isConnected) return;
    els.count.textContent = st.clips.length ? String(st.clips.length) : '';
    if (!st.clips.length) {
      els.clips.innerHTML = '<div class="g-empty" style="padding:30px 16px">Generated videos and exports you save will appear here.</div>';
      return;
    }
    const kinds = { generated: 'AI video', edited: 'Edited', 'ai-edit': 'AI edit' };
    els.clips.innerHTML = st.clips.map((c) => `<div class="clip-card" data-id="${c.id}">
      <button class="clip-thumb" data-a="play" aria-label="Play clip">${c.poster ? `<img src="${c.poster}" alt="">` : K.icon('film', 26)}<span class="clip-dur">${U.fmtTime(c.duration).replace(/\.\d$/, '')}</span><span class="clip-play">${K.icon('play', 20)}</span></button>
      <div class="clip-body"><p title="${U.esc(c.prompt || '')}">${U.esc(c.prompt || 'Untitled clip')}</p>
        <span class="hint">${kinds[c.kind] || 'Clip'} · ${U.fmtBytes(c.size)} · ${new Date(c.created).toLocaleDateString()}</span>
        <div class="row" style="gap:2px;margin-top:4px">
          <button class="mini" data-a="edit" title="Edit">${K.icon('scissors', 14)}</button>
          <button class="mini" data-a="download" title="Download">${K.icon('download', 14)}</button>
          <button class="mini" data-a="chat" title="Send to chat">${K.icon('chat', 14)}</button>
          <span class="spacer"></span><button class="mini" data-a="del" title="Delete">${K.icon('trash', 14)}</button></div></div></div>`).join('');
  }
  function onClipClick(e) {
    const b = e.target.closest('[data-a]');
    const card = e.target.closest('[data-id]');
    if (!b || !card) return;
    clipAction(b.dataset.a, st.clips.find((c) => c.id === card.dataset.id));
  }

  /* ======================= EDITOR ======================= */
  const CAN_FILTER = (() => { try { return typeof document.createElement('canvas').getContext('2d').filter === 'string'; } catch (e) { return false; } })();
  const LOOKS = {
    none: '', vivid: 'saturate(1.35) contrast(1.08)', warm: 'sepia(.25) saturate(1.25) hue-rotate(-8deg)',
    cool: 'saturate(1.05) hue-rotate(12deg) brightness(1.03)', mono: 'grayscale(1) contrast(1.12)',
    vintage: 'sepia(.45) contrast(.9) brightness(1.05) saturate(.85)', cinematic: 'contrast(1.15) saturate(.9) sepia(.12)',
    fade: 'contrast(.85) brightness(1.08) saturate(.8)', pop: 'contrast(1.25) saturate(1.5)',
  };
  const FRAMES = { orig: 0, '16:9': 16 / 9, '9:16': 9 / 16, '1:1': 1, '4:5': 4 / 5 };
  const SPEEDS = [0.5, 0.75, 1, 1.25, 1.5, 2];
  const FONTS = {
    impact: '{s}px Impact, Haettenschweiler, "Arial Narrow Bold", "Arial Black", sans-serif',
    bold: '800 {s}px Inter, system-ui, "Segoe UI", Roboto, Arial, sans-serif',
    serif: '700 {s}px Georgia, "Times New Roman", serif',
  };
  const ed = {
    src: null, start: 0, end: 0, speed: 1, frame: 'orig', fit: 'blur', look: 'none', bright: 0, contrast: 0, sat: 0,
    text: '', tsize: 7, tpos: 'bottom', tstyle: 'outline', tfont: 'impact', tcolor: '#ffffff',
    volume: 100, muted: false, fadeIn: 0, fadeOut: 0, res: '720', quality: 'high', loop: true, thumbs: [],
  };
  let v = null;
  let raf = 0;
  let exporting = null;
  let lastExport = null;

  const once = (el, ev, ms = 5000) => new Promise((res) => {
    const done = () => { el.removeEventListener(ev, done); clearTimeout(t); res(); };
    const t = setTimeout(done, ms);
    el.addEventListener(ev, done);
  });
  async function seekTo(video, t) {
    if (Math.abs(video.currentTime - t) < 0.001) return;
    const p = once(video, 'seeked');
    video.currentTime = t;
    await p;
  }

  function renderEditor() {
    if (!ed.src) {
      els.edit.innerHTML = `<div class="video-drop" id="ve-drop">${K.icon('film', 40)}<b>Open a video to edit</b>
        <span>Trim · speed · 9:16 for Shorts &amp; Reels with blur fill · looks · titles · fades · volume · snapshot · export. Everything runs on your device.</span>
        <div class="row" style="justify-content:center"><button class="btn btn-primary" id="ve-open">${K.icon('upload', 16)} Choose a video</button>
        <button class="btn" id="ve-clips">${K.icon('film', 16)} From Your clips</button></div>
        <span class="hint">MP4 (H.264) and WebM open in every modern browser. You can also drop a file here.</span></div>`;
      els.edit.querySelector('#ve-open').addEventListener('click', pickVideo);
      els.edit.querySelector('#ve-clips').addEventListener('click', pickClip);
      const drop = els.edit.querySelector('#ve-drop');
      drop.addEventListener('dragover', (e) => { e.preventDefault(); drop.classList.add('over'); });
      drop.addEventListener('dragleave', () => drop.classList.remove('over'));
      drop.addEventListener('drop', (e) => {
        e.preventDefault();
        drop.classList.remove('over');
        const f = [...e.dataTransfer.files].find((x) => U.fileKind(x) === 'video');
        if (f) loadSource(f, f.name);
        else U.toast('Drop a video file', 'warn');
      });
      return;
    }
    const d = ed.src.duration;
    const slider = (k, label, min, max, step = 1, unit = '') => `<div class="slider-row"><label for="ve-${k}">${label}</label><input type="range" id="ve-${k}" data-k="${k}" min="${min}" max="${max}" step="${step}" value="${ed[k]}"><output>${ed[k]}${unit}</output></div>`;
    els.edit.innerHTML = `<div class="video-grid">
      <div>
        <div class="video-stage" id="ve-stage"><canvas id="ve-canvas" aria-label="Edited video preview"></canvas></div>
        <div class="transport">
          <button class="icon-btn" id="ve-play" aria-label="Play">${K.icon('play')}</button>
          <span class="time" id="ve-time">0:00.0 / ${U.fmtTime(d)}</span>
          <button class="icon-btn" id="ve-mute" aria-label="Mute">${K.icon(ed.muted ? 'volumeX' : 'volume')}</button>
          <label class="check" style="font-size:13px"><input type="checkbox" id="ve-loop" ${ed.loop ? 'checked' : ''}> Loop selection</label>
          <span class="spacer"></span>
          <button class="btn btn-sm" id="ve-snap">${K.icon('camera', 15)} Snapshot</button>
          <button class="btn btn-sm btn-ghost" id="ve-replace">${K.icon('folder', 15)} Open another</button>
        </div>
        <div class="timeline">
          <div class="timeline-clip" id="ve-tl" role="slider" aria-label="Seek" tabindex="0" aria-valuemin="0" aria-valuemax="${d.toFixed(1)}">
            <div class="thumbs" id="ve-thumbs">${ed.thumbs.map((t) => `<img src="${t}" alt="">`).join('')}</div>
            <div class="trim-sel" id="ve-sel"></div><div class="playhead" id="ve-head"></div>
          </div>
          <div class="trim-inputs">
            <div><div class="slider-row"><label for="ve-start">Start</label><input type="range" id="ve-start" min="0" max="${d}" step="0.05" value="${ed.start}"><output id="ve-start-o">${U.fmtTime(ed.start)}</output></div>
              <button class="btn-link" id="ve-set-start">⇤ Start at playhead</button></div>
            <div><div class="slider-row"><label for="ve-end">End</label><input type="range" id="ve-end" min="0" max="${d}" step="0.05" value="${ed.end}"><output id="ve-end-o">${U.fmtTime(ed.end)}</output></div>
              <button class="btn-link" id="ve-set-end">End at playhead ⇥</button></div>
          </div>
          <p class="hint" id="ve-len"></p>
        </div>
      </div>
      <div class="vside">
        <div class="card"><h4>${K.icon('zap', 16)} Speed</h4><div class="seg" data-group="speed">${SPEEDS.map((s) => `<button data-speed="${s}" class="${ed.speed === s ? 'on' : ''}">${s}×</button>`).join('')}</div></div>
        <div class="card"><h4>${K.icon('crop', 16)} Frame</h4>
          <div class="seg" data-group="frame">${Object.keys(FRAMES).map((f) => `<button data-frame="${f}" class="${ed.frame === f ? 'on' : ''}">${f === 'orig' ? 'Original' : f}</button>`).join('')}</div>
          <div class="seg" data-group="fit" style="margin-top:8px" ${ed.frame === 'orig' ? 'hidden' : ''}><button data-fit="blur" class="${ed.fit === 'blur' ? 'on' : ''}">Blur fill</button><button data-fit="crop" class="${ed.fit === 'crop' ? 'on' : ''}">Crop to fill</button><button data-fit="bars" class="${ed.fit === 'bars' ? 'on' : ''}">Black bars</button></div></div>
        <div class="card"><h4>${K.icon('sun', 16)} Look</h4>
          <div class="styles-row">${Object.keys(LOOKS).map((l) => `<button class="pill ${ed.look === l ? 'on' : ''}" data-look="${l}">${l[0].toUpperCase() + l.slice(1)}</button>`).join('')}</div>
          <div style="margin-top:8px">${slider('bright', 'Brightness', -50, 50)}${slider('contrast', 'Contrast', -50, 50)}${slider('sat', 'Saturation', -100, 100)}</div>
          ${CAN_FILTER ? '' : '<p class="hint">Looks need Chrome, Edge or Firefox (this browser can’t filter video frames).</p>'}</div>
        <div class="card"><h4>${K.icon('type', 16)} Title text</h4>
          <textarea class="input" id="ve-text" rows="2" placeholder="e.g. WAIT FOR IT 😱" style="min-height:58px">${U.esc(ed.text)}</textarea>
          <div class="row" style="margin-top:6px;gap:6px">
            <select class="input select" id="ve-font" style="width:auto;min-height:34px;padding:5px 30px 5px 10px;font-size:13px" aria-label="Font">${Object.keys(FONTS).map((f) => `<option value="${f}" ${ed.tfont === f ? 'selected' : ''}>${f[0].toUpperCase() + f.slice(1)}</option>`).join('')}</select>
            <input type="color" id="ve-color" value="${ed.tcolor}" aria-label="Text colour">
            <div class="seg" data-group="tpos">${['top', 'middle', 'bottom'].map((p) => `<button data-tpos="${p}" class="${ed.tpos === p ? 'on' : ''}">${p[0].toUpperCase() + p.slice(1)}</button>`).join('')}</div></div>
          <div class="seg" data-group="tstyle" style="margin-top:6px">${['outline', 'shadow', 'box'].map((p) => `<button data-tstyle="${p}" class="${ed.tstyle === p ? 'on' : ''}">${p[0].toUpperCase() + p.slice(1)}</button>`).join('')}</div>
          ${slider('tsize', 'Size', 3, 16)}</div>
        <div class="card"><h4>${K.icon('volume', 16)} Sound &amp; fades</h4>
          ${slider('volume', 'Volume', 0, 200, 5, '%')}${slider('fadeIn', 'Fade in', 0, 3, 0.25, 's')}${slider('fadeOut', 'Fade out', 0, 3, 0.25, 's')}
          <p class="hint" style="margin:4px 0 0">Volume above 100% boosts quiet clips in the export.</p></div>
        <div class="card"><h4>${K.icon('download', 16)} Export</h4>
          <div class="seg" data-group="res">${[['720', '720p'], ['1080', '1080p'], ['src', 'Source']].map(([r, l]) => `<button data-res="${r}" class="${ed.res === r ? 'on' : ''}">${l}</button>`).join('')}</div>
          <div class="seg" data-group="quality" style="margin-top:8px"><button data-quality="std" class="${ed.quality === 'std' ? 'on' : ''}">Smaller file</button><button data-quality="high" class="${ed.quality === 'high' ? 'on' : ''}">High quality</button></div>
          <p class="hint" id="ve-out"></p>
          <button class="btn btn-primary" id="ve-export" style="width:100%">${K.icon('download', 16)} Export video</button>
          <div class="progress" id="ve-prog" hidden style="margin-top:10px"><i></i></div>
          <div id="ve-result"></div></div>
        <div class="card"><h4>${K.icon('sparkles', 16)} AI tools</h4>
          <button class="btn btn-sm" id="ve-ai-cap" style="width:100%;justify-content:flex-start">${K.icon('wand', 15)} Titles, description, hashtags &amp; chapters</button>
          <div class="field" style="margin:10px 0 0"><label for="ve-ai-edit">Edit with AI (Gemini Omni Flash)</label>
            <textarea class="input" id="ve-ai-edit" rows="2" placeholder="e.g. make it look like a rainy night" style="min-height:58px"></textarea>
            <button class="btn btn-sm" id="ve-ai-go">${K.icon('sparkles', 15)} Edit this clip with AI</button>
            <span class="hint">Sends the opened clip (up to 15 s) to Google with your instruction. Export first to AI-edit your trimmed version.</span></div>
          <div id="ve-ai-result"></div></div>
      </div></div>`;
    els.canvas = els.edit.querySelector('#ve-canvas');
    els.vstage = els.edit.querySelector('#ve-stage');
    els.tl = els.edit.querySelector('#ve-tl');
    els.vstage.appendChild(v);
    wireEditor();
    updateTransport();
    paintPreview();
  }

  function wireEditor() {
    const E = els.edit;
    const q = (s) => E.querySelector(s);
    q('#ve-play').addEventListener('click', togglePlay);
    q('#ve-mute').addEventListener('click', () => { ed.muted = !ed.muted; v.muted = ed.muted; q('#ve-mute').innerHTML = K.icon(ed.muted ? 'volumeX' : 'volume'); });
    q('#ve-loop').addEventListener('change', (e) => { ed.loop = e.target.checked; });
    q('#ve-snap').addEventListener('click', snapshot);
    q('#ve-replace').addEventListener('click', pickVideo);
    q('#ve-set-start').addEventListener('click', () => setTrim(v.currentTime, ed.end));
    q('#ve-set-end').addEventListener('click', () => setTrim(ed.start, v.currentTime));
    q('#ve-start').addEventListener('input', (e) => setTrim(Number(e.target.value), ed.end, true));
    q('#ve-end').addEventListener('input', (e) => setTrim(ed.start, Number(e.target.value), true));
    els.tl.addEventListener('pointerdown', onTimelinePointer);
    els.tl.addEventListener('keydown', (e) => {
      if (e.key === 'ArrowLeft' || e.key === 'ArrowRight') { e.preventDefault(); scrub(v.currentTime + (e.key === 'ArrowRight' ? 1 : -1) * (e.shiftKey ? 5 : 1 / 30 * 3)); }
      if (e.key === ' ') { e.preventDefault(); togglePlay(); }
    });
    q('#ve-text').addEventListener('input', (e) => { ed.text = e.target.value; paintIfPaused(); });
    q('#ve-font').addEventListener('change', (e) => { ed.tfont = e.target.value; paintIfPaused(); });
    q('#ve-color').addEventListener('input', (e) => { ed.tcolor = e.target.value; paintIfPaused(); });
    E.querySelectorAll('input[type=range][data-k]').forEach((r) => r.addEventListener('input', () => {
      ed[r.dataset.k] = Number(r.value);
      const unit = { volume: '%', fadeIn: 's', fadeOut: 's' }[r.dataset.k] || '';
      r.nextElementSibling.textContent = r.value + unit;
      if (r.dataset.k === 'volume') v.volume = U.clamp(ed.volume / 100, 0, 1);
      paintIfPaused();
      updateOutInfo();
    }));
    const G = E.querySelector('.video-grid');
    G.addEventListener('click', (e) => {
      const b = e.target.closest('button');
      if (!b || !G.contains(b)) return;
      const ds = b.dataset;
      let changed = true;
      if (ds.speed) { ed.speed = Number(ds.speed); v.playbackRate = ed.speed; }
      else if (ds.frame) { ed.frame = ds.frame; E.querySelector('[data-group="fit"]').hidden = ed.frame === 'orig'; }
      else if (ds.fit) ed.fit = ds.fit;
      else if (ds.look) ed.look = ds.look;
      else if (ds.tpos) ed.tpos = ds.tpos;
      else if (ds.tstyle) ed.tstyle = ds.tstyle;
      else if (ds.res) ed.res = ds.res;
      else if (ds.quality) ed.quality = ds.quality;
      else changed = false;
      if (!changed) return;
      const group = b.closest('[data-group]') || b.closest('.styles-row');
      if (group) group.querySelectorAll('button').forEach((x) => x.classList.toggle('on', x === b));
      paintPreview();
      updateTransport();
      updateOutInfo();
    });
    q('#ve-export').addEventListener('click', exportVideo);
    q('#ve-ai-cap').addEventListener('click', aiCaptions);
    q('#ve-ai-go').addEventListener('click', () => aiEdit(q('#ve-ai-edit').value.trim()));
    updateOutInfo();
  }

  function pickVideo() {
    const inp = Object.assign(document.createElement('input'), { type: 'file', accept: 'video/*', hidden: true });
    inp.addEventListener('change', () => { const f = inp.files[0]; if (f) loadSource(f, f.name); inp.remove(); });
    document.body.appendChild(inp);
    inp.click();
  }
  async function pickClip() {
    await loadClips();
    if (!st.clips.length) { U.toast('No saved clips yet — generate a video or open a file', 'warn', 3000); return; }
    const body = U.el(`<div class="clip-grid">${st.clips.map((c) => `<button class="clip-card pick" data-id="${c.id}"><span class="clip-thumb">${c.poster ? `<img src="${c.poster}" alt="">` : K.icon('film', 26)}<span class="clip-dur">${U.fmtTime(c.duration).replace(/\.\d$/, '')}</span></span><span class="clip-body"><span class="clip-title">${U.esc(c.prompt || 'Untitled clip')}</span></span></button>`).join('')}</div>`);
    const m = U.modal({ title: 'Open a saved clip', body, wide: true });
    body.addEventListener('click', (e) => {
      const b = e.target.closest('[data-id]');
      if (!b) return;
      const c = st.clips.find((x) => x.id === b.dataset.id);
      m.close();
      loadSource(c.blob, c.prompt || 'clip');
    });
  }

  async function loadSource(blob, name) {
    if (exporting) { U.toast('Wait for the export to finish first', 'warn'); return; }
    const url = URL.createObjectURL(blob);
    const video = document.createElement('video');
    video.className = 've-video';
    video.playsInline = true;
    video.preload = 'auto';
    video.src = url;
    try {
      await new Promise((res, rej) => {
        video.onloadedmetadata = res;
        video.onerror = () => rej(new Error('This video format could not be opened by the browser. Try MP4 (H.264) or WebM.'));
      });
      let dur = video.duration;
      if (!isFinite(dur) || !dur) { // some recorded WebM files have no duration until scanned
        video.currentTime = 1e7;
        await once(video, 'seeked');
        dur = isFinite(video.duration) && video.duration ? video.duration : video.currentTime;
        await seekTo(video, 0);
      }
      if (!dur) throw new Error('This video seems to be empty.');
      if (video.readyState < 2) await once(video, 'loadeddata', 4000);
      if (v) { v.pause(); v.removeAttribute('src'); v.load(); }
      if (ed.src) URL.revokeObjectURL(ed.src.url);
      v = video;
      ed.src = { blob, url, name: name || 'video', duration: dur, w: video.videoWidth || 1280, h: video.videoHeight || 720 };
      ed.start = 0;
      ed.end = dur;
      ed.thumbs = [];
      lastExport = null;
      v.muted = ed.muted;
      v.volume = U.clamp(ed.volume / 100, 0, 1);
      v.playbackRate = ed.speed;
      v.addEventListener('play', () => { if (!raf) raf = requestAnimationFrame(frameLoop); updateTransport(); });
      v.addEventListener('pause', () => { updateTransport(); paintPreview(); });
      v.addEventListener('seeked', () => { paintPreview(); updateTransport(); });
      v.addEventListener('ended', () => { updateTransport(); });
      if (location.hash !== '#video') location.hash = '#video';
      if (!root || !root.isConnected) render();
      setTab('edit');
      renderEditor();
      K.attach.frames(blob, 12, 200).then((f) => {
        if (!ed.src || ed.src.url !== url) return;
        ed.thumbs = f.frames.map((x) => U.dataURL('image/jpeg', x.data));
        const box = els.edit.querySelector('#ve-thumbs');
        if (box) box.innerHTML = ed.thumbs.map((t) => `<img src="${t}" alt="">`).join('');
      }).catch(() => {});
    } catch (e) {
      URL.revokeObjectURL(url);
      U.toast(e.message, 'error', 6000);
    }
  }

  /* ---------- preview ---------- */
  function outDims(previewMax) {
    const vw = ed.src.w;
    const vh = ed.src.h;
    const ar = FRAMES[ed.frame] || vw / vh;
    const short = ed.res === 'src' ? Math.min(vw, vh) : Number(ed.res);
    let W;
    let H;
    if (ar >= 1) { H = short; W = H * ar; } else { W = short; H = W / ar; }
    const long = Math.max(W, H);
    if (long > 3840) { W *= 3840 / long; H *= 3840 / long; }
    if (previewMax) { const k = Math.min(1, previewMax / Math.max(W, H)); W *= k; H *= k; }
    return { W: Math.max(2, Math.round(W / 2) * 2), H: Math.max(2, Math.round(H / 2) * 2) };
  }
  function lookFilter() {
    if (!CAN_FILTER) return '';
    const parts = [];
    if (LOOKS[ed.look]) parts.push(LOOKS[ed.look]);
    if (ed.bright) parts.push(`brightness(${(1 + ed.bright / 100).toFixed(2)})`);
    if (ed.contrast) parts.push(`contrast(${(1 + ed.contrast / 100).toFixed(2)})`);
    if (ed.sat) parts.push(`saturate(${(1 + ed.sat / 100).toFixed(2)})`);
    return parts.join(' ');
  }
  function fadeAlpha(t) {
    const rel = t - ed.start;
    const dur = ed.end - ed.start;
    let a = 0;
    if (ed.fadeIn > 0 && rel < ed.fadeIn) a = Math.max(a, 1 - rel / ed.fadeIn);
    if (ed.fadeOut > 0 && dur - rel < ed.fadeOut) a = Math.max(a, 1 - (dur - rel) / ed.fadeOut);
    return U.clamp(a, 0, 1);
  }
  function drawCaption(ctx, W, H) {
    const text = (ed.text || '').trim();
    if (!text) return;
    const size = Math.max(12, Math.round((Math.min(W, H) * ed.tsize * 1.4) / 100));
    ctx.save();
    ctx.font = FONTS[ed.tfont].replace('{s}', size);
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    const lines = [];
    text.split('\n').forEach((para) => {
      let line = '';
      para.split(/\s+/).filter(Boolean).forEach((w) => {
        const t = line ? line + ' ' + w : w;
        if (ctx.measureText(t).width > W * 0.88 && line) { lines.push(line); line = w; } else line = t;
      });
      lines.push(line);
    });
    const lh = size * 1.18;
    const total = lh * lines.length;
    const margin = H * 0.07;
    let y = ed.tpos === 'top' ? margin + lh / 2 : ed.tpos === 'middle' ? H / 2 - total / 2 + lh / 2 : H - margin - total + lh / 2;
    for (const line of lines) {
      if (ed.tstyle === 'box') {
        const tw = ctx.measureText(line).width;
        ctx.fillStyle = 'rgba(0,0,0,.62)';
        ctx.fillRect(W / 2 - tw / 2 - size * 0.3, y - lh / 2, tw + size * 0.6, lh);
      } else if (ed.tstyle === 'outline') {
        ctx.lineJoin = 'round';
        ctx.lineWidth = Math.max(2, size * 0.14);
        ctx.strokeStyle = '#000';
        ctx.strokeText(line, W / 2, y);
      } else {
        ctx.shadowColor = 'rgba(0,0,0,.85)';
        ctx.shadowBlur = size * 0.3;
        ctx.shadowOffsetY = size * 0.06;
      }
      ctx.fillStyle = ed.tcolor;
      ctx.fillText(line, W / 2, y);
      ctx.shadowColor = 'transparent';
      y += lh;
    }
    ctx.restore();
  }
  function drawFrame(ctx, W, H, video, t) {
    const vw = video.videoWidth;
    const vh = video.videoHeight;
    ctx.save();
    ctx.fillStyle = '#000';
    ctx.fillRect(0, 0, W, H);
    if (vw && vh) {
      const filter = lookFilter();
      const cover = Math.max(W / vw, H / vh);
      const contain = Math.min(W / vw, H / vh);
      const framed = ed.frame !== 'orig';
      if (framed && ed.fit === 'blur') {
        if (CAN_FILTER) ctx.filter = `blur(${Math.max(8, Math.round(Math.max(W, H) / 45))}px)${filter ? ' ' + filter : ''}`;
        const s = cover * 1.1;
        ctx.drawImage(video, (W - vw * s) / 2, (H - vh * s) / 2, vw * s, vh * s);
        ctx.filter = 'none';
        ctx.fillStyle = 'rgba(0,0,0,.35)';
        ctx.fillRect(0, 0, W, H);
      }
      const s = !framed || ed.fit === 'crop' ? cover : contain;
      if (filter) ctx.filter = filter;
      ctx.drawImage(video, (W - vw * s) / 2, (H - vh * s) / 2, vw * s, vh * s);
      ctx.filter = 'none';
    }
    drawCaption(ctx, W, H);
    const a = fadeAlpha(t);
    if (a > 0) { ctx.fillStyle = `rgba(0,0,0,${a.toFixed(3)})`; ctx.fillRect(0, 0, W, H); }
    ctx.restore();
  }
  function paintPreview() {
    if (!v || !ed.src || !els.canvas || !els.canvas.isConnected) return;
    const { W, H } = outDims(960);
    const c = els.canvas;
    if (c.width !== W || c.height !== H) { c.width = W; c.height = H; els.vstage.style.aspectRatio = `${W} / ${H}`; }
    drawFrame(c.getContext('2d'), W, H, v, v.currentTime);
  }
  function paintIfPaused() { if (v && v.paused) paintPreview(); }
  function frameLoop() {
    raf = 0;
    if (!v || !ed.src) return;
    const t = v.currentTime;
    if (!v.paused && (t >= ed.end - 0.03 || t < ed.start - 0.25)) {
      if (ed.loop || t < ed.start) v.currentTime = ed.start;
      else v.pause();
    }
    v.volume = U.clamp((ed.muted ? 0 : Math.min(1, ed.volume / 100)) * (1 - fadeAlpha(t)), 0, 1);
    paintPreview();
    updateTransport();
    if (!v.paused) raf = requestAnimationFrame(frameLoop);
  }
  async function togglePlay() {
    if (!v) return;
    if (v.paused) {
      if (v.currentTime >= ed.end - 0.05 || v.currentTime < ed.start) await seekTo(v, ed.start);
      v.playbackRate = ed.speed;
      try { await v.play(); } catch (e) { U.toast('Playback was blocked by the browser — tap play again', 'warn'); }
    } else v.pause();
  }
  function scrub(t) {
    if (!v || !ed.src) return;
    v.currentTime = U.clamp(t, 0, ed.src.duration);
    updateTransport();
  }
  function onTimelinePointer(e) {
    if (!ed.src) return;
    const rect = els.tl.getBoundingClientRect();
    const at = (x) => scrub(((x - rect.left) / rect.width) * ed.src.duration);
    at(e.clientX);
    const move = (ev) => at(ev.clientX);
    const up = () => { window.removeEventListener('pointermove', move); window.removeEventListener('pointerup', up); };
    window.addEventListener('pointermove', move);
    window.addEventListener('pointerup', up);
  }
  function setTrim(a, b, fromSlider) {
    const d = ed.src.duration;
    a = U.clamp(a, 0, d);
    b = U.clamp(b, 0, d);
    if (b - a < 0.2) { if (fromSlider === true && a !== ed.start) a = Math.max(0, b - 0.2); else b = Math.min(d, a + 0.2); }
    ed.start = a;
    ed.end = b;
    const E = els.edit;
    E.querySelector('#ve-start').value = a;
    E.querySelector('#ve-end').value = b;
    E.querySelector('#ve-start-o').textContent = U.fmtTime(a);
    E.querySelector('#ve-end-o').textContent = U.fmtTime(b);
    if (v.currentTime < a || v.currentTime > b) scrub(a);
    updateTransport();
    updateOutInfo();
  }
  function updateTransport() {
    if (!ed.src || !els.edit || !els.edit.querySelector('#ve-time')) return;
    const d = ed.src.duration;
    const t = v.currentTime;
    els.edit.querySelector('#ve-time').textContent = `${U.fmtTime(t)} / ${U.fmtTime(d)}`;
    const play = els.edit.querySelector('#ve-play');
    play.innerHTML = K.icon(v.paused ? 'play' : 'pause');
    play.setAttribute('aria-label', v.paused ? 'Play' : 'Pause');
    els.edit.querySelector('#ve-head').style.left = `calc(${(t / d) * 100}% - 1px)`;
    const sel = els.edit.querySelector('#ve-sel');
    sel.style.left = `${(ed.start / d) * 100}%`;
    sel.style.width = `${((ed.end - ed.start) / d) * 100}%`;
    els.tl.setAttribute('aria-valuenow', t.toFixed(1));
    const len = (ed.end - ed.start) / ed.speed;
    els.edit.querySelector('#ve-len').textContent = `Selection ${U.fmtTime(ed.end - ed.start)}${ed.speed !== 1 ? ` → ${U.fmtTime(len)} at ${ed.speed}×` : ''}`;
  }
  function updateOutInfo() {
    const o = els.edit && els.edit.querySelector('#ve-out');
    if (!o || !ed.src) return;
    const { W, H } = outDims();
    const mime = pickMime();
    o.textContent = `${W}×${H} · ${mime ? (/mp4/.test(mime) ? 'MP4' : 'WebM') : 'recording not supported in this browser'} · takes about ${Math.ceil((ed.end - ed.start) / ed.speed)} s (it records in real time — keep this tab open).`;
  }

  /* ---------- export ---------- */
  function pickMime() {
    if (typeof MediaRecorder === 'undefined') return '';
    const list = ['video/mp4;codecs=avc1.42E01E,mp4a.40.2', 'video/mp4;codecs=avc1,mp4a.40.2', 'video/mp4', 'video/webm;codecs=vp9,opus', 'video/webm;codecs=vp8,opus', 'video/webm'];
    return list.find((m) => { try { return MediaRecorder.isTypeSupported(m); } catch (e) { return false; } }) || '';
  }
  async function exportVideo() {
    if (!ed.src) return;
    if (exporting) { exporting.cancel(); return; }
    const mime = pickMime();
    if (!mime || !HTMLCanvasElement.prototype.captureStream) { U.toast('This browser cannot record video. Use Chrome, Edge, Firefox or a recent Safari.', 'error', 7000); return; }
    const AC = window.AudioContext || window.webkitAudioContext;
    const wantAudio = !ed.muted && ed.volume > 0;
    const actx = wantAudio && AC ? new AC() : null; // created inside the click so the browser allows sound
    if (v && !v.paused) v.pause();
    const E = els.edit;
    const btn = E.querySelector('#ve-export');
    const prog = E.querySelector('#ve-prog');
    const bar = prog.querySelector('i');
    const { W, H } = outDims();
    const canvas = document.createElement('canvas');
    canvas.width = W;
    canvas.height = H;
    const ctx = canvas.getContext('2d');
    const xv = document.createElement('video');
    xv.playsInline = true;
    xv.preload = 'auto';
    xv.src = ed.src.url;
    let cancelled = false;
    exporting = { cancel: () => { cancelled = true; } };
    btn.innerHTML = `${K.icon('stop', 16)} Cancel export`;
    btn.classList.remove('btn-primary');
    prog.hidden = false;
    bar.style.width = '0%';
    E.querySelector('#ve-result').innerHTML = '';
    let stream;
    try {
      await once(xv, 'loadeddata', 8000);
      stream = canvas.captureStream(30);
      let gain = null;
      const vol = ed.volume / 100;
      if (actx) {
        try {
          if (actx.state === 'suspended') await actx.resume();
          const srcNode = actx.createMediaElementSource(xv);
          gain = actx.createGain();
          gain.gain.value = ed.fadeIn > 0 ? 0 : vol;
          const dest = actx.createMediaStreamDestination();
          srcNode.connect(gain).connect(dest);
          dest.stream.getAudioTracks().forEach((tr) => stream.addTrack(tr));
        } catch (e) { gain = null; xv.muted = true; /* export without sound */ }
      } else xv.muted = true;
      const scheduleFades = () => {
        if (!gain) return;
        const playIn = ed.fadeIn / ed.speed;
        const total = (ed.end - ed.start) / ed.speed;
        const playOut = Math.min(ed.fadeOut / ed.speed, total);
        const t0 = actx.currentTime;
        gain.gain.cancelScheduledValues(t0);
        gain.gain.setValueAtTime(playIn > 0 ? 0 : vol, t0);
        if (playIn > 0) gain.gain.linearRampToValueAtTime(vol, t0 + playIn);
        if (playOut > 0) {
          gain.gain.setValueAtTime(vol, t0 + Math.max(playIn, total - playOut));
          gain.gain.linearRampToValueAtTime(0, t0 + total);
        }
      };
      const px = W * H;
      const bps = Math.round(px * 30 * (ed.quality === 'high' ? 0.14 : 0.075));
      const rec = new MediaRecorder(stream, { mimeType: mime, videoBitsPerSecond: U.clamp(bps, 1500000, 40000000), audioBitsPerSecond: 160000 });
      const chunks = [];
      rec.ondataavailable = (e) => { if (e.data && e.data.size) chunks.push(e.data); };
      const stopped = new Promise((res) => { rec.onstop = res; });
      await seekTo(xv, ed.start);
      xv.playbackRate = ed.speed;
      drawFrame(ctx, W, H, xv, ed.start);
      rec.start(500);
      await xv.play();
      scheduleFades();
      await new Promise((resolve) => {
        const onEnd = () => resolve();
        xv.addEventListener('ended', onEnd, { once: true });
        const step = () => {
          if (cancelled) return resolve();
          const t = xv.currentTime;
          drawFrame(ctx, W, H, xv, t);
          bar.style.width = `${U.clamp(((t - ed.start) / (ed.end - ed.start)) * 100, 0, 100)}%`;
          if (t >= ed.end - 0.02 || xv.ended) return resolve();
          requestAnimationFrame(step);
        };
        step();
      });
      xv.pause();
      if (rec.state !== 'inactive') rec.stop();
      await stopped;
      if (cancelled) { U.toast('Export cancelled', 'info', 1800); return; }
      const blob = new Blob(chunks, { type: mime.split(';')[0] });
      if (!blob.size) throw new Error('The recording came out empty. Try again with this tab in front.');
      lastExport = blob;
      bar.style.width = '100%';
      showExport(blob);
    } catch (e) {
      U.toast(e.message || 'Export failed', 'error', 7000);
    } finally {
      exporting = null;
      if (stream) stream.getTracks().forEach((tr) => tr.stop());
      if (actx) actx.close().catch(() => {});
      xv.removeAttribute('src');
      xv.load();
      btn.innerHTML = `${K.icon('download', 16)} Export video`;
      btn.classList.add('btn-primary');
      setTimeout(() => { prog.hidden = true; }, 600);
    }
  }
  function showExport(blob) {
    const box = els.edit.querySelector('#ve-result');
    if (!box) return;
    const url = URL.createObjectURL(blob);
    const name = `${safeName(ed.src.name.replace(/\.[^.]+$/, ''), 'karthik-ai-edit')}-edit.${extFor(blob.type)}`;
    box.innerHTML = `<video class="result-video" src="${url}" controls playsinline></video>
      <p class="hint" style="margin:6px 0">${U.fmtBytes(blob.size)} · ${extFor(blob.type).toUpperCase()}</p>
      <div class="row" style="gap:6px"><button class="btn btn-sm btn-primary" data-x="download">${K.icon('download', 15)} Download</button>
      <button class="btn btn-sm" data-x="save">${K.icon('star', 15)} Save to Your clips</button>
      <button class="btn btn-sm" data-x="chat">${K.icon('chat', 15)} Send to chat</button>
      <button class="btn btn-sm btn-ghost" data-x="open">${K.icon('scissors', 15)} Keep editing this</button></div>`;
    box.addEventListener('click', async (e) => {
      const b = e.target.closest('[data-x]');
      if (!b) return;
      const x = b.dataset.x;
      if (x === 'download') U.download(blob, name);
      if (x === 'save') { b.disabled = true; await saveClip(blob, { prompt: ed.src.name, kind: 'edited' }); U.toast('Saved to Your clips', 'ok', 1600); }
      if (x === 'chat') sendVideoToChat(blob, name);
      if (x === 'open') loadSource(blob, name);
    });
  }

  async function snapshot() {
    if (!v || !ed.src) return;
    const { W, H } = outDims();
    const c = document.createElement('canvas');
    c.width = W;
    c.height = H;
    drawFrame(c.getContext('2d'), W, H, v, v.currentTime);
    if (!K.studio) return;
    try {
      await K.studio.addImage(c.toDataURL('image/png'), { kind: 'snapshot', prompt: `${ed.src.name} @ ${U.fmtTime(v.currentTime)}` });
      U.toast('Snapshot saved to Image Studio (great for thumbnails)', 'ok', 2600);
    } catch (e) { U.toast(e.message, 'error'); }
  }

  /* ---------- AI tools ---------- */
  function visionModel() {
    const cur = K.prompts.helperModel();
    if (cur && PR().MAIN.includes(cur.provider)) return cur;
    for (const p of PR().MAIN) {
      if (!S.hasKey(p)) continue;
      const d = PR().models.pickDefault(p);
      if (d) return { provider: p, id: d.id };
    }
    return cur;
  }
  async function aiCaptions() {
    const m = visionModel();
    if (!m) { U.toast('Connect Claude, ChatGPT or Gemini first', 'warn'); location.hash = '#connect'; return; }
    if (!(await K.auth.readyFor(m.provider))) return;
    const body = U.el(`<div><p class="hint">Watching ${U.esc(ed.src.name)} with ${U.esc(PR().PROVIDERS[m.provider].name)} · ${U.esc(m.id)}…</p><div class="md" id="cap-out"><div class="typing"><i></i><i></i><i></i></div></div></div>`);
    let text = '';
    const ctrl = new AbortController();
    U.modal({
      title: 'AI titles & captions', body, wide: true, onClose: () => ctrl.abort(),
      actions: [{ label: 'Copy all', kind: 'primary', onClick: async () => { await U.copy(text); U.toast('Copied', 'ok', 1200); return false; } }],
    });
    const out = body.querySelector('#cap-out');
    try {
      const f = await K.attach.frames(ed.src.blob, 8, 640);
      const prompt = `These are ${f.frames.length} frames from my video "${ed.src.name}" (${U.fmtTime(f.duration)} long). Based on what you actually see, write:\n1. 5 catchy YouTube titles (mix of Hinglish and English, under 70 characters)\n2. A 3-line description\n3. 15 relevant hashtags\n4. A short punchy text for the thumbnail\n5. A caption for Instagram Reels / YouTube Shorts\n6. Chapter ideas with rough timestamps if the video is longer than 1 minute.\nDon't invent things that aren't visible.`;
      await PR().complete({
        provider: m.provider, model: m.id, prompt, signal: ctrl.signal,
        attachments: [{ kind: 'video', name: ed.src.name, duration: f.duration, frames: f.frames }],
        onDelta: (_, full) => { text = full; out.innerHTML = K.md.render(full); },
      });
    } catch (e) {
      if (e.name !== 'AbortError') out.innerHTML = `<div class="msg-error">${U.esc(e.message)}</div>`;
    }
  }
  async function aiEdit(instruction) {
    if (!ed.src) return;
    if (!instruction) { U.toast('Write what to change first', 'warn'); return; }
    if (!S.hasKey('google')) { U.toast('Edit with AI needs Gemini — a Gemini API key or Google sign-in', 'warn', 5000); S.set('focusProvider', 'google'); location.hash = '#connect'; return; }
    if (ed.src.duration > 15.5) { U.toast('Gemini Omni Flash edits clips up to 15 seconds. Trim, export, then AI-edit the exported clip.', 'warn', 7000); return; }
    if (ed.src.blob.size > 18 * 1024 * 1024) { U.toast('This clip is over 18 MB. Export it at 720p "Smaller file" first.', 'warn', 7000); return; }
    if (!K.usage.allow('google')) { U.toast(K.usage.blockReason('google'), 'error', 7000); return; }
    if (!(await K.auth.readyFor('google'))) return;
    const E = els.edit;
    const btn = E.querySelector('#ve-ai-go');
    const box = E.querySelector('#ve-ai-result');
    const model = isOmni(selectedModelId()) ? selectedModelId() : PR().OMNI_DEFAULT;
    btn.disabled = true;
    const t0 = Date.now();
    box.innerHTML = '<p class="hint" data-t>Sending to Gemini Omni Flash…</p>';
    const tick = setInterval(() => { const p = box.querySelector('[data-t]'); if (p) p.textContent = `Gemini Omni Flash is editing… ${Math.round((Date.now() - t0) / 1000)}s`; }, 1000);
    try {
      const data = U.splitDataURL(await U.readDataURL(ed.src.blob)).data;
      const r = await PR().generateVideo({ model, prompt: instruction, aspect: '', video: { mime: ed.src.blob.type || 'video/mp4', data } });
      K.usage.record('google', model, { videos: 1 });
      if (!r.blob) throw new Error('No video came back. Try a different instruction.');
      const clip = await saveClip(r.blob, { prompt: `${instruction} (AI edit of ${ed.src.name})`, model, kind: 'ai-edit' });
      const url = clipURL(clip);
      box.innerHTML = `<video class="result-video" src="${url}" controls playsinline></video>
        <div class="row" style="gap:6px;margin-top:6px"><button class="btn btn-sm btn-primary" data-y="open">${K.icon('scissors', 15)} Open in editor</button>
        <button class="btn btn-sm" data-y="download">${K.icon('download', 15)} Download</button></div><p class="hint">Saved to Your clips.</p>`;
      box.querySelector('[data-y="open"]').addEventListener('click', () => loadSource(clip.blob, clip.prompt));
      box.querySelector('[data-y="download"]').addEventListener('click', () => U.download(clip.blob, `${safeName(instruction, 'ai-edit')}.${extFor(clip.mime)}`));
    } catch (e) {
      box.innerHTML = `<div class="msg-error">${U.esc(e.message || String(e))}</div>`;
    } finally {
      clearInterval(tick);
      btn.disabled = false;
    }
  }

  K.video = {
    render, show, loadSource,
    setPrompt(text) {
      st.prompt = String(text || '');
      st.tab = 'generate';
      if (root && root.isConnected) { setTab('generate'); drawGenPanel(); }
    },
    setStartImage,
  };
  document.addEventListener('kai:keys', () => { if (root && root.isConnected) drawGenPanel(); });
  document.addEventListener('kai:models', () => {
    const sec = document.getElementById('sec-video');
    if (root && root.isConnected && sec && !sec.hidden && !st.gen) drawGenPanel();
  });
})(window.KAI);
