import { useEffect, useRef, useState } from 'react'
import { input } from '../lib/ui'

export default function AddToPlaylist({
  song,
  tools,
  className = '',
  mobileLeft = false,
  big = false,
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

  // Where the menu opens so it can't slide off the screen
  const menuSide = big
    ? 'max-sm:left-1/2 max-sm:-translate-x-1/2 sm:left-0'
    : mobileLeft
      ? 'max-sm:left-0 max-sm:right-auto sm:right-0'
      : 'right-0'

  return (
    <div ref={boxRef} className={`relative ${className}`}>
      <button
        onClick={() => setOpen((o) => !o)}
        aria-expanded={open}
        title="Add to a playlist"
        className={`whitespace-nowrap font-medium transition ${
          big
            ? 'h-11 w-full rounded-full bg-night/60 px-4 text-sm text-snow hover:bg-night sm:w-auto'
            : 'w-full rounded-lg bg-raised px-2 py-2 text-[13px] hover:bg-line sm:w-auto sm:px-3 sm:py-1.5 sm:text-sm'
        }`}
      >
        + Playlist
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