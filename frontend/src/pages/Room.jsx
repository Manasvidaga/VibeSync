import { useEffect, useState } from 'react'
import { useParams, Link } from 'react-router-dom'
import Logo from '../components/Logo'
import RoomView from '../components/RoomView'
import { api } from '../lib/api'
import { btnPrimary } from '../lib/ui'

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
    return <div className="grid min-h-screen place-items-center text-fog">Finding your room…</div>
  }

  if (status !== 'ok') {
    return (
      <div className="flex min-h-screen flex-col items-center justify-center gap-5 px-6 text-center">
        <Logo />
        <h1 className="font-display text-3xl font-extrabold">
          {status === 'missing' ? `We can't find room ${roomCode}` : "We couldn't load this room"}
        </h1>
        <p className="max-w-sm text-fog">
          {status === 'missing'
            ? 'Check the code, or ask your friend to send the invite link again.'
            : 'Check your connection and try again.'}
        </p>
        <Link to="/" className={btnPrimary}>
          Back to home
        </Link>
      </div>
    )
  }

  return <RoomView roomCode={roomCode} />
}