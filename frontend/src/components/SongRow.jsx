import { useState } from 'react'
import AddToPlaylist from './AddToPlaylist'

const formatTime = (s) => `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`

const btn =
  'min-w-0 flex-1 whitespace-nowrap rounded-lg px-2 py-2 text-[13px] font-medium transition sm:flex-none sm:px-3 sm:py-1.5 sm:text-sm'

export default function SongRow({
  song,
  note,
  canControl = true,
  isFavorite,
  onToggleFavorite,
  onPlayNow,
  onAddToQueue,
  playlistTools,
  onRemove,
  removeLabel = 'Remove from playlist',
  removeIcon = 'x',
}) {
  const [added, setAdded] = useState(false)

  const add = () => {
    onAddToQueue(song)
    setAdded(true)
    setTimeout(() => setAdded(false), 1500)
  }

  const details = [song.artist, song.album].filter(Boolean).join(', ')

  return (
    <li className="flex flex-wrap items-center gap-x-3 gap-y-2 rounded-2xl px-2 py-2 transition hover:bg-raised/50">
      <img src={song.artwork} alt="" className="h-12 w-12 shrink-0 rounded-xl object-cover" />

      <div className="min-w-0 flex-1 basis-40">
        <p className="truncate font-medium">{song.title}</p>
        <p className="truncate text-sm text-fog">
          {details}
          {song.duration ? `${details ? ', ' : ''}${formatTime(song.duration)}` : ''}
        </p>
        {note && <p className="text-xs text-fog/80">{note}</p>}
      </div>

      <div className="flex w-full items-center gap-1.5 sm:w-auto">
        <button
          onClick={() => onToggleFavorite(song)}
          aria-pressed={isFavorite}
          aria-label={isFavorite ? 'Remove from favourites' : 'Add to favourites'}
          className={`grid h-9 w-9 shrink-0 place-items-center rounded-lg text-xl transition ${
            isFavorite ? 'text-pulse' : 'text-fog hover:text-pulse'
          }`}
        >
          {isFavorite ? '♥' : '♡'}
        </button>
        {playlistTools && (
          <AddToPlaylist
            song={song}
            tools={playlistTools}
            className="min-w-0 flex-1 sm:flex-none"
            mobileLeft
          />
        )}
        <button
          onClick={() => onPlayNow(song)}
          disabled={!canControl}
          className={`${btn} bg-pulse font-semibold text-night hover:brightness-110 disabled:opacity-40`}
        >
          Play now
        </button>
        <button onClick={add} className={`${btn} bg-raised hover:bg-line`}>
          {added ? 'Queued' : 'Queue'}
        </button>
        {onRemove && (
          <button
            onClick={() => onRemove(song)}
            aria-label={removeLabel}
            title={removeLabel}
            className="grid h-9 w-9 shrink-0 place-items-center rounded-lg text-fog transition hover:bg-raised hover:text-red-300"
          >
            {removeIcon === 'trash' ? (
              <svg
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                strokeWidth="2"
                strokeLinecap="round"
                strokeLinejoin="round"
                className="h-4 w-4"
                aria-hidden="true"
              >
                <path d="M3 6h18M8 6V4a1 1 0 0 1 1-1h6a1 1 0 0 1 1 1v2m3 0v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6M10 11v6M14 11v6" />
              </svg>
            ) : (
              '✕'
            )}
          </button>
        )}
      </div>
    </li>
  )
}