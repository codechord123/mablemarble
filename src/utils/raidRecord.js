import { BOSS_ROSTER, bossFamily, BOSS_FAMILIES } from './bossRaid.js'

// ─── 우리 반 기록과 보스 도감 ─── 보스전을 여는 기기(TV에 띄우는 컴퓨터)에 남긴다.
// 서버에는 적지 않는다(Firebase를 더 쓰지 않는다) — 그래서 다른 컴퓨터나 다른 브라우저로 열면 그 기기의 기록이 따로 쌓인다.
// 학생 기록과는 상관없다(학생 계정·학습 기록을 건드리지 않는다).
// 모양: { games 한 판 수, best { defeated, damage, right, at }, dex { [보스 art]: { n 잡은 횟수, fast 가장 빨리 잡은 초, at 처음 잡은 때 } },
//        seen [이미 적은 판의 id], last { id, dex [이번에 새로 등록된 보스], best 신기록인가, first 첫 판인가 } }
const KEY = 'boomarble_raid_class_v1'
export const emptyRecord = () => ({ games: 0, best: null, dex: {}, seen: [], last: null })
export function loadRecord() {
  try {
    const r = JSON.parse(localStorage.getItem(KEY) || 'null')
    return r && typeof r === 'object' ? { ...emptyRecord(), ...r, dex: r.dex || {}, seen: r.seen || [] } : emptyRecord()
  } catch {
    return emptyRecord()
  }
}
export function saveRecord(r) {
  try {
    localStorage.setItem(KEY, JSON.stringify(r))
    return true
  } catch {
    return false
  }
}
// 한 판을 기록에 더한다. id: 그 판의 이름(방 번호와 만든 때) — 같은 판을 두 번 더하지 않는다(새로고침해도)
// log: 그 판의 보스들 [{ art, defeated, usedSecs }] · result: { damage, right }
export function addGame(record, { id, log = [], result = {}, at = Date.now() }) {
  const r = record || emptyRecord()
  if (!id || r.seen.includes(id)) return r
  const downed = log.filter((b) => b.defeated && b.art)
  const dex = { ...r.dex }
  const fresh = []
  for (const b of downed) {
    const was = dex[b.art]
    const secs = Math.round(b.usedSecs || 0) // 다 같이 한 문제씩 모드는 걸린 시간을 재지 않는다(0)
    if (!was) fresh.push(b.art)
    dex[b.art] = { n: (was?.n || 0) + 1, fast: secs > 0 ? Math.min(was?.fast || secs, secs) : was?.fast || 0, at: was?.at || at }
  }
  const mine = { defeated: downed.length, damage: result.damage || 0, right: result.right || 0, at }
  const better = !r.best || mine.defeated > r.best.defeated || (mine.defeated === r.best.defeated && mine.damage > r.best.damage)
  return {
    games: r.games + 1,
    best: better ? mine : r.best,
    dex,
    seen: [...r.seen, id].slice(-30),
    last: { id, dex: fresh, best: better && r.games > 0 && mine.defeated > 0, first: r.games === 0 },
  }
}
// 도감 — 보스 명단의 차례대로. got: 잡아 본 보스인가
export function dexList(record) {
  const dex = record?.dex || {}
  return BOSS_ROSTER.map((b) => ({ art: b.art, name: b.name, tier: b.tier, emoji: b.emoji, family: BOSS_FAMILIES[bossFamily(b.art)], got: !!dex[b.art], n: dex[b.art]?.n || 0, fast: dex[b.art]?.fast || 0 }))
}
export const dexCount = (record) => dexList(record).filter((b) => b.got).length
export function clearRecord() {
  try {
    localStorage.removeItem(KEY)
  } catch {
    /* 지우지 못해도 넘어간다 */
  }
}
// 이 판의 이름 — 방을 만든 때(방마다 다르다)
export const gameId = (raid) => (raid?.createdAt ? String(raid.createdAt) : '')
export const TIER_NAMES = { 1: '문지기', 2: '강적', 3: '군주' }
export const DEX_TOTAL = BOSS_ROSTER.length
// 1:05 꼴
export const clock = (secs) => `${Math.floor(secs / 60)}:${String(Math.round(secs % 60)).padStart(2, '0')}`
