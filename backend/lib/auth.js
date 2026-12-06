import jwt from 'jsonwebtoken'
import mongoose from 'mongoose'
import User from '../models/User.js'

// Read the secret lazily: ES module imports run before dotenv.config()
const secret = () => process.env.JWT_SECRET

export const signToken = (user) =>
  jwt.sign({ sub: String(user._id) }, secret(), { algorithm: 'HS256', expiresIn: '7d' })

// Returns the user id inside a valid token, or null
export function verifyToken(token) {
  if (typeof token !== 'string' || !token) return null
  try {
    const payload = jwt.verify(token, secret(), { algorithms: ['HS256'] })
    return mongoose.isValidObjectId(payload.sub) ? String(payload.sub) : null
  } catch {
    return null
  }
}

// Express middleware: requires "Authorization: Bearer <token>"
export async function requireAuth(req, res, next) {
  const header = req.headers.authorization || ''
  const userId = verifyToken(header.startsWith('Bearer ') ? header.slice(7) : '')
  if (!userId) return res.status(401).json({ error: 'Please log in' })

  try {
    const user = await User.findById(userId)
    if (!user) return res.status(401).json({ error: 'Please log in' })
    req.user = user
    next()
  } catch (err) {
    console.error('Auth lookup failed:', err.message)
    res.status(500).json({ error: 'Server error' })
  }
}