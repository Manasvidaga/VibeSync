const iconBtn =
  'grid h-9 w-9 place-items-center rounded-lg text-fog transition hover:bg-raised hover:text-snow disabled:opacity-30 disabled:hover:bg-transparent'

export default function QueuePanel({ queue, onRemove, onMove, canControl = true }) {
  return (
    <section>
      <div className="mb-3 flex items-baseline justify-between">
        <h2 className="font-display text-xl font-bold">Up next</h2>
        <span className="text-sm text-fog">{queue.length} queued</span>
      </div>

      {queue.length === 0 ? (
        <p className="rounded-2xl border border-dashed border-line px-5 py-6 text-fog">
          Nothing queued. Add songs from Search below and they'll play in order.
        </p>
      ) : (
        <ol className="divide-y divide-line">
          {queue.map((item, i) => (
            <li key={item.qid} className="flex items-center gap-2 py-2.5 sm:gap-3">
              <span className="hidden w-5 text-center text-sm tabular-nums text-fog sm:block">
                {i + 1}
              </span>
              <img
                src={item.song.artwork}
                alt=""
                className="h-10 w-10 shrink-0 rounded-lg object-cover"
              />
              <div className="min-w-0 flex-1">
                <p className="truncate font-medium">{item.song.title}</p>
                <p className="truncate text-sm text-fog">
                  {item.song.artist}, added by {item.addedBy}
                </p>
              </div>
              <button
                onClick={() => onMove(item.qid, -1)}
                disabled={!canControl || i === 0}
                aria-label="Move up"
                className={iconBtn}
              >
                ↑
              </button>
              <button
                onClick={() => onMove(item.qid, 1)}
                disabled={!canControl || i === queue.length - 1}
                aria-label="Move down"
                className={iconBtn}
              >
                ↓
              </button>
              <button
                onClick={() => onRemove(item.qid)}
                disabled={!canControl}
                aria-label="Remove from queue"
                className={`${iconBtn} hover:text-red-300`}
              >
                ✕
              </button>
            </li>
          ))}
        </ol>
      )}
    </section>
  )
}