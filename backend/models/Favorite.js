import mongoose from 'mongoose'
import { songSchema } from './songSchema.js'

const favoriteSchema = new mongoose.Schema(
  {
    userId: { type: String, required: true },
    key: { type: String, required: true }, // "provider:id"
    song: { type: songSchema, required: true },
  },
  { timestamps: { createdAt: true, updatedAt: false } }
)

favoriteSchema.index({ userId: 1, key: 1 }, { unique: true })
favoriteSchema.index({ userId: 1, createdAt: -1 })

export default mongoose.model('Favorite', favoriteSchema)