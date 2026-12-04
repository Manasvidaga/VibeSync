import mongoose from 'mongoose'

const messageSchema = new mongoose.Schema(
  {
    roomCode: { type: String, required: true, index: true },
    userId: { type: String, required: true },
    name: { type: String, required: true },
    text: { type: String, required: true, maxlength: 500 },
  },
  { timestamps: { createdAt: true, updatedAt: false } }
)

export default mongoose.model('Message', messageSchema)