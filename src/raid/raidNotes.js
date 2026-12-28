// 보스전에서 푼 문제를 '내 오답 노트'에 — 로그인한 학생만.
// 푸는 대로 이 기기에 적어 두었다가, 보스 한 마리가 끝날 때·보스전이 끝날 때 한꺼번에 계정에 보낸다(서버 쓰기를 아낀다).
// 못 보내고 닫았으면 다음에 보스전이나 오답 노트를 열 때 마저 보낸다.
// 원래 있던 기록은 그대로 두고 덧붙인다 — 규칙은 부르마블 게임과 같다(틀리면 노트에 쌓이고, 노트에 있던 문제를 맞히면 정리된다).
import { accountApi } from '../account/store.js'
import { questionPoints } from '../utils/bossRaid.js'

const MAX = 300
const keyFor = (me) => `boomarble_raid_notes_${me.username}`
function read(me) {
  try {
    const list = JSON.parse(localStorage.getItem(keyFor(me)) || '[]')
    return Array.isArray(list) ? list : []
  } catch {
    return []
  }
}
function write(me, list) {
  try {
    if (list.length) localStorage.setItem(keyFor(me), JSON.stringify(list.slice(-MAX)))
    else localStorage.removeItem(keyFor(me))
  } catch {
    /* 못 남기면 이번 문제는 노트에서 빠진다 */
  }
}

// 맞힌 문제는 노트에서 찾을 때 쓰는 것만 남긴다
const slim = ({ id, question, category, unit, type }) => ({ id, question, category, unit, type })
// pt: 얻은 포인트 · re: 조금 전에 틀린 문제를 다시 푼 것 — 포인트도 노트와 함께 보내서 서버 쓰기가 늘지 않는다
export function noteAnswer(me, q, ok, { pt = 0, re = false } = {}) {
  if (!me?.username || !q) return
  write(me, [...read(me), { q: ok ? slim(q) : q, ok, at: Date.now(), ...(pt > 0 ? { pt } : {}), ...(re ? { re: true } : {}) }])
}
// 문제와 상관없는 보너스 포인트(보스 전리품) — 풀이 기록에는 들어가지 않고 포인트만 쌓인다
export function noteBonus(me, pt) {
  if (!me?.username || !(pt > 0)) return
  write(me, [...read(me), { ok: true, at: Date.now(), pt, bonus: true }])
}
export const pendingNotes = (me) => (me?.username ? read(me).length : 0)
// 아직 계정에 보내지 않은 포인트
export const pendingPoints = (me) => (me?.username ? read(me).reduce((n, x) => n + (x.pt || 0), 0) : 0)

let sending = null
// 모아 둔 것을 보낸다 — 돌려주는 것: 이번에 노트에 넣은 틀린 문제 수(보낼 것이 없으면 0). 실패하면 다음에 다시 보낸다.
export function flushNotes(me) {
  if (!me?.username) return Promise.resolve(0)
  if (sending) return sending.catch(() => {}).then(() => flushNotes(me)) // 보내는 사이에 쌓인 것까지
  const items = read(me)
  if (!items.length) return Promise.resolve(0)
  sending = accountApi()
    .then(async (a) => {
      // 그 사이에 다른 학생이 로그인했으면 남의 노트에 넣지 않는다
      if ((await a.signedInAs(a.ME)) !== me.username) throw new Error('not-signed-in')
      await a.recordBatch(a.ME, items)
      write(me, read(me).slice(items.length))
      return items.filter((x) => !x.ok).length
    })
    .finally(() => {
      sending = null
    })
  return sending
}

// ─── 다 같이 한 문제씩 모드 ─── 문제가 하나씩 오므로, 틀린 문제를 이 기기에 모아 두었다가 끝난 뒤에 보여 준다
const wrongKey = (code, pid) => `boomarble_raid_wrong_${code}_${pid}`
const readWrong = (code, pid) => {
  try {
    return JSON.parse(localStorage.getItem(wrongKey(code, pid)) || 'null') || { last: -1, items: [] }
  } catch {
    return { last: -1, items: [] }
  }
}
// 정답이 공개되면 한 번만 적는다(새로고침해도 두 번 적지 않는다). 새로 적었으면 true
export function noteReveal(me, code, pid, qi, { q, mine, ok }) {
  const cur = readWrong(code, pid)
  if (qi <= cur.last) return false
  try {
    localStorage.setItem(wrongKey(code, pid), JSON.stringify({ last: qi, items: ok ? cur.items : [...cur.items, { q, mine, n: 1 }] }))
  } catch {
    return false
  }
  noteAnswer(me, q, ok, { pt: ok ? questionPoints(q) : 0 })
  return true
}
export const wrongItems = (code, pid) => readWrong(code, pid).items
export const forgetWrong = (code, pid) => {
  try {
    localStorage.removeItem(wrongKey(code, pid))
  } catch {
    /* 무시 */
  }
}
