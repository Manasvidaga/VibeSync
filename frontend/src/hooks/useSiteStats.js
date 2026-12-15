import { useEffect, useState } from 'react'
import { io } from 'socket.io-client'
import { api, API_URL } from '../lib/api'

export function useSiteStats() {
  const [stats, setStats] = useState(null)

  useEffect(() => {
    let cancelled = false

    // First paint: a normal request
    api
      .get('/stats')
      .then(({ data }) => {
        if (!cancelled) setStats(data)
      })
      .catch(() => {})

    // Then live updates whenever someone visits or signs up
    const socket = io(`${API_URL}/stats`)
    socket.on('stats', (s) => {
      if (!cancelled && typeof s?.visits === 'number') {
        setStats({ users: s.users, visits: s.visits })
      }
    })

    return () => {
      cancelled = true
      socket.disconnect()
    }
  }, [])

  return stats
}