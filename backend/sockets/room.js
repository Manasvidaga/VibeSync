
import { randomUUID } from 'crypto'
import mongoose from 'mongoose'
import Room from '../models/Room.js'
import Message from '../models/Message.js'
import User from '../models/User.js'
import ListeningHistory from '../models/ListeningHistory.js'
import RoomVisit from '../models/RoomVisit.js'
import { learnListen, learnQueue } from '../lib/music/learn.js'
import { cleanSong, songKey } from '../lib/songs.js'
import { verifyToken } from '../lib/auth.js'
import { autoplayNext, registerRecSockets } from './recommendations.js'
import { setRoomCloser } from '../lib/roomRegistry.js'

import {
  recordRoomAdd,
  recordRoomPlay,
} from '../lib/music/signals.js'

const rooms = new Map() // code -> live room state (in memory)
const EMPTY_ROOM_GRACE_MS = 60_000
const OFFLINE_GRACE_MS = 5_000 // long enough for most refreshes
const MAX_QUEUE = 50
const MAX_HISTORY = 20
const REACTIONS = ['❤️', '🔥', '😂', '👏', '😍', '🎉']
// Reactions on a chat message: any single emoji is allowed, and nothing else
const EMOJI_RE = /^[\p{Extended_Pictographic}\u200D\uFE0F\u{1F3FB}-\u{1F3FF}]{1,16}$/u
const isEmoji = (v) => typeof v === 'string' && EMOJI_RE.test(v)
const MAX_MSG_REACTIONS = 300

function newState(room) {
  return {
    code: room.code,
    controlMode: room.controlMode || 'everyone',
    name: room.name || '',
    song: null,
    addedBy: null,
    playId: 0,
    ended: false,
    repeat: 'off', // 'off' | 'one' | 'all'
    autoplay: true, // when the queue runs out, play a recommended song
    autoplaying: false, // true while a pick is being made
    listenMs: 0, // how long the current song has really been playing
    listenSince: null,
    finishedPlayId: -1, // the last song we've already told the learning code about
    autoTurn: 0, // whose taste autoplay uses next
    isPlaying: false,
    position: 0,
    updatedAt: Date.now(),
    queue: [],
    history: [],
    members: new Map(),
    offline: new Map(),
    banned: new Set(),
    granted: new Set(),
    requests: new Set(),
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
  name: s.name,
  repeat: s.repeat,
  autoplay: s.autoplay,
})

const listParticipants = (s) => {
  const byUser = new Map()
  for (const m of s.members.values()) {
    const prev = byUser.get(m.userId)
    // With several tabs open, one focused tab is enough to be online
    const online = m.presence === 'online' || prev?.presence === 'online'
    byUser.set(m.userId, {
      userId: m.userId,
      name: m.name,
      isHost: m.isHost || prev?.isHost || false,
      granted: s.granted.has(m.userId),
      requested: s.requests.has(m.userId),
      presence: online ? 'online' : 'active',
    })
  }
  for (const [userId, u] of s.offline) {
    if (byUser.has(userId)) continue
    byUser.set(userId, {
      userId,
      name: u.name,
      isHost: u.isHost,
      granted: s.granted.has(userId),
      requested: false,
      presence: Date.now() - u.at < OFFLINE_GRACE_MS ? u.presence || 'online' : 'offline',
    })
  }
  return [...byUser.values()]
}

const hasUser = (s, userId) =>
  [...s.members.values()].some((m) => m.userId === userId)

const canPlayback = (s, who) =>
  who.isHost || s.controlMode === 'everyone' || s.granted.has(who.userId)


// ---------- playback helpers ----------
function startSong(s, song, addedBy) {
  s.song = song
  s.addedBy = addedBy
  s.playId += 1
  s.position = 0
  s.isPlaying = true
  s.ended = false
  s.updatedAt = Date.now()
  s.listenMs = 0
  s.listenSince = Date.now()
}

function pushHistory(s) {
  if (!s.song) return
  s.history.push({ song: s.song, addedBy: s.addedBy })
  if (s.history.length > MAX_HISTORY) s.history.shift()
}

// ---------- listening time, so we can learn what people like ----------
function pauseListening(s) {
  if (s.listenSince) {
    s.listenMs += Date.now() - s.listenSince
    s.listenSince = null
  }
}

function resumeListening(s) {
  if (!s.listenSince) s.listenSince = Date.now()
}

// The current song is ending (finished, skipped or replaced): tell the learning code who listened and for how long
function finishSong(s, reason, actorId = null) {
  if (!s.song || s.finishedPlayId === s.playId) return
  s.finishedPlayId = s.playId
  pauseListening(s)
  const users = [...new Set([...s.members.values()].map((m) => m.userId))]
  if (users.length === 0) return
  learnListen({ users, song: s.song, seconds: s.listenMs / 1000, reason, actorId })
}

// Move on after a song ends (auto = true) or is skipped (auto = false)
function advance(s, auto = false, actorId = null) {
  finishSong(s, auto ? 'ended' : 'skipped', actorId)

  // Repeat one: replay the same song when it ends (skipping still moves on)
  if (auto && s.repeat === 'one' && s.song) {
    startSong(s, s.song, s.addedBy)
    return
  }
  // Repeat all: the finished song goes to the back of the queue
  if (s.repeat === 'all' && s.song && s.queue.length < MAX_QUEUE) {
    s.queue.push({ qid: randomUUID(), song: s.song, addedBy: s.addedBy })
  }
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

function previous(s) {
  if (!s.song) return false
  if (currentPosition(s) > 3 || s.history.length === 0) {
    s.position = 0
    s.isPlaying = true
    s.ended = false
    s.updatedAt = Date.now()
    s.finishedPlayId = -1 // restarting a song is a new listen of it
    s.listenMs = 0
    s.listenSince = Date.now()
    return
  }
  const prev = s.history.pop()
  s.queue.unshift({ qid: randomUUID(), song: s.song, addedBy: s.addedBy })
  startSong(s, prev.song, prev.addedBy)
}


// ---------- chat helpers ----------
// Turns the stored [{ emoji, userId }] list into [{ emoji, users: [userId] }]
function groupReactions(list = []) {
  const byEmoji = new Map()
  for (const r of list) {
    if (!byEmoji.has(r.emoji)) byEmoji.set(r.emoji, [])
    byEmoji.get(r.emoji).push(r.userId)
  }
  return [...byEmoji].map(([emoji, users]) => ({ emoji, users }))
}

const toClientMessage = (m) => ({
  id: String(m._id),
  userId: m.userId,
  name: m.name,
  text: m.text || '',
  replyTo: m.replyTo?.messageId
    ? { id: m.replyTo.messageId, name: m.replyTo.name, text: m.replyTo.text }
    : undefined,
  reactions: groupReactions(m.reactions),
  editedAt: m.editedAt ? new Date(m.editedAt).getTime() : undefined,
  createdAt: new Date(m.createdAt).getTime(),
})
function rateLimited(socket, key, max, windowMs) {
  const now = Date.now()
  const times = (socket.data[key] || []).filter((t) => now - t < windowMs)
  const limited = times.length >= max
  if (!limited) times.push(now)
  socket.data[key] = times
  return limited
}


// Save the song that just started to every listener's history
function recordPlays(state) {
  if (!state.song) return
  recordRoomPlay(state.code, state.song)
  const users = new Set([...state.members.values()].map((m) => m.userId))
  if (users.size === 0) return

  const key = songKey(state.song)

  const docs = [...users].map((userId) => ({
    userId,
    roomCode: state.code,
    key,
    song: state.song,
  }))

  ListeningHistory.insertMany(docs, { ordered: false }).catch((err) =>
    console.error('Saving history failed:', err.message)
  )
}

// Add a song to the queue,
// or start it immediately if nothing is playing.
function enqueue(s, song, who) {
  if (!s.song || s.ended) {
    pushHistory(s)
    startSong(s, song, who.name)
    return true
  }

  if (s.queue.length >= MAX_QUEUE) {
    return false
  }

  s.queue.push({
    qid: randomUUID(),
    song,
    addedBy: who.name,
  })

  return true
}

export function registerRoomSockets(io) {

    // Lets the REST API close a room that is live right now: tell everyone, then drop its state
  setRoomCloser((code) => {
    const state = rooms.get(code)
    if (state) clearTimeout(state.cleanupTimer)
    rooms.delete(code)

    const ids = [...(io.sockets.adapter.rooms.get(code) ?? [])]
    io.to(code).emit('room:closed')
    for (const id of ids) {
      const s = io.sockets.sockets.get(id)
      if (s) {
        s.data.code = null
        s.leave(code)
      }
    }
  })
  // Every socket must present a valid login token before it can connect
  io.use(async (socket, next) => {
    try {
      const userId = verifyToken(socket.handshake.auth?.token)
      const user = userId && (await User.findById(userId).lean())

      if (!user) return next(new Error('unauthorized'))

      socket.data.user = {
        id: String(user._id),
        name: user.name,
      }

      next()
    } catch (err) {
      console.error('Socket auth failed:', err.message)
      next(new Error('server_error'))
    }
  })

  const sendParticipants = (code, state) =>
    io.to(code).emit('room:participants', {
      participants: listParticipants(state),
    })

      // Who has the chat open right now. A person can have several tabs; any open tab counts.
  const chatOnlineIds = (state) => {
    const ids = new Set()
    for (const [sid, m] of state.members) {
      if (io.sockets.sockets.get(sid)?.data.chatOpen) ids.add(m.userId)
    }
    return [...ids]
  }
  const sendChatPresence = (code, state) =>
    io.to(code).emit('chat:presence', { online: chatOnlineIds(state) })

  function leaveRoom(socket) {
    const code = socket.data.code
    if (!code) return

    socket.leave(code)
    socket.data.code = null

    const state = rooms.get(code)
    if (!state) return

    const user = state.members.get(socket.id)
    state.members.delete(socket.id)
    if (user && !hasUser(state, user.userId)) {
      state.offline.set(user.userId, {
        name: user.name,
        isHost: user.isHost,
        presence: user.presence,
        at: Date.now(),
      })
      // Check again after the grace period. If they haven't come back, they'll show gray.
      setTimeout(() => {
        if (rooms.get(code) === state) sendParticipants(code, state)
      }, OFFLINE_GRACE_MS + 100)
    }

    if (state.members.size === 0) {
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
    sendChatPresence(code, state)
  }
    // Called when a song ends or is skipped; starts a recommended song if the queue is empty
  const maybeAutoplay = (s) => {
    if (s.ended) autoplayNext({ io, code: s.code, state: s, enqueue, recordPlays, publicState })
  }

  io.on('connection', (socket) => {
    socket.on('time:sync', (ack) => ack?.(Date.now()))

    const context = () => {
      const code = socket.data.code
      const state = code && rooms.get(code)
      const who = state && state.members.get(socket.id)
      return { code, state, who }
    }
    registerRecSockets({
  io,
  socket,
  context,
  rateLimited,
  publicState,
  enqueue,
  recordPlays,
})

    socket.on('room:join', async ({ code } = {}, ack) => {
      try {
        const roomCode = String(code || '').toUpperCase()
        if (!roomCode) return ack?.({ error: 'Missing room code' })

        const { id: uid, name: cleanName } = socket.data.user

        const room = await Room.findOne({ code: roomCode })
        if (!room) return ack?.({ error: 'Room not found' })

        leaveRoom(socket)
        socket.data.chatOpen = false

        let state = rooms.get(roomCode)
        if (!state) {
          state = newState(room)
          rooms.set(roomCode, state)
        }

        clearTimeout(state.cleanupTimer)

        const isHost = room.hostId === uid

        if (state.banned.has(uid) && !isHost) {
          return ack?.({
            error: 'You were removed from this room by the host.',
          })
        }

        const alreadyHere = hasUser(state, uid)

        socket.data.code = roomCode
        socket.join(roomCode)

        state.offline.delete(uid)
        state.members.set(socket.id, {
          userId: uid,
          name: cleanName,
          isHost,
          presence: 'online',
        })

        // Save the user's latest visit to this room
        RoomVisit.updateOne(
          { userId: uid, roomCode },
          { $set: { lastVisitedAt: new Date() } },
          { upsert: true }
        ).catch((err) =>
          console.error('Saving room visit failed:', err.message)
        )

        sendParticipants(roomCode, state)

        if (!alreadyHere) {
          socket.to(roomCode).emit('room:notice', `${cleanName} joined`)
        }

        const recent = await Message.find({ roomCode })
          .sort({ createdAt: -1 })
          .limit(50)
          .lean()
          .catch(() => [])

        ack?.({
          ok: true,
          state: publicState(state),
          participants: listParticipants(state),
          chatOnline: chatOnlineIds(state),
          messages: recent.reverse().map(toClientMessage),
        })
      } catch (err) {
        console.error('Join failed:', err.message)
        ack?.({ error: 'Could not join room' })
      }
    })

    // Wraps a handler: check permission, update state, broadcast to the room.
    const control =
      (update, perm = 'playback') =>
      (payload = {}) => {
        const { code, state, who } = context()

        if (!state || !who) return
        if (perm === 'host' && !who.isHost) return
        if (perm === 'playback' && !canPlayback(state, who)) return

        const before = state.playId

        if (update(state, payload || {}, who) === false) return

        io.to(code).emit('playback:state', publicState(state))

        if (state.playId !== before) recordPlays(state)
      }

    // "Play now": replaces the current song immediately
    socket.on(
      'playback:setSong',
      control((s, { song }, who) => {
        const clean = cleanSong(song)
        if (!clean) return false
        finishSong(s, 'skipped', who.userId)
        pushHistory(s)
        startSong(s, clean, who.name)
      })
    )

    socket.on(
      'playback:play',
      control((s) => {
        if (s.isPlaying || !s.song) return false
        if (s.ended) {
          s.finishedPlayId = -1 // playing a finished song again is a new listen
          s.listenMs = 0
        }
        s.isPlaying = true
        resumeListening(s)
        s.ended = false
        s.updatedAt = Date.now()
      })
    )

    socket.on(
      'playback:pause',
      control((s, { position }) => {
        pauseListening(s)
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

    socket.on(
      'playback:next',
      control((s, _payload, who) => {
        if (!s.song) return false
        advance(s, false, who.userId)
        maybeAutoplay(s)
      })
    )
    socket.on('playback:prev', control((s) => previous(s)))

        // Every client reports when its player finishes; only the first report counts
    socket.on(
      'playback:ended',
      control((s, { playId }) => {
        if (playId !== s.playId || !s.isPlaying) return false
        advance(s, true)
        maybeAutoplay(s)
      }, 'anyone')
    )

    socket.on(
      'playback:autoplay',
      control((s, { on }) => {
        if (typeof on !== 'boolean' || s.autoplay === on) return false
        s.autoplay = on
      })
    )

    socket.on(
      'playback:repeat',
      control((s, { mode }) => {
        if (!['off', 'one', 'all'].includes(mode) || s.repeat === mode) return false
        s.repeat = mode
      })
    )

    // ---------- queue ----------
    socket.on(
      'queue:add',
      control((s, { song }, who) => {
        const clean = cleanSong(song)
        if (!clean) return false

        if (!s.song || s.ended) {
          pushHistory(s)
          startSong(s, clean, who.name)
          return
        }

        if (s.queue.length >= MAX_QUEUE) return false

        s.queue.push({
          qid: randomUUID(),
          song: clean,
          addedBy: who.name,
        })
        recordRoomAdd(s.code, clean)
        learnQueue(who.userId, clean)
      }, 'anyone')
    )
        socket.on(
      'queue:addMany',
      control((s, { songs }, who) => {
        if (!Array.isArray(songs)) return false
        let changed = false
        for (const raw of songs.slice(0, MAX_QUEUE)) {
          const clean = cleanSong(raw)
          if (!clean) continue
          // Nothing playing (or the last song finished): the first one starts right away
          if (!s.song || s.ended) {
            pushHistory(s)
            startSong(s, clean, who.name)
            changed = true
            continue
          }
          if (s.queue.length >= MAX_QUEUE) break
          s.queue.push({ qid: randomUUID(), song: clean, addedBy: who.name })
          recordRoomAdd(s.code, clean)
          learnQueue(who.userId, clean)
          changed = true
        }
        if (!changed) return false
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
      'room:rename',
      control((s, { name }) => {
        const clean = String(name ?? '')
          .replace(/[\u0000-\u001f\u007f]/g, '')
          .trim()
          .slice(0, 40)
        if (clean === s.name) return false
        s.name = clean
        Room.updateOne({ code: s.code }, { name: clean }).catch((err) =>
          console.error('Saving room name failed:', err.message)
        )
      }, 'host')
    )

    socket.on(
      'room:setControlMode',
      control((s, { mode }) => {
        if (!['everyone', 'host'].includes(mode) || s.controlMode === mode) {
          return false
        }

        s.controlMode = mode

        Room.updateOne(
          { code: s.code },
          { controlMode: mode }
        ).catch((err) =>
          console.error('Saving control mode failed:', err.message)
        )
      }, 'host')
    )

    socket.on('participant:kick', ({ userId: targetId } = {}) => {
      const { code, state, who } = context()

      if (!who?.isHost || typeof targetId !== 'string' || targetId === who.userId) {
        return
      }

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
      const gone = state.offline.get(targetId)
      if (gone && !gone.isHost) {
        removedName = gone.name
        state.offline.delete(targetId)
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
        if (m.userId === userId) {
          io.to(sid).emit('room:notice', text)
        }
      }
    }

    socket.on('control:request', () => {
      const { code, state, who } = context()

      if (!who || canPlayback(state, who) || state.requests.has(who.userId)) {
        return
      }

      if (rateLimited(socket, 'requestTimes', 3, 30000)) return

      state.requests.add(who.userId)
      sendParticipants(code, state)

      for (const [sid, m] of state.members) {
        if (m.isHost) {
          io.to(sid).emit(
            'room:notice',
            `${who.name} is asking for playback control`
          )
        }
      }
    })

    socket.on('control:grant', ({ userId: targetId } = {}) => {
      const { code, state, who } = context()

      if (!who?.isHost || typeof targetId !== 'string' || !hasUser(state, targetId)) {
        return
      }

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
      const { text, replyToId, clientId } = payload || {}
      const { code, who } = context()

      if (!who) {
        console.log('chat:send rejected, socket not in a room:', socket.id)
        return reply({ error: 'not_in_room' })
      }
      if (typeof text !== 'string' || !text.trim()) return reply({ error: 'empty' })

      const clean = text.trim().slice(0, 500)
      if (rateLimited(socket, 'chatTimes', 5, 5000)) return reply({ error: 'slow_down' })

      // Quote an earlier message from this room, copied from the database and never from the client
      let replyTo
      if (typeof replyToId === 'string' && mongoose.isValidObjectId(replyToId)) {
        const original = await Message.findOne({ _id: replyToId, roomCode: code })
          .lean()
          .catch(() => null)
        if (original) {
          replyTo = {
            messageId: String(original._id),
            name: original.name,
            text: String(original.text).slice(0, 120),
          }
        }
      }

      let msg = {
        id: randomUUID(),
        userId: who.userId,
        name: who.name,
        text: clean,
        replyTo: replyTo && { id: replyTo.messageId, name: replyTo.name, text: replyTo.text },
        reactions: [],
        createdAt: Date.now(),
      }
      try {
        msg = toClientMessage(
          await Message.create({
            roomCode: code,
            userId: who.userId,
            name: who.name,
            text: clean,
            ...(replyTo && { replyTo }),
          })
        )
      } catch (err) {
        console.error('Saving message failed:', err.message) // still deliver it live
      }
      io.to(code).emit('chat:message', {
        ...msg,
        clientId: typeof clientId === 'string' ? clientId.slice(0, 64) : undefined,
      })
      reply({ ok: true })
    })

       socket.on('chat:delete', async ({ id } = {}) => {
      const { code, who } = context()
      if (!who || typeof id !== 'string' || !mongoose.isValidObjectId(id)) return
      try {
        const msg = await Message.findOne({ _id: id, roomCode: code }).select('userId').lean()
        // the host can delete anything; everyone else only their own messages
        if (!msg || (!who.isHost && msg.userId !== who.userId)) return
        await Message.deleteOne({ _id: id })
      } catch (err) {
        console.error('Deleting message failed:', err.message)
        return
      }
      io.to(code).emit('chat:deleted', { id })
    })

        socket.on('chat:clear', async () => {
      const { code, who } = context()
      if (!who?.isHost) return
      try {
        await Message.deleteMany({ roomCode: code })
      } catch (err) {
        console.error('Clearing chat failed:', err.message)
        return
      }
      io.to(code).emit('chat:cleared')
      io.to(code).emit('room:notice', `${who.name} cleared the chat`)
    })

    // React to one chat message. Like WhatsApp: one reaction per person.
    // The same emoji again removes it; a different emoji replaces it.
    socket.on('chat:react', async (payload, ack) => {
      const reply = typeof ack === 'function' ? ack : () => {}
      const { id, emoji } = payload || {}
      const { code, who } = context()
      if (!who) return reply({ error: 'not_in_room' })
      if (typeof id !== 'string' || !mongoose.isValidObjectId(id) || !isEmoji(emoji)) {
        return reply({ error: 'invalid' })
      }
      if (rateLimited(socket, 'msgReactTimes', 15, 10000)) return reply({ error: 'slow_down' })

      try {
        const base = { _id: id, roomCode: code }
        const current = await Message.findOne(base).select('reactions').lean()
        if (!current) return reply({ error: 'not_found' })

        const mine = (current.reactions || []).find((r) => r.userId === who.userId)
        await Message.updateOne(base, { $pull: { reactions: { userId: who.userId } } })

        const doc =
          mine?.emoji === emoji
            ? await Message.findOne(base).select('reactions').lean()
            : await Message.findOneAndUpdate(
                { ...base, [`reactions.${MAX_MSG_REACTIONS - 1}`]: { $exists: false } },
                { $push: { reactions: { emoji, userId: who.userId } } },
                { returnDocument: 'after' }
              ).lean()
        if (!doc) return reply({ error: 'not_found' })

        io.to(code).emit('chat:reactions', { id, reactions: groupReactions(doc.reactions) })
        reply({ ok: true })
      } catch (err) {
        console.error('Reacting to a message failed:', err.message)
        reply({ error: 'failed' })
      }
    })

    // "Asha is typing…": passed on to everyone else in the room, never stored
    socket.on('chat:typing', () => {
      const { code, who } = context()
      if (!who || rateLimited(socket, 'typingTimes', 10, 5000)) return
      socket.to(code).emit('chat:typing', { userId: who.userId, name: who.name })
    })

    // Tells the room whether this person has the chat open
    socket.on('chat:presence', (payload) => {
      const { code, state, who } = context()
      if (!who || rateLimited(socket, 'presenceTimes', 20, 10000)) return
      const open = payload?.open === true
      if (socket.data.chatOpen === open) return
      socket.data.chatOpen = open
      sendChatPresence(code, state)
    })

    // Edit your own message
    socket.on('chat:edit', async (payload, ack) => {
      const reply = typeof ack === 'function' ? ack : () => {}
      const { id, text } = payload || {}
      const { code, who } = context()
      if (!who) return reply({ error: 'not_in_room' })

      const clean = typeof text === 'string' ? text.trim().slice(0, 500) : ''
      if (!clean || typeof id !== 'string' || !mongoose.isValidObjectId(id)) {
        return reply({ error: 'invalid' })
      }
      if (rateLimited(socket, 'editTimes', 10, 10000)) return reply({ error: 'slow_down' })

      try {
        const editedAt = new Date()
        const doc = await Message.findOneAndUpdate(
          { _id: id, roomCode: code, userId: who.userId }, // only the author can edit
          { $set: { text: clean, editedAt } },
          { returnDocument: 'after' }
        ).lean()
        if (!doc) return reply({ error: 'not_found' })
        io.to(code).emit('chat:edited', { id, text: clean, editedAt: editedAt.getTime() })
        reply({ ok: true })
      } catch (err) {
        console.error('Editing a message failed:', err.message)
        reply({ error: 'failed' })
      }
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
      if (rateLimited(socket, 'reactTimes', 10, 3000)) {
        return reply({ error: 'slow_down' })
      }

      io.to(code).emit('reaction', {
        id: randomUUID(),
        emoji,
        name: who.name,
      })

      reply({ ok: true })
    })
    socket.on('presence:set', (value) => {
      const { code, state, who } = context()
      if (!who || !['online', 'active'].includes(value) || who.presence === value) return
      if (rateLimited(socket, 'presenceTimes', 30, 10000)) return
      who.presence = value
      sendParticipants(code, state)
    })

    socket.on('disconnect', () => leaveRoom(socket))
  })
}
