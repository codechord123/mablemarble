import { useRef, useState } from 'react'
import { weaponsOf, bestWeapon, powerText, withEul } from '../../data/raidWeapons.js'
import { WeaponArt, Ico } from '../../raid/raidArt.jsx'
import { raidSfx } from '../../raid/raidAudio.js'
import { spark, popText, buzz } from '../../raid/raidFx.js'

// 무기 상점(학생 기기) — 보스와 보스 사이, 대기실, 끝난 뒤에 열린다. 문제를 푸는 동안에는 열리지 않는다.
// arms: { pts, own }(아직 못 불러왔으면 null) · onBuy(id): 사기 → { ok, why } · guest: 로그인하지 않았는지
export default function WeaponShop({ hero, arms, state = '', guest = false, onBuy, onReload, note = '' }) {
  const [busy, setBusy] = useState(null)
  const lock = useRef(false) // 빠르게 두 번 눌러도 한 번만
  const [msg, setMsg] = useState(null) // { ok, text }
  const cards = useRef({})
  const list = weaponsOf(hero.id)
  const held = bestWeapon(arms?.own, hero.id)

  async function buy(w) {
    if (lock.current) return
    lock.current = true
    setBusy(w.id)
    setMsg(null)
    try {
      const r = await onBuy(w.id)
      if (r?.ok) {
        setMsg({ ok: true, text: `${withEul(w.name)} 들었어요! ${powerText(w)}` })
        raidSfx.special()
        buzz(90)
        spark(cards.current[w.id], { size: 220, color: hero.color })
        popText(cards.current[w.id], '새 무기!', { size: 34, rise: 60, color: '#fde047' })
      } else setMsg({ ok: false, text: '포인트가 조금 모자라요. 문제를 더 맞히면 살 수 있어요.' })
    } catch {
      setMsg({ ok: false, text: '📡 인터넷이 느려서 아직 못 샀어요. 포인트는 그대로예요. 한 번 더 눌러 주세요.' })
    } finally {
      lock.current = false
      setBusy(null)
    }
  }

  return (
    <section className="w-full rounded-3xl bg-[#241b4d] p-3 text-left ring-1 ring-white/15" data-testid="raid-shop">
      <div className="flex items-center gap-2 px-1">
        <h3 className="text-lg font-black text-amber-200 sm:text-xl"><Ico name="chest" /> 무기 상점</h3>
        <span className="ml-auto rounded-full bg-amber-300 px-3 py-1 text-base font-black text-amber-950" data-testid="raid-points"><Ico name="coin" /> {arms ? arms.pts : '…'}</span>
      </div>
      {!arms && (
        <p className="mt-2 rounded-2xl bg-white/10 px-3 py-3 text-center text-sm font-bold text-white/80">
          {state === 'fail' ? '📡 포인트를 불러오지 못했어요. 모은 포인트는 그대로 있어요.' : '포인트를 불러오는 중…'}
          {state === 'fail' && <button onClick={onReload} className="ml-2 rounded-full bg-white/20 px-3 py-1 font-black">다시</button>}
        </p>
      )}
      {arms && (
        <ul className="mt-2 grid gap-2 sm:grid-cols-3">
          {list.map((w) => {
            const mine = arms.own.includes(w.id)
            const weaker = !mine && held && held.tier > w.tier
            const short = Math.max(0, w.price - arms.pts)
            return (
              <li
                key={w.id}
                ref={(el) => (cards.current[w.id] = el)}
                className={`flex items-center gap-3 rounded-2xl px-3 py-2 sm:flex-col sm:gap-1 sm:py-3 sm:text-center ${held?.id === w.id ? 'bg-amber-300/20 ring-2 ring-amber-300' : 'bg-black/25'}`}
                data-testid={`raid-arm-${w.tier}`}
              >
                <span className={`text-4xl leading-none sm:text-5xl ${weaker ? 'opacity-50' : ''}`}><WeaponArt w={w} scale={1.15} /></span>
                <span className="min-w-0 flex-1">
                  <span className="block text-base font-black leading-tight text-white break-keep">{w.name}</span>
                  <span className="block text-xs font-bold text-white/75 break-keep">{powerText(w)}</span>
                </span>
                {mine ? (
                  <span className="shrink-0 rounded-xl bg-white/10 px-3 py-2 text-sm font-black text-amber-200">{held.id === w.id ? '✔ 들고 있어요' : '가지고 있어요'}</span>
                ) : weaker ? (
                  <span className="shrink-0 px-1 py-2 text-xs font-bold text-white/60">지금 무기가 더 세요</span>
                ) : (
                  <button
                    type="button"
                    onClick={() => buy(w)}
                    disabled={short > 0 || !!busy}
                    className={`min-w-[6.5rem] shrink-0 rounded-xl px-3 py-2 text-sm font-black transition active:scale-95 ${short > 0 ? 'rk-ghost text-white/70' : 'rk-btn'}`}
                  >
                    {busy === w.id ? '사는 중…' : short > 0 ? <><Ico name="coin" /> {w.price} · {short}점 더</> : <><Ico name="coin" /> {w.price} 사기</>}
                  </button>
                )}
              </li>
            )
          })}
        </ul>
      )}
      {msg && <p className={`raid-pop mt-2 rounded-2xl px-3 py-2 text-center text-sm font-black ${msg.ok ? 'bg-emerald-500/30 text-emerald-100' : 'bg-rose-500/25 text-rose-100'}`} role="status" data-testid="raid-shop-msg">{msg.text}</p>}
      <p className="mt-2 px-1 text-center text-xs font-bold leading-relaxed text-white/65 break-keep">
        {guest ? '지금은 이번 보스전에서만 쓸 수 있어요. 부르마블에 로그인하고 들어오면 포인트와 무기가 계속 남아요.' : '포인트와 무기는 다음 보스전에도 남아요. 무기는 캐릭터마다 따로예요.'}
        {note && <span className="block">{note}</span>}
      </p>
    </section>
  )
}

// 들고 있는 무기와 충전 — 점이 다 차는 순간의 정답이 공격 +1
export function WeaponCharge({ weapon, right = 0 }) {
  if (!weapon) return null
  const on = right % weapon.every
  return (
    <span className="inline-flex items-center gap-1 align-middle" role="img" aria-label={`${weapon.name}, ${weapon.every - on}번 더 맞히면 공격 +1`} data-testid="raid-weapon">
      <WeaponArt w={weapon} scale={1.5} />
      {Array.from({ length: weapon.every }, (_, i) => (
        <span key={i} className={`h-2 w-2 rounded-full ${i < on ? 'bg-amber-300' : 'bg-white/25'}`} />
      ))}
    </span>
  )
}
