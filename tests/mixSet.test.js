import { describe, it, expect, beforeAll } from 'vitest'
import { BUNDLED_SETS, buildMixSet, mixIdOf, mixParts, isMixId, SEMESTER_MIX_IDS } from '../src/data/bundledSets.js'
import { pickQuestion } from '../src/utils/questionPicker.js'
import { unitOfQuestion } from '../src/data/units.js'

const store = {}
beforeAll(() => {
  globalThis.window = globalThis.window || {}
  globalThis.localStorage = { getItem: (k) => store[k] ?? null, setItem: (k, v) => { store[k] = String(v) }, removeItem: (k) => { delete store[k] } }
})

describe('여러 단원 섞기 (총정리)', () => {
  it('처음에는 수학 5-2 단원을 모두 섞는다', () => {
    expect(SEMESTER_MIX_IDS).toEqual(expect.arrayContaining([
      'bundled:cuboid-5-2-ch5', 'bundled:average-chance-5-2-ch6', 'bundled:decimal-multiply-5-2-ch4', 'bundled:congruence-symmetry-5-2-ch3', 'bundled:fraction-multiply-5-2-ch1',
    ]))
    expect(SEMESTER_MIX_IDS.length).toBe(5)
  })

  it('섞은 세트는 단원 문제를 모두 담고, 문제마다 원래 단원 이름이 실린다', () => {
    const id = mixIdOf(SEMESTER_MIX_IDS)
    expect(isMixId(id)).toBe(true)
    const mix = buildMixSet(id)
    const parts = mixParts(id)
    expect(mix.questions.length).toBe(parts.reduce((n, s) => n + s.questions.length, 0))
    expect(new Set(mix.questions.map((q) => q.id)).size).toBe(mix.questions.length)
    for (const q of mix.questions) {
      const home = parts.find((s) => s.questions.some((x) => x.id === q.id))
      expect(q.unit).toBe(home.name)
      expect(unitOfQuestion(q)).toBe(home.name) // 오답 노트·통계는 원래 단원으로
    }
    // 원래 세트의 문제는 건드리지 않는다
    expect(BUNDLED_SETS[0].questions[0].unit).toBeUndefined()
  })

  it('고른 순서와 상관없이 같은 번호가 되고, 한 단원뿐이면 섞지 않는다', () => {
    const a = mixIdOf(['bundled:cuboid-5-2-ch5', 'bundled:average-chance-5-2-ch6'])
    const b = mixIdOf(['bundled:average-chance-5-2-ch6', 'bundled:cuboid-5-2-ch5'])
    expect(a).toBe(b)
    expect(buildMixSet(mixIdOf(['bundled:cuboid-5-2-ch5']))).toBe(null)
    expect(buildMixSet('mix:없는세트+또없는세트')).toBe(null)
  })

  it('단원이 고르게 돌아가며 나온다 (문제가 많은 단원만 나오지 않는다)', () => {
    const mix = buildMixSet(mixIdOf(SEMESTER_MIX_IDS))
    const used = []
    const count = {}
    for (let i = 0; i < 50; i++) {
      const { question } = pickQuestion(1 + (i % 3), used, mix.questions)
      used.push(question.id)
      count[question.unit] = (count[question.unit] || 0) + 1
    }
    expect(Object.keys(count).length).toBe(5)
    for (const n of Object.values(count)) expect(n).toBe(10)
    expect(new Set(used).size).toBe(50)
  })

  it('고른 섞기 세트를 기억하고, 이어하기 때 그 세트로 돌아간다', async () => {
    const { useQuestionStore } = await import('../src/stores/questionStore.js')
    const { useGameStore } = await import('../src/stores/gameStore.js')
    const { persistSnapshot } = await import('../src/utils/persistence.js')
    const id = mixIdOf(['bundled:cuboid-5-2-ch5', 'bundled:decimal-multiply-5-2-ch4'])
    await useQuestionStore.getState().selectSet(id)
    expect(useQuestionStore.getState().selectedSetId).toBe(id)
    expect(store['boomarble_question_set']).toBe(id)
    const count = (setId) => BUNDLED_SETS.find((x) => x.id === setId).questions.length
    expect(useQuestionStore.getState().activeQuestions.length).toBe(count('bundled:cuboid-5-2-ch5') + count('bundled:decimal-multiply-5-2-ch4'))
    useGameStore.getState().initGame([{ name: 'A' }, { name: 'B' }])
    persistSnapshot(useGameStore.getState())
    await useQuestionStore.getState().selectSet('bundled:korean-dialect-ch3')
    useGameStore.getState().resumeGame()
    expect(useQuestionStore.getState().selectedSetId).toBe(id)
    expect(useQuestionStore.getState().activeQuestions.every((q) => q.unit)).toBe(true)
  })
})
