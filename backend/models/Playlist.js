import mongoose from 'mongoose'
import { songSchema } from './songSchema.js'

const playlistSchema = new mongoose.Schema(
  {
    userId: { type: String, required: true },
    name: { type: String, required: true, trim: true, maxlength: 60 },
    songs: { type: [songSchema], default: [] },
    sharedWith: { type: [String], default: [] }, // lower-case emails
    shareToken: { type: String, default: null }, // random token for the share link
  },
  { timestamps: true }
)

playlistSchema.index({ userId: 1, updatedAt: -1 })
playlistSchema.index({ sharedWith: 1 })
playlistSchema.index(
  { shareToken: 1 },
  { unique: true, partialFilterExpression: { shareToken: { $type: 'string' } } }
)

export default mongoose.model('Playlist', playlistSchema)