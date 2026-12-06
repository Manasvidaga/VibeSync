import { Navigate, useLocation } from 'react-router-dom'
import { useAuth } from '../hooks/useAuth'

export default function ProtectedRoute({ children }) {
  const { user, loading } = useAuth()
  const location = useLocation()

  if (loading) {
    return <div className="grid min-h-screen place-items-center text-fog">Loading…</div>
  }
  // Remember where they were going, so an invite link still works after login
  if (!user) return <Navigate to="/login" replace state={{ from: location.pathname }} />
  return children
}