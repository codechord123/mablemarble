import { describe, it, expect } from 'vitest'
import questions from '../src/data/cuboidQuestions.json'
import { BUNDLED_SETS } from '../src/data/bundledSets.js'
import { isCorrect } from '../src/utils/questionPicker.js'

const n = Number

// 전개도 그림(정사각형 칸 + 가운데 글자)을 접어서, 각 면이 정육면체의 어느 쪽이 되는지 구한다
function foldFromFigure(fig) {
  const cells = {}
  const size = Math.abs(fig.polys[0].pts[1][0] - fig.polys[0].pts[0][0])
  for (const p of fig.points) {
    const [x, y] = p.at
    cells[p.label] = [Math.round((x - size / 2) / size), Math.round(-(y - size / 2) / size)]
  }
  const names = Object.keys(cells)
  const at = new Map(names.map((k) => [cells[k].join(','), k]))
  const neg = (v) => v.map((a) => -a)
  const state = { [names[0]]: [[0, 0, -1], [1, 0, 0], [0, -1, 0]] }
  const stack = [names[0]]
  while (stack.length) {
    const cur = stack.pop()
    const [nn, ex, ey] = state[cur]
    const [c, r] = cells[cur]
    for (const [dc, dr] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
      const nb = at.get(`${c + dc},${r + dr}`)
      if (!nb || state[nb]) continue
      state[nb] = dc === 1 ? [ex, neg(nn), ey] : dc === -1 ? [neg(ex), nn, ey] : dr === -1 ? [ey, ex, neg(nn)] : [neg(ey), ex, nn]
      stack.push(nb)
    }
  }
  const normals = names.map((k) => state[k]?.[0].join(','))
  if (normals.some((v) => !v) || new Set(normals).size !== 6) return null
  return Object.fromEntries(names.map((k) => [k, state[k][0]]))
}
// 정사각형 칸으로 된 전개도만 본다(직사각형 면으로 된 전개도는 cuboidFigures.test.js에서 접어 본다)
const isNet = (q) => q.figure?.points?.length === 6 && q.figure.points.every((p) => /^[㉮-㉳]$/.test(p.label)) && q.figure.polys.every((p) => { const xs = p.pts.map((v) => v[0]), ys = p.pts.map((v) => v[1]); return Math.max(...xs) - Math.min(...xs) === Math.max(...ys) - Math.min(...ys) })

describe('부르마블 · 5-2 5단원 직육면체', () => {
  it('세트가 내장돼 있고 문제 번호가 다른 세트와 겹치지 않는다', () => {
    const CUBOID = 'bundled:cuboid-5-2-ch5'
    expect(BUNDLED_SETS.some((s) => s.id === CUBOID)).toBe(true)
    expect(questions.length).toBeGreaterThanOrEqual(114)
    const count = new Map()
    for (const s of BUNDLED_SETS) for (const q of s.questions) count.set(q.id, (count.get(q.id) || 0) + 1)
    for (const q of BUNDLED_SETS.find((s) => s.id === CUBOID).questions) expect(count.get(q.id), q.id).toBe(1)
  })

  it('풀이 속 계산이 모두 맞다', () => {
    let checked = 0
    for (const q of questions) {
      const t = q.explanation
      for (const [, a, b, c] of t.matchAll(/(?<![\d)] )(\d+) × (\d+) = (\d+)/g)) { expect(n(a) * n(b), `${q.id} ${a}×${b}`).toBe(n(c)); checked++ }
      for (const [, a, b, c] of t.matchAll(/(?<![\d)] )(\d+) ÷ (\d+) = (\d+)/g)) { expect(n(a) / n(b), `${q.id} ${a}÷${b}`).toBe(n(c)); checked++ }
      for (const [, a, b, c] of t.matchAll(/(?<![\d)] )(\d+) − (\d+) = (\d+)/g)) { expect(n(a) - n(b), `${q.id} ${a}−${b}`).toBe(n(c)); checked++ }
      for (const [, list, c] of t.matchAll(/(?<![\d(] ?)((?:\d+ \+ )+\d+) = (\d+)/g)) { expect(list.split('+').reduce((s, x) => s + n(x), 0), `${q.id} ${list}`).toBe(n(c)); checked++ }
      for (const [, list, k, s, k2, m] of t.matchAll(/\(([\d +]+)\) × (\d+) = (\d+) × (\d+) = (\d+)/g)) {
        expect(list.split('+').reduce((x, y) => x + n(y), 0), `${q.id} 괄호`).toBe(n(s)); expect(k2).toBe(k); expect(n(s) * n(k)).toBe(n(m)); checked++
      }
    }
    expect(checked).toBeGreaterThan(30)
  })

  it('단답 정답은 풀이에 나온 마지막 값이다', () => {
    for (const q of questions.filter((x) => x.type === 'short_answer')) {
      const nums = [...q.explanation.matchAll(/(\d+)/g)].map((m) => m[1])
      expect(nums.includes(q.answer) || /\d/.test(q.explanation) === false, `${q.id}: ${q.answer} / ${q.explanation}`).toBe(true)
      expect(isCorrect(q, q.answer)).toBe(true)
    }
  })

  it('전개도 문제의 정답을 그림을 접어서 다시 확인한다', () => {
    let checked = 0
    for (const q of questions.filter(isNet)) {
      const nm = foldFromFigure(q.figure)
      if (q.type === 'true_false') {
        expect(q.answer, `${q.id} 접히는지`).toBe(nm ? 0 : 1)
        checked++
        continue
      }
      expect(nm, q.id).toBeTruthy()
      const m = q.question.match(/면 ([㉮-㉳])와 평행한 면/)
      if (m) {
        const want = nm[m[1]].map((a) => -a).join(',')
        const opp = Object.keys(nm).find((k) => nm[k].join(',') === want)
        expect(q.choices[q.answer], q.id).toBe(`면 ${opp}`)
        checked++
      }
    }
    expect(checked).toBeGreaterThanOrEqual(10)
  })

  it('형식: 난이도 1~3, 객관식·OX 답은 보기 안, 보기끼리 다름', () => {
    for (const q of questions) {
      expect([1, 2, 3]).toContain(q.difficulty)
      if (q.type !== 'short_answer') {
        expect(q.answer).toBeGreaterThanOrEqual(0)
        expect(q.answer).toBeLessThan(q.choices.length)
        expect(new Set(q.choices).size, q.id).toBe(q.choices.length)
      }
      if (q.type === 'true_false') expect(q.choices).toEqual(['O', 'X'])
    }
  })
})
