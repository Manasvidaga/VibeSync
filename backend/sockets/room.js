import { randomUUID } from 'crypto'
import Room from '../models/Room.js'
import Message from '../models/Message.js'

const rooms = new Map() // code -> live room state (in memory)
const EMPTY_ROOM_GRACE_MS = 60_000
const MAX_QUEUE = 50
const MAX_HISTORY = 20

function newState(hostId) {
  return {
    hostId,
    song: null,
    addedBy: null,
    playId: 0, // increases every time a song starts
    ended: false, // true when the queue ran out
    isPlaying: false,
    position: 0,
    updatedAt: Date.now(),
    queue: [], // upcoming: { qid, song, addedBy }
    history: [], // previously played: { song, addedBy }
    members: new Map(), // socket.id -> { userId, name }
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
})

const listParticipants = (s) => {
  const byUser = new Map()
  for (const m of s.members.values()) byUser.set(m.userId, m)
  return [...byUser.values()]
}

const hasUser = (s, userId) => [...s.members.values()].some((m) => m.userId === userId)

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
const REACTIONS = ['❤️', '🔥', '😂', '👏', '😍', '🎉']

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
  const sendParticipants = (code, state) =>
    io.to(code).emit('room:participants', {
      participants: listParticipants(state),
      hostId: state.hostId,
    })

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

    sendParticipants(code, state)
    if (user && !hasUser(state, user.userId)) {
      io.to(code).emit('room:notice', `${user.name} left`)
    }
  }

  io.on('connection', (socket) => {
    // Lets clients estimate the difference between their clock and the server's
    socket.on('time:sync', (ack) => ack?.(Date.now()))

    socket.on('room:join', async ({ code, userId, name } = {}, ack) => {
      try {
        const roomCode = String(code || '').toUpperCase()
        const cleanName = String(name || '').trim().slice(0, 24)
        if (!roomCode || !userId || !cleanName) {
          return ack?.({ error: 'Missing room code or name' })
        }

        const room = await Room.findOne({ code: roomCode })
        if (!room) return ack?.({ error: 'Room not found' })

        leaveRoom(socket)

        let state = rooms.get(roomCode)
        if (!state) {
          state = newState(room.hostId)
          rooms.set(roomCode, state)
        }
        clearTimeout(state.cleanupTimer)

        const alreadyHere = hasUser(state, String(userId))
        socket.data.code = roomCode
        socket.join(roomCode)
        state.members.set(socket.id, { userId: String(userId), name: cleanName })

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
          hostId: state.hostId,
          messages: recent.reverse().map(toClientMessage),
        })
      } catch (err) {
        console.error('Join failed:', err.message)
        ack?.({ error: 'Could not join room' })
      }
    })

    // Wraps a handler: update state, then broadcast to the room.
    // Return false from the handler to skip the broadcast (nothing changed).
    const control =
      (update) =>
      (payload = {}) => {
        const code = socket.data.code
        const state = code && rooms.get(code)
        const who = state && state.members.get(socket.id)
        if (!state || !who) return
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
      })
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
      })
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

        // ---------- chat ----------
    socket.on('chat:send', async ({ text } = {}) => {
      const code = socket.data.code
      const state = code && rooms.get(code)
      const who = state && state.members.get(socket.id)
      if (!who || typeof text !== 'string') return

      const clean = text.trim().slice(0, 500)
      if (!clean || rateLimited(socket, 'chatTimes', 5, 5000)) return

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
    })

    // ---------- reactions ----------
    socket.on('reaction:send', ({ emoji } = {}) => {
      const code = socket.data.code
      const state = code && rooms.get(code)
      const who = state && state.members.get(socket.id)
      if (!who || !REACTIONS.includes(emoji)) return
      if (rateLimited(socket, 'reactTimes', 10, 3000)) return
      io.to(code).emit('reaction', { id: randomUUID(), emoji, name: who.name })
    })

    socket.on('disconnect', () => leaveRoom(socket))
  })
}