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