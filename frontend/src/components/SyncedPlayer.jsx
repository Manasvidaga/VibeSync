import { useCallback, useEffect, useRef, useState } from 'react'
import AddToPlaylist from './AddToPlaylist'
import Avatar from './Avatar'
import YouTubePlayer from './YouTubePlayer'

const DRIFT = 1.2 // seconds of drift we tolerate before jumping back in line
const FIX_COOLDOWN_MS = 4000 // wait after a correction so we never fight ourselves
const STALL_TICKS = 5 // x 500ms of "should be playing but isn't" before asking for a tap

const REPEAT_NEXT = { off: 'all', all: 'one', one: 'off' }
const REPEAT_LABEL = { off: 'Repeat off', all: 'Repeat all', one: 'Repeat song' }

const VOL_KEY = 'vibesync:volume'
const DEFAULT_VOL = { level: 80, muted: false }

function loadVolume() {
  try {
    const v = JSON.parse(localStorage.getItem(VOL_KEY) || 'null')
    if (v && Number.isFinite(v.level)) {
      return { level: Math.min(100, Math.max(0, Math.round(v.level))), muted: Boolean(v.muted) }
    }
  } catch {
    // unreadable, fall back to the default
  }
  return DEFAULT_VOL
}

// Web pages can't change media volume on iPhones and iPads, only the hardware buttons can
const isIOS = () =>
  /iPad|iPhone|iPod/.test(navigator.userAgent) ||
  (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1)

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
      settled: () => ytPlayer.getPlayerState() === 1, // actually playing, not buffering
      setVolume: (level, muted) => {
        ytPlayer.setVolume(level)
        if (muted) ytPlayer.mute()
        else ytPlayer.unMute()
      },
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
      settled: () => !audioEl.paused && audioEl.readyState >= 3,
      setVolume: (level, muted) => {
        audioEl.volume = level / 100
        audioEl.muted = muted
      },
    }
  }
  return null
}

export default function SyncedPlayer({
  playback,
  getLatency,
  canControl = true,
  isFavorite = false,
  onToggleFavorite,
  playlistTools,
  onPlay,
  onPause,
  onSeek,
  onNext,
  onPrev,
  onRepeat,
  onAutoplay,
  onEnded,
}) {
  const song = playback?.song
  const provider = song?.provider

  const audioRef = useRef(null)
  const ytRef = useRef(null)
  const loadedKeyRef = useRef(null)
  const playbackRef = useRef(playback)
  const volRef = useRef(null) // the volume to apply; stays null on iPhones, where it can't be set
  const stallRef = useRef(0)
  const lastFixRef = useRef(0)

  const [time, setTime] = useState(0)
  const [duration, setDuration] = useState(0)
  const [dragging, setDragging] = useState(null)
  const [error, setError] = useState('')
  const [needsTap, setNeedsTap] = useState(false)
  const [vol, setVol] = useState(loadVolume)
  const [ios] = useState(isIOS)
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

  const changeVolume = (level) => setVol({ level, muted: false })
  const toggleMute = () =>
    setVol((v) =>
      v.muted ? { level: v.level === 0 ? 50 : v.level, muted: false } : { ...v, muted: true }
    )

  // Where the room is right now: the position the server reported, plus how long
  // this device has held that update. Only this device's own clock is used.
  const targetPosition = useCallback(
    (state) =>
      state.isPlaying
        ? state.position + getLatency() + (Date.now() - state.receivedAt) / 1000
        : state.position,
    [getLatency]
  )

  // Move the local player to match the server's playback state
  const apply = useCallback(
    (force = false) => {
      const state = playbackRef.current
      const current = state?.song
      if (!current) return

      // Make sure the other engine is silent
      if (current.provider !== 'jamendo') audioRef.current?.pause()

      const eng = makeEngine(current.provider, ytRef.current, audioRef.current)
      if (!eng) return // YouTube player not ready yet; its onReady calls apply again

      const target = targetPosition(state)
      const key = String(state.playId) // changes every time a song starts

      if (loadedKeyRef.current !== key) {
        loadedKeyRef.current = key
        stallRef.current = 0
        setError('')
        setNeedsTap(false)
        eng.load(current, Math.max(0, target), state.isPlaying)
        const v = volRef.current
        if (v) eng.setVolume(v.level, v.muted)
        return
      }

      if (state.isPlaying) {
        // While buffering, the reported time is stale, so only judge drift once settled
        if ((force || eng.settled()) && Math.abs(eng.time() - target) > DRIFT) {
          eng.seek(Math.max(0, target))
          lastFixRef.current = Date.now()
        }
        if (!eng.isPlaying()) eng.play()
      } else {
        if (Math.abs(eng.time() - target) > 0.5) eng.seek(target)
        eng.pause()
      }
    },
    [targetPosition]
  )

  // Remember the volume and apply it to whatever is playing now.
  // This is declared before the effect below so the value is ready when a song loads.
  useEffect(() => {
    if (ios) return
    volRef.current = vol
    try {
      localStorage.setItem(VOL_KEY, JSON.stringify(vol))
    } catch {
      // storage unavailable, the level just won't be remembered
    }
    const s = playbackRef.current?.song
    const eng = s && makeEngine(s.provider, ytRef.current, audioRef.current)
    eng?.setVolume(vol.level, vol.muted)
  }, [vol, ios])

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

  // Browsers throttle background tabs, so catch up the moment the tab is visible again
  useEffect(() => {
    const onVisible = () => {
      if (document.visibilityState === 'visible') apply(true)
    }
    document.addEventListener('visibilitychange', onVisible)
    return () => document.removeEventListener('visibilitychange', onVisible)
  }, [apply])

  // Twice a second: update the progress bar, correct drift, detect blocked autoplay
  useEffect(() => {
    const id = setInterval(() => {
      const state = playbackRef.current
      const s = state?.song
      const eng = s && makeEngine(s.provider, ytRef.current, audioRef.current)
      if (!eng) return

      setTime(eng.time())
      setDuration(eng.duration() || s.duration || 0)

      // Nothing to enforce while paused or before this song has been loaded
      if (!state.isPlaying || loadedKeyRef.current !== String(state.playId)) {
        stallRef.current = 0
        setNeedsTap(false)
        return
      }

      // Should be playing but isn't: retry, and after a few seconds ask for a tap
      if (!eng.isPlaying()) {
        stallRef.current += 1
        eng.play()
        if (stallRef.current >= STALL_TICKS) setNeedsTap(true)
        return
      }
      stallRef.current = 0
      setNeedsTap(false)

      // Automatic drift correction
      if (eng.settled() && Date.now() - lastFixRef.current > FIX_COOLDOWN_MS) {
        const target = targetPosition(state)
        if (Math.abs(eng.time() - target) > DRIFT) {
          lastFixRef.current = Date.now()
          eng.seek(Math.max(0, target))
        }
      }
    }, 500)
    return () => clearInterval(id)
  }, [targetPosition])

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
      <section className="flex min-h-72 flex-col items-center justify-center gap-4 rounded-3xl border border-dashed border-line bg-panel px-6 py-10 text-center">
        <svg width="56" height="56" viewBox="0 0 32 32" aria-hidden="true">
          <circle cx="12" cy="16" r="9" fill="none" stroke="var(--color-pulse)" strokeWidth="2.5" />
          <circle cx="20" cy="16" r="9" fill="none" stroke="var(--color-sync)" strokeWidth="2.5" />
        </svg>
        <h2 className="font-display text-2xl font-bold">The room is quiet</h2>
        <p className="max-w-sm text-fog">
          Pick a song from Search below. It starts for everyone at the same moment.
        </p>
      </section>
    )
  }

  const shown = dragging ?? time
  const upNext = playback.queue?.[0]
  const isYouTube = provider === 'youtube'
  const expanded = isYouTube && showVideo
  const repeat = playback.repeat ?? 'off'
  const autoplayOn = playback.autoplay ?? true
  const roundBtn =
    'grid h-11 w-11 place-items-center rounded-full bg-night/60 text-snow transition hover:bg-night disabled:opacity-40'
  const chip =
    'whitespace-nowrap rounded-lg px-2 py-2 text-center text-[13px] transition sm:px-3 sm:py-1.5 sm:text-sm'

  return (
    <section className="relative isolate rounded-3xl border border-line bg-panel">
      {/* Soft glow taken from the album art, clipped to the rounded corners */}
      {song.artwork && (
        <div className="absolute inset-0 -z-10 overflow-hidden rounded-3xl" aria-hidden="true">
          <img
            src={song.artwork}
            alt=""
            className="h-full w-full scale-150 object-cover opacity-25 blur-3xl"
          />
        </div>
      )}

      <div className="p-5 sm:p-7">
        {needsTap && !error && (
          <button
            onClick={() => apply(true)}
            className="mb-5 w-full rounded-xl bg-sync px-4 py-3 font-semibold text-night transition hover:brightness-110"
          >
            Tap here to start the sound. Your browser blocked autoplay.
          </button>
        )}

        <div className={`flex gap-6 ${expanded ? 'flex-col' : 'flex-col sm:flex-row sm:items-end'}`}>
          {/* YouTube's player always stays visible (it must be at least 200x200) */}
          {isYouTube ? (
            <div
              className={`relative shrink-0 overflow-hidden rounded-2xl bg-black shadow-2xl ${
                expanded ? 'aspect-video w-full' : 'h-[200px] w-[200px]'
              }`}
            >
              <YouTubePlayer
                onReady={(player) => {
                  ytRef.current = player
                  apply()
                }}
                onEnded={handleEnded}
                onError={() =>
                  setError("This video can't be played here. Skip it or pick another.")
                }
              />
            </div>
          ) : (
            <img
              src={song.artwork}
              alt=""
              className="h-44 w-44 shrink-0 rounded-2xl object-cover shadow-2xl sm:h-52 sm:w-52"
            />
          )}
          <audio ref={audioRef} onEnded={handleEnded} className="hidden" />

          <div className="min-w-0 flex-1 space-y-5">
            <div>
              <p className="flex items-center gap-2 text-sm text-fog">
                {playback.addedBy ? (
                  <>
                    <Avatar name={playback.addedBy} size={22} />
                    <span>Added by {playback.addedBy}</span>
                  </>
                ) : (
                  <span>Now playing</span>
                )}
              </p>
              <h2 className="mt-2 line-clamp-2 font-display text-2xl font-extrabold leading-tight sm:text-3xl">
                {song.title}
              </h2>
              <p className="mt-1 truncate text-fog">{song.artist}</p>
            </div>

            <div className="space-y-4">
              {/* Row 1: playback. Spread across the width on a phone, grouped on the left on a laptop. */}
              <div className="flex items-center justify-between gap-2 sm:justify-start sm:gap-3">
                <button
                  onClick={onPrev}
                  disabled={!canControl}
                  aria-label="Previous song"
                  className={roundBtn}
                >
                  <PrevIcon />
                </button>
                <button
                  onClick={() => (playback.isPlaying ? onPause() : onPlay())}
                  disabled={!canControl}
                  aria-label={playback.isPlaying ? 'Pause' : 'Play'}
                  className="grid h-14 w-14 place-items-center rounded-full bg-pulse text-night shadow-lg shadow-pulse/30 transition hover:brightness-110 active:scale-95 disabled:opacity-40"
                >
                  {playback.isPlaying ? <PauseIcon /> : <PlayIcon />}
                </button>
                <button
                  onClick={onNext}
                  disabled={!canControl}
                  aria-label="Next song"
                  className={roundBtn}
                >
                  <NextIcon />
                </button>
                <button
                  onClick={() => onRepeat(REPEAT_NEXT[repeat])}
                  disabled={!canControl}
                  aria-label={`${REPEAT_LABEL[repeat]}. Click to change.`}
                  title={REPEAT_LABEL[repeat]}
                  className={`flex h-11 min-w-11 items-center justify-center gap-2 rounded-full text-sm font-medium transition disabled:opacity-40 sm:px-3.5 ${
                    repeat === 'off'
                      ? 'bg-night/60 text-fog hover:text-snow'
                      : 'bg-pulse/20 text-pulse'
                  }`}
                >
                  <RepeatIcon />
                  {repeat === 'one' && <span className="-ml-1 text-xs font-bold">1</span>}
                  <span className="hidden sm:inline">{REPEAT_LABEL[repeat]}</span>
                </button>
              </div>

              {/* Row 2: extras, all the same height */}
              <div className="flex items-center gap-2 sm:gap-3">
                {onToggleFavorite && (
                  <button
                    onClick={() => onToggleFavorite(song)}
                    aria-pressed={isFavorite}
                    aria-label={isFavorite ? 'Remove from favourites' : 'Add to favourites'}
                    className={`grid h-11 w-11 shrink-0 place-items-center rounded-full text-xl transition ${
                      isFavorite ? 'bg-pulse/20 text-pulse' : 'bg-night/60 text-fog hover:text-snow'
                    }`}
                  >
                    {isFavorite ? '♥' : '♡'}
                  </button>
                )}
                {playlistTools && (
                  <AddToPlaylist
                    song={song}
                    tools={playlistTools}
                    big
                    className="min-w-0 flex-1 sm:flex-none"
                  />
                )}
                {!ios && (
                  <VolumeControl
                    vol={vol}
                    onLevel={changeVolume}
                    onToggleMute={toggleMute}
                    className="shrink-0"
                  />
                )}
              </div>
            </div>
          </div>
        </div>

        <div className="mt-6 flex items-center gap-3">
          <span className="w-11 text-right text-sm tabular-nums text-fog">{fmt(shown)}</span>
          <input
            type="range"
            min={0}
            max={duration || 0}
            step={1}
            value={Math.min(shown, duration || 0)}
            disabled={!duration || !canControl}
            onChange={(e) => setDragging(Number(e.target.value))}
            onPointerUp={commitSeek}
            onPointerCancel={() => setDragging(null)}
            onKeyUp={commitSeek}
            aria-label="Seek"
            className="h-6 min-w-0 flex-1 cursor-pointer touch-pan-y accent-pulse disabled:cursor-not-allowed disabled:opacity-50 sm:h-1.5"
          />
          <span className="w-11 text-sm tabular-nums text-fog">{fmt(duration)}</span>
        </div>

        <div className="mt-4 flex flex-col gap-3 text-sm sm:flex-row sm:items-center sm:justify-between">
          <p className="min-w-0 truncate text-fog">
            {error ? (
              <span className="text-red-300">{error}</span>
            ) : upNext ? (
              `Up next: ${upNext.song.title}`
            ) : (
              'The queue is empty.'
            )}
          </p>
          <div className="grid auto-cols-fr grid-flow-col gap-2 sm:flex">
            {onAutoplay && (
              <button
                onClick={() => onAutoplay(!autoplayOn)}
                disabled={!canControl}
                aria-pressed={autoplayOn}
                title="When the queue runs out, play a recommended song"
                className={`${chip} disabled:opacity-40 ${
                  autoplayOn ? 'bg-pulse/20 text-pulse' : 'bg-night/60 text-fog hover:text-snow'
                }`}
              >
                Autoplay {autoplayOn ? 'on' : 'off'}
              </button>
            )}
            <button
              onClick={() => apply(true)}
              className={`${chip} bg-night/60 text-fog hover:text-snow`}
            >
              Re-sync
            </button>
            {isYouTube && (
              <button
                onClick={toggleVideo}
                className={`${chip} bg-night/60 text-fog hover:text-snow`}
              >
                {showVideo ? 'Compact view' : 'Show video'}
              </button>
            )}
          </div>
        </div>
      </div>
    </section>
  )
}

// A speaker button that opens a small popup with the mute button and the slider.
// The level is personal to this device, so a friend can keep theirs lower.
function VolumeControl({ vol, onLevel, onToggleMute, className = '' }) {
  const [open, setOpen] = useState(false)
  const boxRef = useRef(null)
  const level = vol.muted ? 0 : vol.level

  useEffect(() => {
    if (!open) return
    const onDown = (e) => {
      if (!boxRef.current?.contains(e.target)) setOpen(false)
    }
    const onKey = (e) => {
      if (e.key === 'Escape') setOpen(false)
    }
    document.addEventListener('pointerdown', onDown)
    document.addEventListener('keydown', onKey)
    return () => {
      document.removeEventListener('pointerdown', onDown)
      document.removeEventListener('keydown', onKey)
    }
  }, [open])

  return (
    <div ref={boxRef} className={`relative ${className}`}>
      <button
        onClick={() => setOpen((o) => !o)}
        aria-expanded={open}
        aria-label="Volume"
        title="Volume (only changes this device)"
        className={`grid h-11 w-11 place-items-center rounded-full transition ${
          open ? 'bg-pulse/20 text-pulse' : 'bg-night/60 text-fog hover:text-snow'
        }`}
      >
        <VolumeIcon level={level} />
      </button>

      {open && (
        <div
          role="group"
          aria-label="Volume"
          className="msg-pop absolute bottom-full right-0 z-30 mb-2 w-64 max-w-[calc(100vw-3rem)] rounded-2xl border border-line bg-panel p-3 shadow-xl"
        >
          <div className="flex items-center gap-3">
            <button
              onClick={onToggleMute}
              aria-label={vol.muted || vol.level === 0 ? 'Unmute' : 'Mute'}
              aria-pressed={vol.muted}
              className="grid h-9 w-9 shrink-0 place-items-center rounded-full bg-raised text-fog transition hover:text-snow"
            >
              <VolumeIcon level={level} />
            </button>
            <input
              type="range"
              min={0}
              max={100}
              step={1}
              value={level}
              onChange={(e) => onLevel(Number(e.target.value))}
              aria-label="Volume level"
              aria-valuetext={vol.muted ? 'Muted' : `${vol.level} percent`}
              className="h-6 min-w-0 flex-1 cursor-pointer touch-pan-x accent-pulse"
            />
            <span className="w-10 text-right text-sm tabular-nums text-fog">
              {vol.muted ? 'Mute' : `${vol.level}%`}
            </span>
          </div>
        </div>
      )}
    </div>
  )
}

function VolumeIcon({ level }) {
  return (
    <svg
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="2"
      strokeLinecap="round"
      strokeLinejoin="round"
      className="h-5 w-5"
      aria-hidden="true"
    >
      <path d="M11 5L6 9H2v6h4l5 4V5z" />
      {level === 0 ? (
        <path d="M22 9l-6 6M16 9l6 6" />
      ) : (
        <>
          <path d="M15.5 8.5a5 5 0 0 1 0 7" />
          {level >= 40 && <path d="M18.5 5.5a9 9 0 0 1 0 13" />}
        </>
      )}
    </svg>
  )
}

function PlayIcon() {
  return (
    <svg viewBox="0 0 24 24" fill="currentColor" className="h-6 w-6" aria-hidden="true">
      <path d="M8 5.14v13.72a1 1 0 0 0 1.53.85l10.7-6.86a1 1 0 0 0 0-1.7L9.53 4.29A1 1 0 0 0 8 5.14z" />
    </svg>
  )
}

function PauseIcon() {
  return (
    <svg viewBox="0 0 24 24" fill="currentColor" className="h-6 w-6" aria-hidden="true">
      <rect x="6" y="5" width="4" height="14" rx="1" />
      <rect x="14" y="5" width="4" height="14" rx="1" />
    </svg>
  )
}

function PrevIcon() {
  return (
    <svg viewBox="0 0 24 24" fill="currentColor" className="h-5 w-5" aria-hidden="true">
      <path d="M6 5h2v14H6z" />
      <path d="M20 5.5v13a1 1 0 0 1-1.6.8l-9-6.5a1 1 0 0 1 0-1.6l9-6.5A1 1 0 0 1 20 5.5z" />
    </svg>
  )
}

function NextIcon() {
  return (
    <svg viewBox="0 0 24 24" fill="currentColor" className="h-5 w-5" aria-hidden="true">
      <path d="M16 5h2v14h-2z" />
      <path d="M4 5.5v13a1 1 0 0 0 1.6.8l9-6.5a1 1 0 0 0 0-1.6l-9-6.5A1 1 0 0 0 4 5.5z" />
    </svg>
  )
}

function RepeatIcon() {
  return (
    <svg
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="2"
      strokeLinecap="round"
      strokeLinejoin="round"
      className="h-5 w-5"
      aria-hidden="true"
    >
      <path d="M17 2l4 4-4 4" />
      <path d="M3 11V9a3 3 0 0 1 3-3h15" />
      <path d="M7 22l-4-4 4-4" />
      <path d="M21 13v2a3 3 0 0 1-3 3H3" />
    </svg>
  )
}