import { Link } from 'react-router-dom'
import { useState } from 'react'
import ChatPanel from './ChatPanel'
import ControlPanel from './ControlPanel'
import LibraryPanel from './LibraryPanel'
import MusicPanel from './MusicPanel'
import PlaylistPanel from './PlaylistPanel'
import QueuePanel from './QueuePanel'
import ReactionLayer from './ReactionLayer'
import SyncedPlayer from './SyncedPlayer'
import { useAuth } from '../hooks/useAuth'
import { useFavorites } from '../hooks/useFavorites'
import { usePlaylists } from '../hooks/usePlaylists'
import { useRoomSync } from '../hooks/useRoomSync'
import { songKey } from '../lib/songs'

export default function RoomView({ roomCode }) {
  const { user, logout } = useAuth()
  const userId = user.id
  const [copied, setCopied] = useState(false)
  const { favorites, keys: favoriteKeys, toggle: toggleFavorite } = useFavorites()
  const playlistManager = usePlaylists()
  const {
    connected,
    error,
    kicked,
    sessionExpired,
    isHost,
    participants,
    playback,
    notices,
    messages,
    reactions,
    getOffset,
    actions,
  } = useRoomSync({ code: roomCode, userId })

  const me = participants.find((p) => p.userId === userId)
  const hostOnly = playback?.controlMode === 'host'
  const canControl = isHost || !hostOnly || Boolean(me?.granted)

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

  if (sessionExpired) {
    return (
      <div className="flex min-h-screen flex-col items-center justify-center gap-4 bg-zinc-900 text-white">
        <p className="text-xl">Your session expired. Please log in again.</p>
        <button
          onClick={logout}
          className="rounded-lg bg-emerald-500 px-5 py-2 font-semibold text-black"
        >
          Log in
        </button>
      </div>
    )
  }

  const current = playback?.song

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

        {isHost &&
          participants
            .filter((p) => p.requested)
            .map((p) => (
              <div
                key={p.userId}
                className="flex items-center justify-between gap-3 rounded-lg border border-amber-500/40 bg-amber-500/10 p-3 text-sm"
              >
                <p>
                  ✋ <strong>{p.name}</strong> is asking for playback control
                </p>
                <div className="flex gap-2">
                  <button
                    onClick={() => actions.grantControl(p.userId)}
                    className="rounded-lg bg-emerald-500 px-3 py-1 font-semibold text-black hover:bg-emerald-400"
                  >
                    Allow
                  </button>
                  <button
                    onClick={() => actions.denyControl(p.userId)}
                    className="rounded-lg bg-zinc-700 px-3 py-1 hover:bg-zinc-600"
                  >
                    Decline
                  </button>
                </div>
              </div>
            ))}

        <div className="flex flex-wrap gap-2">
          {participants.map((p) => (
            <span
              key={p.userId}
              className="flex items-center gap-2 rounded-full bg-zinc-800 px-3 py-1 text-sm"
            >
              {p.name}
              {p.userId === userId && ' (you)'}
              {p.isHost && ' · host'}
              {hostOnly && p.granted && <span title="Can control playback">🎛️</span>}
              {p.requested && <span title="Asking for control">✋</span>}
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

        {isHost && (
          <ControlPanel
            participants={participants}
            userId={userId}
            controlMode={playback?.controlMode}
            onSetMode={actions.setControlMode}
            onGrant={actions.grantControl}
            onRevoke={actions.revokeControl}
            onDeny={actions.denyControl}
          />
        )}

        {!isHost && hostOnly && (
          <div className="flex flex-wrap items-center justify-between gap-3 rounded-lg bg-zinc-800 p-3 text-sm">
            {me?.granted ? (
              <p className="text-emerald-400">The host gave you playback control. 🎛️</p>
            ) : (
              <>
                <p className="text-amber-400">
                  Only the host and people they allow can control playback. You can still add songs
                  to the queue.
                </p>
                {me?.requested ? (
                  <span className="text-zinc-400">Request sent ✓ waiting for the host</span>
                ) : (
                  <button
                    onClick={actions.requestControl}
                    className="rounded-lg bg-emerald-500 px-3 py-1 font-semibold text-black hover:bg-emerald-400"
                  >
                    ✋ Ask for control
                  </button>
                )}
              </>
            )}
          </div>
        )}

        <SyncedPlayer
          playback={playback}
          getOffset={getOffset}
          canControl={canControl}
          isFavorite={current ? favoriteKeys.has(songKey(current)) : false}
          onToggleFavorite={toggleFavorite}
          playlistTools={playlistManager.tools}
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
          favoriteKeys={favoriteKeys}
          onToggleFavorite={toggleFavorite}
          onPlayNow={actions.playNow}
          onAddToQueue={actions.addToQueue}
          playlistTools={playlistManager.tools}
        />

        <PlaylistPanel
          manager={playlistManager}
          nowPlaying={current}
          queue={playback?.queue ?? []}
          canControl={canControl}
          favoriteKeys={favoriteKeys}
          onToggleFavorite={toggleFavorite}
          onPlayNow={actions.playNow}
          onAddToQueue={actions.addToQueue}
          onAddManyToQueue={actions.addManyToQueue}
        />

        <LibraryPanel
          favorites={favorites}
          favoriteKeys={favoriteKeys}
          onToggleFavorite={toggleFavorite}
          canControl={canControl}
          onPlayNow={actions.playNow}
          onAddToQueue={actions.addToQueue}
          playlistTools={playlistManager.tools}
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