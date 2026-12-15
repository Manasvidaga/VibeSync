import { BrowserRouter, Routes, Route, Navigate } from 'react-router-dom'
import AuthProvider from './components/AuthProvider'
import ProtectedRoute from './components/ProtectedRoute'
import VisitTracker from './components/VisitTracker'
import AuthPage from './pages/AuthPage'
import Home from './pages/Home'
import Room from './pages/Room'
import SharedPlaylistPage from './pages/SharedPlaylistPage'

export default function App() {
  return (
    <BrowserRouter>
      <VisitTracker />
      <AuthProvider>
        <Routes>
          <Route path="/login" element={<AuthPage mode="login" />} />
          <Route path="/register" element={<AuthPage mode="register" />} />
          <Route path="/" element={<ProtectedRoute><Home /></ProtectedRoute>} />
          <Route path="/room/:code" element={<ProtectedRoute><Room /></ProtectedRoute>} />
          <Route
            path="/shared/:token"
            element={<ProtectedRoute><SharedPlaylistPage /></ProtectedRoute>}
          />
          <Route path="*" element={<Navigate to="/" replace />} />
        </Routes>
      </AuthProvider>
    </BrowserRouter>
  )
}