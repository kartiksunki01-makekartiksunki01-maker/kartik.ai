export function LogoMark({ size = 30 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 40 40" aria-hidden="true">
      <defs>
        <linearGradient id="lg-gold" x1="0" y1="0" x2="1" y2="1">
          <stop offset="0" stopColor="#f6e9c2" />
          <stop offset="0.45" stopColor="#c9a24a" />
          <stop offset="1" stopColor="#8d6a25" />
        </linearGradient>
      </defs>
      <circle cx="20" cy="20" r="18.5" fill="none" stroke="url(#lg-gold)" strokeWidth="1.4" />
      <path d="M11 24c3.5-7.5 14.5-7.5 18 0" fill="none" stroke="url(#lg-gold)" strokeWidth="2.2" strokeLinecap="round" />
      <path d="M14.5 27.5c2.5-3.6 8.5-3.6 11 0" fill="none" stroke="#5b8cff" strokeWidth="1.6" strokeLinecap="round" />
      <circle cx="20" cy="12.5" r="2.4" fill="url(#lg-gold)" />
    </svg>
  );
}

export function Wordmark() {
  return (
    <span className="inline-flex items-center gap-2.5">
      <LogoMark />
      <span className="font-display text-[1.35rem] font-semibold tracking-tight text-ivory">
        Shri<span className="text-gold-400">.ai</span>
      </span>
    </span>
  );
}
