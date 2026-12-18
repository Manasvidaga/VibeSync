import { pickForRoom, recommend } from '../lib/music/engine.js'
import { learnQueue, learnVote } from '../lib/music/learn.js'
import { identify } from '../lib/music/identify.js'
import { trackKey } from '../lib/music/parse.js'
import { attachMatches, resolveTrack } from '../lib/music/resolve.js'
import {
  recordRoomAdd,
  toggleVote,
} from '../lib/music/signals.js'

const lastRecs = new Map()
const STALE_MS = 2 * 60 * 60 * 1000

export function registerRecSockets({
  io,
  socket,
  context,
  rateLimited,
  publicState,
  enqueue,
  recordPlays,
}) {
  const ackOf = (fn) =>
    typeof fn === 'function' ? fn : () => {}

  const lookup = (code, key) =>
    lastRecs.get(code)?.items.get(String(key))

  socket.on('rec:get', async (_payload, ack) => {
    const reply = ackOf(ack)
    const { code, state, who } = context()

    if (!who) {
      return reply({ error: 'not_in_room' })
    }

    if (rateLimited(socket, 'recGetTimes', 6, 30000)) {
      return reply({ error: 'slow_down' })
    }

    for (const [c, v] of lastRecs) {
      if (Date.now() - v.at > STALE_MS) {
        lastRecs.delete(c)
      }
    }

    try {
      const result = await recommend({
        roomCode: code,
        userId: who.userId,
        current: state.song,
        queue: state.queue,
        history: state.history,
      })

      if (!result.enabled) {
        return reply({ enabled: false, items: [] })
      }
      if (result.items.length < 6) {
        console.warn(
          'recs: only',
          result.items.length,
          'items. Check the "Deezer ..." warnings above: Deezer may be blocked or rate-limited.'
        )
      }

      console.log(
        'recs:',
        result.items.length,
        'candidates, basis:',
        JSON.stringify(result.basis)
      )

      const items = await attachMatches(result.items)

      lastRecs.set(code, {
        at: Date.now(),
        items: new Map(items.map((i) => [i.key, i])),
      })

      reply({
        enabled: true,
        basis: result.basis,
        items,
      })
    } catch (err) {
      console.error('Recommendations failed:', err.message)
      reply({ error: 'failed' })
    }
  })

  socket.on('rec:vote', async (payload, ack) => {
    const reply = ackOf(ack)
    const { code, who } = context()

    if (!who) {
      return reply({ error: 'not_in_room' })
    }

    if (rateLimited(socket, 'recVoteTimes', 10, 10000)) {
      return reply({ error: 'slow_down' })
    }

    const rec = lookup(code, payload?.key)

    if (!rec) {
      return reply({ error: 'expired' })
    }

    try {
      const { votes, voted } = await toggleVote(
        code,
        who.userId,
        rec
      )
      if (voted) learnVote(who.userId, rec)
      rec.votes = votes

      io.to(code).emit('rec:votes', {
        key: rec.key,
        votes,
      })

      reply({ ok: true, votes, voted })
    } catch (err) {
      console.error('Vote failed:', err.message)
      reply({ error: 'failed' })
    }
  })

  socket.on('rec:add', async (payload, ack) => {
    const reply = ackOf(ack)
    const { code, state, who } = context()

    if (!who) {
      return reply({ error: 'not_in_room' })
    }

    if (rateLimited(socket, 'recAddTimes', 5, 10000)) {
      return reply({ error: 'slow_down' })
    }

    const rec = lookup(code, payload?.key)

    if (!rec) {
      return reply({ error: 'expired' })
    }

    const keyOf = async (s) => {
      const c = await identify(s)
      return trackKey(c.artist, c.track)
    }

    const playing = state.song ? await keyOf(state.song) : null
    const queuedKeys = await Promise.all(
      state.queue.map((q) => keyOf(q.song))
    )

    if (playing === rec.key || queuedKeys.includes(rec.key)) {
      return reply({ ok: true, already: true })
    }

    try {
      const match = await resolveTrack(rec)

      if (!match.videoId) {
        return reply({
          error: match.failed || 'error',
        })
      }

      const song = {
        id: match.videoId,
        provider: 'youtube',
        videoId: match.videoId,
        title: rec.title,
        artist: rec.artist,
        known: { artist: rec.artist, track: rec.title },
        artwork: match.thumb,
      }

      const before = state.playId

      if (!enqueue(state, song, who)) {
        return reply({ error: 'queue_full' })
      }

      recordRoomAdd(code, song)
      learnQueue(who.userId, song)

      io.to(code).emit(
        'playback:state',
        publicState(state)
      )

      if (state.playId !== before) {
        recordPlays(state)
      }

      reply({ ok: true })
    } catch (err) {
      console.error(
        'Adding recommendation failed:',
        err.message
      )

      reply({ error: 'failed' })
    }
  })
}

// When the queue runs out, pick a song that suits the people in the room and start it
export async function autoplayNext({ io, code, state, enqueue, recordPlays, publicState }) {
  if (state.autoplaying || !state.autoplay || state.members.size === 0) return
  state.autoplaying = true
  const startedAt = state.playId
  let started = false

  try {
    // Everyone in the room gets a say, and the person whose turn it is gets a little more
    const userIds = [...new Set([...state.members.values()].map((m) => m.userId))]
    state.autoTurn = (state.autoTurn || 0) + 1
    const turnUserId = userIds[state.autoTurn % userIds.length]

    const result = await pickForRoom({
      roomCode: code,
      userIds,
      turnUserId,
      current: state.song,
      queue: state.queue,
      history: state.history,
    })
    if (!result.enabled || result.items.length === 0) return

    const items = await attachMatches(result.items.slice(0, 8), 3)
    // Mostly the best picks, with a little variety
    const best = items.slice(0, 3).sort(() => Math.random() - 0.5)
    const order = [...best, ...items.slice(3)]

    for (const item of order.slice(0, 5)) {
      const match = await resolveTrack(item) // cached lookups are free
      if (!match.videoId) {
        if (match.failed === 'budget') break
        continue
      }

      // Someone may have queued or started something while we were thinking
      if (state.playId !== startedAt || !state.ended || state.queue.length > 0) return

      const song = {
        id: match.videoId,
        provider: 'youtube',
        videoId: match.videoId,
        title: item.title,
        artist: item.artist,
        artwork: match.thumb,
        known: { artist: item.artist, track: item.title },
      }
      const before = state.playId
      enqueue(state, song, { name: 'Autoplay' })
      io.to(code).emit('playback:state', publicState(state))
      io.to(code).emit('room:notice', `Autoplay: ${item.title}`)
      if (state.playId !== before) recordPlays(state)
      started = true
      return
    }
  } catch (err) {
    console.error('Autoplay failed:', err.message)
  } finally {
    state.autoplaying = false
    if (!started && state.ended && state.queue.length === 0 && state.playId === startedAt) {
      io.to(code).emit('room:notice', "Autoplay couldn't find a song to play next")
    }
  }
}