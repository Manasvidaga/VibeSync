import { useEffect, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import Avatar from '../components/Avatar'
import LandingShell from '../components/LandingShell'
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
    <LandingShell
      topRight={
        <div className="flex items-center gap-3">
          <Avatar name={user.name} size={36} />
          <button
            onClick={logout}
            className="text-sm text-fog underline-offset-4 transition hover:text-snow hover:underline"
          >
            Log out
          </button>
        </div>
      }
    >
      <p className="font-display text-xl font-bold">Hey, {user.name}</p>
      <p className="mb-5 text-sm text-fog">Ready when you are.</p>

      <button onClick={createRoom} disabled={busy} className={`${btnPrimary} w-full text-lg`}>
        {busy ? 'Starting…' : 'Start a room'}
      </button>

      <div className="my-5 flex items-center gap-3 text-sm text-fog">
        <span className="h-px flex-1 bg-line" />
        or join with a code
        <span className="h-px flex-1 bg-line" />
      </div>

      <form onSubmit={joinRoom} className="flex gap-2">
        <input
          value={code}
          onChange={(e) => setCode(e.target.value)}
          placeholder="CODE"
          aria-label="Room code"
          maxLength={6}
          className={`${input} text-center font-bold uppercase tracking-[0.35em]`}
        />
        <button className="rounded-xl bg-raised px-6 font-semibold transition hover:bg-line">
          Join
        </button>
      </form>

      {error && (
        <p role="alert" className="mt-4 rounded-xl bg-red-500/15 px-4 py-3 text-sm text-red-300">
          {error}
        </p>
      )}

      {recent.length > 0 && (
        <div className="mt-6 border-t border-line pt-4">
          <h2 className="mb-1 font-display text-lg font-bold">Pick up where you left off</h2>
          <ul className="divide-y divide-line">
            {recent.map((r) => (
              <li key={r.code}>
                <button
                  onClick={() => navigate(`/room/${r.code}`)}
                  className="flex w-full items-center justify-between gap-3 py-3 text-left transition hover:text-pulse"
                >
                  <span>
                    <span className="font-display text-lg font-bold tracking-widest">{r.code}</span>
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
    </LandingShell>
  )
}