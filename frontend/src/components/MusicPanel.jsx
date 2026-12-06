import { useState } from 'react'
import { api } from '../lib/api'
import { songKey } from '../lib/songs'
import SongRow from './SongRow'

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
    } catch (err) {
      setError(err.response?.data?.error || 'Search failed. Is the backend running?')
    } finally {
      setLoading(false)
    }
  }

  return (
    <section>
      <h2 className="mb-2 text-lg font-semibold">Add music</h2>

      <div className="mb-3 flex gap-2">
        {['youtube', 'jamendo'].map((s) => (
          <button
            key={s}
            onClick={() => setSource(s)}
            className={`rounded-full px-4 py-1 text-sm font-medium capitalize ${
              source === s ? 'bg-emerald-500 text-black' : 'bg-zinc-800 text-zinc-300'
            }`}
          >
            {s}
          </button>
        ))}
      </div>

      <form onSubmit={search} className="mb-4 flex gap-2">
        <input
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder="Search for a song..."
          className="flex-1 rounded-lg bg-zinc-800 px-4 py-2 outline-none focus:ring-2 focus:ring-emerald-500"
        />
        <button className="rounded-lg bg-emerald-500 px-5 py-2 font-semibold text-black hover:bg-emerald-400">
          Search
        </button>
      </form>

      {loading && <p className="text-zinc-400">Searching...</p>}
      {error && <p className="text-red-400">{error}</p>}

      <ul className="space-y-2">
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