import { useState } from 'react'
import { EMOJIS, QUICK } from '../lib/emojis'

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

const bigBtn =
  'rounded-lg border border-line bg-panel px-3 py-1.5 text-sm font-medium shadow-md transition hover:bg-raised'
const segBtn = 'px-3 py-1.5 transition hover:bg-raised'

// Reply, Copy and Delete under a message.
// compact = the small segmented bar used on laptops; otherwise big touch-friendly buttons.
export function ActionRow({ mine, text, canDelete, compact = false, onReply, onDelete }) {
  const [confirm, setConfirm] = useState(false)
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

  const askDelete = () => {
    setConfirm(true)
    setTimeout(() => setConfirm(false), 3000)
  }

  if (compact) {
    return (
      <div className={`msg-pop mt-1.5 flex ${mine ? 'justify-end' : 'justify-start pl-9'}`}>
         <div data-msg-menu className="flex items-center divide-x divide-line overflow-hidden rounded-xl border border-line bg-panel text-xs font-medium shadow-lg">
          <button onClick={onReply} className={segBtn}>
            Reply
          </button>
          <button onClick={copy} className={segBtn}>
            {copied ? 'Copied' : 'Copy'}
          </button>
          {canDelete &&
            (confirm ? (
              <button
                onClick={onDelete}
                className="bg-red-500 px-3 py-1.5 font-semibold text-white transition hover:brightness-110"
              >
                Confirm delete
              </button>
            ) : (
              <button onClick={askDelete} className={`${segBtn} hover:text-red-300`}>
                Delete
              </button>
            ))}
        </div>
      </div>
    )
  }

  return (
    <div className={`msg-pop mt-1 flex flex-wrap gap-1.5 ${mine ? 'justify-end' : 'justify-start pl-9'}`}>
      <button onClick={onReply} className={bigBtn}>
        Reply
      </button>
      <button onClick={copy} className={bigBtn}>
        {copied ? 'Copied' : 'Copy'}
      </button>
      {canDelete &&
        (confirm ? (
          <button
            onClick={onDelete}
            className="rounded-lg bg-red-500 px-3 py-1.5 text-sm font-semibold text-white shadow-md transition hover:brightness-110"
          >
            Tap again to delete
          </button>
        ) : (
          <button onClick={askDelete} className={`${bigBtn} hover:text-red-300`}>
            Delete
          </button>
        ))}
    </div>
  )
}