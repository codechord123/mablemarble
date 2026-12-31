import { useEffect, useMemo, useRef, useState } from 'react'
import { useHideSoundToggle, SoundMini } from '../ui/MuteToggle.jsx'
import { nextRushBoss, rushLeft, rushDealt, rankRush, rushAccuracy, rushGrade, rushSpeed, bossLine, rushTaunt, mostMissed, stunMs, ENERGY_MAX, RUSH_TOTAL } from '../../utils/bossRaid.js'
import { LIFE_MAX, EASE_FIRST, MOVE_FIRST, MOVE_TAIL, COMBO_WINDOW, DOWN_RUN, comboNeed, comboAdd, comboView, wakeTargets, bossHurt, moveGap, moveFamily, moveById, moveGot, moveSecs, moveNeed, nextEase, pickMove, moveNo, moveOrder, bossHpNow, failMove, healLife, healNeed } from '../../utils/raidMoves.js'
import { updateRaid, subscribeRaid, subscribePlayers, kickPlayer, saveRoom, closeRaid, HOST_KEY, LAST_KEY } from '../../raid/raidStore.js'
import { heroOf, roleOf, roleCounts, ROLES } from '../../data/raidHeroes.js'
import { lootSummary } from '../../utils/raidArms.js'
import { weaponById, withEul } from '../../data/raidWeapons.js'
import { stageFx } from '../../raid/raidStage.js'
import { HeroArt, WeaponArt, RoomArt, shotOf, bossArtUrl, Ico } from '../../raid/raidArt.jsx'
import { useRaidMusic } from '../../raid/useRaidMusic.js'
import RaidTutorial from './RaidTutorial.jsx'
import { VsBar, GroupHead } from './RaidVs.jsx'
import { TEAMS, splitTeams, teamScores, vsResult, pickedTeams, pickCounts, emptyTeam, vsSize, teamsOf, vsRanks } from '../../utils/raidVs.js'
import { HpBar, Boss, Bubble, BossIntro, RaidLobby, RaidEnd, HeroTile, Medal, bossNo, Life, MoveBanner, useMoveClock, moveView } from './raidUi.jsx'
import Boss3D, { useBoss3d } from './Boss3D.jsx'
import Toggle3D from './Toggle3D.jsx'

// 반 전체 보스전 · 각자 속도 모드 — 진행 화면(교실 TV).
// 문제는 학생 기기에만 나온다. TV에는 보스와 우리 반 공격대가 나오고, 누가 맞힐 때마다 그 친구 자리에서 공격이 날아간다.
// 대기실 → (보스 등장 → 싸움 → 결과)를 전투 시간이 끝날 때까지 되풀이 → 끝
// 푸는 문제 수에 한도가 없다. 보스를 쓰러뜨리면 다음 보스가 저절로 나오고, 시간이 끝날 때 남아 있는 보스만 도망간다.
// 보스 체력은 학생들의 기록(그 보스에게 준 피해)을 더해서 계산한다 — TV가 끊겼다 돌아와도, 같은 기록을 두 번 받아도 어긋나지 않는다.
// 싸우는 동안 보스가 가끔 큰 기술을 예고한다(utils/raidMoves.js). 반이 시간 안에 게이지를 채우면 막고, 못 채우면 공격대 생명이 줄어든다 — 진행은 이 화면이 한다.
const INTRO_MS = 3800 // 보스 등장 장면
const NEXT_MS = 20000 // 보스를 쓰러뜨린 뒤 다음 보스가 저절로 나오기까지 — 그동안 학생 기기에 무기 상점이 열린다(전투 시간에는 넣지 않는다)
const VS_KEY = 'boomarble_raid_vs'
const VS_N_KEY = 'boomarble_raid_vs_n' // 팀 수(2 = 블루팀·레드팀, 3~6 = 모둠) — 이 기기가 기억한다
const TICK_MS = 10000 // 학생 기기에 보스 체력·남은 시간을 알리는 간격(방 문서를 한 번 고치면 학생 수만큼 읽기가 든다)
const SYNC_MS = 20000 // 체력이 그대로여도 이만큼마다 한 번은 남은 시간을 맞춰 준다
const LATE_GRACE = 2500 // 시간이 끝난 뒤에도 이만큼은 기록을 더 받는다 — 마지막 순간에 맞힌 답이 빠지지 않게
const MOVE_GRACE = 2000 // 기술의 예고 시간이 끝난 뒤에도 이만큼은 점수를 더 받는다
const MOVE_TICK = 4000 // 예고 중에 학생 기기에 게이지를 알리는 간격
const ACTIVE_MS = 90000 // 이 안에 한 문제라도 푼 학생만 '지금 싸우는 인원'으로 센다(자리를 비운 학생 몫까지 채우라고 하지 않게)
const SOLO_END_MS = 8000 // 혼자 연습·친구 방 — 마지막 보스의 결과를 이만큼 보여 주고 끝 화면으로
const PICK_MS = 2000 // 대기실 — 팀마다 고른 사람 수를 방 문서에 적는 간격(한 번 적으면 학생 수만큼 읽기가 든다)
// 합동 공격이 모이는 중임을 학생 기기에도 알린다 — 창이 열리면 바로 한 번, 그 뒤에는 이 간격이 지나고 수가 바뀌었을 때만(창 하나에 많아야 두 번).
// 방 문서를 고치면 학생 수만큼 읽기가 들어서 아낀다. 알릴 때 체력·남은 시간도 함께 적어, 10초마다 보내는 소식을 그만큼 덜 보낸다.
const CW_GAP = 2500
const CW_MIN = 1500 // 창이 이보다 적게 남았으면 알리지 않는다(받자마자 끝난다)
const PARTY_TICK_MS = 5000 // 친구 방 — TV가 없어 보스 체력을 학생 기기에서만 본다. 사람이 적으니 조금 더 자주 알린다
const mmss = (s) => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, '0')}`

// solo: 혼자 연습 — 이 화면은 그리지 않고 진행 규칙만 돈다(방은 기기 안에 있다 — raid/raidLocal.js). 학생 화면(RaidPlayerRush)이 옆에서 함께 돈다.
//   학생이 들어와 있으면 바로 시작하고, 소리·화면 효과는 내지 않는다(학생 화면이 낸다). 음악만 튼다.
// party: 친구 방 — 학생(방장)의 기기에서 화면 없이 진행 규칙만 돈다. 방은 서버에 있어서 친구들이 번호로 들어온다.
//   방장이 '시작'을 누르면 첫 보스가 나오고, 보스 사이에는 반 전체 보스전처럼 조금 뒤에 저절로 넘어간다(방장이 바로 넘길 수도 있다).
// control: 바깥(혼자 연습·친구 방 화면)에서 부른다 — control.current = { next() 시작·다음 보스, phase() 지금 단계, vs() 팀 대결 켜고 끄기 }
// onRoster: 들어와 있는 학생 목록이 바뀔 때마다 알려 준다(방장의 대기실에 보여 주려고). onError: 진행하다 생긴 문제(화면이 없으니 바깥에서 보여 준다)
export default function RaidHostRush({ code, questions, bosses, onClose, onBack, solo = false, party = false, control = null, onRoster = null, onError = null }) {
  useHideSoundToggle() // 왼쪽 아래 큰 소리 단추가 화면을 가리지 않게 — 위 띠에 작은 단추를 둔다
  const headless = solo || party // 화면 없이 진행 규칙만
  const { raidSfx, flyEmoji, popText, spark, flashScreen, shake, cheer, burstAt, hitBoss3d, strikeBoss3d } = stageFx(headless)
  const [raid, setRaid] = useState(null)
  const [list, setList] = useState([])
  const [err, setErr] = useState('')
  const [busy, setBusy] = useState(false)
  const [now, setNow] = useState(Date.now())
  const [pending, setPending] = useState(0) // 아직 날아가는 중인 공격의 피해 — 닿을 때 체력 막대가 줄게
  const [hitKey, setHitKey] = useState(0)
  const [hitAt, setHitAt] = useState(0)
  const [say, setSay] = useState('')
  const [feed, setFeed] = useState([]) // 스킬 알림 [{ id, p, h, damage }] · 새 무기 알림 [{ id, p, h, arm }]
  const listRef = useRef(list)
  listRef.current = list
  const raidRef = useRef(raid)
  raidRef.current = raid
  const bossEl = useRef(null)
  const stageEl = useRef(null)
  const tiles = useRef({})
  const seen = useRef({ boss: -1, seeded: false, map: new Map(), used: new Map(), arms: new Map(), tried: new Map(), touch: new Map(), mvN: 0, mvc: new Map(), wrong: new Map(), down: new Map(), guess: new Map() }) // 학생마다 이미 화면에 보여 준 피해 · 스킬 쓴 횟수 · 들고 있는 무기 · 푼 문제 수와 마지막으로 푼 때 · 이번 기술에 보탠 점수
  const moveEl = useRef(null)
  const lifeRef = useRef(LIFE_MAX) // 지금 생명 — 방 소식보다 먼저, 내가 적은 값을 바로 반영한다
  const healGot = useRef(0) // 생명 1칸을 채우려고 모인 치유 스킬 수(TV만 센다 — 방 문서에는 생명이 찰 때만 적는다)
  const [healing, setHealing] = useState(null) // 화면에 보일 치유 진행 { got, need }
  const lastMove = useRef(0)
  const combo = useRef(null) // 합동 공격 — 지금 열려 있는 창(스킬이 모이는 중)
  const extra = useRef({ boss: -1, xd: 0, n: 0 }) // 이 보스에게 합동 공격으로 준 추가 피해와 횟수 — 방 소식보다 먼저, 내가 적은 값을 바로 쓴다
  const cbNo = useRef(0)
  const cwSent = useRef({ at: 0, got: 0, t: 0 }) // 학생 기기에 마지막으로 알린 창 { at 창이 열린 때, got 그때 모인 수, t 알린 때 }
  const wkNo = useRef(0)
  const lastWake = useRef(0)
  const [comboHit, setComboHit] = useState(null) // 방금 터진 합동 공격 { key, count, bonus }
  const [tutorial, setTutorial] = useState(false) // 대기실에서 '하는 법 보여 주기'를 열었는가
  // 두 공격대 대결 — 대기실에서 켠다(이 기기가 기억한다). 시작하면 방 문서의 vs에 팀이 적힌다
  const [vsOn, setVsOn] = useState(() => {
    try {
      return localStorage.getItem(VS_KEY) === '1'
    } catch {
      return false
    }
  })
  const toggleVs = () =>
    setVsOn((v) => {
      try {
        localStorage.setItem(VS_KEY, v ? '0' : '1')
      } catch {
        /* 기억하지 못해도 이번 판에는 쓴다 */
      }
      return !v
    })
  const vsWant = vsOn && !solo // 혼자 연습에는 팀이 없다
  // 팀 수 — TV 대기실에서 고른다(2 = 블루팀·레드팀, 3~6 = 모둠). 친구 방은 늘 두 팀
  const [vsN, setVsN] = useState(() => {
    try {
      return vsSize(Number(localStorage.getItem(VS_N_KEY)))
    } catch {
      return 2
    }
  })
  const pickVsN = (k) => {
    const n = vsSize(k)
    setVsN(n)
    try {
      localStorage.setItem(VS_N_KEY, String(n))
    } catch {
      /* 기억하지 못해도 이번 판에는 쓴다 */
    }
    if (!vsOn) toggleVs() // 팀 수를 누르면 대결도 켠다
  }
  const sizeWant = headless ? 2 : vsN
  const writing = useRef(false)
  const lastTick = useRef(0)
  const sentHp = useRef(null)
  const sound = useRef({ flash: 0 })

  useEffect(() => subscribeRaid(code, setRaid, (e) => setErr(e.message)), [code])
  useEffect(() => subscribePlayers(code, setList, (e) => setErr(e.message)), [code])

  const phase = raid?.phase
  const boss = raid?.boss
  const st = raid?.stats
  const fightSecs = raid?.fightSecs || 180
  const total = raid?.totalSecs || RUSH_TOTAL // 전투 시간(등장·결과 장면은 빼고 센다)
  const three = useBoss3d({ on: !headless }) // 3D를 못 쓰는 기기면 null → 미리 뽑아 둔 그림
  const fighting = phase === 'fight'
  useEffect(() => {
    if (!fighting) return
    setNow(Date.now())
    const t = setInterval(() => setNow(Date.now()), 250)
    return () => clearInterval(t)
  }, [fighting])
  const left = fighting ? Math.max(0, fightSecs - (Math.max(now, raid.startedAt) - raid.startedAt) / 1000) : 0
  const dealt = boss ? rushDealt(list, boss.index) : 0
  const realHp = bossHpNow(boss, dealt)
  const life = raid?.life ?? LIFE_MAX
  useEffect(() => {
    lifeRef.current = life
    if (life >= LIFE_MAX) {
      healGot.current = 0
      setHealing(null)
    }
  }, [life])
  const clock = useMoveClock(raid)
  const view = fighting ? moveView(raid.mv, clock, now) : null
  const mood = view?.phase === 'cast' || view?.phase === 'tally' ? 'cast' : view?.phase === 'grog' ? 'grog' : null
  // 싸우는 동안은 학생 기록에서 바로 계산한 체력(날아가는 공격은 닿을 때 반영), 끝난 뒤에는 굳힌 체력
  const hp = !boss ? 0 : fighting ? Math.min(boss.maxHp, realHp + pending) : boss.hp
  const frac = boss?.maxHp ? hp / boss.maxHp : 1

  async function run(fn) {
    if (busy) return
    setBusy(true)
    setErr('')
    try {
      await fn()
    } catch (e) {
      setErr(e.message || '잠시 연결이 불안정해요. 다시 눌러 주세요.')
    } finally {
      setBusy(false)
    }
  }

  // 두 공격대 대결 — 팀은 방 문서(vs.t)에 있다. 아직 팀이 없는 친구(늦게 온 친구)는 여기서 넣고 방에 적는다
  const vs = raid?.vs?.on ? raid.vs : null
  const asTeamList = (players) => players.map((p) => ({ id: p.id, role: roleOf(heroOf(p)).id, joinedAt: p.joinedAt || 0 }))
  // eslint-disable-next-line react-hooks/exhaustive-deps
  const size = vs ? vsSize(vs.n) : sizeWant // 시작한 뒤에는 방 문서에 적힌 팀 수(n의 길이)를 따른다
  const sizeRef = useRef(size)
  sizeRef.current = size
  const teams = useMemo(() => (vs ? splitTeams(asTeamList(list), vs.t || {}, (raid?.createdAt || 0) % size, size) : null), [vs, list, raid?.createdAt, size])
  const teamsRef = useRef(teams)
  teamsRef.current = teams
  const vsNow = teams ? teamScores(list, teams, size) : null
  const sentTeams = useRef('')
  useEffect(() => {
    if (!vs || !teams || phase === 'lobby' || phase === 'end') return
    if (list.every((p) => vs.t?.[p.id] === teams[p.id])) return
    const key = JSON.stringify(teams)
    if (sentTeams.current === key) return // 이미 보냈다(방 문서가 돌아오기를 기다리는 중)
    sentTeams.current = key
    updateRaid(code, { 'vs.t': teams }).catch(() => {
      sentTeams.current = ''
    })
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [teams, phase])
  // 대기실 — 팀 대결을 켜 두면 학생이 자기 기기에서 팀을 고른다. 켜졌는지와 팀마다 몇 명이 골랐는지를 방 문서(vsPick)에 적는다
  // (학생 기기는 방 문서만 본다). 켜고 끌 때는 바로, 고른 사람 수는 2초에 한 번까지만 쓴다.
  const pickKey = phase === 'lobby' && vsWant ? pickCounts(list, sizeWant).join(',') : null
  const pickHave = raid?.vsPick ? (raid.vsPick.n || []).join(',') : null
  const pickSent = useRef(0)
  // '○○팀에 아무도 없어요' 안내는 누가 팀을 바꾸거나 대결을 끄면 바로 지운다(다시 눌러 보기 전에도)
  const vsErr = useRef(false)
  useEffect(() => {
    if (!vsErr.current) return
    vsErr.current = false
    setErr('')
  }, [pickKey])
  useEffect(() => {
    if (phase !== 'lobby' || pickKey === pickHave) return undefined
    const send = () => {
      pickSent.current = Date.now()
      updateRaid(code, { vsPick: pickKey == null ? null : { n: pickKey.split(',').map(Number) } }).catch(() => {})
    }
    // 켜고 끌 때와 팀 수를 바꿀 때는 기다리지 않는다
    if ((pickKey == null) !== (pickHave == null) || pickKey.split(',').length !== pickHave.split(',').length) {
      send()
      return undefined
    }
    const id = setTimeout(send, Math.max(0, PICK_MS - (Date.now() - pickSent.current)))
    return () => clearTimeout(id)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [phase, pickKey, pickHave])
  // 방 문서에 함께 적는 팀 점수 — 따로 쓰지 않고, 어차피 쓰는 때(10초마다 · 보스가 끝날 때)에 얹는다
  const vsData = (players) => {
    if (!raidRef.current?.vs?.on || !teamsRef.current) return {}
    const sc = teamScores(players, teamsRef.current, sizeRef.current)
    return { 'vs.s': sc.s, 'vs.n': sc.n }
  }
  // 학생이 대기실에서 고른 팀은 그대로, 안 고른 친구는 사람이 적은 팀으로(역할도 고르게)
  const startVs = (players, createdAt) => {
    const k = sizeWant
    const t = splitTeams(asTeamList(players), pickedTeams(players, k), (createdAt || 0) % k, k)
    return { on: true, t, s: Array(k).fill(0), n: teamScores(players, t, k).n }
  }
  // 다음 보스 — 체력은 지금 들어와 있는 학생 수와 우리 반의 속도에 맞춘다. 남은 시간이 거의 없으면 null
  const upcoming = (r) => nextRushBoss({ bosses, log: r?.bossLog || [], total, players: listRef.current.length, pool: questions })
  const startBoss = () =>
    run(async () => {
      const r = raidRef.current
      if (r?.phase !== 'lobby' && r?.phase !== 'clear') return
      const b = upcoming(r)
      if (!b) return finishNow()
      const secs = Math.round(rushLeft(total, r.bossLog))
      // 공격대 생명 — 첫 보스는 가득, 보스를 쓰러뜨리고 넘어오면 1칸 찬다
      const won = (r.bossLog || []).slice(-1)[0]?.defeated
      const nextLife = r.phase === 'lobby' ? LIFE_MAX : Math.min(LIFE_MAX, (r.life ?? LIFE_MAX) + (won ? 1 : 0))
      // 팀 대결 · 모둠 대항전 — 첫 보스 때 팀을 정한다. 아무도 없는 팀이 있으면 시작하지 않는다(겨룰 상대가 없다)
      const vsNew = r.phase === 'lobby' && vsWant && listRef.current.length >= 2 ? startVs(listRef.current, r.createdAt) : null
      const none = emptyTeam(vsNew?.n)
      if (none != null) {
        vsErr.current = true
        const who = teamsOf(vsNew.n)[none].name
        throw new Error(vsNew.n.length > 2 ? `${who}에 아무도 없어요. 한 명은 ${who}을 고르거나, 모둠 수를 줄여 주세요.` : `${who}에 아무도 없어요. 한 명은 ${who}을 골라야 팀 대결을 할 수 있어요.`)
      }
      lifeRef.current = nextLife
      await updateRaid(code, {
        phase: 'intro', stats: null, startedAt: null, left: secs, fightSecs: secs, mv: null, life: nextLife,
        ...(r.phase === 'lobby' ? { mvE: EASE_FIRST } : {}), // 게이지 배수는 한 판 동안 이어진다(보스가 바뀌어도)
        // 켜지 않았으면 예전 방의 흔적도 지운다. 팀 고르기는 여기서 끝난다
        ...(r.phase === 'lobby' ? { vs: vsNew, vsPick: null } : {}),
        // from·to: 모든 보스가 문제 전체를 함께 쓴다
        boss: { index: b.index, count: null, final: b.final, bonus: b.bonus, name: b.name, emoji: b.emoji || '', art: b.art || null, unit: '', from: 0, to: questions.length, hp: b.maxHp, maxHp: b.maxHp, heal: 0 },
      })
    })
  // 등장 장면이 끝나면 싸움 시작(TV를 새로고침해도 이어지게 화면 상태가 아니라 방의 단계를 보고 움직인다)
  useEffect(() => {
    if (phase !== 'intro') return
    raidSfx.bossAppear()
    const go = () => updateRaid(code, { phase: 'fight', startedAt: Date.now(), left: fightSecs }).catch(() => {})
    const first = setTimeout(go, INTRO_MS)
    const again = setInterval(go, INTRO_MS + 4000) // 못 적었으면 다시
    return () => {
      clearTimeout(first)
      clearInterval(again)
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [phase, boss?.index])

  // ─── 공격 연출: 학생 기록이 오를 때마다 그 친구 자리에서 보스에게 날아간다 ───
  useEffect(() => {
    if (!boss) return
    const s = seen.current
    if (s.boss !== boss.index) {
      s.boss = boss.index
      s.seeded = false
      s.map = new Map()
    }
    // 이 보스의 기록을 처음 받는 때(새 보스가 나왔거나 TV를 새로고침했을 때)는 지금까지의 피해를 연출 없이 받아 둔다
    const fresh = !s.seeded
    if (list.length) s.seeded = true
    let n = 0
    const casts = [] // 이번 소식에 스킬을 쓴 친구들 — 합동 공격을 센다
    for (const p of list) {
      const cur = p.bd?.[String(boss.index)] || 0
      const prev = s.map.has(p.id) ? s.map.get(p.id) : fresh ? cur : 0
      s.map.set(p.id, cur)
      const u = p.u || 0
      const cast = s.used.has(p.id) && u > s.used.get(p.id)
      s.used.set(p.id, u)
      // 연달아 틀려 오래 쉬는 친구(쓰러진 친구) — 치유 역할의 스킬이 깨운다. 소식이 조금 늦게 오므로 끝나는 때를 조금 당겨 잡는다
      // 찍어서 멈춘 친구(gz가 늘었다)는 쓰러진 친구로 세지 않는다 — 그 멈춤은 치유로 풀리지 않는다
      const w = p.w || 0
      const gz = p.gz || 0
      const paused = s.guess.has(p.id) && gz > s.guess.get(p.id)
      s.guess.set(p.id, gz)
      if (paused || w === 0) s.down.delete(p.id)
      else if (s.wrong.has(p.id) && w > s.wrong.get(p.id) && w >= DOWN_RUN) s.down.set(p.id, Date.now() + stunMs(w) - 1000)
      s.wrong.set(p.id, w)
      // 방금 문제를 풀었다 — 지금 싸우는 인원을 셀 때 쓴다
      if (s.tried.get(p.id) !== (p.t || 0)) {
        if (s.tried.has(p.id)) s.touch.set(p.id, Date.now())
        s.tried.set(p.id, p.t || 0)
      }
      // 새 무기를 샀다 — 들고 있던 것보다 좋은 무기로 바뀌었을 때만(처음 보는 친구는 조용히)
      const arm = weaponById(p.wp)
      const had = s.arms.get(p.id)
      s.arms.set(p.id, arm?.tier || 0)
      if (had !== undefined && (arm?.tier || 0) > had && (p.t || 0) > 0) showArm(p, arm)
      if (cast && fighting) {
        const healer = roleOf(heroOf(p)).id === 'heal'
        showSkill(p, cur - prev, healer ? healNow() : null, healer ? wakeNow(p) : null)
        casts.push({ id: p.id, damage: cur - prev })
      }
      if (cur > prev && fighting) attack(p, cur - prev, n++, cast)
    }
    if (casts.length) comboCasts(casts)
    // 보스의 기술을 막는 데 보탠 점수 — 그 친구 자리에서 게이지로 날아간다
    const mvNow = raidRef.current?.mv
    if (mvNow?.n !== s.mvN) {
      s.mvN = mvNow?.n || 0
      s.mvc = new Map()
    }
    const move = moveById(mvNow?.kind, mvNow?.fam)
    let m = 0
    for (const p of list) {
      const c = p.mv?.n === s.mvN ? p.mv.c || 0 : 0
      const was = s.mvc.get(p.id) || 0
      s.mvc.set(p.id, c)
      if (c > was && fighting && move && mvNow.state === 'cast') assist(p, c - was, move, m++)
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [list, boss?.index, fighting])

  function showArm(p, arm) {
    const id = `${p.id}:${arm.id}`
    setFeed((f) => [...f.filter((x) => x.id !== id).slice(-2), { id, p, h: heroOf(p), arm }])
    setTimeout(() => setFeed((f) => f.filter((x) => x.id !== id)), 4200)
    const tile = tiles.current[p.id]
    if (tile) spark(tile, { size: 130, color: '#fde047' })
    raidSfx.ready()
  }
  // 지금 싸우는 학생 — 얼마 전까지 문제를 푼 학생만
  const activeNow = (players, t = Date.now()) => players.filter((p) => t - (seen.current.touch.get(p.id) || 0) < ACTIVE_MS)
  // 치유 역할이 스킬을 썼다 — 치유가 모이면 공격대 생명 1칸(가득이면 그대로). 돌려주는 것: { got, need, up 생명이 찼는가 } 또는 null
  function healNow() {
    if (lifeRef.current >= LIFE_MAX) return null
    const need = healNeed(roleCounts(activeNow(listRef.current)).heal)
    const got = healGot.current + 1
    if (got < need) {
      healGot.current = got
      setHealing({ got, need })
      return { got, need, up: false }
    }
    healGot.current = 0
    setHealing(null)
    lifeRef.current = healLife(lifeRef.current)
    updateRaid(code, { life: lifeRef.current }).catch(() => {})
    raidSfx.heal()
    return { got: need, need, up: true }
  }
  // 기술을 막는 데 보탰다
  function assist(p, pts, move, i) {
    const tile = tiles.current[p.id]
    if (!tile) return
    popText(tile, `+${pts}`, { size: pts >= 3 ? 30 : 22, rise: 40, color: move.color, duration: 800 })
    flyEmoji(tile, moveEl.current, '✦', { size: pts >= 3 ? 30 : 20, duration: 420, delay: i * 50, fly: 'aim' })
  }
  // ─── 합동 공격 ─── 몇 초 안에 스킬이 여럿 모이면 보스가 추가 피해를 입는다(필요한 수는 지금 싸우는 인원에 맞춘다)
  function comboCasts(casts) {
    const r = raidRef.current
    if (r?.phase !== 'fight' || !r.boss) return
    const need = comboNeed(activeNow(listRef.current).length)
    for (const c of casts) {
      const out = comboAdd(combo.current, c, Date.now(), need)
      combo.current = out.combo
      if (out.fired) fireCombo(out.fired)
    }
    // 새로 열린 창은 학생 기기에 바로 알린다(다음 살핌을 기다리면 6초 가운데 0.5초를 잃는다)
    if (combo.current && !combo.current.done && combo.current.at !== cwSent.current.at) driveRef.current()
  }
  // 지금 보스에 내가 적어 둔 추가 피해를 얹는다(방 소식이 돌아오기 전에도 체력이 맞게)
  const withExtra = (b) => (b && extra.current.boss === b.index && extra.current.xd > (b.xd || 0) ? { ...b, xd: extra.current.xd } : b)
  function fireCombo(f) {
    const r = raidRef.current
    const b = withExtra(r.boss)
    const had = extra.current.boss === b.index ? extra.current.n : 0
    extra.current = { boss: b.index, xd: (b.xd || 0) + f.bonus, n: Math.max(had, b.cbn || 0) + 1 }
    cbNo.current = Math.max(cbNo.current, r.cb?.n || 0) + 1
    const key = cbNo.current
    const hpNow = bossHpNow(withExtra(r.boss), rushDealt(listRef.current, b.index))
    // 학생 기기에도 알린다(방 문서를 한 번 고친다) — 체력도 함께 적어 바로 줄어 보이게
    updateRaid(code, { 'boss.xd': extra.current.xd, 'boss.cbn': extra.current.n, 'boss.hp': hpNow, cb: { n: key, c: f.count, d: f.bonus, b: b.index, ids: f.ids }, cw: null }).catch(() => {})
    setComboHit({ key, count: f.count, bonus: f.bonus })
    setTimeout(() => setComboHit((c) => (c?.key === key ? null : c)), 3200)
    raidSfx.crit()
    flashScreen('rgba(125, 211, 252, 0.45)', 500)
    shake(stageEl.current, { px: 10, duration: 500 })
    hitBoss3d(true, '#7dd3fc')
    setHitKey((k) => k + 1)
    setHitAt(Date.now())
    popText(bossEl.current, `−${f.bonus}`, { size: 84, color: '#7dd3fc', rise: 150 })
    for (const id of f.ids) if (tiles.current[id]) spark(tiles.current[id], { size: 130, color: '#7dd3fc' })
  }
  // ─── 쓰러진 친구 깨우기 ─── 치유 역할이 스킬을 쓰면, 연달아 틀려 오래 쉬는 친구들이 깨어난다.
  // 깨울 친구가 있을 때만 방 문서를 고친다(학생 기기에 알리려고). 돌려주는 것: { n, names } 또는 null
  function wakeNow(p) {
    const t = Date.now()
    const s = seen.current
    if (t - lastWake.current < 2500) return null
    const ids = wakeTargets(s.down, t).filter((id) => id !== p.id)
    if (!ids.length) return null
    lastWake.current = t
    for (const id of ids) s.down.delete(id)
    wkNo.current = Math.max(wkNo.current, raidRef.current?.wk?.n || 0) + 1
    updateRaid(code, { wk: { n: wkNo.current, by: p.id, name: p.name, ids } }).catch(() => {})
    const names = []
    for (const id of ids) {
      const who = listRef.current.find((x) => x.id === id)
      if (who) names.push(who.name)
      const tile = tiles.current[id]
      if (tile) {
        spark(tile, { size: 120, color: '#34d399' })
        popText(tile, '깨어났다!', { size: 20, rise: 40, color: '#6ee7b7' })
      }
    }
    raidSfx.heal()
    return { n: ids.length, names }
  }
  // 스킬을 쓴 친구 — 이름과 스킬을 띄우고, 그 친구 자리가 빛난다. healed: 치유로 생명이 찼다 · woke: 쓰러진 친구를 깨웠다
  function showSkill(p, damage, healed = null, woke = null) {
    const h = heroOf(p)
    const id = `${p.id}:${p.u}`
    setFeed((f) => [...f.filter((x) => x.id !== id).slice(-2), { id, p, h, damage, healed, woke }])
    setTimeout(() => setFeed((f) => f.filter((x) => x.id !== id)), 3600)
    const tile = tiles.current[p.id]
    if (tile) {
      spark(tile, { size: 150, color: h.color })
      popText(tile, h.special, { size: 24, rise: 46, color: '#fde047' })
    }
    if (!damage) raidSfx.special()
  }
  function attack(p, damage, i, cast) {
    const h = heroOf(p)
    const special = cast || damage >= 5
    const snd = sound.current
    setPending((x) => x + damage)
    let landed = false
    const land = (pt) => {
      if (landed) return
      landed = true
      setPending((x) => Math.max(0, x - damage))
      setHitKey((k) => k + 1)
      setHitAt(Date.now())
      hitBoss3d(special, special ? h.color : null)
      const at = pt || bossEl.current
      spark(at, special ? { size: 220, color: h.color } : undefined)
      popText(at, `−${damage}`, special ? { size: 72, color: '#fde047', rise: 130 } : { size: 40 })
      const tt = Date.now()
      raidSfx.hit(special) // 같은 소리가 몰리면 알아서 건너뛴다
      if (special && tt - snd.flash > 1500) {
        snd.flash = tt
        flashScreen('rgba(255, 247, 204, 0.35)')
        shake(stageEl.current, { px: 6, duration: 320 })
      }
    }
    setTimeout(() => raidSfx.shot(h.sound, special), i * 70)
    flyEmoji(tiles.current[p.id], bossEl.current, h.weapon, { ...shotOf(h, p.wp), size: special ? 58 : 34, duration: 460 + Math.random() * 180, delay: i * 70, onHit: land })
    setTimeout(land, 1600 + i * 70) // 그림이 끝까지 못 갔어도 체력은 줄어야 한다
  }

  // ─── 싸움 진행: 0.5초마다 살핀다 ───
  // 체력이 0이면 바로 끝, 시간이 끝나면 잠깐 더 받고 끝. 그 사이에는 10초에 한 번 학생 기기에 체력·남은 시간을 알린다.
  function drive() {
    const r = raidRef.current
    if (!r || r.phase !== 'fight' || !r.boss || writing.current) return
    const t = Date.now()
    const elapsed = (t - r.startedAt) / 1000
    const secs = r.fightSecs || 180
    const players = listRef.current
    const dealtNow = rushDealt(players, r.boss.index)
    const bossNow = withExtra(r.boss)
    const hpNow = bossHpNow(bossNow, dealtNow)
    const hurt = bossHurt(bossNow, dealtNow) // 이 보스에게 실제로 들어간 피해(보스가 되찾은 체력을 다시 깎은 것, 합동 공격의 추가 피해까지)
    if (hpNow <= 0 || elapsed >= secs + LATE_GRACE / 1000) {
      const b = r.boss
      const defeated = hpNow <= 0
      const top = rankRush(players, b.index).filter((p) => p.score > 0).slice(0, 5).map((p) => ({ id: p.id, name: p.name, avatar: p.avatar || '', hero: p.hero || null, score: p.score, rank: p.rank }))
      const log = [...(r.bossLog || [])]
      if (log.length <= b.index) {
        // 걸린 시간·준 피해·인원은 다음 보스의 체력을 정할 때 쓴다
        log.push({ name: b.name, emoji: b.emoji || '', art: b.art || null, defeated, final: !!b.final, usedSecs: defeated ? Math.min(secs, Math.max(1, Math.round(elapsed))) : secs, dealt: hurt, players: players.length, cb: bossNow.cbn || 0 })
      }
      writing.current = true
      updateRaid(code, {
        phase: 'clear', 'boss.hp': hpNow, left: 0, bossLog: log, ...vsData(players),
        // more: 다음 보스가 또 나오는지 — 학생 기기의 상점 안내에 쓴다
        stats: { more: !!nextRushBoss({ bosses, log, total, players: players.length, pool: questions }), defeated, escaped: !defeated, dealt: hurt, hpAfter: hpNow, players: players.length, top, usedSecs: Math.min(secs, Math.round(elapsed)), combos: bossNow.cbn || 0 },
      })
        .catch(() => {}) // 못 적었으면 다음 번에 다시 한다
        .finally(() => {
          writing.current = false
        })
      return
    }
    if (elapsed >= secs) return // 시간 끝 — 늦게 온 기록을 기다리는 중
    const leftNow = Math.max(0, Math.round(secs - elapsed))
    // 합동 공격이 모이는 중 — 몇 명 모였는지 학생 기기에도 알린다(혼자 연습에는 합동 공격이 없다)
    const win = solo ? null : comboView(combo.current, t, comboNeed(activeNow(players, t).length))
    const cwNew = !!win && win.left >= CW_MIN && (combo.current.at !== cwSent.current.at || (win.got !== cwSent.current.got && t - cwSent.current.t >= CW_GAP))
    // l: 지금부터 남은 시간(ms) — 학생 기기는 받은 때부터 센다(기기마다 시계가 달라도 된다)
    const cw = cwNew ? { cw: { n: combo.current.at, g: win.got, need: win.need, l: Math.round(win.left), b: r.boss.index } } : null
    const put = (data) => {
      if (cw) cwSent.current = { at: cw.cw.n, got: cw.cw.g, t }
      lastTick.current = t
      sentHp.current = data['boss.hp'] ?? hpNow
      writing.current = true
      // 합동 공격의 추가 피해를 못 적은 적이 있으면 이때 함께 적는다
      updateRaid(code, { 'boss.hp': hpNow, left: leftNow, ...(bossNow !== r.boss ? { 'boss.xd': bossNow.xd, 'boss.cbn': extra.current.n } : {}), ...(cw || {}), ...data })
        .catch(() => {})
        .finally(() => {
          writing.current = false
        })
    }
    // ─── 보스의 큰 기술 ───
    const mv = r.mv && r.mv.boss === r.boss.index ? r.mv : null
    if (mv?.state === 'cast') {
      const move = moveById(mv.kind, mv.fam)
      const got = moveGot(players, mv.n)
      if (got >= mv.need) return put({ mv: { ...mv, state: 'ok', got, t: move.grog * 1000, w: t }, mvE: nextEase(r.mvE, true) }) // 막았다 — 보스가 비틀거린다. 다음 게이지는 조금 크게
      if (t >= mv.w + mv.t + MOVE_GRACE) {
        const f = failMove(lifeRef.current, bossNow, dealtNow, move)
        lifeRef.current = f.life
        return put({ mv: { ...mv, state: 'fail', got, t: 0, w: t, wipe: f.wipe }, mvE: nextEase(r.mvE, false), life: f.life, ...(f.heal ? { 'boss.heal': (r.boss.heal || 0) + f.heal, 'boss.hp': hpNow + f.heal } : {}) })
      }
      if (got !== mv.got && t - lastMove.current >= MOVE_TICK) {
        lastMove.current = t
        return put({ 'mv.got': got, 'mv.t': Math.max(0, mv.w + mv.t - t), 'mv.w': t })
      }
    } else {
      // 지난 기술이 끝난 뒤(막았으면 비틀거림이 끝난 뒤) 얼마 지나면 다음 기술. 시간이 얼마 안 남았거나 보스가 거의 쓰러졌으면 하지 않는다
      // 광폭화 — 체력이 얼마 안 남은 보스는 기술을 더 자주 쓴다
      const freeAt = mv ? mv.w + (mv.state === 'ok' ? mv.t : 0) + moveGap(hpNow / r.boss.maxHp) * 1000 : r.startedAt + MOVE_FIRST * 1000
      const baseSecs = moveSecs(questions)
      const active = activeNow(players, t)
      if (t >= freeAt && secs - elapsed >= baseSecs + MOVE_TAIL && hpNow > r.boss.maxHp * 0.08 && active.length > 0) {
        const k = mv ? moveOrder(mv.n) + 1 : 0
        const counts = roleCounts(active)
        // 보스 갈래마다 기술이 다르다 — 고유 기술이 맨 먼저 나온다
        const fam = moveFamily(r.boss)
        const move = pickMove(counts, k, r.boss.index, fam)
        const castSecs = Math.max(12, Math.round(baseSecs * (move.haste || 1)))
        const need = moveNeed({ pool: questions, secs: castSecs, move, counts, speed: rushSpeed(questions, r.bossLog), ease: r.mvE })
        lastMove.current = t
        return put({ mv: { n: moveNo(r.boss.index, k), boss: r.boss.index, kind: move.id, fam, need, got: 0, secs: castSecs, state: 'cast', t: castSecs * 1000, w: t } })
      }
    }
    // 합동 공격 소식만 있을 때 — 체력·남은 시간·팀 점수를 함께 적으니, 다음 10초 소식은 그만큼 미뤄진다
    if (cw) return put(vsData(players))
    const since = t - lastTick.current
    if (since >= (party ? PARTY_TICK_MS : TICK_MS) && (hpNow !== sentHp.current || since >= SYNC_MS)) {
      lastTick.current = t
      sentHp.current = hpNow
      writing.current = true
      updateRaid(code, { 'boss.hp': hpNow, left: Math.max(0, Math.round(secs - elapsed)), ...vsData(players) })
        .catch(() => {})
        .finally(() => {
          writing.current = false
        })
    }
  }
  const driveRef = useRef(drive)
  driveRef.current = drive
  useEffect(() => {
    if (!fighting) return
    lastTick.current = Date.now()
    sentHp.current = raidRef.current?.boss?.hp ?? null
    const t = setInterval(() => driveRef.current(), 500)
    return () => clearInterval(t)
  }, [fighting, boss?.index])

  // 보스가 가끔 한마디
  const tauntN = useRef(0)
  useEffect(() => {
    if (!fighting) return
    const speak = () => {
      const r = raidRef.current
      if (!r?.boss) return
      if (r.mv?.state === 'cast' && r.mv.boss === r.boss.index) return // 큰 기술을 준비하는 동안에는 딴말을 하지 않는다
      const hpNow = bossHpNow(r.boss, rushDealt(listRef.current, r.boss.index))
      const leftNow = (r.fightSecs || 180) - (Date.now() - r.startedAt) / 1000
      setSay(rushTaunt(r.boss.maxHp ? hpNow / r.boss.maxHp : 1, leftNow, tauntN.current++))
      setTimeout(() => setSay(''), 4200)
    }
    const first = setTimeout(speak, 1500)
    const t = setInterval(speak, 15000)
    return () => {
      clearTimeout(first)
      clearInterval(t)
      setSay('')
    }
  }, [fighting, boss?.index])

  // 남은 10초 — 째깍
  const sec = Math.ceil(left)
  useEffect(() => {
    if (fighting && sec > 0 && sec <= 10) raidSfx.tick(sec <= 5)
  }, [sec, fighting])

  // ─── 음악 — 대기실, 보스마다 전투 곡(마지막 보스는 보스 곡), 막바지에는 빨라진다 ───
  // 친구 방에서는 학생 화면이 저마다 튼다(방장 기기에서 두 번 틀지 않게 여기서는 틀지 않는다)
  const rage = fighting && frac <= 0.3
  const hurry = fighting && (rage || left <= 30)
  useRaidMusic(!party, { phase, boss, hurry })
  // 보스가 화났다(체력 30% 아래로 내려간 순간)
  useEffect(() => {
    if (rage) raidSfx.rage()
  }, [rage])

  // 보스의 큰 기술 — 시작·막음·못 막음의 순간(TV를 새로고침한 직후에는 조용히)
  const moveKey = fighting && raid.mv?.boss === boss?.index ? `${raid.mv.n}:${raid.mv.state}` : ''
  const moveSeen = useRef(null)
  useEffect(() => {
    const first = moveSeen.current === null
    const was = moveSeen.current
    moveSeen.current = moveKey
    if (first || !moveKey || moveKey === was) return
    const mv = raidRef.current?.mv
    const move = moveById(mv?.kind, mv?.fam)
    if (!move) return
    if (mv.state === 'cast') {
      raidSfx.warn()
      setSay('')
      flashScreen(`${move.color}55`, 500)
      shake(stageEl.current, { px: 5, duration: 400 })
    } else if (mv.state === 'ok') {
      raidSfx.block()
      flashScreen('rgba(253, 224, 71, 0.45)', 500)
      burstAt(bossEl.current, { count: 40, velocity: 30 })
    } else if (mv.state === 'fail') {
      if (move.hurts) {
        strikeBoss3d()
        raidSfx.strike(false, !!mv.wipe)
        flashScreen('rgba(244, 63, 94, 0.5)', 600)
        shake(stageEl.current, { px: 14, duration: 600 })
      } else raidSfx.laugh()
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [moveKey])

  // 보스 결과 — 쓰러지거나 도망가는 장면
  const clearSeen = useRef(-1)
  useEffect(() => {
    if (phase !== 'clear' || !st || !boss || clearSeen.current === boss.index) return
    clearSeen.current = boss.index
    setPending(0)
    if (st.defeated) {
      raidSfx.bossDown()
      burstAt(bossEl.current, { count: 90, velocity: 38 })
      setTimeout(() => cheer(4), 600)
    } else raidSfx.escape()
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [phase, boss?.index])

  async function finishNow() {
    const players = listRef.current
    const tm = raidRef.current?.vs?.on ? teamsRef.current : null
    const ranking = rankRush(players).slice(0, 100).map((p) => ({ id: p.id, name: p.name, avatar: p.avatar || '', hero: p.hero || null, score: p.score, best: p.best, right: p.right, tried: p.tried, skills: p.skills, rank: p.rank, role: roleOf(heroOf(p)).id, mh: p.mh, mk: p.mk, gd: p.gd, wu: p.wu, ...(tm ? { tm: tm[p.id] ?? null } : {}) }))
    const log = raidRef.current?.bossLog || []
    const { right, accuracy, tried } = rushAccuracy(players)
    await updateRaid(code, {
      phase: 'end',
      ranking,
      result: { ...rushGrade(log), defeated: log.filter((b) => b.defeated).length, total: log.length, players: players.length, accuracy, right, tried, damage: players.reduce((n, p) => n + (p.d || 0), 0), ...(tm ? { vs: vsResult(players, tm, sizeRef.current) } : {}) },
      ...vsData(players),
    })
    if (!headless) saveRoom(HOST_KEY, null)
    raidSfx.bossDown(true)
  }
  const finish = () => run(finishNow)

  // ─── 보스를 쓰러뜨리면 잠깐 뒤에 다음 보스가 저절로 — 선생님이 '잠깐 멈추기'를 누르면 기다린다 ───
  const [nextIn, setNextIn] = useState(null) // 다음 보스까지 남은 초(null: 멈춤)
  const more = phase === 'clear' && !!upcoming(raid)
  const startRef = useRef(startBoss)
  startRef.current = startBoss
  useEffect(() => {
    if (!more) return setNextIn(null)
    setNextIn(Math.round(NEXT_MS / 1000))
    const t = setInterval(() => setNextIn((n) => (n == null ? null : n - 1)), 1000)
    return () => clearInterval(t)
  }, [more, boss?.index])
  useEffect(() => {
    if (!solo && more && nextIn != null && nextIn <= 0 && !busy) startRef.current()
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [nextIn, more])
  // 혼자 연습 — 학생이 들어와 있으면 바로 첫 보스. 보스 사이에는 저절로 넘어가지 않고 학생이 '다음 보스'를 누를 때까지 기다린다
  // (무기를 고를 시간을 스스로 정한다. 쉬는 동안은 전투 시간이 흐르지 않는다)
  useEffect(() => {
    if (solo && phase === 'lobby' && list.length > 0 && !busy) startRef.current()
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [solo, phase, list.length, busy])
  // 더 나올 보스가 없으면(시간이 다 됐다) 조금 뒤에 저절로 끝낸다 — startBoss는 나올 보스가 없으면 끝낸다
  useEffect(() => {
    if (!headless || phase !== 'clear' || more) return undefined
    const t = setTimeout(() => startRef.current(), SOLO_END_MS)
    return () => clearTimeout(t)
  }, [headless, phase, more])
  useEffect(() => {
    if (!control) return undefined
    control.current = { next: () => startRef.current(), phase: () => raidRef.current?.phase || null, vs: toggleVs }
    return () => {
      control.current = null
    }
  }, [control, code])
  useEffect(() => {
    onRoster?.(list)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [list])
  useEffect(() => {
    onError?.(err)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [err])
  // 다음에 나올 보스 그림을 미리 블록으로 만들어 둔다
  useEffect(() => {
    if (!three) return
    const b = phase === 'lobby' || phase === 'fight' ? nextRushBoss({ bosses, log: phase === 'fight' ? [...(raid.bossLog || []), { art: boss.art, defeated: true, usedSecs: 0 }] : [], total, players: 1, pool: questions }) : null
    if (b) three.preload(b)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [three, phase, boss?.index])

  // 학생 기기 소리 켜고 끄기 — 25대가 한꺼번에 울려 시끄러우면 TV 소리만 남긴다(방 문서에 한 번 적는다)
  const toggleQuiet = () => updateRaid(code, { quiet: !raidRef.current?.quiet }).catch(() => {})

  // 방 닫기 — 학생 기기도 방에서 나와 번호 넣는 화면으로 돌아간다(예전 방에 남지 않게)
  function close() {
    if (!window.confirm(phase === 'end' ? '방을 닫을까요? 아이들 기기도 결과 화면에서 나와 번호 넣는 화면으로 돌아가요.' : '보스전을 닫을까요? 아이들 화면도 끝나요.')) return
    closeRaid(code, phase === 'end').catch(() => {})
    saveRoom(LAST_KEY, null)
    saveRoom(HOST_KEY, null)
    onClose()
  }

  // 이번 보스에게 준 피해 순위(위 3명에게 메달)
  const medals = useMemo(() => {
    if (!boss) return {}
    const out = {}
    for (const p of rankRush(list, boss.index)) if (p.score > 0 && p.rank <= 3) out[p.id] = p.rank
    return out
  }, [list, boss])

  // 보스 전리품 — 쓰러뜨렸으면 그 보스를 때린 친구 모두 보물 상자(학생 기기가 저마다 같은 셈으로 받는다. TV는 누가 받았는지 보여 주기만 한다)
  const loot = useMemo(
    () => (phase === 'clear' && st?.defeated && boss ? lootSummary(list, { room: raid?.createdAt || '', bossIndex: boss.index, top: st.top || [], final: !!(boss.final || boss.bonus) }) : null),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [phase, st?.defeated, boss?.index, list.length],
  )

  if (headless) return null // 혼자 연습·친구 방 — 진행 규칙만 돈다(화면은 학생 화면이 그린다)
  if (!raid)
    return (
      <div className="raid-bg grid min-h-[100dvh] place-items-center text-white">
        <div className="text-center">
          <div className="text-6xl"><Ico name="sword" /></div>
          <p className="mt-3 font-bold text-white/70">{err || '불러오는 중…'}</p>
          {err && <button onClick={onBack} className="mt-4 rounded-full bg-white/10 px-4 py-2 font-bold">돌아가기</button>}
        </div>
      </div>
    )

  const clear = phase === 'clear'
  const bossState = clear && st ? (st.defeated ? 'down' : 'away') : fighting && Date.now() - hitAt < 650 ? 'hit' : frac <= 0.3 ? 'rage' : 'idle'
  const combing = fighting ? comboView(combo.current, now, comboNeed(activeNow(list, now).length)) : null // 합동 공격이 모이는 중
  const cols = list.length > 30 ? 'grid-cols-7' : list.length > 20 ? 'grid-cols-6' : 'grid-cols-5'
  const waiting = fighting && left <= 0
  const halfCols = list.length > 30 ? 'grid-cols-4' : 'grid-cols-3' // 두 공격대 대결 — 팀마다 반씩
  // 모둠 대항전(3~6모둠) — 모둠마다 한 칸. 한 모둠이 6명을 넘으면 칸 안에서 두 줄로 세운다(세로로 너무 길어지지 않게)
  const groups = vs && teams && size > 2 ? teamsOf(size).map((tm) => ({ tm, mem: list.filter((p) => teams[p.id] === tm.id) })) : null
  const groupMost = groups ? Math.max(...groups.map((g) => g.mem.length)) : 0
  const groupTwo = groupMost > 6
  const groupRanks = groups && vsNow ? vsRanks(vsNow.s) : null
  const smallTile = list.length > 30 || (!!groups && (groupMost > 5 || size > 5))
  // 공격대의 한 칸
  const tile = (p) => {
    const d = p.bd?.[String(boss.index)] || 0
    return (
      <HeroTile
        key={p.id}
        p={p}
        small={smallTile}
        dim={d === 0}
        role
        call={view?.phase === 'cast' && roleOf(heroOf(p)).id === view.move.role}
        loot={loot ? loot.by[p.id] ?? null : null}
        down={fighting && (seen.current.down.get(p.id) || 0) > now}
        ready={fighting && (p.e || 0) >= ENERGY_MAX}
        value={d > 0 ? <>{medals[p.id] ? <Medal rank={medals[p.id]} /> : <Ico name="sword" scale={1} />} {d}</> : null}
        innerRef={(el) => {
          if (el) tiles.current[p.id] = el
          else delete tiles.current[p.id]
        }}
      />
    )
  }
  const downed = (raid.bossLog || []).filter((b) => b.defeated).length

  return (
    <div className="raid-bg flex min-h-[100dvh] flex-col text-white">
      <header className="flex flex-wrap items-center gap-3 px-4 py-3 sm:px-8">
        <div className="rk-title text-2xl sm:text-3xl"><Ico name="sword" /> 반 전체 보스전</div>
        <div className="rk-chip px-3 py-1 text-sm font-bold sm:text-base">
          입장 번호 <span className="rk-display ml-1 text-2xl tracking-[0.2em] text-amber-300 sm:text-3xl">{code}</span>
        </div>
        {boss && phase !== 'end' && <div className="rk-chip px-3 py-1.5 text-sm font-bold sm:text-lg" data-testid="raid-downed"><Ico name="crown" /> 잡은 보스 <b className="text-amber-300">{downed}</b></div>}
        {boss && phase !== 'end' && <div className="rk-chip px-3 py-1.5 text-sm font-bold sm:text-lg" title="공격대 생명 — 보스의 큰 기술을 못 막으면 줄어들어요">생명 <Life n={life} className="text-lg sm:text-2xl" />{healing && life < LIFE_MAX && <span className="ml-1.5 text-xs text-emerald-200 sm:text-sm" data-testid="raid-healing">치유 {healing.got}/{healing.need}</span>}</div>}
        <div className="rk-chip ml-auto px-3 py-1.5 text-base font-black text-emerald-200 sm:text-xl">참가 {list.length}명</div>
        <Toggle3D />
        <SoundMini />
        {phase !== 'lobby' && phase !== 'end' && (
          <button type="button" onClick={toggleQuiet} className={`h-9 rounded-full px-2.5 text-xs font-extrabold transition ${raid.quiet ? 'bg-black/20 text-white/60' : 'bg-white/90 text-[#1b1440] shadow'}`} aria-pressed={!raid.quiet} title="학생 기기에서 나는 효과음을 한꺼번에 켜고 꺼요" data-testid="raid-quiet-btn">
            {raid.quiet ? '🔇 학생 소리 꺼짐' : '📱 학생 소리 켜짐'}
          </button>
        )}
        <button onClick={close} className="rk-ghost px-3 py-1.5 text-xs font-bold text-white/60">닫기</button>
      </header>
      {err && <p className="mx-4 rounded-xl bg-rose-500/25 px-3 py-2 text-sm font-bold text-rose-100 sm:mx-8">{err}</p>}

      <main className="flex min-h-0 flex-1 flex-col px-4 pb-4 sm:px-8">
        {phase === 'lobby' && (
          <RaidLobby
            tutorial={() => setTutorial(true)}
            vs={vsOn}
            onVs={toggleVs}
            vsSize={sizeWant}
            onVsSize={pickVsN}
            code={code}
            list={list}
            bosses={bosses}
            note={`전투 시간 ${Math.round(total / 60)}분 · 시간이 끝날 때까지 보스가 계속 나와요`}
            endless
            roles
            quiet={!!raid.quiet}
            onQuiet={toggleQuiet}
            busy={busy}
            onStart={startBoss}
            onKick={(p) => window.confirm(`${p.name} 학생을 내보낼까요?`) && kickPlayer(code, p.id).catch(() => {})}
          />
        )}

        {tutorial && phase === 'lobby' && <RaidTutorial tv onClose={() => setTutorial(false)} />}

        {phase === 'intro' && boss && <BossIntro boss={boss} hp={boss.maxHp} three={three} />}

        {(fighting || clear || phase === 'intro') && boss && (
          <div ref={stageEl} className="mx-auto grid w-full max-w-7xl flex-1 gap-4 lg:grid-cols-[minmax(0,6fr)_minmax(0,5fr)]">
            {/* 보스 */}
            <section className="relative flex flex-col items-center rk-panel p-4 text-center">
              <div className="flex w-full items-start gap-3">
                <div className="min-w-0 flex-1 text-left">
                  <div className="text-sm font-extrabold text-amber-200 sm:text-lg">{boss.bonus ? '숨은 보스' : boss.final ? '최종 보스' : bossNo(boss)}</div>
                  <div className="rk-bossname truncate text-4xl sm:text-6xl">{boss.name}</div>
                  {rage && <div className="rk-rage-tag mt-1 text-sm sm:text-lg" data-testid="raid-rage">광폭화! 기술이 더 자주 나와요</div>}
                </div>
                {fighting && (
                  <div className={`rk-timer shrink-0 px-4 py-1 text-4xl sm:text-6xl ${left <= 10 ? 'rk-timer-low' : ''}`} data-testid="raid-timer">
                    {waiting ? '⏱' : mmss(Math.ceil(left))}
                  </div>
                )}
              </div>
              <div className={`relative my-2 grid w-full flex-1 place-items-center ${loot ? 'min-h-[9.5rem]' : 'min-h-[12rem]'}`}>
                {/* 등장 장면이 화면을 덮는 동안에는 3D를 그쪽에서 그린다 */}
                {three && phase !== 'intro' && <Boss3D api={three} boss={boss} state={bossState === 'hit' ? 'idle' : bossState} frac={frac} say={say} mood={mood} moodColor={view?.move.color || null} />}
                {!three && <RoomArt />}
                {!three && <div className={`raid-aura ${frac <= 0.3 ? 'raid-aura-rage' : ''}`} />}
                {!view && <Bubble text={clear && st ? bossLine(st, boss.index) : say} />}
                {/* 보스의 큰 기술 — 게이지로 점수가 날아온다 */}
                {view && (
                  <div ref={moveEl} className="absolute inset-x-2 top-2 z-10 mx-auto max-w-xl">
                    <MoveBanner view={view} big />
                  </div>
                )}
                {/* 합동 공격 — 스킬이 모이는 중이면 몇 명 남았는지, 터지면 크게 */}
                {fighting && (comboHit || combing) && (
                  <div className="pointer-events-none absolute inset-x-0 bottom-1 z-10 flex justify-center">
                    {comboHit ? (
                      <div key={comboHit.key} className="rk-combo rk-combo-hit raid-stamp text-xl sm:text-3xl" data-testid="raid-combo-hit">⚡ 합동 공격! {comboHit.count}명이 함께 <b>−{comboHit.bonus}</b></div>
                    ) : (
                      <div className="rk-combo text-base sm:text-xl" data-testid="raid-combo" data-got={combing.got} data-need={combing.need}>
                        ⚡ 합동 공격 <b>{combing.got}/{combing.need}</b> · {combing.need - combing.got}명만 더 스킬!
                        <span className="rk-combo-bar"><i style={{ width: `${Math.round((combing.left / COMBO_WINDOW) * 100)}%` }} /></span>
                      </div>
                    )}
                  </div>
                )}
                {/* 상점이 열린 동안에는 산 무기 알림을 쓰러진 보스 자리 위에 띄운다 — 오른쪽은 학생이 많으면 자리가 모자란다 */}
                {clear && <div className="absolute inset-x-0 bottom-0 z-10 space-y-1 text-left"><Feed feed={feed} /></div>}
                {/* 공격이 날아와 닿는 자리. 3D일 때는 크기만 있는 빈 칸 */}
                <div ref={bossEl} className="relative">
                  {three ? <div className="h-[clamp(8rem,22vw,16rem)] w-[clamp(8rem,22vw,16rem)]" /> : <Boss key={clear ? 'end' : mood || hitKey} boss={boss} state={mood && !clear ? mood : bossState} color={view?.move.color || null} className="text-[clamp(9rem,25vw,20rem)]" />}
                </div>
              </div>
              {clear && st?.defeated && <div className="raid-stamp rk-title relative z-[2] mb-2 text-4xl sm:text-6xl">물리쳤다!</div>}
              {loot && loot.n > 0 && (
                <div className="raid-stamp relative z-[2] mb-2 rounded-2xl bg-amber-300 px-4 py-0.5 text-base font-black text-amber-950 sm:text-lg" style={{ animationDelay: '0.9s' }} data-testid="raid-loot-tv">
                  <Ico name="chest-open" /> 전리품! {loot.n}명이 보물 상자를 받았어요{loot.gold > 0 ? ` · 황금 상자 ${loot.gold}명` : ''}
                </div>
              )}
              {clear && st?.escaped && <div className="raid-stamp rk-display relative z-[2] mb-2 text-3xl text-white/75 sm:text-5xl">도망갔어요…</div>}
              <HpBar hp={hp} maxHp={boss.maxHp} className="h-10 w-full text-xl sm:h-14 sm:text-2xl" />
              <p className="mt-2 text-base font-bold text-white/70 sm:text-xl">
                {waiting ? '⏱ 시간 끝! 마지막 공격을 세는 중…' : fighting ? `우리 반이 맞힌 문제 ${list.reduce((n, p) => n + (p.s || 0), 0)}개 · 준 피해 ${Math.max(0, bossHurt(boss, dealt) - pending)}` : clear && st ? `준 피해 ${st.dealt} · 걸린 시간 ${mmss(st.usedSecs || 0)}` : '곧 시작해요'}
              </p>
            </section>

            {/* 우리 반 공격대 */}
            <section className="flex min-h-0 flex-col">
              <div className="flex items-center gap-2">
                <span className="rk-display text-xl text-amber-200 sm:text-3xl"><Ico name="sword" /> 우리 반 공격대</span>
                <span className="text-sm font-bold text-white/50 sm:text-base">{view?.phase === 'cast' ? <b style={{ color: view.move.color }}>{ROLES[view.move.role].name} 역할이 빛나요 — 다 같이 도와요!</b> : view?.phase === 'grog' ? <b className="text-amber-200">지금이다! 스킬을 쏟아부어요!</b> : '맞힐 때마다 공격! · 에너지를 모아 스킬!'}</span>
              </div>
              {vs && vsNow && !groups && <VsBar big s={vsNow.s} n={vsNow.n} className="mt-1.5" />}
              {groups ? (
                <div className="mt-1.5 grid gap-1.5" style={{ gridTemplateColumns: `repeat(${size}, minmax(0, 1fr))`, ...(view?.phase === 'cast' ? { '--mc': view.move.color } : {}) }} data-testid="raid-groups" data-size={size} data-lead={vsNow.lead}>
                  {groups.map(({ tm, mem }) => (
                    <div key={tm.id} className="min-w-0 rounded-2xl border-2 p-1" style={{ borderColor: `${tm.color}aa`, background: `${tm.deep}40` }} data-testid="raid-team-box" data-team={tm.id}>
                      <GroupHead tm={tm} s={vsNow.s[tm.id]} n={vsNow.n[tm.id]} rank={groupRanks[tm.id]} lead={vsNow.lead === tm.id} small={size > 4} />
                      <div className={`grid gap-1 ${groupTwo ? 'grid-cols-2' : 'grid-cols-1'}`}>{mem.map(tile)}</div>
                    </div>
                  ))}
                </div>
              ) : vs && teams ? (
                <div className="mt-1.5 grid grid-cols-2 gap-2" style={view?.phase === 'cast' ? { '--mc': view.move.color } : undefined}>
                  {TEAMS.map((tm) => (
                    <div key={tm.id} className="rounded-2xl border-2 p-1.5" style={{ borderColor: `${tm.color}aa`, background: `${tm.deep}40` }} data-testid="raid-team-box" data-team={tm.id}>
                      <div className={`grid gap-1.5 ${halfCols}`}>{list.filter((p) => teams[p.id] === tm.id).map(tile)}</div>
                    </div>
                  ))}
                </div>
              ) : (
                <div className={`mt-2 grid gap-1.5 ${cols}`} style={view?.phase === 'cast' ? { '--mc': view.move.color } : undefined}>
                  {list.map(tile)}
                </div>
              )}
              <div className={`mt-2 space-y-1 ${clear ? '' : 'min-h-[2.2rem]'}`} aria-live="polite">
                {!clear && <Feed feed={feed} />}
              </div>

              {clear && st && list.length > 18 && (st.top || []).length > 0 && (
                <p className="mt-1 flex items-center justify-center gap-4 truncate rounded-2xl bg-white/10 px-3 py-1.5 text-base font-black sm:text-xl" data-testid="raid-top">
                  <span className="text-amber-200"><Ico name="crown" /> 이번 보스 공격왕</span>
                  {st.top.slice(0, 3).map((p) => <span key={p.id}><Medal rank={p.rank} /> {p.name} <span className="text-amber-200">{p.score}</span></span>)}
                </p>
              )}
              {clear && st && list.length <= 18 && (
                <div className="mt-2 rk-panel-flat p-3">
                  <div className="text-center text-lg font-black text-amber-200 sm:text-2xl"><Ico name="crown" /> 이번 보스 공격왕</div>
                  <ol className="mt-2 grid gap-1.5 sm:grid-cols-2">
                    {(st.top || []).map((p) => (
                      <li key={p.id} className={`flex items-center gap-2 rounded-xl px-3 py-1.5 text-base font-black sm:text-xl ${p.rank <= 3 ? 'bg-amber-300 text-amber-950' : 'bg-white/90 text-[#1b1440]'}`}>
                        <span className="w-11 shrink-0 text-center"><Medal rank={p.rank} /></span>
                        <span><HeroArt p={p} scale={1.5} /></span>
                        <span className="min-w-0 flex-1 truncate">{p.name}</span>
                        <span className="shrink-0"><Ico name="sword" /> {p.score}</span>
                      </li>
                    ))}
                  </ol>
                  {!(st.top || []).length && <p className="mt-2 text-center text-base font-bold text-white/60">아직 공격한 친구가 없어요</p>}
                </div>
              )}

              <div className="sticky bottom-0 z-10 mt-auto flex flex-wrap items-center justify-center gap-2 rounded-2xl bg-[#15102e]/85 px-2 py-2 pt-3 backdrop-blur">
                {fighting && <span className="px-4 py-2 text-base font-bold text-white/60 sm:text-lg">문제는 각자 기기에 나와요. 자기 속도로 풀어요.</span>}
                {clear && more && (
                  <>
                    <p className="w-full text-center text-base font-black text-amber-200 sm:text-xl" data-testid="raid-shop-open"><Ico name="chest" /> 상점이 열렸어요! 각자 기기에서 모은 포인트로 무기를 사요</p>
                    <button onClick={startBoss} disabled={busy} className="rk-btn px-8 py-3 text-xl">
                      다음 보스 ▶{nextIn != null ? ` ${Math.max(0, nextIn)}` : ''}
                    </button>
                    {nextIn != null && <button onClick={() => setNextIn(null)} className="rk-ghost px-4 py-3 text-sm font-bold text-white/70">⏸ 잠깐 멈추기</button>}
                    <button onClick={finish} disabled={busy} className="rk-ghost px-4 py-3 text-sm font-bold text-white/70">여기서 끝내기</button>
                  </>
                )}
                {clear && !more && (
                  <button onClick={finish} disabled={busy} className="rk-btn px-8 py-3 text-xl"><Ico name="crown" /> 결과 보기</button>
                )}
              </div>
            </section>
          </div>
        )}

        {phase === 'end' && (
          <RaidEnd
            raid={raid}
            rankTitle="공격 순위"
            scoreLabel="준 피해"
            missed={mostMissed(list).filter((m) => questions[m.i]).map((m) => ({ q: questions[m.i], who: m.who }))}
            onNew={() => {
              closeRaid(code, true).catch(() => {})
              saveRoom(LAST_KEY, null)
              saveRoom(HOST_KEY, null)
              onClose()
            }}
          />
        )}
      </main>
    </div>
  )
}

// 스킬·새 무기 알림
function Feed({ feed }) {
  return feed.map(({ id, p, h, damage, arm, healed, woke }) => (
    <p key={id} className="raid-pop flex items-center gap-2 truncate rounded-full px-4 py-1 text-base font-black text-white sm:text-xl" style={{ background: `linear-gradient(90deg, ${h.color}cc, ${h.color}22)` }} data-testid="raid-skill-feed">
      <HeroArt p={p} scale={1.5} /> <span className="truncate">{p.name}</span>{' '}
      {arm ? <b className="text-amber-200"><WeaponArt w={arm} scale={1.4} /> {withEul(arm.name)} 샀어요!</b> : <b className="text-amber-200">{h.special}!</b>} {damage > 0 && <span>−{damage}</span>} {healed && <b className="text-emerald-200" data-testid="raid-healed" data-up={healed.up ? 1 : 0}><Ico name="heart" /> {healed.up ? '생명 +1' : `치유 ${healed.got}/${healed.need}`}</b>} {woke && <b className="text-emerald-200" data-testid="raid-woke" data-n={woke.n}>· {woke.names.slice(0, 2).join(', ')}{woke.n > 2 ? ` 외 ${woke.n - 2}명` : ''} 깨웠어요!</b>}
    </p>
  ))
}
