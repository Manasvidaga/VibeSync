const SKIN = ['#f3c9a8', '#e8b89a', '#ffd9c7', '#c98a63', '#f0cfb0']
const HAIR = '#2a1d22'
const NOTE = 'var(--color-sync)'

// One friendly little person, drawn in a 0-100 box and scaled by `s`
function Person({ x, s = 1, skin, top, hair = 'short' }) {
  return (
    <g transform={`translate(${x} ${120 - 100 * s}) scale(${s})`}>
      {hair === 'long' && (
        <>
          <rect x="-19" y="22" width="9" height="38" rx="4.5" fill={HAIR} />
          <rect x="10" y="22" width="9" height="38" rx="4.5" fill={HAIR} />
        </>
      )}
      <path d="M-30 100v-14a30 24 0 0 1 60 0v14z" fill={top} />
      <rect x="-5" y="44" width="10" height="20" fill={skin} />
      <circle cx="0" cy="30" r="16" fill={skin} />
      <path d="M-16 30a16 16 0 0 1 32 0q-16-9-32 0z" fill={HAIR} />
      {hair === 'bun' && <circle cx="0" cy="11" r="7" fill={HAIR} />}
      <circle cx="-6" cy="32" r="1.6" fill={HAIR} />
      <circle cx="6" cy="32" r="1.6" fill={HAIR} />
      <path d="M-5 38q5 5 10 0" fill="none" stroke={HAIR} strokeWidth="1.6" strokeLinecap="round" />
      <path
        d="M-19 30a19 19 0 0 1 38 0"
        fill="none"
        stroke="var(--color-pulse)"
        strokeWidth="4"
        strokeLinecap="round"
      />
      <rect x="-24" y="27" width="9" height="15" rx="4.5" fill="var(--color-pulse)" />
      <rect x="15" y="27" width="9" height="15" rx="4.5" fill="var(--color-pulse)" />
    </g>
  )
}

// Something that floats gently above the people
function Float({ delay = 0, children }) {
  return (
    <g className="bob" style={{ animationDelay: `${delay}s` }}>
      {children}
    </g>
  )
}

const Note = ({ x, y, size = 22, glyph = '♪' }) => (
  <text x={x} y={y} fontSize={size} fill={NOTE} fontWeight="700">
    {glyph}
  </text>
)

const Heart = ({ x, y, scale = 1 }) => (
  <path
    transform={`translate(${x} ${y}) scale(${scale})`}
    d="M0 16C-14 6 -10 -8 0 0C10 -8 14 6 0 16z"
    fill="var(--color-pulse)"
  />
)

const Scene = ({ label, children }) => (
  <svg viewBox="0 0 200 130" role="img" aria-label={label} className="block h-auto w-full">
    {children}
  </svg>
)

function PartnerScene() {
  return (
    <Scene label="Two partners sharing one pair of headphones">
      <path d="M90 55Q100 80 110 55" fill="none" stroke="var(--color-fog)" strokeWidth="2.5" strokeLinecap="round" />
      <Person x={66} skin={SKIN[0]} top="var(--color-pulse)" hair="long" />
      <Person x={134} skin={SKIN[3]} top="var(--color-sync)" />
      <Float>
        <Heart x={100} y={14} scale={1.1} />
      </Float>
    </Scene>
  )
}

function SisterScene() {
  return (
    <Scene label="Two sisters listening to music together">
      <Person x={70} skin={SKIN[1]} top="#b69cff" hair="long" />
      <Person x={130} s={0.92} skin={SKIN[2]} top="#f0d58a" hair="bun" />
      <Float>
        <Note x={92} y={46} />
      </Float>
      <Float delay={0.8}>
        <Note x={100} y={74} size={18} glyph="♫" />
      </Float>
    </Scene>
  )
}

function FriendsScene() {
  return (
    <Scene label="A group of friends listening together">
      <Person x={48} s={0.92} skin={SKIN[4]} top="var(--color-pulse)" />
      <Person x={152} s={0.92} skin={SKIN[0]} top="#7ee8b0" hair="long" />
      <Person x={100} skin={SKIN[3]} top="var(--color-sync)" hair="bun" />
      <Float>
        <Note x={62} y={24} />
      </Float>
      <Float delay={1}>
        <Note x={132} y={20} glyph="♫" />
      </Float>
    </Scene>
  )
}

function FamilyScene() {
  return (
    <Scene label="A family listening together">
      <Person x={40} skin={SKIN[1]} top="var(--color-pulse)" hair="long" />
      <Person x={88} skin={SKIN[3]} top="var(--color-sync)" />
      <Person x={132} s={0.7} skin={SKIN[2]} top="#f0d58a" hair="bun" />
      <Person x={168} s={0.7} skin={SKIN[4]} top="#7ee8b0" />
      <Float>
        <Note x={108} y={26} size={20} />
      </Float>
      <Float delay={1.2}>
        <Heart x={150} y={26} scale={0.8} />
      </Float>
    </Scene>
  )
}

const WAYS = [
  { id: 'partner', title: 'With your partner', line: 'Same song, same heartbeat.', tint: 'bg-pulse/10', Art: PartnerScene },
  { id: 'sister', title: 'With your sister', line: 'Sing along, miles apart.', tint: 'bg-sync/10', Art: SisterScene },
  { id: 'friends', title: 'With your friends', line: 'One room, everyone in.', tint: 'bg-raised', Art: FriendsScene },
  { id: 'family', title: 'With your family', line: 'Sunday songs for everyone.', tint: 'bg-pulse/10', Art: FamilyScene },
]

const Icon = ({ children }) => (
  <svg
    viewBox="0 0 24 24"
    fill="none"
    stroke="currentColor"
    strokeWidth="2"
    strokeLinecap="round"
    strokeLinejoin="round"
    aria-hidden="true"
    className="h-4 w-4 shrink-0 text-pulse"
  >
    {children}
  </svg>
)

// Small icon row for the top of the page: tells people at a glance who this is for
export function WaysChips() {
  const chips = [
    { label: 'Partner', icon: <path d="M12 21s-7-4.5-9.5-9A5.5 5.5 0 0 1 12 6a5.5 5.5 0 0 1 9.5 6c-2.5 4.5-9.5 9-9.5 9z" /> },
    {
      label: 'Sister',
      icon: (
        <>
          <circle cx="9" cy="8" r="3.2" />
          <circle cx="17" cy="9" r="2.6" />
          <path d="M3 20c0-3.5 2.7-6 6-6s6 2.5 6 6M15 14.3c2.8-.4 6 1.4 6 5.7" />
        </>
      ),
    },
    {
      label: 'Friends',
      icon: (
        <>
          <circle cx="12" cy="7" r="3" />
          <circle cx="5" cy="10" r="2.4" />
          <circle cx="19" cy="10" r="2.4" />
          <path d="M6 20c0-3.3 2.7-5.5 6-5.5s6 2.2 6 5.5M1.5 19c0-2.4 1.6-4 3.5-4.2M22.5 19c0-2.4-1.6-4-3.5-4.2" />
        </>
      ),
    },
    { label: 'Family', icon: <path d="M3 11l9-8 9 8v9a1 1 0 0 1-1 1h-5v-6H9v6H4a1 1 0 0 1-1-1z" /> },
  ]

  return (
    <div className="mt-5">
      <p className="mb-2 text-sm font-medium text-fog">Listen together with your</p>
      <ul className="flex flex-wrap gap-2">
        {chips.map((c) => (
          <li
            key={c.label}
            className="inline-flex items-center gap-2 rounded-full border border-line bg-panel px-3.5 py-1.5 text-sm font-semibold"
          >
            <Icon>{c.icon}</Icon>
            {c.label}
          </li>
        ))}
      </ul>
    </div>
  )
}

const STEPS = [
  {
    title: 'Start a room',
    icon: (
      <>
        <circle cx="12" cy="12" r="9" />
        <path d="M12 8v8M8 12h8" />
      </>
    ),
  },
  {
    title: 'Send the code',
    icon: <path d="M4 12v7a1 1 0 0 0 1 1h14a1 1 0 0 0 1-1v-7M16 6l-4-4-4 4M12 2v14" />,
  },
  {
    title: 'Listen in sync',
    icon: (
      <>
        <path d="M3 18v-6a9 9 0 0 1 18 0v6" />
        <path d="M21 19a2 2 0 0 1-2 2h-1a2 2 0 0 1-2-2v-3a2 2 0 0 1 2-2h3zM3 19a2 2 0 0 0 2 2h1a2 2 0 0 0 2-2v-3a2 2 0 0 0-2-2H3z" />
      </>
    ),
  },
]

export default function TogetherSection() {
  return (
    <section
      aria-labelledby="together-title"
      className="mx-auto max-w-7xl border-t border-line pb-16 pt-12"
    >
      <h2
        id="together-title"
        className="max-w-2xl font-display text-3xl font-extrabold leading-tight sm:text-4xl"
      >
        Music feels better together 
      </h2>

      <ul className="mt-8 grid grid-cols-2 gap-3 sm:gap-5 lg:grid-cols-4">
        {WAYS.map(({ id, title, line, tint, Art }) => (
          <li
            key={id}
            className="rounded-3xl border border-line bg-panel p-3 shadow-lg shadow-pulse/5 transition duration-300 hover:-translate-y-1 sm:p-4"
          >
            <div className={`${tint} overflow-hidden rounded-2xl`}>
              <Art />
            </div>
            <p className="mt-3 font-display text-base font-extrabold leading-tight sm:text-lg">
              {title}
            </p>
            <p className="mt-0.5 text-sm text-fog">{line}</p>
          </li>
        ))}
      </ul>

      <div className="mx-auto mt-14 max-w-3xl">
        <p className="mb-6 text-center font-display text-lg font-bold">It takes three steps</p>
        <ol className="grid grid-cols-3">
          {STEPS.map((s) => (
            <li
              key={s.title}
              className="relative flex flex-col items-center gap-2 text-center after:absolute after:left-[calc(50%+2rem)] after:right-[calc(-50%+2rem)] after:top-7 after:border-t-2 after:border-dashed after:border-line after:content-[''] last:after:hidden"
            >
              <span className="grid h-14 w-14 place-items-center rounded-full bg-pulse text-night">
                <svg
                  viewBox="0 0 24 24"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="2"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  aria-hidden="true"
                  className="h-6 w-6"
                >
                  {s.icon}
                </svg>
              </span>
              <span className="font-display text-sm font-bold sm:text-base">{s.title}</span>
            </li>
          ))}
        </ol>
      </div>
    </section>
  )
}