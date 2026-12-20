import { useEffect, useRef } from 'react'

// A 12-second clip that is effectively silent (about -66 dBFS, far below anything you can hear),
// built in memory. It is not pure zeros and it is longer than a few seconds, because Android
// ignores very short or perfectly empty sounds when deciding whether an app is "playing music".
function makeSilentWavUrl() {
  const rate = 8000
  const samples = rate * 12 // 12 seconds, 16-bit mono
  const buf = new ArrayBuffer(44 + samples * 2)
  const v = new DataView(buf)
  const str = (o, s) => [...s].forEach((c, i) => v.setUint8(o + i, c.charCodeAt(0)))
  str(0, 'RIFF')
  v.setUint32(4, 36 + samples * 2, true)
  str(8, 'WAVE')
  str(12, 'fmt ')
  v.setUint32(16, 16, true)
  v.setUint16(20, 1, true) // PCM
  v.setUint16(22, 1, true) // mono
  v.setUint32(24, rate, true)
  v.setUint32(28, rate * 2, true)
  v.setUint16(32, 2, true)
  v.setUint16(34, 16, true)
  str(36, 'data')
  v.setUint32(40, samples * 2, true)
  for (let i = 0; i < samples; i++) v.setInt16(44 + i * 2, i % 2 ? 16 : -16, true)
  return URL.createObjectURL(new Blob([buf], { type: 'audio/wav' }))
}

function artworkList(url) {
  if (!url) return []
  return ['96x96', '192x192', '256x256', '512x512'].map((sizes) => ({ src: url, sizes }))
}

/**
 * Makes music keep playing when the person leaves the app, and adds lock-screen /
 * notification controls (play, pause, next, previous, seek).
 *
 * - Jamendo songs use a real <audio> element, which phones already keep alive in the background.
 * - YouTube songs play inside an iframe, which the phone does not treat as "the app's audio".
 *   So while a YouTube song plays we also loop a silent clip in a real <audio> element.
 *   That tells the phone "this app is playing music", which keeps the page alive and
 *   shows the media controls.
 */
export default function useBackgroundPlayback({
  song,
  isPlaying,
  playId,
  syncKey,
  canControl,
  duration,
  getTime,
  handlers,
}) {
  const handlersRef = useRef(handlers)
  const getTimeRef = useRef(getTime)
  const silentRef = useRef(null)
  const urlRef = useRef(null)

  useEffect(() => {
    handlersRef.current = handlers
    getTimeRef.current = getTime
  })

  const needsKeeper = song?.provider === 'youtube'

  // 1. Silent keep-alive audio for YouTube songs
  useEffect(() => {
    if (!needsKeeper) {
      silentRef.current?.pause()
      return
    }
    if (!silentRef.current) {
      urlRef.current = makeSilentWavUrl()
      const a = new Audio(urlRef.current)
      a.loop = true
      a.setAttribute('playsinline', '')
      silentRef.current = a
    }
    const a = silentRef.current

    if (!isPlaying) {
      a.pause()
      return
    }

    const start = () => a.play().catch(() => {})
    start()

    // Browsers may block audio until the person taps once; try again on the first tap
    const unlock = () => start()
    const onVisibility = () => {
      if (document.visibilityState === 'visible') start()
    }
    window.addEventListener('pointerdown', unlock, { once: true })
    document.addEventListener('visibilitychange', onVisibility)
    return () => {
      window.removeEventListener('pointerdown', unlock)
      document.removeEventListener('visibilitychange', onVisibility)
    }
  }, [needsKeeper, isPlaying, playId])

  // Clean up on unmount
  useEffect(() => {
    return () => {
      silentRef.current?.pause()
      silentRef.current = null
      if (urlRef.current) URL.revokeObjectURL(urlRef.current)
      urlRef.current = null
    }
  }, [])

  // 2. What the lock screen / notification shows
  useEffect(() => {
    if (!('mediaSession' in navigator)) return
    if (!song) {
      navigator.mediaSession.metadata = null
      return
    }
    try {
      navigator.mediaSession.metadata = new window.MediaMetadata({
        title: song.title || 'Unknown song',
        artist: song.artist || '',
        album: song.album || 'VibeSync',
        artwork: artworkList(song.artwork),
      })
    } catch {
      // MediaMetadata not supported, nothing to show
    }
  }, [song?.id, song?.title, song?.artist, song?.album, song?.artwork]) // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => {
    if (!('mediaSession' in navigator)) return
    navigator.mediaSession.playbackState = !song ? 'none' : isPlaying ? 'playing' : 'paused'
  }, [song, isPlaying])

  // 3. The lock-screen buttons
  useEffect(() => {
    if (!('mediaSession' in navigator)) return
    const ms = navigator.mediaSession
    const set = (action, fn) => {
      try {
        ms.setActionHandler(action, fn)
      } catch {
        // this browser doesn't support that button
      }
    }
    if (!song || !canControl) {
      ;['play', 'pause', 'nexttrack', 'previoustrack', 'seekto'].forEach((a) => set(a, null))
      return
    }
    set('play', () => handlersRef.current.onPlay?.())
    set('pause', () => handlersRef.current.onPause?.())
    set('nexttrack', () => handlersRef.current.onNext?.())
    set('previoustrack', () => handlersRef.current.onPrev?.())
    set('seekto', (d) => {
      if (Number.isFinite(d.seekTime)) handlersRef.current.onSeek?.(d.seekTime)
    })
    return () => {
      ;['play', 'pause', 'nexttrack', 'previoustrack', 'seekto'].forEach((a) => set(a, null))
    }
  }, [song, canControl])

  // 4. Keeps the lock-screen progress bar accurate
  useEffect(() => {
    if (!('mediaSession' in navigator) || !navigator.mediaSession.setPositionState) return
    if (!song || !duration) return
    try {
      navigator.mediaSession.setPositionState({
        duration,
        playbackRate: 1,
        position: Math.min(Math.max(0, getTimeRef.current?.() || 0), duration),
      })
    } catch {
      // invalid values for a moment while a song loads, ignore
    }
  }, [song, playId, isPlaying, syncKey, Math.floor(duration || 0)]) // eslint-disable-line react-hooks/exhaustive-deps
}