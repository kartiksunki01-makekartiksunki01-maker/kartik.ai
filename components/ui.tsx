import type { ReactNode } from "react";

export function PageIntro({ title, children, aside }: { title: string; children?: ReactNode; aside?: ReactNode }) {
  return (
    <div className="flex flex-col gap-6 pb-10 pt-14 md:flex-row md:items-end md:justify-between md:pt-20">
      <div className="max-w-2xl">
        <h1 className="text-[2.4rem] leading-[1.05] md:text-[3.25rem]">{title}</h1>
        {children && <div className="mt-4 text-lg text-mist">{children}</div>}
      </div>
      {aside}
    </div>
  );
}

const STATUS: Record<string, { cls: string; label: string }> = {
  active: { cls: "chip-ok", label: "Active" },
  successful: { cls: "chip-ok", label: "Successful" },
  pending: { cls: "chip-warn", label: "Pending" },
  failed: { cls: "chip-bad", label: "Failed" },
  expired: { cls: "chip-mute", label: "Expired" },
  suspended: { cls: "chip-bad", label: "Suspended" },
  review: { cls: "chip-warn", label: "Awaiting verification" },
};

export function StatusChip({ status }: { status: string }) {
  const s = STATUS[status] || { cls: "chip-mute", label: status };
  return <span className={`chip ${s.cls}`}>{s.label}</span>;
}

export function Notice({ tone = "info", children }: { tone?: "info" | "warn" | "ok" | "bad"; children: ReactNode }) {
  const map = {
    info: "border-volt-400/30 bg-volt-500/10 text-[#d7e3ff]",
    warn: "border-warn/30 bg-warn/10 text-[#ffe9b8]",
    ok: "border-ok/30 bg-ok/10 text-[#c9f2dd]",
    bad: "border-bad/30 bg-bad/10 text-[#ffd6d0]",
  } as const;
  return <div className={`rounded-xl border px-4 py-3 text-sm ${map[tone]}`}>{children}</div>;
}
