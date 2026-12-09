import RoomSignal from '../../models/RoomSignal.js'
import { identify } from './identify.js'
import { trackKey } from './parse.js'

async function describe(song) {
  const c = await identify(song)
  return { key: trackKey(c.artist, c.track), artist: c.artist, title: c.track, ok: Boolean(c.artist && c.track) }
}

export async function recordRoomPlay(roomCode, song) {
  try {
    const { key, artist, title, ok } = await describe(song)
    if (!ok) return
    await RoomSignal.updateOne(
      { roomCode, key },
      { $setOnInsert: { artist, title }, $inc: { plays: 1 }, $set: { lastPlayedAt: new Date() } },
      { upsert: true }
    )
  } catch (err) {
    console.error('Saving room play failed:', err.message)
  }
}

export async function recordRoomAdd(roomCode, song) {
  try {
    const { key, artist, title, ok } = await describe(song)
    if (!ok) return
    await RoomSignal.updateOne(
      { roomCode, key },
      { $setOnInsert: { artist, title }, $inc: { adds: 1 } },
      { upsert: true }
    )
  } catch (err) {
    console.error('Saving room add failed:', err.message)
  }
}

// Each person can vote once per song; voting again removes the vote
export async function toggleVote(roomCode, userId, rec) {
  const base = { roomCode, key: rec.key }
  const already = await RoomSignal.exists({ ...base, voters: userId })
  if (already) {
    await RoomSignal.updateOne(base, { $pull: { voters: userId } })
  } else {
    await RoomSignal.updateOne(
      base,
      { $setOnInsert: { artist: rec.artist, title: rec.title }, $addToSet: { voters: userId } },
      { upsert: true }
    )
  }
  const doc = await RoomSignal.findOne(base).select('voters').lean()
  return { votes: doc?.voters.length ?? 0, voted: !already }
}