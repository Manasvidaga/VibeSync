import RoomSignal from '../../models/RoomSignal.js'
import TasteProfile from '../../models/TasteProfile.js'
import UserTrack from '../../models/UserTrack.js'
import {
  artistRadio,
  artistSimilar,
  artistTopTracks,
  genreArtists,
  genreTopTracks,
  globalChart,
  musicDataEnabled,
} from './deezer.js'
import { identify, peek } from './identify.js'
import { bootstrapProfile } from './learn.js'
import { norm, trackKey } from './parse.js'
import { blend, top, vector } from './profile.js'

const DAY = 86400000
const ROOM_RECENT_MS = 3 * 60 * 60 * 1000 // played in this room lately
const USER_RECENT_MS = 6 * 60 * 60 * 1000 // played by this person lately
const FAMILIAR_COOLDOWN_MS = 3 * DAY // old favourites come back after this long
const SKIP_BLOCK_MS = 14 * DAY // skipped songs stay out for two weeks
const PER_ARTIST = 2 // never more than this many songs by one artist in a list

// The most any one kind of pick may fill (as a share of the list). This keeps lists varied.
const SLOT_MAX = {
  familiar: 0.25,
  genre: 0.45,
  similar_artist: 0.35,
  discover: 0.25,
  crowd: 0.25,
  context: 0.25,
  popular: 0.2,
  same_artist: 0.12,
}
// When a song comes from several places, show the most meaningful reason
const PRIORITY = {
  familiar: 7,
  crowd: 6,
  genre: 5,
  similar_artist: 4,
  context: 3,
  discover: 2,
  popular: 1,
  same_artist: 0,
}

const SETTINGS = {
  panel: { limit: 18, genreArtists: 3, similar: 3, ctx: 3, discover: true },
  room: { limit: 8, genreArtists: 2, similar: 2, ctx: 2, discover: false },
}

const clamp01 = (n) => Math.max(0, Math.min(1, n))

function shuffle(list) {
  const a = [...list]
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1))
    ;[a[i], a[j]] = [a[j], a[i]]
  }
  return a
}

// Songs that people with a similar taste keep returning to (only works once there are enough people)
async function crowdFor(userId, artistVec, now) {
  const mine = top(artistVec, 20).map((a) => a.key)
  if (!userId || mine.length < 2) return []
  if ((await TasteProfile.estimatedDocumentCount()) < 5) return []

  const neighbours = await TasteProfile.find({
    userId: { $ne: userId },
    'artists.key': { $in: mine },
  })
    .select('userId artists')
    .limit(40)
    .lean()

  const similar = []
  for (const n of neighbours) {
    const v = vector(n.artists, now)
    let dot = 0
    let normMine = 0
    let normTheirs = 0
    for (const [k, e] of artistVec) {
      normMine += e.score ** 2
      const o = v.get(k)
      if (o) dot += e.score * o.score
    }
    for (const e of v.values()) normTheirs += e.score ** 2
    const sim = normMine && normTheirs ? dot / Math.sqrt(normMine * normTheirs) : 0
    if (sim >= 0.15) similar.push({ userId: n.userId, sim })
  }
  if (similar.length === 0) return []
  const near = similar.sort((a, b) => b.sim - a.sim).slice(0, 15)
  const simOf = new Map(near.map((s) => [s.userId, s.sim]))

  const rows = await UserTrack.find({
    userId: { $in: near.map((s) => s.userId) },
    skips: 0,
    $or: [{ likes: 1 }, { completes: { $gte: 2 } }, { adds: { $gte: 1 } }],
  })
    .sort({ updatedAt: -1 })
    .limit(200)
    .lean()

  const agg = new Map()
  for (const r of rows) {
    const strength =
      simOf.get(r.userId) * (r.likes * 3 + Math.min(r.completes, 5) + r.adds * 1.5)
    const cur = agg.get(r.key) || { artist: r.artist, title: r.title, s: 0 }
    cur.s += strength
    agg.set(r.key, cur)
  }
  const ranked = [...agg.values()].sort((a, b) => b.s - a.s).slice(0, 30)
  const max = ranked[0]?.s || 1
  return ranked.map((x) => ({ artist: x.artist, title: x.title, crowd: x.s / max }))
}

// Picks the final list: best first, but never too much of one artist or one kind of pick
function pickDiverse(all, limit) {
  const left = [...all].sort((a, b) => b.score - a.score)
  const picked = []
  const perArtist = new Map()
  const perSlot = new Map()
  const cap = (slot) => Math.max(1, Math.ceil(limit * (SLOT_MAX[slot] ?? 0.25)))

  const take = (respectSlots) => {
    while (picked.length < limit) {
      let best = -1
      let bestScore = -Infinity
      for (let i = 0; i < left.length; i++) {
        const c = left[i]
        const used = perArtist.get(norm(c.artist)) || 0
        if (used >= PER_ARTIST) continue
        if (respectSlots && (perSlot.get(c.slot) || 0) >= cap(c.slot)) continue
        const s = c.score - 0.12 * used
        if (s > bestScore) {
          bestScore = s
          best = i
        }
      }
      if (best < 0) return
      const [c] = left.splice(best, 1)
      picked.push(c)
      const k = norm(c.artist)
      perArtist.set(k, (perArtist.get(k) || 0) + 1)
      perSlot.set(c.slot, (perSlot.get(c.slot) || 0) + 1)
    }
  }
  take(true)
  take(false) // short on variety? fill the rest, still at most two songs per artist

  // Always leave room for something new
  if (picked.length && !picked.some((c) => c.slot === 'discover')) {
    const d = left.find(
      (c) => c.slot === 'discover' && (perArtist.get(norm(c.artist)) || 0) < PER_ARTIST
    )
    if (d) picked[picked.length - 1] = d
  }
  return picked
}

async function build({ roomCode, userIds, weights, viewerId, cfUserId, current, queue, history, mode }) {
  const cfg = SETTINGS[mode]
  const now = Date.now()

  const [profiles, signals, mine, ctx] = await Promise.all([
    TasteProfile.find({ userId: { $in: userIds } }).lean(),
    RoomSignal.find({ roomCode }).sort({ updatedAt: -1 }).limit(300).lean(),
    UserTrack.find({ userId: { $in: userIds } }).sort({ updatedAt: -1 }).limit(500).lean(),
    current ? identify(current) : null,
  ])

  // ----- the listener's taste: long-term and recent, blended -----
  const byUser = new Map(profiles.map((p) => [p.userId, p]))
  const artistVec = blend(userIds.map((id) => vector(byUser.get(id)?.artists, now)), weights)
  const genreVec = blend(userIds.map((id) => vector(byUser.get(id)?.genres, now)), weights)
  const events =
    userIds.reduce((sum, id) => sum + (byUser.get(id)?.events || 0), 0) / Math.max(1, userIds.length)
  const conf = clamp01(events / 30) // 0 for a brand-new listener, 1 once we know them well

  // ----- never recommend these -----
  const known = [current, ...queue.map((q) => q.song), ...history.map((h) => h.song)]
    .filter(Boolean)
    .map(peek)
  const exclude = new Set(known.map((c) => trackKey(c.artist, c.track)))
  for (const s of signals) {
    if (s.lastPlayedAt && now - s.lastPlayedAt.getTime() < ROOM_RECENT_MS) exclude.add(s.key)
  }
  for (const m of mine) {
    if (m.lastPlayedAt && now - m.lastPlayedAt.getTime() < USER_RECENT_MS) exclude.add(m.key)
    const skippedLately = m.lastSkippedAt && now - m.lastSkippedAt.getTime() < SKIP_BLOCK_MS
    if (!m.likes && (m.skips >= 2 || skippedLately)) exclude.add(m.key)
  }
  const seenKeys = new Set(mine.map((m) => m.key))

  // ----- candidates, each remembering where it came from and why -----
  const cands = new Map()
  const add = (t, slot, f = {}) => {
    if (!t?.artist || !t?.title) return
    const key = trackKey(t.artist, t.title)
    if (exclude.has(key)) return
    let c = cands.get(key)
    if (!c) {
      c = { key, artist: t.artist, title: t.title, slot, why: f.why || '', genreHit: 0, artistSim: 0, ctx: 0, crowd: 0, own: 0, plays: 0 }
      cands.set(key, c)
    }
    c.plays = Math.max(c.plays, t.plays || 0)
    for (const k of ['genreHit', 'artistSim', 'ctx', 'crowd', 'own']) {
      if (f[k]) c[k] = Math.max(c[k], f[k])
    }
    if (PRIORITY[slot] > PRIORITY[c.slot]) {
      c.slot = slot
      c.why = f.why || c.why
    }
  }

  const ctxGenres = ctx?.matched ? (ctx.genres?.length ? ctx.genres : ctx.genre ? [ctx.genre] : []) : []
  const ctxG = ctxGenres.length
    ? Math.max(0.3, ...ctxGenres.map((g) => genreVec.get(norm(g.name))?.score ?? 0))
    : 0.3

  // Seeds: what this listener likes. A new listener borrows the current song's genre and artist.
  // Until we know the listener, borrow from every song we can identify in the room
  // (playing, queued, recently played), not only the current one.
  const matchedKnown = known.filter((k) => k.matched && k.artistId)
  const knownGenres = [
    ...new Map(matchedKnown.flatMap((k) => k.genres || []).map((g) => [g.id, g])).values(),
  ].slice(0, 3)
  const knownArtists = [...new Map(matchedKnown.map((k) => [k.artistId, k])).values()].slice(0, 3)

  const topG = top(genreVec, 3)
  const coldGenres = (ctxGenres.length ? ctxGenres : knownGenres).slice(0, 3)
  const gSeeds = topG.length
    ? topG
    : coldGenres.map((g) => ({ key: norm(g.name), name: g.name, gid: g.id, score: 0.5 }))
  const topA = top(artistVec, 3)
  const aSeeds = topA.length
    ? topA
    : ctx?.matched
      ? [{ key: norm(ctx.artist), name: ctx.artist, id: ctx.artistId, gids: ctxGenres.map((g) => g.id), score: 0.5 }]
      : knownArtists.map((k) => ({
          key: norm(k.artist),
          name: k.artist,
          id: k.artistId,
          gids: (k.genres || []).map((g) => g.id),
          score: 0.5,
        }))
  const seedArtistKeys = new Set(aSeeds.map((a) => a.key))
  const gidScore = new Map([...genreVec.values()].filter((g) => g.gid).map((g) => [g.gid, g.score]))

  // Songs they enjoyed before and haven't heard for a few days
  const fam = mine
    .filter(
      (m) =>
        (m.likes || m.completes >= 1) &&
        !m.skips &&
        now - (m.lastPlayedAt?.getTime() ?? 0) > FAMILIAR_COOLDOWN_MS
    )
    .map((m) => ({ m, s: m.likes * 3 + m.completes * 1.5 + m.adds }))
    .sort((a, b) => b.s - a.s)
    .slice(0, 12)
  const famMax = fam[0]?.s || 1
  for (const { m, s } of fam) {
    const g = Math.max(0, ...(m.genres || []).map((n) => genreVec.get(norm(n))?.score ?? 0))
    add({ artist: m.artist, title: m.title }, 'familiar', {
      own: s / famMax,
      genreHit: g,
      why: m.likes ? 'From your favourites' : 'You enjoyed this before',
    })
  }

  const jobs = []
  let crowdOn = false

  // New artists inside the genres they like
  for (const g of gSeeds) {
    if (!g.gid) continue
    jobs.push(
      (async () => {
        const artists = await genreArtists(g.gid, 20)
        const fresh = shuffle(artists.filter((a) => !seedArtistKeys.has(norm(a.name))))
        await Promise.all(
          fresh.slice(0, cfg.genreArtists).map(async (a) =>
            (await artistTopTracks(a, 4)).forEach((t) =>
              add(t, 'genre', { genreHit: g.score, why: `Because you like ${g.name}` })
            )
          )
        )
      })()
    )
  }

  // Artists similar to the ones they like
  for (const a of aSeeds) {
    jobs.push(
      (async () => {
        const gHit = Math.max(0, ...(a.gids || []).map((id) => gidScore.get(id) ?? 0))
        const sims = shuffle((await artistSimilar({ id: a.id, name: a.name }, 8)).slice(0, 6))
        await Promise.all(
          sims.slice(0, cfg.similar).map(async (s) =>
            (await artistTopTracks(s, 3)).forEach((t) =>
              add(t, 'similar_artist', {
                artistSim: s.match * Math.max(0.4, a.score),
                genreHit: 0.8 * gHit,
                why: `Similar to ${a.name}`,
              })
            )
          )
        )
      })()
    )
  }

  // Related to the song that is playing right now
  if (ctx?.matched) {
    jobs.push(
      (async () => {
        const me = { id: ctx.artistId, name: ctx.artist }
        const [same, sims] = await Promise.all([artistTopTracks(me, 6), artistSimilar(me, 8)])
        same.slice(0, 3).forEach((t) =>
          add(t, 'same_artist', { ctx: 1, genreHit: ctxG, why: `More from ${ctx.artist}` })
        )
        await Promise.all(
          shuffle(sims.slice(0, 6))
            .slice(0, cfg.ctx)
            .map(async (s) =>
              (await artistTopTracks(s, 3)).forEach((t) =>
                add(t, 'context', { ctx: 0.8 * s.match, genreHit: ctxG, why: `Like ${ctx.track}` })
              )
            )
        )
      })()
    )
  }

  // Discovery: neighbours of neighbours, and genres they only touch lightly
  if (cfg.discover) {
    const seed = aSeeds[0] || (ctx?.matched ? { name: ctx.artist, id: ctx.artistId } : null)
    if (seed) {
      jobs.push(
        (async () => {
          const first = shuffle(await artistSimilar(seed, 6)).slice(0, 2)
          for (const h of first) {
            const second = shuffle(await artistSimilar(h, 6))
              .filter((a) => !seedArtistKeys.has(norm(a.name)))
              .slice(0, 2)
            await Promise.all(
              second.map(async (a) =>
                (await artistTopTracks(a, 2)).forEach((t) =>
                  add(t, 'discover', { artistSim: 0.35, why: 'New for you' })
                )
              )
            )
          }
        })()
      )
    }
    for (const g of top(genreVec, 6).slice(3)) {
      if (!g.gid) continue
      jobs.push(
        (async () => {
          const pick = shuffle(await genreArtists(g.gid, 15)).slice(0, 2)
          await Promise.all(
            pick.map(async (a) =>
              (await artistTopTracks(a, 2)).forEach((t) =>
                add(t, 'discover', { genreHit: g.score, why: `Explore ${g.name}` })
              )
            )
          )
        })()
      )
    }
  }

  // People with a similar taste
  jobs.push(
    (async () => {
      const list = await crowdFor(cfUserId, artistVec, now)
      crowdOn = list.length > 0
      list.forEach((x) =>
        add(x, 'crowd', { crowd: x.crowd, genreHit: 0.5, why: 'Listeners with a similar taste play this' })
      )
    })()
  )

  // Wait for the jobs, but never longer than 9 seconds: show what we have.
  // allSettled also means one failing job can't sink the whole list.
  await Promise.race([Promise.allSettled(jobs), new Promise((r) => setTimeout(r, 9000))])

  // Not enough? Widen the net in steps until the list is full, so it is never just one song.
  const enough = () => cands.size >= cfg.limit * 2

  // 1) Songs the listener already loved can come back even if they were played recently
  if (!enough()) {
    mine
      .filter((m) => (m.likes || m.completes >= 1) && !m.skips && !exclude.has(m.key))
      .slice(0, 10)
      .forEach((m) =>
        add({ artist: m.artist, title: m.title }, 'familiar', { own: 0.5, why: 'You enjoyed this before' })
      )
  }
  // 2) Radio mixes and charts for the genres and artists we know about
  if (!enough()) {
    await Promise.all([
      ...aSeeds.slice(0, 2).map(async (a) =>
        (await artistRadio({ id: a.id, name: a.name }, 20)).forEach((t) =>
          add(t, 'similar_artist', { artistSim: 0.5, why: `Similar to ${a.name}` })
        )
      ),
      ...gSeeds.slice(0, 2).map(async (g) =>
        (await genreTopTracks(g.gid, 25)).forEach((t) =>
          add(t, 'genre', { genreHit: Math.max(0.4, g.score), why: `Popular in ${g.name}` })
        )
      ),
    ])
  }
  // 3) What's popular right now
  if (!enough()) {
    ;(await globalChart(50)).forEach((t) => add(t, 'popular', { why: 'Popular right now' }))
  }

  // ----- scoring: the weights shift from "what's playing" to "what they like" as we learn -----
  const sigByKey = new Map(signals.map((s) => [s.key, s]))
  const all = [...cands.values()]
  const maxPlays = Math.max(1, ...all.map((c) => c.plays))
  const w = {
    genre: 0.2 + 0.2 * conf,
    sim: 0.15 + 0.05 * conf,
    crowd: crowdOn ? 0.12 : 0,
    own: 0.2 * conf,
    ctx: 0.3 - 0.2 * conf,
    pop: 0.2 - 0.1 * conf,
  }
  for (const c of all) {
    const aff = artistVec.get(norm(c.artist))
    const votes = sigByKey.get(c.key)?.voters?.length || 0
    const pop = Math.log10(1 + c.plays) / Math.log10(1 + maxPlays)
    let s =
      w.genre * c.genreHit +
      w.sim * c.artistSim +
      w.crowd * c.crowd +
      w.own * c.own +
      w.ctx * c.ctx +
      w.pop * pop +
      0.1 * clamp01(votes / 3)
    s += (aff?.score || 0) * 0.06 // gently favour artists they know
    s += seenKeys.has(c.key) ? 0 : 0.06 // a small bonus for anything new to them
    if (aff?.disliked) s -= 0.5
    s += Math.random() * 0.03 // so a refresh isn't identical
    c.score = s
  }

  const items = pickDiverse(all, cfg.limit).map((c) => {
    const sig = sigByKey.get(c.key)
    return {
      key: c.key,
      title: c.title,
      artist: c.artist,
      category: c.slot,
      why: c.why,
      score: Math.round(clamp01(c.score) * 100),
      votes: sig?.voters?.length || 0,
      voted: Boolean(viewerId && sig?.voters?.includes(viewerId)),
    }
  })

  return {
    enabled: true,
    basis: {
      artist: ctx?.matched ? ctx.artist : null,
      mood: null,
      genres: gSeeds.slice(0, 2).map((g) => g.name),
      artists: topA.map((a) => a.name),
      personal: conf >= 0.2,
    },
    items,
  }
}

// Suggestions for one person: what the panel shows
export async function recommend({ roomCode, userId, current, queue, history }) {
  if (!musicDataEnabled()) return { enabled: false, items: [] }
  if (userId) bootstrapProfile(userId) // starts a profile from their favourites and history, once
  return build({
    roomCode,
    userIds: [userId],
    weights: [1],
    viewerId: userId,
    cfUserId: userId,
    current,
    queue,
    history,
    mode: 'panel',
  })
}

// The next song for a whole room: everyone's taste, with the person whose turn it is counting double
export async function pickForRoom({ roomCode, userIds, turnUserId, current, queue, history }) {
  if (!musicDataEnabled() || userIds.length === 0) return { enabled: false, items: [] }
  return build({
    roomCode,
    userIds,
    weights: userIds.map((id) => (id === turnUserId ? 2 : 1)),
    viewerId: '',
    cfUserId: turnUserId || userIds[0],
    current,
    queue,
    history,
    mode: 'room',
  })
}