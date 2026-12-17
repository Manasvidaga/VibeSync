import { useEffect, useRef, useState } from 'react'
import Avatar from './Avatar'
import ChatMessage from './ChatMessage'
import { useKeyboardInset } from '../hooks/useKeyboardInset'
import { alertsOn, saveAlerts } from '../lib/chatAlerts'
import { EMOJIS } from '../lib/emojis'
import { input } from '../lib/ui'

const GROUP_MS = 3 * 60 * 1000 // messages this close together from one person are grouped

const describeError = (code) =>
  ({
    slow_down: 'Slow down a little.',
    not_in_room: "You're not connected to the room yet.",
    timeout: 'No response from the server.',
  })[code] || ''

const dayKey = (ms) => new Date(ms).toDateString()

const dayLabel = (ms) => {
  const d = new Date(ms)
  const start = (x) => new Date(x.getFullYear(), x.getMonth(), x.getDate()).getTime()
  const diff = Math.round((start(new Date()) - start(d)) / 86400000)
  if (diff === 0) return 'Today'
  if (diff === 1) return 'Yesterday'
  return d.toLocaleDateString([], { weekday: 'short', day: 'numeric', month: 'short' })
}

const storageKey = (code) => `vibesync:chatClearedAt:${code}`

const readCleared = (code) => {
  try {
    return Number(localStorage.getItem(storageKey(code))) || 0
  } catch {
    return 0
  }
}

const HINT_KEY = 'vibesync:chatHintSeen'
const smallBtn = 'rounded-lg bg-raised px-3 py-1.5 text-sm font-medium transition hover:bg-line'

export default function ChatDock({
  roomCode,
  messages = [],
  popups = [],
  typingNames = [],
  participants = [],
  chatOnline = [],
  userId,
  isHost,
  unread = 0,
  onSeen,
  onSend,
  onEdit,
  onDelete,
  onClear,
  onReact,
  onTyping,
  onPresence,
}) {
  const [open, setOpen] = useState(false)
  const [text, setText] = useState('')
  const [menu, setMenu] = useState(null) // header Clear menu: null | 'options' | 'confirm'
  const [clearedAt, setClearedAt] = useState(() => readCleared(roomCode))
  const [alerts, setAlerts] = useState(alertsOn)
  const [dismissed, setDismissed] = useState(() => new Set())
  const [replyTo, setReplyTo] = useState(null)
  const [emojiOpen, setEmojiOpen] = useState(false)
  const [menuId, setMenuId] = useState(null) // message whose menu is open
  const [menuKind, setMenuKind] = useState('both') // 'react' | 'more' | 'both'
  const [flashId, setFlashId] = useState(null)
  const [pending, setPending] = useState([]) // messages still being sent, or that failed
  const [atBottom, setAtBottom] = useState(true)
  const [seenLen, setSeenLen] = useState(0)
  const [peopleOpen, setPeopleOpen] = useState(false)
  const [tabVisible, setTabVisible] = useState(() => !document.hidden)
  const [coarse] = useState(() => window.matchMedia('(pointer: coarse)').matches)
  const [hintSeen, setHintSeen] = useState(() => {
    try {
      return localStorage.getItem(HINT_KEY) === '1'
    } catch {
      return false
    }
  })
  const [perm, setPerm] = useState(() =>
    typeof Notification === 'undefined' ? 'unsupported' : Notification.permission
  )
  const listRef = useRef(null)
  const inputRef = useRef(null)
  const lastTyped = useRef(0)
  const stick = useRef(true) // true while the list is scrolled to the bottom
  const kb = useKeyboardInset(open)

  // You count as online while the chat is open and this tab is in front of you
  const online = open && tabVisible

  useEffect(() => {
    const onVis = () => setTabVisible(!document.hidden)
    document.addEventListener('visibilitychange', onVis)
    return () => document.removeEventListener('visibilitychange', onVis)
  }, [])

  useEffect(() => {
    onPresence?.(online)
  }, [online, onPresence])

  // Everyone in the room, plus people who chatted earlier and have since left
  const onlineSet = new Set(chatOnline)
  const members = participants.map((p) => ({
    userId: p.userId,
    name: p.name,
    online: p.userId === userId ? online : onlineSet.has(p.userId),
  }))
  const known = new Set(members.map((p) => p.userId))
  for (const m of messages) {
    if (!known.has(m.userId)) {
      known.add(m.userId)
      members.push({ userId: m.userId, name: m.name, online: false })
    }
  }
  members.sort((a, b) => Number(b.online) - Number(a.online) || a.name.localeCompare(b.name))
  const onlineCount = members.filter((p) => p.online).length

  // What to show: saved messages, plus the ones still on their way
  const arrived = new Set(messages.map((m) => m.clientId).filter(Boolean))
  const visible = messages.filter((m) => m.createdAt > clearedAt)
  const rows = [
    ...visible.map((m) => ({ ...m, mine: m.userId === userId })),
    ...pending
      .filter((p) => !arrived.has(p.clientId))
      .map((p) => ({
        id: p.clientId,
        clientId: p.clientId,
        userId,
        name: 'You',
        text: p.text,
        createdAt: p.createdAt,
        replyTo: p.replyPreview,
        reactions: [],
        mine: true,
        status: p.status,
        error: p.error,
      })),
  ]
  const hiddenCount = messages.length - visible.length
  const shownPopups = popups.filter((p) => !dismissed.has(p.id))
  const newBelow = atBottom ? 0 : Math.max(0, rows.length - seenLen)
  const lastMine = rows[rows.length - 1]?.mine
  const showHint = coarse && !hintSeen && visible.length > 0

  // Jump straight to the newest message when the chat opens
  useEffect(() => {
    if (!open) return
    const el = listRef.current
    if (el) el.scrollTop = el.scrollHeight
    stick.current = true
  }, [open])

  // Glide to a new message if you're at the bottom, or if you just sent it
  useEffect(() => {
    const el = listRef.current
    if (!el || !(stick.current || lastMine)) return
    const reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches
    el.scrollTo({ top: el.scrollHeight, behavior: reduce ? 'auto' : 'smooth' })
  }, [rows.length, lastMine])

  const onScroll = () => {
    const el = listRef.current
    if (!el) return
    const near = el.scrollHeight - el.scrollTop - el.clientHeight < 120
    const wasNear = stick.current
    stick.current = near
    setAtBottom(near)
    if (near || wasNear) setSeenLen(rows.length)
  }

  const scrollDown = () =>
    listRef.current?.scrollTo({ top: listRef.current.scrollHeight, behavior: 'smooth' })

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

  // Escape closes the innermost thing first
  useEffect(() => {
    if (!open) return
    const onKey = (e) => {
      if (e.key !== 'Escape') return
      if (menuId) return setMenuId(null)
      if (emojiOpen) return setEmojiOpen(false)
      if (peopleOpen) return setPeopleOpen(false)
      onSeen?.()
      setMenu(null)
      setOpen(false)
    }
    document.addEventListener('keydown', onKey)
    return () => document.removeEventListener('keydown', onKey)
  }, [open, onSeen, menuId, emojiOpen, peopleOpen])

  // Clicking anywhere except the open popup itself closes it
  useEffect(() => {
    if (!menuId) return
    const close = () => setMenuId(null)
    const onDown = (e) => {
      const row = document.getElementById(`msg-${menuId}`)
      const menu = e.target.closest?.('[data-msg-menu]')
      const emptySpace = menu === e.target && menu?.dataset.msgMenu === 'row'
      if (!menu || !row?.contains(menu) || emptySpace) close()
    }
    document.addEventListener('pointerdown', onDown, true)
    window.addEventListener('blur', close) // clicks on the YouTube player
    return () => {
      document.removeEventListener('pointerdown', onDown, true)
      window.removeEventListener('blur', close)
    }
  }, [menuId])

  const toggle = () => {
    setOpen((o) => !o)
    setMenu(null)
    setMenuId(null)
    setEmojiOpen(false)
    setPeopleOpen(false)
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

  const dismissHint = () => {
    setHintSeen(true)
    try {
      localStorage.setItem(HINT_KEY, '1')
    } catch {
      // storage unavailable, the tip may show again
    }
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

  const toggleMenu = (id, kind = 'both') => {
    if (id === null || (menuId === id && menuKind === kind)) {
      setMenuId(null)
    } else {
      setMenuId(id)
      setMenuKind(kind)
    }
  }

  const startReply = (m) => {
    setReplyTo(m)
    setMenuId(null)
    setEmojiOpen(false)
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

  const deliver = async (item) => {
    const res = await onSend?.({
      text: item.text,
      replyToId: item.replyToId,
      clientId: item.clientId,
    })
    setPending((list) =>
      res?.ok
        ? list.filter((p) => p.clientId !== item.clientId)
        : list.map((p) =>
            p.clientId === item.clientId
              ? { ...p, status: 'failed', error: describeError(res?.error) }
              : p
          )
    )
  }

  // Show the message at once, then send it. If sending fails, it stays with Retry and Discard.
  const submit = (e) => {
    e.preventDefault()
    const value = text.trim()
    if (!value || !onSend) return
    const item = {
      clientId: crypto.randomUUID(),
      text: value,
      replyToId: replyTo?.id,
      replyPreview: replyTo && { id: replyTo.id, name: replyTo.name, text: replyTo.text },
      createdAt: Math.max(Date.now(), messages[messages.length - 1]?.createdAt ?? 0),
      status: 'sending',
      error: '',
    }
    setPending((list) => [...list, item])
    setText('')
    setReplyTo(null)
    setEmojiOpen(false)
    deliver(item)
  }

  const retry = (m) => {
    const item = pending.find((p) => p.clientId === m.clientId)
    if (!item) return
    setPending((list) =>
      list.map((p) => (p.clientId === item.clientId ? { ...p, status: 'sending', error: '' } : p))
    )
    deliver(item)
  }

  const discard = (m) => setPending((list) => list.filter((p) => p.clientId !== m.clientId))

  const typingText =
    typingNames.length === 0
      ? ''
      : typingNames.length === 1
        ? `${typingNames[0]} is typing`
        : typingNames.length === 2
          ? `${typingNames[0]} and ${typingNames[1]} are typing`
          : 'Several people are typing'

  return (
    <>
      {open && (
        <section
          id="chat-panel"
          aria-label="Room chat"
          style={{ '--kb': `${kb}px` }}
          className="chat-open fixed inset-x-2 bottom-[calc(0.5rem+var(--kb))] top-16 z-40 flex flex-col overflow-hidden rounded-3xl border border-line bg-panel shadow-2xl sm:inset-x-auto sm:bottom-24 sm:right-4 sm:top-auto sm:h-[34rem] sm:max-h-[calc(100dvh-8rem)] sm:w-[26rem]"
        >
          <div className="flex items-center justify-between gap-2 border-b border-line px-5 py-2.5">
            <div className="min-w-0">
              <h2 className="font-display text-xl font-bold leading-tight">Chat</h2>
              <button
                onClick={() => setPeopleOpen((v) => !v)}
                aria-expanded={peopleOpen}
                aria-label={`${onlineCount} online. Show who is online.`}
                className="flex items-center gap-1.5 text-xs text-fog transition hover:text-snow"
              >
                <span
                  className={`h-2 w-2 rounded-full ${
                    onlineCount > 0 ? 'bg-emerald-500' : 'bg-fog/50'
                  }`}
                />
                {onlineCount} online
                <svg
                  viewBox="0 0 24 24"
                  className={`h-3 w-3 transition-transform ${peopleOpen ? 'rotate-180' : ''}`}
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="2.5"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  aria-hidden="true"
                >
                  <path d="M6 9l6 6 6-6" />
                </svg>
              </button>
            </div>
            <div className="flex shrink-0 items-center gap-1">
              <button
                onClick={toggleAlerts}
                aria-pressed={alerts}
                aria-label={alerts ? 'Mute chat alerts' : 'Turn chat alerts on'}
                title={alerts ? 'Chat alerts are on. Click to mute.' : 'Chat alerts are muted'}
                className={`grid h-9 w-9 place-items-center rounded-lg transition hover:bg-raised ${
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
                className="rounded-lg px-2.5 py-2 text-sm text-fog transition hover:bg-raised hover:text-snow disabled:opacity-40"
              >
                Clear
              </button>
              <button
                onClick={toggle}
                aria-label="Close chat"
                className="grid h-9 w-9 place-items-center rounded-lg text-fog transition hover:bg-raised hover:text-snow"
              >
                ✕
              </button>
            </div>
          </div>

          {peopleOpen && (
            <ul
              aria-label="Who is online"
              className="msg-pop max-h-40 overflow-y-auto border-b border-line bg-raised/40 px-4 py-1.5"
            >
              {members.map((p) => (
                <li key={p.userId} className="flex items-center gap-3 py-1.5">
                  <span className="relative">
                    <Avatar name={p.name} size={28} />
                    <span
                      className={`absolute -bottom-0.5 -right-0.5 h-3 w-3 rounded-full border-2 border-panel ${
                        p.online ? 'bg-emerald-500' : 'bg-fog/50'
                      }`}
                    />
                  </span>
                  <span className="min-w-0 flex-1 truncate text-sm">
                    {p.name}
                    {p.userId === userId && <span className="text-fog"> (you)</span>}
                  </span>
                  <span className={`text-xs ${p.online ? 'font-medium text-snow' : 'text-fog'}`}>
                    {p.online ? 'Online' : 'Offline'}
                  </span>
                </li>
              ))}
            </ul>
          )}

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

          {showHint && (
            <div className="flex items-center gap-2 border-b border-line bg-raised/50 px-4 py-2 text-xs text-fog">
              <span className="flex-1">Swipe a message to reply. Press and hold to react.</span>
              <button
                onClick={dismissHint}
                aria-label="Dismiss tip"
                className="grid h-7 w-7 place-items-center rounded-lg hover:bg-raised hover:text-snow"
              >
                ✕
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

          <div className="relative min-h-0 flex-1">
            <div
              ref={listRef}
              onScroll={onScroll}
              role="log"
              className="h-full overflow-y-auto overscroll-contain px-3 pb-2 pt-1"
            >
              {rows.length === 0 && (
                <p className="px-2 pt-3 text-sm text-fog">
                  {hiddenCount > 0
                    ? 'You cleared the earlier messages. New ones will show up here.'
                    : 'No messages yet. Say hi to the room.'}
                </p>
              )}

              {rows.map((m, i) => {
                const prev = rows[i - 1]
                const newDay = !prev || dayKey(prev.createdAt) !== dayKey(m.createdAt)
                const first =
                  newDay || prev.userId !== m.userId || m.createdAt - prev.createdAt > GROUP_MS
                return (
                  <div key={m.id}>
                    {newDay && (
                      <div className="my-3 flex justify-center">
                        <span className="rounded-full bg-raised px-3 py-1 text-xs text-fog">
                          {dayLabel(m.createdAt)}
                        </span>
                      </div>
                    )}
                    <ChatMessage
                      m={m}
                      mine={m.mine}
                      first={first}
                      userId={userId}
                      canEdit={!m.status && m.mine && Boolean(onEdit)}
                      canDelete={!m.status && (isHost || m.mine)}
                      menuKind={menuId === m.id ? menuKind : null}
                      flash={flashId === m.id}
                      onMenu={toggleMenu}
                      onReply={startReply}
                      onReact={onReact}
                      onEdit={onEdit}
                      onDelete={onDelete}
                      onJump={jumpTo}
                      onRetry={retry}
                      onDiscard={discard}
                    />
                  </div>
                )
              })}
            </div>

            {!atBottom && (
              <button
                onClick={scrollDown}
                className="msg-pop absolute bottom-3 left-1/2 flex -translate-x-1/2 items-center gap-1.5 rounded-full border border-line bg-panel px-3.5 py-1.5 text-sm font-medium shadow-lg transition hover:bg-raised"
              >
                <svg
                  viewBox="0 0 24 24"
                  className="h-4 w-4"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="2.5"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  aria-hidden="true"
                >
                  <path d="M6 9l6 6 6-6" />
                </svg>
                {newBelow > 0 ? `${newBelow} new` : 'Latest'}
              </button>
            )}
          </div>

          <div aria-live="polite" className="h-6 px-4 text-xs text-fog">
            {typingText && (
              <span className="inline-flex items-center gap-1.5">
                {typingText}
                <span className="typing-dots" aria-hidden="true">
                  <i />
                  <i />
                  <i />
                </span>
              </span>
            )}
          </div>

          {emojiOpen && (
            <div className="msg-pop grid grid-cols-8 gap-1 border-t border-line bg-night/40 p-3">
              {EMOJIS.map((e) => (
                <button
                  key={e}
                  type="button"
                  onClick={() => insertEmoji(e)}
                  aria-label={`Insert ${e}`}
                  className="rounded-lg py-1 text-xl transition hover:bg-raised active:scale-90"
                >
                  {e}
                </button>
              ))}
            </div>
          )}

          {replyTo && (
            <div className="msg-pop flex items-center gap-3 border-t border-line bg-raised/50 px-4 py-2 text-sm">
              <div className="min-w-0 flex-1 border-l-2 border-pulse pl-3">
                <p className="text-xs font-semibold">
                  Replying to {replyTo.userId === userId ? 'yourself' : replyTo.name}
                </p>
                <p className="truncate text-fog">{replyTo.text}</p>
              </div>
              <button
                onClick={() => setReplyTo(null)}
                aria-label="Cancel reply"
                className="grid h-8 w-8 shrink-0 place-items-center rounded-lg text-fog transition hover:bg-raised hover:text-snow"
              >
                ✕
              </button>
            </div>
          )}

          <form
            onSubmit={submit}
            style={{
              paddingBottom: kb > 0 ? '0.75rem' : 'calc(0.75rem + env(safe-area-inset-bottom))',
            }}
            className="flex items-center gap-2 border-t border-line px-3 pt-3"
          >
            <button
              type="button"
              onClick={() => setEmojiOpen((o) => !o)}
              aria-expanded={emojiOpen}
              aria-label="Add an emoji"
              title="Emoji"
              className={`grid h-10 w-10 shrink-0 place-items-center rounded-xl transition ${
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
              autoComplete="off"
              enterKeyHint="send"
              className={`${input} py-2`}
            />
            <button
              disabled={!text.trim()}
              aria-label="Send message"
              className="grid h-10 shrink-0 place-items-center rounded-xl bg-pulse px-4 font-semibold text-night transition hover:brightness-110 disabled:opacity-50"
            >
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
                className="grid h-8 w-8 shrink-0 place-items-center rounded-lg text-fog transition hover:bg-raised hover:text-snow"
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