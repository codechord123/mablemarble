import { useEffect, useMemo, useRef, useState } from 'react'
import MathText from '../ui/MathText.jsx'
import ShapeDiagram from '../ui/ShapeDiagram.jsx'
import FractionInput, { detectInputMode } from '../ui/FractionInput.jsx'
import { shakeEl, popEl } from '../../utils/juice.js'
import { isCorrect } from '../../utils/questionPicker.js'
import { useHideSoundToggle, SoundMini } from '../ui/MuteToggle.jsx'
import { rushOrder, rushAnswer, answerText, stunMs, readLockMs, SPECIAL_EVERY } from '../../utils/bossRaid.js'
import { subscribeRaid, saveProgress, isGone, timed } from '../../raid/raidStore.js'
import { heroOf } from '../../data/raidHeroes.js'
import { flyEmoji, popText, spark, flashScreen, buzz } from '../../raid/raidFx.js'
import { BossArt, HeroArt, shotOf } from '../../raid/raidArt.jsx'
import { raidSfx } from '../../raid/raidAudio.js'
import { HpBar, Boss, PlayerEnd, medal } from './raidUi.jsx'

// 반 전체 보스전 · 각자 속도 모드 — 학생 기기 화면.
// 문제를 자기 속도로 푼다. 맞히면 바로 보스를 공격하고 다음 문제로 넘어간다. 틀리면 정답과 풀이를 보고 넘어간다.
// 채점은 이 기기에서 바로 한다(문제와 정답을 입장할 때 한 번 받았다). 서버에는 내 기록만, 1.5초에 한 번까지만 적는다.
const CIRCLED = ['①', '②', '③', '④', '⑤', '⑥']
const CHOICE_BG = ['#e5484d', '#3e63dd', '#2f9e5f', '#e8a317', '#8e4ec6', '#0d9488']
const SAVE_GAP = 1500
const EMPTY = { s: 0, d: 0, k: 0, b: 0, t: 0, w: 0, bd: {}, qn: {} }
const mmss = (s) => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, '0')}`
const localKey = (code, pid) => `boomarble_raid_rush_${code}_${pid}`

// 이 기기에 남겨 둔 기록 — 서버에 적기 직전에 새로고침해도 푼 문제가 되돌아가지 않게
function readLocal(code, pid) {
  try {
    return JSON.parse(localStorage.getItem(localKey(code, pid)) || 'null')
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

export default function RaidPlayerRush({ code, pid, self, keyData, onLeave, onKicked }) {
  useHideSoundToggle()
  const { questions } = keyData
  const hero = heroOf(self)
  const [raid, setRaid] = useState(undefined)
  const [err, setErr] = useState('')
  const [now, setNow] = useState(Date.now())
  // 내 기록 — 서버 것과 이 기기 것 가운데 더 많이 푼 쪽
  const [stats, setStats] = useState(() => {
    const local = readLocal(code, pid)
    const server = self.stats
    const pick = (local?.stats?.t || 0) > (server?.t || 0) ? local.stats : server
    return { ...EMPTY, ...(pick || {}) }
  })
  const [cur, setCur] = useState(null) // 지금 화면의 문제 { boss, idx(문제 번호), at(보인 때) }
  const [result, setResult] = useState(null) // 방금 답한 결과 { ok, damage, special, until }
  const [pick, setPick] = useState(null)
  const [draft, setDraft] = useState({ str: '', valid: false })
  const [text, setText] = useState('')
  const [localHp, setLocalHp] = useState(null) // 내가 방금 깎은 것까지 반영한 보스 체력(서버 소식은 몇 초 늦다)
  const [hitKey, setHitKey] = useState(0)
  const [banner, setBanner] = useState('')
  const [saveState, setSaveState] = useState('') // '' | 'slow'
  const [restUntil] = useState(() => Number(readLocal(code, pid)?.stunUntil) || 0) // 틀리고 쉬는 중에 새로고침했으면 남은 만큼 마저 쉰다
  const sync = useRef({ at: Date.now(), left: 0 })
  const statsRef = useRef(stats)
  statsRef.current = stats
  const save = useRef({ timer: null, last: 0, dirty: false, busy: false })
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
          if (data) sync.current = { at: Date.now(), left: Number(data.left) || 0 }
          setRaid(data)
        },
        (e) => setErr(e.message),
      ),
    [code],
  )
  const kicked = raid === null || !!raid?.kicked?.includes(pid)
  useEffect(() => {
    if (kicked) onKicked()
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [kicked])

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

  // ─── 문제 차례 ───
  const bossIndex = boss?.index ?? -1
  const order = useMemo(() => (boss ? rushOrder(questions, boss, pid) : []), [questions, bossIndex, pid]) // eslint-disable-line react-hooks/exhaustive-deps
  const posOf = (s) => (order.length ? (s.qn?.[String(bossIndex)] || 0) % order.length : 0)
  // 새 보스가 나오면 그 보스의 내 차례부터
  useEffect(() => {
    if (!boss || !order.length) return
    setCur({ boss: bossIndex, idx: order[posOf(statsRef.current)], at: Date.now() })
    answered.current = false
    setResult(null)
    setLocalHp(null)
    resetInput()
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [bossIndex, order])
  // 싸움이 시작되는 순간부터 읽는 시간을 잰다
  useEffect(() => {
    if (fighting) setCur((c) => (c ? { ...c, at: Date.now() } : c))
  }, [fighting])
  function resetInput() {
    setPick(null)
    setDraft({ str: '', valid: false })
    setText('')
  }
  const q = cur && cur.boss === bossIndex ? questions[cur.idx] : null
  const inputMode = useMemo(() => (q?.type === 'short_answer' ? q.inputMode || detectInputMode(q.answer) : null), [q])
  const lockLeft = q && cur ? Math.max(0, cur.at + readLockMs(q) - now) : 0
  const stunLeft = result && !result.ok ? Math.max(0, result.until - now) : 0

  function next() {
    answered.current = false
    setResult(null)
    resetInput()
    setCur({ boss: bossIndex, idx: order[posOf(statsRef.current)], at: Date.now() })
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
    const r = rushAnswer(statsRef.current, bossIndex, q, ok)
    statsRef.current = r.stats
    setStats(r.stats)
    writeLocal(code, pid, { stats: r.stats, stunUntil: ok ? 0 : Date.now() + stunMs(r.stats.w) })
    setPick(value)
    queueSave()
    if (ok) {
      setResult({ ok, damage: r.damage, special: r.special, until: Date.now() + (r.special ? 1500 : 950) })
      setLocalHp((h) => Math.max(0, Math.min(h ?? boss.hp, boss.hp) - r.damage))
      if (r.special) {
        raidSfx.special()
        setBanner(`${hero.weapon} 필살기! ${hero.special}`)
        setTimeout(() => setBanner(''), 1400)
        flashScreen('rgba(255, 247, 204, 0.4)')
        buzz(120)
      } else {
        raidSfx.correct()
        buzz(35)
      }
      raidSfx.shot(hero.sound, r.special)
      flyEmoji(answerEl.current, bossEl.current, hero.weapon, {
        ...shotOf(hero),
        size: r.special ? 52 : 34,
        duration: 420,
        onHit: (pt) => {
          raidSfx.hit(r.special)
          const at = pt || bossEl.current
          spark(at, { size: r.special ? 150 : 90 })
          popText(at, `−${r.damage}`, { size: r.special ? 46 : 32, rise: 60, color: r.special ? '#fde047' : '#fda4af' })
          setHitKey((k) => k + 1)
          popEl(scoreEl.current)
        },
      })
    } else {
      setResult({ ok, damage: 0, special: false, until: Date.now() + stunMs(r.stats.w) })
      raidSfx.wrong()
      shakeEl(cardEl.current)
      buzz(80)
    }
  }
  const typed = q?.type === 'short_answer' ? (inputMode === 'text' ? { str: text.trim(), valid: !!text.trim() } : draft) : null

  if (!raid)
    return (
      <div className="raid-bg grid min-h-[100dvh] place-items-center text-white">
        <div className="text-5xl">⚔️</div>
      </div>
    )

  const mineHere = stats.bd?.[String(bossIndex)] || 0
  const hpShown = boss ? Math.max(0, Math.min(localHp ?? boss.hp, boss.hp)) : 0
  const gauge = stats.k % SPECIAL_EVERY // 필살기까지 찬 칸
  const shortChoices = q?.type === 'multiple_choice' && q.choices.length % 2 === 0 && q.choices.every((c) => String(c).length <= 9)
  const showAnswer = !!result && !result.ok
  const choiceOff = !open || !!result || lockLeft > 0
  const resting = !result && restUntil > now

  return (
    <div className="raid-bg flex min-h-[100dvh] flex-col text-white">
      <header className="flex items-center gap-2 px-4 py-3">
        <span className="shrink-0 whitespace-nowrap text-lg font-black">⚔️ {code}</span>
        <span className="min-w-0 truncate text-sm font-bold text-white/70"><HeroArt p={self} scale={1.5} /> {self.name}</span>
        <span ref={scoreEl} className="ml-auto shrink-0 rounded-full bg-amber-400/20 px-2.5 py-1 text-sm font-black text-amber-200" data-testid="raid-score">⚔️ {stats.d}</span>
        {stats.k >= 2 && <span className="shrink-0 rounded-full bg-rose-500/30 px-2.5 py-1 text-sm font-black text-rose-100">🔥 {stats.k}연속</span>}
        <SoundMini />
      </header>
      {err && <p className="mx-4 rounded-xl bg-rose-500/25 px-3 py-2 text-sm font-bold text-rose-100">{err}</p>}
      {saveState === 'slow' && <p className="mx-4 rounded-xl bg-white/10 px-3 py-1.5 text-center text-xs font-bold text-white/70">📡 인터넷이 느려요. 기록은 곧 다시 보내요 — 계속 풀어도 돼요</p>}
      {banner && (
        <div className="pointer-events-none fixed inset-x-0 top-[38%] z-[61] flex justify-center px-4">
          <div className="raid-stamp rounded-2xl bg-amber-300 px-5 py-3 text-2xl font-black text-amber-950 shadow-2xl">{banner}</div>
        </div>
      )}

      <main className="flex flex-1 flex-col px-4 pb-6">
        {phase === 'lobby' && (
          <div className="flex flex-1 flex-col items-center justify-center text-center">
            <div className="raid-boss-idle text-7xl"><HeroArt p={self} scale={1.4} /></div>
            <p className="mt-3 text-2xl font-black">{hero.name} 입장 완료!</p>
            <p className="mt-1 font-bold text-white/70">TV를 보세요. 곧 보스가 나타나요.</p>
            <ul className="mt-5 space-y-1.5 rounded-2xl bg-white/10 px-5 py-4 text-left text-sm font-bold text-white/85">
              <li>⚔️ 문제를 맞히면 바로 보스를 공격해요</li>
              <li>🏃 내 속도로 풀어요. 맞히면 다음 문제로 넘어가요</li>
              <li>{hero.weapon} 3번 연속 맞히면 필살기 <b className="text-amber-200">{hero.special}</b>!</li>
              <li>💡 틀리면 풀이를 보고 넘어가요. 찍으면 오래 쉬어요</li>
            </ul>
            <button onClick={onLeave} className="mt-8 text-sm font-bold text-white/50">나가기</button>
          </div>
        )}

        {phase === 'intro' && boss && (
          <div className="flex flex-1 flex-col items-center justify-center text-center">
            <p className="raid-intro-title text-xl font-black tracking-widest text-amber-300">{boss.count > 1 && boss.index === boss.count - 1 ? '⚠️ 최종 보스 등장 ⚠️' : '⚠️ 보스 등장 ⚠️'}</p>
            <div className="raid-intro-glow mt-3">
              <div className="raid-intro-boss text-[9rem] leading-none"><BossArt boss={boss} /></div>
            </div>
            <p className="raid-intro-name mt-3 text-4xl font-black">{boss.name}</p>
            <p className="mt-3 font-bold text-white/70">준비… 곧 문제가 나와요!</p>
          </div>
        )}

        {(fighting || phase === 'clear') && boss && (
          <div className="mx-auto w-full max-w-xl flex-1 lg:grid lg:max-w-6xl lg:grid-cols-2 lg:items-start lg:gap-6">
            <div>
              {/* 보스 — 작게. 내 공격이 여기로 날아간다 */}
              <div className="flex items-center gap-3 rounded-2xl bg-black/25 px-3 py-2">
                <div ref={bossEl}>
                  <Boss
                    key={phase === 'clear' ? 'end' : hitKey}
                    boss={boss}
                    state={phase === 'clear' && st ? (st.defeated ? 'down' : 'away') : hitKey > 0 ? 'hit' : hpShown / (boss.maxHp || 1) <= 0.3 ? 'rage' : 'idle'}
                    className="text-5xl sm:text-6xl"
                  />
                </div>
                <div className="min-w-0 flex-1">
                  <div className="truncate text-sm font-black">{boss.name} <span className="font-bold text-white/50">({boss.index + 1}/{boss.count})</span></div>
                  <HpBar hp={phase === 'clear' ? boss.hp : hpShown} maxHp={boss.maxHp} className="mt-1 h-5 text-sm" />
                </div>
                <span className="shrink-0 text-2xl font-black tabular-nums" style={{ color: fighting && left > 0 && left <= 10 ? '#fb7185' : '#fde68a' }} data-testid="raid-left">
                  {fighting ? (left > 0 ? mmss(Math.ceil(left)) : '끝') : ''}
                </span>
              </div>
              {/* 필살기 게이지 */}
              <div className="mt-2 flex items-center gap-2 text-xs font-black text-white/70">
                <span>{hero.weapon} 필살기</span>
                {Array.from({ length: SPECIAL_EVERY }, (_, i) => (
                  <span key={`${i}:${i < gauge}`} className={`h-3 flex-1 rounded-full ${i < gauge ? 'raid-pip-on bg-amber-300' : 'bg-white/15'}`} />
                ))}
                <span className="text-amber-200">이번 보스 ⚔️ {mineHere}</span>
              </div>

              {fighting && open && q && !resting && (
                <div ref={cardEl} className="mt-3 rounded-2xl bg-white p-4 text-slate-900" data-testid="raid-question" data-qid={q.id}>
                  {q.figure && (
                    <div className="mb-2 grid place-items-center">
                      <ShapeDiagram figure={q.figure} className="w-full max-w-[220px] sm:max-w-[300px] [&>svg]:h-auto [&>svg]:w-full" />
                    </div>
                  )}
                  <div className="text-xl font-extrabold leading-snug break-keep sm:text-2xl">
                    {(q.difficulty || 1) >= 3 && <span className="mr-1.5 rounded-full bg-rose-100 px-2 py-0.5 align-middle text-xs font-black text-rose-600">어려운 문제 ⚔️×2</span>}
                    <MathText>{q.question}</MathText>
                  </div>
                </div>
              )}
            </div>

            <div ref={answerEl} className="lg:-mt-3">
              {fighting && open && resting && (
                <p className="mt-6 rounded-2xl bg-white/10 px-4 py-6 text-center text-lg font-black text-amber-200">잠깐 숨 고르기… {Math.ceil((restUntil - now) / 1000)}</p>
              )}
              {fighting && open && q && !resting && (
                <>
                  {q.type === 'multiple_choice' && (
                    <div className={`mt-3 grid gap-2.5 ${shortChoices ? 'grid-cols-2' : ''}`}>
                      {q.choices.map((c, i) => {
                        const mine = pick === i
                        const right = showAnswer && i === q.answer
                        return (
                          <button
                            key={i}
                            onClick={() => answer(i)}
                            disabled={choiceOff}
                            className={`flex min-h-[3.75rem] items-center gap-3 rounded-2xl px-4 text-left shadow-lg transition active:scale-[0.98] ${mine ? 'ring-[5px] ring-white' : ''} ${result && !right && !mine ? 'opacity-35' : ''} ${!result && lockLeft > 0 ? 'opacity-60' : ''}`}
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
                            className={`relative grid min-h-[7rem] place-items-center rounded-2xl text-6xl shadow-lg transition active:scale-[0.98] ${mine ? 'ring-[5px] ring-white' : ''} ${result && !right && !mine ? 'opacity-35' : ''} ${!result && lockLeft > 0 ? 'opacity-60' : ''}`}
                            style={{ background: CHOICE_BG[i] }}
                          >
                            {c}
                            {right && <span className="absolute bottom-2 rounded-full bg-white px-2 py-0.5 text-sm font-black text-emerald-700">정답</span>}
                            {mine && <span className="absolute top-2 rounded-full bg-black/25 px-2 py-0.5 text-xs font-black">내 답</span>}
                          </button>
                        )
                      })}
                    </div>
                  )}

                  {q.type === 'short_answer' && !result && (
                    <div className="mt-3 rounded-2xl bg-white p-3 text-slate-900">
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
                        <FractionInput key={`${cur.boss}:${cur.idx}:${cur.at}:${inputMode}`} mode={inputMode} onValueChange={(str, valid) => setDraft({ str, valid })} onEnter={() => typed?.valid && answer(typed.str)} />
                      )}
                      <button onClick={() => typed?.valid && answer(typed.str)} disabled={!typed?.valid} className="mt-3 w-full rounded-2xl bg-amber-400 py-3.5 text-xl font-black text-amber-950 shadow disabled:opacity-40">
                        {hero.weapon} 공격!
                      </button>
                    </div>
                  )}

                  {!result && q.type !== 'short_answer' && lockLeft > 0 && (
                    <p className="mt-3 text-center text-sm font-bold text-white/60" data-testid="raid-readlock">📖 문제를 먼저 읽어요…</p>
                  )}

                  {result?.ok && (
                    <p className="raid-pop mt-4 rounded-2xl bg-emerald-500/30 px-4 py-3 text-center text-xl font-black text-emerald-100" data-testid="raid-result">
                      ⭕ 정답! 보스에게 −{result.damage}
                    </p>
                  )}
                  {showAnswer && (
                    <div className="mt-4 space-y-2" data-testid="raid-result">
                      <p className="rounded-2xl bg-rose-500/25 px-4 py-3 text-center text-xl font-black text-rose-100">❌ 아쉬워요!</p>
                      <p className="rounded-2xl bg-white px-4 py-3 text-center text-lg font-black text-[#1b1440]">
                        정답: <MathText>{answerText(q)}</MathText>
                        {q.type === 'short_answer' && pick != null && <span className="mt-0.5 block text-sm font-bold text-slate-500">내가 쓴 답: <MathText>{String(pick)}</MathText></span>}
                      </p>
                      {q.explanation && <p className="rounded-2xl bg-white/10 px-4 py-3 text-sm font-bold leading-relaxed text-amber-100">💡 <MathText>{q.explanation}</MathText></p>}
                      <button onClick={next} disabled={stunLeft > 0} className="w-full rounded-2xl bg-amber-400 py-3.5 text-xl font-black text-amber-950 shadow disabled:opacity-50" data-testid="raid-next">
                        {stunLeft > 0 ? `풀이를 읽어요… ${Math.ceil(stunLeft / 1000)}` : '다음 문제 ▶'}
                      </button>
                    </div>
                  )}
                </>
              )}

              {fighting && !open && (
                <div className="mt-6 rounded-2xl bg-white/10 px-4 py-6 text-center">
                  <p className="text-2xl font-black text-amber-200">⏱ 시간 끝!</p>
                  <p className="mt-1 font-bold text-white/70">TV를 보세요. 결과를 세고 있어요.</p>
                </div>
              )}

              {phase === 'clear' && st && (
                <div className="mt-4 space-y-2 text-center" data-testid="raid-clear">
                  <p className={`raid-stamp rounded-2xl px-4 py-4 text-2xl font-black ${st.defeated ? 'bg-emerald-500/30 text-emerald-100' : 'bg-white/10 text-white/80'}`}>
                    {st.defeated ? `🎉 ${boss.name} 물리쳤다!` : `💨 ${boss.name} 도망갔어요…`}
                  </p>
                  <p className="rounded-2xl bg-white px-4 py-3 text-lg font-black text-[#1b1440]">
                    이번 보스에게 내가 준 피해 <span className="text-rose-600">⚔️ {mineHere}</span>
                  </p>
                  {(st.top || []).length > 0 && (
                    <ol className="space-y-1 text-left">
                      <li className="text-center text-sm font-black text-amber-200">🏅 이번 보스 공격왕</li>
                      {st.top.map((p) => (
                        <li key={p.id} className={`flex items-center gap-2 rounded-xl px-3 py-1.5 text-sm font-bold ${p.id === pid ? 'bg-amber-300 text-amber-950' : 'bg-white/10'}`}>
                          <span className="w-9 shrink-0 text-center font-black">{medal(p.rank)}</span>
                          <span><HeroArt p={p} scale={1.5} /></span>
                          <span className="min-w-0 flex-1 truncate font-black">{p.name}</span>
                          <span className="shrink-0 font-black">⚔️ {p.score}</span>
                        </li>
                      ))}
                    </ol>
                  )}
                  <p className="pt-1 text-sm font-bold text-white/60">TV를 보세요. 곧 다음으로 넘어가요.</p>
                </div>
              )}
            </div>
          </div>
        )}

        {phase === 'end' && <PlayerEnd score={stats.d} scoreTitle="내가 준 피해" pid={pid} raid={raid} onLeave={onLeave} />}
      </main>
    </div>
  )
}
