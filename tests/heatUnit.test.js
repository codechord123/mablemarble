import { describe, it, expect } from 'vitest'
import { BUNDLED_SETS, DEFAULT_BUNDLED_ID, SEMESTER_MIX_IDS, inferBundledSetId } from '../src/data/bundledSets.js'
import { isCorrect } from '../src/utils/questionPicker.js'
import { unitOfQuestion } from '../src/data/units.js'
import { detectInputMode } from '../src/components/ui/FractionInput.jsx'
import { cellPlan } from '../src/utils/worksheet.js'

// 과학 5-2 3단원 열과 우리 생활 — 교과서와 단원평가를 바탕으로 만든 세트
const HEAT_ID = 'bundled:heat-5-2-ch3'
const HEAT = BUNDLED_SETS.find((s) => s.id === HEAT_ID)
const CATEGORIES = [
  '온도와 온도계',
  '온도가 다른 두 물체의 접촉',
  '고체에서 열의 이동(전도)',
  '액체와 기체에서 열의 이동(대류)',
  '빛에 의한 열의 이동(복사)',
  '열이 이동하는 여러 방식',
  '단열',
]

describe('부르마블 · 과학 5-2 3단원 열과 우리 생활', () => {
  it('세트가 맨 앞에 내장돼 있고, 수학 총정리 묶음에는 끼지 않는다', () => {
    expect(BUNDLED_SETS[0].id).toBe(HEAT_ID)
    expect(DEFAULT_BUNDLED_ID).toBe(HEAT_ID)
    expect(HEAT.subject).toBe('과학')
    expect(SEMESTER_MIX_IDS).not.toContain(HEAT_ID)
    expect(HEAT.questions.length).toBe(189)
  })

  it('문제 번호는 ht001부터 차례대로이고 다른 세트와 겹치지 않는다', () => {
    HEAT.questions.forEach((q, i) => expect(q.id).toBe('ht' + String(i + 1).padStart(3, '0')))
    const others = new Set()
    for (const s of BUNDLED_SETS) if (s.id !== HEAT_ID) for (const q of s.questions) others.add(q.id)
    for (const q of HEAT.questions) expect(others.has(q.id), q.id).toBe(false)
    expect(inferBundledSetId(['ht001', 'ht050', 'ht189'])).toBe(HEAT_ID)
    expect(unitOfQuestion({ id: 'ht001' })).toBe(HEAT.name)
  })

  it('갈래 일곱 가지가 모두 20문제 넘게 있다', () => {
    const count = Object.fromEntries(CATEGORIES.map((c) => [c, 0]))
    for (const q of HEAT.questions) {
      expect(CATEGORIES, q.id).toContain(q.category)
      count[q.category]++
    }
    for (const c of CATEGORIES) expect(count[c], c).toBeGreaterThan(20)
  })

  it('형식: 객관식은 보기 4개가 서로 다르고, O/X는 O·X, 단답형은 글로 쓰는 답', () => {
    const texts = new Set()
    for (const q of HEAT.questions) {
      expect(['multiple_choice', 'true_false', 'short_answer']).toContain(q.type)
      expect([1, 2, 3]).toContain(q.difficulty)
      // 같은 문제 글이 두 번 나오지 않는다
      expect(texts.has(q.question), q.id).toBe(false)
      texts.add(q.question)
      // 문제는 섞여 나오므로 앞 문제를 가리키는 말이나 줄바꿈을 쓰지 않는다
      expect(q.question, q.id).not.toMatch(/\n|위 실험|위의 실험|앞의 문제|위 그림|다음 그림/)
      // '정답은 …이에요'만 되풀이하지 않고 까닭을 적는다
      expect(q.explanation.length, `${q.id} ${q.explanation}`).toBeGreaterThan(14)
      expect(q.explanation, q.id).not.toMatch(/^(맞는|틀린) 설명이에요\.?$|^정답은 ‘[^’]*’(이에요|예요)\.?$/)
      if (q.type === 'multiple_choice') {
        expect(q.choices.length, q.id).toBe(4)
        expect(new Set(q.choices).size, q.id).toBe(4)
        expect(q.answer).toBeGreaterThanOrEqual(0)
        expect(q.answer).toBeLessThan(4)
      } else if (q.type === 'true_false') {
        expect(q.choices).toEqual(['O', 'X'])
        expect([0, 1]).toContain(q.answer)
      } else {
        expect(q.choices).toEqual([])
        expect(typeof q.answer).toBe('string')
        // 숫자 칸이 아니라 글자 칸이 떠야 한다
        expect(q.inputMode, q.id).toBe('text')
        expect(detectInputMode(q.answer), q.id).toBe('text')
        // 띄어 쓰거나 붙여 써도 맞고, 엉뚱한 답은 틀린다
        expect(isCorrect(q, ' ' + q.answer.split(',')[0] + ' ')).toBe(true)
        expect(isCorrect(q, '모름')).toBe(false)
      }
      expect(isCorrect(q, q.answer), q.id).toBe(true)
    }
  })

  it('모든 문제가 학습지 칸에 들어간다', () => {
    const lost = HEAT.questions.filter((q) => !cellPlan(q, true)).map((q) => q.id)
    expect(lost).toEqual([])
    // 한 칸짜리(기본 학습지에 쓰는 문제)만으로도 앞뒤 40문제를 채울 수 있다
    expect(HEAT.questions.filter((q) => cellPlan(q, false)?.span === 1).length).toBeGreaterThan(60)
  })

  it('정답 자리가 한쪽으로 몰리지 않는다', () => {
    const pos = [0, 0, 0, 0]
    HEAT.questions.filter((q) => q.type === 'multiple_choice').forEach((q) => pos[q.answer]++)
    const total = pos.reduce((a, b) => a + b, 0)
    for (const n of pos) expect(n / total, String(pos)).toBeGreaterThan(0.2)
    const ox = HEAT.questions.filter((q) => q.type === 'true_false')
    const o = ox.filter((q) => q.answer === 0).length
    expect(o / ox.length).toBeGreaterThan(0.35)
    expect(o / ox.length).toBeLessThan(0.65)
  })
})
