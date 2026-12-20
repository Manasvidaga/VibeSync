import { useEffect, useRef } from 'react'

let apiPromise

function loadYouTubeAPI() {
  if (window.YT && window.YT.Player) return Promise.resolve(window.YT)
  if (apiPromise) return apiPromise

  apiPromise = new Promise((resolve) => {
    const previous = window.onYouTubeIframeAPIReady
    window.onYouTubeIframeAPIReady = () => {
      previous?.()
      resolve(window.YT)
    }
    const tag = document.createElement('script')
    tag.src = 'https://www.youtube.com/iframe_api'
    document.body.appendChild(tag)
  })

  return apiPromise
}

export default function YouTubePlayer({ onReady, onEnded, onError, onStateChange }) {
  const containerRef = useRef(null)
  const onReadyRef = useRef(onReady)
  const onEndedRef = useRef(onEnded)
  const onErrorRef = useRef(onError)
  const onStateChangeRef = useRef(onStateChange)

  useEffect(() => {
    onReadyRef.current = onReady
    onEndedRef.current = onEnded
    onErrorRef.current = onError
    onStateChangeRef.current = onStateChange
  })

  useEffect(() => {
    let cancelled = false
    let player = null
    const container = containerRef.current

    loadYouTubeAPI().then((YT) => {
      if (cancelled || !container) return
      const el = document.createElement('div')
      container.appendChild(el)

      player = new YT.Player(el, {
        width: '100%',
        height: '100%',
        playerVars: { controls: 0, disablekb: 1, playsinline: 1, rel: 0, modestbranding: 1 },
        events: {
          onReady: (e) => onReadyRef.current?.(e.target),
          onStateChange: (e) => {
            onStateChangeRef.current?.(e.data)
            if (e.data === 0) onEndedRef.current?.() // 0 = ended
          },
          onError: (e) => onErrorRef.current?.(e.data),
        },
      })
    })

    return () => {
      cancelled = true
      player?.destroy?.()
      if (container) container.innerHTML = ''
    }
  }, [])

  return <div ref={containerRef} className="absolute inset-0" />
}