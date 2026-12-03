import mongoose from 'mongoose'

const roomSchema = new mongoose.Schema(
  {
    code: { type: String, required: true, unique: true },
    hostId: { type: String, required: true },
    hostName: { type: String, required: true },
    isPrivate: { type: Boolean, default: true },
  },
  { timestamps: true }
)

export default mongoose.model('Room', roomSchema)