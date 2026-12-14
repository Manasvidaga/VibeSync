import { useEffect, useState } from 'react'
import { api } from '../lib/api'
import { songKey } from '../lib/songs'
import { input } from '../lib/ui'
import SharePanel from './SharePanel'
import SongRow from './SongRow'

const softBtn =
  'rounded-lg bg-raised px-3 py-1.5 text-sm font-medium transition hover:bg-line disabled:opacity-40'
const primaryBtn =
  'rounded-lg bg-pulse px-3 py-1.5 text-sm font-semibold text-night transition hover:brightness-110 disabled:opacity-40'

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
  const [notice, setNotice] = useState(null) // { text, bad }
  const [editingId, setEditingId] = useState(null)
  const [editName, setEditName] = useState('')
  const [confirmDeleteId, setConfirmDeleteId] = useState(null)
  const [sharingId, setSharingId] = useState(null)
  const [savingQueue, setSavingQueue] = useState(false)
  const [queueName, setQueueName] = useState('Room playlist')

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

  const say = (text, bad = false) => {
    setNotice({ text, bad })
    setTimeout(() => setNotice(null), 3500)
  }

  const queueSongs = [nowPlaying, ...queue.map((q) => q.song)].filter(Boolean)

  const submitNew = async (e) => {
    e.preventDefault()
    if (!newName.trim()) return
    const res = await create(newName.trim())
    if (res.error) return say(res.error, true)
    setNewName('')
    setOpenId(res.playlist.id)
  }

  const submitSaveQueue = async (e) => {
    e.preventDefault()
    const name = queueName.trim()
    if (!name) return
    const res = await create(name, queueSongs)
    if (res.error) return say(res.error, true)
    setSavingQueue(false)
    say(`Saved ${queueSongs.length} song${queueSongs.length === 1 ? '' : 's'} to "${name}".`)
  }

  const startRename = (pl) => {
    setConfirmDeleteId(null)
    setEditingId(pl.id)
    setEditName(pl.name)
  }

  const submitRename = async (e, pl) => {
    e.preventDefault()
    const name = editName.trim()
    if (!name) return
    if (name !== pl.name) {
      const res = await rename(pl.id, name)
      if (res.error) return say(res.error, true)
    }
    setEditingId(null)
  }

  const deletePlaylist = async (pl) => {
    const res = await remove(pl.id)
    if (res.error) return say(res.error, true)
    setConfirmDeleteId(null)
    setSharingId(null)
    setOpenId(null)
  }

  const playAll = (songs) => {
    if (songs.length === 0) return
    onPlayNow(songs[0])
    if (songs.length > 1) onAddManyToQueue(songs.slice(1))
  }

  const open = detail && detail.id === openId ? detail : null

  return (
    <section className="space-y-4">
      <div className="flex flex-wrap gap-2">
        <form onSubmit={submitNew} className="flex min-w-0 flex-1 basis-64 gap-2">
          <input
            value={newName}
            onChange={(e) => setNewName(e.target.value)}
            placeholder="Name a new playlist"
            aria-label="New playlist name"
            maxLength={60}
            className={input}
          />
          <button className="rounded-xl bg-pulse px-5 font-semibold text-night transition hover:brightness-110">
            Create
          </button>
        </form>
        <button
          onClick={() => setSavingQueue((s) => !s)}
          aria-expanded={savingQueue}
          className="rounded-xl bg-raised px-4 py-2 text-sm font-medium transition hover:bg-line"
        >
          Save queue as playlist
        </button>
      </div>

      {savingQueue &&
        (queueSongs.length === 0 ? (
          <p className="rounded-2xl bg-raised/60 px-4 py-3 text-sm text-fog">
            Nothing to save yet. Play or queue a few songs first.
          </p>
        ) : (
          <form
            onSubmit={submitSaveQueue}
            className="flex flex-wrap items-center gap-2 rounded-2xl bg-raised/60 p-3"
          >
            <label htmlFor="queue-playlist-name" className="text-sm text-fog">
              Save {queueSongs.length} {queueSongs.length === 1 ? 'song' : 'songs'} as
            </label>
            <input
              id="queue-playlist-name"
              value={queueName}
              onChange={(e) => setQueueName(e.target.value)}
              maxLength={60}
              autoFocus
              className={`${input} min-w-0 flex-1 basis-40 py-2`}
            />
            <button className={primaryBtn}>Save</button>
            <button type="button" onClick={() => setSavingQueue(false)} className={softBtn}>
              Cancel
            </button>
          </form>
        ))}

      {notice && (
        <p role="status" className={`text-sm ${notice.bad ? 'text-red-300' : 'text-sync'}`}>
          {notice.text}
        </p>
      )}

      {playlists.length === 0 ? (
        <p className="rounded-2xl border border-dashed border-line px-5 py-6 text-fog">
          No playlists yet. Name one above, or tap "+ Playlist" on any song.
        </p>
      ) : (
        <ul className="space-y-3">
          {playlists.map((pl) => {
            const isOpen = openId === pl.id
            const editing = editingId === pl.id
            return (
              <li key={pl.id} className="rounded-2xl border border-line bg-panel">
                {editing ? (
                  <form
                    onSubmit={(e) => submitRename(e, pl)}
                    className="flex flex-wrap items-center gap-2 p-3"
                  >
                    <input
                      value={editName}
                      onChange={(e) => setEditName(e.target.value)}
                      onKeyDown={(e) => e.key === 'Escape' && setEditingId(null)}
                      aria-label="Playlist name"
                      maxLength={60}
                      autoFocus
                      className={`${input} min-w-0 flex-1 basis-40 py-2`}
                    />
                    <button className={primaryBtn}>Save</button>
                    <button type="button" onClick={() => setEditingId(null)} className={softBtn}>
                      Cancel
                    </button>
                  </form>
                ) : (
                  <button
                    onClick={() => setOpenId(isOpen ? null : pl.id)}
                    aria-expanded={isOpen}
                    className="flex w-full items-center gap-3 p-3 text-left"
                  >
                    {pl.cover ? (
                      <img src={pl.cover} alt="" className="h-12 w-12 shrink-0 rounded-xl object-cover" />
                    ) : (
                      <div className="grid h-12 w-12 shrink-0 place-items-center rounded-xl bg-raised text-xl">
                        ♪
                      </div>
                    )}
                    <div className="min-w-0 flex-1">
                      <p className="truncate font-medium">{pl.name}</p>
                      <p className="text-sm text-fog">
                        {pl.count} {pl.count === 1 ? 'song' : 'songs'}
                      </p>
                    </div>
                    <span className="text-fog" aria-hidden="true">
                      {isOpen ? '▾' : '▸'}
                    </span>
                  </button>
                )}

                {isOpen && (
                  <div className="space-y-3 border-t border-line p-3">
                    {detailError ? (
                      <p className="text-red-300">We couldn't load this playlist.</p>
                    ) : !open ? (
                      <p className="text-fog">Loading…</p>
                    ) : (
                      <>
                        {confirmDeleteId === pl.id ? (
                          <div className="flex flex-wrap items-center gap-2">
                            <span className="text-sm text-fog">Delete "{pl.name}" for good?</span>
                            <button
                              onClick={() => deletePlaylist(pl)}
                              className="rounded-lg bg-red-500 px-3 py-1.5 text-sm font-semibold text-white transition hover:brightness-110"
                            >
                              Yes, delete
                            </button>
                            <button onClick={() => setConfirmDeleteId(null)} className={softBtn}>
                              Keep it
                            </button>
                          </div>
                        ) : (
                          <div className="flex flex-wrap gap-2">
                            <button
                              onClick={() => playAll(open.songs)}
                              disabled={!canControl || open.songs.length === 0}
                              className={primaryBtn}
                            >
                              Play
                            </button>
                            <button
                              onClick={() => onAddManyToQueue(open.songs)}
                              disabled={open.songs.length === 0}
                              className={softBtn}
                            >
                              Queue all
                            </button>
                            <button
                              onClick={() => setSharingId((id) => (id === pl.id ? null : pl.id))}
                              aria-expanded={sharingId === pl.id}
                              className={softBtn}
                            >
                              Share
                            </button>
                            <button onClick={() => startRename(pl)} className={softBtn}>
                              Rename
                            </button>
                            <button
                              onClick={() => setConfirmDeleteId(pl.id)}
                              className={`${softBtn} hover:text-red-300`}
                            >
                              Delete
                            </button>
                          </div>
                        )}

                        {sharingId === pl.id && <SharePanel playlistId={pl.id} name={pl.name} />}

                        {open.songs.length === 0 ? (
                          <p className="text-sm text-fog">
                            Empty. Tap "+ Playlist" on any song to add it here.
                          </p>
                        ) : (
                          <ul className="space-y-1">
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