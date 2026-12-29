import { useState } from 'react'
import { BUNDLED_SETS, isMixId, mixParts } from '../../data/bundledSets.js'
import { useQuestionStore } from '../../stores/questionStore.js'
import { sfx } from '../../utils/sounds.js'
import { pickRaidQuestions, planRushBosses } from '../../utils/bossRaid.js'
import { makeMore } from '../../utils/moreQuestions.js'
import { recallName, rememberName } from '../../raid/raidStore.js'
import { HEROES, heroById } from '../../data/raidHeroes.js'
import { pendingPoints } from '../../raid/raidNotes.js'
import { Ico } from '../../raid/raidArt.jsx'
import { HeroPicker } from './raidUi.jsx'
import { HERO_KEY, recallHero } from './RaidPlayer.jsx'

// 혼자 연습·친구 방이 함께 쓰는 '고르는 화면' — 단원·시간·이름·캐릭터를 고르고, 고른 것으로 한 판의 문제와 보스 차례를 만든다.
export const PLAY_SETS = BUNDLED_SETS.filter((s) => s.id !== 'bundled:sample-mixed')
export const PLAY_TIMES = [300, 600, 900]
export const PLAY_POOL = 150 // 한 판에 싣는 문제 수 — 한 명이 15분에 많아야 100문제쯤 푼다(학생마다 차례가 다르다)

export const readJson = (key) => {
  try {
    return JSON.parse(localStorage.getItem(key) || 'null') || {}
  } catch {
    return {}
  }
}
export const writeJson = (key, value) => {
  try {
    localStorage.setItem(key, JSON.stringify(value))
  } catch {
    /* 못 남겨도 괜찮다 */
  }
}

function firstUnits(setupKey) {
  const saved = readJson(setupKey).units
  const last = useQuestionStore.getState().selectedSetId
  const ids = Array.isArray(saved) && saved.length ? saved : isMixId(last) ? mixParts(last).map((s) => s.id) : [last]
  const ok = ids.filter((id) => PLAY_SETS.some((s) => s.id === id))
  return ok.length ? ok : [PLAY_SETS[0].id]
}

// setupKey: 지난번에 고른 것을 남기는 곳 { units, secs }
export function usePlaySetup(setupKey, me) {
  const [unitIds, setUnitIds] = useState(() => firstUnits(setupKey))
  const [secs, setSecs] = useState(() => (PLAY_TIMES.includes(readJson(setupKey).secs) ? readJson(setupKey).secs : PLAY_TIMES[0]))
  const [name, setName] = useState(() => recallName())
  const [heroId, setHeroId] = useState(recallHero)
  const myName = (me?.name || me?.username || name).trim().slice(0, 10)
  const hero = heroById(heroId) || HEROES[0]
  const toggle = (id) => setUnitIds((cur) => (cur.includes(id) ? cur.filter((x) => x !== id) : PLAY_SETS.filter((s) => [...cur, id].includes(s.id)).map((s) => s.id)))
  // 고른 것을 기억한다 — 다음에도 같은 것으로 시작하게
  const remember = () => {
    writeJson(setupKey, { units: unitIds, secs })
    if (!me) rememberName(myName)
    try {
      localStorage.setItem(HERO_KEY, hero.id)
    } catch {
      /* 기억 못 해도 괜찮다 */
    }
  }
  // 고른 단원으로 한 판의 문제와 보스 차례를 만든다. 못 만들면 { error }
  const build = () => {
    if (!unitIds.length) return { error: '단원을 하나 이상 골라 주세요.' }
    if (!myName) return { error: '이름을 써 주세요.' }
    const seed = (Date.now() % 1000000) + 1
    // 수학 단원은 숫자를 바꾼 문제를 더해 제 몫(share)을 채운다 — 같은 문제만 돌지 않게
    const share = Math.ceil(PLAY_POOL / unitIds.length)
    const sets = PLAY_SETS.filter((s) => unitIds.includes(s.id)).map((s) => ({ name: s.name, questions: [...s.questions, ...makeMore(s.id, share - s.questions.length, seed, s.questions)] }))
    const questions = pickRaidQuestions({ sets, count: PLAY_POOL, seed })
    if (questions.length < 9) return { error: '문제가 너무 적어요. 단원을 더 골라 주세요.' }
    return { questions, bosses: planRushBosses(seed) }
  }
  return { unitIds, toggle, secs, setSecs, name, setName, heroId, setHeroId, myName, hero, remember, build }
}

const chip = (on) => `rounded-full px-3.5 py-2 text-sm font-extrabold transition ${on ? 'bg-amber-400 text-amber-950 shadow' : 'bg-white/10 text-white/80 hover:bg-white/20'}`

// setup: usePlaySetup이 돌려준 것. arms: 내 포인트와 무기(로그인한 학생만). timeNote: 시간 줄 오른쪽에 붙이는 말(내 최고 기록 같은 것)
export function PlaySetupFields({ setup, me, arms, timeLabel = '시간', timeNote = null }) {
  const { unitIds, toggle, secs, setSecs, name, setName, heroId, setHeroId } = setup
  return (
    <>
      <div className="mt-4 rounded-3xl bg-white/10 p-4 text-left">
        <div className="text-sm font-extrabold text-amber-200">단원 <span className="font-bold text-white/60">(여러 개 고르면 섞여 나와요)</span></div>
        <div className="mt-2 flex flex-wrap gap-1.5" data-testid="raid-play-units">
          {PLAY_SETS.map((s) => (
            <button key={s.id} onClick={() => toggle(s.id)} aria-pressed={unitIds.includes(s.id)} className={chip(unitIds.includes(s.id))}>
              {s.name}
            </button>
          ))}
        </div>
        <div className="mt-4 text-sm font-extrabold text-amber-200">시간 <span className="font-bold text-white/60">(끝날 때까지 보스가 계속 나와요)</span></div>
        <div className="mt-2 flex flex-wrap items-center gap-1.5" role="radiogroup" aria-label={timeLabel}>
          {PLAY_TIMES.map((n) => (
            <button key={n} role="radio" aria-checked={secs === n} className={chip(secs === n)} onClick={() => setSecs(n)}>{n / 60}분</button>
          ))}
          {timeNote}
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
    </>
  )
}
