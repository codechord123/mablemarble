import { describe, it, expect, beforeAll } from 'vitest'

// 새 단원을 목록 맨 앞에 넣자 '이어하기' 한 게임에 엉뚱한 단원(직육면체) 문제가 나오던 일 — 다시 생기지 않게
const store = {}
beforeAll(() => {
  globalThis.window = globalThis.window || {}
  globalThis.localStorage = { getItem: (k) => store[k] ?? null, setItem: (k, v) => { store[k] = String(v) }, removeItem: (k) => { delete store[k] } }
})

describe('이어하기 · 문제 세트 유지', () => {
  it('문제 번호로 어느 내장 세트였는지 알아낸다', async () => {
    const { inferBundledSetId } = await import('../src/data/bundledSets.js')
    expect(inferBundledSetId(['dm001', 'dm014', 'dm077'])).toBe('bundled:decimal-multiply-5-2-ch4')
    expect(inferBundledSetId(['av003', 'av010'])).toBe('bundled:average-chance-5-2-ch6')
    expect(inferBundledSetId([])).toBe(null)
    expect(inferBundledSetId(['없는번호'])).toBe(null)
  })

  it('게임을 시작할 때 고른 세트를 기록하고, 이어하기 때 그 세트로 돌아간다', async () => {
    const { useGameStore } = await import('../src/stores/gameStore.js')
    const { useQuestionStore } = await import('../src/stores/questionStore.js')
    const { persistSnapshot } = await import('../src/utils/persistence.js')
    await useQuestionStore.getState().selectSet('bundled:decimal-multiply-5-2-ch4')
    useGameStore.getState().initGame([{ name: 'A' }, { name: 'B' }])
    expect(useGameStore.getState().questionSetId).toBe('bundled:decimal-multiply-5-2-ch4')
    expect(persistSnapshot(useGameStore.getState())).toBe(true)
    // 다른 세트(새 단원)가 골라진 상태에서 이어하기
    await useQuestionStore.getState().selectSet('bundled:cuboid-5-2-ch5')
    useGameStore.getState().resumeGame()
    expect(useQuestionStore.getState().selectedSetId).toBe('bundled:decimal-multiply-5-2-ch4')
    expect(useQuestionStore.getState().activeQuestions[0].id.startsWith('dm')).toBe(true)
  })

  it('세트를 적어 두지 않던 예전 이어하기 기록도 나온 문제 번호로 원래 단원을 찾는다', async () => {
    const { useGameStore } = await import('../src/stores/gameStore.js')
    const { useQuestionStore } = await import('../src/stores/questionStore.js')
    const old = JSON.parse(store['boomarble_save_v1'] || 'null') || (() => { throw new Error('스냅샷 열쇠 이름 확인') })()
    delete old.questionSetId
    old.usedQuestions = ['av001', 'av020', 'av045']
    store['boomarble_save_v1'] = JSON.stringify(old)
    await useQuestionStore.getState().selectSet('bundled:cuboid-5-2-ch5')
    useGameStore.getState().resumeGame()
    expect(useQuestionStore.getState().selectedSetId).toBe('bundled:average-chance-5-2-ch6')
  })

  it('마지막으로 고른 세트를 이 기기에 기억한다', async () => {
    const { useQuestionStore } = await import('../src/stores/questionStore.js')
    await useQuestionStore.getState().selectSet('bundled:congruence-symmetry-5-2-ch3')
    expect(store['boomarble_question_set']).toBe('bundled:congruence-symmetry-5-2-ch3')
  })
})
