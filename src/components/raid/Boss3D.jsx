import { useEffect, useRef, useState } from 'react'
import { BossArt, RoomArt } from '../../raid/raidArt.jsx'

// 3D 보스 — 교실 TV와, 화면이 넓은 학생 기기(lite)에서 쓴다. three.js 장면(raid/boss3d.js)은 필요할 때 따로 불러온다.
// 못 쓰는 기기(WebGL 없음·움직임 줄이기·너무 느림)이거나 선생님이 끄면 useBoss3d()가 null — 그때는 미리 뽑아 둔 2D 그림을 보여 준다.
// 3D 모델은 처음 한 번 내려받는다. 와이파이가 느리면 그동안 보스 칸이 비어 보이므로, 모델이 설 때까지 그림을 대신 보여 주고
// 한참(WAIT_MS) 기다려도 못 받으면 이번에는 그림 화면으로 돌아간다(새로고침하면 다시 3D를 해 본다 — 그때는 받아 둔 모델이 있다).
// 던전(배경) 모델도 따로 내려받는다. 서기 전에는 장면의 빈 곳이 비쳐 보이므로, 미리 찍어 둔 던전 그림을 캔버스 뒤에 깔아 둔다 — 보스만 검은 바탕에 서 있지 않게.
const KEY = 'boomarble_raid3d' // 'on'(직접 켬) | 'off'(직접 끔) | 없음(알아서)
const SLOW = 'boomarble_raid3d_slow'
const WAIT_MS = 10000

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
let late = false // 모델을 한참 못 받았다(느린 와이파이) — 이 화면을 닫을 때까지는 그림으로
const subs = new Set()
const tell = () => subs.forEach((fn) => fn())

let liteMode = false // 학생 기기에서 쓰는 중
// 힘이 약해 보이는 기기(메모리 4GB 아래·CPU 4개 아래)는 학생이 직접 켜야만 3D로 그린다
const weak = () => (navigator.deviceMemory || 4) < 4 || (navigator.hardwareConcurrency || 4) < 4

function wanted() {
  const pick = read('localStorage', KEY)
  if (broken || pick === 'off') return false
  if (pick === 'on') return true
  if (late) return false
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
// 보스 모델을 한참 기다려도 못 받았다 — 직접 3D를 켠 기기가 아니면 그림 화면으로 돌아간다(직접 켰으면 그림을 대신 보여 주며 기다린다)
function tooLate() {
  if (late || read('localStorage', KEY) === 'on') return
  late = true
  tell()
}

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
  // 이 보스의 모델이 무대에 섰는가 — 아직이면 그림을 대신 보여 준다
  const [ready, setReady] = useState(() => !!three.hasBoss?.(key))
  const [box, setBox] = useState(0) // 그림 크기를 정하려고 잰 칸의 짧은 변(px)
  useEffect(() => {
    if (!three.hasBoss) return setReady(true)
    const check = () => setReady(three.hasBoss(key))
    check()
    const off = three.onBoss(check)
    const host = hostRef.current
    if (host) setBox(Math.min(host.clientWidth, host.clientHeight))
    const t = setTimeout(() => !three.hasBoss(key) && tooLate(), WAIT_MS)
    return () => {
      off()
      clearTimeout(t)
    }
  }, [three, key])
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
  const gone = state === 'down' || state === 'away'
  return (
    <>
      <div ref={hostRef} className={`pointer-events-none absolute inset-0 overflow-hidden ${intro ? 'rk-scene-full' : 'rk-scene'}`} aria-hidden="true" data-raid3d={scene}>
        {/* 캔버스는 장면(boss3d.js)이 이 칸의 맨 뒤에 붙인다 — 이 그림은 늘 그보다 먼저 있어야(뒤에 깔려야) 하므로 넣었다 뺐다 하지 않고 숨기기만 한다 */}
        <RoomArt shade={false} className={intro ? 'hidden' : ''} />
      </div>
      {!ready && !gone && box > 0 && (
        <div className="pointer-events-none absolute inset-0 z-[1] grid place-items-center" aria-hidden="true" data-testid="raid-3d-wait">
          <div className="raid-boss raid-boss-idle leading-none" style={{ fontSize: Math.round(box * (intro ? 0.5 : 0.62)) }}><BossArt boss={boss} /></div>
        </div>
      )}
    </>
  )
}

function apply(three, { frac, state }) {
  if (state === 'down') return three.shatter()
  if (state === 'away') return three.leave()
  three.setHp(frac)
  three.setRage(state === 'rage' || frac <= 0.3)
  if (state === 'laugh') three.laugh()
}
