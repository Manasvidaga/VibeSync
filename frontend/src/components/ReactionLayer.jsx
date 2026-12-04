export default function ReactionLayer({ reactions }) {
  return (
    <div className="pointer-events-none fixed inset-x-0 bottom-0 z-40 h-80 overflow-hidden">
      {reactions.map((r) => (
        <div
          key={r.id}
          className="float-up absolute bottom-0 flex flex-col items-center"
          style={{ left: `${r.left}%` }}
        >
          <span className="text-4xl">{r.emoji}</span>
          <span className="rounded bg-black/60 px-1.5 text-[10px] text-white">{r.name}</span>
        </div>
      ))}
    </div>
  )
}