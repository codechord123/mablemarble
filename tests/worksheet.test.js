import { describe, it, expect } from 'vitest'
import { worksheetText, answerLine } from '../src/utils/worksheet.js'

const mc = { type: 'multiple_choice', question: '‘하영’의 뜻은?', choices: ['적게', '많이'], answer: 1, explanation: '제주 말이에요.' }
const sa = { type: 'short_answer', question: '‘바당’을 표준어로?', choices: [], answer: '바다' }

describe('알림장용 문제지 글', () => {
  it('보기·빈칸·맨 뒤 정답', () => {
    const t = worksheetText({ title: '복습 문제', subtitle: '단원: 국어', questions: [mc, sa] })
    expect(t).toContain('1. ‘하영’의 뜻은?')
    expect(t).toContain('① 적게   ② 많이')
    expect(t).toContain('2. ‘바당’을 표준어로?\n   답: ________')
    expect(t).toContain('[정답과 풀이]\n1. ② 많이 — 제주 말이에요.\n2. 바다')
  })
  it('정답 없이 / 문제마다 정답', () => {
    expect(worksheetText({ title: 'x', questions: [mc], answers: 'none' })).not.toContain('정답')
    expect(worksheetText({ title: 'x', questions: [mc], answers: 'inline' })).toContain('→ 정답: ② 많이')
    expect(answerLine(sa)).toBe('바다')
  })
})

// ─── 학습지 만들기 ───
import { BUNDLED_SETS } from '../src/data/bundledSets.js'
import { buildWorksheet, worksheetPool, swapQuestion, layoutSheet, cellPlan, seededRandom, blankSheet, SLOT_ROWS } from '../src/utils/worksheet.js'

const setOf = (id) => BUNDLED_SETS.find((s) => s.id === id)
const MATH52 = BUNDLED_SETS.filter((s) => s.name.includes('수학 5-2'))
const ids = (r) => r.questions.map((q) => q.id)
// 칸 배치가 맞는지: 단마다 칸 수의 합이 10, 번호가 차례대로
function checkLayout(r, pages) {
  expect(r.pages.length).toBe(pages)
  let n = 0
  for (const page of r.pages) {
    expect(page.length).toBe(2)
    for (const col of page) {
      expect(col.reduce((sum, c) => sum + c.span, 0)).toBe(SLOT_ROWS)
      for (const c of col) if (!c.filler) expect(c.n).toBe(++n)
    }
  }
  expect(n).toBe(r.questions.length)
}

describe('학습지 만들기', () => {
  it('O/X 문제의 정답은 ○·×로 적는다', () => {
    expect(answerLine({ type: 'true_false', choices: ['O', 'X'], answer: 0 })).toBe('○')
    expect(answerLine({ type: 'true_false', choices: ['O', 'X'], answer: 1 })).toBe('×')
  })

  it('같은 씨앗이면 같은 학습지, 씨앗이 다르면 다른 학습지', () => {
    const sets = [setOf('bundled:average-chance-5-2-ch6')]
    expect(ids(buildWorksheet({ sets, seed: 7 }))).toEqual(ids(buildWorksheet({ sets, seed: 7 })))
    expect(ids(buildWorksheet({ sets, seed: 7 }))).not.toEqual(ids(buildWorksheet({ sets, seed: 8 })))
    expect(seededRandom(3)()).toBe(seededRandom(3)())
  })

  it('수학 5-2 단원은 모두 앞 20문제 · 뒤 20문제(양면 40문제)를 겹치지 않게 만든다', () => {
    for (const set of MATH52) {
      for (const seed of [1, 2, 3]) {
        const r = buildWorksheet({ sets: [set], seed })
        expect(r.questions.length, set.name).toBe(40)
        expect(r.short).toBe(false)
        expect(new Set(ids(r)).size).toBe(40)
        checkLayout(r, 2)
        for (const page of r.pages) expect(page.flat().filter((c) => !c.filler).length).toBe(20)
        for (const q of r.questions) {
          expect(q.unit).toBe(set.name)
          expect(q._plan.span).toBe(1)
          expect(q.figure).toBeFalsy()
        }
      }
    }
  })

  it('그림·긴 문제를 넣으면 두 칸씩 차지하고, 칸은 빈틈없이 찬다', () => {
    for (const set of BUNDLED_SETS.filter((s) => s.questions.length >= 60)) {
      for (const seed of [1, 2, 3, 4]) {
        const r = buildWorksheet({ sets: [set], big: true, seed })
        checkLayout(r, 2)
        for (const q of r.questions) if (q.figure) expect(q._plan.span).toBe(2)
        if (!r.short) expect(r.pages.flat(2).some((c) => c.filler)).toBe(false)
      }
    }
    const cu = buildWorksheet({ sets: [setOf('bundled:cuboid-5-2-ch5')], big: true, seed: 1 })
    expect(cu.questions.some((q) => q.figure)).toBe(true)
    expect(cu.questions.length).toBeLessThan(40)
    expect(cu.questions.length).toBeGreaterThanOrEqual(24)
  })

  it('넉넉하게: 모든 문제가 두 칸 — 한 면에 10문제', () => {
    const r = buildWorksheet({ sets: [setOf('bundled:decimal-multiply-5-2-ch4')], roomy: true, seed: 1 })
    expect(r.questions.length).toBe(20)
    expect(r.questions.every((q) => q._plan.span === 2)).toBe(true)
    checkLayout(r, 2)
  })

  it('한 면만(1쪽)·두 장(4쪽)도 만든다', () => {
    const set = setOf('bundled:decimal-multiply-5-2-ch4')
    expect(buildWorksheet({ sets: [set], pages: 1, seed: 1 }).questions.length).toBe(20)
    const four = buildWorksheet({ sets: [set], pages: 4, seed: 1 })
    expect(four.questions.length).toBe(80)
    checkLayout(four, 4)
  })

  it('내장 문제는 (거의) 모두 칸에 들어간다', () => {
    for (const set of BUNDLED_SETS) {
      const lost = set.questions.filter((q) => !cellPlan(q, true))
      expect(lost.length, `${set.name}: ${lost.map((q) => q.id)}`).toBeLessThanOrEqual(2)
    }
  })

  it('영역이 고르게 담기고, 단원·영역 순서대로(쉬운 것부터) 놓인다', () => {
    const set = setOf('bundled:average-chance-5-2-ch6')
    const { questions } = buildWorksheet({ sets: [set], seed: 2 })
    const cats = [...new Set(set.questions.map((q) => q.category))]
    for (const c of cats) expect(questions.filter((q) => q.category === c).length, c).toBeGreaterThanOrEqual(3)
    const idx = questions.map((q) => cats.indexOf(q.category))
    expect(idx).toEqual([...idx].sort((a, b) => a - b))
    for (let i = 1; i < questions.length; i++) {
      if (questions[i].category === questions[i - 1].category) expect(questions[i].difficulty).toBeGreaterThanOrEqual(questions[i - 1].difficulty)
    }
  })

  it('여러 단원을 섞으면 단원마다 고르게, 조건(영역·난이도)을 지킨다', () => {
    const { questions } = buildWorksheet({ sets: MATH52, seed: 4 })
    expect(MATH52.map((s) => questions.filter((q) => q.unit === s.name).length)).toEqual([8, 8, 8, 8, 8])
    const easy = buildWorksheet({ sets: MATH52, difficulties: [1], pages: 1, seed: 1 }).questions
    expect(easy.length).toBe(20)
    expect(easy.every((q) => q.difficulty === 1)).toBe(true)
    const one = buildWorksheet({ sets: [setOf('bundled:average-chance-5-2-ch6')], categories: ['평균 구하기'], pages: 1, seed: 1 }).questions
    expect(one.length).toBeGreaterThan(10)
    expect(one.every((q) => q.category === '평균 구하기')).toBe(true)
  })

  it('문제가 모자라면 있는 만큼만 담고 알려 준다', () => {
    const r = buildWorksheet({ sets: [setOf('bundled:average-chance-5-2-ch6')], categories: ['평균의 뜻'], seed: 1 })
    expect(r.short).toBe(true)
    expect(r.questions.length).toBe(r.available)
    checkLayout(r, 2)
  })

  it('2칸짜리가 단 끝에 걸리면 들어가는 문제를 먼저 놓는다', () => {
    const q = (id, span) => ({ id, _plan: { span } })
    const list = [...Array.from({ length: 9 }, (_, i) => q('a' + i, 1)), q('big', 2), q('z', 1)]
    const { pages, placed } = layoutSheet(list, 1)
    expect(pages[0][0].map((c) => c.q.id)).toEqual(['a0', 'a1', 'a2', 'a3', 'a4', 'a5', 'a6', 'a7', 'a8', 'z'])
    expect(pages[0][1][0].q.id).toBe('big')
    expect(pages[0][1][1]).toEqual({ filler: true, span: 8 })
    expect(placed.map((x) => x.id).slice(-2)).toEqual(['z', 'big'])
  })

  it('한 문제만 바꾸면 같은 영역·같은 칸 수의 다른 문제가 들어오고 나머지는 그대로', () => {
    const sets = [setOf('bundled:decimal-multiply-5-2-ch4')]
    const pool = worksheetPool({ sets })
    const { questions } = buildWorksheet({ sets, seed: 3 })
    const next = swapQuestion(questions, 5, pool, 11)
    expect(next[5].id).not.toBe(questions[5].id)
    expect(next[5].category).toBe(questions[5].category)
    expect(next[5]._plan.span).toBe(questions[5]._plan.span)
    expect(next.filter((q, i) => i !== 5).map((q) => q.id)).toEqual(questions.filter((q, i) => i !== 5).map((q) => q.id))
    expect(new Set(next.map((q) => q.id)).size).toBe(40)
  })
})

describe('풀이·답 기록지 (문제 없이 번호·풀이 자리·답 칸만)', () => {
  it('양면 한 장이면 앞 20칸 · 뒤 20칸, 번호는 1~40', () => {
    const r = blankSheet(2)
    expect(r.total).toBe(40)
    expect(r.pages.map((p) => p.flat().length)).toEqual([20, 20])
    expect(r.pages.flat(2).map((c) => c.n)).toEqual(Array.from({ length: 40 }, (_, i) => i + 1))
    for (const col of r.pages.flat()) expect(col.reduce((n, c) => n + c.span, 0)).toBe(SLOT_ROWS)
    expect(r.pages.flat(2).every((c) => c.blank && !c.q)).toBe(true)
  })
  it('넉넉하게는 한 면 10칸, 한 면만·양면 2장도 된다', () => {
    expect(blankSheet(2, true).total).toBe(20)
    expect(blankSheet(2, true).pages[0][0].every((c) => c.span === 2)).toBe(true)
    expect(blankSheet(1).total).toBe(20)
    expect(blankSheet(4).total).toBe(80)
  })
})
