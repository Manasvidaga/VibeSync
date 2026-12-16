import { useCallback, useEffect, useRef, useState } from 'react'
import { socket } from '../lib/socket'
import { alertsOn, notifyDesktop } from '../lib/chatAlerts'

// Estimate the one-way network delay from the fastest of a few pings.
// We deliberately never compare clocks between devices: a phone's clock can be off by minutes.
async function measureLatency() {
  let best = null
  for (let i = 0; i < 5; i++) {
    try {
      const t0 = performance.now()
      await socket.timeout(2000).emitWithAck('time:sync')
      const rtt = performance.now() - t0
      if (best === null || rtt < best) best = rtt
    } catch {
      break
    }
  }
  return best === null ? 0.1 : Math.min(best / 2000, 1.5) // seconds, one-way
}

// Remember when this device received a playback state, using only this device's own clock
const stamp = (state) => ({ ...state, receivedAt: Date.now() })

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
  const latencyRef = useRef(0.1)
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
              setPlayback(stamp(res.state))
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
      latencyRef.current = await measureLatency()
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
    const onState = (state) => setPlayback(stamp(state))
    const onNotice = (text) => {
      const id = crypto.randomUUID()
      setNotices((n) => [...n.slice(-3), { id, text }])
      setTimeout(() => setNotices((n) => n.filter((x) => x.id !== id)), 4000)
    }
    const onMessage = (msg) => {
      setMessages((list) =>
        list.some((m) => m.id === msg.id) ? list : [...list, { ...msg, fresh: true }].slice(-200)
      )
      setTimeout(
        () =>
          setMessages((list) => list.map((m) => (m.id === msg.id ? { ...m, fresh: false } : m))),
        800
      )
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
  // Tell the server whether this tab is being used (online) or not (active)
  useEffect(() => {
    if (!connected) return
    let timer

    const report = () => {
      if (!socket.connected) return
      const using = document.visibilityState === 'visible' && document.hasFocus()
      socket.emit('presence:set', using ? 'online' : 'active')
    }

    const onChange = () => {
      clearTimeout(timer)
      if (document.hidden) return report() // switched tabs: report immediately
      timer = setTimeout(report, 250) // focus can bounce, e.g. clicking the YouTube player
    }

    report()
    // Backup for focus changes the browser doesn't tell us about. The server ignores repeats.
    const interval = setInterval(report, 2000)
    window.addEventListener('focus', onChange)
    window.addEventListener('blur', onChange)
    document.addEventListener('visibilitychange', onChange)

    return () => {
      clearTimeout(timer)
      clearInterval(interval)
      window.removeEventListener('focus', onChange)
      window.removeEventListener('blur', onChange)
      document.removeEventListener('visibilitychange', onChange)
    }
  }, [connected, participants]) // participants changes when we join, so we report right after joining
  const getLatency = useCallback(() => latencyRef.current, [])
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
    getLatency,
    actions,
  }
}