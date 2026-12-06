import { useEffect, useRef, useState } from 'react'

export default function AddToPlaylist({ song, tools }) {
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
    }, 1000)
  }

  const add = async (playlist) => {
    if (busy) return
    setBusy(true)
    const res = await tools.addSong(playlist.id, song)
    setBusy(false)
    finish(res.error ?? (res.already ? `Already in ${playlist.name}` : `Added to ${playlist.name} ✓`))
  }

  const createNew = async (e) => {
    e.preventDefault()
    if (!name.trim() || busy) return
    setBusy(true)
    const res = await tools.createWith(name.trim(), song)
    setBusy(false)
    if (!res.error) setName('')
    finish(res.error ?? 'Saved to a new playlist ✓')
  }

  return (
    <div ref={boxRef} className="relative">
      <button
        onClick={() => setOpen((o) => !o)}
        aria-expanded={open}
        title="Add to playlist"
        className="rounded-lg bg-zinc-700 px-3 py-1 text-sm hover:bg-zinc-600"
      >
        ＋ Playlist
      </button>

      {open && (
        <div className="absolute right-0 z-30 mt-2 w-64 rounded-lg border border-zinc-700 bg-zinc-900 p-2 shadow-xl">
          {msg ? (
            <p className="p-2 text-sm text-emerald-400">{msg}</p>
          ) : (
            <>
              {tools.playlists.length > 0 && (
                <ul className="mb-2 max-h-48 overflow-y-auto">
                  {tools.playlists.map((p) => (
                    <li key={p.id}>
                      <button
                        onClick={() => add(p)}
                        className="flex w-full items-center justify-between rounded px-2 py-1.5 text-left text-sm hover:bg-zinc-800"
                      >
                        <span className="truncate">{p.name}</span>
                        <span className="ml-2 shrink-0 text-xs text-zinc-500">{p.count}</span>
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
                  maxLength={60}
                  className="min-w-0 flex-1 rounded bg-zinc-800 px-2 py-1 text-sm outline-none focus:ring-1 focus:ring-emerald-500"
                />
                <button className="rounded bg-emerald-500 px-2 py-1 text-sm font-semibold text-black hover:bg-emerald-400">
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