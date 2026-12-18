// Is this message nothing but one to three emoji? If so, returns them as a list
// (each item is one emoji, even multi-part ones like 👍🏽 or 👨‍👩‍👧). Otherwise null.
const segmenter =
  typeof Intl !== 'undefined' && Intl.Segmenter
    ? new Intl.Segmenter(undefined, { granularity: 'grapheme' })
    : null

const PICTO = /\p{Extended_Pictographic}/u
const TEXT_SYMBOLS = new Set([0xa9, 0xae, 0x2122]) // ©, ®, ™ are not emoji messages

export function emojiOnly(text, max = 3) {
  const t = String(text || '').trim()
  if (!t || t.length > 48) return null
  const parts = segmenter ? [...segmenter.segment(t)].map((s) => s.segment) : Array.from(t)
  const items = parts.filter((p) => p.trim() !== '')
  if (items.length === 0 || items.length > max) return null
  for (const p of items) {
    if (!PICTO.test(p)) return null
    if (TEXT_SYMBOLS.has(p.codePointAt(0))) return null
  }
  return items
}

// "😂" -> "1f602", "❤️" -> "2764_fe0f" (the name Google's animated emoji files use)
export const emojiCode = (emoji) =>
  Array.from(emoji)
    .map((c) => c.codePointAt(0).toString(16))
    .join('_')