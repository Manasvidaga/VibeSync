import express from 'express'
import Favorite from '../models/Favorite.js'
import ListeningHistory from '../models/ListeningHistory.js'
import RoomVisit from '../models/RoomVisit.js'
import Room from '../models/Room.js'
import { requireAuth } from '../lib/auth.js'
import { cleanSong, songKey } from '../lib/songs.js'

const router = express.Router()
router.use(requireAuth)

const MAX_FAVORITES = 500

// Recently played, newest first, with back-to-back repeats collapsed
router.get('/history', async (req, res) => {
  try {
    const rows = await ListeningHistory.find({ userId: String(req.user._id) })
      .sort({ playedAt: -1 })
      .limit(80)
      .lean()
    const out = []
    for (const r of rows) {
      if (out.length && out[out.length - 1].key === r.key) continue
      out.push({ key: r.key, song: r.song, playedAt: r.playedAt })
    }
    res.json(out.slice(0, 40).map(({ song, playedAt }) => ({ song, playedAt })))
  } catch (err) {
    console.error('History failed:', err.message)
    res.status(500).json({ error: 'Could not load history' })
  }
})

router.get('/favorites', async (req, res) => {
  try {
    const rows = await Favorite.find({ userId: String(req.user._id) })
      .sort({ createdAt: -1 })
      .lean()
    res.json(rows.map((r) => r.song))
  } catch (err) {
    console.error('Favorites failed:', err.message)
    res.status(500).json({ error: 'Could not load favourites' })
  }
})

router.post('/favorites', async (req, res) => {
  const song = cleanSong(req.body?.song)
  if (!song) return res.status(400).json({ error: 'Invalid song' })

  const userId = String(req.user._id)
  const key = songKey(song)
  try {
    const already = await Favorite.exists({ userId, key })
    if (!already && (await Favorite.countDocuments({ userId })) >= MAX_FAVORITES) {
      return res.status(400).json({ error: 'Your favourites list is full' })
    }
    await Favorite.updateOne({ userId, key }, { $setOnInsert: { song } }, { upsert: true })
    res.status(201).json({ ok: true })
  } catch (err) {
    if (err.code === 11000) return res.status(201).json({ ok: true }) // added twice at once
    console.error('Add favourite failed:', err.message)
    res.status(500).json({ error: 'Could not save favourite' })
  }
})

router.delete('/favorites/:provider/:id', async (req, res) => {
  try {
    const key = `${req.params.provider}:${req.params.id}`
    await Favorite.deleteOne({ userId: String(req.user._id), key })
    res.json({ ok: true })
  } catch (err) {
    console.error('Remove favourite failed:', err.message)
    res.status(500).json({ error: 'Could not remove favourite' })
  }
})

// Rooms this user joined recently (skips rooms that no longer exist)
router.get('/rooms', async (req, res) => {
  try {
    const visits = await RoomVisit.find({ userId: String(req.user._id) })
      .sort({ lastVisitedAt: -1 })
      .limit(10)
      .lean()
    const rooms = await Room.find({ code: { $in: visits.map((v) => v.roomCode) } }).lean()
    const byCode = new Map(rooms.map((r) => [r.code, r]))
    res.json(
      visits
        .filter((v) => byCode.has(v.roomCode))
        .map((v) => ({
          code: v.roomCode,
          hostName: byCode.get(v.roomCode).hostName,
          lastVisitedAt: v.lastVisitedAt,
        }))
    )
  } catch (err) {
    console.error('Recent rooms failed:', err.message)
    res.status(500).json({ error: 'Could not load rooms' })
  }
})

export default router