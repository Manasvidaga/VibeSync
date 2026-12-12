import express from 'express'
import { userCount } from '../lib/stats.js'

const router = express.Router()

// Public on purpose: it only returns a number
router.get('/', async (req, res) => {
  try {
    res.set('Cache-Control', 'public, max-age=10')
    res.json({ users: await userCount() })
  } catch (err) {
    console.error('Stats failed:', err.message)
    res.status(500).json({ error: 'Could not load stats' })
  }
})

export default router