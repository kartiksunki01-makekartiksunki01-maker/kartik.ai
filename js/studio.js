/* Karthik AI — Image Studio: generate (GPT Image / DALL·E / Gemini / Imagen), AI edit, hand edit, gallery.
   Images are kept in this browser (IndexedDB). Prompts go only to the provider you pick. */
'use strict';
(function (K) {
  const U = K.util;
  const S = K.store;
  const PR = () => K.providers;

  const STYLES = [
    ['none', 'No style', ''],
    ['photo', 'Photo-real', 'ultra-realistic photograph, natural light, sharp focus, 35mm lens, rich detail'],
    ['cinematic', 'Cinematic', 'cinematic film still, dramatic lighting, shallow depth of field, anamorphic look, colour graded'],
    ['anime', 'Anime', 'anime illustration, clean line art, vibrant cel shading, detailed background'],
    ['3d', '3D render', '3D render, soft studio lighting, glossy materials, high detail'],
    ['watercolor', 'Watercolor', 'watercolor painting, soft washes, paper texture, delicate brush strokes'],
    ['pixel', 'Pixel art', 'pixel art, 16-bit retro game style, crisp pixels, limited palette'],
    ['logo', 'Logo', 'minimal flat vector logo, simple bold shapes, centered, plain background'],
    ['thumb', 'YouTube thumbnail', 'eye-catching YouTube thumbnail, bold composition, high contrast, expressive subject, empty space for big title text'],
    ['poster', 'Poster', 'graphic poster design, striking layout, space for typography'],
    ['product', 'Product shot', 'professional product photography, clean studio background, softbox lighting, subtle reflections'],
    ['neon', 'Neon cyberpunk', 'neon cyberpunk style, glowing lights, rainy night, futuristic city'],
    ['indian', 'Indian folk art', 'traditional Indian folk art style, intricate patterns, rich colours'],
  ];
  const ASPECTS = ['1:1', '16:9', '9:16', '4:3', '3:4'];
  const EDIT_IDEAS = [
    'Remove the background and make it plain white',
    'Make it cinematic with dramatic lighting',
    'Change the scene to night with glowing city lights',
    'Turn it into an anime illustration',
    'Make it a bold YouTube thumbnail',
    'Improve the quality: sharpen details and fix the lighting',
  ];

  const st = {
    prompt: '', style: 'none', aspect: '1:1', n: 1, model: S.get('studio.model', null),
    ref: null, busy: null, items: [], loaded: false, q: '',
  };
  let root = null;
  let els = {};

  /* ---------- models ---------- */
  const IMG_PROVIDERS = ['openai', 'google'];
  function imageModels() {
    return IMG_PROVIDERS.filter((p) => S.hasKey(p)).flatMap((p) => PR().models.image(p));
  }
  function selectedModel() {
    const list = imageModels();
    if (st.model && list.some((m) => m.provider === st.model.provider && m.id === st.model.id)) return st.model;
    const m = list[0];
    return m ? { provider: m.provider, id: m.id } : null;
  }
  function modelOptions() {
    const P = PR().PROVIDERS;
    const sel = selectedModel();
    let html = '';
    for (const p of IMG_PROVIDERS) {
      if (!S.hasKey(p)) continue;
      const ms = PR().models.image(p);
      html += `<optgroup label="${P[p].name}">`;
      if (!ms.length) html += `<option value="load:${p}">Load ${P[p].name} image models…</option>`;
      html += ms.map((m) => `<option value="${p}|${U.esc(m.id)}" ${sel && sel.provider === p && sel.id === m.id ? 'selected' : ''}>${U.esc(m.name)}${m.imageMethod === 'predict' ? ' (Imagen)' : ''}</option>`).join('');
      html += '</optgroup>';
    }
    return html;
  }

  /* ---------- gallery storage ---------- */
  async function loadItems() {
    if (st.loaded) return;
    try { st.items = (await S.db.all('gallery')) || []; } catch (e) { st.items = []; }
    st.items.sort((a, b) => b.created - a.created);
    st.loaded = true;
  }
  /** Add an image (data URL) to the gallery. Returns the stored item. */
  async function addImage(src, meta = {}) {
    await loadItems();
    const img = await U.loadImage(src);
    const item = Object.assign({
      id: U.uid('g'), src, created: Date.now(), w: img.naturalWidth, h: img.naturalHeight,
      thumb: U.toCanvas(img, 512).toDataURL('image/jpeg', 0.85), kind: 'upload', prompt: '',
    }, meta);
    try { await S.db.put('gallery', item); } catch (e) { U.toast('Could not save the image (browser storage may be full).', 'error'); }
    st.items.unshift(item);
    drawGallery();
    return item;
  }
  async function removeItem(id) {
    st.items = st.items.filter((x) => x.id !== id);
    try { await S.db.del('gallery', id); } catch (e) { /* ignore */ }
    drawGallery();
  }
  const extOf = (mime) => ({ 'image/jpeg': 'jpg', 'image/webp': 'webp', 'image/gif': 'gif' }[mime] || 'png');
  function itemBlob(item) {
    const { mime, data } = U.splitDataURL(item.src);
    return U.b64ToBlob(data, mime);
  }
  function fileName(item, mime) {
    const base = (item.prompt || 'karthik-ai-image').replace(/[^\w\- ]+/g, '').trim().slice(0, 40).replace(/\s+/g, '-') || 'karthik-ai-image';
    return `${base}.${extOf(mime || U.splitDataURL(item.src).mime)}`;
  }
  async function sendToChat(blob, name) {
    try {
      const att = await K.attach.process(new File([blob], name, { type: blob.type || 'image/png' }));
      K.chat.attachToChat(att);
      U.toast('Image attached to your chat message', 'ok', 2200);
    } catch (e) { U.toast(e.message, 'error'); }
  }
  function useAsRef(item) {
    const { mime, data } = U.splitDataURL(item.src);
    st.ref = { src: item.src, thumb: item.thumb || item.src, mime, data, name: item.prompt || 'image' };
    if (location.hash !== '#studio') location.hash = '#studio';
    drawPanel();
    setTimeout(() => els.prompt && els.prompt.focus(), 60);
  }
  function animate(item) {
    const { mime, data } = U.splitDataURL(item.src);
    if (!K.video) return;
    K.video.setStartImage({ src: item.thumb || item.src, mime, data, prompt: item.prompt || '' });
    location.hash = '#video';
  }

  /* ---------- page ---------- */
  function render() {
    root = document.getElementById('view-studio');
    if (!root) return;
    root.innerHTML = `<div class="page"><div class="page-inner">
      <div class="page-head"><div><h1>Image Studio</h1>
        <p>Create images with GPT Image, DALL·E, Gemini or Imagen, edit them with AI or by hand, then animate them or send them to chat.</p></div>
        <div class="row"><button class="btn" id="st-upload">${K.icon('upload', 16)} Upload image</button></div></div>
      <div class="studio-grid">
        <div class="studio-panel card" id="st-panel"></div>
        <div>
          <div class="row" style="margin-bottom:12px">
            <h3 style="margin:0;font-size:17px">Gallery</h3><span class="tag" id="st-count"></span><span class="spacer"></span>
            <div class="side-search" style="width:min(240px,100%)">${K.icon('search', 15)}<input id="st-search" placeholder="Search prompts" aria-label="Search gallery" value="${U.esc(st.q)}"></div>
          </div>
          <div class="gallery" id="st-gallery"></div>
        </div>
      </div></div></div>`;
    els = { panel: root.querySelector('#st-panel'), gallery: root.querySelector('#st-gallery'), count: root.querySelector('#st-count') };
    root.querySelector('#st-upload').addEventListener('click', pickUpload);
    root.querySelector('#st-search').addEventListener('input', U.debounce((e) => { st.q = e.target.value; drawGallery(); }, 150));
    els.gallery.addEventListener('click', onGalleryClick);
    root.addEventListener('paste', onPaste);
    root.addEventListener('dragover', (e) => { if (e.dataTransfer && [...e.dataTransfer.types].includes('Files')) e.preventDefault(); });
    root.addEventListener('drop', (e) => {
      const files = [...((e.dataTransfer && e.dataTransfer.files) || [])].filter((f) => U.fileKind(f) === 'image');
      if (files.length) { e.preventDefault(); uploadFiles(files); }
    });
    drawPanel();
    loadItems().then(drawGallery);
  }
  /** Called by the router each time the page is opened. */
  function show() {
    if (!root || !root.isConnected || !root.firstElementChild) render();
    else drawPanel();
  }

  function drawPanel() {
    if (!els.panel) return;
    const P = PR().PROVIDERS;
    const can = IMG_PROVIDERS.some((p) => S.hasKey(p));
    if (!can) {
      els.panel.innerHTML = `<h3>Create an image</h3>
        <div class="notice">${K.icon('info')}<div>Image generation needs an <b>OpenAI</b> or <b>Gemini</b> API key. Claude, DeepSeek and most open-source chat models don't make images.</div></div>
        <div class="big-cta" style="margin-top:14px"><a class="btn btn-primary" href="#connect" data-focus="google">${K.icon('plug', 16)} Connect Gemini</a>
        <a class="btn" href="#connect" data-focus="openai">${K.icon('plug', 16)} Connect OpenAI</a></div>
        <p class="hint" style="margin-top:14px">You can still upload pictures and use the editor (crop, filters, text) without any key.</p>`;
      els.panel.querySelectorAll('[data-focus]').forEach((a) => a.addEventListener('click', () => S.set('focusProvider', a.dataset.focus)));
      return;
    }
    const sel = selectedModel();
    const isImagen = sel && (/^imagen/.test(sel.id) || (PR().models.find(sel.provider, sel.id) || {}).imageMethod === 'predict');
    const ref = st.ref;
    els.panel.innerHTML = `<h3>${ref ? 'Edit with AI' : 'Create an image'}</h3>
      <p class="card-sub">${ref ? 'Describe the change you want. The picture below is sent with your words.' : 'Describe what you want to see. Hinglish is fine — or tap ✨ to turn a rough idea into a pro prompt.'}</p>
      ${ref ? `<div class="ref-slot"><img src="${ref.thumb}" alt="Image to edit"><div><b>Editing this image</b><span class="hint">${isImagen ? 'Imagen models cannot edit — pick a Gemini image or GPT Image model.' : 'Works with GPT Image and Gemini image models.'}</span></div><button class="icon-btn" id="st-ref-x" aria-label="Stop editing this image">${K.icon('x', 16)}</button></div>
        <div class="styles-row" style="margin:10px 0 4px">${EDIT_IDEAS.map((t) => `<button class="pill" data-idea="${U.esc(t)}">${U.esc(t.split(':')[0])}</button>`).join('')}</div>` : ''}
      <div class="field" style="margin-top:10px">
        <textarea class="input" id="st-prompt" rows="5" placeholder="${ref ? 'e.g. make the sky a sunset and add birds' : 'e.g. a chai stall on a rainy Mumbai street at night, neon reflections'}" aria-label="Image prompt">${U.esc(st.prompt)}</textarea>
        <div class="row"><button class="btn btn-sm" id="st-magic">${K.icon('sparkles', 15)} Magic prompt</button><span class="hint" id="st-magic-note"></span></div>
      </div>
      <div class="field"><label for="st-model">Model</label><select class="input select" id="st-model">${modelOptions()}</select>
        <span class="hint">Only image models your keys can use are listed. Each image is billed by the provider.</span></div>
      ${ref ? '' : `<div class="field"><span class="lbl">Style</span><div class="styles-row">${STYLES.map(([id, label]) => `<button class="pill ${st.style === id ? 'on' : ''}" data-style="${id}">${label}</button>`).join('')}</div></div>`}
      <div class="field"><span class="lbl">Shape</span><div class="seg" role="group" aria-label="Aspect ratio">${ASPECTS.map((a) => `<button class="${st.aspect === a ? 'on' : ''}" data-aspect="${a}">${a}</button>`).join('')}</div></div>
      ${ref ? '' : `<div class="field"><span class="lbl">How many</span><div class="seg" role="group" aria-label="Number of images">${[1, 2, 3, 4].map((n) => `<button class="${st.n === n ? 'on' : ''}" data-n="${n}">${n}</button>`).join('')}</div></div>`}
      <button class="btn btn-primary" id="st-go" style="width:100%;margin-top:4px"></button>
      <p class="hint" style="margin:10px 0 0">Tip: hover a gallery picture for Edit, AI edit, Animate, Send to chat and Download. You can also paste or drop images here.</p>`;
    els.prompt = els.panel.querySelector('#st-prompt');
    els.go = els.panel.querySelector('#st-go');
    els.model = els.panel.querySelector('#st-model');
    els.prompt.addEventListener('input', () => { st.prompt = els.prompt.value; });
    els.prompt.addEventListener('keydown', (e) => { if (e.key === 'Enter' && (e.ctrlKey || e.metaKey)) { e.preventDefault(); generate(); } });
    els.go.addEventListener('click', generate);
    els.panel.querySelector('#st-magic').addEventListener('click', magic);
    els.model.addEventListener('change', async () => {
      const v = els.model.value;
      if (v.startsWith('load:')) {
        const p = v.slice(5);
        els.model.disabled = true;
        try { await PR().models.refresh(p); } catch (e) { U.toast(e.message, 'error', 6000); }
        els.model.disabled = false;
        drawPanel();
        return;
      }
      const [provider, ...r] = v.split('|');
      st.model = { provider, id: r.join('|') };
      S.set('studio.model', st.model);
      drawPanel();
    });
    els.panel.querySelectorAll('[data-style]').forEach((b) => b.addEventListener('click', () => { st.style = b.dataset.style; drawPanel(); }));
    els.panel.querySelectorAll('[data-aspect]').forEach((b) => b.addEventListener('click', () => { st.aspect = b.dataset.aspect; drawPanel(); }));
    els.panel.querySelectorAll('[data-n]').forEach((b) => b.addEventListener('click', () => { st.n = Number(b.dataset.n); drawPanel(); }));
    els.panel.querySelectorAll('[data-idea]').forEach((b) => b.addEventListener('click', () => { st.prompt = b.dataset.idea; els.prompt.value = st.prompt; els.prompt.focus(); }));
    const rx = els.panel.querySelector('#st-ref-x');
    if (rx) rx.addEventListener('click', () => { st.ref = null; drawPanel(); });
    updateGo();
  }
  function updateGo() {
    if (!els.go) return;
    if (st.busy) {
      const s = Math.round((Date.now() - st.busy.t0) / 1000);
      els.go.innerHTML = `${K.icon('stop', 16)} Stop (${s}s)`;
      els.go.classList.remove('btn-primary');
    } else {
      els.go.innerHTML = st.ref ? `${K.icon('wand', 16)} Edit with AI` : `${K.icon('sparkles', 16)} Generate${st.n > 1 ? ` ${st.n} images` : ''}`;
      els.go.classList.add('btn-primary');
    }
  }

  async function magic() {
    const text = (els.prompt.value || '').trim();
    if (!text) { U.toast('Type a rough idea first, then tap Magic prompt', 'warn'); return; }
    const btn = els.panel.querySelector('#st-magic');
    btn.disabled = true;
    const before = text;
    try {
      await K.prompts.magic(text, 'image', { onDelta: (_, full) => { els.prompt.value = full; } });
      st.prompt = els.prompt.value;
      const note = els.panel.querySelector('#st-magic-note');
      note.innerHTML = '<button class="btn-link" id="st-undo">Undo</button>';
      note.querySelector('#st-undo').addEventListener('click', () => { els.prompt.value = before; st.prompt = before; note.innerHTML = ''; });
    } catch (e) {
      els.prompt.value = before;
      U.toast(e.message, 'error', 6000);
    }
    btn.disabled = false;
  }

  async function generate() {
    if (st.busy) { st.busy.ctrl.abort(); return; }
    const prompt = (els.prompt.value || '').trim();
    if (!prompt) { U.toast(st.ref ? 'Describe the change you want' : 'Describe the image first', 'warn'); els.prompt.focus(); return; }
    const m = selectedModel();
    if (!m) { U.toast('Pick an image model first (tap the Model list to load them)', 'warn'); return; }
    if (!K.usage.allow(m.provider)) { U.toast(K.usage.blockReason(m.provider), 'error', 7000); return; }
    if (!(await K.auth.readyFor(m.provider))) return; // Gemini on Google sign-in: renew inside the tap
    const style = STYLES.find((s) => s[0] === st.style);
    const full = !st.ref && style && style[2] ? `${prompt}\n\nStyle: ${style[2]}.` : prompt;
    const n = st.ref ? 1 : st.n;
    const ctrl = new AbortController();
    st.busy = { ctrl, t0: Date.now(), n };
    drawGallery();
    const timer = setInterval(() => { updateGo(); drawPlaceholders(); }, 1000);
    updateGo();
    try {
      const r = await PR().generateImage({
        provider: m.provider, model: m.id, prompt: full, aspect: st.aspect, n, signal: ctrl.signal,
        image: st.ref ? { mime: st.ref.mime, data: st.ref.data } : undefined,
      });
      K.usage.record(m.provider, m.id, { input: r.usage.input, output: r.usage.output, images: r.images.length });
      st.busy = null;
      for (const im of r.images) {
        await addImage(U.dataURL(im.mime, im.data), {
          prompt, model: m.id, provider: m.provider, kind: st.ref ? 'edit' : 'generated', style: st.ref ? 'none' : st.style, aspect: st.aspect,
        });
      }
      U.toast(r.images.length > 1 ? `${r.images.length} images ready` : 'Image ready', 'ok', 2200);
    } catch (e) {
      if (e.name !== 'AbortError') U.toast(e.message || String(e), 'error', 9000);
    } finally {
      clearInterval(timer);
      st.busy = null;
      updateGo();
      drawGallery();
    }
  }

  /* ---------- gallery ---------- */
  function placeholderHTML() {
    if (!st.busy) return '';
    const s = Math.round((Date.now() - st.busy.t0) / 1000);
    return Array.from({ length: st.busy.n }, () => `<div class="g-item loading" data-ph><div style="text-align:center"><div class="spinner"></div><div>Creating… ${s}s</div></div></div>`).join('');
  }
  function drawPlaceholders() {
    if (!els.gallery) return;
    const s = st.busy ? Math.round((Date.now() - st.busy.t0) / 1000) : 0;
    els.gallery.querySelectorAll('[data-ph] div > div:last-child').forEach((d) => { d.textContent = `Creating… ${s}s`; });
  }
  function drawGallery() {
    if (!els.gallery || !els.gallery.isConnected) return;
    const q = st.q.trim().toLowerCase();
    const items = st.items.filter((it) => !q || (it.prompt || '').toLowerCase().includes(q));
    els.count.textContent = st.items.length ? String(st.items.length) : '';
    if (!items.length && !st.busy) {
      els.gallery.innerHTML = `<div class="g-empty">${K.icon('image', 30)}<p style="margin:10px 0 0">${q ? 'No pictures match your search.' : 'Your images will appear here. Create one, or upload / paste / drop a picture to edit it.'}</p></div>`;
      return;
    }
    els.gallery.innerHTML = placeholderHTML() + items.map((it) => `<div class="g-item" data-id="${it.id}">
      <img src="${it.thumb || it.src}" alt="${U.esc(it.prompt || 'Image')}" loading="lazy" data-act="view" tabindex="0">
      ${it.kind === 'edit' ? '<span class="tag new g-tag">AI edit</span>' : ''}
      <div class="g-bar">
        <button class="mini" data-act="edit" title="Edit (crop, filters, text)" aria-label="Edit">${K.icon('pencil', 15)}</button>
        <button class="mini" data-act="ai" title="Edit with AI" aria-label="Edit with AI">${K.icon('wand', 15)}</button>
        <button class="mini" data-act="video" title="Animate in Video Studio" aria-label="Animate">${K.icon('film', 15)}</button>
        <button class="mini" data-act="chat" title="Send to chat" aria-label="Send to chat">${K.icon('chat', 15)}</button>
        <span class="spacer"></span>
        <button class="mini" data-act="download" title="Download" aria-label="Download">${K.icon('download', 15)}</button>
        <button class="mini" data-act="del" title="Delete" aria-label="Delete">${K.icon('trash', 15)}</button>
      </div></div>`).join('');
  }
  async function onGalleryClick(e) {
    const b = e.target.closest('[data-act]');
    if (!b) return;
    const card = b.closest('[data-id]');
    const item = card && st.items.find((x) => x.id === card.dataset.id);
    if (!item) return;
    itemAction(b.dataset.act, item);
  }
  async function itemAction(act, item, close) {
    if (act === 'view') return lightbox(item);
    if (close) close();
    if (act === 'edit') openEditor(item);
    if (act === 'ai') useAsRef(item);
    if (act === 'video') animate(item);
    if (act === 'chat') sendToChat(itemBlob(item), fileName(item));
    if (act === 'download') U.download(itemBlob(item), fileName(item));
    if (act === 'del' && await U.confirm('Delete this image from your gallery?', { ok: 'Delete', danger: true })) removeItem(item.id);
    if (act === 'reuse') { st.prompt = item.prompt || ''; st.ref = null; if (location.hash !== '#studio') location.hash = '#studio'; drawPanel(); }
    if (act === 'copy') { await U.copy(item.prompt || ''); U.toast('Prompt copied', 'ok', 1400); }
  }
  // Keyboard: Enter on a focused thumbnail opens it
  document.addEventListener('keydown', (e) => {
    if (e.key !== 'Enter' || !e.target.matches || !e.target.matches('.g-item img[data-act="view"]')) return;
    const item = st.items.find((x) => x.id === e.target.closest('[data-id]').dataset.id);
    if (item) lightbox(item);
  });

  function lightbox(item) {
    const P = PR().PROVIDERS;
    const who = item.provider ? `${P[item.provider] ? P[item.provider].name : item.provider} · ${item.model}` : (item.kind === 'snapshot' ? 'Video snapshot' : 'Uploaded');
    const body = U.el(`<div class="lightbox">
      <img src="${item.src}" alt="${U.esc(item.prompt || 'Image')}">
      <div class="lb-meta">${item.prompt ? `<p>${U.esc(item.prompt)}</p>` : ''}<span class="hint">${U.esc(who)} · ${item.w}×${item.h} · ${new Date(item.created).toLocaleString()}</span></div>
      <div class="row" style="margin-top:12px">
        <button class="btn btn-sm btn-primary" data-act="edit">${K.icon('pencil', 15)} Edit</button>
        <button class="btn btn-sm" data-act="ai">${K.icon('wand', 15)} Edit with AI</button>
        <button class="btn btn-sm" data-act="video">${K.icon('film', 15)} Animate</button>
        <button class="btn btn-sm" data-act="chat">${K.icon('chat', 15)} Send to chat</button>
        <button class="btn btn-sm" data-act="download">${K.icon('download', 15)} Download</button>
        ${item.prompt ? `<button class="btn btn-sm btn-ghost" data-act="copy">${K.icon('copy', 15)} Copy prompt</button><button class="btn btn-sm btn-ghost" data-act="reuse">${K.icon('refresh', 15)} Reuse prompt</button>` : ''}
        <span class="spacer"></span><button class="btn btn-sm btn-danger" data-act="del">${K.icon('trash', 15)} Delete</button>
      </div></div>`);
    const m = U.modal({ title: item.kind === 'edit' ? 'AI-edited image' : 'Image', body, wide: true });
    body.addEventListener('click', (e) => {
      const b = e.target.closest('[data-act]');
      if (b && b.tagName === 'BUTTON') itemAction(b.dataset.act, item, ['copy'].includes(b.dataset.act) ? null : m.close);
    });
  }

  /* ---------- uploads / paste ---------- */
  let upInput = null;
  function pickUpload() {
    if (!upInput) {
      upInput = Object.assign(document.createElement('input'), { type: 'file', accept: 'image/*', multiple: true, hidden: true });
      upInput.addEventListener('change', () => { uploadFiles([...upInput.files]); upInput.value = ''; });
      document.body.appendChild(upInput);
    }
    upInput.click();
  }
  async function uploadFiles(files) {
    let last = null;
    for (const f of files) {
      if (U.fileKind(f) !== 'image') { U.toast(`"${f.name}" is not an image`, 'warn'); continue; }
      const url = URL.createObjectURL(f);
      try {
        const img = await U.loadImage(url);
        const big = Math.max(img.naturalWidth, img.naturalHeight) > 4096;
        const okMime = /^image\/(png|jpeg|webp)$/.test(f.type);
        const src = !big && okMime && f.size < 12 * 1024 * 1024
          ? await U.readDataURL(f)
          : U.toCanvas(img, 4096).toDataURL('image/jpeg', 0.92);
        last = await addImage(src, { kind: 'upload', prompt: (f.name || '').replace(/\.[^.]+$/, '') });
      } catch (e) { U.toast(e.message, 'error'); } finally { URL.revokeObjectURL(url); }
    }
    return last;
  }
  async function onPaste(e) {
    const files = [...((e.clipboardData && e.clipboardData.files) || [])].filter((f) => U.fileKind(f) === 'image');
    if (!files.length) return;
    e.preventDefault();
    const item = await uploadFiles(files);
    if (item && IMG_PROVIDERS.some((p) => S.hasKey(p))) { useAsRef(item); U.toast('Pasted — describe the change to edit it with AI', 'ok', 2600); }
  }

  /* ---------- hand editor (canvas) ---------- */
  const CAN_FILTER = (() => { try { return typeof document.createElement('canvas').getContext('2d').filter === 'string'; } catch (e) { return false; } })();
  const CROPS = { orig: 0, '1:1': 1, '16:9': 16 / 9, '9:16': 9 / 16, '4:5': 4 / 5, '4:3': 4 / 3 };
  const FONTS = {
    bold: '800 {s}px Inter, system-ui, "Segoe UI", Roboto, Arial, sans-serif',
    impact: '{s}px Impact, Haettenschweiler, "Arial Narrow Bold", "Arial Black", sans-serif',
    serif: '700 {s}px Georgia, "Times New Roman", serif',
    hand: '700 {s}px "Comic Sans MS", "Chalkboard SE", "Marker Felt", cursive',
    mono: '700 {s}px ui-monospace, Menlo, Consolas, monospace',
  };
  const LOOKS = {
    none: {}, vivid: { contrast: 12, sat: 35 }, warm: { warmth: 35, sat: 10 }, cool: { warmth: -30, contrast: 5 },
    mono: { sat: -100, contrast: 12 }, vintage: { warmth: 25, sat: -30, contrast: -10, vignette: 35 },
    cinematic: { contrast: 18, sat: -12, warmth: 10, vignette: 30 }, fade: { contrast: -22, bright: 8, sat: -20 },
    pop: { contrast: 25, sat: 50, bright: 4 },
  };
  const ADJ = [['bright', 'Brightness'], ['contrast', 'Contrast'], ['sat', 'Saturation'], ['warmth', 'Warmth'], ['hue', 'Hue', -180, 180], ['vignette', 'Vignette', 0, 100]];
  if (CAN_FILTER) ADJ.push(['blur', 'Blur', 0, 100]);
  const blankEdit = () => ({
    bright: 0, contrast: 0, sat: 0, warmth: 0, hue: 0, vignette: 0, blur: 0, look: 'none',
    rot: 0, fx: false, fy: false, crop: 'orig', cx: 50, cy: 50,
    text: '', tsize: 9, tcolor: '#ffffff', tpos: 'bottom', tstyle: 'outline', tfont: 'impact',
  });

  // 4×5 colour matrices (like SVG feColorMatrix). compose(b, a) = apply a, then b.
  const ID = [1, 0, 0, 0, 0, 0, 1, 0, 0, 0, 0, 0, 1, 0, 0, 0, 0, 0, 1, 0];
  function compose(b, a) {
    const o = new Array(20);
    for (let r = 0; r < 4; r++) {
      for (let c = 0; c < 5; c++) {
        let v = c === 4 ? b[r * 5 + 4] : 0;
        for (let k = 0; k < 4; k++) v += b[r * 5 + k] * a[k * 5 + c];
        o[r * 5 + c] = v;
      }
    }
    return o;
  }
  function colorMatrix(ed) {
    let m = ID;
    if (ed.hue) {
      const t = (ed.hue * Math.PI) / 180;
      const c = Math.cos(t);
      const s = Math.sin(t);
      m = compose([
        0.213 + c * 0.787 - s * 0.213, 0.715 - c * 0.715 - s * 0.715, 0.072 - c * 0.072 + s * 0.928, 0, 0,
        0.213 - c * 0.213 + s * 0.143, 0.715 + c * 0.285 + s * 0.140, 0.072 - c * 0.072 - s * 0.283, 0, 0,
        0.213 - c * 0.213 - s * 0.787, 0.715 - c * 0.715 + s * 0.715, 0.072 + c * 0.928 + s * 0.072, 0, 0,
        0, 0, 0, 1, 0], m);
    }
    if (ed.sat) {
      const s = Math.max(0, 1 + ed.sat / 100);
      const lr = 0.2126 * (1 - s);
      const lg = 0.7152 * (1 - s);
      const lb = 0.0722 * (1 - s);
      m = compose([lr + s, lg, lb, 0, 0, lr, lg + s, lb, 0, 0, lr, lg, lb + s, 0, 0, 0, 0, 0, 1, 0], m);
    }
    if (ed.warmth) {
      const w = ed.warmth / 100;
      m = compose([1 + 0.18 * w, 0, 0, 0, 0, 0, 1 + 0.03 * w, 0, 0, 0, 0, 0, 1 - 0.18 * w, 0, 0, 0, 0, 0, 1, 0], m);
    }
    if (ed.contrast) {
      const f = 1 + (ed.contrast / 100) * (ed.contrast > 0 ? 1 : 0.9);
      const off = 128 * (1 - f);
      m = compose([f, 0, 0, 0, off, 0, f, 0, 0, off, 0, 0, f, 0, off, 0, 0, 0, 1, 0], m);
    }
    if (ed.bright) {
      const off = (ed.bright / 100) * 80;
      m = compose([1, 0, 0, 0, off, 0, 1, 0, 0, off, 0, 0, 1, 0, off, 0, 0, 0, 1, 0], m);
    }
    return m;
  }
  function applyMatrix(ctx, w, h, m) {
    const img = ctx.getImageData(0, 0, w, h);
    const d = img.data;
    const [r0, r1, r2, , r4, g0, g1, g2, , g4, b0, b1, b2, , b4] = m;
    for (let i = 0; i < d.length; i += 4) {
      const R = d[i];
      const G = d[i + 1];
      const B = d[i + 2];
      d[i] = r0 * R + r1 * G + r2 * B + r4;
      d[i + 1] = g0 * R + g1 * G + g2 * B + g4;
      d[i + 2] = b0 * R + b1 * G + b2 * B + b4;
    }
    ctx.putImageData(img, 0, 0);
  }
  function wrapLines(ctx, text, maxW) {
    const out = [];
    text.split('\n').forEach((para) => {
      const words = para.split(/\s+/).filter(Boolean);
      let line = '';
      words.forEach((w) => {
        const test = line ? line + ' ' + w : w;
        if (ctx.measureText(test).width > maxW && line) { out.push(line); line = w; } else line = test;
      });
      out.push(line);
    });
    return out;
  }
  function drawText(ctx, w, h, ed) {
    const text = (ed.text || '').trim();
    if (!text) return;
    const size = Math.max(10, Math.round((w * ed.tsize) / 100));
    ctx.save();
    ctx.font = FONTS[ed.tfont].replace('{s}', size);
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    const lines = wrapLines(ctx, text, w * 0.9);
    const lh = size * 1.15;
    const total = lh * lines.length;
    const margin = h * 0.06;
    let y = ed.tpos === 'top' ? margin + lh / 2 : ed.tpos === 'middle' ? h / 2 - total / 2 + lh / 2 : h - margin - total + lh / 2;
    for (const line of lines) {
      if (ed.tstyle === 'box') {
        const tw = ctx.measureText(line).width;
        ctx.fillStyle = 'rgba(0,0,0,.62)';
        ctx.fillRect(w / 2 - tw / 2 - size * 0.3, y - lh / 2, tw + size * 0.6, lh);
      }
      if (ed.tstyle === 'outline') {
        ctx.lineJoin = 'round';
        ctx.lineWidth = Math.max(2, size * 0.14);
        ctx.strokeStyle = '#000';
        ctx.strokeText(line, w / 2, y);
      }
      if (ed.tstyle === 'shadow') {
        ctx.shadowColor = 'rgba(0,0,0,.8)';
        ctx.shadowBlur = size * 0.3;
        ctx.shadowOffsetY = size * 0.06;
      }
      ctx.fillStyle = ed.tcolor;
      ctx.fillText(line, w / 2, y);
      ctx.shadowColor = 'transparent';
      y += lh;
    }
    ctx.restore();
  }
  /** Render the edited image into `canvas`, scaled so the longest side is at most maxDim. */
  function paint(canvas, img, ed, maxDim) {
    const scale = Math.min(1, maxDim / Math.max(img.naturalWidth, img.naturalHeight));
    const w0 = Math.max(1, Math.round(img.naturalWidth * scale));
    const h0 = Math.max(1, Math.round(img.naturalHeight * scale));
    const swap = ed.rot % 180 !== 0;
    const o = document.createElement('canvas');
    o.width = swap ? h0 : w0;
    o.height = swap ? w0 : h0;
    const octx = o.getContext('2d');
    octx.translate(o.width / 2, o.height / 2);
    octx.rotate((ed.rot * Math.PI) / 180);
    octx.scale(ed.fx ? -1 : 1, ed.fy ? -1 : 1);
    if (ed.blur > 0 && CAN_FILTER) octx.filter = `blur(${((ed.blur / 100) * Math.max(w0, h0) * 0.02).toFixed(2)}px)`;
    octx.drawImage(img, -w0 / 2, -h0 / 2, w0, h0);
    let sx = 0;
    let sy = 0;
    let sw = o.width;
    let sh = o.height;
    const ar = CROPS[ed.crop];
    if (ar) {
      if (sw / sh > ar) { const nw = sh * ar; sx = ((sw - nw) * ed.cx) / 100; sw = nw; } else { const nh = sw / ar; sy = ((sh - nh) * ed.cy) / 100; sh = nh; }
    }
    canvas.width = Math.max(1, Math.round(sw));
    canvas.height = Math.max(1, Math.round(sh));
    const ctx = canvas.getContext('2d');
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    ctx.drawImage(o, sx, sy, sw, sh, 0, 0, canvas.width, canvas.height);
    const m = colorMatrix(ed);
    if (m.some((v, i) => Math.abs(v - ID[i]) > 1e-6)) applyMatrix(ctx, canvas.width, canvas.height, m);
    if (ed.vignette > 0) {
      const W = canvas.width;
      const H = canvas.height;
      const g = ctx.createRadialGradient(W / 2, H / 2, Math.min(W, H) * 0.28, W / 2, H / 2, Math.hypot(W, H) / 2);
      g.addColorStop(0, 'rgba(0,0,0,0)');
      g.addColorStop(1, `rgba(0,0,0,${((ed.vignette / 100) * 0.85).toFixed(3)})`);
      ctx.fillStyle = g;
      ctx.fillRect(0, 0, W, H);
    }
    drawText(ctx, canvas.width, canvas.height, ed);
    return canvas;
  }

  async function openEditor(item) {
    let img;
    try { img = await U.loadImage(item.src); } catch (e) { U.toast(e.message, 'error'); return; }
    const ed = blankEdit();
    const slider = ([k, label, min = -100, max = 100]) => `<div class="slider-row"><label for="ed-${k}">${label}</label><input type="range" id="ed-${k}" min="${min}" max="${max}" value="${ed[k]}" data-k="${k}"><output>${ed[k]}</output></div>`;
    const body = U.el(`<div class="editor">
      <div class="editor-stage"><canvas aria-label="Edited image preview"></canvas></div>
      <div class="editor-side">
        <div class="lbl">Looks</div>
        <div class="styles-row" data-looks>${Object.keys(LOOKS).map((l) => `<button class="pill ${l === 'none' ? 'on' : ''}" data-look="${l}">${l[0].toUpperCase() + l.slice(1)}</button>`).join('')}</div>
        <div class="lbl" style="margin-top:10px">Adjust</div>
        ${ADJ.map(slider).join('')}
        <div class="lbl" style="margin-top:10px">Rotate & flip</div>
        <div class="row" style="gap:6px">
          <button class="btn btn-sm" data-tool="rotl" aria-label="Rotate left">${K.icon('rotate', 15)} Left</button>
          <button class="btn btn-sm" data-tool="rotr" aria-label="Rotate right">${K.icon('refresh', 15)} Right</button>
          <button class="btn btn-sm" data-tool="fx" aria-label="Flip horizontally">${K.icon('flip', 15)} Flip</button>
          <button class="btn btn-sm" data-tool="fy" aria-label="Flip vertically">${K.icon('flip', 15)} Flip ↕</button></div>
        <div class="lbl" style="margin-top:10px">Crop</div>
        <div class="seg" data-crop>${Object.keys(CROPS).map((c) => `<button class="${c === 'orig' ? 'on' : ''}" data-crop="${c}">${c === 'orig' ? 'Original' : c}</button>`).join('')}</div>
        <div data-croppos hidden>${slider(['cx', 'Left ↔ right', 0, 100])}${slider(['cy', 'Up ↕ down', 0, 100])}</div>
        <div class="lbl" style="margin-top:10px">Text</div>
        <textarea class="input" rows="2" data-text placeholder="Add a title (new line = new row)" style="min-height:60px"></textarea>
        <div class="row" style="margin-top:6px;gap:6px">
          <select class="input select" data-font style="width:auto;min-height:34px;padding:5px 30px 5px 10px;font-size:13px" aria-label="Font">
            <option value="impact">Impact</option><option value="bold">Bold</option><option value="serif">Serif</option><option value="hand">Handwritten</option><option value="mono">Mono</option></select>
          <input type="color" data-color value="#ffffff" aria-label="Text colour">
          <div class="seg" data-tpos><button data-tpos="top">Top</button><button data-tpos="middle">Middle</button><button class="on" data-tpos="bottom">Bottom</button></div>
        </div>
        <div class="seg" data-tstyle style="margin-top:6px"><button class="on" data-tstyle="outline">Outline</button><button data-tstyle="shadow">Shadow</button><button data-tstyle="box">Box</button><button data-tstyle="plain">Plain</button></div>
        ${slider(['tsize', 'Text size', 3, 25])}
        <div class="lbl" style="margin-top:10px">Export</div>
        <div class="seg" data-fmt><button class="on" data-fmt="image/png">PNG</button><button data-fmt="image/jpeg">JPG</button><button data-fmt="image/webp">WEBP</button></div>
        <div class="row" style="margin-top:10px;gap:6px">
          <button class="btn btn-sm" data-tool="reset">${K.icon('rotate', 15)} Reset</button>
          <button class="btn btn-sm" data-tool="download">${K.icon('download', 15)} Download</button>
          <button class="btn btn-sm" data-tool="chat">${K.icon('chat', 15)} Send to chat</button>
        </div>
        ${CAN_FILTER ? '' : '<p class="hint">Blur needs Chrome, Edge or Firefox.</p>'}
      </div></div>`);
    const canvas = body.querySelector('canvas');
    let fmt = 'image/png';
    let raf = 0;
    const redraw = () => {
      if (raf) return;
      raf = requestAnimationFrame(() => { raf = 0; paint(canvas, img, ed, 1100); });
    };
    const syncControls = () => {
      body.querySelectorAll('input[type=range][data-k]').forEach((r) => { r.value = ed[r.dataset.k]; r.nextElementSibling.textContent = ed[r.dataset.k]; });
      body.querySelectorAll('[data-look]').forEach((b) => b.classList.toggle('on', b.dataset.look === ed.look));
      body.querySelectorAll('button[data-crop]').forEach((b) => b.classList.toggle('on', b.dataset.crop === ed.crop));
      body.querySelector('[data-croppos]').hidden = ed.crop === 'orig';
      body.querySelectorAll('button[data-tpos]').forEach((b) => b.classList.toggle('on', b.dataset.tpos === ed.tpos));
      body.querySelectorAll('button[data-tstyle]').forEach((b) => b.classList.toggle('on', b.dataset.tstyle === ed.tstyle));
    };
    body.addEventListener('input', (e) => {
      const t = e.target;
      if (t.dataset.k) { ed[t.dataset.k] = Number(t.value); t.nextElementSibling.textContent = t.value; }
      if (t.matches('[data-text]')) ed.text = t.value;
      if (t.matches('[data-color]')) ed.tcolor = t.value;
      redraw();
    });
    body.addEventListener('change', (e) => { if (e.target.matches('[data-font]')) { ed.tfont = e.target.value; redraw(); } });
    body.addEventListener('click', async (e) => {
      const b = e.target.closest('button');
      if (!b) return;
      if (b.dataset.look) {
        ['bright', 'contrast', 'sat', 'warmth', 'hue', 'vignette'].forEach((k) => { ed[k] = 0; });
        Object.assign(ed, LOOKS[b.dataset.look], { look: b.dataset.look });
      }
      if (b.dataset.crop) ed.crop = b.dataset.crop;
      if (b.dataset.tpos) ed.tpos = b.dataset.tpos;
      if (b.dataset.tstyle) ed.tstyle = b.dataset.tstyle;
      if (b.dataset.fmt) { fmt = b.dataset.fmt; body.querySelectorAll('[data-fmt] button').forEach((x) => x.classList.toggle('on', x === b)); }
      const tool = b.dataset.tool;
      if (tool === 'rotl') ed.rot = (ed.rot + 270) % 360;
      if (tool === 'rotr') ed.rot = (ed.rot + 90) % 360;
      if (tool === 'fx') ed.fx = !ed.fx;
      if (tool === 'fy') ed.fy = !ed.fy;
      if (tool === 'reset') {
        Object.assign(ed, blankEdit());
        body.querySelector('[data-text]').value = '';
        body.querySelector('[data-color]').value = '#ffffff';
        body.querySelector('[data-font]').value = 'impact';
      }
      if (tool === 'download' || tool === 'chat') {
        const blob = await exportBlob();
        if (!blob) return;
        if (tool === 'download') U.download(blob, fileName(item, fmt));
        else { m.close(); sendToChat(blob, fileName(item, fmt)); }
        return;
      }
      syncControls();
      redraw();
    });
    const exportBlob = () => new Promise((res) => {
      const c = paint(document.createElement('canvas'), img, ed, 4096);
      c.toBlob((b) => { if (!b) U.toast('Could not export this image', 'error'); res(b); }, fmt, 0.92);
    });
    const m = U.modal({
      title: 'Edit image', body, wide: true,
      actions: [
        { label: 'Close' },
        {
          label: 'Save as new image', kind: 'primary',
          onClick: async (close, btn) => {
            btn.disabled = true;
            const c = paint(document.createElement('canvas'), img, ed, 4096);
            await addImage(c.toDataURL(fmt, 0.92), { kind: 'edited', prompt: item.prompt || '', provider: item.provider, model: item.model });
            U.toast('Saved to your gallery', 'ok', 1800);
          },
        },
      ],
    });
    paint(canvas, img, ed, 1100);
  }

  K.studio = {
    render, show, addImage, openEditor,
    setPrompt(text) { st.prompt = String(text || ''); st.ref = null; if (els.prompt && els.prompt.isConnected) drawPanel(); },
    items: () => st.items,
    loadItems,
  };
  document.addEventListener('kai:models', () => {
    const sec = document.getElementById('sec-studio');
    if (root && root.isConnected && sec && !sec.hidden && !st.busy) drawPanel();
  });
  document.addEventListener('kai:keys', () => { if (root && root.isConnected) drawPanel(); });
})(window.KAI);
