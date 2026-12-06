import mongoose from 'mongoose'

const visitSchema = new mongoose.Schema({
  userId: { type: String, required: true },
  roomCode: { type: String, required: true },
  lastVisitedAt: { type: Date, default: Date.now },
})

visitSchema.index({ userId: 1, roomCode: 1 }, { unique: true })
visitSchema.index({ userId: 1, lastVisitedAt: -1 })

export default mongoose.model('RoomVisit', visitSchema)