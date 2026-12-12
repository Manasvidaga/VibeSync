import { useEffect, useRef, useState } from 'react'
import Avatar from './Avatar'
import { alertsOn, saveAlerts } from '../lib/chatAlerts'
import { input } from '../lib/ui'

const timeOf = (ms) =>
  new Date(ms).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })

const describeError = (code) =>
  ({
    slow_down: 'Slow down a little.',
    not_in_room: "You're not connected to the room yet. Try again in a moment.",
    timeout: 'No response from the server. Check your connection.',
  })[code] || "That message didn't send."

const storageKey = (code) => `vibesync:chatClearedAt:${code}`

const readCleared = (code) => {
  try {
    return Number(localStorage.getItem(storageKey(code))) || 0
  } catch {
    return 0
  }
}

const smallBtn = 'rounded-lg bg-raised px-3 py-1.5 text-sm font-medium transition hover:bg-line'

export default function ChatDock({
  roomCode,
  messages = [],
  popups = [],
  userId,
  isHost,
  unread = 0,
  onSeen,
  onSend,
  onDelete,
  onClear,
}) {
  const [open, setOpen] = useState(false)
  const [text, setText] = useState('')
  const [sendError, setSendError] = useState('')
  const [menu, setMenu] = useState(null) // null | 'options' | 'confirm'
  const [clearedAt, setClearedAt] = useState(() => readCleared(roomCode))
  const [alerts, setAlerts] = useState(alertsOn)
  const [dismissed, setDismissed] = useState(() => new Set())
  const [perm, setPerm] = useState(() =>
    typeof Notification === 'undefined' ? 'unsupported' : Notification.permission
  )
  const listRef = useRef(null)

  // Messages the person has cleared on this device stay hidden; new ones still show
  const visible = messages.filter((m) => m.createdAt > clearedAt)
  const shownPopups = popups.filter((p) => !dismissed.has(p.id))

  // Keep the newest message in view
  useEffect(() => {
    const el = listRef.current
    if (el) el.scrollTop = el.scrollHeight
  }, [visible.length, open])

  // While the chat is open, nothing counts as unread
  useEffect(() => {
    if (open && unread > 0) onSeen?.()
  }, [open, unread, onSeen])

  // Show the unread count in the browser tab title
  useEffect(() => {
    document.title = unread > 0 ? `(${unread}) VibeSync` : 'VibeSync'
    return () => {
      document.title = 'VibeSync'
    }
  }, [unread])

  // Escape closes the chat
  useEffect(() => {
    if (!open) return
    const onKey = (e) => {
      if (e.key === 'Escape') {
        onSeen?.()
        setMenu(null)
        setOpen(false)
      }
    }
    document.addEventListener('keydown', onKey)
    return () => document.removeEventListener('keydown', onKey)
  }, [open, onSeen])

  const toggle = () => {
    setOpen((o) => !o)
    setMenu(null)
    onSeen?.()
  }

  const toggleAlerts = () => {
    const next = !alerts
    setAlerts(next)
    saveAlerts(next)
  }

  const askPermission = () => {
    Promise.resolve(Notification.requestPermission()).then(setPerm)
  }

  const clearForMe = () => {
    const last = messages[messages.length - 1]?.createdAt
    if (last) {
      setClearedAt(last)
      try {
        localStorage.setItem(storageKey(roomCode), String(last))
      } catch {
        // storage unavailable, it just won't be remembered after a refresh
      }
    }
    setMenu(null)
  }

  const clearForEveryone = () => {
    onClear?.()
    setMenu(null)
  }

  const submit = async (e) => {
    e.preventDefault()
    const value = text.trim()
    if (!value || !onSend) return
    const res = await onSend(value)
    if (res?.error) return setSendError(describeError(res.error))
    setSendError('')
    setText('')
  }

  const hiddenCount = messages.length - visible.length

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
            <div className="flex items-center gap-1">
              <button
                onClick={toggleAlerts}
                aria-pressed={alerts}
                aria-label={alerts ? 'Mute chat alerts' : 'Turn chat alerts on'}
                title={alerts ? 'Chat alerts are on. Click to mute.' : 'Chat alerts are muted'}
                className={`grid h-8 w-8 place-items-center rounded-lg transition hover:bg-raised ${
                  alerts ? 'text-pulse' : 'text-fog hover:text-snow'
                }`}
              >
                <svg
                  viewBox="0 0 24 24"
                  className="h-4 w-4"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="2"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  aria-hidden="true"
                >
                  <path d="M18 8a6 6 0 0 0-12 0c0 7-3 9-3 9h18s-3-2-3-9M13.73 21a2 2 0 0 1-3.46 0" />
                  {!alerts && <path d="M2 2l20 20" />}
                </svg>
              </button>
              <button
                onClick={() => setMenu((m) => (m ? null : 'options'))}
                disabled={visible.length === 0}
                aria-expanded={Boolean(menu)}
                className="rounded-lg px-2.5 py-1 text-sm text-fog transition hover:bg-raised hover:text-snow disabled:opacity-40"
              >
                Clear
              </button>
              <button
                onClick={toggle}
                aria-label="Close chat"
                className="grid h-8 w-8 place-items-center rounded-lg text-fog transition hover:bg-raised hover:text-snow"
              >
                ✕
              </button>
            </div>
          </div>

          {alerts && perm === 'default' && (
            <div className="flex flex-wrap items-center gap-2 border-b border-line bg-raised/50 px-5 py-2 text-sm">
              <span className="flex-1 basis-44 text-fog">
                Get an alert when this tab is in the background?
              </span>
              <button onClick={askPermission} className={smallBtn}>
                Enable
              </button>
            </div>
          )}

          {menu && (
            <div className="space-y-2 border-b border-line bg-raised/50 px-5 py-3 text-sm">
              {menu === 'confirm' ? (
                <div className="flex flex-wrap items-center gap-2">
                  <span className="flex-1 basis-40">
                    Delete every message for everyone? This can't be undone.
                  </span>
                  <button
                    onClick={clearForEveryone}
                    className="rounded-lg bg-red-500 px-3 py-1.5 font-semibold text-white transition hover:brightness-110"
                  >
                    Delete all
                  </button>
                  <button onClick={() => setMenu('options')} className={smallBtn}>
                    Back
                  </button>
                </div>
              ) : (
                <>
                  <div className="flex flex-wrap items-center gap-2">
                    <button onClick={clearForMe} className={smallBtn}>
                      Clear for me
                    </button>
                    {isHost && (
                      <button
                        onClick={() => setMenu('confirm')}
                        className={`${smallBtn} hover:text-red-300`}
                      >
                        Clear for everyone
                      </button>
                    )}
                    <button
                      onClick={() => setMenu(null)}
                      className="px-2 py-1.5 text-fog hover:text-snow"
                    >
                      Cancel
                    </button>
                  </div>
                  <p className="text-xs text-fog">
                    "Clear for me" only hides these messages on this device.
                    {isHost ? ' "Clear for everyone" deletes them for the whole room.' : ''}
                  </p>
                </>
              )}
            </div>
          )}

          <div
            ref={listRef}
            role="log"
            aria-live="polite"
            className="flex-1 space-y-4 overflow-y-auto px-5 py-4"
          >
            {visible.length === 0 && (
              <p className="text-sm text-fog">
                {hiddenCount > 0
                  ? 'You cleared the earlier messages. New ones will show up here.'
                  : 'No messages yet. Say hi to the room.'}
              </p>
            )}
            {visible.map((m) => {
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
                      {isHost && onDelete && (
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

      {/* New-message popups, shown only while the chat is closed */}
      {!open && alerts && shownPopups.length > 0 && (
        <div
          role="status"
          aria-live="polite"
          className="fixed bottom-24 right-4 z-40 flex w-80 max-w-[calc(100vw-2rem)] flex-col gap-2"
        >
          {shownPopups.map((p) => (
            <div
              key={p.id}
              className="chat-toast flex items-start gap-2 rounded-2xl border border-line bg-panel p-3 shadow-xl"
            >
              <button
                onClick={toggle}
                aria-label={`New message from ${p.name}. Open chat.`}
                className="flex min-w-0 flex-1 items-start gap-3 text-left"
              >
                <Avatar name={p.name} size={32} />
                <span className="min-w-0">
                  <span className="block text-sm font-semibold">{p.name}</span>
                  <span className="line-clamp-2 break-words text-sm text-fog">{p.text}</span>
                </span>
              </button>
              <button
                onClick={() => setDismissed((s) => new Set(s).add(p.id))}
                aria-label="Dismiss"
                className="grid h-7 w-7 shrink-0 place-items-center rounded-lg text-fog transition hover:bg-raised hover:text-snow"
              >
                ✕
              </button>
            </div>
          ))}
        </div>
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