import { useEffect, useRef, useState } from 'react'
import { api } from '../lib/api'
import { songKey } from '../lib/songs'
import { input } from '../lib/ui'
import SongRow from './SongRow'

const SOURCES = [
  ['youtube', 'YouTube', 'Most songs live here. Suggestions appear as you type.'],
  ['jamendo', 'Jamendo', 'Free music from independent artists. Plays as audio only.'],
]

const RECENT_KEY = 'vibesync:recentSearches'

const loadRecent = () => {
  try {
    const v = JSON.parse(localStorage.getItem(RECENT_KEY) || '[]')
    return Array.isArray(v) ? v.filter((s) => typeof s === 'string').slice(0, 6) : []
  } catch {
    return []
  }
}

const saveRecent = (list) => {
  try {
    localStorage.setItem(RECENT_KEY, JSON.stringify(list))
  } catch {
    // storage unavailable, recent searches just won't be remembered
  }
}

const GLYPHS = {
  recent: <path d="M12 7v5l3 2M21 12a9 9 0 1 1-3-6.7M21 4v5h-5" />,
  artist: (
    <>
      <circle cx="12" cy="8" r="4" />
      <path d="M4 21c0-4 3.6-6 8-6s8 2 8 6" />
    </>
  ),
  song: (
    <>
      <path d="M9 18V5l11-2v13" />
      <circle cx="6" cy="18" r="3" />
      <circle cx="17" cy="16" r="3" />
    </>
  ),
}

function Glyph({ kind }) {
  return (
    <svg
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="2"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
      className="h-4 w-4 shrink-0 text-fog"
    >
      {GLYPHS[kind] || GLYPHS.song}
    </svg>
  )
}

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
  const [suggestions, setSuggestions] = useState([])
  const [listOpen, setListOpen] = useState(false)
  const [active, setActive] = useState(-1)
  const [recent, setRecent] = useState(loadRecent)
  const boxRef = useRef(null)

  const q = query.trim()

  // Ask for suggestions shortly after typing pauses
  useEffect(() => {
    if (source !== 'youtube' || q.length < 2) return
    let cancelled = false
    const t = setTimeout(() => {
      api
        .get('/suggest', { params: { q } })
        .then(({ data }) => {
          if (cancelled) return
          setSuggestions(data.items || [])
          setActive(-1)
        })
        .catch(() => {})
    }, 250)
    return () => {
      cancelled = true
      clearTimeout(t)
    }
  }, [q, source])

  // Close the list when tapping or clicking anywhere else
  useEffect(() => {
    const onDown = (e) => {
      if (!boxRef.current?.contains(e.target)) setListOpen(false)
    }
    document.addEventListener('pointerdown', onDown)
    return () => document.removeEventListener('pointerdown', onDown)
  }, [])

  const items =
    source !== 'youtube'
      ? []
      : q.length >= 2
        ? suggestions
        : recent.map((text) => ({ kind: 'recent', text, title: text, artist: '' }))
  const open = listOpen && items.length > 0

  const doSearch = async (term) => {
    const text = term.trim()
    if (!text) return
    setQuery(text)
    setListOpen(false)
    setActive(-1)
    setLoading(true)
    setError('')
    try {
      const path = source === 'youtube' ? '/music/youtube' : '/music/search'
      const { data } = await api.get(path, { params: { q: text } })
      setResults(data)
      setSearched(true)
      const next = [text, ...recent.filter((r) => r.toLowerCase() !== text.toLowerCase())].slice(0, 6)
      setRecent(next)
      saveRecent(next)
    } catch (err) {
      setError(err.response?.data?.error || "Search didn't work. Check that the backend is running.")
    } finally {
      setLoading(false)
    }
  }

  const clearRecent = () => {
    setRecent([])
    saveRecent([])
  }

  const onKeyDown = (e) => {
    if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
      if (items.length === 0) return
      e.preventDefault()
      setListOpen(true)
      setActive((i) =>
        e.key === 'ArrowDown' ? (i + 1) % items.length : i <= 0 ? items.length - 1 : i - 1
      )
    } else if (e.key === 'Enter' && open && active >= 0) {
      e.preventDefault()
      doSearch(items[active].text)
    } else if (e.key === 'Escape') {
      setListOpen(false)
      setActive(-1)
    }
  }

  const hint = SOURCES.find(([id]) => id === source)[2]

  return (
    <section className="space-y-4">
      <form
        onSubmit={(e) => {
          e.preventDefault()
          doSearch(query)
        }}
        className="flex gap-2"
      >
        <div ref={boxRef} className="relative min-w-0 flex-1">
          <input
            value={query}
            onChange={(e) => {
              setQuery(e.target.value)
              setListOpen(true)
              setActive(-1)
            }}
            onFocus={() => setListOpen(true)}
            onKeyDown={onKeyDown}
            placeholder="Search for a song, artist or album"
            aria-label="Search for music"
            role="combobox"
            aria-expanded={open}
            aria-controls="search-suggestions"
            aria-autocomplete="list"
            aria-activedescendant={open && active >= 0 ? `sug-${active}` : undefined}
            autoComplete="off"
            enterKeyHint="search"
            className={input}
          />

          {open && (
            <div
              onMouseDown={(e) => e.preventDefault()}
              className="absolute inset-x-0 top-full z-30 mt-1 overflow-hidden rounded-2xl border border-line bg-panel shadow-xl"
            >
              {q.length < 2 && (
                <div className="flex items-center justify-between px-4 pt-3 text-xs text-fog">
                  <span>Recent searches</span>
                  <button type="button" onClick={clearRecent} className="transition hover:text-snow">
                    Clear
                  </button>
                </div>
              )}
              <ul
                id="search-suggestions"
                role="listbox"
                aria-label="Suggestions"
                className="max-h-72 overflow-y-auto py-1"
              >
                {items.map((s, i) => (
                  <li key={`${s.kind}-${s.text}`} role="presentation">
                    <button
                      type="button"
                      id={`sug-${i}`}
                      role="option"
                      aria-selected={i === active}
                      tabIndex={-1}
                      onClick={() => doSearch(s.text)}
                      onMouseEnter={() => setActive(i)}
                      className={`flex w-full items-center gap-3 px-4 py-2.5 text-left transition ${
                        i === active ? 'bg-raised' : ''
                      }`}
                    >
                      <Glyph kind={s.kind} />
                      <span className="min-w-0">
                        <span className="block truncate">{s.title}</span>
                        {s.artist && (
                          <span className="block truncate text-sm text-fog">{s.artist}</span>
                        )}
                      </span>
                      {s.kind === 'artist' && (
                        <span className="ml-auto shrink-0 text-xs text-fog">Artist</span>
                      )}
                    </button>
                  </li>
                ))}
              </ul>
            </div>
          )}
        </div>

        <button className="rounded-xl bg-pulse px-5 font-semibold text-night transition hover:brightness-110 sm:px-6">
          Search
        </button>
      </form>

      <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
        <div className="flex rounded-xl bg-night p-1" role="group" aria-label="Music source">
          {SOURCES.map(([id, label]) => (
            <button
              key={id}
              onClick={() => {
                setSource(id)
                setListOpen(false)
              }}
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
          Start typing to see suggestions, then hit Play to start a song for everyone, or Queue to
          line it up.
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