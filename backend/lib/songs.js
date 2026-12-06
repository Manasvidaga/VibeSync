const str = (v, max = 300) => (typeof v === 'string' ? v.slice(0, max) : undefined)

// Only https links are accepted (anything else is dropped)
const httpsUrl = (v, max = 500) =>
  typeof v === 'string' && v.length <= max && /^https:\/\//i.test(v) ? v : undefined

// Only accept the fields we expect from clients
export function cleanSong(song) {
  if (!song || !['youtube', 'jamendo'].includes(song.provider)) return null
  const clean = {
    id: str(String(song.id ?? ''), 100),
    provider: song.provider,
    title: str(song.title),
    artist: str(song.artist),
    album: str(song.album),
    artwork: httpsUrl(song.artwork),
    duration: Number.isFinite(song.duration) ? song.duration : undefined,
  }
  if (song.provider === 'youtube') clean.videoId = str(song.videoId, 20)
  if (song.provider === 'jamendo') clean.audio = httpsUrl(song.audio)
  const playable = clean.provider === 'youtube' ? clean.videoId : clean.audio
  return playable && clean.id ? clean : null
}

export const songKey = (song) => `${song.provider}:${song.id}`