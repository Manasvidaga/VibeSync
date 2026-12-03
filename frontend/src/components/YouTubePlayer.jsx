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

export default function YouTubePlayer({ videoId, onError }) {
  const containerRef = useRef(null)
  const playerRef = useRef(null)
  const videoIdRef = useRef(videoId)
  const onErrorRef = useRef(onError)

  // Keep the latest props in refs (updated after render, not during it)
  useEffect(() => {
    videoIdRef.current = videoId
    onErrorRef.current = onError
  })

  // Create the player once
  useEffect(() => {
    let cancelled = false
    const container = containerRef.current

    loadYouTubeAPI().then((YT) => {
      if (cancelled || !container) return
      const el = document.createElement('div')
      container.appendChild(el)

      playerRef.current = new YT.Player(el, {
        width: '100%',
        height: '100%',
        videoId: videoIdRef.current,
        playerVars: { autoplay: 1, playsinline: 1, rel: 0 },
        events: {
          onError: (e) => onErrorRef.current?.(e.data),
        },
      })
    })

    return () => {
      cancelled = true
      playerRef.current?.destroy?.()
      playerRef.current = null
      if (container) container.innerHTML = ''
    }
  }, [])

  // Load a new video when the song changes
  useEffect(() => {
    playerRef.current?.loadVideoById?.(videoId)
  }, [videoId])

  return <div ref={containerRef} className="h-full w-full" />
}