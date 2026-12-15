import express from 'express'
import { suggest } from '../lib/music/suggest.js'
import { rateLimit } from '../lib/rateLimit.js'

const router = express.Router()
const limiter = rateLimit({ max: 120, windowMs: 60_000 })

router.get('/', limiter, async (req, res) => {
  try {
    res.set('Cache-Control', 'private, max-age=60')
    res.json({ items: await suggest(req.query.q) })
  } catch (err) {
    console.error('Suggest failed:', err.message)
    res.json({ items: [] })
  }
})

export default router