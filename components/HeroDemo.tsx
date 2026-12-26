"use client";
import { useEffect, useRef } from "react";
import { drawFrame, duration, SIZES, type CVOptions } from "@/lib/codevideo";

const DEMO: CVOptions = {
  mode: "code",
  title: "",
  filename: "agent.py",
  language: "python",
  code: `# A tiny research agent, typed live by Shri.ai
from shri import Agent, tools

agent = Agent(
    name="Researcher",
    goal="Find 3 sources and summarise them",
    tools=[tools.web_search, tools.notes],
)

for step in agent.plan():
    result = agent.run(step)
    print(step.title, "->", result.summary)`,
  steps: [],
  format: "16:9",
  theme: "midnight",
  speed: 34,
  credit: false,
  zoom: 1.5,
};

export function HeroDemo() {
  const ref = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    const canvas = ref.current;
    if (!canvas) return;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;
    const [W, H] = SIZES[DEMO.format];
    canvas.width = W;
    canvas.height = H;
    const total = duration(DEMO) + 1.5;
    const reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    let raf = 0;
    let start = 0;
    let visible = true;
    const io = new IntersectionObserver(([e]) => { visible = e.isIntersecting; });
    io.observe(canvas);
    const ready = document.fonts?.ready ?? Promise.resolve();
    ready.then(() => {
      if (reduce) { drawFrame(ctx, DEMO, total); return; }
      const loop = (now: number) => {
        if (!start) start = now;
        if (visible) drawFrame(ctx, DEMO, ((now - start) / 1000) % total);
        raf = requestAnimationFrame(loop);
      };
      raf = requestAnimationFrame(loop);
    });
    return () => { cancelAnimationFrame(raf); io.disconnect(); };
  }, []);
  return (
    <canvas
      ref={ref}
      className="block aspect-video w-full rounded-[1.1rem]"
      role="img"
      aria-label="Live preview: code being typed out as a video by the free code video generator"
    />
  );
}
