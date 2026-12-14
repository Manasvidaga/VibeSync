import { useCallback, useEffect, useRef, useState } from 'react'
import { socket } from '../lib/socket'
import { alertsOn, notifyDesktop } from '../lib/chatAlerts'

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

export function useRoomSync({ code, userId }) {
  const [connected, setConnected] = useState(false)
  const [error, setError] = useState('')
  const [kicked, setKicked] = useState(false)
  const [closed, setClosed] = useState(false)
  const [sessionExpired, setSessionExpired] = useState(false)
  const [participants, setParticipants] = useState([])
  const [playback, setPlayback] = useState(null)
  const [notices, setNotices] = useState([])
  const [messages, setMessages] = useState([])
  const [reactions, setReactions] = useState([])
  const [unread, setUnread] = useState(0)
  const [popups, setPopups] = useState([])
  const [typing, setTyping] = useState({}) // userId -> name
  const offsetRef = useRef(0)
  const joinRef = useRef(null)

  useEffect(() => {
    let cancelled = false
    const typingTimers = new Map()

    const join = () =>
      new Promise((resolve) => {
        socket.emit('room:join', { code }, (res) => {
          if (!cancelled) {
            if (res?.error) {
              setError(res.error)
            } else {
              setError('')
              setPlayback(res.state)
              setParticipants(res.participants)
              setMessages(res.messages ?? [])
            }
          }
          resolve(res)
        })
      })
    joinRef.current = join

    const stopTyping = (uid) => {
      clearTimeout(typingTimers.get(uid))
      typingTimers.delete(uid)
      setTyping((t) => {
        if (!(uid in t)) return t
        const next = { ...t }
        delete next[uid]
        return next
      })
    }

    // Runs on first connect AND on every automatic reconnect
    const onConnect = async () => {
      setConnected(true)
      offsetRef.current = await measureClockOffset()
      if (cancelled) return
      await join()
    }
    const onDisconnect = () => setConnected(false)
    const onConnectError = (err) => {
      if (err.message === 'unauthorized') {
        setSessionExpired(true)
        socket.disconnect()
      }
    }
    const onParticipants = (data) => setParticipants(data.participants)
    const onState = (state) => setPlayback(state)
    const onNotice = (text) => {
      const id = crypto.randomUUID()
      setNotices((n) => [...n.slice(-3), { id, text }])
      setTimeout(() => setNotices((n) => n.filter((x) => x.id !== id)), 4000)
    }
    const onMessage = (msg) => {
      setMessages((list) => (list.some((m) => m.id === msg.id) ? list : [...list, msg].slice(-200)))
      stopTyping(msg.userId)
      if (msg.userId === userId) return

      setUnread((n) => n + 1)
      if (alertsOn()) {
        const id = msg.id
        setPopups((list) => [
          ...list.filter((p) => p.id !== id).slice(-2),
          { id, name: msg.name, text: msg.text },
        ])
        setTimeout(() => setPopups((list) => list.filter((p) => p.id !== id)), 6000)
        notifyDesktop(msg)
      }
    }
    const onDeleted = ({ id }) => setMessages((list) => list.filter((m) => m.id !== id))
    const onMsgReactions = ({ id, reactions: r }) =>
      setMessages((list) => list.map((m) => (m.id === id ? { ...m, reactions: r } : m)))
    const onCleared = () => {
      setMessages([])
      setUnread(0)
      setPopups([])
    }
    const onTyping = ({ userId: uid, name }) => {
      if (!uid || uid === userId) return
      setTyping((t) => ({ ...t, [uid]: name }))
      clearTimeout(typingTimers.get(uid))
      typingTimers.set(
        uid,
        setTimeout(() => stopTyping(uid), 3500)
      )
    }
    const onReaction = (r) => {
      const item = { ...r, left: 10 + Math.random() * 80 }
      setReactions((list) => [...list.slice(-30), item])
      setTimeout(() => setReactions((list) => list.filter((x) => x.id !== r.id)), 3000)
    }
    const onKicked = () => {
      setKicked(true)
      socket.disconnect() // a manual disconnect does not auto-reconnect
    }
    const onClosed = () => {
      setClosed(true)
      socket.disconnect()
    }

    socket.on('connect', onConnect)
    socket.on('disconnect', onDisconnect)
    socket.on('connect_error', onConnectError)
    socket.on('room:participants', onParticipants)
    socket.on('playback:state', onState)
    socket.on('room:notice', onNotice)
    socket.on('chat:message', onMessage)
    socket.on('chat:deleted', onDeleted)
    socket.on('chat:reactions', onMsgReactions)
    socket.on('chat:cleared', onCleared)
    socket.on('chat:typing', onTyping)
    socket.on('reaction', onReaction)
    socket.on('room:kicked', onKicked)
    socket.on('room:closed', onClosed)
    socket.connect()

    return () => {
      cancelled = true
      joinRef.current = null
      typingTimers.forEach((t) => clearTimeout(t))
      socket.off('connect', onConnect)
      socket.off('disconnect', onDisconnect)
      socket.off('connect_error', onConnectError)
      socket.off('room:participants', onParticipants)
      socket.off('playback:state', onState)
      socket.off('room:notice', onNotice)
      socket.off('chat:message', onMessage)
      socket.off('chat:deleted', onDeleted)
      socket.off('chat:reactions', onMsgReactions)
      socket.off('chat:cleared', onCleared)
      socket.off('chat:typing', onTyping)
      socket.off('reaction', onReaction)
      socket.off('room:kicked', onKicked)
      socket.off('room:closed', onClosed)
      socket.disconnect()
    }
  }, [code, userId])

  const getOffset = useCallback(() => offsetRef.current, [])
  const clearUnread = useCallback(() => {
    setUnread(0)
    setPopups([])
  }, [])

  // Send with an acknowledgement; rejoin and retry once if the server lost us
  const send = useCallback(async (event, payload) => {
    try {
      let res = await socket.timeout(4000).emitWithAck(event, payload)
      if (res?.error === 'not_in_room' && joinRef.current) {
        await joinRef.current()
        res = await socket.timeout(4000).emitWithAck(event, payload)
      }
      return res
    } catch {
      return { error: 'timeout' }
    }
  }, [])

  const isHost = participants.some((p) => p.userId === userId && p.isHost)

  const actions = {
    playNow: (song) => socket.emit('playback:setSong', { song }),
    addToQueue: (song) => socket.emit('queue:add', { song }),
    addManyToQueue: (songs) => socket.emit('queue:addMany', { songs }),
    removeFromQueue: (qid) => socket.emit('queue:remove', { qid }),
    moveInQueue: (qid, direction) => socket.emit('queue:move', { qid, direction }),
    play: () => socket.emit('playback:play', {}),
    pause: (position) => socket.emit('playback:pause', { position }),
    seek: (position) => socket.emit('playback:seek', { position }),
    next: () => socket.emit('playback:next', {}),
    prev: () => socket.emit('playback:prev', {}),
    setRepeat: (mode) => socket.emit('playback:repeat', { mode }),
    setAutoplay: (on) => socket.emit('playback:autoplay', { on }),
    ended: (playId) => socket.emit('playback:ended', { playId }),
    sendMessage: (payload) =>
      send('chat:send', typeof payload === 'string' ? { text: payload } : payload),
    reactToMessage: (id, emoji) => send('chat:react', { id, emoji }),
    typing: () => socket.emit('chat:typing', {}),
    sendReaction: (emoji) => send('reaction:send', { emoji }),
    deleteMessage: (id) => socket.emit('chat:delete', { id }),
    clearChat: () => socket.emit('chat:clear', {}),
    kick: (targetUserId) => socket.emit('participant:kick', { userId: targetUserId }),
    setControlMode: (mode) => socket.emit('room:setControlMode', { mode }),
    renameRoom: (name) => socket.emit('room:rename', { name }),
    requestControl: () => socket.emit('control:request'),
    grantControl: (targetUserId) => socket.emit('control:grant', { userId: targetUserId }),
    revokeControl: (targetUserId) => socket.emit('control:revoke', { userId: targetUserId }),
    denyControl: (targetUserId) => socket.emit('control:deny', { userId: targetUserId }),
  }

  return {
    connected,
    error,
    kicked,
    closed,
    sessionExpired,
    isHost,
    participants,
    playback,
    notices,
    messages,
    reactions,
    unread,
    popups,
    typingNames: Object.values(typing),
    clearUnread,
    getOffset,
    actions,
  }
}