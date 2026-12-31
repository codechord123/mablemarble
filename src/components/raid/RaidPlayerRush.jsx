import { useEffect, useMemo, useRef, useState } from 'react'
import MathText from '../ui/MathText.jsx'
import ShapeDiagram from '../ui/ShapeDiagram.jsx'
import FractionInput, { detectInputMode } from '../ui/FractionInput.jsx'
import { shakeEl, popEl } from '../../utils/juice.js'
import { isCorrect } from '../../utils/questionPicker.js'
import { useHideSoundToggle, SoundMini } from '../ui/MuteToggle.jsx'
import { rushNext, rushAnswer, castSkill, answerText, stunMs, readLockMs, guessFastMs, ENERGY_MAX } from '../../utils/bossRaid.js'
import { TeamTag, VsBar, TeamPick } from './RaidVs.jsx'
import { TEAMS, teamOf, vsSize, teamLook, VS_MAX } from '../../utils/raidVs.js'
import RaidTutorial from './RaidTutorial.jsx'
import { tutSeen } from '../../utils/raidTutorial.js'
import { LIFE_MAX, GROG_MULT, GROG_SKILL, COMBO_WINDOW, moveState, movePoints, addMovePoints, addRoleStats, wakeUntil } from '../../utils/raidMoves.js'
import { useFreshApp } from '../../utils/appVersion.js'
import { subscribeRaid, saveProgress, pickTeam, isGone, timed } from '../../raid/raidStore.js'
import { heroOf, roleOf } from '../../data/raidHeroes.js'
import { flyEmoji, popText, spark, flashScreen, buzz } from '../../raid/raidFx.js'
import { BossArt, HeroArt, shotOf, Ico , warmBossArt } from '../../raid/raidArt.jsx'
import { raidSfx, setRaidQuiet } from '../../raid/raidAudio.js'
import { useRaidMusic } from '../../raid/useRaidMusic.js'
import { noteAnswer, noteBonus, pendingPoints } from '../../raid/raidNotes.js'
import { useWallet, armsOf, loadWallet, sendNotes, buyWeapon } from '../../raid/raidWallet.js'
import { buyArm, guestArms, LOOT, bossLoot, claimLoot, lootClaimed } from '../../utils/raidArms.js'
import { bestWeapon, weaponById } from '../../data/raidWeapons.js'
import { useAccount } from '../../account/store.js'
import { HpBar, Boss, PlayerEnd, Medal, introTitle, Life, MoveBanner, RoleTag, useMoveClock, moveView, SoundCheck, LootChest } from './raidUi.jsx'
import { useBoss3d, hitBoss3d, strikeBoss3d } from './Boss3D.jsx'
import BossStage, { useWide } from './BossStage.jsx'
import Toggle3D from './Toggle3D.jsx'
import WeaponShop, { WeaponCharge } from './WeaponShop.jsx'

// 반 전체 보스전 · 각자 속도 모드 — 학생 기기 화면.
// 문제를 자기 속도로 푼다. 맞히면 바로 보스를 공격하고 다음 문제로 넘어간다. 틀리면 정답과 풀이를 보고 넘어간다.
// 맞힐 때마다 에너지가 차고, 다 차면 직업 스킬을 직접 눌러 쓴다. 문제는 끝이 없어서 보스가 바뀌어도 이어서 푼다.
// 맞히면 포인트도 모인다. 보스와 보스 사이(그리고 대기실·끝난 뒤)에 상점이 열려 무기를 산다. 틀린 문제는 조금 뒤에 한 번 다시 나온다.
// 넓은 화면은 왼쪽에 큰 보스, 오른쪽에 문제와 답. 좁은 화면은 보스를 위에 작게 둔다.
// 보스가 큰 기술을 예고하면(방 소식의 mv) 그동안 맞힌 답과 쓴 스킬이 '막는 점수'가 된다 — 내 역할이 그 기술의 주인공이면 더 크게.
// 막아서 보스가 비틀거리는 동안(그로기)에는 피해가 2배다.
// 채점은 이 기기에서 바로 한다(문제와 정답을 입장할 때 한 번 받았다). 서버에는 내 기록만, 1.5초에 한 번까지만 적는다.
const CIRCLED = ['①', '②', '③', '④', '⑤', '⑥']
const CHOICE_BG = ['#e5484d', '#3e63dd', '#2f9e5f', '#e8a317', '#8e4ec6', '#0d9488']
const SAVE_GAP = 1500
const EMPTY = { s: 0, d: 0, k: 0, b: 0, t: 0, w: 0, bd: {}, e: 0, u: 0, fx: null, x: {}, pt: 0, rq: [], rt: 0, own: [], wp: null, mv: null }
const mmss = (s) => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, '0')}`
const localKey = (code, pid) => `boomarble_raid_rush_${code}_${pid}`
// 혼자 연습은 판마다 방 번호가 다르다 — 지난 판들이 이 기기에 남긴 기록을 치운다(prefix로 시작하는 방 번호의 것만)
export function forgetLocalRuns(prefix) {
  try {
    Object.keys(localStorage).filter((k) => k.startsWith(`boomarble_raid_rush_${prefix}`)).forEach((k) => localStorage.removeItem(k))
  } catch {
    /* 못 치워도 괜찮다 */
  }
}

// 이 기기에 남겨 둔 기록 — 서버에 적기 직전에 새로고침해도 푼 문제가 되돌아가지 않게
// room: 방을 만든 시각 — 예전에 같은 번호를 쓴 다른 방의 기록(포인트·무기 포함)이 섞이지 않게
function readLocal(code, pid, room) {
  try {
    const d = JSON.parse(localStorage.getItem(localKey(code, pid)) || 'null')
    return d && d.room && room && d.room !== room ? null : d
  } catch {
    return null
  }
}
function writeLocal(code, pid, data) {
  try {
    localStorage.setItem(localKey(code, pid), JSON.stringify(data))
  } catch {
    /* 못 남겨도 괜찮다 */
  }
}

// 스킬을 쓴 순간의 장면 — 문제를 가리지 않게 보스 쪽(넓은 화면은 왼쪽 칸, 좁은 화면은 맨 위)에만 나온다
// mult: 보스가 비틀거리는 동안 쓴 스킬의 피해 배수
function CutIn({ hero, self, className = '', mult = 1 }) {
  return (
    <div className={`pointer-events-none z-[61] ${className}`} data-testid="raid-cutin" aria-live="polite">
      <div className="raid-cutin flex h-36 items-center justify-center overflow-hidden" style={{ background: `linear-gradient(90deg, transparent, ${hero.color} 14%, #1b1440 50%, ${hero.color} 86%, transparent)` }}>
        <div className="raid-cutin-hero flex items-center gap-3">
          <span className="text-7xl leading-none sm:text-8xl"><HeroArt p={self} full scale={1.5} /></span>
          <span className="whitespace-nowrap text-3xl font-black text-white sm:text-4xl" style={{ textShadow: '0 3px 0 #000' }}>{hero.special}!</span>
          {mult > 1 && <span className="rk-grog-tag text-2xl sm:text-3xl" data-testid="raid-cutin-mult">{mult}배</span>}
        </div>
      </div>
    </div>
  )
}
// 걸려 있는 스킬 효과를 글로
const fxText = (fx) => (fx?.n > 0 ? `${fx.double ? '피해 2배' : fx.plus ? `맞히면 +${fx.plus}` : '연속 지키기'} · ${fx.n}문제 남음` : '')

const SILENT_MS = 75000 // TV의 소식이 이만큼 없으면 '소식이 끊겼어요'를 알린다
const CW_LAG = 400 // 합동 공격이 모이는 중이라는 소식이 TV에서 여기까지 오는 데 걸리는 시간쯤(ms) — 남은 시간에서 뺀다
// solo: 혼자 연습일 때만 — { next() 다음 보스로(기다리지 않고), again() 한 번 더, mins 고른 시간(분) }.
//   방은 이 기기 안에 있고(raid/raidLocal.js) TV가 없다 — TV·친구를 말하는 안내를 바꾸고, 보스 사이에 '다음 보스' 단추를 둔다.
// party: 친구 방의 방장 기기일 때만 — { roster 들어온 친구들, start() 시작, next() 다음 보스로(기다리지 않고), kick(id) 내보내기, err 진행하다 생긴 문제 }.
//   친구 방(방 문서의 party)은 학생이 연 방이다. TV가 없고 방장 기기가 진행한다 — TV를 말하는 안내를 바꾸고, 음악을 학생 기기가 튼다.
export default function RaidPlayerRush({ code, pid, self, keyData, onLeave, onKicked, onClosed, solo = null, party = null }) {
  useHideSoundToggle()
  const { questions } = keyData
  const hero = heroOf(self)
  const role = roleOf(hero)
  const me = useAccount((s) => s.me)
  const wide = useWide()
  const three = useBoss3d({ on: wide, lite: true })
  const [raid, setRaid] = useState(undefined)
  const [err, setErr] = useState('')
  const [myTeam, setMyTeam] = useState(Number.isInteger(self.tp) && self.tp >= 0 && self.tp < VS_MAX ? self.tp : null) // 대기실에서 고른 팀(팀 대결 · 모둠 대항전을 켠 방)
  const [teamErr, setTeamErr] = useState('')
  const [now, setNow] = useState(Date.now())
  // 내 기록 — 서버 것과 이 기기 것 가운데 더 많이 푼 쪽
  const saved = () => readLocal(code, pid, self.room)
  const [stats, setStats] = useState(() => {
    const local = saved()
    const server = self.stats
    const pick = (local?.stats?.t || 0) > (server?.t || 0) ? local.stats : server
    return { ...EMPTY, ...(pick || {}) }
  })
  // 지금 화면의 문제 { idx(문제 번호), retry(아까 틀려서 다시 나온 문제), at(보인 때) } — 내 기록을 따라 차례가 정해진다
  const [cur, setCur] = useState(() => ({ ...rushNext(questions, pid, stats), at: Date.now() }))
  const [result, setResult] = useState(null) // 방금 답한 결과 { ok, damage, power, arm, points, retry, kept, until }
  const [prev, setPrev] = useState(null) // 바로 앞에 푼 문제 { q, ok, mine } — 풀이를 다시 볼 수 있게
  const [wrongPick] = useState(() => ({ ...(saved()?.picks || {}) })) // 문제 번호 → 내가 마지막에 낸 틀린 답
  const [pick, setPick] = useState(null)
  const [draft, setDraft] = useState({ str: '', valid: false })
  const [text, setText] = useState('')
  const [localHp, setLocalHp] = useState(null) // 내가 방금 깎은 것까지 반영한 보스 체력(서버 소식은 몇 초 늦다)
  const [hitKey, setHitKey] = useState(0)
  const [cutin, setCutin] = useState(null) // 스킬을 쓴 순간의 장면 { key, damage }
  const [note, setNote] = useState('') // 오답 노트에 저장했는지
  const [saveState, setSaveState] = useState('') // '' | 'slow'
  // 틀리고 쉬는 중에 새로고침했으면 남은 만큼 마저 쉰다. 찍기 멈춤도 여기에 적어 둔다 — 멈춘 사이에 새 보스가 나와 문제가 넘어가도 마저 멈춘다
  const [restUntil, setRestUntil] = useState(() => Number(saved()?.stunUntil) || 0)
  const [comboHit, setComboHit] = useState(null) // 방금 터진 합동 공격 { key, count, bonus, mine }
  const [comboWait, setComboWait] = useState(null) // 합동 공격이 모이는 중 { key, got, need, ms 남은 시간, until 끝나는 때 }
  const [tutorial, setTutorial] = useState(false) // 대기실의 연습(튜토리얼)을 열었는가
  const resultRef = useRef(null)
  resultRef.current = result
  const sync = useRef({ key: '', at: Date.now(), left: 0 })
  const heard = useRef(Date.now()) // 방 소식을 마지막으로 들은 때(TV가 살아 있는지 볼 때 쓴다)
  const statsRef = useRef(stats)
  statsRef.current = stats
  const save = useRef({ timer: null, last: 0, dirty: false, busy: false })
  const readIdx = useRef(-1) // 읽는 시간이 이미 한 번 지난 문제의 번호
  const shownAt = useRef(0) // 문제가 (다시) 보이기 시작한 때
  const answered = useRef(false) // 이 문제에 이미 답했다 — 빠르게 두 번 눌러도 한 번만 센다
  const cardEl = useRef(null)
  const answerEl = useRef(null)
  const bossEl = useRef(null)
  const scoreEl = useRef(null)

  useEffect(
    () =>
      subscribeRaid(
        code,
        (data) => {
          if (data) {
            heard.current = Date.now()
            // 남은 시간은 TV가 시간을 적어 보낸 소식에만 맞춘다 — 시간이 안 담긴 소식(치유·합동 공격·깨우기·소리 끄기)에 맞추면
            // 지난번에 받은 '남은 시간'을 지금 받은 것처럼 다시 세게 되어, 시계가 몇 초씩 되돌아간다
            const key = `${data.phase}:${data.boss?.index}:${data.startedAt}:${data.left}`
            if (key !== sync.current.key) sync.current = { key, at: Date.now(), left: Number(data.left) || 0 }
          }
          setRaid(data)
        },
        (e) => setErr(e.message),
      ),
    [code],
  )
  // 곧 나올 보스의 그림(넓은 화면은 3D 모델도)을 미리 받아 둔다 — 보스가 나타났는데 그림이 늦게 떠서 빈칸으로 보이지 않게
  const planned = keyData.bosses
  const doneBosses = raid?.bossLog?.length || 0
  useEffect(() => {
    if (!planned?.length || !raid || raid.phase === 'end') return
    const next = [planned[doneBosses % planned.length], planned[(doneBosses + 1) % planned.length]]
    next.forEach(warmBossArt)
    if (three) three.preload(next[0])
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [three, planned, doneBosses, !raid])
  // 선생님이 '학생 기기 소리'를 껐으면 이 기기의 효과음을 멈춘다(나가면 원래대로)
  const quiet = !!raid?.quiet
  useEffect(() => {
    setRaidQuiet(quiet)
    return () => setRaidQuiet(false)
  }, [quiet])
  const kicked = raid === null || !!raid?.kicked?.includes(pid)
  useEffect(() => {
    if (kicked) onKicked()
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [kicked])
  useFreshApp(!solo && !party && raid?.phase === 'lobby') // 대기실에서 기다리는 동안 — 오래 열어 둔 기기는 새 버전으로(새로고침해도 이 방으로 바로 돌아온다)
  // 선생님이 방을 닫았으면 저절로 나온다(예전 방에 남지 않게)
  const closed = !!raid?.closed
  useEffect(() => {
    if (closed && !kicked) onClosed?.({ party: !!raid?.party })
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [closed])

  const phase = raid?.phase
  const boss = raid?.boss
  const st = raid?.stats
  // 단계가 바뀔 때의 소리 — 보스 등장(작게), 보스를 쓰러뜨렸거나 놓쳤을 때. 들어오자마자(새로고침)는 조용히.
  const phaseKey = phase ? `${phase}:${boss?.index ?? -1}` : ''
  const lastPhase = useRef(null)
  useEffect(() => {
    if (!phaseKey) return
    const first = lastPhase.current === null
    lastPhase.current = phaseKey
    if (first) return
    if (phase === 'intro') raidSfx.bossAppear(true)
    else if (phase === 'clear' && st) st.defeated ? raidSfx.bossDown(true) : raidSfx.escape()
    else if (phase === 'end') raidSfx.bossDown(true)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [phaseKey])
  const fighting = phase === 'fight'
  useEffect(() => {
    if (!fighting && !result) return
    setNow(Date.now())
    const t = setInterval(() => setNow(Date.now()), 250)
    return () => clearInterval(t)
  }, [fighting, !!result])
  // 남은 시간 — 방 소식이 도착한 때부터 이 기기 시계로 잰다(기기마다 시계가 달라도 어긋나지 않게). 0.7초 일찍 닫는다.
  const left = fighting ? Math.max(0, sync.current.left - 0.7 - (now - sync.current.at) / 1000) : 0
  const open = fighting && left > 0
  // 문제의 시계는 문제가 화면에 보이기 시작한 때부터 잰다 — 대기실·보스 등장 장면·쉬는 동안은 세지 않는다
  // (그러지 않으면 판의 첫 문제는 '읽는 시간'이 이미 지나 있고, 빨리 찍었는지도 알 수 없다)
  const showing = open && !(restUntil > now && !result)
  useEffect(() => {
    if (!showing) return
    shownAt.current = Date.now()
    if (!resultRef.current) setCur((c) => ({ ...c, at: Date.now(), read: c.read || readIdx.current === c.idx }))
  }, [showing])
  // ─── 보스의 큰 기술 ─── 남은 시간은 소식이 도착한 때부터 이 기기 시계로 잰다
  const clock = useMoveClock(raid)
  const mvHere = open && raid.mv && raid.mv.boss === boss?.index ? raid.mv : null
  const view = mvHere ? moveView(mvHere, clock, now) : null
  const mood = view?.phase === 'cast' || view?.phase === 'tally' ? 'cast' : view?.phase === 'grog' ? 'grog' : null
  // 답을 내는 바로 그 순간의 상태(화면 시계는 0.25초에 한 번만 움직인다)
  const liveMove = () => (mvHere ? moveState(mvHere, clock.at, Date.now(), clock.fresh) : null)
  const moveKey = mvHere ? `${mvHere.n}:${mvHere.state}` : ''
  const moveSeen = useRef(null)
  useEffect(() => {
    const first = moveSeen.current === null
    const was = moveSeen.current
    moveSeen.current = moveKey
    if (first || !moveKey || moveKey === was || !clock.fresh) return
    const v = moveView(mvHere, clock, Date.now())
    if (!v) return
    if (v.phase === 'cast') {
      raidSfx.warn(true)
      buzz(60)
    } else if (v.phase === 'grog') {
      raidSfx.block(true)
      flashScreen('rgba(253, 224, 71, 0.35)')
    } else if (v.phase === 'fail' && v.move.hurts) {
      strikeBoss3d()
      raidSfx.strike(true, v.wipe)
      flashScreen('rgba(244, 63, 94, 0.45)', 500)
      shakeEl(cardEl.current)
      buzz(150)
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [moveKey])

  // ─── 내 기록 서버에 적기(몰아서) ───
  function flush() {
    const s = save.current
    clearTimeout(s.timer)
    s.timer = null
    if (!s.dirty || s.busy) return
    s.dirty = false
    s.busy = true
    s.last = Date.now()
    timed(saveProgress(code, pid, statsRef.current), 8000)
      .then(() => setSaveState(''))
      .catch((e) => {
        if (isGone(e)) return onKicked() // 내 문서가 없다 — 선생님이 내보냈다
        s.dirty = true // 다음에 다시(기록은 늘 '지금까지 모두'라서 한 번 빠져도 다음 것이 채운다)
        setSaveState('slow')
      })
      .finally(() => {
        s.busy = false
        if (s.dirty && !s.timer) s.timer = setTimeout(flush, 3000)
      })
  }
  function queueSave(soon = false) {
    const s = save.current
    s.dirty = true
    if (soon) return flush()
    if (!s.timer) s.timer = setTimeout(flush, Math.max(0, SAVE_GAP - (Date.now() - s.last)))
  }
  const flushRef = useRef(flush)
  flushRef.current = flush
  // ─── 보스 전리품 ─── 보스를 쓰러뜨렸으면 보물 상자(보너스 포인트)를 한 번만 받는다 — 받은 것은 내 기록(lt)에 남아 새로고침해도 또 받지 않는다.
  // 바로 아래의 '바로 적기'·'오답 노트 보내기'보다 먼저 해서, 서버 쓰기가 따로 늘지 않고 포인트도 같은 묶음으로 계정에 간다.
  useEffect(() => {
    if (phase !== 'clear' || !st?.defeated || !boss) return
    const mine = statsRef.current
    if (lootClaimed(mine, boss.index)) return
    const rolled = bossLoot({ room: self.room || '', pid, bossIndex: boss.index, damage: mine.bd?.[String(boss.index)] || 0, rank: (st.top || []).find((x) => x.id === pid)?.rank || 0, final: !!(boss.final || boss.bonus) })
    // 혼자 연습의 상자는 언제나 나무 상자다 — 혼자서는 늘 1등이고 몇 판이든 할 수 있어서, 반 전체 보스전보다 포인트가 쉽게 쌓이지 않게
    const loot = solo && rolled ? { ...LOOT[0], tier: 0 } : rolled
    if (!loot) return
    commit(claimLoot(mine, boss.index, loot), stunSaved())
    noteBonus(me, loot.pts)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [phase, boss?.index, !!st?.defeated])
  // 시간이 끝났거나 보스가 끝났으면 바로 적는다 · 화면을 떠날 때도
  useEffect(() => {
    if ((fighting && !open) || phase === 'clear' || phase === 'end') flushRef.current()
  }, [fighting, open, phase])
  useEffect(() => {
    const onHide = () => document.visibilityState === 'hidden' && flushRef.current()
    document.addEventListener('visibilitychange', onHide)
    return () => {
      document.removeEventListener('visibilitychange', onHide)
      flushRef.current()
    }
  }, [])
  // 이 기기의 기록이 서버보다 앞서 있으면(지난번에 못 적고 새로고침) 들어오자마자 적는다
  useEffect(() => {
    if ((stats.t || 0) > (self.stats?.t || 0)) queueSave(true)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  // ─── 내 오답 노트에 보내기 ─── 보스 한 마리가 끝날 때마다, 그리고 끝났을 때
  useEffect(() => {
    if (!me) return phase === 'end' ? setNote('guest') : undefined
    if (phase !== 'clear' && phase !== 'end') return
    let alive = true
    if (phase === 'end') setNote('saving')
    sendNotes(me)
      .then(() => alive && phase === 'end' && setNote('saved'))
      .catch(() => alive && phase === 'end' && setNote('fail'))
    return () => {
      alive = false
    }
  }, [phase, me])

  // ─── 포인트와 무기 ─── 로그인한 학생은 계정의 지갑, 아니면 이번 판의 기록에서
  const wallet = useWallet()
  const kept = armsOf(wallet, me)
  const arms = useMemo(
    () => (!me ? guestArms(stats) : kept ? { ...kept, pts: kept.pts + pendingPoints(me) } : null),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [me, kept, stats.t, stats.pt, stats.own],
  )
  useEffect(() => {
    if (me && !kept && wallet.state !== 'loading') loadWallet(me).catch(() => {})
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [me])
  // 가진 무기 가운데 가장 좋은 것을 저절로 든다 — 내 기록에 적어 TV에도 보이게
  const heldId = arms ? bestWeapon(arms.own, hero.id)?.id || null : undefined
  useEffect(() => {
    if (heldId === undefined || phase === 'end' || (statsRef.current.wp || null) === heldId) return
    commit({ ...statsRef.current, wp: heldId }, stunSaved())
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [heldId, phase])
  const weapon = weaponById(stats.wp)
  async function buy(id) {
    if (me) return buyWeapon(me, id)
    const r = buyArm(guestArms(statsRef.current), id)
    if (r.ok) commit({ ...statsRef.current, own: r.arms.own }, stunSaved())
    return r
  }

  // ─── 합동 공격 ─── 여러 명이 같은 때 스킬을 쓰면 TV가 방 문서에 알린다(처음 받은 소식은 지나간 일이라 넘긴다)
  const cbN = raid?.cb?.n || 0
  const cbSeen = useRef(null)
  useEffect(() => {
    const first = cbSeen.current === null
    const was = cbSeen.current
    cbSeen.current = cbN
    if (first || !cbN || cbN === was || !fighting) return
    const cb = raid.cb
    if (cb.b !== boss?.index) return
    setLocalHp(null) // 보스 체력이 한꺼번에 깎였다 — 방 소식을 따른다
    setComboWait(null)
    setComboHit({ key: cbN, count: cb.c, bonus: cb.d, mine: (cb.ids || []).includes(pid) })
    raidSfx.crit()
    flashScreen('rgba(125, 211, 252, 0.4)', 450)
    hitBoss3d(true, '#7dd3fc')
    setHitKey((k) => k + 1)
    popText(bossEl.current, `−${cb.d}`, { size: 56, rise: 80, color: '#7dd3fc' })
    buzz(90)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [cbN])
  useEffect(() => {
    if (!comboHit) return
    const t = setTimeout(() => setComboHit(null), 3000)
    return () => clearTimeout(t)
  }, [comboHit])
  // ─── 합동 공격이 모이는 중 ─── 몇 명 모였는지 TV가 방 문서(cw)에 알린다(창이 열릴 때, 그 뒤로 수가 바뀌면 가끔).
  // 남은 시간은 받은 때부터 이 기기에서 센다 — 기기마다 시계가 달라도 된다. 처음 받은 소식은 지나간 일이라 넘긴다.
  const cwKey = raid?.cw ? `${raid.cw.n}:${raid.cw.g}` : ''
  const cwSeen = useRef(null)
  useEffect(() => {
    if (!raid) return
    const first = cwSeen.current === null
    const was = cwSeen.current
    cwSeen.current = cwKey
    if (first || cwKey === was) return
    const cw = raid.cw
    const ms = cw ? Math.min(COMBO_WINDOW, cw.l || 0) - CW_LAG : 0
    if (!cw || !fighting || cw.b !== boss?.index || !(cw.need > cw.g) || ms < 600) return setComboWait(null)
    setComboWait({ key: cwKey, got: cw.g, need: cw.need, ms, until: Date.now() + ms })
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [cwKey, !raid])
  useEffect(() => {
    if (!comboWait) return
    const t = setTimeout(() => setComboWait((c) => (c?.key === comboWait.key ? null : c)), Math.max(0, comboWait.until - Date.now()))
    return () => clearTimeout(t)
  }, [comboWait])
  // ─── 쓰러진 친구 깨우기 ─── 치유 역할의 스킬이, 연달아 틀려 오래 쉬는 친구를 깨운다(풀이를 읽을 시간은 남긴다)
  const wkN = raid?.wk?.n || 0
  const wkSeen = useRef(null)
  useEffect(() => {
    const first = wkSeen.current === null
    const was = wkSeen.current
    wkSeen.current = wkN
    if (first || !wkN || wkN === was) return
    const wk = raid.wk
    const ids = wk.ids || []
    if (wk.by === pid) {
      // 내가 깨웠다 — 끝난 뒤 치유 역할 시상에 쓴다(wu: 깨운 친구 수)
      commit({ ...statsRef.current, wu: (statsRef.current.wu || 0) + ids.length }, stunSaved())
      popText(cardEl.current, `친구 ${ids.length}명을 깨웠어요!`, { size: 26, rise: 50, color: '#6ee7b7', duration: 1600 })
      return
    }
    const r = resultRef.current
    if (!ids.includes(pid) || !r || r.ok || !r.at || r.pause) return // 찍기 멈춤은 치유로 풀리지 않는다
    const until = wakeUntil(r.at, r.until, Date.now())
    if (until >= r.until) return
    setResult({ ...r, until, woke: wk.name || '친구' })
    // 연달아 틀린 수도 처음으로 — 다음에 틀려도 짧게 쉰다
    commit({ ...statsRef.current, w: 0 }, until)
    raidSfx.heal()
    flashScreen('rgba(52, 211, 153, 0.35)', 450)
    buzz(60)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [wkN])

  // ─── 문제 차례 ───
  const bossIndex = boss?.index ?? -1
  // 새 보스가 나오면 체력을 새로 재고, 답한 문제가 떠 있었으면 다음 문제로
  useEffect(() => {
    if (!boss) return
    setLocalHp(null)
    if (answered.current) next()
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [bossIndex])
  // 보스가 체력을 되찾았다(공격대 생명이 0이 되었다) — 내가 어림한 체력을 버리고 방 소식을 따른다. 합동 공격으로 더 깎였을 때도
  useEffect(() => {
    setLocalHp(null)
  }, [boss?.heal, boss?.xd])
  // 싸움이 시작되는 순간부터 읽는 시간을 잰다(앞 보스 때 이미 읽은 문제면 또 기다리게 하지 않는다)
  useEffect(() => {
    if (fighting) setCur((c) => ({ ...c, at: Date.now(), read: c.read || readIdx.current === c.idx }))
  }, [fighting])
  function resetInput() {
    setPick(null)
    setDraft({ str: '', valid: false })
    setText('')
  }
  const q = questions[cur.idx] || null
  const inputMode = useMemo(() => (q?.type === 'short_answer' ? q.inputMode || detectInputMode(q.answer) : null), [q])
  // 보기를 누를 수 있을 때까지 남은 시간 — 이미 읽은 문제(다시 나온 문제·다시 보이는 문제)는 잘못 누르는 것만 막는다
  const readAgain = !!(cur.retry || cur.read)
  const lockLeft = q ? Math.max(0, cur.at + readLockMs(q, readAgain) - now) : 0
  // 읽는 시간이 끝나는 바로 그때 보기가 풀리게 한다(화면 시계는 0.25초마다 돌아서, 그냥 두면 그만큼 늦게 풀린다)
  useEffect(() => {
    const ms = q ? cur.at + readLockMs(q, readAgain) - Date.now() : 0
    if (!(ms > 0)) return undefined
    const t = setTimeout(() => setNow(Date.now()), ms + 5)
    return () => clearTimeout(t)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [cur.idx, cur.at, readAgain])
  // 읽는 시간이 한 번 지난 문제를 적어 둔다 — 보스가 바뀌거나 쉬고 와서 같은 문제가 다시 보일 때 쓴다.
  // 화면에 보인 뒤에 잰 시간만 친다(cur.at이 보이기 전의 것이면 아직 읽은 것이 아니다 — 판의 첫 문제가 그렇다)
  useEffect(() => {
    if (showing && q && lockLeft === 0 && cur.at >= shownAt.current) readIdx.current = cur.idx
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [showing, cur.idx, cur.at, lockLeft === 0])
  const stunLeft = result && !result.ok ? Math.max(0, result.until - now) : 0

  function next() {
    answered.current = false
    setResult(null)
    resetInput()
    setCur({ ...rushNext(questions, pid, statsRef.current), at: Date.now() })
  }
  // 맞혔으면 공격 장면 뒤에 저절로 다음 문제
  useEffect(() => {
    if (!result?.ok) return
    const t = setTimeout(next, Math.max(0, result.until - Date.now()))
    return () => clearTimeout(t)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [result])

  function answer(value) {
    if (!open || !q || result || answered.current || value == null || value === '') return
    if (q.type !== 'short_answer' && lockLeft > 0) return
    answered.current = true
    setNow(Date.now()) // 쉬는 시간을 지금부터 센다(화면 시계가 조금 늦어 1초 더 길게 보이지 않게)
    const ok = isCorrect(q, value)
    const was = statsRef.current
    const live = liveMove()
    // 문제를 풀 만한 시간이 안 됐는데 낸 틀린 답은 '찍은 답'으로 센다 — 이어지면 잠깐 멈춘다(bossRaid.js의 찍기 멈춤)
    const fast = !ok && Date.now() - cur.at < guessFastMs(q)
    const r = rushAnswer(was, bossIndex, q, ok, cur.idx, { every: weaponById(was.wp)?.every || 0, retry: cur.retry, mult: live?.grog ? GROG_MULT : 1, fast })
    const rest = ok ? 0 : r.pause || stunMs(r.stats.w)
    if (!ok) wrongPick[cur.idx] = value
    // 보스가 기술을 준비하는 중에 맞혔다 — 막는 점수를 보탠다(바로 서버에 적어 TV 게이지가 움직이게)
    const help = ok && live?.casting ? movePoints(role.id, live.move) : 0
    // 끝난 뒤 역할 시상에 쓰는 기록도 함께 쌓는다(막기 점수·비틀거릴 때 준 피해)
    const tally = addRoleStats(r.stats, { help, key: role.id === live?.move.role, grog: ok && live?.grog ? r.damage : 0 })
    commit(help ? addMovePoints(tally, live.n, help) : tally, ok ? 0 : Date.now() + rest, help > 0)
    noteAnswer(me, q, ok, { pt: r.points, re: cur.retry })
    setPick(value)
    setPrev({ q, ok, mine: value })
    if (ok) {
      const big = r.damage >= 4
      setResult({ ok, damage: r.damage, power: r.power, arm: r.arm, points: r.points, retry: cur.retry, grog: !!live?.grog, help, unit: live?.move.unit || '', until: Date.now() + (cur.retry ? 1300 : 950) })
      raidSfx.correct()
      buzz(35)
      if (r.stats.e >= ENERGY_MAX && (was.e || 0) < ENERGY_MAX) setTimeout(() => raidSfx.ready(), 350)
      strike(r.damage, big)
    } else {
      setResult({ ok, damage: 0, power: 0, kept: r.kept, at: Date.now(), until: Date.now() + rest, pause: r.pause, why: r.why })
      if (r.pause) setRestUntil(Date.now() + rest)
      raidSfx.wrong()
      shakeEl(cardEl.current)
      buzz(80)
    }
  }
  const stunSaved = () => Number(saved()?.stunUntil) || 0
  // 내 기록을 이 기기에 남기고 서버에 보낼 차례에 넣는다
  function commit(nextStats, stunUntil = 0, soon = false) {
    statsRef.current = nextStats
    setStats(nextStats)
    writeLocal(code, pid, { stats: nextStats, stunUntil, picks: wrongPick, room: self.room || null })
    queueSave(soon)
  }
  // 공격이 날아가 보스에 닿는다
  function strike(damage, big) {
    setLocalHp((h) => Math.max(0, Math.min(h ?? boss.hp, boss.hp) - damage))
    raidSfx.shot(hero.sound, big)
    flyEmoji(answerEl.current, bossEl.current, hero.weapon, {
      ...shotOf(hero, statsRef.current.wp),
      size: big ? 56 : 36,
      duration: 420,
      onHit: (pt) => {
        raidSfx.hit(big)
        hitBoss3d(big, big ? hero.color : null)
        const at = pt || bossEl.current
        spark(at, big ? { size: 190, color: hero.color } : { size: 90 })
        popText(at, `−${damage}`, { size: big ? 52 : 34, rise: 60, color: big ? '#fde047' : '#fda4af' })
        setHitKey((k) => k + 1)
        popEl(scoreEl.current)
      },
    })
  }
  // 스킬 — 에너지가 다 찼을 때 학생이 직접 누른다. 보스가 이미 쓰러졌으면 아껴 둔다(에너지는 다음 보스까지 남는다).
  const ready = (stats.e || 0) >= ENERGY_MAX
  function castNow() {
    if (!ready || !open || !boss || hpShown <= 0) return
    // 비틀거리는 보스에게는 스킬 피해가 2배, 공격 역할은 3배. 기술을 준비하는 중이면 스킬이 막는 점수도 보탠다
    const live = liveMove()
    const mult = live?.grog ? (role.id === 'dps' ? GROG_SKILL : GROG_MULT) : 1
    const r = castSkill(statsRef.current, bossIndex, hero.skill, hpShown / (boss.maxHp || 1), mult)
    if (!r) return
    const help = live?.casting ? movePoints(role.id, live.move, true) : 0
    const tally = addRoleStats(r.stats, { help, key: role.id === live?.move.role, grog: live?.grog ? r.damage : 0 })
    commit(help ? addMovePoints(tally, live.n, help) : tally, stunSaved(), true)
    raidSfx.special()
    flashScreen('rgba(255, 247, 204, 0.3)')
    buzz(120)
    setCutin({ key: r.stats.u, damage: r.damage, mult, help, unit: live?.move.unit || '' })
    if (r.damage > 0) setTimeout(() => strike(r.damage, true), 380)
  }
  useEffect(() => {
    if (!cutin) return
    const t = setTimeout(() => setCutin(null), 1300)
    return () => clearTimeout(t)
  }, [cutin])
  const typed = q?.type === 'short_answer' ? (inputMode === 'text' ? { str: text.trim(), valid: !!text.trim() } : draft) : null
  // 친구 방 — TV가 없으니 음악을 이 기기가 튼다(막바지·보스가 화났을 때는 빨라진다)
  const friends = !!raid?.party
  const hpFrac = boss ? Math.max(0, Math.min(localHp ?? boss.hp, boss.hp)) / (boss.maxHp || 1) : 1
  useRaidMusic(friends, { phase, boss, hurry: fighting && (hpFrac <= 0.3 || left <= 30) })

  if (!raid)
    return (
      <div className="raid-bg grid min-h-[100dvh] place-items-center text-white">
        <div className="text-5xl"><Ico name="sword" /></div>
      </div>
    )

  const mineHere = stats.bd?.[String(bossIndex)] || 0
  const life = raid.life ?? LIFE_MAX
  const hpShown = boss ? Math.max(0, Math.min(localHp ?? boss.hp, boss.hp)) : 0
  const shortChoices = q?.type === 'multiple_choice' && q.choices.length % 2 === 0 && q.choices.every((c) => String(c).length <= 9)
  const showAnswer = !!result && !result.ok
  const choiceOff = !open || !!result || lockLeft > 0
  const resting = !result && restUntil > now

  const bossState = phase === 'clear' && st ? (st.defeated ? 'down' : 'away') : hpShown / (boss?.maxHp || 1) <= 0.3 ? 'rage' : 'idle'
  const raging = fighting && bossState === 'rage' // 광폭화 — 보스의 기술이 더 자주 나온다
  const fightView = (phase === 'intro' ? wide : fighting || phase === 'clear') && boss
  const wrongItems = phase === 'end' ? Object.entries(stats.x || {}).filter(([i]) => questions[i]).map(([i, n]) => ({ q: questions[i], mine: wrongPick[i] ?? null, n })) : []
  const myHelp = view && stats.mv?.n === view.n ? stats.mv.c || 0 : 0
  // 이번 보스에서 받은 보물 상자(받은 포인트로 어떤 상자였는지 안다)
  const lootGot = phase === 'clear' && st?.defeated ? stats.lt?.[String(bossIndex)] : null
  const lootHere = lootGot != null ? LOOT.map((l, tier) => ({ ...l, tier })).find((l) => l.pts === lootGot) || null : null
  // 지금 스킬을 쓰면 좋은 때를 알려 준다
  // 합동 공격이 모이는 중(터진 알림이 떠 있는 동안에는 접는다)
  const comboNow = fighting && !comboHit ? comboWait : null
  const skillHint = view?.phase === 'cast' && role.id === view.move.role ? `지금 쓰면 ${view.move.unit} +${movePoints(role.id, view.move, true)}!` : view?.phase === 'grog' ? `지금 쓰면 피해 ${role.id === 'dps' ? GROG_SKILL : GROG_MULT}배!` : role.id === 'heal' && life < LIFE_MAX ? '지금 쓰면 생명이 차요!' : ready && !solo ? (comboNow ? '지금 쓰면 합동 공격!' : '친구와 같이 쓰면 합동 공격!') : ''
  const banner = view ? <MoveBanner view={view} mine={role.id} my={myHelp} /> : null
  // 합동 공격이 터졌다는 알림 — 보스 칸 안에만 띄운다(화면 위에 띄우면 문제를 가린다). 좁은 칸에도 들어가게 두 줄로 쌓는다.
  const comboNote = comboHit && fighting ? (
    <div key={comboHit.key} className={`rk-combo rk-combo-hit rk-combo-stack raid-pop ${wide ? 'text-xl' : 'text-[13px] sm:text-lg'}`} data-testid="raid-combo-hit" data-mine={comboHit.mine ? 1 : 0}>
      <span>⚡ 합동 공격! {comboHit.count}명이 함께 <b>−{comboHit.bonus}</b></span>
      {comboHit.mine && <span className="text-[0.8em] text-amber-200">나도 함께했어요!</span>}
    </div>
  ) : null
  // 합동 공격이 모이는 중이면 스킬 칸의 설명 줄에 '몇 명만 더'를 띄운다 — 스킬 단추 바로 옆이고, 문제도 보스 체력도 가리지 않는다
  const skillBar = <SkillBar hero={hero} stats={stats} ready={ready} disabled={!open || hpShown <= 0} onUse={castNow} wide={wide} hint={skillHint} combo={comboNow} />
  const shop = (note = '') => <WeaponShop hero={hero} arms={arms} state={wallet.state} guest={!me} onBuy={buy} onReload={() => loadWallet(me).catch(() => {})} note={note} />
  const coin = <span className="shrink-0 text-amber-200" data-testid="raid-coin"><Ico name="coin" /> {arms ? arms.pts : stats.pt}</span>
  const timer = (
    <span className={`shrink-0 text-2xl lg:text-4xl ${fighting ? `rk-timer px-2.5 py-0.5 ${left > 0 && left <= 10 ? 'rk-timer-low' : ''}` : ''}`} data-testid="raid-left">
      {fighting ? (left > 0 ? mmss(Math.ceil(left)) : '끝') : ''}
    </span>
  )

  // 나가기 — 싸우는 중에는 한 번 묻는다(기록은 방에 남아 있어서 같은 번호로 다시 들어올 수 있다)
  const askLeave = () => window.confirm(solo ? '연습을 그만할까요? 지금까지 모은 포인트는 남아요.' : party ? '방을 닫을까요? 친구들도 함께 나가게 돼요. 지금까지 모은 포인트는 남아요.' : '보스전에서 나갈까요? 기록은 남아 있어서, 같은 번호로 다시 들어올 수 있어요.') && onLeave()
  // 싸우는 중인데 TV에서 소식이 오래 없다 — TV 화면이 닫혔을 수 있다(TV는 싸우는 동안 20초마다 한 번은 소식을 보낸다)
  const silent = !solo && fighting && now - heard.current > SILENT_MS
  // 대기실 — 팀 고르기. 내 문서에 적어 두면 진행 기기가 읽어, 시작할 때 그 팀에 넣는다(시작 전까지는 바꿀 수 있다)
  const chooseTeam = (k) => {
    setMyTeam(k)
    setTeamErr('')
    timed(pickTeam(code, pid, k), 8000).catch((e) => (isGone(e) ? onKicked() : setTeamErr('팀을 적지 못했어요. 인터넷을 확인하고 다시 눌러 주세요.')))
  }
  const teamPick = !solo && raid.vsPick ? <TeamPick n={raid.vsPick.n} mine={myTeam} onPick={chooseTeam} err={teamErr} className="mx-auto mt-3" /> : null
  // 두 공격대 대결 — 내 팀(대기실에서 고른 팀. 안 골랐으면 첫 보스 때 진행 기기가 정한다. 늦게 들어오면 조금 뒤에 정해진다)
  const team = teamOf(raid.vs, pid)
  const vsN = vsSize(raid.vs?.n) // 팀 수(2 = 블루팀·레드팀, 3~6 = 모둠)
  const teamLine = team != null && teamLook(vsN, team) && (
    <p className="mt-3 text-xl font-black" data-testid="raid-my-team">
      나는 <TeamTag team={team} size={vsN} className="mx-1 text-xl" /> <span style={{ color: teamLook(vsN, team).color }}>— 한 사람 평균 피해로 겨뤄요!</span>
    </p>
  )

  return (
    <div className={`raid-bg flex min-h-[100dvh] flex-col text-white ${fightView ? 'lg:h-[100dvh] lg:overflow-hidden' : ''}`}>
      {/* 전화기(좁은 화면)에서는 윗줄이 화면 밖으로 밀리지 않게 줄인다 — 싸우는 동안 방 번호를 접고, 연속 정답이 뜨면 역할 표시를 접는다 */}
      <header className="flex shrink-0 items-center gap-2 px-4 py-3 lg:py-2" data-testid="raid-top">
        <span className={`rk-display shrink-0 whitespace-nowrap text-xl text-amber-200 ${fighting || phase === 'clear' ? 'hidden sm:inline' : ''}`}><Ico name="sword" /> {solo ? '연습' : code}</span>
        <span className="min-w-0 truncate text-sm font-bold text-white/70"><HeroArt p={self} scale={1.5} /> {self.name}</span>
        <span className={`shrink-0 ${stats.k >= 2 ? 'hidden sm:inline-flex' : 'inline-flex'}`}><RoleTag role={role} className="text-xs" /></span>
        <TeamTag team={team} size={vsN} className="shrink-0 text-xs" />
        {(fighting || phase === 'clear') && <Life n={life} className="shrink-0 text-base lg:text-xl" />}
        <span ref={scoreEl} className="ml-auto shrink-0 rounded-full bg-amber-400/20 px-2.5 py-1 text-sm font-black text-amber-200" data-testid="raid-score"><Ico name="sword" /> {stats.d}</span>
        {wide && <span className="shrink-0 rounded-full bg-amber-400/20 px-2.5 py-1 text-sm font-black">{coin}</span>}
        {stats.k >= 2 && <span className="shrink-0 whitespace-nowrap rounded-full bg-rose-500/30 px-2.5 py-1 text-sm font-black text-rose-100" data-testid="raid-streak">🔥 {stats.k}<span className="hidden sm:inline">연속</span></span>}
        {wide && <Toggle3D lite />}
        <SoundMini />
        {phase !== 'end' && phase !== 'lobby' && (
          <button onClick={askLeave} className="hidden shrink-0 rounded-full bg-white/10 px-2.5 py-1 text-xs font-bold text-white/70 lg:inline-block" data-testid="raid-leave">{solo ? '그만하기' : party ? '방 닫기' : '나가기'}</button>
        )}
      </header>
      {silent && (
        <p className="mx-4 mb-1 flex items-center justify-center gap-2 rounded-xl bg-amber-300 px-3 py-1.5 text-center text-sm font-black text-amber-950" data-testid="raid-silent">
          {party ? '📡 인터넷이 끊긴 것 같아요. 연결을 확인해 주세요' : friends ? '📡 방장 기기에서 소식이 끊겼어요. 방장이 화면을 켜 두었는지 물어봐요' : '📡 선생님 화면(TV)에서 소식이 끊겼어요. 보스전이 끝났으면 나가요'}
          {!party && <button onClick={onLeave} className="shrink-0 rounded-full bg-amber-950 px-3 py-1 text-xs font-black text-amber-100">나가기</button>}
        </p>
      )}
      {team != null && (fighting || phase === 'clear') && <VsBar s={raid.vs.s} mine={team} className={vsN > 2 ? 'mx-4 mb-1 shrink-0' : 'mx-4 mb-1 shrink-0 rounded-full bg-black/30 px-3 py-1'} />}
      {err && <p className="mx-4 rounded-xl bg-rose-500/25 px-3 py-2 text-sm font-bold text-rose-100">{err}</p>}
      {saveState === 'slow' && <p className="mx-4 rounded-xl bg-white/10 px-3 py-1.5 text-center text-xs font-bold text-white/70">📡 인터넷이 느려요. 기록은 곧 다시 보내요 — 계속 풀어도 돼요</p>}
      {cutin && !wide && <CutIn key={cutin.key} hero={hero} self={self} mult={cutin.mult} className="fixed inset-x-0 top-14" />}
      {tutorial && phase === 'lobby' && <RaidTutorial hero={hero} self={self} onClose={() => setTutorial(false)} />}

      <main className="flex min-h-0 flex-1 flex-col px-4 pb-6 lg:pb-4">
        {phase === 'lobby' && (
          <div className="flex flex-1 flex-col items-center justify-center text-center">
            <div className="raid-boss-idle text-7xl"><HeroArt p={self} full scale={1.9} /></div>
            <p className="rk-display mt-3 text-3xl">{hero.name} 입장 완료!</p>
            <p className="mt-2 font-bold text-white/85" data-testid="raid-my-role">내 역할 <RoleTag role={role} className="mx-1 text-base" /> {role.job}</p>
            {party ? (
              <PartyLobby code={code} party={party} pid={pid} vsOpen={!!raid.vsPick} teamPick={teamPick} />
            ) : (
              <p className="mt-1 font-bold text-white/70" data-testid="raid-lobby-wait">{solo ? '곧 보스가 나타나요.' : friends ? `${raid.hostName || '방장'}${raid.hostName ? '(방장)' : ''}이 시작하면 보스가 나타나요.` : 'TV를 보세요. 곧 보스가 나타나요.'}</p>
            )}
            {!party && teamPick}
            {!solo && <SoundCheck quiet={!!raid.quiet} className="mt-3" />}
            {!solo && (
            <button onClick={() => setTutorial(true)} className={`rk-btn mt-4 px-6 py-3 text-xl ${tutSeen() ? '' : 'raid-skill-on'}`} data-testid="raid-tut-open">
              🎓 연습해 보기{!tutSeen() && <span className="ml-2 rounded-full bg-rose-500 px-2 py-0.5 align-middle text-xs font-black text-white">처음이면 꼭!</span>}
            </button>
            )}
            <HowTo hero={hero} solo={!!solo} friends={friends} />
            {me && !solo && <div className="mt-4 w-full max-w-2xl">{shop()}</div>}
            <button onClick={party ? askLeave : onLeave} className="mt-8 text-sm font-bold text-white/50" data-testid="raid-lobby-leave">{party ? '방 닫고 나가기' : '나가기'}</button>
          </div>
        )}

        {phase === 'intro' && !wide && boss && (
          <div className="flex flex-1 flex-col items-center justify-center text-center">
            <p className="raid-intro-title text-xl font-black tracking-widest text-amber-300">{introTitle(boss)}</p>
            <div className="raid-intro-glow mt-3">
              <div className="raid-intro-boss text-[9rem] leading-none"><BossArt boss={boss} /></div>
            </div>
            <p className="raid-intro-name mt-3 text-4xl font-black">{boss.name}</p>
            {teamLine}
            <p className="mt-3 font-bold text-white/70">준비… 곧 문제가 나와요!</p>
          </div>
        )}

        {fightView && (
          <div className="mx-auto w-full max-w-xl flex-1 lg:grid lg:min-h-0 lg:max-w-[96rem] lg:grid-cols-[minmax(0,5fr)_minmax(0,7fr)] lg:gap-5">
            {/* ── 보스 ── 넓은 화면은 왼쪽을 가득 채우고, 좁은 화면은 위에 작게. 내 공격이 여기로 날아간다 */}
            {wide ? (
              <BossStage
                three={three}
                boss={boss}
                order={<>{boss.index + 1}번째{raging && <span className="rk-rage-tag ml-2 align-middle text-xs" data-testid="raid-rage">광폭화</span>}</>}
                right={timer}
                hp={phase === 'clear' ? boss.hp : hpShown}
                state={phase !== 'clear' && hitKey > 0 && !three ? 'hit' : bossState}
                artKey={phase === 'clear' ? 'end' : `${bossIndex}:${hitKey}`}
                bossEl={bossEl}
                intro={phase === 'intro' ? introTitle(boss) : ''}
                badge={<>이번 보스 <Ico name="sword" /> {mineHere}{weapon && <> · <WeaponCharge weapon={weapon} right={stats.s} /></>}</>}
                over={cutin && <CutIn key={cutin.key} hero={hero} self={self} mult={cutin.mult} className="absolute inset-x-0 top-[32%]" />}
                mood={mood}
                moodColor={view?.move.color || null}
                top={banner}
                note={comboNote}
              >
                <div className="mt-2 shrink-0">{skillBar}</div>
              </BossStage>
            ) : (
              <div>
                <div className="flex items-center gap-3 rk-panel-flat px-3 py-2">
                  {/* 합동 공격 알림은 보스·이름·체력 위에만 잠깐 뜬다 — 남은 시간과 그 아래의 문제는 가리지 않는다 */}
                  <div className="relative flex min-w-0 flex-1 items-center gap-3">
                    {comboNote && <div className="pointer-events-none absolute inset-0 z-[2] grid place-items-center">{comboNote}</div>}
                    <div ref={bossEl}>
                      <Boss key={phase === 'clear' ? 'end' : mood || hitKey} boss={boss} state={mood ? mood : phase !== 'clear' && hitKey > 0 ? 'hit' : bossState} color={view?.move.color || null} className="text-6xl sm:text-8xl" />
                    </div>
                    <div className="min-w-0 flex-1">
                      <div className="truncate text-sm font-black sm:text-lg">{boss.name} <span className="font-bold text-white/50">{boss.index + 1}번째</span>{raging && <span className="rk-rage-tag ml-1.5 align-middle text-[10px]" data-testid="raid-rage">광폭화</span>}</div>
                      <HpBar hp={phase === 'clear' ? boss.hp : hpShown} maxHp={boss.maxHp} className="mt-1 h-5 text-sm sm:h-7 sm:text-base" />
                      <div className="mt-1 flex flex-wrap items-center gap-x-2 text-xs font-black text-amber-200"><span><Ico name="sword" /> {mineHere}</span> {coin} <WeaponCharge weapon={weapon} right={stats.s} /></div>
                    </div>
                  </div>
                  {timer}
                </div>
                {banner && <div className="mt-2">{banner}</div>}
                <div className="mt-2">{skillBar}</div>
              </div>
            )}

            {/* ── 문제와 답 ── */}
            <section ref={answerEl} className="lg:flex lg:min-h-0 lg:flex-col lg:overflow-y-auto lg:pr-1">
              {phase === 'intro' && (
                <div className="my-auto text-center">
                  <p className="text-3xl font-black text-amber-200">준비… 곧 문제가 나와요!</p>
                  {teamLine}
                  <HowTo hero={hero} solo={!!solo} friends={friends} />
                </div>
              )}
              {fighting && open && resting && (
                <p className="mt-6 rounded-2xl bg-white/10 px-4 py-6 text-center text-lg font-black text-amber-200" data-testid="raid-resting">⏸ 잠깐 멈춤… {Math.ceil((restUntil - now) / 1000)}</p>
              )}
              {fighting && open && q && !resting && (
                <>
                  <div ref={cardEl} className="mt-3 rk-paper p-4 lg:mt-0 lg:p-5" data-testid="raid-question" data-qid={q.id} data-again={readAgain ? 1 : 0}>
                    <div className={q.figure ? 'items-center gap-4 sm:grid sm:grid-cols-2' : ''}>
                      {q.figure && (
                        <div className="mb-2 grid place-items-center sm:mb-0">
                          <ShapeDiagram figure={q.figure} className="w-full max-w-[220px] sm:max-w-[280px] [&>svg]:h-auto [&>svg]:w-full" />
                        </div>
                      )}
                      <div className={`text-xl font-extrabold leading-snug break-keep ${q.figure ? '' : 'sm:text-2xl'}`}>
                        {cur.retry && <span className="mr-1.5 inline-block whitespace-nowrap rounded-full bg-violet-100 px-2 py-0.5 align-middle text-xs font-black leading-normal text-violet-700" data-testid="raid-retry">🔁 아까 틀린 문제 <Ico name="coin" />+1</span>}
                        {(q.difficulty || 1) >= 3 && <span className="mr-1.5 inline-block whitespace-nowrap rounded-full bg-rose-100 px-2 py-0.5 align-middle text-xs font-black leading-normal text-rose-600">어려운 문제 <Ico name="sword" />×2</span>}
                        <MathText>{q.question}</MathText>
                      </div>
                    </div>
                  </div>

                  {q.type === 'multiple_choice' && (
                    <div className={`mt-3 grid gap-2.5 ${shortChoices ? 'grid-cols-2' : ''}`}>
                      {q.choices.map((c, i) => {
                        const mine = pick === i
                        const right = showAnswer && i === q.answer
                        if (showAnswer && !mine && !right) return null // 틀린 뒤에는 내 답과 정답만 — 풀이가 한눈에 들어오게
                        return (
                          <button
                            key={i}
                            onClick={() => answer(i)}
                            disabled={choiceOff}
                            className={`rk-choice flex min-h-[3.75rem] items-center gap-3 rounded-2xl px-4 text-left transition ${mine ? 'ring-[5px] ring-inset ring-white' : ''} ${result && !right && !mine ? 'opacity-35' : ''} ${!result && lockLeft > 0 ? 'opacity-60' : ''}`}
                            style={{ background: CHOICE_BG[i % CHOICE_BG.length] }}
                          >
                            <span className="text-2xl font-black">{CIRCLED[i]}</span>
                            <span className="flex-1 text-lg font-black break-keep sm:text-xl"><MathText>{c}</MathText></span>
                            {right && <span className="rounded-full bg-white px-2 py-0.5 text-sm font-black text-emerald-700">정답</span>}
                            {mine && <span className="rounded-full bg-black/25 px-2 py-0.5 text-xs font-black">내 답</span>}
                          </button>
                        )
                      })}
                    </div>
                  )}

                  {q.type === 'true_false' && (
                    <div className="mt-3 grid grid-cols-2 gap-3">
                      {['⭕', '❌'].map((c, i) => {
                        const mine = pick === i
                        const right = showAnswer && i === q.answer
                        return (
                          <button
                            key={i}
                            onClick={() => answer(i)}
                            disabled={choiceOff}
                            aria-label={i === 0 ? 'O' : 'X'}
                            className={`rk-choice relative grid place-items-center rounded-2xl text-6xl transition ${showAnswer ? 'min-h-[5rem]' : 'min-h-[7rem] lg:min-h-[10rem]'} ${mine ? 'ring-[5px] ring-inset ring-white' : ''} ${result && !right && !mine ? 'opacity-35' : ''} ${!result && lockLeft > 0 ? 'opacity-60' : ''}`}
                            style={{ background: CHOICE_BG[i] }}
                          >
                            {c}
                            {right && <span className="absolute right-3 top-3 rounded-full bg-white px-2 py-0.5 text-sm font-black text-emerald-700">정답</span>}
                            {mine && <span className="absolute left-3 top-3 rounded-full bg-black/30 px-2 py-0.5 text-xs font-black">내 답</span>}
                          </button>
                        )
                      })}
                    </div>
                  )}

                  {q.type === 'short_answer' && !result && (
                    <div className="mt-3 rk-paper p-3">
                      {inputMode === 'text' ? (
                        <input
                          value={text}
                          onChange={(e) => setText(e.target.value)}
                          onKeyDown={(e) => e.key === 'Enter' && !e.nativeEvent.isComposing && answer(text.trim())}
                          placeholder="답을 써요"
                          aria-label="답"
                          autoComplete="off"
                          autoFocus
                          className="w-full rounded-xl border-2 border-amber-200 p-3 text-center text-2xl font-black outline-none focus:border-amber-500"
                        />
                      ) : (
                        <FractionInput key={`${cur.idx}:${stats.t}:${inputMode}`} mode={inputMode} onValueChange={(str, valid) => setDraft({ str, valid })} onEnter={() => typed?.valid && answer(typed.str)} />
                      )}
                      <button onClick={() => typed?.valid && answer(typed.str)} disabled={!typed?.valid} className="rk-btn mt-3 w-full py-3.5 text-xl">
                        <Ico name="sword" /> 공격!
                      </button>
                    </div>
                  )}

                  {!result && q.type !== 'short_answer' && lockLeft > 0 && !readAgain && (
                    <p className="mt-3 text-center text-sm font-bold text-white/60" data-testid="raid-readlock">📖 문제를 먼저 읽어요…</p>
                  )}

                  {result?.ok && (
                    <p className="raid-pop mt-4 rounded-2xl bg-emerald-500/30 px-4 py-3 text-center text-xl font-black text-emerald-100" data-testid="raid-result">
                      {result.retry ? '🔁 이번엔 맞혔어요!' : '⭕ 정답!'} 보스에게 −{result.damage} {result.grog && <span className="rk-grog-tag text-base" data-testid="raid-grog-hit">그로기 {GROG_MULT}배</span>} <span className="whitespace-nowrap text-amber-200"><Ico name="coin" /> +{result.points}</span>
                      {result.help > 0 && <span className="block text-sm text-sky-100" data-testid="raid-help">{result.unit} +{result.help} 보탰어요!</span>}
                      {(result.power > 0 || result.arm > 0) && <span className="block text-sm">{[result.power > 0 && `${hero.special} +${result.power}`, result.arm > 0 && weapon && `${weapon.name} +${result.arm}`].filter(Boolean).join(' · ')}</span>}
                    </p>
                  )}
                  {showAnswer && (
                    <div className="mt-3 space-y-2" data-testid="raid-result">
                      {result.pause > 0 && stunLeft > 0 ? (
                        <div className="rounded-2xl border-2 border-amber-300 bg-amber-400/20 px-4 py-3 text-center" data-testid="raid-guess-pause" data-why={result.why}>
                          <p className="text-xl font-black text-amber-100">⏸ 잠깐 멈춤 · {Math.ceil(stunLeft / 1000)}초</p>
                          <p className="mt-1 text-sm font-bold leading-snug text-amber-50 break-keep">
                            {result.why === 'fast' ? '너무 빨리 골라서 틀렸어요. 찍지 말고 문제를 끝까지 읽고 풀어요.' : '연달아 틀렸어요. 아래 풀이를 천천히 읽어 봐요. 어려우면 선생님께 물어봐요.'}
                          </p>
                          <div className="mt-2 h-2 overflow-hidden rounded-full bg-black/30"><div className="h-full rounded-full bg-amber-300 transition-[width] duration-300 ease-linear" style={{ width: `${Math.min(100, (stunLeft / result.pause) * 100)}%` }} /></div>
                        </div>
                      ) : (
                        <p className="rounded-2xl bg-rose-500/25 px-4 py-2.5 text-center text-xl font-black text-rose-100">❌ 아쉬워요!{result.kept ? ' 심판의 빛이 연속 정답을 지켰어요' : ''}</p>
                      )}
                      {result.woke && <p className="raid-pop rounded-2xl bg-emerald-500/30 px-4 py-2 text-center text-lg font-black text-emerald-100" data-testid="raid-woke-me"><Ico name="heart" /> {result.woke}의 치유로 깨어났어요!</p>}
                      <div className="rounded-2xl bg-white px-4 py-3 text-[#1b1440]">
                        <p className="text-center text-lg font-black">
                          정답: <MathText>{answerText(q)}</MathText>
                          {q.type === 'short_answer' && pick != null && <span className="ml-3 text-sm font-bold text-slate-500">내가 쓴 답: <MathText>{String(pick)}</MathText></span>}
                        </p>
                        {q.explanation && <p className="mt-1.5 border-t border-slate-200 pt-2 text-base font-bold leading-relaxed text-slate-700"><Ico name="scroll" /> <MathText>{q.explanation}</MathText></p>}
                      </div>
                      <button onClick={next} disabled={stunLeft > 0} className="rk-btn w-full py-3.5 text-xl" data-testid="raid-next">
                        {stunLeft > 0 ? `${result.pause ? '잠깐 멈춤' : '풀이를 읽어요'}… ${Math.ceil(stunLeft / 1000)}` : '다음 문제 ▶'}
                      </button>
                    </div>
                  )}
                  {prev && !result && <PrevWhy prev={prev} />}
                </>
              )}

              {fighting && !open && (
                <div className="mt-6 rounded-2xl bg-white/10 px-4 py-6 text-center">
                  <p className="text-2xl font-black text-amber-200">⏱ 시간 끝!</p>
                  <p className="mt-1 font-bold text-white/70">{solo || friends ? '결과를 세고 있어요.' : 'TV를 보세요. 결과를 세고 있어요.'}</p>
                </div>
              )}

              {phase === 'clear' && st && (
                <div className="mt-4 space-y-2 text-center lg:mt-0" data-testid="raid-clear">
                  <p className={`raid-stamp rounded-2xl px-4 py-4 text-2xl font-black ${st.defeated ? 'bg-emerald-500/30 text-emerald-100' : 'bg-white/10 text-white/80'}`}>
                    {st.defeated ? `${boss.name} 물리쳤다!` : `${boss.name} 도망갔어요…`}
                  </p>
                  {lootHere && <LootChest key={bossIndex} loot={lootHere} quiet={quiet} />}
                  <p className="rounded-2xl bg-white px-4 py-3 text-lg font-black text-[#1b1440]">
                    이번 보스에게 내가 준 피해 <span className="text-rose-600"><Ico name="sword" /> {mineHere}</span>
                  </p>
                  {(solo || party) && (
                    <button onClick={() => (solo || party).next()} className="rk-btn w-full py-3.5 text-xl" data-testid="raid-solo-next">
                      {st.more === false ? '결과 보기 ▶' : '다음 보스 ▶'}
                    </button>
                  )}
                  {(me || st.more !== false) && shop(st.more === false ? '' : '다음 보스가 나오면 상점이 닫혀요.')}
                  {!solo && (st.top || []).length > 0 && (
                    <ol className="space-y-1 text-left">
                      <li className="text-center text-sm font-black text-amber-200"><Ico name="crown" /> 이번 보스 공격왕</li>
                      {st.top.map((p) => (
                        <li key={p.id} className={`flex items-center gap-2 rounded-xl px-3 py-1.5 text-sm font-bold ${p.id === pid ? 'bg-amber-300 text-amber-950' : 'bg-white/10'}`}>
                          <span className="w-9 shrink-0 text-center font-black"><Medal rank={p.rank} /></span>
                          <span><HeroArt p={p} scale={1.5} /></span>
                          <span className="min-w-0 flex-1 truncate font-black">{p.name}</span>
                          <span className="shrink-0 font-black"><Ico name="sword" /> {p.score}</span>
                        </li>
                      ))}
                    </ol>
                  )}
                  <p className="pt-1 text-sm font-bold text-white/60">{solo ? (st.more === false ? '곧 결과가 나와요.' : "준비되면 '다음 보스'를 눌러요.") : friends ? (st.more === false ? '곧 결과가 나와요.' : party ? "조금 뒤에 저절로 넘어가요. 바로 가려면 '다음 보스'를 눌러요." : '곧 다음 보스가 나와요.') : 'TV를 보세요. 곧 다음으로 넘어가요.'}</p>
                  {prev && <PrevWhy prev={prev} />}
                </div>
              )}
            </section>
          </div>
        )}

        {phase !== 'end' && phase !== 'lobby' && (
          <button onClick={askLeave} className="mx-auto mt-6 block shrink-0 pb-2 text-xs font-bold text-white/40 underline lg:hidden" data-testid="raid-leave-small">{solo ? '연습 그만하기' : party ? '방 닫고 나가기' : '보스전에서 나가기'}</button>
        )}
        {phase === 'end' && <PlayerEnd score={stats.d} scoreTitle="내가 준 피해" pid={pid} raid={raid} wrong={wrongItems} note={note} onLeave={onLeave} points={stats.pt} shop={me ? shop() : null} solo={solo} />}
      </main>
    </div>
  )
}

// 시작하기 전 — 하는 방법
function HowTo({ hero, solo = false, friends = false }) {
  return (
    <ul className="mx-auto mt-5 w-fit space-y-1.5 rounded-2xl bg-white/10 px-5 py-4 text-left text-sm font-bold text-white/85 lg:text-lg">
      <li><Ico name="sword" /> 문제를 맞히면 바로 보스를 공격해요</li>
      <li><Ico name="shield" /> 내 속도로 풀어요. 많이 풀수록 많이 공격해요</li>
      <li><Ico name="gem" /> 맞히면 에너지가 1칸, 3번 연속이면 1칸 더 차요</li>
      <li><Ico name="gem" /> 5칸이 차면 스킬 <b className="text-amber-200">{hero.special}</b>! {hero.skill.text}</li>
      <li><Ico name="skull" /> 보스가 큰 기술을 준비하면 {solo ? '시간 안에' : '다 같이'} 맞혀서 막아요. 막으면 피해 {GROG_MULT}배!</li>
      {!solo && <li><Ico name="star" /> 친구들과 같은 때에 스킬을 쓰면 <b className="text-sky-200">합동 공격</b>!{friends ? ' 말로 때를 맞춰요' : ' TV를 보고 맞춰요'}</li>}
      <li><Ico name={roleOf(hero).ico} /> 나는 <b className="text-amber-200">{roleOf(hero).name}</b> 역할 — {roleOf(hero).job}</li>
      <li><Ico name="coin" /> 맞히면 포인트! 보스를 잡고 나면 상점에서 무기를 사요</li>
      <li><Ico name="scroll" /> 틀리면 풀이를 봐요. 그 문제는 조금 뒤에 한 번 더 나와요</li>
      <li>⏸ 찍으면 손해! 찍어서 계속 틀리면 20초 넘게 멈춰요</li>
    </ul>
  )
}

// 에너지 칸 + 스킬 단추. 다 차면 빛나고, 눌러야 나간다.
// hint: 지금 스킬을 쓰면 좋은 까닭(보스의 기술을 막을 때·보스가 비틀거릴 때)
// combo: 합동 공격이 모이는 중 { key, got, need, ms } — 설명 줄 자리에 '몇 명만 더'와 남은 시간 막대를 보여 준다(칸 높이는 그대로)
function SkillBar({ hero, stats, ready, disabled, onUse, wide, hint = '', combo = null }) {
  const e = stats.e || 0
  const fx = hint || fxText(stats.fx)
  return (
    <div className="flex items-stretch gap-2" data-testid="raid-skill">
      <div className={`relative flex min-w-0 flex-1 flex-col justify-center rk-panel-flat px-3 py-2 ${combo ? 'rk-cw-on' : ''}`}>
        <div className="flex items-center gap-1.5" role="img" aria-label={`에너지 ${e}칸`}>
          <span className="text-sm"><Ico name="gem" /></span>
          {Array.from({ length: ENERGY_MAX }, (_, i) => (
            <span key={`${i}:${i < e}`} className={`${wide ? 'h-4' : 'h-3'} flex-1 rk-pip ${i < e ? 'raid-pip-on rk-pip-on' : ''}`} />
          ))}
        </div>
        {combo ? (
          <p className={`mt-1 truncate font-black text-sky-100 ${wide ? 'text-sm' : 'text-[11px]'}`} data-testid="raid-combo" data-got={combo.got} data-need={combo.need} aria-live="polite">
            ⚡ 합동 공격 <b className="text-yellow-300">{combo.got}/{combo.need}</b> · <b className="text-yellow-300">{combo.need - combo.got}</b>명만 더<span className="hidden xl:inline"> 스킬</span>!
          </p>
        ) : (
          <p className={`mt-1 truncate font-bold ${wide ? 'text-sm' : 'text-[11px]'} ${fx ? 'text-emerald-200' : 'text-white/70'}`} data-testid="raid-fx">{fx ? `${fx}` : hero.skill.text}</p>
        )}
        {combo && <span className="rk-cw-bar" aria-hidden="true"><i key={combo.key} style={{ width: `${Math.round((combo.ms / COMBO_WINDOW) * 100)}%`, animationDuration: `${combo.ms}ms` }} /></span>}
      </div>
      <button
        type="button"
        onClick={onUse}
        disabled={!ready || disabled}
        className={`shrink-0 rounded-2xl px-4 font-black transition active:scale-95 ${wide ? 'min-w-[11rem] py-3 text-xl' : 'min-w-[7.5rem] py-2 text-base'} ${ready ? 'raid-skill-on text-white shadow-lg' : 'bg-white/10 text-white/45'} ${ready && disabled ? 'opacity-60' : ''}`}
        style={ready ? { background: `linear-gradient(135deg, ${hero.color}, #1b1440)`, textShadow: '0 1px 3px #000' } : undefined}
        data-testid="raid-skill-use"
      >
        {hero.special}
        <span className="block text-xs font-bold opacity-90" data-testid="raid-skill-hint">{ready ? hint || '눌러서 쓰기!' : `${e} / ${ENERGY_MAX}`}</span>
      </button>
    </div>
  )
}

// 바로 앞 문제의 풀이 — 맞혀서 넘어간 문제도 다시 볼 수 있다. 한 번 펼쳐 두면 계속 펼쳐진 채로 앞 문제가 바뀐다.
const WHY_KEY = 'boomarble_raid_why'
function PrevWhy({ prev }) {
  const [open, setOpen] = useState(() => {
    try {
      return localStorage.getItem(WHY_KEY) === '1'
    } catch {
      return false
    }
  })
  const flip = () => {
    setOpen(!open)
    try {
      localStorage.setItem(WHY_KEY, open ? '0' : '1')
    } catch {
      /* 기억 못 해도 괜찮다 */
    }
  }
  const { q, ok } = prev
  return (
    <div className="mt-3 rounded-2xl bg-white/10 text-left" data-testid="raid-prev">
      <button type="button" onClick={flip} aria-expanded={open} className="flex w-full items-center justify-between px-4 py-2.5 text-sm font-black text-amber-100 lg:text-base">
        <span><Ico name="scroll" /> 앞 문제 풀이 {ok ? '⭕' : '❌'}</span>
        <span className="text-white/60">{open ? '접기 ▲' : '보기 ▼'}</span>
      </button>
      {open && (
        <div className="px-4 pb-3 text-sm font-bold leading-relaxed lg:text-base">
          <p className="text-white/70"><MathText>{q.question}</MathText></p>
          <p className="mt-1 text-amber-200">정답 <MathText>{answerText(q)}</MathText></p>
          {q.explanation && <p className="mt-0.5 text-white"><MathText>{q.explanation}</MathText></p>}
        </div>
      )}
    </div>
  )
}

// 친구 방 · 방장의 대기실 — 방 번호를 크게 보여 주고, 들어온 친구가 보인다. 방장이 '시작'을 누르면 첫 보스가 나온다.
// vsOpen: 팀 대결을 켰는가(방 문서) · teamPick: 팀 고르는 단추(방장도 고른다)
function PartyLobby({ code, party, pid, vsOpen = false, teamPick = null }) {
  const roster = party.roster || []
  const friendsIn = roster.filter((p) => p.id !== pid)
  return (
    <div className="mt-3 w-full max-w-md" data-testid="raid-party-lobby">
      <p className="text-sm font-extrabold text-amber-200">친구에게 이 번호를 알려 주세요</p>
      <div className="rk-code mx-auto mt-1 w-fit px-8 py-2 text-6xl tracking-[0.25em]" data-testid="raid-party-code">{code}</div>
      <p className="mt-1 text-xs font-bold text-white/60 break-keep">친구는 보스전 첫 화면에서 &lsquo;번호로 들어가기&rsquo;를 눌러요</p>
      <ul className="mt-3 space-y-1 text-left" data-testid="raid-party-roster">
        {roster.map((p) => (
          <li key={p.id} className={`flex items-center gap-2 rounded-xl px-3 py-1.5 text-sm font-bold ${p.id === pid ? 'bg-amber-300 text-amber-950' : 'bg-white/10'}`}>
            <span><HeroArt p={p} scale={1.5} /></span>
            <span className="min-w-0 flex-1 truncate font-black">{p.name}{p.id === pid && ' (방장)'}</span>
            {vsOpen && <TeamTag team={p.tp} className="shrink-0 text-[11px]" />}
            {p.id !== pid && (
              <button onClick={() => window.confirm(`${p.name} 친구를 내보낼까요?`) && party.kick(p.id)} className="shrink-0 rounded-full bg-white/10 px-2.5 py-0.5 text-xs font-bold text-white/70">내보내기</button>
            )}
          </li>
        ))}
      </ul>
      <p className="mt-2 text-sm font-bold text-white/70">{friendsIn.length ? `친구 ${friendsIn.length}명이 들어왔어요.` : '아직 들어온 친구가 없어요. 혼자 시작해도 돼요.'}</p>
      <button onClick={party.vs} role="switch" aria-checked={vsOpen} className={`mt-3 w-full rounded-2xl border-2 px-3 py-2 text-sm font-black transition ${vsOpen ? 'border-white text-white' : 'border-white/30 bg-white/10 text-white/70'}`} style={vsOpen ? { background: `linear-gradient(90deg, ${TEAMS[0].deep}, ${TEAMS[0].color} 45%, ${TEAMS[1].color} 55%, ${TEAMS[1].deep})` } : undefined} data-testid="raid-party-vs" data-on={vsOpen ? 1 : 0}>
        {vsOpen ? `팀 대결 켜짐 — ${TEAMS[0].name} vs ${TEAMS[1].name}` : '팀 대결 꺼짐 (누르면 두 팀으로 겨뤄요)'}
      </button>
      {vsOpen && roster.length < 2 && <p className="mt-1 text-xs font-bold text-white/60">팀 대결은 두 명부터 할 수 있어요.</p>}
      {teamPick}
      {party.err && <p className="mt-2 rounded-xl bg-rose-500/25 px-3 py-2 text-sm font-bold text-rose-100" data-testid="raid-party-err">{party.err}</p>}
      <button onClick={party.start} disabled={!roster.length} className="rk-btn mt-3 w-full py-4 text-2xl disabled:opacity-50" data-testid="raid-party-start">보스전 시작 ▶</button>
    </div>
  )
}
