import { useState } from 'react'
import { Link } from 'react-router-dom'
import ChatPanel from './ChatPanel'
import MusicPanel from './MusicPanel'
import QueuePanel from './QueuePanel'
import ReactionLayer from './ReactionLayer'
import SyncedPlayer from './SyncedPlayer'
import { useRoomSync } from '../hooks/useRoomSync'
import { getIdentity } from '../lib/identity'

export default function RoomView({ roomCode, name }) {
  const [userId] = useState(() => getIdentity().userId)
  const [copied, setCopied] = useState(false)
  const {
    connected,
    error,
    participants,
    hostId,
    playback,
    notices,
    messages,
    reactions,
    getOffset,
    actions,
  } = useRoomSync({ code: roomCode, userId, name })

  const copyLink = async () => {
    await navigator.clipboard.writeText(`${window.location.origin}/room/${roomCode}`)
    setCopied(true)
    setTimeout(() => setCopied(false), 2000)
  }

  return (
    <div className="min-h-screen bg-zinc-900 text-white">
      <header className="border-b border-zinc-800 p-4">
        <div className="mx-auto flex max-w-2xl items-center justify-between gap-4">
          <div>
            <Link to="/" className="text-xl font-bold">Together 🎧</Link>
            <p className="text-sm text-zinc-400">
              Room <span className="font-mono tracking-widest text-white">{roomCode}</span>
              <span className={`ml-2 ${connected ? 'text-emerald-400' : 'text-amber-400'}`}>
                {connected ? '● connected' : '● reconnecting...'}
              </span>
            </p>
          </div>
          <button
            onClick={copyLink}
            className="rounded-lg bg-zinc-800 px-4 py-2 text-sm font-medium hover:bg-zinc-700"
          >
            {copied ? 'Copied!' : 'Copy invite link'}
          </button>
        </div>
      </header>

      <main className="mx-auto max-w-2xl space-y-6 p-6">
        {error && <p className="text-red-400">{error}</p>}

        <div className="flex flex-wrap gap-2">
          {participants.map((p) => (
            <span key={p.userId} className="rounded-full bg-zinc-800 px-3 py-1 text-sm">
              {p.name}
              {p.userId === userId && ' (you)'}
              {p.userId === hostId && ' · host'}
            </span>
          ))}
        </div>

        <SyncedPlayer
          playback={playback}
          getOffset={getOffset}
          onPlay={actions.play}
          onPause={actions.pause}
          onSeek={actions.seek}
          onNext={actions.next}
          onPrev={actions.prev}
          onEnded={actions.ended}
        />

        <ChatPanel
          messages={messages}
          userId={userId}
          onSend={actions.sendMessage}
          onReact={actions.sendReaction}
        />

        <QueuePanel
          queue={playback?.queue ?? []}
          onRemove={actions.removeFromQueue}
          onMove={actions.moveInQueue}
        />

        <MusicPanel onPlayNow={actions.playNow} onAddToQueue={actions.addToQueue} />
      </main>

      <ReactionLayer reactions={reactions} />

      <div className="fixed right-4 top-4 z-50 space-y-2">
        {notices.map((n) => (
          <div key={n.id} className="rounded-lg bg-zinc-800 px-4 py-2 text-sm shadow-lg">
            {n.text}
          </div>
        ))}
      </div>
    </div>
  )
}   