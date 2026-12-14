import express from 'express'
import { randomBytes } from 'crypto'
import mongoose from 'mongoose'
import Playlist from '../models/Playlist.js'
import User from '../models/User.js'
import { requireAuth } from '../lib/auth.js'
import { rateLimit } from '../lib/rateLimit.js'

const router = express.Router()
router.use(requireAuth)

const MAX_PEOPLE = 20
const MAX_PLAYLISTS = 30
const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/
const shareLimiter = rateLimit({ max: 40, windowMs: 60 * 60 * 1000 })
const lookupLimiter = rateLimit({ max: 120, windowMs: 60 * 60 * 1000 })

const validId = (id) => mongoose.isValidObjectId(id)
const notFound = (res) => res.status(404).json({ error: 'Playlist not found' })
const userId = (req) => String(req.user._id)

const wrap = (fn) => async (req, res) => {
  try {
    await fn(req, res)
  } catch (err) {
    console.error('Sharing route failed:', err.message)
    res.status(500).json({ error: 'Something went wrong' })
  }
}

// The playlist, but only if the logged-in user owns it
const ownedPlaylist = (req) =>
  validId(req.params.id) ? Playlist.findOne({ _id: req.params.id, userId: userId(req) }) : null

const findByToken = (t) =>
  typeof t === 'string' && t.length >= 20 && t.length <= 100
    ? Playlist.findOne({ shareToken: t }).lean()
    : null

async function ownerName(id) {
  if (!validId(id)) return 'Someone'
  const u = await User.findById(id).select('name').lean()
  return u?.name || 'Someone'
}

// Saves a copy of someone else's playlist into the logged-in user's own playlists
async function copyPlaylist(req, res, source) {
  const uid = userId(req)
  if ((await Playlist.countDocuments({ userId: uid })) >= MAX_PLAYLISTS) {
    return res.status(400).json({ error: `You can have up to ${MAX_PLAYLISTS} playlists` })
  }
  const owner = await ownerName(source.userId)
  const name = `${source.name} (from ${owner})`.slice(0, 60)
  const copy = await Playlist.create({ userId: uid, name, songs: source.songs })
  res.status(201).json({ id: String(copy._id), name: copy.name })
}

// ---------- the owner manages sharing ----------
router.get(
  '/mine/:id',
  wrap(async (req, res) => {
    const pl = await ownedPlaylist(req)
    if (!pl) return notFound(res)
    res.json({ people: pl.sharedWith ?? [], link: pl.shareToken || null })
  })
)

router.post(
  '/mine/:id/people',
  shareLimiter,
  wrap(async (req, res) => {
    const email = String(req.body?.email ?? '').trim().toLowerCase()
    if (!EMAIL_RE.test(email) || email.length > 254) {
      return res.status(400).json({ error: 'Enter a valid email address' })
    }
    if (email === req.user.email) return res.status(400).json({ error: "That's your own email" })

    const pl = await ownedPlaylist(req)
    if (!pl) return notFound(res)
    const people = pl.sharedWith ?? []
    if (people.includes(email)) return res.json({ people })
    if (people.length >= MAX_PEOPLE) {
      return res.status(400).json({ error: `You can share with up to ${MAX_PEOPLE} people` })
    }
    await Playlist.updateOne({ _id: pl._id }, { $addToSet: { sharedWith: email } }, { timestamps: false })
    res.status(201).json({ people: [...people, email] })
  })
)

router.delete(
  '/mine/:id/people/:email',
  wrap(async (req, res) => {
    const pl = await ownedPlaylist(req)
    if (!pl) return notFound(res)
    const email = String(req.params.email).toLowerCase()
    await Playlist.updateOne({ _id: pl._id }, { $pull: { sharedWith: email } }, { timestamps: false })
    res.json({ people: (pl.sharedWith ?? []).filter((e) => e !== email) })
  })
)

router.post(
  '/mine/:id/link',
  wrap(async (req, res) => {
    const pl = await ownedPlaylist(req)
    if (!pl) return notFound(res)
    let token = pl.shareToken
    if (!token) {
      token = randomBytes(24).toString('base64url')
      await Playlist.updateOne({ _id: pl._id }, { $set: { shareToken: token } }, { timestamps: false })
    }
    res.json({ link: token })
  })
)

router.delete(
  '/mine/:id/link',
  wrap(async (req, res) => {
    const pl = await ownedPlaylist(req)
    if (!pl) return notFound(res)
    await Playlist.updateOne({ _id: pl._id }, { $set: { shareToken: null } }, { timestamps: false })
    res.json({ link: null })
  })
)

// ---------- playlists shared with the logged-in user's email ----------
router.get(
  '/with-me',
  wrap(async (req, res) => {
    const rows = await Playlist.aggregate([
      { $match: { sharedWith: req.user.email } },
      { $sort: { updatedAt: -1 } },
      { $limit: 50 },
      {
        $project: {
          name: 1,
          userId: 1,
          updatedAt: 1,
          count: { $size: '$songs' },
          cover: { $arrayElemAt: ['$songs.artwork', 0] },
        },
      },
    ])
    const owners = await User.find({ _id: { $in: rows.map((r) => r.userId).filter(validId) } })
      .select('name')
      .lean()
    const names = new Map(owners.map((o) => [String(o._id), o.name]))
    res.json(
      rows.map((r) => ({
        id: String(r._id),
        name: r.name,
        owner: names.get(r.userId) || 'Someone',
        count: r.count,
        cover: r.cover ?? null,
        updatedAt: r.updatedAt,
      }))
    )
  })
)

router.get(
  '/with-me/:id',
  wrap(async (req, res) => {
    if (!validId(req.params.id)) return notFound(res)
    const pl = await Playlist.findOne({ _id: req.params.id, sharedWith: req.user.email }).lean()
    if (!pl) return notFound(res)
    res.json({ id: String(pl._id), name: pl.name, owner: await ownerName(pl.userId), songs: pl.songs })
  })
)

router.post(
  '/with-me/:id/copy',
  wrap(async (req, res) => {
    if (!validId(req.params.id)) return notFound(res)
    const pl = await Playlist.findOne({ _id: req.params.id, sharedWith: req.user.email }).lean()
    if (!pl) return notFound(res)
    await copyPlaylist(req, res, pl)
  })
)

// ---------- anyone logged in who has the share link ----------
router.get(
  '/link/:token',
  lookupLimiter,
  wrap(async (req, res) => {
    const pl = await findByToken(req.params.token)
    if (!pl) return notFound(res)
    res.json({
      name: pl.name,
      owner: await ownerName(pl.userId),
      mine: pl.userId === userId(req),
      songs: pl.songs,
    })
  })
)

router.post(
  '/link/:token/copy',
  lookupLimiter,
  wrap(async (req, res) => {
    const pl = await findByToken(req.params.token)
    if (!pl) return notFound(res)
    if (pl.userId === userId(req)) {
      return res.status(400).json({ error: 'This is already your playlist' })
    }
    await copyPlaylist(req, res, pl)
  })
)

export default router