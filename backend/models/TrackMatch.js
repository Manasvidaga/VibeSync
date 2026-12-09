import mongoose from 'mongoose'

const schema = new mongoose.Schema(
  {
    key: { type: String, required: true, unique: true },
    artist: String,
    title: String,
    videoId: String,
    thumb: String,
    ytTitle: String,
    channel: String,
    missingUntil: Date, // set when no playable video was found, so we don't retry for a while
  },
  { timestamps: true }
)

export default mongoose.model('TrackMatch', schema)