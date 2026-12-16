import { useEffect, useState } from 'react'
import { api } from '../lib/api'
import { songKey } from '../lib/songs'
import SongRow from './SongRow'

const timeAgo = (iso) => {
  const mins = Math.max(0, Math.round((Date.now() - new Date(iso).getTime()) / 60000))
  if (mins < 1) return 'just now'
  if (mins < 60) return `${mins} min ago`
  const hours = Math.round(mins / 60)
  if (hours < 24) return `${hours} h ago`
  return `${Math.round(hours / 24)} d ago`
}

const softBtn =
  'rounded-lg bg-raised px-3 py-1.5 text-sm font-medium transition hover:bg-line disabled:opacity-40'

export default function LibraryPanel({
  favorites,
  favoriteKeys,
  onToggleFavorite,
  canControl,
  onPlayNow,
  onAddToQueue,
  playlistTools,
}) {
  const [tab, setTab] = useState('favorites')
  const [history, setHistory] = useState(null) // null = still loading
  const [historyError, setHistoryError] = useState(false)
  const [confirmClear, setConfirmClear] = useState(false)
  const [notice, setNotice] = useState(null) // { text, bad }

  // Reload the history every time its tab is opened
  useEffect(() => {
    if (tab !== 'history') return
    let cancelled = false
    api
      .get('/me/history')
      .then(({ data }) => {
        if (!cancelled) {
          setHistory(data)
          setHistoryError(false)
        }
      })
      .catch(() => {
        if (!cancelled) setHistoryError(true)
      })
    return () => {
      cancelled = true
    }
  }, [tab])

  const say = (text, bad = false) => {
    setNotice({ text, bad })
    setTimeout(() => setNotice(null), 3500)
  }

  // The song leaves the list at once; if the server says no, it comes back
  const removeOne = async (entry) => {
    const before = history
    setHistory((list) => list.filter((h) => songKey(h.song) !== songKey(entry.song)))
    try {
      await api.delete(
        `/me/history/${encodeURIComponent(entry.song.provider)}/${encodeURIComponent(entry.song.id)}`
      )
    } catch {
      setHistory(before)
      say("We couldn't remove that song. Try again.", true)
    }
  }

  const clearAll = async () => {
    const before = history
    setConfirmClear(false)
    setHistory([])
    try {
      await api.delete('/me/history')
      say('Your history is cleared.')
    } catch {
      setHistory(before)
      say("We couldn't clear your history. Try again.", true)
    }
  }

  const rowProps = { canControl, onToggleFavorite, onPlayNow, onAddToQueue, playlistTools }

  return (
    <section className="space-y-4">
      <div className="flex w-fit rounded-xl bg-night p-1" role="group" aria-label="My music">
        {[
          ['favorites', `Favourites (${favorites.length})`],
          ['history', 'History'],
        ].map(([id, label]) => (
          <button
            key={id}
            onClick={() => setTab(id)}
            aria-pressed={tab === id}
            className={`rounded-lg px-4 py-1.5 text-sm font-medium transition ${
              tab === id ? 'bg-raised text-snow' : 'text-fog hover:text-snow'
            }`}
          >
            {label}
          </button>
        ))}
      </div>

      {notice && (
        <p role="status" className={`text-sm ${notice.bad ? 'text-red-300' : 'text-sync'}`}>
          {notice.text}
        </p>
      )}

      {tab === 'favorites' &&
        (favorites.length === 0 ? (
          <p className="rounded-2xl border border-dashed border-line px-5 py-6 text-fog">
            No favourites yet. Tap the ♡ on any song to keep it here.
          </p>
        ) : (
          <ul className="space-y-1">
            {favorites.map((song) => (
              <SongRow
                key={songKey(song)}
                song={song}
                isFavorite={favoriteKeys.has(songKey(song))}
                {...rowProps}
              />
            ))}
          </ul>
        ))}

      {tab === 'history' &&
        (historyError ? (
          <p className="text-red-300">We couldn't load your history.</p>
        ) : history === null ? (
          <p className="text-fog">Loading…</p>
        ) : history.length === 0 ? (
          <p className="rounded-2xl border border-dashed border-line px-5 py-6 text-fog">
            No history yet. Songs you listen to in rooms will show up here.
          </p>
        ) : (
          <>
            <div className="flex flex-wrap items-center justify-between gap-2">
              <p className="text-sm text-fog">
                {history.length} {history.length === 1 ? 'song' : 'songs'}, newest first
              </p>
              {confirmClear ? (
                <div className="flex flex-wrap items-center gap-2 text-sm">
                  <span>Delete all your history?</span>
                  <button
                    onClick={clearAll}
                    className="rounded-lg bg-red-500 px-3 py-1.5 font-semibold text-white transition hover:brightness-110"
                  >
                    Delete all
                  </button>
                  <button onClick={() => setConfirmClear(false)} className={softBtn}>
                    Keep
                  </button>
                </div>
              ) : (
                <button
                  onClick={() => setConfirmClear(true)}
                  className={`${softBtn} hover:text-red-300`}
                >
                  Clear history
                </button>
              )}
            </div>

            <ul className="space-y-1">
              {history.map((h) => (
                <SongRow
                  key={songKey(h.song)}
                  song={h.song}
                  note={timeAgo(h.playedAt)}
                  isFavorite={favoriteKeys.has(songKey(h.song))}
                  onRemove={() => removeOne(h)}
                  removeLabel="Remove from history"
                  removeIcon="trash"
                  {...rowProps}
                />
              ))}
            </ul>
          </>
        ))}
    </section>
  )
}