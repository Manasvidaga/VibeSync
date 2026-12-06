export default function Logo({ size = 28, text = true, className = '' }) {
  return (
    <span className={`inline-flex items-center gap-2.5 ${className}`}>
      <svg width={size} height={size} viewBox="0 0 32 32" aria-hidden="true">
        <circle cx="12" cy="16" r="9" fill="none" stroke="var(--color-pulse)" strokeWidth="3" />
        <circle cx="20" cy="16" r="9" fill="none" stroke="var(--color-sync)" strokeWidth="3" />
      </svg>
      {text && <span className="font-display text-xl font-extrabold tracking-tight">VibeSync</span>}
    </span>
  )
}