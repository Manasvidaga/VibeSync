import mongoose from 'mongoose'

// The song fields we store, matching what the player needs
export const songSchema = new mongoose.Schema(
  {
    id: String,
    provider: String,
    videoId: String,
    audio: String,
    title: String,
    artist: String,
    album: String,
    artwork: String,
    duration: Number,
  },
  { _id: false }
)