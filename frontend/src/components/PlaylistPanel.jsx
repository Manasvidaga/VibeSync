import { useEffect, useState } from 'react'
import { api } from '../lib/api'
import { songKey } from '../lib/songs'
import SongRow from './SongRow'

export default function PlaylistPanel({
  manager,
  nowPlaying,
  queue,
  canControl,
  favoriteKeys,
  onToggleFavorite,
  onPlayNow,
  onAddToQueue,
  onAddManyToQueue,
}) {
  const { playlists, version, create, rename, remove, removeSong, tools } = manager
  const [newName, setNewName] = useState('')
  const [openId, setOpenId] = useState(null)
  const [detail, setDetail] = useState(null)
  const [detailError, setDetailError] = useState(false)
  const [notice, setNotice] = useState('')

  // Load the songs of the open playlist (and reload after any change)
  useEffect(() => {
    if (!openId) return
    let cancelled = false
    api
      .get(`/me/playlists/${openId}`)
      .then(({ data }) => {
        if (!cancelled) {
          setDetail(data)
          setDetailError(false)
        }
      })
      .catch(() => {
        if (!cancelled) setDetailError(true)
      })
    return () => {
      cancelled = true
    }
  }, [openId, version])

  const say = (text) => {
    setNotice(text)
    setTimeout(() => setNotice(''), 3000)
  }

  const submitNew = async (e) => {
    e.preventDefault()
    if (!newName.trim()) return
    const res = await create(newName.trim())
    if (res.error) return say(res.error)
    setNewName('')
    setOpenId(res.playlist.id)
  }

  const saveQueue = async () => {
    const songs = [nowPlaying, ...queue.map((q) => q.song)].filter(Boolean)
    if (songs.length === 0) return say('Nothing to save yet. Play or queue some songs first.')
    const name = window.prompt('Name for this playlist', 'Room playlist')
    if (!name?.trim()) return
    const res = await create(name.trim(), songs)
    say(res.error ?? `Saved ${songs.length} song${songs.length === 1 ? '' : 's'} ✓`)
  }

  const playAll = (songs) => {
    if (songs.length === 0) return
    onPlayNow(songs[0])
    if (songs.length > 1) onAddManyToQueue(songs.slice(1))
  }

  const renamePlaylist = async (pl) => {
    const name = window.prompt('Rename playlist', pl.name)
    if (!name?.trim() || name.trim() === pl.name) return
    const res = await rename(pl.id, name.trim())
    if (res.error) say(res.error)
  }

  const deletePlaylist = async (pl) => {
    if (!window.confirm(`Delete the playlist "${pl.name}"?`)) return
    const res = await remove(pl.id)
    if (res.error) return say(res.error)
    setOpenId(null)
  }

  const open = detail && detail.id === openId ? detail : null

  return (
    <section>
      <div className="mb-2 flex items-center justify-between gap-2">
        <h2 className="text-lg font-semibold">My playlists</h2>
        <button
          onClick={saveQueue}
          className="rounded-lg bg-zinc-800 px-3 py-1 text-sm hover:bg-zinc-700"
        >
          💾 Save queue as playlist
        </button>
      </div>

      <form onSubmit={submitNew} className="mb-3 flex gap-2">
        <input
          value={newName}
          onChange={(e) => setNewName(e.target.value)}
          placeholder="New playlist name"
          maxLength={60}
          className="flex-1 rounded-lg bg-zinc-800 px-4 py-2 outline-none focus:ring-2 focus:ring-emerald-500"
        />
        <button className="rounded-lg bg-emerald-500 px-5 py-2 font-semibold text-black hover:bg-emerald-400">
          Create
        </button>
      </form>

      {notice && <p className="mb-3 text-sm text-amber-400">{notice}</p>}

      {playlists.length === 0 ? (
        <p className="rounded-lg bg-zinc-800 p-4 text-sm text-zinc-400">
          No playlists yet. Create one above, or tap "＋ Playlist" on any song.
        </p>
      ) : (
        <ul className="space-y-2">
          {playlists.map((pl) => {
            const isOpen = openId === pl.id
            return (
              <li key={pl.id} className="rounded-lg bg-zinc-800">
                <button
                  onClick={() => setOpenId(isOpen ? null : pl.id)}
                  aria-expanded={isOpen}
                  className="flex w-full items-center gap-3 p-3 text-left"
                >
                  {pl.cover ? (
                    <img src={pl.cover} alt="" className="h-12 w-12 shrink-0 rounded object-cover" />
                  ) : (
                    <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded bg-zinc-700 text-xl">
                      🎵
                    </div>
                  )}
                  <div className="min-w-0 flex-1">
                    <p className="truncate font-semibold">{pl.name}</p>
                    <p className="text-xs text-zinc-400">
                      {pl.count} {pl.count === 1 ? 'song' : 'songs'}
                    </p>
                  </div>
                  <span className="text-zinc-500">{isOpen ? '▾' : '▸'}</span>
                </button>

                {isOpen && (
                  <div className="space-y-3 border-t border-zinc-700 p-3">
                    {detailError ? (
                      <p className="text-red-400">Could not load this playlist.</p>
                    ) : !open ? (
                      <p className="text-zinc-400">Loading...</p>
                    ) : (
                      <>
                        <div className="flex flex-wrap gap-2">
                          <button
                            onClick={() => playAll(open.songs)}
                            disabled={!canControl || open.songs.length === 0}
                            className="rounded-lg bg-emerald-500 px-3 py-1 text-sm font-semibold text-black hover:bg-emerald-400 disabled:opacity-40"
                          >
                            ▶ Play
                          </button>
                          <button
                            onClick={() => onAddManyToQueue(open.songs)}
                            disabled={open.songs.length === 0}
                            className="rounded-lg bg-zinc-700 px-3 py-1 text-sm hover:bg-zinc-600 disabled:opacity-40"
                          >
                            Queue all
                          </button>
                          <button
                            onClick={() => renamePlaylist(pl)}
                            className="rounded-lg bg-zinc-700 px-3 py-1 text-sm hover:bg-zinc-600"
                          >
                            Rename
                          </button>
                          <button
                            onClick={() => deletePlaylist(pl)}
                            className="rounded-lg bg-zinc-700 px-3 py-1 text-sm hover:bg-red-500"
                          >
                            Delete
                          </button>
                        </div>

                        {open.songs.length === 0 ? (
                          <p className="text-sm text-zinc-400">
                            Empty. Tap "＋ Playlist" on any song to add it here.
                          </p>
                        ) : (
                          <ul className="space-y-2">
                            {open.songs.map((song) => (
                              <SongRow
                                key={songKey(song)}
                                song={song}
                                canControl={canControl}
                                isFavorite={favoriteKeys.has(songKey(song))}
                                onToggleFavorite={onToggleFavorite}
                                onPlayNow={onPlayNow}
                                onAddToQueue={onAddToQueue}
                                playlistTools={tools}
                                onRemove={(s) => removeSong(pl.id, s)}
                              />
                            ))}
                          </ul>
                        )}
                      </>
                    )}
                  </div>
                )}
              </li>
            )
          })}
        </ul>
      )}
    </section>
  )
}