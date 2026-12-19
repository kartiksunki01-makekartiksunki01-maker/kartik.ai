# Karthik AI

All your AIs in one place: chat with Claude, ChatGPT, Gemini, DeepSeek, OpenRouter models, local Ollama models or any OpenAI-compatible server, switch models in the middle of a chat, and create images and videos.

It is a plain HTML/CSS/JavaScript web app with no build step and no server of its own. Everything (chats, images, clips, keys) stays in your browser.

## Run it

```bash
python3 -m http.server 8080 --bind 127.0.0.1
```

Then open **http://localhost:8080**. Use `localhost`, not `127.0.0.1`: Google's sign-in guide lists `http://localhost` for local testing, and each address keeps its own saved data.

Any static host works too (GitHub Pages, Netlify, Cloudflare Pages…). Use HTTPS, and add that address to your Google OAuth client if you use Google sign-in.

## What's inside

| Section | What it does |
|---|---|
| **Chat** | Streaming chat with every connected AI. Switch the model at any time. A **+** button adds files, photos, videos (frames are sampled), audio or the camera. Also voice typing, ✨ Magic Prompt, personas, skills, live preview of HTML code in a locked sandbox, "Ask another AI", and **AI Council** (2–4 AIs answer, then one writes the best combined answer). |
| **Image Studio** | Text-to-image with OpenAI and Gemini / Imagen models, AI edits of an image, a gallery, and an editor (crop, filters, text). |
| **Video Studio** | AI video with Gemini Omni Flash (text, image or video to video, 3–15 s) and Veo models your key can see. Plus a browser video editor: trim, speed, reframe to 9:16 / 1:1 / 4:5 with blur fill, looks, titles, fades, volume, snapshots, AI titles & captions, and export to MP4 (or WebM where the browser can't record MP4). Editing never uploads your video. |
| **Prompts & Skills** | A prompt library with `{{variables}}`, expert skills you can switch on, personas, and Magic Prompt. |
| **Agents & Apps** | Copy-ready commands for free open-source coding agents (DeepSeek Harness `dsh web`, OpenCode, Pi, Aider, Qwen Code, Kilo Code, Goose, Codex CLI) and links to the official apps (Claude Code, Gemini CLI, Google Flow…). |
| **Usage & Limits** | Requests, tokens, images and videos per AI, a 14-day chart, your own daily / monthly limits, and cost estimates from prices you enter. |
| **Sign in** | Sign in instead of copying keys (see below). |
| **Connections** | API keys for every provider, sign-up links, settings, privacy, backup. |

## Connecting your AIs

### Plus / Pro plans: please read

Claude Pro, ChatGPT Plus / Pro and Gemini app plans work only in the companies' own apps; other apps can't sign in with them. Apps like this one use the **APIs**, which are billed separately. Sources: [Anthropic](https://support.claude.com/en/articles/9876003), [OpenAI](https://help.openai.com/en/articles/8156019), [Google](https://ai.google.dev/gemini-api/terms).

Your plans still work in the official apps and tools; the Sign in page links to them.

### Option A: API keys (Connections)

Paste a key from [Claude Console](https://platform.claude.com/settings/keys), [OpenAI](https://platform.openai.com/api-keys), [Google AI Studio](https://aistudio.google.com/apikey) (has a free tier), [DeepSeek](https://platform.deepseek.com/api_keys) or [OpenRouter](https://openrouter.ai/keys). Each key is sent only to that company's official API.

### Option B: Sign in (Sign in page)

- **OpenRouter, one sign-in, no key to copy.** You sign in on OpenRouter's page and it sends you back with a code. Karthik AI swaps the code for a key using [OAuth PKCE](https://openrouter.ai/docs/use-cases/oauth-pkce). That key can call Claude, GPT, Gemini and many other models, billed to your OpenRouter credits (some models are free). You can set a spending limit and an expiry on the key. OpenRouter's docs advise against keeping keys in browser storage, but with no server Karthik AI has nowhere else to keep it, so use a limit and an expiry.
- **Sign in with Google.** This shows your Google profile in the app. Google requires every app to have its own OAuth Client ID, so you create a free one once:
  1. [Create a Google Cloud project](https://console.cloud.google.com/projectcreate).
  2. In [Google Auth platform](https://console.cloud.google.com/auth/overview), choose user type **External**, then add yourself under **Audience → Test users**.
  3. Under [Clients](https://console.cloud.google.com/auth/clients), choose **Create client → Web application**. Add your address (for example `http://localhost:8080` and `http://localhost`) to *Authorized JavaScript origins*.
  4. Paste the Client ID on the Sign in page.
- **Gemini with your Google account (no API key).** In the same project, turn on the [Generative Language API](https://console.cloud.google.com/apis/library/generativelanguage.googleapis.com). Then press *Connect Gemini with Google*. This uses the scopes from [Google's Gemini OAuth guide](https://aistudio.google.com/docs/oauth) (`cloud-platform` and `generative-language.retriever`).
  - `cloud-platform` is a broad scope, so only use your own Client ID, in Testing mode.
  - The token lasts about an hour. When it runs out, the next Gemini request asks you to tap once to renew it.
  - A Gemini API key, if you also saved one, is used first.

## Good to know

- **Video.** OpenAI's Sora video API was shut down on 24 Sept 2026 and the Veo 3.1 Preview models on 22 Oct 2026. Karthik AI therefore defaults to Gemini Omni Flash and also lists any Veo model your key can see.
- **Google Flow** has no public API. Karthik AI opens it in a new tab and writes Flow-ready prompts for you.
- **Coding agents** (`dsh`, `opencode`, `aider`…) run in your terminal. A web page can't start programs on your computer, so the Agents page gives you the commands to copy. `dsh web` serves a browser UI at http://127.0.0.1:3080, and Karthik AI can check whether it is running.
- **Ollama.** Start Ollama with `OLLAMA_ORIGINS` set to this page's address (the exact command is on its card) so the browser is allowed to reach it.
- **Custom endpoints** must be `https://` or `localhost` (the page's security policy blocks other plain-`http` addresses), and the server must allow browser (CORS) requests.

## Privacy

- No Karthik AI server, no tracking, no analytics.
- API keys and sign-in tokens stay in this browser. Keys are sent only to their provider; Google sign-in tokens are kept for the tab session only.
- Chats, images and clips live in IndexedDB. Backups (Connections → Backup) never include keys.
- Code written by an AI runs only inside a sandboxed preview frame that can't read your keys or chats.

## Files

```
index.html            app shell and page security policy (CSP)
css/styles.css        dark / light theme, responsive layout
js/boot.js            theme before first paint; referrer policy for Google sign-in on localhost
js/util.js            helpers: toasts, dialogs, files
js/icons.js           inline SVG icons
js/store.js           settings, keys, IndexedDB
js/providers.js       Anthropic, OpenAI, Gemini, OpenAI-compatible adapters; image and video generation
js/chat.js            chat, model picker, AI Council
js/attachments.js     the + menu: files, photos, video frames, camera, audio
js/studio.js          Image Studio
js/video.js           Video Studio and video editor
js/prompts.js         prompts, skills, personas, Magic Prompt
js/hub.js             Agents & Apps
js/usage.js           Usage & Limits
js/auth.js            Sign in page: OpenRouter PKCE, Google sign-in, Gemini OAuth
js/settings.js        Connections and settings
js/app.js             router, command palette (Ctrl/⌘ + K), start-up
sw.js                 offline app shell
preview.html          sandboxed code preview
```
