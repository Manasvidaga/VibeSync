import express from 'express'
import { randomInt } from 'crypto'
import Room from '../models/Room.js'
import { requireAuth } from '../lib/auth.js'

const router = express.Router()

// No 0/O or 1/I so codes are easy to read and type
const ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789'
const makeCode = () =>
  Array.from({ length: 6 }, () => ALPHABET[randomInt(ALPHABET.length)]).join('')

const cleanName = (v) =>
  String(v ?? '')
    .replace(/[\u0000-\u001f\u007f]/g, '')
    .trim()
    .slice(0, 40)

// Create a room; the logged-in user becomes its host
router.post('/', requireAuth, async (req, res) => {
  try {
    const name = cleanName(req.body?.name)
    for (let i = 0; i < 5; i++) {
      const code = makeCode()
      if (await Room.exists({ code })) continue
      const room = await Room.create({
        code,
        name,
        hostId: String(req.user._id),
        hostName: req.user.name,
      })
      return res.status(201).json({ code: room.code, name: room.name })
    }
    res.status(500).json({ error: 'Could not generate a room code' })
  } catch (err) {
    console.error('Create room failed:', err.message)
    res.status(500).json({ error: 'Could not create room' })
  }
})

// Check that a room exists
router.get('/:code', requireAuth, async (req, res) => {
  try {
    const room = await Room.findOne({ code: req.params.code.toUpperCase() })
    if (!room) return res.status(404).json({ error: 'Room not found' })
    res.json({ code: room.code, name: room.name || '', hostName: room.hostName })
  } catch (err) {
    console.error('Get room failed:', err.message)
    res.status(500).json({ error: 'Could not load room' })
  }
})

export default router