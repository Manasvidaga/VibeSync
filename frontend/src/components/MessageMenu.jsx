import { useState } from 'react'
import { EMOJIS, QUICK } from '../lib/emojis'

const svg = {
  viewBox: '0 0 24 24',
  fill: 'none',
  stroke: 'currentColor',
  strokeWidth: 2,
  strokeLinecap: 'round',
  strokeLinejoin: 'round',
  'aria-hidden': true,
  className: 'h-4 w-4 shrink-0',
}

export function ReplyIcon() {
  return (
    <svg {...svg}>
      <path d="M9 14L4 9l5-5M4 9h10a6 6 0 0 1 6 6v3" />
    </svg>
  )
}

export function PenIcon() {
  return (
    <svg {...svg}>
      <path d="M12 20h9M16.5 3.5a2.12 2.12 0 0 1 3 3L7 19l-4 1 1-4 12.5-12.5z" />
    </svg>
  )
}

export function CopyIcon() {
  return (
    <svg {...svg}>
      <rect x="9" y="9" width="13" height="13" rx="2" />
      <path d="M5 15H4a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2v1" />
    </svg>
  )
}

export function TrashIcon() {
  return (
    <svg {...svg}>
      <path d="M3 6h18" />
      <path d="M19 6v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6m3 0V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2" />
      <path d="M10 11v6M14 11v6" />
    </svg>
  )
}

// Copies text and shows "Copied" for a moment
function useCopy(text) {
  const [copied, setCopied] = useState(false)
  const copy = async () => {
    try {
      await navigator.clipboard.writeText(text)
      setCopied(true)
      setTimeout(() => setCopied(false), 1500)
    } catch {
      // clipboard blocked, nothing to do
    }
  }
  return [copied, copy]
}

// The floating pill of reactions above a message, like WhatsApp's
export function ReactionPill({ mine, current, onPick }) {
  const [more, setMore] = useState(false)

  return (
    <div className={`msg-pop mb-1.5 flex flex-col gap-1 ${mine ? 'items-end' : 'items-start pl-9'}`}>
      <div data-msg-menu className="flex items-center gap-0.5 rounded-full border border-line bg-panel px-1.5 py-1 shadow-xl">
        {QUICK.map((e) => (
          <button
            key={e}
            onClick={() => onPick(e)}
            aria-label={`React with ${e}`}
            aria-pressed={current === e}
            className={`grid h-8 w-8 place-items-center rounded-full text-xl transition hover:scale-125 active:scale-95 ${
              current === e ? 'bg-raised' : ''
            }`}
          >
            {e}
          </button>
        ))}
        <button
          onClick={() => setMore((v) => !v)}
          aria-expanded={more}
          aria-label="More emojis"
          className={`grid h-8 w-8 place-items-center rounded-full bg-raised text-lg font-bold text-fog transition hover:text-snow ${
            more ? 'rotate-45' : ''
          }`}
        >
          +
        </button>
      </div>

      {more && (
        <div data-msg-menu className="msg-pop grid max-h-40 w-full grid-cols-8 gap-0.5 overflow-y-auto rounded-2xl border border-line bg-panel p-2 shadow-xl">
          {EMOJIS.map((e) => (
            <button
              key={e}
              onClick={() => onPick(e)}
              aria-label={`React with ${e}`}
              className="rounded-lg py-1 text-xl transition hover:bg-raised active:scale-90"
            >
              {e}
            </button>
          ))}
        </div>
      )}
    </div>
  )
}

const itemBtn =
  'flex w-full items-center gap-3 px-3.5 py-2 text-left text-sm transition hover:bg-raised focus-visible:bg-raised'

// The small popup behind the ⌄ button on laptops: Edit, Copy, Delete
export function MoreMenu({ mine, text, canEdit, canDelete, onEdit, onDelete }) {
  const [copied, copy] = useCopy(text)
  const [confirm, setConfirm] = useState(false)

  return (
    <div className={`mt-1.5 flex ${mine ? 'justify-end' : 'justify-start pl-9'}`}>
      <div
        data-msg-menu
        role="menu"
        aria-label="Message options"
        style={{ transformOrigin: mine ? 'top right' : 'top left' }}
        className="menu-pop w-48 overflow-hidden rounded-xl border border-line bg-panel py-1 shadow-xl"
      >
        {canEdit && (
          <button role="menuitem" onClick={onEdit} className={itemBtn}>
            <span className="text-fog">
              <PenIcon />
            </span>
            Edit
          </button>
        )}
        <button role="menuitem" onClick={copy} className={itemBtn}>
          <span className="text-fog">
            <CopyIcon />
          </span>
          {copied ? 'Copied' : 'Copy'}
        </button>
        {canDelete &&
          (confirm ? (
            <div className="px-3.5 py-2">
              <p className="mb-2 text-sm">Delete this message?</p>
              <div className="flex gap-1.5">
                <button
                  onClick={onDelete}
                  className="flex-1 rounded-lg bg-red-500 px-2 py-1.5 text-xs font-semibold text-white transition hover:brightness-110"
                >
                  Yes, delete
                </button>
                <button
                  onClick={() => setConfirm(false)}
                  className="flex-1 rounded-lg bg-raised px-2 py-1.5 text-xs font-medium transition hover:bg-line"
                >
                  Keep
                </button>
              </div>
            </div>
          ) : (
            <button
              role="menuitem"
              onClick={() => setConfirm(true)}
              className={`${itemBtn} hover:text-red-300`}
            >
              <span className="text-fog">
                <TrashIcon />
              </span>
              Delete
            </button>
          ))}
      </div>
    </div>
  )
}

const actionBtn =
  'flex min-w-0 flex-col items-center justify-center gap-1 rounded-xl border border-line bg-panel px-1 py-2 text-xs font-medium shadow-md transition hover:bg-raised active:scale-95'

// The row of buttons that appears under a message after a press and hold on a phone.
// Every button gets an equal share of one line, whether there are three or four.
export function ActionRow({ text, canEdit, canDelete, onReply, onEdit, onDelete }) {
  const [copied, copy] = useCopy(text)
  const [confirm, setConfirm] = useState(false)

  const askDelete = () => {
    setConfirm(true)
    setTimeout(() => setConfirm(false), 3000)
  }

  return (
    <div data-msg-menu="row" className="msg-pop mt-1.5 grid auto-cols-fr grid-flow-col gap-1.5 px-1">
      <button onClick={onReply} className={actionBtn}>
        <ReplyIcon />
        Reply
      </button>
      {canEdit && (
        <button onClick={onEdit} className={actionBtn}>
          <PenIcon />
          Edit
        </button>
      )}
      <button onClick={copy} className={actionBtn}>
        <CopyIcon />
        {copied ? 'Copied' : 'Copy'}
      </button>
      {canDelete &&
        (confirm ? (
          <button
            onClick={onDelete}
            className="flex min-w-0 flex-col items-center justify-center gap-1 rounded-xl bg-red-500 px-1 py-2 text-xs font-semibold text-white shadow-md transition hover:brightness-110 active:scale-95"
          >
            <TrashIcon />
            Confirm
          </button>
        ) : (
          <button onClick={askDelete} className={`${actionBtn} hover:text-red-300`}>
            <TrashIcon />
            Delete
          </button>
        ))}
    </div>
  )
}