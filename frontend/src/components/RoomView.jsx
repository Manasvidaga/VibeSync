import { useRef, useState } from 'react'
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
import RecommendationPanel from './RecommendationPanel'
import RoomTitle from './RoomTitle'
import SharedWithMe from './SharedWithMe'
import SyncedPlayer from './SyncedPlayer'
import ThemeToggle from './ThemeToggle'
import { useAuth } from '../hooks/useAuth'
import { useFavorites } from '../hooks/useFavorites'
import { usePlaylists } from '../hooks/usePlaylists'
import { useRecommendations } from '../hooks/useRecommendations'
import { useRoomSync } from '../hooks/useRoomSync'
import { useSharedPlaylists } from '../hooks/useSharedPlaylists'
import { songKey } from '../lib/songs'
import { btnPrimary } from '../lib/ui'

const TABS = [
  ['search', 'Search'],
  ['playlists', 'Playlists'],
  ['shared', 'Shared with me'],
  ['mine', 'My music'],
]

export default function RoomView({ roomCode }) {
  const { user, logout } = useAuth()
  const userId = user.id
  const [copied, setCopied] = useState(false)
  const [tab, setTab] = useState('search')
  const playerRef = useRef(null)
  const { favorites, keys: favoriteKeys, toggle: toggleFavorite } = useFavorites()
  const playlistManager = usePlaylists()
  const shared = useSharedPlaylists()
  const refreshShared = shared.refresh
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
    reactions,
    unread,
    popups,
    typingNames,
    chatOnline,
    setChatPresence,
    clearUnread,
    getLatency,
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

  // Smoothly scroll up to the player so you see the song that just started
  const scrollToPlayer = () => {
    const el = playerRef.current
    if (!el) return
    const reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches
    const top = el.getBoundingClientRect().top + window.scrollY - 76 // room for the sticky header
    window.scrollTo({ top: Math.max(0, top), behavior: reduce ? 'auto' : 'smooth' })
  }

  // Every "Play" button in the room goes through this
  const playNow = (song) => {
    if (!canControl) return
    actions.playNow(song)
    scrollToPlayer()
  }

  const copyLink = async () => {
    await navigator.clipboard.writeText(`${window.location.origin}/room/${roomCode}`)
    setCopied(true)
    setTimeout(() => setCopied(false), 2000)
  }

  if (kicked || closed || sessionExpired) {
    return (
      <div className="flex min-h-dvh flex-col items-center justify-center gap-5 px-6 text-center">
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
    <div className="min-h-dvh">
      <header className="sticky top-0 z-40 border-b border-line bg-night/85 pt-[env(safe-area-inset-top)] backdrop-blur">
        <div className="mx-auto flex max-w-7xl items-center justify-between gap-2 px-3 py-2.5 sm:gap-3 sm:px-6 sm:py-3">
          <Link to="/" aria-label="VibeSync home" className="shrink-0">
            <span className="sm:hidden">
              <Logo text={false} />
            </span>
            <span className="hidden sm:inline-flex">
              <Logo />
            </span>
          </Link>

          <div className="flex min-w-0 items-center gap-2 sm:gap-3">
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
              className="flex min-w-0 items-center gap-2 rounded-xl bg-raised px-3 py-2 text-sm font-medium transition hover:bg-line"
            >
              <span className="font-display font-bold tracking-widest">{roomCode}</span>
              <span className="text-fog sm:hidden">{copied ? 'Copied' : 'Copy'}</span>
              <span className="hidden text-fog sm:inline">
                {copied ? 'Link copied' : 'Copy invite link'}
              </span>
            </button>
            <ThemeToggle />
            <span className="hidden min-[400px]:inline-flex">
              <Avatar name={user.name} size={32} />
            </span>
          </div>
        </div>
        {!connected && (
          <p className="bg-amber-300/10 px-3 py-1 text-center text-xs text-amber-300 md:hidden">
            Reconnecting…
          </p>
        )}
      </header>

      <main className="mx-auto grid max-w-7xl gap-5 px-3 pb-28 pt-4 sm:gap-6 sm:px-6 sm:pt-6 lg:grid-cols-[minmax(0,1fr)_23rem]">
        <div className="min-w-0 space-y-5 sm:space-y-6 lg:col-start-1">
          <RoomTitle
            name={playback?.name ?? ''}
            code={roomCode}
            isHost={isHost}
            onRename={actions.renameRoom}
          />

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

          <div ref={playerRef}>
            <SyncedPlayer
              playback={playback}
              getLatency={getLatency}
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
          </div>

          {/* On phones and tablets the reactions sit right under the player */}
          <div className="lg:hidden">
            <ReactionBar onReact={actions.sendReaction} />
          </div>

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

        <aside className="grid items-start gap-5 sm:gap-6 lg:sticky lg:top-20 lg:col-start-2 lg:row-span-2 lg:row-start-1 lg:max-h-[calc(100dvh-6rem)] lg:grid-cols-1 lg:overflow-y-auto">
          <PeoplePanel
            participants={participants}
            userId={userId}
            isHost={isHost}
            controlMode={playback?.controlMode}
            me={me}
            actions={actions}
          />
          <div className="hidden lg:block">
            <ReactionBar onReact={actions.sendReaction} />
          </div>
        </aside>

        <div className="min-w-0 lg:col-start-1">
          <div
            role="tablist"
            aria-label="Music"
            className="-mx-3 mb-5 flex gap-5 overflow-x-auto border-b border-line px-3 sm:mx-0 sm:gap-6 sm:px-0"
          >
            {TABS.map(([id, label]) => (
              <button
                key={id}
                role="tab"
                aria-selected={tab === id}
                onClick={() => {
                  setTab(id)
                  if (id === 'shared') refreshShared()
                }}
                className={`-mb-px shrink-0 whitespace-nowrap border-b-2 pb-3 font-display text-base font-bold transition sm:text-lg ${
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
              onPlayNow={playNow}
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
              onPlayNow={playNow}
              onAddToQueue={actions.addToQueue}
              onAddManyToQueue={actions.addManyToQueue}
            />
          </div>
          <div hidden={tab !== 'shared'}>
            <SharedWithMe
              items={shared.items}
              status={shared.status}
              onRefresh={refreshShared}
              onSaved={playlistManager.refresh}
              canControl={canControl}
              favoriteKeys={favoriteKeys}
              onToggleFavorite={toggleFavorite}
              onPlayNow={playNow}
              onAddToQueue={actions.addToQueue}
              onAddManyToQueue={actions.addManyToQueue}
              playlistTools={playlistManager.tools}
            />
          </div>
          <div hidden={tab !== 'mine'}>
            <LibraryPanel
              favorites={favorites}
              favoriteKeys={favoriteKeys}
              onToggleFavorite={toggleFavorite}
              canControl={canControl}
              onPlayNow={playNow}
              onAddToQueue={actions.addToQueue}
              playlistTools={playlistManager.tools}
            />
          </div>
        </div>
      </main>

      <ReactionLayer reactions={reactions} />

      <ChatDock
        participants={participants}
        chatOnline={chatOnline}
        onPresence={setChatPresence}
        onEdit={actions.editMessage}
        roomCode={roomCode}
        messages={messages}
        popups={popups}
        typingNames={typingNames}
        userId={userId}
        isHost={isHost}
        unread={unread}
        onSeen={clearUnread}
        onSend={actions.sendMessage}
        onDelete={actions.deleteMessage}
        onClear={actions.clearChat}
        onReact={actions.reactToMessage}
        onTyping={actions.typing}
      />

      <div className="pointer-events-none fixed right-3 top-16 z-50 flex max-w-[calc(100vw-1.5rem)] flex-col items-end gap-2 sm:right-4 sm:top-20">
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