import { describe, it, expect } from 'vitest'
import questions from '../src/data/cuboidQuestions.json'

// 직육면체 단원의 그림 문제를, 저장된 그림만 보고 다시 풀어서 정답과 맞춰 본다.
// (문제를 만들 때 쓴 계산과는 따로 짠 것이라, 둘이 같은 답을 내야 통과한다.)

const n = Number
const num = (id) => n(id.slice(2))
const add = (a, b, s = 1) => a.map((v, i) => v + b[i] * s)
const neg = (a) => a.map((v) => -v)
const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]]
const dot = (a, b) => a.reduce((s, v, i) => s + v * b[i], 0)
const key = (p) => p.map((v) => Math.round(v * 1000) / 1000 + 0).join(',')
const dist = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1])
const sameSet = (a, b) => a.length === b.length && [...a].sort().join() === [...b].sort().join()
const JAMO = /^[ㄱ-ㅎ]$/
const CIRC = /^[㉮-㉳]$/

function rectOf(poly) {
  const xs = poly.pts.map((p) => p[0]), ys = poly.pts.map((p) => p[1])
  const r = { x0: Math.min(...xs), y0: Math.min(...ys), x1: Math.max(...xs), y1: Math.max(...ys) }
  // 네 꼭짓점이 모두 직사각형의 모퉁이여야 한다
  for (const [x, y] of poly.pts) if (!((x === r.x0 || x === r.x1) && (y === r.y0 || y === r.y1))) throw new Error('직사각형이 아닌 면')
  return r
}
const cornersOf = (r) => [[r.x0, r.y0], [r.x1, r.y0], [r.x1, r.y1], [r.x0, r.y1]]

// 종이 위의 직사각형들을, 맞닿은 변마다 같은 쪽으로 90도씩 접는다
function fold(rects) {
  const hinges = []
  for (let i = 0; i < rects.length; i++) {
    for (let j = 0; j < rects.length; j++) {
      if (i === j) continue
      const a = rects[i], b = rects[j]
      const ylo = Math.max(a.y0, b.y0), yhi = Math.min(a.y1, b.y1)
      const xlo = Math.max(a.x0, b.x0), xhi = Math.min(a.x1, b.x1)
      if (a.x1 === b.x0 && yhi > ylo) hinges.push({ i, j, dir: 'R', h0: [a.x1, ylo], h1: [a.x1, yhi] })
      if (a.x0 === b.x1 && yhi > ylo) hinges.push({ i, j, dir: 'L', h0: [a.x0, ylo], h1: [a.x0, yhi] })
      if (a.y1 === b.y0 && xhi > xlo) hinges.push({ i, j, dir: 'T', h0: [xlo, a.y1], h1: [xhi, a.y1] })
      if (a.y0 === b.y1 && xhi > xlo) hinges.push({ i, j, dir: 'B', h0: [xlo, a.y0], h1: [xhi, a.y0] })
    }
  }
  const frames = [{ O: [rects[0].x0, rects[0].y0, 0], U: [1, 0, 0], V: [0, 1, 0], N: [0, 0, 1] }]
  const to3 = (i, p) => add(add(frames[i].O, frames[i].U, p[0] - rects[i].x0), frames[i].V, p[1] - rects[i].y0)
  const queue = [0]
  while (queue.length) {
    const i = queue.shift()
    for (const h of hinges) {
      if (h.i !== i || frames[h.j]) continue
      const A = frames[i], b = rects[h.j]
      const U = h.dir === 'R' ? neg(A.N) : h.dir === 'L' ? A.N : A.U
      const V = h.dir === 'T' ? neg(A.N) : h.dir === 'B' ? A.N : A.V
      const O = add(add(to3(i, h.h0), U, -(h.h0[0] - b.x0)), V, -(h.h0[1] - b.y0))
      frames[h.j] = { O, U, V, N: cross(U, V) }
      queue.push(h.j)
    }
  }
  const connected = rects.every((_, i) => frames[i])
  let ok = rects.length === 6 && connected
  if (ok) {
    // 맞닿은 변은 접은 뒤에도 붙어 있어야 한다(2×2로 뭉친 칸은 여기서 걸린다)
    for (const h of hinges) if (key(to3(h.i, h.h0)) !== key(to3(h.j, h.h0)) || key(to3(h.i, h.h1)) !== key(to3(h.j, h.h1))) ok = false
    if (new Set(frames.map((f) => key(f.N))).size !== 6) ok = false
    const count = new Map()
    rects.forEach((r, i) => cornersOf(r).forEach((p) => { const k = key(to3(i, p)); count.set(k, (count.get(k) || 0) + 1) }))
    if (count.size !== 8 || [...count.values()].some((c) => c !== 3)) ok = false
  }
  return { ok, frames, to3, connected }
}

// 전개도 그림 하나를 읽는다: 면(직사각형), 점 이름 → 꼭짓점, 면 이름 → 면
function readNet(fig) {
  const rects = fig.polys.map(rectOf)
  const f = fold(rects)
  const verts = new Map()
  rects.forEach((r, i) => cornersOf(r).forEach((p) => { if (!verts.has(key(p))) verts.set(key(p), { p, rect: i }) }))
  const point = {}, face = {}
  for (const pt of fig.points || []) {
    if (JAMO.test(pt.label)) {
      const near = [...verts.values()].sort((a, b) => dist(a.p, pt.at) - dist(b.p, pt.at))[0]
      point[pt.label] = near.p
    } else if (CIRC.test(pt.label)) {
      face[pt.label] = rects.findIndex((r) => r.x0 < pt.at[0] && pt.at[0] < r.x1 && r.y0 < pt.at[1] && pt.at[1] < r.y1)
    }
  }
  const names = Object.keys(point)
  expect(new Set(names.map((k) => key(point[k]))).size, '점 이름이 서로 다른 꼭짓점을 가리킨다').toBe(names.length)
  const at3 = (label) => {
    const p = point[label]
    const i = rects.findIndex((r) => cornersOf(r).some((c) => key(c) === key(p)))
    return key(f.to3(i, p))
  }
  const faceOf = (labels) => rects.findIndex((r) => sameSet(cornersOf(r).map(key), [...labels].map((l) => key(point[l]))))
  return { rects, ...f, point, face, names, at3, faceOf }
}
const parallel = (net, i, j) => key(net.frames[i].N) === key(neg(net.frames[j].N))
const perpendicular = (net, i, j) => dot(net.frames[i].N, net.frames[j].N) === 0

const nets = questions.filter((q) => q.figure?.net)
const fresh = questions.filter((q) => num(q.id) >= 115)

describe('직육면체 · 전개도 그림을 접어서 정답 확인', () => {
  it('"전개도입니다" O/X는 그림이 정말 접히는지와 같다', () => {
    let checked = 0
    for (const q of nets) {
      const m = q.question.match(/^그림은 (정육면체|직육면체)의 전개도입니다\.$/)
      if (!m || q.type !== 'true_false') continue
      const rects = q.figure.polys.map(rectOf)
      let good = fold(rects).ok
      if (m[1] === '정육면체') good = good && rects.every((r) => r.x1 - r.x0 === r.y1 - r.y0)
      expect(q.answer, `${q.id} 접히는지`).toBe(good ? 0 : 1)
      checked++
    }
    expect(checked).toBeGreaterThanOrEqual(10)
  })

  it('만나는 점', () => {
    let checked = 0
    for (const q of nets) {
      const m = q.question.match(/점 ([ㄱ-ㅎ])[과와] 만나는 점(?:을 모두 고른 것)?은\?/)
      if (!m) continue
      const net = readNet(q.figure)
      expect(net.ok, q.id).toBe(true)
      const want = net.names.filter((k) => k !== m[1] && net.at3(k) === net.at3(m[1]))
      expect(want.length, q.id).toBeGreaterThan(0)
      const picked = (c) => [...c.matchAll(/점 ([ㄱ-ㅎ])/g)].map((x) => x[1])
      q.choices.forEach((c, i) => expect(sameSet(picked(c), want), `${q.id} 보기 ${i + 1}`).toBe(i === q.answer))
      checked++
    }
    expect(checked).toBeGreaterThanOrEqual(8)
  })

  it('겹치는 선분', () => {
    let checked = 0
    for (const q of nets) {
      const m = q.question.match(/선분 ([ㄱ-ㅎ])([ㄱ-ㅎ])[과와] 겹치는 선분은\?/)
      if (!m) continue
      const net = readNet(q.figure)
      expect(net.ok, q.id).toBe(true)
      const ask = [net.at3(m[1]), net.at3(m[2])]
      q.choices.forEach((c, i) => {
        const [, a, b] = c.match(/^선분 ([ㄱ-ㅎ])([ㄱ-ㅎ])$/)
        expect(sameSet([a, b], [m[1], m[2]]), `${q.id} 같은 선분을 보기로 냄`).toBe(false)
        // 보기는 모두 그림의 둘레에 있는 선분이어야 한다(같은 면의 이웃한 두 꼭짓점)
        expect(net.rects.some((r) => { const cs = cornersOf(r).map(key); const ia = cs.indexOf(key(net.point[a])), ib = cs.indexOf(key(net.point[b])); return ia >= 0 && ib >= 0 && (ia - ib + 4) % 2 === 1 }), `${q.id} ${c}`).toBe(true)
        expect(sameSet([net.at3(a), net.at3(b)], ask), `${q.id} 보기 ${i + 1}`).toBe(i === q.answer)
      })
      checked++
    }
    expect(checked).toBeGreaterThanOrEqual(8)
  })

  it('꼭짓점 이름으로 쓴 면: 평행한 면, 수직이 아닌 면', () => {
    let checked = 0
    for (const q of nets) {
      const m = q.question.match(/면 ([ㄱ-ㅎ]{4})[과와] (평행한 면은|수직인 면이 아닌 것은)\?/)
      if (!m) continue
      const net = readNet(q.figure)
      expect(net.ok, q.id).toBe(true)
      const me = net.faceOf(m[1])
      expect(me, `${q.id} 면 ${m[1]}`).toBeGreaterThanOrEqual(0)
      q.choices.forEach((c, i) => {
        const other = net.faceOf(c.match(/^면 ([ㄱ-ㅎ]{4})$/)[1])
        expect(other, `${q.id} ${c}`).toBeGreaterThanOrEqual(0)
        expect(other === me, `${q.id} 자기 자신`).toBe(false)
        expect(parallel(net, me, other), `${q.id} 보기 ${i + 1}`).toBe(i === q.answer)
        if (i !== q.answer) expect(perpendicular(net, me, other), `${q.id} 보기 ${i + 1}`).toBe(true)
      })
      checked++
    }
    expect(checked).toBe(6)
  })

  it('㉮~㉳로 쓴 면: 평행한 면, 수직인 면', () => {
    let checked = 0
    for (const q of nets) {
      const m = q.question.match(/면 ([㉮-㉳])와 (평행한 면은|수직인 면을 모두 고른 것은|수직인 면이 아닌 것은)\?/)
      if (!m || q.type !== 'multiple_choice') continue
      const net = readNet(q.figure)
      expect(net.ok, q.id).toBe(true)
      expect(Object.keys(net.face).length, q.id).toBe(6)
      const me = net.face[m[1]]
      const opposite = Object.keys(net.face).find((k) => parallel(net, me, net.face[k]))
      const around = Object.keys(net.face).filter((k) => perpendicular(net, me, net.face[k]))
      expect(around.length, q.id).toBe(4)
      q.choices.forEach((c, i) => {
        const picked = [...c.matchAll(/[㉮-㉳]/g)].map((x) => x[0])
        const right = m[2].includes('모두') ? sameSet(picked, around) : sameSet(picked, [opposite])
        expect(right, `${q.id} 보기 ${i + 1}`).toBe(i === q.answer)
      })
      checked++
    }
    expect(checked).toBeGreaterThanOrEqual(8)
  })

  it('길이: 그림에 적은 길이는 그린 길이와 같고, 답은 그림에서 잰 길이다', () => {
    let checked = 0
    for (const q of nets.filter((x) => num(x.id) >= 115 && x.figure.dims)) {
      const net = readNet(q.figure)
      expect(net.ok, q.id).toBe(true)
      let unknown = null
      for (const d of q.figure.dims) {
        if (d.t === '?') unknown = dist(d.a, d.b)
        else expect(d.t, `${q.id} 길이 표시`).toBe(`${dist(d.a, d.b)} cm`)
      }
      const cube = q.question.match(/한 모서리의 길이가 (\d+) cm인 정육면체의 전개도/)
      if (cube) for (const r of net.rects) { expect(r.x1 - r.x0, q.id).toBe(n(cube[1])); expect(r.y1 - r.y0, q.id).toBe(n(cube[1])) }
      const seg = q.question.match(/선분 ([ㄱ-ㅎ])([ㄱ-ㅎ])의 길이는 몇 cm/)
      const quad = q.question.match(/사각형 ([ㄱ-ㅎ]{4})의 둘레는 몇 cm/)
      if (seg) {
        const a = net.point[seg[1]], b = net.point[seg[2]]
        expect(a[0] === b[0] || a[1] === b[1], `${q.id} 곧은 선분`).toBe(true)
        expect(q.answer, q.id).toBe(String(dist(a, b)))
      } else if (quad) {
        const ps = [...quad[1]].map((l) => net.point[l])
        ps.forEach((p, i) => { const nx = ps[(i + 1) % 4]; expect(p[0] === nx[0] || p[1] === nx[1], `${q.id} 직사각형`).toBe(true) })
        expect(q.answer, q.id).toBe(String(ps.reduce((s, p, i) => s + dist(p, ps[(i + 1) % 4]), 0)))
      } else {
        expect(q.question, q.id).toContain('물음표(?)로 표시한 선분의 길이')
        expect(q.answer, q.id).toBe(String(unknown))
      }
      checked++
    }
    expect(checked).toBeGreaterThanOrEqual(9)
  })

  it('정사각형 하나 더 붙이기: 정답 자리만 전개도가 된다', () => {
    let checked = 0
    for (const q of fresh.filter((x) => x.question.includes('정사각형 하나를 더 붙여'))) {
      const base = q.figure.polys.filter((p) => p.tone === 'a').map(rectOf)
      const extra = q.figure.polys.filter((p) => p.tone === 'b').map(rectOf)
      expect(base.length, q.id).toBe(5)
      expect(extra.length, q.id).toBe(4)
      q.choices.forEach((c, i) => {
        const pt = q.figure.points.find((p) => p.label === c)
        const cand = extra.find((r) => r.x0 < pt.at[0] && pt.at[0] < r.x1 && r.y0 < pt.at[1] && pt.at[1] < r.y1)
        expect(fold([...base, cand]).ok, `${q.id} ${c}`).toBe(i === q.answer)
      })
      checked++
    }
    expect(checked).toBe(3)
  })
})

// ───── 겨냥도 ─────
// 앞면(ㅁㅂㄴㄱ)·윗면(ㄱㄴㄷㄹ)·옆면(ㅂㅅㄷㄴ) 세 면으로 그린 그림에서 꼭짓점 8개와 모서리 12개를 다시 찾는다
function readBox(fig) {
  const [front, top] = fig.polys.map((p) => p.pts)
  const shift = [top[3][0] - top[0][0], top[3][1] - top[0][1]]
  const F = front, B = front.map((p) => [p[0] + shift[0], p[1] + shift[1]]) // B[0]이 보이지 않는 꼭짓점
  const verts = [...F, ...B]
  const edges = []
  for (let i = 0; i < 4; i++) { edges.push([i, (i + 1) % 4], [4 + i, 4 + ((i + 1) % 4)], [i, 4 + i]) }
  const ek = (e) => [...e].sort().join('-')
  const find = (p) => verts.findIndex((v) => dist(v, p) < 0.02)
  const segKey = (sg) => ek([find(sg[0]), find(sg[1])])
  const hidden = edges.filter((e) => e.includes(4)).map(ek)
  const visible = edges.filter((e) => !e.includes(4)).map(ek)
  const label = {}
  for (const pt of fig.points || []) {
    const i = verts.map((v, k) => [dist(v, pt.at), k]).sort((a, b) => a[0] - b[0])[0][1]
    label[pt.label] = i
  }
  const faces = [[0, 1, 2, 3], [4, 5, 6, 7], [0, 1, 5, 4], [1, 2, 6, 5], [2, 3, 7, 6], [3, 0, 4, 7]]
  const faceOf = (name) => faces.findIndex((f) => sameSet(f, [...name].map((l) => label[l])))
  const shared = (a, b) => faces[a].filter((v) => faces[b].includes(v)).length
  const size = { w: dist(F[0], F[1]), h: dist(F[1], F[2]) }
  const lengths = {}
  for (const d of fig.dims || []) {
    const kind = d.a[1] === d.b[1] ? 'w' : d.a[0] === d.b[0] ? 'h' : 'd'
    lengths[kind] = d.t === '?' ? '?' : n(d.t.match(/^(\d+) cm$/)[1])
  }
  return { verts, edges, ek, segKey, hidden, visible, label, faces, faceOf, shared, size, lengths }
}
const isBox = (q) => q.figure?.shape === 'geo' && !q.figure.net && q.figure.polys.length === 3 && Array.isArray(q.figure.segs)

describe('직육면체 · 겨냥도 그림으로 정답 확인', () => {
  const boxes = fresh.filter(isBox)

  it('바르게 그린 겨냥도인지: 보이는 모서리 9개는 실선, 보이지 않는 모서리 3개는 점선', () => {
    let checked = 0, wrongEdge = 0
    for (const q of boxes) {
      const fig = q.figure, box = readBox(fig)
      const dashedHidden = fig.segs.map(box.segKey)
      const solidHidden = (fig.solid || []).map(box.segKey)
      const dashedVisible = (fig.dashed || []).map(box.segKey)
      for (const k of [...dashedHidden, ...solidHidden]) expect(box.hidden, `${q.id} 보이지 않는 모서리`).toContain(k)
      for (const k of dashedVisible) expect(box.visible, `${q.id} 보이는 모서리`).toContain(k)
      const right = sameSet(dashedHidden, box.hidden) && !solidHidden.length && !dashedVisible.length
      if (/겨냥도를 바르게 그린 것입니다\.$/.test(q.question)) {
        expect(q.answer, q.id).toBe(right ? 0 : 1)
        checked++
      } else if (q.question.includes('잘못 그린 모서리는?')) {
        const bad = [...solidHidden, ...dashedVisible]
        expect(bad.length, `${q.id} 잘못 그린 모서리는 하나`).toBe(1)
        expect(sameSet([...dashedHidden, ...solidHidden], box.hidden), `${q.id} 나머지는 바르게`).toBe(true)
        q.choices.forEach((c, i) => {
          const [, a, b] = c.match(/^모서리 ([ㄱ-ㅎ])([ㄱ-ㅎ])$/)
          const k = box.ek([box.label[a], box.label[b]])
          expect([...box.hidden, ...box.visible], `${q.id} ${c}`).toContain(k)
          expect(k === bad[0], `${q.id} 보기 ${i + 1}`).toBe(i === q.answer)
        })
        wrongEdge++
      } else if (q.question.includes('잘못 그린 까닭은?')) {
        expect(right, q.id).toBe(false)
        expect(dashedHidden.length + solidHidden.length + dashedVisible.length, q.id).toBe(0)
        expect(q.choices[q.answer], q.id).toContain('점선으로 그리지 않았다')
        checked++
      } else {
        expect(right, `${q.id} 다른 문제의 겨냥도는 바르게 그린다`).toBe(true)
      }
    }
    expect(checked).toBeGreaterThanOrEqual(6)
    expect(wrongEdge).toBe(3)
  })

  it('길이가 적힌 겨냥도: 모서리 길이의 합, 평행한 면의 넓이와 둘레', () => {
    let checked = 0
    for (const q of boxes.filter((x) => x.figure.dims)) {
      const { lengths } = readBox(q.figure)
      const { w, d, h } = lengths
      const blue = q.figure.polys.findIndex((p) => p.tone === 'b')
      const side = blue === 0 ? [w, h] : blue === 1 ? [w, d] : [d, h]
      const t = q.question
      let want
      const cube = t.match(/한 모서리의 길이가 (\d+) cm인 정육면체의 겨냥도에서 보이는 모서리의 길이의 합/)
      const total = t.match(/모든 모서리의 길이의 합이 (\d+) cm입니다\. 물음표/)
      if (cube) { expect(w, q.id).toBe(n(cube[1])); want = 9 * w }
      else if (total) { expect(d, q.id).toBe('?'); want = n(total[1]) / 4 - w - h }
      else if (t.includes('보이는 모서리의 길이의 합은 보이지 않는 모서리의 길이의 합보다')) want = 2 * (w + d + h)
      else if (t.includes('보이지 않는 모서리의 길이의 합은 몇 cm')) want = w + d + h
      else if (t.includes('보이는 모서리의 길이의 합은 몇 cm')) want = 3 * (w + d + h)
      else if (t.includes('색칠한 면과 평행한 면의 넓이')) { expect(blue, q.id).toBeGreaterThanOrEqual(0); want = side[0] * side[1] }
      else if (t.includes('색칠한 면과 평행한 면의 모서리의 길이의 합')) { expect(blue, q.id).toBeGreaterThanOrEqual(0); want = 2 * (side[0] + side[1]) }
      expect(want, `${q.id} 아는 유형`).toBeGreaterThan(0)
      expect(q.answer, q.id).toBe(String(want))
      checked++
    }
    expect(checked).toBeGreaterThanOrEqual(9)
  })

  it('면 사이의 관계: 다른 하나, 꼭짓점에서 만나는 면, 색칠한 두 면', () => {
    let checked = 0
    for (const q of boxes) {
      const box = readBox(q.figure)
      const t = q.question
      // 그림의 면 차례(앞·위·옆)는 faces의 0·4·3번
      const blue = q.figure.polys.map((p, i) => (p.tone === 'b' ? [0, 4, 3][i] : -1)).filter((i) => i >= 0)
      const others = box.faces.map((_, i) => i).filter((i) => !blue.includes(i))
      const odd = t.match(/면 ([ㄱ-ㅎ]{4})과의 관계가 나머지와 다른 면은\?/)
      const corner = t.match(/꼭짓점 ([ㄱ-ㅎ])에서 만나는 면이 아닌 것은\?/)
      if (odd) {
        const me = box.faceOf(odd[1])
        const kinds = q.choices.map((c) => {
          const f = box.faceOf(c.match(/^면 ([ㄱ-ㅎ]{4})$/)[1])
          expect(f >= 0 && f !== me, `${q.id} ${c}`).toBe(true)
          return box.shared(me, f) === 0 ? '평행' : '수직'
        })
        const rest = kinds.filter((_, i) => i !== q.answer)
        expect(new Set(rest).size, `${q.id} ${kinds}`).toBe(1)
        expect(rest[0] === kinds[q.answer], q.id).toBe(false)
        checked++
      } else if (corner) {
        q.choices.forEach((c, i) => {
          const f = box.faceOf(c.match(/^면 ([ㄱ-ㅎ]{4})$/)[1])
          expect(f, `${q.id} ${c}`).toBeGreaterThanOrEqual(0)
          expect(box.faces[f].includes(box.label[corner[1]]), `${q.id} 보기 ${i + 1}`).toBe(i !== q.answer)
        })
        checked++
      } else if (t.includes('색칠한 두 면과 모두 수직인 면은 몇 개')) {
        q.figure.polys.forEach((p, i) => expect(sameSet(p.pts.map((v) => box.verts.findIndex((x) => dist(x, v) < 0.02)), box.faces[[0, 4, 3][i]]), q.id).toBe(true))
        expect(blue.length, q.id).toBe(2)
        expect(q.answer, q.id).toBe(String(others.filter((i) => blue.every((b) => box.shared(i, b) === 2)).length))
        checked++
      } else if (t.includes('색칠한 두 면이 만나는 모서리는?')) {
        expect(blue.length, q.id).toBe(2)
        const meet = box.faces[blue[0]].filter((v) => box.faces[blue[1]].includes(v))
        expect(meet.length, q.id).toBe(2)
        q.choices.forEach((c, i) => {
          const [, a, b] = c.match(/^모서리 ([ㄱ-ㅎ])([ㄱ-ㅎ])$/)
          const k = box.ek([box.label[a], box.label[b]])
          expect([...box.hidden, ...box.visible], `${q.id} ${c}`).toContain(k)
          expect(k === box.ek(meet), `${q.id} 보기 ${i + 1}`).toBe(i === q.answer)
        })
        checked++
      }
    }
    expect(checked).toBe(4)
  })

  it('꼭짓점 이름은 교과서와 같은 자리에 있다', () => {
    for (const q of boxes.filter((x) => x.figure.points)) {
      const { label } = readBox(q.figure)
      expect([...'ㅁㅂㄴㄱㅇㅅㄷㄹ'].map((l) => label[l]), q.id).toEqual([0, 1, 2, 3, 4, 5, 6, 7])
    }
  })
})
