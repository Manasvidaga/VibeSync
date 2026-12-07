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

export default function HeroMock() {
  return (
    <div
      aria-hidden="true"
      className="relative hidden h-[30rem] min-w-0 flex-1 basis-[28rem] md:block"
    >
      <div className="absolute left-0 top-12 w-[78%] -rotate-3 rounded-[1.75rem] border border-line bg-panel p-5 shadow-2xl shadow-pulse/10">
        <div className="flex justify-between text-sm text-fog">
          <span>Room K7Q2MX</span>
          <span>Pune, 9:41 PM</span>
        </div>

        <div className="mt-4 flex gap-5">
          <div className="grid h-36 w-36 shrink-0 place-items-center rounded-2xl bg-pulse">
            <div className="h-16 w-16 rounded-full bg-white/30" />
          </div>
          <div className="min-w-0 flex-1">
            <p className="text-sm text-fog">Added by Asha</p>
            <p className="font-display text-2xl font-extrabold leading-tight">
              Slow Dancing in the Rain
            </p>
            <p className="text-fog">Nila Rae</p>
            <div className="mt-4 flex items-center gap-2">
              <span className="grid h-9 w-9 place-items-center rounded-full border border-line text-snow">
                <Icon d="M6 6h2v12H6zM20 6v12L9.5 12z" />
              </span>
              <span className="grid h-11 w-11 place-items-center rounded-full bg-pulse text-night">
                <Icon d="M8 5v14l11-7z" className="h-5 w-5" />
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

        <div className="mt-8 h-1.5 rounded-full bg-line">
          <div className="h-full w-[38%] rounded-full bg-pulse" />
        </div>
        <div className="mt-1.5 flex justify-between text-sm text-fog">
          <span>1:24</span>
          <span>3:41</span>
        </div>
      </div>

      <div className="absolute right-0 top-32 w-[38%] rotate-[4deg] rounded-[1.9rem] border border-line bg-panel p-4 shadow-2xl shadow-pulse/10">
        <p className="text-center text-sm text-fog">Lisbon, 5:11 PM</p>
        <div className="my-3 flex items-center gap-2.5">
          <div className="grid h-12 w-12 shrink-0 place-items-center rounded-xl bg-pulse">
            <div className="h-5 w-5 rounded-full bg-white/30" />
          </div>
          <div className="h-1.5 flex-1 rounded-full bg-line">
            <div className="h-full w-[38%] rounded-full bg-pulse" />
          </div>
        </div>
        <p className="my-1.5 w-fit rounded-2xl border border-line bg-night px-3 py-1.5 text-sm">
          Ready for the chorus?
        </p>
        <p className="my-1.5 ml-auto w-fit rounded-2xl bg-pulse px-3 py-1.5 text-sm text-night">
          Queued two more
        </p>
        <p className="my-1.5 w-fit rounded-2xl border border-line bg-night px-3 py-1.5 text-sm">
          Perfect, same second
        </p>
      </div>

      <div className="absolute right-[6%] top-0 flex items-center gap-2 rounded-full border border-line bg-panel px-4 py-2 font-semibold shadow-lg">
        <svg width="22" height="22" viewBox="0 0 32 32" aria-hidden="true">
          <circle cx="12" cy="16" r="9" fill="none" stroke="var(--color-pulse)" strokeWidth="3" />
          <circle cx="20" cy="16" r="9" fill="none" stroke="var(--color-snow)" strokeWidth="3" />
        </svg>
        Perfectly in sync
      </div>
    </div>
  )
}