const COLORS = ['#f3c9a8', '#ffd9c7', '#ecd2d9', '#e8b89a', '#cfdcbd', '#f0d58a']

const hash = (s) => [...s].reduce((acc, ch) => (acc * 31 + ch.charCodeAt(0)) >>> 0, 7)

export default function Avatar({ name = '?', size = 32, className = '' }) {
  const color = COLORS[hash(name) % COLORS.length]
  return (
    <span
      aria-hidden="true"
      style={{ width: size, height: size, background: color, fontSize: size * 0.42, color: '#2a1d22' }}
      className={`inline-flex shrink-0 items-center justify-center rounded-full font-display font-extrabold ${className}`}
    >
      {name.trim().charAt(0).toUpperCase() || '?'}
    </span>
  )
}