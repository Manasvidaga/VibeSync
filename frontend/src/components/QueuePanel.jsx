export default function QueuePanel({ queue, onRemove, onMove, canControl = true }) {
  return (
    <section>
      <h2 className="mb-2 text-lg font-semibold">Up next ({queue.length})</h2>

      {queue.length === 0 ? (
        <p className="rounded-lg bg-zinc-800 p-4 text-sm text-zinc-400">
          The queue is empty. Use "+ Queue" on a search result to add songs.
        </p>
      ) : (
        <ul className="space-y-2">
          {queue.map((item, i) => (
            <li key={item.qid} className="flex items-center gap-3 rounded-lg bg-zinc-800 p-2">
              <img src={item.song.artwork} alt="" className="h-10 w-10 rounded object-cover" />
              <div className="min-w-0 flex-1">
                <p className="truncate text-sm font-semibold">{item.song.title}</p>
                <p className="truncate text-xs text-zinc-400">
                  {item.song.artist} · added by {item.addedBy}
                </p>
              </div>
              <button
                onClick={() => onMove(item.qid, -1)}
                disabled={!canControl || i === 0}
                aria-label="Move up"
                className="rounded bg-zinc-700 px-2 py-1 text-xs hover:bg-zinc-600 disabled:opacity-30"
              >
                ↑
              </button>
              <button
                onClick={() => onMove(item.qid, 1)}
                disabled={!canControl || i === queue.length - 1}
                aria-label="Move down"
                className="rounded bg-zinc-700 px-2 py-1 text-xs hover:bg-zinc-600 disabled:opacity-30"
              >
                ↓
              </button>
              <button
                onClick={() => onRemove(item.qid)}
                disabled={!canControl}
                aria-label="Remove"
                className="rounded bg-zinc-700 px-2 py-1 text-xs hover:bg-red-500 disabled:opacity-30"
              >
                ✕
              </button>
            </li>
          ))}
        </ul>
      )}
    </section>
  )
}