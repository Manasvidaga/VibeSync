import Favorite from '../../models/Favorite.js'
import ListeningHistory from '../../models/ListeningHistory.js'
import TasteProfile from '../../models/TasteProfile.js'
import UserTrack from '../../models/UserTrack.js'
import { findArtist, getAlbum, searchTracks } from './deezer.js'
import { identify } from './identify.js'
import { norm, trackKey } from './parse.js'
import { addWeight, prune } from './profile.js'

// How much each kind of activity teaches us, as [artist, genre]. Tune these to taste.
const RULES = {
  complete: [3, 2.5],
  partial: (ratio) => [2 * ratio, 1.6 * ratio],
  skip: [-1, -0.4],
  replay: [2, 1.5], // added on top of "complete" when the song was already finished before
  like: [4, 3],
  unlike: [-4, -3],
  queue: [2.5, 2],
  vote: [2, 1.5],
  search: [1, 0.6],
  history: [1.2, 1], // used once, to start a profile from old history
}

const logError = (what) => (err) => console.error(`${what} failed:`, err.message)

// Updates to one person's profile run one after another, so none are lost
const chains = new Map()
function inOrder(userId, task) {
  const prev = chains.get(userId) || Promise.resolve()
  const next = prev.then(task, task).catch(logError('Updating taste'))
  chains.set(userId, next)
  next.then(() => {
    if (chains.get(userId) === next) chains.delete(userId)
  })
  return next
}

function updateTaste(userId, artist, genres, [artistW, genreW]) {
  return inOrder(userId, async () => {
    const prof = await TasteProfile.findOne({ userId }).select('genres artists').lean()
    const now = Date.now()
    const genreList = prof?.genres ?? []
    const artistList = prof?.artists ?? []

    addWeight(artistList, norm(artist), artist, artistW, { gids: genres.map((g) => g.id) }, now)
    for (const g of genres) {
      addWeight(genreList, norm(g.name), g.name, genreW / genres.length, { gid: g.id }, now)
    }

    await TasteProfile.updateOne(
      { userId },
      {
        $set: { genres: prune(genreList, 60), artists: prune(artistList, 200) },
        $inc: { events: 1 },
      },
      { upsert: true }
    )
  })
}

async function applyEvent(userId, song, kind, opts = {}) {
  const ident = await identify(song)
  // Songs we couldn't match to a real artist teach nothing, rather than teaching junk
  if (!ident.matched || !ident.artist || !ident.track) return

  const key = trackKey(ident.artist, ident.track)
  const genres = (ident.genres?.length ? ident.genres : ident.genre ? [ident.genre] : []).slice(0, 3)
  const scale = opts.scale ?? 1
  const rule = RULES[kind]
  let [artistW, genreW] = typeof rule === 'function' ? rule(opts.ratio ?? 1) : rule

  const inc = {}
  const set = {}
  const now = new Date()

  if (kind === 'complete' || kind === 'partial' || kind === 'skip') {
    inc.plays = 1
    inc.listenSec = Math.round(opts.seconds || 0)
    set.lastPlayedAt = now
    if (kind === 'complete') {
      inc.completes = 1
      const prev = await UserTrack.findOne({ userId, key }).select('completes').lean()
      if ((prev?.completes || 0) >= 1) {
        artistW += RULES.replay[0] // finishing a song again says even more
        genreW += RULES.replay[1]
      }
    }
    if (kind === 'skip') {
      inc.skips = 1
      set.lastSkippedAt = now
    }
  } else if (kind === 'like') {
    set.likes = 1
  } else if (kind === 'unlike') {
    set.likes = 0
  } else if (kind === 'queue') {
    inc.adds = 1
  }

  if (Object.keys(inc).length || Object.keys(set).length) {
    await UserTrack.updateOne(
      { userId, key },
      {
        $setOnInsert: { artist: ident.artist, title: ident.track },
        $set: { genres: genres.map((g) => g.name), ...set },
        ...(Object.keys(inc).length ? { $inc: inc } : {}),
      },
      { upsert: true }
    )
  }

  await updateTaste(userId, ident.artist, genres, [artistW * scale, genreW * scale])
}

const background = (promise, what) => promise.catch(logError(what))

// A song ended, was skipped, or was replaced. Everyone in the room gets credit or blame.
export function learnListen({ users, song, seconds, reason, actorId }) {
  background(
    (async () => {
      const ident = await identify(song)
      const duration = ident.duration || 0
      const ratio = duration ? seconds / duration : 0

      let kind
      if (reason === 'ended' || (duration && ratio >= 0.85)) kind = 'complete'
      else if (seconds < 30 || (duration && ratio < 0.2)) kind = 'skip'
      else kind = 'partial'
      if (seconds < 3 && kind !== 'complete') return // an accidental tap

      for (const userId of users) {
        // The person who skipped it counts fully; others in the room, a little
        const bystander = kind === 'skip' && userId !== actorId
        await applyEvent(userId, song, kind, {
          seconds,
          ratio: duration ? Math.min(1, ratio) : Math.min(1, seconds / 180),
          scale: bystander ? 0.4 : 1,
        })
      }
    })(),
    'Learning from a listen'
  )
}

export const learnLike = (userId, song, liked) =>
  background(applyEvent(userId, song, liked ? 'like' : 'unlike'), 'Learning from a like')

export const learnQueue = (userId, song) =>
  background(applyEvent(userId, song, 'queue'), 'Learning from a queue add')

// A suggestion the person voted for (it isn't a song object yet, so we describe it)
export const learnVote = (userId, rec) =>
  background(
    applyEvent(
      userId,
      {
        provider: 'youtube',
        id: rec.key,
        title: rec.title,
        artist: rec.artist,
        known: { artist: rec.artist, track: rec.title },
      },
      'vote'
    ),
    'Learning from a vote'
  )

// Searching for an artist or a song is a mild hint about taste
export function learnSearch(userId, raw) {
  const q = String(raw || '').trim().slice(0, 80)
  if (q.length < 2) return
  background(
    (async () => {
      let artistName = null
      let genres = []

      const artist = await findArtist(q, 1000)
      if (artist) {
        artistName = artist.name
      } else {
        const t = (await searchTracks(q, 3))[0]
        if (!t) return
        // only trust the match if the search really resembles the song or artist
        const nq = norm(q)
        const nt = norm(t.title_short || t.title)
        const na = norm(t.artist?.name)
        const close = (a, b) => a && b && (a.includes(b) || b.includes(a))
        if (!close(nt, nq) && !close(na, nq)) return
        artistName = t.artist?.name
        const album = t.album?.id ? await getAlbum(t.album.id) : null
        genres = (album?.genres?.data || [])
          .filter((g) => g?.id > 0)
          .slice(0, 3)
          .map((g) => ({ id: g.id, name: g.name }))
      }
      if (artistName) await updateTaste(userId, artistName, genres, RULES.search)
    })(),
    'Learning from a search'
  )
}

const sleep = (ms) => new Promise((r) => setTimeout(r, ms))

// Starts a profile from what we already know: favourites and past listening.
// It waits a few seconds and goes slowly, so the first suggestions load first.
export function bootstrapProfile(userId) {
  background(
    (async () => {
      const existing = await TasteProfile.findOne({ userId }).select('bootstrapped').lean()
      if (existing?.bootstrapped) return
      await TasteProfile.updateOne({ userId }, { $set: { bootstrapped: true } }, { upsert: true })
      await sleep(6000)

      const [favs, hist] = await Promise.all([
        Favorite.find({ userId }).sort({ createdAt: -1 }).limit(8).lean(),
        ListeningHistory.find({ userId }).sort({ playedAt: -1 }).limit(40).lean(),
      ])
      const seen = new Set()
      for (const f of favs) {
        seen.add(f.key)
        await applyEvent(userId, f.song, 'like')
        await sleep(400)
      }
      let n = 0
      for (const h of hist) {
        if (seen.has(h.key) || n >= 10) continue
        seen.add(h.key)
        n += 1
        await applyEvent(userId, h.song, 'history')
        await sleep(400)
      }
    })(),
    'Building a starting profile'
  )
}