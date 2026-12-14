import { useEffect, useRef, useState } from 'react'

const LENGTH = 221 // 3:41 in seconds
const W = 580 // the illustration is drawn at this size, then scaled to fit any screen
const H = 500

const fmt = (s) => `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`

function Icon({ d, stroke = false, className = 'h-4 w-4' }) {
  return (
    <svg
      viewBox="0 0 24 24"
      className={className}
      aria-hidden="true"
      fill={stroke ? 'none' : 'currentColor'}
      stroke={stroke ? 'currentColor' : 'none'}
      strokeWidth="2"
      strokeLinecap="round"
      strokeLinejoin="round"
    >
      <path d={d} />
    </svg>
  )
}

function Headphones({ className }) {
  return (
    <svg
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="2"
      strokeLinecap="round"
      strokeLinejoin="round"
      className={className}
      aria-hidden="true"
    >
      <path d="M3 18v-6a9 9 0 0 1 18 0v6" />
      <path d="M21 19a2 2 0 0 1-2 2h-1a2 2 0 0 1-2-2v-3a2 2 0 0 1 2-2h3zM3 19a2 2 0 0 0 2 2h1a2 2 0 0 0 2-2v-3a2 2 0 0 0-2-2H3z" />
    </svg>
  )
}

// A progress line whose fill and knob glide along together
function Progress({ pct, reset }) {
  const motion = reset ? 'none' : undefined
  return (
    <div className="relative h-1.5 rounded-full bg-line">
      <div
        className="h-full rounded-full bg-pulse transition-[width] duration-1000 ease-linear"
        style={{ width: `${pct}%`, transition: motion }}
      />
      <span
        className="absolute top-1/2 h-3.5 w-3.5 -translate-x-1/2 -translate-y-1/2 rounded-full bg-pulse shadow transition-[left] duration-1000 ease-linear"
        style={{ left: `${pct}%`, transition: motion }}
      />
    </div>
  )
}

// Measures the available width so the whole illustration shrinks to fit, even on a phone
function useFitScale() {
  const ref = useRef(null)
  const [scale, setScale] = useState(() =>
    Math.max(0.4, Math.min(1, (window.innerWidth - 48) / W))
  )

  useEffect(() => {
    const el = ref.current
    if (!el) return
    const ro = new ResizeObserver(() => setScale(Math.min(1, el.clientWidth / W)))
    ro.observe(el)
    return () => ro.disconnect()
  }, [])

  return [ref, scale]
}

export default function HeroMock() {
  const [t, setT] = useState(84) // starts at 1:24
  const [ref, scale] = useFitScale()

  useEffect(() => {
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return
    const id = setInterval(() => setT((s) => (s + 1) % LENGTH), 1000)
    return () => clearInterval(id)
  }, [])

  const pct = (t / LENGTH) * 100
  const reset = t === 0

  return (
    <div
      ref={ref}
      aria-hidden="true"
      className="w-full min-w-0 max-w-[580px] flex-1 basis-[28rem] self-start lg:mt-6"
      style={{ height: H * scale }}
    >
      <div
        className="relative"
        style={{ width: W, height: H, transform: `scale(${scale})`, transformOrigin: 'top left' }}
      >
        {/* Big card: Radhika's screen */}
        <div className="absolute left-0 top-11 w-[410px] -rotate-3 rounded-[1.75rem] border border-line bg-panel p-5 pr-14 shadow-2xl shadow-pulse/10">
          <div className="flex justify-between text-sm text-fog">
            <span>Room K7Q2MX</span>
            <span>Pune, 9:41 PM</span>
          </div>

          <div className="mt-4 flex gap-5">
            <div className="grid h-32 w-32 shrink-0 place-items-center rounded-2xl bg-pulse text-white shadow-lg shadow-pulse/30">
              <Headphones className="h-14 w-14" />
            </div>
            <div className="min-w-0 flex-1">
              <p className="text-sm text-fog">Added by Radhika</p>
              <p className="font-display text-xl font-extrabold leading-tight">
                Slow Dancing in the Rain
              </p>
              <p className="text-fog">Nila Rae</p>
              <div className="mt-4 flex items-center gap-2">
                <span className="grid h-9 w-9 place-items-center rounded-full border border-line text-snow">
                  <Icon d="M6 6h2v12H6zM20 6v12L9.5 12z" />
                </span>
                <span className="grid h-11 w-11 place-items-center rounded-full bg-pulse text-white">
                  <Icon d="M7 5h4v14H7zM13 5h4v14h-4z" className="h-5 w-5" />
                </span>
                <span className="grid h-9 w-9 place-items-center rounded-full border border-line text-snow">
                  <Icon d="M16 6h2v12h-2zM4 6v12l10.5-6z" />
                </span>
                <span className="grid h-9 w-9 place-items-center rounded-full border border-pulse text-pulse">
                  <Icon
                    stroke
                    d="M17 2l4 4-4 4M3 11V9a3 3 0 0 1 3-3h15M7 22l-4-4 4-4M21 13v2a3 3 0 0 1-3 3H3"
                  />
                </span>
              </div>
            </div>
          </div>

          <div className="mt-8">
            <Progress pct={pct} reset={reset} />
            <div className="mt-2 flex justify-between text-sm tabular-nums text-fog">
              <span>{fmt(t)}</span>
              <span>{fmt(LENGTH)}</span>
            </div>
          </div>
        </div>

        {/* Phone card: Yash's screen */}
        <div className="absolute right-0 top-28 w-[230px] rotate-[4deg] rounded-[1.9rem] border border-line bg-panel p-4 shadow-2xl shadow-pulse/10">
          <p className="text-center text-sm text-fog">Yash, 5:11 PM</p>
          <div className="my-3 flex items-center gap-2.5">
            <div className="grid h-12 w-12 shrink-0 place-items-center rounded-xl bg-pulse text-white">
              <Headphones className="h-6 w-6" />
            </div>
            <div className="min-w-0 flex-1">
              <Progress pct={pct} reset={reset} />
            </div>
          </div>
          <p className="my-1.5 w-fit rounded-2xl border border-line bg-night px-3 py-1.5 text-[13px] leading-snug">
            I've created our listening room. Come join me!
          </p>
          <p className="my-1.5 ml-auto w-fit rounded-2xl bg-pulse px-3 py-1.5 text-[13px] leading-snug text-white">
            I'm in! Can't believe we're listening together from two different cities!
          </p>
          <p className="my-1.5 w-fit rounded-2xl border border-line bg-night px-3 py-1.5 text-[13px] leading-snug">
            Wow, same music, same moment, and you right here with me!
          </p>
        </div>

        <div className="absolute right-8 top-0 flex items-center gap-2 rounded-full border border-line bg-panel px-4 py-2 font-semibold shadow-lg">
          <svg width="22" height="22" viewBox="0 0 32 32" aria-hidden="true">
            <circle cx="12" cy="16" r="9" fill="none" stroke="var(--color-pulse)" strokeWidth="3" />
            <circle cx="20" cy="16" r="9" fill="none" stroke="var(--color-snow)" strokeWidth="3" />
          </svg>
          Perfectly in sync
        </div>
      </div>
    </div>
  )
}