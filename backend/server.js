import express from 'express'
import cors from 'cors'
import http from 'http'
import mongoose from 'mongoose'
import { Server } from 'socket.io'
import dotenv from 'dotenv'
import musicRouter from './routes/music.js'
import roomsRouter from './routes/rooms.js'
import { registerRoomSockets } from './sockets/room.js'

dotenv.config()

mongoose
  .connect(process.env.MONGO_URI)
  .then(() => console.log('MongoDB connected'))
  .catch((err) => console.error('MongoDB connection error:', err.message))

const app = express()
app.use(cors({ origin: 'http://localhost:5173' }))
app.use(express.json())

app.use('/api/music', musicRouter)
app.use('/api/rooms', roomsRouter)
app.get('/api/health', (req, res) => res.json({ status: 'ok' }))

const server = http.createServer(app)
const io = new Server(server, {
  cors: { origin: 'http://localhost:5173' },
})
registerRoomSockets(io)

const PORT = process.env.PORT || 5000
server.listen(PORT, () => console.log(`Server running on port ${PORT}`))