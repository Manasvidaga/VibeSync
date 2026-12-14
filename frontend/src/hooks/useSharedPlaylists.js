import { useCallback, useEffect, useState } from 'react'
import { api } from '../lib/api'

export function useSharedPlaylists() {
  const [items, setItems] = useState([])
  const [status, setStatus] = useState('loading') // loading | ready | error

  // Load once when the hook starts
  useEffect(() => {
    let cancelled = false
    api
      .get('/sharing/with-me')
      .then(({ data }) => {
        if (cancelled) return
        setItems(data)
        setStatus('ready')
      })
      .catch(() => {
        if (!cancelled) setStatus('error')
      })
    return () => {
      cancelled = true
    }
  }, [])

  // Reload on demand: the Refresh button and opening the tab
  const refresh = useCallback(async () => {
    try {
      const { data } = await api.get('/sharing/with-me')
      setItems(data)
      setStatus('ready')
    } catch {
      setStatus('error')
    }
  }, [])

  return { items, status, refresh }
}