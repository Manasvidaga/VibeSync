import express from 'express'
import { randomInt, randomBytes } from 'crypto'
import Room from '../models/Room.js'

const router = express.Router()

// No 0/O or 1/I so codes are easy to read and type
const ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789'
const makeCode = () =>
  Array.from({ length: 6 }, () => ALPHABET[randomInt(ALPHABET.length)]).join('')

// Create a room
router.post('/', async (req, res) => {
  const { name, userId } = req.body
  if (!name?.trim() || !userId) {
    return res.status(400).json({ error: 'Name and userId are required' })
  }

  try {
    for (let i = 0; i < 5; i++) {
      const code = makeCode()
      if (await Room.exists({ code })) continue
      const hostToken = randomBytes(24).toString('hex') // secret, only the creator gets it
      const room = await Room.create({
        code,
        hostId: String(userId),
        hostName: name.trim().slice(0, 24),
        hostToken,
      })
      return res.status(201).json({ code: room.code, hostName: room.hostName, hostToken })
    }
    res.status(500).json({ error: 'Could not generate a room code' })
  } catch (err) {
    console.error('Create room failed:', err.message)
    res.status(500).json({ error: 'Could not create room' })
  }
})

// Check that a room exists (never returns the host token)
router.get('/:code', async (req, res) => {
  try {
    const room = await Room.findOne({ code: req.params.code.toUpperCase() })
    if (!room) return res.status(404).json({ error: 'Room not found' })
    res.json({ code: room.code, hostName: room.hostName })
  } catch (err) {
    console.error('Get room failed:', err.message)
    res.status(500).json({ error: 'Could not load room' })
  }
})

export default router