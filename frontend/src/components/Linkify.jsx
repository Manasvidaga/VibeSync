const URL_RE = /(https?:\/\/[^\s<>"']+)/g

// Turns web addresses in plain text into safe links (http and https only)
export default function Linkify({ text }) {
  const parts = String(text).split(URL_RE)
  return (
    <>
      {parts.map((part, i) => {
        if (i % 2 === 0) return part
        const m = part.match(/^(.*?)([.,!?;:)\]]*)$/)
        return (
          <span key={i}>
            <a
              href={m[1]}
              target="_blank"
              rel="noopener noreferrer nofollow"
              className="break-all underline underline-offset-2"
            >
              {m[1]}
            </a>
            {m[2]}
          </span>
        )
      })}
    </>
  )
}