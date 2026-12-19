/* Karthik AI — usage tracking and self-set limits.
   Counts come from the token numbers each API returns with every answer.
   They cover usage made through Karthik AI on this device only. */
'use strict';
(function (K) {
  const U = K.util;
  const S = K.store;
  const PV = () => K.providers.PROVIDERS;
  const CHART_ORDER = ['anthropic', 'google', 'openai']; // validated stacking order (colour-blind safe adjacency)
  const SERIES = [...CHART_ORDER, 'other']; // every other provider folds into "Others" (neutral grey)
  const OTHERS = () => K.providers.ORDER.filter((p) => !CHART_ORDER.includes(p));
  const sname = (p) => (p === 'other' ? 'Others' : PV()[p].name);

  let data = S.get('usage', { days: {}, models: {} });
  let limits = S.get('limits', {});
  let prices = S.get('prices', {});
  const warned = new Set();
  const save = () => S.set('usage', data);

  const blank = () => ({ in: 0, out: 0, req: 0, img: 0, vid: 0 });
  const FIELDS = ['in', 'out', 'req', 'img', 'vid'];
  const add = (a, b) => { FIELDS.forEach((k) => { a[k] = (a[k] || 0) + (b[k] || 0); }); return a; };

  function record(provider, model, { input = 0, output = 0, images = 0, videos = 0, requests = 1 } = {}) {
    const day = U.dayKey();
    const month = U.monthKey();
    data.days[day] = data.days[day] || {};
    data.days[day][provider] = add(data.days[day][provider] || blank(), { in: input, out: output, req: requests, img: images, vid: videos });
    data.models[month] = data.models[month] || {};
    const mk = provider + '|' + model;
    data.models[month][mk] = add(data.models[month][mk] || blank(), { in: input, out: output, req: requests, img: images, vid: videos });
    // keep ~6 months of daily rows
    const keys = Object.keys(data.days).sort();
    while (keys.length > 190) delete data.days[keys.shift()];
    save();
    checkWarn(provider);
    document.dispatchEvent(new CustomEvent('kai:usage'));
  }

  function dayTotals(provider, day = U.dayKey()) {
    return Object.assign(blank(), (data.days[day] || {})[provider] || {});
  }
  function monthTotals(provider, month = U.monthKey()) {
    const t = blank();
    Object.entries(data.days).forEach(([d, v]) => { if (d.startsWith(month) && v[provider]) add(t, v[provider]); });
    return t;
  }
  const lim = (p) => Object.assign({ dayTokens: 0, monthTokens: 0, dayRequests: 0 }, limits[p] || {});

  function status(provider) {
    const L = lim(provider);
    const d = dayTotals(provider);
    const m = monthTotals(provider);
    return [
      { key: 'dayTokens', label: 'Tokens today', used: d.in + d.out, max: L.dayTokens },
      { key: 'monthTokens', label: 'Tokens this month', used: m.in + m.out, max: L.monthTokens },
      { key: 'dayRequests', label: 'Requests today', used: d.req, max: L.dayRequests },
    ];
  }
  function allow(provider) {
    return status(provider).every((s) => !s.max || s.used < s.max);
  }
  function blockReason(provider) {
    const hit = status(provider).find((s) => s.max && s.used >= s.max);
    if (!hit) return '';
    return `${PV()[provider].name} limit reached: ${hit.label.toLowerCase()} ${U.fmtNum(hit.used)} / ${U.fmtNum(hit.max)}. Raise it in Usage & Limits, or switch model.`;
  }
  function checkWarn(provider) {
    status(provider).forEach((s) => {
      if (!s.max) return;
      const pct = s.used / s.max;
      const id = `${U.dayKey()}|${provider}|${s.key}|${pct >= 1 ? 100 : 80}`;
      if (pct >= 0.8 && !warned.has(id)) {
        warned.add(id);
        U.toast(`${PV()[provider].name}: ${s.label.toLowerCase()} at ${Math.round(pct * 100)}% of your limit`, pct >= 1 ? 'error' : 'warn', 5000);
      }
    });
  }

  /* ---------- page ---------- */
  let root;
  let chartRO;
  function limitRows(p) {
    return status(p).map((s) => {
      const pct = s.max ? Math.min(100, (s.used / s.max) * 100) : 0;
      const cls = !s.max ? '' : pct >= 100 ? 'bad' : pct >= 80 ? 'warn' : 'ok';
      return `<div class="limit-row"><div class="lr-top"><span>${s.label}</span><span>${U.fmtNum(s.used)}${s.max ? ' / ' + U.fmtNum(s.max) : ' · no limit'}</span></div>
        <div class="progress ${cls}" role="progressbar" aria-label="${U.esc(s.label)}" aria-valuemin="0" aria-valuemax="100" aria-valuenow="${Math.round(pct)}"><i style="width:${pct}%"></i></div></div>`;
    }).join('');
  }
  const costOf = (k, v) => { const pr = prices[k] || {}; return ((pr.in || 0) * v.in + (pr.out || 0) * v.out) / 1e6; };
  function render() {
    root = root || document.getElementById('view-usage');
    if (!root) return;
    const P = PV();
    const month = U.monthKey();
    const cards = K.providers.ORDER.filter((p) => K.providers.MAIN.includes(p) || S.hasKey(p) || monthTotals(p).req).map((p) => {
      const m = monthTotals(p);
      const d = dayTotals(p);
      const L = lim(p);
      const rows = `<div data-rows="${p}">${limitRows(p)}</div>`;
      const connected = S.hasKey(p);
      return `<div class="card ucard">
        <div class="pcard-head"><span class="pdot ${p}"></span><h3>${P[p].name}</h3><span class="tag ${connected ? 'ok' : ''}">${connected ? 'Connected' : 'Not connected'}</span></div>
        <div class="big">${U.fmtNum(m.in + m.out)} <small>tokens this month</small></div>
        <div class="ustats"><div><b>${U.fmtNum(d.in + d.out)}</b>today</div><div><b>${U.fmtInt(m.req)}</b>requests</div><div><b>${U.fmtInt(m.img)}</b>images</div>${m.vid ? `<div><b>${U.fmtInt(m.vid)}</b>videos</div>` : ''}</div>
        ${rows}
        <div class="limit-inputs" data-p="${p}">
          <label>Daily tokens<input class="input" type="number" min="0" step="1000" inputmode="numeric" data-k="dayTokens" value="${L.dayTokens || ''}" placeholder="No limit"></label>
          <label>Monthly tokens<input class="input" type="number" min="0" step="10000" inputmode="numeric" data-k="monthTokens" value="${L.monthTokens || ''}" placeholder="No limit"></label>
          <label>Daily requests<input class="input" type="number" min="0" step="1" inputmode="numeric" data-k="dayRequests" value="${L.dayRequests || ''}" placeholder="No limit"></label>
        </div>
        <div class="row"><a class="btn btn-sm" href="${P[p].links.usage}" target="_blank" rel="noopener noreferrer">Official usage ${K.icon('ext', 14)}</a>
        <a class="btn btn-sm btn-ghost" href="${P[p].links.pricing}" target="_blank" rel="noopener noreferrer">Pricing ${K.icon('ext', 14)}</a></div>
        ${P[p].links.usageHint ? `<div class="hint">${U.esc(P[p].links.usageHint)}</div>` : ''}
      </div>`;
    }).join('');

    const mrows = Object.entries(data.models[month] || {}).sort((a, b) => (b[1].in + b[1].out) - (a[1].in + a[1].out));
    let total = 0;
    const trs = mrows.map(([k, v]) => {
      const [p, model] = k.split('|');
      const pr = prices[k] || {};
      const cost = costOf(k, v);
      total += cost;
      return `<tr><td><span class="pdot ${p}"></span> ${U.esc(P[p] ? P[p].name : p)}</td><td style="font-family:var(--mono);font-size:12.5px">${U.esc(model)}</td>
        <td class="num">${U.fmtInt(v.req)}</td><td class="num">${U.fmtInt(v.in)}</td><td class="num">${U.fmtInt(v.out)}</td><td class="num">${U.fmtInt(v.img || 0)}${v.vid ? ` · ${U.fmtInt(v.vid)} video${v.vid > 1 ? 's' : ''}` : ''}</td>
        <td class="num"><input class="input" type="number" min="0" step="0.01" data-price="${U.esc(k)}" data-side="in" value="${pr.in ?? ''}" placeholder="—" aria-label="Input price per million tokens"></td>
        <td class="num"><input class="input" type="number" min="0" step="0.01" data-price="${U.esc(k)}" data-side="out" value="${pr.out ?? ''}" placeholder="—" aria-label="Output price per million tokens"></td>
        <td class="num" data-cost="${U.esc(k)}">${pr.in || pr.out ? U.fmtUSD(cost) : '—'}</td></tr>`;
    }).join('');

    root.innerHTML = `<div class="page"><div class="page-inner">
      <div class="page-head"><div><h1>Usage & limits</h1>
        <p>Tokens counted by Karthik AI on this device, from the numbers each API sends back. Set your own daily or monthly caps — when a cap is hit, that AI is paused until you raise it or the day/month resets.</p></div>
        <button class="btn btn-danger btn-sm" id="usage-reset">${K.icon('trash', 15)} Reset counts</button></div>
      <div class="notice info" style="margin-bottom:16px">${K.icon('info')}<div><b>Subscription limits are not visible here.</b> Claude Pro, ChatGPT Plus and Gemini app plans have their own limits inside their own apps. Karthik AI uses API keys, so these numbers are your API usage. The exact bill is on each provider's dashboard.</div></div>
      <div class="usage-cards">${cards}</div>
      <div class="card chart-card">
        <div class="row" style="justify-content:space-between;margin-bottom:8px"><div><h3>Tokens per day</h3><div class="card-sub" style="margin:0">Last 14 days, input + output</div></div>
          <div class="legend">${SERIES.map((p) => `<span><i class="pdot ${p}"></i>${sname(p)}</span>`).join('')}</div></div>
        <svg class="chart" id="usage-chart" role="img" aria-label="Tokens per day for the last 14 days, by AI provider"></svg>
        <details style="margin-top:8px"><summary class="hint" style="cursor:pointer">Show as table</summary><div class="tbl-wrap" style="margin-top:8px" id="usage-day-table"></div></details>
      </div>
      <h2 class="section-title">Models this month</h2>
      ${mrows.length ? `<div class="tbl-wrap"><table class="tbl"><thead><tr><th>AI</th><th>Model</th><th class="num">Requests</th><th class="num">Input tokens</th><th class="num">Output tokens</th><th class="num">Images / videos</th><th class="num">$ / 1M in</th><th class="num">$ / 1M out</th><th class="num">Est. cost</th></tr></thead>
        <tbody>${trs}</tbody></table></div>
        <p class="hint">Est. cost appears when you type the per-million-token prices from the provider's pricing page. Karthik AI does not guess prices. Image models are often priced per image, so their cost may not show here. Estimated total: <b id="usage-total">${U.fmtUSD(total)}</b></p>`
        : '<div class="g-empty">No usage yet this month. Start a chat and the numbers appear here.</div>'}
    </div></div>`;

    root.querySelectorAll('.limit-inputs input').forEach((inp) => inp.addEventListener('change', () => {
      const p = inp.closest('.limit-inputs').dataset.p;
      limits[p] = lim(p);
      limits[p][inp.dataset.k] = Math.max(0, parseInt(inp.value, 10) || 0);
      S.set('limits', limits);
      const box = root.querySelector(`[data-rows="${p}"]`);
      if (box) box.innerHTML = limitRows(p);
      U.toast('Limit saved', 'ok', 1800);
    }));
    root.querySelectorAll('[data-price]').forEach((inp) => inp.addEventListener('change', () => {
      const k = inp.dataset.price;
      prices[k] = prices[k] || {};
      const v = parseFloat(inp.value);
      prices[k][inp.dataset.side] = Number.isFinite(v) && v >= 0 ? v : undefined;
      S.set('prices', prices);
      const rowsNow = data.models[U.monthKey()] || {};
      const cell = [...root.querySelectorAll('[data-cost]')].find((c) => c.dataset.cost === k);
      const pr = prices[k] || {};
      if (cell && rowsNow[k]) cell.textContent = pr.in || pr.out ? U.fmtUSD(costOf(k, rowsNow[k])) : '—';
      const tot = root.querySelector('#usage-total');
      if (tot) tot.textContent = U.fmtUSD(Object.entries(rowsNow).reduce((a, [kk, vv]) => a + costOf(kk, vv), 0));
    }));
    root.querySelector('#usage-reset').addEventListener('click', async () => {
      if (!(await U.confirm('Reset all usage counts on this device? Limits and prices stay.', { ok: 'Reset', danger: true }))) return;
      data = { days: {}, models: {} };
      save();
      render();
    });
    const svg = root.querySelector('#usage-chart');
    if (chartRO) chartRO.disconnect();
    chartRO = new ResizeObserver(() => drawChart(svg));
    chartRO.observe(svg);
    drawChart(svg);
  }

  function lastDays(n) {
    const out = [];
    const d = new Date();
    d.setHours(12, 0, 0, 0);
    for (let i = n - 1; i >= 0; i--) {
      const x = new Date(d);
      x.setDate(d.getDate() - i);
      out.push(x);
    }
    return out;
  }
  function niceMax(v) {
    if (v <= 0) return 1000;
    const p = Math.pow(10, Math.floor(Math.log10(v)));
    const n = v / p;
    return (n <= 1 ? 1 : n <= 2 ? 2 : n <= 2.5 ? 2.5 : n <= 5 ? 5 : 10) * p;
  }

  function drawChart(svg) {
    if (!svg || !svg.isConnected) return;
    const P = PV();
    const W = Math.max(280, svg.clientWidth || 600);
    const H = 240;
    svg.setAttribute('viewBox', `0 0 ${W} ${H}`);
    const pad = { l: 46, r: 8, t: 12, b: 28 };
    const days = lastDays(14);
    const rows = days.map((d) => {
      const k = U.dayKey(d);
      const v = data.days[k] || {};
      const tok = (p) => (v[p] ? v[p].in + v[p].out : 0);
      const vals = SERIES.map((p) => (p === 'other' ? OTHERS().reduce((a, q) => a + tok(q), 0) : tok(p)));
      return { d, k, vals, total: vals.reduce((a, b) => a + b, 0) };
    });
    const max = niceMax(Math.max(...rows.map((r) => r.total)));
    const plotH = H - pad.t - pad.b;
    const step = (W - pad.l - pad.r) / rows.length;
    const bw = Math.max(6, Math.min(34, step * 0.58));
    const y = (v) => pad.t + plotH - (v / max) * plotH;
    const css = getComputedStyle(document.documentElement);
    const col = {};
    SERIES.forEach((p) => { col[p] = css.getPropertyValue('--' + p).trim(); });
    const grid = css.getPropertyValue('--line').trim();
    const surface = css.getPropertyValue('--panel').trim();
    let s = '';
    for (let i = 0; i <= 4; i++) {
      const v = (max / 4) * i;
      const yy = Math.round(y(v)) + 0.5;
      s += `<line x1="${pad.l}" x2="${W - pad.r}" y1="${yy}" y2="${yy}" stroke="${grid}" stroke-width="1"/>`;
      s += `<text x="${pad.l - 8}" y="${yy + 4}" text-anchor="end">${U.fmtNum(v)}</text>`;
    }
    rows.forEach((r, i) => {
      const x = pad.l + i * step + (step - bw) / 2;
      let base = y(0);
      const segs = [];
      r.vals.forEach((v, j) => { if (v > 0) segs.push({ v, p: SERIES[j] }); });
      segs.forEach((sg, j) => {
        const h = (sg.v / max) * plotH;
        const top = base - h;
        const gap = j > 0 ? 2 : 0;
        const hh = Math.max(1, h - gap);
        const yTop = top;
        const last = j === segs.length - 1;
        if (last) {
          const rad = Math.min(4, hh, bw / 2);
          s += `<path d="M${x},${yTop + hh} V${yTop + rad} Q${x},${yTop} ${x + rad},${yTop} H${x + bw - rad} Q${x + bw},${yTop} ${x + bw},${yTop + rad} V${yTop + hh} Z" fill="${col[sg.p]}"/>`;
        } else {
          s += `<rect x="${x}" y="${yTop}" width="${bw}" height="${hh}" fill="${col[sg.p]}"/>`;
        }
        base = top;
      });
      const showLabel = (rows.length - 1 - i) % 2 === 0;
      if (showLabel) {
        const lbl = i === rows.length - 1 ? 'Today' : r.d.toLocaleDateString([], { day: 'numeric', month: 'short' });
        s += `<text x="${x + bw / 2}" y="${H - 8}" text-anchor="middle">${U.esc(lbl)}</text>`;
      }
      s += `<rect class="hit" data-i="${i}" x="${pad.l + i * step}" y="${pad.t}" width="${step}" height="${plotH}" fill="transparent"/>`;
    });
    s += `<line x1="${pad.l}" x2="${W - pad.r}" y1="${y(0) + 0.5}" y2="${y(0) + 0.5}" stroke="${css.getPropertyValue('--line-2').trim()}" stroke-width="1"/>`;
    svg.innerHTML = s;
    svg.style.setProperty('--surface', surface);

    let tip = document.querySelector('.chart-tip');
    const hide = () => { if (tip) tip.remove(); tip = null; };
    svg.querySelectorAll('.hit').forEach((h) => {
      const show = (e) => {
        const r = rows[+h.dataset.i];
        if (!tip) { tip = document.createElement('div'); tip.className = 'chart-tip'; document.body.appendChild(tip); }
        tip.innerHTML = `<b>${U.esc(r.d.toLocaleDateString([], { weekday: 'short', day: 'numeric', month: 'short' }))}</b>` +
          SERIES.slice().reverse().map((p) => `<div><i class="pdot ${p}"></i>${sname(p)}: ${U.fmtInt(r.vals[SERIES.indexOf(p)])}</div>`).join('') +
          `<div>Total: <b>${U.fmtInt(r.total)}</b></div>`;
        const px = (e.clientX || h.getBoundingClientRect().left) + 14;
        const py = (e.clientY || h.getBoundingClientRect().top) - 10;
        tip.style.left = Math.min(px, window.innerWidth - tip.offsetWidth - 8) + 'px';
        tip.style.top = Math.max(8, py - tip.offsetHeight) + 'px';
      };
      h.addEventListener('pointermove', show);
      h.addEventListener('pointerleave', hide);
    });

    const tbl = document.getElementById('usage-day-table');
    if (tbl) {
      tbl.innerHTML = `<table class="tbl"><thead><tr><th>Day</th>${SERIES.map((p) => `<th class="num">${sname(p)}</th>`).join('')}<th class="num">Total</th></tr></thead><tbody>` +
        rows.slice().reverse().map((r) => `<tr><td>${U.esc(r.k)}</td>${r.vals.map((v) => `<td class="num">${U.fmtInt(v)}</td>`).join('')}<td class="num">${U.fmtInt(r.total)}</td></tr>`).join('') +
        '</tbody></table>';
    }
  }

  document.addEventListener('kai:usage', () => { if (root && !root.hidden) render(); });

  K.usage = { record, allow, blockReason, dayTotals, monthTotals, status, render };
})(window.KAI);
