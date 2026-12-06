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

  return (
    <li className="flex flex-wrap items-center gap-3 rounded-lg bg-zinc-800 p-3 sm:flex-nowrap">
      <img src={song.artwork} alt="" className="h-14 w-14 shrink-0 rounded object-cover" />
      <div className="min-w-0 flex-1">
        <p className="truncate font-semibold">{song.title}</p>
        <p className="truncate text-sm text-zinc-400">
          {song.artist}
          {song.album ? ` · ${song.album}` : ''}
          {song.duration ? ` · ${formatTime(song.duration)}` : ''}
        </p>
        {note && <p className="text-xs text-zinc-500">{note}</p>}
      </div>

      <button
        onClick={() => onToggleFavorite(song)}
        aria-pressed={isFavorite}
        aria-label={isFavorite ? 'Remove from favourites' : 'Add to favourites'}
        className={`text-xl ${isFavorite ? 'text-pink-500' : 'text-zinc-500 hover:text-pink-400'}`}
      >
        {isFavorite ? '♥' : '♡'}
      </button>
      {playlistTools && <AddToPlaylist song={song} tools={playlistTools} />}
      <button
        onClick={() => onPlayNow(song)}
        disabled={!canControl}
        className="rounded-lg bg-emerald-500 px-3 py-1 text-sm font-semibold text-black hover:bg-emerald-400 disabled:opacity-40"
      >
        Play now
      </button>
      <button
        onClick={add}
        className="w-20 rounded-lg bg-zinc-700 px-3 py-1 text-sm hover:bg-zinc-600"
      >
        {added ? 'Added ✓' : '+ Queue'}
      </button>
      {onRemove && (
        <button
          onClick={() => onRemove(song)}
          aria-label="Remove from playlist"
          title="Remove from playlist"
          className="rounded bg-zinc-700 px-2 py-1 text-xs hover:bg-red-500"
        >
          ✕
        </button>
      )}
    </li>
  )
}