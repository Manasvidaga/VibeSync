import { useRef, useState } from 'react'
import axios from 'axios'
import YouTubePlayer from './components/YouTubePlayer'

const API = 'http://localhost:5000'

export default function App() {
  const [source, setSource] = useState('youtube')
  const [query, setQuery] = useState('')
  const [results, setResults] = useState([])
  const [current, setCurrent] = useState(null)
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState('')
  const audioRef = useRef(null)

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

  const play = (song) => {
    setError('')
    setCurrent(song)
    if (song.provider === 'jamendo') {
      setTimeout(() => audioRef.current?.play(), 0)
    }
  }

  const formatTime = (s) => `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`

  return (
    <div className="min-h-screen bg-zinc-900 text-white pb-64">
      <div className="max-w-2xl mx-auto p-6">
        <h1 className="text-3xl font-bold mb-6">Together 🎧</h1>

        <div className="flex gap-2 mb-3">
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

        <form onSubmit={search} className="flex gap-2 mb-6">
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
            <li
              key={`${song.provider}-${song.id}`}
              onClick={() => play(song)}
              className="flex items-center gap-4 rounded-lg bg-zinc-800 p-3 cursor-pointer hover:bg-zinc-700"
            >
              <img src={song.artwork} alt="" className="h-14 w-14 rounded object-cover" />
              <div className="flex-1 min-w-0">
                <p className="font-semibold truncate">{song.title}</p>
                <p className="text-sm text-zinc-400 truncate">
                  {song.artist}
                  {song.album ? ` · ${song.album}` : ''}
                </p>
              </div>
              {song.duration && (
                <span className="text-sm text-zinc-400">{formatTime(song.duration)}</span>
              )}
            </li>
          ))}
        </ul>
      </div>

      {/* YouTube: the video player must stay visible */}
      {current?.provider === 'youtube' && (
        <div className="fixed bottom-4 right-4 w-80 overflow-hidden rounded-xl border border-zinc-700 bg-black shadow-xl">
          <div className="h-52">
            <YouTubePlayer
              videoId={current.videoId}
              onError={() => setError("This video can't be played here. Try another one.")}
            />
          </div>
          <div className="p-2">
            <p className="truncate text-sm font-semibold">{current.title}</p>
            <p className="truncate text-xs text-zinc-400">{current.artist}</p>
          </div>
        </div>
      )}

      {/* Jamendo: audio bar */}
      {current?.provider === 'jamendo' && (
        <div className="fixed bottom-0 inset-x-0 bg-zinc-950 border-t border-zinc-800 p-4">
          <div className="max-w-2xl mx-auto flex items-center gap-4">
            <img src={current.artwork} alt="" className="h-12 w-12 rounded" />
            <div className="min-w-0">
              <p className="font-semibold truncate">{current.title}</p>
              <p className="text-sm text-zinc-400 truncate">{current.artist}</p>
            </div>
            <audio ref={audioRef} src={current.audio} controls className="ml-auto" />
          </div>
        </div>
      )}
    </div>
  )
}