# Shri.ai — Premium AI Tools & Agentic Skills Platform

Live site: **https://raceorise.vercel.app** · Admin: **https://raceorise.vercel.app/kartik**


Built with Next.js 16 (TypeScript, Tailwind CSS 4), Supabase Postgres (free plan) and Vercel.

## What's inside

| Area | Pages |
| --- | --- |
| Free (no account) | `/`, `/tools`, `/tools/video-generation`, `/tools/agent-builder`, `/tools/video-editor` |
| Paid journey | `/pricing` → `/register?plan=premium` → `/checkout` → `/payment-status` → `/dashboard`, `/premium`, `/roadmap` |
| Admin | `/kartik` |
| Info | `/privacy`, `/terms`, `/contact`, `/login` |

### Free tools (all run in the browser, nothing is uploaded)
- **Video generation for coding & workflows** – types out code with syntax colours, or animates a list of steps, and records an MP4/WebM with `canvas.captureStream()` + `MediaRecorder`. No AI-video subscription needed.
- **AI agent creation** – builds a system prompt + JSON blueprint for Claude, ChatGPT, Gemini or open-source models. Copy, download, or open directly in Claude/ChatGPT.
- **AI video editing** – trim, speed, 9:16/1:1/16:9 reframing (with blurred sides), colour looks, auto-enhance (measures the frame's brightness/contrast), text overlay, mute, PNG frame export, video export.

> The free tools do not call any AI model API. "Auto-enhance" is a measured colour correction, not a generative model.

### Paid plan (₹59 / month)
1. User picks Premium → registers (name, mobile, email optional/required, password).
2. Database creates a unique User ID (`SHRI-XXXXXXXX`), a **pending** subscription and a **pending** payment.
3. Checkout shows the amount, UPI ID `7507393931@ybl` (copy button), a UPI intent button (`upi://pay?...`) and a QR code.
4. User pays and enters the 12-digit UPI reference (UTR).
5. **Admin verifies** the UTR at `/kartik` → subscription becomes active for 30 days.
   Nothing the browser sends can activate Premium.

Payment statuses: `pending`, `successful`, `failed`, `expired` (unpaid checkouts expire after 48 h).

## How the database is kept small and safe

- 9 small tables live in a private `app` schema that the public API **cannot see** (`members`, `subscriptions`, `payments`, `sessions`, `admins`, `admin_setup`, `settings`, `messages`, `rate_limits`).
- The website talks to the database only through `shri_*` Postgres functions (`supabase/migrations/0001_init.sql`).
- Passwords: bcrypt (`pgcrypto`), cost 10 for members, 12 for admins. Session tokens are random 256-bit values stored only as SHA-256 hashes, sent to the browser in `httpOnly` cookies.
- Admin actions re-check the admin session inside the database.
- Rate limits on register, login, admin login, payment submit and contact form.
- Duplicate protection: each UTR can be used once; only one open payment per member.
- No Supabase Auth, Storage or Edge Functions are used, so it fits comfortably in the free plan.

## Environment variables

See `.env.example`. Two values, both server-only:

```
SUPABASE_URL=https://YOUR-PROJECT-REF.supabase.co
SUPABASE_PUBLISHABLE_KEY=sb_publishable_...
```

## Run locally

```bash
npm install
cp .env.example .env.local   # fill in the two values
npm run dev                  # http://localhost:3000
```

## Database setup (only for a new Supabase project)

Supabase → SQL Editor → paste `supabase/migrations/0001_init.sql` → Run.

To allow the first admin account, insert a one-time setup code hash (replace `YOUR-CODE`):

```sql
insert into app.admin_setup(code_hash, expires_at)
values (encode(extensions.digest('YOUR-CODE','sha256'),'hex'), now() + interval '7 days');
```

Then open `/kartik`, enter the code, and choose your own username and password. The code is deleted after use.

## Deploy

Vercel project: `shriai` (team Kartik). Region `dub1`, next to the Supabase database in eu-west-1.

The first deployment was uploaded directly because the Vercel account is not yet connected to GitHub.
To get automatic deploys on every push: Vercel → Account Settings → Authentication → connect GitHub,
then Project `shriai` → Settings → Git → connect `kartik.ai`.

Testing report: `docs/TESTING.md`.

## Adding course files

Admin → Settings → Course files. Paste a public `https://` link (for example Google Drive, "Anyone with the link") for the free course and each Premium skill. Paid links are only returned to members with an active subscription.

## Android app (`android/`)

A small WebView app for the public site (`/kartik` is not opened inside it). The built file is
`downloads/RaceOrRise.apk`; the "Download Android app" button links to it on GitHub.

Rebuild with `KEYSTORE=... KEYPASS=... android/build.sh`. Use the same keystore every time,
and raise `versionCode` in the manifest, or phones will refuse the update. Never commit the keystore.

## Forgot password

`/forgot` emails a 6-digit code (10 minutes, 5 tries). Set `GMAIL_USER`, `GMAIL_APP_PASSWORD` and
`RESET_SERVER_SECRET` on Vercel, then redeploy. Members without an email: Admin → Users → Reset password.
