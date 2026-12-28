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

// ─── 보스 전리품 ─── 보스를 쓰러뜨리면, 그 보스를 한 번이라도 때린 친구는 모두 보물 상자를 받는다(보너스 포인트).
// 상자는 세 가지. 많이 때린 친구만 받는 상이 아니라 운이 섞여 있어서, 천천히 푸는 친구도 황금 상자가 나올 수 있다.
export const LOOT = [
  { id: 'wood', name: '나무 상자', pts: 2 },
  { id: 'silver', name: '은 상자', pts: 4 },
  { id: 'gold', name: '황금 상자', pts: 8 },
]
function lootRoll(text) {
  let h = 2166136261
  for (const ch of String(text)) h = Math.imul(h ^ ch.codePointAt(0), 16777619)
  // 이름이 한 글자만 다른 친구들의 운이 한쪽으로 몰리지 않게 한 번 더 섞는다
  h ^= h >>> 16
  h = Math.imul(h, 0x85ebca6b)
  h ^= h >>> 13
  h = Math.imul(h, 0xc2b2ae35)
  h ^= h >>> 16
  return (h >>> 0) % 100
}
// room: 방을 만든 시각(판마다 운이 달라지게) · pid: 누구 · bossIndex: 몇 번째 보스 · damage: 그 보스에게 내가 준 피해
// rank: 그 보스의 피해 순위(3등 안이면 적어도 은 상자) · final: 최종·숨은 보스(한 단계 좋은 상자)
// 같은 학생·같은 보스면 언제나 같은 상자다(새로고침해도 바뀌지 않는다). 때리지 않았으면 null
export function bossLoot({ room = '', pid, bossIndex, damage, rank = 0, final = false }) {
  if (!(damage > 0)) return null
  const roll = lootRoll(`${room}:${pid}:${bossIndex}`)
  let tier = roll < 60 ? 0 : roll < 90 ? 1 : 2
  if (rank >= 1 && rank <= 3) tier = Math.max(tier, 1)
  if (final) tier = Math.min(LOOT.length - 1, tier + 1)
  return { ...LOOT[tier], tier }
}
// 상자를 내 기록에 넣는다 — lt: { 보스 번호: 받은 포인트 }. 이미 받은 보스면 그대로 돌려준다(두 번 받지 않는다).
export const lootClaimed = (stats, bossIndex) => stats?.lt?.[String(bossIndex)] != null
export function claimLoot(stats, bossIndex, loot) {
  if (!loot || lootClaimed(stats, bossIndex)) return stats
  return { ...stats, pt: whole(stats?.pt) + loot.pts, lt: { ...(stats?.lt || {}), [String(bossIndex)]: loot.pts } }
}
// TV — 이 보스에서 상자를 받는 친구들. 돌려주는 것: { n 받는 사람 수, gold 황금 상자 수, by: { 학생 id: tier } }
export function lootSummary(players, { room = '', bossIndex, top = [], final = false }) {
  const by = {}
  let gold = 0
  for (const p of players) {
    const loot = bossLoot({ room, pid: p.id, bossIndex, damage: p.bd?.[String(bossIndex)] || 0, rank: top.find((x) => x.id === p.id)?.rank || 0, final })
    if (!loot) continue
    by[p.id] = loot.tier
    if (loot.tier === LOOT.length - 1) gold++
  }
  return { n: Object.keys(by).length, gold, by }
}
