import { useEffect, useRef, useState } from 'react'
import { input } from '../lib/ui'

// An "add to list" icon, used instead of the words on small screens
function ListPlusIcon() {
  return (
    <svg
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="2"
      strokeLinecap="round"
      strokeLinejoin="round"
      className="h-5 w-5"
      aria-hidden="true"
    >
      <path d="M3 6h12M3 12h8M3 18h8" />
      <path d="M17 14v6M14 17h6" />
    </svg>
  )
}

// compact: on phones show just an icon (so it fits in a row of round buttons); on larger screens show "+ Playlist"
export default function AddToPlaylist({
  song,
  tools,
  className = '',
  mobileLeft = false,
  compact = false,
}) {
  const [open, setOpen] = useState(false)
  const [name, setName] = useState('')
  const [msg, setMsg] = useState('')
  const [busy, setBusy] = useState(false)
  const boxRef = useRef(null)

  // Close on outside click or Escape
  useEffect(() => {
    if (!open) return
    const onDown = (e) => {
      if (!boxRef.current?.contains(e.target)) setOpen(false)
    }
    const onKey = (e) => {
      if (e.key === 'Escape') setOpen(false)
    }
    document.addEventListener('mousedown', onDown)
    document.addEventListener('keydown', onKey)
    return () => {
      document.removeEventListener('mousedown', onDown)
      document.removeEventListener('keydown', onKey)
    }
  }, [open])

  const finish = (text) => {
    setMsg(text)
    setTimeout(() => {
      setMsg('')
      setOpen(false)
    }, 1100)
  }

  const add = async (playlist) => {
    if (busy) return
    setBusy(true)
    const res = await tools.addSong(playlist.id, song)
    setBusy(false)
    finish(res.error ?? (res.already ? `Already in ${playlist.name}` : `Added to ${playlist.name}`))
  }

  const createNew = async (e) => {
    e.preventDefault()
    if (!name.trim() || busy) return
    setBusy(true)
    const res = await tools.createWith(name.trim(), song)
    setBusy(false)
    if (!res.error) setName('')
    finish(res.error ?? `Saved to a new playlist, ${name.trim()}`)
  }

  const menuSide = mobileLeft ? 'max-sm:left-0 max-sm:right-auto sm:right-0' : 'right-0'

  return (
    <div ref={boxRef} className={`relative ${className}`}>
      <button
        onClick={() => setOpen((o) => !o)}
        aria-expanded={open}
        title="Add to a playlist"
        aria-label="Add to a playlist"
        className={
          compact
            ? 'grid h-9 w-9 shrink-0 place-items-center rounded-full bg-night/60 text-fog transition hover:text-snow sm:h-auto sm:w-auto sm:place-items-stretch sm:whitespace-nowrap sm:rounded-lg sm:bg-raised sm:px-3 sm:py-1.5 sm:text-sm sm:font-medium sm:text-snow sm:hover:bg-line'
            : 'w-full whitespace-nowrap rounded-lg bg-raised px-2 py-2 text-[13px] font-medium transition hover:bg-line sm:w-auto sm:px-3 sm:py-1.5 sm:text-sm'
        }
      >
        {compact ? (
          <>
            <span className="sm:hidden">
              <ListPlusIcon />
            </span>
            <span className="hidden sm:inline">+ Playlist</span>
          </>
        ) : (
          '+ Playlist'
        )}
      </button>

      {open && (
        <div
          className={`absolute ${menuSide} z-30 mt-2 w-64 max-w-[calc(100vw-2rem)] rounded-2xl border border-line bg-panel p-2 shadow-xl`}
        >
          {msg ? (
            <p className="p-2 text-sm text-sync">{msg}</p>
          ) : (
            <>
              {tools.playlists.length > 0 && (
                <ul className="mb-2 max-h-48 overflow-y-auto">
                  {tools.playlists.map((p) => (
                    <li key={p.id}>
                      <button
                        onClick={() => add(p)}
                        className="flex w-full items-center justify-between rounded-lg px-2 py-1.5 text-left text-sm transition hover:bg-raised"
                      >
                        <span className="truncate">{p.name}</span>
                        <span className="ml-2 shrink-0 text-xs text-fog">{p.count}</span>
                      </button>
                    </li>
                  ))}
                </ul>
              )}
              <form onSubmit={createNew} className="flex gap-2">
                <input
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  placeholder="New playlist name"
                  aria-label="New playlist name"
                  maxLength={60}
                  className={`${input} min-w-0 py-1.5 text-base sm:text-sm`}
                />
                <button className="rounded-lg bg-pulse px-3 text-sm font-semibold text-night transition hover:brightness-110">
                  Create
                </button>
              </form>
            </>
          )}
        </div>
      )}
    </div>
  )
}