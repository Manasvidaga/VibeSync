import { useEffect, useState } from 'react'
import { useParams, Link } from 'react-router-dom'
import axios from 'axios'
import RoomView from '../components/RoomView'
import { getIdentity, saveName } from '../lib/identity'

const API = 'http://localhost:5000'

export default function Room() {
  const { code } = useParams()
  const roomCode = code.toUpperCase()
  const [status, setStatus] = useState('loading') // loading | ok | missing
  const [name, setName] = useState(() => getIdentity().name)
  const [nameInput, setNameInput] = useState('')

  useEffect(() => {
    let cancelled = false
    axios
      .get(`${API}/api/rooms/${roomCode}`)
      .then(() => {
        if (!cancelled) setStatus('ok')
      })
      .catch(() => {
        if (!cancelled) setStatus('missing')
      })
    return () => {
      cancelled = true
    }
  }, [roomCode])

  const submitName = (e) => {
    e.preventDefault()
    if (!nameInput.trim()) return
    saveName(nameInput.trim())
    setName(nameInput.trim())
  }

  if (status === 'loading') {
    return <div className="min-h-screen bg-zinc-900 p-6 text-zinc-400">Loading room...</div>
  }

  if (status === 'missing') {
    return (
      <div className="flex min-h-screen flex-col items-center justify-center gap-4 bg-zinc-900 text-white">
        <p className="text-xl">Room "{roomCode}" doesn't exist.</p>
        <Link to="/" className="rounded-lg bg-emerald-500 px-5 py-2 font-semibold text-black">
          Back home
        </Link>
      </div>
    )
  }

  if (!name) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-zinc-900 p-6 text-white">
        <form onSubmit={submitName} className="w-full max-w-sm space-y-4">
          <h2 className="text-2xl font-bold">Join room {roomCode}</h2>
          <input
            value={nameInput}
            onChange={(e) => setNameInput(e.target.value)}
            placeholder="Your name"
            maxLength={24}
            autoFocus
            className="w-full rounded-lg bg-zinc-800 px-4 py-2 outline-none focus:ring-2 focus:ring-emerald-500"
          />
          <button className="w-full rounded-lg bg-emerald-500 py-2 font-semibold text-black">
            Join
          </button>
        </form>
      </div>
    )
  }

  return <RoomView roomCode={roomCode} name={name} />
}