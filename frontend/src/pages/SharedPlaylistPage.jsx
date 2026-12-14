import { useEffect, useState } from 'react'
import { Link, useParams } from 'react-router-dom'
import Logo from '../components/Logo'
import ThemeToggle from '../components/ThemeToggle'
import { api } from '../lib/api'
import { btnPrimary } from '../lib/ui'

export default function SharedPlaylistPage() {
  const { token } = useParams()
  const [state, setState] = useState({ status: 'loading' }) // loading | ready | missing | error
  const [saving, setSaving] = useState(false)
  const [saved, setSaved] = useState(false)
  const [error, setError] = useState('')

  useEffect(() => {
    let cancelled = false
    api
      .get(`/sharing/link/${encodeURIComponent(token)}`)
      .then(({ data }) => {
        if (!cancelled) setState({ status: 'ready', ...data })
      })
      .catch((err) => {
        if (!cancelled) setState({ status: err.response?.status === 404 ? 'missing' : 'error' })
      })
    return () => {
      cancelled = true
    }
  }, [token])

  const save = async () => {
    setSaving(true)
    setError('')
    try {
      await api.post(`/sharing/link/${encodeURIComponent(token)}/copy`)
      setSaved(true)
    } catch (err) {
      setError(err.response?.data?.error || "We couldn't save a copy. Try again.")
    } finally {
      setSaving(false)
    }
  }

  const shell = (children) => (
    <div className="min-h-dvh px-4 py-6 sm:px-8">
      <header className="mx-auto mb-8 flex max-w-2xl items-center justify-between gap-3">
        <Link to="/" aria-label="VibeSync home">
          <Logo />
        </Link>
        <ThemeToggle />
      </header>
      <main className="mx-auto max-w-2xl">{children}</main>
    </div>
  )

  if (state.status === 'loading') {
    return shell(<p className="text-fog">Opening the playlist…</p>)
  }

  if (state.status !== 'ready') {
    return shell(
      <div className="space-y-4 text-center">
        <h1 className="font-display text-3xl font-extrabold">
          {state.status === 'missing' ? 'This link no longer works' : "We couldn't open this playlist"}
        </h1>
        <p className="text-fog">
          {state.status === 'missing'
            ? 'The owner may have stopped sharing it. Ask them for a new link.'
            : 'Check your connection and try again.'}
        </p>
        <Link to="/" className={btnPrimary}>
          Go to VibeSync
        </Link>
      </div>
    )
  }

  return shell(
    <div className="space-y-6">
      <div>
        <p className="text-sm text-fog">Shared by {state.owner}</p>
        <h1 className="font-display text-3xl font-extrabold sm:text-4xl">{state.name}</h1>
        <p className="mt-1 text-fog">
          {state.songs.length} {state.songs.length === 1 ? 'song' : 'songs'}
        </p>
      </div>

      <div className="flex flex-wrap items-center gap-3">
        {state.mine ? (
          <p className="rounded-xl bg-raised px-4 py-2 text-fog">This is your own playlist.</p>
        ) : saved ? (
          <p role="status" className="rounded-xl bg-raised px-4 py-2 text-sync">
            Saved to your playlists.
          </p>
        ) : (
          <button onClick={save} disabled={saving} className={btnPrimary}>
            {saving ? 'Saving…' : 'Save to my playlists'}
          </button>
        )}
        <Link to="/" className="rounded-xl bg-raised px-4 py-3 font-medium transition hover:bg-line">
          Open VibeSync
        </Link>
      </div>

      {error && (
        <p role="alert" className="rounded-xl bg-red-500/15 px-4 py-3 text-sm text-red-300">
          {error}
        </p>
      )}

      <ul className="divide-y divide-line rounded-2xl border border-line bg-panel px-3">
        {state.songs.map((s) => (
          <li key={`${s.provider}:${s.id}`} className="flex items-center gap-3 py-3">
            <img src={s.artwork} alt="" className="h-11 w-11 shrink-0 rounded-lg object-cover" />
            <div className="min-w-0">
              <p className="truncate font-medium">{s.title}</p>
              <p className="truncate text-sm text-fog">{s.artist}</p>
            </div>
          </li>
        ))}
      </ul>

      <p className="text-sm text-fog">
        To play it with friends, save it, then start or join a room and open it under Playlists.
      </p>
    </div>
  )
}