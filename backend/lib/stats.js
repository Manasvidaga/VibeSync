import User from '../models/User.js'

let emitCount = () => {}
let cached = { at: 0, count: 0 }

export const setStatsEmitter = (fn) => {
  emitCount = fn
}

// Short cache so busy landing pages don't hammer the database
export async function userCount() {
  if (Date.now() - cached.at < 10_000) return cached.count
  cached = { at: Date.now(), count: await User.countDocuments() }
  return cached.count
}

// Called after someone registers: refresh the number and push it to every open landing page
export async function announceNewUser() {
  try {
    cached = { at: Date.now(), count: await User.countDocuments() }
    emitCount(cached.count)
  } catch (err) {
    console.error('Announcing new user failed:', err.message)
  }
}