import { TEAMS, vsShare, vsLead } from '../../utils/raidVs.js'

// ─── 두 공격대 대결 — 팀 이름표 · 줄다리기 막대 · 결과 ───
const fmt = (x) => (Math.round((x || 0) * 10) / 10).toFixed(1)

export const TeamTag = ({ team, className = '' }) =>
  team === 0 || team === 1 ? (
    <span className={`inline-block rounded-full px-2 py-0.5 font-black text-white ${className}`} style={{ background: `linear-gradient(180deg, ${TEAMS[team].color}, ${TEAMS[team].deep})`, boxShadow: '0 2px 0 rgba(0,0,0,0.45)' }} data-testid="raid-team" data-team={team}>
      {TEAMS[team].name}
    </span>
  ) : null

// 대기실 — 팀 고르기(학생 기기). n: 팀마다 고른 사람 수(방 문서에서 온다 — 2초쯤 늦을 수 있다) · mine: 내가 고른 팀 · err: 적지 못했을 때의 안내
export function TeamPick({ n, mine, onPick, err = '', className = '' }) {
  return (
    <div className={`w-full max-w-md ${className}`} data-testid="raid-team-pick" data-mine={mine ?? ''}>
      <p className="text-sm font-extrabold text-amber-200">팀 대결! 우리 팀을 골라요</p>
      <div className="mt-1.5 grid grid-cols-2 gap-2">
        {TEAMS.map((tm) => {
          const on = mine === tm.id
          return (
            <button
              key={tm.id}
              onClick={() => onPick(tm.id)}
              aria-pressed={on}
              className={`rounded-2xl border-[3px] px-2 py-2.5 font-black text-white transition active:translate-y-0.5 ${on ? 'border-white' : mine == null ? 'border-transparent' : 'border-transparent opacity-70'}`}
              style={{ background: `linear-gradient(180deg, ${tm.color}, ${tm.deep})`, boxShadow: '0 4px 0 rgba(0,0,0,0.45)' }}
              data-testid={`raid-team-${tm.id}`}
            >
              <span className="block text-xl">{on && '✓ '}{tm.name}</span>
              <span className="block text-xs font-bold text-white/85">{on ? '우리 팀 · ' : ''}{n?.[tm.id] ?? 0}명</span>
            </button>
          )
        })}
      </div>
      <p className={`mt-1.5 text-xs font-bold break-keep ${err ? 'text-rose-200' : 'text-white/60'}`} data-testid="raid-team-note">{err || (mine == null ? '안 고르면 시작할 때 사람이 적은 팀으로 가요.' : '시작하기 전까지 바꿀 수 있어요.')}</p>
    </div>
  )
}

// 줄다리기 막대 — s: [블루팀 평균, 레드팀 평균] · n: [블루팀 수, 레드팀 수] · mine: 내 팀(학생 기기) · big: TV
export function VsBar({ s, n = null, mine = null, big = false, className = '' }) {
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

// 끝 화면 — 이긴 팀. mine: 내 팀(학생 기기에서는 '우리 팀'으로 말한다)
export function VsResult({ vs, mine = null, className = '' }) {
  if (!vs) return null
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
