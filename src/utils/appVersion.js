// 새 버전 확인 — 며칠씩 열어 둔 태블릿은 예전 화면 그대로라, 고친 것이 닿지 않는다(새로고침해야만 바뀐다).
// 빌드할 때 버전 표(/version.json)를 함께 내보낸다(vite.config.js). 안전한 때(보스전 첫 화면·번호 넣는 화면·대기실)에
// 그 표를 읽어 이 화면의 버전과 다르면 새로고침한다. 문제를 푸는 중에는 부르지 않는다.
// 데이터베이스 읽기가 아니라 작은 파일 하나다. 같은 버전 때문에 두 번 새로고침하지 않는다(되풀이 방지).
import { useEffect } from 'react'

/* global __APP_BUILD__ */
export const BUILD = typeof __APP_BUILD__ === 'string' ? __APP_BUILD__ : '' // 개발 서버·시험에서는 빈 글자(확인하지 않는다)
const DONE_KEY = 'boomarble_reloaded_for'
const GAP = 5 * 60000 // 이만큼에 한 번까지만 확인한다
let last = 0

// 서버의 버전이 이 화면과 다른가 — 견주기만 한다. seen: 이미 그 버전 때문에 새로고침한 적이 있는 버전
export const isStale = (mine, server, seen = '') => !!mine && typeof server === 'string' && !!server && server !== mine && server !== seen

export async function refreshIfStale({ force = false } = {}) {
  if (!BUILD) return false
  const now = Date.now()
  if (!force && now - last < GAP) return false
  last = now
  try {
    const r = await fetch(`/version.json?t=${now}`, { cache: 'no-store' })
    if (!r.ok) return false
    const server = (await r.json())?.build
    if (!isStale(BUILD, server, sessionStorage.getItem(DONE_KEY) || '')) return false
    sessionStorage.setItem(DONE_KEY, server)
    window.location.reload()
    return true
  } catch {
    return false // 못 읽었으면(와이파이·저장소) 그대로 둔다
  }
}

// active인 동안: 지금 한 번, 그리고 화면을 다시 켤 때마다 확인한다
export function useFreshApp(active = true) {
  useEffect(() => {
    if (!active) return undefined
    refreshIfStale()
    const on = () => document.visibilityState === 'visible' && refreshIfStale()
    document.addEventListener('visibilitychange', on)
    return () => document.removeEventListener('visibilitychange', on)
  }, [active])
}
