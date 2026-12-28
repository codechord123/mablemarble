import { describe, expect, it } from 'vitest'
import { existsSync } from 'node:fs'
import { safeArms, earnPoints, buyArm, guestArms, LOOT, bossLoot, claimLoot, lootClaimed, lootSummary } from '../src/utils/raidArms.js'
import { WEAPONS, WEAPON_TIERS, weaponsOf, weaponById, bestWeapon, powerText, withEul } from '../src/data/raidWeapons.js'
import { HEROES } from '../src/data/raidHeroes.js'
import { rushAnswer, rushNext, rushQuestionAt, castSkill, questionPoints, RETRY_GAP } from '../src/utils/bossRaid.js'
import { applyBatch, emptyBook } from '../src/account/wrongBook.js'

const easy = { id: 'e', difficulty: 1 }
const hard = { id: 'h', difficulty: 3 }
const random = (seed) => () => (seed = (seed * 48271) % 2147483647) / 2147483647

describe('무기 목록', () => {
  it('직업마다 3단계, 이름과 id가 겹치지 않고 그림이 모두 있다', () => {
    expect(WEAPONS).toHaveLength(HEROES.length * 3)
    for (const h of HEROES) expect(weaponsOf(h.id).map((w) => w.tier), h.id).toEqual([1, 2, 3])
    expect(new Set(WEAPONS.map((w) => w.id)).size).toBe(WEAPONS.length)
    expect(new Set(WEAPONS.map((w) => w.name)).size).toBe(WEAPONS.length)
    for (const w of WEAPONS) for (const f of [w.art, w.shot]) expect(existsSync(new URL(`../src/assets/raid/art/${f}.png`, import.meta.url)), f).toBe(true)
  })
  it('비쌀수록 세고, 가진 것 가운데 그 직업의 가장 좋은 무기를 든다', () => {
    expect(WEAPON_TIERS.map((t) => t.price)).toEqual([15, 40, 90])
    expect(WEAPON_TIERS.map((t) => t.every)).toEqual([5, 3, 2])
    expect(bestWeapon(['knight1', 'knight3', 'mage2'], 'knight').id).toBe('knight3')
    expect(bestWeapon(['knight1', 'mage2'], 'mage').id).toBe('mage2')
    expect(bestWeapon(['knight1'], 'cat')).toBe(null)
    expect(bestWeapon(undefined, 'cat')).toBe(null)
    expect(weaponById('없는 무기')).toBe(null)
    expect(powerText(weaponById('knight3'))).toBe('2번 맞힐 때마다 공격 +1')
    expect([withEul('강철 검'), withEul('용암 도끼')]).toEqual(['강철 검을', '용암 도끼를'])
  })
})

describe('무기의 힘', () => {
  it('정한 번수마다 맞힐 때 공격 +1. 틀린 문제는 세지 않고, 스킬로 늘어나지 않는다', () => {
    let st = null
    const arms = []
    for (const ok of [true, true, false, true, true, true, true]) {
      const r = rushAnswer(st, 0, easy, ok, 1, { every: 3 })
      st = r.stats
      arms.push(r.arm)
    }
    expect(arms).toEqual([0, 0, 0, 1, 0, 0, 1])
    expect([st.d, st.s, st.pt]).toEqual([8, 6, 6]) // 피해는 늘어도 포인트는 푼 만큼만
    const r = rushAnswer({ s: 1, fx: { n: 1, double: true } }, 0, hard, true, 1, { every: 2 })
    expect([r.damage, r.power, r.arm, r.points]).toEqual([5, 2, 1, 2])
    expect(rushAnswer(null, 0, easy, true).arm).toBe(0)
  })
  it('가장 좋은 무기도 어느 직업이든 피해가 30%를 넘게 늘지 않는다', () => {
    const run = (hero, every) => {
      const rnd = random(7)
      let st = null
      for (let i = 0; i < 6000; i++) {
        const c = castSkill(st, 0, hero.skill, 1 - (i % 100) / 100)
        if (c) st = c.stats
        st = rushAnswer(st, 0, easy, rnd() < 0.75, null, { every }).stats
      }
      return st.d
    }
    for (const h of HEROES) {
      const base = run(h, 0)
      const gain = WEAPON_TIERS.map((t) => run(h, t.every) / base - 1)
      expect(gain[0], h.name).toBeGreaterThan(0.07)
      expect(gain[1]).toBeGreaterThan(gain[0])
      expect(gain[2]).toBeGreaterThan(gain[1])
      expect(gain[2], h.name).toBeLessThan(0.31)
    }
  })
})

describe('틀린 문제 다시 도전', () => {
  const qs = Array.from({ length: 60 }, (_, i) => ({ id: `q${i}`, difficulty: (i % 3) + 1 }))
  // wrong(n): n번째(0부터)로 낸 문제를 틀리는지
  const play = (n, wrong, who = 'g_가람') => {
    let st = null
    const log = []
    for (let i = 0; i < n; i++) {
      const cur = rushNext(qs, who, st)
      expect(rushNext(qs, who, JSON.parse(JSON.stringify(st)))).toEqual(cur) // 새로고침해도 같은 문제
      const ok = !wrong(i, cur)
      const r = rushAnswer(st, 0, qs[cur.idx], ok, cur.idx, { retry: cur.retry })
      st = r.stats
      log.push({ ...cur, ok, points: r.points })
    }
    return { st, log }
  }
  it('다섯 문제 뒤에 한 번 다시 나오고, 새 문제의 차례는 하나도 빠지지 않는다', () => {
    const { st, log } = play(30, (i) => i === 2)
    expect(log.findIndex((x) => x.retry)).toBe(3 + RETRY_GAP)
    expect(log.filter((x) => x.retry).map((x) => x.idx)).toEqual([log[2].idx])
    expect(log.filter((x) => !x.retry).map((x) => x.idx)).toEqual(Array.from({ length: 29 }, (_, t) => rushQuestionAt(qs, 'g_가람', t)))
    expect(st.rq).toEqual([])
    expect(st.rt).toBe(1)
  })
  it('다시 틀려도 또 나오지 않고, 다시 도전하는 문제 사이에는 새 문제가 낀다', () => {
    const { log } = play(50, () => true)
    const retried = log.filter((x) => x.retry).map((x) => x.idx)
    expect(new Set(retried).size).toBe(retried.length)
    for (let i = 1; i < log.length; i++) expect(log[i].retry && log[i - 1].retry).toBe(false)
    for (let i = 1; i < log.length; i++) expect(log[i].idx).not.toBe(log[i - 1].idx)
  })
  it('일부러 틀렸다가 다시 맞혀도 바로 맞히는 것보다 이득이 아니다', () => {
    for (const q of [easy, hard]) expect(questionPoints(q, true)).toBeLessThanOrEqual(2 * questionPoints(q))
    const honest = play(40, () => false).st.pt
    const faker = play(40, (i, cur) => !cur.retry && i % 2 === 0).st.pt
    expect(faker).toBeLessThan(honest)
  })
})

describe('지갑', () => {
  it('사면 값만큼 줄고, 모자라면 못 사고, 두 번 사도 한 번만 낸다', () => {
    const a = earnPoints(undefined, 20)
    expect(a).toEqual({ pts: 20, got: 20, own: [] })
    const b = buyArm(a, 'cat1')
    expect(b).toEqual({ ok: true, why: '', arms: { pts: 5, got: 20, own: ['cat1'] } })
    expect(buyArm(b.arms, 'cat1')).toEqual({ ok: true, why: 'had', arms: b.arms })
    expect(buyArm(b.arms, 'cat2')).toEqual({ ok: false, why: 'short', arms: b.arms })
    expect(buyArm(b.arms, 'x').ok).toBe(false)
    expect(a.own).toEqual([]) // 원래 것은 그대로
  })
  it('이상한 값이 와도 망가지지 않는다', () => {
    expect(safeArms(null)).toEqual({ pts: 0, got: 0, own: [] })
    expect(safeArms({ pts: -3, got: '7', own: ['a', 'a', 3] })).toEqual({ pts: 0, got: 7, own: ['a'] })
  })
  it('로그인하지 않은 친구: 이번 판의 기록에서 센다', () => {
    expect(guestArms({ pt: 58, own: ['mage1', 'mage2'] })).toEqual({ pts: 3, got: 58, own: ['mage1', 'mage2'] })
    expect(guestArms({})).toEqual({ pts: 0, got: 0, own: [] })
  })
})

describe('계정 기록에 더하기', () => {
  const q = (id, difficulty = 1) => ({ id, type: 'short_answer', question: `문제 ${id}`, answer: '3', explanation: '풀이', category: '가', unit: '단원', difficulty })
  it('포인트만 더하고, 마을·수련장·예전 기록은 그대로 둔다', () => {
    const before = { uid: 'kim', ...emptyBook(), mastered: 4, drill: { xp: 9 }, town: { money: 77 }, arms: { pts: 3, got: 30, own: ['cat1'] } }
    const after = applyBatch(Object.freeze(before), [{ q: q('a'), ok: true, at: 1, pt: 1 }, { q: q('b', 3), ok: true, at: 2, pt: 2 }])
    expect(after.arms).toEqual({ pts: 6, got: 33, own: ['cat1'] })
    expect([after.drill, after.town, after.mastered, after.uid]).toEqual([before.drill, before.town, 4, 'kim'])
    expect('arms' in applyBatch({ ...emptyBook() }, [{ q: q('a'), ok: false, at: 1 }])).toBe(false)
  })
  it('그 판에서 다시 맞힌 문제는 노트에 남아 있고, 다른 날 맞히면 정리된다', () => {
    const wrong = applyBatch({ ...emptyBook() }, [{ q: q('a'), ok: false, at: 1 }])
    const again = applyBatch(wrong, [{ q: q('a'), ok: true, at: 2, pt: 2, re: true }])
    expect(Object.keys(again.wrong)).toHaveLength(1)
    expect(again.arms.pts).toBe(2)
    const later = applyBatch(again, [{ q: q('a'), ok: true, at: 3, pt: 1 }])
    expect(Object.keys(later.wrong)).toHaveLength(0)
  })

  it('보스 전리품: 때린 친구는 모두 상자를 받고, 같은 보스에서 두 번 받지 않는다', () => {
    expect(bossLoot({ room: 1, pid: 'a', bossIndex: 0, damage: 0 })).toBe(null) // 때리지 않았으면 없다
    const one = bossLoot({ room: 1, pid: 'a', bossIndex: 0, damage: 3 })
    expect(LOOT.map((l) => l.id)).toContain(one.id)
    expect(bossLoot({ room: 1, pid: 'a', bossIndex: 0, damage: 9 })).toEqual(one) // 새로고침해도 같은 상자
    // 운 — 여러 학생·여러 판에 걸쳐 세 가지가 모두 나오고, 나무 상자가 가장 흔하다
    const count = [0, 0, 0]
    for (let r = 0; r < 40; r++) for (let i = 0; i < 25; i++) count[bossLoot({ room: r, pid: 's' + i, bossIndex: r % 5, damage: 1 }).tier]++
    expect(count[0]).toBeGreaterThan(count[1])
    expect(count[1]).toBeGreaterThan(count[2])
    expect(count[2]).toBeGreaterThan(40) // 1000번에 황금 상자가 100번쯤
    expect(count[2]).toBeLessThan(170)
    // 한 판에 황금 상자가 몰리지 않는다 — 25명 가운데 대개 1~4명
    const golds = Array.from({ length: 300 }, (_, r) => Array.from({ length: 25 }, (_, i) => bossLoot({ room: 1766800000000 + r * 977, pid: 'bot' + i, bossIndex: r % 6, damage: 1 }).tier).filter((x) => x === 2).length)
    expect(Math.max(...golds)).toBeLessThanOrEqual(9)
    expect(golds.filter((n) => n >= 7).length).toBeLessThanOrEqual(4)
    const mean = golds.reduce((a, b) => a + b, 0) / golds.length
    expect(mean).toBeGreaterThan(1.8)
    expect(mean).toBeLessThan(3.2)
    // 3등 안이면 적어도 은 상자, 최종 보스는 한 단계 좋은 상자
    for (let i = 0; i < 60; i++) {
      const base = bossLoot({ room: 7, pid: 'p' + i, bossIndex: 1, damage: 1 })
      expect(bossLoot({ room: 7, pid: 'p' + i, bossIndex: 1, damage: 1, rank: 2 }).tier).toBe(Math.max(1, base.tier))
      expect(bossLoot({ room: 7, pid: 'p' + i, bossIndex: 1, damage: 1, final: true }).tier).toBe(Math.min(2, base.tier + 1))
      expect(bossLoot({ room: 7, pid: 'p' + i, bossIndex: 1, damage: 1, rank: 4 }).tier).toBe(base.tier)
    }
    // 내 기록에 넣기 — 포인트가 늘고, 받은 보스가 남는다. 다른 기록은 그대로
    const before = Object.freeze({ s: 4, d: 9, pt: 5, bd: { 0: 9 }, own: ['knight1'] })
    const after = claimLoot(before, 0, one)
    expect(after).toEqual({ ...before, pt: 5 + one.pts, lt: { 0: one.pts } })
    expect(lootClaimed(after, 0)).toBe(true)
    expect(lootClaimed(after, 1)).toBe(false)
    expect(claimLoot(after, 0, one)).toBe(after) // 또 받지 않는다
    expect(claimLoot(after, 1, null)).toBe(after)
    const two = claimLoot(after, 1, LOOT.map((l, tier) => ({ ...l, tier }))[2])
    expect(two.pt).toBe(5 + one.pts + 8)
    expect(two.lt).toEqual({ 0: one.pts, 1: 8 })
    // TV의 요약 — 학생 기기와 같은 셈
    const players = Array.from({ length: 25 }, (_, i) => ({ id: 's' + i, bd: i < 22 ? { 2: 3 + i } : {} }))
    const sum = lootSummary(players, { room: 5, bossIndex: 2, top: [{ id: 's21', rank: 1 }] })
    expect(sum.n).toBe(22)
    expect(Object.keys(sum.by).length).toBe(22)
    for (const p of players.slice(0, 22)) expect(sum.by[p.id]).toBe(bossLoot({ room: 5, pid: p.id, bossIndex: 2, damage: 1, rank: p.id === 's21' ? 1 : 0 }).tier)
    expect(sum.gold).toBe(Object.values(sum.by).filter((t) => t === 2).length)
  })
  it('전리품 포인트는 계정의 포인트만 늘린다(풀이 기록·노트는 그대로)', () => {
    const base = applyBatch({ ...emptyBook() }, [{ q: q('a'), ok: true, at: 1, pt: 1 }])
    const after = applyBatch(Object.freeze(base), [{ ok: true, at: 2, pt: 4, bonus: true }])
    expect(after.arms.pts).toBe(base.arms.pts + 4)
    expect(after.arms.got).toBe(base.arms.got + 4)
    expect({ ...after, arms: null }).toEqual({ ...base, arms: null })
  })
})
