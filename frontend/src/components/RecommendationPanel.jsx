import { useState } from 'react'

const CATS = [
  ['all', 'All picks'],
  ['genre', 'Your genres'],
  ['similar_artist', 'Similar artists'],
  ['familiar', 'Back for more'],
  ['crowd', 'Listeners like you'],
  ['context', 'Like this song'],
  ['discover', 'Discover'],
  ['popular', 'Popular'],
  ['same_artist', 'This artist'],
]
const LABEL = Object.fromEntries(CATS)

const ERRORS = {
  budget: "Today's song-lookup limit is used up. Search for it instead, or try tomorrow.",
  not_found: "We couldn't find a playable version of that one.",
  expired: 'These suggestions are out of date. Refresh and try again.',
  queue_full: 'The queue is full.',
  slow_down: 'One at a time, please.',
  timeout: 'That took too long. Try again.',
}

// After adding a song, take the person back up to the player
function scrollToPlayer() {
  const reduce = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches
  window.scrollTo({ top: 0, behavior: reduce ? 'auto' : 'smooth' })
}

export default function RecommendationPanel({
  open,
  onToggle,
  status,
  enabled,
  items,
  basis,
  onRefresh,
  onVote,
  onAdd,
}) {
  const [filter, setFilter] = useState('all')
  const [queued, setQueued] = useState(() => new Set())
  const [busyKey, setBusyKey] = useState(null)
  const [notes, setNotes] = useState({})

  const present = new Set(items.map((i) => i.category))
  const active = filter === 'all' || present.has(filter) ? filter : 'all'
  const shown = active === 'all' ? items.slice(0, 18) : items.filter((i) => i.category === active)

  const add = async (item) => {
    setBusyKey(item.key)
    setNotes((n) => ({ ...n, [item.key]: '' }))
    const res = await onAdd(item.key)
    setBusyKey(null)
    if (res?.ok) {
      setQueued((s) => new Set(s).add(item.key))
      scrollToPlayer()
      return
    }
    setNotes((n) => ({ ...n, [item.key]: ERRORS[res?.error] || "Couldn't add that one." }))
  }

  const basisText = basis?.genres?.length
    ? `Based on your taste${basis.personal ? '' : ' so far'}: ${basis.genres.join(' and ')}${
        basis.artist ? `, and what's playing from ${basis.artist}` : ''
      }`
    : basis?.artist
      ? `Based on ${basis.artist} for now`
      : 'Play a few songs and these picks get more personal'

  const subtitle = open
    ? status === 'loading' && items.length === 0
      ? 'Finding songs your room might like…'
      : basisText
    : items.length > 0
      ? `${items.length} picks ready. Tap to see them.`
      : 'Songs picked for this room. Tap to see them.'

  return (
    <section className="rounded-3xl border border-line bg-panel">
      <div className="flex items-center gap-2 p-4 sm:px-5">
        <button
          onClick={onToggle}
          aria-expanded={open}
          aria-controls="recs-content"
          className="flex min-w-0 flex-1 items-center gap-3 text-left"
        >
          <span
            className={`grid h-9 w-9 shrink-0 place-items-center rounded-full bg-raised text-fog transition-transform duration-200 ${
              open ? 'rotate-180' : ''
            }`}
            aria-hidden="true"
          >
            <svg
              viewBox="0 0 24 24"
              className="h-4 w-4"
              fill="none"
              stroke="currentColor"
              strokeWidth="2.5"
              strokeLinecap="round"
              strokeLinejoin="round"
            >
              <path d="M6 9l6 6 6-6" />
            </svg>
          </span>
          <span className="min-w-0">
            <span className="block font-display text-xl font-bold">Recommended for your room</span>
            <span className="block truncate text-sm text-fog">{subtitle}</span>
          </span>
        </button>

        {open && enabled && (
          <button
            onClick={onRefresh}
            disabled={status === 'loading'}
            className="shrink-0 rounded-lg bg-raised px-3 py-1.5 text-sm font-medium transition hover:bg-line disabled:opacity-50"
          >
            {status === 'loading' ? 'Finding…' : 'Refresh'}
          </button>
        )}
      </div>

      {open && (
        <div id="recs-content" className="border-t border-line p-4 sm:p-5">
          {!enabled ? (
            <p className="rounded-2xl border border-dashed border-line px-5 py-6 text-fog">
              Song suggestions aren't set up yet. The app owner needs to configure a music data
              source.
            </p>
          ) : (
            <>
              <div className="mb-4 flex flex-wrap gap-2">
                {CATS.filter(([id]) => id === 'all' || present.has(id)).map(([id, label]) => (
                  <button
                    key={id}
                    onClick={() => setFilter(id)}
                    aria-pressed={active === id}
                    className={`rounded-full px-3.5 py-1 text-sm font-medium transition ${
                      active === id ? 'bg-pulse text-night' : 'bg-raised text-fog hover:text-snow'
                    }`}
                  >
                    {label}
                  </button>
                ))}
              </div>

              {status === 'error' && (
                <p className="mb-3 text-sm text-red-300">We couldn't load suggestions. Try Refresh.</p>
              )}
              {basis && basis.personal === false && (
                <p className="mb-3 text-sm text-fog">
                  Still learning your taste. Play, like and skip songs, and these picks will get
                  more personal.
                </p>
              )}
              {status === 'slow' && (
                <p className="mb-3 text-sm text-amber-300">Easy there. Try again in a few seconds.</p>
              )}
              {status === 'loading' && shown.length === 0 && (
                <p className="text-fog">Finding songs your room might like…</p>
              )}
              {status !== 'loading' && shown.length === 0 && status !== 'error' && (
                <p className="rounded-2xl border border-dashed border-line px-5 py-6 text-fog">
                  No suggestions yet. Play a song and we'll find matches.
                </p>
              )}

              <ul className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
                {shown.map((item) => (
                  <li
                    key={item.key}
                    className="flex flex-col overflow-hidden rounded-2xl border border-line bg-night/40"
                  >
                    <div className="relative aspect-video bg-raised">
                      {item.thumb ? (
                        <img
                          src={item.thumb}
                          alt=""
                          loading="lazy"
                          className="h-full w-full object-cover"
                        />
                      ) : (
                        <div className="grid h-full place-items-center font-display text-4xl font-extrabold text-fog">
                          {item.artist.charAt(0).toUpperCase()}
                        </div>
                      )}
                      <span className="absolute left-2 top-2 rounded-full bg-night/85 px-2.5 py-1 text-xs font-medium">
                        {LABEL[item.category]}
                      </span>
                    </div>

                    <div className="flex flex-1 flex-col gap-3 p-4">
                      <div className="min-w-0">
                        <p className="line-clamp-2 font-medium">{item.title}</p>
                        <p className="truncate text-sm text-fog">{item.artist}</p>
                        {item.why && <p className="truncate text-xs text-fog/80">{item.why}</p>}
                      </div>

                      <div className="mt-auto flex items-center gap-2">
                        <button
                          onClick={() => add(item)}
                          disabled={busyKey === item.key || queued.has(item.key)}
                          className="flex-1 rounded-lg bg-pulse px-3 py-2 text-sm font-semibold text-night transition hover:brightness-110 disabled:opacity-60"
                        >
                          {queued.has(item.key)
                            ? 'In the queue'
                            : busyKey === item.key
                              ? 'Adding…'
                              : 'Add to queue'}
                        </button>
                        <button
                          onClick={() => onVote(item.key)}
                          aria-pressed={item.voted}
                          aria-label={`Vote for ${item.title}`}
                          className={`flex items-center gap-1.5 rounded-lg px-3 py-2 text-sm font-medium transition ${
                            item.voted
                              ? 'bg-pulse/20 text-pulse'
                              : 'bg-raised text-fog hover:text-snow'
                          }`}
                        >
                          <svg
                            viewBox="0 0 24 24"
                            className="h-4 w-4"
                            fill="none"
                            stroke="currentColor"
                            strokeWidth="2"
                            strokeLinecap="round"
                            strokeLinejoin="round"
                            aria-hidden="true"
                          >
                            <path d="M7 10v11M7 10l4-8a2 2 0 0 1 2 2v4h6a2 2 0 0 1 2 2.3l-1.3 7A2 2 0 0 1 17.7 21H7" />
                          </svg>
                          {item.votes}
                        </button>
                      </div>
                      {notes[item.key] && (
                        <p className="text-xs text-amber-300">{notes[item.key]}</p>
                      )}
                    </div>
                  </li>
                ))}
              </ul>

            </>
          )}
        </div>
      )}
    </section>
  )
}