import { useState } from 'react'
import { api } from '../lib/api'
import { songKey } from '../lib/songs'
import { input } from '../lib/ui'
import SongRow from './SongRow'

const SOURCES = [
  ['youtube', 'Music', 'Most songs live here. The video tile stays visible while it plays.'],
  ['jamendo', 'Jamendo music', 'Free music from independent artists. Plays as audio only.'],
]

export default function MusicPanel({
  canControl = true,
  favoriteKeys,
  onToggleFavorite,
  onPlayNow,
  onAddToQueue,
  playlistTools,
}) {
  const [source, setSource] = useState('youtube')
  const [query, setQuery] = useState('')
  const [results, setResults] = useState([])
  const [searched, setSearched] = useState(false)
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState('')

  const search = async (e) => {
    e.preventDefault()
    if (!query.trim()) return
    setLoading(true)
    setError('')
    try {
      const path = source === 'youtube' ? '/music/youtube' : '/music/search'
      const { data } = await api.get(path, { params: { q: query } })
      setResults(data)
      setSearched(true)
    } catch (err) {
      setError(err.response?.data?.error || "Search didn't work. Check that the backend is running.")
    } finally {
      setLoading(false)
    }
  }

  const hint = SOURCES.find(([id]) => id === source)[2]

  return (
    <section className="space-y-4">
      <form onSubmit={search} className="flex gap-2">
        <input
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder="Search for a song, artist or album"
          aria-label="Search for music"
          className={input}
        />
        <button className="rounded-xl bg-pulse px-6 font-semibold text-night transition hover:brightness-110">
          Search
        </button>
      </form>

      <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
        <div className="flex rounded-xl bg-night p-1" role="group" aria-label="Music source">
          {SOURCES.map(([id, label]) => (
            <button
              key={id}
              onClick={() => setSource(id)}
              aria-pressed={source === id}
              className={`rounded-lg px-3 py-1 text-sm font-medium transition ${
                source === id ? 'bg-raised text-snow' : 'text-fog hover:text-snow'
              }`}
            >
              {label}
            </button>
          ))}
        </div>
        <p className="text-sm text-fog">{hint}</p>
      </div>

      {loading && <p className="text-fog">Searching…</p>}
      {error && (
        <p role="alert" className="rounded-xl bg-red-500/15 px-4 py-3 text-sm text-red-300">
          {error}
        </p>
      )}
      {!loading && !error && searched && results.length === 0 && (
        <p className="text-fog">No matches. Try different words or switch the source.</p>
      )}
      {!searched && !loading && (
        <p className="rounded-2xl border border-dashed border-line px-5 py-6 text-fog">
          Search above, then hit Play now to start it for everyone, or Queue to line it up.
        </p>
      )}

      <ul className="space-y-1">
        {results.map((song) => (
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
    </section>
  )
}