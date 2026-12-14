import { useCallback, useEffect, useMemo, useState } from 'react'
import { api } from '../lib/api'

const errorOf = (err, fallback) => err.response?.data?.error || fallback

export function usePlaylists() {
  const [playlists, setPlaylists] = useState([])
  const [version, setVersion] = useState(0) // bumps after every change so open views reload

  useEffect(() => {
    let cancelled = false
    api
      .get('/me/playlists')
      .then(({ data }) => {
        if (!cancelled) setPlaylists(data)
      })
      .catch(() => {})
    return () => {
      cancelled = true
    }
  }, [])

  const refresh = useCallback(async () => {
    try {
      const { data } = await api.get('/me/playlists')
      setPlaylists(data)
    } catch {
      // keep showing the old list
    }
    setVersion((v) => v + 1)
  }, [])

  const create = useCallback(
    async (name, songs = []) => {
      try {
        const { data } = await api.post('/me/playlists', { name, songs })
        await refresh()
        return { ok: true, playlist: data }
      } catch (err) {
        return { error: errorOf(err, 'Could not create the playlist') }
      }
    },
    [refresh]
  )

  const addSong = useCallback(
    async (id, song) => {
      try {
        const { data } = await api.post(`/me/playlists/${id}/songs`, { song })
        await refresh()
        return { ok: true, already: Boolean(data.already) }
      } catch (err) {
        return { error: errorOf(err, 'Could not add the song') }
      }
    },
    [refresh]
  )

  const removeSong = useCallback(
    async (id, song) => {
      try {
        await api.delete(
          `/me/playlists/${id}/songs/${encodeURIComponent(song.provider)}/${encodeURIComponent(song.id)}`
        )
        await refresh()
        return { ok: true }
      } catch (err) {
        return { error: errorOf(err, 'Could not remove the song') }
      }
    },
    [refresh]
  )

  const rename = useCallback(
    async (id, name) => {
      try {
        await api.patch(`/me/playlists/${id}`, { name })
        await refresh()
        return { ok: true }
      } catch (err) {
        return { error: errorOf(err, 'Could not rename the playlist') }
      }
    },
    [refresh]
  )

  const remove = useCallback(
    async (id) => {
      try {
        await api.delete(`/me/playlists/${id}`)
        await refresh()
        return { ok: true }
      } catch (err) {
        return { error: errorOf(err, 'Could not delete the playlist') }
      }
    },
    [refresh]
  )

  // The small set of tools the "add to playlist" menus need
  const tools = useMemo(
    () => ({
      playlists,
      addSong,
      createWith: (name, song) => create(name, [song]),
    }),
    [playlists, addSong, create]
  )

  return { playlists, version, refresh, create, addSong, removeSong, rename, remove, tools }
}