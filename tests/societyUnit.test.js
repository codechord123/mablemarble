import { describe, it, expect } from 'vitest'
import { BUNDLED_SETS } from '../src/data/bundledSets.js'
import { isCorrect } from '../src/utils/questionPicker.js'

// 사회 5-2 2단원 — 역사 골든벨 문제를 부르마블 형식으로 옮긴 세트
const SOCIETY = ['bundled:joseon-society-5-2-ch2-1', 'bundled:joseon-late-5-2-ch2-2', 'bundled:joseon-late-plus-5-2-ch2-2'].map((id) =>
  BUNDLED_SETS.find((s) => s.id === id),
)

describe('부르마블 · 사회 5-2 2단원 (골든벨에서 옮긴 문제)', () => {
  it('세 세트가 있고 문제 수가 골든벨과 같다', () => {
    expect(SOCIETY.map((s) => s.questions.length)).toEqual([57, 107, 116])
  })
  it('문제 번호가 다른 세트와 겹치지 않는다', () => {
    const seen = new Set()
    for (const s of BUNDLED_SETS) for (const q of s.questions) {
      if (s.subject === '사회') expect(seen.has(q.id), q.id).toBe(false)
      seen.add(q.id)
    }
  })
  it('형식: 객관식은 보기 4개가 서로 다르고 정답이 그 안에, O/X는 O·X', () => {
    for (const s of SOCIETY) {
      for (const q of s.questions) {
        expect(['multiple_choice', 'true_false']).toContain(q.type)
        expect([1, 2, 3]).toContain(q.difficulty)
        expect(q.category, q.id).toBeTruthy()
        // '정답은 …이에요'만 되풀이하지 않고 까닭을 적는다
        expect(q.explanation.length, `${q.id} ${q.explanation}`).toBeGreaterThan(14)
        expect(q.explanation, q.id).not.toMatch(/^(맞는|틀린) 설명이에요\.?$|^정답은 ‘[^’]*’(이에요|예요)\.?$/)
        expect(q.question).not.toContain('[ ? ]')
        if (q.type === 'multiple_choice') {
          expect(q.choices.length).toBe(4)
          expect(new Set(q.choices).size, q.id).toBe(4)
          expect(q.answer).toBeGreaterThanOrEqual(0)
          expect(q.answer).toBeLessThan(4)
        } else {
          expect(q.choices).toEqual(['O', 'X'])
          expect([0, 1]).toContain(q.answer)
        }
        expect(isCorrect(q, q.answer)).toBe(true)
      }
    }
  })
  it('정답 자리가 한쪽으로 몰리지 않는다', () => {
    for (const s of SOCIETY) {
      const pos = [0, 0, 0, 0]
      s.questions.filter((q) => q.type === 'multiple_choice').forEach((q) => pos[q.answer]++)
      const total = pos.reduce((a, b) => a + b, 0)
      for (const n of pos) expect(n / total, `${s.name}: ${pos}`).toBeGreaterThan(0.1)
    }
  })
})
