import { Fragment, useEffect, useRef, useState } from 'react'
import { useAccount } from '../../account/store.js'
import { BUNDLED_SETS, isMixId, mixParts } from '../../data/bundledSets.js'
import { useQuestionStore } from '../../stores/questionStore.js'
import { sfx } from '../../utils/sounds.js'
import { pickRaidQuestions, planRushBosses } from '../../utils/bossRaid.js'
import { makeMore } from '../../utils/moreQuestions.js'
import { raidPlayerId, recallName, rememberName, subscribeRaid } from '../../raid/raidStore.js'
import { SOLO_PREFIX, openSolo, closeSolo } from '../../raid/raidLocal.js'
import { HEROES, heroById } from '../../data/raidHeroes.js'
import { bestWeapon } from '../../data/raidWeapons.js'
import { useWallet, armsOf, loadWallet, sendNotes } from '../../raid/raidWallet.js'
import { pendingPoints } from '../../raid/raidNotes.js'
import { raidSfx } from '../../raid/raidAudio.js'
import { Ico } from '../../raid/raidArt.jsx'
import { HeroPicker } from './raidUi.jsx'
import { useHideSoundToggle, SoundMini } from '../ui/MuteToggle.jsx'
import { HERO_KEY, recallHero, withRo } from './RaidPlayer.jsx'
import RaidHostRush from './RaidHostRush.jsx'
import RaidPlayerRush, { forgetLocalRuns } from './RaidPlayerRush.jsx'

// 반 전체 보스전 — 혼자 연습. 번호도 TV도 없이 이 기기에서 혼자 보스와 싸운다.
// 문제·보스·규칙은 '각자 속도로'와 같다: TV의 진행 규칙(RaidHostRush)이 화면 없이 뒤에서 돌고, 학생 화면(RaidPlayerRush)이 그대로 보인다.
// 방은 서버가 아니라 이 기기 안에 있다(raid/raidLocal.js) — 방을 읽고 쓰는 일로 서버를 쓰지 않는다.
// 계정에 가는 것은 반 전체 보스전과 같다: 맞힌 포인트와 오답 노트(보스 한 마리가 끝날 때 한 번).
const SETS = BUNDLED_SETS.filter((s) => s.id !== 'bundled:sample-mixed')
const TIMES = [300, 600, 900]
const POOL = 150 // 한 판에 싣는 문제 수 — 혼자서는 15분에 많아야 100문제쯤 푼다
const SETUP_KEY = 'boomarble_raid_solo_setup' // 지난번에 고른 것 { units, secs }
const BEST_KEY = 'boomarble_raid_solo_best' // 내 최고 기록 { 학생 id: { 분: { bosses, score, at } } }
const readJson = (key) => {
  try {
    return JSON.parse(localStorage.getItem(key) || 'null') || {}
  } catch {
    return {}
  }
}
const writeJson = (key, value) => {
  try {
    localStorage.setItem(key, JSON.stringify(value))
  } catch {
    /* 못 남겨도 괜찮다 */
  }
}
export const readBest = (pid, mins) => readJson(BEST_KEY)?.[pid]?.[mins] || null
function writeBest(pid, mins, rec) {
  const all = readJson(BEST_KEY)
  writeJson(BEST_KEY, { ...all, [pid]: { ...(all[pid] || {}), [mins]: rec } })
}
// 보스를 더 많이 잡은 쪽이 낫다. 같으면 피해를 더 준 쪽
export const betterRun = (a, b) => !b || a.bosses > b.bosses || (a.bosses === b.bosses && a.score > b.score)

function firstUnits() {
  const saved = readJson(SETUP_KEY).units
  const last = useQuestionStore.getState().selectedSetId
  const ids = Array.isArray(saved) && saved.length ? saved : isMixId(last) ? mixParts(last).map((s) => s.id) : [last]
  const ok = ids.filter((id) => SETS.some((s) => s.id === id))
  return ok.length ? ok : [SETS[0].id]
}

export default function RaidSolo({ onQuit }) {
  useHideSoundToggle() // 왼쪽 아래 큰 소리 단추가 '연습 시작' 단추를 가리지 않게 — 위에 작은 단추를 둔다
  const me = useAccount((s) => s.me)
  const pid = raidPlayerId(me)
  const [unitIds, setUnitIds] = useState(firstUnits)
  const [secs, setSecs] = useState(() => (TIMES.includes(readJson(SETUP_KEY).secs) ? readJson(SETUP_KEY).secs : TIMES[0]))
  const [name, setName] = useState(() => recallName())
  const [heroId, setHeroId] = useState(recallHero)
  const [err, setErr] = useState('')
  const [run, setRun] = useState(null) // 하고 있는 판 { code, self, questions, bosses, mins, best(이 판 전의 최고 기록), fresh }
  const control = useRef(null) // 뒤에서 도는 진행 규칙에게 '다음 보스'를 시킨다
  const arms = armsOf(useWallet(), me)
  const playing = !!run
  // 내 포인트와 무기를 새로 읽고, 못 보낸 문제와 포인트가 있으면 마저 보낸다(들어올 때, 판에서 나왔을 때)
  useEffect(() => {
    if (me && !playing) loadWallet(me, { fresh: true }).then(() => sendNotes(me)).catch(() => {})
  }, [me, playing])
  // 판이 끝나면 내 최고 기록과 견준다
  const code = run?.code
  useEffect(() => {
    if (!code) return undefined
    let done = false
    return subscribeRaid(code, (raid) => {
      if (done || raid?.phase !== 'end' || !raid.ranking) return
      done = true
      const rec = { bosses: (raid.bossLog || []).filter((b) => b.defeated).length, score: raid.ranking.find((p) => p.id === pid)?.score || 0, at: Date.now() }
      setRun((r) => {
        if (!r || r.code !== code) return r
        const fresh = rec.score > 0 && betterRun(rec, r.best)
        if (fresh) writeBest(pid, r.mins, rec)
        return { ...r, fresh: fresh && !!r.best }
      })
    })
  }, [code, pid])
  // 나가면(다른 화면으로 가도) 방을 치운다
  useEffect(() => () => closeSolo(), [])

  const myName = (me?.name || me?.username || name).trim().slice(0, 10)
  const hero = heroById(heroId) || HEROES[0]
  const mins = secs / 60
  const best = readBest(pid, mins)
  const toggle = (id) => setUnitIds((cur) => (cur.includes(id) ? cur.filter((x) => x !== id) : SETS.filter((s) => [...cur, id].includes(s.id)).map((s) => s.id)))

  function start() {
    if (!unitIds.length) return setErr('단원을 하나 이상 골라 주세요.')
    if (!myName) return setErr('이름을 써 주세요.')
    setErr('')
    const seed = (Date.now() % 1000000) + 1
    // 수학 단원은 숫자를 바꾼 문제를 더해 제 몫(share)을 채운다 — 같은 문제만 돌지 않게
    const share = Math.ceil(POOL / unitIds.length)
    const sets = SETS.filter((s) => unitIds.includes(s.id)).map((s) => ({ name: s.name, questions: [...s.questions, ...makeMore(s.id, share - s.questions.length, seed, s.questions)] }))
    const questions = pickRaidQuestions({ sets, count: POOL, seed })
    if (questions.length < 9) return setErr('문제가 너무 적어요. 단원을 더 골라 주세요.')
    const bosses = planRushBosses(seed)
    forgetLocalRuns(SOLO_PREFIX)
    const res = openSolo({ questions, bosses, totalSecs: secs, id: pid, name: myName, avatar: hero.emoji, hero: hero.id, wp: arms ? bestWeapon(arms.own, hero.id)?.id || null : null })
    writeJson(SETUP_KEY, { units: unitIds, secs })
    if (!me) rememberName(myName)
    try {
      localStorage.setItem(HERO_KEY, hero.id)
    } catch {
      /* 기억 못 해도 괜찮다 */
    }
    setRun({ code: res.raid.code, self: { ...res.me, mode: 'rush', key: res.key, room: res.raid.createdAt }, questions, bosses, mins, best: readBest(pid, mins), fresh: false })
    raidSfx.join()
  }
  function quit() {
    closeSolo()
    forgetLocalRuns(SOLO_PREFIX)
    setRun(null)
  }

  if (run)
    return (
      <Fragment key={run.code}>
        <RaidHostRush code={run.code} questions={run.questions} bosses={run.bosses} solo control={control} onClose={quit} onBack={quit} />
        <RaidPlayerRush
          code={run.code}
          pid={pid}
          self={run.self}
          keyData={run.self.key}
          onLeave={quit}
          onKicked={quit}
          onClosed={quit}
          solo={{ next: () => control.current?.next(), again: start, mins: run.mins, best: run.best, fresh: run.fresh }}
        />
      </Fragment>
    )

  const chip = (on) => `rounded-full px-3.5 py-2 text-sm font-extrabold transition ${on ? 'bg-amber-400 text-amber-950 shadow' : 'bg-white/10 text-white/80 hover:bg-white/20'}`
  return (
    <div className="raid-bg flex min-h-[100dvh] flex-col items-center px-5 py-6 text-white">
      <div className="my-auto w-full max-w-md text-center">
        <div className="flex justify-end"><SoundMini /></div>
        <h1 className="rk-title text-4xl"><Ico name="sword" /> 혼자 연습</h1>
        <p className="mt-1 text-sm font-semibold leading-relaxed text-white/70 break-keep">번호 없이 혼자서 보스와 싸워요. 문제와 규칙은 반 전체 보스전과 같아요.</p>
        <div className="mt-4 rounded-3xl bg-white/10 p-4 text-left">
          <div className="text-sm font-extrabold text-amber-200">단원 <span className="font-bold text-white/60">(여러 개 고르면 섞여 나와요)</span></div>
          <div className="mt-2 flex flex-wrap gap-1.5" data-testid="raid-solo-units">
            {SETS.map((s) => (
              <button key={s.id} onClick={() => toggle(s.id)} aria-pressed={unitIds.includes(s.id)} className={chip(unitIds.includes(s.id))}>
                {s.name}
              </button>
            ))}
          </div>
          <div className="mt-4 text-sm font-extrabold text-amber-200">시간 <span className="font-bold text-white/60">(끝날 때까지 보스가 계속 나와요)</span></div>
          <div className="mt-2 flex flex-wrap items-center gap-1.5" role="radiogroup" aria-label="연습 시간">
            {TIMES.map((n) => (
              <button key={n} role="radio" aria-checked={secs === n} className={chip(secs === n)} onClick={() => setSecs(n)}>{n / 60}분</button>
            ))}
            <span className="ml-auto text-xs font-bold text-white/70" data-testid="raid-solo-record">
              {best ? <>내 최고 기록: 보스 <b className="text-amber-200">{best.bosses}</b>마리 · 피해 <b className="text-amber-200">{best.score}</b></> : '아직 기록이 없어요'}
            </span>
          </div>
        </div>
        {me ? (
          <p className="mt-3 text-sm font-bold text-white/80"><Ico name="book" /> {me.name || me.username} 이름으로 해요{arms && <span className="ml-2 text-amber-200" data-testid="raid-wallet"><Ico name="coin" /> {arms.pts + pendingPoints(me)}</span>}</p>
        ) : (
          <input
            value={name}
            onChange={(e) => setName(e.target.value.slice(0, 10))}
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
        {err && <p className="mt-3 rounded-xl bg-rose-500/25 px-3 py-2 text-sm font-bold text-rose-100">{err}</p>}
        <button onClick={start} className="rk-btn mt-4 w-full py-4 text-xl" data-testid="raid-solo-start">{withRo(hero.name)} 연습 시작</button>
        <button onClick={onQuit} className="mt-4 text-sm font-bold text-white/60">← 돌아가기</button>
      </div>
    </div>
  )
}
