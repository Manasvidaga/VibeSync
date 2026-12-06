import { useState } from 'react'
import { Link, Navigate, useLocation } from 'react-router-dom'
import HeroPanel from '../components/HeroPanel'
import { useAuth } from '../hooks/useAuth'
import { btnPrimary, input } from '../lib/ui'

export default function AuthPage({ mode }) {
  const isRegister = mode === 'register'
  const { user, loading, login, register } = useAuth()
  const location = useLocation()
  const from = location.state?.from || '/'

  const [name, setName] = useState('')
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)

  if (loading) return <div className="min-h-screen" />
  if (user) return <Navigate to={from} replace />

  const submit = async (e) => {
    e.preventDefault()
    setBusy(true)
    setError('')
    try {
      if (isRegister) await register(name.trim(), email.trim(), password)
      else await login(email.trim(), password)
      // On success the user is set and this page redirects automatically
    } catch (err) {
      setError(err.response?.data?.error || "Can't reach the server. Check that the backend is running.")
      setBusy(false)
    }
  }

  return (
    <div className="grid min-h-screen lg:grid-cols-[1.15fr_1fr]">
      <HeroPanel />

      <main className="flex items-center justify-center bg-panel px-6 py-12 sm:px-12 lg:rounded-l-[2.5rem]">
        <form onSubmit={submit} className="w-full max-w-sm space-y-5">
          <div>
            <h2 className="font-display text-3xl font-extrabold">
              {isRegister ? 'Make your account' : 'Welcome back'}
            </h2>
            <p className="mt-2 text-fog">
              {isRegister
                ? 'Your playlists and favourites follow you into every room.'
                : 'Log in to jump back into your rooms.'}
            </p>
          </div>

          {isRegister && (
            <input
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="Your name"
              aria-label="Your name"
              maxLength={24}
              required
              autoComplete="nickname"
              className={input}
            />
          )}
          <input
            type="email"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            placeholder="Email"
            aria-label="Email"
            required
            autoComplete="email"
            className={input}
          />
          <input
            type="password"
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            placeholder={isRegister ? 'Password, at least 8 characters' : 'Password'}
            aria-label="Password"
            required
            minLength={isRegister ? 8 : undefined}
            autoComplete={isRegister ? 'new-password' : 'current-password'}
            className={input}
          />

          {error && (
            <p role="alert" className="rounded-xl bg-red-500/15 px-4 py-3 text-sm text-red-300">
              {error}
            </p>
          )}

          <button disabled={busy} className={`${btnPrimary} w-full text-lg`}>
            {busy ? 'One moment…' : isRegister ? 'Create account' : 'Log in'}
          </button>

          <p className="text-center text-sm text-fog">
            {isRegister ? 'Already have an account? ' : 'New to VibeSync? '}
            <Link
              to={isRegister ? '/login' : '/register'}
              state={{ from }}
              className="font-medium text-sync underline-offset-4 hover:underline"
            >
              {isRegister ? 'Log in' : 'Create an account'}
            </Link>
          </p>
        </form>
      </main>
    </div>
  )
}