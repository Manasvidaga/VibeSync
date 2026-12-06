import { Navigate, useLocation } from 'react-router-dom'
import { useAuth } from '../hooks/useAuth'

export default function ProtectedRoute({ children }) {
  const { user, loading } = useAuth()
  const location = useLocation()

  if (loading) {
    return <div className="min-h-screen bg-zinc-900 p-6 text-zinc-400">Loading...</div>
  }
  // Remember where they were going, so an invite link still works after login
  if (!user) return <Navigate to="/login" replace state={{ from: location.pathname }} />
  return children
}