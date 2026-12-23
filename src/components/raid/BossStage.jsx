import { useEffect, useState } from 'react'
import { Boss, Bubble, HpBar } from './raidUi.jsx'
import Boss3D from './Boss3D.jsx'

// 화면이 넓은지(보스와 문제를 나란히 놓을 수 있는지)
const WIDE = '(min-width: 1024px)'
export function useWide() {
  const [wide, setWide] = useState(() => !!window.matchMedia?.(WIDE).matches)
  useEffect(() => {
    const m = window.matchMedia?.(WIDE)
    if (!m) return
    const on = () => setWide(m.matches)
    m.addEventListener?.('change', on)
    return () => m.removeEventListener?.('change', on)
  }, [])
  return wide
}

// 넓은 학생 화면의 왼쪽 칸 — 큰 보스. 내 공격이 bossEl로 날아간다.
// three: 3D 장면(없으면 픽셀 그림) · state: idle·rage·hit·laugh·down·away · intro: 보스가 나타나는 장면
export default function BossStage({ three, boss, order, right, hp, state = 'idle', artKey, bossEl, intro = '', badge = null, over = null, children }) {
  const frac = boss.maxHp ? hp / boss.maxHp : 1
  return (
    <section className="flex min-h-0 flex-col rounded-3xl bg-black/30 p-3" data-testid="raid-stage">
      <div className="flex items-center gap-3">
        <div className="min-w-0 flex-1 truncate text-2xl font-black">{boss.name} <span className="text-base font-bold text-white/50">{order}</span></div>
        {right}
      </div>
      <HpBar hp={hp} maxHp={boss.maxHp} className="mt-1.5 h-7 shrink-0 text-base" />
      <div className="relative mt-2 min-h-0 flex-1 overflow-hidden rounded-2xl bg-gradient-to-b from-[#2a1f55]/60 to-[#0d0920]/80">
        {three ? (
          <>
            <Boss3D api={three} boss={boss} scene={intro ? 'intro' : 'stage'} state={state === 'hit' ? 'idle' : state} frac={frac} />
            <div ref={bossEl} className="pointer-events-none absolute left-1/2 top-[46%] h-24 w-24 -translate-x-1/2 -translate-y-1/2" />
          </>
        ) : (
          <div className="absolute inset-0 grid place-items-center">
            <div className={`raid-aura ${state === 'rage' ? 'raid-aura-rage' : ''}`} />
            <div ref={bossEl} className="relative">
              <Boss key={artKey} boss={boss} state={state} className={`text-[min(26vw,44vh)] ${intro ? 'raid-intro-boss' : ''}`} />
            </div>
          </div>
        )}
        {intro && <Bubble text={intro} />}
        {badge && <div className="absolute bottom-2 right-3 rounded-full bg-black/45 px-3 py-1 text-sm font-black text-amber-200">{badge}</div>}
        {over}
      </div>
      {children}
    </section>
  )
}
