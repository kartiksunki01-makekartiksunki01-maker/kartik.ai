"use client";
import { useEffect, useMemo, useState } from "react";
import { copyText, downloadBlob } from "@/lib/client";

type Agent = {
  name: string;
  purpose: string;
  audience: string;
  model: string;
  tone: string;
  language: string;
  tools: string[];
  steps: string[];
  rules: string;
  output: string;
  example: string;
};

const TOOLS = ["Web search", "Read files & documents", "Write and run code", "Create images", "Calendar & email", "Remember past chats", "Spreadsheets & data", "Call an API"];

const TEMPLATES: Record<string, Agent> = {
  "YouTube script writer": {
    name: "Script Sage", purpose: "Write engaging YouTube video scripts from a topic, with a strong hook and clear structure.",
    audience: "Indian YouTube viewers aged 18–35", model: "Claude", tone: "Energetic", language: "Hinglish",
    tools: ["Web search"], steps: ["Ask for the topic, video length and target viewer", "Research 3 key facts and note the sources", "Write a 10-second hook", "Write the script in scenes with B-roll ideas", "End with a call to action and 5 title ideas"],
    rules: "Never invent facts or numbers\nMark anything uncertain with [check]\nKeep sentences short and spoken", output: "Script with scene headings", example: "",
  },
  "Coding assistant": {
    name: "Code Buddy", purpose: "Help beginners write, fix and understand code step by step.",
    audience: "Beginner programmers", model: "Claude", tone: "Patient teacher", language: "English",
    tools: ["Write and run code", "Read files & documents"], steps: ["Restate the problem in one line", "Ask for the error message or code if missing", "Explain the cause in plain words", "Give the fixed code", "Suggest one way to test it"],
    rules: "Explain every change you make\nPrefer simple solutions over clever ones\nNever share secrets or API keys in code", output: "Markdown with code blocks", example: "",
  },
  "WhatsApp support agent": {
    name: "Help Desk", purpose: "Answer customer questions about orders, delivery and payments for a small business.",
    audience: "Customers messaging on WhatsApp", model: "ChatGPT", tone: "Friendly", language: "Hinglish",
    tools: ["Spreadsheets & data"], steps: ["Greet and ask for the order number", "Look up the order status", "Answer in 2–3 short lines", "Offer a human handover if the customer is unhappy"],
    rules: "Never promise refunds without approval\nNever ask for card numbers or OTPs\nKeep replies under 60 words", output: "Short chat replies", example: "",
  },
  "Study tutor": {
    name: "Guru", purpose: "Teach any school or college topic with examples and quick quizzes.",
    audience: "Students", model: "Gemini", tone: "Encouraging", language: "Hindi",
    tools: [], steps: ["Ask what the student already knows", "Explain the idea with one everyday example", "Check understanding with 3 quiz questions", "Correct mistakes gently and summarise"],
    rules: "Do not give homework answers directly; guide the student\nUse simple words", output: "Bullet points", example: "",
  },
};

const EMPTY: Agent = { name: "", purpose: "", audience: "", model: "Claude", tone: "Friendly", language: "English", tools: [], steps: [""], rules: "", output: "Markdown", example: "" };
const KEY = "shri.agent-builder.v1";

function buildPrompt(a: Agent): string {
  const lines: string[] = [];
  lines.push(`# ${a.name || "Untitled agent"}`, "");
  lines.push(`You are ${a.name || "an AI agent"}. ${a.purpose || ""}`.trim(), "");
  if (a.audience) lines.push(`You work for: ${a.audience}.`);
  lines.push(`Tone: ${a.tone}. Reply in ${a.language}.`, "");
  if (a.tools.length) {
    lines.push("## Tools you may use");
    a.tools.forEach((t) => lines.push(`- ${t}`));
    lines.push("");
  }
  const steps = a.steps.map((s) => s.trim()).filter(Boolean);
  if (steps.length) {
    lines.push("## How you work");
    steps.forEach((s, i) => lines.push(`${i + 1}. ${s}`));
    lines.push("");
  }
  const rules = a.rules.split("\n").map((r) => r.trim()).filter(Boolean);
  if (rules.length) {
    lines.push("## Rules");
    rules.forEach((r) => lines.push(`- ${r}`));
    lines.push("");
  }
  lines.push("## Output format", a.output, "");
  if (a.example.trim()) lines.push("## Example", a.example.trim(), "");
  lines.push("If a request is unclear, ask one short question before you start.");
  return lines.join("\n");
}

function buildJson(a: Agent) {
  return {
    schema: "shri.agent/v1",
    name: a.name,
    purpose: a.purpose,
    audience: a.audience,
    target_model: a.model,
    style: { tone: a.tone, language: a.language },
    tools: a.tools,
    workflow: a.steps.map((s) => s.trim()).filter(Boolean).map((s, i) => ({ step: i + 1, action: s })),
    rules: a.rules.split("\n").map((r) => r.trim()).filter(Boolean),
    output_format: a.output,
    example: a.example.trim() || undefined,
    system_prompt: buildPrompt(a),
  };
}

export function AgentBuilder() {
  const [a, setA] = useState<Agent>(TEMPLATES["YouTube script writer"]);
  const [tab, setTab] = useState<"prompt" | "json">("prompt");
  const [toast, setToast] = useState("");

  useEffect(() => {
    Promise.resolve().then(() => {
      try {
        const saved = localStorage.getItem(KEY);
        if (saved) setA({ ...EMPTY, ...JSON.parse(saved) });
      } catch { /* storage unavailable */ }
    });
  }, []);
  useEffect(() => {
    const id = setTimeout(() => { try { localStorage.setItem(KEY, JSON.stringify(a)); } catch { /* ignore */ } }, 400);
    return () => clearTimeout(id);
  }, [a]);
  useEffect(() => { if (!toast) return; const id = setTimeout(() => setToast(""), 2400); return () => clearTimeout(id); }, [toast]);

  const prompt = useMemo(() => buildPrompt(a), [a]);
  const json = useMemo(() => JSON.stringify(buildJson(a), null, 2), [a]);
  const slug = (a.name || "agent").toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "") || "agent";
  const tooLong = prompt.length > 6000;
  const set = <K extends keyof Agent>(k: K, v: Agent[K]) => setA((p) => ({ ...p, [k]: v }));
  const moveStep = (i: number, d: -1 | 1) => setA((p) => {
    const s = [...p.steps]; const j = i + d;
    if (j < 0 || j >= s.length) return p;
    [s[i], s[j]] = [s[j], s[i]];
    return { ...p, steps: s };
  });

  return (
    <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_minmax(0,1fr)]">
      <form className="glass space-y-5 p-5 sm:p-6" onSubmit={(e) => e.preventDefault()}>
        <div>
          <p className="text-sm font-semibold text-mist">Start from a template</p>
          <div className="mt-2 flex flex-wrap gap-2">
            {Object.keys(TEMPLATES).map((t) => (
              <button key={t} type="button" className="btn btn-line btn-sm" onClick={() => setA(TEMPLATES[t])}>{t}</button>
            ))}
            <button type="button" className="btn btn-line btn-sm" onClick={() => setA(EMPTY)}>Blank</button>
          </div>
        </div>
        <div className="grid gap-4 sm:grid-cols-2">
          <div className="field"><label htmlFor="ab-name">Agent name</label>
            <input id="ab-name" className="input" value={a.name} maxLength={40} onChange={(e) => set("name", e.target.value)} placeholder="e.g. Script Sage" /></div>
          <div className="field"><label htmlFor="ab-model">Made for</label>
            <select id="ab-model" className="input" value={a.model} onChange={(e) => set("model", e.target.value)}>
              {["Claude", "ChatGPT", "Gemini", "Open-source model (Llama, Qwen, Mistral)", "Any model"].map((m) => <option key={m}>{m}</option>)}
            </select></div>
        </div>
        <div className="field"><label htmlFor="ab-purpose">What should it do?</label>
          <textarea id="ab-purpose" className="input" value={a.purpose} maxLength={400} onChange={(e) => set("purpose", e.target.value)} placeholder="One or two sentences about the job" /></div>
        <div className="grid gap-4 sm:grid-cols-3">
          <div className="field sm:col-span-3"><label htmlFor="ab-aud">Who is it for?</label>
            <input id="ab-aud" className="input" value={a.audience} maxLength={120} onChange={(e) => set("audience", e.target.value)} /></div>
          <div className="field"><label htmlFor="ab-tone">Tone</label>
            <select id="ab-tone" className="input" value={a.tone} onChange={(e) => set("tone", e.target.value)}>
              {["Friendly", "Professional", "Concise", "Energetic", "Patient teacher", "Encouraging"].map((m) => <option key={m}>{m}</option>)}
            </select></div>
          <div className="field"><label htmlFor="ab-lang">Language</label>
            <select id="ab-lang" className="input" value={a.language} onChange={(e) => set("language", e.target.value)}>
              {["English", "Hindi", "Hinglish", "Marathi", "Same as the user"].map((m) => <option key={m}>{m}</option>)}
            </select></div>
          <div className="field"><label htmlFor="ab-out">Output</label>
            <select id="ab-out" className="input" value={a.output} onChange={(e) => set("output", e.target.value)}>
              {["Markdown", "Bullet points", "Short chat replies", "Script with scene headings", "Markdown with code blocks", "JSON", "Table"].map((m) => <option key={m}>{m}</option>)}
            </select></div>
        </div>
        <fieldset>
          <legend className="mb-2 text-sm font-semibold text-mist">Tools it can use</legend>
          <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
            {TOOLS.map((t) => (
              <label key={t} className="flex items-center gap-2.5 rounded-lg border border-line px-3 py-2 text-sm">
                <input type="checkbox" className="h-4 w-4 accent-[#c9a24a]" checked={a.tools.includes(t)}
                  onChange={(e) => set("tools", e.target.checked ? [...a.tools, t] : a.tools.filter((x) => x !== t))} />
                {t}
              </label>
            ))}
          </div>
        </fieldset>
        <fieldset>
          <legend className="mb-2 text-sm font-semibold text-mist">Workflow steps, in order</legend>
          <ol className="space-y-2">
            {a.steps.map((s, i) => (
              <li key={i} className="flex items-center gap-2">
                <span className="w-6 shrink-0 text-right text-sm text-dusk">{i + 1}.</span>
                <input className="input" value={s} maxLength={160} aria-label={`Step ${i + 1}`}
                  onChange={(e) => set("steps", a.steps.map((x, j) => (j === i ? e.target.value : x)))} />
                <button type="button" className="btn btn-line btn-sm px-2.5" aria-label={`Move step ${i + 1} up`} onClick={() => moveStep(i, -1)} disabled={i === 0}>↑</button>
                <button type="button" className="btn btn-line btn-sm px-2.5" aria-label={`Move step ${i + 1} down`} onClick={() => moveStep(i, 1)} disabled={i === a.steps.length - 1}>↓</button>
                <button type="button" className="btn btn-line btn-sm px-2.5" aria-label={`Remove step ${i + 1}`} onClick={() => set("steps", a.steps.filter((_, j) => j !== i))} disabled={a.steps.length === 1}>✕</button>
              </li>
            ))}
          </ol>
          <button type="button" className="btn btn-line btn-sm mt-2" onClick={() => set("steps", [...a.steps, ""])} disabled={a.steps.length >= 12}>Add step</button>
        </fieldset>
        <div className="field"><label htmlFor="ab-rules">Rules (one per line)</label>
          <textarea id="ab-rules" className="input" value={a.rules} maxLength={1200} onChange={(e) => set("rules", e.target.value)} placeholder="e.g. Never share personal data" /></div>
        <div className="field"><label htmlFor="ab-ex">Example conversation (optional)</label>
          <textarea id="ab-ex" className="input" value={a.example} maxLength={1200} onChange={(e) => set("example", e.target.value)} placeholder={"User: ...\nAgent: ..."} /></div>
        <p className="text-xs text-dusk">Your draft is saved on this device automatically.</p>
      </form>

      <div className="lg:sticky lg:top-24 lg:self-start">
        <div className="glass p-5 sm:p-6">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex gap-1 rounded-full border border-line p-1" role="tablist" aria-label="Output type">
              {(["prompt", "json"] as const).map((t) => (
                <button key={t} type="button" role="tab" aria-selected={tab === t} onClick={() => setTab(t)}
                  className={`rounded-full px-4 py-1.5 text-sm font-semibold ${tab === t ? "bg-gold-500 text-[#1a1408]" : "text-mist"}`}>
                  {t === "prompt" ? "System prompt" : "Agent JSON"}
                </button>
              ))}
            </div>
            <span className="text-xs text-dusk">{(tab === "prompt" ? prompt : json).length} characters</span>
          </div>
          <pre className="kbd-code mt-4 max-h-[28rem] overflow-auto whitespace-pre-wrap rounded-xl border border-line bg-night/80 p-4 text-[0.82rem] leading-relaxed text-ivory">{tab === "prompt" ? prompt : json}</pre>
          <div className="mt-4 grid grid-cols-2 gap-2">
            <button type="button" className="btn btn-gold btn-sm" onClick={async () => setToast((await copyText(tab === "prompt" ? prompt : json)) ? "Copied" : "Copy failed — select the text and copy it")}>Copy</button>
            <button type="button" className="btn btn-line btn-sm" onClick={() => {
              if (tab === "prompt") downloadBlob(new Blob([prompt], { type: "text/markdown" }), `${slug}.md`);
              else downloadBlob(new Blob([json], { type: "application/json" }), `${slug}.json`);
              setToast("Downloaded");
            }}>Download {tab === "prompt" ? ".md" : ".json"}</button>
            <a className={`btn btn-line btn-sm ${tooLong ? "pointer-events-none opacity-50" : ""}`} aria-disabled={tooLong}
              href={`https://claude.ai/new?q=${encodeURIComponent(prompt)}`} target="_blank" rel="noopener noreferrer">Open in Claude</a>
            <a className={`btn btn-line btn-sm ${tooLong ? "pointer-events-none opacity-50" : ""}`} aria-disabled={tooLong}
              href={`https://chatgpt.com/?q=${encodeURIComponent(prompt)}`} target="_blank" rel="noopener noreferrer">Open in ChatGPT</a>
          </div>
          {tooLong && <p className="mt-2 text-xs text-warn">The prompt is too long to send in a link. Copy it instead.</p>}
          <p className="mt-3 min-h-5 text-sm text-ok" role="status" aria-live="polite">{toast}</p>
        </div>
      </div>
    </div>
  );
}
