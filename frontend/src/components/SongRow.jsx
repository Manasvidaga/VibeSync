import { useState } from 'react'
import AddToPlaylist from './AddToPlaylist'

const formatTime = (s) => `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`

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

      <div className="flex w-full flex-wrap items-center gap-1.5 pl-[3.75rem] sm:w-auto sm:flex-nowrap sm:pl-0">
        <button
          onClick={() => onToggleFavorite(song)}
          aria-pressed={isFavorite}
          aria-label={isFavorite ? 'Remove from favourites' : 'Add to favourites'}
          className={`grid h-9 w-9 place-items-center rounded-lg text-xl transition ${
            isFavorite ? 'text-pulse' : 'text-fog hover:text-pulse'
          }`}
        >
          {isFavorite ? '♥' : '♡'}
        </button>
        {playlistTools && <AddToPlaylist song={song} tools={playlistTools} />}
        <button
          onClick={() => onPlayNow(song)}
          disabled={!canControl}
          className="rounded-lg bg-pulse px-3 py-2 text-sm font-semibold text-night transition hover:brightness-110 disabled:opacity-40"
        >
          Play now
        </button>
        <button
          onClick={add}
          className="min-w-[4.5rem] rounded-lg bg-raised px-3 py-2 text-sm font-medium transition hover:bg-line"
        >
          {added ? 'Queued' : 'Queue'}
        </button>
        {onRemove && (
          <button
            onClick={() => onRemove(song)}
            aria-label="Remove from playlist"
            className="grid h-9 w-9 place-items-center rounded-lg text-fog transition hover:bg-raised hover:text-red-300"
          >
            ✕
          </button>
        )}
      </div>
    </li>
  )
}