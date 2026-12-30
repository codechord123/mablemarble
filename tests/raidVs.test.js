import { describe, it, expect } from 'vitest'
import { splitTeams, teamScores, vsShare, vsLead, vsResult, teamOf, TEAMS, pickedTeams, pickCounts, emptyTeam, vsSize, teamsOf, teamLook, vsWord, vsRanks, VS_MAX, VS_SIZES } from '../src/utils/raidVs.js'

const ROLES = ['tank', 'dps', 'magic', 'heal']
// 25명 — 역할이 고르지 않게(방어 4 · 공격 11 · 마법 7 · 치유 3)
const klass = (n = 25, mix = [4, 11, 7, 3]) => {
  const list = []
  let i = 0
  mix.forEach((m, r) => {
    for (let k = 0; k < m && list.length < n; k++) list.push({ id: 'p' + i, role: ROLES[r], joinedAt: 1000 + ((i * 7) % n), d: 0, i: i++ })
  })
  return list
}
const count = (list, t) => {
  const n = [0, 0]
  const roles = {}
  for (const p of list) {
    n[t[p.id]]++
    ;(roles[p.role] ||= [0, 0])[t[p.id]]++
  }
  return { n, roles }
}

describe('두 공격대 대결', () => {
  it('25명을 12명·13명으로, 역할도 반씩 나눈다', () => {
    const list = klass()
    const t = splitTeams(list)
    const { n, roles } = count(list, t)
    expect(Object.keys(t).length).toBe(25)
    expect(Math.abs(n[0] - n[1])).toBe(1)
    for (const r of ROLES) expect(Math.abs(roles[r][0] - roles[r][1])).toBeLessThanOrEqual(1)
    // 같은 반이면 언제나 같은 결과(TV를 새로고침해도) · first를 바꾸면 한 명 더 많은 팀이 바뀐다
    expect(splitTeams(list)).toEqual(t)
    const t2 = splitTeams(list, {}, 1)
    expect(count(list, t2).n).toEqual([n[1], n[0]])
    // 사람 수가 어떻든 한 명까지만 차이 난다
    for (let size = 1; size <= 40; size++) {
      const some = klass(size, [10, 10, 10, 10])
      const c = count(some, splitTeams(some, {}, size % 2))
      expect(Math.abs(c.n[0] - c.n[1])).toBeLessThanOrEqual(1)
      for (const r of Object.keys(c.roles)) expect(Math.abs(c.roles[r][0] - c.roles[r][1])).toBeLessThanOrEqual(1)
    }
  })
  it('늦게 온 친구는 사람이 적은 팀으로 — 이미 정해진 팀은 바뀌지 않는다', () => {
    const list = klass(24, [6, 6, 6, 6])
    const t = splitTeams(list)
    expect(count(list, t).n).toEqual([12, 12])
    // 한 명이 더 온다 — 두 팀이 같으면 그 역할이 적은 팀, 그것도 같으면 먼저 받는 팀
    const late = { id: 'late1', role: 'heal', joinedAt: 9000 }
    const t2 = splitTeams([...list, late], t)
    for (const p of list) expect(t2[p.id]).toBe(t[p.id])
    expect(t2.late1).toBe(0)
    const late2 = { id: 'late2', role: 'tank', joinedAt: 9100 }
    const t3 = splitTeams([...list, late, late2], t2)
    expect(t3.late2).toBe(1) // 사람이 적은 팀으로
    expect(t3.late1).toBe(0)
    // 나갔다가 다시 온 친구는 원래 팀
    const t4 = splitTeams(list.slice(1), t)
    expect(t4[list[0].id]).toBe(t[list[0].id])
    expect(splitTeams(list, t4)).toEqual(t)
    // 팀이 한쪽으로 기울어 있었으면(한 팀에서 여럿이 나갔다 들어온 때) 적은 팀부터 채운다
    const lop = { a: 0, b: 0, c: 0 }
    const t5 = splitTeams([{ id: 'a', role: 'dps' }, { id: 'b', role: 'dps' }, { id: 'c', role: 'dps' }, { id: 'x', role: 'dps', joinedAt: 1 }, { id: 'y', role: 'dps', joinedAt: 2 }], lop)
    expect([t5.x, t5.y]).toEqual([1, 1])
  })
  it('팀 점수는 한 사람이 준 피해의 평균 — 12명과 13명이어도 공평하다', () => {
    const list = klass()
    const t = splitTeams(list)
    for (const p of list) p.d = t[p.id] === 0 ? 10 : 10
    let sc = teamScores(list, t)
    expect(sc.s).toEqual([10, 10])
    expect(sc.lead).toBe(-1) // 한 명 더 많다고 이기지 않는다
    expect(sc.n[0] + sc.n[1]).toBe(25)
    list.find((p) => t[p.id] === 1).d = 23
    sc = teamScores(list, t)
    expect(sc.lead).toBe(1)
    expect(sc.s[1]).toBe(Math.round(((sc.n[1] - 1) * 10 + 23) / sc.n[1] * 10) / 10)
    expect(vsResult(list, t)).toMatchObject({ win: 1, n: sc.n, s: sc.s })
    // 팀이 없는 친구(아직 못 나눈 친구)는 세지 않는다
    expect(teamScores([...list, { id: 'zz', d: 999 }], t).s).toEqual(sc.s)
    expect(teamScores([], {})).toMatchObject({ s: [0, 0], n: [0, 0], lead: -1 })
  })
  it('줄다리기 막대와 팀 알아내기', () => {
    expect(vsShare([0, 0])).toBe(50)
    expect(vsShare([10, 10])).toBe(50)
    expect(vsShare([30, 10])).toBe(75)
    expect(vsShare([100, 0])).toBe(88)
    expect(vsShare([0, 5])).toBe(12)
    expect(vsShare(null)).toBe(50)
    expect(vsLead([3, 3])).toBe(-1)
    expect(vsLead([3.1, 3])).toBe(0)
    expect(teamOf({ on: true, t: { a: 1 } }, 'a')).toBe(1)
    expect(teamOf({ on: true, t: { a: 1 } }, 'b')).toBe(null)
    expect(teamOf({ on: false, t: { a: 1 } }, 'a')).toBe(null)
    expect(teamOf(null, 'a')).toBe(null)
    // 이름은 바뀌어도 번호의 뜻은 그대로다(0 = 파랑, 1 = 빨강) — 방 문서와 순위에 번호가 적혀 있다
    expect(TEAMS.map((x) => x.name)).toEqual(['블루팀', '레드팀'])
    expect(TEAMS.map((x) => x.id)).toEqual([0, 1])
  })
  it('학생이 고른 팀은 그대로 — 안 고른 친구만 사람이 적은 팀으로 간다', () => {
    // 10명: 6명은 레드팀, 1명은 블루팀을 골랐고 3명은 안 골랐다
    const list = klass(10, [3, 3, 2, 2]).map((p, i) => ({ ...p, tp: i < 6 ? 1 : i < 7 ? 0 : undefined }))
    const picked = pickedTeams(list)
    expect(Object.keys(picked).length).toBe(7)
    expect(pickCounts(list)).toEqual([1, 6])
    const t = splitTeams(list, picked)
    for (const p of list) if (p.tp === 0 || p.tp === 1) expect(t[p.id]).toBe(p.tp)
    expect(count(list, t).n).toEqual([4, 6]) // 안 고른 3명은 모두 블루팀으로
    // 아무도 안 골랐으면 예전처럼 반씩
    const nobody = list.map((p) => ({ ...p, tp: undefined }))
    expect(pickedTeams(nobody)).toEqual({})
    expect(count(nobody, splitTeams(nobody, pickedTeams(nobody))).n).toEqual([5, 5])
    // 이상한 값은 고른 것으로 치지 않는다
    expect(pickedTeams([{ id: 'a', tp: 2 }, { id: 'b', tp: '1' }, { id: 'c', tp: null }, { id: 'd' }])).toEqual({})
    expect(pickCounts([{ id: 'a', tp: 2 }, { id: 'b', tp: '1' }, { id: 'c', tp: 1 }])).toEqual([0, 1])
  })
  it('모두 한 팀을 고르면 다른 팀이 비어 있다 — 겨룰 수 없다', () => {
    const all = klass(10, [3, 3, 2, 2]).map((p) => ({ ...p, tp: 1 }))
    const n = teamScores(all, splitTeams(all, pickedTeams(all))).n
    expect(n).toEqual([0, 10])
    expect(emptyTeam(n)).toBe(0)
    expect(emptyTeam([3, 0])).toBe(1)
    expect(emptyTeam([3, 2])).toBe(null)
    expect(emptyTeam(null)).toBe(null)
    // 한 명이라도 안 골랐으면 그 친구가 빈 팀으로 간다
    const one = all.map((p, i) => (i === 9 ? { ...p, tp: undefined } : p))
    expect(emptyTeam(teamScores(one, splitTeams(one, pickedTeams(one))).n)).toBe(null)
  })
})

// ─── 모둠 대항전 — 3~6모둠. 2팀일 때의 규칙은 위 시험 그대로다 ───
describe('모둠 대항전', () => {
  const tally = (list, t, size) => {
    const n = Array(size).fill(0)
    const roles = {}
    for (const p of list) {
      n[t[p.id]]++
      ;(roles[p.role] ||= Array(size).fill(0))[t[p.id]]++
    }
    return { n, roles }
  }
  it('팀 수와 이름 — 2팀은 블루팀·레드팀, 3팀부터는 1모둠·2모둠…', () => {
    expect(VS_SIZES).toEqual([2, 3, 4, 5, 6])
    expect(VS_MAX).toBe(6)
    expect(teamsOf(2)).toBe(TEAMS)
    expect(teamsOf(5).map((x) => x.name)).toEqual(['1모둠', '2모둠', '3모둠', '4모둠', '5모둠'])
    expect(teamsOf(5).map((x) => x.id)).toEqual([0, 1, 2, 3, 4])
    // 번호 0·1의 색은 팀 대결과 같다(0 = 파랑, 1 = 빨강)
    expect(teamsOf(6).slice(0, 2).map((x) => x.color)).toEqual(TEAMS.map((x) => x.color))
    expect(new Set(teamsOf(6).map((x) => x.color)).size).toBe(6)
    expect(teamLook(5, 4).name).toBe('5모둠')
    expect(teamLook(5, 5)).toBe(null)
    expect(teamLook(2, 2)).toBe(null)
    expect(teamLook(2, null)).toBe(null)
    expect([vsWord(2), vsWord(5)]).toEqual(['팀', '모둠'])
    // 팀 수는 n·s의 길이로 안다 — 이상한 값은 2팀
    expect([vsSize([0, 0]), vsSize([1, 2, 3]), vsSize([0, 0, 0, 0, 0]), vsSize(6)]).toEqual([2, 3, 5, 6])
    expect([vsSize(null), vsSize(undefined), vsSize(1), vsSize(7), vsSize(2.5), vsSize('5'), vsSize([])]).toEqual([2, 2, 2, 2, 2, 5, 2])
  })
  it('25명을 5모둠으로 — 5명씩, 역할도 고르게. 사람 수가 어떻든 한 명까지만 차이 난다', () => {
    const list = klass()
    const t = splitTeams(list, {}, 0, 5)
    const { n, roles } = tally(list, t, 5)
    expect(n).toEqual([5, 5, 5, 5, 5])
    for (const r of ROLES) expect(Math.max(...roles[r]) - Math.min(...roles[r])).toBeLessThanOrEqual(1)
    expect(splitTeams(list, {}, 0, 5)).toEqual(t) // TV를 새로고침해도 같은 결과
    for (const size of [3, 4, 5, 6]) {
      for (let m = 1; m <= 40; m++) {
        const some = klass(m, [10, 10, 10, 10])
        const c = tally(some, splitTeams(some, {}, m, size), size)
        expect(Math.max(...c.n) - Math.min(...c.n), `${size}모둠 ${m}명`).toBeLessThanOrEqual(1)
        for (const r of Object.keys(c.roles)) expect(Math.max(...c.roles[r]) - Math.min(...c.roles[r])).toBeLessThanOrEqual(1)
      }
    }
    // first — 남는 한 명을 먼저 받는 모둠이 판마다 달라진다
    const six = klass(6, [6, 0, 0, 0])
    expect(tally(six, splitTeams(six, {}, 0, 5), 5).n).toEqual([2, 1, 1, 1, 1])
    expect(tally(six, splitTeams(six, {}, 3, 5), 5).n).toEqual([1, 1, 1, 2, 1])
    expect(tally(six, splitTeams(six, {}, 8, 5), 5).n).toEqual([1, 1, 1, 2, 1]) // 8 % 5 = 3
  })
  it('학생이 고른 모둠은 그대로 — 안 고른 친구만 사람이 적은 모둠으로, 늦게 온 친구도', () => {
    // 25명: 모둠마다 5명씩인데 3명은 안 골랐다(1모둠 5 · 2모둠 5 · 3모둠 4 · 4모둠 5 · 5모둠 3)
    const want = [5, 5, 4, 5, 3]
    const list = klass()
    let i = 0
    want.forEach((m, k) => { for (let j = 0; j < m; j++) list[i++].tp = k })
    expect(pickCounts(list, 5)).toEqual(want)
    const picked = pickedTeams(list, 5)
    expect(Object.keys(picked).length).toBe(22)
    const t = splitTeams(list, picked, 0, 5)
    for (const p of list) if (p.tp != null) expect(t[p.id]).toBe(p.tp)
    expect(tally(list, t, 5).n).toEqual([5, 5, 5, 5, 5])
    // 늦게 온 친구는 사람이 적은 모둠으로 — 이미 정해진 모둠은 바뀌지 않는다
    const t2 = splitTeams([...list, { id: 'late', role: 'dps', joinedAt: 99999 }], t, 2, 5)
    for (const p of list) expect(t2[p.id]).toBe(t[p.id])
    expect(t2.late).toBeGreaterThanOrEqual(0)
    expect(t2.late).toBeLessThan(5)
    // 모둠 수를 줄이면(5 → 3) 없어진 번호를 고른 친구는 안 고른 것으로 친다
    expect(Object.values(pickedTeams(list, 3)).every((k) => k < 3)).toBe(true)
    expect(Object.keys(pickedTeams(list, 3)).length).toBe(14)
    expect(pickCounts(list, 3)).toEqual([5, 5, 4])
    const t3 = splitTeams(list, pickedTeams(list, 3), 0, 3)
    expect(Object.values(t3).every((k) => k >= 0 && k < 3)).toBe(true)
    // 2팀 방에서는 모둠 번호(2 이상)를 고른 것으로 치지 않는다 — 예전과 같다
    expect(pickedTeams([{ id: 'a', tp: 4 }, { id: 'b', tp: 1 }])).toEqual({ b: 1 })
    // 이상한 값
    expect(pickedTeams([{ id: 'a', tp: 5 }, { id: 'b', tp: -1 }, { id: 'c', tp: 1.5 }, { id: 'd', tp: '2' }, { id: 'e', tp: 4 }], 5)).toEqual({ e: 4 })
  })
  it('모둠 점수는 한 사람 평균 — 앞선 모둠과 등수', () => {
    const list = klass()
    const t = splitTeams(list, {}, 0, 5)
    const avg = [10, 14, 12, 14, 8]
    for (const p of list) p.d = avg[t[p.id]]
    let sc = teamScores(list, t, 5)
    expect(sc.s).toEqual(avg)
    expect(sc.n).toEqual([5, 5, 5, 5, 5])
    expect(sc.lead).toBe(-1) // 1등이 둘이면 앞선 모둠이 없다
    expect(vsRanks(sc.s)).toEqual([4, 1, 3, 1, 5])
    list.find((p) => t[p.id] === 3).d += 5
    sc = teamScores(list, t, 5)
    expect(sc.lead).toBe(3)
    expect(sc.s[3]).toBe(15)
    expect(vsRanks(sc.s)).toEqual([4, 2, 3, 1, 5])
    expect(vsResult(list, t, 5)).toMatchObject({ win: 3, n: [5, 5, 5, 5, 5], s: sc.s })
    expect(vsResult(list, t, 5).sum).toEqual([50, 70, 60, 75, 40])
    // 아직 아무도 못 쳤으면 앞선 모둠이 없다
    expect(teamScores([], {}, 5)).toMatchObject({ s: [0, 0, 0, 0, 0], n: [0, 0, 0, 0, 0], lead: -1 })
    expect(vsLead([0, 0, 0])).toBe(-1)
    expect(vsLead([0, 0, 0.1])).toBe(2)
    expect(vsRanks([0, 0, 0])).toEqual([1, 1, 1])
    expect(vsRanks(null)).toEqual([])
    // 사람 수가 달라도(4명과 6명) 평균으로 겨룬다
    const some = [...Array(4)].map((_, k) => ({ id: 'a' + k, d: 9 })).concat([...Array(6)].map((_, k) => ({ id: 'b' + k, d: 8 })), [{ id: 'c0', d: 1 }])
    const tt = Object.fromEntries(some.map((p) => [p.id, p.id[0] === 'a' ? 0 : p.id[0] === 'b' ? 1 : 2]))
    expect(teamScores(some, tt, 3)).toMatchObject({ s: [9, 8, 1], n: [4, 6, 1], lead: 0 })
  })
  it('아무도 없는 모둠이 있으면 겨룰 수 없다 · 방 문서에서 내 모둠 알아내기', () => {
    expect(emptyTeam([5, 5, 0, 5, 5])).toBe(2)
    expect(emptyTeam([5, 5, 5, 5, 5])).toBe(null)
    expect(emptyTeam([0, 0, 0])).toBe(0)
    // 모두 골랐는데 4모둠만 비었다
    const list = klass(8, [2, 2, 2, 2]).map((p, i) => ({ ...p, tp: [0, 1, 2, 4][i % 4] }))
    const n = teamScores(list, splitTeams(list, pickedTeams(list, 5), 0, 5), 5).n
    expect(n).toEqual([2, 2, 2, 0, 2])
    expect(emptyTeam(n)).toBe(3)
    // 한 명이라도 안 골랐으면 그 친구가 빈 모둠으로 간다
    const one = list.map((p, i) => (i === 7 ? { ...p, tp: undefined } : p))
    expect(emptyTeam(teamScores(one, splitTeams(one, pickedTeams(one, 5), 0, 5), 5).n)).toBe(null)
    expect(teamOf({ on: true, t: { a: 4 }, n: [1, 1, 1, 1, 1] }, 'a')).toBe(4)
    expect(teamOf({ on: true, t: { a: 6 } }, 'a')).toBe(null)
    expect(teamOf({ on: true, t: { a: '3' } }, 'a')).toBe(null)
    expect(teamOf({ on: false, t: { a: 4 } }, 'a')).toBe(null)
  })
})
