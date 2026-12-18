import { norm } from './parse.js'

const BASE = 'https://api.deezer.com'
const TTL = 24 * 60 * 60 * 1000
const cache = new Map()

export const musicDataEnabled = () => true

const list = (v) => (Array.isArray(v) ? v : [])
const num = (v) => Number(v) || 0

// Stay under Deezer's limit of about 50 requests per 5 seconds
const stamps = []
async function throttle() {
  for (;;) {
    const now = Date.now()
    while (stamps.length && now - stamps[0] > 5000) stamps.shift()
    if (stamps.length < 40) {
      stamps.push(now)
      return
    }
    await new Promise((r) => setTimeout(r, 250))
  }
}

// Never throws: returns null when Deezer is unavailable.
// Failures are logged (at most once every 30s per kind) so a blocked or rate-limited
// Deezer shows up in the server log instead of silently producing empty suggestions.
const warned = new Map()
function warn(kind, detail) {
  const last = warned.get(kind) || 0
  if (Date.now() - last < 30000) return
  warned.set(kind, Date.now())
  console.warn(`Deezer ${kind}: ${detail}`)
}

async function get(path, params = {}, attempt = 0) {
  const url = `${BASE}${path}?${new URLSearchParams(params)}`
  const hit = cache.get(url)
  if (hit && Date.now() - hit.at < TTL) return hit.data
  try {
    await throttle()
    const res = await fetch(url, { signal: AbortSignal.timeout(6000) })
    if (!res.ok) {
      warn('http', `${res.status} for ${path}`)
      return null
    }
    const data = await res.json()
    if (data.error) {
      // code 4 = quota exceeded: wait a moment and try once more
      if (data.error.code === 4 && attempt < 1) {
        await new Promise((r) => setTimeout(r, 1200))
        return get(path, params, attempt + 1)
      }
      warn('api-error', `${data.error.type || ''} ${data.error.message || ''} for ${path}`)
      return null
    }
    cache.set(url, { at: Date.now(), data })
    if (cache.size > 2000) cache.delete(cache.keys().next().value)
    return data
  } catch (err) {
    warn('network', `${err.message} for ${path}`)
    return null
  }
}

const asTrack = (t, fallbackArtist = '') => ({
  artist: t.artist?.name || fallbackArtist,
  title: t.title_short || t.title,
  plays: num(t.rank), // Deezer's popularity score
})
const usable = (t) => t.artist && t.title

export const searchTracks = async (q, limit = 10) =>
  list((await get('/search/track', { q, limit }))?.data)
export const getTrack = (id) => get(`/track/${id}`)
export const getAlbum = (id) => get(`/album/${id}`)

// Exact name matches only. A loose match would send us to the wrong artist.
// minFans filters out unknown artists who merely share a name with someone credited.
export async function findArtist(name, minFans = 0) {
  const d = await get('/search/artist', { q: name, limit: 5 })
  const want = norm(name)
  return list(d?.data).find((a) => norm(a.name) === want && num(a.nb_fan) >= minFans) ?? null
}

const artistIdByName = async (name) => (await findArtist(name))?.id ?? null

// An artist reference is { id?, name }. Prefer the id when we already know it.
const idOf = async (ref) => ref?.id ?? (ref?.name ? artistIdByName(ref.name) : null)

export async function artistTopTracks(ref, limit = 8) {
  const id = await idOf(ref)
  if (!id) return []
  const d = await get(`/artist/${id}/top`, { limit })
  return list(d?.data).map((t) => asTrack(t, ref.name)).filter(usable)
}

// Deezer lists related artists in order of closeness, so position becomes a score
export async function artistSimilar(ref, limit = 10) {
  const id = await idOf(ref)
  if (!id) return []
  const d = await get(`/artist/${id}/related`, { limit })
  return list(d?.data).map((a, i) => ({
    id: a.id,
    name: a.name,
    match: Math.max(0.3, 0.95 - i * 0.05),
  }))
}

// A mix of the artist's songs and songs by similar artists
export async function artistRadio(ref, limit = 20) {
  const id = await idOf(ref)
  if (!id) return []
  const d = await get(`/artist/${id}/radio`, { limit })
  return list(d?.data).map((t) => asTrack(t)).filter(usable)
}

export async function genreTopTracks(genreId, limit = 20) {
  if (!(genreId > 0)) return []
  const d = await get(`/chart/${genreId}/tracks`, { limit })
  return list(d?.data).map((t) => asTrack(t)).filter(usable)
}

const MOOD_QUERY = {
  romantic: 'love songs',
  sad: 'sad songs',
  happy: 'feel good hits',
  energetic: 'party hits',
  relaxing: 'chill hits',
}

// Songs from a playlist whose name matches the mood
export async function moodTracks(mood, genreName = '', limit = 20) {
  const regional = /bollywood|indian|hindi/i.test(genreName) ? ' hindi' : ''
  const found = await get('/search/playlist', { q: `${MOOD_QUERY[mood]}${regional}`, limit: 8 })
  const playlist = list(found?.data).find((p) => p.nb_tracks >= 20 && p.nb_tracks <= 300)
  if (!playlist) return []
  const d = await get(`/playlist/${playlist.id}/tracks`, { limit })
  return list(d?.data).map((t) => asTrack(t)).filter(usable)
}

// Artists inside a genre, so we can suggest people the listener hasn't met yet
export async function genreArtists(genreId, limit = 20) {
  if (!(genreId > 0)) return []
  let d = await get(`/genre/${genreId}/artists`)
  if (!list(d?.data).length) d = await get(`/chart/${genreId}/artists`, { limit })
  return list(d?.data)
    .slice(0, limit)
    .filter((a) => a.id && a.name)
    .map((a) => ({ id: a.id, name: a.name }))
}

// What's popular right now, used for people we know nothing about yet
export async function globalChart(limit = 30) {
  const d = await get('/chart/0/tracks', { limit })
  return list(d?.data).map((t) => asTrack(t)).filter(usable)
}

// Songs from a genre's chart, as a safety net when we have few other candidates
export async function genreChart(genreId, limit = 25) {
  return genreTopTracks(genreId, limit)
}