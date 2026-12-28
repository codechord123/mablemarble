import { describe, it, expect } from 'vitest'
import { MOVES, LIFE_MAX, LIFE_AFTER_WIPE, EASE_FIRST, nextEase, healNeed, GROG_MULT, movePoints, addMovePoints, moveGot, moveSecs, moveNeed, pickMove, moveNo, moveOrder, bossHpNow, failMove, healLife, moveState, addRoleStats, FAMILY_MOVES, moveById, moveGap, moveFamily, MOVE_GAP, RAGE_AT, bossHurt, COMBO_WINDOW, comboNeed, comboAdd, comboView, DOWN_RUN, WAKE_READ, wakeUntil, wakeTargets } from '../src/utils/raidMoves.js'
import { BOSS_ROSTER, BOSS_FAMILIES } from '../src/utils/bossRaid.js'
import { rushAnswer, castSkill, ENERGY_MAX } from '../src/utils/bossRaid.js'
import { HEROES, ROLES, ROLE_ORDER, roleOf, roleCounts, heroById } from '../src/data/raidHeroes.js'

const mc = (i, difficulty = 1) => ({ id: `q${i}`, type: 'multiple_choice', question: `문제 ${i}는 무엇일까요?`, choices: ['1', '2', '3', '4'], answer: 0, difficulty })
const pool = Array.from({ length: 40 }, (_, i) => mc(i))
const boss = { index: 0, maxHp: 100 }

describe('역할', () => {
  it('캐릭터 10명이 모두 역할을 하나씩 갖고, 역할마다 고를 캐릭터가 둘 이상이다', () => {
    for (const h of HEROES) expect(ROLE_ORDER).toContain(h.role)
    for (const r of ROLE_ORDER) expect(HEROES.filter((h) => h.role === r).length).toBeGreaterThanOrEqual(2)
    expect(roleOf(heroById('knight'))).toBe(ROLES.tank)
    expect(roleOf(heroById('water'))).toBe(ROLES.heal)
    expect(roleOf(null)).toBe(ROLES.dps)
  })
  it('공격대의 역할별 인원을 센다 — 예전 캐릭터 이름도 센다', () => {
    const c = roleCounts([{ hero: 'knight' }, { hero: 'dwarf' }, { hero: 'mage' }, { hero: 'water' }, { hero: 'cat' }, { hero: 'robot' }, {}])
    expect(c).toEqual({ tank: 4, dps: 1, magic: 1, heal: 1 }) // robot → 도끼 전사(방어), 캐릭터가 없으면 기사(방어)
  })
})

describe('보스의 큰 기술', () => {
  it('기술마다 주인공 역할이 다르고, 네 역할이 모두 한 번씩 주인공이다', () => {
    expect(Object.values(MOVES).map((m) => m.role).sort()).toEqual([...ROLE_ORDER].sort())
  })
  it('주인공 역할이 맞히면 3점, 다른 역할은 1점. 스킬은 6점과 2점', () => {
    expect(movePoints('tank', MOVES.smash)).toBe(3)
    expect(movePoints('dps', MOVES.smash)).toBe(1)
    expect(movePoints('tank', MOVES.smash, true)).toBe(6)
    expect(movePoints('heal', MOVES.smash, true)).toBe(2)
    expect(movePoints('tank', null)).toBe(0)
  })
  it('내 점수는 같은 기술 안에서만 쌓이고, 반의 게이지는 그 기술의 점수만 더한다', () => {
    // 시상에 쓰는 누적 기록 — 기술이 바뀌어도 지워지지 않는다
    let tally = addRoleStats({ s: 1 }, { help: 3, key: true })
    tally = addRoleStats(tally, { help: 1, key: false, grog: 4 })
    tally = addRoleStats(tally, { grog: 6 })
    expect(tally).toEqual({ s: 1, mh: 4, mk: 3, gd: 10 })
    expect(addRoleStats(tally, {})).toBe(tally) // 한 일이 없으면 그대로(기록을 다시 쓰지 않는다)
    expect(addRoleStats(tally, { help: 0, grog: 0 })).toBe(tally)
    let st = addMovePoints({ s: 3 }, 1, 3)
    st = addMovePoints(st, 1, 1)
    expect(st).toEqual({ s: 3, mv: { n: 1, c: 4 } })
    st = addMovePoints(st, 2, 6) // 다음 기술 — 앞 점수는 버린다
    expect(st.mv).toEqual({ n: 2, c: 6 })
    expect(moveGot([{ mv: { n: 2, c: 6 } }, { mv: { n: 1, c: 9 } }, {}, { mv: { n: 2, c: 1 } }], 2)).toBe(7)
  })
  it('예고 시간은 문제 길이에 맞추되 18~32초 사이', () => {
    expect(moveSecs(pool)).toBeGreaterThanOrEqual(18)
    expect(moveSecs(pool)).toBeLessThanOrEqual(32)
    const long = pool.map((q) => ({ ...q, type: 'short_answer', question: q.question.repeat(12) }))
    expect(moveSecs(long)).toBe(32)
    expect(moveSecs([])).toBeGreaterThanOrEqual(18)
  })
  it('채울 게이지는 인원이 많을수록, 주인공 역할이 많을수록, 게이지 배수가 클수록 크다', () => {
    const secs = moveSecs(pool)
    const need = (counts, more = {}) => moveNeed({ pool, secs, move: MOVES.smash, counts, ...more })
    const small = need({ tank: 1, dps: 2, magic: 1, heal: 1 })
    const big = need({ tank: 5, dps: 10, magic: 5, heal: 5 })
    expect(big).toBeGreaterThan(small * 3)
    expect(need({ tank: 10, dps: 5, magic: 5, heal: 5 })).toBeGreaterThan(big)
    expect(need({ tank: 5, dps: 10, magic: 5, heal: 5 }, { ease: 1.1 })).toBeGreaterThan(big)
    expect(need({ tank: 5, dps: 10, magic: 5, heal: 5 }, { speed: 0.5 })).toBeLessThan(big)
    expect(need({ tank: 0, dps: 1, magic: 0, heal: 0 })).toBeGreaterThanOrEqual(2) // 혼자여도 2점은 채워야 한다
  })
  it('25명 반이 보통 속도로 풀면 채울 만한 크기다 — 주인공 역할이 빠지면 못 채운다', () => {
    const secs = moveSecs(pool)
    const counts = { tank: 5, dps: 10, magic: 5, heal: 5 }
    const need = moveNeed({ pool, secs, move: MOVES.smash, counts, speed: 1 })
    const each = (secs / 18) * 0.75 // 한 명이 그 시간에 맞힐 만한 문제 수(한 문제 18초, 정답률 75%)
    expect(each * (5 * 3 + 20)).toBeGreaterThan(need) // 모두 함께하면 넘긴다
    expect(each * 20).toBeLessThan(need) // 방어 역할이 손을 놓으면 모자란다
  })
  it('게이지는 막으면 커지고 못 막으면 작아진다 — 못 막을 때 더 크게 내려간다', () => {
    expect(nextEase(undefined, true)).toBeGreaterThan(EASE_FIRST)
    expect(nextEase(EASE_FIRST, false)).toBeLessThan(EASE_FIRST)
    expect(nextEase(nextEase(1, true), false)).toBeLessThan(1) // 한 번 막고 한 번 못 막으면 처음보다 쉽다
    let e = EASE_FIRST
    for (let i = 0; i < 30; i++) e = nextEase(e, true)
    expect(e).toBeLessThanOrEqual(1.3) // 끝없이 커지지 않는다
    for (let i = 0; i < 30; i++) e = nextEase(e, false)
    expect(e).toBeGreaterThanOrEqual(0.45) // 끝없이 작아지지도 않는다
    const counts = { tank: 5, dps: 10, magic: 5, heal: 5 }
    const at = (ease) => moveNeed({ pool, secs: moveSecs(pool), move: MOVES.smash, counts, speed: 1, ease })
    expect(at(nextEase(1, true))).toBeGreaterThan(at(1))
    expect(at(nextEase(1, false))).toBeLessThan(at(1))
  })
  it('치유 역할이 많으면 여럿이 함께 써야 생명 1칸이 찬다', () => {
    expect(healNeed(0)).toBe(1)
    expect(healNeed(1)).toBe(1)
    expect(healNeed(2)).toBe(1)
    expect(healNeed(5)).toBe(3)
    expect(healNeed(8)).toBe(4)
  })
  it('공격대에 있는 역할의 기술만 고른다 — 차례대로 돌아가며', () => {
    const all = { tank: 2, dps: 3, magic: 2, heal: 1 }
    const seen = new Set([0, 1, 2, 3].map((k) => pickMove(all, k).id))
    expect(seen.size).toBe(4)
    const noHeal = { tank: 2, dps: 3, magic: 2, heal: 0 }
    for (let k = 0; k < 12; k++) expect(pickMove(noHeal, k, 5).id).not.toBe('poison')
    // 공격 역할뿐이어도 생명이 걸린 기술이 하나는 나온다(모두 1점씩으로 막는다)
    const onlyDps = { tank: 0, dps: 4, magic: 0, heal: 0 }
    expect(new Set([0, 1, 2, 3].map((k) => pickMove(onlyDps, k).id))).toEqual(new Set(['smash', 'weak']))
    expect(pickMove({}, 0).id).toBe('smash')
  })
  it('기술 번호는 보스가 바뀌어도 겹치지 않는다', () => {
    expect(moveNo(0, 0)).toBe(1)
    expect(moveNo(0, 1)).toBe(2)
    expect(moveNo(1, 0)).toBe(101)
    expect(moveOrder(moveNo(3, 2))).toBe(2)
    expect(moveOrder(0)).toBe(-1)
  })
})

describe('공격대 생명', () => {
  it('못 막으면 1칸 줄고, 빈틈을 놓친 것은 생명이 줄지 않는다', () => {
    expect(failMove(3, boss, 30, MOVES.smash)).toEqual({ life: 2, wipe: false, heal: 0 })
    expect(failMove(3, boss, 30, MOVES.weak)).toEqual({ life: 3, wipe: false, heal: 0 })
    expect(failMove(undefined, boss, 30, MOVES.curse).life).toBe(LIFE_MAX - 1)
  })
  it('0칸이 되면 보스가 체력을 되찾고 3칸으로 다시 시작한다 — 깎은 만큼만 되찾는다', () => {
    expect(failMove(1, boss, 60, MOVES.poison)).toEqual({ life: LIFE_AFTER_WIPE, wipe: true, heal: 20 })
    expect(failMove(1, boss, 8, MOVES.poison)).toEqual({ life: LIFE_AFTER_WIPE, wipe: true, heal: 8 })
    // 이미 되찾은 적이 있어도 최대 체력을 넘지 않는다
    expect(failMove(1, { ...boss, heal: 20 }, 25, MOVES.smash).heal).toBe(5)
  })
  it('보스 체력은 준 피해에서 되찾은 체력을 뺀 만큼 줄어 있다', () => {
    expect(bossHpNow(boss, 30)).toBe(70)
    expect(bossHpNow({ ...boss, heal: 20 }, 30)).toBe(90)
    expect(bossHpNow({ ...boss, heal: 20 }, 130)).toBe(0)
    expect(bossHpNow({ ...boss, heal: 20 }, 5)).toBe(100)
    expect(bossHpNow(null, 5)).toBe(0)
  })
  it('치유는 1칸씩, 가득이면 그대로', () => {
    expect(healLife(1)).toBe(2)
    expect(healLife(LIFE_MAX)).toBe(LIFE_MAX)
  })
})

describe('그로기', () => {
  it('그로기 동안에는 맞힌 피해가 2배 — 포인트는 그대로', () => {
    const a = rushAnswer({}, 0, mc(1), true, 1)
    const b = rushAnswer({}, 0, mc(1), true, 1, { mult: GROG_MULT })
    expect(b.damage).toBe(a.damage * 2)
    expect(b.points).toBe(a.points)
    expect(b.stats.bd['0']).toBe(a.damage * 2)
    expect(rushAnswer({}, 0, mc(1), false, 1, { mult: GROG_MULT }).damage).toBe(0)
  })
  it('스킬 피해에도 배수가 붙는다', () => {
    const full = { e: ENERGY_MAX }
    const skill = heroById('knight').skill
    expect(castSkill(full, 0, skill, 1, 3).damage).toBe(castSkill(full, 0, skill, 1).damage * 3)
  })
})

describe('학생 기기에서 보는 기술 상태', () => {
  const cast = { n: 1, kind: 'smash', state: 'cast', t: 20000, w: 5000 }
  it('예고 중이면 남은 시간을 도착한 때부터 이 기기 시계로 잰다', () => {
    const s = moveState(cast, 100000, 106000)
    expect(s).toMatchObject({ n: 1, casting: true, grog: false, left: 14000 })
    expect(s.move).toBe(MOVES.smash)
    expect(moveState(cast, 100000, 120500)).toBe(null) // 시간이 지났다
  })
  it('막았으면 그로기, 못 막았으면 아무 일도 없다', () => {
    expect(moveState({ ...cast, state: 'ok', t: 10000 }, 100000, 103000)).toMatchObject({ grog: true, casting: false, left: 7000 })
    expect(moveState({ ...cast, state: 'fail', t: 0 }, 100000, 100100)).toBe(null)
    expect(moveState(null, 0, 0)).toBe(null)
    expect(moveState({ n: 1, kind: '없는 기술', state: 'cast', t: 9000 }, 0, 0)).toBe(null)
  })
  it('새로 들어와 처음 받은 소식은 적힌 뒤 지난 시간을 뺀다', () => {
    // TV가 5000에 적었고 이 기기 시계로 12000에 받았다 → 이미 7초가 지났다
    expect(moveState({ ...cast, state: 'ok', t: 10000 }, 12000, 12000, false).left).toBe(3000)
    expect(moveState({ ...cast, state: 'ok', t: 10000 }, 30000, 30000, false)).toBe(null)
  })
})

describe('보스 갈래마다 다른 기술 · 광폭화', () => {
  const all = { tank: 6, dps: 7, magic: 6, heal: 6 }
  it('여섯 갈래 모두 네 기술의 이름이 있고, 규칙(역할·게이지 이름)은 그대로다', () => {
    expect(Object.keys(FAMILY_MOVES).sort()).toEqual(Object.keys(BOSS_FAMILIES).sort())
    const names = new Set()
    for (const [fam, set] of Object.entries(FAMILY_MOVES)) {
      expect(Object.keys(MOVES)).toContain(set.sign)
      for (const id of Object.keys(MOVES)) {
        const m = moveById(id, fam)
        expect(m.id).toBe(id)
        expect(m.role).toBe(MOVES[id].role)
        expect(m.unit).toBe(MOVES[id].unit)
        expect(m.color).toBe(MOVES[id].color)
        for (const k of ['name', 'warn', 'call', 'ok', 'fail']) expect(typeof m[k] === 'string' && m[k].length > 1, `${fam}.${id}.${k}`).toBe(true)
        expect(m.grog).toBeGreaterThanOrEqual(10)
        expect(m.grog).toBeLessThanOrEqual(16)
        expect(!!m.sign).toBe(set.sign === id)
        expect(moveById(id, fam)).toBe(m) // 같은 것을 다시 만들지 않는다
        names.add(`${fam}:${m.name}`)
      }
      // 생명이 걸린 기술이 갈래마다 둘은 넘는다
      expect(Object.keys(MOVES).filter((id) => moveById(id, fam).hurts).length).toBeGreaterThanOrEqual(2)
    }
    expect(names.size).toBe(24)
    // 갈래를 모르면 기본 기술
    expect(moveById('smash')).toBe(MOVES.smash)
    expect(moveById('smash', 'nope')).toBe(MOVES.smash)
    expect(moveById('nope', 'dragon')).toBe(null)
    // 고유 기술의 주인공 역할이 갈래마다 고르게 — 한 역할만 늘 주인공이 되지 않는다
    const signRoles = new Set(Object.entries(FAMILY_MOVES).map(([fam, set]) => moveById(set.sign, fam).role))
    expect(signRoles.size).toBe(4)
    // 보스 명단의 모든 보스가 갈래를 가진다
    for (const b of BOSS_ROSTER) expect(Object.keys(FAMILY_MOVES)).toContain(moveFamily(b))
    expect(moveFamily({ art: 'dragon_red' })).toBe('dragon')
    expect(moveFamily(null)).toBe('bone')
  })
  it('고유 기술이 그 보스의 첫 기술로 나오고, 한 바퀴마다 다시 나온다', () => {
    for (const [fam, set] of Object.entries(FAMILY_MOVES)) {
      for (let seed = 0; seed < 6; seed++) {
        const seq = Array.from({ length: 8 }, (_, k) => pickMove(all, k, seed, fam))
        expect(seq[0].id).toBe(set.sign)
        expect(seq[0].sign).toBe(true)
        expect(seq[4].id).toBe(set.sign)
        expect(new Set(seq.slice(0, 4).map((m) => m.id)).size).toBe(4) // 네 번 안에 네 역할이 모두 주인공이 된다
        for (let k = 1; k < 8; k++) expect(seq[k].id).not.toBe(seq[k - 1].id)
      }
    }
    // 주인공 역할이 공격대에 없으면 고유 기술은 나오지 않는다
    const noTank = { dps: 3, magic: 2, heal: 2 }
    for (let k = 0; k < 9; k++) expect(pickMove(noTank, k, 2, 'dragon').id).not.toBe('smash')
    // 생명이 걸린 기술이 하나도 없는 조합이면 내려찍기를 넣는다(박쥐의 흡혈은 생명이 줄지 않는다)
    const onlyMagic = { magic: 4 }
    expect(new Set(Array.from({ length: 6 }, (_, k) => pickMove(onlyMagic, k, 0, 'bat').id))).toEqual(new Set(['curse', 'smash']))
    expect(pickMove({}, 0, 0, 'mech').id).toBe('smash')
  })
  it('흡혈·자가 수리: 못 막으면 보스가 체력을 되찾는다(생명은 그대로)', () => {
    const boss = { maxHp: 100, heal: 0 }
    const drain = moveById('curse', 'bat')
    expect(drain.hurts).toBe(false)
    expect(failMove(3, boss, 40, drain)).toEqual({ life: 3, wipe: false, heal: 12 })
    expect(failMove(3, boss, 5, drain)).toEqual({ life: 3, wipe: false, heal: 5 }) // 깎은 만큼만
    expect(failMove(1, boss, 40, drain).life).toBe(1)
    expect(failMove(2, boss, 50, moveById('weak', 'mech'))).toEqual({ life: 2, wipe: false, heal: 10 })
    // 다른 기술은 그대로
    expect(failMove(3, boss, 30, moveById('smash', 'dragon'))).toEqual({ life: 2, wipe: false, heal: 0 })
    expect(failMove(1, boss, 60, moveById('poison', 'slime'))).toEqual({ life: LIFE_AFTER_WIPE, wipe: true, heal: 20 })
  })
  it('광폭화: 체력이 30% 아래면 기술 사이가 짧아진다', () => {
    expect(moveGap(1)).toBe(MOVE_GAP)
    expect(moveGap(RAGE_AT + 0.01)).toBe(MOVE_GAP)
    expect(moveGap(RAGE_AT)).toBeLessThan(MOVE_GAP * 0.7)
    expect(moveGap(0.1)).toBeGreaterThanOrEqual(10)
  })
  it('학생 기기: 방 소식의 갈래(fam)로 그 보스의 기술을 읽는다', () => {
    const s = moveState({ n: 1, kind: 'smash', fam: 'dragon', state: 'cast', t: 20000, w: 1000 }, 1000, 2000)
    expect(s.move.name).toBe('화염 숨결')
    expect(s.casting).toBe(true)
    expect(moveState({ n: 1, kind: 'smash', state: 'cast', t: 20000, w: 1000 }, 1000, 2000).move).toBe(MOVES.smash) // 예전 방
  })
})

describe('합동 공격 · 쓰러진 친구 깨우기', () => {
  it('필요한 사람 수는 지금 싸우는 인원에 맞춘다(25명이면 5명)', () => {
    expect(comboNeed(25)).toBe(5)
    expect(comboNeed(26)).toBe(6)
    expect(comboNeed(40)).toBe(6) // 많아도 6명
    expect(comboNeed(12)).toBe(3)
    expect(comboNeed(6)).toBe(2)
    expect(comboNeed(1)).toBe(2) // 혼자서는 못 한다
    expect(comboNeed(0)).toBe(2)
  })
  it('창 안에 필요한 수만큼 스킬이 모이면 터지고, 추가 피해는 그 스킬들의 절반', () => {
    let c = null
    let r = comboAdd(c, { id: 'a', damage: 6 }, 1000, 3)
    expect(r.fired).toBe(null)
    expect(comboView(r.combo, 1500, 3)).toEqual({ got: 1, need: 3, left: COMBO_WINDOW - 500 })
    r = comboAdd(r.combo, { id: 'a', damage: 6 }, 1200, 3) // 같은 친구는 한 번만 센다
    expect(r.combo.ids).toEqual(['a'])
    r = comboAdd(r.combo, { id: 'b', damage: 0 }, 3000, 3) // 치유 스킬(피해 없음)도 한 명으로 센다
    expect(r.fired).toBe(null)
    r = comboAdd(r.combo, { id: 'c', damage: 9 }, 1000 + COMBO_WINDOW, 3) // 창이 닫히기 직전
    expect(r.fired).toEqual({ count: 3, ids: ['a', 'b', 'c'], bonus: 8 }) // (6 + 0 + 9) × 0.5 = 7.5 → 8
    expect(r.combo.done).toBe(true)
    expect(comboView(r.combo, 1000 + COMBO_WINDOW, 3)).toBe(null)
    // 터진 뒤의 스킬은 새 창을 연다
    const n = comboAdd(r.combo, { id: 'd', damage: 4 }, 1000 + COMBO_WINDOW + 10, 3)
    expect(n.fired).toBe(null)
    expect(n.combo).toMatchObject({ at: 1000 + COMBO_WINDOW + 10, ids: ['d'], done: false })
    // 시간이 지나면 창이 닫히고 다시 처음부터
    const late = comboAdd(comboAdd(null, { id: 'a', damage: 5 }, 0, 2).combo, { id: 'b', damage: 5 }, COMBO_WINDOW + 1, 2)
    expect(late.fired).toBe(null)
    expect(late.combo.ids).toEqual(['b'])
    expect(comboView(late.combo, COMBO_WINDOW + 1 + COMBO_WINDOW + 1, 2)).toBe(null)
    // 피해 없는 스킬만 모여도 조금은 깎는다(필요한 수 × 2)
    expect(comboAdd(comboAdd(null, { id: 'a' }, 0, 2).combo, { id: 'b' }, 100, 2).fired.bonus).toBe(4)
  })
  it('합동 공격의 추가 피해(xd)는 보스 체력에서 빠지고, 준 피해에 더해진다', () => {
    const boss = { maxHp: 100, heal: 0, xd: 12 }
    expect(bossHpNow(boss, 30)).toBe(58)
    expect(bossHurt(boss, 30)).toBe(42)
    expect(bossHpNow(boss, 95)).toBe(0)
    expect(bossHurt(boss, 95)).toBe(100) // 최대 체력을 넘지 않는다
    expect(bossHurt({ maxHp: 100, heal: 20, xd: 5 }, 130)).toBe(120)
    expect(bossHpNow({ maxHp: 100 }, 30)).toBe(70) // 예전 방(xd 없음)
    expect(bossHurt({ maxHp: 100 }, 30)).toBe(30)
    expect(bossHurt(null, 5)).toBe(0)
    // 못 막아서 되찾는 체력은 합동 공격으로 깎은 것까지 친다
    expect(failMove(1, boss, 30, MOVES.smash).heal).toBe(20)
    expect(failMove(1, { maxHp: 100, xd: 12 }, 3, MOVES.smash).heal).toBe(15)
  })
  it('깨우기: 풀이를 읽을 시간은 남기고, 조금밖에 안 남은 친구는 깨우지 않는다', () => {
    expect(DOWN_RUN).toBe(2)
    // 8초 쉬는 친구를 틀린 지 1초 만에 깨우면 → 틀린 뒤 4초까지만 쉰다
    expect(wakeUntil(10000, 18000, 11000)).toBe(10000 + WAKE_READ)
    // 틀린 지 6초 뒤에 깨우면 → 바로 풀린다
    expect(wakeUntil(10000, 18000, 16000)).toBe(16000)
    // 이미 끝났거나 원래 짧으면 늘어나지 않는다
    expect(wakeUntil(10000, 14000, 11000)).toBe(14000)
    expect(wakeUntil(10000, 12000, 15000)).toBe(12000)
    const down = new Map([['a', 9000], ['b', 5200], ['c', 4000], ['d', 20000]])
    expect(wakeTargets(down, 4000)).toEqual(['a', 'd']) // b는 1.2초, c는 0초 남았다
    expect(wakeTargets(new Map(), 4000)).toEqual([])
  })
})
