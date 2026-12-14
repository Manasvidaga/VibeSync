import { useEffect, useState } from 'react'
import { api } from '../lib/api'
import { songKey } from '../lib/songs'
import { useAuth } from '../hooks/useAuth'
import SongRow from './SongRow'

const softBtn =
  'rounded-lg bg-raised px-3 py-1.5 text-sm font-medium transition hover:bg-line disabled:opacity-40'
const primaryBtn =
  'rounded-lg bg-pulse px-3 py-1.5 text-sm font-semibold text-night transition hover:brightness-110 disabled:opacity-40'

export default function SharedWithMe({
  items,
  status,
  onRefresh,
  onSaved,
  canControl,
  favoriteKeys,
  onToggleFavorite,
  onPlayNow,
  onAddToQueue,
  onAddManyToQueue,
  playlistTools,
}) {
  const { user } = useAuth()
  const [openId, setOpenId] = useState(null)
  const [detail, setDetail] = useState(null)
  const [detailError, setDetailError] = useState(false)
  const [note, setNote] = useState(null) // { text, bad }
  const [saving, setSaving] = useState(false)

  useEffect(() => {
    if (!openId) return
    let cancelled = false
    api
      .get(`/sharing/with-me/${openId}`)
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
  }, [openId])

  const say = (text, bad = false) => {
    setNote({ text, bad })
    setTimeout(() => setNote(null), 3500)
  }

  const saveCopy = async (pl) => {
    setSaving(true)
    try {
      await api.post(`/sharing/with-me/${pl.id}/copy`)
      await onSaved?.()
      say(`Saved "${pl.name}" to your playlists.`)
    } catch (err) {
      say(err.response?.data?.error || "We couldn't save a copy.", true)
    } finally {
      setSaving(false)
    }
  }

  const playAll = (songs) => {
    if (songs.length === 0) return
    onPlayNow(songs[0])
    if (songs.length > 1) onAddManyToQueue(songs.slice(1))
  }

  const open = detail && detail.id === openId ? detail : null

  return (
    <section className="space-y-4">
      <div className="flex items-center justify-between gap-2">
        <p className="text-sm text-fog">Friends can share playlists with {user.email}.</p>
        <button onClick={onRefresh} className={softBtn}>
          Refresh
        </button>
      </div>

      {note && (
        <p role="status" className={`text-sm ${note.bad ? 'text-red-300' : 'text-sync'}`}>
          {note.text}
        </p>
      )}

      {status === 'loading' ? (
        <p className="text-fog">Loading…</p>
      ) : status === 'error' ? (
        <p className="text-red-300">We couldn't load shared playlists. Try Refresh.</p>
      ) : items.length === 0 ? (
        <p className="rounded-2xl border border-dashed border-line px-5 py-6 text-fog">
          Nothing shared with you yet. When a friend shares a playlist using your email, it shows up
          here.
        </p>
      ) : (
        <ul className="space-y-3">
          {items.map((pl) => {
            const isOpen = openId === pl.id
            return (
              <li key={pl.id} className="rounded-2xl border border-line bg-panel">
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
                    <p className="truncate text-sm text-fog">
                      Shared by {pl.owner}, {pl.count} {pl.count === 1 ? 'song' : 'songs'}
                    </p>
                  </div>
                  <span className="text-fog" aria-hidden="true">
                    {isOpen ? '▾' : '▸'}
                  </span>
                </button>

                {isOpen && (
                  <div className="space-y-3 border-t border-line p-3">
                    {detailError ? (
                      <p className="text-red-300">We couldn't load this playlist.</p>
                    ) : !open ? (
                      <p className="text-fog">Loading…</p>
                    ) : (
                      <>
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
                          <button onClick={() => saveCopy(pl)} disabled={saving} className={softBtn}>
                            {saving ? 'Saving…' : 'Save a copy'}
                          </button>
                        </div>
                        {open.songs.length === 0 ? (
                          <p className="text-sm text-fog">This playlist is empty.</p>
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
                                playlistTools={playlistTools}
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