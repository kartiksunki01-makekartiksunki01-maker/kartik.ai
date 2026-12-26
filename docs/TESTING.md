# Testing report — Shri.ai

Date: 26 December 2026

## How it was tested

1. **Database logic** — the `shri_*` Postgres functions were called directly on the Supabase project (register, login, wrong password, premium check).
2. **End-to-end in a real browser** — headless Google Chrome (Puppeteer) drove the production build (`next build && next start`) on the same Supabase database. 42 checks passed out of 42.
3. **Live smoke test** — https://shriai-kartik.vercel.app after the Vercel deployment: every page, redirects, API protection and security headers.

Test users and the test admin used in step 2 were deleted afterwards. The database had 0 members, 0 payments and 0 admins when it was handed over.

## Required workflows

| # | Workflow | Result |
|---|---|---|
| 1 | Visitor uses Free Tools without registering (agent builder updates live; code/workflow video exported as MP4 ~390 KB; video editor loaded a clip, reframed to 9:16, added text and exported MP4) | ✅ Pass |
| 2 | Visitor picks the Paid Plan and registers (register page needs `?plan=premium`; weak password rejected; password show/hide works) | ✅ Pass |
| 3 | Unique User ID generated and shown (`SHRI-XXXXXXXX`, unique constraint in DB) | ✅ Pass |
| 4 | Pending ₹59 subscription created and shown on the dashboard | ✅ Pass |
| 5 | UPI checkout shows ₹59.00, UPI ID with copy button, `upi://pay?pa=7507393931@ybl&am=59.00&cu=INR…` button, and QR code | ✅ Pass |
| 6 | Admin verifies the payment → subscription becomes Active for 30 days; member sees "Payment verified" | ✅ Pass |
| 7 | Paid member opens Premium skills, roadmap exercises and sees Active + renewal date | ✅ Pass |
| 8 | Free visitor cannot open Premium (locked page, roadmap exercises hidden, dashboard redirects to login, payment API returns 401) | ✅ Pass |
| 9 | Unverified payment does not unlock Premium (UTR submitted → "Awaiting verification", Premium still locked; invalid UTR rejected) | ✅ Pass |
| 10 | Admin manages users and subscriptions securely (admin page shows no data without login, admin API 401 without session, forged admin cookie rejected, search by mobile, verify, suspend) | ✅ Pass |

## Extra checks

- Duplicate UTR blocked (`DUPLICATE_REF`).
- Suspending a member ends their session and removes Premium.
- Cross-site POST without a matching `Origin` header is rejected (`BAD_ORIGIN`).
- Phone layout (390 px) has no horizontal scrolling; mobile menu opens; home page has no console errors.
- Live security headers: HSTS, `X-Frame-Options: DENY`, `X-Content-Type-Options: nosniff`, `Referrer-Policy`.

## Bugs found and fixed during testing

- Admin setup failed because Supabase blocks `DELETE` without `WHERE` through the API. Fixed in `supabase/migrations/0002_safe_delete.sql`.
- Hero preview text was too small on large screens. Added a zoom option to the video renderer.

## Known limits (by design)

- The free tools run in the browser and do not call an AI model API. "Auto-enhance" measures the frame and corrects colour; it is not generative AI.
- Video export records in real time (a 20-second clip takes about 20 seconds). Works in Chrome on Android, Windows and Mac. Safari may not export.
- UPI payments are verified manually by the admin (no payment gateway). This is why Premium never unlocks from the browser alone.
- Course files are added later by pasting public links in Admin → Settings.
