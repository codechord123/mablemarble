// 혼자 연습 — 이 기기 안에서만 도는 보스전 방. 서버(Firestore)를 쓰지 않는다: 읽기·쓰기 0.
// 방 문서와 학생 문서의 모양은 진짜 방과 같다. 그래서 TV의 진행 규칙(RaidHostRush)과 학생 화면(RaidPlayerRush)이
// 고치지 않고 그대로 돈다 — raidStore.js가 'solo'로 시작하는 방 번호를 이쪽으로 돌린다.
// 방은 메모리에만 있다. 새로고침하면 사라진다(연습이라 이어 하지 않는다).
// 방 번호는 판마다 다르다 — '한 번 더'를 눌렀을 때 지난 판의 화면이 늦게 적는 기록이 새 판에 섞이지 않게
// (번호가 다른 방에 적는 것은 조용히 버린다).
export const SOLO_PREFIX = 'solo'
export const isSolo = (code) => typeof code === 'string' && code.startsWith(SOLO_PREFIX)

// 새 방 문서 — 진짜 방(raidStore.createRaid)과 같은 모양
// party: 학생이 연 '친구 방'일 때만 { hostId 방장의 학생 id } — TV가 없고 방장 기기가 진행한다(방장도 함께 싸운다)
export function newRoomDoc({ code, hostName = '', title = '반 전체 보스전', questions, bosses, secs = null, level = null, target = null, mode = 'sync', fightSecs = 180, totalSecs = null, createdAt = Date.now(), party = null }) {
  return {
    code, hostName, title, phase: 'lobby', secs, level, target, mode, fightSecs, totalSecs, left: null,
    total: questions.length, bossCount: bosses.length,
    qi: -1, qJson: null, startedAt: null, answer: null, stats: null,
    boss: null, bossLog: [], board: {}, kicked: [], ranking: null, result: null, createdAt,
    ...(party ? { party: true, hostId: party.hostId || null } : {}),
  }
}

// 문서 고치기 — Firestore의 updateDoc처럼 'boss.hp' 같은 점 찍힌 길도 받는다. 원래 문서는 건드리지 않고 새 문서를 돌려준다.
export function patchDoc(doc, data) {
  const out = { ...doc }
  for (const [path, value] of Object.entries(data)) {
    const keys = path.split('.')
    let at = out
    for (let i = 0; i < keys.length - 1; i++) {
      const k = keys[i]
      at[k] = at[k] && typeof at[k] === 'object' && !Array.isArray(at[k]) ? { ...at[k] } : {}
      at = at[k]
    }
    at[keys[keys.length - 1]] = value
  }
  return out
}

let room = null // { raid 방 문서, players: Map(학생 id → 학생 문서), key: { questions, bosses } } — 한 번에 하나만 있다
let runs = 0
const raidSubs = new Map() // 듣는 쪽 → 방 번호
const playerSubs = new Map()
const here = (code) => (room && room.raid.code === code ? room : null)
// 소식은 진짜 방처럼 조금 뒤에 온다(쓰는 도중에 화면이 다시 그려지지 않게). 받을 때의 최신 문서를 준다.
const later = (fn) => Promise.resolve().then(fn)
const playerList = (r) => [...r.players.entries()].map(([id, d]) => ({ id, ...d })).sort((a, b) => (a.joinedAt || 0) - (b.joinedAt || 0))
const tell = (subs, make) => later(() => subs.forEach((code, cb) => here(code) && cb(make(here(code)))))
const tellRaid = () => tell(raidSubs, (r) => r.raid)
const tellPlayers = () => tell(playerSubs, playerList)

// 방을 열고 바로 들어간다(열려 있던 방은 치운다). 돌려주는 것은 진짜 방에 들어갔을 때(joinRaid)와 같은 모양: { raid, me, key }
// raid.code가 이 판의 방 번호다 — 화면들에 그대로 넘긴다.
export function openSolo({ questions, bosses, totalSecs, id, name, avatar = '', hero = null, wp = null }) {
  const createdAt = Date.now()
  runs += 1
  const code = `${SOLO_PREFIX}-${createdAt.toString(36)}-${runs}`
  room = {
    key: { questions, bosses },
    raid: { ...newRoomDoc({ code, title: '혼자 연습', questions, bosses, mode: 'rush', totalSecs, createdAt }), solo: true },
    players: new Map([[id, { name, avatar, hero, wp, ans: null, joinedAt: createdAt }]]),
  }
  return { raid: room.raid, me: { name, avatar, hero, ans: null, stats: null }, key: room.key }
}
// 방을 치운다 — 남아 있던 화면에는 알리지 않는다(함께 닫힌다). code를 주면 그 방일 때만 치운다.
export function closeSolo(code) {
  if (code == null || here(code)) room = null
}
export const soloOpen = (code) => (code == null ? !!room : !!here(code))
// 아래는 raidStore.js가 부른다. 그 번호의 방이 없으면(닫았거나 지난 판이다) 조용히 넘어간다.
export function soloUpdate(code, data) {
  const r = here(code)
  if (r) {
    r.raid = patchDoc(r.raid, data)
    tellRaid()
  }
  return Promise.resolve()
}
export function soloSave(code, id, stats) {
  const r = here(code)
  if (r?.players.has(id)) {
    r.players.set(id, { ...r.players.get(id), ...stats, at: Date.now() })
    tellPlayers()
  }
  return Promise.resolve()
}
export function soloSubscribe(code, cb) {
  raidSubs.set(cb, code)
  later(() => raidSubs.has(cb) && here(code) && cb(here(code).raid))
  return () => raidSubs.delete(cb)
}
export function soloSubscribePlayers(code, cb) {
  playerSubs.set(cb, code)
  later(() => playerSubs.has(cb) && here(code) && cb(playerList(here(code))))
  return () => playerSubs.delete(cb)
}
