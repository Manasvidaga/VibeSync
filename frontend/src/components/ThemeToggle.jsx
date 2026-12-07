import { useState } from 'react'

export default function ThemeToggle({ className = '' }) {
  const [theme, setTheme] = useState(() => document.documentElement.dataset.theme || 'dark')

  const choose = (next) => {
    document.documentElement.dataset.theme = next
    try {
      localStorage.setItem('vibesync:theme', next)
    } catch {
      // storage unavailable, the choice just won't be remembered
    }
    setTheme(next)
  }

  const base = 'grid h-8 w-9 place-items-center rounded-lg transition'
  const on = 'bg-raised text-pulse'
  const off = 'text-fog hover:text-snow'

  return (
    <div
      role="group"
      aria-label="Colour theme"
      className={`flex gap-1 rounded-xl border border-line bg-panel p-1 ${className}`}
    >
      <button
        onClick={() => choose('light')}
        aria-pressed={theme === 'light'}
        aria-label="Light mode"
        className={`${base} ${theme === 'light' ? on : off}`}
      >
        <svg
          width="16"
          height="16"
          viewBox="0 0 24 24"
          fill="none"
          stroke="currentColor"
          strokeWidth="2"
          strokeLinecap="round"
          strokeLinejoin="round"
          aria-hidden="true"
        >
          <circle cx="12" cy="12" r="4" />
          <path d="M12 2v2M12 20v2M4.93 4.93l1.41 1.41M17.66 17.66l1.41 1.41M2 12h2M20 12h2M4.93 19.07l1.41-1.41M17.66 6.34l1.41-1.41" />
        </svg>
      </button>

      <button
        onClick={() => choose('dark')}
        aria-pressed={theme === 'dark'}
        aria-label="Dark mode"
        className={`${base} ${theme === 'dark' ? on : off}`}
      >
        <svg
          width="16"
          height="16"
          viewBox="0 0 24 24"
          fill="none"
          stroke="currentColor"
          strokeWidth="2"
          strokeLinecap="round"
          strokeLinejoin="round"
          aria-hidden="true"
        >
          <path d="M21 12.79A9 9 0 1 1 11.21 3 7 7 0 0 0 21 12.79z" />
        </svg>
      </button>
    </div>
  )
}