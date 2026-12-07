export default function Logo({ size = 34, text = true, className = '' }) {
  return (
    <span className={`inline-flex items-center gap-3 ${className}`}>
      <span
        style={{ width: size, height: size }}
        className="grid shrink-0 place-items-center rounded-xl bg-pulse"
      >
        <svg width={size * 0.6} height={size * 0.6} viewBox="0 0 32 32" aria-hidden="true">
          <circle cx="12" cy="16" r="9" fill="none" stroke="#ffd9c7" strokeWidth="3" />
          <circle cx="20" cy="16" r="9" fill="none" stroke="#ffffff" strokeWidth="3" />
        </svg>
      </span>
      {text && <span className="font-display text-xl font-extrabold tracking-tight">VibeSync</span>}
    </span>
  )
}