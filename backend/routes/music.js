import express from 'express'
import { learnSearch } from '../lib/music/learn.js'

const router = express.Router()

// ---------- YouTube search ----------
const ytCache = new Map() // simple in-memory cache to save API quota

const decode = (s = '') =>
  s
    .replace(/&amp;/g, '&')
    .replace(/&#39;/g, "'")
    .replace(/&quot;/g, '"')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')

router.get('/youtube', async (req, res) => {
  const q = (req.query.q || '').trim().toLowerCase()
  if (!q) return res.json([])
  learnSearch(String(req.user._id), q)
  if (!process.env.YOUTUBE_API_KEY) {
    return res.status(500).json({ error: 'YOUTUBE_API_KEY is missing in .env' })
  }

  if (ytCache.has(q)) return res.json(ytCache.get(q))

  try {
    const params = new URLSearchParams({
      key: process.env.YOUTUBE_API_KEY,
      part: 'snippet',
      type: 'video',
      videoCategoryId: '10', // Music
      videoEmbeddable: 'true',
      maxResults: '10',
      q,
    })

    const response = await fetch(`https://www.googleapis.com/youtube/v3/search?${params}`)
    const data = await response.json()

    if (data.error) {
      console.error('YouTube error:', data.error.message)
      return res.status(502).json({ error: data.error.message })
    }

    const songs = (data.items || []).map((item) => ({
      id: item.id.videoId,
      provider: 'youtube',
      videoId: item.id.videoId,
      title: decode(item.snippet.title),
      artist: decode(item.snippet.channelTitle),
      artwork: item.snippet.thumbnails?.medium?.url,
    }))

    ytCache.set(q, songs)
    res.json(songs)
  } catch (err) {
    console.error('YouTube search failed:', err.message)
    res.status(500).json({ error: 'YouTube search failed' })
  }
})

export default router 