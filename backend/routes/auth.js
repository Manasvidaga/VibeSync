import express from 'express'
import bcrypt from 'bcryptjs'
import User from '../models/User.js'
import { signToken, requireAuth } from '../lib/auth.js'
import { rateLimit } from '../lib/rateLimit.js'
import { announceNewUser } from '../lib/stats.js'

const router = express.Router()

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/
const loginLimiter = rateLimit({ max: 20, windowMs: 15 * 60 * 1000 })
const registerLimiter = rateLimit({ max: 10, windowMs: 60 * 60 * 1000 })

// Compared against when the email is unknown, so timing doesn't reveal which emails exist
const DUMMY_HASH = bcrypt.hashSync('not-a-real-password', 12)

const publicUser = (u) => ({ id: String(u._id), name: u.name, email: u.email })

router.post('/register', registerLimiter, async (req, res) => {
  const name = String(req.body?.name ?? '').trim()
  const email = String(req.body?.email ?? '').trim().toLowerCase()
  const password = String(req.body?.password ?? '')

  if (!name || name.length > 24) {
    return res.status(400).json({ error: 'Name must be 1 to 24 characters' })
  }
  if (!EMAIL_RE.test(email) || email.length > 254) {
    return res.status(400).json({ error: 'Enter a valid email address' })
  }
  // bcrypt only uses the first 72 bytes of a password
  if (password.length < 8 || password.length > 72) {
    return res.status(400).json({ error: 'Password must be 8 to 72 characters' })
  }

  try {
    if (await User.exists({ email })) {
      return res.status(409).json({ error: 'An account with this email already exists' })
    }
    const passwordHash = await bcrypt.hash(password, 12)
    const user = await User.create({ name, email, passwordHash })
    res.status(201).json({ token: signToken(user), user: publicUser(user) })
    announceNewUser()
  } catch (err) {
    if (err.code === 11000) {
      return res.status(409).json({ error: 'An account with this email already exists' })
    }
    console.error('Register failed:', err.message)
    res.status(500).json({ error: 'Could not create the account' })
  }
})

router.post('/login', loginLimiter, async (req, res) => {
  const email = String(req.body?.email ?? '').trim().toLowerCase()
  const password = String(req.body?.password ?? '')

  try {
    const user = await User.findOne({ email })
    const ok = await bcrypt.compare(password, user ? user.passwordHash : DUMMY_HASH)
    if (!user || !ok) return res.status(401).json({ error: 'Invalid email or password' })
    res.json({ token: signToken(user), user: publicUser(user) })
  } catch (err) {
    console.error('Login failed:', err.message)
    res.status(500).json({ error: 'Could not log in' })
  }
})

router.get('/me', requireAuth, (req, res) => {
  res.json({ user: publicUser(req.user) })
})

export default router