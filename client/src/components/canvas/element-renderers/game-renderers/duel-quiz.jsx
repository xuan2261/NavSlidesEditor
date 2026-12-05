const PALETTES = {
  blueprint: { bg: '#0a2540', panel: '#13385e', accent: '#00b4d8', text: '#e0f4ff' },
  neutral: { bg: '#1e293b', panel: '#334155', accent: '#38bdf8', text: '#f8fafc' },
}

const DEFAULT_TEAMS = [
  { id: 'team-a', name: 'Đội A', color: '#00b4d8', avatar: 'svg:knight-a' },
  { id: 'team-b', name: 'Đội B', color: '#f97316', avatar: 'svg:knight-b' },
]

function AvatarSvg({ avatar, color }) {
  const fill = color || (avatar?.endsWith('-b') ? '#f97316' : '#00b4d8')
  const isMech = avatar === 'svg:mech-a' || avatar === 'svg:mech-b'
  if (isMech) {
    return (
      <svg width="44" height="44" viewBox="0 0 48 48" aria-hidden="true" data-avatar={avatar}>
        <line x1="24" y1="4" x2="24" y2="11" stroke={fill} strokeWidth="3" strokeLinecap="round" />
        <circle cx="24" cy="4" r="2.5" fill={fill} />
        <rect
          x="10"
          y="11"
          width="28"
          height="24"
          rx="5"
          fill={fill}
          fillOpacity="0.22"
          stroke={fill}
          strokeWidth="2.5"
        />
        <rect x="15" y="18" width="18" height="7" rx="3" fill={fill} />
        <circle cx="20" cy="21.5" r="1.8" fill="#0a2540" />
        <circle cx="28" cy="21.5" r="1.8" fill="#0a2540" />
        <rect x="17" y="29" width="14" height="2.5" rx="1" fill={fill} />
        <rect x="14" y="37" width="20" height="6" rx="2" fill={fill} fillOpacity="0.45" />
      </svg>
    )
  }
  return (
    <svg
      width="44"
      height="44"
      viewBox="0 0 48 48"
      aria-hidden="true"
      data-avatar={avatar || 'svg:knight-a'}
    >
      <path d="M24 5 C29 5 33 8 34 12 L14 12 C15 8 19 5 24 5 Z" fill={fill} />
      <path
        d="M12 13 H36 V26 C36 33 30 39 24 42 C18 39 12 33 12 26 Z"
        fill={fill}
        fillOpacity="0.22"
        stroke={fill}
        strokeWidth="2.5"
      />
      <path d="M16 21 H32 V25 H26 V32 H22 V25 H16 Z" fill={fill} />
    </svg>
  )
}

export function DuelQuizRenderer({ element }) {
  const cfg = element?.['duel-quiz'] || element || {}
  const theme = cfg.theme === 'neutral' ? 'neutral' : 'blueprint'
  const palette = PALETTES[theme]
  const title = cfg.title || 'Duel Quiz'
  const hp = cfg.hp ?? 1000
  const secondsPerTurn = cfg.secondsPerTurn ?? 30
  const questions = Array.isArray(cfg.questions) ? cfg.questions : []
  const teams =
    Array.isArray(cfg.teams) && cfg.teams.length >= 2
      ? cfg.teams.slice(0, 2).map((t, i) => ({ ...DEFAULT_TEAMS[i], ...t }))
      : DEFAULT_TEAMS

  return (
    <div
      data-theme={theme}
      style={{
        width: '100%',
        height: '100%',
        display: 'flex',
        flexDirection: 'column',
        justifyContent: 'space-between',
        gap: 10,
        padding: '12px 14px',
        borderRadius: 8,
        background: palette.bg,
        color: palette.text,
        border: `1px solid ${palette.accent}55`,
        boxSizing: 'border-box',
      }}
    >
      <div style={{ textAlign: 'center' }}>
        <div style={{ fontSize: 15, fontWeight: 700, color: palette.text }}>{title}</div>
        <div style={{ fontSize: 11, color: palette.accent, marginTop: 2 }}>
          {`${questions.length} câu hỏi · ${secondsPerTurn}s/lượt`}
        </div>
      </div>

      <div
        style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 10 }}
      >
        {teams.map((team, idx) => (
          <div
            key={team.id || idx}
            style={{
              flex: 1,
              display: 'flex',
              flexDirection: 'column',
              alignItems: 'center',
              gap: 6,
              padding: '10px 8px',
              borderRadius: 8,
              background: palette.panel,
              border: `1px solid ${team.color || palette.accent}66`,
              order: idx === 0 ? 0 : 2,
            }}
          >
            <AvatarSvg avatar={team.avatar} color={team.color} />
            <div
              style={{ fontSize: 12, fontWeight: 700, color: palette.text, textAlign: 'center' }}
            >
              {team.name}
            </div>
            <div
              style={{
                width: '100%',
                height: 8,
                borderRadius: 99,
                background: 'rgba(0,0,0,0.35)',
                overflow: 'hidden',
              }}
            >
              <div
                style={{ width: '100%', height: '100%', background: team.color || palette.accent }}
              />
            </div>
            <div style={{ fontSize: 10, fontWeight: 600, color: palette.text }}>
              {`HP ${hp}/${hp}`}
            </div>
          </div>
        ))}
        <div
          style={{
            order: 1,
            padding: '6px 10px',
            borderRadius: 999,
            background: palette.accent,
            color: '#0a2540',
            fontSize: 12,
            fontWeight: 800,
            letterSpacing: '0.06em',
          }}
        >
          VS
        </div>
      </div>

      <div
        style={{
          textAlign: 'center',
          fontSize: 10,
          color: palette.text,
          opacity: 0.78,
          borderTop: `1px solid ${palette.accent}33`,
          paddingTop: 6,
        }}
      >
        Xem trước tĩnh — Chơi thử bằng Try game hoặc chế độ Present
      </div>
    </div>
  )
}
