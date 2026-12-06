import { useState } from 'react'

const REACTIONS = ['❤️', '🔥', '😂', '👏', '😍', '🎉']

export default function ReactionBar({ onReact }) {
  const [hint, setHint] = useState('')

  const react = async (emoji) => {
    const res = await onReact(emoji)
    if (res?.error === 'slow_down') {
      setHint('Easy there, one at a time.')
      setTimeout(() => setHint(''), 1500)
    }
  }

  return (
    <section className="rounded-3xl border border-line bg-panel px-4 py-3">
      <div className="flex items-center justify-between gap-1">
        <span className="text-sm text-fog">React</span>
        <div className="flex gap-0.5">
          {REACTIONS.map((emoji) => (
            <button
              key={emoji}
              onClick={() => react(emoji)}
              aria-label={`Send ${emoji} reaction`}
              className="rounded-full px-1.5 py-0.5 text-2xl transition hover:scale-125 active:scale-90"
            >
              {emoji}
            </button>
          ))}
        </div>
      </div>
      {hint && <p className="mt-2 text-xs text-amber-300">{hint}</p>}
    </section>
  )
}