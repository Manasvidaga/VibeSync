import { useCallback, useEffect, useMemo, useState } from 'react'
import { api } from '../lib/api'
import { songKey } from '../lib/songs'

export function useFavorites() {
  const [favorites, setFavorites] = useState([])

  useEffect(() => {
    let cancelled = false
    api
      .get('/me/favorites')
      .then(({ data }) => {
        if (!cancelled) setFavorites(data)
      })
      .catch(() => {})
    return () => {
      cancelled = true
    }
  }, [])

  const keys = useMemo(() => new Set(favorites.map(songKey)), [favorites])

  const toggle = useCallback(
    async (song) => {
      const key = songKey(song)
      const exists = keys.has(key)

      // Update the screen right away, undo if the server says no
      setFavorites((list) =>
        exists ? list.filter((f) => songKey(f) !== key) : [song, ...list]
      )
      try {
        if (exists) {
          await api.delete(
            `/me/favorites/${encodeURIComponent(song.provider)}/${encodeURIComponent(song.id)}`
          )
        } else {
          await api.post('/me/favorites', { song })
        }
      } catch {
        setFavorites((list) =>
          exists ? [song, ...list] : list.filter((f) => songKey(f) !== key)
        )
      }
    },
    [keys]
  )

  return { favorites, keys, toggle }
}