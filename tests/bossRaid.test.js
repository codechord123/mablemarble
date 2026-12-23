import { describe, it, expect } from 'vitest'
import { BUNDLED_SETS } from '../src/data/bundledSets.js'
import {
  pickRaidQuestions, planBosses, bossOf, bossHp, judgeRaid, raidDamage, applyRound, rankRaid, boardAccuracy, raidGrade, publicQuestion, answerText,
  RAID_LEVELS, CRIT_RATE,
} from '../src/utils/bossRaid.js'

const setOf = (id) => BUNDLED_SETS.find((s) => s.id === id)
const MATH52 = BUNDLED_SETS.filter((s) => s.name.includes('수학 5-2'))

describe('보스전 · 문제 고르기', () => {
  it('한 단원: 겹치지 않게 뽑고 쉬운 것부터, 영역이 고르게', () => {
    const set = setOf('bundled:average-chance-5-2-ch6')
    const qs = pickRaidQuestions({ sets: [set], count: 15, seed: 3 })
    expect(qs.length).toBe(15)
    expect(new Set(qs.map((q) => q.id)).size).toBe(15)
    expect(qs.every((q) => q.unit === set.name)).toBe(true)
    const d = qs.map((q) => q.difficulty)
    expect(d).toEqual([...d].sort((a, b) => a - b))
    expect(new Set(qs.map((q) => q.category)).size).toBeGreaterThanOrEqual(5)
  })
  it('여러 단원: 단원마다 같은 수, 단원끼리 모여서 차례대로', () => {
    const qs = pickRaidQuestions({ sets: MATH52, count: 20, seed: 1 })
    expect(MATH52.map((s) => qs.filter((q) => q.unit === s.name).length)).toEqual([4, 4, 4, 4, 4])
    const order = qs.map((q) => MATH52.findIndex((s) => s.name === q.unit))
    expect(order).toEqual([...order].sort((a, b) => a - b))
  })
  it('같은 씨앗이면 같은 문제, 원래 세트의 문제는 건드리지 않는다', () => {
    const a = pickRaidQuestions({ sets: MATH52, count: 12, seed: 9 }).map((q) => q.id)
    expect(pickRaidQuestions({ sets: MATH52, count: 12, seed: 9 }).map((q) => q.id)).toEqual(a)
    expect(pickRaidQuestions({ sets: MATH52, count: 12, seed: 10 }).map((q) => q.id)).not.toEqual(a)
    expect(MATH52[0].questions[0].unit).toBeUndefined()
  })
  it('문제가 모자란 단원이 있으면 다른 단원이 채운다', () => {
    const small = { name: '작은 단원', questions: MATH52[0].questions.slice(0, 2) }
    const qs = pickRaidQuestions({ sets: [small, MATH52[1]], count: 10, seed: 1 })
    expect(qs.length).toBe(10)
    expect(qs.filter((q) => q.unit === '작은 단원').length).toBe(2)
  })
})

describe('보스전 · 보스 나누기', () => {
  const covers = (bosses, n) => {
    expect(bosses[0].from).toBe(0)
    expect(bosses[bosses.length - 1].to).toBe(n)
    for (let i = 1; i < bosses.length; i++) expect(bosses[i].from).toBe(bosses[i - 1].to)
    for (const b of bosses) expect(b.to).toBeGreaterThan(b.from)
  }
  it('한 단원이면 아기 → 보통 → 대왕 세 단계', () => {
    const qs = pickRaidQuestions({ sets: [setOf('bundled:cuboid-5-2-ch5')], count: 15, seed: 1 })
    const bosses = planBosses(qs)
    expect(bosses.map((b) => b.name)).toEqual(['아기 상자 골렘', '상자 골렘', '상자 골렘 대왕'])
    expect(bosses.map((b) => b.to - b.from)).toEqual([5, 5, 5])
    covers(bosses, 15)
  })
  it('여러 단원이면 단원마다 다른 보스', () => {
    const qs = pickRaidQuestions({ sets: MATH52, count: 20, seed: 1 })
    const bosses = planBosses(qs)
    expect(bosses.length).toBe(5)
    expect(new Set(bosses.map((b) => b.name)).size).toBe(5)
    expect(bosses.map((b) => b.unit)).toEqual(MATH52.map((s) => s.name))
    covers(bosses, 20)
  })
  it('문제가 적으면 보스도 적게, 모르는 단원은 문제 드래곤', () => {
    const q = (i) => ({ id: 'x' + i, unit: '내가 올린 세트', difficulty: 1, category: 'a' })
    expect(planBosses(Array.from({ length: 5 }, (_, i) => q(i))).length).toBe(1)
    expect(planBosses(Array.from({ length: 7 }, (_, i) => q(i))).length).toBe(2)
    expect(planBosses([]).length).toBe(0)
    expect(bossOf('내가 올린 세트').name).toBe('문제 드래곤')
    expect(bossOf('🏯 사회 5-2 · 2단원 (1) 유교 문화와 조선 사회').name).toBe('역사 도깨비')
    covers(planBosses(Array.from({ length: 10 }, (_, i) => q(i))), 10)
  })
})

describe('보스전 · 판정과 피해', () => {
  const mc = { type: 'multiple_choice', choices: ['a', 'b', 'c', 'd'], answer: 2 }
  const sa = { type: 'short_answer', choices: [], answer: '1/2' }
  it('체력 = 학생 수 × 문제 수 × 목표 정답률', () => {
    expect(bossHp(25, 5, RAID_LEVELS.normal.target)).toBe(81)
    expect(bossHp(25, 5, RAID_LEVELS.easy.target)).toBe(63)
    expect(bossHp(0, 5, 0.65)).toBe(1)
  })
  it('이 문제에 낸 답만 센다 — 맞힘·틀림·안 냄', () => {
    const players = [
      { id: 'r1', ans: { k: 4, c: 2 } },
      { id: 'r2', ans: { k: 4, c: 2 } },
      { id: 'w', ans: { k: 4, c: 0 } },
      { id: 'old', ans: { k: 3, c: 2 } }, // 지난 문제의 답
      { id: 'none', ans: null },
    ]
    const r = judgeRaid(mc, 4, players)
    expect(r.correct.map((p) => p.id)).toEqual(['r1', 'r2'])
    expect(r.wrong.map((p) => p.id)).toEqual(['w'])
    expect(r.silent.map((p) => p.id)).toEqual(['old', 'none'])
    expect(r.counts).toEqual([1, 0, 2, 0])
    expect(r.answered).toBe(3)
  })
  it('단답형은 약분한 답만 맞다', () => {
    const r = judgeRaid(sa, 0, [{ id: 'a', ans: { k: 0, c: '1/2' } }, { id: 'b', ans: { k: 0, c: '2/4' } }, { id: 'c', ans: { k: 0, c: '' } }])
    expect(r.correct.map((p) => p.id)).toEqual(['a'])
    expect(r.wrong.map((p) => p.id)).toEqual(['b'])
    expect(r.silent.map((p) => p.id)).toEqual(['c'])
    expect(r.counts).toBe(null)
  })
  it('피해는 맞힌 사람 수, 반의 80% 이상이 맞히면 치명타 1.5배', () => {
    expect(raidDamage(10, 25)).toEqual({ crit: false, damage: 10 })
    expect(raidDamage(20, 25)).toEqual({ crit: true, damage: 30 })
    expect(raidDamage(19, 25).crit).toBe(false)
    expect(raidDamage(0, 0)).toEqual({ crit: false, damage: 0 })
    expect(raidDamage(3, 3)).toEqual({ crit: true, damage: 5 })
    expect(CRIT_RATE).toBe(0.8)
  })
  it('점수판: 점수·연속 정답·가장 긴 연속을 한 번에 적는다', () => {
    const A = { id: 'a' }, B = { id: 'b' }, C = { id: 'c' }
    let board = {}
    board = applyRound(board, { correct: [A, B], wrong: [C], silent: [] }, 0)
    board = applyRound(board, { correct: [A], wrong: [], silent: [B, C] }, 1)
    board = applyRound(board, { correct: [B], wrong: [A], silent: [C] }, 2)
    board = applyRound(board, { correct: [A, C], wrong: [], silent: [B] }, 3)
    expect(board.a).toEqual({ s: 3, k: 1, b: 2, t: 4, q: 3, ok: true })
    expect(board.b).toEqual({ s: 2, k: 0, b: 1, t: 2, q: 2, ok: true }) // 안 낸 문제는 연속만 끊긴다
    expect(board.c).toEqual({ s: 1, k: 1, b: 1, t: 2, q: 3, ok: true })
  })
  it('같은 문제를 두 번 판정해도 점수가 두 번 오르지 않고, 원래 점수판은 건드리지 않는다', () => {
    const r = { correct: [{ id: 'a' }], wrong: [{ id: 'b' }], silent: [] }
    const once = applyRound({}, r, 5)
    const twice = applyRound(once, r, 5)
    expect(twice).toEqual(once)
    expect(applyRound(null, r, 0).a.s).toBe(1)
    const frozen = Object.freeze({ a: Object.freeze({ s: 1, k: 1, b: 1, t: 1, q: 0, ok: true }) })
    expect(applyRound(frozen, r, 1).a.s).toBe(2)
    expect(frozen.a.s).toBe(1)
  })
  it('안 낸 적만 있는 친구는 점수판에 없어도 된다(0점으로 센다)', () => {
    const board = applyRound({}, { correct: [], wrong: [], silent: [{ id: 'z' }] }, 0)
    expect(board.z).toBeUndefined()
    expect(rankRaid([{ id: 'z', name: 'z' }], board)[0].score).toBe(0)
  })
  it('목표 정답률만큼 맞히면 딱 보스를 잡는다 (학생 수와 상관없이)', () => {
    for (const players of [4, 13, 25, 31]) {
      const hp = bossHp(players, 5, 0.65)
      const perQ = Math.ceil(players * 0.65)
      expect(perQ * 5).toBeGreaterThanOrEqual(hp)
      expect(Math.floor(players * 0.5) * 5).toBeLessThan(hp)
    }
  })
})

describe('보스전 · 결과', () => {
  it('기여 순위: 같은 점수는 같은 등수 (점수판에서)', () => {
    const players = [{ id: 'a', name: '가', joinedAt: 1 }, { id: 'b', name: '나', joinedAt: 2 }, { id: 'c', name: '다', joinedAt: 3 }, { id: 'd', name: '라', joinedAt: 4 }]
    const board = { a: { s: 5, b: 2, t: 9 }, b: { s: 7, b: 3, t: 9 }, c: { s: 5, b: 4, t: 8 } }
    const r = rankRaid(players, board)
    expect(r.map((p) => `${p.id}${p.rank}`)).toEqual(['b1', 'c2', 'a2', 'd4'])
    expect(r[3]).toMatchObject({ name: '라', score: 0, best: 0 })
    expect(boardAccuracy(board)).toEqual({ tried: 26, right: 17, accuracy: 65 })
    expect(boardAccuracy({})).toEqual({ tried: 0, right: 0, accuracy: 0 })
  })
  it('잡은 보스 수로 별', () => {
    expect(raidGrade(3, 3).stars).toBe(3)
    expect(raidGrade(2, 3).stars).toBe(2)
    expect(raidGrade(1, 3).stars).toBe(1)
    expect(raidGrade(0, 3).stars).toBe(0)
    expect(raidGrade(1, 1).stars).toBe(3)
  })
  it('학생 기기에 보내는 문제에는 정답과 풀이가 없다', () => {
    for (const set of BUNDLED_SETS) {
      for (const q of set.questions.slice(0, 25)) {
        const pub = publicQuestion(q, 'fraction')
        expect(pub.answer).toBeUndefined()
        expect(pub.explanation).toBeUndefined()
        expect(pub.question).toBe(q.question)
        if (q.type === 'short_answer') expect(['integer', 'decimal', 'fraction', 'text']).toContain(pub.inputMode)
        expect(answerText(q)).not.toBe('')
        expect(JSON.stringify(pub)).not.toContain('undefined')
      }
    }
    expect(answerText({ type: 'true_false', answer: 1 })).toBe('X')
    expect(answerText({ type: 'multiple_choice', choices: ['가', '나'], answer: 1 })).toBe('나')
  })
})
