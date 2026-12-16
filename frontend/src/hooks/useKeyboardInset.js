import { useEffect, useState } from 'react'

// How much of the bottom of the screen the on-screen keyboard covers.
// iPhone Safari needs this; Android Chrome resizes the page by itself.
export function useKeyboardInset(active) {
  const [inset, setInset] = useState(0)

  useEffect(() => {
    const vv = window.visualViewport
    if (!active || !vv) return
    let frame = 0

    const update = () => {
      cancelAnimationFrame(frame)
      frame = requestAnimationFrame(() => {
        // pinch-zoom also shrinks the visual viewport, and that is not a keyboard
        const zoomed = vv.scale > 1.01
        setInset(zoomed ? 0 : Math.max(0, Math.round(window.innerHeight - vv.height - vv.offsetTop)))
      })
    }

    vv.addEventListener('resize', update)
    vv.addEventListener('scroll', update)
    return () => {
      cancelAnimationFrame(frame)
      vv.removeEventListener('resize', update)
      vv.removeEventListener('scroll', update)
      setInset(0)
    }
  }, [active])

  return active ? inset : 0
}