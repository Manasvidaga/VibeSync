import mongoose from 'mongoose'
import { songSchema } from './songSchema.js'

const playlistSchema = new mongoose.Schema(
  {
    userId: { type: String, required: true },
    name: { type: String, required: true, trim: true, maxlength: 60 },
    songs: { type: [songSchema], default: [] },
  },
  { timestamps: true }
)

playlistSchema.index({ userId: 1, updatedAt: -1 })

export default mongoose.model('Playlist', playlistSchema)