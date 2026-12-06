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

  // Reload the history every time its tab is opened
  useEffect(() => {
    if (tab !== 'recent') return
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

  const rowProps = { canControl, onToggleFavorite, onPlayNow, onAddToQueue, playlistTools }

  return (
    <section>
      <h2 className="mb-2 text-lg font-semibold">My music</h2>

      <div className="mb-3 flex gap-2">
        {[
          ['favorites', `♥ Favourites (${favorites.length})`],
          ['recent', '🕘 Recently played'],
        ].map(([id, label]) => (
          <button
            key={id}
            onClick={() => setTab(id)}
            className={`rounded-full px-4 py-1 text-sm font-medium ${
              tab === id ? 'bg-emerald-500 text-black' : 'bg-zinc-800 text-zinc-300'
            }`}
          >
            {label}
          </button>
        ))}
      </div>

      {tab === 'favorites' &&
        (favorites.length === 0 ? (
          <p className="rounded-lg bg-zinc-800 p-4 text-sm text-zinc-400">
            No favourites yet. Tap the ♡ on any song to save it here.
          </p>
        ) : (
          <ul className="space-y-2">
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

      {tab === 'recent' &&
        (historyError ? (
          <p className="text-red-400">Could not load your history.</p>
        ) : history === null ? (
          <p className="text-zinc-400">Loading...</p>
        ) : history.length === 0 ? (
          <p className="rounded-lg bg-zinc-800 p-4 text-sm text-zinc-400">
            Nothing here yet. Songs you listen to in rooms will show up here.
          </p>
        ) : (
          <ul className="space-y-2">
            {history.map((h, i) => (
              <SongRow
                key={`${songKey(h.song)}-${i}`}
                song={h.song}
                note={timeAgo(h.playedAt)}
                isFavorite={favoriteKeys.has(songKey(h.song))}
                {...rowProps}
              />
            ))}
          </ul>
        ))}
    </section>
  )
}