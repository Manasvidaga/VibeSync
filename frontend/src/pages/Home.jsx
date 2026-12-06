import { useEffect, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import Avatar from '../components/Avatar'
import HeroPanel from '../components/HeroPanel'
import { api } from '../lib/api'
import { btnPrimary, input } from '../lib/ui'
import { useAuth } from '../hooks/useAuth'

export default function Home() {
  const navigate = useNavigate()
  const { user, logout } = useAuth()
  const [code, setCode] = useState('')
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  const [recent, setRecent] = useState([])

  useEffect(() => {
    let cancelled = false
    api
      .get('/me/rooms')
      .then(({ data }) => {
        if (!cancelled) setRecent(data)
      })
      .catch(() => {})
    return () => {
      cancelled = true
    }
  }, [])

  const createRoom = async () => {
    setBusy(true)
    setError('')
    try {
      const { data } = await api.post('/rooms')
      navigate(`/room/${data.code}`)
    } catch (err) {
      if (err.response?.status === 401) return logout()
      setError("We couldn't start the room. Check that the backend is running.")
    } finally {
      setBusy(false)
    }
  }

  const joinRoom = (e) => {
    e.preventDefault()
    if (!code.trim()) return setError('Enter the 6-character room code first.')
    navigate(`/room/${code.trim().toUpperCase()}`)
  }

  return (
    <div className="grid min-h-screen lg:grid-cols-[1.15fr_1fr]">
      <HeroPanel />

      <main className="flex items-center justify-center bg-panel px-6 py-12 sm:px-12 lg:rounded-l-[2.5rem]">
        <div className="w-full max-w-sm space-y-9">
          <div className="flex items-center justify-between gap-3">
            <div className="flex min-w-0 items-center gap-3">
              <Avatar name={user.name} size={40} />
              <div className="min-w-0">
                <p className="truncate font-display text-xl font-bold">Hey, {user.name}</p>
                <p className="text-sm text-fog">Ready when you are.</p>
              </div>
            </div>
            <button
              onClick={logout}
              className="text-sm text-fog underline-offset-4 hover:text-snow hover:underline"
            >
              Log out
            </button>
          </div>

          <div className="space-y-3">
            <button onClick={createRoom} disabled={busy} className={`${btnPrimary} w-full text-lg`}>
              {busy ? 'Starting…' : 'Start a room'}
            </button>
            <p className="text-center text-sm text-fog">You'll get a link to share with friends.</p>
          </div>

          <form onSubmit={joinRoom} className="space-y-2">
            <label htmlFor="room-code" className="text-sm font-medium text-fog">
              Got a code from a friend?
            </label>
            <div className="flex gap-2">
              <input
                id="room-code"
                value={code}
                onChange={(e) => setCode(e.target.value)}
                placeholder="ABC123"
                maxLength={6}
                className={`${input} uppercase tracking-[0.3em]`}
              />
              <button className="rounded-xl bg-raised px-5 font-semibold transition hover:bg-line">
                Join
              </button>
            </div>
          </form>

          {error && (
            <p role="alert" className="rounded-xl bg-red-500/15 px-4 py-3 text-sm text-red-300">
              {error}
            </p>
          )}

          {recent.length > 0 && (
            <div>
              <h2 className="mb-1 font-display text-lg font-bold">Pick up where you left off</h2>
              <ul className="divide-y divide-line">
                {recent.map((r) => (
                  <li key={r.code}>
                    <button
                      onClick={() => navigate(`/room/${r.code}`)}
                      className="flex w-full items-center justify-between gap-3 py-3 text-left transition hover:text-pulse"
                    >
                      <span>
                        <span className="font-display text-lg font-bold tracking-widest">
                          {r.code}
                        </span>
                        <span className="block text-sm text-fog">Hosted by {r.hostName}</span>
                      </span>
                      <span className="text-sm text-fog">
                        {new Date(r.lastVisitedAt).toLocaleDateString()}
                      </span>
                    </button>
                  </li>
                ))}
              </ul>
            </div>
          )}
        </div>
      </main>
    </div>
  )
}