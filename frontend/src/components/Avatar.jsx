const COLORS = ['#ff5d8f', '#4cd7f6', '#ffd166', '#b69cff', '#7ee8b0', '#ff9f6b']

const hash = (s) => [...s].reduce((acc, ch) => (acc * 31 + ch.charCodeAt(0)) >>> 0, 7)

export default function Avatar({ name = '?', size = 32, className = '' }) {
  const color = COLORS[hash(name) % COLORS.length]
  return (
    <span
      aria-hidden="true"
      style={{ width: size, height: size, background: color, fontSize: size * 0.42 }}
      className={`inline-flex shrink-0 items-center justify-center rounded-full font-display font-extrabold text-night ${className}`}
    >
      {name.trim().charAt(0).toUpperCase() || '?'}
    </span>
  )
}