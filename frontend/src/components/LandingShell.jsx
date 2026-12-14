import HeroMock from './HeroMock'
import Logo from './Logo'
import ThemeToggle from './ThemeToggle'
import UserCount from './UserCount'

export default function LandingShell({ topRight, children }) {
  return (
     <div className="min-h-dvh px-6 py-7 sm:px-12">
      <header className="mx-auto mb-10 flex max-w-7xl items-center justify-between gap-4">
        <Logo />
        <div className="flex items-center gap-4">
          {topRight}
          <ThemeToggle />
        </div>
      </header>

      <main className="mx-auto flex max-w-7xl flex-wrap items-center gap-14 pb-12">
        <div className="min-w-0 flex-1 basis-[26rem]">
        <h1 className="font-display text-5xl font-extrabold leading-[0.98] tracking-tight sm:text-6xl lg:text-7xl">
            Different places.
            <br />
            <span className="text-pulse">One vibe.</span>
          </h1>
          <p className="mt-6 max-w-lg text-lg leading-relaxed text-fog">
            Start a room, send the code, and listen together while you chat. Like sharing one pair
            of headphones from two different cities.
          </p>
          <UserCount />

          <div className="mt-8 max-w-md rounded-[1.75rem] border border-line bg-panel p-6 shadow-xl shadow-pulse/10">
            {children}
          </div>
        </div>

        <HeroMock />
      </main>
    </div>
  )
}