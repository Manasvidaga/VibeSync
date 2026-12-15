
import { useSiteStats } from '../hooks/useSiteStats'

const fmt = (n) => Number(n || 0).toLocaleString()

export default function UserCount() {
  const stats = useSiteStats()

  // Reserve space while loading
  if (!stats) return <div className="mt-5 h-10" aria-hidden="true" />

  return (
    <div
      role="status"
      aria-live="polite"
      className="mt-5 flex flex-wrap items-center gap-2 text-sm text-fog"
    >
      {/* People counter */}
      <span className="inline-flex items-center gap-2.5 rounded-full border border-line bg-panel px-4 py-2">
        <span className="relative flex h-2.5 w-2.5" aria-hidden="true">
          <span className="absolute inline-flex h-full w-full rounded-full bg-sync opacity-60 motion-safe:animate-ping" />
          <span className="relative inline-flex h-2.5 w-2.5 rounded-full bg-sync" />
        </span>

        <span>
          Loved by{' '}
          <strong
            key={stats.users}
            className="count-pop font-display text-base font-extrabold text-snow"
          >
            {fmt(stats.users)}
          </strong>{' '}
          and growing with every beat.
        </span>
      </span>

      {/* Visits counter */}
      <span className="inline-flex items-center rounded-full border border-line bg-panel px-4 py-2">
        <span>
          <strong
            key={stats.visits}
            className="count-pop font-display text-base font-extrabold text-snow"
          >
            {fmt(stats.visits)}
          </strong>{' '}
          {stats.visits === 1
            ? 'musical moment shared'
            : 'musical moments shared'}
        </span>
      </span>
    </div>
  )
}
