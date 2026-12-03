import { useCallback, useEffect, useRef, useState } from 'react'
import { socket } from '../lib/socket'

// Estimate (server clock - client clock) using the fastest of a few pings
async function measureClockOffset() {
  let best = null
  for (let i = 0; i < 5; i++) {
    try {
      const t0 = Date.now()
      const serverNow = await socket.timeout(2000).emitWithAck('time:sync')
      const t1 = Date.now()
      const rtt = t1 - t0
      if (!best || rtt < best.rtt) best = { rtt, offset: serverNow + rtt / 2 - t1 }
    } catch {
      break
    }
  }
  return best ? best.offset : 0
}

export function useRoomSync({ code, userId, name }) {
  const [connected, setConnected] = useState(false)
  const [error, setError] = useState('')
  const [participants, setParticipants] = useState([])
  const [hostId, setHostId] = useState(null)
  const [playback, setPlayback] = useState(null)
  const [notices, setNotices] = useState([])
  const offsetRef = useRef(0)

  useEffect(() => {
    let cancelled = false

    // Runs on first connect AND on every automatic reconnect
    const onConnect = async () => {
      setConnected(true)
      offsetRef.current = await measureClockOffset()
      if (cancelled) return
      socket.emit('room:join', { code, userId, name }, (res) => {
        if (cancelled) return
        if (res?.error) return setError(res.error)
        setError('')
        setPlayback(res.state)
        setParticipants(res.participants)
        setHostId(res.hostId)
      })
    }
    const onDisconnect = () => setConnected(false)
    const onParticipants = (data) => {
      setParticipants(data.participants)
      setHostId(data.hostId)
    }
    const onState = (state) => setPlayback(state)
    const onNotice = (text) => {
      const id = crypto.randomUUID()
      setNotices((n) => [...n.slice(-3), { id, text }])
      setTimeout(() => setNotices((n) => n.filter((x) => x.id !== id)), 4000)
    }

    socket.on('connect', onConnect)
    socket.on('disconnect', onDisconnect)
    socket.on('room:participants', onParticipants)
    socket.on('playback:state', onState)
    socket.on('room:notice', onNotice)
    socket.connect()

    return () => {
      cancelled = true
      socket.off('connect', onConnect)
      socket.off('disconnect', onDisconnect)
      socket.off('room:participants', onParticipants)
      socket.off('playback:state', onState)
      socket.off('room:notice', onNotice)
      socket.disconnect()
    }
  }, [code, userId, name])

  const getOffset = useCallback(() => offsetRef.current, [])

    const actions = {
    playNow: (song) => socket.emit('playback:setSong', { song }),
    addToQueue: (song) => socket.emit('queue:add', { song }),
    removeFromQueue: (qid) => socket.emit('queue:remove', { qid }),
    moveInQueue: (qid, direction) => socket.emit('queue:move', { qid, direction }),
    play: () => socket.emit('playback:play', {}),
    pause: (position) => socket.emit('playback:pause', { position }),
    seek: (position) => socket.emit('playback:seek', { position }),
    next: () => socket.emit('playback:next', {}),
    prev: () => socket.emit('playback:prev', {}),
    ended: (playId) => socket.emit('playback:ended', { playId }),
  }

  return { connected, error, participants, hostId, playback, notices, getOffset, actions }
}