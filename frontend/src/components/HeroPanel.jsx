import Logo from './Logo'
import SyncWaves from './SyncWaves'
import ThemeToggle from './ThemeToggle'

export default function HeroPanel() {
  return (
    <section className="flex flex-col justify-between gap-12 px-6 py-8 sm:px-12 lg:px-16 lg:py-12">
      <ThemeToggle className="fixed right-4 top-4 z-50" />
      <Logo size={32} />

      <div>
        <h1 className="font-display text-5xl font-extrabold leading-[1.02] tracking-tight sm:text-6xl xl:text-7xl">
          Different places.
          <br />
          One vibe.
        </h1>
        <p className="mt-6 max-w-md text-lg leading-relaxed text-fog">
          Start a room, send the link, and everyone hears the music at the same moment, wherever
          they are.
        </p>
      </div>

      <SyncWaves className="h-36 w-full max-w-xl sm:h-44" />
    </section>
  )
}