const JUNK =
  /\s*[([][^)\]]*\b(official|lyrics?|lyric video|audio|video|visuali[sz]er|hd|hq|4k|mv|remaster(ed)?|full song)\b[^)\]]*[)\]]/gi

// "Film Version", "Remix", "Acoustic Version": a label for a version, not a song title
// "Film Version", "From Loveyatri", "Acoustic": a label for a version, not a song title
const VERSION_LABEL =
  /^(from\b|(\w+\s+)?(version|remix|reprise|edit|mix|cut|theme)\b|(unplugged|acoustic|lo-?fi|slowed|reverb|instrumental|remastered)\b)/i

// Trailing noise such as "Video Song", "Full Song", "Lyrical Video", "Official Music Video".
// The first pattern needs a qualifier word, so real titles like "Love Song" are kept.
const NOISE_A = /\s+(?:(?:official|full|lyrical|lyric|audio|video|hd|new)\s+)+(?:song|video|audio|lyrics?)\s*$/i
const NOISE_B = /\s+(?:official\s+)?(?:music\s+)?(?:video|audio)\s*$/i

export function cleanTitle(t = '') {
  let s = String(t).replace(JUNK, '').replace(/\s*\|.*$/, '').replace(/\s+/g, ' ').trim()
  for (let i = 0; i < 2; i++) s = s.replace(NOISE_A, '').replace(NOISE_B, '').trim()
  return s
}

const cleanArtist = (a = '') =>
  String(a).replace(/\s*-\s*topic$/i, '').replace(/vevo$/i, '').replace(/\s*official$/i, '').trim()

// Lower-case, strip accents and "feat." parts, keep letters and digits in any language
export const norm = (s = '') =>
  String(s)
    .toLowerCase()
    .normalize('NFKD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/\b(feat|ft)\b\.?.*$/, '')
    .replace(/[^\p{L}\p{N}]+/gu, ' ')
    .trim()

export const trackKey = (artist, track) => `${norm(artist)}|${norm(track)}`

// Names credited after the first "|" in a title, e.g. "Tulsi Kumar, Darshan Raval"
export function creditedNames(rawTitle) {
  return String(rawTitle || '')
    .split('|')
    .slice(1)
    .flatMap((seg) => seg.split(/,|&|\bfeat\.?\b|\bft\.?\b/i))
    .map((s) => s.trim())
    .filter((s) => s.length >= 3 && s.length <= 40)
    .slice(0, 6)
}

// A first guess at artist and track from one of our song objects
export function parseSong(song) {
  const title = cleanTitle(song?.title)
  if (song?.provider === 'jamendo') {
    return { artist: song.artist || '', track: title, fromTitle: false }
  }
  const m = title.match(/^(.{2,60}?)\s+[-–—]\s+(.+)$/)
  if (m && !VERSION_LABEL.test(m[2].trim())) {
    return { artist: cleanArtist(m[1]), track: m[2].trim(), fromTitle: true }
  }
  // "Song - Film Version": the part before the dash is the song
  if (m) return { artist: cleanArtist(song?.artist), track: m[1].trim(), fromTitle: false }
  return { artist: cleanArtist(song?.artist), track: title, fromTitle: false }
}