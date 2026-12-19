/* Karthik AI — the "+" menu: files, photos, videos, audio, camera, screenshot, voice typing.
   Files are read in the browser and only sent to the AI you are chatting with. */
'use strict';
(function (K) {
  const U = K.util;
  const S = K.store;
  const MAX_FILE = 60 * 1024 * 1024;
  const INLINE_MAX = 14 * 1024 * 1024;
  const A = { pending: [] };

  const ICON = { image: 'image', video: 'film', audio: 'music', pdf: 'file', text: 'code', other: 'paperclip' };
  A.iconFor = (kind) => ICON[kind] || 'paperclip';
  A.describe = (a) => {
    if (a.kind === 'image') return a.w ? `${a.w}×${a.h}` : U.fmtBytes(a.size);
    if (a.kind === 'video') return `${U.fmtTime(a.duration)} · ${a.frames ? a.frames.length : 0} frames${a.data ? ' · full clip for Gemini' : ''}`;
    if (a.kind === 'text') return `${(a.text || '').split('\n').length} lines${a.truncated ? ' (trimmed)' : ''}`;
    if (a.kind === 'audio') return `${U.fmtBytes(a.size)}${a.data ? ' · Gemini can listen' : ' · too big to send'}`;
    if (a.kind === 'pdf') return `PDF · ${U.fmtBytes(a.size)}`;
    return `${U.fmtBytes(a.size)} · can't be read`;
  };

  const seek = (v, t) => new Promise((res) => {
    const done = () => { v.removeEventListener('seeked', done); clearTimeout(timer); res(); };
    const timer = setTimeout(done, 4000);
    v.addEventListener('seeked', done);
    v.currentTime = t;
  });

  async function processImage(file, base) {
    const url = URL.createObjectURL(file);
    try {
      const img = await U.loadImage(url);
      const okMime = /^image\/(jpeg|png|gif|webp)$/.test(file.type);
      const big = Math.max(img.naturalWidth, img.naturalHeight) > 2000 || file.size > 3.5 * 1024 * 1024;
      let mime = file.type;
      let data;
      if (okMime && !big) data = U.splitDataURL(await U.readDataURL(file)).data;
      else {
        mime = 'image/jpeg';
        data = U.splitDataURL(U.toCanvas(img, 2000).toDataURL('image/jpeg', 0.88)).data;
      }
      return { ...base, mime, data, thumb: U.toCanvas(img, 160).toDataURL('image/jpeg', 0.72), w: img.naturalWidth, h: img.naturalHeight };
    } finally { URL.revokeObjectURL(url); }
  }

  /** Extract evenly spaced JPEG frames from a video file/blob. */
  A.frames = async (blob, n = 8, maxDim = 768) => {
    const url = URL.createObjectURL(blob);
    const v = document.createElement('video');
    v.muted = true;
    v.playsInline = true;
    v.preload = 'auto';
    v.src = url;
    try {
      await new Promise((res, rej) => {
        v.onloadedmetadata = res;
        v.onerror = () => rej(new Error('This video format could not be opened by the browser'));
      });
      let dur = v.duration;
      if (!isFinite(dur)) { await seek(v, 1e7); dur = isFinite(v.duration) ? v.duration : v.currentTime; }
      const frames = [];
      for (let i = 0; i < n && dur > 0; i++) {
        const t = Math.max(0, Math.min(dur - 0.05, (dur * (i + 0.5)) / n));
        await seek(v, t);
        frames.push({ t, data: U.splitDataURL(U.toCanvas(v, maxDim).toDataURL('image/jpeg', 0.8)).data });
      }
      let thumb = '';
      if (frames.length) {
        await seek(v, frames[0].t);
        thumb = U.toCanvas(v, 160).toDataURL('image/jpeg', 0.7);
      }
      return { duration: dur || 0, frames, thumb };
    } finally {
      URL.revokeObjectURL(url);
      v.removeAttribute('src');
      v.load();
    }
  };

  async function process(file) {
    const kind = U.fileKind(file);
    const base = { id: U.uid('a'), name: file.name || kind, mime: file.type || '', size: file.size, kind };
    if (file.size > MAX_FILE && kind !== 'video') throw new Error(`"${base.name}" is bigger than 60 MB`);
    if (kind === 'image') return processImage(file, base);
    if (kind === 'pdf') return { ...base, mime: 'application/pdf', data: U.splitDataURL(await U.readDataURL(file)).data };
    if (kind === 'text') {
      let text = await U.readText(file);
      if (text.length > 400000) { text = text.slice(0, 400000); base.truncated = true; }
      return { ...base, text };
    }
    if (kind === 'video') {
      const f = await A.frames(file, 8);
      const out = { ...base, mime: file.type || 'video/mp4', duration: f.duration, frames: f.frames, thumb: f.thumb };
      if (file.size <= INLINE_MAX) out.data = U.splitDataURL(await U.readDataURL(file)).data;
      return out;
    }
    if (kind === 'audio') {
      if (file.size <= INLINE_MAX) return { ...base, mime: file.type || 'audio/mpeg', data: U.splitDataURL(await U.readDataURL(file)).data };
      return base;
    }
    return base;
  }
  A.process = process;

  A.add = async (files) => {
    for (const f of Array.from(files || [])) {
      if (A.pending.length >= 12) { U.toast('Up to 12 attachments per message', 'warn'); break; }
      const ph = { id: U.uid('a'), name: f.name || 'file', kind: U.fileKind(f), busy: true, size: f.size };
      A.pending.push(ph);
      A.renderChips();
      try {
        const a = await process(f);
        Object.assign(ph, a, { busy: false, id: ph.id });
      } catch (e) {
        A.pending = A.pending.filter((x) => x !== ph);
        U.toast(e.message || 'Could not read that file', 'error');
      }
      A.renderChips();
    }
  };
  A.addObject = (att) => {
    A.pending.push(Object.assign({ id: U.uid('a') }, att));
    A.renderChips();
  };
  A.busy = () => A.pending.some((a) => a.busy);
  A.take = () => {
    const out = A.pending.filter((a) => !a.busy);
    A.pending = [];
    A.renderChips();
    return out;
  };

  A.renderChips = () => {
    const box = document.getElementById('attach-chips');
    if (!box) return;
    box.innerHTML = A.pending.map((a) => `<div class="chip ${a.busy ? 'busy' : ''}">` +
      (a.thumb ? `<img src="${a.thumb}" alt="">` : `<span class="ai">${K.icon(A.iconFor(a.kind), 18)}</span>`) +
      `<div><span class="nm">${U.esc(a.name)}</span><span class="sz">${a.busy ? 'Reading…' : U.esc(A.describe(a))}</span></div>` +
      `<button class="rm" data-rm="${a.id}" aria-label="Remove ${U.esc(a.name)}">${K.icon('x', 12)}</button></div>`).join('');
    document.dispatchEvent(new CustomEvent('kai:attachments'));
  };

  /* ---------- the + menu ---------- */
  A.menu = (anchor) => {
    const canScreen = !!(navigator.mediaDevices && navigator.mediaDevices.getDisplayMedia);
    const items = [
      ['files', 'paperclip', 'Upload files', 'PDF, code, text, docs — any file'],
      ['photos', 'image', 'Photos & images', 'JPG, PNG, WebP, GIF'],
      ['videos', 'film', 'Video', 'Frames for every AI, full clip for Gemini'],
      ['audio', 'music', 'Audio', 'Gemini can listen to audio'],
      ['camera', 'camera', 'Camera', 'Take a photo or record a clip'],
      canScreen ? ['screen', 'monitor', 'Screenshot', 'Capture a window or screen'] : null,
      'sep',
      ['prompts', 'book', 'Prompts & skills', 'Insert a saved prompt'],
      ['image-gen', 'sparkles', 'Create an image', 'Open Image Studio'],
      ['video-gen', 'zap', 'Create a video', 'Gemini video in Video Studio'],
    ].filter(Boolean);
    const html = items.map((it) => (it === 'sep' ? '<div class="menu-sep"></div>'
      : `<button class="menu-item" data-act="${it[0]}">${K.icon(it[1])}<span>${it[2]}<small>${it[3]}</small></span></button>`)).join('');
    const pop = U.popover(anchor, html, { placement: 'top' });
    pop.el.addEventListener('click', (e) => {
      const b = e.target.closest('[data-act]');
      if (!b) return;
      pop.close();
      const act = b.dataset.act;
      if (act === 'files') U.$('#file-any').click();
      else if (act === 'photos') U.$('#file-img').click();
      else if (act === 'videos') U.$('#file-vid').click();
      else if (act === 'audio') U.$('#file-aud').click();
      else if (act === 'camera') A.camera();
      else if (act === 'screen') A.screenshot();
      else if (act === 'prompts') K.prompts.picker(anchor);
      else if (act === 'image-gen') location.hash = '#studio';
      else if (act === 'video-gen') location.hash = '#video';
    });
  };

  /* ---------- camera ---------- */
  const pickRecMime = () => ['video/mp4;codecs=avc1,mp4a', 'video/mp4', 'video/webm;codecs=vp9,opus', 'video/webm;codecs=vp8,opus', 'video/webm']
    .find((m) => window.MediaRecorder && MediaRecorder.isTypeSupported(m)) || '';
  A.pickRecMime = pickRecMime;

  A.camera = async () => {
    if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia || !U.isSecure()) {
      U.$('#file-cam').click();
      return;
    }
    let facing = 'user';
    let stream = null;
    let rec = null;
    let chunks = [];
    let timer = null;
    const body = U.el(`<div>
      <video class="cam-video" autoplay playsinline muted></video>
      <div class="row" style="margin-top:12px;justify-content:center">
        <button class="btn" data-act="flip">${K.icon('refresh', 16)} Switch</button>
        <button class="btn btn-primary" data-act="photo">${K.icon('camera', 16)} Take photo</button>
        <button class="btn" data-act="rec">${K.icon('film', 16)} Record</button>
      </div>
      <p class="hint" data-status style="text-align:center;margin:10px 0 0">Your camera stays on this device. Photos are attached to your next message.</p>
    </div>`);
    const video = body.querySelector('video');
    const status = body.querySelector('[data-status]');
    const stopAll = () => {
      if (rec && rec.state !== 'inactive') rec.stop();
      clearInterval(timer);
      if (stream) stream.getTracks().forEach((t) => t.stop());
      stream = null;
    };
    const m = U.modal({ title: 'Camera', body, onClose: stopAll });
    const start = async () => {
      if (stream) stream.getTracks().forEach((t) => t.stop());
      try {
        stream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: facing, width: { ideal: 1920 }, height: { ideal: 1080 } }, audio: false });
        video.srcObject = stream;
      } catch (e) {
        status.textContent = 'Camera blocked or not found. Allow camera access in your browser, or use "Photos" to pick a file.';
      }
    };
    await start();
    body.addEventListener('click', async (e) => {
      const b = e.target.closest('[data-act]');
      if (!b || !stream) return;
      if (b.dataset.act === 'flip') { facing = facing === 'user' ? 'environment' : 'user'; start(); }
      if (b.dataset.act === 'photo') {
        const c = U.toCanvas(video, 2400);
        c.toBlob((blob) => {
          A.add([new File([blob], `photo-${Date.now()}.jpg`, { type: 'image/jpeg' })]);
          U.toast('Photo attached', 'ok', 1600);
          m.close();
        }, 'image/jpeg', 0.92);
      }
      if (b.dataset.act === 'rec') {
        if (rec && rec.state === 'recording') { rec.stop(); return; }
        const mime = pickRecMime();
        if (!mime) { U.toast('Recording is not supported in this browser', 'warn'); return; }
        let recStream = stream;
        try {
          const mic = await navigator.mediaDevices.getUserMedia({ audio: true });
          recStream = new MediaStream([...stream.getVideoTracks(), ...mic.getAudioTracks()]);
          stream.addTrack(mic.getAudioTracks()[0]);
        } catch (err) { /* record without sound */ }
        chunks = [];
        rec = new MediaRecorder(recStream, { mimeType: mime });
        rec.ondataavailable = (ev) => { if (ev.data.size) chunks.push(ev.data); };
        rec.onstop = () => {
          clearInterval(timer);
          const type = mime.split(';')[0];
          const blob = new Blob(chunks, { type });
          A.add([new File([blob], `camera-${Date.now()}.${type.includes('mp4') ? 'mp4' : 'webm'}`, { type })]);
          U.toast('Video attached', 'ok', 1600);
          m.close();
        };
        rec.start(500);
        const t0 = Date.now();
        b.innerHTML = `${K.icon('stop', 16)} Stop`;
        timer = setInterval(() => {
          const s = (Date.now() - t0) / 1000;
          status.innerHTML = `<span class="rec-badge"><i></i>REC ${U.fmtTime(s)}</span> · max 60s`;
          if (s >= 60) rec.stop();
        }, 250);
      }
    });
  };

  /* ---------- screenshot ---------- */
  A.screenshot = async () => {
    try {
      const stream = await navigator.mediaDevices.getDisplayMedia({ video: true, audio: false });
      const v = document.createElement('video');
      v.srcObject = stream;
      v.muted = true;
      await v.play();
      await U.sleep(300);
      const c = U.toCanvas(v, 2560);
      stream.getTracks().forEach((t) => t.stop());
      const blob = await new Promise((r) => c.toBlob(r, 'image/png'));
      A.add([new File([blob], `screenshot-${Date.now()}.png`, { type: 'image/png' })]);
    } catch (e) {
      if (e && e.name !== 'NotAllowedError') U.toast('Screen capture failed: ' + (e.message || e.name), 'error');
    }
  };

  /* ---------- voice typing ---------- */
  A.voice = { rec: null };
  A.toggleVoice = (btn, ta) => {
    const SR = window.SpeechRecognition || window.webkitSpeechRecognition;
    if (A.voice.rec) { A.voice.rec.stop(); return; }
    if (!SR) { U.toast('Voice typing needs Chrome, Edge or Safari', 'warn'); return; }
    const rec = new SR();
    rec.lang = S.settings.voiceLang || 'en-IN';
    rec.interimResults = true;
    rec.continuous = true;
    let base = ta.value;
    rec.onresult = (e) => {
      let interim = '';
      for (let i = e.resultIndex; i < e.results.length; i++) {
        const r = e.results[i];
        if (r.isFinal) base += (base && !/\s$/.test(base) ? ' ' : '') + r[0].transcript.trim();
        else interim += r[0].transcript;
      }
      ta.value = base + (interim ? (base ? ' ' : '') + interim : '');
      ta.dispatchEvent(new Event('input'));
    };
    rec.onerror = (e) => { if (e.error !== 'no-speech' && e.error !== 'aborted') U.toast('Voice: ' + e.error, 'warn'); };
    rec.onend = () => { btn.classList.remove('mic-on'); A.voice.rec = null; };
    try {
      rec.start();
      A.voice.rec = rec;
      btn.classList.add('mic-on');
    } catch (e) { U.toast('Could not start voice typing', 'error'); }
  };

  /* ---------- hidden inputs ---------- */
  A.init = () => {
    const mk = (id, accept, extra = '') => {
      const i = U.el(`<input type="file" id="${id}" ${accept ? `accept="${accept}"` : ''} ${extra} hidden>`);
      document.body.appendChild(i);
      i.addEventListener('change', () => { A.add(i.files); i.value = ''; });
    };
    mk('file-any', '', 'multiple');
    mk('file-img', 'image/*', 'multiple');
    mk('file-vid', 'video/*');
    mk('file-aud', 'audio/*');
    mk('file-cam', 'image/*', 'capture="environment"');
    document.addEventListener('click', (e) => {
      const rm = e.target.closest('[data-rm]');
      if (!rm) return;
      A.pending = A.pending.filter((a) => a.id !== rm.dataset.rm);
      A.renderChips();
    });
  };

  K.attach = A;
})(window.KAI);
