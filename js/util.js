/* Karthik AI — shared helpers (DOM, formatting, files, dialogs). */
'use strict';
window.KAI = window.KAI || {};
(function (K) {
  const U = {};

  U.$ = (s, r = document) => r.querySelector(s);
  U.$$ = (s, r = document) => Array.from(r.querySelectorAll(s));
  const ESC = { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' };
  U.esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ESC[c]);
  U.uid = (p = '') => p + Date.now().toString(36) + Math.random().toString(36).slice(2, 8);
  U.sleep = (ms) => new Promise((r) => setTimeout(r, ms));
  U.clamp = (v, a, b) => Math.min(b, Math.max(a, v));
  U.el = (html) => {
    const t = document.createElement('template');
    t.innerHTML = String(html).trim();
    return t.content.firstElementChild;
  };

  /* ---------- formatting ---------- */
  U.pad = (n) => String(n).padStart(2, '0');
  U.dayKey = (d = new Date()) => `${d.getFullYear()}-${U.pad(d.getMonth() + 1)}-${U.pad(d.getDate())}`;
  U.monthKey = (d = new Date()) => `${d.getFullYear()}-${U.pad(d.getMonth() + 1)}`;
  U.fmtNum = (n) => {
    n = Number(n) || 0;
    const a = Math.abs(n);
    const trim = (x) => x.toFixed(1).replace(/\.0$/, '');
    if (a >= 1e9) return trim(n / 1e9) + 'B';
    if (a >= 1e6) return trim(n / 1e6) + 'M';
    if (a >= 1e4) return Math.round(n / 1e3) + 'K';
    if (a >= 1e3) return trim(n / 1e3) + 'K';
    return String(Math.round(n));
  };
  U.fmtInt = (n) => (Number(n) || 0).toLocaleString();
  U.fmtBytes = (b) => {
    b = Number(b) || 0;
    if (b < 1024) return b + ' B';
    if (b < 1048576) return Math.round(b / 1024) + ' KB';
    if (b < 1073741824) return (b / 1048576).toFixed(1) + ' MB';
    return (b / 1073741824).toFixed(2) + ' GB';
  };
  U.fmtTime = (s) => {
    s = Math.max(0, Number(s) || 0);
    const m = Math.floor(s / 60);
    const sec = s - m * 60;
    return `${m}:${sec < 10 ? '0' : ''}${sec.toFixed(1)}`;
  };
  U.fmtClock = (ts) => new Date(ts).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
  U.fmtUSD = (v) => '$' + (v > 0 && v < 0.01 ? v.toFixed(4) : v.toFixed(2));

  /* ---------- toasts ---------- */
  U.toast = (msg, type = 'info', ms = 3800) => {
    const box = document.getElementById('toasts');
    if (!box) return;
    const t = document.createElement('div');
    t.className = `toast toast-${type}`;
    t.setAttribute('role', type === 'error' ? 'alert' : 'status');
    t.textContent = msg;
    box.appendChild(t);
    // Keep at most 3 toasts on screen: the oldest goes first.
    const live = [...box.children].filter((x) => !x.classList.contains('gone'));
    live.slice(0, Math.max(0, live.length - 3)).forEach((old) => {
      old.classList.add('gone');
      old.classList.remove('show');
      setTimeout(() => old.remove(), 300);
    });
    requestAnimationFrame(() => t.classList.add('show'));
    setTimeout(() => {
      t.classList.remove('show');
      setTimeout(() => t.remove(), 300);
    }, ms);
  };

  /* ---------- files ---------- */
  U.readDataURL = (blob) => new Promise((res, rej) => {
    const r = new FileReader();
    r.onload = () => res(r.result);
    r.onerror = () => rej(r.error || new Error('Could not read file'));
    r.readAsDataURL(blob);
  });
  U.readText = (blob) => new Promise((res, rej) => {
    const r = new FileReader();
    r.onload = () => res(r.result);
    r.onerror = () => rej(r.error || new Error('Could not read file'));
    r.readAsText(blob);
  });
  U.splitDataURL = (url) => {
    const i = url.indexOf(',');
    const head = url.slice(5, i);
    return { mime: head.split(';')[0] || 'application/octet-stream', data: url.slice(i + 1) };
  };
  U.dataURL = (mime, b64) => `data:${mime};base64,${b64}`;
  U.b64ToBlob = (b64, mime) => {
    const bin = atob(b64);
    const arr = new Uint8Array(bin.length);
    for (let i = 0; i < bin.length; i++) arr[i] = bin.charCodeAt(i);
    return new Blob([arr], { type: mime });
  };
  U.b64Size = (b64) => Math.floor((b64 || '').length * 3 / 4);
  U.download = (blobOrUrl, name) => {
    const isBlob = blobOrUrl instanceof Blob;
    const url = isBlob ? URL.createObjectURL(blobOrUrl) : blobOrUrl;
    const a = document.createElement('a');
    a.href = url;
    a.download = name;
    document.body.appendChild(a);
    a.click();
    a.remove();
    if (isBlob) setTimeout(() => URL.revokeObjectURL(url), 5000);
  };
  U.copy = async (text) => {
    try {
      await navigator.clipboard.writeText(text);
      return true;
    } catch (e) {
      const ta = document.createElement('textarea');
      ta.value = text;
      ta.style.cssText = 'position:fixed;opacity:0;top:0;left:0';
      document.body.appendChild(ta);
      ta.select();
      let ok = false;
      try { ok = document.execCommand('copy'); } catch (_) { ok = false; }
      ta.remove();
      return ok;
    }
  };
  U.loadImage = (src) => new Promise((res, rej) => {
    const i = new Image();
    i.onload = () => res(i);
    i.onerror = () => rej(new Error('This image format could not be opened by the browser'));
    i.src = src;
  });
  /** Draw an image/video/canvas into a new canvas, scaled to fit maxDim. */
  U.toCanvas = (src, maxDim = 1600) => {
    const w0 = src.naturalWidth || src.videoWidth || src.width;
    const h0 = src.naturalHeight || src.videoHeight || src.height;
    const s = Math.min(1, maxDim / Math.max(w0, h0));
    const c = document.createElement('canvas');
    c.width = Math.max(1, Math.round(w0 * s));
    c.height = Math.max(1, Math.round(h0 * s));
    const ctx = c.getContext('2d');
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(0, 0, c.width, c.height);
    ctx.drawImage(src, 0, 0, c.width, c.height);
    return c;
  };

  const TEXT_EXT = /\.(txt|md|markdown|csv|tsv|json|jsonl|xml|ya?ml|toml|ini|cfg|conf|log|env|html?|css|scss|sass|less|js|mjs|cjs|jsx|ts|tsx|vue|svelte|py|rb|php|java|kt|kts|swift|go|rs|c|h|cpp|hpp|cc|cs|m|mm|sh|bash|zsh|ps1|bat|sql|r|lua|pl|dart|scala|gradle|tex|srt|vtt|svg|ipynb)$/i;
  U.fileKind = (file) => {
    const t = (file.type || '').toLowerCase();
    const n = file.name || '';
    if (t === 'application/pdf' || /\.pdf$/i.test(n)) return 'pdf';
    if (t === 'image/svg+xml' || /\.svg$/i.test(n)) return 'text';
    if (t.startsWith('image/') || /\.(png|jpe?g|gif|webp|bmp|heic|heif|avif)$/i.test(n)) return 'image';
    if (t.startsWith('video/') || /\.(mp4|mov|webm|mkv|m4v|avi|3gp)$/i.test(n)) return 'video';
    if (t.startsWith('audio/') || /\.(mp3|wav|m4a|aac|ogg|flac|opus|weba)$/i.test(n)) return 'audio';
    if (t.startsWith('text/') || /json|xml|javascript|typescript|x-sh|x-python|yaml|toml|csv|sql/.test(t) ||
      TEXT_EXT.test(n) || /^(dockerfile|makefile|readme|license|procfile)$/i.test(n)) return 'text';
    return 'other';
  };

  /* ---------- dialogs ---------- */
  U.modal = ({ title = '', body = '', actions = [], wide = false, onClose } = {}) => {
    const wrap = document.createElement('div');
    wrap.className = 'modal-wrap';
    wrap.innerHTML = `<div class="modal ${wide ? 'wide' : ''}" role="dialog" aria-modal="true" aria-label="${U.esc(title)}">
      <div class="modal-head"><h3>${U.esc(title)}</h3><button class="icon-btn" data-close aria-label="Close">${K.icon('x')}</button></div>
      <div class="modal-body"></div><div class="modal-foot"></div></div>`;
    const bodyEl = wrap.querySelector('.modal-body');
    if (typeof body === 'string') bodyEl.innerHTML = body;
    else if (body) bodyEl.appendChild(body);
    const foot = wrap.querySelector('.modal-foot');
    let closed = false;
    const prevFocus = document.activeElement;
    const close = () => {
      if (closed) return;
      closed = true;
      wrap.classList.remove('show');
      document.removeEventListener('keydown', onKey);
      setTimeout(() => wrap.remove(), 170);
      if (onClose) onClose();
      if (prevFocus && prevFocus.focus) prevFocus.focus();
    };
    if (!actions.length) foot.remove();
    actions.forEach((a) => {
      const b = document.createElement('button');
      b.className = `btn ${a.kind ? 'btn-' + a.kind : ''}`;
      b.textContent = a.label;
      if (a.id) b.id = a.id;
      b.addEventListener('click', async () => {
        const r = a.onClick ? await a.onClick(close, b) : undefined;
        if (r !== false) close();
      });
      foot.appendChild(b);
    });
    const onKey = (e) => { if (e.key === 'Escape') close(); };
    document.addEventListener('keydown', onKey);
    wrap.addEventListener('pointerdown', (e) => { if (e.target === wrap) close(); });
    wrap.querySelector('[data-close]').addEventListener('click', close);
    document.body.appendChild(wrap);
    requestAnimationFrame(() => {
      wrap.classList.add('show');
      const f = wrap.querySelector('[autofocus], .modal-body input, .modal-body textarea');
      if (f) f.focus();
    });
    return { el: wrap, body: bodyEl, close };
  };

  U.confirm = (msg, { ok = 'Confirm', danger = false, title = 'Please confirm' } = {}) => new Promise((res) => {
    let answered = false;
    U.modal({
      title,
      body: `<p>${U.esc(msg)}</p>`,
      actions: [
        { label: 'Cancel', onClick: () => { answered = true; res(false); } },
        { label: ok, kind: danger ? 'danger' : 'primary', onClick: () => { answered = true; res(true); } },
      ],
      onClose: () => { if (!answered) res(false); },
    });
  });

  /** Simple text input dialog. Resolves to the string, or null when cancelled. */
  U.ask = (title, { value = '', placeholder = '', multiline = false, ok = 'Save' } = {}) => new Promise((res) => {
    let answered = false;
    const field = multiline
      ? `<textarea class="input" id="ask-in" rows="6" placeholder="${U.esc(placeholder)}">${U.esc(value)}</textarea>`
      : `<input class="input" id="ask-in" value="${U.esc(value)}" placeholder="${U.esc(placeholder)}">`;
    const m = U.modal({
      title,
      body: field,
      actions: [
        { label: 'Cancel', onClick: () => { answered = true; res(null); } },
        { label: ok, kind: 'primary', onClick: () => { answered = true; res(m.body.querySelector('#ask-in').value); } },
      ],
      onClose: () => { if (!answered) res(null); },
    });
    if (!multiline) {
      m.body.querySelector('#ask-in').addEventListener('keydown', (e) => {
        if (e.key === 'Enter') { e.preventDefault(); m.el.querySelector('.btn-primary').click(); }
      });
    }
  });

  /* ---------- popovers ---------- */
  U.popover = (anchor, content, { align = 'start', placement = 'bottom', className = '' } = {}) => {
    U.closePopover();
    const pop = document.createElement('div');
    pop.className = 'popover ' + className;
    if (typeof content === 'string') pop.innerHTML = content;
    else pop.appendChild(content);
    document.body.appendChild(pop);
    const place = () => {
      const r = anchor.getBoundingClientRect();
      const pw = pop.offsetWidth;
      const ph = pop.offsetHeight;
      let left = align === 'end' ? r.right - pw : r.left;
      left = U.clamp(left, 8, window.innerWidth - pw - 8);
      let top = placement === 'top' ? r.top - ph - 8 : r.bottom + 8;
      if (placement === 'top' && top < 8) top = r.bottom + 8;
      if (placement !== 'top' && top + ph > window.innerHeight - 8) top = r.top - ph - 8;
      top = U.clamp(top, 8, Math.max(8, window.innerHeight - ph - 8));
      pop.style.left = left + 'px';
      pop.style.top = top + 'px';
    };
    place();
    const onDoc = (e) => { if (!pop.contains(e.target) && !anchor.contains(e.target)) close(); };
    const onKey = (e) => { if (e.key === 'Escape') { close(); anchor.focus(); } };
    const close = () => {
      if (!pop.isConnected) return;
      pop.remove();
      document.removeEventListener('pointerdown', onDoc, true);
      document.removeEventListener('keydown', onKey);
      window.removeEventListener('resize', close);
      if (U._pop && U._pop.el === pop) U._pop = null;
      anchor.classList.remove('open');
    };
    setTimeout(() => {
      document.addEventListener('pointerdown', onDoc, true);
      document.addEventListener('keydown', onKey);
      window.addEventListener('resize', close);
    });
    anchor.classList.add('open');
    U._pop = { el: pop, close, place };
    return U._pop;
  };
  U.closePopover = () => { if (U._pop) U._pop.close(); };

  U.debounce = (fn, ms = 250) => {
    let t;
    return (...a) => { clearTimeout(t); t = setTimeout(() => fn(...a), ms); };
  };

  U.isSecure = () => window.isSecureContext || location.protocol === 'file:';

  K.util = U;
})(window.KAI);
