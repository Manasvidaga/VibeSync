import { useCallback, useEffect, useRef, useState } from 'react'
import YouTubePlayer from './YouTubePlayer'
import AddToPlaylist from './AddToPlaylist'

const fmt = (s = 0) => {
  const t = Math.max(0, Math.floor(s))
  return `${Math.floor(t / 60)}:${String(t % 60).padStart(2, '0')}`
}

// One common interface over the YouTube player and the <audio> element
function makeEngine(provider, ytPlayer, audioEl) {
  if (provider === 'youtube' && ytPlayer) {
    return {
      load: (song, start, autoplay) => {
        const args = { videoId: song.videoId, startSeconds: start }
        if (autoplay) ytPlayer.loadVideoById(args)
        else ytPlayer.cueVideoById(args)
      },
      play: () => ytPlayer.playVideo(),
      pause: () => ytPlayer.pauseVideo(),
      seek: (t) => ytPlayer.seekTo(t, true),
      time: () => ytPlayer.getCurrentTime() || 0,
      duration: () => ytPlayer.getDuration() || 0,
      isPlaying: () => [1, 3].includes(ytPlayer.getPlayerState()), // playing or buffering
    }
  }
  if (provider === 'jamendo' && audioEl) {
    return {
      load: (song, start, autoplay) => {
        audioEl.src = song.audio
        audioEl.currentTime = start
        if (autoplay) audioEl.play().catch(() => {})
      },
      play: () => audioEl.play().catch(() => {}),
      pause: () => audioEl.pause(),
      seek: (t) => {
        audioEl.currentTime = t
      },
      time: () => audioEl.currentTime || 0,
      duration: () => (Number.isFinite(audioEl.duration) ? audioEl.duration : 0),
      isPlaying: () => !audioEl.paused,
    }
  }
  return null
}

export default function SyncedPlayer({
  playback,
  getOffset,
  canControl = true,
  isFavorite = false,
  playlistTools,
  onToggleFavorite,
  onPlay,
  onPause,
  onSeek,
  onNext,
  onPrev,
  onEnded,
}) {
  const song = playback?.song
  const provider = song?.provider

  const audioRef = useRef(null)
  const ytRef = useRef(null)
  const loadedKeyRef = useRef(null)
  const playbackRef = useRef(playback)

  const [time, setTime] = useState(0)
  const [duration, setDuration] = useState(0)
  const [dragging, setDragging] = useState(null)
  const [error, setError] = useState('')
  const [showVideo, setShowVideo] = useState(() => {
    try {
      return localStorage.getItem('together:showVideo') === '1'
    } catch {
      return false
    }
  })

  const toggleVideo = () => {
    const next = !showVideo
    setShowVideo(next)
    try {
      localStorage.setItem('together:showVideo', next ? '1' : '0')
    } catch {
      // storage unavailable, the choice just won't be remembered
    }
  }

  // Move the local player to match the server's playback state
  const apply = useCallback(() => {
    const state = playbackRef.current
    const current = state?.song
    if (!current) return

    // Make sure the other engine is silent
    if (current.provider !== 'jamendo') audioRef.current?.pause()

    const eng = makeEngine(current.provider, ytRef.current, audioRef.current)
    if (!eng) return // YouTube player not ready yet; its onReady calls apply again

    const target = state.isPlaying
      ? state.position + (Date.now() + getOffset() - state.serverTime) / 1000
      : state.position
    const key = String(state.playId) // changes every time a song starts

    if (loadedKeyRef.current !== key) {
      loadedKeyRef.current = key
      setError('')
      eng.load(current, Math.max(0, target), state.isPlaying)
      return
    }

    if (state.isPlaying) {
      if (Math.abs(eng.time() - target) > 1.5) eng.seek(Math.max(0, target))
      if (!eng.isPlaying()) eng.play()
    } else {
      if (Math.abs(eng.time() - target) > 0.5) eng.seek(target)
      eng.pause()
    }
  }, [getOffset])

  useEffect(() => {
    playbackRef.current = playback
    apply()
  }, [playback, apply])

  // If the player component is replaced (YouTube <-> Jamendo), force a reload
  useEffect(() => {
    return () => {
      ytRef.current = null
      loadedKeyRef.current = null
    }
  }, [provider])

  // Update the progress bar twice a second
  useEffect(() => {
    const id = setInterval(() => {
      const s = playbackRef.current?.song
      const eng = s && makeEngine(s.provider, ytRef.current, audioRef.current)
      if (!eng) return
      setTime(eng.time())
      setDuration(eng.duration() || s.duration || 0)
    }, 500)
    return () => clearInterval(id)
  }, [])

  // Tell the server this song finished (it ignores duplicates)
  const handleEnded = useCallback(() => onEnded(playbackRef.current?.playId), [onEnded])

  const commitSeek = () => {
    if (dragging === null) return
    onSeek(dragging)
    setTime(dragging)
    setDragging(null)
  }

  if (!song) {
    return (
      <div className="rounded-xl bg-zinc-800 p-8 text-center text-zinc-400">
        Nothing playing yet. Search for a song below and everyone in the room will hear it.
      </div>
    )
  }

  const shown = dragging ?? time
  const upNext = playback.queue?.[0]
  const isYouTube = provider === 'youtube'
  const expanded = isYouTube && showVideo

  return (
    <div className="rounded-xl bg-zinc-800 p-4">
      <div className={`flex gap-4 ${expanded ? 'flex-col' : 'flex-col sm:flex-row sm:items-center'}`}>
        {/* YouTube's player always stays visible (it must be at least 200x200) */}
        {isYouTube ? (
          <div
            className={`relative shrink-0 overflow-hidden rounded-lg bg-black ${
              expanded ? 'aspect-video w-full' : 'h-[200px] w-[200px]'
            }`}
          >
            <YouTubePlayer
              onReady={(player) => {
                ytRef.current = player
                apply()
              }}
              onEnded={handleEnded}
              onError={() => setError("This video can't be played here. Press Next or pick another.")}
            />
          </div>
        ) : (
          <img src={song.artwork} alt="" className="h-28 w-28 shrink-0 rounded-lg object-cover" />
        )}
        <audio ref={audioRef} onEnded={handleEnded} className="hidden" />

        <div className="min-w-0 flex-1 space-y-3">
          <div>
            <p className="truncate font-semibold">{song.title}</p>
            <p className="truncate text-sm text-zinc-400">
              {song.artist}
              {playback.addedBy ? ` · added by ${playback.addedBy}` : ''}
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              onClick={onPrev}
              disabled={!canControl}
              aria-label="Previous"
              className="h-9 w-9 shrink-0 rounded-full bg-zinc-700 hover:bg-zinc-600 disabled:opacity-40"
            >
              ⏮
            </button>
            <button
              onClick={() => (playback.isPlaying ? onPause() : onPlay())}
              disabled={!canControl}
              aria-label={playback.isPlaying ? 'Pause' : 'Play'}
              className="h-10 w-10 shrink-0 rounded-full bg-emerald-500 font-bold text-black hover:bg-emerald-400 disabled:opacity-40"
            >
              {playback.isPlaying ? '❚❚' : '▶'}
            </button>
            <button
              onClick={onNext}
              disabled={!canControl}
              aria-label="Next"
              className="h-9 w-9 shrink-0 rounded-full bg-zinc-700 hover:bg-zinc-600 disabled:opacity-40"
            >
              ⏭
            </button>

            <button
              onClick={() => apply()}
              className="rounded-lg bg-zinc-700 px-3 py-1 text-xs hover:bg-zinc-600"
            >
              Sync
            </button>
            {onToggleFavorite && (
              <button
                onClick={() => onToggleFavorite(song)}
                aria-pressed={isFavorite}
                aria-label={isFavorite ? 'Remove from favourites' : 'Add to favourites'}
                className={`rounded-lg bg-zinc-700 px-3 py-1 text-sm hover:bg-zinc-600 ${
                  isFavorite ? 'text-pink-500' : 'text-zinc-300'
                }`}
              >
                {isFavorite ? '♥' : '♡'}
              </button>
            )}
            {playlistTools && <AddToPlaylist song={song} tools={playlistTools} />}
            {isYouTube && (
              <button
                onClick={toggleVideo}
                className="rounded-lg bg-zinc-700 px-3 py-1 text-xs hover:bg-zinc-600"
              >
                {showVideo ? '🎧 Compact' : '🎬 Show video'}
              </button>
            )}
          </div>

          <div className="flex items-center gap-2">
            <span className="w-10 text-right text-xs tabular-nums text-zinc-400">{fmt(shown)}</span>
            <input
              type="range"
              min={0}
              max={duration || 0}
              step={1}
              value={Math.min(shown, duration || 0)}
              disabled={!duration || !canControl}
              onChange={(e) => setDragging(Number(e.target.value))}
              onPointerUp={commitSeek}
              onKeyUp={commitSeek}
              className="min-w-0 flex-1 accent-emerald-500"
            />
            <span className="w-10 text-xs tabular-nums text-zinc-400">{fmt(duration)}</span>
          </div>

          {error && <p className="text-sm text-red-400">{error}</p>}
          <p className="truncate text-xs text-zinc-500">
            {upNext ? `Up next: ${upNext.song.title}` : 'Queue is empty. Add songs below.'}
          </p>
        </div>
      </div>
    </div>
  )
}