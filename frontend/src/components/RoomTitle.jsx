import { useState } from 'react'
import { input } from '../lib/ui'

export default function RoomTitle({ name, code, isHost, onRename }) {
  const [editing, setEditing] = useState(false)
  const [draft, setDraft] = useState('')

  const start = () => {
    setDraft(name)
    setEditing(true)
  }

  const save = (e) => {
    e.preventDefault()
    onRename(draft.trim())
    setEditing(false)
  }

  if (editing) {
    return (
      <form onSubmit={save} className="flex flex-wrap items-center gap-2">
        <input
          value={draft}
          onChange={(e) => setDraft(e.target.value)}
          onKeyDown={(e) => e.key === 'Escape' && setEditing(false)}
          aria-label="Room name"
          placeholder="Name this room"
          maxLength={40}
          autoFocus
          className={`${input} min-w-0 flex-1 basis-56 py-2 text-base`}
        />
        <button className="rounded-lg bg-pulse px-4 py-2 text-sm font-semibold text-night transition hover:brightness-110">
          Save
        </button>
        <button
          type="button"
          onClick={() => setEditing(false)}
          className="rounded-lg bg-raised px-4 py-2 text-sm font-medium transition hover:bg-line"
        >
          Cancel
        </button>
      </form>
    )
  }

  return (
    <div className="flex min-w-0 flex-wrap items-center gap-x-3 gap-y-1">
      <h1 className="min-w-0 max-w-full truncate font-display text-2xl font-extrabold sm:text-3xl">
        {name || (isHost ? 'Untitled room' : `Room ${code}`)}
      </h1>
      {isHost && (
        <button
          onClick={start}
          className="rounded-lg bg-raised px-3 py-1 text-sm font-medium text-fog transition hover:bg-line hover:text-snow"
        >
          {name ? 'Rename' : 'Name this room'}
        </button>
      )}
    </div>
  )
}