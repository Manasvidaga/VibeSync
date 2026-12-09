
import { recommend } from '../lib/music/engine.js'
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
      console.log('recs:', result.items.length, 'candidates, basis:', JSON.stringify(result.basis))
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
    const queuedKeys = await Promise.all(state.queue.map((q) => keyOf(q.song)))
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
        artwork: match.thumb,
      }

      const before = state.playId

      if (!enqueue(state, song, who)) {
        return reply({ error: 'queue_full' })
      }

      recordRoomAdd(code, song)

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
