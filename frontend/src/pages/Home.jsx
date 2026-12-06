import { useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { api } from '../lib/api'
import { useAuth } from '../hooks/useAuth'

export default function Home() {
  const navigate = useNavigate()
  const { user, logout } = useAuth()
  const [code, setCode] = useState('')
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)

  const createRoom = async () => {
    setBusy(true)
    setError('')
    try {
      const { data } = await api.post('/rooms')
      navigate(`/room/${data.code}`)
    } catch (err) {
      if (err.response?.status === 401) return logout()
      setError('Could not create the room. Is the backend running?')
    } finally {
      setBusy(false)
    }
  }

  const joinRoom = (e) => {
    e.preventDefault()
    if (!code.trim()) return setError('Enter a room code')
    navigate(`/room/${code.trim().toUpperCase()}`)
  }

  return (
    <div className="flex min-h-screen items-center justify-center bg-zinc-900 p-6 text-white">
      <div className="w-full max-w-md space-y-6">
        <div className="text-center">
          <h1 className="text-4xl font-bold">Together 🎧</h1>
          <p className="mt-2 text-zinc-400">Listen together, no matter the distance.</p>
        </div>

        <div className="flex items-center justify-between rounded-lg bg-zinc-800 px-4 py-2 text-sm">
          <span className="truncate text-zinc-300">
            Signed in as <span className="font-semibold text-white">{user.name}</span>
          </span>
          <button onClick={logout} className="text-zinc-400 hover:text-white">
            Log out
          </button>
        </div>

        <button
          onClick={createRoom}
          disabled={busy}
          className="w-full rounded-lg bg-emerald-500 py-2 font-semibold text-black hover:bg-emerald-400 disabled:opacity-50"
        >
          {busy ? 'Creating...' : 'Create a room'}
        </button>

        <div className="text-center text-sm text-zinc-500">or join a friend's room</div>

        <form onSubmit={joinRoom} className="flex gap-2">
          <input
            value={code}
            onChange={(e) => setCode(e.target.value)}
            placeholder="Room code"
            maxLength={6}
            className="flex-1 rounded-lg bg-zinc-800 px-4 py-2 uppercase tracking-widest outline-none focus:ring-2 focus:ring-emerald-500"
          />
          <button className="rounded-lg bg-zinc-700 px-5 py-2 font-semibold hover:bg-zinc-600">
            Join
          </button>
        </form>

        {error && <p className="text-center text-red-400">{error}</p>}
      </div>
    </div>
  )
}