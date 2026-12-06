import mongoose from 'mongoose'
import { songSchema } from './songSchema.js'

const historySchema = new mongoose.Schema({
  userId: { type: String, required: true },
  roomCode: { type: String },
  key: { type: String, required: true },
  song: { type: songSchema, required: true },
  // MongoDB deletes entries automatically after 90 days
  playedAt: { type: Date, default: Date.now, expires: 60 * 60 * 24 * 90 },
})

historySchema.index({ userId: 1, playedAt: -1 })

export default mongoose.model('ListeningHistory', historySchema)