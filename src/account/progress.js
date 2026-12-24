// 학생별 기록 — Firestore boomarble_progress/{아이디}
// { uid, classId, name, wrong, mastered, drill: { xp, solved, correct, bestStreak }, arms: { pts, got, own }, updatedAt }
// 규칙: 본인만 읽고 쓰기, 같은 반 담임은 읽기.
import { doc, getDoc, setDoc, runTransaction } from 'firebase/firestore'
import { authOf, dbOf } from './firebase.js'
import { applyResult, applyStats, applyBatch, emptyBook } from './wrongBook.js'
import { currentAccount } from './account.js'
import { safeTown } from '../utils/townGuard.js'
import { buyArm } from '../utils/raidArms.js'

const cache = new Map() // uid → Promise<doc>
let chain = Promise.resolve() // 쓰기를 한 줄로 (순서 꼬임 방지)

function ref(slot, uid) {
  return doc(dbOf(slot), 'boomarble_progress', uid)
}

// 새로고침 직후엔 로그인 정보를 불러오는 중이라 currentUser가 잠깐 비어 있다 — 기다렸다가 쓴다
// (예전엔 이때 푼 문제가 오답 노트에 안 들어갔다)
async function uidOf(slot) {
  const a = authOf(slot)
  await a.authStateReady()
  return a.currentUser?.uid || null
}

// fresh: 기기에 기억해 둔 기록 대신 서버에서 새로 읽는다(다른 기기에서 쌓인 오답까지 보이게)
export async function loadProgress(slot, { fresh = false } = {}) {
  const uid = await uidOf(slot)
  if (!uid) return null
  if (fresh) cache.delete(uid)
  if (!cache.has(uid)) {
    const p = getDoc(ref(slot, uid))
      .then((s) => (s.exists() ? s.data() : { uid, ...emptyBook(), drill: null }))
      .catch((e) => {
        cache.delete(uid)
        throw e
      })
    cache.set(uid, p)
  }
  return cache.get(uid)
}

async function update(slot, fn) {
  const uid = await uidOf(slot)
  if (!uid) throw new Error('not-signed-in')
  const run = async () => {
    const acc = currentAccount(slot)
    const stamp = (cur) => ({ ...fn(cur), uid, classId: acc?.classId || null, name: acc?.name || '', updatedAt: Date.now() })
    let next
    try {
      // 서버의 지금 기록을 읽어 그 위에 더한다(한 번에 처리). 예전에는 처음 읽어 둔 기록 위에 덮어써서,
      // 한 학생이 두 기기(교실 게임 자리 + 자기 디벗)를 쓰면 다른 기기에서 쌓인 오답이 안 보이거나 지워졌다.
      next = await runTransaction(dbOf(slot), async (tx) => {
        const snap = await tx.get(ref(slot, uid))
        const n = stamp(snap.exists() ? snap.data() : { uid, ...emptyBook(), drill: null })
        tx.set(ref(slot, uid), n)
        return n
      })
    } catch (e) {
      // 보안 규칙에 막힌 건 다시 해도 안 된다. 인터넷이 잠깐 끊긴 경우는 예전처럼 기억해 둔 기록 위에 써서
      // 연결되면 올라가게 한다.
      if (String(e?.code || '').includes('permission')) throw e
      next = stamp(await loadProgress(slot))
      await setDoc(ref(slot, uid), next)
    }
    cache.set(uid, Promise.resolve(next))
    return next
  }
  chain = chain.then(run, run)
  return chain
}

// 문제 하나 풀 때마다 — 틀리면 노트에 넣고, 노트에 있던 문제를 맞히면 졸업에 가까워진다
// key: 오답 다시 풀기에서 그 기록의 열쇠(노트에 저장된 원래 문제)로 기록할 때
export function recordResult(slot, question, correct, { key = null } = {}) {
  return update(slot, (cur) => ({ ...cur, ...applyResult(cur, question, correct, Date.now(), key), stats: applyStats(cur.stats, question, correct) }))
}

// 여러 문제를 한 번에 — 보스전은 빨리 많이 풀어서, 문제마다 적으면 읽기·쓰기가 너무 많다
// items: [{ q, ok, at, pt, re }] (푼 차례대로) — pt: 얻은 포인트, re: 방금 틀린 문제를 그 판에서 다시 푼 것
export function recordBatch(slot, items) {
  return update(slot, (cur) => applyBatch(cur, items))
}

// 보스전 무기 사기 — 서버에 있는 지금 포인트로 셈한다(두 기기에서 눌러도, 두 번 눌러도 값을 한 번만 받는다)
// 돌려주는 것: { ok, arms, why } — why: 'short' 포인트가 모자람
export async function buyRaidArm(slot, id) {
  let res = null
  await update(slot, (cur) => {
    res = buyArm(cur.arms, id)
    return res.ok ? { ...cur, arms: res.arms } : cur
  })
  return res
}

export function saveDrill(slot, drill) {
  return update(slot, (cur) => ({ ...cur, drill })).catch((e) => {
    console.warn('수련장 기록 저장 실패', e)
    return null
  })
}

// 소수 마을 타이쿤 — 마을 전체(돈·가게·기록·하던 장사)를 계정에 저장해 다른 기기에서도 이어 하게
// 계정에 이미 더 앞선 기록이 있으면(다른 기기·빈 기기) 덮어쓰지 않고 합친다 — 학생 기록은 뒤로 가지 않는다
export function saveTown(slot, town) {
  // undefined 값이 있으면 Firestore가 저장을 통째로 거절해서, JSON으로 한 번 걸러 낸다
  return update(slot, (cur) => ({ ...cur, town: JSON.parse(JSON.stringify(safeTown(town, cur.town))) })).catch((e) => {
    console.warn('마을 저장 실패', e)
    return null
  })
}
