import { useEffect, useRef } from 'react'

export function usePresence(report, connected) {
  const reportRef = useRef(report)
  useEffect(() => {
    reportRef.current = report
  })

  useEffect(() => {
    if (!connected) return
    let last = null
    let timer

    const check = () => {
      const next =
        document.visibilityState === 'visible' && document.hasFocus() ? 'online' : 'active'
      if (next === last) return
      last = next
      reportRef.current(next)
    }

    // Wait briefly, as focus can bounce (e.g. when clicking into an embedded player)
    const schedule = () => {
      clearTimeout(timer)
      timer = setTimeout(check, 250)
    }

    check()
    window.addEventListener('focus', schedule)
    window.addEventListener('blur', schedule)
    document.addEventListener('visibilitychange', schedule)
    return () => {
      clearTimeout(timer)
      window.removeEventListener('focus', schedule)
      window.removeEventListener('blur', schedule)
      document.removeEventListener('visibilitychange', schedule)
    }
  }, [connected])
}