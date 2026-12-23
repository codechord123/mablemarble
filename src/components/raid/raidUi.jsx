import { useEffect, useMemo, useState } from 'react'

// 보스전 공용 — 남은 시간, 보스 모습, 체력 막대

// 남은 초 — 진행 화면은 방 문서의 시작 시각(startAt)부터, 학생 기기는 문제가 도착한 순간부터 잰다
// (기기마다 시계가 달라도 어긋나지 않게).
export function useRemaining(key, secs, running, startAt = null) {
  // eslint-disable-next-line react-hooks/exhaustive-deps
  const base = useMemo(() => startAt || Date.now(), [key])
  const [now, setNow] = useState(Date.now())
  useEffect(() => {
    if (!running) return
    setNow(Date.now())
    const t = setInterval(() => setNow(Date.now()), 200)
    return () => clearInterval(t)
  }, [running, key])
  // now는 최대 0.2초 늦다(문제가 막 바뀐 렌더에서는 앞 문제 때의 값) — 시작 시각보다 이르면 아직 0초 지난 것으로 본다
  const left = Math.max(0, Math.min(secs, secs - (Math.max(now, base) - base) / 1000))
  return { left, frac: secs ? left / secs : 0 }
}

export function HpBar({ hp, maxHp, className = '' }) {
  const pct = maxHp ? Math.max(0, Math.min(100, (hp / maxHp) * 100)) : 0
  const color = pct > 50 ? '#22c55e' : pct > 20 ? '#f59e0b' : '#ef4444'
  return (
    <div className={`relative overflow-hidden rounded-full bg-black/40 ring-2 ring-white/20 ${className}`}>
      <div className="h-full rounded-full transition-[width] duration-700 ease-out" style={{ width: `${pct}%`, background: color }} />
      <div className="absolute inset-0 grid place-items-center text-[0.7em] font-black tabular-nums text-white drop-shadow">
        {Math.max(0, hp)} / {maxHp}
      </div>
    </div>
  )
}

// 보스 — 그림 글자를 크게. state: idle(둥실) · hit(맞음) · down(쓰러짐) · away(도망)
export function Boss({ emoji, state = 'idle', className = '' }) {
  return (
    <div className={`raid-boss raid-boss-${state} select-none leading-none ${className}`} aria-hidden="true">
      {emoji}
    </div>
  )
}

// 보스 진행 표시 — 잡은 보스 ✔, 도망간 보스 ✖, 지금 보스 ●
export function BossDots({ count, log = [], current }) {
  return (
    <span className="inline-flex items-center gap-1">
      {Array.from({ length: count }, (_, i) => {
        const done = log[i]
        return (
          <span
            key={i}
            className={`grid h-6 w-6 place-items-center rounded-full text-xs font-black ${
              done ? (done.defeated ? 'bg-emerald-500 text-white' : 'bg-white/15 text-white/50') : i === current ? 'bg-amber-400 text-amber-950' : 'bg-white/10 text-white/40'
            }`}
          >
            {done ? (done.defeated ? '✔' : '✖') : i + 1}
          </span>
        )
      })}
    </span>
  )
}

export const medal = (r) => (r === 1 ? '🥇' : r === 2 ? '🥈' : r === 3 ? '🥉' : `${r}등`)
export const stars = (n) => '★'.repeat(n) + '☆'.repeat(Math.max(0, 3 - n))
