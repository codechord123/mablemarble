import { useEffect, useMemo, useRef, useState } from 'react'
import MathText from '../ui/MathText.jsx'
import ShapeDiagram from '../ui/ShapeDiagram.jsx'
import FractionInput from '../ui/FractionInput.jsx'
import { HEROES, heroById, heroOf } from '../../data/raidHeroes.js'
import { shakeEl } from '../../utils/juice.js'
import { flyEmoji, popText, spark, buzz } from '../../raid/raidFx.js'
import { BossArt, HeroArt, shotOf, Ico } from '../../raid/raidArt.jsx'
import { raidSfx, setRaidQuiet } from '../../raid/raidAudio.js'
import RaidPlayerRush from './RaidPlayerRush.jsx'
import { noteReveal, wrongItems, forgetWrong, pendingPoints } from '../../raid/raidNotes.js'
import { useWallet, armsOf, loadWallet, sendNotes, buyWeapon } from '../../raid/raidWallet.js'
import { bestWeapon } from '../../data/raidWeapons.js'
import WeaponShop from './WeaponShop.jsx'
import { useAccount } from '../../account/store.js'
import { sfx } from '../../utils/sounds.js'
import { useHideSoundToggle, SoundMini } from '../ui/MuteToggle.jsx'
import { useFreshApp } from '../../utils/appVersion.js'
import { joinRaid, subscribeRaid, answerRaid, isGone, raidPlayerId, recallName, rememberName, readSaved, saveRoom, timed, JOIN_KEY, ENDED } from '../../raid/raidStore.js'
import { useRemaining, HpBar, Boss, HeroPicker, PlayerEnd, SoundCheck } from './raidUi.jsx'
import { useBoss3d, hitBoss3d } from './Boss3D.jsx'
import BossStage, { useWide } from './BossStage.jsx'
import Toggle3D from './Toggle3D.jsx'

// 반 전체 보스전 — 학생 기기 화면. 번호로 들어가서, TV에 문제가 뜨면 여기서 답한다.
// 시간이 끝나기 전까지는 답을 바꿀 수 있다. 탈락은 없다 — 틀려도 다음 문제를 계속 푼다.
const CIRCLED = ['①', '②', '③', '④', '⑤', '⑥']
const CHOICE_BG = ['#e5484d', '#3e63dd', '#2f9e5f', '#e8a317', '#8e4ec6', '#0d9488']
export const HERO_KEY = 'boomarble_raid_hero'
const LEAVE_ASK = '보스전에서 나갈까요? 기록은 남아 있어서, 같은 번호로 다시 들어올 수 있어요.'
// '기사로' · '도적으로' — 받침에 맞는 조사를 붙인다
export function withRo(name) {
  const c = name.charCodeAt(name.length - 1) - 0xac00
  const jong = c >= 0 && c < 11172 ? c % 28 : 0
  return `${name}${jong === 0 || jong === 8 ? '로' : '으로'}`
}
// 지난번에 고른 캐릭터(없으면 아무거나 하나 — 다들 첫 칸만 고르지 않게)
export function recallHero() {
  try {
    const h = heroById(localStorage.getItem(HERO_KEY))
    if (h) return h.id
  } catch {
    /* 없으면 새로 고른다 */
  }
  return HEROES[Math.floor(Math.random() * HEROES.length)].id
}

export default function RaidPlayer({ onQuit }) {
  const me = useAccount((s) => s.me)
  const saved = readSaved(JOIN_KEY)
  const [code, setCode] = useState(saved?.code || '')
  const [name, setName] = useState(() => recallName())
  const [heroId, setHeroId] = useState(recallHero)
  const [joined, setJoined] = useState(null) // 들어간 뒤의 내 정보 { name, avatar, hero, ans, stats } + mode, key
  const [busy, setBusy] = useState(false)
  const [err, setErr] = useState('')
  const [notice, setNotice] = useState('') // 방이 닫혀서 나왔을 때의 안내(잘못이 아니라 알림)
  // 내 포인트와 무기를 새로 읽고, 지난번에 못 보낸 문제와 포인트가 있으면 마저 보낸다
  useEffect(() => {
    if (me) loadWallet(me, { fresh: true }).then(() => sendNotes(me)).catch(() => {})
  }, [me])
  const arms = armsOf(useWallet(), me)
  useFreshApp(!joined) // 번호 넣는 화면에 있는 동안 — 오래 열어 둔 기기는 새 버전으로
  const triedAuto = useRef(false)
  const pid = raidPlayerId(me)
  const myName = (me?.name || me?.username || name).trim().slice(0, 10)

  async function join(c = code) {
    const n = String(c).replace(/\D/g, '')
    if (n.length !== 4) return setErr('번호 4자리를 넣어 주세요.')
    if (!myName) return setErr('이름을 써 주세요.')
    setBusy(true)
    setErr('')
    setNotice('')
    try {
      const hero = heroById(heroId) || HEROES[0]
      const res = await joinRaid(n, pid, { name: myName, avatar: hero.emoji, hero: hero.id, wp: arms ? bestWeapon(arms.own, hero.id)?.id || null : undefined })
      saveRoom(JOIN_KEY, n)
      // 같은 번호의 다른 방에서 틀린 문제가 섞이지 않게 — 대기실에서 들어왔으면 새 판이다
      if (res.raid.phase === 'lobby') forgetWrong(n, pid)
      if (!me) rememberName(myName)
      try {
        localStorage.setItem(HERO_KEY, hero.id)
      } catch {
        /* 기억 못 해도 괜찮다 */
      }
      setCode(n)
      setJoined({ ...res.me, mode: res.raid.mode || 'sync', key: res.key, room: res.raid.createdAt || null })
      raidSfx.join()
    } catch (e) {
      // 끝난 방(선생님이 닫았다) — 예전 번호를 지우고 새 번호를 넣게 한다
      if (e.message === ENDED) {
        setCode('')
        setNotice(c === code ? ENDED : '들어가 있던 보스전은 끝났어요. TV에 나온 새 번호를 넣어 주세요.')
      } else setErr(e.message || '들어가지 못했어요.')
      saveRoom(JOIN_KEY, null)
    } finally {
      setBusy(false)
    }
  }

  // 새로고침했으면 들어가 있던 방으로 바로
  useEffect(() => {
    if (triedAuto.current || !saved?.code || !myName) return
    triedAuto.current = true
    join(saved.code)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  function leave() {
    saveRoom(JOIN_KEY, null)
    setJoined(null)
    onQuit()
  }

  if (!joined)
    return (
      <div className="raid-bg flex min-h-[100dvh] flex-col items-center justify-center px-5 py-6 text-white">
        <div className="w-full max-w-sm text-center">
          <h1 className="rk-title text-4xl"><Ico name="sword" /> 반 전체 보스전</h1>
          <p className="mt-1 text-sm font-semibold text-white/70">TV에 나온 번호나 친구가 알려 준 번호 4자리를 넣어요</p>
          <input
            value={code}
            onChange={(e) => setCode(e.target.value.replace(/\D/g, '').slice(0, 4))}
            onKeyDown={(e) => e.key === 'Enter' && join()}
            inputMode="numeric"
            autoFocus
            placeholder="0000"
            aria-label="입장 번호"
            className="rk-code mt-4 w-full py-3 text-center text-5xl tracking-[0.3em] outline-none focus:brightness-105"
          />
          {me ? (
            <p className="mt-3 text-sm font-bold text-white/80"><Ico name="book" /> {me.name || me.username} 이름으로 들어가요{arms && <span className="ml-2 text-amber-200" data-testid="raid-wallet"><Ico name="coin" /> {arms.pts + pendingPoints(me)}점</span>}</p>
          ) : (
            <input
              value={name}
              onChange={(e) => setName(e.target.value.slice(0, 10))}
              onKeyDown={(e) => e.key === 'Enter' && !e.nativeEvent.isComposing && join()}
              placeholder="내 이름"
              aria-label="내 이름"
              className="rk-paper mt-3 w-full py-3 text-center text-2xl font-black outline-none ring-4 ring-transparent focus:ring-amber-300"
            />
          )}
          <p className="mb-2 mt-4 text-sm font-extrabold text-amber-200">내 캐릭터를 골라요</p>
          <HeroPicker
            value={heroId}
            own={arms?.own}
            onChange={(id) => {
              setHeroId(id)
              sfx.select()
            }}
          />
          {notice && <p className="mt-3 rounded-xl bg-amber-300 px-3 py-2 text-sm font-black text-amber-950" data-testid="raid-closed-note">📢 {notice}</p>}
          {err && <p className="mt-3 rounded-xl bg-rose-500/25 px-3 py-2 text-sm font-bold text-rose-100">{err}</p>}
          <button onClick={() => join()} disabled={busy} className="rk-btn mt-4 w-full py-4 text-xl">
            {busy ? '들어가는 중…' : `${withRo((heroById(heroId) || HEROES[0]).name)} 입장하기`}
          </button>
          <button onClick={onQuit} className="mt-4 text-sm font-bold text-white/60">← 돌아가기</button>
        </div>
      </div>
    )

  const onKicked = () => {
    setJoined(null)
    setErr('보스전에서 나왔어요. 번호를 다시 넣으면 들어갈 수 있어요.')
    saveRoom(JOIN_KEY, null)
  }
  // 선생님이 방을 닫았다 — 저절로 방에서 나와, 새 번호를 넣는 화면으로(예전 방에 남지 않게)
  const onClosed = (room) => {
    setJoined(null)
    setCode('')
    setErr('')
    setNotice(room?.party ? '방장이 보스전 방을 닫았어요. 새 번호를 받으면 넣어 주세요.' : '선생님이 보스전 방을 닫았어요. TV에 새 번호가 나오면 넣어 주세요.')
    saveRoom(JOIN_KEY, null)
  }
  if (joined.mode === 'rush' && joined.key) return <RaidPlayerRush code={code} pid={pid} self={joined} keyData={joined.key} onLeave={leave} onKicked={onKicked} onClosed={onClosed} />
  return <Playing code={code} pid={pid} self={joined} onLeave={leave} onKicked={onKicked} onClosed={onClosed} />
}

// 학생 기기는 방 문서 하나만 구독한다(읽기를 아끼려고). 내 점수·판정 결과는 방 문서의 점수판(board)에서 읽는다.
function Playing({ code, pid, self, onLeave, onKicked, onClosed }) {
  useHideSoundToggle() // 왼쪽 아래 큰 소리 단추가 답 단추를 가리지 않게 — 위 띠에 작은 단추를 둔다
  const [raid, setRaid] = useState(undefined)
  const [err, setErr] = useState('')
  const [pick, setPick] = useState(null) // 이 기기에서 낸 답(서버 반영 전에도 바로 보이게)
  const [draft, setDraft] = useState({ str: '', valid: false }) // 쓰는 중인 답(단답형)
  const [text, setText] = useState('')
  const [send, setSend] = useState('') // '' | 'sending' | 'ok' | 'slow'
  const sendSeq = useRef(0)
  const lastSent = useRef(null)
  const seenReveal = useRef(-1)
  const wide = useWide() // 넓은 화면은 왼쪽에 큰 보스, 오른쪽에 문제와 답
  const three = useBoss3d({ on: wide, lite: true })
  const hero = heroOf(self)
  const bossEl = useRef(null)
  const answerEl = useRef(null)
  const [hitKey, setHitKey] = useState(0)
  const [toast, setToast] = useState(null) // 새 보스 알림
  const account = useAccount((s) => s.me)
  const [note, setNote] = useState('') // 오답 노트에 저장했는지
  // 이 모드에서도 맞히면 포인트가 모인다(로그인한 학생). 상점은 끝난 뒤에 열린다.
  const wallet = useWallet()
  const kept = armsOf(wallet, account)
  // eslint-disable-next-line react-hooks/exhaustive-deps
  const arms = useMemo(() => (kept ? { ...kept, pts: kept.pts + pendingPoints(account) } : null), [kept, raid?.phase])

  useEffect(() => subscribeRaid(code, setRaid, (e) => setErr(e.message)), [code])
  // 선생님이 내보냈거나 방이 사라졌으면 처음 화면으로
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
  useFreshApp(raid?.phase === 'lobby') // 대기실에서 기다리는 동안(새로고침해도 이 방으로 바로 돌아온다)
  // 선생님이 방을 닫았으면 저절로 나온다
  const closed = !!raid?.closed
  useEffect(() => {
    if (closed && !kicked) onClosed?.()
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [closed])
  const mine = raid?.board?.[pid] || null // 내 기록 { s 점수, k 연속, q 마지막 판정 문제, ok }
  const me = { ...self, score: mine?.s || 0, streak: mine?.k || 0 }

  const phase = raid?.phase
  const qi = raid?.qi ?? -1
  const secs = raid?.secs || 30
  const boss = raid?.boss
  const st = raid?.stats
  // 문제는 방 문서를 받은 바로 그 렌더에서 푼다 — 한 박자 늦으면 새 문제가 앞 문제의 입력 칸(자연수·분수)으로 그려진다
  const q = useMemo(() => {
    try {
      return raid?.qJson ? JSON.parse(raid.qJson) : null
    } catch {
      return null
    }
  }, [raid?.qJson])
  const { left, frac } = useRemaining(`${qi}:${raid?.startedAt || ''}`, Math.max(1, secs - 0.5), phase === 'question')
  const open = phase === 'question' && left > 0

  // 문제가 바뀌면 낸 답 비우기 (다시 들어왔으면 들어올 때 받은, 이미 낸 답을 보여 준다)
  useEffect(() => {
    const old = self?.ans?.k === qi ? self.ans.c : null
    setPick(old)
    setText(typeof old === 'string' ? old : '')
    setDraft({ str: '', valid: false })
    setSend(old != null ? 'ok' : '')
    lastSent.current = old
    sendSeq.current += 1
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [qi])

  // 정답 공개 — 맞혔으면 내 공격이 보스에게 날아간다
  useEffect(() => {
    if (phase !== 'reveal' || seenReveal.current === qi) return
    seenReveal.current = qi
    // 내가 답한 문제를 정답·풀이와 함께 적어 둔다(오답 노트·끝난 뒤 다시 보기)
    if (mine?.q === qi && q && raid.answer) {
      const full = { ...q, answer: raid.answer.raw ?? (q.type === 'short_answer' ? raid.answer.text : raid.answer.idx), explanation: raid.answer.explanation || '' }
      noteReveal(account, code, pid, qi, { q: full, mine: pick, ok: !!mine.ok })
    }
    if (mine?.q === qi && mine.ok) {
      raidSfx.correct()
      raidSfx.shot(hero.sound)
      buzz(35)
      flyEmoji(answerEl.current, bossEl.current, hero.weapon, {
        ...shotOf(hero, bestWeapon(kept?.own, hero.id)?.id),
        duration: 420,
        onHit: (pt) => {
          raidSfx.hit()
          hitBoss3d(false)
          const at = pt || bossEl.current
          spark(at, { size: 90 })
          popText(at, '−1', { size: 32, rise: 60 })
          setHitKey((k) => k + 1)
        },
      })
    } else {
      raidSfx.wrong()
      if (mine?.q === qi) {
        shakeEl(answerEl.current)
        buzz(80)
      }
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [phase, qi])
  // 끝나면 오답 노트에 한꺼번에 보낸다
  useEffect(() => {
    if (phase !== 'end') return
    if (!account) return setNote('guest')
    let alive = true
    setNote('saving')
    sendNotes(account)
      .then(() => alive && setNote('saved'))
      .catch(() => alive && setNote('fail'))
    return () => {
      alive = false
    }
  }, [phase, account])
  // 새 보스가 나오면 잠깐 알림
  const bossIdx = boss?.index ?? -1
  useEffect(() => {
    if (bossIdx < 0 || !boss) return
    setToast({ boss, name: boss.name, key: bossIdx })
    if (phase !== 'lobby' && phase !== 'end') raidSfx.bossAppear(true)
    const t = setTimeout(() => setToast(null), 2800)
    return () => clearTimeout(t)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [bossIdx])

  // 답 보내기 — 6초 안에 들어갔다는 답이 없으면 '다시 눌러 주세요'(누르면 또 보낸다)
  function sendAnswer(c, quiet = false) {
    if (!open || c == null || c === '') return
    const seq = ++sendSeq.current
    lastSent.current = c
    setPick(c)
    setSend('sending')
    setErr('')
    if (!quiet) sfx.select()
    timed(answerRaid(code, pid, qi, c), 6000)
      .then(() => seq === sendSeq.current && setSend('ok'))
      .catch((e) => {
        if (isGone(e)) return onKicked() // 내 문서가 없다 — 선생님이 내보냈다
        if (seq !== sendSeq.current) return
        setSend('slow')
        lastSent.current = null
      })
  }
  const typed = q?.type === 'short_answer' ? (q.inputMode === 'text' ? { str: text.trim(), valid: !!text.trim() } : draft) : null
  // 쓴 답은 손을 멈추면 저절로 보낸다 · 시간이 거의 다 되면 바로 보낸다
  useEffect(() => {
    if (!typed || !open || !typed.valid || typed.str === lastSent.current) return
    const t = setTimeout(() => sendAnswer(typed.str, true), 2000)
    return () => clearTimeout(t)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [typed?.str, typed?.valid, qi, open])
  const lastCall = phase === 'question' && left > 0 && left <= 1.5
  useEffect(() => {
    if (lastCall && typed?.valid && typed.str !== lastSent.current) sendAnswer(typed.str, true)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [lastCall])

  if (!raid)
    return (
      <div className="raid-bg grid min-h-[100dvh] place-items-center text-white">
        <div className="text-5xl"><Ico name="sword" /></div>
      </div>
    )

  const myLast = mine?.q === qi ? mine : null
  // 보기가 모두 짧으면(숫자·낱말) 두 줄로 — 그림 문제도 작은 화면에 들어가게
  const shortChoices = q?.type === 'multiple_choice' && q.choices.length % 2 === 0 && q.choices.every((c) => String(c).length <= 9)
  const answeredNow = pick
  const playing = (phase === 'question' || phase === 'lock' || phase === 'reveal') && q && boss
  const rage = boss ? boss.hp / (boss.maxHp || 1) <= 0.3 : false
  const bossState = phase === 'reveal' && st ? (st.defeated ? 'down' : st.escaped ? 'away' : st.damage > 0 ? 'hit' : 'laugh') : rage ? 'rage' : 'idle'
  const artKey = `${qi}:${phase === 'reveal' ? hitKey : 0}`
  const clock = (
    <span className="shrink-0 text-2xl font-black tabular-nums lg:text-4xl" style={{ color: phase === 'question' && left > 0 && left <= 5 ? '#fb7185' : '#fde68a' }}>
      {phase === 'question' ? (left > 0 ? Math.ceil(left) : '마감') : phase === 'lock' ? '마감' : ''}
    </span>
  )
  const timeBar = (
    <div className="mt-2 h-2 shrink-0 overflow-hidden rounded-full bg-white/10">
      <div className="h-full rounded-full bg-amber-300 transition-[width] duration-200 ease-linear" style={{ width: `${phase === 'question' ? frac * 100 : 0}%` }} />
    </div>
  )

  return (
    <div className={`raid-bg flex min-h-[100dvh] flex-col text-white ${playing ? 'lg:h-[100dvh] lg:overflow-hidden' : ''}`}>
      <header className="flex shrink-0 items-center gap-2 px-4 py-3 lg:py-2">
        <span className="shrink-0 whitespace-nowrap text-lg font-black"><Ico name="sword" /> {code}</span>
        <span className="min-w-0 truncate text-sm font-bold text-white/70"><HeroArt p={self} scale={1.5} /> {me?.name}</span>
        <span className="ml-auto shrink-0 rounded-full bg-amber-400/20 px-2.5 py-1 text-sm font-black text-amber-200" data-testid="raid-score"><Ico name="star" /> {me.score}점</span>
        {me.streak >= 2 && <span className="shrink-0 rounded-full bg-rose-500/30 px-2.5 py-1 text-sm font-black text-rose-100">🔥 {me.streak}연속</span>}
        {wide && <Toggle3D lite />}
        <SoundMini />
        {raid?.phase !== 'end' && raid?.phase !== 'lobby' && (
          <button onClick={() => window.confirm(LEAVE_ASK) && onLeave()} className="shrink-0 rounded-full bg-white/10 px-2.5 py-1 text-xs font-bold text-white/70" data-testid="raid-leave">나가기</button>
        )}
      </header>
      {err && <p className="mx-4 rounded-xl bg-rose-500/25 px-3 py-2 text-sm font-bold text-rose-100">{err}</p>}
      {toast && phase !== 'lobby' && phase !== 'end' && (
        <div key={toast.key} className="pointer-events-none fixed inset-x-0 top-3 z-[61] flex justify-center px-4 lg:right-auto lg:w-[42vw]">
          <div className="raid-toast rounded-2xl bg-rose-600 px-5 py-2.5 text-lg font-black shadow-2xl">보스 등장! <BossArt boss={toast.boss} scale={1.5} /> {toast.name}</div>
        </div>
      )}

      <main className="flex min-h-0 flex-1 flex-col px-4 pb-6 lg:pb-4">
        {phase === 'lobby' && (
          <div className="flex flex-1 flex-col items-center justify-center text-center">
            <div className="raid-boss-idle text-7xl"><HeroArt p={self} full scale={1.9} /></div>
            <p className="rk-display mt-3 text-3xl">{hero.name} 입장 완료!</p>
            <p className="mt-1 font-bold text-white/70">TV를 보세요. 곧 보스가 나타나요.</p>
            <SoundCheck quiet={!!raid.quiet} className="mt-3" />
            <p className="mt-4 rounded-2xl bg-white/10 px-5 py-3 text-sm font-bold text-white/85">{hero.weapon} 문제를 맞히면 보스를 공격해요. 틀려도 다음 문제에서 또 공격할 수 있어요.</p>
            <button onClick={onLeave} className="mt-10 text-sm font-bold text-white/50">나가기</button>
          </div>
        )}

        {playing && (
          <div className="mx-auto w-full max-w-xl flex-1 lg:grid lg:min-h-0 lg:max-w-[96rem] lg:grid-cols-[minmax(0,5fr)_minmax(0,7fr)] lg:gap-5">
            {wide ? (
              <BossStage three={three} boss={boss} order={`${boss.index + 1}/${boss.count}`} right={clock} hp={boss.hp} state={bossState} artKey={artKey} bossEl={bossEl}>
                {timeBar}
              </BossStage>
            ) : (
              <div>
                <div className="flex items-center gap-3 rk-panel-flat px-3 py-2">
                  <div ref={bossEl}>
                    <Boss key={artKey} boss={boss} state={bossState} className="text-6xl sm:text-8xl" />
                  </div>
                  <div className="min-w-0 flex-1">
                    <div className="truncate text-sm font-black sm:text-lg">{boss.name} <span className="font-bold text-white/50">({boss.index + 1}/{boss.count})</span></div>
                    <HpBar hp={boss.hp} maxHp={boss.maxHp} className="mt-1 h-5 text-sm sm:h-7 sm:text-base" />
                  </div>
                  {clock}
                </div>
                {timeBar}
              </div>
            )}

           <div ref={answerEl} className="lg:flex lg:min-h-0 lg:flex-col lg:overflow-y-auto lg:pr-1">
            <div className="mt-3 rk-paper p-4 lg:mt-0 lg:p-5">
              <div className={q.figure ? 'items-center gap-4 sm:grid sm:grid-cols-[minmax(0,2fr)_minmax(0,3fr)]' : ''}>
                {q.figure && (
                  <div className="mb-2 grid place-items-center sm:mb-0">
                    <ShapeDiagram figure={q.figure} className="w-full max-w-[220px] sm:max-w-[300px] [&>svg]:h-auto [&>svg]:w-full" />
                  </div>
                )}
                <div className="text-xl font-extrabold leading-snug break-keep sm:text-2xl">
                  <MathText>{q.question}</MathText>
                </div>
              </div>
            </div>

            {q.type === 'multiple_choice' && (
              <div className={`mt-3 grid gap-2.5 ${shortChoices ? 'grid-cols-2' : ''}`}>
                {q.choices.map((c, i) => {
                  const mine = answeredNow === i
                  const show = phase === 'reveal'
                  const right = show && raid.answer?.idx === i
                  return (
                    <button
                      key={i}
                      onClick={() => sendAnswer(i)}
                      disabled={!open}
                      className={`flex min-h-[3.75rem] items-center gap-3 rounded-2xl px-4 text-left shadow-lg transition active:scale-[0.98] ${mine ? 'ring-[5px] ring-white' : answeredNow != null && !show ? 'opacity-55' : ''} ${show && !right && !mine ? 'opacity-35' : ''}`}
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
                  const mine = answeredNow === i
                  const show = phase === 'reveal'
                  const right = show && raid.answer?.idx === i
                  return (
                    <button
                      key={i}
                      onClick={() => sendAnswer(i)}
                      disabled={!open}
                      aria-label={i === 0 ? 'O' : 'X'}
                      className={`relative grid min-h-[8rem] place-items-center rounded-2xl text-6xl shadow-lg transition active:scale-[0.98] ${mine ? 'ring-[5px] ring-white' : answeredNow != null && !show ? 'opacity-55' : ''} ${show && !right && !mine ? 'opacity-35' : ''}`}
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

            {q.type === 'short_answer' && (
              <div className="mt-3 rk-paper p-3">
                {phase === 'question' ? (
                  <>
                    {q.inputMode === 'text' ? (
                      <input
                        value={text}
                        onChange={(e) => setText(e.target.value)}
                        onKeyDown={(e) => e.key === 'Enter' && !e.nativeEvent.isComposing && sendAnswer(text.trim())}
                        disabled={!open}
                        placeholder="답을 써요"
                        aria-label="답"
                        autoComplete="off"
                        className="w-full rounded-xl border-2 border-amber-200 p-3 text-center text-2xl font-black outline-none focus:border-amber-500"
                      />
                    ) : (
                      <FractionInput key={`${qi}:${q.inputMode}`} mode={q.inputMode} onValueChange={(str, valid) => setDraft({ str, valid })} onEnter={() => typed?.valid && sendAnswer(typed.str)} />
                    )}
                    <button
                      onClick={() => typed?.valid && sendAnswer(typed.str)}
                      disabled={!open || !typed?.valid}
                      className="rk-btn mt-3 w-full py-3.5 text-xl"
                    >
                      {answeredNow != null ? '다시 내기' : '답 내기'}
                    </button>
                  </>
                ) : (
                  <p className="py-2 text-center text-lg font-black text-slate-500">
                    {answeredNow != null ? <>내가 낸 답: <span className="text-slate-900"><MathText>{String(answeredNow)}</MathText></span></> : '답을 내지 못했어요'}
                  </p>
                )}
                {phase === 'question' && answeredNow != null && (
                  <p className="mt-2 text-center text-sm font-bold text-slate-500">낸 답: <b className="text-amber-700"><MathText>{String(answeredNow)}</MathText></b></p>
                )}
              </div>
            )}

            {phase === 'question' && <SendBadge send={send} answered={answeredNow != null} />}
            {phase === 'question' && (
              <p className="mt-3 text-center text-sm font-bold text-white/60">{answeredNow != null ? '시간 안에는 답을 바꿀 수 있어요' : '맞히면 보스 체력이 깎여요!'}</p>
            )}
            {phase === 'lock' && <p className="mt-4 rounded-2xl bg-white/10 px-4 py-3 text-center text-lg font-black text-amber-200">⏱ 마감! 판정 중…</p>}

            {phase === 'reveal' && (
              <div className="mt-4 space-y-2" data-testid="raid-reveal">
                <p className={`rounded-2xl px-4 py-3 text-center text-xl font-black ${myLast?.ok ? 'bg-emerald-500/30 text-emerald-100' : 'bg-rose-500/25 text-rose-100'}`}>
                  {myLast?.ok ? `⭕ 정답! ${hero.weapon} 보스를 공격했어요` : myLast ? '❌ 아쉬워요! 다음 문제에서 공격해요' : '💤 답을 내지 못했어요'}
                </p>
                <p className="rounded-2xl bg-white px-4 py-3 text-center text-lg font-black text-[#1b1440]">
                  정답: <MathText>{raid.answer?.text}</MathText>
                </p>
                {raid.answer?.explanation && (
                  <p className="rounded-2xl bg-white/10 px-4 py-3 text-sm font-bold leading-relaxed text-amber-100"><Ico name="scroll" /> <MathText>{raid.answer.explanation}</MathText></p>
                )}
                {st && (
                  <p className="text-center text-sm font-bold text-white/70">
                    우리 반이 준 피해 <b className="text-rose-200">−{st.damage}</b>
                    {st.crit ? ' 💥 치명타!' : ''} · 맞힌 친구 {st.correct}명
                    {st.defeated ? ` · ${boss.name} 물리쳤다!` : st.escaped ? ` · ${boss.name} 도망갔어요` : ''}
                  </p>
                )}
              </div>
            )}
           </div>
          </div>
        )}

        {phase === 'end' && (
          <PlayerEnd
            score={me.score}
            pid={pid}
            raid={raid}
            wrong={wrongItems(code, pid)}
            note={note}
            onLeave={onLeave}
            shop={account ? <WeaponShop hero={hero} arms={arms} state={wallet.state} onBuy={(id) => buyWeapon(account, id)} onReload={() => loadWallet(account).catch(() => {})} note="무기의 힘은 ‘각자 속도로’ 보스전에서 써요." /> : null}
          />
        )}
      </main>
    </div>
  )
}

// 내 답이 선생님 TV에 들어갔는지
function SendBadge({ send, answered }) {
  if (!answered || !send) return null
  const m = {
    sending: { t: '📡 답 보내는 중…', c: 'bg-white/10 text-white/80' },
    ok: { t: '✔ 답이 들어갔어요', c: 'bg-emerald-500/25 text-emerald-100' },
    slow: { t: '인터넷이 느려요. 답을 한 번 더 눌러 주세요', c: 'bg-rose-500/30 text-rose-100' },
  }[send]
  return m ? <p className={`mt-3 rounded-xl px-3 py-2 text-center text-sm font-black ${m.c}`} data-testid="raid-send">{m.t}</p> : null
}
