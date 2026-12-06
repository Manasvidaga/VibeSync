import { useState } from 'react'
import { Link, Navigate, useLocation } from 'react-router-dom'
import { useAuth } from '../hooks/useAuth'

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

  if (loading) return <div className="min-h-screen bg-zinc-900" />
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
      setError(err.response?.data?.error || 'Could not reach the server. Is the backend running?')
      setBusy(false)
    }
  }

  const input =
    'w-full rounded-lg bg-zinc-800 px-4 py-2 outline-none focus:ring-2 focus:ring-emerald-500'

  return (
    <div className="flex min-h-screen items-center justify-center bg-zinc-900 p-6 text-white">
      <form onSubmit={submit} className="w-full max-w-sm space-y-4">
        <div className="text-center">
          <h1 className="text-4xl font-bold">Together 🎧</h1>
          <p className="mt-2 text-zinc-400">
            {isRegister ? 'Create your account' : 'Log in to listen together'}
          </p>
        </div>

        {isRegister && (
          <input
            value={name}
            onChange={(e) => setName(e.target.value)}
            placeholder="Your name"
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
          required
          autoComplete="email"
          className={input}
        />
        <input
          type="password"
          value={password}
          onChange={(e) => setPassword(e.target.value)}
          placeholder={isRegister ? 'Password (at least 8 characters)' : 'Password'}
          required
          minLength={isRegister ? 8 : undefined}
          autoComplete={isRegister ? 'new-password' : 'current-password'}
          className={input}
        />

        {error && <p className="text-center text-sm text-red-400">{error}</p>}

        <button
          disabled={busy}
          className="w-full rounded-lg bg-emerald-500 py-2 font-semibold text-black hover:bg-emerald-400 disabled:opacity-50"
        >
          {busy ? 'Please wait...' : isRegister ? 'Create account' : 'Log in'}
        </button>

        <p className="text-center text-sm text-zinc-400">
          {isRegister ? 'Already have an account? ' : 'New here? '}
          <Link
            to={isRegister ? '/login' : '/register'}
            state={{ from }}
            className="text-emerald-400 hover:underline"
          >
            {isRegister ? 'Log in' : 'Create an account'}
          </Link>
        </p>
      </form>
    </div>
  )
}