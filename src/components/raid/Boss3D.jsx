import { useEffect, useRef, useState } from 'react'

// 3D 보스 — 교실 TV와, 화면이 넓은 학생 기기(lite)에서 쓴다. three.js 장면(raid/boss3d.js)은 필요할 때 따로 불러온다.
// 못 쓰는 기기(WebGL 없음·움직임 줄이기·너무 느림)이거나 선생님이 끄면 useBoss3d()가 null — 그때는 미리 뽑아 둔 2D 그림을 보여 준다.
const KEY = 'boomarble_raid3d' // 'on'(직접 켬) | 'off'(직접 끔) | 없음(알아서)
const SLOW = 'boomarble_raid3d_slow'

const read = (store, key) => {
  try {
    return window[store].getItem(key)
  } catch {
    return null
  }
}
const write = (store, key, v) => {
  try {
    if (v == null) window[store].removeItem(key)
    else window[store].setItem(key, v)
  } catch {
    /* 못 남겨도 괜찮다 */
  }
}

let api = null
let loading = null
let broken = false // 이 기기에서는 3D를 만들 수 없다
const subs = new Set()
const tell = () => subs.forEach((fn) => fn())

let liteMode = false // 학생 기기에서 쓰는 중
// 힘이 약해 보이는 기기(메모리 4GB 아래·CPU 4개 아래)는 학생이 직접 켜야만 3D로 그린다
const weak = () => (navigator.deviceMemory || 4) < 4 || (navigator.hardwareConcurrency || 4) < 4

function wanted() {
  const pick = read('localStorage', KEY)
  if (broken || pick === 'off') return false
  if (pick === 'on') return true
  if (liteMode && weak()) return false
  if (read('sessionStorage', SLOW)) return false
  return !window.matchMedia?.('(prefers-reduced-motion: reduce)').matches
}

// 미리 불러 둔다 — 보스전을 여는 화면에 들어왔을 때
// lite: 학생 기기용으로 가볍게
export function preloadBoss3d(lite = liteMode) {
  liteMode = lite
  if (api || loading || !wanted()) return
  loading = import('../../raid/boss3d.js')
    .then((m) => {
      if (!m.init({ lite })) throw new Error('no webgl')
      m.onTrouble((why) => {
        if (why === 'slow') {
          if (read('localStorage', KEY) === 'on') return // 직접 켰으면 느려도 그대로 둔다
          write('sessionStorage', SLOW, '1')
        } else broken = true
        tell()
      })
      api = m
    })
    .catch(() => {
      broken = true
    })
    .finally(() => {
      loading = null
      tell()
    })
}
export function setBoss3dOn(on) {
  write('localStorage', KEY, on ? 'on' : 'off')
  if (on) write('sessionStorage', SLOW, null)
  preloadBoss3d()
  tell()
}
// 지금 쓸 수 있는 3D 장면. 불러오는 중이거나 못 쓰면 null
// on: 이 화면에서 3D를 쓸 자리가 있는지(좁은 화면이면 false — 불러오지도 않는다)
export function useBoss3d({ on = true, lite = false } = {}) {
  const [, bump] = useState(0)
  useEffect(() => {
    const fn = () => bump((n) => n + 1)
    subs.add(fn)
    if (on) preloadBoss3d(lite)
    return () => subs.delete(fn)
  }, [on, lite])
  return on && wanted() ? api : null
}
export const boss3dBroken = () => broken

// 공격이 보스에 닿은 순간 — 3D가 아니면 아무 일도 없다
export const hitBoss3d = (special, color = null) => {
  if (api && wanted()) api.hit(special, color)
}
// 보스의 큰 기술을 못 막았다 — 보스가 내려친다
export const strikeBoss3d = () => {
  if (api && wanted()) api.strike()
}

// 3D 보스 한 칸. 부모는 relative이고 크기가 있어야 한다.
// scene: 'intro'(등장 장면 — 보스가 땅에서 솟아오른다) · 'stage'(전투 칸)
// state: idle · rage · hit · laugh · down(쓰러짐) · away(도망). frac: 남은 체력(0~1)
// mood: 보스의 큰 기술 — 'cast'(준비한다) · 'grog'(막혀서 비틀거린다) · null. moodColor: 기술의 색
export default function Boss3D({ api: three, boss, bossKey, state = 'idle', frac = 1, scene = 'stage', say = '', mood = null, moodColor = null }) {
  const hostRef = useRef(null)
  const intro = scene === 'intro'
  const key = `${bossKey ?? boss.index}:${boss.art}`
  useEffect(() => {
    const host = hostRef.current
    three.attach(host, intro ? { priority: 2, wide: 1.25 } : { priority: 1, wide: 1 })
    return () => three.detach(host)
  }, [three, intro])
  const now = useRef({ frac, state })
  now.current = { frac, state }
  useEffect(() => {
    let alive = true
    Promise.resolve(three.setBoss(key, { boss, enter: intro ? 'rise' : 'pop', frac })).then(() => {
      if (alive) apply(three, now.current)
    })
    return () => {
      alive = false
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [three, key])
  useEffect(() => {
    if (!intro) apply(three, { frac, state })
  }, [three, frac, state, intro])
  useEffect(() => {
    if (say && !intro && !mood && state !== 'down' && state !== 'away') three.roar()
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [say])
  const calm = intro || state === 'down' || state === 'away'
  useEffect(() => {
    three.setMood(calm ? null : mood, moodColor)
  }, [three, mood, moodColor, calm, key])
  useEffect(() => () => three.setMood(null), [three])
  return <div ref={hostRef} className={`pointer-events-none absolute inset-0 overflow-hidden ${intro ? 'rk-scene-full' : 'rk-scene'}`} aria-hidden="true" data-raid3d={scene} />
}

function apply(three, { frac, state }) {
  if (state === 'down') return three.shatter()
  if (state === 'away') return three.leave()
  three.setHp(frac)
  three.setRage(state === 'rage' || frac <= 0.3)
  if (state === 'laugh') three.laugh()
}
