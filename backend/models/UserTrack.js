import mongoose from 'mongoose'

const schema = new mongoose.Schema(
  {
    userId: { type: String, required: true },
    key: { type: String, required: true }, // "artist|title", normalised
    artist: String,
    title: String,
    genres: { type: [String], default: [] },
    plays: { type: Number, default: 0 },
    completes: { type: Number, default: 0 },
    skips: { type: Number, default: 0 },
    adds: { type: Number, default: 0 },
    likes: { type: Number, default: 0 }, // 1 while the song is in their favourites
    listenSec: { type: Number, default: 0 },
    lastPlayedAt: Date,
    lastSkippedAt: Date,
  },
  { timestamps: true }
)

schema.index({ userId: 1, key: 1 }, { unique: true })
schema.index({ userId: 1, lastPlayedAt: -1 })
// forget songs nobody has touched for about seven months
schema.index({ updatedAt: 1 }, { expireAfterSeconds: 60 * 60 * 24 * 200 })

export default mongoose.model('UserTrack', schema)