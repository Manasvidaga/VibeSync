import { useEffect, useRef, useState } from 'react'
import AnimatedEmoji from './AnimatedEmoji'
import Avatar from './Avatar'
import Linkify from './Linkify'
import { emojiOnly } from '../lib/emojiOnly'
import { ActionRow, MoreMenu, ReactionPill } from './MessageMenu'


const timeOf = (ms) =>
  new Date(ms).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })

const HOLD_MS = 450 // press and hold this long to open the menu
const ARM_PX = 40 // how far the message must travel to arm the reply

export default function ChatMessage({
  m,
  mine,
  first,
  userId,
  canEdit,
  canDelete,
  menuKind, // null | 'react' | 'more' | 'both'
  flash,
  onMenu,
  onReply,
  onReact,
  onEdit,
  onDelete,
  onJump,
  onRetry,
  onDiscard,
}) {
  const sending = m.status === 'sending'
  const failed = m.status === 'failed'
  const pending = sending || failed
  const myReaction = m.reactions?.find((r) => r.users.includes(userId))?.emoji

  const [editing, setEditing] = useState(false)
  const [draft, setDraft] = useState('')
  const [saving, setSaving] = useState(false)
  const [editError, setEditError] = useState('')

  // A message that is only one to three emoji is shown big and animated, with no bubble.
  // (Replies keep their bubble so the quoted message still has somewhere to sit.)
  const bigEmoji = !m.replyTo ? emojiOnly(m.text) : null
  const showPill = !pending && !editing && (menuKind === 'react' || menuKind === 'both')
  const showActions = !pending && !editing && (menuKind === 'more' || menuKind === 'both')

  const rowRef = useRef(null)
  const iconRef = useRef(null)
  const menuRef = useRef(null)
  const taRef = useRef(null)
  const drag = useRef(null)
  const press = useRef(null)
  const lastType = useRef('mouse')

  // Put the cursor at the end when editing starts
  useEffect(() => {
    if (!editing) return
    const el = taRef.current
    el?.focus()
    el?.setSelectionRange(el.value.length, el.value.length)
  }, [editing])

  // Make sure a freshly opened menu isn't hidden below the edge of the list
  useEffect(() => {
    if (showActions) menuRef.current?.scrollIntoView({ block: 'nearest', behavior: 'smooth' })
  }, [showActions])

  const startEdit = () => {
    setDraft(m.text)
    setEditError('')
    setEditing(true)
    onMenu(null)
  }

  const cancelEdit = () => {
    setEditing(false)
    setEditError('')
  }

  const saveEdit = async () => {
    const value = draft.trim()
    if (!value || saving) return
    if (value === m.text) return cancelEdit()
    setSaving(true)
    const res = await onEdit?.(m.id, value)
    setSaving(false)
    if (res?.ok) return cancelEdit()
    setEditError(res?.error === 'slow_down' ? 'Slow down a little.' : "We couldn't save that. Try again.")
  }

  // Move the message and the reply arrow directly, without re-rendering, for a smooth 60fps swipe
  const paint = (px, animate) => {
    const row = rowRef.current
    const icon = iconRef.current
    if (!row) return
    row.style.transition = animate ? 'transform 220ms cubic-bezier(0.22, 1, 0.36, 1)' : 'none'
    row.style.transform = px ? `translateX(${px}px)` : ''
    if (icon) {
      const k = Math.min(1, px / ARM_PX)
      icon.style.opacity = String(k)
      icon.style.transform = `scale(${0.6 + k * 0.4})`
    }
  }

  const cancelPress = () => {
    clearTimeout(press.current)
    press.current = null
  }

  const onPointerDown = (e) => {
    lastType.current = e.pointerType
    if (e.pointerType === 'mouse' || pending || editing) return
    drag.current = { id: e.pointerId, x: e.clientX, y: e.clientY, active: false, armed: false }
    cancelPress()
    press.current = setTimeout(() => {
      press.current = null
      drag.current = null
      navigator.vibrate?.(10)
      onMenu(m.id, 'both')
    }, HOLD_MS)
  }

  const onPointerMove = (e) => {
    const d = drag.current
    if (!d || e.pointerId !== d.id) return
    const dx = e.clientX - d.x
    const dy = e.clientY - d.y

    if (!d.active) {
      if (Math.abs(dx) > 8 || Math.abs(dy) > 8) cancelPress()
      // vertical scrolling wins
      if (Math.abs(dy) > 10 && Math.abs(dy) > Math.abs(dx)) {
        drag.current = null
        return
      }
      if (dx > 14 && dx > Math.abs(dy) * 1.6) {
        d.active = true
        e.currentTarget.setPointerCapture(e.pointerId)
      } else {
        return
      }
    }

    // A little resistance the further you pull
    const shown = 80 * (1 - Math.exp(-Math.max(0, dx) / 100))
    paint(shown, false)
    if (!d.armed && shown >= ARM_PX) {
      d.armed = true
      navigator.vibrate?.(12)
    } else if (d.armed && shown < ARM_PX) {
      d.armed = false
    }
  }

  const finish = (cancelled) => {
    cancelPress()
    const d = drag.current
    drag.current = null
    if (!d?.active) return
    paint(0, true)
    if (d.armed && !cancelled) onReply(m)
  }

  const tail = first ? (mine ? 'rounded-tr-md' : 'rounded-tl-md') : ''

  return (
    <div
      id={`msg-${m.id}`}
      className={`relative rounded-2xl transition-colors duration-500 ${
        first ? 'mt-3' : 'mt-0.5'
      } ${flash ? 'bg-pulse/15' : ''} ${pending || (m.fresh && !mine) ? 'msg-in' : ''}`}
    >
      {showPill && (
        <ReactionPill
          mine={mine}
          current={myReaction}
          onPick={(emoji) => {
            onReact?.(m.id, emoji)
            onMenu(null)
          }}
        />
      )}

      <div className="relative">
        {/* The reply arrow revealed behind the message while you swipe */}
        <span
          ref={iconRef}
          aria-hidden="true"
          className="pointer-events-none absolute bottom-0 left-1 top-0 my-auto grid h-8 w-8 place-items-center rounded-full bg-raised text-fog opacity-0"
        >
          <ReplyGlyph />
        </span>

        <div
          ref={rowRef}
          onPointerDown={onPointerDown}
          onPointerMove={onPointerMove}
          onPointerUp={() => finish(false)}
          onPointerCancel={() => finish(true)}
          onContextMenu={(e) => {
            if (lastType.current !== 'mouse') e.preventDefault()
          }}
          className={`flex touch-pan-y gap-2 will-change-transform ${mine ? 'flex-row-reverse' : ''}`}
        >
          {!mine &&
            (first ? <Avatar name={m.name} size={28} /> : <span className="w-7 shrink-0" />)}

          <div
            className={`flex min-w-0 max-w-[78%] flex-col sm:max-w-[70%] ${
              mine ? 'items-end' : 'items-start'
            }`}
          >
            {!mine && first && (
              <span className="mb-0.5 px-1 text-xs font-semibold text-fog">{m.name}</span>
            )}

            <div className="group relative max-w-full">
              {/* Laptop only: a small toolbar beside the message, never on top of the text */}
              {!pending && !editing && !menuKind && (
                <div
                  className={`pointer-events-none absolute top-1/2 z-10 -translate-y-1/2 opacity-0 transition-opacity duration-150 focus-within:pointer-events-auto focus-within:opacity-100 group-hover:pointer-events-auto group-hover:opacity-100 ${
                    mine ? 'right-full pr-2' : 'left-full pl-2'
                  }`}
                >
                  <div className="flex gap-0.5 rounded-full border border-line bg-panel p-0.5 shadow-md">
                    <ToolBtn label="Reply" onClick={() => onReply(m)}>
                      <ReplyGlyph />
                    </ToolBtn>
                    <ToolBtn label="React" onClick={() => onMenu(m.id, 'react')}>
                      <SmileIcon />
                    </ToolBtn>
                    <ToolBtn label="More" onClick={() => onMenu(m.id, 'more')}>
                      <ChevronIcon />
                    </ToolBtn>
                  </div>
                </div>
              )}

              {editing ? (
                <div className="w-[min(18rem,68vw)] rounded-2xl border border-pulse bg-night/40 p-2">
                  <textarea
                    ref={taRef}
                    value={draft}
                    onChange={(e) => setDraft(e.target.value)}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter' && !e.shiftKey) {
                        e.preventDefault()
                        saveEdit()
                      } else if (e.key === 'Escape') {
                        e.stopPropagation()
                        cancelEdit()
                      }
                    }}
                    rows={2}
                    maxLength={500}
                    aria-label="Edit message"
                    className="w-full resize-none rounded-lg bg-transparent px-1.5 py-1 text-base text-snow outline-none sm:text-sm"
                  />
                  <div className="mt-1 flex items-center justify-end gap-1.5">
                    {editError && <span className="mr-auto text-xs text-red-300">{editError}</span>}
                    <button
                      type="button"
                      onClick={cancelEdit}
                      className="rounded-lg px-2.5 py-1 text-xs text-fog transition hover:text-snow"
                    >
                      Cancel
                    </button>
                    <button
                      type="button"
                      onClick={saveEdit}
                      disabled={saving || !draft.trim()}
                      className="rounded-lg bg-pulse px-3 py-1 text-xs font-semibold text-night transition hover:brightness-110 disabled:opacity-50"
                    >
                      {saving ? 'Saving…' : 'Save'}
                    </button>
                  </div>
                </div>
              ) : bigEmoji ? (
                <div
                  className={`msg-bubble flex flex-col px-1 pt-1 ${mine ? 'items-end' : 'items-start'} ${
                    sending ? 'opacity-70' : ''
                  } ${failed ? 'rounded-2xl ring-1 ring-red-400/70' : ''}`}
                >
                  <AnimatedEmoji emojis={bigEmoji} label={m.text} />
                  <span className="mt-0.5 px-1 text-[10px] text-fog">
                    {sending
                      ? 'Sending…'
                      : failed
                        ? ''
                        : `${m.editedAt ? 'edited ' : ''}${timeOf(m.createdAt)}`}
                  </span>
                </div>
              ) : (
                <div
                  className={`msg-bubble break-words rounded-2xl px-3 py-1.5 text-sm ${tail} ${
                    mine ? 'bg-pulse text-night' : 'bg-raised text-snow'
                  } ${sending ? 'opacity-70' : ''} ${failed ? 'ring-1 ring-red-400/70' : ''}`}
                >
                  {m.replyTo && (
                    <button
                      type="button"
                      onClick={() => onJump(m.replyTo.id)}
                      className={`mb-1 block w-full rounded-lg border-l-4 px-2.5 py-1 text-left text-xs ${
                        mine ? 'border-night/50 bg-night/15' : 'border-pulse bg-night/40'
                      }`}
                    >
                      <span className="block font-semibold">{m.replyTo.name}</span>
                      <span className="line-clamp-2 break-words opacity-80">{m.replyTo.text}</span>
                    </button>
                  )}

                  <p className="leading-snug">
                    <Linkify text={m.text} />
                    <span
                      className={`ml-2 inline-block translate-y-[3px] text-[10px] ${
                        mine ? 'text-night/70' : 'text-fog'
                      }`}
                    >
                      {sending
                        ? 'Sending…'
                        : failed
                          ? ''
                          : `${m.editedAt ? 'edited ' : ''}${timeOf(m.createdAt)}`}
                    </span>
                  </p>
                </div>
              )}
            </div>

            {m.reactions?.length > 0 && (
              <div
                className={`relative z-[1] -mt-1.5 flex flex-wrap gap-1 px-1 ${
                  mine ? 'justify-end' : ''
                }`}
              >
                {m.reactions.map((r) => {
                  const iReacted = r.users.includes(userId)
                  return (
                    <button
                      key={r.emoji}
                      onClick={() => onReact?.(m.id, r.emoji)}
                      aria-pressed={iReacted}
                      aria-label={`${r.emoji} ${r.users.length}`}
                      className={`msg-pop flex items-center gap-1 rounded-full border px-1.5 py-0.5 text-xs shadow-sm transition ${
                        iReacted
                          ? 'border-pulse bg-panel text-snow'
                          : 'border-line bg-panel text-fog hover:text-snow'
                      }`}
                    >
                      <span>{r.emoji}</span>
                      {r.users.length > 1 && <span className="tabular-nums">{r.users.length}</span>}
                    </button>
                  )
                })}
              </div>
            )}

            {failed && (
              <p className="mt-1 flex flex-wrap items-center gap-x-2 text-xs text-red-300">
                <span>Not sent. {m.error}</span>
                <button
                  onClick={() => onRetry(m)}
                  className="font-semibold underline underline-offset-2"
                >
                  Retry
                </button>
                <button onClick={() => onDiscard(m)} className="underline underline-offset-2">
                  Discard
                </button>
              </p>
            )}
          </div>
        </div>
      </div>

      {showActions && (
        <div ref={menuRef}>
          {menuKind === 'more' ? (
            <MoreMenu
              mine={mine}
              text={m.text}
              canEdit={canEdit}
              canDelete={canDelete}
              onEdit={startEdit}
              onDelete={() => {
                onDelete?.(m.id)
                onMenu(null)
              }}
            />
          ) : (
            <ActionRow
              mine={mine}
              text={m.text}
              canEdit={canEdit}
              canDelete={canDelete}
              onReply={() => onReply(m)}
              onEdit={startEdit}
              onDelete={() => {
                onDelete?.(m.id)
                onMenu(null)
              }}
            />
          )}
        </div>
      )}
    </div>
  )
}

function ToolBtn({ label, onClick, children }) {
  return (
    <button
      type="button"
      onClick={onClick}
      aria-label={label}
      title={label}
      className="grid h-6 w-6 place-items-center rounded-full text-fog transition hover:bg-raised hover:text-snow"
    >
      {children}
    </button>
  )
}

const svgProps = {
  viewBox: '0 0 24 24',
  fill: 'none',
  stroke: 'currentColor',
  strokeWidth: 2,
  strokeLinecap: 'round',
  strokeLinejoin: 'round',
  'aria-hidden': true,
  className: 'h-3.5 w-3.5',
}

function ReplyGlyph() {
  return (
    <svg {...svgProps}>
      <path d="M9 14L4 9l5-5M4 9h10a6 6 0 0 1 6 6v3" />
    </svg>
  )
}

function SmileIcon() {
  return (
    <svg {...svgProps}>
      <circle cx="12" cy="12" r="9" />
      <path d="M8 14s1.5 2 4 2 4-2 4-2M9 9.5h.01M15 9.5h.01" />
    </svg>
  )
}

function ChevronIcon() {
  return (
    <svg {...svgProps}>
      <path d="M6 9l6 6 6-6" />
    </svg>
  )
}