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
import { rushReach, bossFamily } from './bossRaid.js'

// role: 주인공 역할 · unit: 게이지 이름 · hurts: 못 막으면 생명이 줄어드는가 · grog: 막았을 때 그로기 시간(초)
export const MOVES = {
  smash: { id: 'smash', role: 'tank', name: '내려찍기', warn: '보스가 무기를 높이 들었다!', call: '방어 역할, 방패를 들어라!', unit: '방패', ok: '막아 냈다!', fail: '내려찍기에 맞았다!', hurts: true, grog: 10, color: '#38bdf8' },
  curse: { id: 'curse', role: 'magic', name: '어둠의 주문', warn: '보스가 주문을 외우기 시작했다!', call: '마법 역할, 주문을 끊어라!', unit: '방해', ok: '주문을 끊었다!', fail: '저주에 걸렸다!', hurts: true, grog: 10, color: '#c084fc' },
  poison: { id: 'poison', role: 'heal', name: '독 안개', warn: '독 안개가 퍼진다!', call: '치유 역할, 안개를 걷어라!', unit: '정화', ok: '안개를 걷어 냈다!', fail: '독 안개에 당했다!', hurts: true, grog: 10, color: '#34d399' },
  weak: { id: 'weak', role: 'dps', name: '빈틈', warn: '보스가 빈틈을 보였다!', call: '공격 역할, 급소를 노려라!', unit: '명중', ok: '급소 명중!', fail: '빈틈이 사라졌다…', hurts: false, grog: 14, color: '#fb7185' },
}
// ─── 보스 갈래마다 다른 기술 ───
// 규칙(주인공 역할·게이지·점수)은 같고, 이름과 장면이 갈래마다 다르다. 갈래마다 '고유 기술'(sign)이 하나 있어
// 그 보스의 첫 기술로 나오고 한 바퀴마다 다시 나온다 — 용은 방어, 박쥐는 마법, 슬라임은 치유, 고대 기계는 공격 역할이 주인공이 된다.
// 고유 기술에만 있는 것: haste 예고 시간 배수(짧을수록 급하다) · grog 막았을 때 그로기 시간 · drain 못 막으면 보스가 되찾는 체력(최대 체력의 몇 배)
export const FAMILY_MOVES = {
  slime: {
    sign: 'poison',
    smash: { name: '덮치기', warn: '슬라임이 높이 뛰어올랐다!', fail: '슬라임에 깔렸다!' },
    curse: { name: '끈적 주문', warn: '끈적한 기운이 모인다!', fail: '온몸이 끈적해졌다!' },
    poison: { name: '산성 웅덩이', warn: '바닥에 산성 웅덩이가 퍼진다!', call: '치유 역할, 웅덩이를 씻어 내라!', ok: '웅덩이를 씻어 냈다!', fail: '산성에 닿았다!', grog: 13 },
    weak: { name: '드러난 핵', warn: '슬라임의 핵이 드러났다!', call: '공격 역할, 핵을 노려라!', ok: '핵 명중!', fail: '핵이 다시 숨었다…' },
  },
  bat: {
    sign: 'curse',
    smash: { name: '급강하', warn: '박쥐가 천장까지 날아올랐다!', fail: '급강하에 맞았다!' },
    curse: { name: '흡혈', warn: '박쥐가 송곳니를 드러냈다!', call: '마법 역할, 흡혈을 끊어라!', ok: '흡혈을 끊었다!', fail: '보스가 기운을 빨아들였다!', hurts: false, drain: 0.12, grog: 13 },
    poison: { name: '초음파', warn: '귀를 찌르는 소리가 퍼진다!', call: '치유 역할, 정신을 차리게 하라!', ok: '초음파를 이겨 냈다!', fail: '머리가 어지럽다!' },
    weak: { name: '지친 날개', warn: '박쥐의 날갯짓이 느려졌다!', call: '공격 역할, 날개를 노려라!', ok: '날개 명중!', fail: '박쥐가 다시 날아올랐다…' },
  },
  dragon: {
    sign: 'smash',
    smash: { name: '화염 숨결', warn: '용이 숨을 크게 들이마신다!', call: '방어 역할, 방패로 불길을 막아라!', ok: '불길을 막아 냈다!', fail: '불길에 휩싸였다!', haste: 0.85, grog: 14 },
    curse: { name: '용의 포효', warn: '용이 고개를 치켜들었다!', call: '마법 역할, 포효를 잠재워라!', ok: '포효를 잠재웠다!', fail: '포효에 몸이 굳었다!' },
    poison: { name: '불타는 땅', warn: '바닥이 달아오른다!', call: '치유 역할, 불길을 꺼라!', ok: '불길을 껐다!', fail: '불길에 데었다!' },
    weak: { name: '역린', warn: '턱 밑의 거꾸로 난 비늘이 드러났다!', call: '공격 역할, 역린을 노려라!', ok: '역린 명중!', fail: '역린이 가려졌다…' },
  },
  mech: {
    sign: 'weak',
    smash: { name: '강철 주먹', warn: '기계가 주먹을 치켜들었다!', fail: '강철 주먹에 맞았다!' },
    curse: { name: '레이저 충전', warn: '눈에 빛이 모인다!', call: '마법 역할, 충전을 끊어라!', ok: '충전을 끊었다!', fail: '레이저에 맞았다!' },
    poison: { name: '검은 매연', warn: '검은 연기가 퍼진다!', call: '치유 역할, 연기를 걷어라!', ok: '연기를 걷어 냈다!', fail: '연기를 마셨다!' },
    weak: { name: '자가 수리', warn: '기계가 멈춰 서서 몸을 고친다!', call: '공격 역할, 고치기 전에 부숴라!', ok: '수리를 막았다!', fail: '기계가 몸을 고쳤다!', drain: 0.1, grog: 16 },
  },
  human: {
    sign: 'curse',
    smash: { name: '회전 베기', warn: '악당이 칼을 크게 휘두른다!', fail: '회전 베기에 맞았다!' },
    curse: { name: '금지된 주문', warn: '악당이 금지된 주문을 외운다!', ok: '주문을 끊었다!', fail: '금지된 주문에 걸렸다!', haste: 0.9, grog: 13 },
    poison: { name: '연막탄', warn: '악당이 연막탄을 던졌다!', call: '치유 역할, 연기를 걷어라!', ok: '연기를 걷어 냈다!', fail: '연기 속에서 당했다!' },
    weak: { name: '방심', warn: '악당이 한눈을 판다!', call: '공격 역할, 지금 노려라!', ok: '허를 찔렀다!', fail: '악당이 다시 자세를 잡았다…' },
  },
  bone: {
    sign: 'smash',
    smash: { name: '뼈 내려찍기', warn: '해골이 무기를 높이 들었다!', fail: '내려찍기에 맞았다!', grog: 12 },
    curse: { name: '망자의 저주', warn: '해골의 눈이 푸르게 빛난다!', fail: '저주에 걸렸다!' },
    poison: { name: '무덤 안개', warn: '차가운 안개가 깔린다!', fail: '안개에 갇혔다!' },
    weak: { name: '금 간 뼈', warn: '해골의 뼈에 금이 갔다!', call: '공격 역할, 금 간 곳을 노려라!', ok: '뼈가 부서졌다!', fail: '금이 다시 붙었다…' },
  },
}
// fam: 보스의 갈래(없으면 기본 기술). 고유 기술에는 sign: true가 붙는다
const famMoves = {}
export function moveById(id, fam = null) {
  const base = MOVES[id]
  if (!base) return null
  const set = fam ? FAMILY_MOVES[fam] : null
  if (!set?.[id]) return base
  const key = `${fam}:${id}`
  if (!famMoves[key]) famMoves[key] = { ...base, ...set[id], ...(set.sign === id ? { sign: true } : {}) }
  return famMoves[key]
}
export const moveFamily = (boss) => bossFamily(boss?.art)

// ─── 광폭화 ─── 보스의 체력이 이만큼 아래로 내려가면 기술이 더 자주 나온다
export const RAGE_AT = 0.3
export const RAGE_GAP = 0.55 // 기술 사이 쉬는 시간의 배수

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
// 시상에 쓰는 누적 기록(판이 끝날 때까지 쌓인다) — mh: 기술을 막는 데 보탠 점수, mk: 그 가운데 주인공 역할로 보탠 점수, gd: 보스가 비틀거릴 때 준 피해
// help: 이번에 보탠 점수 · key: 내가 그 기술의 주인공 역할인가 · grog: 비틀거리는 보스에게 이번에 준 피해
export function addRoleStats(stats, { help = 0, key = false, grog = 0 } = {}) {
  if (!(help > 0) && !(grog > 0)) return stats
  const next = { ...stats }
  if (help > 0) {
    next.mh = (stats?.mh || 0) + help
    if (key) next.mk = (stats?.mk || 0) + help
  }
  if (grog > 0) next.gd = (stats?.gd || 0) + grog
  return next
}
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
// fam: 보스의 갈래 — 고유 기술이 맨 먼저 나오고, 한 바퀴마다 다시 나온다(주인공 역할이 공격대에 있을 때)
export function pickMove(counts, k = 0, seed = 0, fam = null) {
  const order = ['smash', 'weak', 'curse', 'poison']
  let can = order.filter((id) => (counts?.[MOVES[id].role] || 0) > 0)
  if (!can.some((id) => moveById(id, fam).hurts)) can = ['smash', ...can.filter((id) => id !== 'smash')]
  const at = (list, i) => list[((i % list.length) + list.length) % list.length]
  const sign = fam ? FAMILY_MOVES[fam]?.sign : null
  if (sign && can.includes(sign)) {
    const rest = can.filter((id) => id !== sign)
    const lap = rest.length + 1
    const pos = ((k % lap) + lap) % lap
    return moveById(pos === 0 || !rest.length ? sign : at(rest, pos - 1 + seed), fam)
  }
  return moveById(at(can, k + seed), fam)
}
// 기술 사이 쉬는 시간(초) — hpFrac: 보스의 남은 체력(0~1)
export const moveGap = (hpFrac) => (hpFrac <= RAGE_AT ? MOVE_GAP * RAGE_GAP : MOVE_GAP)
// 기술 번호 — 보스가 바뀌어도 겹치지 않게(학생 기록에 남은 옛 점수가 새 기술에 섞이지 않는다)
export const moveNo = (bossIndex, k) => bossIndex * 100 + k + 1
export const moveOrder = (n) => (n > 0 ? (n - 1) % 100 : -1) // 그 보스에서 몇 번째였는지

// 보스의 지금 체력 — heal: 보스가 되찾은 체력(모두 더한 값) · xd: 합동 공격으로 더 깎은 체력(모두 더한 값)
export const bossHpNow = (boss, dealt) => (boss ? Math.max(0, Math.min(boss.maxHp, boss.maxHp + (boss.heal || 0) - (boss.xd || 0) - dealt)) : 0)
// 그 보스에게 실제로 들어간 피해 — 학생들이 준 피해에 합동 공격의 추가 피해를 더한다(보스가 되찾은 체력을 다시 깎은 것까지)
export const bossHurt = (boss, dealt) => (boss ? Math.max(0, Math.min(dealt + (boss.xd || 0), boss.maxHp + (boss.heal || 0))) : 0)

// ─── 합동 공격 ─── 여러 명이 몇 초 안에 스킬을 함께 쓰면 보스가 추가 피해를 입는다.
// 누가 스킬을 쓰면 '창'이 열리고, 그 안에 필요한 수만큼 모이면 터진다. TV가 센다(학생 기기는 평소처럼 스킬만 쓴다).
export const COMBO_WINDOW = 6000 // 첫 스킬부터 이 안에 모여야 한다(ms)
export const COMBO_RATE = 0.5 // 함께 쓴 스킬 피해의 이만큼이 추가 피해
// 필요한 사람 수 — 지금 싸우는 인원의 5분의 1쯤(25명이면 5명). 적어도 2명, 많아도 6명. 혼자서는 못 한다
export const comboNeed = (active) => Math.max(2, Math.min(6, Math.ceil((active || 0) / 5)))
// 스킬 하나를 창에 넣는다 — combo: { at 창이 열린 때, ids 쓴 학생들, dmg 그 스킬들의 피해 합, done 이미 터졌는가 } 또는 null
// 돌려주는 것: { combo, fired } — fired: 이번 스킬로 터졌으면 { count 함께한 수, ids, bonus 추가 피해 }
export function comboAdd(combo, { id, damage = 0 }, now, need) {
  const open = combo && !combo.done && now - combo.at <= COMBO_WINDOW
  const cur = open ? combo : { at: now, ids: [], dmg: 0, done: false }
  if (cur.ids.includes(id)) return { combo: cur, fired: null }
  const next = { ...cur, ids: [...cur.ids, id], dmg: cur.dmg + Math.max(0, damage || 0) }
  if (next.ids.length < need) return { combo: next, fired: null }
  // 치유 스킬처럼 피해가 없는 스킬만 모여도 조금은 깎는다
  return { combo: { ...next, done: true }, fired: { count: next.ids.length, ids: next.ids, bonus: Math.max(need * 2, Math.round(next.dmg * COMBO_RATE)) } }
}
// 화면에 보일 창의 상태 — 열려 있지 않으면 null
export function comboView(combo, now, need) {
  if (!combo || combo.done || now - combo.at > COMBO_WINDOW) return null
  return { got: combo.ids.length, need, left: Math.max(0, COMBO_WINDOW - (now - combo.at)) }
}

// ─── 쓰러진 친구 깨우기 ─── 연달아 틀려 오래 쉬는 친구를, 치유 역할의 스킬이 깨운다.
// 풀이를 읽을 시간은 남긴다(WAKE_READ). 깨어난 친구는 '연달아 틀린 수'도 처음으로 돌아가, 다음에 틀려도 짧게 쉰다.
export const DOWN_RUN = 2 // 이만큼 연달아 틀리면 '쓰러진' 것으로 본다(쉬는 시간이 8초부터)
export const WAKE_READ = 4000 // 깨어나도 틀린 뒤 이만큼은 풀이를 읽는다(ms)
export const WAKE_WORTH = 1500 // 남은 쉬는 시간이 이보다 짧으면 깨우지 않는다(ms)
// 학생 기기 — 깨어난 뒤 쉬는 시간이 끝나는 때. wrongAt: 틀린 때, until: 원래 끝나는 때
export const wakeUntil = (wrongAt, until, now) => Math.min(until, Math.max(now, wrongAt + WAKE_READ))
// TV — 지금 깨울 친구들. down: Map(학생 id → 쉬는 시간이 끝나는 때)
export const wakeTargets = (down, now) => [...down.entries()].filter(([, until]) => until - now >= WAKE_WORTH).map(([id]) => id)
// 못 막았을 때 — 돌려주는 것: { life 남은 생명, wipe 생명이 0이 되어 다시 시작했는가, heal 보스가 이번에 되찾는 체력 }
// move.drain: 못 막으면 보스가 되찾는 체력(흡혈·자가 수리) — 생명이 줄지 않는 기술에도 있다
export function failMove(life, boss, dealt, move) {
  const lost = boss.maxHp - bossHpNow(boss, dealt) // 지금까지 깎은 만큼만 되찾는다(최대 체력을 넘지 않게)
  const back = (frac) => Math.max(0, Math.min(lost, Math.round(boss.maxHp * frac)))
  const drain = move?.drain > 0 ? back(move.drain) : 0
  if (!move?.hurts) return { life, wipe: false, heal: drain }
  const left = Math.max(0, (life ?? LIFE_MAX) - 1)
  if (left > 0) return { life: left, wipe: false, heal: drain }
  return { life: LIFE_AFTER_WIPE, wipe: true, heal: back(WIPE_HEAL + (move.drain || 0)) }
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
  const move = moveById(mv?.kind, mv?.fam)
  if (!move || !mv.n) return null
  const stale = fresh ? 0 : Math.max(0, arrivedAt - (mv.w || arrivedAt))
  const left = (mv.t || 0) - stale - (now - arrivedAt)
  if (mv.state === 'cast') return left > 0 ? { move, n: mv.n, casting: true, grog: false, left } : null
  if (mv.state === 'ok') return left > 0 ? { move, n: mv.n, casting: false, grog: true, left } : null
  return null
}
