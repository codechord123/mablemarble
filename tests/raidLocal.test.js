import { describe, it, expect, vi, beforeEach } from 'vitest'
import { SOLO_PREFIX, isSolo, newRoomDoc, patchDoc, openSolo, closeSolo, soloOpen, soloUpdate, soloSave, soloSubscribe, soloSubscribePlayers } from '../src/raid/raidLocal.js'

const tick = () => new Promise((r) => setTimeout(r, 0))
const QS = [{ id: 'a' }, { id: 'b' }, { id: 'c' }]
const BOSSES = [{ name: '박쥐', art: 'bat' }, { name: '해골', art: 'bone_knight' }]
const open = () => openSolo({ questions: QS, bosses: BOSSES, totalSecs: 300, id: 'me', name: '하늘', avatar: '🛡️', hero: 'knight', wp: 'knight1' })

describe('혼자 연습 — 기기 안에서만 도는 방', () => {
  beforeEach(() => closeSolo())

  it('방 문서는 진짜 방과 같은 모양이다', () => {
    const d = newRoomDoc({ code: '1234', questions: QS, bosses: BOSSES, mode: 'rush', totalSecs: 600, createdAt: 5 })
    expect(d).toMatchObject({ code: '1234', phase: 'lobby', mode: 'rush', totalSecs: 600, total: 3, bossCount: 2, boss: null, bossLog: [], kicked: [], ranking: null, result: null, createdAt: 5 })
  })
  it('친구 방(학생이 연 방)만 party와 방장을 적는다 — 다른 방의 문서 모양은 그대로다', () => {
    const base = newRoomDoc({ code: '1234', questions: QS, bosses: BOSSES, mode: 'rush', totalSecs: 600, createdAt: 5 })
    expect('party' in base).toBe(false)
    expect('hostId' in base).toBe(false)
    const d = newRoomDoc({ code: '1234', hostName: '가람', questions: QS, bosses: BOSSES, mode: 'rush', totalSecs: 600, createdAt: 5, party: { hostId: 'u_garam' } })
    expect(d).toMatchObject({ party: true, hostId: 'u_garam', hostName: '가람', phase: 'lobby', mode: 'rush' })
    expect({ ...d, party: undefined, hostId: undefined, hostName: '' }).toMatchObject(base)
    // Firestore는 undefined를 못 넣는다 — 빈 값은 null이어야 한다
    expect(Object.values(d).includes(undefined)).toBe(false)
  })
  it("방 번호는 'solo'로 시작한다 — 진짜 방 번호(숫자 4자리)와 겹치지 않는다", () => {
    expect(isSolo(open().raid.code)).toBe(true)
    expect(isSolo(SOLO_PREFIX)).toBe(true)
    expect(isSolo('1234')).toBe(false)
    expect(isSolo(1234)).toBe(false)
    expect(isSolo(undefined)).toBe(false)
  })
  it('문서 고치기 — 점 찍힌 길도 받고, 원래 문서는 건드리지 않는다', () => {
    const doc = { phase: 'fight', boss: { hp: 10, maxHp: 10 }, mv: null }
    const next = patchDoc(doc, { 'boss.hp': 7, left: 55, 'vs.t': { a: 0 }, 'mv.got': 2, mv2: { n: 1 } })
    expect(next).toEqual({ phase: 'fight', boss: { hp: 7, maxHp: 10 }, left: 55, vs: { t: { a: 0 } }, mv: { got: 2 }, mv2: { n: 1 } })
    expect(doc).toEqual({ phase: 'fight', boss: { hp: 10, maxHp: 10 }, mv: null })
    expect(next.boss).not.toBe(doc.boss)
  })
  it('열면 바로 들어가 있다 — 들어갔을 때와 같은 모양을 돌려준다', async () => {
    const res = open()
    const code = res.raid.code
    expect(soloOpen()).toBe(true)
    expect(soloOpen(code)).toBe(true)
    expect(res.raid).toMatchObject({ mode: 'rush', phase: 'lobby', solo: true, totalSecs: 300 })
    expect(res.me).toEqual({ name: '하늘', avatar: '🛡️', hero: 'knight', ans: null, stats: null })
    expect(res.key).toEqual({ questions: QS, bosses: BOSSES })
    const players = vi.fn()
    soloSubscribePlayers(code, players)
    await tick()
    expect(players).toHaveBeenLastCalledWith([expect.objectContaining({ id: 'me', name: '하늘', hero: 'knight', wp: 'knight1', ans: null })])
  })
  it('방 소식 — 고치면 듣는 쪽에 새 문서가 간다. 그만 들으면 오지 않는다', async () => {
    const code = open().raid.code
    const cb = vi.fn()
    const off = soloSubscribe(code, cb)
    await tick()
    expect(cb).toHaveBeenCalled() // 듣기 시작하면 지금 문서를 바로 받는다
    const first = cb.mock.calls[0][0]
    await soloUpdate(code, { phase: 'intro', boss: { index: 0, hp: 30, maxHp: 30 } })
    await soloUpdate(code, { 'boss.hp': 21 })
    await tick()
    const last = cb.mock.calls.at(-1)[0]
    expect(last).toMatchObject({ phase: 'intro', boss: { index: 0, hp: 21, maxHp: 30 } })
    expect(last).not.toBe(first) // 새 문서라야 화면이 다시 그려진다
    expect(first.phase).toBe('lobby')
    off()
    const n = cb.mock.calls.length
    await soloUpdate(code, { phase: 'fight' })
    await tick()
    expect(cb).toHaveBeenCalledTimes(n)
  })
  it('내 기록 — 적으면 학생 목록 소식에 실린다(있던 칸은 그대로)', async () => {
    const code = open().raid.code
    const cb = vi.fn()
    soloSubscribePlayers(code, cb)
    await soloSave(code, 'me', { s: 2, d: 3, bd: { 0: 3 }, w: 0 })
    await soloSave(code, 'me', { s: 3, d: 4, bd: { 0: 4 } })
    await soloSave(code, 'other', { s: 9 }) // 없는 학생은 생기지 않는다
    await tick()
    const list = cb.mock.calls.at(-1)[0]
    expect(list).toHaveLength(1)
    expect(list[0]).toMatchObject({ id: 'me', name: '하늘', s: 3, d: 4, bd: { 0: 4 }, w: 0 })
    expect(typeof list[0].at).toBe('number')
  })
  it('닫은 뒤에는 조용히 넘어간다(오류도 소식도 없다)', async () => {
    const code = open().raid.code
    const cb = vi.fn()
    soloSubscribe(code, cb)
    await tick()
    closeSolo(code)
    expect(soloOpen()).toBe(false)
    const n = cb.mock.calls.length
    await expect(soloUpdate(code, { phase: 'end' })).resolves.toBeUndefined()
    await expect(soloSave(code, 'me', { s: 6 })).resolves.toBeUndefined()
    await tick()
    expect(cb).toHaveBeenCalledTimes(n)
  })
  it("'한 번 더' — 지난 판의 화면이 늦게 적는 기록은 새 판에 섞이지 않는다", async () => {
    const old = open().raid.code
    const oldRoom = vi.fn()
    soloSubscribe(old, oldRoom)
    await soloSave(old, 'me', { s: 5, d: 9, bd: { 0: 9 } })
    const fresh = open() // 닫지 않고 바로 새 판을 연다
    const code = fresh.raid.code
    expect(code).not.toBe(old)
    expect(soloOpen(old)).toBe(false)
    const room = vi.fn()
    const players = vi.fn()
    soloSubscribe(code, room)
    soloSubscribePlayers(code, players)
    await tick()
    const before = oldRoom.mock.calls.length
    // 지난 판의 화면들이 뒤늦게 적는다 — 내 기록, 방 단계
    await soloSave(old, 'me', { s: 6, d: 11, bd: { 0: 11 } })
    await soloUpdate(old, { phase: 'end', ranking: [] })
    closeSolo(old) // 지난 판 화면이 뒤늦게 방을 닫아도 새 판은 그대로다
    await tick()
    expect(soloOpen(code)).toBe(true)
    expect(room.mock.calls.at(-1)[0]).toMatchObject({ code, phase: 'lobby', ranking: null })
    expect(players.mock.calls.at(-1)[0][0].s).toBeUndefined()
    expect(players.mock.calls.at(-1)[0][0].bd).toBeUndefined()
    expect(oldRoom).toHaveBeenCalledTimes(before) // 지난 판을 듣던 쪽에는 새 판 소식이 가지 않는다
  })
})
