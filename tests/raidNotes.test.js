import { beforeEach, describe, expect, it, vi } from 'vitest'
import { applyResult, emptyBook } from '../src/account/wrongBook.js'

// 계정 쪽은 흉내만 낸다 — 서버에 무엇을 보내는지, 못 보냈을 때 잃어버리지 않는지를 본다
const server = { who: 'kim', fail: false, sent: [] }
vi.mock('../src/account/store.js', () => ({
  accountApi: async () => ({
    ME: 'me',
    signedInAs: async () => server.who,
    recordBatch: async (slot, items) => {
      if (server.fail) throw new Error('offline')
      server.sent.push(items)
    },
  }),
}))
const { noteAnswer, flushNotes, pendingNotes, pendingPoints, noteReveal, wrongItems, forgetWrong } = await import('../src/raid/raidNotes.js')

const me = { username: 'kim' }
const q = (id) => ({ id, type: 'short_answer', question: `문제 ${id}`, answer: '3', explanation: '풀이', category: '가', unit: '단원' })
beforeEach(() => {
  const box = new Map()
  globalThis.localStorage = { getItem: (k) => (box.has(k) ? box.get(k) : null), setItem: (k, v) => box.set(k, String(v)), removeItem: (k) => box.delete(k) }
  Object.assign(server, { who: 'kim', fail: false, sent: [] })
})

describe('보스전 오답 노트', () => {
  it('푼 것을 모아 두었다가 한 번에 보내고, 보낸 것은 지운다', async () => {
    noteAnswer(me, q('a'), false)
    noteAnswer(me, q('b'), true)
    noteAnswer(me, q('c'), false)
    expect(pendingNotes(me)).toBe(3)
    expect(await flushNotes(me)).toBe(2)
    expect(server.sent).toHaveLength(1) // 서버 쓰기는 한 번
    expect(server.sent[0].map((x) => [x.q.id, x.ok])).toEqual([['a', false], ['b', true], ['c', false]])
    expect(server.sent[0][0].q).toEqual(q('a')) // 틀린 문제는 정답·풀이까지
    expect(pendingNotes(me)).toBe(0)
    expect(await flushNotes(me)).toBe(0)
    expect(server.sent).toHaveLength(1)
  })
  it('포인트는 노트와 함께 한 번에 가고, 보내기 전에도 세어진다', async () => {
    noteAnswer(me, q('a'), true, { pt: 2 })
    noteAnswer(me, q('b'), false, { pt: 0 })
    noteAnswer(me, q('b'), true, { pt: 2, re: true })
    expect(pendingPoints(me)).toBe(4)
    expect(pendingPoints(null)).toBe(0)
    await flushNotes(me)
    expect(server.sent).toHaveLength(1)
    expect(server.sent[0].map((x) => [x.pt || 0, !!x.re])).toEqual([[2, false], [0, false], [2, true]])
    expect(pendingPoints(me)).toBe(0) // 두 번 받지 않는다
  })
  it('인터넷이 끊겨 못 보내면 그대로 남아 다음에 보낸다', async () => {
    noteAnswer(me, q('a'), false)
    server.fail = true
    await expect(flushNotes(me)).rejects.toThrow()
    expect(pendingNotes(me)).toBe(1)
    server.fail = false
    noteAnswer(me, q('b'), false)
    expect(await flushNotes(me)).toBe(2)
  })
  it('보내는 사이에 쌓인 것도 잃지 않는다', async () => {
    noteAnswer(me, q('a'), false)
    const first = flushNotes(me)
    noteAnswer(me, q('b'), false)
    const second = flushNotes(me)
    await Promise.all([first, second])
    expect(server.sent.flat().map((x) => x.q.id)).toEqual(['a', 'b'])
  })
  it('다른 학생이 로그인해 있으면 남의 노트에 넣지 않는다. 손님은 아무것도 남기지 않는다', async () => {
    noteAnswer(me, q('a'), false)
    server.who = 'lee'
    await expect(flushNotes(me)).rejects.toThrow('not-signed-in')
    expect(server.sent).toHaveLength(0)
    expect(pendingNotes(me)).toBe(1)
    noteAnswer(null, q('a'), false)
    expect(await flushNotes(null)).toBe(0)
  })
  it('다 같이 모드: 새로고침해 정답 공개를 두 번 봐도 한 번만 적는다', () => {
    expect(noteReveal(me, '1234', 'p1', 0, { q: q('a'), mine: '5', ok: false })).toBe(true)
    expect(noteReveal(me, '1234', 'p1', 0, { q: q('a'), mine: '5', ok: false })).toBe(false)
    expect(noteReveal(me, '1234', 'p1', 1, { q: q('b'), mine: '3', ok: true })).toBe(true)
    expect(pendingNotes(me)).toBe(2)
    expect(wrongItems('1234', 'p1')).toEqual([{ q: q('a'), mine: '5', n: 1 }])
    forgetWrong('1234', 'p1')
    expect(wrongItems('1234', 'p1')).toEqual([])
  })
  it('노트에 있던 문제를 보스전에서 맞히면(줄인 문제 정보로도) 노트에서 정리된다', () => {
    let book = applyResult(emptyBook(), q('a'), false, 1)
    expect(Object.keys(book.wrong)).toHaveLength(1)
    const { id, question, category, unit, type } = q('a')
    book = applyResult(book, { id, question, category, unit, type }, true, 2)
    expect(Object.keys(book.wrong)).toHaveLength(0)
  })
})
