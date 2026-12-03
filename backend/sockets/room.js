import Room from '../models/Room.js'

const rooms = new Map() // code -> live room state (in memory)
const EMPTY_ROOM_GRACE_MS = 60_000

function newState(hostId) {
  return {
    hostId,
    song: null,
    isPlaying: false,
    position: 0,
    updatedAt: Date.now(),
    members: new Map(), // socket.id -> { userId, name }
    cleanupTimer: null,
  }
}

const currentPosition = (s) =>
  s.isPlaying ? s.position + (Date.now() - s.updatedAt) / 1000 : s.position

const publicState = (s) => ({
  song: s.song,
  isPlaying: s.isPlaying,
  position: currentPosition(s),
  serverTime: Date.now(),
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

        ack?.({
          ok: true,
          state: publicState(state),
          participants: listParticipants(state),
          hostId: state.hostId,
        })
      } catch (err) {
        console.error('Join failed:', err.message)
        ack?.({ error: 'Could not join room' })
      }
    })

    // Wraps a playback handler: update state, then broadcast to the room
    const control =
      (update) =>
      (payload = {}) => {
        const code = socket.data.code
        const state = code && rooms.get(code)
        if (!state) return
        update(state, payload)
        io.to(code).emit('playback:state', publicState(state))
      }

    socket.on(
      'playback:setSong',
      control((s, { song }) => {
        const clean = cleanSong(song)
        if (!clean) return
        Object.assign(s, { song: clean, position: 0, isPlaying: true, updatedAt: Date.now() })
      })
    )

    socket.on(
      'playback:play',
      control((s) => {
        if (s.isPlaying || !s.song) return
        s.isPlaying = true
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
        if (!Number.isFinite(position)) return
        s.position = Math.max(0, position)
        s.updatedAt = Date.now()
      })
    )

    socket.on('disconnect', () => leaveRoom(socket))
  })
}