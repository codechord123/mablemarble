import { useEffect, useRef, useState } from 'react'
import { DEFAULT_HERO, ROLES, ROLE_ORDER, roleOf } from '../../data/raidHeroes.js'
import { BossArt, HeroArt, Ico } from '../../raid/raidArt.jsx'
import { raidSfx } from '../../raid/raidAudio.js'
import { GROG_MULT } from '../../utils/raidMoves.js'
import { LOOT } from '../../utils/raidArms.js'
import { WEAPON_TIERS } from '../../data/raidWeapons.js'
import { TUT_QUESTIONS, TUT_STEPS, TUT_HP, TUT_ENERGY, TUT_HITS, TUT_GAUGE, tutInit, tutAnswer, tutFriend, tutSkill, tutCleared, tutNext, tutBack, tutMarkSeen } from '../../utils/raidTutorial.js'
import { HpBar, Life, RoleTag } from './raidUi.jsx'

// 보스전 연습(튜토리얼) — 대기실에서 연다. 쉬운 문제를 직접 눌러 보며 게임 방법을 익힌다.
// 학생 기기: 내 캐릭터와 역할로 연습한다. TV(tv): 선생님이 눌러 가며 반 전체에 보여 준다.
// 이 기기 안에서만 돌아간다 — 서버에는 아무것도 적지 않는다.
const DUMMY = { art: 'slime_venom', name: '연습용 슬라임', emoji: '🟢', tier: 1 }
const TONES = ['bg-rose-500', 'bg-sky-500', 'bg-emerald-500']

export default function RaidTutorial({ hero = null, self = null, tv = false, onClose }) {
  const h = hero || DEFAULT_HERO
  const role = roleOf(h)
  const me = self || { hero: h.id, avatar: h.emoji, name: h.name }
  const [s, setS] = useState(tutInit)
  const [picked, setPicked] = useState(null) // 방금 누른 보기
  const [hit, setHit] = useState(0)
  const busy = useRef(false)
  const step = TUT_STEPS[s.step]
  const q = TUT_QUESTIONS[s.qi % TUT_QUESTIONS.length]
  const cleared = tutCleared(s)
  const playing = ['attack', 'skill', 'move'].includes(step.id)
  const last = step.id === 'done'

  // 친구들이 기술을 막는 것을 돕는다 — 내가 한 번 맞히면 조금 뒤에 게이지가 마저 찬다
  useEffect(() => {
    if (!s.cast || s.gauge <= 0) return
    const t = setTimeout(() => setS((x) => tutFriend(x)), 900)
    return () => clearTimeout(t)
  }, [s.cast, s.gauge])
  useEffect(() => {
    if (s.grog) raidSfx.block(true)
  }, [s.grog])
  useEffect(() => {
    if (last) tutMarkSeen()
  }, [last])
  // 화살표 키로 넘긴다(TV에서 편하게)
  const keyRef = useRef(null)
  keyRef.current = (e) => {
    if (e.key === 'Escape') onClose()
    else if (e.key === 'ArrowRight' && cleared) go(1)
    else if (e.key === 'ArrowLeft') go(-1)
  }
  useEffect(() => {
    const on = (e) => keyRef.current(e)
    window.addEventListener('keydown', on)
    return () => window.removeEventListener('keydown', on)
  }, [])

  function go(d) {
    setPicked(null)
    busy.current = false
    setS((x) => (d > 0 ? tutNext(x) : tutBack(x)))
  }
  function answer(i) {
    if (busy.current || !playing || (cleared && step.id !== 'move')) return
    const ok = i === q.answer
    busy.current = true
    setPicked(i)
    if (ok) {
      raidSfx.correct()
      setTimeout(() => raidSfx.hit(s.grog), 180)
      setHit((k) => k + 1)
    } else raidSfx.wrong()
    const was = s
    setS((x) => tutAnswer(x, ok))
    if (ok && was.energy + 1 >= TUT_ENERGY && was.energy < TUT_ENERGY) setTimeout(() => raidSfx.ready(), 350)
    setTimeout(
      () => {
        busy.current = false
        setPicked(null)
      },
      ok ? 700 : 1400,
    )
  }
  function skill() {
    if (s.energy < TUT_ENERGY) return
    raidSfx.special()
    setTimeout(() => raidSfx.hit(true), 250)
    setHit((k) => k + 1)
    setS((x) => tutSkill(x))
  }

  const big = tv ? 'text-2xl' : 'text-base'
  const card = 'rk-panel-flat p-3 text-left'
  return (
    <div className="raid-bg fixed inset-0 z-[60] flex flex-col overflow-y-auto text-white" data-testid="raid-tutorial" data-step={step.id}>
      <div className={`mx-auto flex w-full flex-1 flex-col px-3 py-3 ${tv ? 'max-w-6xl' : 'max-w-3xl'}`}>
        {/* 머리 — 몇 번째 단계인지 */}
        <div className="flex items-center gap-2">
          <span className={`rk-display ${tv ? 'text-3xl' : 'text-xl'} text-amber-200`}>🎓 보스전 연습</span>
          <span className="flex flex-1 items-center justify-center gap-1.5" aria-label={`${s.step + 1} / ${TUT_STEPS.length}`}>
            {TUT_STEPS.map((x, i) => (
              <span key={x.id} className={`h-2 rounded-full transition-all ${i === s.step ? 'w-7 bg-amber-300' : i < s.step ? 'w-2 bg-amber-300/70' : 'w-2 bg-white/25'}`} />
            ))}
          </span>
          <button onClick={onClose} className={`rounded-full bg-white/15 px-3 py-1 font-black ${tv ? 'text-lg' : 'text-sm'}`} data-testid="raid-tut-close">닫기 ✕</button>
        </div>

        <h2 className={`rk-display mt-3 text-center ${tv ? 'text-5xl' : 'text-3xl'}`} data-testid="raid-tut-title">
          <span className="mr-2 text-amber-300">{s.step + 1}.</span>
          {step.title}
        </h2>

        {/* ── 직접 해 보는 단계: 공격 · 스킬 · 큰 기술 ── */}
        {playing && (
          <div className={`mt-3 grid flex-1 content-start gap-3 ${tv ? 'lg:grid-cols-2' : 'sm:grid-cols-2'}`}>
            <div className="rk-panel p-3">
              <div className="flex items-center justify-between gap-2">
                <span className={`rk-bossname ${tv ? 'text-2xl' : 'text-lg'}`}>{DUMMY.name}</span>
                <Life n={3} />
              </div>
              <HpBar hp={s.hp} maxHp={TUT_HP} className={`mt-1.5 ${tv ? 'h-9 text-xl' : 'h-6 text-sm'}`} />
              <div className="relative grid place-items-center py-2">
                <div key={hit} className={`${hit ? 'raid-boss-hit' : 'raid-boss-idle'} leading-none ${tv ? 'text-[13rem]' : 'text-[7rem]'} ${s.grog ? 'rotate-12 opacity-80' : ''}`}>
                  <BossArt boss={DUMMY} />
                </div>
                {s.last?.ok && <span key={`d${hit}`} className="raid-pop absolute right-[18%] top-2 text-4xl font-black text-amber-300" data-testid="raid-tut-dmg">−{s.last.damage}</span>}
                {s.grog && <span className="rk-grog-tag absolute left-3 top-2 text-lg" data-testid="raid-tut-grog">그로기 {GROG_MULT}배</span>}
              </div>
              {step.id === 'move' && (
                <div className={`rounded-2xl border-2 px-3 py-2 ${s.grog ? 'border-amber-300 bg-amber-400/20' : 'border-violet-300 bg-violet-500/25'}`} data-testid="raid-tut-move" data-state={s.grog ? 'grog' : 'cast'}>
                  <p className={`font-black ${tv ? 'text-2xl' : 'text-base'}`}>
                    {s.grog ? '막았다! 보스가 비틀거린다' : (
                      <>
                        ⚠ 산성 웅덩이! <RoleTag role={role} className="mx-1" /> 역할, 막아라!
                      </>
                    )}
                  </p>
                  <div className="relative mt-1.5 h-6 overflow-hidden rounded-full bg-black/45">
                    <div className="h-full rounded-full bg-gradient-to-r from-emerald-400 to-amber-300 transition-all duration-500" style={{ width: `${(s.gauge / TUT_GAUGE) * 100}%` }} />
                    <span className="absolute inset-0 grid place-items-center text-xs font-black" data-testid="raid-tut-gauge">막기 {s.gauge} / {TUT_GAUGE}</span>
                  </div>
                </div>
              )}
              {/* 에너지와 스킬 */}
              <div className="mt-2 flex items-stretch gap-2">
                <div className="flex flex-1 items-center gap-1 rounded-2xl bg-black/30 px-3 py-2" data-testid="raid-tut-energy" data-e={s.energy}>
                  <HeroArt p={me} scale={1.6} />
                  {Array.from({ length: TUT_ENERGY }, (_, i) => (
                    <span key={i} className={`h-3 flex-1 rounded-full transition ${i < s.energy ? 'bg-amber-300 shadow-[0_0_8px_#fde047]' : 'bg-white/15'}`} />
                  ))}
                </div>
                <button onClick={skill} disabled={s.energy < TUT_ENERGY} className={`shrink-0 rounded-2xl px-4 font-black transition active:scale-95 ${s.energy >= TUT_ENERGY ? 'raid-skill-on bg-amber-500 text-white shadow-lg' : 'bg-white/10 text-white/45'} ${tv ? 'text-xl' : 'text-sm'}`} data-testid="raid-tut-skill">
                  {h.special}
                  <span className="block text-xs font-bold opacity-90">{s.energy >= TUT_ENERGY ? '눌러서 쓰기!' : `${s.energy} / ${TUT_ENERGY}`}</span>
                </button>
              </div>
            </div>

            <div className="flex flex-col gap-2">
              <div className={`rounded-2xl bg-amber-300 px-4 py-3 font-black text-[#1b1440] ${tv ? 'text-2xl' : 'text-base'}`} data-testid="raid-tut-goal" data-cleared={cleared ? 1 : 0}>
                {cleared ? '✅ 잘했어요! 다음으로 넘어가요' : `👉 ${step.goal}${step.id === 'attack' ? ` (${s.hits} / ${TUT_HITS})` : ''}`}
              </div>
              <ul className={`${card} space-y-1 font-bold text-white/90 ${tv ? 'text-xl' : 'text-sm'}`}>
                {step.id === 'attack' && (
                  <>
                    <li><Ico name="sword" /> 문제는 각자 기기에 나와요. 내 속도로 풀어요</li>
                    <li><Ico name="scroll" /> 틀리면 풀이를 보고 잠깐 쉬어요(4초 → 8초 → 12초)</li>
                  </>
                )}
                {step.id === 'skill' && (
                  <>
                    <li><Ico name="gem" /> 맞히면 에너지 1칸, 3번 연속이면 1칸 더</li>
                    <li><Ico name="star" /> {TUT_ENERGY}칸이 차면 스킬 <b className="text-amber-200">{h.special}</b> — {h.skill?.text}</li>
                  </>
                )}
                {step.id === 'move' && (
                  <>
                    <li><Ico name="skull" /> 보스가 큰 기술을 준비하면 다 같이 맞혀서 막아요</li>
                    <li><Ico name="shield" /> 불린 역할이 맞히면 3점, 다른 역할은 1점</li>
                    <li><Ico name="star" /> 막으면 보스가 비틀거려요 — 피해 {GROG_MULT}배!</li>
                  </>
                )}
              </ul>
              {(!cleared || (step.id === 'move' && !s.grogHit)) && (
                <div className="rk-panel p-3" data-testid="raid-tut-question">
                  <p className={`rounded-xl bg-white px-3 py-2 text-center font-black text-[#1b1440] ${tv ? 'text-4xl' : 'text-2xl'}`}>{q.q}</p>
                  <div className="mt-2 grid grid-cols-3 gap-2">
                    {q.choices.map((c, i) => (
                      <button key={`${s.qi}:${i}`} onClick={() => answer(i)} className={`rk-choice rounded-2xl py-3 font-black text-white ${TONES[i]} ${tv ? 'text-4xl' : 'text-2xl'} ${picked === i ? 'ring-4 ring-inset ring-white' : ''}`} data-testid="raid-tut-choice" data-right={i === q.answer ? 1 : 0}>
                        {c}
                      </button>
                    ))}
                  </div>
                </div>
              )}
              {s.last && (
                <p className={`raid-pop rounded-2xl px-4 py-2 text-center font-black ${s.last.ok ? 'bg-emerald-500/30 text-emerald-100' : 'bg-rose-500/30 text-rose-100'} ${big}`} data-testid="raid-tut-note">
                  {s.last.ok ? '⭕ ' : '❌ '}
                  {s.last.text}
                  {!s.last.ok && <span className="mt-1 block text-sm font-bold text-white/90"><Ico name="scroll" /> {q.why}</span>}
                </p>
              )}
            </div>
          </div>
        )}

        {/* ── 읽는 단계 ── */}
        {step.id === 'team' && (
          <div className={`mt-4 grid flex-1 content-start gap-3 ${tv ? 'lg:grid-cols-2' : 'sm:grid-cols-2'}`} data-testid="raid-tut-team">
            <div className={card}>
              <p className={`font-black text-amber-200 ${big}`}>역할 4가지</p>
              <ul className={`mt-1 space-y-1 font-bold ${tv ? 'text-xl' : 'text-sm'}`}>
                {ROLE_ORDER.map((r) => (
                  <li key={r} className={r === role.id && !tv ? 'rounded-lg bg-white/15 px-1' : ''}>
                    <RoleTag role={ROLES[r]} className="mr-1" /> {ROLES[r].job}
                    {r === role.id && !tv && <b className="ml-1 text-amber-200">← 나</b>}
                  </li>
                ))}
              </ul>
            </div>
            <div className={card}>
              <p className={`font-black text-amber-200 ${big}`}>공격대 생명 <Life n={3} className="ml-1 align-middle" /></p>
              <p className={`mt-1 font-bold ${tv ? 'text-xl' : 'text-sm'}`}>보스의 기술을 못 막으면 한 칸 줄어요. 0이 되면 보스가 체력을 되찾아요. 치유 역할의 스킬이 생명을 채워요.</p>
            </div>
            <div className={card}>
              <p className={`font-black text-amber-200 ${big}`}>⚡ 합동 공격</p>
              <p className={`mt-1 font-bold ${tv ? 'text-xl' : 'text-sm'}`}>친구들과 같은 때에 스킬을 쓰면 보스에게 추가 피해! TV에 이렇게 떠요.</p>
              <p className="mt-2"><span className="rk-combo text-sm">⚡ 합동 공격 <b>3/5</b> · 2명만 더 스킬!</span></p>
            </div>
            <div className={card}>
              <p className={`font-black text-amber-200 ${big}`}>💤 쓰러진 친구 깨우기</p>
              <p className={`mt-1 font-bold ${tv ? 'text-xl' : 'text-sm'}`}>연달아 틀리면 오래 쉬어요. 그때 치유 역할 친구가 스킬을 쓰면 바로 깨어나요.</p>
            </div>
          </div>
        )}
        {step.id === 'loot' && (
          <div className={`mt-4 grid flex-1 content-start gap-3 ${tv ? 'lg:grid-cols-3' : 'sm:grid-cols-2'}`} data-testid="raid-tut-loot">
            <div className={card}>
              <p className={`font-black text-amber-200 ${big}`}><Ico name="chest" /> 보물 상자</p>
              <p className={`mt-1 font-bold ${tv ? 'text-xl' : 'text-sm'}`}>보스를 쓰러뜨리면 그 보스를 때린 친구 모두가 상자를 받아요.</p>
              <p className={`mt-1 font-black ${tv ? 'text-xl' : 'text-sm'}`}>{LOOT.map((l) => `${l.name} +${l.pts}`).join(' · ')}</p>
            </div>
            <div className={card}>
              <p className={`font-black text-amber-200 ${big}`}><Ico name="coin" /> 포인트와 무기</p>
              <p className={`mt-1 font-bold ${tv ? 'text-xl' : 'text-sm'}`}>맞힐 때마다 포인트! 보스와 보스 사이에 상점이 열려요. 무기는 {WEAPON_TIERS.map((w) => w.price).join(' · ')}점. 무기를 들면 공격이 더 세져요.</p>
            </div>
            <div className={card}>
              <p className={`font-black text-amber-200 ${big}`}><Ico name="crown" /> 끝나면 시상</p>
              <p className={`mt-1 font-bold ${tv ? 'text-xl' : 'text-sm'}`}>공격왕만 있는 게 아니에요. 최고의 방패, 주문 차단왕, 최고의 치유사, 그로기 공격왕, 협동왕도 뽑아요.</p>
            </div>
          </div>
        )}
        {last && (
          <div className="mt-6 flex flex-1 flex-col items-center text-center" data-testid="raid-tut-done">
            <div className="raid-boss-idle text-7xl"><HeroArt p={me} full scale={1.9} /></div>
            {tv ? (
              <p className="mt-3 text-3xl font-black">이제 진짜 보스를 만나러 가요!</p>
            ) : (
              <p className={`mt-3 font-black ${big}`}>
                나는 <RoleTag role={role} className="mx-1" /> 역할 — {role.job}
              </p>
            )}
            <p className={`mt-2 font-bold text-white/75 ${tv ? 'text-xl' : 'text-sm'}`}>맞히면 공격 · 에너지 5칸이면 스킬 · 큰 기술은 다 같이 막기</p>
            <button onClick={onClose} className={`rk-btn mt-5 px-8 py-3 ${tv ? 'text-3xl' : 'text-xl'}`} data-testid="raid-tut-finish">연습 끝! {tv ? '대기실로' : 'TV를 봐요'}</button>
          </div>
        )}

        {/* 앞 · 다음 */}
        {!last && (
          <div className="mt-3 flex items-center justify-between gap-2 pb-2">
            <button onClick={() => go(-1)} disabled={s.step === 0} className={`rounded-2xl bg-white/15 px-5 py-2.5 font-black disabled:opacity-30 ${tv ? 'text-2xl' : 'text-base'}`} data-testid="raid-tut-back">◀ 앞</button>
            {playing && !cleared && <button onClick={() => go(1)} className="text-sm font-bold text-white/45 underline" data-testid="raid-tut-skip">건너뛰기</button>}
            <button onClick={() => go(1)} disabled={!cleared} className={`rk-btn px-7 py-2.5 disabled:opacity-40 ${tv ? 'text-2xl' : 'text-lg'} ${cleared && playing ? 'raid-skill-on' : ''}`} data-testid="raid-tut-next">다음 ▶</button>
          </div>
        )}
      </div>
    </div>
  )
}
