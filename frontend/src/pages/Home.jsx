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
  const [roomName, setRoomName] = useState('')
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  const [recent, setRecent] = useState([])
  const [confirmCode, setConfirmCode] = useState(null)
  const [deleting, setDeleting] = useState(null)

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

  const createRoom = async (e) => {
    e.preventDefault()
    setBusy(true)
    setError('')
    try {
      const { data } = await api.post('/rooms', { name: roomName.trim() })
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

  // Hosts delete the room for everyone; everyone else just removes it from their list
  const removeRoom = async (room) => {
    setDeleting(room.code)
    setError('')
    try {
      await api.delete(`/me/rooms/${room.code}`)
      setRecent((list) => list.filter((r) => r.code !== room.code))
      setConfirmCode(null)
    } catch (err) {
      if (err.response?.status === 401) return logout()
      setError("We couldn't remove that room. Try again.")
    } finally {
      setDeleting(null)
    }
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

      <form onSubmit={createRoom} className="space-y-3">
        <input
          value={roomName}
          onChange={(e) => setRoomName(e.target.value)}
          placeholder="Name your room (optional)"
          aria-label="Room name"
          maxLength={40}
          className={`${input} text-base`}
        />
        <button disabled={busy} className={`${btnPrimary} w-full text-lg`}>
          {busy ? 'Starting…' : 'Start a room'}
        </button>
      </form>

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
            {recent.map((r) => {
              const who = r.isHost ? 'You host this room' : `Hosted by ${r.hostName}`
              return (
                <li key={r.code} className="py-1">
                  <div className="flex items-center gap-1">
                    <button
                      onClick={() => navigate(`/room/${r.code}`)}
                      className="flex min-w-0 flex-1 items-center justify-between gap-3 py-2 text-left transition hover:text-pulse"
                    >
                      <span className="min-w-0">
                        {r.name ? (
                          <>
                            <span className="block truncate font-display text-lg font-bold">
                              {r.name}
                            </span>
                            <span className="block truncate text-sm text-fog">
                              <span className="tracking-widest">{r.code}</span>, {who}
                            </span>
                          </>
                        ) : (
                          <>
                            <span className="font-display text-lg font-bold tracking-widest">
                              {r.code}
                            </span>
                            <span className="block truncate text-sm text-fog">{who}</span>
                          </>
                        )}
                      </span>
                      <span className="shrink-0 text-sm text-fog">
                        {new Date(r.lastVisitedAt).toLocaleDateString()}
                      </span>
                    </button>

                    <button
                      onClick={() => (r.isHost ? setConfirmCode(r.code) : removeRoom(r))}
                      disabled={deleting === r.code}
                      aria-label={
                        r.isHost ? `Delete room ${r.code}` : `Remove room ${r.code} from your list`
                      }
                      title={r.isHost ? 'Delete this room' : 'Remove from your list'}
                      className="grid h-9 w-9 shrink-0 place-items-center rounded-lg text-fog transition hover:bg-raised hover:text-red-300 disabled:opacity-50"
                    >
                      <svg
                        viewBox="0 0 24 24"
                        fill="none"
                        stroke="currentColor"
                        strokeWidth="2"
                        strokeLinecap="round"
                        strokeLinejoin="round"
                        className="h-4 w-4"
                        aria-hidden="true"
                      >
                        <path d="M3 6h18M8 6V4a1 1 0 0 1 1-1h6a1 1 0 0 1 1 1v2m3 0v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6M10 11v6M14 11v6" />
                      </svg>
                    </button>
                  </div>

                  {confirmCode === r.code && (
                    <div className="mb-2 flex flex-wrap items-center gap-2 rounded-xl bg-raised/60 px-3 py-2 text-sm">
                      <span className="flex-1 basis-44">
                        Delete this room for everyone? Its chat will be erased.
                      </span>
                      <button
                        onClick={() => removeRoom(r)}
                        disabled={deleting === r.code}
                        className="rounded-lg bg-red-500 px-3 py-1.5 font-semibold text-white transition hover:brightness-110 disabled:opacity-60"
                      >
                        {deleting === r.code ? 'Deleting…' : 'Delete'}
                      </button>
                      <button
                        onClick={() => setConfirmCode(null)}
                        className="rounded-lg bg-raised px-3 py-1.5 font-medium transition hover:bg-line"
                      >
                        Keep
                      </button>
                    </div>
                  )}
                </li>
              )
            })}
          </ul>
        </div>
      )}
    </LandingShell>
  )
}