import {
  useCallback,
  useEffect,
  useState,
} from 'react'

import { socket } from '../lib/socket'

export function useRecommendations(playId) {
  const [state, setState] = useState({
    status: 'idle',
    enabled: true,
    items: [],
    basis: null,
  })

  const load = useCallback(async () => {
    setState((s) => ({
      ...s,
      status: 'loading',
    }))

    try {
      let res = await socket
        .timeout(20000)
        .emitWithAck('rec:get', {})

      if (res?.error === 'not_in_room') {
        await new Promise((r) =>
          setTimeout(r, 1500)
        )

        res = await socket
          .timeout(20000)
          .emitWithAck('rec:get', {})
      }

      if (res?.error) {
        return setState((s) => ({
          ...s,
          status:
            res.error === 'slow_down'
              ? 'slow'
              : 'error',
        }))
      }

      setState({
        status: 'ready',
        enabled: res.enabled !== false,
        items: res.items ?? [],
        basis: res.basis ?? null,
      })
    } catch {
      setState((s) => ({
        ...s,
        status: 'error',
      }))
    }
  }, [])

  // Refresh whenever a new song starts
  useEffect(() => {
    if (playId === undefined) return

    const t = setTimeout(load, 700)

    return () => clearTimeout(t)
  }, [playId, load])

  // Live vote updates
  useEffect(() => {
    const onVotes = ({ key, votes }) =>
      setState((s) => ({
        ...s,
        items: s.items.map((i) =>
          i.key === key
            ? { ...i, votes }
            : i
        ),
      }))

    socket.on('rec:votes', onVotes)

    return () => {
      socket.off('rec:votes', onVotes)
    }
  }, [])

  // Vote
  const vote = useCallback(async (key) => {
    try {
      const res = await socket
        .timeout(5000)
        .emitWithAck('rec:vote', { key })

      if (res?.ok) {
        setState((s) => ({
          ...s,
          items: s.items.map((i) =>
            i.key === key
              ? {
                  ...i,
                  votes: res.votes,
                  voted: res.voted,
                }
              : i
          ),
        }))
      }

      return res
    } catch {
      return { error: 'timeout' }
    }
  }, [])

  // Add to queue
  const add = useCallback(async (key) => {
    try {
      return await socket
        .timeout(15000)
        .emitWithAck('rec:add', { key })
    } catch {
      return { error: 'timeout' }
    }
  }, [])

  return {
    ...state,
    refresh: load,
    vote,
    add,
  }
}