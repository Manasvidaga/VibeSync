import RoomSignal from '../../models/RoomSignal.js'
import {
  artistRadio,
  artistSimilar,
  artistTopTracks,
  genreTopTracks,
  moodTracks,
  musicDataEnabled,
} from './deezer.js'
import { identify } from './identify.js'
import { norm, trackKey } from './parse.js'
import { classify } from './taste.js'

const RECENT_MS = 3 * 60 * 60 * 1000
const WEIGHTS = { artist: 0.28, genre: 0.14, mood: 0.14, room: 0.2, pop: 0.12, votes: 0.12 }
const PER_CATEGORY = 4
const clamp = (n) => Math.max(0, Math.min(1, n))

export async function recommend({ roomCode, userId, current, queue, history }) {
  if (!musicDataEnabled()) return { enabled: false, items: [] }

  const identified = current ? await identify(current) : null
  const signals = await RoomSignal.find({ roomCode }).sort({ updatedAt: -1 }).limit(300).lean()

  // Never recommend: the current song, queued songs, or anything played recently
  const known = await Promise.all(
    [current, ...queue.map((q) => q.song), ...history.map((h) => h.song)].filter(Boolean).map(identify)
  )
  const exclude = new Set(known.map((c) => trackKey(c.artist, c.track)))
    // If the current song can't be identified, base suggestions on the latest earlier one that could be
  const pastCtx = await Promise.all(history.map((h) => identify(h.song)))
  const ctx = identified?.matched ? identified : [...pastCtx].reverse().find((c) => c.matched) || identified
  const cutoff = Date.now() - RECENT_MS
  for (const s of signals) {
    if (s.lastPlayedAt && s.lastPlayedAt.getTime() > cutoff) exclude.add(s.key)
  }

  // What this room likes: plays, queue adds and votes, grouped by artist
  const artistScore = new Map()
  for (const s of signals) {
    const a = norm(s.artist)
    if (!a) continue
    const entry = artistScore.get(a) || { name: s.artist, score: 0 }
    entry.score += s.plays + 2 * s.adds + 2 * s.voters.length
    artistScore.set(a, entry)
  }
  const topArtists = [...artistScore.values()].sort((a, b) => b.score - a.score)
  const maxArtist = Math.max(1, topArtists[0]?.score || 1)
  const songByKey = new Map(signals.map((s) => [s.key, s]))

  // Candidates, each remembering where it came from
  const cands = new Map()
  const add = (t, cat, feat = {}) => {
    if (!t?.artist || !t?.title) return
    const key = trackKey(t.artist, t.title)
    if (exclude.has(key)) return
    let c = cands.get(key)
    if (!c) {
      c = { key, artist: t.artist, title: t.title, cats: new Set(), artistSim: 0, genre: 0, mood: 0, plays: 0 }
      cands.set(key, c)
    }
    c.cats.add(cat)
    c.plays = Math.max(c.plays, t.plays || 0)
    for (const [k, v] of Object.entries(feat)) c[k] = Math.max(c[k], v)
  }

  let taste = { mood: null, genre: null }
  const jobs = []

if (ctx?.matched) {
    jobs.push(
      (async () => {
        const me = { id: ctx.artistId, name: ctx.artist }
        const [simArtists, same, radio] = await Promise.all([
          artistSimilar(me, 8),
          artistTopTracks(me, 10),
          artistRadio(me, 20),
        ])
        taste = classify({ title: ctx.track, bpm: ctx.bpm, genre: ctx.genre })

        same.forEach((t) => add(t, 'same_artist', { artistSim: 1 }))
        radio.forEach((t) => add(t, 'popular', { artistSim: 0.6 }))

        await Promise.all(
          [
            ...simArtists.slice(0, 4).map(async (a) =>
              (await artistTopTracks(a, 4)).forEach((t) =>
                add(t, 'similar_artist', { artistSim: a.match })
              )
            ),
            taste.mood &&
              moodTracks(taste.mood, taste.genre?.name).then((l) =>
                l.forEach((t) => add(t, 'mood', { mood: 1 }))
              ),
            taste.genre &&
              genreTopTracks(taste.genre.id, 20).then((l) =>
                l.forEach((t) => add(t, 'genre', { genre: 1 }))
              ),
          ].filter(Boolean)
        )
      })()
    )
  }

  // Room taste: the room's favourite artists, their neighbours, and songs it queued or voted for
  jobs.push(
    (async () => {
      await Promise.all(
        topArtists.slice(0, 3).map(async (a) => {
          const ref = { name: a.name }
          const [own, sims] = await Promise.all([artistTopTracks(ref, 4), artistSimilar(ref, 6)])
          own.forEach((t) => add(t, 'room', { artistSim: 1 }))
          await Promise.all(
            sims.slice(0, 2).map(async (s) =>
              (await artistTopTracks(s, 3)).forEach((t) => add(t, 'room', { artistSim: s.match }))
            )
          )
        })
      )
      signals
        .filter((s) => s.adds + s.voters.length > 0)
        .forEach((s) => add({ artist: s.artist, title: s.title }, 'room'))
    })()
  )

  await Promise.all(jobs)

  // Score every candidate
  const all = [...cands.values()]
  const maxPlays = Math.max(1, ...all.map((c) => c.plays))
  const scored = all.map((c) => {
    const affinity = (artistScore.get(norm(c.artist))?.score || 0) / maxArtist
    const sig = songByKey.get(c.key)
    const songBoost = sig ? clamp((sig.adds * 2 + sig.plays) / 6) : 0
    const room = clamp(0.7 * affinity + 0.3 * songBoost)
    const votes = sig ? sig.voters.length : 0
    const pop = Math.log10(1 + c.plays) / Math.log10(1 + maxPlays)

    const score =
      WEIGHTS.artist * c.artistSim +
      WEIGHTS.genre * c.genre +
      WEIGHTS.mood * c.mood +
      WEIGHTS.room * room +
      WEIGHTS.pop * pop +
      WEIGHTS.votes * clamp(votes / 3)

    const category = c.cats.has('same_artist')
      ? 'same_artist'
      : c.cats.has('room') || room >= 0.3
        ? 'room'
        : ['similar_artist', 'mood', 'genre', 'popular'].find((x) => c.cats.has(x))

    return {
      key: c.key,
      title: c.title,
      artist: c.artist,
      category,
      score: Math.round(score * 100),
      votes,
      voted: Boolean(sig?.voters.includes(userId)),
    }
  })

  // Keep the best few per category
  const byCategory = new Map()
  for (const r of scored.sort((a, b) => b.score - a.score)) {
    const l = byCategory.get(r.category) || []
    if (l.length < PER_CATEGORY) {
      l.push(r)
      byCategory.set(r.category, l)
    }
  }
  const items = [...byCategory.values()].flat().sort((a, b) => b.score - a.score)

  return {
    enabled: true,
    basis: {
      // only claim an artist when we actually identified the song
      artist: ctx?.matched ? ctx.artist : null,
      mood: taste.mood,
      genres: taste.genre ? [taste.genre.name] : [],
    },
    items,
  }
}