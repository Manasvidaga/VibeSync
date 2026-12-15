import express from 'express'
import { getStats, recordVisit } from '../lib/stats.js'
import { rateLimit } from '../lib/rateLimit.js'

const router = express.Router()
const limiter = rateLimit({ max: 60, windowMs: 60 * 60 * 1000 })

const WINDOW_MS = 30 * 60 * 1000 // the same visitor counts once per half hour
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i
const seen = new Map()

// Public on purpose: it only returns numbers
router.get('/', async (req, res) => {
  try {
    res.set('Cache-Control', 'public, max-age=10')
    res.json(await getStats())
  } catch (err) {
    console.error('Stats failed:', err.message)
    res.status(500).json({ error: 'Could not load stats' })
  }
})

router.post('/visit', limiter, async (req, res) => {
  try {
    const vid = req.body?.vid
    const who = typeof vid === 'string' && UUID.test(vid) ? `v:${vid}` : `ip:${req.ip}`
    const now = Date.now()

    const last = seen.get(who)
    if (last && now - last < WINDOW_MS) return res.json(await getStats())

    seen.set(who, now)
    if (seen.size > 20000) {
      for (const [k, t] of seen) if (now - t > WINDOW_MS) seen.delete(k)
    }
    res.json(await recordVisit())
  } catch (err) {
    console.error('Recording visit failed:', err.message)
    res.status(500).json({ error: 'Could not record the visit' })
  }
})

export default router