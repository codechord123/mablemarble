// ─── 두 공격대 대결 ─── 한 반을 블루팀·레드팀으로 나눠, 같은 보스를 함께 치면서 어느 팀이 더 많이 도왔는지 겨룬다.
// 보스는 여전히 다 같이 잡는다(협동은 그대로) — 팀끼리는 '한 사람이 준 피해의 평균'으로 겨룬다(5명과 20명이어도 공평하게).
// 팀은 학생이 대기실에서 고른다(학생 문서의 tp: 0|1). 안 고른 친구는 시작할 때 사람이 적은 팀으로 간다.
// 대기실 동안 방 문서의 vsPick: { n [블루팀을 고른 수, 레드팀을 고른 수] } — 이것이 있으면 학생 기기에 팀 고르기가 뜬다.
// 시작하면 방 문서의 vs: { on, t { [학생 id]: 0|1 }, s [블루팀 평균, 레드팀 평균], n [블루팀 수, 레드팀 수] } — 진행 기기가 정하고 적는다.
// 팀 번호(0·1)는 방 문서와 순위에 적힌다 — 이름은 바꿔도 번호의 뜻은 바꾸지 않는다(0 = 파랑, 1 = 빨강).
export const TEAMS = [
  { id: 0, name: '블루팀', color: '#38bdf8', deep: '#075985' },
  { id: 1, name: '레드팀', color: '#fb7185', deep: '#9f1239' },
]
const isTeam = (k) => k === 0 || k === 1
// 학생이 대기실에서 고른 팀 { [학생 id]: 0|1 } — 안 고른 친구는 들어 있지 않다
export const pickedTeams = (players) => Object.fromEntries(players.filter((p) => isTeam(p.tp)).map((p) => [p.id, p.tp]))
// 팀마다 고른 사람 수 [블루팀, 레드팀]
export const pickCounts = (players) => [0, 1].map((k) => players.filter((p) => p.tp === k).length)
// 아무도 없는 팀(없으면 null) — 모두 한 팀을 고르면 겨룰 상대가 없다. n: [블루팀 수, 레드팀 수]
export const emptyTeam = (n) => (!n ? null : !n[0] ? 0 : !n[1] ? 1 : null)
export const teamOf = (vs, id) => (vs?.on && (vs.t?.[id] === 0 || vs.t?.[id] === 1) ? vs.t[id] : null)
const ROLE_RANK = { tank: 0, dps: 1, magic: 2, heal: 3 }

// 팀 나누기 — 사람 수가 같게(한 명까지 차이), 역할도 한쪽에 몰리지 않게.
// players: [{ id, role, joinedAt }] · old: 이미 정해진 팀 — 학생이 고른 팀, 또는 지난번에 정해진 팀(나머지만 새로 넣는다 — 한번 정해진 팀은 바뀌지 않는다)
// first: 두 팀이 똑같을 때 먼저 받는 팀(0 또는 1) — 판마다 달라지게 방마다 다른 값을 준다
export function splitTeams(players, old = {}, first = 0) {
  const t = { ...old }
  const count = [0, 0]
  const roles = {}
  const put = (p, k) => {
    t[p.id] = k
    count[k]++
    ;(roles[p.role] ||= [0, 0])[k]++
  }
  const rest = []
  for (const p of players) (old[p.id] === 0 || old[p.id] === 1 ? put(p, old[p.id]) : rest.push(p))
  // 같은 역할끼리 모아 들어온 차례대로 — 번갈아 넣으면 역할마다 반씩 갈린다
  rest.sort((a, b) => (ROLE_RANK[a.role] ?? 9) - (ROLE_RANK[b.role] ?? 9) || (a.joinedAt || 0) - (b.joinedAt || 0) || (a.id < b.id ? -1 : 1))
  for (const p of rest) {
    const r = roles[p.role] || [0, 0]
    // 사람이 적은 팀 → 이 역할이 적은 팀 → 먼저 받는 팀
    put(p, count[0] !== count[1] ? (count[0] < count[1] ? 0 : 1) : r[0] !== r[1] ? (r[0] < r[1] ? 0 : 1) : first ? 1 : 0)
  }
  return t
}
// 팀 점수 — 한 사람이 준 피해의 평균(소수 한 자리). lead: 앞선 팀(비기면 -1)
export function teamScores(players, t = {}) {
  const sum = [0, 0]
  const n = [0, 0]
  for (const p of players) {
    const k = t[p.id]
    if (k !== 0 && k !== 1) continue
    n[k]++
    sum[k] += p.d || 0
  }
  const s = [0, 1].map((k) => (n[k] ? Math.round((sum[k] / n[k]) * 10) / 10 : 0))
  return { s, n, sum, lead: vsLead(s) }
}
export const vsLead = (s) => (!s || s[0] === s[1] ? -1 : s[0] > s[1] ? 0 : 1)
// 줄다리기 막대에서 블루팀이 차지하는 폭(%) — 한쪽이 다 차지해 보이지 않게 12~88
export function vsShare(s) {
  const a = s?.[0] || 0
  const b = s?.[1] || 0
  if (a + b <= 0) return 50
  return Math.round(Math.max(12, Math.min(88, (a / (a + b)) * 100)))
}
// 끝났을 때 결과에 남기는 것
export const vsResult = (players, t) => {
  const { s, n, sum, lead } = teamScores(players, t)
  return { s, n, sum, win: lead }
}
