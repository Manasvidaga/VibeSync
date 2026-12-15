import express from 'express'
import cors from 'cors'
import http from 'http'
import mongoose from 'mongoose'
import { Server } from 'socket.io'
import dotenv from 'dotenv'
import authRouter from './routes/auth.js'
import musicRouter from './routes/music.js'
import roomsRouter from './routes/rooms.js'
import meRouter from './routes/me.js'
import statsRouter from './routes/stats.js'
import { requireAuth } from './lib/auth.js'
import { setStatsEmitter, userCount } from './lib/stats.js'
import { registerRoomSockets } from './sockets/room.js'
import sharingRouter from './routes/sharing.js'
import suggestRouter from './routes/suggest.js'

dotenv.config()

if (!process.env.JWT_SECRET || process.env.JWT_SECRET.length < 32) {
  console.error('JWT_SECRET is missing or too short. Use at least 32 random characters.')
  process.exit(1)
}

// Websites allowed to talk to this server. Set CLIENT_URL (comma-separated for several).
const allowedOrigins = (process.env.CLIENT_URL || 'http://localhost:5173')
  .split(',')
  .map((s) => s.trim().replace(/\/+$/, ''))
  .filter(Boolean)

process.on('unhandledRejection', (err) => console.error('Unhandled rejection:', err))

mongoose
  .connect(process.env.MONGO_URI)
  .then(() => console.log('MongoDB connected'))
  .catch((err) => console.error('MongoDB connection error:', err.message))

const app = express()
app.set('trust proxy', 1) // behind the host's proxy, so rate limits see real client addresses
app.use(cors({ origin: allowedOrigins }))
app.use(express.json())

app.use('/api/auth', authRouter)
app.use('/api/music', requireAuth, musicRouter)
app.use('/api/suggest', requireAuth, suggestRouter)
app.use('/api/rooms', roomsRouter)
app.use('/api/me', meRouter)
app.use('/api/sharing', sharingRouter)
app.use('/api/stats', statsRouter)
app.get('/api/health', (req, res) => res.json({ status: 'ok' }))
app.get('/', (req, res) => res.send('VibeSync API is running'))

const server = http.createServer(app)
const io = new Server(server, { cors: { origin: allowedOrigins } })
registerRoomSockets(io)

// Public channel: landing pages listen here for the live sign-up count (capped at 500 listeners)
const statsNs = io.of('/stats')
statsNs.use((socket, next) => (statsNs.sockets.size >= 500 ? next(new Error('busy')) : next()))
statsNs.on('connection', async (socket) => {
  try {
    socket.emit('users', { count: await userCount() })
  } catch {
    // the page falls back to the normal request
  }
})
setStatsEmitter((count) => statsNs.emit('users', { count }))

const PORT = process.env.PORT || 5000
server.listen(PORT, () => console.log(`Server running on port ${PORT}`))