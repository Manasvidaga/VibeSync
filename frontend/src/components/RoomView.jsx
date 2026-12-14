import { useState } from 'react'
import { Link } from 'react-router-dom'
import Avatar from './Avatar'
import ChatDock from './ChatDock'
import LibraryPanel from './LibraryPanel'
import Logo from './Logo'
import MusicPanel from './MusicPanel'
import PeoplePanel from './PeoplePanel'
import PlaylistPanel from './PlaylistPanel'
import QueuePanel from './QueuePanel'
import ReactionBar from './ReactionBar'
import ReactionLayer from './ReactionLayer'
import SyncedPlayer from './SyncedPlayer'
import ThemeToggle from './ThemeToggle'
import { useAuth } from '../hooks/useAuth'
import { useFavorites } from '../hooks/useFavorites'
import { usePlaylists } from '../hooks/usePlaylists'
import { useRoomSync } from '../hooks/useRoomSync'
import { songKey } from '../lib/songs'
import { btnPrimary } from '../lib/ui'
import RecommendationPanel from './RecommendationPanel'
import { useRecommendations } from '../hooks/useRecommendations'

const TABS = [
  ['search', 'Search'],
  ['playlists', 'Playlists'],
  ['mine', 'My music'],
]

export default function RoomView({ roomCode }) {
  const { user, logout } = useAuth()
  const userId = user.id
  const [copied, setCopied] = useState(false)
  const [tab, setTab] = useState('search')
  const { favorites, keys: favoriteKeys, toggle: toggleFavorite } = useFavorites()
  const playlistManager = usePlaylists()
  const {
    connected,
    error,
    kicked,
    closed,
    sessionExpired,
    isHost,
    participants,
    playback,
    notices,
    messages,
    popups,
    typingNames,
    reactions,
    unread,
    clearUnread,
    getOffset,
    actions,
  } = useRoomSync({ code: roomCode, userId })

  const me = participants.find((p) => p.userId === userId)
  const hostOnly = playback?.controlMode === 'host'
  const canControl = isHost || !hostOnly || Boolean(me?.granted)
  const current = playback?.song
    const [recsOpen, setRecsOpen] = useState(() => {
    try {
      return localStorage.getItem('vibesync:recsOpen') === '1'
    } catch {
      return false
    }
  })
  const toggleRecs = () => {
    const next = !recsOpen
    setRecsOpen(next)
    try {
      localStorage.setItem('vibesync:recsOpen', next ? '1' : '0')
    } catch {
      // storage unavailable, the choice just won't be remembered
    }
  }
  const recs = useRecommendations(playback?.playId, recsOpen)

  const copyLink = async () => {
    await navigator.clipboard.writeText(`${window.location.origin}/room/${roomCode}`)
    setCopied(true)
    setTimeout(() => setCopied(false), 2000)
  }

  if (kicked || closed || sessionExpired) {
    return (
      <div className="flex min-h-screen flex-col items-center justify-center gap-5 px-6 text-center">
        <Logo />
        <h1 className="font-display text-3xl font-extrabold">
          {kicked
            ? 'The host removed you from this room'
            : closed
              ? 'The host closed this room'
              : 'Your session expired'}
        </h1>
        {kicked || closed ? (
          <Link to="/" className={btnPrimary}>
            Back to home
          </Link>
        ) : (
          <button onClick={logout} className={btnPrimary}>
            Log in again
          </button>
        )}
      </div>
    )
  }

  return (
    <div className="min-h-screen">
      <header className="sticky top-0 z-40 border-b border-line bg-night/85 backdrop-blur">
        <div className="mx-auto flex max-w-7xl items-center justify-between gap-3 px-4 py-3 sm:px-6">
          <Link to="/" aria-label="VibeSync home">
            <Logo />
          </Link>

          <div className="flex items-center gap-3">
            <span
              className={`hidden items-center gap-2 text-sm md:flex ${
                connected ? 'text-fog' : 'text-amber-300'
              }`}
            >
              <span className={`h-2 w-2 rounded-full ${connected ? 'bg-sync' : 'bg-amber-300'}`} />
              {connected ? 'Connected' : 'Reconnecting…'}
            </span>
            <button
              onClick={copyLink}
              className="flex items-center gap-2 rounded-xl bg-raised px-3 py-2 text-sm font-medium transition hover:bg-line"
            >
              <span className="font-display font-bold tracking-widest">{roomCode}</span>
              <span className="text-fog sm:hidden">{copied ? 'Copied' : 'Copy'}</span>
              <span className="hidden text-fog sm:inline">
                {copied ? 'Link copied' : 'Copy invite link'}
              </span>
            </button>
            <ThemeToggle />
            <Avatar name={user.name} size={32} />
          </div>
        </div>
      </header>

      <main className="mx-auto grid max-w-7xl gap-6 px-4 py-6 sm:px-6 lg:grid-cols-[minmax(0,1fr)_23rem]">
        <div className="min-w-0 space-y-6 lg:col-start-1">
          {error && (
            <p role="alert" className="rounded-xl bg-red-500/15 px-4 py-3 text-red-300">
              {error}
            </p>
          )}

          {isHost &&
            participants
              .filter((p) => p.requested)
              .map((p) => (
                <div
                  key={p.userId}
                  className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-amber-300/40 bg-amber-300/10 px-4 py-3"
                >
                  <p className="flex items-center gap-2">
                    <Avatar name={p.name} size={24} />
                    <span>
                      <strong>{p.name}</strong> wants to control playback
                    </span>
                  </p>
                  <div className="flex gap-2">
                    <button
                      onClick={() => actions.grantControl(p.userId)}
                      className="rounded-lg bg-sync px-3 py-1.5 text-sm font-semibold text-night transition hover:brightness-110"
                    >
                      Allow
                    </button>
                    <button
                      onClick={() => actions.denyControl(p.userId)}
                      className="rounded-lg bg-raised px-3 py-1.5 text-sm font-medium transition hover:bg-line"
                    >
                      Decline
                    </button>
                  </div>
                </div>
              ))}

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
            onRepeat={actions.setRepeat}
            onAutoplay={actions.setAutoplay}
            onEnded={actions.ended}
          />

          <QueuePanel
            queue={playback?.queue ?? []}
            canControl={canControl}
            onRemove={actions.removeFromQueue}
            onMove={actions.moveInQueue}
          />
          <RecommendationPanel
            open={recsOpen}
            onToggle={toggleRecs}
            status={recs.status}
            enabled={recs.enabled}
            items={recs.items}
            basis={recs.basis}
            onRefresh={recs.refresh}
            onVote={recs.vote}
            onAdd={recs.add}
          />
        </div>

        <aside className="space-y-6 lg:sticky lg:top-20 lg:col-start-2 lg:row-span-2 lg:row-start-1 lg:max-h-[calc(100vh-6rem)] lg:self-start lg:overflow-y-auto">
          <PeoplePanel
            participants={participants}
            userId={userId}
            isHost={isHost}
            controlMode={playback?.controlMode}
            me={me}
            actions={actions}
          />
          <ReactionBar onReact={actions.sendReaction} />
        </aside>

        <div className="min-w-0 lg:col-start-1">
          <div role="tablist" aria-label="Music" className="mb-5 flex gap-6 border-b border-line">
            {TABS.map(([id, label]) => (
              <button
                key={id}
                role="tab"
                aria-selected={tab === id}
                onClick={() => setTab(id)}
                className={`-mb-px border-b-2 pb-3 font-display text-lg font-bold transition ${
                  tab === id
                    ? 'border-pulse text-snow'
                    : 'border-transparent text-fog hover:text-snow'
                }`}
              >
                {label}
              </button>
            ))}
          </div>

          <div hidden={tab !== 'search'}>
            <MusicPanel
              canControl={canControl}
              favoriteKeys={favoriteKeys}
              onToggleFavorite={toggleFavorite}
              onPlayNow={actions.playNow}
              onAddToQueue={actions.addToQueue}
              playlistTools={playlistManager.tools}
            />
          </div>
          <div hidden={tab !== 'playlists'}>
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
          </div>
          <div hidden={tab !== 'mine'}>
            <LibraryPanel
              favorites={favorites}
              favoriteKeys={favoriteKeys}
              onToggleFavorite={toggleFavorite}
              canControl={canControl}
              onPlayNow={actions.playNow}
              onAddToQueue={actions.addToQueue}
              playlistTools={playlistManager.tools}
            />
          </div>
        </div>
      </main>

      <ReactionLayer reactions={reactions} />

      <ChatDock
        roomCode={roomCode}
        onClear={actions.clearChat}
        messages={messages}
        popups={popups}
        typingNames={typingNames}
        onReact={actions.reactToMessage}
        onTyping={actions.typing}
        userId={userId}
        isHost={isHost}
        unread={unread}
        onSeen={clearUnread}
        onSend={actions.sendMessage}
        onDelete={actions.deleteMessage}
      />

      <div className="fixed right-4 top-20 z-50 space-y-2">
        {notices.map((n) => (
          <div
            key={n.id}
            className="rounded-xl border border-line bg-raised px-4 py-2 text-sm shadow-xl"
          >
            {n.text}
          </div>
        ))}
      </div>
    </div>
  )
}