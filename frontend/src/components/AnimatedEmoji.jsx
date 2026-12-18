import { useEffect, useState } from 'react'
import { emojiCode } from '../lib/emojiOnly'

// Google's animated emoji (the same style of animation WhatsApp uses). They load from Google's
// font CDN. If one isn't available (or the network blocks it) we animate the normal emoji
// with CSS instead, so the message is never plain and static.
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

function One({ emoji, size, reduced }) {
  const code = emojiCode(emoji)
  const [step, setStep] = useState(0) // 0: file as typed, 1: with the emoji selector, 2: give up
  const [ready, setReady] = useState(false)
  const kind = kindOf(emoji)

  const src = reduced || step > 1 ? null : urlFor(step === 0 ? code : `${code}_fe0f`)
  const fallback = !ready // the CSS animation shows until the real one has loaded (or if it never does)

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
      {fallback && (
        <>
          <span className={`emo emo-${reduced ? 'still' : kind}`}>{emoji}</span>
          {!reduced && kind === 'party' && (
            <span className="emo-confetti">
              {CONFETTI.map(([c, x, y, r], i) => (
                <i
                  key={i}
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
            <span className="emo-floaters">
              <i style={{ left: '8%', animationDelay: '0s' }}>♪</i>
              <i style={{ left: '48%', animationDelay: '0.6s' }}>♫</i>
              <i style={{ left: '78%', animationDelay: '1.2s' }}>♪</i>
            </span>
          )}
        </>
      )}
      {src && (
        <img
          key={src}
          src={src}
          alt=""
          width={size}
          height={size}
          draggable={false}
          decoding="async"
          onLoad={() => setReady(true)}
          onError={onError}
          className={`emo-img ${ready ? 'emo-img-ready' : ''}`}
        />
      )}
    </span>
  )
}

// One to three emoji, enlarged and animated, like a WhatsApp sticker
export default function AnimatedEmoji({ emojis, label }) {
  const reduced = useReducedMotion()
  const size = emojis.length === 1 ? 84 : emojis.length === 2 ? 64 : 52
  return (
    <span className="emo-row" role="img" aria-label={label || emojis.join(' ')}>
      {emojis.map((e, i) => (
        <One key={`${i}-${e}`} emoji={e} size={size} reduced={reduced} />
      ))}
    </span>
  )
}