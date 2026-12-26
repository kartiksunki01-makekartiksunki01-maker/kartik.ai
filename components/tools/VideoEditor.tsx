"use client";
import { useCallback, useEffect, useRef, useState } from "react";
import { pickMime } from "@/lib/codevideo";
import { downloadBlob } from "@/lib/client";

type Frame = "original" | "9:16-fill" | "9:16-fit" | "1:1" | "16:9";
type Look = { brightness: number; contrast: number; saturate: number; warmth: number; mono: boolean };
const LOOKS: Record<string, Look> = {
  Natural: { brightness: 100, contrast: 100, saturate: 100, warmth: 0, mono: false },
  Cinematic: { brightness: 96, contrast: 118, saturate: 88, warmth: 12, mono: false },
  Vivid: { brightness: 104, contrast: 110, saturate: 140, warmth: 0, mono: false },
  Warm: { brightness: 103, contrast: 104, saturate: 108, warmth: 25, mono: false },
  "Black & white": { brightness: 102, contrast: 122, saturate: 0, warmth: 0, mono: true },
};

function outSize(frame: Frame, vw: number, vh: number): [number, number] {
  if (frame === "9:16-fill" || frame === "9:16-fit") return [1080, 1920];
  if (frame === "1:1") return [1080, 1080];
  if (frame === "16:9") return [1920, 1080];
  const scale = Math.min(1, 1920 / Math.max(vw, vh));
  return [Math.round((vw * scale) / 2) * 2, Math.round((vh * scale) / 2) * 2];
}

export function VideoEditor() {
  const videoRef = useRef<HTMLVideoElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const audioRef = useRef<{ ctx: AudioContext; dest: MediaStreamAudioDestinationNode } | null>(null);
  const [src, setSrc] = useState<string | null>(null);
  const [fileName, setFileName] = useState("");
  const [dur, setDur] = useState(0);
  const [dims, setDims] = useState<[number, number]>([1280, 720]);
  const [start, setStart] = useState(0);
  const [end, setEnd] = useState(0);
  const [time, setTime] = useState(0);
  const [playing, setPlaying] = useState(false);
  const [speed, setSpeed] = useState(1);
  const [look, setLook] = useState<Look>(LOOKS.Natural);
  const [frame, setFrame] = useState<Frame>("original");
  const [text, setText] = useState("");
  const [textPos, setTextPos] = useState<"top" | "center" | "bottom">("bottom");
  const [textSize, setTextSize] = useState(6);
  const [textColor, setTextColor] = useState("#f6e9c2");
  const [mute, setMute] = useState(false);
  const [exporting, setExporting] = useState<number | null>(null);
  const [msg, setMsg] = useState<{ tone: "ok" | "bad"; text: string } | null>(null);

  const state = useRef({ look, frame, text, textPos, textSize, textColor });
  useEffect(() => { state.current = { look, frame, text, textPos, textSize, textColor }; });

  const draw = useCallback(() => {
    const v = videoRef.current, c = canvasRef.current;
    if (!v || !c || !v.videoWidth) return;
    const ctx = c.getContext("2d");
    if (!ctx) return;
    const s = state.current;
    const [W, H] = outSize(s.frame, v.videoWidth, v.videoHeight);
    if (c.width !== W || c.height !== H) { c.width = W; c.height = H; }
    const f = `brightness(${s.look.brightness}%) contrast(${s.look.contrast}%) saturate(${s.look.saturate}%) sepia(${s.look.warmth}%)${s.look.mono ? " grayscale(100%)" : ""}`;
    ctx.save();
    ctx.fillStyle = "#000";
    ctx.fillRect(0, 0, W, H);
    const vw = v.videoWidth, vh = v.videoHeight;
    const cover = Math.max(W / vw, H / vh), contain = Math.min(W / vw, H / vh);
    if (s.frame === "9:16-fit") {
      ctx.filter = `${f} blur(28px) brightness(55%)`;
      ctx.drawImage(v, (W - vw * cover) / 2, (H - vh * cover) / 2, vw * cover, vh * cover);
    }
    ctx.filter = f;
    const k = s.frame === "original" || s.frame === "9:16-fit" ? contain : cover;
    ctx.drawImage(v, (W - vw * k) / 2, (H - vh * k) / 2, vw * k, vh * k);
    ctx.filter = "none";
    if (s.text.trim()) {
      const size = Math.round((Math.min(W, H) * s.textSize) / 100);
      ctx.font = `600 ${size}px "Fraunces Variable", Georgia, serif`;
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      const y = s.textPos === "top" ? H * 0.12 : s.textPos === "center" ? H / 2 : H * 0.86;
      ctx.lineWidth = Math.max(3, size * 0.12);
      ctx.strokeStyle = "rgba(0,0,0,0.65)";
      ctx.lineJoin = "round";
      ctx.strokeText(s.text, W / 2, y, W * 0.9);
      ctx.fillStyle = s.textColor;
      ctx.fillText(s.text, W / 2, y, W * 0.9);
    }
    ctx.restore();
  }, []);

  // keep preview in sync
  useEffect(() => {
    let raf = 0;
    const loop = () => {
      const v = videoRef.current;
      if (v) {
        draw();
        setTime(v.currentTime);
        if (exporting === null && !v.paused && end > 0 && v.currentTime >= end) {
          v.pause();
          v.currentTime = start;
          setPlaying(false);
        }
      }
      raf = requestAnimationFrame(loop);
    };
    raf = requestAnimationFrame(loop);
    return () => cancelAnimationFrame(raf);
  }, [draw, start, end, exporting]);

  useEffect(() => () => { if (src) URL.revokeObjectURL(src); }, [src]);
  useEffect(() => { if (videoRef.current) videoRef.current.playbackRate = speed; }, [speed]);
  useEffect(() => { if (videoRef.current) videoRef.current.muted = mute; }, [mute]);

  function onFile(file: File | undefined) {
    setMsg(null);
    if (!file) return;
    if (!file.type.startsWith("video/")) return setMsg({ tone: "bad", text: "Choose a video file (MP4, WebM or MOV)." });
    if (src) URL.revokeObjectURL(src);
    setSrc(URL.createObjectURL(file));
    setFileName(file.name.replace(/\.[^.]+$/, ""));
    setPlaying(false);
  }

  function ensureAudio() {
    const v = videoRef.current;
    if (!v || audioRef.current) return audioRef.current;
    try {
      const ctx = new AudioContext();
      const node = ctx.createMediaElementSource(v);
      const dest = ctx.createMediaStreamDestination();
      node.connect(ctx.destination);
      node.connect(dest);
      audioRef.current = { ctx, dest };
    } catch { /* audio capture unavailable: export without sound */ }
    return audioRef.current;
  }

  async function togglePlay() {
    const v = videoRef.current;
    if (!v) return;
    ensureAudio();
    await audioRef.current?.ctx.resume();
    if (v.paused) {
      if (v.currentTime < start || v.currentTime >= end) v.currentTime = start;
      await v.play();
      setPlaying(true);
    } else {
      v.pause();
      setPlaying(false);
    }
  }

  function autoEnhance() {
    const v = videoRef.current;
    if (!v || !v.videoWidth) return;
    const c = document.createElement("canvas");
    c.width = 64; c.height = 36;
    const ctx = c.getContext("2d", { willReadFrequently: true });
    if (!ctx) return;
    ctx.drawImage(v, 0, 0, 64, 36);
    const d = ctx.getImageData(0, 0, 64, 36).data;
    let sum = 0, sq = 0, sat = 0;
    const n = d.length / 4;
    for (let i = 0; i < d.length; i += 4) {
      const l = (0.2126 * d[i] + 0.7152 * d[i + 1] + 0.0722 * d[i + 2]) / 255;
      sum += l; sq += l * l;
      sat += (Math.max(d[i], d[i + 1], d[i + 2]) - Math.min(d[i], d[i + 1], d[i + 2])) / 255;
    }
    const mean = sum / n, std = Math.sqrt(Math.max(0, sq / n - mean * mean)), ms = sat / n;
    const clamp = (x: number, a: number, b: number) => Math.round(Math.min(b, Math.max(a, x)));
    setLook({
      brightness: clamp(100 * (0.48 / Math.max(mean, 0.05)), 85, 140),
      contrast: clamp(100 * (0.22 / Math.max(std, 0.05)), 92, 135),
      saturate: clamp(100 * (0.28 / Math.max(ms, 0.05)), 90, 140),
      warmth: 0,
      mono: false,
    });
    setMsg({ tone: "ok", text: `Auto-enhance measured this frame (brightness ${(mean * 100).toFixed(0)}%, contrast ${(std * 100).toFixed(0)}%) and adjusted the look.` });
  }

  function snapshot() {
    canvasRef.current?.toBlob((b) => b && downloadBlob(b, `${fileName || "frame"}-${time.toFixed(1)}s.png`), "image/png");
  }

  async function exportVideo() {
    setMsg(null);
    const v = videoRef.current, c = canvasRef.current;
    const pick = pickMime();
    if (!v || !c || !pick || !c.captureStream) return setMsg({ tone: "bad", text: "This browser can't record video. Use Chrome on Android or desktop." });
    if (end - start < 0.5) return setMsg({ tone: "bad", text: "Make the clip at least half a second long." });
    v.pause();
    const audio = mute ? null : ensureAudio();
    await audio?.ctx.resume();
    v.currentTime = start;
    await new Promise((r) => v.addEventListener("seeked", r, { once: true }));
    const stream = c.captureStream(30);
    audio?.dest.stream.getAudioTracks().forEach((t) => stream.addTrack(t));
    const recorder = new MediaRecorder(stream, { mimeType: pick.mime, videoBitsPerSecond: 10_000_000 });
    const chunks: Blob[] = [];
    recorder.ondataavailable = (e) => e.data.size && chunks.push(e.data);
    const stopped = new Promise<void>((r) => (recorder.onstop = () => r()));
    setExporting(0);
    recorder.start(250);
    v.playbackRate = speed;
    await v.play();
    await new Promise<void>((resolve) => {
      const tick = () => {
        setExporting(Math.min(1, (v.currentTime - start) / (end - start)));
        if (v.currentTime >= end || v.ended) return resolve();
        requestAnimationFrame(tick);
      };
      requestAnimationFrame(tick);
    });
    v.pause();
    recorder.stop();
    await stopped;
    stream.getVideoTracks().forEach((t) => t.stop());
    setExporting(null);
    setPlaying(false);
    const blob = new Blob(chunks, { type: pick.mime.split(";")[0] });
    downloadBlob(blob, `${fileName || "video"}-edited.${pick.ext}`);
    setMsg({ tone: "ok", text: `Saved ${fileName || "video"}-edited.${pick.ext} (${(blob.size / 1e6).toFixed(1)} MB).` });
  }

  const fmt = (s: number) => `${Math.floor(s / 60)}:${(s % 60).toFixed(1).padStart(4, "0")}`;
  const busy = exporting !== null;

  if (!src) {
    return (
      <label className="glass flex min-h-[22rem] cursor-pointer flex-col items-center justify-center gap-4 border-dashed p-8 text-center">
        <svg width="44" height="44" viewBox="0 0 24 24" aria-hidden="true" className="text-gold-400">
          <path d="M4 6.5A2.5 2.5 0 0 1 6.5 4h7A2.5 2.5 0 0 1 16 6.5v11a2.5 2.5 0 0 1-2.5 2.5h-7A2.5 2.5 0 0 1 4 17.5v-11Z M16 10l4-2.5v9L16 14" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinejoin="round" />
        </svg>
        <span className="text-xl font-display">Choose a video to edit</span>
        <span className="max-w-sm text-sm text-mist">MP4, WebM or MOV from your phone or computer. It stays on your device — nothing is uploaded.</span>
        <span className="btn btn-gold">Choose video</span>
        <input type="file" accept="video/*" className="sr-only" onChange={(e) => onFile(e.target.files?.[0])} />
        {msg && <span className="text-sm text-bad">{msg.text}</span>}
      </label>
    );
  }

  return (
    <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_380px]">
      <div className="glass p-3 sm:p-4">
        <video
          ref={videoRef}
          src={src}
          playsInline
          preload="auto"
          className="pointer-events-none absolute h-px w-px opacity-0"
          onLoadedMetadata={(e) => {
            const v = e.currentTarget;
            setDur(v.duration);
            setStart(0);
            setEnd(v.duration);
            setDims([v.videoWidth, v.videoHeight]);
            v.currentTime = 0.01;
          }}
          onEnded={() => setPlaying(false)}
        />
        <div className="flex max-h-[70vh] justify-center overflow-hidden rounded-xl bg-black">
          <canvas ref={canvasRef} className="max-h-[70vh] w-auto max-w-full" aria-label="Edited video preview" />
        </div>
        <div className="mt-3 flex flex-wrap items-center gap-2">
          <button type="button" className="btn btn-gold btn-sm" onClick={togglePlay} disabled={busy}>{playing ? "Pause" : "Play"}</button>
          <input
            type="range" aria-label="Seek" min={0} max={dur || 0} step={0.05} value={time}
            className="min-w-0 flex-1 accent-[#c9a24a]" disabled={busy}
            onChange={(e) => { if (videoRef.current) videoRef.current.currentTime = +e.target.value; }}
          />
          <span className="kbd-code text-xs text-mist">{fmt(time)} / {fmt(dur)}</span>
        </div>
        <div className="mt-2 flex flex-wrap gap-2">
          <button type="button" className="btn btn-line btn-sm" onClick={snapshot} disabled={busy}>Save this frame as PNG</button>
          <label className="btn btn-line btn-sm cursor-pointer">
            Change video
            <input type="file" accept="video/*" className="sr-only" onChange={(e) => onFile(e.target.files?.[0])} />
          </label>
        </div>
        {busy && (
          <div className="mt-3" role="status" aria-live="polite">
            <div className="h-2 overflow-hidden rounded-full bg-navy-800"><div className="h-full bg-gold-500" style={{ width: `${Math.round((exporting || 0) * 100)}%` }} /></div>
            <p className="mt-1.5 text-sm text-mist">Exporting in real time… {Math.round((exporting || 0) * 100)}%. Keep this tab open.</p>
          </div>
        )}
        {msg && <p className={`mt-3 text-sm ${msg.tone === "ok" ? "text-ok" : "text-bad"}`} role="status">{msg.text}</p>}
      </div>

      <div className="glass space-y-5 p-5">
        <section>
          <h2 className="font-sans text-sm font-semibold text-ivory">Trim</h2>
          <div className="mt-2 space-y-2 text-sm text-mist">
            <label className="block">Start {fmt(start)}
              <input type="range" min={0} max={dur} step={0.05} value={start} disabled={busy} className="w-full accent-[#c9a24a]"
                onChange={(e) => { const s = Math.min(+e.target.value, end - 0.2); setStart(s); if (videoRef.current) videoRef.current.currentTime = s; }} />
            </label>
            <label className="block">End {fmt(end)}
              <input type="range" min={0} max={dur} step={0.05} value={end} disabled={busy} className="w-full accent-[#c9a24a]"
                onChange={(e) => { const s = Math.max(+e.target.value, start + 0.2); setEnd(s); if (videoRef.current) videoRef.current.currentTime = s; }} />
            </label>
            <p className="text-xs text-dusk">Clip length {fmt(Math.max(0, end - start) / speed)} at {speed}× speed</p>
          </div>
        </section>
        <section className="grid grid-cols-2 gap-3">
          <div className="field"><label htmlFor="ve-speed">Speed</label>
            <select id="ve-speed" className="input" value={speed} disabled={busy} onChange={(e) => setSpeed(+e.target.value)}>
              {[0.5, 0.75, 1, 1.25, 1.5, 2].map((s) => <option key={s} value={s}>{s}×</option>)}
            </select></div>
          <div className="field"><label htmlFor="ve-frame">Frame</label>
            <select id="ve-frame" className="input" value={frame} disabled={busy} onChange={(e) => setFrame(e.target.value as Frame)}>
              <option value="original">Original ({dims[0]}×{dims[1]})</option>
              <option value="9:16-fit">9:16 Reel, blurred sides</option>
              <option value="9:16-fill">9:16 Reel, crop to fill</option>
              <option value="1:1">1:1 Square</option>
              <option value="16:9">16:9 YouTube</option>
            </select></div>
        </section>
        <section>
          <div className="flex items-center justify-between">
            <h2 className="font-sans text-sm font-semibold text-ivory">Look</h2>
            <button type="button" className="btn btn-blue btn-sm" onClick={autoEnhance} disabled={busy}>Auto-enhance</button>
          </div>
          <div className="mt-2 flex flex-wrap gap-1.5">
            {Object.entries(LOOKS).map(([name, l]) => (
              <button key={name} type="button" className="btn btn-line btn-sm" disabled={busy} onClick={() => setLook(l)}>{name}</button>
            ))}
          </div>
          <div className="mt-3 space-y-1.5 text-sm text-mist">
            {(["brightness", "contrast", "saturate", "warmth"] as const).map((k) => (
              <label key={k} className="block capitalize">{k === "saturate" ? "Saturation" : k} {look[k]}%
                <input type="range" min={k === "saturate" ? 0 : k === "warmth" ? 0 : 50} max={k === "warmth" ? 60 : k === "saturate" ? 200 : 150}
                  value={look[k]} disabled={busy} className="w-full accent-[#c9a24a]" onChange={(e) => setLook({ ...look, [k]: +e.target.value, mono: false })} />
              </label>
            ))}
          </div>
        </section>
        <section>
          <h2 className="font-sans text-sm font-semibold text-ivory">Text on video</h2>
          <input className="input mt-2" placeholder="e.g. Day 1 of learning AI" value={text} maxLength={60} disabled={busy} onChange={(e) => setText(e.target.value)} aria-label="Text on video" />
          <div className="mt-2 grid grid-cols-3 gap-2">
            <select className="input" value={textPos} disabled={busy} onChange={(e) => setTextPos(e.target.value as "top")} aria-label="Text position">
              <option value="top">Top</option><option value="center">Middle</option><option value="bottom">Bottom</option>
            </select>
            <select className="input" value={textSize} disabled={busy} onChange={(e) => setTextSize(+e.target.value)} aria-label="Text size">
              <option value={4}>Small</option><option value={6}>Medium</option><option value={9}>Large</option>
            </select>
            <select className="input" value={textColor} disabled={busy} onChange={(e) => setTextColor(e.target.value)} aria-label="Text colour">
              <option value="#f6e9c2">Gold</option><option value="#ffffff">White</option><option value="#8fb0ff">Blue</option>
            </select>
          </div>
        </section>
        <label className="flex items-center gap-2.5 text-sm text-mist">
          <input type="checkbox" checked={mute} disabled={busy} onChange={(e) => setMute(e.target.checked)} className="h-4 w-4 accent-[#c9a24a]" />
          Remove sound
        </label>
        <button type="button" className="btn btn-gold w-full" onClick={exportVideo} disabled={busy}>
          {busy ? <><span className="spinner" /> Exporting…</> : "Export edited video"}
        </button>
        <p className="text-xs text-dusk">Everything runs on your device. Export takes as long as the clip plays.</p>
      </div>
    </div>
  );
}
