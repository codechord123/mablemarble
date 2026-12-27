// 보스전 소리 — 전투 음악과 효과음.
// 음악·효과음은 Juhani Junkala의 CC0 공개 자료(src/assets/raid/CREDITS.md)를 쓴다.
// · 효과음은 누구 기기에서나, 음악은 진행 화면(TV)에서만 튼다 — 25대가 저마다 음악을 틀면 교실이 시끄럽다.
// · 소리 버튼(음악/효과음)의 켜고 끔을 그대로 따른다.
// · 파일을 아직 못 받았으면 조용히 넘어간다(게임은 소리 없이도 그대로 진행된다).
import { getAudioContext, isMuted, isHushed, setHushed, onUserGesture, resumeAudio } from '../utils/sounds.js'
import { isMusicOff, onMusicChange } from '../utils/bgm.js'

const SFX_URLS = import.meta.glob('../assets/raid/sfx/*.mp3', { eager: true, query: '?url', import: 'default' })
const MUSIC_URLS = import.meta.glob('../assets/raid/music/*.mp3', { eager: true, query: '?url', import: 'default' })
const urlOf = (map, name) => {
  const hit = Object.keys(map).find((p) => p.endsWith(`/${name}.mp3`))
  return hit ? map[hit] : null
}

// 곡의 원래 길이(초) — mp3로 바꾸면 앞뒤에 빈 구간이 붙는다. 이 길이만큼만 돌려야 이음매가 안 들린다.
const MUSIC_LEN = { lobby: 21.333356, fight1: 41.14288, fight2: 56.1039, boss: 71.72415, ending: 44.651179 }
const MUSIC_VOL = { lobby: 0.5, fight1: 0.34, fight2: 0.34, boss: 0.36, ending: 0.32 }
const SFX_GAIN = 0.9

const ready = new Map() // 이름 → AudioBuffer (받아서 풀어 둔 것)
const loading = new Map() // 이름 → Promise
let out = null // { sfx, music } 출력 단

function nodes() {
  const c = getAudioContext()
  if (!c) return null
  if (!out || out.ctx !== c) {
    const sfx = c.createGain()
    sfx.gain.value = SFX_GAIN
    // 공격이 한꺼번에 몰려도 소리가 찢어지지 않게 눌러 준다
    const comp = c.createDynamicsCompressor()
    comp.threshold.value = -14
    comp.ratio.value = 6
    sfx.connect(comp).connect(c.destination)
    const music = c.createGain()
    music.gain.value = 0
    music.connect(c.destination)
    out = { ctx: c, sfx, music }
  }
  return out
}

function load(kind, name) {
  const key = `${kind}:${name}`
  if (ready.has(key)) return Promise.resolve(ready.get(key))
  if (loading.has(key)) return loading.get(key)
  const c = getAudioContext()
  const url = urlOf(kind === 'music' ? MUSIC_URLS : SFX_URLS, name)
  if (!c || !url || typeof fetch !== 'function') return Promise.resolve(null)
  const p = fetch(url)
    .then((r) => r.arrayBuffer())
    .then((data) => new Promise((ok, no) => c.decodeAudioData(data, ok, no)))
    .then((buf) => {
      ready.set(key, buf)
      return buf
    })
    .catch(() => null)
    .finally(() => loading.delete(key))
  loading.set(key, p)
  return p
}

const SFX_NAMES = ['slash1', 'slash2', 'slash3', 'zap1', 'zap2', 'zap3', 'hit1', 'hit2', 'hit3', 'boom', 'crit', 'down', 'roar', 'alarm', 'portal', 'powerup', 'correct', 'wrong', 'escape', 'fanfare', 'tick', 'join']
// 화면에 들어올 때 미리 받아 둔다. music: 진행 화면에서 쓸 곡 이름들
export function preloadRaidAudio(music = []) {
  SFX_NAMES.forEach((n) => load('sfx', n))
  music.forEach((n) => load('music', n))
}

// ─── 효과음 ───
// 선생님이 TV에서 '학생 기기 소리'를 껐다 — 25대가 한꺼번에 울리면 교실이 시끄러울 때. 학생 기기에서만 켠다.
export function setRaidQuiet(on) {
  setHushed(on) // 키 누르는 소리 같은 다른 효과음도 함께 멈춘다
}
const lastAt = new Map()
let voices = 0
const MAX_VOICES = 14
// name: 파일 이름. gap(ms) 안에 같은 종류(group)가 또 울리면 건너뛴다 — 25명이 동시에 맞혀도 소리가 뭉개지지 않게.
function play(name, { volume = 1, rate = 1, delay = 0, gap = 0, group = name } = {}) {
  if (isMuted() || isHushed()) return false
  const o = nodes()
  const buf = ready.get(`sfx:${name}`)
  if (!o || !buf) {
    if (o) load('sfx', name)
    return false
  }
  // 소리가 아직 막혀 있다 — 풀어 보고 이번 소리는 건너뛴다(쌓아 두면 나중에 한꺼번에 터진다)
  if (o.ctx.state !== 'running') {
    resumeAudio()
    return false
  }
  const now = performance.now() + delay
  if (gap && now - (lastAt.get(group) || -1e9) < gap) return false
  if (voices >= MAX_VOICES) return false
  lastAt.set(group, now)
  const src = o.ctx.createBufferSource()
  src.buffer = buf
  src.playbackRate.value = rate
  const g = o.ctx.createGain()
  g.gain.value = volume
  src.connect(g).connect(o.sfx)
  voices += 1
  src.onended = () => {
    voices = Math.max(0, voices - 1)
    src.disconnect()
    g.disconnect()
  }
  src.start(o.ctx.currentTime + delay / 1000)
  return true
}
const vary = (base = 1, spread = 0.08) => base + (Math.random() * 2 - 1) * spread
const oneOf = (prefix, n) => `${prefix}${1 + Math.floor(Math.random() * n)}`

export const raidSfx = {
  // 공격이 날아간다 — kind: 'slash'(칼·도끼) | 'zap'(마법·화살)
  shot(kind = 'slash', big = false) {
    return play(oneOf(kind === 'zap' ? 'zap' : 'slash', 3), { volume: big ? 0.55 : 0.32, rate: vary(big ? 0.85 : 1, 0.1), gap: 55, group: 'shot' })
  },
  // 보스가 맞았다
  hit(big = false) {
    if (big) return play('boom', { volume: 0.75, rate: vary(1, 0.06), gap: 220, group: 'boom' })
    return play(oneOf('hit', 3), { volume: 0.5, rate: vary(1, 0.12), gap: 70, group: 'hit' })
  },
  // 치명타 — 반이 한꺼번에 맞혔다
  crit() {
    return play('crit', { volume: 0.9 }) | play('powerup', { volume: 0.5, delay: 120 })
  },
  // 에너지가 다 찼다(학생 기기) — 짧고 높게
  ready() {
    return play('powerup', { volume: 0.35, rate: 1.5 })
  },
  // 스킬을 쓴다
  special() {
    return play('powerup', { volume: 0.8 })
  },
  correct() {
    return play('correct', { volume: 0.7 })
  },
  wrong() {
    return play('wrong', { volume: 0.7 })
  },
  // 보스 등장 — 경보 뒤에 으르렁. quiet: 학생 기기에서는 짧고 작게
  bossAppear(quiet = false) {
    if (quiet) return play('alarm', { volume: 0.35 }) | play('roar', { volume: 0.4, delay: 520 })
    const a = play('alarm', { volume: 0.6 })
    play('alarm', { volume: 0.6, delay: 510 })
    play('alarm', { volume: 0.6, delay: 1020 })
    play('portal', { volume: 0.5, delay: 300 })
    play('roar', { volume: 0.95, rate: 0.9, delay: 1500 })
    return a
  },
  // 보스가 화났다(체력 30% 아래)
  rage() {
    return play('roar', { volume: 0.9, rate: 1.12, gap: 4000 })
  },
  // 보스가 큰 기술을 준비한다 — 경보 두 번
  warn(quiet = false) {
    const a = play('alarm', { volume: quiet ? 0.3 : 0.55, rate: 1.25 })
    play('alarm', { volume: quiet ? 0.3 : 0.55, rate: 1.25, delay: 380 })
    return a
  },
  // 기술을 막았다 — 보스가 비틀거린다
  block(quiet = false) {
    return play('crit', { volume: quiet ? 0.5 : 0.9 }) | play('powerup', { volume: quiet ? 0.35 : 0.6, rate: 1.2, delay: 140 })
  },
  // 못 막았다 — 보스가 내려친다. wipe: 공격대 생명이 0이 되었다
  strike(quiet = false, wipe = false) {
    const a = play('boom', { volume: quiet ? 0.5 : 0.95, rate: 0.8 })
    play('roar', { volume: quiet ? 0.3 : 0.7, rate: wipe ? 0.75 : 1.05, delay: 120 })
    if (wipe) play('down', { volume: quiet ? 0.4 : 0.8, delay: 500 })
    return a
  },
  // 치유 — 공격대 생명이 찼다
  heal() {
    return play('powerup', { volume: 0.45, rate: 1.8 })
  },
  // 하나도 안 맞았을 때 — 보스가 비웃는다
  laugh() {
    return play('roar', { volume: 0.6, rate: 1.5, gap: 1500 })
  },
  // 보스가 쓰러졌다 — 무너지는 소리, 비명, 팡파르
  bossDown(quiet = false) {
    if (quiet) return play('fanfare', { volume: 0.7 })
    const a = play('down', { volume: 1 })
    play('roar', { volume: 0.8, rate: 0.7, delay: 150 })
    play('fanfare', { volume: 0.9, delay: 1500 })
    play('fanfare', { volume: 0.9, rate: 1.26, delay: 1850 })
    return a
  },
  // 보스가 도망갔다 · 시간이 다 됐다
  escape() {
    return play('escape', { volume: 0.8 })
  },
  // 끝나기 직전 초읽기
  tick(urgent = false) {
    return play('tick', { volume: urgent ? 0.7 : 0.45, rate: urgent ? 1.25 : 1, gap: 300 })
  },
  // 소리 시험(대기실) — 소리가 났으면 true. 아직 파일을 받는 중이거나 소리가 막혀 있으면 false
  test() {
    return !!(play('correct', { volume: 0.8 }) | play('powerup', { volume: 0.6, delay: 260 }))
  },
  // 친구가 들어왔다 · 답을 냈다
  join(i = 0) {
    return play('join', { volume: 0.4, rate: 0.9 + (i % 8) * 0.045, gap: 60 })
  },
}

// ─── 음악 (진행 화면) ───
let wanted = null // { name, rate } — 지금 나와야 하는 곡
let current = null // { name, src, gain }
let hiddenHooked = false

function stopCurrent(fade = 0.5) {
  const o = out
  const cur = current
  current = null
  if (!o || !cur) return
  const t = o.ctx.currentTime
  try {
    cur.gain.gain.cancelScheduledValues(t)
    cur.gain.gain.setValueAtTime(cur.gain.gain.value, t)
    cur.gain.gain.linearRampToValueAtTime(0, t + fade)
    cur.src.stop(t + fade + 0.05)
  } catch {
    /* 이미 멈춘 곡 */
  }
}

// 곡 맨 앞의 빈 구간(mp3로 바꾸며 붙은 것)을 건너뛰고, 원래 길이만큼만 돌린다
function loopPoints(buf, name) {
  const data = buf.getChannelData(0)
  let i = 0
  const max = Math.min(data.length, buf.sampleRate / 4)
  while (i < max && Math.abs(data[i]) < 0.004) i++
  const start = i >= max ? 0 : i / buf.sampleRate
  const len = MUSIC_LEN[name]
  const end = len && start + len <= buf.duration + 0.02 ? Math.min(buf.duration, start + len) : buf.duration
  return { start, end }
}

function startWanted() {
  const o = nodes()
  const w = wanted
  if (!o || !w || isMusicOff() || (typeof document !== 'undefined' && document.hidden)) return stopCurrent()
  if (o.ctx.state !== 'running') resumeAudio() // 막혀 있으면 풀어 본다 — 풀리는 순간부터 곡이 들린다
  if (current?.name === w.name) {
    current.src.playbackRate.setTargetAtTime(w.rate, o.ctx.currentTime, 0.4)
    return
  }
  const buf = ready.get(`music:${w.name}`)
  if (!buf) {
    load('music', w.name).then((b) => b && wanted?.name === w.name && startWanted())
    return
  }
  stopCurrent(0.4)
  const src = o.ctx.createBufferSource()
  src.buffer = buf
  src.loop = true
  const { start, end } = loopPoints(buf, w.name)
  src.loopStart = start
  src.loopEnd = end
  src.playbackRate.value = w.rate
  const gain = o.ctx.createGain()
  const t = o.ctx.currentTime
  gain.gain.setValueAtTime(0, t)
  gain.gain.linearRampToValueAtTime(MUSIC_VOL[w.name] ?? 0.35, t + 0.6)
  src.connect(gain).connect(o.music)
  o.music.gain.value = 1
  src.start(t + 0.05, start)
  current = { name: w.name, src, gain }
}

function hook() {
  if (hiddenHooked || typeof document === 'undefined') return
  hiddenHooked = true
  document.addEventListener('visibilitychange', startWanted) // 다른 탭으로 가면 멈추고, 돌아오면 다시
  onMusicChange(startWanted) // 음악 버튼
  // 아직 소리가 막혀 있을 때 고른 곡은, 화면을 누른 뒤에 나온다(터치는 손가락을 뗄 때 풀린다)
  onUserGesture(() => {
    if (wanted && !current) setTimeout(startWanted, 50)
  })
}

// name: lobby | fight1 | fight2 | boss | ending. rate: 빠르기(막바지에는 1.1쯤으로 몰아친다)
export function playRaidMusic(name, rate = 1) {
  hook()
  wanted = { name, rate }
  startWanted()
}
export function stopRaidMusic() {
  wanted = null
  stopCurrent(0.5)
}
// 보스 차례에 맞는 전투 곡 — 마지막 보스는 보스 곡, 그 앞은 두 곡을 번갈아
export const fightTrack = (index, count) => (index >= count - 1 ? 'boss' : index % 2 === 0 ? 'fight1' : 'fight2')
export const RAID_TRACKS = ['lobby', 'fight1', 'fight2', 'boss', 'ending']
