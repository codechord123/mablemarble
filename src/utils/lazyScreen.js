// 화면 조각을 필요할 때 불러온다(React.lazy).
// 못 받는 때가 있다 — 새 버전이 올라와 예전 조각이 서버에서 없어졌거나(열어 둔 지 오래된 화면), 와이파이가 잠깐 끊겼을 때.
// 그대로 두면 화면이 하얗게 멈춘다. 한 번 더 받아 보고, 그래도 안 되면 새로고침해서 새 버전을 받는다(1분에 한 번까지만 — 되풀이 방지).
import { lazy } from 'react'

const KEY = 'boomarble_chunk_reload'
const wait = (ms) => new Promise((r) => setTimeout(r, ms))

export function loadScreen(load, { reload = () => window.location.reload(), store = () => window.sessionStorage, now = () => Date.now(), pause = 1200 } = {}) {
  return load()
    .catch(() => wait(pause).then(load))
    .catch((e) => {
      try {
        const s = store()
        if (now() - Number(s.getItem(KEY) || 0) > 60000) {
          s.setItem(KEY, String(now()))
          reload()
          return new Promise(() => {}) // 새로고침될 때까지 '불러오는 중'으로 둔다
        }
      } catch {
        /* 저장소를 못 쓰면 새로고침하지 않는다 */
      }
      throw e
    })
}
export const lazyScreen = (load) => lazy(() => loadScreen(load))
