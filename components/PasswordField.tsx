"use client";
import { useId, useState } from "react";

export function PasswordField({
  label, name, autoComplete, value, onChange, hint, invalid, minLength = 8,
}: {
  label: string; name: string; autoComplete: string; value: string; onChange: (v: string) => void;
  hint?: string; invalid?: boolean; minLength?: number;
}) {
  const [show, setShow] = useState(false);
  const id = useId();
  return (
    <div className="field">
      <label htmlFor={id}>{label}</label>
      <div className="relative">
        <input
          id={id}
          name={name}
          className="input pr-20"
          type={show ? "text" : "password"}
          autoComplete={autoComplete}
          value={value}
          minLength={minLength}
          maxLength={72}
          required
          aria-invalid={invalid || undefined}
          aria-describedby={hint ? `${id}-hint` : undefined}
          onChange={(e) => onChange(e.target.value)}
        />
        <button
          type="button"
          onClick={() => setShow((s) => !s)}
          className="absolute right-2 top-1/2 -translate-y-1/2 rounded-lg px-2.5 py-1.5 text-xs font-semibold text-mist hover:text-ivory"
          aria-label={show ? "Hide password" : "Show password"}
          aria-pressed={show}
        >
          {show ? "Hide" : "Show"}
        </button>
      </div>
      {hint && <p id={`${id}-hint`} className="mt-1.5 text-xs text-dusk">{hint}</p>}
    </div>
  );
}
