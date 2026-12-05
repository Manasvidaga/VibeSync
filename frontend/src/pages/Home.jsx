import { useState } from 'react'
import { useNavigate } from 'react-router-dom'
import axios from 'axios'
import { getIdentity, saveName, saveHostToken } from '../lib/identity'

const API = 'http://localhost:5000'

export default function Home() {
  const navigate = useNavigate()
  const [name, setName] = useState(() => getIdentity().name)
  const [code, setCode] = useState('')
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)

  const createRoom = async () => {
    if (!name.trim()) return setError('Enter your name first')
    setBusy(true)
    setError('')
    try {
      saveName(name.trim())
      const { userId } = getIdentity()
      const { data } = await axios.post(`${API}/api/rooms`, { name: name.trim(), userId })
      saveHostToken(data.code, data.hostToken)
      navigate(`/room/${data.code}`)
    } catch {
      setError('Could not create the room. Is the backend running?')
    } finally {
      setBusy(false)
    }
  }

  const joinRoom = (e) => {
    e.preventDefault()
    if (!name.trim()) return setError('Enter your name first')
    if (!code.trim()) return setError('Enter a room code')
    saveName(name.trim())
    navigate(`/room/${code.trim().toUpperCase()}`)
  }

  return (
    <div className="min-h-screen bg-zinc-900 text-white flex items-center justify-center p-6">
      <div className="w-full max-w-md space-y-6">
        <div className="text-center">
          <h1 className="text-4xl font-bold">Together 🎧</h1>
          <p className="mt-2 text-zinc-400">Listen together, no matter the distance.</p>
        </div>

        <input
          value={name}
          onChange={(e) => setName(e.target.value)}
          placeholder="Your name"
          maxLength={24}
          className="w-full rounded-lg bg-zinc-800 px-4 py-2 outline-none focus:ring-2 focus:ring-emerald-500"
        />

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