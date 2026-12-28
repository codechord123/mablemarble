import { describe, it, expect } from 'vitest'
import { TUT_QUESTIONS, TUT_STEPS, TUT_HP, TUT_ENERGY, TUT_GAUGE, TUT_SKILL, tutInit, tutAnswer, tutFriend, tutSkill, tutCleared, tutNext, tutBack } from '../src/utils/raidTutorial.js'

describe('보스전 연습(튜토리얼)', () => {
  it('연습 문제는 답이 맞고 보기가 겹치지 않는다', () => {
    const calc = (q) => {
      const m = q.match(/^(\d+) ([+−×÷]) (\d+) = \?$/)
      const [a, b] = [Number(m[1]), Number(m[3])]
      return { '+': a + b, '−': a - b, '×': a * b, '÷': a / b }[m[2]]
    }
    expect(TUT_QUESTIONS.length).toBeGreaterThanOrEqual(6)
    for (const q of TUT_QUESTIONS) {
      expect(new Set(q.choices).size).toBe(q.choices.length)
      expect(q.choices[q.answer]).toBe(String(calc(q.q)))
      expect(q.why).toContain(String(calc(q.q)))
    }
  })
  it('공격 → 스킬 → 큰 기술 막기 → 안내 → 끝까지 차례대로 간다', () => {
    let s = tutInit()
    expect(TUT_STEPS.map((x) => x.id)).toEqual(['attack', 'skill', 'move', 'team', 'loot', 'done'])
    // 1) 공격 — 두 번 맞혀야 넘어간다. 틀리면 같은 문제가 다시 나온다
    expect(tutCleared(s)).toBe(false)
    s = tutAnswer(s, false)
    expect(s).toMatchObject({ qi: 0, hits: 0, hp: TUT_HP })
    expect(s.last.ok).toBe(false)
    s = tutAnswer(s, true)
    expect(s).toMatchObject({ qi: 1, hits: 1, hp: TUT_HP - 1, energy: 1 })
    expect(tutCleared(s)).toBe(false)
    s = tutAnswer(s, true)
    expect(tutCleared(s)).toBe(true)
    // 2) 스킬 — 에너지가 한 칸 모자란 채로 시작한다. 다 차야 쓸 수 있다
    s = tutNext(s)
    expect(s).toMatchObject({ step: 1, energy: TUT_ENERGY - 1, used: false, last: null })
    expect(tutSkill(s)).toBe(s)
    s = tutAnswer(s, true)
    expect(s.energy).toBe(TUT_ENERGY)
    expect(tutCleared(s)).toBe(false)
    const hp = s.hp
    s = tutSkill(s)
    expect(s).toMatchObject({ energy: 0, used: true, hp: hp - TUT_SKILL })
    expect(s.last.skill).toBe(true)
    expect(tutCleared(s)).toBe(true)
    // 3) 큰 기술 — 내가 맞히면 3점, 친구들이 나머지를 채우면 보스가 비틀거리고, 그때 때리면 2배
    s = tutNext(s)
    expect(s).toMatchObject({ step: 2, cast: true, grog: false, gauge: 0 })
    expect(tutFriend(s)).toBe(s) // 내가 먼저 맞혀야 친구들이 돕는다
    s = tutAnswer(s, true)
    expect(s).toMatchObject({ gauge: 3, cast: true })
    s = tutFriend(s)
    expect(s).toMatchObject({ gauge: TUT_GAUGE, cast: false, grog: true })
    expect(tutCleared(s)).toBe(false)
    const hp2 = s.hp
    s = tutAnswer(s, true)
    expect(s).toMatchObject({ hp: hp2 - 2, grogHit: true })
    expect(tutCleared(s)).toBe(true)
    // 4~6) 안내 — 그냥 넘긴다. 마지막에서는 더 넘어가지 않는다
    s = tutNext(s)
    expect(TUT_STEPS[s.step].id).toBe('team')
    expect(tutCleared(s)).toBe(true)
    expect(tutAnswer(s, true)).toBe(s) // 안내 화면에서는 문제를 풀지 않는다
    s = tutNext(tutNext(s))
    expect(TUT_STEPS[s.step].id).toBe('done')
    expect(tutCleared(s)).toBe(false)
    expect(tutNext(s)).toBe(s)
    // 앞으로 돌아가면 그 단계를 처음부터
    expect(tutBack(s)).toMatchObject({ step: 4 })
    expect(tutBack(tutNext(tutNext(tutInit())))).toMatchObject({ step: 1, energy: TUT_ENERGY - 1, used: false })
    expect(tutBack(tutInit())).toMatchObject({ step: 0 })
  })
  it('연습 보스는 쓰러지지 않는다(체력이 1 아래로 내려가지 않는다)', () => {
    let s = { ...tutInit(), hp: 2 }
    for (let i = 0; i < 5; i++) s = tutAnswer(s, true)
    expect(s.hp).toBe(1)
  })
})
