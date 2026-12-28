import { describe, it, expect } from 'vitest'
import { existsSync } from 'node:fs'
import { HEROES, heroById, heroOf } from '../src/data/raidHeroes.js'
import { BOSS_LOOKS, HERO_LOOKS, bossLook, bossLookKey } from '../src/raid/looks.js'
import { BUNDLED_SETS } from '../src/data/bundledSets.js'
import {
  pickRaidQuestions, planBosses, pickBosses, bossTiers, BOSS_ROSTER, BOSS_FAMILIES, bossFamily, bossHp, judgeRaid, raidDamage, applyRound, rankRaid, boardAccuracy, raidGrade, publicQuestion, answerText, bossLine, bossTaunt, bossRaging,
  expectedSecs, avgDamage, rushReach, baseDamage, rushOrder, rushQuestionAt, rushAnswer, castSkill, rushDealt, rankRush, rushAccuracy, guessCheck, guessFastMs, GUESS_STEPS, GUESS_RUN, mostMissed, stunMs, readLockMs, READ_AGAIN_MS, rushTaunt, rushAwards, roleAwards, myAwards,
  RUSH_TOTALS, RUSH_TOTAL, RUSH_MIN_LEFT, ENERGY_MAX, RETRY_GAP, rushNext, questionPoints, STREAK_BONUS, rushBossSecs, rushLeft, rushSpeed, nextRushBoss, planRushBosses, rushGrade,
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
  it('보스는 판마다 다르게 — 한 판 안에서는 겹치지 않고, 뒤로 갈수록 세고, 마지막은 언제나 군주', () => {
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
        expect(BOSS_ROSTER.find((b) => b.name === list.at(-1).name).tier).toBe(3)
        expect(list.slice(0, -1).every((b) => !b.final)).toBe(true)
      }
      firsts.add(pickBosses(3, seed)[0].name)
      lasts.add(pickBosses(3, seed)[2].name)
    }
    // 여러 판을 하면 여러 보스를 만난다(예전에는 늘 같은 보스였다)
    expect(firsts.size).toBeGreaterThanOrEqual(6) // 문지기 7마리
    expect(lasts.size).toBeGreaterThanOrEqual(6) // 군주 7마리
    expect(pickBosses(3, 77)).toEqual(pickBosses(3, 77)) // 같은 판은 새로고침해도 같은 보스
    // 문제를 나눈 결과에 보스가 그대로 붙는다
    const qs = Array.from({ length: 12 }, (_, i) => ({ id: 'x' + i, unit: 'u', difficulty: 1, category: 'a' }))
    expect(planBosses(qs, 9).map((b) => b.name)).toEqual(pickBosses(3, 9).map((b) => b.name))
    expect(planBosses(qs, 9).every((b) => b.art && b.emoji && b.unit === 'u')).toBe(true)
  })
  it('보스 갈래: 한 판에서 해골만 잇달아 나오지 않고 여러 갈래가 섞인다', () => {
    expect(BOSS_ROSTER.every((b) => BOSS_FAMILIES[b.family])).toBe(true)
    expect(new Set(BOSS_ROSTER.map((b) => b.family)).size).toBe(6)
    expect(BOSS_ROSTER.filter((b) => b.family === 'bone').length).toBeLessThanOrEqual(8) // 예전에는 21마리 가운데 17마리가 해골이었다
    expect(bossFamily('dragon_red')).toBe('dragon')
    expect(bossFamily('moss_bones')).toBe('bone') // 예전 보스
    // 갈래를 제비뽑기로 고른다 — 해골도 여섯 갈래 가운데 하나로 섞여 나온다(단계에 맞는 해골이). 예전에는 첫 보스가 해골일 때가 43%였다.
    const first = new Set()
    const N = 400
    let boneFirst = 0
    let boneIn3 = 0
    let boneIn6 = 0
    const bonePos = new Set()
    for (let seed = 1; seed <= N; seed++) {
      const plan = planRushBosses(seed)
      const fam = plan.map((b) => bossFamily(b.art))
      first.add(plan[0].name)
      if (fam[0] === 'bone') boneFirst++
      const in3 = fam.slice(0, 3).filter((f) => f === 'bone').length
      const in6 = fam.slice(0, 6).filter((f) => f === 'bone').length
      if (in3) boneIn3++
      boneIn6 += in6
      bonePos.add(fam.indexOf('bone'))
      expect(in3, `seed ${seed} ${fam.slice(0, 6)}`).toBeLessThanOrEqual(1) // 처음 세 마리에 해골은 많아야 하나
      expect(in6, `seed ${seed} ${fam.slice(0, 6)}`).toBeLessThanOrEqual(2)
      expect(fam.slice(0, 12).filter((f) => f === 'bone').length, `seed ${seed}`).toBeLessThanOrEqual(3) // 열두 마리에 두세 마리
      expect(fam.indexOf('bone'), `seed ${seed}`).toBeLessThan(6) // 맨 뒤로 미루지도 않는다 — 여섯 마리 안에 한 번은 나온다
      expect(new Set(fam.slice(0, 3)).size, `seed ${seed}`).toBe(3) // 처음 세 마리는 모두 다른 갈래
      expect(new Set(fam.slice(0, 6)).size, `seed ${seed}`).toBeGreaterThanOrEqual(5)
      for (let i = 1; i < 9; i++) expect(fam[i] === fam[i - 1], `seed ${seed} #${i} ${fam.slice(0, 12)}`).toBe(false) // 아홉 마리까지는 같은 갈래가 잇달아 나오지 않는다
      // 단계는 그대로 — 문지기 → 강적 → 군주
      expect(plan.slice(0, 6).map((b) => b.tier)).toEqual([1, 2, 3, 1, 2, 3])
      // 한 문제씩 모드(보스 1~6마리)에도 같은 갈래가 잇달아 나오지 않고, 해골은 많아야 한두 마리
      for (const n of [1, 2, 3, 4, 5, 6]) {
        const f = pickBosses(n, seed).map((b) => bossFamily(b.art))
        expect(f.filter((x) => x === 'bone').length, `pick ${n} seed ${seed} ${f}`).toBeLessThanOrEqual(n <= 3 ? 1 : 2)
        for (let i = 1; i < n; i++) expect(f[i] === f[i - 1], `pick ${n} seed ${seed} ${f}`).toBe(false)
      }
      expect(new Set(pickBosses(3, seed).map((b) => bossFamily(b.art))).size).toBe(3)
    }
    expect(first.size).toBe(7) // 문지기 7마리가 모두 첫 보스로 나올 수 있다
    expect(boneFirst / N).toBeLessThan(0.22) // 첫 보스가 해골인 판은 일곱에 하나쯤(예전 43%)
    expect(boneFirst / N).toBeGreaterThan(0.06)
    expect(boneIn3 / N).toBeLessThan(0.55) // 처음 세 마리 안에 해골이 있는 판은 절반이 안 된다(예전 78%)
    expect(boneIn6 / N).toBeGreaterThan(0.9) // 여섯 마리에 한 마리꼴
    expect(boneIn6 / N).toBeLessThan(1.15)
    expect(bonePos.size).toBe(6) // 해골이 처음 나오는 자리는 판마다 다르다(1~6번째)
  })
  it('보스 목록: 이름과 그림이 겹치지 않고, 그림 파일이 모두 있다', () => {
    expect(new Set(BOSS_ROSTER.map((b) => b.name)).size).toBe(BOSS_ROSTER.length)
    expect(new Set(BOSS_ROSTER.map((b) => b.art)).size).toBe(BOSS_ROSTER.length)
    for (const b of BOSS_ROSTER) expect(existsSync(new URL(`../src/assets/raid/art/boss-${b.art}.png`, import.meta.url)), b.art).toBe(true)
    for (const b of BOSS_ROSTER) expect(BOSS_LOOKS[b.art], b.art).toBeTruthy() // 3D 생김새도 있다
    // 새 판에 나오지 않는 예전 보스도 생김새와 그림은 남아 있다(예전에 만든 방)
    for (const art of Object.keys(BOSS_LOOKS)) expect(existsSync(new URL(`../src/assets/raid/art/boss-${art}.png`, import.meta.url)), art).toBe(true)
    for (const art of ['moss_bones', 'tomb_thief', 'rust_guard', 'frost_bones', 'ember_wraith', 'venom_shaman', 'frost_emperor', 'inferno_lord', 'abyss_lord']) expect(BOSS_LOOKS[art], art).toBeTruthy()
    // 통짜 몬스터(용·박쥐·슬라임·기계)는 모델 파일이 있다
    for (const look of Object.values(BOSS_LOOKS)) if (look.model) expect(existsSync(new URL(`../src/assets/raid/models/mon-${look.model}.glb`, import.meta.url)), look.model).toBe(true)
    // 예전에 만든 방의 보스(이름이 바뀐 것)는 단계에 맞는 보스로 보인다
    expect(bossLookKey({ art: 'stone_golem', tier: 1 })).toBe('bone_soldier')
    expect(bossLookKey({ art: 'fire_dragon', tier: 3 })).toBe('bone_king')
    expect(bossLookKey({ art: 'lich_king', tier: 3 })).toBe('lich_king')
    expect(bossLook({ art: 'lich_king', tier: 3 }).scale).toBeGreaterThan(bossLook({ art: 'bone_soldier', tier: 1 }).scale)
    for (const h of HEROES) {
      expect(HERO_LOOKS[h.id], h.id).toBeTruthy()
      expect(existsSync(new URL(`../src/assets/raid/art/hero-${h.art}.png`, import.meta.url)), h.art).toBe(true)
      expect(existsSync(new URL(`../src/assets/raid/art/face-${h.art}.png`, import.meta.url)), h.art).toBe(true)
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
  const qs = Array.from({ length: 25 }, (_, i) => ({ id: `q${i}`, type: i % 3 === 0 ? 'true_false' : i % 3 === 1 ? 'multiple_choice' : 'short_answer', question: '문제 '.repeat(i + 1), difficulty: (i % 3) + 1 }))
  const easy = { difficulty: 1 }
  const hard = { difficulty: 3 }

  it('문제 차례: 학생마다 다르고, 10문제마다 쉬운 것부터, 같은 학생은 언제나 같다', () => {
    const a = rushOrder(qs, 'g_가람')
    expect([...a].sort((x, y) => x - y)).toEqual(qs.map((_, i) => i)) // 빠짐없이
    expect(a).toEqual(rushOrder(qs, 'g_가람'))
    for (let s = 0; s < a.length; s += 10) {
      const tiers = a.slice(s, s + 10).map((i) => qs[i].difficulty)
      expect(tiers).toEqual([...tiers].sort((x, y) => x - y))
    }
    expect(new Set(['a', 'b', 'c', 'd', 'e', 'f', 'g', 'h'].map((w) => rushOrder(qs, w).join())).size).toBe(8)
  })
  it('문제는 끝이 없다: 다 풀 때까지 겹치지 않고, 다 풀면 새 차례로 다시, 같은 문제가 바로 이어 나오지 않는다', () => {
    for (const who of ['g_가람', 'g_나래', 'u_12', 'x']) {
      const seq = Array.from({ length: 100 }, (_, t) => rushQuestionAt(qs, who, t))
      for (let lap = 0; lap < 4; lap++) expect(new Set(seq.slice(lap * 25, lap * 25 + 25)).size).toBe(25)
      expect(seq.slice(0, 25)).not.toEqual(seq.slice(25, 50))
      for (let t = 1; t < seq.length; t++) expect(seq[t]).not.toBe(seq[t - 1])
    }
    expect(rushQuestionAt([], 'a', 0)).toBe(-1)
    expect([0, 1, 7].map((t) => rushQuestionAt([easy], 'a', t))).toEqual([0, 0, 0])
  })
  it('피해: 맞히면 1, 어려운 문제는 2, 틀리면 0이고 연속이 끊긴다. 에너지는 3번 연속마다 1칸 더, 틀려도 줄지 않는다', () => {
    expect([baseDamage(easy), baseDamage({ difficulty: 2 }), baseDamage(hard), baseDamage({})]).toEqual([1, 1, 2, 1])
    let st = null
    const log = []
    for (const [q, ok] of [[easy, true], [easy, true], [easy, false], [hard, true], [easy, true], [easy, true], [easy, true]]) {
      const r = rushAnswer(st, 0, q, ok, 4)
      st = r.stats
      log.push(`${r.damage}/${st.e}`)
    }
    // 넷째 정답에서 연속 3이 되어 2칸이 찬다. 다 차면(5칸) 더 차지 않는다.
    expect(log).toEqual(['1/1', '1/2', '0/2', '2/3', '1/4', '1/5', '1/5'])
    expect(st).toEqual({ s: 6, d: 7, k: 4, b: 4, t: 7, w: 0, bd: { 0: 7 }, e: ENERGY_MAX, u: 0, fx: null, x: { 4: 1 }, pt: 7, rq: [{ i: 4, a: 3 + RETRY_GAP }], rt: 0, gh: 'oooo', gl: 0, gz: 0 })
    expect(STREAK_BONUS).toBe(3)
  })
  it('보스가 바뀌면 그 보스의 피해를 따로 센다(기록은 덮어쓰지 않는다)', () => {
    const first = rushAnswer(null, 0, easy, true).stats
    const frozen = Object.freeze({ ...first, bd: Object.freeze(first.bd), x: Object.freeze(first.x) })
    const next = rushAnswer(frozen, 1, hard, false, 3).stats
    expect(next.bd).toEqual({ 0: 1, 1: 0 })
    expect(next.x).toEqual({ 3: 1 })
    expect(frozen.x).toEqual({})
  })

  describe('스킬', () => {
    const full = { s: 5, d: 5, k: 4, b: 4, t: 5, w: 0, bd: { 0: 5 }, e: ENERGY_MAX, u: 0, fx: null, x: {} }
    const skill = (id) => heroById(id).skill
    it('에너지가 다 차야 쓸 수 있고, 쓰면 비워진다', () => {
      expect(castSkill({ ...full, e: 4 }, 0, skill('knight'))).toBe(null)
      expect(castSkill(null, 0, skill('knight'))).toBe(null)
      const r = castSkill(full, 2, skill('knight'))
      expect(r.damage).toBe(4)
      expect(r.stats).toMatchObject({ d: 9, bd: { 0: 5, 2: 4 }, e: 0, u: 1, k: 4, t: 5, s: 5 })
      expect(full.e).toBe(ENERGY_MAX)
      expect(castSkill(full, 0, skill('cat')).stats.e).toBe(1) // 고양이는 1칸이 남는다
    })
    it('직업마다 효과가 다르다', () => {
      const dmg = (id, frac, k = 4) => castSkill({ ...full, k }, 0, skill(id), frac).damage
      expect([dmg('flame', 0.9), dmg('flame', 0.4)]).toEqual([5, 3]) // 체력이 많을 때 세다
      expect([dmg('dwarf', 0.9), dmg('dwarf', 0.4)]).toEqual([3, 5]) // 체력이 적을 때 세다
      expect([dmg('water', 1, 0), dmg('water', 1, 3), dmg('water', 1, 20)]).toEqual([2, 5, 5]) // 연속 정답만큼
      // 다음 문제들에 걸리는 효과
      const play = (id, answers) => {
        let st = castSkill(full, 0, skill(id), 1).stats
        return answers.map(([q, ok]) => {
          const r = rushAnswer(st, 0, q, ok)
          st = r.stats
          return r.damage
        })
      }
      expect(play('mage', [[easy, true], [hard, true], [easy, false], [easy, true], [easy, true]])).toEqual([2, 4, 0, 2, 1])
      expect(play('archer', Array(6).fill([easy, true]))).toEqual([2, 2, 2, 2, 2, 1])
      expect(play('rogue', [[easy, true], [easy, true]])).toEqual([6, 1])
      expect(play('rogue', [[easy, false], [easy, true]])).toEqual([0, 1])
      expect(play('frost', Array(4).fill([easy, true]))).toEqual([2, 2, 2, 1])
    })
    it('성기사: 5문제 동안 틀려도 연속이 안 끊긴다', () => {
      let st = castSkill(full, 0, skill('paladin')).stats
      const a = rushAnswer(st, 0, easy, false)
      expect([a.kept, a.stats.k, a.stats.w]).toEqual([true, 4, 1])
      st = a.stats
      for (let i = 0; i < 4; i++) st = rushAnswer(st, 0, easy, true).stats
      expect([st.k, st.fx]).toEqual([8, null])
      expect(rushAnswer(st, 0, easy, false).stats.k).toBe(0)
    })
    it('어느 직업도 유난히 세거나 약하지 않다 — 75% 맞히는 학생이 바로바로 쓸 때', () => {
      const run = (hero) => {
        let seed = 7
        const rnd = () => (seed = (seed * 48271) % 2147483647) / 2147483647
        let st = null
        for (let i = 0; i < 6000; i++) {
          const c = castSkill(st, 0, hero.skill, 1 - (i % 100) / 100)
          if (c) st = c.stats
          st = rushAnswer(st, 0, easy, rnd() < 0.75).stats
        }
        return st.d / st.s
      }
      const power = HEROES.map(run)
      const mean = power.reduce((a, b) => a + b, 0) / power.length
      for (const [i, p] of power.entries()) expect(Math.abs(p / mean - 1), `${HEROES[i].name} ${p.toFixed(2)} / ${mean.toFixed(2)}`).toBeLessThan(0.12)
      // 보스 체력을 정할 때 쓰는 어림값과 크게 다르지 않다
      expect(Math.abs(mean - avgDamage([easy]))).toBeLessThan(0.35)
    })
    it('모든 직업에 스킬 설명과 이름이 있다', () => {
      for (const h of HEROES) {
        expect(h.special.length).toBeGreaterThan(1)
        expect(h.skill.text.length).toBeGreaterThan(5)
        expect(castSkill(full, 0, h.skill)).toBeTruthy()
      }
    })
  })

  it('보스가 받은 피해와 공격 순위', () => {
    const players = [
      { id: 'a', name: '가', d: 9, s: 7, t: 9, b: 4, u: 2, bd: { 0: 5, 1: 4 }, joinedAt: 1 },
      { id: 'b', name: '나', d: 9, s: 8, t: 10, b: 3, bd: { 0: 9 }, joinedAt: 2 },
      { id: 'c', name: '다', joinedAt: 3 },
    ]
    expect(rushDealt(players, 0)).toBe(14)
    expect(rushDealt(players, 1)).toBe(4)
    expect(rushDealt(players, 2)).toBe(0)
    expect(rankRush(players).map((p) => `${p.id}${p.rank}:${p.score}`)).toEqual(['b1:9', 'a1:9', 'c3:0'])
    expect(rankRush(players, 1).map((p) => `${p.id}${p.rank}:${p.score}`)).toEqual(['a1:4', 'b2:0', 'c2:0'])
    expect(rankRush(players).map((p) => p.skills)).toEqual([0, 2, 0])
    expect(rushAccuracy(players)).toEqual({ tried: 19, right: 15, accuracy: 79 })
    expect(rushAccuracy([])).toEqual({ tried: 0, right: 0, accuracy: 0 })
  })
  it('많이 틀린 문제: 두 명 이상 틀린 것만, 틀린 사람이 많은 순', () => {
    const players = [{ x: { 3: 1, 5: 4 } }, { x: { 3: 2, 7: 1 } }, { x: { 3: 1, 7: 1, 9: 1 } }, {}]
    expect(mostMissed(players)).toEqual([{ i: 3, who: 3, n: 4 }, { i: 7, who: 2, n: 2 }])
    expect(mostMissed(players, 1)).toHaveLength(1)
    expect(mostMissed([])).toEqual([])
  })

  describe('끝없이 나오는 보스', () => {
    const pool = setOf('bundled:fraction-multiply-5-2-ch1').questions
    const bosses = planRushBosses(5)
    // 반의 속도(1인 1초당 피해)가 pace일 때 한 판을 끝까지
    const play = (total, players, rate) => {
      const log = []
      for (;;) {
        const b = nextRushBoss({ bosses, log, total, players, pool })
        if (!b) return log
        const left = rushLeft(total, log)
        const need = b.maxHp / (players * rate)
        const defeated = need <= left
        const usedSecs = defeated ? need : left
        log.push({ ...b, defeated, usedSecs, players, dealt: defeated ? b.maxHp : players * rate * left })
        expect(log.length).toBeLessThan(60)
      }
    }
    const base = (rushReach(pool, 60) / 60) * 0.75 * avgDamage(pool)

    it('보스 25마리가 모두 다르고, 문지기 → 강적 → 용이 되풀이된다', () => {
      expect(bosses).toEqual(planRushBosses(5))
      expect(new Set(bosses.map((b) => b.art)).size).toBe(BOSS_ROSTER.length)
      expect(bosses.slice(0, 6).map((b) => b.tier)).toEqual([1, 2, 3, 1, 2, 3])
      expect(planRushBosses(6)[0].art === bosses[0].art && planRushBosses(7)[0].art === bosses[0].art).toBe(false)
    })
    it('빨리 푸는 반일수록 보스를 더 많이 잡고, 마지막은 최종 보스다', () => {
      const killed = [0.6, 1, 1.6, 2.5].map((m) => play(900, 25, base * m).filter((b) => b.defeated).length)
      expect(killed).toEqual([...killed].sort((a, b) => a - b))
      expect(killed[3]).toBeGreaterThan(killed[0])
      expect(killed[1]).toBeGreaterThanOrEqual(3)
      for (const total of RUSH_TOTALS) {
        const log = play(total, 25, base)
        expect(log.some((b) => b.final)).toBe(true)
        expect(log.find((b) => b.final).tier).toBe(3)
        expect(log.reduce((n, b) => n + b.usedSecs, 0)).toBeLessThanOrEqual(total + 1)
      }
      expect(play(1800, 25, base).length).toBeGreaterThan(play(600, 25, base).length)
    })
    it('느린 반도 첫 보스부터 막히지 않게, 두 번째부터는 반의 속도에 맞춘다', () => {
      const slow = play(900, 25, base * 0.5)
      expect(slow[0].defeated).toBe(true)
      expect(slow[1].maxHp).toBeLessThan(slow[0].maxHp * 1.2)
      expect(rushSpeed(pool, [])).toBe(null)
      expect(rushSpeed(pool, slow.slice(0, 1))).toBeCloseTo(0.5, 1)
    })
    it('시간이 거의 없으면 새 보스를 부르지 않는다. 학생이 없어도 체력은 1 이상', () => {
      expect(nextRushBoss({ bosses, log: [{ usedSecs: 900 - RUSH_MIN_LEFT + 1 }], total: 900, players: 25, pool })).toBe(null)
      expect(nextRushBoss({ bosses: [], total: 900, players: 25, pool })).toBe(null)
      expect(nextRushBoss({ bosses, total: 900, players: 0, pool }).maxHp).toBeGreaterThanOrEqual(1)
      expect(nextRushBoss({ bosses, total: 900, players: 25, pool: [] }).maxHp).toBeGreaterThan(1)
      expect(RUSH_TOTALS).toContain(RUSH_TOTAL)
      expect(rushBossSecs(0)).toBeLessThan(rushBossSecs(2))
      expect(rushBossSecs(50)).toBe(320)
    })
    it('끝난 뒤 별', () => {
      const L = (...list) => list.map(([defeated, final]) => ({ defeated: !!defeated, final: !!final }))
      expect(rushGrade([]).stars).toBe(0)
      expect(rushGrade(L([0, 1])).stars).toBe(0)
      expect(rushGrade(L([1], [0, 1])).stars).toBe(1)
      expect(rushGrade(L([1], [1], [0, 1])).stars).toBe(2)
      expect(rushGrade(L([1], [1], [1, 1], [0]))).toMatchObject({ stars: 3, text: '최종 보스까지 3마리를 물리쳤어요' })
      expect(rushGrade(L([1], [1, 1])).stars).toBe(3)
    })
  })

  it('한 문제에 걸리는 시간 어림', () => {
    const ox = Array.from({ length: 10 }, () => ({ type: 'true_false', question: '짧은 문제' }))
    const word = Array.from({ length: 10 }, () => ({ type: 'short_answer', figure: {}, question: '아주 긴 문장제 문제 '.repeat(8) }))
    expect(expectedSecs(ox[0])).toBeLessThan(expectedSecs(word[0]))
    expect(rushReach(ox, 300)).toBeGreaterThan(rushReach(word, 300)) // 짧은 문제는 더 많이 푼다
    expect(rushReach(ox, 600)).toBeCloseTo(rushReach(ox, 300) * 2)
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
    // 읽는 시간은 짧다(0.7~1.5초) — 아이들이 '보기가 너무 늦게 눌린다'고 해서 줄였다
    expect(readLockMs({ type: 'true_false', question: '짧다' })).toBe(700)
    expect(readLockMs({ type: 'multiple_choice', question: '가'.repeat(30) })).toBe(1100)
    expect(readLockMs({ type: 'multiple_choice', question: '가'.repeat(200) })).toBe(1500)
    // 이미 읽은 문제(다시 나온 문제·다시 보이는 문제)는 잘못 누르는 것만 막는다
    expect(readLockMs({ type: 'multiple_choice', question: '가'.repeat(200) }, true)).toBe(READ_AGAIN_MS)
    expect(readLockMs({ type: 'short_answer', question: '가'.repeat(200) }, true)).toBe(0)
    expect(READ_AGAIN_MS).toBeLessThanOrEqual(600)
  })
  it('읽는 시간이 짧아도 찍으면 손해다 — 찍어서 틀리면 쉬고, 이어지면 멈춘다', () => {
    // 찍는 아이를 그대로 돌려 본다: 보기가 눌리자마자 고르고(맞힐 확률 p), 틀리면 쉬는 시간이나 멈춤을 다 기다린다
    const perSec = (q, p, n = 400) => {
      let seed = 7
      const rnd = () => (seed = (seed * 48271) % 2147483647) / 2147483647
      let st = null
      let ms = 0
      let dealt = 0
      for (let i = 0; i < n; i++) {
        const ok = rnd() < p
        const r = rushAnswer(st, 0, q, ok, i, { fast: !ok })
        st = r.stats
        dealt += r.damage
        ms += readLockMs(q) + 300 + (ok ? 950 : r.pause || stunMs(st.w))
      }
      return dealt / (ms / 1000)
    }
    // 제대로 푸는 아이: 한 문제에 8초(○×)·14초(고르기)를 쓰고 85%를 맞힌다. 스킬 몫은 양쪽 다 빼고 견준다
    const honest = (secs) => 0.85 / (secs + 0.85 * 0.95 + 0.15 * 4)
    const ox = { type: 'true_false', question: '가'.repeat(40), difficulty: 1 }
    const four = { type: 'multiple_choice', question: '가'.repeat(40), difficulty: 1 }
    expect(honest(8)).toBeGreaterThan(perSec(ox, 0.5) * 1.3)
    expect(honest(14)).toBeGreaterThan(perSec(four, 0.25) * 1.3)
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
      { icon: '⚔️', title: '공격왕', names: ['가'], more: 0, ids: ['a'], text: '피해 20' },
      { icon: '📚', title: '문제왕', names: ['가'], more: 0, ids: ['a'], text: '12문제 맞힘' },
      { icon: '🎯', title: '정확왕', names: ['나'], more: 0, ids: ['b'], text: '정답률 100%' },
      { icon: '🔥', title: '연속왕', names: ['나'], more: 0, ids: ['b'], text: '7번 연속' },
    ])
    expect(rushAwards(ranking.map((p) => ({ ...p, skills: p.id === 'c' ? 4 : 1 }))).at(-1)).toEqual({ icon: '✨', title: '스킬왕', names: ['다'], more: 0, ids: ['c'], text: '4번 사용' })
    expect(rushAwards([{ id: 'z', name: '하', rank: 1, score: 0, right: 0, tried: 2, best: 0 }])).toEqual([])
  })
  it('역할 시상: 역할마다 제 몫을 가장 잘한 친구가 받고, 같은 점수면 함께 받는다', () => {
    const p = (id, role, more = {}) => ({ id, name: id.toUpperCase(), role, rank: 9, score: 1, right: 1, tried: 1, best: 1, skills: 0, mh: 0, mk: 0, gd: 0, ...more })
    const ranking = [
      p('t1', 'tank', { mk: 9, mh: 12 }), p('t2', 'tank', { mk: 6, mh: 14 }),
      p('m1', 'magic', { mk: 3, mh: 5 }), p('m2', 'magic', { mk: 3, mh: 4 }),
      p('h1', 'heal', { skills: 2, mk: 0, mh: 2 }), p('h2', 'heal', { skills: 1, mk: 3, mh: 3 }),
      p('d1', 'dps', { gd: 18, mh: 1 }), p('d2', 'dps', { gd: 4, mh: 6, mk: 6 }),
    ]
    const got = roleAwards(ranking)
    expect(got.map((a) => a.title)).toEqual(['최고의 방패', '주문 차단왕', '최고의 치유사', '그로기 공격왕', '협동왕'])
    expect(got[0]).toEqual({ icon: '🛡️', title: '최고의 방패', names: ['T1'], more: 0, ids: ['t1'], text: '방패 9점' })
    expect(got[1].ids).toEqual(['m1', 'm2']) // 같은 점수 — 함께 받는다
    expect(got[2].ids).toEqual(['h1']) // 치유 스킬 2번(12점) > 스킬 1번 + 정화 3(9점)
    expect(got[2].text).toBe('치유 스킬 2번')
    expect(got[3]).toMatchObject({ ids: ['d1'], text: '그로기 피해 18' })
    expect(got[4]).toMatchObject({ ids: ['t2'], text: '함께 막기 14점' }) // 협동왕은 역할과 상관없다
    // 그 역할이 없거나 아무도 한 일이 없으면 그 상은 없다
    expect(roleAwards(ranking.filter((x) => x.role !== 'heal')).map((a) => a.title)).not.toContain('최고의 치유사')
    expect(roleAwards([p('a', 'tank'), p('b', 'dps')])).toEqual([])
    expect(roleAwards([{ id: 'old', name: '옛', rank: 1, score: 3 }])).toEqual([]) // 예전 방의 순위(역할 기록이 없다)
    // 25명 — 같은 점수가 많으면 이름은 셋까지, 나머지는 몇 명인지만
    const many = Array.from({ length: 25 }, (_, i) => p('s' + i, 'tank', { mk: 3, mh: 3 }))
    expect(roleAwards(many)[0]).toMatchObject({ names: ['S0', 'S1', 'S2'], more: 22 })
    expect(roleAwards(many)[0].ids.length).toBe(25)
    // 내가 받은 상
    expect(myAwards(ranking, 'd1').map((a) => a.title)).toEqual(['그로기 공격왕'])
    expect(myAwards(ranking, 'm2').map((a) => a.title)).toEqual(['주문 차단왕'])
    expect(myAwards(ranking, null)).toEqual([])
  })
})

describe('치유사 시상 — 깨운 친구', () => {
  it('깨운 친구(wu)도 치유사 점수에 친다(한 명 3점) · 순위에 wu가 실린다', () => {
    const players = [
      { id: 'a', name: '가', hero: 'water', joinedAt: 1, d: 5, s: 5, t: 5, u: 1, wu: 2 },
      { id: 'b', name: '나', hero: 'paladin', joinedAt: 2, d: 9, s: 9, t: 9, u: 1 },
      { id: 'c', name: '다', hero: 'paladin', joinedAt: 3, d: 2, s: 2, t: 2, wu: 0, mk: 4 },
    ]
    const ranking = rankRush(players).map((p) => ({ ...p, role: 'heal' }))
    expect(ranking.find((p) => p.id === 'a').wu).toBe(2)
    expect(ranking.find((p) => p.id === 'b').wu).toBe(0)
    const heal = roleAwards(ranking).find((a) => a.title === '최고의 치유사')
    expect(heal.ids).toEqual(['a']) // 6 + 6 = 12 > 6 > 4
    expect(heal.text).toBe('치유 1번 · 깨우기 2명')
    // 깨운 적이 없으면 예전 글 그대로
    const old = roleAwards(ranking.filter((p) => p.id !== 'a')).find((a) => a.title === '최고의 치유사')
    expect(old.ids).toEqual(['b'])
    expect(old.text).toBe('치유 스킬 1번')
  })
})


describe('찍기 멈춤 — 찍어서 계속 틀리면 잠깐 멈춘다', () => {
  const mc = { type: 'multiple_choice', question: '가'.repeat(40), choices: ['1', '2', '3', '4'], answer: 0 }
  const sa = { type: 'short_answer', question: '가'.repeat(40), answer: '3' }
  // 답을 차례로 낸다 — 'o' 맞힘 · 'f' 빨리 찍어 틀림 · 'x' 천천히 풀고 틀림. 돌려주는 것: 답마다 멈춘 시간(ms)
  const play = (marks, q = mc) => {
    let st = null
    const out = []
    for (const m of marks) {
      const r = rushAnswer(st, 0, q, m === 'o', 0, { fast: m === 'f' })
      st = r.stats
      out.push(r.pause)
    }
    return { out, st }
  }
  it('풀 만한 시간 — 고르는 문제는 읽는 시간이 끝나고 2초, 쓰는 문제는 5~8초', () => {
    expect(guessFastMs(mc)).toBe(Math.max(1800, Math.min(4500, 1200 + 55 * mc.question.length)) + 2000) // 읽는 시간 잠금(readLockMs)이 짧아져도 그대로다
    expect(guessFastMs({ type: 'true_false', question: '짧다' })).toBe(3800)
    expect(guessFastMs({ type: 'short_answer', question: '짧다' })).toBe(5000)
    expect(guessFastMs({ type: 'short_answer', question: '가'.repeat(50) })).toBe(6000)
    expect(guessFastMs({ type: 'short_answer', question: '가'.repeat(300) })).toBe(8000)
    expect(guessFastMs(null)).toBe(0)
  })
  it('빨리 찍어서 틀린 답이 2번이면 멈춘다 — 20초 → 30초 → 45초로 길어진다', () => {
    expect(play('ff').out).toEqual([0, 20000])
    // 5번째부터는 '연달아 4번 틀림'에도 걸려, 틀릴 때마다 멈춘다(시간은 줄지 않는다)
    expect(play('ffffffff').out).toEqual([0, 20000, 0, 30000, 30000, 45000, 45000, 45000])
    expect(play('ffoffoff').out).toEqual([0, 20000, 0, 0, 20000, 0, 0, 20000])
    expect(GUESS_STEPS).toEqual([20000, 30000, 45000])
  })
  it('사이에 천천히 틀린 답이 끼어도, 최근 4문제 안에 2번이면 멈춘다', () => {
    expect(play('fxf').out).toEqual([0, 0, 20000])
    expect(play('fxxf').out.slice(0, 3)).toEqual([0, 0, 0])
    expect(play('foof').out).toEqual([0, 0, 0, 20000]) // 맞혀도 최근 4문제 안이면 센다(O·X 문제를 번갈아 찍는 것을 막는다)
    expect(play('fooof').out).toEqual([0, 0, 0, 0, 0]) // 4문제를 벗어났다
  })
  it('맞히면 멈춤 단계가 처음(20초)으로 돌아간다', () => {
    expect(play('ffff').out[3]).toBe(30000)
    expect(play('ffoff').out[4]).toBe(20000)
    expect(play('ffoff').st.gl).toBe(1)
  })
  it('천천히 풀었어도 4번 연달아 틀리면 20초 — 길어지지 않는다', () => {
    expect(GUESS_RUN).toBe(4)
    expect(play('xxx').out).toEqual([0, 0, 0])
    expect(play('xxxxxx').out).toEqual([0, 0, 0, 20000, 20000, 20000])
    expect(play('xxxoxxx').out).toEqual([0, 0, 0, 0, 0, 0, 0]) // 사이에 맞혔다
    expect(play('xxxx', sa).st).toMatchObject({ w: 4, gz: 1, gl: 0, gh: 'xxxx' })
  })
  it('빨리 낸 답이라도 맞혔으면 찍은 답으로 세지 않는다', () => {
    let st = null
    for (let i = 0; i < 6; i++) {
      const r = rushAnswer(st, 0, mc, true, 0, { fast: true })
      st = r.stats
      expect(r.pause).toBe(0)
    }
    expect(st).toMatchObject({ gz: 0, gl: 0, gh: 'oooo' })
  })
  it('멈춘 횟수를 센다 · 예전 기록(칸이 없는 기록)도 그대로 받는다', () => {
    expect(play('ffff').st.gz).toBe(2)
    const old = { s: 3, d: 3, k: 0, b: 2, t: 5, w: 1 }
    const r = rushAnswer(old, 0, mc, false, 0, { fast: true })
    expect(r.pause).toBe(0)
    expect(r.stats).toMatchObject({ s: 3, t: 6, w: 2, gh: 'f', gl: 0, gz: 0 })
    expect(guessCheck(undefined, false, true, 1)).toMatchObject({ pause: 0, why: '' })
    expect(guessCheck({ gh: 'f' }, false, true, 2)).toMatchObject({ pause: 20000, why: 'fast', gz: 1 })
    expect(guessCheck({ gh: 'xxx' }, false, false, 4)).toMatchObject({ pause: 20000, why: 'run' })
  })
})
