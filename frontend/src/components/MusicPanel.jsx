import { useState } from 'react'
import axios from 'axios'

const API = 'http://localhost:5000'

const formatTime = (s) => `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`

export default function MusicPanel({ onPlayNow, onAddToQueue, canControl = true }) {
  const [source, setSource] = useState('youtube')
  const [query, setQuery] = useState('')
  const [results, setResults] = useState([])
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState('')
  const [addedKey, setAddedKey] = useState(null)

  const search = async (e) => {
    e.preventDefault()
    if (!query.trim()) return
    setLoading(true)
    setError('')
    try {
      const url = source === 'youtube' ? '/api/music/youtube' : '/api/music/search'
      const { data } = await axios.get(`${API}${url}`, { params: { q: query } })
      setResults(data)
    } catch (err) {
      setError(err.response?.data?.error || 'Search failed. Is the backend running?')
    } finally {
      setLoading(false)
    }
  }

  const addToQueue = (song) => {
    onAddToQueue(song)
    const key = `${song.provider}-${song.id}`
    setAddedKey(key)
    setTimeout(() => setAddedKey((k) => (k === key ? null : k)), 1500)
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
        {results.map((song) => {
          const key = `${song.provider}-${song.id}`
          return (
            <li key={key} className="flex items-center gap-3 rounded-lg bg-zinc-800 p-3">
              <img src={song.artwork} alt="" className="h-14 w-14 rounded object-cover" />
              <div className="min-w-0 flex-1">
                <p className="truncate font-semibold">{song.title}</p>
                <p className="truncate text-sm text-zinc-400">
                  {song.artist}
                  {song.album ? ` · ${song.album}` : ''}
                  {song.duration ? ` · ${formatTime(song.duration)}` : ''}
                </p>
              </div>
              <button
                onClick={() => onPlayNow(song)}
                disabled={!canControl}
                className="rounded-lg bg-emerald-500 px-3 py-1 text-sm font-semibold text-black hover:bg-emerald-400 disabled:opacity-40"
              >
                Play now
              </button>
              <button
                onClick={() => addToQueue(song)}
                className="w-20 rounded-lg bg-zinc-700 px-3 py-1 text-sm hover:bg-zinc-600"
              >
                {addedKey === key ? 'Added ✓' : '+ Queue'}
              </button>
            </li>
          )
        })}
      </ul>
    </section>
  )
}