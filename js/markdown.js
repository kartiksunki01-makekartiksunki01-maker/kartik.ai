/* Karthik AI — small, safe Markdown renderer.
   All text is HTML-escaped first; only a fixed set of tags is produced; links are limited to http(s)/mailto. */
'use strict';
(function (K) {
  const esc = K.util.esc;

  /* ---------- tiny syntax highlighter ---------- */
  const HASH = /^(py|python|sh|bash|shell|zsh|console|yaml|yml|rb|ruby|r|toml|ini|conf|dockerfile|makefile|perl|pl|ps1|powershell)$/;
  const SQL = /^(sql|mysql|postgres|postgresql|sqlite)$/;
  const MARKUP = /^(html|htm|xml|svg|vue|svelte)$/;
  const KW = new Set(('const let var function return if else for while do switch case break continue new class extends import from export default async await try catch finally throw typeof instanceof in of this super null undefined true false def elif lambda None True False pass with as yield raise except global nonlocal public private protected static void int float double string bool boolean char long struct enum interface type package func go defer fn mut impl use pub match where trait mod crate self Self select insert update delete create table into values join left right inner outer on group by order limit and or not is echo then fi done esac local readonly val override fun when object companion lateinit suspend').split(' '));
  function highlight(code, lang) {
    lang = (lang || '').toLowerCase();
    if (!lang || code.length > 80000 || /^(text|txt|plain|md|markdown)$/.test(lang)) return esc(code);
    let comment;
    if (MARKUP.test(lang)) comment = '<!--[\\s\\S]*?-->';
    else if (HASH.test(lang)) comment = '#[^\\n]*';
    else if (SQL.test(lang)) comment = '--[^\\n]*|\\/\\*[\\s\\S]*?\\*\\/';
    else if (lang === 'css' || lang === 'scss' || lang === 'less') comment = '\\/\\*[\\s\\S]*?\\*\\/';
    else comment = '\\/\\/[^\\n]*|\\/\\*[\\s\\S]*?\\*\\/';
    const tag = MARKUP.test(lang) ? '|(<\\/?[A-Za-z][\\w:-]*|\\/?>)' : '|(\\u0000)';
    const re = new RegExp(`(${comment})|("(?:\\\\.|[^"\\\\\\n])*"|'(?:\\\\.|[^'\\\\\\n])*'|\`(?:\\\\.|[^\`\\\\])*\`)|(\\b\\d+(?:\\.\\d+)?\\b)|([A-Za-z_$][\\w$]*)${tag}`, 'g');
    let out = '';
    let last = 0;
    let m;
    while ((m = re.exec(code))) {
      out += esc(code.slice(last, m.index));
      const t = m[0];
      if (m[1]) out += `<span class="tk-c">${esc(t)}</span>`;
      else if (m[2]) out += `<span class="tk-s">${esc(t)}</span>`;
      else if (m[3]) out += `<span class="tk-n">${esc(t)}</span>`;
      else if (m[4]) out += KW.has(t) ? `<span class="tk-k">${esc(t)}</span>` : esc(t);
      else if (m[5]) out += `<span class="tk-t">${esc(t)}</span>`;
      else out += esc(t);
      last = m.index + t.length;
      if (t.length === 0) re.lastIndex++;
    }
    return out + esc(code.slice(last));
  }

  /* ---------- inline ---------- */
  function inline(src) {
    const stash = [];
    const put = (html) => `\u0000${stash.push(html) - 1}\u0000`;
    let s = String(src);
    s = s.replace(/`([^`\n]+)`/g, (_, c) => put(`<code>${esc(c)}</code>`));
    s = s.replace(/!\[([^\]\n]*)\]\(([^)\s]+)\)/g, (_, alt) => put(`<em>[image: ${esc(alt || 'image')}]</em>`));
    s = s.replace(/\[([^\]\n]+)\]\(((?:https?:\/\/|mailto:)[^\s)]+)\)/g, (_, t, u) =>
      put(`<a href="${esc(u)}" target="_blank" rel="noopener noreferrer">${esc(t)}</a>`));
    s = s.replace(/(^|[\s(])(https?:\/\/[^\s<>()]+[^\s<>().,;:!?'"])/g, (_, p, u) =>
      p + put(`<a href="${esc(u)}" target="_blank" rel="noopener noreferrer">${esc(u)}</a>`));
    s = esc(s);
    s = s.replace(/\*\*\*([^*\n]+?)\*\*\*/g, '<strong><em>$1</em></strong>');
    s = s.replace(/\*\*([^*\n]+?)\*\*/g, '<strong>$1</strong>');
    s = s.replace(/__([^_\n]+?)__/g, '<strong>$1</strong>');
    s = s.replace(/(^|[^*\w])\*([^*\s][^*\n]*?)\*(?![*\w])/g, '$1<em>$2</em>');
    s = s.replace(/(^|[^_\w])_([^_\s][^_\n]*?)_(?![_\w])/g, '$1<em>$2</em>');
    s = s.replace(/~~([^~\n]+?)~~/g, '<del>$1</del>');
    for (let guard = 0; guard < 3 && s.includes('\u0000'); guard++) {
      s = s.replace(/\u0000(\d+)\u0000/g, (_, i) => stash[+i]);
    }
    return s;
  }

  /* ---------- blocks ---------- */
  const isBlank = (l) => /^\s*$/.test(l);
  const LIST_RE = /^(\s*)([-*+]|\d{1,9}[.)])\s+(.*)$/;
  const HR_RE = /^\s{0,3}([-*_])(\s*\1){2,}\s*$/;
  const FENCE_RE = /^\s*(`{3,}|~{3,})\s*([\w+#.-]*)[^\n`]*$/;
  const TABLE_SEP = /^\s*\|?\s*:?-{2,}:?\s*(\|\s*:?-{2,}:?\s*)*\|?\s*$/;

  function splitRow(line) {
    let s = line.trim();
    if (s.startsWith('|')) s = s.slice(1);
    if (s.endsWith('|') && !s.endsWith('\\|')) s = s.slice(0, -1);
    return s.split(/(?<!\\)\|/).map((c) => c.trim().replace(/\\\|/g, '|'));
  }

  let blockId = 0;
  function codeBlock(code, lang) {
    const l = (lang || '').toLowerCase();
    const previewable = (/^(html?|svg|xml)$/.test(l) || (!l && /^\s*<(!doctype|html)/i.test(code))) && /<[a-z!]/i.test(code);
    blockId += 1;
    return `<div class="code" data-lang="${esc(l)}"><div class="code-head"><span>${esc(lang || 'code')}</span><div class="code-actions">` +
      (previewable ? `<button class="mini" data-code="preview">${K.icon('eye', 14)} Preview</button>` : '') +
      `<button class="mini" data-code="download" title="Download">${K.icon('download', 14)}</button>` +
      `<button class="mini" data-code="copy">${K.icon('copy', 14)} Copy</button></div></div>` +
      `<pre><code>${highlight(code, l)}</code></pre></div>`;
  }

  function parseList(lines, start) {
    const first = LIST_RE.exec(lines[start]);
    const base = first[1].length;
    const ordered = /\d/.test(first[2]);
    const startNum = ordered ? parseInt(first[2], 10) : 1;
    const items = [];
    let i = start;
    while (i < lines.length) {
      const line = lines[i];
      const m = LIST_RE.exec(line);
      if (m && m[1].length <= base + 1 && m[1].length >= base && /\d/.test(m[2]) === ordered) {
        items.push({ text: [m[3]], sub: '' });
        i++;
        continue;
      }
      if (m && m[1].length > base + 1 && items.length) {
        const r = parseList(lines, i);
        items[items.length - 1].sub += r.html;
        i = r.next;
        continue;
      }
      if (!m && !isBlank(line) && /^\s{2,}\S/.test(line) && items.length) {
        if (FENCE_RE.test(line)) {
          const fm = FENCE_RE.exec(line);
          const buf = [];
          i++;
          while (i < lines.length && !new RegExp('^\\s*' + fm[1][0] + '{' + fm[1].length + ',}\\s*$').test(lines[i])) { buf.push(lines[i].replace(/^\s{0,4}/, '')); i++; }
          i++;
          items[items.length - 1].sub += codeBlock(buf.join('\n'), fm[2]);
          continue;
        }
        items[items.length - 1].text.push(line.trim());
        i++;
        continue;
      }
      if (isBlank(line)) {
        let j = i + 1;
        while (j < lines.length && isBlank(lines[j])) j++;
        const n = j < lines.length ? LIST_RE.exec(lines[j]) : null;
        if (n && n[1].length >= base && items.length && (n[1].length > base + 1 || /\d/.test(n[2]) === ordered)) { i = j; continue; }
      }
      break;
    }
    const tag = ordered ? 'ol' : 'ul';
    const startAttr = ordered && startNum !== 1 ? ` start="${startNum}"` : '';
    const li = items.map((it) => {
      let t = it.text.map(inline).join('<br>');
      t = t.replace(/^\[( |x|X)\]\s+/, (_, c) => (c === ' ' ? '☐ ' : '☑ '));
      return `<li>${t}${it.sub}</li>`;
    }).join('');
    return { html: `<${tag}${startAttr}>${li}</${tag}>`, next: i };
  }

  function render(md) {
    const lines = String(md || '').replace(/\r\n?/g, '\n').split('\n');
    let html = '';
    let i = 0;
    while (i < lines.length) {
      const line = lines[i];
      let m = FENCE_RE.exec(line);
      if (m) {
        const fence = m[1];
        const closeRe = new RegExp('^\\s*' + (fence[0] === '`' ? '`' : '~') + '{' + fence.length + ',}\\s*$');
        const buf = [];
        i++;
        while (i < lines.length && !closeRe.test(lines[i])) { buf.push(lines[i]); i++; }
        i++;
        html += codeBlock(buf.join('\n'), m[2]);
        continue;
      }
      if (isBlank(line)) { i++; continue; }
      m = /^\s{0,3}(#{1,6})\s+(.*?)\s*#*\s*$/.exec(line);
      if (m) { const n = m[1].length; html += `<h${n}>${inline(m[2])}</h${n}>`; i++; continue; }
      if (HR_RE.test(line)) { html += '<hr>'; i++; continue; }
      if (/^\s{0,3}>/.test(line)) {
        const buf = [];
        while (i < lines.length && /^\s{0,3}>/.test(lines[i])) { buf.push(lines[i].replace(/^\s{0,3}>\s?/, '')); i++; }
        html += `<blockquote>${render(buf.join('\n'))}</blockquote>`;
        continue;
      }
      if (line.includes('|') && i + 1 < lines.length && TABLE_SEP.test(lines[i + 1])) {
        const head = splitRow(line);
        const aligns = splitRow(lines[i + 1]).map((c) => (/^:-+:$/.test(c) ? 'center' : /-+:$/.test(c) ? 'right' : ''));
        i += 2;
        const rows = [];
        while (i < lines.length && lines[i].includes('|') && !isBlank(lines[i])) { rows.push(splitRow(lines[i])); i++; }
        const al = (j) => (aligns[j] ? ` style="text-align:${aligns[j]}"` : '');
        html += `<div class="table-wrap"><table><thead><tr>${head.map((c, j) => `<th${al(j)}>${inline(c)}</th>`).join('')}</tr></thead><tbody>` +
          rows.map((r) => `<tr>${head.map((_, j) => `<td${al(j)}>${inline(r[j] || '')}</td>`).join('')}</tr>`).join('') +
          '</tbody></table></div>';
        continue;
      }
      if (LIST_RE.test(line)) {
        const r = parseList(lines, i);
        html += r.html;
        i = r.next;
        continue;
      }
      const buf = [];
      while (i < lines.length) {
        const l = lines[i];
        if (isBlank(l) || FENCE_RE.test(l) || /^\s{0,3}#{1,6}\s/.test(l) || /^\s{0,3}>/.test(l) || LIST_RE.test(l) || HR_RE.test(l)) break;
        if (buf.length && l.includes('|') && i + 1 < lines.length && TABLE_SEP.test(lines[i + 1])) break;
        buf.push(l);
        i++;
      }
      if (!buf.length) { buf.push(lines[i]); i++; }
      html += `<p>${buf.map(inline).join('<br>')}</p>`;
    }
    return html;
  }

  K.md = { render, inline, highlight };
})(window.KAI);
