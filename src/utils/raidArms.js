// 보스전 포인트와 무기 — 셈만 한다(저장은 account/progress.js, 화면은 components/raid/WeaponShop.jsx).
// arms: { pts 지금 가진 포인트, got 지금까지 모은 포인트, own 산 무기 id 목록 }
// 로그인한 학생은 계정 기록(boomarble_progress)의 arms 칸에 남는다. 다른 기록은 건드리지 않는다.
// 로그인하지 않은 친구는 그 판의 내 기록(pt 모은 포인트, own 산 무기)으로만 센다.
import { weaponById } from '../data/raidWeapons.js'

const whole = (n) => Math.max(0, Math.floor(Number(n) || 0))
export function safeArms(a) {
  return { pts: whole(a?.pts), got: whole(a?.got), own: Array.isArray(a?.own) ? [...new Set(a.own.filter((id) => typeof id === 'string'))] : [] }
}
export function earnPoints(arms, n) {
  const a = safeArms(arms)
  return { ...a, pts: a.pts + whole(n), got: a.got + whole(n) }
}
// 사기 — 돌려주는 것: { ok, arms, why }. 이미 가진 무기는 값을 다시 받지 않는다.
export function buyArm(arms, id) {
  const a = safeArms(arms)
  const w = weaponById(id)
  if (!w) return { ok: false, arms: a, why: 'none' }
  if (a.own.includes(id)) return { ok: true, arms: a, why: 'had' }
  if (a.pts < w.price) return { ok: false, arms: a, why: 'short' }
  return { ok: true, arms: { ...a, pts: a.pts - w.price, own: [...a.own, id] }, why: '' }
}
// 로그인하지 않은 친구의 지갑 — 이번 판의 기록에서
export function guestArms(stats) {
  const { own } = safeArms(stats)
  const spent = own.reduce((n, id) => n + (weaponById(id)?.price || 0), 0)
  return { pts: Math.max(0, whole(stats?.pt) - spent), got: whole(stats?.pt), own }
}
