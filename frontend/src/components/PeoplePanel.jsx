import { useState } from 'react'
import Avatar from './Avatar'
import { usePresence } from '../hooks/usePresence'

const statusOf = (p, hostOnly) => {
  if (p.isHost) return { text: 'Host', tone: 'text-pulse' }
  if (p.requested) return { text: 'Asking for control', tone: 'text-amber-300' }
  if (hostOnly && p.granted) return { text: 'Can control playback', tone: 'text-sync' }
  return { text: 'Listening', tone: 'text-fog' }
}

const PRESENCE = {
  online: { label: 'Online', dot: 'bg-emerald-500' },
  active: { label: 'Active', dot: 'bg-amber-400' },
  offline: { label: 'Offline', dot: 'bg-zinc-400' },
}

const smallBtn = 'rounded-lg bg-raised px-2.5 py-1 text-xs font-medium transition hover:bg-line'

export default function PeoplePanel({ participants, userId, isHost, controlMode, me, actions }) {
  const hostOnly = controlMode === 'host'
  const [removingId, setRemovingId] = useState(null)
  const [myPresence, setMyPresence] = useState('online')
  usePresence(setMyPresence, true)

  return (
    <section className="rounded-3xl border border-line bg-panel p-5">
      <div className="mb-4 flex items-baseline justify-between">
        <h2 className="font-display text-xl font-bold">In the room</h2>
        <span className="text-sm text-fog">
          {participants.filter((p) => p.presence !== 'offline').length} listening
        </span>
      </div>

      {isHost && (
        <div className="mb-4 space-y-2">
          <div className="flex rounded-2xl bg-night p-1" role="group" aria-label="Who controls playback">
            {[
              ['everyone', 'Everyone controls'],
              ['host', 'Only people I allow'],
            ].map(([mode, label]) => (
              <button
                key={mode}
                onClick={() => actions.setControlMode(mode)}
                aria-pressed={(controlMode ?? 'everyone') === mode}
                className={`flex-1 rounded-xl px-2 py-2 text-sm font-medium transition ${
                  (controlMode ?? 'everyone') === mode
                    ? 'bg-raised text-snow'
                    : 'text-fog hover:text-snow'
                }`}
              >
                {label}
              </button>
            ))}
          </div>
          <p className="px-1 text-xs text-fog">
            {hostOnly
              ? 'Listeners can ask you for control, and you can take it back any time.'
              : 'Anyone here can pause, skip, seek and repeat.'}
          </p>
        </div>
      )}

      {!isHost && hostOnly && (
        <div className="mb-4 rounded-2xl bg-night p-3 text-sm">
          {me?.granted ? (
            <p className="text-sync">The host gave you playback control.</p>
          ) : (
            <div className="flex flex-wrap items-center justify-between gap-3">
              <p className="text-fog">Only the host and people they allow can control playback.</p>
              {me?.requested ? (
                <span className="text-fog">Request sent</span>
              ) : (
                <button
                  onClick={actions.requestControl}
                  className="rounded-lg bg-pulse px-3 py-1.5 font-semibold text-night transition hover:brightness-110"
                >
                  Ask for control
                </button>
              )}
            </div>
          )}
        </div>
      )}

      <ul className="space-y-1">
        {participants.map((p) => {
          const mine = p.userId === userId
          const status = statusOf(p, hostOnly)
          const presence = PRESENCE[mine ? myPresence : (p.presence ?? 'online')] // TEMP: others stay green until the server is connected
          return (
              <li key={p.userId} className="flex flex-wrap items-center gap-x-3 gap-y-2 rounded-xl px-2 py-2">
              <div className="relative shrink-0">
              <div className={p.presence === 'offline' ? 'opacity-50' : ''}>
              <Avatar name={p.name} size={36} />
              </div>
              {presence && (
              <span
               role="img"
              aria-label={presence.label}
              title={presence.label}
              className={`absolute -bottom-0.5 -right-0.5 h-3 w-3 rounded-full ring-2 ring-panel ${presence.dot}`}
              />
              )}
            </div>
            <div className="min-w-0 flex-1 basis-28">
            <p className="truncate font-medium">
             {p.name}
            {mine && <span className="text-fog"> (you)</span>}
            </p>
            <p className={`text-xs ${status.tone}`}>{status.text}</p>
            </div>
              {isHost &&
                !mine &&
                (removingId === p.userId ? (
                  <div className="ml-auto flex shrink-0 items-center gap-1.5">
                    <button
                      onClick={() => {
                        actions.kick(p.userId)
                        setRemovingId(null)
                      }}
                      className="rounded-lg bg-red-500 px-2.5 py-1 text-xs font-semibold text-white transition hover:brightness-110"
                    >
                      Remove
                    </button>
                    <button onClick={() => setRemovingId(null)} className={smallBtn}>
                      Keep
                    </button>
                  </div>
                ) : (
                  <div className="flex shrink-0 items-center gap-1.5">
                    {p.requested && (
                      <>
                        <button
                          onClick={() => actions.grantControl(p.userId)}
                          className="rounded-lg bg-sync px-2.5 py-1 text-xs font-semibold text-night transition hover:brightness-110"
                        >
                          Allow
                        </button>
                        <button onClick={() => actions.denyControl(p.userId)} className={smallBtn}>
                          Decline
                        </button>
                      </>
                    )}
                    {!p.requested && hostOnly && (
                      <button
                        onClick={() =>
                          p.granted
                            ? actions.revokeControl(p.userId)
                            : actions.grantControl(p.userId)
                        }
                        className={smallBtn}
                      >
                        {p.granted ? 'Take back' : 'Allow'}
                      </button>
                    )}
                    <button
                      onClick={() => setRemovingId(p.userId)}
                      aria-label={`Remove ${p.name}`}
                      className="grid h-7 w-7 place-items-center rounded-lg text-fog transition hover:bg-raised hover:text-red-300"
                    >
                      ✕
                    </button>
                  </div>
                ))}
            </li>
          )
        })}
      </ul>
    </section>
  )
}