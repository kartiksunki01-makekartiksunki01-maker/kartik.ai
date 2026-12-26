// Renders code-typing and workflow animations onto a <canvas>.
// Runs entirely in the browser — no AI service or subscription needed.

export type CVFormat = "16:9" | "9:16" | "1:1";
export type CVTheme = "midnight" | "ocean" | "graphite";
export type CVOptions = {
  mode: "code" | "workflow";
  title: string;
  filename: string;
  language: string;
  code: string;
  steps: string[];
  format: CVFormat;
  theme: CVTheme;
  speed: number; // characters per second (code) or seconds per step (workflow)
  credit: boolean;
  zoom?: number; // enlarges everything (used by the small hero preview)
};

export const SIZES: Record<CVFormat, [number, number]> = {
  "16:9": [1920, 1080],
  "9:16": [1080, 1920],
  "1:1": [1080, 1080],
};

const THEMES: Record<CVTheme, { bg0: string; bg1: string; card: string; bar: string; text: string; dim: string; kw: string; str: string; num: string; fn: string; com: string; accent: string; line: string }> = {
  midnight: { bg0: "#070c1a", bg1: "#0f1830", card: "#0b1226", bar: "#111b36", text: "#e6e1d3", dim: "#56627f", kw: "#e2c275", str: "#9fd8a6", num: "#8fb0ff", fn: "#f3e7c6", com: "#66728f", accent: "#c9a24a", line: "#1f2b4b" },
  ocean: { bg0: "#04101f", bg1: "#0a2142", card: "#071a33", bar: "#0c2547", text: "#e2ecff", dim: "#4f6a91", kw: "#7fb2ff", str: "#9be7c4", num: "#ffd479", fn: "#d6e6ff", com: "#5d7aa3", accent: "#2f6bff", line: "#173761" },
  graphite: { bg0: "#0d0f13", bg1: "#1a1d24", card: "#14171d", bar: "#1c2028", text: "#e8e6e1", dim: "#5c6270", kw: "#f0a35e", str: "#b6d98a", num: "#9cc4ff", fn: "#f2efe8", com: "#6b7280", accent: "#f0a35e", line: "#2a2f39" },
};

const KEYWORDS = new Set(
  (
    "const let var function return if else for while do switch case break continue new class extends import from export default async await try catch finally throw typeof instanceof in of this super yield null undefined true false void delete " +
    "def lambda pass elif not and or is None True False with as global nonlocal raise except print self " +
    "public private protected static final int float double char bool boolean string String long short byte struct enum interface implements package namespace using fn mut impl match pub use mod crate " +
    "select from where insert update delete create table values join on group by order limit"
  ).split(" "),
);

type Tok = { t: string; c: keyof (typeof THEMES)["midnight"] };

function tokenizeLine(line: string, lang: string): Tok[] {
  const hashComment = /^(python|py|bash|sh|shell|ruby|yaml|r)$/i.test(lang);
  const out: Tok[] = [];
  const re = /(\/\/.*$|#.*$|--.*$|"(?:\\.|[^"\\])*"?|'(?:\\.|[^'\\])*'?|`(?:\\.|[^`\\])*`?|\b\d+(?:\.\d+)?\b|[A-Za-z_$][\w$]*|\s+|.)/g;
  let m: RegExpExecArray | null;
  while ((m = re.exec(line))) {
    const s = m[0];
    if (s.startsWith("//") && !hashComment) out.push({ t: s, c: "com" });
    else if (s.startsWith("#") && hashComment) out.push({ t: s, c: "com" });
    else if (s.startsWith("--") && /sql/i.test(lang)) out.push({ t: s, c: "com" });
    else if (s.startsWith("//") || s.startsWith("#") || s.startsWith("--")) {
      // not a comment in this language: re-tokenise the first character only
      out.push({ t: s[0], c: "text" });
      re.lastIndex = m.index + 1;
    } else if (/^["'`]/.test(s)) out.push({ t: s, c: "str" });
    else if (/^\d/.test(s)) out.push({ t: s, c: "num" });
    else if (/^[A-Za-z_$]/.test(s)) {
      const next = line.slice(m.index + s.length).match(/^\s*\(/);
      out.push({ t: s, c: KEYWORDS.has(s) || KEYWORDS.has(s.toLowerCase()) && /sql/i.test(lang) ? "kw" : next ? "fn" : "text" });
    } else out.push({ t: s, c: /\s/.test(s) ? "text" : "dim" });
  }
  return out;
}

function roundRect(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, r: number) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

const easeOut = (x: number) => 1 - Math.pow(1 - Math.min(Math.max(x, 0), 1), 3);

export function duration(o: CVOptions): number {
  if (o.mode === "workflow") {
    const n = Math.max(1, o.steps.filter((s) => s.trim()).length);
    return 0.8 + n * Math.max(0.5, o.speed) + 2.5;
  }
  const chars = o.code.replace(/\r/g, "").length;
  return 0.8 + chars / Math.max(5, o.speed) + 2.5;
}

function background(ctx: CanvasRenderingContext2D, W: number, H: number, th: (typeof THEMES)["midnight"]) {
  const g = ctx.createLinearGradient(0, 0, W, H);
  g.addColorStop(0, th.bg0);
  g.addColorStop(1, th.bg1);
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, W, H);
  const r = ctx.createRadialGradient(W * 0.85, H * 0.05, 0, W * 0.85, H * 0.05, Math.max(W, H) * 0.7);
  r.addColorStop(0, th.accent + "22");
  r.addColorStop(1, "transparent");
  ctx.fillStyle = r;
  ctx.fillRect(0, 0, W, H);
}

function titleBlock(ctx: CanvasRenderingContext2D, o: CVOptions, W: number, top: number, unit: number, th: (typeof THEMES)["midnight"], t: number) {
  if (!o.title.trim()) return top;
  const a = easeOut(t / 0.6);
  ctx.save();
  ctx.globalAlpha = a;
  ctx.fillStyle = th.text;
  ctx.font = `500 ${Math.round(unit * 2.3)}px "Fraunces Variable", Georgia, serif`;
  ctx.textBaseline = "top";
  const lines = wrap(ctx, o.title.trim(), W - unit * 8).slice(0, 2);
  lines.forEach((l, i) => ctx.fillText(l, unit * 4, top + (1 - a) * unit + i * unit * 2.8));
  ctx.restore();
  return top + lines.length * unit * 2.8 + unit * 1.4;
}

function wrap(ctx: CanvasRenderingContext2D, text: string, max: number): string[] {
  const words = text.split(/\s+/);
  const lines: string[] = [];
  let cur = "";
  for (const w of words) {
    const test = cur ? cur + " " + w : w;
    if (ctx.measureText(test).width > max && cur) {
      lines.push(cur);
      cur = w;
    } else cur = test;
  }
  if (cur) lines.push(cur);
  return lines;
}

function credit(ctx: CanvasRenderingContext2D, o: CVOptions, W: number, H: number, unit: number, th: (typeof THEMES)["midnight"]) {
  if (!o.credit) return;
  ctx.save();
  ctx.fillStyle = th.dim;
  ctx.font = `600 ${Math.round(unit * 0.85)}px "Manrope Variable", system-ui, sans-serif`;
  ctx.textAlign = "right";
  ctx.textBaseline = "bottom";
  ctx.fillText("Made with Shri.ai", W - unit * 2.5, H - unit * 1.6);
  ctx.restore();
}

export function drawFrame(ctx: CanvasRenderingContext2D, o: CVOptions, t: number) {
  const [W, H] = SIZES[o.format];
  const th = THEMES[o.theme];
  const unit = (Math.min(W, H) / 40) * (o.zoom ?? 1);
  background(ctx, W, H, th);
  const top = titleBlock(ctx, o, W, unit * 3.2, unit, th, t);
  if (o.mode === "workflow") drawWorkflow(ctx, o, t, W, H, unit, top, th);
  else drawCode(ctx, o, t, W, H, unit, top, th);
  credit(ctx, o, W, H, unit, th);
}

function drawCode(ctx: CanvasRenderingContext2D, o: CVOptions, t: number, W: number, H: number, unit: number, top: number, th: (typeof THEMES)["midnight"]) {
  const x = unit * 3, w = W - unit * 6;
  const y = top, h = H - top - unit * 4;
  const r = unit * 1.1;
  // window card
  ctx.save();
  ctx.shadowColor = "rgba(0,0,0,0.55)";
  ctx.shadowBlur = unit * 3;
  ctx.shadowOffsetY = unit * 1.2;
  roundRect(ctx, x, y, w, h, r);
  ctx.fillStyle = th.card;
  ctx.fill();
  ctx.restore();
  ctx.save();
  roundRect(ctx, x, y, w, h, r);
  ctx.strokeStyle = th.accent + "55";
  ctx.lineWidth = Math.max(1.5, unit * 0.08);
  ctx.stroke();
  ctx.clip();
  const barH = unit * 2.6;
  ctx.fillStyle = th.bar;
  ctx.fillRect(x, y, w, barH);
  ["#e8695c", "#e6b54a", "#52c08e"].forEach((c, i) => {
    ctx.beginPath();
    ctx.arc(x + unit * (1.6 + i * 1.3), y + barH / 2, unit * 0.42, 0, Math.PI * 2);
    ctx.fillStyle = c;
    ctx.fill();
  });
  ctx.fillStyle = th.dim;
  ctx.font = `500 ${Math.round(unit * 0.95)}px "JetBrains Mono", monospace`;
  ctx.textBaseline = "middle";
  ctx.textAlign = "center";
  ctx.fillText(o.filename || "main", x + w / 2, y + barH / 2);
  ctx.textAlign = "left";

  // code
  const lines = o.code.replace(/\r/g, "").replace(/\t/g, "  ").split("\n");
  const longest = Math.max(20, ...lines.map((l) => l.length));
  const gutter = unit * 3.2;
  const avail = w - gutter - unit * 2.4;
  let fs = Math.min(unit * 1.25, avail / (longest * 0.62));
  fs = Math.max(fs, unit * 0.62);
  const lh = fs * 1.6;
  ctx.font = `400 ${fs}px "JetBrains Mono", monospace`;
  const cw = ctx.measureText("M").width;
  const areaTop = y + barH + unit * 1.2;
  const areaH = h - barH - unit * 2.2;
  const visibleLines = Math.max(1, Math.floor(areaH / lh));

  const typed = Math.max(0, Math.floor((t - 0.8) * Math.max(5, o.speed)));
  let remaining = typed;
  let cursorLine = 0, cursorCol = 0;
  const shown: string[] = [];
  for (let i = 0; i < lines.length; i++) {
    if (remaining <= 0 && i > 0) break;
    const take = Math.min(lines[i].length, remaining);
    shown.push(lines[i].slice(0, take));
    cursorLine = i;
    cursorCol = take;
    remaining -= take;
    if (take < lines[i].length) break;
    remaining -= 1; // newline
    if (remaining < 0) break;
  }
  const scroll = Math.max(0, cursorLine - visibleLines + 2);
  ctx.textBaseline = "alphabetic";
  for (let i = scroll; i < shown.length && i < scroll + visibleLines; i++) {
    const ly = areaTop + (i - scroll) * lh + fs;
    ctx.fillStyle = th.dim;
    ctx.textAlign = "right";
    ctx.fillText(String(i + 1), x + gutter - unit * 0.8, ly);
    ctx.textAlign = "left";
    let cx = x + gutter + unit * 0.4;
    for (const tok of tokenizeLine(shown[i], o.language)) {
      ctx.fillStyle = (th as Record<string, string>)[tok.c] || th.text;
      ctx.fillText(tok.t, cx, ly);
      cx += cw * tok.t.length;
    }
  }
  // cursor
  if (Math.floor(t * 2) % 2 === 0 || typed < o.code.length) {
    const ly = areaTop + (cursorLine - scroll) * lh;
    ctx.fillStyle = th.accent;
    ctx.fillRect(x + gutter + unit * 0.4 + cursorCol * cw, ly + fs * 0.15, Math.max(2, fs * 0.12), fs * 1.15);
  }
  ctx.restore();
}

function drawWorkflow(ctx: CanvasRenderingContext2D, o: CVOptions, t: number, W: number, H: number, unit: number, top: number, th: (typeof THEMES)["midnight"]) {
  const steps = o.steps.map((s) => s.trim()).filter(Boolean).slice(0, 12);
  if (!steps.length) return;
  const per = Math.max(0.5, o.speed);
  const portrait = H > W;
  const cols = portrait ? 1 : Math.min(4, steps.length <= 4 ? steps.length : Math.ceil(steps.length / Math.ceil(steps.length / 4)));
  const rows = Math.ceil(steps.length / cols);
  const areaX = unit * 3, areaW = W - unit * 6;
  const areaY = top + unit * 0.5, areaH = H - areaY - unit * 4.5;
  const gapX = unit * 2.4, gapY = unit * (portrait ? 1.6 : 2.6);
  const bw = (areaW - gapX * (cols - 1)) / cols;
  const bh = Math.min(unit * (portrait ? 5.2 : 7), (areaH - gapY * (rows - 1)) / rows);
  const startY = areaY + (areaH - (bh * rows + gapY * (rows - 1))) / 2;
  const pos = steps.map((_, i) => {
    const r = Math.floor(i / cols);
    let c = i % cols;
    if (!portrait && r % 2 === 1) c = cols - 1 - c; // snake layout keeps arrows short
    return { x: areaX + c * (bw + gapX), y: startY + r * (bh + gapY) };
  });

  steps.forEach((label, i) => {
    const appear = (t - 0.8 - i * per) / (per * 0.6);
    if (appear <= 0) return;
    const a = easeOut(appear);
    const p = pos[i];
    // connector from previous step
    if (i > 0) {
      const q = pos[i - 1];
      const from = centre(q, bw, bh), to = centre(p, bw, bh);
      const [sx, sy, ex, ey] = edgePoints(from, to, bw, bh);
      const k = easeOut(appear * 1.4);
      ctx.save();
      ctx.strokeStyle = th.accent;
      ctx.lineWidth = Math.max(2, unit * 0.14);
      ctx.beginPath();
      ctx.moveTo(sx, sy);
      ctx.lineTo(sx + (ex - sx) * k, sy + (ey - sy) * k);
      ctx.stroke();
      if (k > 0.95) {
        const ang = Math.atan2(ey - sy, ex - sx);
        ctx.beginPath();
        ctx.moveTo(ex, ey);
        ctx.lineTo(ex - Math.cos(ang - 0.45) * unit * 0.7, ey - Math.sin(ang - 0.45) * unit * 0.7);
        ctx.lineTo(ex - Math.cos(ang + 0.45) * unit * 0.7, ey - Math.sin(ang + 0.45) * unit * 0.7);
        ctx.closePath();
        ctx.fillStyle = th.accent;
        ctx.fill();
      }
      ctx.restore();
    }
    ctx.save();
    ctx.globalAlpha = a;
    const dy = (1 - a) * unit;
    roundRect(ctx, p.x, p.y + dy, bw, bh, unit * 0.9);
    ctx.fillStyle = th.card;
    ctx.fill();
    ctx.strokeStyle = i === steps.length - 1 && t > duration(o) - 2.5 ? th.accent : th.line;
    ctx.lineWidth = Math.max(1.5, unit * 0.1);
    ctx.stroke();
    // step number (the content is a real sequence)
    const badge = unit * 1.7;
    ctx.beginPath();
    ctx.arc(p.x + unit * 1.1 + badge / 2, p.y + dy + bh / 2, badge / 2, 0, Math.PI * 2);
    ctx.fillStyle = th.accent;
    ctx.fill();
    ctx.fillStyle = th.bg0;
    ctx.font = `700 ${Math.round(unit * 0.85)}px "Manrope Variable", system-ui, sans-serif`;
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillText(String(i + 1), p.x + unit * 1.1 + badge / 2, p.y + dy + bh / 2 + 1);
    ctx.textAlign = "left";
    ctx.fillStyle = th.text;
    const fs = Math.round(unit * (portrait ? 1.05 : 1.0));
    ctx.font = `600 ${fs}px "Manrope Variable", system-ui, sans-serif`;
    const lines = wrap(ctx, label, bw - badge - unit * 3).slice(0, 3);
    const tx = p.x + unit * 1.1 + badge + unit * 0.9;
    const ty = p.y + dy + bh / 2 - ((lines.length - 1) * fs * 1.3) / 2;
    lines.forEach((l, j) => ctx.fillText(l, tx, ty + j * fs * 1.3));
    ctx.restore();
  });
}

function centre(p: { x: number; y: number }, w: number, h: number) {
  return { x: p.x + w / 2, y: p.y + h / 2 };
}
function edgePoints(a: { x: number; y: number }, b: { x: number; y: number }, w: number, h: number): [number, number, number, number] {
  if (Math.abs(a.y - b.y) < 1) {
    const dir = b.x > a.x ? 1 : -1;
    return [a.x + (dir * w) / 2, a.y, b.x - (dir * w) / 2, b.y];
  }
  const dir = b.y > a.y ? 1 : -1;
  return [a.x, a.y + (dir * h) / 2, b.x, b.y - (dir * h) / 2];
}

/** Picks the best video format this browser can record. */
export function pickMime(): { mime: string; ext: string } | null {
  if (typeof MediaRecorder === "undefined") return null;
  const options: [string, string][] = [
    ["video/mp4;codecs=avc1.42E01E", "mp4"],
    ["video/mp4", "mp4"],
    ["video/webm;codecs=vp9", "webm"],
    ["video/webm;codecs=vp8", "webm"],
    ["video/webm", "webm"],
  ];
  for (const [m, ext] of options) if (MediaRecorder.isTypeSupported(m)) return { mime: m, ext };
  return null;
}
