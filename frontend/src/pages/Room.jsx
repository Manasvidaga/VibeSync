import { useEffect, useState } from 'react'
import { useParams, Link } from 'react-router-dom'
import { api } from '../lib/api'
import RoomView from '../components/RoomView'

export default function Room() {
  const { code } = useParams()
  const roomCode = code.toUpperCase()
  const [status, setStatus] = useState('loading') // loading | ok | missing | error

  useEffect(() => {
    let cancelled = false
    api
      .get(`/rooms/${roomCode}`)
      .then(() => {
        if (!cancelled) setStatus('ok')
      })
      .catch((err) => {
        if (!cancelled) setStatus(err.response?.status === 404 ? 'missing' : 'error')
      })
    return () => {
      cancelled = true
    }
  }, [roomCode])

  if (status === 'loading') {
    return <div className="min-h-screen bg-zinc-900 p-6 text-zinc-400">Loading room...</div>
  }

  if (status !== 'ok') {
    return (
      <div className="flex min-h-screen flex-col items-center justify-center gap-4 bg-zinc-900 text-white">
        <p className="text-xl">
          {status === 'missing' ? `Room "${roomCode}" doesn't exist.` : 'Could not load this room.'}
        </p>
        <Link to="/" className="rounded-lg bg-emerald-500 px-5 py-2 font-semibold text-black">
          Back home
        </Link>
      </div>
    )
  }

  return <RoomView roomCode={roomCode} />
}