const KEYWORDS = [
  [
    'romantic',
    /\b(love|loves|heart|kiss|romance|forever|together|pyaar|ishq|dil)\b/i,
  ],
  [
    'sad',
    /\b(sad|cry|crying|tears|alone|goodbye|broken|lonely|pain|bewafa|judaa)\b/i,
  ],
  [
    'energetic',
    /\b(party|dance|fire|wild|jump|power|dj|club)\b/i,
  ],
  [
    'happy',
    /\b(happy|sunshine|smile|joy|celebrate|good day)\b/i,
  ],
  [
    'relaxing',
    /\b(chill|relax|rain|calm|sleep|dream|slow|acoustic|lofi|lo-fi)\b/i,
  ],
]

// Deezer does not provide mood tags.
// We estimate mood from title words and tempo.

export function classify({
  title = '',
  bpm = 0,
  genre = null,
}) {
  let mood =
    KEYWORDS.find(([, re]) => re.test(title))?.[0] ?? null

  if (!mood && bpm >= 125) {
    mood = 'energetic'
  }

  if (!mood && bpm > 0 && bpm < 90) {
    mood = 'relaxing'
  }

  return {
    mood,
    genre,
  }
}