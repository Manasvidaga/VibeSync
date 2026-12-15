import { searchTracks } from './deezer.js'
import { norm } from './parse.js'

const cache = new Map()
const TTL = 10 * 60 * 1000

// Up to 8 suggestions for what someone is typing: a couple of artists, then songs
export async function suggest(raw) {
  const q = String(raw || '').trim().slice(0, 60)
  if (q.length < 2) return []

  const key = q.toLowerCase()
  const hit = cache.get(key)
  if (hit && Date.now() - hit.at < TTL) return hit.items

  const tracks = await searchTracks(q, 10)
  const items = []
  const seen = new Set()
  const push = (item) => {
    const k = norm(item.text)
    if (!k || seen.has(k)) return false
    seen.add(k)
    items.push(item)
    return true
  }

  const want = norm(q)
  let artists = 0
  for (const t of tracks) {
    const name = t.artist?.name
    if (artists < 2 && name && norm(name).includes(want)) {
      if (push({ kind: 'artist', text: name, title: name, artist: '' })) artists += 1
    }
  }
  for (const t of tracks) {
    const title = t.title_short || t.title
    const artist = t.artist?.name || ''
    if (title) push({ kind: 'song', text: artist ? `${title} ${artist}` : title, title, artist })
  }

  const out = items.slice(0, 8)
  cache.set(key, { at: Date.now(), items: out })
  if (cache.size > 300) cache.delete(cache.keys().next().value)
  return out
}