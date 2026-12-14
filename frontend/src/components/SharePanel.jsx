import { useEffect, useState } from 'react'
import { api } from '../lib/api'
import { input } from '../lib/ui'

const softBtn =
  'rounded-lg bg-raised px-3 py-1.5 text-sm font-medium transition hover:bg-line disabled:opacity-40'

export default function SharePanel({ playlistId, name }) {
  const [people, setPeople] = useState([])
  const [token, setToken] = useState(null)
  const [status, setStatus] = useState('loading') // loading | ready | error
  const [email, setEmail] = useState('')
  const [note, setNote] = useState(null) // { text, bad }
  const [copied, setCopied] = useState(false)
  const [busy, setBusy] = useState(false)

  useEffect(() => {
    let cancelled = false
    api
      .get(`/sharing/mine/${playlistId}`)
      .then(({ data }) => {
        if (cancelled) return
        setPeople(data.people)
        setToken(data.link)
        setStatus('ready')
      })
      .catch(() => {
        if (!cancelled) setStatus('error')
      })
    return () => {
      cancelled = true
    }
  }, [playlistId])

  const link = token ? `${window.location.origin}/shared/${token}` : ''
  const say = (text, bad = false) => {
    setNote({ text, bad })
    setTimeout(() => setNote(null), 3500)
  }

  const addPerson = async (e) => {
    e.preventDefault()
    if (!email.trim() || busy) return
    setBusy(true)
    try {
      const { data } = await api.post(`/sharing/mine/${playlistId}/people`, { email })
      setPeople(data.people)
      setEmail('')
      say('Shared. They will see it under "Shared with me".')
    } catch (err) {
      say(err.response?.data?.error || "We couldn't share that.", true)
    } finally {
      setBusy(false)
    }
  }

  const removePerson = async (address) => {
    try {
      const { data } = await api.delete(
        `/sharing/mine/${playlistId}/people/${encodeURIComponent(address)}`
      )
      setPeople(data.people)
    } catch {
      say("We couldn't remove that person.", true)
    }
  }

  const makeLink = async () => {
    setBusy(true)
    try {
      const { data } = await api.post(`/sharing/mine/${playlistId}/link`)
      setToken(data.link)
    } catch {
      say("We couldn't create the link.", true)
    } finally {
      setBusy(false)
    }
  }

  const stopLink = async () => {
    try {
      await api.delete(`/sharing/mine/${playlistId}/link`)
      setToken(null)
      say('The link no longer works.')
    } catch {
      say("We couldn't stop the link.", true)
    }
  }

  const copyLink = async () => {
    try {
      await navigator.clipboard.writeText(link)
      setCopied(true)
      setTimeout(() => setCopied(false), 2000)
    } catch {
      say('Copy the link by hand: select it and press Ctrl+C.', true)
    }
  }

  const nativeShare = () => {
    navigator
      .share({ title: name, text: `Listen to "${name}" on VibeSync`, url: link })
      .catch(() => {}) // closing the share sheet isn't an error
  }

  if (status === 'loading') return <p className="text-sm text-fog">Loading sharing options…</p>
  if (status === 'error') return <p className="text-sm text-red-300">We couldn't load sharing options.</p>

  return (
    <div className="space-y-4 rounded-2xl bg-raised/50 p-3">
      <div>
        <p className="mb-2 text-sm font-semibold">Share with people</p>
        <form onSubmit={addPerson} className="flex gap-2">
          <input
            type="email"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            placeholder="Their email"
            aria-label="Their email"
            autoComplete="off"
            className={`${input} min-w-0 py-2 text-base sm:text-sm`}
          />
          <button disabled={busy} className="rounded-xl bg-pulse px-4 text-sm font-semibold text-night transition hover:brightness-110 disabled:opacity-50">
            Share
          </button>
        </form>
        <p className="mt-1.5 text-xs text-fog">
          They'll see this playlist under "Shared with me" when they log in with that email, even if
          they sign up later.
        </p>

        {people.length > 0 && (
          <ul className="mt-2 space-y-1">
            {people.map((p) => (
              <li key={p} className="flex items-center justify-between gap-2 text-sm">
                <span className="min-w-0 truncate">{p}</span>
                <button
                  onClick={() => removePerson(p)}
                  aria-label={`Stop sharing with ${p}`}
                  className="grid h-8 w-8 shrink-0 place-items-center rounded-lg text-fog transition hover:bg-raised hover:text-red-300"
                >
                  ✕
                </button>
              </li>
            ))}
          </ul>
        )}
      </div>

      <div>
        <p className="mb-2 text-sm font-semibold">Share with a link</p>
        {token ? (
          <div className="space-y-2">
            <input
              readOnly
              value={link}
              onFocus={(e) => e.target.select()}
              aria-label="Share link"
              className={`${input} py-2 text-base sm:text-sm`}
            />
            <div className="flex flex-wrap gap-2">
              <button onClick={copyLink} className={softBtn}>
                {copied ? 'Copied' : 'Copy link'}
              </button>
              {typeof navigator !== 'undefined' && navigator.share && (
                <button onClick={nativeShare} className={softBtn}>
                  Share…
                </button>
              )}
              <button onClick={stopLink} className={`${softBtn} hover:text-red-300`}>
                Stop link
              </button>
            </div>
            <p className="text-xs text-fog">
              Anyone who is logged in and has this link can listen and save a copy.
            </p>
          </div>
        ) : (
          <button onClick={makeLink} disabled={busy} className={softBtn}>
            Create a link
          </button>
        )}
      </div>

      {note && (
        <p role="status" className={`text-sm ${note.bad ? 'text-red-300' : 'text-sync'}`}>
          {note.text}
        </p>
      )}
    </div>
  )
}