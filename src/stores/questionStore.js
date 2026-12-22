import { create } from 'zustand'
import { BUNDLED_SETS, DEFAULT_BUNDLED_ID, getBundledSet, isMixId, buildMixSet } from '../data/bundledSets.js'

// 마지막으로 고른 문제 세트를 이 기기에 기억한다 — 새 단원이 목록 맨 앞에 추가돼도 선생님이 고른 세트가 그대로 유지되게
const LAST_SET_KEY = 'boomarble_question_set'
function readLastSet() {
  try {
    const raw = localStorage.getItem(LAST_SET_KEY)
    if (!raw) return null
    return raw.startsWith('bundled:') || isMixId(raw) ? raw : Number(raw)
  } catch {
    return null
  }
}
function rememberSet(id) {
  try {
    localStorage.setItem(LAST_SET_KEY, String(id))
  } catch {
    // 저장이 막혀 있어도 게임은 그대로
  }
}
const lastSet = readLastSet()
const startMix = isMixId(lastSet) ? buildMixSet(lastSet) : null
const START_ID = startMix ? startMix.id : typeof lastSet === 'string' && getBundledSet(lastSet) ? lastSet : DEFAULT_BUNDLED_ID
const START_SET = startMix || getBundledSet(START_ID)
import {
  listQuestionSets,
  loadQuestions,
  saveQuestionSet,
  deleteQuestionSet,
} from '../db/dexie.js'

export const useQuestionStore = create((set, get) => ({
  bundledSets: BUNDLED_SETS,
  sets: [],
  selectedSetId: START_ID,
  activeQuestions: START_SET.questions,
  activeUnit: START_SET.name, // 지금 고른 단원 이름 — 오답 노트에 함께 저장 (섞기에서는 문제마다 원래 단원이 실려 있다)

  // 직접 올린 세트(숫자 번호)를 마지막에 골랐으면 켤 때 다시 불러온다
  async restoreLastSet() {
    if (typeof lastSet === 'number' && Number.isFinite(lastSet) && get().selectedSetId !== lastSet) {
      try {
        await get().selectSet(lastSet)
      } catch {
        // 지워진 세트면 기본 세트 그대로
      }
    }
  },

  async refresh() {
    try {
      const sets = await listQuestionSets()
      set({ sets })
    } catch (e) {
      console.error('문제 세트 목록 로드 실패', e)
    }
  },

  async createSet(name, subject, questions) {
    const id = await saveQuestionSet({ name, subject }, questions)
    await get().refresh()
    return id
  },

  async selectSet(id) {
    // 여러 단원 섞기 ('mix:…')
    if (isMixId(id)) {
      const mix = buildMixSet(id)
      if (mix) {
        set({ selectedSetId: mix.id, activeQuestions: mix.questions, activeUnit: mix.name })
        rememberSet(mix.id)
      }
      return
    }
    // 번들 세트 (문자열 id로 시작하는 'bundled:*')
    if (typeof id === 'string' && id.startsWith('bundled:')) {
      const bundled = getBundledSet(id)
      if (bundled) {
        set({ selectedSetId: id, activeQuestions: bundled.questions, activeUnit: bundled.name })
        rememberSet(id)
        return
      }
    }
    // 사용자 업로드 세트 (숫자 id)
    if (id == null) {
      set({
        selectedSetId: DEFAULT_BUNDLED_ID,
        activeQuestions: getBundledSet(DEFAULT_BUNDLED_ID).questions,
        activeUnit: getBundledSet(DEFAULT_BUNDLED_ID).name,
      })
      return
    }
    const questions = await loadQuestions(id)
    if (!questions?.length) return // 지워진 세트 — 지금 세트 그대로
    const meta = get().sets.find((s) => s.id === id)
    set({ selectedSetId: id, activeQuestions: questions, activeUnit: meta?.name || '직접 올린 문제' })
    rememberSet(id)
  },

  async deleteSet(id) {
    await deleteQuestionSet(id)
    if (get().selectedSetId === id) {
      set({
        selectedSetId: DEFAULT_BUNDLED_ID,
        activeQuestions: getBundledSet(DEFAULT_BUNDLED_ID).questions,
      })
    }
    await get().refresh()
  },
}))

export const SAMPLE_SET_ID = DEFAULT_BUNDLED_ID
