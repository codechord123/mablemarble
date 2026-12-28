import { describe, it, expect, vi } from 'vitest'
import { isStale } from '../src/utils/appVersion.js'
import { loadScreen } from '../src/utils/lazyScreen.js'

describe('새 버전 확인', () => {
  it('서버의 버전이 다를 때만 새로고침한다 — 같은 버전 때문에 두 번은 하지 않는다', () => {
    expect(isStale('100', '200')).toBe(true)
    expect(isStale('100', '100')).toBe(false)
    expect(isStale('100', '200', '200')).toBe(false) // 이미 그 버전 때문에 새로고침했다
    expect(isStale('', '200')).toBe(false) // 개발 서버
    expect(isStale('100', undefined)).toBe(false) // 버전 표를 못 읽었다
    expect(isStale('100', '')).toBe(false)
  })
})

describe('화면 조각 불러오기', () => {
  const mem = () => {
    const m = new Map()
    return { getItem: (k) => m.get(k) ?? null, setItem: (k, v) => m.set(k, v) }
  }
  it('한 번 못 받아도 다시 받는다', async () => {
    const load = vi.fn().mockRejectedValueOnce(new Error('net')).mockResolvedValue({ default: 'screen' })
    const reload = vi.fn()
    await expect(loadScreen(load, { reload, store: mem, pause: 1 })).resolves.toEqual({ default: 'screen' })
    expect(load).toHaveBeenCalledTimes(2)
    expect(reload).not.toHaveBeenCalled()
  })
  it('끝내 못 받으면 새로고침한다 — 1분 안에 또 실패하면 되풀이하지 않고 알린다', async () => {
    const load = vi.fn().mockRejectedValue(new Error('gone'))
    const reload = vi.fn()
    const s = mem()
    let t = 1_000_000
    const opts = { reload, store: () => s, now: () => t, pause: 1 }
    const first = loadScreen(load, opts)
    await new Promise((r) => setTimeout(r, 20))
    expect(reload).toHaveBeenCalledTimes(1)
    let settled = false
    first.then(() => (settled = true), () => (settled = true))
    await new Promise((r) => setTimeout(r, 5))
    expect(settled).toBe(false) // 새로고침을 기다리는 중
    t += 5000
    await expect(loadScreen(load, opts)).rejects.toThrow('gone')
    expect(reload).toHaveBeenCalledTimes(1)
    t += 120000
    loadScreen(load, opts)
    await new Promise((r) => setTimeout(r, 20))
    expect(reload).toHaveBeenCalledTimes(2)
  })
})
