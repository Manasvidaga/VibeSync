import { useEffect, useRef, useState } from 'react'
import Avatar from './Avatar'
import { input } from '../lib/ui'

const timeOf = (ms) =>
  new Date(ms).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })

const describeError = (code) =>
  ({
    slow_down: 'Slow down a little.',
    not_in_room: "You're not connected to the room yet. Try again in a moment.",
    timeout: 'No response from the server. Check your connection.',
  })[code] || "That message didn't send."

export default function ChatDock({ messages, userId, isHost, unread, onSeen, onSend, onDelete }) {
  const [open, setOpen] = useState(false)
  const [text, setText] = useState('')
  const [sendError, setSendError] = useState('')
  const listRef = useRef(null)

  // Keep the newest message in view
  useEffect(() => {
    const el = listRef.current
    if (el) el.scrollTop = el.scrollHeight
  }, [messages.length, open])

  // Escape closes the chat
  useEffect(() => {
    if (!open) return
    const onKey = (e) => {
      if (e.key === 'Escape') {
        onSeen()
        setOpen(false)
      }
    }
    document.addEventListener('keydown', onKey)
    return () => document.removeEventListener('keydown', onKey)
  }, [open, onSeen])

  const toggle = () => {
    onSeen()
    setOpen((o) => !o)
  }

  const submit = async (e) => {
    e.preventDefault()
    const value = text.trim()
    if (!value) return
    const res = await onSend(value)
    if (res?.error) return setSendError(describeError(res.error))
    setSendError('')
    setText('')
  }

  return (
    <>
      {open && (
        <section
          id="chat-panel"
          aria-label="Room chat"
          className="fixed bottom-24 right-4 z-40 flex h-[34rem] max-h-[calc(100vh-8rem)] w-96 max-w-[calc(100vw-2rem)] flex-col rounded-3xl border border-line bg-panel shadow-2xl"
        >
          <div className="flex items-center justify-between border-b border-line px-5 py-3">
            <h2 className="font-display text-xl font-bold">Chat</h2>
            <button
              onClick={toggle}
              aria-label="Close chat"
              className="grid h-8 w-8 place-items-center rounded-lg text-fog transition hover:bg-raised hover:text-snow"
            >
              ✕
            </button>
          </div>

          <div
            ref={listRef}
            role="log"
            aria-live="polite"
            className="flex-1 space-y-4 overflow-y-auto px-5 py-4"
          >
            {messages.length === 0 && (
              <p className="text-sm text-fog">No messages yet. Say hi to the room.</p>
            )}
            {messages.map((m) => {
              const mine = m.userId === userId
              return (
                <div key={m.id} className={`flex gap-2.5 ${mine ? 'flex-row-reverse' : ''}`}>
                  <Avatar name={m.name} size={28} />
                  <div
                    className={`flex min-w-0 max-w-[80%] flex-col ${
                      mine ? 'items-end' : 'items-start'
                    }`}
                  >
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
              autoFocus
              className={`${input} py-2`}
            />
            <button className="rounded-xl bg-pulse px-4 font-semibold text-night transition hover:brightness-110">
              Send
            </button>
          </form>
        </section>
      )}

      <button
        onClick={toggle}
        aria-label={open ? 'Close chat' : 'Open chat'}
        aria-expanded={open}
        aria-controls="chat-panel"
        className="fixed bottom-5 right-4 z-40 grid h-14 w-14 place-items-center rounded-full bg-pulse text-night shadow-xl shadow-pulse/30 transition hover:brightness-110 active:scale-95"
      >
        <svg
          viewBox="0 0 24 24"
          fill="none"
          stroke="currentColor"
          strokeWidth="2"
          strokeLinecap="round"
          strokeLinejoin="round"
          className="h-6 w-6"
          aria-hidden="true"
        >
          {open ? (
            <path d="M18 6L6 18M6 6l12 12" />
          ) : (
            <path d="M21 15a2 2 0 0 1-2 2H8l-5 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2z" />
          )}
        </svg>
        {!open && unread > 0 && (
          <span className="absolute -right-1 -top-1 grid min-w-5 place-items-center rounded-full bg-sync px-1 text-xs font-bold text-night">
            {unread > 9 ? '9+' : unread}
          </span>
        )}
      </button>
    </>
  )
}