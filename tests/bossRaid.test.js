import { describe, it, expect } from 'vitest'
import { existsSync } from 'node:fs'
import { HEROES, heroById, heroOf } from '../src/data/raidHeroes.js'
import { BUNDLED_SETS } from '../src/data/bundledSets.js'
import {
  pickRaidQuestions, planBosses, pickBosses, bossTiers, BOSS_ROSTER, bossHp, judgeRaid, raidDamage, applyRound, rankRaid, boardAccuracy, raidGrade, publicQuestion, answerText, bossLine, bossTaunt, bossRaging,
  expectedSecs, rushHp, avgDamage, rushPool, rushReach, rushPace, RUSH_QUOTAS, RUSH_QUOTA, RUSH_SECS, baseDamage, rushOrder, rushAnswer, rushDealt, rankRush, rushAccuracy, SPECIAL_EVERY, stunMs, readLockMs, rushTaunt, rushAwards,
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
  it('한 단원이면 세 단계 — 문지기 → 강적 → 용', () => {
    const qs = pickRaidQuestions({ sets: [setOf('bundled:cuboid-5-2-ch5')], count: 15, seed: 1 })
    const bosses = planBosses(qs)
    expect(bosses.map((b) => b.tier)).toEqual([1, 2, 3])
    expect(new Set(bosses.map((b) => b.name)).size).toBe(3)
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
  it('문제가 적으면 보스도 적게', () => {
    const q = (i) => ({ id: 'x' + i, unit: '내가 올린 세트', difficulty: 1, category: 'a' })
    expect(planBosses(Array.from({ length: 5 }, (_, i) => q(i))).length).toBe(1)
    expect(planBosses(Array.from({ length: 7 }, (_, i) => q(i))).length).toBe(2)
    expect(planBosses([]).length).toBe(0)
    covers(planBosses(Array.from({ length: 10 }, (_, i) => q(i))), 10)
  })
  it('보스는 판마다 다르게 — 한 판 안에서는 겹치지 않고, 뒤로 갈수록 세고, 마지막은 언제나 용', () => {
    expect(bossTiers(1)).toEqual([3])
    expect(bossTiers(3)).toEqual([1, 2, 3])
    expect(bossTiers(6)).toEqual([1, 1, 1, 2, 2, 3])
    const firsts = new Set()
    const lasts = new Set()
    for (let seed = 1; seed <= 60; seed++) {
      for (const n of [1, 2, 3, 5, 6]) {
        const list = pickBosses(n, seed)
        expect(list.length).toBe(n)
        expect(new Set(list.map((b) => b.art)).size).toBe(n)
        expect(list.map((b) => b.tier)).toEqual(bossTiers(n))
        expect(list.at(-1).final).toBe(true)
        expect(list.at(-1).name).toMatch(/룡$/)
        expect(list.slice(0, -1).every((b) => !b.final)).toBe(true)
      }
      firsts.add(pickBosses(3, seed)[0].name)
      lasts.add(pickBosses(3, seed)[2].name)
    }
    // 여러 판을 하면 여러 보스를 만난다(예전에는 늘 같은 보스였다)
    expect(firsts.size).toBeGreaterThanOrEqual(5)
    expect(lasts.size).toBeGreaterThanOrEqual(6)
    expect(pickBosses(3, 77)).toEqual(pickBosses(3, 77)) // 같은 판은 새로고침해도 같은 보스
    // 문제를 나눈 결과에 보스가 그대로 붙는다
    const qs = Array.from({ length: 12 }, (_, i) => ({ id: 'x' + i, unit: 'u', difficulty: 1, category: 'a' }))
    expect(planBosses(qs, 9).map((b) => b.name)).toEqual(pickBosses(3, 9).map((b) => b.name))
    expect(planBosses(qs, 9).every((b) => b.art && b.emoji && b.unit === 'u')).toBe(true)
  })
  it('보스 목록: 이름과 그림이 겹치지 않고, 그림 파일이 모두 있다', () => {
    expect(new Set(BOSS_ROSTER.map((b) => b.name)).size).toBe(BOSS_ROSTER.length)
    expect(new Set(BOSS_ROSTER.map((b) => b.art)).size).toBe(BOSS_ROSTER.length)
    for (const b of BOSS_ROSTER) expect(existsSync(new URL(`../src/assets/raid/art/boss-${b.art}.png`, import.meta.url)), b.art).toBe(true)
    for (const h of HEROES) {
      expect(existsSync(new URL(`../src/assets/raid/art/hero-${h.art}.png`, import.meta.url)), h.art).toBe(true)
      expect(existsSync(new URL(`../src/assets/raid/art/shot-${h.shot}.png`, import.meta.url)), h.shot).toBe(true)
    }
    expect(new Set(HEROES.map((h) => h.id)).size).toBe(HEROES.length)
    // 예전에 고른 캐릭터(이름이 바뀐 것)도 찾는다
    expect(['sword', 'ninja', 'hero', 'fairy', 'robot', 'mage', 'archer', 'cat'].map((id) => heroById(id)?.id)).toEqual(['knight', 'rogue', 'paladin', 'frost', 'dwarf', 'mage', 'archer', 'cat'])
    expect(heroById('nobody')).toBe(null)
    expect(heroOf({ hero: 'ninja' }).id).toBe('rogue')
    expect(heroOf({}).id).toBe(HEROES[0].id)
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
    expect(bossLine({ ...base, defeated: true })).toMatch(/지다니|인정|승리/)
    expect(bossLine({ ...base, escaped: true })).toMatch(/여기까지|다시 만나자|이르다/)
    expect(bossLine({ ...base, correct: 0, damage: 0 })).toMatch(/전부인가|스치지도/)
    expect(bossLine({ ...base, correct: 18, damage: 27, crit: true })).toMatch(/한꺼번에|이 정도일|뚫렸다/)
    expect(bossLine({ ...base, correct: 12, damage: 12 })).toMatch(/제법|날카롭다|방심/)
    expect(bossLine(base)).toMatch(/쓰러지지 않는다|멀었다|따끔/)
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
    expect(bossTaunt({ ...boss, hp: 15 }, 8)).toMatch(/끝나지 않았다|물러설/)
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
  it('보스 체력: 학생 수 × 한 명이 맞혀야 하는 문제 수 — 25명이면 한 명당 정한 만큼 풀어야 잡는다', () => {
    const easy = Array.from({ length: 30 }, () => ({ type: 'true_false', question: '짧은 문제', difficulty: 1 }))
    const hard = Array.from({ length: 30 }, () => ({ type: 'short_answer', question: '어려운 문제', difficulty: 3 }))
    expect(avgDamage(easy)).toBeCloseTo(1.3)
    expect(avgDamage(hard)).toBeCloseTo(2.3)
    for (const quota of RUSH_QUOTAS) {
      // 쉬운 문제(피해 1)만 있을 때: 한 명이 quota문제쯤 맞혀야 한다(필살기 덕에 조금 덜)
      const hp = rushHp(25, easy, quota)
      let st = null
      let n = 0
      while ((st?.d || 0) * 25 < hp) {
        st = rushAnswer(st, 0, easy[0], true).stats
        n++
      }
      expect(n).toBeGreaterThanOrEqual(quota - 1)
      expect(n).toBeLessThanOrEqual(quota + 1)
    }
    expect(rushHp(25, easy, 10)).toBe(325)
    expect(rushHp(50, easy, 10)).toBe(rushHp(25, easy, 10) * 2) // 학생 수에 비례
    expect(rushHp(25, easy, 20)).toBe(rushHp(25, easy, 10) * 2) // 문제 수에 비례
    expect(rushHp(25, hard, 10)).toBeGreaterThan(rushHp(25, easy, 10)) // 어려운 문제는 피해가 커서 체력도 많다
    expect(rushHp(25, easy)).toBe(rushHp(25, easy, RUSH_QUOTA))
    expect(rushHp(0, [], 10)).toBe(1)
    expect(rushHp(3, easy, 0)).toBe(3) // 적어도 한 명이 한 번씩은
    // 예전(25명·3분·보통)에는 한 명이 3~4번 맞히면 끝났다 — 이제 기본값이 그 두 배가 넘는다
    expect(rushHp(25, easy, RUSH_QUOTA) / 25 / avgDamage(easy)).toBeGreaterThanOrEqual(10)
  })
  it('보스 한 마리의 문제 수와 빠듯함 안내', () => {
    expect(RUSH_QUOTAS.map((q) => rushPool(q))).toEqual([30, 40, 60, 60])
    expect(rushPool(100)).toBe(60)
    expect(RUSH_QUOTAS).toContain(RUSH_QUOTA)
    const ox = Array.from({ length: 10 }, () => ({ type: 'true_false', question: '짧은 문제' }))
    const word = Array.from({ length: 10 }, () => ({ type: 'short_answer', figure: {}, question: '아주 긴 문장제 문제 '.repeat(8) }))
    expect(expectedSecs(ox[0])).toBeLessThan(expectedSecs(word[0]))
    expect(rushReach(ox, 300)).toBeGreaterThan(rushReach(word, 300)) // 짧은 문제는 더 많이 푼다
    expect(rushReach(ox, 600)).toBeCloseTo(rushReach(ox, 300) * 2)
    const ids = (pool, secs) => RUSH_QUOTAS.map((q) => rushPace(pool, secs, q).id)
    expect(ids(word, 180)).toEqual(['extreme', 'extreme', 'extreme', 'extreme'])
    const rank = { easy: 0, normal: 1, hard: 2, extreme: 3 }
    for (const pool of [ox, word]) {
      for (const secs of RUSH_SECS) {
        const r = ids(pool, secs).map((id) => rank[id])
        expect(r).toEqual([...r].sort((a, b) => a - b)) // 문제 수를 늘리면 더 빠듯해진다
      }
      for (const q of RUSH_QUOTAS) {
        const r = RUSH_SECS.map((secs) => rank[rushPace(pool, secs, q).id])
        expect(r).toEqual([...r].sort((a, b) => b - a)) // 시간을 늘리면 덜 빠듯해진다
      }
    }
    expect(rushPace([], 300, 10).label).toBeTruthy()
    // 실제 단원으로: 수학 문장제는 한 명당 10문제에 8분이 알맞고, 짧은 사회 문제는 넉넉하다
    const math = setOf('bundled:cuboid-5-2-ch5').questions
    expect(rushPace(math, 480, RUSH_QUOTA).id).toBe('normal')
    expect(rushPace(math, 180, RUSH_QUOTA).id).toBe('extreme')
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
    expect(rushTaunt(0.9, 100, 0)).toBe('오너라, 도전자들이여!')
    expect(rushTaunt(0.5, 100, 1)).toBe('이 힘은 어디서…!')
    expect(rushTaunt(0.2, 100, 0)).toBe('크윽… 힘이 빠진다…!')
    expect(rushTaunt(0.2, 10, 0)).toBe('크윽… 힘이 빠진다…!') // 곧 쓰러질 보스는 큰소리치지 않는다
    expect(rushTaunt(0.8, 10, 0)).toBe('시간은 내 편이다.')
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
