import { describe, it, expect } from 'vitest'
import { BUNDLED_SETS, DEFAULT_BUNDLED_ID, SEMESTER_MIX_IDS, inferBundledSetId, mixIdOf, buildMixSet } from '../src/data/bundledSets.js'
import { isCorrect } from '../src/utils/questionPicker.js'
import { unitOfQuestion } from '../src/data/units.js'
import { detectInputMode } from '../src/components/ui/FractionInput.jsx'
import { cellPlan } from '../src/utils/worksheet.js'

// 사회 5-2 3단원 식민 통치와 저항, 전쟁이 바꾼 사회와 생활 — 단원평가를 바탕으로 만든 두 세트(주제 1·2)
const UNITS = [
  {
    id: 'bundled:colonial-rule-5-2-ch3-1',
    prefix: 'hd',
    count: 147,
    categories: [
      '을사늑약과 항일 의병',
      '일제의 강압 통치와 국외 독립운동',
      '3·1 운동과 대한민국 임시 정부',
      '3·1 운동 이후의 통치와 독립운동',
      '일제 통치 시기의 사회와 생활',
      '침략 전쟁 시기의 탄압과 저항',
    ],
  },
  {
    id: 'bundled:liberation-war-5-2-ch3-2',
    prefix: 'he',
    count: 108,
    categories: ['8·15 광복과 달라진 생활', '대한민국 정부 수립', '6·25 전쟁의 전개', '전쟁 속 사람들의 생활', '6·25 전쟁의 피해와 영향'],
  },
]
const num = (prefix, n) => prefix + String(n).padStart(3, '0')

describe('부르마블 · 사회 5-2 3단원 (식민 통치와 저항 / 8·15 광복과 6·25 전쟁)', () => {
  it('두 세트가 맨 앞에 차례로 내장돼 있고, 수학 총정리 묶음에는 끼지 않는다', () => {
    expect(BUNDLED_SETS.slice(0, 2).map((s) => s.id)).toEqual(UNITS.map((u) => u.id))
    expect(DEFAULT_BUNDLED_ID).toBe(UNITS[0].id)
    for (const u of UNITS) {
      const set = BUNDLED_SETS.find((s) => s.id === u.id)
      expect(set.subject).toBe('사회')
      expect(SEMESTER_MIX_IDS).not.toContain(u.id)
      expect(set.questions.length, u.id).toBe(u.count)
    }
  })

  it('문제 번호는 001부터 차례대로이고 다른 세트와 겹치지 않는다', () => {
    for (const u of UNITS) {
      const set = BUNDLED_SETS.find((s) => s.id === u.id)
      set.questions.forEach((q, i) => expect(q.id).toBe(num(u.prefix, i + 1)))
      const others = new Set()
      for (const s of BUNDLED_SETS) if (s.id !== u.id) for (const q of s.questions) others.add(q.id)
      for (const q of set.questions) expect(others.has(q.id), q.id).toBe(false)
      expect(inferBundledSetId([num(u.prefix, 1), num(u.prefix, 50), num(u.prefix, u.count)])).toBe(u.id)
      expect(unitOfQuestion({ id: num(u.prefix, 1) })).toBe(set.name)
    }
  })

  it('두 주제를 같이 골라 섞을 수 있다', () => {
    const mix = buildMixSet(mixIdOf(UNITS.map((u) => u.id)))
    expect(mix.questions.length).toBe(UNITS[0].count + UNITS[1].count)
    expect(new Set(mix.questions.map((q) => q.unit)).size).toBe(2)
  })

  it('갈래마다 15문제 넘게 있다', () => {
    for (const u of UNITS) {
      const set = BUNDLED_SETS.find((s) => s.id === u.id)
      const count = Object.fromEntries(u.categories.map((c) => [c, 0]))
      for (const q of set.questions) {
        expect(u.categories, q.id).toContain(q.category)
        count[q.category]++
      }
      for (const c of u.categories) expect(count[c], c).toBeGreaterThan(15)
    }
  })

  it('형식: 객관식은 보기 4개가 서로 다르고, O/X는 O·X, 단답형은 글로 쓰는 답', () => {
    for (const u of UNITS) {
      const set = BUNDLED_SETS.find((s) => s.id === u.id)
      const texts = new Set()
      for (const q of set.questions) {
        expect(['multiple_choice', 'true_false', 'short_answer']).toContain(q.type)
        expect([1, 2, 3]).toContain(q.difficulty)
        // 같은 문제 글이 두 번 나오지 않는다
        expect(texts.has(q.question), q.id).toBe(false)
        texts.add(q.question)
        // 문제는 섞여 나오므로 앞 문제나 자료를 가리키는 말, 줄바꿈을 쓰지 않는다
        expect(q.question, q.id).not.toMatch(/\n|위 글|위 대화|위 편지|위 기사|다음 글|다음 그림|위 그림|앞의 문제|<보기>/)
        // '정답은 …이에요'만 되풀이하지 않고 까닭을 적는다
        expect(q.explanation.length, `${q.id} ${q.explanation}`).toBeGreaterThan(14)
        expect(q.explanation, q.id).not.toMatch(/^(맞는|틀린) 설명이에요\.?$|^정답은 ‘[^’]*’(이에요|예요)\.?$/)
        // 가운뎃점은 한 가지 글자(·)만 쓴다 — 3·1 운동, 6·25 전쟁
        for (const s of [q.question, q.explanation, ...q.choices.map(String)]) expect(s, q.id).not.toMatch(/[\u2024\u318d\u30fb]/)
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
          // 받는 답은 모두, 띄어 쓰거나 붙여 써도 맞고, 엉뚱한 답은 틀린다
          for (const a of q.answer.split(',')) {
            expect(isCorrect(q, ' ' + a + ' '), `${q.id} ${a}`).toBe(true)
            expect(isCorrect(q, a.replace(/\s/g, '')), `${q.id} ${a}`).toBe(true)
            // 문제 글에 답이 그대로 들어 있지 않다
            expect(q.question.replace(/\s/g, ''), q.id).not.toContain(a.replace(/\s/g, ''))
          }
          expect(isCorrect(q, '모름')).toBe(false)
        }
        // 단답형은 위에서 받는 답을 하나씩 확인했다
        if (q.type !== 'short_answer') expect(isCorrect(q, q.answer), q.id).toBe(true)
      }
    }
  })

  it('모든 문제가 학습지 칸에 들어간다', () => {
    for (const u of UNITS) {
      const set = BUNDLED_SETS.find((s) => s.id === u.id)
      const lost = set.questions.filter((q) => !cellPlan(q, true)).map((q) => q.id)
      expect(lost).toEqual([])
      // 한 칸짜리(기본 학습지에 쓰는 문제)만으로도 앞뒤 40문제를 채울 수 있다
      expect(set.questions.filter((q) => cellPlan(q, false)?.span === 1).length).toBeGreaterThan(60)
    }
  })

  it('정답 자리가 한쪽으로 몰리지 않는다', () => {
    for (const u of UNITS) {
      const set = BUNDLED_SETS.find((s) => s.id === u.id)
      const pos = [0, 0, 0, 0]
      set.questions.filter((q) => q.type === 'multiple_choice').forEach((q) => pos[q.answer]++)
      const total = pos.reduce((a, b) => a + b, 0)
      for (const n of pos) expect(n / total, String(pos)).toBeGreaterThan(0.2)
      const ox = set.questions.filter((q) => q.type === 'true_false')
      const o = ox.filter((q) => q.answer === 0).length
      expect(o / ox.length).toBeGreaterThan(0.35)
      expect(o / ox.length).toBeLessThan(0.65)
    }
  })
})
