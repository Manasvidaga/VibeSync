import mongoose from 'mongoose'

// One artist or genre the person has shown interest in.
// `long` fades slowly, `recent` fades fast; both are as of the time `at`.
const entry = new mongoose.Schema(
  {
    key: String,
    name: String,
    gid: Number, // Deezer genre id (genres only)
    gids: [Number], // the artist's genres
    long: { type: Number, default: 0 },
    recent: { type: Number, default: 0 },
    at: Number,
  },
  { _id: false }
)

const schema = new mongoose.Schema(
  {
    userId: { type: String, required: true, unique: true },
    genres: { type: [entry], default: [] },
    artists: { type: [entry], default: [] },
    events: { type: Number, default: 0 },
    bootstrapped: { type: Boolean, default: false },
  },
  { timestamps: true }
)

schema.index({ 'artists.key': 1 })

export default mongoose.model('TasteProfile', schema)