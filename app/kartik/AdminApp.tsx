"use client";
import { useCallback, useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { postJSON, copyText } from "@/lib/client";
import { fmtDate, fmtDateTime } from "@/lib/format";

type Overview = { members: number; active: number; to_review: number; awaiting_payment: number; revenue_inr: number; unread_messages: number };
type PaymentRow = { id: string; amount_inr: number; upi_ref: string | null; status: string; note: string | null; created_at: string; submitted_at: string | null; verified_at: string | null; user_code: string; full_name: string; mobile: string };
type MemberRow = { id: string; user_code: string; full_name: string; mobile: string; email: string | null; status: string; created_at: string; sub_status: string; start_at: string | null; end_at: string | null; last_payment: string | null };
type Message = { id: number; name: string; contact: string; message: string; is_read: boolean; created_at: string };
type Settings = Record<string, Record<string, string | number>>;

const TABS = ["Overview", "Verify payments", "Users", "Payment history", "Settings", "Messages"] as const;
type Tab = (typeof TABS)[number];

function Chip({ s }: { s: string }) {
  const cls = s === "active" || s === "successful" ? "chip-ok" : s === "pending" || s === "review" ? "chip-warn" : s === "failed" || s === "suspended" ? "chip-bad" : "chip-mute";
  return <span className={`chip ${cls}`}>{s === "review" ? "to verify" : s}</span>;
}

export function AdminApp() {
  const router = useRouter();
  const [tab, setTab] = useState<Tab>("Overview");
  const [toast, setToast] = useState<{ ok: boolean; text: string } | null>(null);
  const [overview, setOverview] = useState<Overview | null>(null);

  const call = useCallback(async (body: Record<string, unknown>) => {
    const r = await postJSON("/api/admin", body);
    if (!r.ok && r.error === "UNAUTHORIZED") router.refresh();
    return r;
  }, [router]);

  const notify = useCallback((ok: boolean, text: string) => {
    setToast({ ok, text });
    setTimeout(() => setToast(null), 3500);
  }, []);

  const [ovKey, setOvKey] = useState(0);
  const loadOverview = useCallback(() => setOvKey((k) => k + 1), []);
  useEffect(() => {
    let live = true;
    call({ action: "overview" }).then((r) => { if (live && r.ok) setOverview(r as unknown as Overview); });
    return () => { live = false; };
  }, [call, tab, ovKey]);

  return (
    <div className="wrap py-10">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <h1 className="text-4xl">Admin dashboard</h1>
        <button type="button" className="btn btn-line btn-sm" onClick={async () => { await call({ action: "logout" }); router.refresh(); }}>Log out</button>
      </div>
      <nav className="mt-6 flex gap-1 overflow-x-auto rounded-full border border-line p-1" aria-label="Admin sections">
        {TABS.map((t) => (
          <button key={t} type="button" onClick={() => setTab(t)} aria-current={tab === t ? "page" : undefined}
            className={`shrink-0 rounded-full px-4 py-2 text-sm font-semibold ${tab === t ? "bg-gold-500 text-[#1a1408]" : "text-mist hover:text-ivory"}`}>
            {t}
            {t === "Verify payments" && overview?.to_review ? <span className="ml-1.5 rounded-full bg-bad px-1.5 text-xs text-white">{overview.to_review}</span> : null}
            {t === "Messages" && overview?.unread_messages ? <span className="ml-1.5 rounded-full bg-volt-500 px-1.5 text-xs text-white">{overview.unread_messages}</span> : null}
          </button>
        ))}
      </nav>
      {toast && <div className={`toast-in fixed bottom-6 right-6 z-50 rounded-xl border px-4 py-3 text-sm ${toast.ok ? "border-ok/40 bg-[#0f2a20] text-[#c9f2dd]" : "border-bad/40 bg-[#2a1210] text-[#ffd6d0]"}`} role="status">{toast.text}</div>}
      <div className="mt-8">
        {tab === "Overview" && <OverviewTab o={overview} go={setTab} />}
        {tab === "Verify payments" && <PaymentsTab call={call} notify={notify} review onChange={loadOverview} />}
        {tab === "Users" && <UsersTab call={call} notify={notify} />}
        {tab === "Payment history" && <PaymentsTab call={call} notify={notify} onChange={loadOverview} />}
        {tab === "Settings" && <SettingsTab call={call} notify={notify} />}
        {tab === "Messages" && <MessagesTab call={call} onChange={loadOverview} />}
      </div>
    </div>
  );
}

type Call = (b: Record<string, unknown>) => Promise<{ ok: boolean; message?: string; [k: string]: unknown }>;
type Notify = (ok: boolean, text: string) => void;

function OverviewTab({ o, go }: { o: Overview | null; go: (t: Tab) => void }) {
  if (!o) return <p className="text-mist"><span className="spinner mr-2 inline-block align-middle" />Loading…</p>;
  const cards: [string, string | number, Tab | null][] = [
    ["Payments to verify", o.to_review, "Verify payments"],
    ["Active Premium members", o.active, "Users"],
    ["Registered users", o.members, "Users"],
    ["Waiting for payment", o.awaiting_payment, "Payment history"],
    ["Verified revenue", `₹${o.revenue_inr}`, "Payment history"],
    ["Unread messages", o.unread_messages, "Messages"],
  ];
  return (
    <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
      {cards.map(([label, value, t]) => (
        <button key={label} type="button" onClick={() => t && go(t)} className="glass p-6 text-left transition-colors hover:border-gold-500/50">
          <p className="text-sm text-mist">{label}</p>
          <p className="mt-2 font-display text-4xl text-ivory">{value}</p>
        </button>
      ))}
    </div>
  );
}

function PaymentsTab({ call, notify, review, onChange }: { call: Call; notify: Notify; review?: boolean; onChange: () => void }) {
  const [rows, setRows] = useState<PaymentRow[] | null>(null);
  const [status, setStatus] = useState(review ? "review" : "");
  const [confirm, setConfirm] = useState<{ id: string; approve: boolean } | null>(null);
  const [note, setNote] = useState("");
  const [busy, setBusy] = useState(false);
  const [key, setKey] = useState(0);
  const load = useCallback(() => setKey((k) => k + 1), []);
  useEffect(() => {
    let live = true;
    call({ action: "payments", status }).then((r) => { if (live) setRows(r.ok ? (r.payments as PaymentRow[]) : []); });
    return () => { live = false; };
  }, [call, status, key]);

  async function decide(id: string, approve: boolean) {
    setBusy(true);
    const r = await call({ action: "review", payment_id: id, approve, note });
    setBusy(false);
    setConfirm(null);
    setNote("");
    notify(r.ok, r.ok ? (approve ? "Payment verified. Premium is active for 30 days." : "Payment marked as failed.") : r.message || "Failed");
    load();
    onChange();
  }

  return (
    <div>
      <div className="flex flex-wrap items-center gap-3">
        {!review && (
          <select className="input w-auto" value={status} onChange={(e) => setStatus(e.target.value)} aria-label="Filter by status">
            <option value="">All payments</option><option value="review">To verify</option><option value="pending">Pending</option>
            <option value="successful">Successful</option><option value="failed">Failed</option><option value="expired">Expired</option>
          </select>
        )}
        <button type="button" className="btn btn-line btn-sm" onClick={load}>Refresh</button>
        {review && <p className="text-sm text-mist">Check each UPI reference in your bank or UPI app before you verify it. Amount must be ₹59.</p>}
      </div>
      {rows === null ? <p className="mt-6 text-mist">Loading…</p> : rows.length === 0 ? (
        <div className="glass-quiet mt-6 p-8 text-center text-mist">{review ? "No payments waiting for verification." : "No payments match this filter."}</div>
      ) : (
        <div className="mt-6 space-y-3">
          {rows.map((p) => {
            const st = p.status === "pending" && p.upi_ref ? "review" : p.status;
            return (
              <div key={p.id} className="glass-quiet p-5">
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div>
                    <p className="font-semibold text-ivory">{p.full_name} <span className="kbd-code ml-1 text-sm text-gold-300">{p.user_code}</span></p>
                    <p className="text-sm text-mist">+91 {p.mobile}, created {fmtDateTime(p.created_at)}</p>
                  </div>
                  <Chip s={st} />
                </div>
                <div className="mt-3 flex flex-wrap items-center gap-x-6 gap-y-2 text-sm">
                  <span className="text-mist">Amount <strong className="text-ivory">₹{p.amount_inr}</strong></span>
                  <span className="text-mist">UTR <strong className="kbd-code text-ivory">{p.upi_ref || "not submitted"}</strong></span>
                  {p.upi_ref && <button type="button" className="text-xs font-semibold text-gold-300" onClick={async () => notify(await copyText(p.upi_ref!), "UTR copied")}>Copy UTR</button>}
                  {p.submitted_at && <span className="text-mist">Submitted {fmtDateTime(p.submitted_at)}</span>}
                  {p.verified_at && <span className="text-mist">Reviewed {fmtDateTime(p.verified_at)}</span>}
                </div>
                {p.note && <p className="mt-2 text-sm text-dusk">Note: {p.note}</p>}
                {st === "review" && (
                  confirm?.id === p.id ? (
                    <div className="mt-4 rounded-xl border border-line p-4">
                      <p className="text-sm text-ivory">{confirm.approve ? `Activate Premium for ${p.full_name} for 30 days?` : `Mark this payment as failed for ${p.full_name}?`}</p>
                      <input className="input mt-3" placeholder={confirm.approve ? "Note (optional)" : "Reason shown to the member (optional)"} value={note} maxLength={300} onChange={(e) => setNote(e.target.value)} />
                      <div className="mt-3 flex gap-2">
                        <button type="button" disabled={busy} className={`btn btn-sm ${confirm.approve ? "btn-gold" : "btn-danger"}`} onClick={() => decide(p.id, confirm.approve)}>{busy ? "Saving…" : confirm.approve ? "Yes, verify payment" : "Yes, mark failed"}</button>
                        <button type="button" className="btn btn-line btn-sm" onClick={() => setConfirm(null)}>Cancel</button>
                      </div>
                    </div>
                  ) : (
                    <div className="mt-4 flex gap-2">
                      <button type="button" className="btn btn-gold btn-sm" onClick={() => { setNote(""); setConfirm({ id: p.id, approve: true }); }}>Verify payment</button>
                      <button type="button" className="btn btn-line btn-sm" onClick={() => { setNote(""); setConfirm({ id: p.id, approve: false }); }}>Reject</button>
                    </div>
                  )
                )}
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}

function UsersTab({ call, notify }: { call: Call; notify: Notify }) {
  const [q, setQ] = useState("");
  const [rows, setRows] = useState<MemberRow[] | null>(null);
  const [confirm, setConfirm] = useState<{ id: string; op: string; name: string } | null>(null);
  const [search, setSearch] = useState("");
  const [key, setKey] = useState(0);
  const load = useCallback((term = "") => { setSearch(term); setKey((k) => k + 1); }, []);
  useEffect(() => {
    let live = true;
    call({ action: "members", q: search }).then((r) => { if (live) setRows(r.ok ? (r.members as MemberRow[]) : []); });
    return () => { live = false; };
  }, [call, search, key]);

  const [temp, setTemp] = useState<{ name: string; password: string } | null>(null);

  async function act(id: string, op: string) {
    if (op === "reset") {
      const r = await call({ action: "reset_password", member_id: id });
      setConfirm(null);
      if (r.ok) setTemp({ name: String(r.name), password: String(r.password) });
      else notify(false, r.message || "Failed");
      return;
    }
    const r = await call({ action: "subscription", member_id: id, op, days: 30 });
    setConfirm(null);
    notify(r.ok, r.ok ? (op === "activate" ? "Premium activated for 30 more days." : op === "suspend" ? "Account suspended." : "Suspension removed.") : r.message || "Failed");
    load(q);
  }

  const label = (op: string) => (op === "reset" ? "Reset password" : op === "activate" ? "Activate 30 days" : op === "suspend" ? "Suspend" : "Remove suspension");

  return (
    <div>
      <form className="flex flex-wrap gap-2" onSubmit={(e) => { e.preventDefault(); load(q); }}>
        <input className="input max-w-md" placeholder="Search by name, mobile or User ID" value={q} onChange={(e) => setQ(e.target.value)} aria-label="Search users" />
        <button type="submit" className="btn btn-gold btn-sm">Search</button>
        {q && <button type="button" className="btn btn-line btn-sm" onClick={() => { setQ(""); load(""); }}>Clear</button>}
      </form>
      {temp && (
        <div className="glass mt-6 p-5" role="status">
          <p className="text-ivory">New temporary password for <strong>{temp.name}</strong></p>
          <p className="kbd-code mt-2 text-2xl text-gold-200">{temp.password}</p>
          <p className="mt-2 text-sm text-mist">Shown only once. Give it to the member yourself, after checking it is really them. Ask them to change it from their dashboard.</p>
          <div className="mt-3 flex gap-2">
            <button type="button" className="btn btn-gold btn-sm" onClick={async () => notify(await copyText(temp.password), "Password copied")}>Copy</button>
            <button type="button" className="btn btn-line btn-sm" onClick={() => setTemp(null)}>Done</button>
          </div>
        </div>
      )}
      {rows === null ? <p className="mt-6 text-mist">Loading…</p> : rows.length === 0 ? (
        <div className="glass-quiet mt-6 p-8 text-center text-mist">No users found.</div>
      ) : (
        <div className="glass-quiet mt-6 overflow-x-auto">
          <table className="w-full min-w-[880px] text-left text-sm">
            <thead className="text-dusk"><tr>
              <th className="p-3 font-medium">User</th><th className="p-3 font-medium">Mobile / email</th><th className="p-3 font-medium">Joined</th>
              <th className="p-3 font-medium">Subscription</th><th className="p-3 font-medium">Renews / ended</th><th className="p-3 font-medium">Actions</th>
            </tr></thead>
            <tbody className="divide-y divide-line/70">
              {rows.map((m) => (
                <tr key={m.id} className="align-top">
                  <td className="p-3"><p className="font-semibold text-ivory">{m.full_name}</p><p className="kbd-code text-xs text-gold-300">{m.user_code}</p></td>
                  <td className="p-3 text-mist">+91 {m.mobile}<br />{m.email || "—"}</td>
                  <td className="p-3 text-mist">{fmtDate(m.created_at)}</td>
                  <td className="p-3"><Chip s={m.sub_status} />{m.last_payment && <p className="mt-1 text-xs text-dusk">last payment: {m.last_payment}</p>}</td>
                  <td className="p-3 text-mist">{fmtDate(m.end_at)}</td>
                  <td className="p-3">
                    {confirm?.id === m.id ? (
                      <div className="space-y-2">
                        <p className="text-xs text-ivory">{label(confirm.op)} for {m.full_name}?</p>
                        <div className="flex gap-2">
                          <button type="button" className={`btn btn-sm ${confirm.op === "suspend" ? "btn-danger" : "btn-gold"}`} onClick={() => act(m.id, confirm.op)}>Confirm</button>
                          <button type="button" className="btn btn-line btn-sm" onClick={() => setConfirm(null)}>Cancel</button>
                        </div>
                      </div>
                    ) : (
                      <div className="flex flex-wrap gap-2">
                        <button type="button" className="btn btn-line btn-sm" onClick={() => setConfirm({ id: m.id, op: "reset", name: m.full_name })}>Reset password</button>
                        {m.sub_status !== "suspended" && <button type="button" className="btn btn-line btn-sm" onClick={() => setConfirm({ id: m.id, op: "activate", name: m.full_name })}>Activate 30 days</button>}
                        {m.sub_status !== "suspended" ? (
                          <button type="button" className="btn btn-line btn-sm" onClick={() => setConfirm({ id: m.id, op: "suspend", name: m.full_name })}>Suspend</button>
                        ) : (
                          <button type="button" className="btn btn-line btn-sm" onClick={() => setConfirm({ id: m.id, op: "unsuspend", name: m.full_name })}>Remove suspension</button>
                        )}
                      </div>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
      <p className="mt-3 text-xs text-dusk">“Activate 30 days” is for manual cases (for example a payment you verified outside the site). Normal payments are activated from “Verify payments”.</p>
    </div>
  );
}

const TOOL_LABELS: Record<string, string> = { agent_builder: "AI agent creation", video_editor: "AI video editing", code_video: "Video generation for coding & workflows" };
const COURSE_LABELS: Record<string, string> = { free: "Free course file (public)", skill_01: "Skill 01: Video Generation", skill_02: "Skill 02: Video Editing", skill_03: "Skill 03: Claude Code / Coder", skill_04: "Skill 04: Open-Source AI Models", skill_05: "Skill 05: SI Roadmap" };

function SettingsTab({ call, notify }: { call: Call; notify: Notify }) {
  const [s, setS] = useState<Settings | null>(null);
  useEffect(() => { call({ action: "settings" }).then((r) => r.ok && setS(r.settings as Settings)); }, [call]);
  if (!s) return <p className="text-mist">Loading…</p>;
  const save = async (key: string) => {
    const r = await call({ action: "update_setting", key, value: s[key] });
    notify(r.ok, r.ok ? "Saved" : r.message || "Failed");
    if (r.ok) setS({ ...s, [key]: r.value as Record<string, string> });
  };
  const upd = (key: string, field: string, v: string) => setS({ ...s, [key]: { ...s[key], [field]: v } });

  return (
    <div className="grid gap-6 lg:grid-cols-2">
      <section className="glass p-6">
        <h2 className="text-2xl">Free and paid features</h2>
        <p className="mt-1 text-sm text-mist">Choose who can use each tool.</p>
        <div className="mt-4 space-y-3">
          {Object.keys(TOOL_LABELS).map((k) => (
            <div key={k} className="flex flex-wrap items-center justify-between gap-2">
              <label htmlFor={`t-${k}`} className="text-sm text-ivory">{TOOL_LABELS[k]}</label>
              <select id={`t-${k}`} className="input w-auto" value={String(s.tools?.[k] ?? "free")} onChange={(e) => upd("tools", k, e.target.value)}>
                <option value="free">Free for everyone</option><option value="paid">Premium only</option><option value="off">Switched off</option>
              </select>
            </div>
          ))}
        </div>
        <button type="button" className="btn btn-gold btn-sm mt-5" onClick={() => save("tools")}>Save features</button>
      </section>

      <section className="glass p-6">
        <h2 className="text-2xl">Registration</h2>
        <div className="field mt-4"><label htmlFor="s-email">Email address on sign-up</label>
          <select id="s-email" className="input" value={String(s.email?.mode ?? "optional")} onChange={(e) => upd("email", "mode", e.target.value)}>
            <option value="optional">Optional</option><option value="required">Required</option>
          </select></div>
        <button type="button" className="btn btn-gold btn-sm mt-4" onClick={() => save("email")}>Save registration</button>
        <h2 className="mt-8 text-2xl">UPI payment</h2>
        <div className="field mt-4"><label htmlFor="s-upi">UPI ID that receives payments</label>
          <input id="s-upi" className="input kbd-code" value={String(s.plan?.upi_id ?? "")} onChange={(e) => upd("plan", "upi_id", e.target.value)} /></div>
        <div className="field mt-3"><label htmlFor="s-payee">Name shown in UPI apps</label>
          <input id="s-payee" className="input" value={String(s.plan?.payee_name ?? "")} maxLength={60} onChange={(e) => upd("plan", "payee_name", e.target.value)} /></div>
        <p className="mt-2 text-xs text-dusk">Price is fixed at ₹{String(s.plan?.price_inr ?? 59)} per month.</p>
        <button type="button" className="btn btn-gold btn-sm mt-4" onClick={() => save("plan")}>Save UPI details</button>
      </section>

      <section className="glass p-6 lg:col-span-2">
        <h2 className="text-2xl">Course files</h2>
        <p className="mt-1 text-sm text-mist">Upload each course file to Google Drive (or any file host), set sharing to “Anyone with the link”, and paste the https:// link here. Paid links are shown only to active Premium members.</p>
        <div className="mt-4 grid gap-4 md:grid-cols-2">
          {Object.keys(COURSE_LABELS).map((k) => (
            <div key={k} className="field"><label htmlFor={`c-${k}`}>{COURSE_LABELS[k]}</label>
              <input id={`c-${k}`} className="input" placeholder="https://drive.google.com/..." value={String(s.courses?.[k] ?? "")} onChange={(e) => upd("courses", k, e.target.value)} /></div>
          ))}
        </div>
        <button type="button" className="btn btn-gold btn-sm mt-5" onClick={() => save("courses")}>Save course links</button>
      </section>

      <section className="glass p-6 lg:col-span-2">
        <h2 className="text-2xl">Support contact (shown on the Contact page)</h2>
        <div className="mt-4 grid gap-4 md:grid-cols-2">
          <div className="field"><label htmlFor="s-cemail">Support email</label>
            <input id="s-cemail" className="input" value={String(s.contact?.email ?? "")} onChange={(e) => upd("contact", "email", e.target.value)} /></div>
          <div className="field"><label htmlFor="s-cwa">WhatsApp number</label>
            <input id="s-cwa" className="input" inputMode="numeric" value={String(s.contact?.whatsapp ?? "")} onChange={(e) => upd("contact", "whatsapp", e.target.value)} /></div>
        </div>
        <p className="mt-2 text-xs text-dusk">Leave both empty to show only the contact form.</p>
        <button type="button" className="btn btn-gold btn-sm mt-4" onClick={() => save("contact")}>Save contact</button>
      </section>
    </div>
  );
}

function MessagesTab({ call, onChange }: { call: Call; onChange: () => void }) {
  const [rows, setRows] = useState<Message[] | null>(null);
  useEffect(() => {
    call({ action: "messages", mark_read: true }).then((r) => { setRows(r.ok ? (r.messages as Message[]) : []); onChange(); });
  }, [call, onChange]);
  if (!rows) return <p className="text-mist">Loading…</p>;
  if (!rows.length) return <div className="glass-quiet p-8 text-center text-mist">No messages yet.</div>;
  return (
    <ul className="space-y-3">
      {rows.map((m) => (
        <li key={m.id} className="glass-quiet p-5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <p className="font-semibold text-ivory">{m.name} <span className="ml-2 text-sm font-normal text-gold-300">{m.contact}</span></p>
            <span className="text-xs text-dusk">{fmtDateTime(m.created_at)}{!m.is_read && <span className="chip chip-free ml-2">new</span>}</span>
          </div>
          <p className="mt-2 whitespace-pre-wrap text-mist">{m.message}</p>
        </li>
      ))}
    </ul>
  );
}
