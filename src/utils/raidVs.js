// ─── 팀 대결 · 모둠 대항전 ─── 한 반을 블루팀·레드팀(2팀)이나 모둠(3~6모둠)으로 나눠, 같은 보스를 함께 치면서 어느 쪽이 더 많이 도왔는지 겨룬다.
// 보스는 여전히 다 같이 잡는다(협동은 그대로) — 팀끼리는 '한 사람이 준 피해의 평균'으로 겨룬다(5명과 20명이어도 공평하게).
// 팀은 학생이 대기실에서 고른다(학생 문서의 tp: 팀 번호). 안 고른 친구는 시작할 때 사람이 적은 팀으로 간다.
// 대기실 동안 방 문서의 vsPick: { n [팀마다 고른 수] } — 이것이 있으면 학생 기기에 팀 고르기가 뜬다.
// 시작하면 방 문서의 vs: { on, t { [학생 id]: 팀 번호 }, s [팀마다 평균], n [팀마다 사람 수] } — 진행 기기가 정하고 적는다.
// 팀이 몇 개인지는 따로 적지 않는다 — n·s의 길이가 팀 수다(2 = 블루팀·레드팀, 3~6 = 모둠).
// 팀 번호는 방 문서와 순위에 적힌다 — 이름은 바꿔도 번호의 뜻은 바꾸지 않는다(0 = 파랑, 1 = 빨강. 모둠일 때는 번호 + 1이 모둠 번호).
export const TEAMS = [
  { id: 0, name: '블루팀', color: '#38bdf8', deep: '#075985' },
  { id: 1, name: '레드팀', color: '#fb7185', deep: '#9f1239' },
]
// 모둠 색 — 0·1은 팀 대결과 같은 파랑·빨강, 그 뒤로 초록·노랑·보라·주황
const GROUP_LOOK = [
  { color: TEAMS[0].color, deep: TEAMS[0].deep },
  { color: TEAMS[1].color, deep: TEAMS[1].deep },
  { color: '#4ade80', deep: '#166534' },
  { color: '#facc15', deep: '#a16207' },
  { color: '#c084fc', deep: '#6b21a8' },
  { color: '#fb923c', deep: '#9a3412' },
]
export const VS_MAX = GROUP_LOOK.length // 모둠은 6개까지
export const VS_SIZES = [2, 3, 4, 5, 6] // 고를 수 있는 팀 수
// 팀 수 — 숫자나 팀마다의 배열(n·s)을 받아 2~6으로 맞춘다(이상한 값은 2)
export const vsSize = (x) => {
  const k = Array.isArray(x) ? x.length : Number(x)
  return Number.isInteger(k) && k >= 3 && k <= VS_MAX ? k : 2
}
// 그 팀 수의 팀 목록 [{ id, name, color, deep }] — 2팀은 블루팀·레드팀, 3팀부터는 1모둠·2모둠…
export const teamsOf = (size) => (vsSize(size) === 2 ? TEAMS : GROUP_LOOK.slice(0, vsSize(size)).map((c, i) => ({ id: i, name: `${i + 1}모둠`, ...c })))
export const teamLook = (size, k) => teamsOf(size)[k] || null
export const vsWord = (size) => (vsSize(size) > 2 ? '모둠' : '팀')
const isTeam = (k, size = 2) => Number.isInteger(k) && k >= 0 && k < size
// 학생이 대기실에서 고른 팀 { [학생 id]: 팀 번호 } — 안 고른 친구(와 지금 팀 수에 없는 번호를 고른 친구)는 들어 있지 않다
export const pickedTeams = (players, size = 2) => Object.fromEntries(players.filter((p) => isTeam(p.tp, size)).map((p) => [p.id, p.tp]))
// 팀마다 고른 사람 수
export const pickCounts = (players, size = 2) => Array.from({ length: size }, (_, k) => players.filter((p) => p.tp === k).length)
// 아무도 없는 팀(없으면 null) — 빈 팀이 있으면 겨룰 수 없다. n: 팀마다 사람 수
export const emptyTeam = (n) => {
  const k = n ? n.findIndex((x) => !x) : -1
  return k < 0 ? null : k
}
export const teamOf = (vs, id) => (vs?.on && isTeam(vs.t?.[id], VS_MAX) ? vs.t[id] : null)
const ROLE_RANK = { tank: 0, dps: 1, magic: 2, heal: 3 }

// 팀 나누기 — 사람 수가 같게(한 명까지 차이), 역할도 한쪽에 몰리지 않게.
// players: [{ id, role, joinedAt }] · old: 이미 정해진 팀 — 학생이 고른 팀, 또는 지난번에 정해진 팀(나머지만 새로 넣는다 — 한번 정해진 팀은 바뀌지 않는다)
// first: 팀들이 똑같을 때 먼저 받는 팀 — 판마다 달라지게 방마다 다른 값을 준다 · size: 팀 수(2~6)
export function splitTeams(players, old = {}, first = 0, size = 2) {
  const t = { ...old }
  const zero = () => Array(size).fill(0)
  const count = zero()
  const roles = {}
  const put = (p, k) => {
    t[p.id] = k
    count[k]++
    ;(roles[p.role] ||= zero())[k]++
  }
  const rest = []
  for (const p of players) (isTeam(old[p.id], size) ? put(p, old[p.id]) : rest.push(p))
  // 같은 역할끼리 모아 들어온 차례대로 — 번갈아 넣으면 역할마다 고르게 갈린다
  rest.sort((a, b) => (ROLE_RANK[a.role] ?? 9) - (ROLE_RANK[b.role] ?? 9) || (a.joinedAt || 0) - (b.joinedAt || 0) || (a.id < b.id ? -1 : 1))
  // 똑같을 때 보는 차례 — first부터 한 바퀴
  const order = Array.from({ length: size }, (_, i) => (((Math.floor(first) || 0) % size) + size + i) % size)
  for (const p of rest) {
    const r = roles[p.role] || zero()
    // 사람이 적은 팀 → 이 역할이 적은 팀 → 먼저 받는 팀
    let best = order[0]
    for (const k of order) if (count[k] < count[best] || (count[k] === count[best] && r[k] < r[best])) best = k
    put(p, best)
  }
  return t
}
// 팀 점수 — 한 사람이 준 피해의 평균(소수 한 자리). lead: 앞선 팀(1등이 둘 이상이면 -1)
export function teamScores(players, t = {}, size = 2) {
  const sum = Array(size).fill(0)
  const n = Array(size).fill(0)
  for (const p of players) {
    const k = t[p.id]
    if (!isTeam(k, size)) continue
    n[k]++
    sum[k] += p.d || 0
  }
  const s = n.map((m, k) => (m ? Math.round((sum[k] / m) * 10) / 10 : 0))
  return { s, n, sum, lead: vsLead(s) }
}
// 앞선 팀 — 가장 높은 점수가 하나뿐일 때 그 팀, 아니면 -1
export const vsLead = (s) => {
  if (!s || !s.length) return -1
  const top = Math.max(...s.map((x) => x || 0))
  const who = s.map((x, k) => ((x || 0) === top ? k : -1)).filter((k) => k >= 0)
  return who.length === 1 ? who[0] : -1
}
// 팀마다의 등수(1부터) — 점수가 같으면 같은 등수, 그다음 팀은 건너뛴 등수(1·1·3)
export const vsRanks = (s) => (s || []).map((x) => 1 + s.filter((y) => (y || 0) > (x || 0)).length)
// 줄다리기 막대에서 블루팀이 차지하는 폭(%) — 한쪽이 다 차지해 보이지 않게 12~88
export function vsShare(s) {
  const a = s?.[0] || 0
  const b = s?.[1] || 0
  if (a + b <= 0) return 50
  return Math.round(Math.max(12, Math.min(88, (a / (a + b)) * 100)))
}
// 끝났을 때 결과에 남기는 것
export const vsResult = (players, t, size = 2) => {
  const { s, n, sum, lead } = teamScores(players, t, size)
  return { s, n, sum, win: lead }
}
