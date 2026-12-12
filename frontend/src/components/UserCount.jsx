import { useUserCount } from '../hooks/useUserCount'

export default function UserCount() {
  const count = useUserCount()

  // Reserve the space while loading so the page doesn't jump
  if (count === null) return <div className="mt-5 h-10" aria-hidden="true" />

  return (
    <p
      role="status"
      aria-live="polite"
      className="mt-5 inline-flex items-center gap-2.5 rounded-full border border-line bg-panel px-4 py-2 text-sm text-fog"
    >
      <span className="relative flex h-2.5 w-2.5" aria-hidden="true">
        <span className="absolute inline-flex h-full w-full rounded-full bg-sync opacity-60 motion-safe:animate-ping" />
        <span className="relative inline-flex h-2.5 w-2.5 rounded-full bg-sync" />
      </span>
      <span>
         Loved by {' '}
        <strong key={count} className="count-pop font-display text-base font-extrabold text-snow">
          {count.toLocaleString()}

        </strong>{' '}
         and growing with every beat.

      </span>
    </p>
  )
}