import mongoose from 'mongoose'

const roomSchema = new mongoose.Schema(
  {
    code: { type: String, required: true, unique: true },
    hostId: { type: String, required: true },
    hostName: { type: String, required: true },
    hostToken: { type: String },
    isPrivate: { type: Boolean, default: true },
    controlMode: { type: String, enum: ['everyone', 'host'], default: 'everyone' },
  },
  { timestamps: true }
)

export default mongoose.model('Room', roomSchema)