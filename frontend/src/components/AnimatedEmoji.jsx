import { useEffect, useRef, useState } from 'react'
import { emojiCode } from '../lib/emojiOnly'

const NOTO = 'https://fonts.gstatic.com/s/e/notoemoji/latest'
const urlFor = (code) => `${NOTO}/${code}/512.webp`

const KINDS = {
  heartbeat: '❤🧡💛💚💙💜🖤🤍🤎💕💖💗💓💞💘💝💟',
  laugh: '😂🤣😆😹😁😄',
  love: '😍🥰😘😻🤩😗😙😚',
  flame: '🔥',
  party: '🎉🎊🥳🎈',
  notes: '🎵🎶🎧🎤🎼🎸🎹',
}
const KIND_OF = new Map()
for (const [kind, list] of Object.entries(KINDS)) {
  for (const ch of Array.from(list)) KIND_OF.set(ch.codePointAt(0), kind)
}
const kindOf = (emoji) => KIND_OF.get(emoji.codePointAt(0)) || 'bob'

const CONFETTI = [
  ['#ff5d73', -46, -52, 40],
  ['#ffd166', 42, -58, -60],
  ['#06d6a0', -58, -8, 120],
  ['#4cc9f0', 56, -14, -110],
  ['#f72585', -22, -70, 200],
  ['#ffb703', 24, -72, -160],
  ['#8ecae6', -64, 24, 80],
  ['#b5179e', 62, 20, -40],
]

function useReducedMotion() {
  const [reduced, setReduced] = useState(
    () => typeof matchMedia !== 'undefined' && matchMedia('(prefers-reduced-motion: reduce)').matches
  )
  useEffect(() => {
    if (typeof matchMedia === 'undefined') return
    const mq = matchMedia('(prefers-reduced-motion: reduce)')
    const on = () => setReduced(mq.matches)
    mq.addEventListener('change', on)
    return () => mq.removeEventListener('change', on)
  }, [])
  return reduced
}

function SinglePlayWebp({ src, size, onReady, onError }) {
  const canvasRef = useRef(null)
  const [frozen, setFrozen] = useState(false)
  const [loaded, setLoaded] = useState(false)

  useEffect(() => {
    if (!src) return

    let cancelled = false
    const img = new Image()
    img.crossOrigin = 'anonymous'
    img.decoding = 'async'

    const finishFreeze = () => {
      if (cancelled) return
      const canvas = canvasRef.current
      if (canvas) {
        const dpr = window.devicePixelRatio || 1
        canvas.width = size * dpr
        canvas.height = size * dpr
        const ctx = canvas.getContext('2d')
        if (ctx) {
          ctx.setTransform(dpr, 0, 0, dpr, 0, 0)
          ctx.clearRect(0, 0, size, size)
          try {
            ctx.drawImage(img, 0, 0, size, size)
          } catch {
            // Ignore cross-origin canvas draw errors
          }
        }
      }
      setFrozen(true)
    }

    let timer = null
    img.onload = () => {
      if (cancelled) return
      setLoaded(true)
      onReady?.(true)
      timer = setTimeout(finishFreeze, 1800)
    }
    img.onerror = () => {
      if (cancelled) return
      onReady?.(false)
      onError?.()
    }
    img.src = src

    return () => {
      cancelled = true
      if (timer) clearTimeout(timer)
    }
  }, [src, size])

  return (
    <>
      {loaded && !frozen && (
        <img
          src={src}
          alt=""
          width={size}
          height={size}
          draggable={false}
          className="emo-img emo-img-ready"
        />
      )}
      <canvas
        ref={canvasRef}
        width={size}
        height={size}
        aria-hidden="true"
        className={`emo-img ${frozen ? 'emo-img-ready' : ''}`}
      />
    </>
  )
}

function One({ emoji, size, reduced, playKey }) {
  const code = emojiCode(emoji)
  const [step, setStep] = useState(0) // 0: file as typed, 1: with _fe0f, 2: give up
  const [webpReady, setWebpReady] = useState(false)
  const kind = kindOf(emoji)

  const src = reduced || step > 1 ? null : urlFor(step === 0 ? code : `${code}_fe0f`)
  const showCss = !webpReady

  const onError = () => {
    if (step === 0 && !code.includes('fe0f')) setStep(1)
    else setStep(2)
  }

  return (
    <span
      className="emo-wrap"
      style={{ width: size, height: size, fontSize: size * 0.78 }}
      aria-hidden="true"
    >
      {showCss && (
        <>
          <span
            key={`css-${playKey}`}
            className={`emo emo-${reduced ? 'still' : `${kind} emo-once`}`}
          >
            {emoji}
          </span>
          {!reduced && kind === 'party' && (
            <span key={`party-${playKey}`} className="emo-confetti">
              {CONFETTI.map(([c, x, y, r], i) => (
                <i
                  key={i}
                  className="emo-once"
                  style={{
                    '--c': c,
                    '--x': `${x * (size / 72)}px`,
                    '--y': `${y * (size / 72)}px`,
                    '--r': `${r}deg`,
                    animationDelay: `${i * 0.07}s`,
                  }}
                />
              ))}
            </span>
          )}
          {!reduced && kind === 'notes' && (
            <span key={`notes-${playKey}`} className="emo-floaters">
              <i className="emo-once" style={{ left: '8%', animationDelay: '0s' }}>♪</i>
              <i className="emo-once" style={{ left: '48%', animationDelay: '0.6s' }}>♫</i>
              <i className="emo-once" style={{ left: '78%', animationDelay: '1.2s' }}>♪</i>
            </span>
          )}
        </>
      )}
      {src && (
        <SinglePlayWebp
          key={`${src}-${playKey}`}
          src={src}
          size={size}
          onReady={setWebpReady}
          onError={onError}
        />
      )}
    </span>
  )
}

// One to three emoji, enlarged and animated once on load and on click
export default function AnimatedEmoji({ emojis, label }) {
  const reduced = useReducedMotion()
  const [playKey, setPlayKey] = useState(0)
  const size = emojis.length === 1 ? 84 : emojis.length === 2 ? 64 : 52

  const replay = (e) => {
    e.stopPropagation()
    setPlayKey((k) => k + 1)
  }

  const onKeyDown = (e) => {
    if (e.key === 'Enter' || e.key === ' ') {
      e.preventDefault()
      replay(e)
    }
  }

  return (
    <span
      key={`row-${playKey}`}
      className={`emo-row ${!reduced ? 'emo-once' : ''}`}
      role="button"
      tabIndex={0}
      aria-label={`${label || emojis.join(' ')}. Click to replay animation.`}
      onClick={replay}
      onKeyDown={onKeyDown}
    >
      {emojis.map((e, i) => (
        <One key={`${i}-${e}`} emoji={e} size={size} reduced={reduced} playKey={playKey} />
      ))}
    </span>
  )
}
