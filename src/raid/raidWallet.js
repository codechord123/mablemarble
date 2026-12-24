// 보스전 포인트 지갑 — 로그인한 학생의 계정에 있는 포인트와 무기.
// 서버 읽기를 아끼려고 화면을 처음 열 때 한 번만 새로 읽고, 그 뒤에는 포인트를 보낼 때·무기를 살 때 받은 값을 쓴다.
import { create } from 'zustand'
import { accountApi } from '../account/store.js'
import { safeArms } from '../utils/raidArms.js'
import { flushNotes } from './raidNotes.js'
import { timed } from './raidStore.js'

// who: 누구의 지갑인지 · arms: { pts, got, own }(아직 모르면 null) · state: '' | 'loading' | 'fail'
export const useWallet = create(() => ({ who: null, arms: null, state: '' }))
export const armsOf = (wallet, me) => (me?.username && wallet.who === me.username ? wallet.arms : null)

async function apiFor(me) {
  const a = await accountApi()
  // 그 사이에 다른 학생이 로그인했으면 남의 지갑을 보여 주거나 쓰지 않는다
  if ((await a.signedInAs(a.ME)) !== me.username) throw new Error('not-signed-in')
  return a
}
export async function loadWallet(me, { fresh = false } = {}) {
  if (!me?.username) return null
  if (useWallet.getState().who !== me.username) useWallet.setState({ who: me.username, arms: null })
  useWallet.setState({ state: 'loading' })
  try {
    const a = await timed(apiFor(me), 9000)
    const doc = await timed(a.loadProgress(a.ME, { fresh }), 9000)
    const arms = safeArms(doc?.arms)
    if (useWallet.getState().who === me.username) useWallet.setState({ arms, state: '' })
    return arms
  } catch (e) {
    if (useWallet.getState().who === me.username) useWallet.setState({ state: 'fail' })
    throw e
  }
}
// 모아 둔 문제와 포인트를 보내고, 바뀐 지갑을 다시 읽는다(방금 쓴 값이 기기에 있어 서버를 또 읽지 않는다)
export async function sendNotes(me) {
  const n = await flushNotes(me)
  await loadWallet(me).catch(() => {})
  return n
}
// 무기 사기 — { ok, why }
export async function buyWeapon(me, id) {
  await timed(flushNotes(me), 12000) // 방금 모은 포인트까지 계정에 넣고 산다
  const a = await timed(apiFor(me), 9000)
  const r = await timed(a.buyRaidArm(a.ME, id), 12000)
  if (r?.arms && useWallet.getState().who === me.username) useWallet.setState({ arms: r.arms, state: '' })
  return r
}
