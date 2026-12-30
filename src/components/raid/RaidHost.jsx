import { useEffect, useMemo, useRef, useState } from 'react'
import { BUNDLED_SETS, isMixId, mixParts } from '../../data/bundledSets.js'
import { useQuestionStore } from '../../stores/questionStore.js'
import { loadQuestions } from '../../db/dexie.js'
import MathText from '../ui/MathText.jsx'
import ShapeDiagram from '../ui/ShapeDiagram.jsx'
import { detectInputMode } from '../ui/FractionInput.jsx'
import { sfx } from '../../utils/sounds.js'
import { cheer, burstAt, shake } from '../../utils/fx.js'
import { useHideSoundToggle, SoundMini } from '../ui/MuteToggle.jsx'
import {
  RAID_LEVELS, RAID_MODES, RUSH_TOTALS, RUSH_TOTAL, RUSH_POOL, rushReach, planRushBosses, pickRaidQuestions, planBosses, bossHp, judgeRaid, raidDamage, applyRound, rankRaid, boardAccuracy, raidGrade, publicQuestion, answerText,
  bossLine, bossTaunt, bossRaging,
} from '../../utils/bossRaid.js'
import { canMakeMore, makeMore } from '../../utils/moreQuestions.js'
import { createRaid, loadRaidKey, updateRaid, subscribeRaid, subscribePlayers, kickPlayer, readSaved, saveRoom, closeRaid, closeLeftRaid, HOST_KEY, LAST_KEY } from '../../raid/raidStore.js'
import { heroOf } from '../../data/raidHeroes.js'
import { flyEmoji, popText, spark, flashScreen } from '../../raid/raidFx.js'
import { HeroArt, RoomArt, shotOf, bossArtUrl, Ico } from '../../raid/raidArt.jsx'
import { raidSfx, playRaidMusic, stopRaidMusic, fightTrack, preloadRaidAudio, RAID_TRACKS } from '../../raid/raidAudio.js'
import { useRemaining, HpBar, Boss, Bubble, BossIntro, BossDots, RaidLobby, RaidEnd } from './raidUi.jsx'
import RaidHostRush from './RaidHostRush.jsx'
import Boss3D, { useBoss3d, preloadBoss3d, hitBoss3d } from './Boss3D.jsx'
import Toggle3D from './Toggle3D.jsx'

// 반 전체 보스전 — 진행 화면(교실 TV). 두 가지 방식이 있다.
// · 각자 속도로(RaidHostRush): 문제는 학생 기기에만 나오고, 맞힐 때마다 바로 보스를 공격한다.
// · 다 같이 한 문제씩(이 파일의 Live): 선생님이 TV에서 문제를 넘기고, 반 전체가 같은 문제를 푼다.
//   대기실(번호 안내) → 문제(시간 재기) → 마감 → 정답 공개(보스 체력 깎기) → … → 결과
// 마감 뒤에도 이만큼은 답을 더 받는다 — 학교 와이파이에서 마지막 순간에 누른 답이 빠지지 않게
const LATE_GRACE = 2500
const INTRO_MS = 3800 // 보스 등장 장면
const MAX_JSON = 900_000 // 문제 전체를 문서 하나에 담는다(한 문서는 1MB까지)
const SETS = BUNDLED_SETS.filter((s) => s.id !== 'bundled:sample-mixed')
const CIRCLED = ['①', '②', '③', '④', '⑤', '⑥']
const CHOICE_BG = ['#e5484d', '#3e63dd', '#2f9e5f', '#e8a317', '#8e4ec6', '#0d9488']
const sleep = (ms) => new Promise((r) => setTimeout(r, ms))

export default function RaidHost({ onBack }) {
  const [room, setRoom] = useState(null) // { code, questions, bosses, mode }
  if (!room) return <Setup onBack={onBack} onReady={setRoom} />
  const View = room.mode === 'rush' ? RaidHostRush : Live
  return <View code={room.code} questions={room.questions} bosses={room.bosses} onClose={() => setRoom(null)} onBack={onBack} />
}

function Setup({ onBack, onReady }) {
  const uploaded = useQuestionStore((s) => s.sets)
  const refresh = useQuestionStore((s) => s.refresh)
  useEffect(() => {
    refresh()
    preloadBoss3d()
  }, [refresh])
  const [unitIds, setUnitIds] = useState(() => {
    const last = useQuestionStore.getState().selectedSetId
    const ids = isMixId(last) ? mixParts(last).map((s) => s.id) : [last]
    const ok = ids.filter((id) => SETS.some((s) => s.id === id))
    return ok.length ? ok : [SETS[0].id]
  })
  const [customIds, setCustomIds] = useState([])
  const [mode, setMode] = useState('rush')
  const [totalSecs, setTotalSecs] = useState(RUSH_TOTAL) // 각자 속도: 전투 시간(그동안 보스가 계속 나온다)
  const [count, setCount] = useState(15)
  const [secs, setSecs] = useState(30)
  const [level, setLevel] = useState('normal')
  const [busy, setBusy] = useState(false)
  const [err, setErr] = useState('')
  const saved = readSaved(HOST_KEY)
  const picked = unitIds.length + customIds.length
  const rush = mode === 'rush'
  const minutes = Math.max(1, Math.round((count * (secs + 25)) / 60))
  // 고른 단원의 문제로 어림한다 — 전투 시간 동안 한 명이 풀 만한 문제 수, 실을 수 있는 문제 수
  const chosen = useMemo(() => SETS.filter((s) => unitIds.includes(s.id)).flatMap((s) => s.questions), [unitIds])
  const uploadedN = uploaded.filter((s) => customIds.includes(s.id)).reduce((n, s) => n + (s.count || 0), 0)
  const reach = Math.max(1, Math.round(rushReach(chosen, totalSecs)))
  const share = Math.ceil(RUSH_POOL / Math.max(1, picked)) // 단원 하나가 맡는 문제 수
  const pool = Math.min(RUSH_POOL, uploadedN + SETS.filter((s) => unitIds.includes(s.id)).reduce((n, s) => n + (canMakeMore(s.id) ? Math.max(share, s.questions.length) : s.questions.length), 0))
  const made = SETS.some((s) => unitIds.includes(s.id) && canMakeMore(s.id) && s.questions.length < share) // 숫자를 바꾼 문제가 들어가는지

  const toggle = (id) => setUnitIds((cur) => (cur.includes(id) ? cur.filter((x) => x !== id) : SETS.filter((s) => [...cur, id].includes(s.id)).map((s) => s.id)))
  const toggleCustom = (id) => setCustomIds((cur) => (cur.includes(id) ? cur.filter((x) => x !== id) : [...cur, id]))

  async function open() {
    setBusy(true)
    setErr('')
    try {
      const seed = (Date.now() % 1000000) + 1
      // 각자 속도 모드의 수학 단원은 숫자를 바꾼 문제를 더해 제 몫(share)을 채운다 — 빨리 푸는 친구도 새 문제를 계속 만나게
      const sets = SETS.filter((s) => unitIds.includes(s.id)).map((s) => ({
        name: s.name,
        questions: rush ? [...s.questions, ...makeMore(s.id, share - s.questions.length, seed, s.questions)] : s.questions,
      }))
      for (const id of customIds) {
        const meta = uploaded.find((s) => s.id === id)
        const qs = await loadQuestions(id)
        // 올린 문제는 번호가 없을 수 있다 — 세트 번호를 붙여 겹치지 않게
        sets.push({
          name: meta?.name || '올린 문제',
          questions: (qs || []).map((q, i) => ({
            ...q, id: `up${id}_${q.id ?? i}`, difficulty: Number(q.difficulty) || 2, category: q.category || '',
            choices: q.choices?.length ? q.choices : q.type === 'true_false' ? ['O', 'X'] : [],
          })),
        })
      }
      const questions = pickRaidQuestions({ sets, count: rush ? RUSH_POOL : count, seed })
      if (questions.length < (rush ? 9 : 3)) throw new Error('문제가 너무 적어요. 단원을 더 골라 주세요.')
      // 글자 수가 아니라 바이트로 잰다(한글 한 글자는 3바이트)
      if (new TextEncoder().encode(JSON.stringify(questions)).length > MAX_JSON) throw new Error('고른 문제의 그림이나 글이 너무 많아요. 단원을 줄여 주세요.')
      const bosses = rush ? planRushBosses(seed) : planBosses(questions, seed) // 판마다 다른 보스가 나온다
      const code = await createRaid({ questions, bosses, secs, level, target: RAID_LEVELS[level].target, mode, totalSecs: rush ? totalSecs : null })
      // 닫지 않고 두고 온 방이 있으면(탭을 그냥 닫았을 때 — 싸우던 방이든 끝난 방이든) 닫는다.
      // 그 방에 남아 있던 학생 기기가 저절로 나와 새 번호를 넣을 수 있게
      // (HOST_KEY: 하다가 두고 온 방 — 이 기능이 생기기 전에 연 방도 여기에 남아 있다)
      const left = [readSaved(LAST_KEY), saved].filter((x, i, a) => x && x.code !== code && a.findIndex((y) => y?.code === x.code) === i)
      left.forEach((x) => closeLeftRaid(x))
      saveRoom(LAST_KEY, code)
      saveRoom(HOST_KEY, code)
      onReady({ code, questions, bosses, mode })
    } catch (e) {
      setErr(e.message || '보스전을 열지 못했어요.')
    } finally {
      setBusy(false)
    }
  }
  async function resume() {
    setBusy(true)
    setErr('')
    try {
      const k = await loadRaidKey(saved.code)
      if (!k || k.raid.phase === 'end') {
        saveRoom(HOST_KEY, null)
        setErr('이어서 할 보스전이 없어요. 새로 열어 주세요.')
        return
      }
      onReady({ code: saved.code, questions: k.questions, bosses: k.bosses, mode: k.raid.mode || 'sync' })
    } catch (e) {
      setErr(e.message || '불러오지 못했어요.')
    } finally {
      setBusy(false)
    }
  }

  const chip = (on) => `rounded-full px-3.5 py-2 text-sm font-extrabold transition ${on ? 'bg-amber-400 text-amber-950 shadow' : 'bg-white/10 text-white/80 hover:bg-white/20'}`
  const Label = ({ children }) => <div className="mt-5 text-sm font-extrabold text-amber-200">{children}</div>

  return (
    <div className="raid-bg min-h-[100dvh] px-4 py-6 text-white">
      <div className="mx-auto max-w-2xl">
        <button onClick={onBack} className="text-sm font-bold text-white/60 hover:text-white">← 뒤로</button>
        <h1 className="rk-title mt-3 text-4xl"><Ico name="sword" /> 반 전체 보스전</h1>
        <p className="mt-1 text-sm font-semibold text-white/70">
          이 화면을 교실 TV에 띄워요. 반 전체가 각자 기기로 문제를 풀어 보스를 함께 쓰러뜨려요. 탈락은 없어요.
        </p>

        {saved && (
          <button onClick={resume} disabled={busy} className="rk-btn rk-btn-green mt-4 w-full py-3 text-lg">
            ↩︎ 하던 보스전 이어서 진행 (번호 {saved.code})
          </button>
        )}

        <div className="mt-4 rounded-3xl bg-white/10 p-5">
          <div className="text-sm font-extrabold text-amber-200">푸는 방식</div>
          <div className="mt-2 grid gap-1.5 sm:grid-cols-2" role="radiogroup" aria-label="푸는 방식">
            {Object.values(RAID_MODES).map((m) => (
              <button key={m.id} role="radio" aria-checked={mode === m.id} className={`${chip(mode === m.id)} rounded-2xl text-left`} onClick={() => setMode(m.id)}>
                {m.label}
                <span className="block text-xs font-bold opacity-75">{m.desc}</span>
              </button>
            ))}
          </div>

          <div className="mt-5 text-sm font-extrabold text-amber-200">단원 <span className="font-bold text-white/60">{rush ? '(여러 개 고르면 고르게 섞여 나와요)' : '(여러 개 고르면 단원마다 보스가 한 마리씩 나와요)'}</span></div>
          <div className="mt-2 flex flex-wrap gap-1.5">
            {SETS.map((s) => (
              <button key={s.id} onClick={() => toggle(s.id)} aria-pressed={unitIds.includes(s.id)} className={chip(unitIds.includes(s.id))}>
                {s.name}
              </button>
            ))}
          </div>
          {uploaded.length > 0 && (
            <>
              <Label>내가 올린 문제 세트</Label>
              <div className="mt-2 flex flex-wrap gap-1.5">
                {uploaded.map((s) => (
                  <button key={s.id} onClick={() => toggleCustom(s.id)} aria-pressed={customIds.includes(s.id)} className={chip(customIds.includes(s.id))}>
                    📁 {s.name} ({s.count}문제)
                  </button>
                ))}
              </div>
            </>
          )}

          {rush ? (
            <>
              <Label>전투 시간 <span className="font-bold text-white/60">(시간이 끝날 때까지 보스가 계속 나와요)</span></Label>
              <div className="mt-2 flex flex-wrap gap-1.5">
                {RUSH_TOTALS.map((n) => (
                  <button key={n} className={chip(totalSecs === n)} aria-pressed={totalSecs === n} onClick={() => setTotalSecs(n)}>{n / 60}분</button>
                ))}
              </div>
              {picked > 0 && (
                <p className="mt-3 rounded-2xl bg-emerald-500/20 px-3.5 py-2.5 text-sm font-bold text-emerald-100" data-testid="raid-pace">
                  한 명이 풀 문제 수는 정해져 있지 않아요. 빨리 푸는 친구는 그만큼 더 풀어요.
                  <span className="mt-0.5 block text-xs font-semibold opacity-80">
                    {totalSecs / 60}분이면 보통 속도로 한 명이 {reach}문제쯤 풀어요. 준비된 문제는 {pool}개예요{made ? '(수학은 숫자를 바꾼 문제를 더해요)' : ''}. 보스 체력은 들어와 있는 학생 수와 우리 반의 속도에 맞춰져요.
                    {pool < reach * 2 ? ' 문제가 적은 편이라, 단원을 더 고르면 덜 겹쳐요.' : ''}
                  </span>
                </p>
              )}
            </>
          ) : (
            <>
              <Label>문제 수</Label>
              <div className="mt-2 flex flex-wrap gap-1.5">
                {[9, 15, 21, 30, 45, 60].map((n) => (
                  <button key={n} className={chip(count === n)} onClick={() => setCount(n)}>{n}문제</button>
                ))}
              </div>

              <Label>문제마다 푸는 시간</Label>
              <div className="mt-2 flex flex-wrap gap-1.5">
                {[20, 30, 45, 60].map((n) => (
                  <button key={n} className={chip(secs === n)} onClick={() => setSecs(n)}>{n}초</button>
                ))}
              </div>
            </>
          )}

          {!rush && (
            <>
              <Label>보스 세기</Label>
              <div className="mt-2 grid gap-1.5 sm:grid-cols-3">
                {Object.values(RAID_LEVELS).map((l) => (
                  <button key={l.id} className={`${chip(level === l.id)} rounded-2xl text-left`} onClick={() => setLevel(l.id)}>
                    {l.label}
                    <span className="block text-xs font-bold opacity-75">{l.desc}</span>
                  </button>
                ))}
              </div>
            </>
          )}
          <p className="mt-4 text-xs font-semibold text-white/50">
            {rush
              ? `학생마다 다른 차례로 나와요. 맞히면 바로 공격하고 다음 문제로 넘어가요. 틀리면 풀이를 보고 넘어가요. 보스 등장과 결과 장면까지 더해 약 ${Math.round(totalSecs / 60 + 2)}~${Math.round(totalSecs / 60 + 4)}분 걸려요.`
              : `문제는 단원마다 고르게, 쉬운 것부터 나와요. 시간 안에는 답을 바꿀 수 있어요. 예상 시간 약 ${minutes}분.`}
          </p>
        </div>

        {err && <p className="mt-3 rounded-xl bg-rose-500/25 px-3 py-2 text-sm font-bold text-rose-100">{err}</p>}
        <button onClick={open} disabled={busy || picked === 0} className="rk-btn mt-5 w-full py-4 text-xl">
          {busy ? '여는 중…' : '보스전 열기'}
        </button>
      </div>
    </div>
  )
}

function Live({ code, questions, bosses, onClose, onBack }) {
  useHideSoundToggle() // 왼쪽 아래 큰 소리 단추가 보스 체력 막대를 가리지 않게 — 위 띠에 작은 단추를 둔다
  const [raid, setRaid] = useState(null)
  const [list, setList] = useState([])
  const [err, setErr] = useState('')
  const [busy, setBusy] = useState(false)
  const frozen = useRef(null) // 마감 뒤 잠깐 기다렸다 굳힌 답 — 그보다 늦게 온 답은 세지 않는다
  const lockedAt = useRef(0)
  const lockK = useRef(-1) // 마감한 문제 번호
  const judged = useRef(-1) // 판정한 문제 번호 (두 번 판정 막기)
  const listRef = useRef(list)
  listRef.current = list
  // 연출 — 화면에서만 일어나는 일이라 서버에는 아무것도 더 적지 않는다
  const [intro, setIntro] = useState(null) // 등장 장면에 나오는 보스
  const [fx, setFx] = useState({ qi: -1, hp: 0, done: false }) // 정답 공개 장면: 공격이 닿는 만큼 줄어드는 체력
  const [hitKey, setHitKey] = useState(0)
  const [say, setSay] = useState('')
  const bossEl = useRef(null)
  const stageEl = useRef(null)
  const chips = useRef({})
  const three = useBoss3d() // 3D를 못 쓰는 기기면 null → 미리 뽑아 둔 그림

  // 다음에 나올 보스를 미리 블록으로 만들어 둔다
  const bossAt = raid?.boss?.index ?? -1
  useEffect(() => {
    const b = three && bosses[bossAt + 1]
    if (b) three.preload(b)
  }, [three, bossAt, bosses])

  useEffect(() => subscribeRaid(code, setRaid, (e) => setErr(e.message)), [code])
  useEffect(() => subscribePlayers(code, setList, (e) => setErr(e.message)), [code])

  const phase = raid?.phase
  const qi = raid?.qi ?? -1
  const q = questions[qi]
  const secs = raid?.secs || 30
  const boss = raid?.boss
  const st = raid?.stats
  const { left, frac } = useRemaining(`${qi}:${raid?.startedAt}`, secs, phase === 'question', raid?.startedAt)
  const answered = list.filter((p) => p.ans?.k === qi && p.ans.c !== '').length

  // 시간이 다 되면(1초 여유) 마감 → 잠깐 뒤 저절로 판정.
  // 이때는 방 문서에 '마감'을 따로 적지 않는다 — 학생 화면은 제 시계로 닫히므로 쓰기 1번과 학생 수만큼의 읽기를 아낀다.
  useEffect(() => {
    if (phase !== 'question' || !raid?.startedAt) return
    const ms = raid.startedAt + (secs + 1) * 1000 - Date.now()
    const t = setTimeout(() => lock(true), Math.max(0, ms))
    return () => clearTimeout(t)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [phase, qi, raid?.startedAt])
  useEffect(() => {
    if (phase !== 'lock') return
    const t = setTimeout(() => reveal(), LATE_GRACE + 300)
    return () => clearTimeout(t)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [phase, qi])
  const sec = Math.ceil(left)
  useEffect(() => {
    if (phase === 'question' && sec > 0 && sec <= 5) raidSfx.tick(true)
  }, [sec, phase])

  // ─── 음악 — 대기실, 보스마다 전투 곡(마지막 보스는 보스 곡), 보스가 화나면 빨라진다 ───
  useEffect(() => {
    preloadRaidAudio(RAID_TRACKS)
    return () => stopRaidMusic()
  }, [])
  const rage = !!boss && phase !== 'end' && bossRaging(boss)
  useEffect(() => {
    if (!phase) return
    if (intro) stopRaidMusic() // 등장 장면은 경보음만 — 문제가 나올 때 곡이 터진다
    else if (phase === 'lobby') playRaidMusic('lobby')
    else if (phase === 'end') playRaidMusic('ending')
    else if (boss) playRaidMusic(fightTrack(boss.index, bosses.length), rage ? 1.08 : 1)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [phase, boss?.index, rage, !!intro])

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

  // 문제 내기 — bossIdx를 주면 새 보스가 나온다(체력 = 지금 들어와 있는 학생 수 × 그 보스의 문제 수 × 목표 정답률)
  const begin = (i, bossIdx = null) =>
    run(async () => {
      frozen.current = null
      lockK.current = -1
      lockedAt.current = 0
      const data = {
        phase: 'question', qi: i, qJson: JSON.stringify(publicQuestion(questions[i], detectInputMode(questions[i].answer))),
        startedAt: Date.now(), answer: null, stats: null, bossNew: bossIdx != null,
      }
      if (bossIdx != null) {
        const b = bosses[bossIdx]
        const maxHp = bossHp(Math.max(1, listRef.current.length), b.to - b.from, raid.target)
        data.boss = { index: bossIdx, count: bosses.length, name: b.name, emoji: b.emoji || '', art: b.art || null, unit: b.unit || '', from: b.from, to: b.to, hp: maxHp, maxHp }
        // 보스 등장 장면 — 장면이 끝난 뒤에 문제를 낸다(시간은 그때부터 잰다)
        setIntro(data.boss)
        raidSfx.bossAppear()
        await sleep(INTRO_MS)
        data.startedAt = Date.now()
      }
      try {
        await updateRaid(code, data)
      } finally {
        setIntro(null)
      }
      sfx.card()
    })

  // 마감 — 학생 화면은 바로 닫히지만, 막 날아오던 답을 위해 잠깐(LATE_GRACE) 더 받고 굳힌다.
  // byTimer: 시간이 다 돼서 끝남(학생 화면도 이미 닫혔다) · 아니면 선생님이 '지금 마감'을 눌러 일찍 끝냄(방 문서에 알린다)
  function lock(byTimer = false) {
    if (lockK.current === qi) return
    lockK.current = qi
    lockedAt.current = Date.now()
    frozen.current = null
    setTimeout(() => {
      if (lockK.current === qi && !frozen.current) frozen.current = listRef.current
    }, LATE_GRACE)
    if (byTimer) setTimeout(() => revealRef.current(), LATE_GRACE + 300)
    else if (phase === 'question') updateRaid(code, { phase: 'lock' }).catch(() => {})
  }
  async function settled() {
    if (lockK.current !== qi) lock()
    const wait = lockedAt.current + LATE_GRACE - Date.now()
    if (wait > 0) await sleep(wait)
    if (!frozen.current) frozen.current = listRef.current
    return frozen.current
  }

  // 판정 — 맞힌 친구 수만큼 보스 체력을 깎고, 모두의 점수·연속 정답을 방 문서의 점수판에 한 번에 적는다.
  // 쓰기 한 번에 다 들어가므로, 진행 화면이 끊겼다 다시 판정해도 점수가 두 번 오르지 않는다.
  const reveal = () =>
    run(async () => {
      if (judged.current === qi || !q || !boss) return
      const snap = await settled()
      const r = judgeRaid(q, qi, snap)
      const { damage, crit } = raidDamage(r.correct.length, snap.length)
      const hpBefore = boss.hp
      const hpAfter = Math.max(0, hpBefore - damage)
      const defeated = hpAfter <= 0
      const escaped = !defeated && qi >= boss.to - 1
      const board = applyRound(raid.board, r, qi)
      const hot = r.correct
        .map((p) => ({ name: p.name, streak: board[p.id]?.k || 0 }))
        .filter((x) => x.streak >= 3)
        .sort((a, b) => b.streak - a.streak)
        .slice(0, 8)
      const log = [...(raid.bossLog || [])]
      if ((defeated || escaped) && log.length <= boss.index) log.push({ name: boss.name, emoji: boss.emoji || '', art: boss.art || null, defeated })
      judged.current = qi
      await updateRaid(code, {
        phase: 'reveal',
        // raw: 채점에 쓰는 정답 그대로(받아 주는 답이 여럿일 수 있다) — 학생의 오답 노트에 담는다
        answer: { idx: q.type === 'short_answer' ? null : q.answer, raw: q.answer, text: answerText(q), explanation: q.explanation || '' },
        stats: {
          correct: r.correct.length, wrong: r.wrong.length, silent: r.silent.length, players: snap.length,
          counts: r.counts, damage, crit, hpBefore, hpAfter, defeated, escaped, hot,
        },
        'boss.hp': hpAfter,
        bossLog: log,
        board,
      }).catch((e) => {
        judged.current = -1 // 못 적었으면 다시 판정할 수 있게
        throw e
      })
    })

  const finish = () =>
    run(async () => {
      const players = listRef.current
      const ranking = rankRaid(players, raid.board || {}).slice(0, 100).map((p) => ({ id: p.id, name: p.name, avatar: p.avatar || '', hero: p.hero || null, score: p.score, best: p.best, rank: p.rank }))
      const log = raid.bossLog || []
      const defeated = log.filter((b) => b.defeated).length
      const { right, accuracy } = boardAccuracy(raid.board || {})
      await updateRaid(code, {
        phase: 'end',
        ranking,
        result: { ...raidGrade(defeated, bosses.length), defeated, total: bosses.length, players: players.length, accuracy, right },
      })
      saveRoom(HOST_KEY, null)
      raidSfx.bossDown(true)
    })

  function next() {
    if (st?.defeated || st?.escaped) {
      const nb = boss.index + 1
      return nb < bosses.length ? begin(bosses[nb].from, nb) : finish()
    }
    return qi + 1 < questions.length ? begin(qi + 1) : finish()
  }

  // 방 닫기 — 학생 기기도 방에서 나와 번호 넣는 화면으로 돌아간다(예전 방에 남지 않게)
  function close() {
    if (!window.confirm(phase === 'end' ? '방을 닫을까요? 아이들 기기도 결과 화면에서 나와 번호 넣는 화면으로 돌아가요.' : '보스전을 닫을까요? 아이들 화면도 끝나요.')) return
    closeRaid(code, phase === 'end').catch(() => {})
    saveRoom(LAST_KEY, null)
    saveRoom(HOST_KEY, null)
    onClose()
  }

  // 시간이 끝나 저절로 판정할 때 쓰는, 늘 최신인 판정 함수
  const revealRef = useRef(reveal)
  revealRef.current = reveal
  const timeUp = phase === 'question' && left <= 0 // 시간이 끝나 판정을 기다리는 중
  // 판정이 걸리지 않았으면(쓰기가 실패했거나 다른 일을 하던 중이었으면) 몇 초마다 다시 해 본다 — 화면이 '판정 중'에 멈추지 않게.
  // 같은 문제를 두 번 판정해도 점수·체력은 한 번만 바뀐다.
  const judging = phase === 'lock' || timeUp
  useEffect(() => {
    if (!judging) return
    const t = setInterval(() => revealRef.current(), 6000)
    return () => clearInterval(t)
  }, [judging, qi])

  // 답한 친구가 늘 때마다 '공격 준비' 소리
  const readyN = useRef(0)
  useEffect(() => {
    if (phase === 'question' && answered > readyN.current) raidSfx.join(answered)
    readyN.current = answered
  }, [answered, phase])

  // 문제를 푸는 동안 보스가 한마디(새 보스의 첫 문제, 체력이 얼마 안 남았을 때)
  useEffect(() => {
    if (phase !== 'question' || !boss) return
    const line = bossTaunt(boss, qi)
    if (!line) return
    setSay(line)
    const t = setTimeout(() => setSay(''), 4500)
    return () => {
      clearTimeout(t)
      setSay('')
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [phase, qi])

  // ─── 정답 공개 장면 ───
  // 맞힌 친구들의 공격이 하나씩 날아가 닿을 때마다 체력이 줄고, 다 닿으면 피해 숫자와 보스의 반응이 나온다.
  const fxSeen = useRef(-1)
  useEffect(() => {
    if (phase !== 'reveal' || !st || fxSeen.current === qi) return
    fxSeen.current = qi
    const shooters = listRef.current.filter((p) => raid.board?.[p.id]?.q === qi && raid.board[p.id].ok)
    const n = shooters.length
    const per = n ? st.damage / n : 0
    let hpNow = st.hpBefore
    let finished = false
    setFx({ qi, hp: hpNow, done: false })
    const timers = []
    shooters.forEach((p, i) => {
      const delay = 300 + i * 55
      const h = heroOf(p)
      timers.push(setTimeout(() => raidSfx.shot(h.sound), delay))
      flyEmoji(chips.current[p.id], bossEl.current, h.weapon, {
        ...shotOf(h, p.wp),
        delay,
        duration: 480 + (i % 5) * 30,
        onHit: (pt) => {
          hpNow = Math.max(st.hpAfter, hpNow - per)
          setFx((f) => (f.qi === qi && !f.done ? { ...f, hp: Math.round(hpNow) } : f))
          setHitKey((k) => k + 1)
          hitBoss3d(st.crit && i === n - 1)
          spark(pt || bossEl.current, { size: 110 })
          raidSfx.hit() // 같은 소리가 몰리면 알아서 건너뛴다
        },
      })
    })
    // 마무리 — 피해 숫자, 보스의 반응
    timers.push(
      setTimeout(() => {
        finished = true
        setFx({ qi, hp: st.hpAfter, done: true })
        setSay(bossLine(st, qi))
        if (st.damage > 0) popText(bossEl.current, `−${st.damage}`, st.crit ? { size: 110, color: '#fde047', rise: 150, duration: 1700 } : { size: 80, rise: 130, duration: 1500 })
        if (st.crit) {
          flashScreen()
          shake(stageEl.current, { px: 8, duration: 380 })
        }
        if (st.defeated) {
          raidSfx.bossDown()
          burstAt(bossEl.current, { count: 90, velocity: 38 })
          timers.push(setTimeout(() => cheer(4), 600))
        } else if (st.escaped) raidSfx.escape()
        else if (st.crit) raidSfx.crit()
        else if (st.damage > 0) raidSfx.hit(true)
        else raidSfx.laugh()
      }, 300 + n * 55 + (n ? 700 : 300)),
    )
    return () => {
      timers.forEach(clearTimeout)
      if (!finished) fxSeen.current = -1 // 장면이 끝나기 전에 끊겼으면 다시 그릴 수 있게
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [phase, qi])
  useEffect(() => {
    if (phase !== 'reveal') setFx((f) => (f.qi === -1 ? f : { qi: -1, hp: 0, done: false }))
  }, [phase])

  const revealing = phase === 'reveal' && !!st
  const fxDone = revealing && fx.qi === qi && fx.done
  // 공개 장면이 도는 동안은 공격이 닿은 만큼만 줄어든 체력을 보여 준다
  const hpShown = !revealing ? boss?.hp ?? 0 : fx.qi === qi ? fx.hp : st.hpBefore
  const bossState = useMemo(() => {
    if (!boss) return 'idle'
    if (!revealing) return bossRaging(boss) ? 'rage' : 'idle'
    if (!fxDone) return hitKey > 0 && fx.qi === qi ? 'hit' : 'idle'
    if (st.defeated) return 'down'
    if (st.escaped) return 'away'
    return st.damage > 0 ? 'hit' : 'laugh'
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [revealing, fxDone, st, boss, hitKey, fx.qi, qi])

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

  const lastOfAll = st && (st.defeated || st.escaped ? boss.index + 1 >= bosses.length : qi + 1 >= questions.length)
  const reveal_ = phase === 'reveal'

  return (
    <div className="raid-bg flex min-h-[100dvh] flex-col text-white">
      {/* 위 띠: 번호 · 보스 진행 · 참가 */}
      <header className="flex flex-wrap items-center gap-3 px-4 py-3 sm:px-8">
        <div className="rk-title text-2xl sm:text-3xl"><Ico name="sword" /> 반 전체 보스전</div>
        <div className="rounded-xl bg-white/10 px-3 py-1.5 text-sm font-bold sm:text-base">
          입장 번호 <span className="ml-1 text-2xl font-black tracking-[0.2em] text-amber-300 sm:text-3xl">{code}</span>
        </div>
        {boss && <BossDots count={bosses.length} log={raid.bossLog || []} current={boss.index} />}
        {qi >= 0 && phase !== 'end' && <div className="text-sm font-bold text-white/70 sm:text-base">문제 {qi + 1} / {questions.length}</div>}
        <div className="ml-auto rounded-xl bg-emerald-500/20 px-3 py-1.5 text-base font-black text-emerald-200 sm:text-xl">참가 {list.length}명</div>
        <Toggle3D />
        <SoundMini />
        <button onClick={close} className="rk-ghost px-3 py-1.5 text-xs font-bold text-white/60">닫기</button>
      </header>
      {err && <p className="mx-4 rounded-xl bg-rose-500/25 px-3 py-2 text-sm font-bold text-rose-100 sm:mx-8">{err}</p>}

      <main className="flex min-h-0 flex-1 flex-col px-4 pb-4 sm:px-8">
        {intro && <BossIntro boss={intro} hp={intro.maxHp} three={three} />}

        {phase === 'lobby' && (
          <RaidLobby
            code={code}
            list={list}
            bosses={bosses}
            note={`보스 ${bosses.length}마리 · 문제 ${questions.length}개`}
            quiet={!!raid.quiet}
            onQuiet={() => updateRaid(code, { quiet: !raid.quiet }).catch(() => {})}
            busy={busy}
            onStart={() => begin(bosses[0].from, 0)}
            onKick={(p) => window.confirm(`${p.name} 학생을 내보낼까요?`) && kickPlayer(code, p.id).catch(() => {})}
          />
        )}

        {(phase === 'question' || phase === 'lock' || phase === 'reveal') && q && boss && (
          <div ref={stageEl} className="mx-auto grid w-full max-w-7xl flex-1 gap-4 lg:grid-cols-[minmax(0,5fr)_minmax(0,9fr)]">
            {/* 보스 */}
            <section className="relative flex flex-col items-center rk-panel p-4 text-center">
              <div className="text-sm font-extrabold text-amber-200 sm:text-base">보스 {boss.index + 1} / {boss.count}</div>
              <div className="rk-bossname text-3xl sm:text-5xl">{boss.name}</div>
              <div className="relative my-2 grid w-full flex-1 place-items-center">
                {/* 등장 장면이 화면을 덮는 동안에는 3D를 그쪽에서 그린다 */}
                {three && !intro && <Boss3D api={three} boss={boss} state={bossState === 'hit' ? 'idle' : bossState} frac={boss.maxHp ? hpShown / boss.maxHp : 1} say={say} />}
                {!three && <RoomArt />}
                {!three && <div className={`raid-aura ${bossRaging(boss) ? 'raid-aura-rage' : ''}`} />}
                <Bubble text={say} />
                <div ref={bossEl} className="relative">
                  {three ? <div className="h-[clamp(7rem,18vw,14rem)] w-[clamp(7rem,18vw,14rem)]" /> : <Boss key={`${qi}:${fxDone ? 'end' : hitKey}`} boss={boss} state={bossState} className="text-[clamp(7rem,18vw,14rem)]" />}
                </div>
              </div>
              {fxDone && st.damage > 0 && <span className="sr-only" data-testid="raid-damage">−{st.damage}</span>}
              {fxDone && st.crit && <div className="raid-stamp mb-1 rounded-full bg-rose-500 px-4 py-1 text-lg font-black sm:text-2xl">💥 치명타! 1.5배</div>}
              {fxDone && st.defeated && <div className="raid-stamp mb-1 rounded-full bg-emerald-500 px-4 py-1 text-lg font-black sm:text-2xl">물리쳤다!</div>}
              {fxDone && st.escaped && <div className="raid-stamp mb-1 rounded-full bg-white/20 px-4 py-1 text-lg font-black sm:text-2xl">도망갔어요…</div>}
              <HpBar hp={hpShown} maxHp={boss.maxHp} className="h-9 w-full text-lg sm:h-11 sm:text-xl" />
              {/* 우리 반 공격대 — 답을 내면 불이 켜지고(공격 준비), 정답을 공개하면 맞힌 친구 자리에서 공격이 날아간다 */}
              <div className="mt-2 flex max-h-[8.5rem] w-full flex-wrap justify-center gap-1 overflow-hidden" aria-hidden="true">
                {list.map((p) => {
                  const ready = p.ans?.k === qi && p.ans.c !== ''
                  const e = reveal_ ? raid.board?.[p.id] : null
                  const hit = e?.q === qi && e.ok
                  return (
                    <span
                      key={p.id}
                      title={p.name}
                      ref={(el) => {
                        if (el) chips.current[p.id] = el
                        else delete chips.current[p.id]
                      }}
                      className={`grid place-items-center rounded-lg leading-none transition ${list.length <= 12 ? 'h-11 w-11 text-3xl' : list.length <= 30 ? 'h-8 w-8 text-xl' : 'h-7 w-7 text-lg'} ${reveal_ ? (hit ? 'bg-emerald-400/40 ring-2 ring-emerald-300' : 'bg-white/5 opacity-40') : ready ? 'bg-amber-300/40 ring-2 ring-amber-300' : 'bg-white/5 opacity-40'}`}
                    >
                      <HeroArt p={p} scale={1.15} />
                    </span>
                  )
                })}
              </div>
              <p className="mt-2 text-sm font-bold text-white/60 sm:text-base">
                {timeUp || phase === 'lock' ? '⏱ 마감! 판정 중…' : phase === 'question' ? `공격 준비 ${answered} / ${list.length}` : st ? `⭕ ${st.correct}명 · ❌ ${st.wrong}명 · 💤 ${st.silent}명 · 피해 −${st.damage}` : ''}
              </p>
              {reveal_ && st?.hot?.length > 0 && (
                <p className="mt-1 text-sm font-bold text-amber-200 sm:text-base">🔥 연속 정답 {st.hot.map((h) => `${h.name}(${h.streak})`).join(' · ')}</p>
              )}
            </section>

            {/* 문제 */}
            <section className="flex min-h-0 flex-col">
              <div className="flex items-center gap-2">
                <span className="truncate rounded-full bg-white/10 px-3 py-1 text-sm font-extrabold text-amber-200 sm:text-base">{(q.unit || '').replace(/^\S+\s/, '')}{q.category ? ` · ${q.category}` : ''}</span>
                <span className="ml-auto grid h-14 w-14 shrink-0 place-items-center rounded-full bg-white/10 text-2xl font-black sm:h-20 sm:w-20 sm:text-4xl" style={{ color: phase === 'question' && left <= 5 ? '#fb7185' : '#fde68a' }}>
                  {timeUp || phase === 'lock' ? '⏱' : phase === 'question' ? Math.ceil(left) : '✔'}
                </span>
              </div>
              <div className="mt-2 h-3 overflow-hidden rounded-full bg-white/10">
                <div className="h-full rounded-full transition-[width] duration-200 ease-linear" style={{ width: `${phase === 'question' ? frac * 100 : 0}%`, background: left <= 5 ? '#f43f5e' : '#facc15' }} />
              </div>

              <div className={`mt-3 rounded-3xl bg-white p-4 text-slate-900 sm:p-6 ${q.figure ? 'grid gap-3 sm:grid-cols-[minmax(0,1fr)_minmax(0,1.2fr)]' : ''}`}>
                {q.figure && (
                  <div className="grid place-items-center">
                    <ShapeDiagram figure={q.figure} className="w-full max-w-[340px] [&>svg]:h-auto [&>svg]:w-full" />
                  </div>
                )}
                <div className="text-[clamp(1.4rem,2.8vw,2.6rem)] font-extrabold leading-snug break-keep">
                  <span className="mr-2 text-amber-600">Q{qi + 1}.</span>
                  <MathText>{q.question}</MathText>
                </div>
              </div>

              {q.type === 'short_answer' ? (
                <div className="mt-3 rounded-2xl bg-white/10 px-5 py-3 text-center text-xl font-black sm:text-3xl">
                  {reveal_ ? (
                    <>정답: <span className="text-amber-300"><MathText>{raid.answer?.text}</MathText></span></>
                  ) : (
                    <span className="text-white/70">✏️ 답을 직접 써요</span>
                  )}
                </div>
              ) : (
                <div className={`mt-3 grid gap-2.5 ${q.type === 'true_false' || q.choices.length <= 4 ? 'grid-cols-2' : 'grid-cols-3'}`}>
                  {q.choices.map((c, i) => {
                    const right = reveal_ && i === q.answer
                    return (
                      <div key={i} className={`flex min-h-[3.5rem] items-center gap-3 rounded-2xl px-4 py-2.5 shadow-lg transition ${reveal_ && !right ? 'opacity-35' : ''} ${right ? 'ring-[5px] ring-white' : ''}`} style={{ background: CHOICE_BG[i % CHOICE_BG.length] }}>
                        <span className="text-2xl font-black sm:text-4xl">{q.type === 'true_false' ? (i === 0 ? '⭕' : '❌') : CIRCLED[i]}</span>
                        {q.type !== 'true_false' && <span className="flex-1 text-[clamp(1.1rem,2.2vw,2rem)] font-black break-keep"><MathText>{c}</MathText></span>}
                        {reveal_ && st?.counts && <span className="ml-auto rounded-full bg-black/25 px-2.5 py-0.5 text-base font-black sm:text-xl">{st.counts[i] ?? 0}명</span>}
                        {right && <span className="rounded-full bg-white px-2.5 py-0.5 text-base font-black text-emerald-700 sm:text-xl">✔ 정답</span>}
                      </div>
                    )
                  })}
                </div>
              )}

              {reveal_ && raid.answer?.explanation && (
                <p className="mt-3 rounded-2xl bg-white/10 px-4 py-3 text-base font-bold leading-relaxed text-amber-100 sm:text-xl">
                  <Ico name="scroll" /> <MathText>{raid.answer.explanation}</MathText>
                </p>
              )}

              {/* 진행 단추 */}
              <div className="sticky bottom-0 z-10 mt-auto flex flex-wrap items-center justify-center gap-2 rounded-2xl bg-[#15102e]/85 px-2 py-2 pt-3 backdrop-blur">
                {phase === 'question' && !timeUp && (
                  <button onClick={() => lock()} className={`rounded-2xl px-8 py-3 text-xl font-black shadow-lg ${answered >= list.length && list.length > 0 ? 'bg-amber-400 text-amber-950' : 'bg-white/15 hover:bg-white/25'}`}>
                    ⏱ 지금 마감{answered >= list.length && list.length > 0 ? ' (모두 답했어요)' : ''}
                  </button>
                )}
                {(phase === 'lock' || timeUp) && <span className="px-4 py-3 text-lg font-black text-amber-200">판정 중…</span>}
                {reveal_ && (
                  <>
                    <button onClick={next} disabled={busy} className="rk-btn px-8 py-3 text-xl">
                      {lastOfAll ? '결과 보기' : st?.defeated || st?.escaped ? '다음 보스 ▶' : '다음 문제 ▶'}
                    </button>
                    {!lastOfAll && (
                      <button onClick={finish} disabled={busy} className="rk-ghost px-4 py-3 text-sm font-bold text-white/70">
                        여기서 끝내기
                      </button>
                    )}
                  </>
                )}
              </div>
            </section>
          </div>
        )}

        {phase === 'end' && (
          <RaidEnd
            raid={raid}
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
