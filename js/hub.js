/* Karthik AI — Agents & Apps: free/open-source CLI coding agents, official subscription tools,
   and launchers for apps that have no public API (Google Flow, Gemini app, ChatGPT, Claude…).
   A web page cannot start programs on your computer, so commands are shown ready to copy. */
'use strict';
(function (K) {
  const U = K.util;
  const S = K.store;

  // Commands below were checked against each project's own docs (December 2026).
  const AGENTS = [
    {
      id: 'dsh', name: 'DeepSeek Harness', by: 'DeepSeek', tag: 'Opens in your browser', needs: 'Node.js',
      desc: 'DeepSeek’s agent harness with a local web interface (developer preview). Start it, then open the UI right here.',
      steps: [['Run (no install needed)', 'npx @deepseek-ai/dsh web'], ['Or install once, then start', 'npm install -g @deepseek-ai/dsh'], ['Start', 'dsh web']],
      links: [['GitHub', 'https://github.com/deepseek-ai/deepseek-harness']], ui: true,
    },
    {
      id: 'opencode', name: 'OpenCode', by: 'opencode.ai', tag: 'Free & open source', needs: 'macOS / Linux / WSL, or Node.js',
      desc: 'Terminal coding agent that works with many model providers, including free and local models.',
      steps: [['Install (macOS / Linux / WSL)', 'curl -fsSL https://opencode.ai/install | bash'], ['Or with npm (any OS)', 'npm install -g opencode-ai'], ['Start in your project folder', 'opencode']],
      links: [['Website', 'https://opencode.ai/'], ['Docs', 'https://opencode.ai/docs']],
    },
    {
      id: 'pi', name: 'Pi', by: 'Mario Zechner', tag: 'Free & open source', needs: 'Node.js',
      desc: 'A small, hackable terminal coding agent. If npm says the package has moved, follow its notice.',
      steps: [['Install', 'npm install -g @mariozechner/pi-coding-agent'], ['Start', 'pi']],
      links: [['npm', 'https://www.npmjs.com/package/@mariozechner/pi-coding-agent']],
    },
    {
      id: 'aider', name: 'Aider', by: 'aider.chat', tag: 'Free & open source', needs: 'Python',
      desc: 'AI pair programming in your terminal. Edits files in your git repo and commits the changes.',
      steps: [['Install', 'python -m pip install aider-install && aider-install'], ['Start in your repo', 'aider']],
      links: [['Website', 'https://aider.chat/'], ['Install guide', 'https://aider.chat/docs/install.html']],
    },
    {
      id: 'qwen', name: 'Qwen Code', by: 'Qwen (Alibaba)', tag: 'Free & open source', needs: 'Node.js',
      desc: 'Terminal coding agent tuned for Qwen coder models.',
      steps: [['Install', 'npm install -g @qwen-code/qwen-code@latest'], ['Start', 'qwen']],
      links: [['GitHub', 'https://github.com/QwenLM/qwen-code']],
    },
    {
      id: 'kilo', name: 'Kilo Code', by: 'Kilo', tag: 'Free & open source', needs: 'Node.js',
      desc: 'Kilo Code’s agent in your terminal.',
      steps: [['Install', 'npm install -g @kilocode/cli'], ['Start', 'kilo']],
      links: [['CLI docs', 'https://kilo.ai/docs/cli']],
    },
    {
      id: 'goose', name: 'Goose', by: 'AAIF', tag: 'Free & open source', needs: 'macOS / Linux / WSL',
      desc: 'Extensible on-machine AI agent. The project moved to the aaif-goose organisation.',
      steps: [['Install', 'curl -fsSL https://github.com/aaif-goose/goose/releases/download/stable/download_cli.sh | bash'], ['Start a session', 'goose session']],
      links: [['Install guide', 'https://goose-docs.ai/docs/getting-started/installation']],
    },
    {
      id: 'codex', name: 'Codex CLI', by: 'OpenAI', tag: 'Works with ChatGPT Plus / Pro', needs: 'Node.js',
      desc: 'OpenAI’s open-source coding agent. Sign in with your ChatGPT account to use your plan, or use an API key.',
      steps: [['Install', 'npm install -g @openai/codex'], ['Start', 'codex']],
      links: [['GitHub', 'https://github.com/openai/codex']],
    },
  ];
  const OFFICIAL = [
    {
      id: 'claude-code', name: 'Claude Code', by: 'Anthropic', tag: 'Works with Claude Pro / Max', needs: '',
      desc: 'Anthropic’s coding agent. Log in with your Claude Pro or Max plan — this is the official way to use your Claude subscription outside claude.ai.',
      steps: [['macOS / Linux / WSL', 'curl -fsSL https://claude.ai/install.sh | bash'], ['Windows (PowerShell)', 'irm https://claude.ai/install.ps1 | iex'], ['Or with Homebrew', 'brew install --cask claude-code'], ['Start', 'claude']],
      links: [['Docs', 'https://code.claude.com/docs']],
    },
    {
      id: 'gemini-cli', name: 'Gemini CLI', by: 'Google', tag: 'Sign in with Google', needs: 'Node.js',
      desc: 'Google’s open-source terminal agent for Gemini. Sign in with your Google account or use a Gemini API key.',
      steps: [['Install', 'npm install -g @google/gemini-cli'], ['Or run without installing', 'npx @google/gemini-cli'], ['Start', 'gemini']],
      links: [['GitHub', 'https://github.com/google-gemini/gemini-cli']],
    },
  ];
  const APPS = [
    { id: 'flow', name: 'Google Flow', url: 'https://flow.google.com/', icon: 'film', desc: 'Google’s AI filmmaking app. For Google AI Pro / Ultra plans. No public API, so it opens in a new tab.', flow: true },
    { id: 'gemini', name: 'Gemini app', url: 'https://gemini.google.com/', icon: 'sparkles', desc: 'Uses your Google AI plan.' },
    { id: 'chatgpt', name: 'ChatGPT', url: 'https://chatgpt.com/', icon: 'chat', desc: 'Your ChatGPT Plus / Pro plan works here.' },
    { id: 'claude', name: 'Claude', url: 'https://claude.ai/', icon: 'chat', desc: 'Your Claude Pro / Max plan works here.' },
    { id: 'aistudio', name: 'Google AI Studio', url: 'https://aistudio.google.com/', icon: 'key', desc: 'Gemini API keys, model playground and usage.' },
    { id: 'notebooklm', name: 'NotebookLM', url: 'https://notebooklm.google.com/', icon: 'book', desc: 'Research notebooks and audio overviews from your sources.' },
  ];

  let root = null;
  const links = () => S.get('links', []);
  const port = () => Number(S.settings.dshPort) || 3080;

  const cmdHTML = ([label, cmd]) => `<div class="cmd-label">${U.esc(label)}</div>
    <div class="cmd"><code>${U.esc(cmd)}</code><button class="mini" data-copy="${U.esc(cmd)}" aria-label="Copy command">${K.icon('copy', 14)} Copy</button></div>`;
  function agentCard(a) {
    return `<div class="card agent-card" id="agent-${a.id}">
      <div class="pcard-head"><span class="agent-ico">${K.icon('terminal', 18)}</span><div><h3>${U.esc(a.name)}</h3><span class="hint">${U.esc(a.by)}</span></div><span class="tag ${/Free/.test(a.tag) ? 'ok' : 'new'}">${U.esc(a.tag)}</span></div>
      <p class="sub">${U.esc(a.desc)}</p>
      ${a.steps.map(cmdHTML).join('')}
      ${a.ui ? `<div class="dsh-row">
        <label class="lbl" for="dsh-port">Port</label><input class="input" id="dsh-port" type="number" min="1" max="65535" value="${port()}" style="width:96px;min-height:36px;padding:6px 10px">
        <a class="btn btn-sm btn-primary" id="dsh-open" href="http://127.0.0.1:${port()}" target="_blank" rel="noopener noreferrer">${K.icon('ext', 14)} Open DeepSeek Harness</a>
        <button class="btn btn-sm" id="dsh-check">${K.icon('search', 14)} Check if running</button><span class="hint" id="dsh-state"></span></div>
        <p class="hint" style="margin:6px 0 0">Using a different port? Start it with <code>dsh web --port ${port()}</code>. <code>dsh web</code> opens your browser with its own sign-in link; if the Open button above shows "unauthorized", use that link from your terminal instead.</p>` : ''}
      <div class="links">${a.needs ? `<span class="tag">Needs ${U.esc(a.needs)}</span>` : ''}${a.links.map(([l, u]) => `<a class="btn btn-sm btn-ghost" href="${u}" target="_blank" rel="noopener noreferrer">${U.esc(l)} ${K.icon('ext', 13)}</a>`).join('')}</div>
    </div>`;
  }
  function appTile(a, custom) {
    return `<div class="card app-tile">
      <div class="pcard-head"><span class="agent-ico">${K.icon(a.icon || 'globe', 18)}</span><h3>${U.esc(a.name)}</h3>${custom ? `<button class="icon-btn" data-del-link="${a.id}" aria-label="Remove ${U.esc(a.name)}" style="margin-left:auto">${K.icon('trash', 15)}</button>` : ''}</div>
      ${a.desc ? `<p class="sub">${U.esc(a.desc)}</p>` : `<p class="sub">${U.esc(a.url)}</p>`}
      <div class="row" style="gap:6px;margin-top:auto">
        ${a.flow ? `<button class="btn btn-sm btn-primary" data-flow>${K.icon('copy', 14)} Copy prompt & open</button><a class="btn btn-sm btn-ghost" href="${a.url}" target="_blank" rel="noopener noreferrer">Open ${K.icon('ext', 13)}</a>`
          : `<a class="btn btn-sm ${custom ? '' : 'btn-primary'}" href="${U.esc(a.url)}" target="_blank" rel="noopener noreferrer">Open ${K.icon('ext', 13)}</a>`}
      </div></div>`;
  }

  function render() {
    root = document.getElementById('view-agents');
    if (!root) return;
    root.innerHTML = `<div class="page"><div class="page-inner">
      <div class="page-head"><div><h1>Agents & Apps</h1>
        <p>Free and open-source coding agents for your terminal, the official tools that use your Claude / ChatGPT / Google plans, and quick launchers for AI apps.</p></div></div>
      <div class="notice info">${K.icon('info')}<div><b>Why copy-paste?</b> For safety, a web page can't start programs on your computer. Copy a command into your terminal (Terminal on macOS, PowerShell or WSL on Windows). DeepSeek Harness has a browser UI that you can open from here once it's running.</div></div>
      <h2 class="section-title">Your CLI agents</h2>
      <div class="agent-grid">${AGENTS.map(agentCard).join('')}</div>
      <h2 class="section-title">Use your subscriptions — the official way</h2>
      <p class="hint" style="margin:-4px 0 12px">Claude Pro and ChatGPT Plus can't be plugged into other apps, but these official tools accept them: Claude Code (below) and Codex CLI (above, sign in with ChatGPT).</p>
      <div class="agent-grid">${OFFICIAL.map(agentCard).join('')}</div>
      <h2 class="section-title">Free models on your own computer</h2>
      <div class="card"><div class="pcard-head"><span class="pdot ollama"></span><h3>Ollama</h3><span class="tag ok">Free · offline</span></div>
        <p class="sub" style="margin:6px 0 12px">Run open-source models locally, then chat with them in Karthik AI (Connections → Ollama). Many CLI agents above can use Ollama too.</p>
        ${cmdHTML(['After installing, download a model (pick a name from the library)', 'ollama pull <model-name>'])}
        <div class="links" style="margin-top:10px"><a class="btn btn-sm btn-primary" href="https://ollama.com/download" target="_blank" rel="noopener noreferrer">Download Ollama ${K.icon('ext', 13)}</a><a class="btn btn-sm btn-ghost" href="https://ollama.com/library" target="_blank" rel="noopener noreferrer">Model library ${K.icon('ext', 13)}</a><a class="btn btn-sm" href="#connect" data-focus="ollama">${K.icon('plug', 14)} Connect Ollama</a></div></div>
      <h2 class="section-title">Apps & extensions</h2>
      <p class="hint" style="margin:-4px 0 12px">These apps have no public API for outside apps, so they open in a new tab. Anything with an OpenAI-compatible API (Groq, Together, LM Studio, vLLM…) can be connected for real as a <a href="#connect" data-focus="custom">Custom connection</a>.</p>
      <div class="app-grid" id="hub-apps"></div>
      <div class="card" style="margin-top:16px"><h3>Add your own shortcut</h3><p class="card-sub">Any website or tool you use with AI — saved only in this browser.</p>
        <div class="row"><input class="input grow" id="lk-name" placeholder="Name, e.g. Canva" style="max-width:240px"><input class="input grow" id="lk-url" placeholder="https://…"><button class="btn btn-primary" id="lk-add">${K.icon('plus', 16)} Add</button></div></div>
    </div></div>`;
    drawApps();
    root.firstElementChild.addEventListener('click', onClick);
    const portIn = root.querySelector('#dsh-port');
    if (portIn) portIn.addEventListener('change', () => {
      const p = U.clamp(Math.round(Number(portIn.value) || 3080), 1, 65535);
      S.settings.dshPort = p;
      S.saveSettings();
      render();
      const el = document.getElementById('agent-dsh');
      if (el) el.scrollIntoView({ block: 'center' });
    });
    root.querySelector('#lk-add').addEventListener('click', addLink);
    root.querySelector('#lk-url').addEventListener('keydown', (e) => { if (e.key === 'Enter') addLink(); });
  }
  function drawApps() {
    const box = root && root.querySelector('#hub-apps');
    if (box) box.innerHTML = APPS.map((a) => appTile(a)).join('') + links().map((l) => appTile(Object.assign({ icon: 'globe' }, l), true)).join('');
  }
  async function onClick(e) {
    const c = e.target.closest('[data-copy]');
    if (c) {
      const ok = await U.copy(c.dataset.copy);
      c.innerHTML = `${K.icon(ok ? 'check' : 'x', 14)} ${ok ? 'Copied' : 'Failed'}`;
      setTimeout(() => { c.innerHTML = `${K.icon('copy', 14)} Copy`; }, 1500);
      return;
    }
    const f = e.target.closest('[data-focus]');
    if (f) { S.set('focusProvider', f.dataset.focus); return; }
    if (e.target.closest('[data-flow]')) {
      const text = (K.video && document.querySelector('#vg-prompt') && document.querySelector('#vg-prompt').value.trim()) || '';
      if (text) { await U.copy(text); U.toast('Your Video Studio prompt was copied — paste it into Flow', 'ok', 3000); }
      window.open('https://flow.google.com/', '_blank', 'noopener');
      return;
    }
    const del = e.target.closest('[data-del-link]');
    if (del) { S.set('links', links().filter((l) => l.id !== del.dataset.delLink)); drawApps(); return; }
    if (e.target.closest('#dsh-check')) checkDsh();
  }
  function addLink() {
    const name = root.querySelector('#lk-name').value.trim();
    let url = root.querySelector('#lk-url').value.trim();
    if (url && !/^https?:\/\//i.test(url)) url = 'https://' + url;
    let ok = false;
    try { const u = new URL(url); ok = /^https?:$/.test(u.protocol) && !!u.hostname; } catch (err) { ok = false; }
    if (!ok) { U.toast('Enter a valid web address (https://…)', 'warn'); return; }
    S.set('links', [...links(), { id: U.uid('l'), name: name || new URL(url).hostname, url }]);
    root.querySelector('#lk-name').value = '';
    root.querySelector('#lk-url').value = '';
    drawApps();
    U.toast('Shortcut added', 'ok', 1400);
  }
  async function checkDsh() {
    const out = root.querySelector('#dsh-state');
    out.textContent = 'Checking…';
    const ctrl = new AbortController();
    const t = setTimeout(() => ctrl.abort(), 3000);
    try {
      await fetch(`http://127.0.0.1:${port()}/`, { mode: 'no-cors', cache: 'no-store', signal: ctrl.signal });
      out.innerHTML = `<span class="tag ok">Running on port ${port()}</span>`;
    } catch (err) {
      out.innerHTML = `<span class="tag">Not detected</span> Start it with <code>npx @deepseek-ai/dsh web</code>. Browsers may also block this check from an online page — the Open button still works.`;
    } finally { clearTimeout(t); }
  }

  K.hub = { render, show: render, AGENTS, OFFICIAL, APPS };
})(window.KAI);
