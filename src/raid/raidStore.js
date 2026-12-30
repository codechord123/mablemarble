// 반 전체 보스전 — Firestore bossraid/{코드}
// · 방 문서: 진행 단계(lobby·question·lock·reveal·end), 지금 문제(정답 없이), 보스 체력, 집계, 점수판(board)
// · bossraid/{코드}/players/{학생}: 이름·이번 답 — 학생은 자기 문서에 답만 쓴다
// · bossraid/{코드}/secret/key: 정답이 든 전체 문제와 보스 계획 (진행 화면을 새로고침해도 이어서)
// 읽기·쓰기를 아끼려고(무료 한도는 하루 읽기 5만·쓰기 2만, 다른 게임과 함께 쓴다):
// · 학생 기기는 방 문서 하나만 구독한다. 모두의 답은 진행 화면(TV)만 받는다.
// · 판정 결과는 학생 문서마다 적지 않고 방 문서의 점수판에 한 번에 적는다(문제마다 쓰기 1번).
// 25명이 15문제를 풀면 대략 읽기 1,800번·쓰기 600번.
// 각자 속도 모드(mode: 'rush')는 학생이 자기 기기에서 바로 채점한다(문제와 정답을 입장할 때 한 번 받는다).
// · 학생은 자기 기록(맞힌 수·준 피해·에너지)만 자기 문서에 적는다 — 답할 때마다가 아니라 1.5초에 한 번까지만.
// · 진행 화면은 그 기록을 더해 보스 체력을 계산하고, 10초에 한 번만 방 문서에 알린다(방 문서를 한 번 고치면 학생 수만큼 읽기가 든다).
// 25명이 15분을 하면 읽기 3,500번·쓰기 1,000번쯤(푸는 문제 수에 따라 달라진다).
// 로그인하지 않은 기기도 쓸 수 있게 'raid' 자리에 익명으로 로그인한다(학생 계정 로그인과는 따로).
// 문제에는 그림 좌표(배열 속 배열)가 있어 Firestore에 그대로 못 넣는다 — 글자(JSON)로 바꿔 넣는다.
import { signInAnonymously } from 'firebase/auth'
import { doc, setDoc, getDoc, updateDoc, deleteDoc, onSnapshot, collection, writeBatch, getDocs, arrayUnion } from 'firebase/firestore'
import { authOf, dbOf } from '../account/firebase.js'
import { isSolo, newRoomDoc, soloUpdate, soloSave, soloSubscribe, soloSubscribePlayers, closeSolo } from './raidLocal.js'
import { VS_MAX } from '../utils/raidVs.js'

const SLOT = 'raid'
const db = () => dbOf(SLOT)
const raidDoc = (code) => doc(db(), 'bossraid', code)
const keyDoc = (code) => doc(db(), 'bossraid', code, 'secret', 'key')
const players = (code) => collection(db(), 'bossraid', code, 'players')
const playerDoc = (code, id) => doc(db(), 'bossraid', code, 'players', id)

export const ENDED = '이미 끝난 보스전이에요. TV에 나온 새 번호를 넣어 주세요.'
export const HOST_KEY = 'boomarble_raid_host' // 진행 중인 방(TV) — 새로고침해도 이어서
export const JOIN_KEY = 'boomarble_raid_join' // 들어간 방(학생 기기)
export const LAST_KEY = 'boomarble_raid_last' // 이 기기(TV)가 마지막으로 연 방 — 닫지 않고 두고 왔으면(끝난 방이어도) 새 방을 열 때 닫는다
export const PARTY_KEY = 'boomarble_raid_party' // 학생이 연 친구 방(방장 기기) — 새로고침해도 이어서
export const PARTY_LAST_KEY = 'boomarble_raid_party_last' // 이 기기가 마지막으로 연 친구 방 — 두고 왔으면 새 방을 열 때 닫는다
const PID_KEY = 'boomarble_raid_pid'
const NAME_KEY = 'boomarble_raid_name'
const ROOM_TTL = 3 * 3600e3 // 3시간 넘은 방 번호는 다시 써도 된다

export async function ensureAuth() {
  const auth = authOf(SLOT)
  await auth.authStateReady?.()
  if (!auth.currentUser) await signInAnonymously(auth)
  return auth.currentUser
}

// 느리거나 막힌 네트워크에서 화면이 멈추지 않게 — 시간 안에 답이 없으면 실패로 본다
export function timed(promise, ms = 7000) {
  return Promise.race([promise, new Promise((_, reject) => setTimeout(() => reject(new Error('timeout')), ms))])
}

function explain(e) {
  const m = String(e?.code || e?.message || '')
  if (/permission/i.test(m)) return new Error('권한이 없어요. 새로고침한 뒤 다시 해 보세요.')
  if (/unavailable|timeout|network|offline/i.test(m)) return new Error('인터넷 연결이 느려요. 잠시 뒤 다시 해 보세요.')
  return e instanceof Error ? e : new Error(String(e))
}

// 학생 한 명을 가리키는 문서 이름 — 로그인한 학생은 아이디, 아니면 이 기기에 만들어 둔 번호
export function raidPlayerId(me) {
  if (me?.username) return `u_${me.username}`.replace(/[/.#$[\]]/g, '_').slice(0, 100)
  try {
    let id = localStorage.getItem(PID_KEY)
    if (!id) {
      id = `g_${Date.now().toString(36)}${Math.random().toString(36).slice(2, 8)}`
      localStorage.setItem(PID_KEY, id)
    }
    return id
  } catch {
    return `g_${Math.random().toString(36).slice(2, 10)}`
  }
}
export const recallName = () => {
  try {
    return localStorage.getItem(NAME_KEY) || ''
  } catch {
    return ''
  }
}
export const rememberName = (name) => {
  try {
    localStorage.setItem(NAME_KEY, name)
  } catch {
    /* 기억 못 해도 괜찮다 */
  }
}
export function readSaved(key) {
  try {
    const s = JSON.parse(localStorage.getItem(key) || 'null')
    return s && Date.now() - s.at < ROOM_TTL ? s : null
  } catch {
    return null
  }
}
export function saveRoom(key, code) {
  try {
    if (code) localStorage.setItem(key, JSON.stringify({ code, at: Date.now() }))
    else localStorage.removeItem(key)
  } catch {
    /* 무시 */
  }
}

export async function createRaid({ hostName = '', title = '반 전체 보스전', questions, bosses, secs, level, target, mode = 'sync', fightSecs = 180, totalSecs = null, party = null }) {
  await ensureAuth()
  let code = null
  for (let i = 0; i < 8 && !code; i++) {
    const c = String(1000 + Math.floor(Math.random() * 9000))
    const s = await timed(getDoc(raidDoc(c))).catch((e) => {
      throw explain(e)
    })
    if (!s.exists() || Date.now() - (s.data().createdAt || 0) > ROOM_TTL) code = c
  }
  if (!code) throw new Error('방 번호를 만들지 못했어요. 다시 해 보세요.')
  await clearPlayers(code).catch(() => {}) // 같은 번호의 옛날 방 참가자 지우기
  await timed(setDoc(keyDoc(code), { questionsJson: JSON.stringify(questions), bossesJson: JSON.stringify(bosses) })).catch((e) => {
    throw explain(e)
  })
  await timed(setDoc(raidDoc(code), newRoomDoc({ code, hostName, title, questions, bosses, secs, level, target, mode, fightSecs, totalSecs, party }))).catch((e) => {
    throw explain(e)
  })
  return code
}

export async function loadRaidKey(code) {
  await ensureAuth()
  const [r, k] = await Promise.all([timed(getDoc(raidDoc(code))), timed(getDoc(keyDoc(code)))])
  if (!r.exists() || !k.exists()) return null
  return { raid: r.data(), questions: JSON.parse(k.data().questionsJson), bosses: JSON.parse(k.data().bossesJson) }
}

// 혼자 연습('solo'로 시작하는 방 번호)은 서버가 아니라 이 기기 안의 방으로 간다(raidLocal.js) — 아래 다섯 가지가 그렇다
export const updateRaid = (code, data) => (isSolo(code) ? soloUpdate(code, data) : updateDoc(raidDoc(code), data))

// ─── 방 닫기 ─── 선생님이 보스전을 닫으면 방 문서에 closed를 적는다. 학생 기기는 이것을 보고 저절로 방에서 나온다
// (예전에는 학생이 '처음으로'를 누를 때까지 끝난 방 화면에 남아 있었다).
// ended: 이미 끝난 방인가 — 아니면 끝난 방으로 만든다(다시 들어오지 못하게).
export const closeRaid = (code, ended) => (isSolo(code) ? Promise.resolve(closeSolo(code)) : updateDoc(raidDoc(code), { closed: true, ...(ended ? {} : { phase: 'end', ranking: null, result: null }) }))
// 닫지 않고 두고 온 방(탭을 그냥 닫았거나 컴퓨터가 꺼졌을 때) — 같은 기기에서 새 방을 열 때 닫아 준다.
// 그 방이 정말 이 기기가 만든 방인지 만든 때로 확인한다(3시간이 지난 번호는 다른 반이 다시 쓸 수 있다).
export async function closeLeftRaid(saved) {
  if (!saved?.code) return false
  try {
    const r = await timed(getDoc(raidDoc(saved.code)))
    if (!r.exists() || r.data().closed) return false
    if (Math.abs((r.data().createdAt || 0) - (saved.at || 0)) > 120000) return false
    await closeRaid(saved.code, r.data().phase === 'end')
    return true
  } catch {
    return false // 못 닫아도 새 방은 연다
  }
}

// 끝났거나 닫은 방의 문제 묶음 지우기 — 방 하나에 100KB쯤이라, 학생이 친구 방을 자주 열면 서버에 쌓인다.
// 이 기기가 만든 방인지 만든 때로 확인하고, 아직 하는 방은 건드리지 않는다. 들어와 있던 친구는 문제를 이미 받아 두었다.
export async function dropRaidKey(saved) {
  if (!saved?.code || isSolo(saved.code)) return false
  try {
    const r = await timed(getDoc(raidDoc(saved.code)))
    if (!r.exists() || Math.abs((r.data().createdAt || 0) - (saved.at || 0)) > 120000) return false
    if (!r.data().closed && r.data().phase !== 'end') return false
    await timed(deleteDoc(keyDoc(saved.code)))
    return true
  } catch {
    return false // 못 지워도 괜찮다(같은 번호로 새 방이 열리면 덮어쓴다)
  }
}

export function subscribeRaid(code, cb, onError) {
  if (isSolo(code)) return soloSubscribe(code, cb)
  return onSnapshot(raidDoc(code), (s) => cb(s.exists() ? s.data() : null), (e) => onError?.(explain(e)))
}
export function subscribePlayers(code, cb, onError) {
  if (isSolo(code)) return soloSubscribePlayers(code, cb)
  return onSnapshot(
    players(code),
    (snap) => cb(snap.docs.map((d) => ({ id: d.id, ...d.data() })).sort((a, b) => (a.joinedAt || 0) - (b.joinedAt || 0))),
    (e) => onError?.(explain(e)),
  )
}
// 입장 — 언제든 들어올 수 있다(탈락이 없으니 늦게 와도 다음 문제부터 함께). 다시 들어오면 낸 답도 그대로.
// 돌려주는 것: { raid, me: { name, avatar, hero, ans, stats }, key } — key는 각자 속도 모드일 때만(문제와 정답, 보스 계획)
// wp: 들고 있는 무기(아직 모르면 undefined — 있던 것을 그대로 둔다)
export async function joinRaid(code, id, { name, avatar, hero = null, wp }) {
  await ensureAuth()
  const r = await timed(getDoc(raidDoc(code))).catch((e) => {
    throw explain(e)
  })
  if (!r.exists() || Date.now() - (r.data().createdAt || 0) > ROOM_TTL) throw new Error('그런 번호의 보스전이 없어요. 번호를 다시 확인해 주세요.')
  if (r.data().closed || r.data().phase === 'end') throw new Error(ENDED)
  const old = await timed(getDoc(playerDoc(code, id))).catch(() => null)
  const was = old?.exists() ? old.data() : null
  const mine = { name, avatar, hero, ...(wp === undefined ? {} : { wp }) }
  const data = was ? mine : { ...mine, ans: null, joinedAt: Date.now() }
  await timed(setDoc(playerDoc(code, id), data, { merge: true })).catch((e) => {
    throw explain(e)
  })
  let key = null
  if (r.data().mode === 'rush') {
    const k = await timed(getDoc(keyDoc(code))).catch((e) => {
      throw explain(e)
    })
    if (!k.exists()) throw new Error('보스전 문제를 받지 못했어요. 다시 해 보세요.')
    key = { questions: JSON.parse(k.data().questionsJson), bosses: JSON.parse(k.data().bossesJson) }
  }
  // 다시 들어왔으면 하던 기록 그대로(맞힌 수·준 피해·어디까지 풀었는지)
  const stats = was ? { s: was.s || 0, d: was.d || 0, k: was.k || 0, b: was.b || 0, t: was.t || 0, w: was.w || 0, bd: was.bd || {}, e: was.e || 0, u: was.u || 0, fx: was.fx || null, x: was.x || {}, pt: was.pt || 0, rq: was.rq || [], rt: was.rt || 0, own: was.own || [], wp: (wp === undefined ? was.wp : wp) || null, mh: was.mh || 0, mk: was.mk || 0, gd: was.gd || 0, wu: was.wu || 0, lt: was.lt || {}, gh: was.gh || '', gl: was.gl || 0, gz: was.gz || 0 } : null
  // tp: 대기실에서 고른 팀(팀 대결 0·1, 모둠 대항전 0~5) — 새로고침해도 고른 그대로
  return { raid: r.data(), me: { name, avatar, hero, ans: was?.ans || null, tp: Number.isInteger(was?.tp) && was.tp >= 0 && was.tp < VS_MAX ? was.tp : null, stats }, key }
}

// 각자 속도 모드 — 내 기록 적기. 문서가 없으면(선생님이 내보냄) 실패한다.
export const saveProgress = (code, id, stats) => (isSolo(code) ? soloSave(code, id, stats) : updateDoc(playerDoc(code, id), { ...stats, at: Date.now() }))

// 팀 고르기(대기실 · 팀 대결을 켠 방) — 내 문서에 고른 팀을 적는다. 문서가 없으면(내보내짐) 실패한다.
export const pickTeam = (code, id, tp) => (isSolo(code) ? Promise.resolve() : updateDoc(playerDoc(code, id), { tp }))

// 답 내기 — k: 문제 번호, c: 고른 보기 번호 또는 쓴 답. 문서가 없으면(선생님이 내보냄) 실패한다.
export const answerRaid = (code, id, k, c) => updateDoc(playerDoc(code, id), { ans: { k, c, at: Date.now() } })
export const isGone = (e) => /not-found|No document to update/i.test(String(e?.code || '') + String(e?.message || ''))

// 내보내기 — 학생 문서를 지우고, 방 문서에 적어 그 학생 화면이 처음으로 돌아가게 한다
export async function kickPlayer(code, id) {
  await deleteDoc(playerDoc(code, id))
  await updateDoc(raidDoc(code), { kicked: arrayUnion(id) })
}

async function clearPlayers(code) {
  const snap = await getDocs(players(code))
  if (snap.empty) return
  const batch = writeBatch(db())
  snap.docs.forEach((d) => batch.delete(d.ref))
  await batch.commit()
}
