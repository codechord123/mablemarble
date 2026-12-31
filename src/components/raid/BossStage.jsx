import { useEffect, useState } from 'react'
import { Boss, Bubble, HpBar } from './raidUi.jsx'
import Boss3D from './Boss3D.jsx'
import { RoomArt } from '../../raid/raidArt.jsx'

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
// three: 3D 장면(없으면 미리 뽑아 둔 그림 — 보스 그림 뒤에 던전 그림을 깐다) · state: idle·rage·hit·laugh·down·away · intro: 보스가 나타나는 장면
// mood: 보스의 큰 기술 — cast(준비한다)·grog(비틀거린다) · moodColor: 기술의 색 · top: 무대 위쪽에 띄울 것(기술 알림) · note: 그 아래에 잠깐 띄울 것(합동 공격)
export default function BossStage({ three, boss, order, right, hp, state = 'idle', artKey, bossEl, intro = '', badge = null, over = null, mood = null, moodColor = null, top = null, note = null, children }) {
  const frac = boss.maxHp ? hp / boss.maxHp : 1
  const calm = state === 'down' || state === 'away' || !!intro
  return (
    <section className="flex min-h-0 flex-col rk-panel p-3" data-testid="raid-stage">
      <div className="flex items-center gap-3">
        <div className="rk-bossname min-w-0 flex-1 truncate text-3xl">{boss.name} <span className="font-sans text-base font-bold text-white/50">{order}</span></div>
        {right}
      </div>
      <HpBar hp={hp} maxHp={boss.maxHp} className="mt-1.5 h-7 shrink-0 text-base" />
      <div className="relative mt-2.5 min-h-0 flex-1 overflow-hidden rounded-2xl bg-gradient-to-b from-[#2a1f55]/60 to-[#0d0920]/80">
        {three ? (
          <>
            <Boss3D api={three} boss={boss} scene={intro ? 'intro' : 'stage'} state={state === 'hit' ? 'idle' : state} frac={frac} mood={mood} moodColor={moodColor} />
            <div ref={bossEl} className="pointer-events-none absolute left-1/2 top-[46%] h-24 w-24 -translate-x-1/2 -translate-y-1/2" />
          </>
        ) : (
          <div className="absolute inset-0 grid place-items-center">
            <RoomArt />
            <div className={`raid-aura ${state === 'rage' ? 'raid-aura-rage' : ''}`} />
            <div ref={bossEl} className="relative">
              <Boss key={mood && !calm ? mood : artKey} boss={boss} state={mood && !calm ? mood : state} color={moodColor} className={`text-[min(26vw,44vh)] ${intro ? 'raid-intro-boss' : ''}`} />
            </div>
          </div>
        )}
        {intro && <Bubble text={intro} />}
        {(top || note) && (
          <div className="absolute inset-x-2 top-2 z-[3] flex flex-col items-center gap-1.5">
            {top && <div className="w-full">{top}</div>}
            {note}
          </div>
        )}
        {badge && <div className="rk-chip rk-chip-gold absolute bottom-2 right-3 z-[2] px-3 py-1 text-sm font-black">{badge}</div>}
        {over}
      </div>
      {children}
    </section>
  )
}
