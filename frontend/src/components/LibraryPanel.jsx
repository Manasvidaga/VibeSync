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
    <section className="space-y-4">
      <div className="flex w-fit rounded-xl bg-night p-1" role="group" aria-label="My music">
        {[
          ['favorites', `Favourites (${favorites.length})`],
          ['recent', 'Recently played'],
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

      {tab === 'recent' &&
        (historyError ? (
          <p className="text-red-300">We couldn't load your history.</p>
        ) : history === null ? (
          <p className="text-fog">Loading…</p>
        ) : history.length === 0 ? (
          <p className="rounded-2xl border border-dashed border-line px-5 py-6 text-fog">
            Nothing here yet. Songs you listen to in rooms will show up here.
          </p>
        ) : (
          <ul className="space-y-1">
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