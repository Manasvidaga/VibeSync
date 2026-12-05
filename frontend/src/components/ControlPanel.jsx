export default function ControlPanel({
  participants,
  userId,
  controlMode,
  onSetMode,
  onGrant,
  onRevoke,
  onDeny,
}) {
  const hostOnly = controlMode === 'host'
  const others = participants.filter((p) => p.userId !== userId && !p.isHost)
  // People asking for control appear first
  const sorted = [...others].sort((a, b) => Number(b.requested) - Number(a.requested))

  return (
    <section className="space-y-3 rounded-xl bg-zinc-800 p-4">
      <div className="flex flex-wrap items-center gap-2 text-sm">
        <span className="text-zinc-400">Who controls playback:</span>
        {[
          ['everyone', 'Everyone'],
          ['host', 'Only me + people I allow'],
        ].map(([mode, label]) => (
          <button
            key={mode}
            onClick={() => onSetMode(mode)}
            className={`rounded-full px-3 py-1 font-medium ${
              (controlMode ?? 'everyone') === mode
                ? 'bg-emerald-500 text-black'
                : 'bg-zinc-700 text-zinc-300 hover:bg-zinc-600'
            }`}
          >
            {label}
          </button>
        ))}
      </div>

      {hostOnly &&
        (sorted.length === 0 ? (
          <p className="text-sm text-zinc-500">
            No one else is here yet. When they join, you can allow them here.
          </p>
        ) : (
          <ul className="space-y-2">
            {sorted.map((p) => (
              <li
                key={p.userId}
                className="flex items-center justify-between gap-3 rounded-lg bg-zinc-900 px-3 py-2"
              >
                <div className="min-w-0">
                  <p className="truncate text-sm font-medium">{p.name}</p>
                  <p
                    className={`text-xs ${
                      p.requested ? 'text-amber-400' : p.granted ? 'text-emerald-400' : 'text-zinc-500'
                    }`}
                  >
                    {p.requested
                      ? 'is asking for control'
                      : p.granted
                        ? 'can control playback'
                        : 'listening only'}
                  </p>
                </div>

                <div className="flex shrink-0 gap-2">
                  {p.granted ? (
                    <button
                      onClick={() => onRevoke(p.userId)}
                      className="rounded-lg bg-zinc-700 px-3 py-1 text-xs hover:bg-red-500"
                    >
                      Take back
                    </button>
                  ) : (
                    <>
                      <button
                        onClick={() => onGrant(p.userId)}
                        className="rounded-lg bg-emerald-500 px-3 py-1 text-xs font-semibold text-black hover:bg-emerald-400"
                      >
                        Allow
                      </button>
                      {p.requested && (
                        <button
                          onClick={() => onDeny(p.userId)}
                          className="rounded-lg bg-zinc-700 px-3 py-1 text-xs hover:bg-zinc-600"
                        >
                          Decline
                        </button>
                      )}
                    </>
                  )}
                </div>
              </li>
            ))}
          </ul>
        ))}
    </section>
  )
}