import Counter from '../models/Counter.js'
import User from '../models/User.js'

let emit = () => {}
export const setStatsEmitter = (fn) => {
  emit = fn
}

// Short cache so busy landing pages don't hammer the database
let cache = { at: 0, users: 0, visits: 0 }

async function refresh() {
  const [users, row] = await Promise.all([
    User.countDocuments(),
    Counter.findOne({ key: 'visits' }).lean(),
  ])
  cache = { at: Date.now(), users, visits: row?.value ?? 0 }
}

export async function getStats() {
  if (Date.now() - cache.at > 10_000) await refresh()
  return { users: cache.users, visits: cache.visits }
}

// Called after someone registers: refresh the numbers and push them to every open landing page
export async function announceNewUser() {
  try {
    await refresh()
    emit({ users: cache.users, visits: cache.visits })
  } catch (err) {
    console.error('Announcing new user failed:', err.message)
  }
}

// Adds one visit and pushes the new numbers to every open landing page
export async function recordVisit() {
  const { users } = await getStats()
  const row = await Counter.findOneAndUpdate(
    { key: 'visits' },
    { $inc: { value: 1 } },
    { upsert: true, returnDocument: 'after' }
  ).lean()
  cache = { ...cache, visits: row.value }
  const stats = { users, visits: row.value }
  emit(stats)
  return stats
}