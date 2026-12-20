import { describe, it, expect } from 'vitest'
import questions from '../src/data/averageChanceQuestions.json'
import { BUNDLED_SETS } from '../src/data/bundledSets.js'
import { isCorrect } from '../src/utils/questionPicker.js'

const n = (s) => Number(s)

describe('부르마블 · 5-2 6단원 평균과 가능성', () => {
  it('세트가 맨 앞에 내장돼 있고 문제 번호가 겹치지 않는다', () => {
    expect(BUNDLED_SETS.some((s) => s.id === 'bundled:average-chance-5-2-ch6')).toBe(true)
    expect(questions.length).toBeGreaterThanOrEqual(100)
    const ids = new Set()
    for (const s of BUNDLED_SETS) for (const q of s.questions) {
      if (s.id === 'bundled:average-chance-5-2-ch6') expect(ids.has(q.id), q.id).toBe(false)
      ids.add(q.id)
    }
  })

  it('풀이 속 덧셈·곱셈·나눗셈·뺄셈이 모두 맞다', () => {
    let checked = 0
    for (const q of questions) {
      const t = `${q.question} ${q.explanation}`
      // (a + b + c) ÷ k = s ÷ k = m
      for (const [, list, k, s, k2, m] of t.matchAll(/\(([\d +]+)\) ÷ (\d+) = (\d+) ÷ (\d+) = ([\d.]+)/g)) {
        const sum = list.split('+').reduce((x, y) => x + n(y), 0)
        expect(sum, `${q.id} 합`).toBe(n(s))
        expect(k2).toBe(k)
        expect(n(s) / n(k), `${q.id} 평균`).toBe(n(m))
        checked++
      }
      for (const [, a, b, c] of t.matchAll(/(\d+) × (\d+) = (\d+)/g)) {
        expect(n(a) * n(b), `${q.id}: ${a} × ${b}`).toBe(n(c))
        checked++
      }
      for (const [, a, b, c] of t.matchAll(/(?<![\d)] )(\d+) ÷ (\d+) = (\d+(?:\.\d+)?)/g)) {
        expect(n(a) / n(b), `${q.id}: ${a} ÷ ${b}`).toBe(n(c))
        checked++
      }
      for (const [, a, list, a2, s, d] of t.matchAll(/(\d+) − \(([\d +]+)\) = (\d+) − (\d+) = (\d+)/g)) {
        const sum = list.split('+').reduce((x, y) => x + n(y), 0)
        expect(a2).toBe(a)
        expect(sum, `${q.id} 괄호 합`).toBe(n(s))
        expect(n(a) - sum, `${q.id} 뺄셈`).toBe(n(d))
        checked++
      }
    }
    expect(checked).toBeGreaterThan(60)
  })

  it('평균 구하기 단답 정답은 풀이의 마지막 값과 같다', () => {
    for (const q of questions.filter((x) => x.type === 'short_answer' && x.category.startsWith('평균'))) {
      // 풀이 어딘가에 '= 정답'이 나와야 한다 (마지막 계산 결과)
      expect(new RegExp(`= ${q.answer}(?![\\d.])`).test(q.explanation), `${q.id}: ${q.answer} / ${q.explanation}`).toBe(true)
    }
  })

  it('가능성을 수로 나타낸 답은 0, 1/2, 1 가운데 하나이고 알맞은 입력 칸을 쓴다', () => {
    for (const q of questions.filter((x) => x.category === '가능성을 수로 나타내기' && x.type === 'short_answer')) {
      expect(['0', '1/2', '1']).toContain(q.answer)
      expect(q.inputMode, `${q.id}: 입력 칸 모양으로 답이 드러나면 안 된다`).toBe('fraction')
      expect(isCorrect(q, q.answer)).toBe(true)
    }
  })

  it('가능성은 약분한 수로만 맞다 (2/4, 3/6은 틀림 — 약분은 꼭)', () => {
    const half = questions.find((x) => x.type === 'short_answer' && x.answer === '1/2')
    expect(isCorrect(half, '1/2')).toBe(true)
    for (const w of ['2/4', '3/6', '4/8', '0.5']) expect(isCorrect(half, w), w).toBe(false)
    const one = questions.find((x) => x.type === 'short_answer' && x.category === '가능성을 수로 나타내기' && x.answer === '1')
    expect(isCorrect(one, '1')).toBe(true)
    expect(isCorrect(one, '2/2')).toBe(false)
  })

  it('평균 답은 모두 자연수 (자연수 ÷ 자연수의 소수 몫은 6학년)', () => {
    for (const q of questions.filter((x) => x.category.startsWith('평균'))) {
      const t = `${q.question} ${q.explanation} ${q.choices.join(' ')}`
      expect(/\d\.\d/.test(t), `${q.id}: ${t}`).toBe(false)
    }
  })

  it('형식: 난이도 1~3, 객관식 답은 보기 안·보기끼리 다름, 단답은 정수/분수 입력', () => {
    for (const q of questions) {
      expect([1, 2, 3]).toContain(q.difficulty)
      if (q.type === 'multiple_choice') {
        expect(q.answer).toBeGreaterThanOrEqual(0)
        expect(q.answer).toBeLessThan(q.choices.length)
        expect(new Set(q.choices).size, q.id).toBe(q.choices.length)
      } else {
        expect(['integer', 'fraction']).toContain(q.inputMode)
        expect(isCorrect(q, q.answer), q.id).toBe(true)
      }
    }
  })
})
