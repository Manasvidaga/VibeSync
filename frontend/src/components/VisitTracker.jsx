import { useEffect } from 'react'
import { api } from '../lib/api'

const SESSION_KEY = 'vibesync:visitCounted'
const ID_KEY = 'vibesync:visitorId'

// A random ID kept in this browser, so people sharing one network aren't counted as one
function visitorId() {
  try {
    let id = localStorage.getItem(ID_KEY)
    if (!id) {
      id = crypto.randomUUID()
      localStorage.setItem(ID_KEY, id)
    }
    return id
  } catch {
    return null
  }
}

export default function VisitTracker() {
  useEffect(() => {
    try {
      if (sessionStorage.getItem(SESSION_KEY) === '1') return
      sessionStorage.setItem(SESSION_KEY, '1')
    } catch {
      return // storage unavailable, so we can't tell sessions apart and skip counting
    }
    api.post('/stats/visit', { vid: visitorId() }).catch(() => {})
  }, [])

  return null
}