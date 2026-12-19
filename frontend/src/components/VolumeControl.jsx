import { useEffect, useRef, useState } from 'react'

function Icon({ level }) {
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

export default function VolumeControl({ vol, ios, onChange, onToggleMute }) {
  const [open, setOpen] = useState(false)
  const ref = useRef(null)
  const level = vol.muted ? 0 : vol.level

  useEffect(() => {
    if (!open) return
    const close = () => setOpen(false)
    const onDown = (e) => !ref.current?.contains(e.target) && close()
    const onKey = (e) => e.key === 'Escape' && close()
    document.addEventListener('pointerdown', onDown)
    document.addEventListener('keydown', onKey)
    window.addEventListener('blur', close) // also catches taps on the YouTube iframe
    return () => {
      document.removeEventListener('pointerdown', onDown)
      document.removeEventListener('keydown', onKey)
      window.removeEventListener('blur', close)
    }
  }, [open])

  return (
    <div ref={ref} className="relative h-9 w-9 shrink-0 sm:h-11 sm:w-11">
      {!open ? (
        <button
          type="button"
          onClick={() => setOpen(true)}
          aria-expanded={false}
          aria-label="Volume"
          title="Volume"
          className="grid h-9 w-9 touch-manipulation place-items-center rounded-full bg-night/60 text-fog transition hover:text-snow sm:h-11 sm:w-11"
        >
          <Icon level={ios ? 100 : level} />
        </button>
      ) : (
        <div className="msg-pop absolute -top-1 right-0 z-20 flex h-11 sm:top-0 w-[min(14rem,calc(100vw-4.5rem))] items-center gap-2 rounded-full border border-line bg-panel pl-4 pr-1 shadow-lg">
          {ios ? (
            <p className="min-w-0 flex-1 text-[11px] leading-tight text-fog">
              Use your phone or iPad's volume buttons
            </p>
          ) : (
            <>
              {/* The visible track is thin, but the invisible input on top is full height, so it's easy to grab */}
              <div className="relative h-full min-w-0 flex-1">
                <input
                  type="range"
                  min={0}
                  max={100}
                  value={level}
                  onChange={(e) => onChange(Number(e.target.value))}
                  aria-label="Volume level"
                  className="peer absolute inset-0 z-10 m-0 h-full w-full cursor-pointer touch-pan-y appearance-none opacity-0 [&::-moz-range-thumb]:h-5 [&::-moz-range-thumb]:w-5 [&::-moz-range-thumb]:border-0 [&::-webkit-slider-thumb]:h-5 [&::-webkit-slider-thumb]:w-5 [&::-webkit-slider-thumb]:appearance-none"
                />
                <div className="pointer-events-none absolute inset-x-0 top-1/2 h-1.5 -translate-y-1/2 overflow-hidden rounded-full bg-line">
                  <div
                    className="h-full bg-pulse"
                    style={{ width: `calc(10px + (100% - 20px) * ${level / 100})` }}
                  />
                </div>
                <span
                  aria-hidden="true"
                  className="pointer-events-none absolute top-1/2 h-5 w-5 -translate-y-1/2 rounded-full bg-pulse shadow-md peer-focus-visible:ring-2 peer-focus-visible:ring-snow"
                  style={{ left: `calc((100% - 20px) * ${level / 100})` }}
                />
              </div>
              <span className="w-9 shrink-0 text-right text-xs tabular-nums text-fog">{level}%</span>
            </>
          )}
          <button
            type="button"
            onClick={() => (ios ? setOpen(false) : vol.level === 0 ? onChange(50) : onToggleMute())}
            aria-label={ios ? 'Close' : level === 0 ? 'Unmute' : 'Mute'}
            className="grid h-9 w-9 shrink-0 touch-manipulation place-items-center rounded-full bg-pulse/20 text-pulse transition hover:bg-pulse/30"
          >
            <Icon level={ios ? 100 : level} />
          </button>
        </div>
      )}
    </div>
  )
}