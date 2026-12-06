import { randomUUID } from 'crypto'
import mongoose from 'mongoose'
import Room from '../models/Room.js'
import Message from '../models/Message.js'
import User from '../models/User.js'
import { verifyToken } from '../lib/auth.js'

const rooms = new Map() // code -> live room state (in memory)
const EMPTY_ROOM_GRACE_MS = 60_000
const MAX_QUEUE = 50
const MAX_HISTORY = 20
const REACTIONS = ['❤️', '🔥', '😂', '👏', '😍', '🎉']

function newState(room) {
  return {
    code: room.code,
    controlMode: room.controlMode || 'everyone', // 'everyone' | 'host'
    song: null,
    addedBy: null,
    playId: 0, // increases every time a song starts
    ended: false, // true when the queue ran out
    isPlaying: false,
    position: 0,
    updatedAt: Date.now(),
    queue: [], // upcoming: { qid, song, addedBy }
    history: [], // previously played: { song, addedBy }
    members: new Map(), // socket.id -> { userId, name, isHost }
    banned: new Set(), // userIds removed by the host
    granted: new Set(), // userIds the host allowed to control playback
    requests: new Set(), // userIds currently asking for control
    cleanupTimer: null,
  }
}

const currentPosition = (s) =>
  s.isPlaying ? s.position + (Date.now() - s.updatedAt) / 1000 : s.position

const publicState = (s) => ({
  song: s.song,
  addedBy: s.addedBy,
  playId: s.playId,
  isPlaying: s.isPlaying,
  position: currentPosition(s),
  serverTime: Date.now(),
  queue: s.queue,
  controlMode: s.controlMode,
})

const listParticipants = (s) => {
  const byUser = new Map()
  for (const m of s.members.values()) {
    const prev = byUser.get(m.userId)
    byUser.set(m.userId, {
      userId: m.userId,
      name: m.name,
      isHost: m.isHost || prev?.isHost || false,
      granted: s.granted.has(m.userId),
      requested: s.requests.has(m.userId),
    })
  }
  return [...byUser.values()]
}

const hasUser = (s, userId) => [...s.members.values()].some((m) => m.userId === userId)
const canPlayback = (s, who) =>
  who.isHost || s.controlMode === 'everyone' || s.granted.has(who.userId)

const str = (v, max = 300) => (typeof v === 'string' ? v.slice(0, max) : undefined)



// Only accept the fields we expect from clients
function cleanSong(song) {
  if (!song || !['youtube', 'jamendo'].includes(song.provider)) return null
  const clean = {
    id: str(String(song.id ?? ''), 100),
    provider: song.provider,
    title: str(song.title),
    artist: str(song.artist),
    album: str(song.album),
    artwork: str(song.artwork, 500),
    duration: Number.isFinite(song.duration) ? song.duration : undefined,
  }
  if (song.provider === 'youtube') clean.videoId = str(song.videoId, 20)
  if (song.provider === 'jamendo') clean.audio = str(song.audio, 500)
  const playable = clean.provider === 'youtube' ? clean.videoId : clean.audio
  return playable ? clean : null
}

// ---------- playback helpers ----------
function startSong(s, song, addedBy) {
  s.song = song
  s.addedBy = addedBy
  s.playId += 1
  s.position = 0
  s.isPlaying = true
  s.ended = false
  s.updatedAt = Date.now()
}

function pushHistory(s) {
  if (!s.song) return
  s.history.push({ song: s.song, addedBy: s.addedBy })
  if (s.history.length > MAX_HISTORY) s.history.shift()
}

// Go to the next queued song, or stop if the queue is empty
function advance(s) {
  const next = s.queue.shift()
  if (next) {
    pushHistory(s)
    startSong(s, next.song, next.addedBy)
  } else if (s.song) {
    s.isPlaying = false
    s.ended = true
    s.position = 0
    s.updatedAt = Date.now()
  }
}

// Restart the song if it's been playing a few seconds, otherwise go back one
function previous(s) {
  if (!s.song) return false
  if (currentPosition(s) > 3 || s.history.length === 0) {
    s.position = 0
    s.isPlaying = true
    s.ended = false
    s.updatedAt = Date.now()
    return
  }
  const prev = s.history.pop()
  s.queue.unshift({ qid: randomUUID(), song: s.song, addedBy: s.addedBy })
  startSong(s, prev.song, prev.addedBy)
}

// ---------- chat helpers ----------
const toClientMessage = (m) => ({
  id: String(m._id),
  userId: m.userId,
  name: m.name,
  text: m.text,
  createdAt: new Date(m.createdAt).getTime(),
})

// Allow at most `max` events per `windowMs` for this socket
function rateLimited(socket, key, max, windowMs) {
  const now = Date.now()
  const times = (socket.data[key] || []).filter((t) => now - t < windowMs)
  const limited = times.length >= max
  if (!limited) times.push(now)
  socket.data[key] = times
  return limited
}


export function registerRoomSockets(io) {
    // Every socket must present a valid login token before it can connect
  io.use(async (socket, next) => {
    try {
      const userId = verifyToken(socket.handshake.auth?.token)
      const user = userId && (await User.findById(userId).lean())
      if (!user) return next(new Error('unauthorized'))
      socket.data.user = { id: String(user._id), name: user.name }
      next()
    } catch (err) {
      console.error('Socket auth failed:', err.message)
      next(new Error('server_error')) // a database hiccup shouldn't log anyone out
    }
  })
  const sendParticipants = (code, state) =>
    io.to(code).emit('room:participants', { participants: listParticipants(state) })

  function leaveRoom(socket) {
    const code = socket.data.code
    if (!code) return
    socket.leave(code)
    socket.data.code = null

    const state = rooms.get(code)
    if (!state) return
    const user = state.members.get(socket.id)
    state.members.delete(socket.id)

    if (state.members.size === 0) {
      // Keep the state for a minute so a refresh doesn't wipe the room
      state.cleanupTimer = setTimeout(() => {
        if (rooms.get(code)?.members.size === 0) rooms.delete(code)
      }, EMPTY_ROOM_GRACE_MS)
      return
    }

    if (user && !hasUser(state, user.userId)) {
      state.requests.delete(user.userId)
      io.to(code).emit('room:notice', `${user.name} left`)
    }
    sendParticipants(code, state)
  }

  io.on('connection', (socket) => {
    // Lets clients estimate the difference between their clock and the server's
    socket.on('time:sync', (ack) => ack?.(Date.now()))

    // Look up this socket's room, state and member record
    const context = () => {
      const code = socket.data.code
      const state = code && rooms.get(code)
      const who = state && state.members.get(socket.id)
      return { code, state, who }
    }

       socket.on('room:join', async ({ code } = {}, ack) => {
      try {
        const roomCode = String(code || '').toUpperCase()
        if (!roomCode) return ack?.({ error: 'Missing room code' })
        const { id: uid, name: cleanName } = socket.data.user

        const room = await Room.findOne({ code: roomCode })
        if (!room) return ack?.({ error: 'Room not found' })

        leaveRoom(socket)

        let state = rooms.get(roomCode)
        if (!state) {
          state = newState(room)
          rooms.set(roomCode, state)
        }
        clearTimeout(state.cleanupTimer)

        const isHost = room.hostId === uid
        if (state.banned.has(uid) && !isHost) {
          return ack?.({ error: 'You were removed from this room by the host.' })
        }

        const alreadyHere = hasUser(state, uid)
        socket.data.code = roomCode
        socket.join(roomCode)
        state.members.set(socket.id, { userId: uid, name: cleanName, isHost })

        sendParticipants(roomCode, state)
        if (!alreadyHere) socket.to(roomCode).emit('room:notice', `${cleanName} joined`)

        const recent = await Message.find({ roomCode })
          .sort({ createdAt: -1 })
          .limit(50)
          .lean()
          .catch(() => [])

        ack?.({
          ok: true,
          state: publicState(state),
          participants: listParticipants(state),
          messages: recent.reverse().map(toClientMessage),
        })
      } catch (err) {
        console.error('Join failed:', err.message)
        ack?.({ error: 'Could not join room' })
      }
    })

    // Wraps a handler: check permission, update state, broadcast to the room.
    // perm: 'playback' = host, or everyone when the room allows it
    //       'host'     = host only
    //       'anyone'   = any member
    // Return false from the handler to skip the broadcast (nothing changed).
    const control =
      (update, perm = 'playback') =>
      (payload = {}) => {
        const { code, state, who } = context()
        if (!state || !who) return
        if (perm === 'host' && !who.isHost) return
        if (perm === 'playback' && !canPlayback(state, who)) return
        if (update(state, payload || {}, who) === false) return
        io.to(code).emit('playback:state', publicState(state))
      }

    // "Play now": replaces the current song immediately
    socket.on(
      'playback:setSong',
      control((s, { song }, who) => {
        const clean = cleanSong(song)
        if (!clean) return false
        pushHistory(s)
        startSong(s, clean, who.name)
      })
    )

    socket.on(
      'playback:play',
      control((s) => {
        if (s.isPlaying || !s.song) return false
        s.isPlaying = true
        s.ended = false
        s.updatedAt = Date.now()
      })
    )

    socket.on(
      'playback:pause',
      control((s, { position }) => {
        s.position = Number.isFinite(position) ? Math.max(0, position) : currentPosition(s)
        s.isPlaying = false
        s.updatedAt = Date.now()
      })
    )

    socket.on(
      'playback:seek',
      control((s, { position }) => {
        if (!Number.isFinite(position)) return false
        s.position = Math.max(0, position)
        s.updatedAt = Date.now()
      })
    )

    socket.on('playback:next', control((s) => (s.song ? advance(s) : false)))
    socket.on('playback:prev', control((s) => previous(s)))

    // Every client reports when its player finishes; only the first report counts
    socket.on(
      'playback:ended',
      control((s, { playId }) => {
        if (playId !== s.playId || !s.isPlaying) return false
        advance(s)
      }, 'anyone')
    )

    // ---------- queue ----------
    socket.on(
      'queue:add',
      control((s, { song }, who) => {
        const clean = cleanSong(song)
        if (!clean) return false
        // Nothing playing (or the last song finished): start it right away
        if (!s.song || s.ended) {
          pushHistory(s)
          startSong(s, clean, who.name)
          return
        }
        if (s.queue.length >= MAX_QUEUE) return false
        s.queue.push({ qid: randomUUID(), song: clean, addedBy: who.name })
      }, 'anyone')
    )

    socket.on(
      'queue:remove',
      control((s, { qid }) => {
        const before = s.queue.length
        s.queue = s.queue.filter((q) => q.qid !== qid)
        if (s.queue.length === before) return false
      })
    )

    socket.on(
      'queue:move',
      control((s, { qid, direction }) => {
        if (direction !== -1 && direction !== 1) return false
        const i = s.queue.findIndex((q) => q.qid === qid)
        const j = i + direction
        if (i === -1 || j < 0 || j >= s.queue.length) return false
        ;[s.queue[i], s.queue[j]] = [s.queue[j], s.queue[i]]
      })
    )

    // ---------- host controls ----------
    socket.on(
      'room:setControlMode',
      control((s, { mode }) => {
        if (!['everyone', 'host'].includes(mode) || s.controlMode === mode) return false
        s.controlMode = mode
        Room.updateOne({ code: s.code }, { controlMode: mode }).catch((err) =>
          console.error('Saving control mode failed:', err.message)
        )
      }, 'host')
    )

    socket.on('participant:kick', ({ userId: targetId } = {}) => {
      const { code, state, who } = context()
      if (!who?.isHost || typeof targetId !== 'string' || targetId === who.userId) return

      let removedName = null
      for (const [sid, m] of [...state.members]) {
        if (m.userId !== targetId || m.isHost) continue
        removedName = m.name
        state.members.delete(sid)
        const target = io.sockets.sockets.get(sid)
        if (target) {
          target.data.code = null
          target.emit('room:kicked')
          target.leave(code)
        }
      }
      if (!removedName) return

      state.banned.add(targetId)
      state.granted.delete(targetId)
      state.requests.delete(targetId)
      sendParticipants(code, state)
      io.to(code).emit('room:notice', `${removedName} was removed`)
    })

        // ---------- permission requests and grants ----------
    const notifyUser = (state, userId, text) => {
      for (const [sid, m] of state.members) {
        if (m.userId === userId) io.to(sid).emit('room:notice', text)
      }
    }

    socket.on('control:request', () => {
      const { code, state, who } = context()
      if (!who || canPlayback(state, who) || state.requests.has(who.userId)) return
      if (rateLimited(socket, 'requestTimes', 3, 30000)) return
      state.requests.add(who.userId)
      sendParticipants(code, state)
      for (const [sid, m] of state.members) {
        if (m.isHost) io.to(sid).emit('room:notice', `${who.name} is asking for playback control`)
      }
    })

    socket.on('control:grant', ({ userId: targetId } = {}) => {
      const { code, state, who } = context()
      if (!who?.isHost || typeof targetId !== 'string' || !hasUser(state, targetId)) return
      state.granted.add(targetId)
      state.requests.delete(targetId)
      sendParticipants(code, state)
      notifyUser(state, targetId, 'The host gave you playback control 🎛️')
    })

    socket.on('control:revoke', ({ userId: targetId } = {}) => {
      const { code, state, who } = context()
      if (!who?.isHost || typeof targetId !== 'string') return
      if (!state.granted.delete(targetId)) return
      state.requests.delete(targetId)
      sendParticipants(code, state)
      notifyUser(state, targetId, 'The host took back your playback control')
    })

    socket.on('control:deny', ({ userId: targetId } = {}) => {
      const { code, state, who } = context()
      if (!who?.isHost || typeof targetId !== 'string') return
      if (!state.requests.delete(targetId)) return
      sendParticipants(code, state)
      notifyUser(state, targetId, 'The host declined your request')
    })

    // ---------- chat ----------
    socket.on('chat:send', async (payload, ack) => {
      const reply = typeof ack === 'function' ? ack : () => {}
      const { text } = payload || {}
      const { code, who } = context()

      if (!who) {
        console.log('chat:send rejected, socket not in a room:', socket.id)
        return reply({ error: 'not_in_room' })
      }
      if (typeof text !== 'string' || !text.trim()) return reply({ error: 'empty' })

      const clean = text.trim().slice(0, 500)
      if (rateLimited(socket, 'chatTimes', 5, 5000)) return reply({ error: 'slow_down' })

      let msg = {
        id: randomUUID(),
        userId: who.userId,
        name: who.name,
        text: clean,
        createdAt: Date.now(),
      }
      try {
        const doc = await Message.create({
          roomCode: code,
          userId: who.userId,
          name: who.name,
          text: clean,
        })
        msg = toClientMessage(doc)
      } catch (err) {
        console.error('Saving message failed:', err.message) // still deliver it live
      }
      io.to(code).emit('chat:message', msg)
      reply({ ok: true })
    })

    socket.on('chat:delete', async ({ id } = {}) => {
      const { code, who } = context()
      if (!who?.isHost || typeof id !== 'string') return
      try {
        if (mongoose.isValidObjectId(id)) await Message.deleteOne({ _id: id, roomCode: code })
      } catch (err) {
        console.error('Deleting message failed:', err.message)
        return
      }
      io.to(code).emit('chat:deleted', { id })
    })

    // ---------- reactions ----------
    socket.on('reaction:send', (payload, ack) => {
      const reply = typeof ack === 'function' ? ack : () => {}
      const { emoji } = payload || {}
      const { code, who } = context()

      if (!who) {
        console.log('reaction:send rejected, socket not in a room:', socket.id)
        return reply({ error: 'not_in_room' })
      }
      if (!REACTIONS.includes(emoji)) return reply({ error: 'bad_emoji' })
      if (rateLimited(socket, 'reactTimes', 10, 3000)) return reply({ error: 'slow_down' })

      io.to(code).emit('reaction', { id: randomUUID(), emoji, name: who.name })
      reply({ ok: true })
    })

    socket.on('disconnect', () => leaveRoom(socket))
  })
}