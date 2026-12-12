import { useEffect, useState } from 'react'
import { io } from 'socket.io-client'
import { api, API_URL } from '../lib/api'

export function useUserCount() {
  const [count, setCount] = useState(null)

  useEffect(() => {
    let cancelled = false

    // First paint: a normal request
    api
      .get('/stats')
      .then(({ data }) => {
        if (!cancelled) setCount(data.users)
      })
      .catch(() => {})

    // Then live updates whenever someone signs up
    const socket = io(`${API_URL}/stats`)
    socket.on('users', ({ count: c }) => {
      if (!cancelled && typeof c === 'number') setCount(c)
    })

    return () => {
      cancelled = true
      socket.disconnect()
    }
  }, [])

  return count
}