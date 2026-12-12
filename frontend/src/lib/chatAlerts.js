const KEY = 'vibesync:chatAlerts'

export const alertsOn = () => {
  try {
    return localStorage.getItem(KEY) !== 'off'
  } catch {
    return true
  }
}

export const saveAlerts = (on) => {
  try {
    localStorage.setItem(KEY, on ? 'on' : 'off')
  } catch {
    // storage unavailable, the choice just won't be remembered
  }
}

// A system notification, only while this tab is in the background and the person allowed it
export function notifyDesktop(msg) {
  if (!alertsOn() || typeof Notification === 'undefined') return
  if (Notification.permission !== 'granted' || !document.hidden) return
  try {
    const n = new Notification(`${msg.name} on VibeSync`, {
      body: String(msg.text).slice(0, 140),
      tag: 'vibesync-chat',
      icon: '/favicon.svg',
    })
    n.onclick = () => {
      window.focus()
      n.close()
    }
  } catch {
    // some browsers only allow notifications through a service worker
  }
}