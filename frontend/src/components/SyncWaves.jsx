const LENGTH = 150
const WIDTH = 600
const HEIGHT = 200

function wavePath() {
  let d = ''
  for (let x = -LENGTH; x <= WIDTH + LENGTH; x += 5) {
    const y = HEIGHT / 2 + 52 * Math.sin((x / LENGTH) * Math.PI * 2)
    d += `${d ? 'L' : 'M'}${x} ${y.toFixed(1)} `
  }
  return d
}

const PATH = wavePath()

export default function SyncWaves({ className = '' }) {
  return (
    <svg
      viewBox={`0 0 ${WIDTH} ${HEIGHT}`}
      role="img"
      aria-label="Two sound waves sliding into alignment"
      className={className}
    >
      <path
        d={PATH}
        fill="none"
        stroke="var(--color-pulse)"
        strokeWidth="6"
        strokeLinecap="round"
        strokeLinejoin="round"
        className="wave-scroll"
      />
      <g className="wave-lock" style={{ mixBlendMode: 'screen' }}>
        <path
          d={PATH}
          fill="none"
          stroke="var(--color-sync)"
          strokeWidth="6"
          strokeLinecap="round"
          strokeLinejoin="round"
          className="wave-scroll"
        />
      </g>
    </svg>
  )
}