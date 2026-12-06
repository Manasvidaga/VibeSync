import { useEffect, useRef, useState } from 'react'
import Avatar from './Avatar'
import { input } from '../lib/ui'

const REACTIONS = ['❤️', '🔥', '😂', '👏', '😍', '🎉']

const timeOf = (ms) =>
  new Date(ms).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })

const describeError = (code) =>
  ({
    slow_down: 'Slow down a little.',
    not_in_room: "You're not connected to the room yet. Try again in a moment.",
    timeout: 'No response from the server. Check your connection.',
  })[code] || "That message didn't send."

export default function ChatPanel({ messages, userId, isHost, onSend, onReact, onDelete }) {
  const [text, setText] = useState('')
  const [sendError, setSendError] = useState('')
  const listRef = useRef(null)

  // Keep the newest message in view (scrolls the list, not the page)
  useEffect(() => {
    const el = listRef.current
    if (el) el.scrollTop = el.scrollHeight
  }, [messages.length])

  const submit = async (e) => {
    e.preventDefault()
    const value = text.trim()
    if (!value) return
    const res = await onSend(value)
    if (res?.error) return setSendError(describeError(res.error))
    setSendError('')
    setText('')
  }

  const react = async (emoji) => {
    const res = await onReact(emoji)
    setSendError(res?.error ? describeError(res.error) : '')
  }

  return (
    <section className="flex h-[28rem] flex-col rounded-3xl border border-line bg-panel lg:h-[30rem]">
      <div className="flex items-center justify-between gap-2 border-b border-line px-5 py-3">
        <h2 className="font-display text-xl font-bold">Chat</h2>
        <div className="flex gap-0.5">
          {REACTIONS.map((emoji) => (
            <button
              key={emoji}
              onClick={() => react(emoji)}
              aria-label={`Send ${emoji} reaction`}
              className="rounded-full px-1.5 py-0.5 text-xl transition hover:scale-125 active:scale-90"
            >
              {emoji}
            </button>
          ))}
        </div>
      </div>

      <div
        ref={listRef}
        role="log"
        aria-live="polite"
        className="flex-1 space-y-4 overflow-y-auto px-5 py-4"
      >
        {messages.length === 0 && (
          <p className="text-sm text-fog">No messages yet. Say hi, or tap an emoji to react.</p>
        )}
        {messages.map((m) => {
          const mine = m.userId === userId
          return (
            <div key={m.id} className={`flex gap-2.5 ${mine ? 'flex-row-reverse' : ''}`}>
              <Avatar name={m.name} size={28} />
              <div className={`flex min-w-0 max-w-[80%] flex-col ${mine ? 'items-end' : 'items-start'}`}>
                <span className="mb-1 flex items-center gap-2 text-xs text-fog">
                  {mine ? 'You' : m.name}, {timeOf(m.createdAt)}
                  {isHost && (
                    <button
                      onClick={() => onDelete(m.id)}
                      aria-label="Delete message"
                      className="text-fog/70 transition hover:text-red-300"
                    >
                      ✕
                    </button>
                  )}
                </span>
                <p
                  className={`break-words rounded-2xl px-3.5 py-2 text-sm ${
                    mine
                      ? 'rounded-tr-md bg-pulse text-night'
                      : 'rounded-tl-md bg-raised text-snow'
                  }`}
                >
                  {m.text}
                </p>
              </div>
            </div>
          )
        })}
      </div>

      {sendError && <p className="px-5 pb-2 text-sm text-amber-300">{sendError}</p>}

      <form onSubmit={submit} className="flex gap-2 border-t border-line p-3">
        <input
          value={text}
          onChange={(e) => setText(e.target.value)}
          placeholder="Message the room"
          aria-label="Message"
          maxLength={500}
          className={`${input} py-2`}
        />
        <button className="rounded-xl bg-pulse px-4 font-semibold text-night transition hover:brightness-110">
          Send
        </button>
      </form>
    </section>
  )
}