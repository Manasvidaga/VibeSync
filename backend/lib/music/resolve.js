import TrackMatch from '../../models/TrackMatch.js'

const BAD =
  /\b(live|cover|karaoke|reaction|slowed|sped up|8d|nightcore|instrumental)\b/i

const decode = (s = '') =>
  s
    .replace(/&amp;/g, '&')
    .replace(/&#39;/g, "'")
    .replace(/&quot;/g, '"')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')

const plain = (s = '') =>
  decode(s)
    .toLowerCase()
    .normalize('NFKD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^\p{L}\p{N}]+/gu, ' ')
    .trim()

// Daily YouTube search limit
let day = ''
let used = 0

function spend() {
  const today = new Date().toISOString().slice(0, 10)

  if (today !== day) {
    day = today
    used = 0
  }

  if (
    used >=
    (Number(process.env.REC_SEARCH_BUDGET) || 30)
  ) {
    return false
  }

  used += 1
  return true
}

async function searchYouTube(artist, title) {
  if (!process.env.YOUTUBE_API_KEY) {
    return { error: true }
  }

  const params = new URLSearchParams({
    key: process.env.YOUTUBE_API_KEY,
    part: 'snippet',
    type: 'video',
    videoCategoryId: '10',
    videoEmbeddable: 'true',
    maxResults: '5',
    q: `${artist} ${title}`,
  })

  try {
    const res = await fetch(
      `https://www.googleapis.com/youtube/v3/search?${params}`,
      {
        signal: AbortSignal.timeout(8000),
      }
    )

    if (!res.ok) {
      return { error: true }
    }

    const data = await res.json()

    if (data.error) {
      console.error(
        'YouTube lookup error:',
        data.error.message
      )

      return { error: true }
    }

    const wantT = plain(title)
    const wantA = plain(artist)

    let best = null

    for (const it of data.items || []) {
      const text = decode(it.snippet.title)
      const nt = plain(text)

      let score = 0

      if (nt.includes(wantT)) score += 3

      if (
        nt.includes(wantA) ||
        plain(it.snippet.channelTitle).includes(wantA)
      ) {
        score += 2
      }

      if (/official/i.test(text)) score += 1

      if (BAD.test(text) && !BAD.test(title)) {
        score -= 4
      }

      if (!best || score > best.score) {
        best = {
          score,
          it,
          text,
        }
      }
    }

    if (!best || best.score < 3) {
      return null
    }

    return {
      videoId: best.it.id.videoId,
      thumb: best.it.snippet.thumbnails?.medium?.url,
      ytTitle: best.text,
      channel: decode(best.it.snippet.channelTitle),
    }
  } catch {
    return { error: true }
  }
}

// Resolve song to YouTube video
export async function resolveTrack({
  key,
  artist,
  title,
}) {
  const hit = await TrackMatch.findOne({ key }).lean()

  if (hit?.videoId) return hit

  if (hit?.missingUntil && hit.missingUntil > new Date()) {
    return { failed: 'not_found' }
  }

  if (!process.env.YOUTUBE_API_KEY) {
    return { failed: 'error' }
  }

  if (!spend()) {
    return { failed: 'budget' }
  }

  const found = await searchYouTube(artist, title)

  if (found?.error) {
    return { failed: 'error' }
  }

  if (!found) {
    await TrackMatch.updateOne(
      { key },
      {
        $set: {
          artist,
          title,
          missingUntil: new Date(
            Date.now() + 3 * 86400000
          ),
        },
      },
      { upsert: true }
    )

    return { failed: 'not_found' }
  }

  const doc = {
    key,
    artist,
    title,
    ...found,
    missingUntil: null,
  }

  await TrackMatch.updateOne(
    { key },
    { $set: doc },
    { upsert: true }
  )

  return doc
}

// Attach cached YouTube matches to recommendation cards
export async function attachMatches(items, maxNew = 4) {
  const docs = await TrackMatch.find({
    key: { $in: items.map((i) => i.key) },
  }).lean()

  const byKey = new Map(
    docs.map((d) => [d.key, d])
  )

  const now = new Date()

  const usable = items.filter(
    (i) => !(byKey.get(i.key)?.missingUntil > now)
  )

  const fresh = usable
    .filter((i) => !byKey.get(i.key)?.videoId)
    .slice(0, maxNew)

  await Promise.all(
    fresh.map(async (i) => {
      const m = await resolveTrack(i)

      if (m?.videoId) {
        byKey.set(i.key, m)
      }
    })
  )

  return usable
    .filter(
      (i) => !(byKey.get(i.key)?.missingUntil > now)
    )
    .map((i) => ({
      ...i,
      thumb: byKey.get(i.key)?.thumb || null,
      resolved: Boolean(byKey.get(i.key)?.videoId),
    }))
}