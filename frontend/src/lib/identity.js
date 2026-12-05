export function getIdentity() {
  let userId = localStorage.getItem('together:userId')
  if (!userId) {
    userId = crypto.randomUUID()
    localStorage.setItem('together:userId', userId)
  }
  return { userId, name: localStorage.getItem('together:name') || '' }
}

export function saveName(name) {
  localStorage.setItem('together:name', name)
}

// Only the browser that created a room holds its host token
export function saveHostToken(code, token) {
  localStorage.setItem(`together:hostToken:${code}`, token)
}

export function getHostToken(code) {
  return localStorage.getItem(`together:hostToken:${code}`) || ''
}