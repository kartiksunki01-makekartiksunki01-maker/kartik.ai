export const PREMIUM_SKILLS = [
  {
    key: "skill_01",
    title: "Video Generation",
    summary: "Advanced video generation: plan, script, render and polish videos with AI-assisted workflows.",
  },
  {
    key: "skill_02",
    title: "Video Editing",
    summary: "Advanced AI-assisted editing: cuts, captions, colour, sound and exports for every platform.",
  },
  {
    key: "skill_03",
    title: "Claude Code / Coder",
    summary: "Work with Claude Code and coding assistants, and build agentic development workflows.",
  },
  {
    key: "skill_04",
    title: "Open-Source AI Models",
    summary: "Run, compare and fine-tune open-source models with the tools developers actually use.",
  },
  {
    key: "skill_05",
    title: "SI Roadmap",
    summary: "A structured path towards Super Intelligence research, with exercises and hands-on projects.",
  },
] as const;

export type SkillKey = (typeof PREMIUM_SKILLS)[number]["key"];

export const ROADMAP = [
  {
    title: "Foundations",
    outline: "Python, the maths behind machine learning, and how language models read text.",
    exercises: [
      "Count tokens for five different texts with a tokenizer and compare English vs Hindi.",
      "Write softmax and scaled dot-product attention from scratch in NumPy.",
      "Explain embeddings to a friend using a 2-D plot you make yourself.",
    ],
    project: "Train a tiny character-level language model on a text file of your choice.",
  },
  {
    title: "Prompting and tool use",
    outline: "System prompts, structured output, tool calling and measuring prompt quality.",
    exercises: [
      "Write a prompt that returns valid JSON for 20 test inputs, then score it.",
      "Rewrite one prompt three ways and keep the version that wins on your tests.",
      "Connect a model to a calculator tool and log every tool call.",
    ],
    project: "A command-line assistant that uses two tools: file search and a calculator.",
  },
  {
    title: "Agentic workflows",
    outline: "Planning loops, memory, retrieval over your own data, and agents like Claude Code.",
    exercises: [
      "Build retrieval (RAG) over your own notes and test it with 15 questions.",
      "Use Claude Code to add tests to a small repository, then review every change.",
      "Design an agent's stop conditions so it cannot loop forever.",
    ],
    project: "A research agent that searches, summarises and cites its sources.",
  },
  {
    title: "Open-source models",
    outline: "Running models locally, quantisation, comparing models and LoRA fine-tuning.",
    exercises: [
      "Run a quantised model locally with llama.cpp or Ollama and measure tokens per second.",
      "Compare two open models on the evaluation set you built in stage 2.",
      "Prepare a clean instruction dataset of 200 examples.",
    ],
    project: "Fine-tune a small open model with LoRA on a niche dataset (a free GPU notebook works).",
  },
  {
    title: "Multimodal and media",
    outline: "Speech-to-text, voice, image and video pipelines, and automating them end to end.",
    exercises: [
      "Transcribe a video with Whisper and remove silences automatically with ffmpeg.",
      "Generate captions with word-level timing and burn them into a clip.",
      "Batch-render three formats (16:9, 9:16, 1:1) from one source.",
    ],
    project: "An automated short-video pipeline: script, voice, captions and final render.",
  },
  {
    title: "Systems, safety and evaluation",
    outline: "Evals, red-teaming, alignment basics, monitoring, cost and reliability.",
    exercises: [
      "Write 30 adversarial prompts for your agent and fix every failure you find.",
      "Add logging and a cost report to one of your projects.",
      "Read one alignment paper and write a one-page summary.",
    ],
    project: "Deploy your agent with rate limits, logs and a small evaluation dashboard.",
  },
  {
    title: "Research frontier",
    outline: "Reading papers on scaling, RLHF and interpretability, and reproducing results.",
    exercises: [
      "Summarise one research paper every week for a month.",
      "Re-run a small published experiment and compare your numbers.",
      "Present one idea from a paper in a 5-minute video.",
    ],
    project: "Publish a write-up that reproduces a small result and explains what you learned.",
  },
];
