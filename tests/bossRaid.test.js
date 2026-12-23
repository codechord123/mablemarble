import { describe, it, expect } from 'vitest'
import { BUNDLED_SETS } from '../src/data/bundledSets.js'
import {
  pickRaidQuestions, planBosses, bossOf, bossHp, judgeRaid, raidDamage, applyRound, rankRaid, boardAccuracy, raidGrade, publicQuestion, answerText, bossLine, bossTaunt, bossRaging,
  expectedSecs, rushHp, baseDamage, rushOrder, rushAnswer, rushDealt, rankRush, rushAccuracy, SPECIAL_EVERY, stunMs, readLockMs, rushTaunt, rushAwards,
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

describe('보스의 한마디', () => {
  const base = { correct: 5, players: 20, damage: 5, crit: false, defeated: false, escaped: false }
  it('결과마다 다른 말을 한다', () => {
    expect(bossLine(null)).toBe('')
    expect(bossLine({ ...base, defeated: true })).toMatch(/지다니|이겼다|졌어/)
    expect(bossLine({ ...base, escaped: true })).toMatch(/봐주지|각오|살았다/)
    expect(bossLine({ ...base, correct: 0, damage: 0 })).toMatch(/안 아프다|아무 일도/)
    expect(bossLine({ ...base, correct: 18, damage: 27, crit: true })).toMatch(/아파|반칙|이럴 수가/)
    expect(bossLine({ ...base, correct: 12, damage: 12 })).toMatch(/제법|아프군|방심/)
    expect(bossLine(base)).toMatch(/안 쓰러져|멀었다|따끔/)
  })
  it('문제 번호가 달라지면 말도 돌아가며 바뀌고, 언제나 글이 있다', () => {
    const said = new Set([0, 1, 2, 3, 4, 5].map((qi) => bossLine({ ...base, crit: true, damage: 30, correct: 20 }, qi)))
    expect(said.size).toBe(3)
    for (let qi = -3; qi < 40; qi++) expect(bossLine(base, qi).length).toBeGreaterThan(3)
  })
  it('문제 푸는 동안: 새 보스의 첫 문제와 체력이 30% 이하일 때만 말한다', () => {
    const boss = { index: 1, from: 5, to: 10, hp: 40, maxHp: 50 }
    expect(bossTaunt(null)).toBe('')
    expect(bossTaunt(boss, 5)).not.toBe('')
    expect(bossTaunt(boss, 6)).toBe('')
    expect(bossTaunt({ ...boss, hp: 15 }, 8)).toMatch(/헉|버티면/)
    expect(bossRaging(boss)).toBe(false)
    expect(bossRaging({ ...boss, hp: 15 })).toBe(true)
    expect(bossRaging({ ...boss, hp: 0 })).toBe(false)
  })
})

describe('각자 속도 모드', () => {
  const qs = Array.from({ length: 12 }, (_, i) => ({ id: `q${i}`, type: i % 3 === 0 ? 'true_false' : i % 3 === 1 ? 'multiple_choice' : 'short_answer', question: '문제 '.repeat(i + 1), difficulty: (i % 3) + 1 }))
  const boss = { index: 1, from: 2, to: 11 }

  it('문제 차례: 학생마다 다르고, 쉬운 것부터, 같은 학생은 언제나 같다', () => {
    const a = rushOrder(qs, boss, 'g_가람')
    const b = rushOrder(qs, boss, 'g_나래')
    expect([...a].sort((x, y) => x - y)).toEqual([2, 3, 4, 5, 6, 7, 8, 9, 10]) // 그 보스의 문제만, 빠짐없이
    expect(a).toEqual(rushOrder(qs, boss, 'g_가람'))
    const tiers = a.map((i) => qs[i].difficulty)
    expect(tiers).toEqual([...tiers].sort((x, y) => x - y))
    const many = new Set(['a', 'b', 'c', 'd', 'e', 'f', 'g', 'h'].map((w) => rushOrder(qs, boss, w).join()))
    expect(many.size).toBeGreaterThan(3)
    expect(a.join()).not.toBe(rushOrder(qs, { ...boss, index: 2 }, 'g_가람').join() + 'x')
    expect(b.length).toBe(9)
  })
  it('피해: 맞히면 1, 어려운 문제는 2, 연속 3번마다 필살기 +1, 틀리면 0이고 연속이 끊긴다', () => {
    const easy = { difficulty: 1 }
    const hard = { difficulty: 3 }
    expect(baseDamage(easy)).toBe(1)
    expect(baseDamage({ difficulty: 2 })).toBe(1)
    expect(baseDamage(hard)).toBe(2)
    expect(baseDamage({})).toBe(1)
    let st = null
    const log = []
    for (const [q, ok] of [[easy, true], [easy, true], [easy, true], [hard, true], [easy, false], [hard, true], [easy, true], [hard, true]]) {
      const r = rushAnswer(st, 0, q, ok)
      st = r.stats
      log.push(`${r.damage}${r.special ? '!' : ''}`)
    }
    expect(log).toEqual(['1', '1', '2!', '2', '0', '2', '1', '3!'])
    expect(st).toEqual({ s: 7, d: 12, k: 3, b: 4, t: 8, w: 0, bd: { 0: 12 }, qn: { 0: 8 } })
    expect(SPECIAL_EVERY).toBe(3)
  })
  it('보스가 바뀌면 그 보스의 피해·푼 문제 수를 따로 센다(기록은 덮어쓰지 않는다)', () => {
    const first = rushAnswer(null, 0, { difficulty: 1 }, true).stats
    const frozen = Object.freeze({ ...first, bd: Object.freeze(first.bd), qn: Object.freeze(first.qn) })
    const next = rushAnswer(frozen, 1, { difficulty: 3 }, true).stats
    expect(next.bd).toEqual({ 0: 1, 1: 2 })
    expect(next.qn).toEqual({ 0: 1, 1: 1 })
    expect(next.d).toBe(3)
    expect(frozen.bd).toEqual({ 0: 1 })
  })
  it('보스가 받은 피해와 공격 순위', () => {
    const players = [
      { id: 'a', name: '가', d: 9, s: 7, t: 9, b: 4, bd: { 0: 5, 1: 4 }, joinedAt: 1 },
      { id: 'b', name: '나', d: 9, s: 8, t: 10, b: 3, bd: { 0: 9 }, joinedAt: 2 },
      { id: 'c', name: '다', joinedAt: 3 },
    ]
    expect(rushDealt(players, 0)).toBe(14)
    expect(rushDealt(players, 1)).toBe(4)
    expect(rushDealt(players, 2)).toBe(0)
    expect(rankRush(players).map((p) => `${p.id}${p.rank}:${p.score}`)).toEqual(['b1:9', 'a1:9', 'c3:0'])
    expect(rankRush(players, 1).map((p) => `${p.id}${p.rank}:${p.score}`)).toEqual(['a1:4', 'b2:0', 'c2:0'])
    expect(rushAccuracy(players)).toEqual({ tried: 19, right: 15, accuracy: 79 })
    expect(rushAccuracy([])).toEqual({ tried: 0, right: 0, accuracy: 0 })
  })
  it('보스 체력: 학생 수에 비례하고, 오래 걸리는 문제일수록·시간이 짧을수록 적다', () => {
    const ox = Array.from({ length: 10 }, () => ({ type: 'true_false', question: '짧은 문제' }))
    const word = Array.from({ length: 10 }, () => ({ type: 'short_answer', figure: {}, question: '아주 긴 문장제 문제 '.repeat(8) }))
    expect(expectedSecs(ox[0])).toBeLessThan(expectedSecs(word[0]))
    expect(rushHp(25, ox, 180, 0.65)).toBeGreaterThan(rushHp(25, word, 180, 0.65))
    expect(rushHp(25, ox, 300, 0.65)).toBeGreaterThan(rushHp(25, ox, 120, 0.65))
    expect(rushHp(50, ox, 180, 0.65)).toBeGreaterThanOrEqual(rushHp(25, ox, 180, 0.65) * 2 - 1)
    expect(rushHp(25, word, 10, 0.5)).toBe(25) // 아무리 짧아도 한 명이 한 번씩은
    expect(rushHp(0, [], 180, 0.65)).toBe(1)
    // 수학 문장제·25명·3분·보통: 한 명이 3~4번 맞히면 잡는 정도
    const per = rushHp(25, word, 180, 0.65) / 25
    expect(per).toBeGreaterThan(2)
    expect(per).toBeLessThan(5)
  })
  it('마구 찍기 막기: 연달아 틀릴수록 오래 쉬고, 고르는 문제는 읽을 시간이 지나야 누를 수 있다', () => {
    expect([1, 2, 3, 4, 9].map(stunMs)).toEqual([4000, 8000, 12000, 12000, 12000])
    expect(stunMs(0)).toBe(4000)
    let st = null
    const runs = []
    for (const ok of [false, false, true, false]) {
      st = rushAnswer(st, 0, { difficulty: 1 }, ok).stats
      runs.push(st.w)
    }
    expect(runs).toEqual([1, 2, 0, 1])
    expect(readLockMs({ type: 'short_answer', question: '긴 문제 '.repeat(20) })).toBe(0)
    expect(readLockMs({ type: 'true_false', question: '짧다' })).toBe(1800)
    expect(readLockMs({ type: 'multiple_choice', question: '가'.repeat(40) })).toBe(3400)
    expect(readLockMs({ type: 'multiple_choice', question: '가'.repeat(200) })).toBe(4500)
    // 찍기(○× 반반)보다 제대로 풀기(8초에 85%)가 피해를 더 많이 준다
    const q = { type: 'true_false', question: '가'.repeat(40) }
    const lock = readLockMs(q) / 1000
    const guess = 0.5 / (lock + 0.5 * 0.9 + 0.5 * (0.5 * 4 + 0.25 * 8 + 0.25 * 12))
    const honest = (0.85 * 1.3) / (8 + 0.85 * 0.9 + 0.15 * 4)
    expect(honest).toBeGreaterThan(guess * 1.3)
  })
  it('보스의 말과 끝난 뒤 칭찬', () => {
    expect(rushTaunt(0.9, 100, 0)).toBe('덤벼라, 꼬마 용사들!')
    expect(rushTaunt(0.5, 100, 1)).toBe('어디서 이런 힘이…!')
    expect(rushTaunt(0.2, 100, 0)).toBe('아, 안 돼…! 그만!')
    expect(rushTaunt(0.2, 10, 0)).toBe('아, 안 돼…! 그만!') // 곧 쓰러질 보스는 큰소리치지 않는다
    expect(rushTaunt(0.8, 10, 0)).toBe('조금만 버티면 내가 이긴다!')
    const ranking = [
      { id: 'a', name: '가', rank: 1, score: 20, right: 12, tried: 20, best: 4 },
      { id: 'b', name: '나', rank: 2, score: 9, right: 7, tried: 7, best: 7 },
      { id: 'c', name: '다', rank: 3, score: 4, right: 3, tried: 3, best: 3 }, // 3문제뿐이라 정확왕은 아니다
    ]
    expect(rushAwards(ranking)).toEqual([
      { icon: '⚔️', title: '공격왕', names: ['가'], text: '피해 20' },
      { icon: '🎯', title: '정확왕', names: ['나'], text: '정답률 100%' },
      { icon: '🔥', title: '연속왕', names: ['나'], text: '7번 연속' },
    ])
    expect(rushAwards([{ id: 'z', name: '하', rank: 1, score: 0, right: 0, tried: 2, best: 0 }])).toEqual([])
  })
})
