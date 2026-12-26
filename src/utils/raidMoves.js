// 반 전체 보스전 · 레이드 요소 — 보스의 큰 기술과 공격대 생명.
// 문제만 푸는 싸움이 되지 않게, 보스가 가끔 큰 기술을 예고한다. 예고 시간 안에 반이 힘을 모아 게이지를 채우면 막는다.
//   · 기술마다 '주인공 역할'이 있다(내려찍기 → 방어, 주문 → 마법, 독 안개 → 치유, 빈틈 → 공격).
//     주인공 역할이 맞히면 3점, 다른 역할은 1점. 주인공 역할이 그때 스킬을 쓰면 6점 — 에너지를 아껴 두었다 쓰는 맛.
//   · 막으면 보스가 비틀거린다(그로기): 그동안 모두의 피해가 2배, 공격 역할의 스킬은 3배.
//   · 못 막으면 공격대 생명(3칸)이 1칸 줄어든다. 생명이 0이 되면 보스가 체력을 되찾고 생명은 다시 가득 찬다(탈락은 없다).
//   · 치유 역할이 스킬을 쓰면 생명이 찬다 — 치유 역할이 많은 반은 여럿이 함께 써야 1칸(healNeed).
//   · 게이지 크기는 결과를 따라 움직인다(nextEase): 막으면 다음은 조금 크게, 못 막으면 작게.
//     — 반의 속도를 잘못 어림해도 '대개 막지만 가끔 못 막는' 자리로 스스로 찾아간다. 첫 기술은 넉넉하다.
// 진행은 TV가 한다(방 문서의 mv·life). 학생 기기는 자기가 보탠 점수만 자기 기록(mv: { n, c })에 적는다.
import { rushReach } from './bossRaid.js'

// role: 주인공 역할 · unit: 게이지 이름 · hurts: 못 막으면 생명이 줄어드는가 · grog: 막았을 때 그로기 시간(초)
export const MOVES = {
  smash: { id: 'smash', role: 'tank', name: '내려찍기', warn: '보스가 무기를 높이 들었다!', call: '방어 역할, 방패를 들어라!', unit: '방패', ok: '막아 냈다!', fail: '내려찍기에 맞았다!', hurts: true, grog: 10, color: '#38bdf8' },
  curse: { id: 'curse', role: 'magic', name: '어둠의 주문', warn: '보스가 주문을 외우기 시작했다!', call: '마법 역할, 주문을 끊어라!', unit: '방해', ok: '주문을 끊었다!', fail: '저주에 걸렸다!', hurts: true, grog: 10, color: '#c084fc' },
  poison: { id: 'poison', role: 'heal', name: '독 안개', warn: '독 안개가 퍼진다!', call: '치유 역할, 안개를 걷어라!', unit: '정화', ok: '안개를 걷어 냈다!', fail: '독 안개에 당했다!', hurts: true, grog: 10, color: '#34d399' },
  weak: { id: 'weak', role: 'dps', name: '빈틈', warn: '보스가 빈틈을 보였다!', call: '공격 역할, 급소를 노려라!', unit: '명중', ok: '급소 명중!', fail: '빈틈이 사라졌다…', hurts: false, grog: 14, color: '#fb7185' },
}
export const moveById = (id) => MOVES[id] || null

export const LIFE_MAX = 3 // 공격대 생명
export const LIFE_AFTER_WIPE = 3 // 생명이 0이 된 뒤 다시 시작하는 칸 수
export const EASE_FIRST = 0.7 // 첫 기술의 게이지 — 반이 낼 만한 점수의 몇 배인가
const EASE_UP = 1.15 // 막았으면 다음 게이지는 이만큼 크게
const EASE_DOWN = 0.8 // 못 막았으면 이만큼 작게
const EASE_MIN = 0.45
const EASE_MAX = 1.3
export const WIPE_HEAL = 0.2 // 그때 보스가 되찾는 체력(최대 체력의 몇 배)
export const GROG_MULT = 2 // 그로기 동안 모두의 피해
export const GROG_SKILL = 3 // 그로기 동안 공격 역할의 스킬 피해
export const MOVE_FIRST = 22 // 싸움이 시작되고 첫 기술까지(초)
export const MOVE_GAP = 26 // 기술이 끝나고(그로기까지 지난 뒤) 다음 기술까지(초)
export const MOVE_TAIL = 8 // 싸움이 이보다 적게 남게 되는 기술은 시작하지 않는다(초)
const KEY = 3
const OTHER = 1
const KEY_SKILL = 6
const OTHER_SKILL = 2

// 내가 보탠 점수 — role: 내 역할, move: 지금 기술, skill: 스킬을 썼는가(아니면 문제를 맞힌 것)
export function movePoints(role, move, skill = false) {
  if (!move) return 0
  const key = role === move.role
  return skill ? (key ? KEY_SKILL : OTHER_SKILL) : key ? KEY : OTHER
}
// 내 기록에 보탠 점수를 더한다 — n: 기술 번호(다른 기술의 점수는 버린다)
export const addMovePoints = (stats, n, pts) => ({ ...stats, mv: { n, c: (stats?.mv?.n === n ? stats.mv.c || 0 : 0) + pts } })
// 반이 지금까지 채운 게이지
export const moveGot = (players, n) => players.reduce((sum, p) => sum + (p.mv?.n === n ? p.mv.c || 0 : 0), 0)

// 예고 시간(초) — 한 문제를 풀 만한 시간에 조금 더. 문제가 길면 예고도 길다.
export function moveSecs(pool) {
  const per = 20 / Math.max(0.01, rushReach(pool, 20)) // 한 문제에 걸릴 만한 시간
  return Math.max(18, Math.min(32, Math.round(per + 6)))
}
// 다음 기술의 게이지 배수 — ok: 방금 기술을 막았는가
export function nextEase(ease, ok) {
  const e = ease > 0 ? ease : EASE_FIRST
  return ok ? Math.min(EASE_MAX, e * EASE_UP) : Math.max(EASE_MIN, e * EASE_DOWN)
}
// 채워야 하는 게이지 — 그 시간에 반이 낼 만한 점수 × ease.
// counts: 역할별 인원 · speed: 이 반의 속도(어림의 몇 배, 아직 모르면 null) · ease: 게이지 배수(nextEase)
export function moveNeed({ pool, secs, move, counts, speed = null, ease = EASE_FIRST }) {
  const all = Object.values(counts || {}).reduce((n, c) => n + c, 0)
  const keys = counts?.[move.role] || 0
  const pace = Math.max(0.4, Math.min(2, speed == null ? 0.85 : speed))
  const each = rushReach(pool, secs) * 0.75 * pace // 한 명이 그 시간에 맞힐 만한 문제 수
  return Math.max(2, Math.round(each * (keys * KEY + (all - keys) * OTHER) * (ease > 0 ? ease : EASE_FIRST)))
}
// 다음 기술 고르기 — 주인공 역할이 공격대에 있는 기술만 쓴다(막을 사람이 없는 기술은 억울하다).
// 생명이 걸린 기술이 하나도 없으면 내려찍기를 넣는다(모두 1점씩으로 막는다).
// k: 이 보스에서 몇 번째 기술인지(0부터) · seed: 보스마다 차례가 달라지게
export function pickMove(counts, k = 0, seed = 0) {
  const order = ['smash', 'weak', 'curse', 'poison']
  let can = order.filter((id) => (counts?.[MOVES[id].role] || 0) > 0)
  if (!can.some((id) => MOVES[id].hurts)) can = ['smash', ...can]
  return MOVES[can[(((k + seed) % can.length) + can.length) % can.length]]
}
// 기술 번호 — 보스가 바뀌어도 겹치지 않게(학생 기록에 남은 옛 점수가 새 기술에 섞이지 않는다)
export const moveNo = (bossIndex, k) => bossIndex * 100 + k + 1
export const moveOrder = (n) => (n > 0 ? (n - 1) % 100 : -1) // 그 보스에서 몇 번째였는지

// 보스의 지금 체력 — heal: 보스가 되찾은 체력(모두 더한 값)
export const bossHpNow = (boss, dealt) => (boss ? Math.max(0, Math.min(boss.maxHp, boss.maxHp + (boss.heal || 0) - dealt)) : 0)
// 못 막았을 때 — 돌려주는 것: { life 남은 생명, wipe 생명이 0이 되어 다시 시작했는가, heal 보스가 이번에 되찾는 체력 }
export function failMove(life, boss, dealt, move) {
  if (!move?.hurts) return { life, wipe: false, heal: 0 }
  const left = Math.max(0, (life ?? LIFE_MAX) - 1)
  if (left > 0) return { life: left, wipe: false, heal: 0 }
  const lost = boss.maxHp - bossHpNow(boss, dealt) // 지금까지 깎은 만큼만 되찾는다(최대 체력을 넘지 않게)
  return { life: LIFE_AFTER_WIPE, wipe: true, heal: Math.max(0, Math.min(lost, Math.round(boss.maxHp * WIPE_HEAL))) }
}
// 치유 — 생명 1칸(가득이면 그대로)
export const healLife = (life) => Math.min(LIFE_MAX, (life ?? LIFE_MAX) + 1)
// 생명 1칸을 채우는 데 필요한 치유 스킬 수 — 치유 역할이 많은 반은 생명이 금방 가득 차 버리지 않게 여럿이 함께 써야 한다
export const healNeed = (healers) => Math.max(1, Math.ceil((healers || 0) / 2))

// 학생 기기 — 방 소식에 실린 기술이 지금 어떤 상태인가.
// mv: 방 문서의 기술 { n, kind, state: 'cast' | 'ok' | 'fail', t 그 상태가 끝날 때까지 남은 시간(ms, 적은 순간 기준), w 적은 시각(TV 시계) }
// arrivedAt: 그 소식이 이 기기에 도착한 시각 · now: 지금(둘 다 이 기기 시계) · fresh: 화면을 보고 있는 중에 도착한 소식인가
//   (새로 들어와서 처음 받은 소식은 오래전에 적힌 것일 수 있어 TV 시계와 견줘 지난 만큼 뺀다)
// 돌려주는 것: { move, n, casting, grog, left 남은 ms } — 아무 일도 없으면 null
export function moveState(mv, arrivedAt, now, fresh = true) {
  const move = moveById(mv?.kind)
  if (!move || !mv.n) return null
  const stale = fresh ? 0 : Math.max(0, arrivedAt - (mv.w || arrivedAt))
  const left = (mv.t || 0) - stale - (now - arrivedAt)
  if (mv.state === 'cast') return left > 0 ? { move, n: mv.n, casting: true, grog: false, left } : null
  if (mv.state === 'ok') return left > 0 ? { move, n: mv.n, casting: false, grog: true, left } : null
  return null
}
