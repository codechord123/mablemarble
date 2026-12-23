import { describe, expect, test } from 'vitest'
import { MAKERS, canMakeMore, josa, makeMore } from '../src/utils/moreQuestions.js'
import { BUNDLED_SETS } from '../src/data/bundledSets.js'
import { isCorrect } from '../src/utils/questionPicker.js'

// 만든 문제의 답을 '문제 글만 읽고' 다시 계산한다 — 만드는 쪽 계산과 따로 짰다.
const gcd = (a, b) => (b ? gcd(b, a % b) : Math.abs(a))
const Q = (n, d = 1) => {
  const g = gcd(n, d) || 1
  return [n / g, d / g]
}
const mul = (a, b) => Q(a[0] * b[0], a[1] * b[1])
const add = (a, b) => Q(a[0] * b[1] + b[0] * a[1], a[1] * b[1])
const sub = (a, b) => Q(a[0] * b[1] - b[0] * a[1], a[1] * b[1])
const div = (a, b) => Q(a[0] * b[1], a[1] * b[0])
const NUM = /(\d+)과(\d+)\/(\d+)|(\d+)\/(\d+)|(\d+)\.(\d+)|(\d+)/g
function nums(text) {
  return [...text.matchAll(NUM)].map((m) => {
    if (m[1]) return Q(+m[1] * +m[3] + +m[2], +m[3])
    if (m[4]) return Q(+m[4], +m[5])
    if (m[6]) return Q(+(m[6] + m[7]), 10 ** m[7].length)
    return Q(+m[8])
  })
}
const one = (text) => nums(String(text))[0]
const sum = (l) => l.reduce(add, Q(0))
const prod = (l) => l.reduce(mul, Q(1))
const sides = { 삼: 3, 사: 4, 오: 5, 육: 6, 칠: 7, 팔: 8, 구: 9 }

function solve(setId, q) {
  const t = q.question
  const n = nums(t)
  if (setId.includes('fraction-multiply') || setId.includes('decimal-multiply')) {
    const poly = t.match(/정(.)각형/)
    if (poly) return mul(n[0], Q(sides[poly[1]]))
    if (t.includes('이것을 이용하면')) return mul(n[3], n[4])
    if (t.includes('1분에') || t.includes('철근 1 m')) return prod(n.filter((x, i) => i > 0))
    return prod(n)
  }
  if (setId.includes('average')) {
    if (t.includes('가 모둠')) {
      const [a, b] = t.split('나 모둠')
      const mean = (s) => div(sum(nums(s)), Q(nums(s).length))
      const d = sub(mean(a), mean(b))
      return Q(Math.abs(d[0]), d[1])
    }
    if (t.includes('□')) {
      const mean = n[n.length - 1]
      const known = n.slice(0, -1)
      return sub(mul(mean, Q(known.length + 1)), sum(known))
    }
    if (t.includes('평균이')) return mul(n[0], n[1])
    return div(sum(n), Q(n.length))
  }
  if (setId.includes('cuboid')) {
    if (t.includes('길이의 합이')) return n.length === 1 ? div(n[0], Q(12)) : sub(sub(div(n[0], Q(4)), n[1]), n[2])
    if (t.includes('보이지 않는')) return sum(n)
    if (t.includes('보이는')) return mul(sum(n), Q(3))
    if (t.includes('평행한 면')) return mul(add(n[0], n[1]), Q(2))
    return n.length === 1 ? mul(n[0], Q(12)) : mul(sum(n), Q(4))
  }
  if (setId.includes('congruence')) {
    if (t.includes('각 ㅂ은')) return sub(sub(Q(180), n[0]), n[1])
    if (t.includes('대응점입니다. 변')) return n[{ ㄹㅁ: 0, ㅁㅂ: 1, ㅂㄹ: 2 }[t.match(/변 (..)은 몇/)[1]]]
    if (t.includes('선분 ㄱㄹ')) return mul(n[0], Q(2))
    if (t.includes('대칭축까지')) return div(n[0], Q(2))
    if (t.includes('사각형 ㅁㅂㅅㅇ')) return sum(n)
    if (t.includes('색종이')) return sub(sub(n[0], n[1]), n[2])
    if (t.includes('잘랐더니')) return mul(n[0], Q(2))
    if (t.includes('이등변삼각형')) return div(sub(Q(180), n[0]), Q(2))
    if (t.includes('평행사변형')) return mul(add(n[0], n[1]), Q(2))
  }
  if (setId.includes('polygon')) {
    if (t.includes('오려')) return sub(mul(n[0], n[1]), mul(n[2], n[3]))
    if (t.startsWith('넓이가')) return div(t.includes('삼각형') ? mul(n[0], Q(2)) : n[0], n[1])
    if (t.includes('삼각형') || t.includes('마름모')) return div(mul(n[0], n[1]), Q(2))
    return mul(n[0], n[1])
  }
  if (setId === 'bundled:fractions-5-1-ch5') {
    if (/가운데|더 멀까요/.test(t)) return sub(n[0], n[1])
    return add(n[0], n[1])
  }
  if (setId === 'bundled:fractions-5-1-ch4') {
    if (t.includes('공통분모')) {
      const [a, b] = [n[0][1], n[1][1]]
      return Q((a * b) / gcd(a, b))
    }
    if (t.includes('이면서')) return mul(n[0], n[1])
    if (t.includes('전체의 얼마')) return div(n[1], n[0])
    return n[0]
  }
  if (setId.includes('multiplication')) return t.includes('□') ? div(n[1], n[0]) : mul(n[0], n[1])
  throw new Error(`풀 줄 모르는 문제: ${setId} ${t}`)
}

describe('숫자를 바꾼 문제', () => {
  const made = Object.keys(MAKERS).map((id) => {
    const set = BUNDLED_SETS.find((s) => s.id === id)
    return { id, set, list: [1, 2, 3].flatMap((seed) => makeMore(id, 300, seed, set.questions)) }
  })

  test('단원이 실제로 있고, 갈래 이름도 원래 단원의 것이다', () => {
    for (const { id, set, list } of made) {
      expect(set, id).toBeTruthy()
      expect(canMakeMore(id)).toBe(true)
      const cats = new Set(set.questions.map((q) => q.category))
      for (const q of list) expect(cats.has(q.category), `${id} ${q.category}`).toBe(true)
    }
    expect(canMakeMore('bundled:korean-dialect-ch3')).toBe(false)
  })

  test('한 단원에서 300문제 가까이 만들어지고 원래 문제·서로와 겹치지 않는다', () => {
    for (const { id, set } of made) {
      const list = makeMore(id, 300 - set.questions.length, 11, set.questions)
      expect(list.length, id).toBeGreaterThanOrEqual(300 - set.questions.length - 5)
      const texts = new Set([...set.questions, ...list].map((q) => q.question))
      expect(new Set(list.map((q) => q.id)).size).toBe(list.length)
      for (const q of list) expect(set.questions.some((o) => o.question === q.question)).toBe(false)
      expect(texts.size).toBeGreaterThanOrEqual(list.length)
    }
  })

  test('문제 글만 보고 다시 푼 답과 저장된 답이 같다', () => {
    let n = 0
    for (const { id, list } of made)
      for (const q of list) {
        if (q.type === 'multiple_choice') {
          const [a, b] = nums(q.question)
          expect(a[0] * b[1] > b[0] * a[1] ? 0 : 1, q.question).toBe(q.answer)
        } else expect(one(q.answer), `${q.question} → ${q.answer}`).toEqual(solve(id, q))
        n++
      }
    expect(n).toBeGreaterThan(5000)
  })

  test('답은 기약분수·대분수이고, 그대로 쓰면 정답으로 채점된다', () => {
    for (const { list } of made)
      for (const q of list) {
        const m = String(q.answer).match(/(?:(\d+)과)?(\d+)\/(\d+)/)
        if (m) {
          expect(gcd(+m[2], +m[3]), q.answer).toBe(1)
          expect(+m[2], q.answer).toBeLessThan(+m[3])
        }
        expect(isCorrect(q, q.answer)).toBe(true)
      }
  })

  test('풀이의 마지막 값에 정답이 나온다', () => {
    for (const { list } of made)
      for (const q of list) if (q.type === 'short_answer') expect(q.explanation.includes(String(q.answer)), `${q.explanation} / ${q.answer}`).toBe(true)
  })

  test('조사와 글자가 어색하지 않다', () => {
    for (const { list } of made)
      for (const q of list) {
        const all = `${q.question} ${q.explanation}`
        expect(all, all).not.toMatch(/undefined|NaN|\(으\)|이\(가\)|을\(를\)|과\(와\)|1\/\d+과 \d|  /)
      }
    expect(josa('끈', '을', '를')).toBe('끈을')
    expect(josa(24, '으로', '로')).toBe('24로')
    expect(josa(6, '으로', '로')).toBe('6으로')
    expect(josa(8, '으로', '로')).toBe('8로')
    expect(josa(10, '으로', '로')).toBe('10으로')
    expect(josa('5/7', '이', '가', 5)).toBe('5/7가')
    expect(josa('3/4', '을', '를', 3)).toBe('3/4을')
  })

  test('같은 문제는 언제나 같은 번호, 내장 문제 번호와 겹치지 않는다', () => {
    const a = makeMore('bundled:cuboid-5-2-ch5', 50, 5)
    const b = makeMore('bundled:cuboid-5-2-ch5', 50, 5)
    expect(a).toEqual(b)
    expect(a.every((q) => q.id.startsWith('more:'))).toBe(true)
  })
})
