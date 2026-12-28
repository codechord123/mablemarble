import { describe, it, expect } from 'vitest'
import { emptyRecord, addGame, dexList, dexCount, DEX_TOTAL, clock } from '../src/utils/raidRecord.js'
import { BOSS_ROSTER } from '../src/utils/bossRaid.js'

describe('우리 반 기록과 보스 도감', () => {
  const log1 = [
    { art: 'slime_venom', name: '맹독 슬라임', defeated: true, usedSecs: 80.4 },
    { art: 'dark_knight', name: '암흑 기사', defeated: true, usedSecs: 120 },
    { art: 'dragon_red', name: '화염룡', defeated: false, usedSecs: 90 },
  ]
  it('쓰러뜨린 보스만 도감에 오르고, 같은 판은 한 번만 적는다', () => {
    let r = addGame(emptyRecord(), { id: '1234:1', log: log1, result: { damage: 300, right: 250 }, at: 1000 })
    expect(r.games).toBe(1)
    expect(r.dex).toEqual({ slime_venom: { n: 1, fast: 80, at: 1000 }, dark_knight: { n: 1, fast: 120, at: 1000 } })
    expect(r.last).toEqual({ id: '1234:1', dex: ['slime_venom', 'dark_knight'], best: false, first: true }) // 첫 판은 '신기록'이라고 하지 않는다
    expect(r.best).toMatchObject({ defeated: 2, damage: 300 })
    expect(dexCount(r)).toBe(2)
    // 새로고침해서 같은 판이 또 들어와도 그대로
    expect(addGame(r, { id: '1234:1', log: log1, result: { damage: 300 }, at: 2000 })).toBe(r)
    // 다음 판 — 이미 잡은 보스는 횟수와 가장 빠른 기록만 바뀐다
    r = addGame(r, { id: '5678:2', log: [{ art: 'slime_venom', defeated: true, usedSecs: 61 }, { art: 'dark_knight', defeated: true, usedSecs: 140 }, { art: 'dragon_red', defeated: true, usedSecs: 100 }], result: { damage: 500 }, at: 3000 })
    expect(r.games).toBe(2)
    expect(r.dex.slime_venom).toEqual({ n: 2, fast: 61, at: 1000 })
    expect(r.dex.dark_knight).toEqual({ n: 2, fast: 120, at: 1000 })
    expect(r.last).toEqual({ id: '5678:2', dex: ['dragon_red'], best: true, first: false })
    expect(r.best).toMatchObject({ defeated: 3, damage: 500, at: 3000 })
    // 더 못한 판은 최고 기록을 바꾸지 않는다. 한 마리도 못 잡으면 신기록이 아니다
    const r3 = addGame(r, { id: '9:3', log: [{ art: 'bat_cave', defeated: false, usedSecs: 200 }], result: { damage: 40 }, at: 4000 })
    expect(r3.best).toEqual(r.best)
    expect(r3.last).toEqual({ id: '9:3', dex: [], best: false, first: false })
    expect(r3.games).toBe(3)
    // 보스 수가 같으면 피해가 큰 판이 최고 기록
    expect(addGame(r, { id: 'x', log: [1, 2, 3].map((i) => ({ art: ['slime_venom', 'dark_knight', 'dragon_red'][i - 1], defeated: true, usedSecs: 50 })), result: { damage: 501 }, at: 5000 }).last.best).toBe(true)
    expect(addGame(r, { id: '', log: log1 })).toBe(r) // 판의 이름이 없으면 적지 않는다
    // 걸린 시간을 재지 않는 모드(다 같이 한 문제씩) — 가장 빠른 기록은 그대로 둔다
    const r4 = addGame(r, { id: 'sync', log: [{ art: 'slime_venom', defeated: true }, { art: 'bat_cave', defeated: true }], at: 6000 })
    expect(r4.dex.slime_venom).toEqual({ n: 3, fast: 61, at: 1000 })
    expect(r4.dex.bat_cave).toEqual({ n: 1, fast: 0, at: 6000 })
  })
  it('도감은 보스 명단 25마리를 모두 보여 준다(못 잡은 보스는 비어 있다)', () => {
    const r = addGame(emptyRecord(), { id: 'a', log: log1, at: 1 })
    const list = dexList(r)
    expect(list.length).toBe(BOSS_ROSTER.length)
    expect(DEX_TOTAL).toBe(25)
    expect(list.find((b) => b.art === 'slime_venom')).toMatchObject({ name: '맹독 슬라임', got: true, n: 1, fast: 80, family: '슬라임' })
    expect(list.find((b) => b.art === 'dragon_red')).toMatchObject({ got: false, n: 0 })
    expect(dexList(null).every((b) => !b.got)).toBe(true)
    expect(dexCount(emptyRecord())).toBe(0)
    // 예전 보스(명단에 없는 보스)를 잡은 기록이 있어도 도감 수에는 들어가지 않는다
    expect(dexCount(addGame(emptyRecord(), { id: 'b', log: [{ art: 'moss_bones', defeated: true, usedSecs: 10 }] }))).toBe(0)
    expect(clock(65)).toBe('1:05')
    expect(clock(9)).toBe('0:09')
  })
})
