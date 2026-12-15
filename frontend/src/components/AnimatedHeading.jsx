
import { useEffect, useState } from 'react'

export default function AnimatedHeading() {
  const firstLine = 'Different places.'
  const secondLine = 'One vibe.'

  const [firstText, setFirstText] = useState('')
  const [secondText, setSecondText] = useState('')
  const [showCursor, setShowCursor] = useState(true)

  useEffect(() => {
    let firstIndex = 0
    let secondIndex = 0
    let secondTimer
    let cursorTimer

    const firstTimer = setInterval(() => {
      firstIndex++
      setFirstText(firstLine.slice(0, firstIndex))

      if (firstIndex === firstLine.length) {
        clearInterval(firstTimer)

        setTimeout(() => {
          secondTimer = setInterval(() => {
            secondIndex++
            setSecondText(secondLine.slice(0, secondIndex))

            if (secondIndex === secondLine.length) {
              clearInterval(secondTimer)

              // Let the cursor blink for one more second
              cursorTimer = setTimeout(() => {
                setShowCursor(false)
              }, 1000)
            }
          }, 120)
        }, 350)
      }
    }, 110)

    return () => {
      clearInterval(firstTimer)
      clearInterval(secondTimer)
      clearTimeout(cursorTimer)
    }
  }, [])

  return (
    <h1 className="font-display text-5xl font-extrabold leading-[0.98] tracking-tight sm:text-6xl lg:text-7xl">
      {firstText}
      <br />
      <span className="text-pulse">{secondText}</span>
      {showCursor && (
        <span className="typing-cursor" aria-hidden="true" />
      )}
    </h1>
  )
}
