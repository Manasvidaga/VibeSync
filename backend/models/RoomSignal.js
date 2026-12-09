import mongoose from 'mongoose'

const schema = new mongoose.Schema(
  {
    roomCode: { type: String, required: true },
    key: { type: String, required: true }, // "artist|title", normalised
    artist: String,
    title: String,
    plays: { type: Number, default: 0 },
    adds: { type: Number, default: 0 },
    voters: { type: [String], default: [] },
    lastPlayedAt: Date,
  },
  { timestamps: true }
)

schema.index({ roomCode: 1, key: 1 }, { unique: true })
// forget rooms nobody touched for six months
schema.index({ updatedAt: 1 }, { expireAfterSeconds: 60 * 60 * 24 * 180 })

export default mongoose.model('RoomSignal', schema)