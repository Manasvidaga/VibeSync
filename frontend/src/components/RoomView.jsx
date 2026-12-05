import { useState } from 'react'
import { Link } from 'react-router-dom'
import ChatPanel from './ChatPanel'
import MusicPanel from './MusicPanel'
import QueuePanel from './QueuePanel'
import ReactionLayer from './ReactionLayer'
import SyncedPlayer from './SyncedPlayer'
import { useRoomSync } from '../hooks/useRoomSync'
import { getIdentity, getHostToken } from '../lib/identity'

export default function RoomView({ roomCode, name }) {
  const [userId] = useState(() => getIdentity().userId)
  const [hostToken] = useState(() => getHostToken(roomCode))
  const [copied, setCopied] = useState(false)
  const {
    connected,
    error,
    kicked,
    isHost,
    participants,
    playback,
    notices,
    messages,
    reactions,
    getOffset,
    actions,
  } = useRoomSync({ code: roomCode, userId, name, hostToken })

  const hostOnly = playback?.controlMode === 'host'
  const canControl = isHost || !hostOnly

  const copyLink = async () => {
    await navigator.clipboard.writeText(`${window.location.origin}/room/${roomCode}`)
    setCopied(true)
    setTimeout(() => setCopied(false), 2000)
  }

  const kick = (p) => {
    if (window.confirm(`Remove ${p.name} from the room?`)) actions.kick(p.userId)
  }

  if (kicked) {
    return (
      <div className="flex min-h-screen flex-col items-center justify-center gap-4 bg-zinc-900 text-white">
        <p className="text-xl">The host removed you from this room.</p>
        <Link to="/" className="rounded-lg bg-emerald-500 px-5 py-2 font-semibold text-black">
          Back home
        </Link>
      </div>
    )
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
            <span
              key={p.userId}
              className="flex items-center gap-2 rounded-full bg-zinc-800 px-3 py-1 text-sm"
            >
              {p.name}
              {p.userId === userId && ' (you)'}
              {p.isHost && ' · host'}
              {isHost && p.userId !== userId && (
                <button
                  onClick={() => kick(p)}
                  aria-label={`Remove ${p.name}`}
                  className="text-zinc-500 hover:text-red-400"
                >
                  ✕
                </button>
              )}
            </span>
          ))}
        </div>

        {isHost ? (
          <div className="flex flex-wrap items-center gap-2 text-sm">
            <span className="text-zinc-400">Who controls playback:</span>
            {[
              ['everyone', 'Everyone'],
              ['host', 'Only me'],
            ].map(([mode, label]) => (
              <button
                key={mode}
                onClick={() => actions.setControlMode(mode)}
                className={`rounded-full px-3 py-1 font-medium ${
                  (playback?.controlMode ?? 'everyone') === mode
                    ? 'bg-emerald-500 text-black'
                    : 'bg-zinc-800 text-zinc-300 hover:bg-zinc-700'
                }`}
              >
                {label}
              </button>
            ))}
          </div>
        ) : (
          hostOnly && (
            <p className="text-sm text-amber-400">
              Only the host can control playback right now. You can still add songs to the queue.
            </p>
          )
        )}

        <SyncedPlayer
          playback={playback}
          getOffset={getOffset}
          canControl={canControl}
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
          isHost={isHost}
          onSend={actions.sendMessage}
          onReact={actions.sendReaction}
          onDelete={actions.deleteMessage}
        />

        <QueuePanel
          queue={playback?.queue ?? []}
          canControl={canControl}
          onRemove={actions.removeFromQueue}
          onMove={actions.moveInQueue}
        />

        <MusicPanel
          canControl={canControl}
          onPlayNow={actions.playNow}
          onAddToQueue={actions.addToQueue}
        />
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