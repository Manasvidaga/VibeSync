import express from 'express'
import cors from 'cors'
import http from 'http'
import mongoose from 'mongoose'
import { Server } from 'socket.io'
import dotenv from 'dotenv'
import authRouter from './routes/auth.js'
import musicRouter from './routes/music.js'
import roomsRouter from './routes/rooms.js'
import { requireAuth } from './lib/auth.js'
import { registerRoomSockets } from './sockets/room.js'
import meRouter from './routes/me.js'

dotenv.config()

if (!process.env.JWT_SECRET || process.env.JWT_SECRET.length < 32) {
  console.error('JWT_SECRET is missing or too short. Use at least 32 random characters in backend/.env')
  process.exit(1)
}

mongoose
  .connect(process.env.MONGO_URI)
  .then(() => console.log('MongoDB connected'))
  .catch((err) => console.error('MongoDB connection error:', err.message))

const app = express()
app.use(cors({ origin: 'http://localhost:5173' }))
app.use(express.json())

app.use('/api/auth', authRouter)
app.use('/api/music', requireAuth, musicRouter)
app.use('/api/rooms', roomsRouter)
app.use('/api/me', meRouter)
app.get('/api/health', (req, res) => res.json({ status: 'ok' }))

const server = http.createServer(app)
const io = new Server(server, {
  cors: { origin: 'http://localhost:5173' },
})
registerRoomSockets(io)

const PORT = process.env.PORT || 5000
server.listen(PORT, () => console.log(`Server running on port ${PORT}`))