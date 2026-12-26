"use client";
import { useEffect, useMemo, useRef, useState } from "react";
import { drawFrame, duration, pickMime, SIZES, type CVFormat, type CVOptions, type CVTheme } from "@/lib/codevideo";
import { downloadBlob } from "@/lib/client";

const SAMPLE_CODE = `// Fetch a user and greet them
async function greet(id) {
  const res = await fetch("/api/users/" + id);
  const user = await res.json();
  return \`Namaste, \${user.name}!\`;
}

greet(42).then(console.log);`;

const SAMPLE_STEPS = ["Write the idea", "Generate the script", "Record the voice", "Edit and add captions", "Publish to YouTube"];

export function CodeVideoStudio() {
  const [mode, setMode] = useState<"code" | "workflow">("code");
  const [title, setTitle] = useState("How async/await works");
  const [filename, setFilename] = useState("greet.js");
  const [language, setLanguage] = useState("javascript");
  const [code, setCode] = useState(SAMPLE_CODE);
  const [stepsText, setStepsText] = useState(SAMPLE_STEPS.join("\n"));
  const [format, setFormat] = useState<CVFormat>("16:9");
  const [theme, setTheme] = useState<CVTheme>("midnight");
  const [cps, setCps] = useState(22);
  const [stepSec, setStepSec] = useState(1.2);
  const [credit, setCredit] = useState(true);
  const [playing, setPlaying] = useState(true);
  const [rec, setRec] = useState<{ progress: number } | null>(null);
  const [msg, setMsg] = useState<{ tone: "ok" | "bad"; text: string } | null>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const tRef = useRef(0);

  const opts: CVOptions = useMemo(() => ({
    mode, title, filename, language, code,
    steps: stepsText.split("\n"), format, theme,
    speed: mode === "code" ? cps : stepSec, credit,
  }), [mode, title, filename, language, code, stepsText, format, theme, cps, stepSec, credit]);
  const total = duration(opts);

  useEffect(() => {
    const canvas = canvasRef.current;
    const ctx = canvas?.getContext("2d");
    if (!canvas || !ctx) return;
    const [W, H] = SIZES[opts.format];
    canvas.width = W;
    canvas.height = H;
    let raf = 0;
    let last = performance.now();
    const loop = (now: number) => {
      const dt = (now - last) / 1000;
      last = now;
      if (playing && !rec) tRef.current = (tRef.current + dt) % (total + 1);
      if (!rec) drawFrame(ctx, opts, tRef.current);
      raf = requestAnimationFrame(loop);
    };
    (document.fonts?.ready ?? Promise.resolve()).then(() => { raf = requestAnimationFrame(loop); });
    return () => cancelAnimationFrame(raf);
  }, [opts, playing, rec, total]);

  async function exportVideo() {
    setMsg(null);
    const canvas = canvasRef.current;
    const ctx = canvas?.getContext("2d");
    const pick = pickMime();
    if (!canvas || !ctx || !pick || !canvas.captureStream) {
      setMsg({ tone: "bad", text: "This browser can't record video. Use Chrome on Android or desktop." });
      return;
    }
    if (mode === "code" && !code.trim()) return setMsg({ tone: "bad", text: "Paste some code first." });
    if (mode === "workflow" && !stepsText.trim()) return setMsg({ tone: "bad", text: "Add at least one step, one per line." });
    const stream = canvas.captureStream(30);
    const recorder = new MediaRecorder(stream, { mimeType: pick.mime, videoBitsPerSecond: 8_000_000 });
    const chunks: Blob[] = [];
    recorder.ondataavailable = (e) => e.data.size && chunks.push(e.data);
    const done = new Promise<void>((resolve) => (recorder.onstop = () => resolve()));
    setRec({ progress: 0 });
    recorder.start(250);
    const start = performance.now();
    await new Promise<void>((resolve) => {
      const step = (now: number) => {
        const t = (now - start) / 1000;
        drawFrame(ctx, opts, Math.min(t, total));
        setRec({ progress: Math.min(1, t / total) });
        if (t >= total) return resolve();
        requestAnimationFrame(step);
      };
      requestAnimationFrame(step);
    });
    recorder.stop();
    await done;
    stream.getTracks().forEach((tr) => tr.stop());
    setRec(null);
    const blob = new Blob(chunks, { type: pick.mime.split(";")[0] });
    const name = (title.trim() || "shri-video").toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "") || "shri-video";
    downloadBlob(blob, `${name}.${pick.ext}`);
    setMsg({ tone: "ok", text: `Video saved as ${name}.${pick.ext} (${(blob.size / 1e6).toFixed(1)} MB).` });
  }

  const aspect = format === "16:9" ? "aspect-video" : format === "9:16" ? "aspect-[9/16] max-h-[70vh] mx-auto" : "aspect-square max-h-[70vh] mx-auto";

  return (
    <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_380px]">
      <div className="glass p-3 sm:p-4">
        <div className={`${aspect} w-full overflow-hidden rounded-xl bg-navy-950`}>
          <canvas ref={canvasRef} className="h-full w-full" aria-label="Video preview" />
        </div>
        <div className="mt-3 flex flex-wrap items-center justify-between gap-3">
          <div className="flex gap-2">
            <button type="button" className="btn btn-line btn-sm" onClick={() => setPlaying((p) => !p)} disabled={!!rec}>
              {playing ? "Pause preview" : "Play preview"}
            </button>
            <button type="button" className="btn btn-line btn-sm" onClick={() => { tRef.current = 0; setPlaying(true); }} disabled={!!rec}>
              Restart
            </button>
          </div>
          <span className="text-sm text-mist">{total.toFixed(1)} seconds, {SIZES[format].join("×")}</span>
        </div>
        {rec && (
          <div className="mt-3" role="status" aria-live="polite">
            <div className="h-2 overflow-hidden rounded-full bg-navy-800">
              <div className="h-full bg-gold-500 transition-[width]" style={{ width: `${Math.round(rec.progress * 100)}%` }} />
            </div>
            <p className="mt-1.5 text-sm text-mist">Recording in real time… {Math.round(rec.progress * 100)}%. Keep this tab open.</p>
          </div>
        )}
        {msg && <p className={`mt-3 text-sm ${msg.tone === "ok" ? "text-ok" : "text-bad"}`} role="status">{msg.text}</p>}
      </div>

      <form className="glass space-y-4 p-5" onSubmit={(e) => { e.preventDefault(); exportVideo(); }}>
        <fieldset>
          <legend className="mb-2 text-sm font-semibold text-mist">Video type</legend>
          <div className="grid grid-cols-2 gap-2">
            {(["code", "workflow"] as const).map((m) => (
              <button key={m} type="button" onClick={() => { setMode(m); tRef.current = 0; }}
                className={`btn btn-sm ${mode === m ? "btn-gold" : "btn-line"}`} aria-pressed={mode === m}>
                {m === "code" ? "Code typing" : "Workflow steps"}
              </button>
            ))}
          </div>
        </fieldset>
        <div className="field"><label htmlFor="cv-title">Title on screen</label>
          <input id="cv-title" className="input" value={title} maxLength={80} onChange={(e) => setTitle(e.target.value)} placeholder="Leave empty for no title" /></div>
        {mode === "code" ? (
          <>
            <div className="grid grid-cols-2 gap-3">
              <div className="field"><label htmlFor="cv-file">File name</label>
                <input id="cv-file" className="input" value={filename} maxLength={40} onChange={(e) => setFilename(e.target.value)} /></div>
              <div className="field"><label htmlFor="cv-lang">Language</label>
                <select id="cv-lang" className="input" value={language} onChange={(e) => setLanguage(e.target.value)}>
                  {["javascript", "typescript", "python", "html", "css", "java", "c", "cpp", "go", "rust", "sql", "bash", "php"].map((l) => <option key={l}>{l}</option>)}
                </select></div>
            </div>
            <div className="field"><label htmlFor="cv-code">Code</label>
              <textarea id="cv-code" className="input kbd-code min-h-[13rem] text-sm" value={code} maxLength={6000} spellCheck={false} onChange={(e) => { setCode(e.target.value); tRef.current = 0; }} /></div>
            <div className="field"><label htmlFor="cv-cps">Typing speed: {cps} characters / second</label>
              <input id="cv-cps" type="range" min={8} max={80} value={cps} onChange={(e) => setCps(+e.target.value)} className="w-full accent-[#c9a24a]" /></div>
          </>
        ) : (
          <>
            <div className="field"><label htmlFor="cv-steps">Steps (one per line, up to 12)</label>
              <textarea id="cv-steps" className="input min-h-[11rem]" value={stepsText} maxLength={1500} onChange={(e) => { setStepsText(e.target.value); tRef.current = 0; }} /></div>
            <div className="field"><label htmlFor="cv-step">Time per step: {stepSec.toFixed(1)} s</label>
              <input id="cv-step" type="range" min={0.6} max={3} step={0.1} value={stepSec} onChange={(e) => setStepSec(+e.target.value)} className="w-full accent-[#c9a24a]" /></div>
          </>
        )}
        <div className="grid grid-cols-2 gap-3">
          <div className="field"><label htmlFor="cv-format">Format</label>
            <select id="cv-format" className="input" value={format} onChange={(e) => setFormat(e.target.value as CVFormat)}>
              <option value="16:9">16:9 YouTube</option><option value="9:16">9:16 Shorts / Reels</option><option value="1:1">1:1 Square</option>
            </select></div>
          <div className="field"><label htmlFor="cv-theme">Theme</label>
            <select id="cv-theme" className="input" value={theme} onChange={(e) => setTheme(e.target.value as CVTheme)}>
              <option value="midnight">Midnight gold</option><option value="ocean">Ocean blue</option><option value="graphite">Graphite</option>
            </select></div>
        </div>
        <label className="flex items-center gap-2.5 text-sm text-mist">
          <input type="checkbox" checked={credit} onChange={(e) => setCredit(e.target.checked)} className="h-4 w-4 accent-[#c9a24a]" />
          Show a small “Made with Shri.ai” credit
        </label>
        <button type="submit" className="btn btn-gold w-full" disabled={!!rec}>
          {rec ? <><span className="spinner" /> Recording…</> : "Create video file"}
        </button>
        <p className="text-xs text-dusk">The video is made on your device. Nothing is uploaded. MP4 on newer Chrome, otherwise WebM.</p>
      </form>
    </div>
  );
}
