import { findArtist, getAlbum, getTrack, searchTracks } from './deezer.js'
import { creditedNames, norm, parseSong } from './parse.js'

const memo = new Map() // "provider:id" -> { promise, at, matched }
const MAX = 500
const RETRY_MS = 5 * 60 * 1000

const EMPTY = { artistId: null, bpm: 0, duration: 0, genre: null, genres: [] }

const fallback = (song) => {
  // Songs we picked ourselves already carry the exact artist and title from Deezer
  if (song.known?.artist && song.known?.track) {
    return { ...EMPTY, artist: song.known.artist, track: song.known.track, matched: true, via: 'known' }
  }
  const p = parseSong(song)
  return { ...EMPTY, artist: p.artist, track: p.track, matched: false }
}

const nameWords = (s) => norm(s).split(' ').filter((w) => w.length >= 4)

// The track isn't on Deezer, but the video title may credit singers we can find as artists
async function fromCredits(song, parsed, names) {
  for (const name of names) {
    const a = await findArtist(name, 20000)
    if (a) {
      return { ...EMPTY, artist: a.name, track: parsed.track, artistId: a.id, matched: true, via: 'credits' }
    }
  }
  return fallback(song)
}

async function work(song) {
  const parsed =
    song.known?.artist && song.known?.track
      ? { artist: song.known.artist, track: song.known.track, fromTitle: true }
      : parseSong(song)
  if (!parsed.track) return fallback(song)
  const names = creditedNames(song.title)

  const queries = [
    ...new Set(
      [
        parsed.fromTitle ? `${parsed.artist} ${parsed.track}` : parsed.track,
        names[0] ? `${parsed.track} ${names[0]}` : null,
      ].filter(Boolean)
    ),
  ]
  const batches = await Promise.all(queries.map((q) => searchTracks(q, 10)))
  const results = [...new Map(batches.flat().map((t) => [t.id, t])).values()]

  const wants = [parsed.track, parsed.fromTitle ? parsed.artist : null].filter(Boolean).map(norm)
  // Everything the video title and channel say, e.g. "... tulsi kumar darshan raval t series"
  const hay = norm(`${song.title} ${song.artist || ''}`)
  const hayWords = new Set(hay.split(' '))
  const mentioned = (name) => hay.includes(norm(name)) || nameWords(name).some((w) => hayWords.has(w))

  let best = null
  for (const t of results) {
    const title = norm(t.title_short || t.title)
    const exact = wants.includes(title)
    const close = wants.some(
      (w) => w.length > 3 && title.length > 3 && (title.includes(w) || w.includes(title))
    )
    if (!exact && !close) continue

    let score = exact ? 3 : 1
    const artistName = t.artist?.name || ''
    if (artistName && hay.includes(norm(artistName))) score += 4
    else if (artistName && nameWords(artistName).some((w) => hayWords.has(w))) score += 2
    score += Math.min(1, Math.log10(1 + (t.rank || 0)) / 7) // popularity breaks ties
    if (!best || score > best.score) best = { score, t }
  }
  if (!best || best.score < 3) return fromCredits(song, parsed, names)

  const [track, album] = await Promise.all([
    getTrack(best.t.id),
    best.t.album?.id ? getAlbum(best.t.album.id) : null,
  ])

  // Prefer a credited artist named in the video title, otherwise the main artist
  const people = [track?.artist, ...(track?.contributors || []), best.t.artist].filter(
    (a) => a?.id && a.name
  )
  const who = people.find((a) => mentioned(a.name)) || people[0]
  if (!who) return fromCredits(song, parsed, names)

  const genres = (album?.genres?.data || [])
    .filter((g) => g?.id > 0)
    .slice(0, 3)
    .map((g) => ({ id: g.id, name: g.name }))

  return {
    artist: who.name,
    track: best.t.title_short || best.t.title,
    artistId: who.id,
    bpm: Number(track?.bpm) || 0,
    duration: Number(track?.duration) || 0,
    genre: genres[0] ?? null,
    genres,
    matched: true,
    via: 'track',
  }
}

// Works out the real artist and song for any song object. Cached per song.
export function identify(song) {
  const id = `${song.provider}:${song.id}`
  const hit = memo.get(id)
  if (hit && (hit.matched || Date.now() - hit.at < RETRY_MS)) return hit.promise

  const entry = { at: Date.now(), matched: false, value: null, promise: null }
  entry.promise = work(song)
    .catch((err) => {
      console.error('identify failed:', err.message)
      return fallback(song)
    })
    .then((r) => {
      entry.matched = r.matched
      entry.value = r
      console.log(
        r.matched
          ? `identify: ${JSON.stringify(song.title)} -> ${r.artist} (via ${r.via})`
          : `identify: no Deezer match for ${JSON.stringify(song.title)}`
      )
      return r
    })
  memo.set(id, entry)
  if (memo.size > MAX) memo.delete(memo.keys().next().value)
  return entry.promise
}

// What we already know about a song, with no network calls at all
export function peek(song) {
  return memo.get(`${song.provider}:${song.id}`)?.value ?? fallback(song)
}