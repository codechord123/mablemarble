import { TEAMS, vsShare, vsLead, vsSize, teamsOf, teamLook, vsWord, vsRanks } from '../../utils/raidVs.js'

// ─── 팀 대결 · 모둠 대항전 — 팀 이름표 · 줄다리기 막대(2팀) · 모둠 점수판(3~6모둠) · 결과 ───
const fmt = (x) => (Math.round((x || 0) * 10) / 10).toFixed(1)
const MEDAL = ['🥇', '🥈', '🥉'] // 모둠 순위 1~3등

// size: 팀 수(2 = 블루팀·레드팀, 3~6 = 모둠). 모르면 2
export const TeamTag = ({ team, size = 2, className = '' }) => {
  const tm = teamLook(size, team)
  return tm ? (
    <span className={`inline-block whitespace-nowrap rounded-full px-2 py-0.5 font-black text-white ${className}`} style={{ background: `linear-gradient(180deg, ${tm.color}, ${tm.deep})`, boxShadow: '0 2px 0 rgba(0,0,0,0.45)' }} data-testid="raid-team" data-team={team}>
      {tm.name}
    </span>
  ) : null
}
// 순위 줄에 붙이는 작은 표시 — 2팀은 색 점, 모둠은 번호가 든 색 동그라미. tiny: 학생 기기의 좁은 줄
export const TeamDot = ({ team, size = 2, tiny = false, className = '', testid = undefined }) => {
  const tm = teamLook(size, team)
  if (!tm) return null
  return vsSize(size) > 2 ? (
    <span className={`grid h-[1.25em] w-[1.25em] shrink-0 place-items-center rounded-full text-[0.7em] font-black leading-none text-white ring-1 ring-black/30 ${className}`} style={{ background: tm.deep }} title={tm.name} data-testid={testid} data-team={team}>
      {team + 1}
    </span>
  ) : (
    <span className={`shrink-0 rounded-full ${tiny ? 'h-2.5 w-2.5' : 'h-3 w-3 ring-1 ring-black/30'} ${className}`} style={{ background: tm.color }} title={tm.name} data-testid={testid} data-team={team} />
  )
}

// 대기실 — 팀 고르기(학생 기기). n: 팀마다 고른 사람 수(방 문서에서 온다 — 2초쯤 늦을 수 있다. 길이가 팀 수) · mine: 내가 고른 팀 · err: 적지 못했을 때의 안내
export function TeamPick({ n, mine, onPick, err = '', className = '' }) {
  const size = vsSize(n)
  const teams = teamsOf(size)
  const word = vsWord(size)
  const me = teams[mine] ? mine : null // 모둠 수가 줄어 내 번호가 없어졌으면 안 고른 것으로
  const cols = size === 2 || size === 4 ? 'grid-cols-2' : 'grid-cols-3'
  return (
    <div className={`w-full max-w-md ${className}`} data-testid="raid-team-pick" data-mine={me ?? ''} data-size={size}>
      <p className="text-sm font-extrabold text-amber-200">{size > 2 ? '모둠 대결! 우리 모둠을 골라요' : '팀 대결! 우리 팀을 골라요'}</p>
      <div className={`mt-1.5 grid gap-2 ${cols}`}>
        {teams.map((tm) => {
          const on = me === tm.id
          return (
            <button
              key={tm.id}
              onClick={() => onPick(tm.id)}
              aria-pressed={on}
              className={`rounded-2xl border-[3px] px-2 py-2.5 font-black text-white transition active:translate-y-0.5 ${on ? 'border-white' : me == null ? 'border-transparent' : 'border-transparent opacity-70'}`}
              style={{ background: `linear-gradient(180deg, ${tm.color}, ${tm.deep})`, boxShadow: '0 4px 0 rgba(0,0,0,0.45)' }}
              data-testid={`raid-team-${tm.id}`}
            >
              <span className="block whitespace-nowrap text-xl">{on && '✓ '}{tm.name}</span>
              <span className="block whitespace-nowrap text-xs font-bold text-white/85">{on ? `우리 ${word} · ` : ''}{n?.[tm.id] ?? 0}명</span>
            </button>
          )
        })}
      </div>
      <p className={`mt-1.5 text-xs font-bold break-keep ${err ? 'text-rose-200' : 'text-white/60'}`} data-testid="raid-team-note">{err || (me == null ? `안 고르면 시작할 때 사람이 적은 ${word}으로 가요.` : '시작하기 전까지 바꿀 수 있어요.')}</p>
    </div>
  )
}

// 모둠 점수판(학생 기기) — 모둠마다 한 칸. 전화기에서는 이름 위·점수 아래 두 줄. 앞선 모둠에 왕관, 우리 모둠은 흰 테두리
function GroupBar({ s, mine = null, className = '' }) {
  const size = vsSize(s)
  const teams = teamsOf(size)
  const lead = vsLead(s)
  const ranks = vsRanks(s)
  return (
    <div className={`flex items-stretch gap-1 ${className}`} data-testid="raid-vs" data-lead={lead} data-size={size} data-rank={mine != null ? ranks[mine] : ''}>
      {teams.map((tm) => (
        <span
          key={tm.id}
          className={`flex min-w-0 flex-1 flex-col items-center justify-center whitespace-nowrap rounded-xl px-1 py-1 font-black leading-none sm:flex-row sm:items-baseline sm:gap-1 sm:rounded-full sm:py-0.5 ${mine === tm.id ? 'ring-2 ring-white' : ''}`}
          style={{ background: `linear-gradient(180deg, ${tm.color}cc, ${tm.deep})` }}
          data-testid={`raid-vs-${tm.id}`}
          data-rank={ranks[tm.id]}
        >
          <span className="text-[10px] text-white/90 sm:text-[11px]">
            {lead === tm.id && '👑'}
            {tm.name}
          </span>
          <b className="mt-0.5 text-sm text-white sm:mt-0">{fmt(s?.[tm.id])}</b>
        </span>
      ))}
    </div>
  )
}

// 줄다리기 막대 — s: 팀마다 평균 · n: 팀마다 사람 수 · mine: 내 팀(학생 기기) · big: TV. 모둠(3~6)이면 모둠 점수판을 대신 그린다
export function VsBar({ s, n = null, mine = null, big = false, className = '' }) {
  if (vsSize(s) > 2) return <GroupBar s={s} mine={mine} className={className} />
  const share = vsShare(s)
  const lead = vsLead(s)
  const side = (k) => (
    <span className={`flex shrink-0 items-baseline gap-1 whitespace-nowrap font-black ${k ? 'flex-row-reverse' : ''} ${big ? 'text-xl' : 'text-xs'}`} style={{ color: TEAMS[k].color }} data-testid={`raid-vs-${k}`}>
      <span>
        {lead === k && '👑 '}
        {TEAMS[k].name}
        {mine === k && <span className="ml-0.5 text-white">(우리)</span>}
        {n && <span className={`ml-1 font-bold text-white/55 ${big ? 'text-sm' : 'text-[10px]'}`}>{n[k]}명</span>}
      </span>
      <b className={`text-white ${big ? 'text-2xl' : 'text-sm'}`}>{fmt(s?.[k])}</b>
    </span>
  )
  return (
    <div className={`flex items-center gap-2 ${className}`} data-testid="raid-vs" data-lead={lead} data-share={share}>
      {side(0)}
      <span className={`relative flex-1 overflow-hidden rounded-full ${big ? 'h-5' : 'h-2.5'}`} style={{ background: TEAMS[1].deep, boxShadow: 'inset 0 2px 4px rgba(0,0,0,0.6)' }}>
        <span className="absolute inset-y-0 right-0" style={{ left: `${share}%`, background: `linear-gradient(180deg, ${TEAMS[1].color}, ${TEAMS[1].deep})` }} />
        <span className="absolute inset-y-0 left-0 transition-all duration-700" style={{ width: `${share}%`, background: `linear-gradient(180deg, ${TEAMS[0].color}, ${TEAMS[0].deep})` }} />
        <span className="absolute inset-y-0 w-1 -translate-x-1/2 bg-white transition-all duration-700" style={{ left: `${share}%`, boxShadow: '0 0 8px #fff' }} />
        {big && <span className="absolute inset-0 grid place-items-center text-[11px] font-black text-white/90" style={{ textShadow: '0 1px 2px #000' }}>한 사람 평균 피해</span>}
      </span>
      {side(1)}
    </div>
  )
}

// 모둠 칸의 머리(TV) — 윗줄: 모둠 이름 · 등수, 아랫줄: 한 사람 평균 피해 · 사람 수. small: 칸이 좁을 때(6모둠)
export function GroupHead({ tm, s, n, rank, lead = false, small = false }) {
  return (
    <div className="mb-1 rounded-xl px-1.5 py-0.5 font-black leading-tight text-white" style={{ background: `linear-gradient(180deg, ${tm.color}, ${tm.deep})` }} data-testid={`raid-vs-${tm.id}`} data-rank={rank}>
      <div className={`flex items-baseline justify-between gap-1 whitespace-nowrap ${small ? 'text-xs' : 'text-sm'}`}>
        <span>
          {lead && '👑'}
          {tm.name}
        </span>
        <span className="text-white/90">{rank}등</span>
      </div>
      <div className="flex items-baseline justify-between gap-1 whitespace-nowrap">
        <b className={small ? 'text-lg' : 'text-xl'}>{fmt(s)}</b>
        <span className="text-[11px] font-bold text-white/80">{n}명</span>
      </div>
    </div>
  )
}

// 끝 화면 — 이긴 팀. mine: 내 팀(학생 기기에서는 '우리 팀'으로 말한다)
export function VsResult({ vs, mine = null, className = '' }) {
  if (!vs) return null
  const size = vsSize(vs.n || vs.s)
  if (size > 2) return <GroupResult vs={vs} mine={mine} className={className} />
  const win = vs.win
  const tie = win !== 0 && win !== 1
  const title = tie ? '두 팀이 비겼어요!' : mine == null ? `${TEAMS[win].name} 승리!` : mine === win ? `우리 ${TEAMS[win].name} 승리!` : `${TEAMS[win].name} 승리 — 우리 ${TEAMS[mine].name}도 잘 싸웠어요`
  return (
    <div className={`raid-stamp inline-flex flex-wrap items-center justify-center gap-x-3 gap-y-0.5 rounded-2xl border-2 px-4 py-1.5 font-black text-white ${className}`} style={{ animationDelay: '1.3s', borderColor: tie ? '#fde68a' : TEAMS[win].color, background: tie ? 'rgba(253, 230, 138, 0.15)' : `linear-gradient(180deg, ${TEAMS[win].color}55, ${TEAMS[win].deep}aa)` }} data-testid="raid-vs-result" data-win={tie ? -1 : win}>
      <span className="text-[1.15em]">{tie ? '🤝' : '🏆'} {title}</span>
      <span className="text-[0.8em] font-bold text-white/85">
        한 사람 평균 피해 — <b style={{ color: TEAMS[0].color }}>{TEAMS[0].name} {fmt(vs.s?.[0])}</b> ({vs.n?.[0] ?? 0}명) : <b style={{ color: TEAMS[1].color }}>{TEAMS[1].name} {fmt(vs.s?.[1])}</b> ({vs.n?.[1] ?? 0}명)
      </span>
    </div>
  )
}

// 끝 화면 — 모둠 순위(1등부터). 1등이 여럿이면 공동 1등
function GroupResult({ vs, mine = null, className = '' }) {
  const size = vsSize(vs.n || vs.s)
  const teams = teamsOf(size)
  const s = teams.map((tm) => vs.s?.[tm.id] || 0)
  const ranks = vsRanks(s)
  const order = teams.slice().sort((a, b) => ranks[a.id] - ranks[b.id] || a.id - b.id)
  const firsts = order.filter((tm) => ranks[tm.id] === 1)
  const win = firsts.length === 1 ? firsts[0] : null
  const my = teams[mine] || null
  const title = !win
    ? `${firsts.map((tm) => tm.name).join(' · ')} 공동 1등!`
    : !my
      ? `${win.name} 우승!`
      : my.id === win.id
        ? `우리 ${win.name} 우승!`
        : `${win.name} 우승 — 우리 ${my.name}은 ${ranks[my.id]}등!`
  return (
    <div className={`raid-pop inline-flex max-w-full flex-col items-center gap-1 rounded-2xl border-2 px-4 py-1.5 font-black text-white ${className}`} style={{ animationDelay: '1.3s', borderColor: win ? win.color : '#fde68a', background: win ? `linear-gradient(180deg, ${win.color}55, ${win.deep}aa)` : 'rgba(253, 230, 138, 0.15)' }} data-testid="raid-vs-result" data-win={win ? win.id : -1} data-size={size}>
      <span className="text-[1.15em]">{win ? '🏆' : '🤝'} {title}</span>
      <span className="flex flex-wrap items-center justify-center gap-x-2 gap-y-1 text-[0.8em]">
        {order.map((tm) => (
          <span key={tm.id} className={`whitespace-nowrap rounded-full px-2 py-0.5 ${my?.id === tm.id ? 'ring-2 ring-white' : ''}`} style={{ background: `linear-gradient(180deg, ${tm.color}, ${tm.deep})` }} data-testid="raid-vs-row" data-team={tm.id} data-rank={ranks[tm.id]}>
            {MEDAL[ranks[tm.id] - 1] || `${ranks[tm.id]}등`} {tm.name} <b>{fmt(s[tm.id])}</b>
            <span className="ml-1 text-[0.85em] font-bold text-white/80">{vs.n?.[tm.id] ?? 0}명</span>
          </span>
        ))}
      </span>
      <span className="text-[0.65em] font-bold text-white/70">한 사람 평균 피해로 겨뤘어요</span>
    </div>
  )
}
