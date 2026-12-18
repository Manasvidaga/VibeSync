const DAY = 86400000
const HL_LONG = 60 * DAY // long-term taste halves every 60 days
const HL_RECENT = 5 * DAY // recent taste halves every 5 days

const half = (v, dt, hl) => v * Math.pow(0.5, Math.max(0, dt) / hl)
const clamp = (n, lo, hi) => Math.max(lo, Math.min(hi, n))

// An entry's two scores, faded up to `now`
export function decayed(e, now = Date.now()) {
  const dt = now - (e.at || now)
  return { long: half(e.long || 0, dt, HL_LONG), recent: half(e.recent || 0, dt, HL_RECENT) }
}

// Add (or subtract) interest in an artist or genre
export function addWeight(list, key, name, amount, extra = {}, now = Date.now()) {
  if (!key || !amount) return
  let e = list.find((x) => x.key === key)
  if (!e) {
    e = { key, name, long: 0, recent: 0, at: now }
    list.push(e)
  }
  const d = decayed(e, now)
  e.long = clamp(d.long + amount, -3, 300)
  e.recent = clamp(d.recent + amount, -3, 300)
  e.at = now
  e.name = name || e.name
  if (extra.gid) e.gid = extra.gid
  if (extra.gids?.length) e.gids = extra.gids.slice(0, 3)
}

// Keep only the strongest `max` entries
export function prune(list, max) {
  if (list.length <= max) return list
  const now = Date.now()
  return list
    .map((e) => {
      const d = decayed(e, now)
      return { e, s: Math.abs(d.long) + Math.abs(d.recent) }
    })
    .sort((a, b) => b.s - a.s)
    .slice(0, max)
    .map((x) => x.e)
}

// Turns a list into key -> { score 0..1 }, blending long-term and recent interest.
// Interest in something new rises fast; old favourites fade slowly.
export function vector(list = [], now = Date.now()) {
  const rows = (list || []).map((e) => ({ e, ...decayed(e, now) }))
  const maxLong = Math.max(1, ...rows.map((r) => r.long))
  const maxRecent = Math.max(1, ...rows.map((r) => r.recent))
  const out = new Map()
  for (const r of rows) {
    const score =
      0.55 * (Math.max(0, r.long) / maxLong) + 0.45 * (Math.max(0, r.recent) / maxRecent)
    out.set(r.e.key, {
      key: r.e.key,
      name: r.e.name,
      gid: r.e.gid,
      gids: r.e.gids,
      score,
      disliked: r.long <= -1.5,
    })
  }
  return out
}

// Averages several people's vectors (for a room). `weights` lets someone count double.
export function blend(vecs, weights) {
  const out = new Map()
  let total = 0
  vecs.forEach((v, i) => {
    const w = weights[i] ?? 1
    total += w
    for (const [k, e] of v) {
      const cur = out.get(k) || {
        key: k,
        name: e.name,
        gid: e.gid,
        gids: e.gids,
        score: 0,
        disliked: false,
      }
      cur.score += e.score * w
      cur.disliked = cur.disliked || e.disliked
      cur.gid = cur.gid ?? e.gid
      cur.gids = cur.gids ?? e.gids
      out.set(k, cur)
    }
  })
  for (const e of out.values()) e.score = total ? e.score / total : 0
  return out
}

export const top = (vec, n) =>
  [...vec.values()]
    .filter((e) => e.score > 0 && !e.disliked)
    .sort((a, b) => b.score - a.score)
    .slice(0, n)