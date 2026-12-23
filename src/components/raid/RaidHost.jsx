import { useEffect, useMemo, useRef, useState } from 'react'
import { BUNDLED_SETS, isMixId, mixParts } from '../../data/bundledSets.js'
import { useQuestionStore } from '../../stores/questionStore.js'
import { loadQuestions } from '../../db/dexie.js'
import MathText from '../ui/MathText.jsx'
import ShapeDiagram from '../ui/ShapeDiagram.jsx'
import { detectInputMode } from '../ui/FractionInput.jsx'
import { sfx } from '../../utils/sounds.js'
import { useHideSoundToggle, SoundMini } from '../ui/MuteToggle.jsx'
import {
  RAID_LEVELS, pickRaidQuestions, planBosses, bossHp, judgeRaid, raidDamage, applyRound, rankRaid, boardAccuracy, raidGrade, publicQuestion, answerText,
} from '../../utils/bossRaid.js'
import { createRaid, loadRaidKey, updateRaid, subscribeRaid, subscribePlayers, kickPlayer, readSaved, saveRoom, HOST_KEY } from '../../raid/raidStore.js'
import { useRemaining, HpBar, Boss, BossDots, medal, stars } from './raidUi.jsx'

// 반 전체 보스전 — 진행 화면(교실 TV). 선생님이 여기서 문제를 넘기고, 학생들은 각자 기기로 답한다.
// 대기실(번호 안내) → 문제(시간 재기) → 마감 → 정답 공개(보스 체력 깎기) → … → 결과
// 마감 뒤에도 이만큼은 답을 더 받는다 — 학교 와이파이에서 마지막 순간에 누른 답이 빠지지 않게
const LATE_GRACE = 2500
const SETS = BUNDLED_SETS.filter((s) => s.id !== 'bundled:sample-mixed')
const CIRCLED = ['①', '②', '③', '④', '⑤', '⑥']
const CHOICE_BG = ['#e5484d', '#3e63dd', '#2f9e5f', '#e8a317', '#8e4ec6', '#0d9488']
const sleep = (ms) => new Promise((r) => setTimeout(r, ms))

export default function RaidHost({ onBack }) {
  const [room, setRoom] = useState(null) // { code, questions, bosses }
  if (!room) return <Setup onBack={onBack} onReady={setRoom} />
  return <Live {...room} onClose={() => setRoom(null)} onBack={onBack} />
}

function Setup({ onBack, onReady }) {
  const uploaded = useQuestionStore((s) => s.sets)
  const refresh = useQuestionStore((s) => s.refresh)
  useEffect(() => {
    refresh()
  }, [refresh])
  const [unitIds, setUnitIds] = useState(() => {
    const last = useQuestionStore.getState().selectedSetId
    const ids = isMixId(last) ? mixParts(last).map((s) => s.id) : [last]
    const ok = ids.filter((id) => SETS.some((s) => s.id === id))
    return ok.length ? ok : [SETS[0].id]
  })
  const [customIds, setCustomIds] = useState([])
  const [count, setCount] = useState(15)
  const [secs, setSecs] = useState(30)
  const [level, setLevel] = useState('normal')
  const [busy, setBusy] = useState(false)
  const [err, setErr] = useState('')
  const saved = readSaved(HOST_KEY)
  const picked = unitIds.length + customIds.length
  const minutes = Math.max(1, Math.round((count * (secs + 25)) / 60))

  const toggle = (id) => setUnitIds((cur) => (cur.includes(id) ? cur.filter((x) => x !== id) : SETS.filter((s) => [...cur, id].includes(s.id)).map((s) => s.id)))
  const toggleCustom = (id) => setCustomIds((cur) => (cur.includes(id) ? cur.filter((x) => x !== id) : [...cur, id]))

  async function open() {
    setBusy(true)
    setErr('')
    try {
      const sets = SETS.filter((s) => unitIds.includes(s.id)).map((s) => ({ name: s.name, questions: s.questions }))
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
      const questions = pickRaidQuestions({ sets, count, seed: (Date.now() % 1000000) + 1 })
      if (questions.length < 3) throw new Error('문제가 너무 적어요. 단원을 더 골라 주세요.')
      const bosses = planBosses(questions)
      const code = await createRaid({ questions, bosses, secs, level, target: RAID_LEVELS[level].target })
      saveRoom(HOST_KEY, code)
      onReady({ code, questions, bosses })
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
      onReady({ code: saved.code, questions: k.questions, bosses: k.bosses })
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
        <h1 className="mt-3 text-3xl font-black">🐲 반 전체 보스전</h1>
        <p className="mt-1 text-sm font-semibold text-white/70">
          이 화면을 교실 TV에 띄워요. 반 전체가 각자 기기로 같은 문제를 풀고, 맞힌 친구 수만큼 보스 체력이 깎여요. 탈락은 없어요.
        </p>

        {saved && (
          <button onClick={resume} disabled={busy} className="mt-4 w-full rounded-2xl bg-emerald-500 py-3 text-lg font-black shadow-lg disabled:opacity-60">
            ↩︎ 하던 보스전 이어서 진행 (번호 {saved.code})
          </button>
        )}

        <div className="mt-4 rounded-3xl bg-white/10 p-5">
          <div className="text-sm font-extrabold text-amber-200">단원 <span className="font-bold text-white/60">(여러 개 고르면 단원마다 다른 보스가 나와요)</span></div>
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

          <Label>문제 수</Label>
          <div className="mt-2 flex flex-wrap gap-1.5">
            {[9, 15, 21, 30].map((n) => (
              <button key={n} className={chip(count === n)} onClick={() => setCount(n)}>{n}문제</button>
            ))}
          </div>

          <Label>문제마다 푸는 시간</Label>
          <div className="mt-2 flex flex-wrap gap-1.5">
            {[20, 30, 45, 60].map((n) => (
              <button key={n} className={chip(secs === n)} onClick={() => setSecs(n)}>{n}초</button>
            ))}
          </div>

          <Label>보스 세기</Label>
          <div className="mt-2 grid gap-1.5 sm:grid-cols-3">
            {Object.values(RAID_LEVELS).map((l) => (
              <button key={l.id} className={`${chip(level === l.id)} rounded-2xl text-left`} onClick={() => setLevel(l.id)}>
                {l.label}
                <span className="block text-xs font-bold opacity-75">{l.desc}</span>
              </button>
            ))}
          </div>
          <p className="mt-4 text-xs font-semibold text-white/50">
            문제는 단원마다 고르게, 쉬운 것부터 나와요. 시간 안에는 답을 바꿀 수 있어요. 예상 시간 약 {minutes}분.
          </p>
        </div>

        {err && <p className="mt-3 rounded-xl bg-rose-500/25 px-3 py-2 text-sm font-bold text-rose-100">{err}</p>}
        <button onClick={open} disabled={busy || picked === 0} className="mt-5 w-full rounded-2xl bg-amber-400 py-4 text-xl font-black text-amber-950 shadow-lg active:scale-[0.99] disabled:opacity-50">
          {busy ? '여는 중…' : '🐲 보스전 열기'}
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
    if (phase === 'question' && sec > 0 && sec <= 5) sfx.tickUrgent()
  }, [sec, phase])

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
        data.boss = { index: bossIdx, count: bosses.length, name: b.name, emoji: b.emoji, unit: b.unit || '', from: b.from, to: b.to, hp: maxHp, maxHp }
      }
      await updateRaid(code, data)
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
      if ((defeated || escaped) && log.length <= boss.index) log.push({ name: boss.name, emoji: boss.emoji, defeated })
      judged.current = qi
      await updateRaid(code, {
        phase: 'reveal',
        answer: { idx: q.type === 'short_answer' ? null : q.answer, text: answerText(q), explanation: q.explanation || '' },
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
      if (defeated) sfx.victory()
      else if (escaped) sfx.bankrupt()
      else if (crit) sfx.double()
      else if (damage > 0) sfx.correct()
      else sfx.wrong()
    })

  const finish = () =>
    run(async () => {
      const players = listRef.current
      const ranking = rankRaid(players, raid.board || {}).slice(0, 100).map((p) => ({ id: p.id, name: p.name, avatar: p.avatar || '🐶', score: p.score, best: p.best, rank: p.rank }))
      const log = raid.bossLog || []
      const defeated = log.filter((b) => b.defeated).length
      const { right, accuracy } = boardAccuracy(raid.board || {})
      await updateRaid(code, {
        phase: 'end',
        ranking,
        result: { ...raidGrade(defeated, bosses.length), defeated, total: bosses.length, players: players.length, accuracy, right },
      })
      saveRoom(HOST_KEY, null)
      sfx.victory()
    })

  function next() {
    if (st?.defeated || st?.escaped) {
      const nb = boss.index + 1
      return nb < bosses.length ? begin(bosses[nb].from, nb) : finish()
    }
    return qi + 1 < questions.length ? begin(qi + 1) : finish()
  }

  function close() {
    if (phase !== 'end' && !window.confirm('보스전을 닫을까요? 아이들 화면도 끝나요.')) return
    if (phase !== 'end') updateRaid(code, { phase: 'end', ranking: null, result: null }).catch(() => {})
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

  const bossState = useMemo(() => {
    if (phase !== 'reveal' || !st) return 'idle'
    if (st.defeated) return 'down'
    if (st.escaped) return 'away'
    return st.damage > 0 ? 'hit' : 'idle'
  }, [phase, st])

  if (!raid)
    return (
      <div className="raid-bg grid min-h-[100dvh] place-items-center text-white">
        <div className="text-center">
          <div className="text-6xl">🐲</div>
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
        <div className="text-xl font-black sm:text-2xl">🐲 반 전체 보스전</div>
        <div className="rounded-xl bg-white/10 px-3 py-1.5 text-sm font-bold sm:text-base">
          입장 번호 <span className="ml-1 text-2xl font-black tracking-[0.2em] text-amber-300 sm:text-3xl">{code}</span>
        </div>
        {boss && <BossDots count={bosses.length} log={raid.bossLog || []} current={boss.index} />}
        {qi >= 0 && phase !== 'end' && <div className="text-sm font-bold text-white/70 sm:text-base">문제 {qi + 1} / {questions.length}</div>}
        <div className="ml-auto rounded-xl bg-emerald-500/20 px-3 py-1.5 text-base font-black text-emerald-200 sm:text-xl">참가 {list.length}명</div>
        <SoundMini />
        <button onClick={close} className="rounded-full bg-white/10 px-3 py-1.5 text-xs font-bold text-white/60 hover:bg-white/20">닫기</button>
      </header>
      {err && <p className="mx-4 rounded-xl bg-rose-500/25 px-3 py-2 text-sm font-bold text-rose-100 sm:mx-8">{err}</p>}

      <main className="flex min-h-0 flex-1 flex-col px-4 pb-4 sm:px-8">
        {phase === 'lobby' && (
          <div className="flex flex-1 flex-col items-center justify-center text-center">
            <p className="text-xl font-bold text-white/80 sm:text-3xl">각자 기기에서 <b className="text-amber-300">부르마블 → 🐲 보스전 → 번호 입력</b></p>
            <div className="mt-4 rounded-3xl bg-white px-10 py-5 text-[clamp(4rem,14vw,9rem)] font-black leading-none tracking-[0.15em] text-[#1b1440] shadow-2xl" data-testid="raid-code">{code}</div>
            <p className="mt-4 text-lg font-bold text-white/70 sm:text-2xl">지금 {list.length}명 들어왔어요 · 보스 {bosses.length}마리 · 문제 {questions.length}개</p>
            <div className="mt-3 flex max-h-[22vh] max-w-5xl flex-wrap justify-center gap-1.5 overflow-y-auto">
              {list.map((p) => (
                <button key={p.id} onClick={() => window.confirm(`${p.name} 학생을 내보낼까요?`) && kickPlayer(code, p.id).catch(() => {})} title="눌러서 내보내기" className="rounded-full bg-white/90 px-3 py-1 text-sm font-extrabold text-[#1b1440] sm:text-base">
                  {p.avatar} {p.name}
                </button>
              ))}
            </div>
            <button onClick={() => begin(bosses[0].from, 0)} disabled={busy || list.length === 0} className="mt-6 rounded-2xl bg-amber-400 px-10 py-4 text-2xl font-black text-amber-950 shadow-lg active:scale-[0.98] disabled:opacity-40">
              ⚔️ 보스전 시작
            </button>
          </div>
        )}

        {(phase === 'question' || phase === 'lock' || phase === 'reveal') && q && boss && (
          <div className="mx-auto grid w-full max-w-7xl flex-1 gap-4 lg:grid-cols-[minmax(0,5fr)_minmax(0,9fr)]">
            {/* 보스 */}
            <section className="relative flex flex-col items-center rounded-3xl bg-black/25 p-4 text-center">
              <div className="text-sm font-extrabold text-amber-200 sm:text-base">보스 {boss.index + 1} / {boss.count}</div>
              <div className="text-2xl font-black sm:text-4xl">{boss.name}</div>
              <div className="relative my-2 grid flex-1 place-items-center">
                <Boss emoji={boss.emoji} state={bossState} className="text-[clamp(6rem,16vw,12rem)]" />
                {reveal_ && st && st.damage > 0 && (
                  <div key={qi} className="raid-dmg absolute left-1/2 top-[28%] whitespace-nowrap text-[clamp(2.5rem,6vw,5rem)] font-black text-rose-300" data-testid="raid-damage">
                    −{st.damage}
                  </div>
                )}
              </div>
              {reveal_ && st?.crit && <div className="mb-1 rounded-full bg-rose-500 px-4 py-1 text-lg font-black sm:text-2xl">💥 치명타! 1.5배</div>}
              {reveal_ && st?.defeated && <div className="mb-1 rounded-full bg-emerald-500 px-4 py-1 text-lg font-black sm:text-2xl">🎉 물리쳤다!</div>}
              {reveal_ && st?.escaped && <div className="mb-1 rounded-full bg-white/20 px-4 py-1 text-lg font-black sm:text-2xl">💨 도망갔어요…</div>}
              <HpBar hp={boss.hp} maxHp={boss.maxHp} className="h-9 w-full text-lg sm:h-11 sm:text-xl" />
              <p className="mt-2 text-sm font-bold text-white/60 sm:text-base">
                {timeUp || phase === 'lock' ? '⏱ 마감! 판정 중…' : phase === 'question' ? `답한 친구 ${answered} / ${list.length}` : st ? `⭕ ${st.correct}명 · ❌ ${st.wrong}명 · 💤 ${st.silent}명 · 피해 −${st.damage}` : ''}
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
                  💡 <MathText>{raid.answer.explanation}</MathText>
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
                    <button onClick={next} disabled={busy} className="rounded-2xl bg-amber-400 px-8 py-3 text-xl font-black text-amber-950 shadow-lg disabled:opacity-50">
                      {lastOfAll ? '🏆 결과 보기' : st?.defeated || st?.escaped ? '다음 보스 ▶' : '다음 문제 ▶'}
                    </button>
                    {!lastOfAll && (
                      <button onClick={finish} disabled={busy} className="rounded-2xl bg-white/10 px-4 py-3 text-sm font-bold text-white/70 hover:bg-white/20">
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
          <div className="flex flex-1 flex-col items-center pt-2 text-center">
            {raid.result ? (
              <>
                <div className="text-[clamp(2.5rem,6vw,4.5rem)] font-black tracking-widest text-amber-300">{stars(raid.result.stars)}</div>
                <h2 className="text-[clamp(2rem,5vw,4rem)] font-black">{raid.result.title}</h2>
                <p className="mt-1 text-lg font-bold text-white/80 sm:text-2xl">{raid.result.text}</p>
                <div className="mt-3 flex flex-wrap justify-center gap-2">
                  {(raid.bossLog || []).map((b, i) => (
                    <span key={i} className={`rounded-full px-4 py-1.5 text-base font-black sm:text-xl ${b.defeated ? 'bg-emerald-500' : 'bg-white/15 text-white/60'}`}>
                      {b.emoji} {b.name} {b.defeated ? '✔' : '도망'}
                    </span>
                  ))}
                </div>
                <p className="mt-3 text-base font-bold text-white/70 sm:text-xl">
                  참가 {raid.result.players}명 · 반 전체 정답률 {raid.result.accuracy}% · 맞힌 답 {raid.result.right}개
                </p>
                <Ranking ranking={raid.ranking || []} />
              </>
            ) : (
              <p className="mt-10 text-2xl font-bold text-white/70">보스전을 닫았어요.</p>
            )}
            <button onClick={() => { saveRoom(HOST_KEY, null); onClose() }} className="mt-4 rounded-2xl bg-white/15 px-6 py-2.5 text-base font-black hover:bg-white/25">새 보스전 만들기</button>
          </div>
        )}
      </main>
    </div>
  )
}

// 끝난 뒤 — 모두의 기여 순위(맞힌 문제 수). 반 전체가 TV 한 화면에 들어가도록 여러 줄로.
function Ranking({ ranking }) {
  if (!ranking.length) return null
  return (
    <div className="mt-3 w-full rounded-3xl bg-white/10 p-3 text-left">
      <div className="text-center text-lg font-black text-amber-200 sm:text-xl">🏅 기여 순위 <span className="text-sm font-bold text-white/60">({ranking.length}명 · 맞힌 문제 수)</span></div>
      <ol className="mt-2 grid gap-1.5" style={{ gridTemplateColumns: `repeat(auto-fill, minmax(${ranking.length > 40 ? 170 : 200}px, 1fr))` }}>
        {ranking.map((p) => (
          <li key={p.id} className={`flex items-center gap-1.5 rounded-xl px-2.5 py-1 ${p.rank <= 3 ? 'bg-amber-300 text-amber-950' : 'bg-white/90 text-[#1b1440]'}`}>
            <span className="w-11 shrink-0 whitespace-nowrap text-center text-base font-black">{medal(p.rank)}</span>
            <span className="text-base">{p.avatar}</span>
            <span className="min-w-0 flex-1 truncate text-base font-black">{p.name}</span>
            <span className="shrink-0 text-base font-black">{p.score}점</span>
          </li>
        ))}
      </ol>
    </div>
  )
}
