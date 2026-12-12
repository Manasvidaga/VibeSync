import { useCallback, useEffect, useRef, useState } from 'react'
import { socket } from '../lib/socket'

// `open` says whether the panel is expanded. We only fetch while it is open,
// so a collapsed panel doesn't spend lookups nobody will see.
export function useRecommendations(playId, open) {
  const [state, setState] = useState({ status: 'idle', enabled: true, items: [], basis: null })
  const loadedFor = useRef(null) // the playId we last fetched for

  const load = useCallback(async () => {
    setState((s) => ({ ...s, status: 'loading' }))
    try {
      let res = await socket.timeout(20000).emitWithAck('rec:get', {})
      if (res?.error === 'not_in_room') {
        await new Promise((r) => setTimeout(r, 1500))
        res = await socket.timeout(20000).emitWithAck('rec:get', {})
      }
      if (res?.error) {
        return setState((s) => ({ ...s, status: res.error === 'slow_down' ? 'slow' : 'error' }))
      }
      setState({
        status: 'ready',
        enabled: res.enabled !== false,
        items: res.items ?? [],
        basis: res.basis ?? null,
      })
    } catch {
      setState((s) => ({ ...s, status: 'error' }))
    }
  }, [])

  // Fetch when the panel is open and a new song has started (playId is undefined until we've joined)
  useEffect(() => {
    if (!open || playId === undefined || loadedFor.current === playId) return
    const t = setTimeout(() => {
      loadedFor.current = playId
      load()
    }, 700)
    return () => clearTimeout(t)
  }, [open, playId, load])

  // Live vote counts from other people in the room
  useEffect(() => {
    const onVotes = ({ key, votes }) =>
      setState((s) => ({
        ...s,
        items: s.items.map((i) => (i.key === key ? { ...i, votes } : i)),
      }))
    socket.on('rec:votes', onVotes)
    return () => socket.off('rec:votes', onVotes)
  }, [])

  const vote = useCallback(async (key) => {
    try {
      const res = await socket.timeout(5000).emitWithAck('rec:vote', { key })
      if (res?.ok) {
        setState((s) => ({
          ...s,
          items: s.items.map((i) =>
            i.key === key ? { ...i, votes: res.votes, voted: res.voted } : i
          ),
        }))
      }
      return res
    } catch {
      return { error: 'timeout' }
    }
  }, [])

  const add = useCallback(async (key) => {
    try {
      return await socket.timeout(15000).emitWithAck('rec:add', { key })
    } catch {
      return { error: 'timeout' }
    }
  }, [])

  return { ...state, refresh: load, vote, add }
}