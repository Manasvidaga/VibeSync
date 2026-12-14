import { useEffect, useRef, useState } from 'react'
import Avatar from './Avatar'
import Linkify from './Linkify'
import { alertsOn, saveAlerts } from '../lib/chatAlerts'
import { input } from '../lib/ui'

const REACT_EMOJIS = ['❤️', '😂', '👍', '🔥', '😮', '😢']

const EMOJIS = [
  '😀', '😂', '🤣', '😊', '😍', '🥰', '😘', '😎',
  '🤩', '😅', '😉', '🙂', '😭', '😢', '😡', '🥺',
  '😴', '🤔', '🙄', '😬', '🤗', '😇', '🥳', '🤯',
  '👍', '👎', '👏', '🙌', '🙏', '💪', '👋', '🤝',
  '❤️', '💔', '🔥', '✨', '🎉', '🎶', '🎧', '🎵',
  '💯', '😮', '😱', '🤭', '😏', '😋', '🤤', '🫶',
]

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
const linkBtn = 'transition hover:text-snow'

export default function ChatDock({
  roomCode,
  messages = [],
  popups = [],
  typingNames = [],
  userId,
  isHost,
  unread = 0,
  onSeen,
  onSend,
  onDelete,
  onClear,
  onReact,
  onTyping,
}) {
  const [open, setOpen] = useState(false)
  const [text, setText] = useState('')
  const [sendError, setSendError] = useState('')
  const [menu, setMenu] = useState(null) // null | 'options' | 'confirm'
  const [clearedAt, setClearedAt] = useState(() => readCleared(roomCode))
  const [alerts, setAlerts] = useState(alertsOn)
  const [dismissed, setDismissed] = useState(() => new Set())
  const [replyTo, setReplyTo] = useState(null)
  const [emojiOpen, setEmojiOpen] = useState(false)
  const [reactFor, setReactFor] = useState(null) // message id whose reaction row is open
  const [flashId, setFlashId] = useState(null)
  const [perm, setPerm] = useState(() =>
    typeof Notification === 'undefined' ? 'unsupported' : Notification.permission
  )
  const listRef = useRef(null)
  const inputRef = useRef(null)
  const lastTyped = useRef(0)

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
        setEmojiOpen(false)
        setReactFor(null)
        setOpen(false)
      }
    }
    document.addEventListener('keydown', onKey)
    return () => document.removeEventListener('keydown', onKey)
  }, [open, onSeen])

  const toggle = () => {
    setOpen((o) => !o)
    setMenu(null)
    setEmojiOpen(false)
    setReactFor(null)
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

  const startReply = (m) => {
    setReplyTo(m)
    setEmojiOpen(false)
    setReactFor(null)
    inputRef.current?.focus()
  }

  // Scroll to the message that was quoted and highlight it for a moment
  const jumpTo = (id) => {
    const el = document.getElementById(`msg-${id}`)
    if (!el) return
    el.scrollIntoView({ block: 'center', behavior: 'smooth' })
    setFlashId(id)
    setTimeout(() => setFlashId(null), 1600)
  }

  const onType = (e) => {
    const value = e.target.value
    setText(value)
    const now = Date.now()
    if (value.trim() && now - lastTyped.current > 2000) {
      lastTyped.current = now
      onTyping?.()
    }
  }

  // Put an emoji at the cursor instead of the end
  const insertEmoji = (emoji) => {
    const el = inputRef.current
    const start = el?.selectionStart ?? text.length
    const end = el?.selectionEnd ?? text.length
    const next = (text.slice(0, start) + emoji + text.slice(end)).slice(0, 500)
    setText(next)
    requestAnimationFrame(() => {
      el?.focus()
      el?.setSelectionRange(start + emoji.length, start + emoji.length)
    })
  }

  const submit = async (e) => {
    e.preventDefault()
    const value = text.trim()
    if (!value || !onSend) return
    const res = await onSend({ text: value, replyToId: replyTo?.id })
    if (res?.error) return setSendError(describeError(res.error))
    setSendError('')
    setText('')
    setReplyTo(null)
    setEmojiOpen(false)
  }

  const hiddenCount = messages.length - visible.length

  const typingText =
    typingNames.length === 0
      ? ''
      : typingNames.length === 1
        ? `${typingNames[0]} is typing…`
        : typingNames.length === 2
          ? `${typingNames[0]} and ${typingNames[1]} are typing…`
          : 'Several people are typing…'

  return (
    <>
      {open && (
        <section
          id="chat-panel"
          aria-label="Room chat"
          className="fixed inset-x-2 bottom-2 top-16 z-40 flex flex-col rounded-3xl border border-line bg-panel shadow-2xl sm:inset-x-auto sm:bottom-24 sm:right-4 sm:top-auto sm:h-[34rem] sm:max-h-[calc(100dvh-8rem)] sm:w-96"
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
            className="flex-1 space-y-3 overflow-y-auto px-4 py-4"
          >
            {visible.length === 0 && (
              <p className="px-1 text-sm text-fog">
                {hiddenCount > 0
                  ? 'You cleared the earlier messages. New ones will show up here.'
                  : 'No messages yet. Say hi to the room.'}
              </p>
            )}
            {visible.map((m) => {
              const mine = m.userId === userId
              return (
                <div
                  id={`msg-${m.id}`}
                  key={m.id}
                  className={`flex gap-2.5 rounded-2xl p-1 transition-colors duration-500 ${
                    flashId === m.id ? 'bg-pulse/15' : ''
                  } ${mine ? 'flex-row-reverse' : ''}`}
                >
                  <Avatar name={m.name} size={28} />
                  <div
                    className={`flex min-w-0 max-w-[80%] flex-col ${
                      mine ? 'items-end' : 'items-start'
                    }`}
                  >
                    <span className="mb-1 flex flex-wrap items-center gap-x-2 text-xs text-fog">
                      <span>
                        {mine ? 'You' : m.name}, {timeOf(m.createdAt)}
                      </span>
                      <button onClick={() => startReply(m)} className={linkBtn}>
                        Reply
                      </button>
                      <button
                        onClick={() => setReactFor((id) => (id === m.id ? null : m.id))}
                        aria-expanded={reactFor === m.id}
                        className={linkBtn}
                      >
                        React
                      </button>
                      {(isHost || mine) && onDelete && (
                        <button
                          onClick={() => onDelete(m.id)}
                          aria-label="Delete message"
                          className="text-fog/70 transition hover:text-red-300"
                        >
                          ✕
                        </button>
                      )}
                    </span>

                    {reactFor === m.id && (
                      <div className="mb-1 flex gap-1 rounded-full border border-line bg-night/60 px-2 py-1">
                        {REACT_EMOJIS.map((e) => (
                          <button
                            key={e}
                            onClick={() => {
                              onReact?.(m.id, e)
                              setReactFor(null)
                            }}
                            aria-label={`React with ${e}`}
                            className="rounded-full px-1 text-lg transition hover:scale-125"
                          >
                            {e}
                          </button>
                        ))}
                      </div>
                    )}

                    {m.replyTo && (
                      <button
                        onClick={() => jumpTo(m.replyTo.id)}
                        className="mb-1 block max-w-full rounded-xl border-l-2 border-pulse bg-night/40 px-3 py-1.5 text-left text-xs transition hover:bg-night/60"
                      >
                        <span className="block font-semibold">{m.replyTo.name}</span>
                        <span className="line-clamp-2 break-words text-fog">{m.replyTo.text}</span>
                      </button>
                    )}

                    <p
                      className={`break-words rounded-2xl px-3.5 py-2 text-sm ${
                        mine
                          ? 'rounded-tr-md bg-pulse text-night'
                          : 'rounded-tl-md bg-raised text-snow'
                      }`}
                    >
                      <Linkify text={m.text} />
                    </p>

                    {m.reactions?.length > 0 && (
                      <div className={`mt-1 flex flex-wrap gap-1 ${mine ? 'justify-end' : ''}`}>
                        {m.reactions.map((r) => {
                          const iReacted = r.users.includes(userId)
                          return (
                            <button
                              key={r.emoji}
                              onClick={() => onReact?.(m.id, r.emoji)}
                              aria-pressed={iReacted}
                              aria-label={`${r.emoji} ${r.users.length}`}
                              className={`flex items-center gap-1 rounded-full border px-2 py-0.5 text-xs transition ${
                                iReacted
                                  ? 'border-pulse bg-pulse/15 text-snow'
                                  : 'border-line bg-night/40 text-fog hover:text-snow'
                              }`}
                            >
                              <span>{r.emoji}</span>
                              <span className="tabular-nums">{r.users.length}</span>
                            </button>
                          )
                        })}
                      </div>
                    )}
                  </div>
                </div>
              )
            })}
          </div>

          {sendError && <p className="px-5 pb-1 text-sm text-amber-300">{sendError}</p>}
          <p aria-live="polite" className="h-5 px-5 text-xs text-fog">
            {typingText}
          </p>

          {emojiOpen && (
            <div className="grid grid-cols-8 gap-1 border-t border-line bg-night/40 p-3">
              {EMOJIS.map((e) => (
                <button
                  key={e}
                  type="button"
                  onClick={() => insertEmoji(e)}
                  aria-label={`Insert ${e}`}
                  className="rounded-lg py-1 text-xl transition hover:bg-raised"
                >
                  {e}
                </button>
              ))}
            </div>
          )}

          {replyTo && (
            <div className="flex items-center gap-3 border-t border-line bg-raised/50 px-4 py-2 text-sm">
              <div className="min-w-0 flex-1 border-l-2 border-pulse pl-3">
                <p className="text-xs font-semibold">
                  Replying to {replyTo.userId === userId ? 'yourself' : replyTo.name}
                </p>
                <p className="truncate text-fog">{replyTo.text}</p>
              </div>
              <button
                onClick={() => setReplyTo(null)}
                aria-label="Cancel reply"
                className="grid h-7 w-7 shrink-0 place-items-center rounded-lg text-fog transition hover:bg-raised hover:text-snow"
              >
                ✕
              </button>
            </div>
          )}

          <form onSubmit={submit} className="flex gap-2 border-t border-line p-3">
            <button
              type="button"
              onClick={() => setEmojiOpen((o) => !o)}
              aria-expanded={emojiOpen}
              aria-label="Add an emoji"
              title="Emoji"
              className={`grid h-10 w-10 shrink-0 place-items-center self-center rounded-xl transition ${
                emojiOpen ? 'bg-pulse text-night' : 'bg-raised text-fog hover:text-snow'
              }`}
            >
              <svg
                viewBox="0 0 24 24"
                className="h-5 w-5"
                fill="none"
                stroke="currentColor"
                strokeWidth="2"
                strokeLinecap="round"
                strokeLinejoin="round"
                aria-hidden="true"
              >
                <circle cx="12" cy="12" r="9" />
                <path d="M8 14s1.5 2 4 2 4-2 4-2M9 9.5h.01M15 9.5h.01" />
              </svg>
            </button>
            <input
              ref={inputRef}
              value={text}
              onChange={onType}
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
        className={`fixed bottom-[max(1.25rem,env(safe-area-inset-bottom))] right-4 z-40 grid h-14 w-14 place-items-center rounded-full bg-pulse text-night shadow-xl shadow-pulse/30 transition hover:brightness-110 active:scale-95 ${
          open ? 'max-sm:hidden' : ''
        }`}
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