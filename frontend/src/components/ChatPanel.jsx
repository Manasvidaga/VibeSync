
import { useEffect, useRef, useState } from 'react'

const REACTIONS = ['❤️', '🔥', '😂', '👏', '😍', '🎉']

const timeOf = (ms) =>
  new Date(ms).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })

export default function ChatPanel({ messages, userId, isHost, onSend, onReact, onDelete }) {
  const [text, setText] = useState('')
  const listRef = useRef(null)

  // Keep the newest message in view (scrolls the list, not the page)
  useEffect(() => {
    const el = listRef.current
    if (el) el.scrollTop = el.scrollHeight
  }, [messages.length])

  const submit = (e) => {
    e.preventDefault()
    if (!text.trim()) return
    onSend(text)
    setText('')
  }

  return (
    <section>
      <h2 className="mb-2 text-lg font-semibold">Chat</h2>

      <div className="mb-2 flex gap-2">
        {REACTIONS.map((emoji) => (
          <button
            key={emoji}
            onClick={() => onReact(emoji)}
            className="rounded-full bg-zinc-800 px-3 py-1 text-xl transition hover:scale-110 hover:bg-zinc-700 active:scale-95"
          >
            {emoji}
          </button>
        ))}
      </div>

      <div
        ref={listRef}
        className="mb-2 h-64 space-y-2 overflow-y-auto rounded-lg bg-zinc-800 p-3"
      >
        {messages.length === 0 && (
          <p className="text-sm text-zinc-500">No messages yet. Say hi 👋</p>
        )}
        {messages.map((m) => {
          const mine = m.userId === userId
          return (
            <div key={m.id} className={`flex flex-col ${mine ? 'items-end' : 'items-start'}`}>
              <span className="text-xs text-zinc-500">
                {mine ? 'You' : m.name} · {timeOf(m.createdAt)}
                {isHost && (
                  <button
                    onClick={() => onDelete(m.id)}
                    aria-label="Delete message"
                    className="ml-2 text-zinc-500 hover:text-red-400"
                  >
                    ✕
                  </button>
                )}
              </span>
              <p
                className={`max-w-[85%] break-words rounded-2xl px-3 py-1.5 text-sm ${
                  mine ? 'bg-emerald-500 text-black' : 'bg-zinc-700'
                }`}
              >
                {m.text}
              </p>
            </div>
          )
        })}
      </div>

      <form onSubmit={submit} className="flex gap-2">
        <input
          value={text}
          onChange={(e) => setText(e.target.value)}
          placeholder="Message the room..."
          maxLength={500}
          className="flex-1 rounded-lg bg-zinc-800 px-4 py-2 outline-none focus:ring-2 focus:ring-emerald-500"
        />
        <button className="rounded-lg bg-emerald-500 px-5 py-2 font-semibold text-black hover:bg-emerald-400">
          Send
        </button>
      </form>
    </section>
  )
}
