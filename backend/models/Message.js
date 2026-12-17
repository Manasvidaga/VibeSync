import mongoose from 'mongoose'

const reactionSchema = new mongoose.Schema(
  { emoji: String, userId: String },
  { _id: false }
)

const messageSchema = new mongoose.Schema(
  {
    roomCode: { type: String, required: true, index: true },
    userId: { type: String, required: true },
    name: { type: String, required: true },
    text: { type: String, required: true, maxlength: 500 },
    editedAt: Date,
    replyTo: { messageId: String, name: String, text: String },
    reactions: { type: [reactionSchema], default: [] },
  },
  { timestamps: { createdAt: true, updatedAt: false } }
)

export default mongoose.model('Message', messageSchema)