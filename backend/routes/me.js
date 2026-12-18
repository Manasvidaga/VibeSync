import express from 'express'
import mongoose from 'mongoose'
import Playlist from '../models/Playlist.js'
import Favorite from '../models/Favorite.js'
import ListeningHistory from '../models/ListeningHistory.js'
import RoomVisit from '../models/RoomVisit.js'
import Room from '../models/Room.js'
import { requireAuth } from '../lib/auth.js'
import { cleanSong, songKey } from '../lib/songs.js'
import Message from '../models/Message.js'
import RoomSignal from '../models/RoomSignal.js'
import { closeRoomLive } from '../lib/roomRegistry.js'
import TasteProfile from '../models/TasteProfile.js'
import { learnLike } from '../lib/music/learn.js'
import { top, vector } from '../lib/music/profile.js'

const router = express.Router()
router.use(requireAuth)

const MAX_FAVORITES = 500

// Recently played songs, newest first, each song shown once
router.get('/history', async (req, res) => {
  try {
    const rows = await ListeningHistory.find({ userId: String(req.user._id) })
      .sort({ playedAt: -1 })
      .limit(200)
      .lean()
    const seen = new Set()
    const out = []
    for (const r of rows) {
      if (seen.has(r.key)) continue
      seen.add(r.key)
      out.push({ song: r.song, playedAt: r.playedAt })
      if (out.length === 50) break
    }
    res.json(out)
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
    if (!already) learnLike(userId, song, true)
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
    const removed = await Favorite.findOneAndDelete({ userId: String(req.user._id), key }).lean()
    if (removed) learnLike(String(req.user._id), removed.song, false)
    res.json({ ok: true })
  } catch (err) {
    console.error('Remove favourite failed:', err.message)
    res.status(500).json({ error: 'Could not remove favourite' })
  }
})

// Rooms this user joined recently (skips rooms that no longer exist)
router.get('/rooms', async (req, res) => {
  const userId = String(req.user._id)
  try {
    const visits = await RoomVisit.find({ userId }).sort({ lastVisitedAt: -1 }).limit(10).lean()
    const rooms = await Room.find({ code: { $in: visits.map((v) => v.roomCode) } }).lean()
    const byCode = new Map(rooms.map((r) => [r.code, r]))
    res.json(
      visits
        .filter((v) => byCode.has(v.roomCode))
        .map((v) => ({
          code: v.roomCode,
          hostName: byCode.get(v.roomCode).hostName,
          name: byCode.get(v.roomCode).name || '',
          isHost: byCode.get(v.roomCode).hostId === userId,
          lastVisitedAt: v.lastVisitedAt,
        }))
    )
  } catch (err) {
    console.error('Recent rooms failed:', err.message)
    res.status(500).json({ error: 'Could not load rooms' })
  }
})

// ---------- playlists ----------
const MAX_PLAYLISTS = 30
const MAX_SONGS = 200
const cleanName = (v) => String(v ?? '').trim().slice(0, 60)
const notFound = (res) => res.status(404).json({ error: 'Playlist not found' })

// List: name, song count and cover only (songs are loaded when a playlist is opened)
router.get('/playlists', async (req, res) => {
  try {
    const rows = await Playlist.aggregate([
      { $match: { userId: String(req.user._id) } },
      { $sort: { updatedAt: -1 } },
      {
        $project: {
          name: 1,
          updatedAt: 1,
          count: { $size: '$songs' },
          cover: { $arrayElemAt: ['$songs.artwork', 0] },
        },
      },
    ])
    res.json(
      rows.map((r) => ({
        id: String(r._id),
        name: r.name,
        count: r.count,
        cover: r.cover ?? null,
        updatedAt: r.updatedAt,
      }))
    )
  } catch (err) {
    console.error('List playlists failed:', err.message)
    res.status(500).json({ error: 'Could not load playlists' })
  }
})

router.post('/playlists', async (req, res) => {
  const name = cleanName(req.body?.name)
  if (!name) return res.status(400).json({ error: 'Give the playlist a name' })

  const seen = new Set()
  const songs = []
  const incoming = Array.isArray(req.body?.songs) ? req.body.songs.slice(0, 60) : []
  for (const raw of incoming) {
    const song = cleanSong(raw)
    if (!song || seen.has(songKey(song))) continue
    seen.add(songKey(song))
    songs.push(song)
  }

  const userId = String(req.user._id)
  try {
    if ((await Playlist.countDocuments({ userId })) >= MAX_PLAYLISTS) {
      return res.status(400).json({ error: `You can have up to ${MAX_PLAYLISTS} playlists` })
    }
    const playlist = await Playlist.create({ userId, name, songs })
    res.status(201).json({
      id: String(playlist._id),
      name: playlist.name,
      count: songs.length,
      cover: songs[0]?.artwork ?? null,
      updatedAt: playlist.updatedAt,
    })
  } catch (err) {
    console.error('Create playlist failed:', err.message)
    res.status(500).json({ error: 'Could not create the playlist' })
  }
})

router.get('/playlists/:id', async (req, res) => {
  if (!mongoose.isValidObjectId(req.params.id)) return notFound(res)
  try {
    const playlist = await Playlist.findOne({
      _id: req.params.id,
      userId: String(req.user._id),
    }).lean()
    if (!playlist) return notFound(res)
    res.json({ id: String(playlist._id), name: playlist.name, songs: playlist.songs })
  } catch (err) {
    console.error('Get playlist failed:', err.message)
    res.status(500).json({ error: 'Could not load the playlist' })
  }
})

router.patch('/playlists/:id', async (req, res) => {
  const name = cleanName(req.body?.name)
  if (!name) return res.status(400).json({ error: 'Give the playlist a name' })
  if (!mongoose.isValidObjectId(req.params.id)) return notFound(res)
  try {
    const result = await Playlist.updateOne(
      { _id: req.params.id, userId: String(req.user._id) },
      { name }
    )
    if (result.matchedCount === 0) return notFound(res)
    res.json({ ok: true })
  } catch (err) {
    console.error('Rename playlist failed:', err.message)
    res.status(500).json({ error: 'Could not rename the playlist' })
  }
})

router.delete('/playlists/:id', async (req, res) => {
  if (!mongoose.isValidObjectId(req.params.id)) return notFound(res)
  try {
    await Playlist.deleteOne({ _id: req.params.id, userId: String(req.user._id) })
    res.json({ ok: true })
  } catch (err) {
    console.error('Delete playlist failed:', err.message)
    res.status(500).json({ error: 'Could not delete the playlist' })
  }
})

// Add one song (skips duplicates, respects the size cap)
router.post('/playlists/:id/songs', async (req, res) => {
  const song = cleanSong(req.body?.song)
  if (!song) return res.status(400).json({ error: 'Invalid song' })
  if (!mongoose.isValidObjectId(req.params.id)) return notFound(res)

  const filter = { _id: req.params.id, userId: String(req.user._id) }
  try {
    const result = await Playlist.updateOne(
      {
        ...filter,
        songs: { $not: { $elemMatch: { provider: song.provider, id: song.id } } },
        [`songs.${MAX_SONGS - 1}`]: { $exists: false },
      },
      { $push: { songs: song } }
    )
    if (result.modifiedCount === 1) return res.status(201).json({ ok: true })

    // Nothing changed: work out why
    const playlist = await Playlist.findOne(filter).select('songs').lean()
    if (!playlist) return notFound(res)
    if (playlist.songs.some((s) => s.provider === song.provider && s.id === song.id)) {
      return res.json({ ok: true, already: true })
    }
    res.status(400).json({ error: `A playlist can hold up to ${MAX_SONGS} songs` })
  } catch (err) {
    console.error('Add to playlist failed:', err.message)
    res.status(500).json({ error: 'Could not add the song' })
  }
})

router.delete('/playlists/:id/songs/:provider/:songId', async (req, res) => {
  if (!mongoose.isValidObjectId(req.params.id)) return notFound(res)
  try {
    await Playlist.updateOne(
      { _id: req.params.id, userId: String(req.user._id) },
      { $pull: { songs: { provider: req.params.provider, id: req.params.songId } } }
    )
    res.json({ ok: true })
  } catch (err) {
    console.error('Remove from playlist failed:', err.message)
    res.status(500).json({ error: 'Could not remove the song' })
  }
})
// The host deletes a room for everyone; anyone else just removes it from their own list
router.delete('/rooms/:code', async (req, res) => {
  const code = String(req.params.code).toUpperCase()
  const userId = String(req.user._id)
  try {
    const room = await Room.findOne({ code })
    if (room && room.hostId === userId) {
      await Promise.all([
        Room.deleteOne({ code }),
        Message.deleteMany({ roomCode: code }),
        RoomSignal.deleteMany({ roomCode: code }),
        RoomVisit.deleteMany({ roomCode: code }),
      ])
      closeRoomLive(code)
      return res.json({ ok: true, deleted: true })
    }
    await RoomVisit.deleteOne({ userId, roomCode: code })
    res.json({ ok: true, deleted: false })
  } catch (err) {
    console.error('Delete room failed:', err.message)
    res.status(500).json({ error: 'Could not remove the room' })
  }
})

// Remove one song from the user's history (every time they played it)
router.delete('/history/:provider/:songId', async (req, res) => {
  const { provider, songId } = req.params
  if (!['youtube', 'jamendo'].includes(provider) || songId.length > 100) {
    return res.status(400).json({ error: 'Invalid song' })
  }
  try {
    const result = await ListeningHistory.deleteMany({
      userId: String(req.user._id),
      key: `${provider}:${songId}`,
    })
    res.json({ ok: true, deleted: result.deletedCount })
  } catch (err) {
    console.error('Remove from history failed:', err.message)
    res.status(500).json({ error: 'Could not remove the song' })
  }
})

// Clear the user's entire history
router.delete('/history', async (req, res) => {
  try {
    const result = await ListeningHistory.deleteMany({ userId: String(req.user._id) })
    res.json({ ok: true, deleted: result.deletedCount })
  } catch (err) {
    console.error('Clear history failed:', err.message)
    res.status(500).json({ error: 'Could not clear your history' })
  }
})

// What the recommender has learned about this person
router.get('/taste', async (req, res) => {
  try {
    const prof = await TasteProfile.findOne({ userId: String(req.user._id) }).lean()
    const view = (vec) => top(vec, 8).map((e) => ({ name: e.name, score: Math.round(e.score * 100) }))
    res.json({
      events: prof?.events ?? 0,
      genres: view(vector(prof?.genres)),
      artists: view(vector(prof?.artists)),
    })
  } catch (err) {
    console.error('Taste failed:', err.message)
    res.status(500).json({ error: 'Could not load your taste profile' })
  }
})

export default router