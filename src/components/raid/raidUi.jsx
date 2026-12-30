import { useEffect, useMemo, useRef, useState } from 'react'
import { HEROES, heroOf, ROLES, ROLE_ORDER, roleOf, roleCounts } from '../../data/raidHeroes.js'
import { LIFE_MAX, GROG_MULT, GROG_SKILL, moveById, moveState, movePoints } from '../../utils/raidMoves.js'
import { cheer } from '../../utils/fx.js'
import { rushAwards, roleAwards, myAwards } from '../../utils/bossRaid.js'
import { BossArt, HeroArt, WeaponArt, Ico } from '../../raid/raidArt.jsx'
import { weaponById, bestWeapon, powerText } from '../../data/raidWeapons.js'
import Boss3D from './Boss3D.jsx'
import { MissedBoard, WrongList } from './RaidNotes.jsx'
import { DexButton, RecordNews } from './RaidRecord.jsx'
import { VsResult, TeamDot } from './RaidVs.jsx'
import { TEAMS, pickCounts, teamsOf, vsWord, VS_SIZES, vsSize as vsSizeOf } from '../../utils/raidVs.js'
import { SoundSwitches, LabeledSwitch } from '../ui/MuteToggle.jsx'
import { raidSfx, preloadRaidAudio } from '../../raid/raidAudio.js'
import { audioState } from '../../utils/sounds.js'

// 보스전 공용 — 남은 시간, 보스 모습, 체력 막대, 캐릭터 고르기, 보스 등장 장면, 대기실·결과 화면

// 남은 초 — 진행 화면은 방 문서의 시작 시각(startAt)부터, 학생 기기는 문제가 도착한 순간부터 잰다
// (기기마다 시계가 달라도 어긋나지 않게).
export function useRemaining(key, secs, running, startAt = null) {
  // eslint-disable-next-line react-hooks/exhaustive-deps
  const base = useMemo(() => startAt || Date.now(), [key])
  const [now, setNow] = useState(Date.now())
  useEffect(() => {
    if (!running) return
    setNow(Date.now())
    const t = setInterval(() => setNow(Date.now()), 200)
    return () => clearInterval(t)
  }, [running, key])
  // now는 최대 0.2초 늦다(문제가 막 바뀐 렌더에서는 앞 문제 때의 값) — 시작 시각보다 이르면 아직 0초 지난 것으로 본다
  const left = Math.max(0, Math.min(secs, secs - (Math.max(now, base) - base) / 1000))
  return { left, frac: secs ? left / secs : 0 }
}

// 체력 막대 — 금테 안의 붉은 막대. 깎인 만큼이 잠깐 밝게 남았다가 뒤따라 줄어든다. 절반 아래는 주황, 얼마 안 남으면 보라로 깜빡인다.
export function HpBar({ hp, maxHp, className = '' }) {
  const pct = maxHp ? Math.max(0, Math.min(100, (hp / maxHp) * 100)) : 0
  const tone = pct > 50 ? '' : pct > 20 ? 'rk-hp-mid' : 'rk-hp-low'
  return (
    <div className={`rk-hp ${pct > 0 && pct <= 20 ? 'raid-hp-low' : ''} ${className}`}>
      <div className="rk-hp-lag" style={{ width: `${pct}%` }} />
      <div className={`rk-hp-fill ${tone}`} style={{ width: `${pct}%` }} />
      <div className="rk-hp-ticks" />
      <div className="rk-hp-text" data-testid="raid-hp">
        {Math.max(0, hp)} / {maxHp}
      </div>
    </div>
  )
}

// 보스 — 그림을 크게. state: idle(둥실) · rage(체력이 얼마 안 남음) · hit(맞음) · laugh(안 맞음) · down(쓰러짐) · away(도망)
//   cast(큰 기술을 준비한다 — color: 기술의 색) · grog(막혀서 비틀거린다)
export function Boss({ boss, state = 'idle', className = '', color = null }) {
  return (
    <div className={`raid-boss raid-boss-${state} select-none leading-none ${className}`} style={color ? { '--mc': color } : undefined} aria-hidden="true">
      <BossArt boss={boss} />
    </div>
  )
}

// 보스의 말풍선 — 보스 머리 위(부모는 relative)
export function Bubble({ text }) {
  if (!text) return null
  return (
    <div className="pointer-events-none absolute inset-x-0 top-0 z-10 flex justify-center px-2">
      <div className="raid-bubble max-w-full rounded-2xl bg-white px-4 py-2 text-base font-black text-[#1b1440] shadow-xl sm:text-2xl">{text}</div>
    </div>
  )
}

// 등장 장면의 제목 — 각자 속도 모드는 final·bonus를 방 문서에 싣고, 한 문제씩 모드는 마지막 보스가 최종 보스
export const introTitle = (boss) =>
  boss.bonus ? '숨은 보스 등장' : boss.final || (boss.count > 1 && boss.index === boss.count - 1) ? '최종 보스 등장' : '보스 등장'
export const bossNo = (boss) => (boss.count ? `보스 ${boss.index + 1} / ${boss.count}` : `${boss.index + 1}번째 보스`)

// 보스 등장 장면 — 화면 전체를 덮는다(TV). 장면이 끝난 뒤에 싸움이 시작된다.
// three: 3D 장면(있으면 흩어진 블록이 모여 보스가 된다)
export function BossIntro({ boss, hp = 0, three = null }) {
  if (three)
    return (
      <div className="raid-intro" role="status" aria-label={`보스 등장: ${boss.name}`} data-testid="raid-intro">
        <Boss3D api={three} boss={boss} scene="intro" />
        <div className="raid-warn absolute inset-x-0 top-0 z-[2] h-4 sm:h-6" />
        <div className="raid-warn absolute inset-x-0 bottom-0 z-[2] h-4 sm:h-6" />
        <div className="raid-intro-title rk-alarm absolute inset-x-0 top-[8%] z-[2] px-4 text-center text-3xl sm:text-5xl">{introTitle(boss)}</div>
        <div className="absolute inset-x-0 bottom-[7%] z-[2] px-4 text-center">
          <div className="raid-intro-name rk-title text-[clamp(2.6rem,8vw,6.5rem)] leading-tight" style={{ animationDelay: '1.7s' }}>{boss.name}</div>
          <div className="raid-intro-name text-xl font-black text-rose-200 sm:text-3xl" style={{ animationDelay: '2.05s', textShadow: '0 2px 8px #000' }}>
            {bossNo(boss)}{hp > 0 ? ` · 체력 ${hp}` : ''}
          </div>
        </div>
      </div>
    )
  return (
    <div className="raid-intro" role="status" aria-label={`보스 등장: ${boss.name}`} data-testid="raid-intro">
      <div className="raid-warn absolute inset-x-0 top-0 h-6 sm:h-9" />
      <div className="raid-warn absolute inset-x-0 bottom-0 h-6 sm:h-9" />
      <div className="px-4 text-center">
        <div className="raid-intro-title rk-alarm text-3xl sm:text-5xl">
          {introTitle(boss)}
        </div>
        <div className="raid-intro-glow mt-3">
          <div className="raid-intro-boss text-[clamp(8rem,26vw,17rem)] leading-none"><BossArt boss={boss} /></div>
        </div>
        <div className="raid-intro-name rk-title mt-3 text-[clamp(2.6rem,8vw,6.5rem)] leading-tight">{boss.name}</div>
        <div className="raid-intro-name mt-1 text-xl font-black text-rose-200 sm:text-3xl" style={{ animationDelay: '1.45s' }}>
          {bossNo(boss)}
          {hp > 0 ? ` · 체력 ${hp}` : ''}
        </div>
      </div>
    </div>
  )
}

// 캐릭터 고르기 — 기본 공격의 힘은 모두 같고, 에너지를 모아 쓰는 스킬이 다르다
// skills: 스킬을 쓰는 방식(각자 속도)인지 — 방에 들어가기 전에는 모르니 늘 보여 준다
// own: 가진 무기(로그인한 학생) — 캐릭터 옆에 작게 보여 준다
export function HeroPicker({ value, onChange, own = [] }) {
  const picked = HEROES.find((h) => h.id === value) || HEROES[0]
  const held = bestWeapon(own, picked.id)
  return (
    <div>
      <div className="grid grid-cols-5 gap-1.5" role="radiogroup" aria-label="캐릭터 고르기">
        {HEROES.map((h) => {
          const on = h.id === picked.id
          return (
            <button
              key={h.id}
              type="button"
              role="radio"
              aria-checked={on}
              aria-label={h.name}
              onClick={() => onChange(h.id)}
              className={`rounded-2xl px-0.5 py-2 text-center transition active:scale-95 ${on ? 'bg-amber-300 text-amber-950 shadow-lg ring-4 ring-white' : 'bg-white/10 text-white hover:bg-white/20'}`}
            >
              <div className={`relative text-4xl leading-none ${on ? 'raid-boss-idle' : ''}`}><HeroArt p={{ hero: h.id }} scale={1.25} />{bestWeapon(own, h.id) && <span className="absolute bottom-0 right-0 text-lg"><WeaponArt w={bestWeapon(own, h.id)} scale={1.3} /></span>}<span className="absolute left-0.5 top-0 text-base" title={roleOf(h).name}><Ico name={roleOf(h).ico} scale={1} /></span></div>
              <div className="mt-1 whitespace-nowrap text-[11px] font-black tracking-tight">{h.name}</div>
            </button>
          )
        })}
      </div>
      <p className="mt-2 min-h-[3.25rem] rounded-2xl bg-white/10 px-3 py-2 text-center text-sm font-bold leading-snug text-white/85 break-keep" data-testid="raid-skill-info">
        <span className="block" data-testid="raid-role-info"><RoleTag role={roleOf(picked)} className="mr-1 text-xs" /> {roleOf(picked).job}</span>
        <span className="mt-1 block"><Ico name="gem" /> <b className="text-amber-200">{picked.special}</b> · {picked.skill.text}</span>
        {held && <span className="block text-amber-200" data-testid="raid-held"><WeaponArt w={held} scale={1.4} /> {held.name} · {powerText(held)}</span>}
      </p>
    </div>
  )
}

// 보스 진행 표시 — 잡은 보스 ✔, 도망간 보스 ✖, 지금 보스 ●
export function BossDots({ count, log = [], current }) {
  return (
    <span className="inline-flex items-center gap-1">
      {Array.from({ length: count }, (_, i) => {
        const done = log[i]
        return (
          <span
            key={i}
            className={`grid h-6 w-6 place-items-center rounded-full text-xs font-black ${
              done ? (done.defeated ? 'bg-emerald-500 text-white' : 'bg-white/15 text-white/50') : i === current ? 'bg-amber-400 text-amber-950' : 'bg-white/10 text-white/40'
            }`}
          >
            {done ? (done.defeated ? '✔' : '✖') : i + 1}
          </span>
        )
      })}
    </span>
  )
}

export const medal = (r) => (r === 1 ? '🥇' : r === 2 ? '🥈' : r === 3 ? '🥉' : `${r}등`)
// 등수 — 1~3등은 금·은·동 표시
export const Medal = ({ rank }) => (rank <= 3 ? <span className={`rk-medal rk-medal-${rank}`} aria-label={`${rank}등`}>{rank}</span> : <span>{rank}등</span>)
export const stars = (n) => '★'.repeat(n) + '☆'.repeat(Math.max(0, 3 - n))

// 별이 하나씩 쾅쾅 찍힌다
function Stars({ n, className = '' }) {
  return (
    <div className={`font-black tracking-widest ${className}`} aria-label={`별 ${n}개`}>
      {[0, 1, 2].map((i) => (
        <span key={i} className={`raid-stamp inline-block ${i < n ? 'text-amber-300' : 'text-white/25'}`} style={{ animationDelay: `${0.25 + i * 0.3}s` }}>
          <Ico name="star" scale={1.05} style={i < n ? undefined : { filter: 'grayscale(1) brightness(0.4)' }} />
        </span>
      ))}
    </div>
  )
}

// ─── TV: 대기실 ───
// 번호를 크게 띄우고, 들어온 친구(캐릭터)가 톡톡 나타난다. 오늘의 보스는 그림자로만 보여 준다.
// roles: 역할 구성을 보여 준다(각자 속도 모드 — 보스의 큰 기술을 역할이 힘을 모아 막는다)
// ─── 소리 점검 ─── 대기실에서 소리가 켜져 있는지 보고, 눌러서 들어 본다
// tv: 진행 화면(음악 버튼과 '학생 기기 소리' 버튼도 보인다). quiet: 선생님이 학생 기기 소리를 껐다. onQuiet: 그 버튼을 눌렀다
export function SoundCheck({ tv = false, quiet = false, onQuiet, className = '' }) {
  const [msg, setMsg] = useState('')
  useEffect(() => {
    preloadRaidAudio()
  }, [])
  function test() {
    if (!tv && quiet) return setMsg('선생님이 학생 기기 소리를 꺼 두었어요.')
    const ok = raidSfx.test()
    if (ok) setMsg(tv ? '소리가 들렸나요? 안 들리면 TV·컴퓨터 음량을 확인해 주세요.' : '소리가 들렸나요? 안 들리면 기기 음량을 올려요.')
    else if (audioState() !== 'running') setMsg('소리를 여는 중이에요. 한 번 더 눌러 주세요.')
    else setMsg('효과음이 꺼져 있거나 아직 소리를 받는 중이에요. 효과음을 켜고 다시 눌러 주세요.')
  }
  return (
    <div className={`flex flex-col items-center gap-1.5 ${className}`} data-testid="raid-sound">
      <div className="flex flex-wrap items-center justify-center gap-2">
        <span className="text-sm font-black text-white/70">소리</span>
        <SoundSwitches music={tv} />
        {tv && onQuiet && <LabeledSwitch on={!quiet} onClick={onQuiet} name="학생 기기 소리" label={quiet ? '학생 기기 소리 켜기' : '학생 기기 소리 끄기'} icon="📱" iconOff="🔇" />}
        <button type="button" onClick={test} className="rk-ghost h-10 px-4 text-sm font-extrabold text-white" data-testid="raid-sound-test">▶ 소리 시험</button>
      </div>
      {!tv && quiet && !msg && <p className="text-xs font-bold text-white/60" data-testid="raid-quiet">선생님이 학생 기기 소리를 꺼 두었어요. 소리는 TV에서 나와요.</p>}
      {msg && <p className="text-xs font-bold text-amber-100" data-testid="raid-sound-msg" aria-live="polite">{msg}</p>}
    </div>
  )
}

// vs: 팀 대결을 켰는가 · vsSize: 팀 수(2 = 블루팀·레드팀, 3~6 = 모둠) · onVsSize: 팀 수 고르기(없으면 고르는 단추를 안 보인다)
export function RaidLobby({ code, list, bosses, note, busy, onStart, onKick, endless = false, roles = false, quiet = false, onQuiet, tutorial = null, vs = false, onVs = null, vsSize = 2, onVsSize = null }) {
  const shown = endless ? bosses.slice(0, 4) : bosses
  const size = vsSizeOf(vsSize)
  const teams = teamsOf(size)
  const word = vsWord(size)
  const picks = pickCounts(list, size) // 팀 대결 — 학생이 자기 기기에서 고른 팀
  const unpicked = list.length - picks.reduce((a, b) => a + b, 0)
  return (
    <div className="flex flex-1 flex-col items-center justify-center text-center">
      <p className="text-xl font-bold text-white/80 sm:text-3xl">
        각자 기기에서 <b className="text-amber-300">부르마블 → <Ico name="sword" /> 보스전 → 번호 입력</b>
      </p>
      <div className="mt-2 rk-code px-10 py-3 text-[clamp(4rem,12vw,7rem)] leading-none tracking-[0.15em]" data-testid="raid-code">
        {code}
      </div>
      <div className="mt-3 flex items-end justify-center gap-5" aria-label={endless ? '오늘의 보스' : `오늘의 보스 ${bosses.length}마리`}>
        {shown.map((b, i) => (
          <div key={i} className="text-center">
            <div className="raid-boss-idle text-6xl leading-none" style={{ filter: 'brightness(0) drop-shadow(0 0 9px rgba(192, 132, 252, 0.95))', animationDelay: `${i * 0.4}s` }} aria-hidden="true">
              <BossArt boss={b} />
            </div>
            <div className="mt-1 text-xs font-black text-white/50">보스 {i + 1} · ???</div>
          </div>
        ))}
        {endless && <div className="pb-6 text-xl font-black text-white/50">계속…</div>}
      </div>
      <p className="mt-3 text-lg font-bold text-white/70 sm:text-2xl">
        지금 {list.length}명 들어왔어요{note ? ` · ${note}` : ''}
      </p>
      {roles && (
        <RoleRow
          list={list}
          className="mt-2"
          note={
            vs ? (
              <span data-testid="raid-lobby-note" data-picks={picks.join(',')}>
                자기 기기에서 {word}을 골라요 —{' '}
                {teams.map((tm, i) => (
                  <span key={tm.id}>
                    {i > 0 && ' · '}
                    <b className="whitespace-nowrap" style={{ color: tm.color }}>{tm.name} {picks[tm.id]}명</b>
                  </span>
                ))}
                {unpicked > 0 && <> · 아직 안 고름 {unpicked}명(시작하면 사람이 적은 {word}으로)</>}. 보스는 다 같이 잡고, 한 사람 평균 피해로 겨뤄요
              </span>
            ) : null
          }
        />
      )}
      <div className="mt-2 flex max-h-[20vh] max-w-5xl flex-wrap justify-center gap-1.5 overflow-y-auto">
        {list.map((p) => (
          <button key={p.id} onClick={() => onKick(p)} title="눌러서 내보내기" className={`raid-pop rk-chip py-1 text-sm font-extrabold text-white sm:text-base ${vs && size > 2 ? 'px-2' : 'px-3'}`} data-team={vs && teams[p.tp] ? p.tp : ''}>
            {vs && <TeamDot team={p.tp} size={size} />}
            <HeroArt p={p} scale={1.5} /> {p.name}
          </button>
        ))}
      </div>
      <div className="mt-4 flex flex-wrap items-center justify-center gap-3">
        {tutorial && (
          <button onClick={tutorial} className="rounded-2xl border-2 border-amber-300/70 bg-white/10 px-6 py-3.5 text-xl font-black text-amber-100" data-testid="raid-tut-open">
            🎓 하는 법 보여 주기
          </button>
        )}
        <DexButton />
        {onVs && (
          <button onClick={onVs} role="switch" aria-checked={vs} className={`rounded-2xl border-2 px-5 py-3.5 text-xl font-black transition ${vs ? 'border-white text-white' : 'border-white/30 bg-white/10 text-white/70'}`} style={vs ? { background: size > 2 ? `linear-gradient(90deg, ${teams.map((tm) => tm.deep).join(', ')})` : `linear-gradient(90deg, ${TEAMS[0].deep}, ${TEAMS[0].color} 45%, ${TEAMS[1].color} 55%, ${TEAMS[1].deep})` } : undefined} data-testid="raid-vs-toggle" data-on={vs ? 1 : 0}>
            {!vs ? '팀 대결 꺼짐' : size > 2 ? `${size}모둠 대결 켜짐` : `${TEAMS[0].name} vs ${TEAMS[1].name} 대결 켜짐`}
          </button>
        )}
        {onVs && onVsSize && (
          <div className="flex items-center gap-1 rounded-2xl border-2 border-white/20 bg-white/5 p-1" role="group" aria-label="팀 수 고르기" data-testid="raid-vs-size" data-size={vs ? size : 0}>
            {VS_SIZES.map((k) => (
              <button key={k} onClick={() => onVsSize(k)} aria-pressed={vs && size === k} className={`whitespace-nowrap rounded-xl px-3 py-2.5 text-base font-black transition ${vs && size === k ? 'bg-amber-300 text-amber-950' : 'text-white/70 hover:bg-white/10'}`} data-testid={`raid-vs-size-${k}`}>
                {k === 2 ? '2팀' : `${k}모둠`}
              </button>
            ))}
          </div>
        )}
        <button onClick={onStart} disabled={busy || list.length === 0} className="rk-btn px-10 py-4 text-2xl">
          <Ico name="sword" /> 보스전 시작
        </button>
      </div>
      <SoundCheck tv quiet={quiet} onQuiet={onQuiet} className="mt-3" />
    </div>
  )
}

// ─── TV: 결과 ───
// scoreLabel: 순위의 점수가 무엇인지(맞힌 문제 수 · 준 피해)
// missed: 우리 반이 많이 틀린 문제 [{ q, who }] — 있으면 순위와 번갈아 볼 수 있다
// 상 받은 친구들 — 이름은 셋까지, 더 있으면 몇 명인지
const awardNames = (a) => a.names.join(' · ') + (a.more > 0 ? ` 외 ${a.more}명` : '')
export function RaidEnd({ raid, scoreLabel = '맞힌 문제 수', rankTitle = '기여 순위', missed = [], onNew }) {
  const [tab, setTab] = useState('rank')
  const res = raid.result
  const ranking = raid.ranking || []
  useEffect(() => {
    if (res?.stars >= 1) cheer(res.stars >= 3 ? 6 : res.stars >= 2 ? 3 : 1)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])
  const best = ranking.reduce((m, p) => Math.max(m, p.best || 0), 0)
  // 각자 속도 모드(푼 문제 수가 함께 온다)는 공격왕·정확왕·연속왕을, 아니면 가장 긴 연속 정답만
  const awards = ranking.some((p) => p.tried != null) ? rushAwards(ranking) : []
  const roles = awards.length ? roleAwards(ranking) : [] // 역할 시상 — 보스의 기술이 나왔을 때 제 역할을 가장 잘한 친구
  const streakers = !awards.length && best >= 3 ? ranking.filter((p) => p.best === best).slice(0, 4) : []
  return (
    <div className="flex flex-1 flex-col items-center text-center">
      {res ? (
        <>
          <Stars n={res.stars} className="text-[clamp(2.2rem,5vw,4rem)] leading-none" />
          <h2 className="raid-stamp rk-title text-[clamp(2rem,4.6vw,3.8rem)] leading-tight" style={{ animationDelay: '1.1s' }}>{res.title}</h2>
          <p className="mt-1 text-lg font-bold text-white/80 sm:text-2xl">{res.text}</p>
          <div className="mt-2 flex flex-wrap justify-center gap-2">
            {(raid.bossLog || []).map((b, i) => (
              <span key={i} className={`rounded-full px-3.5 py-1 text-base font-black sm:text-lg ${b.defeated ? 'bg-emerald-500' : 'bg-white/15 text-white/60'}`}>
                <BossArt boss={b} scale={1.35} /> {b.name} {b.defeated ? '✔' : '도망'}
              </span>
            ))}
          </div>
          {res.vs && <VsResult vs={res.vs} className="mt-2 text-lg sm:text-2xl" />}
          <p className="mt-2 text-base font-bold text-white/70 sm:text-lg">
            참가 {res.players}명 · 반 전체 정답률 {res.accuracy}% · 맞힌 답 {res.right}개
            {res.damage != null ? ` · 준 피해 ${res.damage}` : ''}
          </p>
          {awards.length > 0 && (
            <div className="mt-2 flex flex-wrap justify-center gap-2">
              {awards.map((a, i) => (
                <span key={a.title} className="raid-stamp rounded-2xl bg-amber-300 px-3.5 py-1 text-base font-black text-amber-950 sm:text-lg" style={{ animationDelay: `${1.5 + i * 0.3}s` }}>
                  {a.icon} {a.title} {awardNames(a)} <span className="text-xs font-bold opacity-70 sm:text-sm">({a.text})</span>
                </span>
              ))}
            </div>
          )}
          {roles.length > 0 && (
            <div className="mt-1.5 flex flex-wrap items-center justify-center gap-x-2 gap-y-1.5" data-testid="raid-role-awards">
              <span className="text-sm font-black text-sky-200 sm:text-base">역할 시상</span>
              {roles.map((a, i) => (
                <span key={a.title} className="raid-stamp rounded-2xl bg-sky-200 px-3 py-1 text-sm font-black text-sky-950 sm:text-base" style={{ animationDelay: `${1.6 + (awards.length + i) * 0.3}s` }}>
                  {a.icon} {a.title} {awardNames(a)} <span className="text-xs font-bold opacity-70 sm:text-sm">({a.text})</span>
                </span>
              ))}
            </div>
          )}
          <RecordNews raid={raid} className="mt-1.5" />
          {streakers.length > 0 && (
            <p className="mt-1 text-base font-bold text-amber-200 sm:text-xl">
              🔥 가장 긴 연속 정답 {best}번 — {streakers.map((p) => p.name).join(' · ')}
            </p>
          )}
          {missed.length > 0 && (
            <div className="mt-3 flex gap-2" role="tablist">
              {[['rank', '순위'], ['why', `💡 많이 틀린 문제 풀이 ${missed.length}`]].map(([id, label]) => (
                <button key={id} role="tab" aria-selected={tab === id} onClick={() => setTab(id)} className={`rounded-full px-5 py-2 text-base font-black sm:text-xl ${tab === id ? 'bg-amber-300 text-amber-950' : 'bg-white/15'}`}>
                  {label}
                </button>
              ))}
            </div>
          )}
          {tab === 'why' && <MissedBoard items={missed} />}
          {tab === 'rank' && ranking.length > 0 && (
            <div className="mt-3 w-full rk-panel-flat p-3 text-left">
              <div className="text-center text-lg font-black text-amber-200 sm:text-xl">
                <Ico name="crown" /> {rankTitle} <span className="text-sm font-bold text-white/60">({ranking.length}명 · {scoreLabel})</span>
              </div>
              <ol className="mt-2 grid gap-1.5" style={{ gridTemplateColumns: `repeat(auto-fill, minmax(${ranking.length > 40 ? 170 : 200}px, 1fr))` }}>
                {ranking.map((p) => (
                  <li key={p.id} className={`flex items-center gap-1.5 rounded-xl px-2.5 py-1 ${p.rank <= 3 ? 'bg-amber-300 text-amber-950' : 'bg-white/90 text-[#1b1440]'}`}>
                    <span className="w-11 shrink-0 whitespace-nowrap text-center text-base font-black"><Medal rank={p.rank} /></span>
                    <span className="text-base"><HeroArt p={p} scale={1.5} /></span>
                    <TeamDot team={p.tm} size={vsSizeOf(res?.vs?.n)} testid="raid-rank-team" />
                    <span className="min-w-0 flex-1 truncate text-base font-black">{p.name}</span>
                    <span className="shrink-0 text-base font-black">{p.score}점</span>
                  </li>
                ))}
              </ol>
            </div>
          )}
        </>
      ) : (
        <p className="mt-10 text-2xl font-bold text-white/70">보스전을 닫았어요.</p>
      )}
      <button onClick={onNew} className="rk-btn rk-btn-dark mt-4 px-6 py-2.5 text-base" data-testid="raid-new">새 보스전 만들기</button>
      <p className="mt-1.5 text-xs font-bold text-white/45">누르면 이 방이 닫히고, 아이들 기기는 번호 넣는 화면으로 돌아가요</p>
    </div>
  )
}

// ─── 학생 기기: 결과 ───
// wrong: 내가 틀린 문제들(RaidNotes의 WrongList), note: 오답 노트에 저장했는지
// points: 이번 판에서 모은 포인트 · shop: 무기 상점(로그인한 학생만)
// solo: 혼자 연습 — { again() 한 번 더, mins 고른 시간(분), best 이 판 전까지의 최고 기록 { bosses, score } 또는 null, fresh 이번에 그 기록을 넘었는가 }
export function PlayerEnd({ score, scoreTitle = '내가 맞힌 문제', pid, raid, wrong = [], note = '', onLeave, points = 0, shop = null, solo = null }) {
  const ranking = raid.ranking || []
  const mine = ranking.find((p) => p.id === pid)
  const res = raid.result
  const prizes = ranking.some((p) => p.tried != null) ? myAwards(ranking, pid) : []
  // 반 친구가 많아도 내 줄이 바로 보이게 — 순위 칸 안에서만 움직인다(화면이 풀이를 지나쳐 내려가지 않게)
  const myRow = useRef(null)
  const listEl = useRef(null)
  useEffect(() => {
    const box = listEl.current
    const row = myRow.current
    if (box && row) box.scrollTop = row.offsetTop - box.clientHeight / 2 + row.clientHeight / 2
  }, [ranking.length])
  useEffect(() => {
    if (res?.stars >= 1) cheer(res.stars >= 3 ? 3 : 1)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])
  return (
    <div className="flex flex-1 flex-col items-center py-4 text-center">
      {res ? (
        <>
          <Stars n={res.stars} className="text-4xl" />
          <p className="rk-title mt-1 text-4xl">{res.title}</p>
          <p className="mt-1 text-sm font-bold text-white/70">{res.text} · {solo ? '' : raid.party ? '우리 ' : '반 전체 '}정답률 {res.accuracy}%</p>
          {res.vs && <VsResult vs={res.vs} mine={mine?.tm ?? null} className="mt-2 text-base" />}
        </>
      ) : (
        <p className="mt-6 text-2xl font-black">보스전이 끝났어요</p>
      )}
      <div className="rk-paper mt-3 px-6 py-3">
        <div className="text-sm font-extrabold text-slate-500">{scoreTitle}</div>
        <div className="rk-display text-4xl"><Ico name="star" /> {mine?.score ?? score ?? 0}점</div>
        {mine?.tried > 0 && <div className="mt-0.5 text-base font-extrabold text-slate-600" data-testid="raid-solved">{mine.tried}문제 풀어서 {mine.right}문제 맞혔어요</div>}
        {mine && !solo && (
          <div className="mt-1 text-xl font-black text-amber-600">
            <Medal rank={mine.rank} /> <span className="text-base font-bold text-slate-500">/ {ranking.length}명</span>
          </div>
        )}
        {solo && (
          <div className="mt-1 text-sm font-extrabold text-slate-600" data-testid="raid-solo-best">
            {solo.fresh && <span className="raid-stamp mb-0.5 inline-block rounded-full bg-amber-300 px-3 py-0.5 text-base font-black text-amber-950">🎉 새 최고 기록!</span>}
            <span className="block">{solo.best ? `${solo.fresh ? '전 기록' : `내 최고 기록(${solo.mins}분)`}: 보스 ${solo.best.bosses}마리 · 피해 ${solo.best.score}` : `첫 기록이에요(${solo.mins}분). 다음엔 이 기록을 넘어 봐요!`}</span>
          </div>
        )}
      </div>
      {!solo && prizes.length > 0 && (
        <div className="mt-2 flex flex-wrap justify-center gap-1.5" data-testid="raid-my-awards">
          {prizes.map((a) => (
            <span key={a.title} className="raid-stamp rounded-2xl bg-amber-300 px-3 py-1 text-sm font-black text-amber-950">
              {a.icon} {a.title} <span className="text-xs font-bold opacity-70">({a.text})</span>
            </span>
          ))}
        </div>
      )}
      {points > 0 && <p className="mt-2 text-base font-black text-amber-200" data-testid="raid-earned">이번 보스전에서 포인트 <Ico name="coin" /> {points}점을 모았어요</p>}
      {shop && <div className="mt-3 w-full max-w-2xl">{shop}</div>}
      {!solo && !!ranking.length && (
        <div className="mt-4 w-full max-w-sm">
        <p className="pb-1 text-center text-sm font-black text-amber-200"><Ico name="crown" /> 순위 ({ranking.length}명)</p>
        <ol ref={listEl} className="relative max-h-[42vh] space-y-1 overflow-y-auto rounded-2xl bg-black/20 p-2 text-left">
          {ranking.map((p) => (
            <li key={p.id} ref={p.id === pid ? myRow : undefined} className={`flex items-center gap-2 rounded-xl px-3 py-1.5 text-sm font-bold ${p.id === pid ? 'bg-amber-300 text-amber-950 ring-2 ring-white' : 'bg-white/10 text-white/90'}`}>
              <span className="w-9 shrink-0 text-center font-black"><Medal rank={p.rank} /></span>
              <span><HeroArt p={p} scale={1.6} /></span>
              <TeamDot team={p.tm} size={vsSizeOf(res?.vs?.n)} tiny />
              <span className="min-w-0 flex-1 truncate font-black">{p.name}</span>
              <span className="shrink-0 font-black">{p.score}점</span>
            </li>
          ))}
        </ol>
        </div>
      )}
      <WrongList items={wrong} note={note} />
      {solo && <button onClick={solo.again} className="rk-btn mt-6 px-8 py-3.5 text-xl" data-testid="raid-solo-again">한 번 더 ▶</button>}
      <button onClick={onLeave} className={`rk-btn rk-btn-dark px-6 py-3 ${solo ? 'mt-3' : 'mt-6'}`}>{solo ? '그만하기' : '처음으로'}</button>
    </div>
  )
}

// 캐릭터 한 칸 — TV의 '우리 반 용사들'. 공격이 여기서 날아간다(바깥에서 ref로 자리를 잡는다). ready: 에너지가 다 차서 스킬을 쓸 수 있다
// role: 역할 아이콘을 보여 준다 · call: 지금 보스의 기술을 막을 주인공 역할이다(빛난다)
// ─── 보스 전리품 ─── 상자가 잠깐 흔들리다 열리고, 받은 포인트가 나온다
const LOOT_TONE = ['rk-loot-wood', 'rk-loot-silver', 'rk-loot-gold']
export function LootChest({ loot, quiet = false, className = '' }) {
  const [open, setOpen] = useState(false)
  useEffect(() => {
    const t = setTimeout(() => {
      setOpen(true)
      if (!quiet) raidSfx.ready()
    }, 900)
    return () => clearTimeout(t)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])
  return (
    <div className={`rk-loot ${LOOT_TONE[loot.tier] || LOOT_TONE[0]} ${open ? 'rk-loot-open' : ''} ${className}`} data-testid="raid-loot" data-tier={loot.id} data-open={open ? '1' : '0'} aria-live="polite">
      <span className="rk-loot-box"><Ico name={open ? 'chest-open' : 'chest'} scale={1} /></span>
      <span className="min-w-0 text-left">
        <b className="block text-lg leading-tight">{open ? `${loot.name}를 열었다!` : '보물 상자가 나왔다!'}</b>
        <span className="block text-sm font-bold opacity-80">{open ? <>포인트 <b className="text-xl" data-testid="raid-loot-pts">+{loot.pts}</b></> : '두근두근…'}</span>
      </span>
    </div>
  )
}
export function HeroTile({ p, value, sub, dim = false, ready = false, innerRef, small = false, role = false, call = false, loot = null, down = false }) {
  const h = heroOf(p)
  const w = weaponById(p.wp)
  return (
    <div ref={innerRef} className={`rk-tile ${dim && !call ? 'rk-tile-dim' : ''} ${call ? 'rk-tile-call' : ready ? 'raid-ready' : ''} ${down ? 'rk-tile-down' : ''}`} style={{ '--c': h.color }} data-role={roleOf(h).id} data-down={down ? 1 : undefined}>
      {down && <span className="rk-tile-zz" aria-label="쉬는 중" data-testid="raid-tile-down">💤</span>}
      {role && <span className="rk-tile-role" title={roleOf(h).name}><Ico name={roleOf(h).ico} scale={1} /></span>}
      {ready && <span className="rk-tile-ready text-base" aria-label="스킬 준비"><Ico name="star" /></span>}
      {loot != null && <span className={`rk-tile-loot ${LOOT_TONE[loot] || LOOT_TONE[0]}`} data-testid="raid-tile-loot" aria-label="보물 상자"><Ico name="chest" scale={1} /></span>}
      <div className={`relative ${small ? 'text-[1.7rem]' : 'text-[2.3rem]'} leading-none`}>
        <span className="rk-face"><HeroArt p={p} scale={1} /></span>
        {w && <span className="rk-tile-arm text-[0.6em]" data-testid="raid-tile-weapon"><WeaponArt w={w} scale={1} /></span>}
      </div>
      <div className="mt-0.5 truncate text-[11px] font-black leading-tight text-white/90">{p.name}</div>
      {value != null && <div className="rk-tile-val text-sm">{value}{sub || ''}</div>}
    </div>
  )
}

// ═══════════════ 레이드 요소 — 역할 · 공격대 생명 · 보스의 큰 기술 ═══════════════
export const RoleTag = ({ role, className = '' }) => (
  <span className={`rk-role ${className}`} style={{ '--c': role.color }} data-role={role.id}>
    <Ico name={role.ico} scale={1} /> {role.name}
  </span>
)
// 대기실 — 우리 공격대의 역할 구성
export function RoleRow({ list, className = '', note = null }) {
  const counts = roleCounts(list)
  const none = list.length >= 4 ? ROLE_ORDER.filter((r) => !counts[r]) : []
  return (
    <div className={`text-center ${className}`} data-testid="raid-roles">
      <div className="flex flex-wrap items-center justify-center gap-2 text-base sm:text-xl">
        {ROLE_ORDER.map((r) => (
          <span key={r} className={`rk-role ${counts[r] ? '' : 'rk-role-none'}`} style={{ '--c': ROLES[r].color }} data-role={r} data-count={counts[r]}>
            <Ico name={ROLES[r].ico} scale={1} /> {ROLES[r].name} <b className="rk-display text-amber-200">{counts[r]}</b>
          </span>
        ))}
      </div>
      <p className="mt-1 text-sm font-bold text-white/60 sm:text-base">
        {none.length ? <span className="text-amber-200">{none.map((r) => ROLES[r].name).join('·')} 역할이 아직 없어요. </span> : null}
        {note || '보스의 큰 기술은 역할이 힘을 모아 막아요 — 골고루 있으면 유리해요'}
      </p>
    </div>
  )
}
// 공격대 생명 — 하트 n칸
export function Life({ n, max = LIFE_MAX, className = '' }) {
  const shown = Math.max(0, Math.min(max, n ?? max))
  const was = useRef(shown)
  const [fx, setFx] = useState('')
  useEffect(() => {
    if (shown === was.current) return
    setFx(shown < was.current ? 'rk-life-hit' : 'rk-life-up')
    was.current = shown
    const t = setTimeout(() => setFx(''), 750)
    return () => clearTimeout(t)
  }, [shown])
  return (
    <span className={`rk-life ${fx} ${className}`} data-testid="raid-life" data-life={shown} role="img" aria-label={`공격대 생명 ${shown}칸`}>
      {Array.from({ length: max }, (_, i) => (
        <span key={i} className={`rk-heart ${i < shown ? '' : 'rk-heart-off'}`}><Ico name="heart" scale={1} /></span>
      ))}
    </span>
  )
}

// 방 소식(mv)이 이 기기에 도착한 때를 기억한다 — 남은 시간을 이 기기 시계로 재려고(기기마다 시계가 달라도 어긋나지 않게).
// 돌려주는 것: { at 도착한 시각, fresh 화면을 보는 중에 도착했는가 }
export function useMoveClock(raid) {
  const ref = useRef({ w: undefined, at: 0, fresh: false, seen: false })
  if (raid) {
    const w = raid.mv?.w ?? null
    const c = ref.current
    if (!c.seen) ref.current = { w, at: Date.now(), fresh: false, seen: true }
    else if (c.w !== w) ref.current = { w, at: Date.now(), fresh: true, seen: true }
  }
  return ref.current
}
// 화면에 띄울 기술 상태 — phase: cast(준비 중) · tally(시간이 끝나 세는 중) · grog(막아서 보스가 비틀거린다) · fail(못 막았다, 잠깐만)
export function moveView(mv, clock, now) {
  const move = moveById(mv?.kind, mv?.fam)
  if (!move) return null
  const base = { move, n: mv.n, got: mv.got || 0, need: mv.need || 1, wipe: !!mv.wipe }
  const live = moveState(mv, clock.at, now, clock.fresh)
  if (live?.casting) return { ...base, phase: 'cast', left: live.left, total: (mv.secs || 20) * 1000 }
  if (live?.grog) return { ...base, phase: 'grog', left: live.left, total: move.grog * 1000 }
  if (mv.state === 'cast' && clock.fresh && now - clock.at < (mv.t || 0) + 6000) return { ...base, phase: 'tally', left: 0, total: 1 }
  if (mv.state === 'fail' && clock.fresh && now - clock.at < 4500) return { ...base, phase: 'fail', left: 0, total: 1 }
  return null
}
// 보스의 큰 기술 알림 — TV(big)와 학생 기기가 함께 쓴다.
// mine: 내 역할(학생 기기) · my: 이번 기술에 내가 보탠 점수
export function MoveBanner({ view, big = false, mine = null, my = 0, className = '' }) {
  if (!view) return null
  const { move, phase } = view
  const role = ROLES[move.role]
  const size = big ? 'text-2xl sm:text-3xl' : 'text-lg lg:text-2xl'
  const secs = Math.max(0, Math.ceil(view.left / 1000))
  if (phase === 'grog')
    return (
      <div className={`rk-move rk-move-grog ${size} ${className}`} data-testid="raid-move" data-kind={move.id} data-phase={phase} aria-live="polite">
        <div className="rk-move-top">
          <span className="rk-move-name">{move.ok}</span>
          <span className="rk-move-time">{secs}</span>
        </div>
        <div className="rk-move-call text-[0.68em]">
          보스가 비틀거린다! 지금 피해 <span className="rk-grog-tag">{GROG_MULT}배</span>
          {mine === 'dps' ? <> · 내 스킬은 <span className="rk-grog-tag">{GROG_SKILL}배</span></> : big ? <> · 공격 역할의 스킬은 {GROG_SKILL}배</> : null}
        </div>
        <div className="rk-move-gauge" style={{ height: '0.7em' }}><div className="rk-move-fill" style={{ width: `${Math.max(0, Math.min(100, (view.left / view.total) * 100))}%` }} /></div>
      </div>
    )
  if (phase === 'fail')
    return (
      <div className={`rk-move ${move.hurts ? 'rk-move-fail' : 'rk-move-miss'} ${size} ${className}`} data-testid="raid-move" data-kind={move.id} data-phase={phase} aria-live="polite">
        <div className="rk-move-top"><span className="rk-move-name">{move.fail}</span></div>
        <div className="rk-move-call text-[0.68em]">{view.wipe ? '공격대가 쓰러졌다… 보스가 기운을 되찾았다!' : move.hurts ? <>공격대 생명 <Ico name="heart" scale={1} /> −1</> : move.drain ? '보스가 체력을 되찾았다!' : '다음 빈틈을 노리자'}</div>
      </div>
    )
  const key = mine === move.role
  return (
    <div className={`rk-move rk-move-cast ${size} ${className}`} style={{ '--mc': move.color }} data-testid="raid-move" data-kind={move.id} data-phase={phase} aria-live="polite">
      <div className="rk-move-top">
        <span className="rk-move-warn">!</span>
        <span className="rk-move-name">{move.name}</span>
        {move.sign && <span className="rk-move-sign" data-testid="raid-move-sign">고유 기술</span>}
        <span className="rk-move-time" data-testid="raid-move-left">{phase === 'tally' ? '…' : secs}</span>
      </div>
      {big && <div className="rk-move-flavor text-[0.56em]">{move.warn}{move.drain ? ' 못 막으면 체력을 되찾는다!' : ''}</div>}
      <div className="rk-move-call text-[0.68em]"><Ico name={role.ico} scale={1.1} /> {move.call}</div>
      <div className="rk-move-gauge">
        <div className="rk-move-fill" style={{ width: `${Math.max(0, Math.min(100, (view.got / view.need) * 100))}%` }} />
        <span className="rk-move-num" data-testid="raid-move-gauge">{move.unit} {Math.min(view.got, view.need)} / {view.need}</span>
      </div>
      {mine && (
        <div className="rk-move-mine" data-testid="raid-move-mine">
          {key ? <><b>내 차례!</b> 맞히면 {move.unit} +{movePoints(mine, move)} · 스킬은 +{movePoints(mine, move, true)}</> : <>맞히면 {move.unit} +{movePoints(mine, move)} · {role.name} 역할을 도와요</>}
          {my > 0 && <> · 내가 보탠 {move.unit} <b>{my}</b></>}
        </div>
      )}
    </div>
  )
}
