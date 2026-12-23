// 블록 3D 보스 — three.js 장면. Boss3D.jsx가 필요할 때만 불러온다.
// 교실 TV에서는 그림자까지, 학생 기기(lite)에서는 가볍게(그림자 없이, 1초에 30번까지) 그린다.
// 픽셀 그림의 점마다 정육면체를 세워 보스를 만들고(voxel.js), 돌 무대·조명·불꽃을 더한다.
// · 등장: 흩어진 블록이 소용돌이치며 모여 보스가 된다   · 맞으면: 하얗게 번쩍이고 뒤로 밀리며 파편이 튄다
// · 체력이 줄면: 바깥쪽 블록부터 떨어져 나간다          · 쓰러지면: 산산조각 난다
// WebGL 캔버스는 하나만 만들어 두고, 화면에 보이는 칸으로 옮겨 붙인다(등장 장면 → 전투 칸).
import {
  ACESFilmicToneMapping,
  AdditiveBlending,
  BoxGeometry,
  BufferAttribute,
  BufferGeometry,
  CanvasTexture,
  Color,
  DirectionalLight,
  DynamicDrawUsage,
  Group,
  HemisphereLight,
  InstancedMesh,
  Mesh,
  MeshBasicMaterial,
  MeshStandardMaterial,
  Object3D,
  PCFSoftShadowMap,
  PerspectiveCamera,
  PointLight,
  Points,
  PointsMaterial,
  RingGeometry,
  Scene,
  SRGBColorSpace,
  Vector3,
  WebGLRenderer,
} from 'three'
import { buildVoxels } from './voxel.js'

const U = 0.1 // 블록 한 칸의 크기
const FOV = 30
const DEBRIS = 360
const EMBERS = 70
const ARENA_R = 3
const GRAVITY = -9.5
const WINGED = /dragon|gargoyle|fiend|hydra/
const clamp = (v, a, b) => Math.min(b, Math.max(a, v))
const smooth = (a, b, v) => {
  const t = clamp((v - a) / (b - a), 0, 1)
  return t * t * (3 - 2 * t)
}
const rand = (a, b) => a + Math.random() * (b - a)

let ctx = null
let failed = false
const listeners = new Set()
// 3D를 더 못 쓰게 됐을 때 알려 준다 — why: 'lost'(WebGL이 끊김) · 'slow'(이 기기에서 너무 느림)
export function onTrouble(fn) {
  listeners.add(fn)
  return () => listeners.delete(fn)
}
const trouble = (why) => listeners.forEach((fn) => fn(why))

// 블록 한 면의 무늬 — 가장자리를 조금 어둡게 해서 블록이 하나하나 보이게
function blockTexture() {
  const S = 32
  const c = document.createElement('canvas')
  c.width = S
  c.height = S
  const g = c.getContext('2d')
  g.fillStyle = '#8f8f97'
  g.fillRect(0, 0, S, S)
  g.fillStyle = '#ffffff'
  g.fillRect(2, 2, S - 4, S - 4)
  g.fillStyle = '#e3e3e8'
  g.fillRect(4, 4, S - 6, S - 6)
  g.fillStyle = '#f4f4f7'
  g.fillRect(4, 4, S - 8, S - 8)
  const t = new CanvasTexture(c)
  t.colorSpace = SRGBColorSpace
  t.anisotropy = 4
  return t
}
function dotTexture() {
  const c = document.createElement('canvas')
  c.width = c.height = 32
  const g = c.getContext('2d')
  const r = g.createRadialGradient(16, 16, 0, 16, 16, 16)
  r.addColorStop(0, 'rgba(255,255,255,1)')
  r.addColorStop(0.35, 'rgba(255,255,255,0.75)')
  r.addColorStop(1, 'rgba(255,255,255,0)')
  g.fillStyle = r
  g.fillRect(0, 0, 32, 32)
  return new CanvasTexture(c)
}

const tmp = new Object3D()
const HIDE = new Object3D()
HIDE.scale.setScalar(0)
HIDE.updateMatrix()
const v3 = new Vector3()
const col = new Color()

function build(lite) {
  const renderer = new WebGLRenderer({ antialias: !lite, alpha: true, powerPreference: 'high-performance' })
  renderer.setClearColor(0x000000, 0)
  renderer.toneMapping = ACESFilmicToneMapping
  renderer.toneMappingExposure = 1.25
  renderer.shadowMap.enabled = !lite
  renderer.shadowMap.type = PCFSoftShadowMap
  const canvas = renderer.domElement
  canvas.style.cssText = 'position:absolute;inset:0;width:100%;height:100%;display:block;pointer-events:none'
  canvas.setAttribute('aria-hidden', 'true')
  canvas.dataset.testid = 'raid-3d'

  const scene = new Scene()
  const camera = new PerspectiveCamera(FOV, 1.4, 0.1, 60)

  scene.add(new HemisphereLight(0xf1edff, 0x4a3a78, 2))
  const sun = new DirectionalLight(0xfff1dc, 3)
  sun.position.set(-3, 6.5, 5.5)
  sun.castShadow = !lite
  sun.shadow.mapSize.set(1024, 1024)
  Object.assign(sun.shadow.camera, { left: -3.6, right: 3.6, top: 4.4, bottom: -2.4, near: 1, far: 18 })
  sun.shadow.bias = -0.0006
  sun.shadow.normalBias = 0.03
  scene.add(sun)
  // 뒤에서 비추는 두 빛 — 보스 윤곽이 배경에서 떠오르게
  const rimL = new PointLight(0xa882ff, 40, 14, 2)
  rimL.position.set(-3.2, 2.8, -2.6)
  const rimR = new PointLight(0x5aa9ff, 30, 14, 2)
  rimR.position.set(3.4, 2.2, -2.4)
  scene.add(rimL, rimR)

  const tex = blockTexture()
  const box = new BoxGeometry(U, U, U)
  const arena = buildArena(tex)
  scene.add(arena.group)

  // 튀는 파편
  const debrisMesh = new InstancedMesh(box, new MeshStandardMaterial({ map: tex, roughness: 0.7 }), DEBRIS)
  debrisMesh.instanceMatrix.setUsage(DynamicDrawUsage)
  debrisMesh.frustumCulled = false
  const debris = Array.from({ length: DEBRIS }, () => ({ life: 0 }))
  for (let i = 0; i < DEBRIS; i++) {
    debrisMesh.setMatrixAt(i, HIDE.matrix)
    debrisMesh.setColorAt(i, col.set(0xffffff))
  }
  scene.add(debrisMesh)

  // 피어오르는 불티
  const emberGeo = new BufferGeometry()
  const emberPos = new Float32Array(EMBERS * 3)
  const embers = Array.from({ length: EMBERS }, (_, i) => {
    const e = { x: rand(-3.4, 3.4), y: rand(0, 4.4), z: rand(-2.6, 1.6), s: rand(0.18, 0.6), w: rand(0, 6.28) }
    emberPos.set([e.x, e.y, e.z], i * 3)
    return e
  })
  emberGeo.setAttribute('position', new BufferAttribute(emberPos, 3).setUsage(DynamicDrawUsage))
  const emberMesh = new Points(emberGeo, new PointsMaterial({ map: dotTexture(), size: 0.1, transparent: true, depthWrite: false, blending: AdditiveBlending, color: 0xa882ff }))
  emberMesh.frustumCulled = false
  scene.add(emberMesh)

  // 바닥에 퍼지는 충격파
  const wave = new Mesh(new RingGeometry(0.86, 1, 56), new MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0, depthWrite: false, blending: AdditiveBlending }))
  wave.rotation.x = -Math.PI / 2
  wave.position.y = 0.05
  wave.visible = false
  scene.add(wave)

  const bossGroup = new Group()
  scene.add(bossGroup)

  canvas.addEventListener('webglcontextlost', (e) => {
    e.preventDefault()
    failed = true
    trouble('lost')
  })

  return {
    renderer, canvas, scene, camera, sun, rimL, rimR, tex, box, arena, debrisMesh, debris, nextDebris: 0,
    emberMesh, embers, wave, waveT: 9, bossGroup, boss: null, wantKey: '',
    hosts: [], host: null, ro: null, raf: 0, last: 0, t: 0, shake: 0, camDist: 9,
    accent: new Color(0xa882ff), rage: false, rageMix: 0,
    lite, quality: lite ? 1 : 0, slowN: 0, warm: 0, frames: 0, ms: 16, waveCol: null,
  }
}

// 돌 무대 — 가장자리가 부서진 둥근 섬. 바닥에 빛나는 문양이 한 바퀴 돈다.
function buildArena(tex) {
  const group = new Group()
  const S = 0.25
  const cells = []
  const glow = []
  const n = Math.ceil(ARENA_R / S)
  for (let i = -n; i <= n; i++) {
    for (let j = -n; j <= n; j++) {
      const x = i * S
      const z = j * S
      const r = Math.hypot(x, z)
      if (r > ARENA_R - Math.random() * 0.42) continue
      const deep = 0.2 + (1 - r / ARENA_R) * 1.1 + Math.random() * 0.35
      const top = r > 2.55 ? -Math.random() * 0.1 : -Math.random() * 0.035
      const rune = Math.abs(r - 2.1) < 0.13 && (Math.round((Math.atan2(z, x) / Math.PI) * 18) % 3 !== 0)
      ;(rune ? glow : cells).push({ x, z, top, deep })
    }
  }
  const geo = new BoxGeometry(S, 1, S)
  const stone = new InstancedMesh(geo, new MeshStandardMaterial({ map: tex, roughness: 0.95 }), cells.length)
  const rune = new InstancedMesh(geo, new MeshBasicMaterial({ color: 0xa882ff }), glow.length)
  const put = (mesh, list, tint) =>
    list.forEach((c, i) => {
      tmp.position.set(c.x, c.top - c.deep / 2, c.z)
      tmp.rotation.set(0, 0, 0)
      tmp.scale.set(1, c.deep, 1)
      tmp.updateMatrix()
      mesh.setMatrixAt(i, tmp.matrix)
      if (tint) mesh.setColorAt(i, col.setHSL(0.71 + rand(-0.02, 0.02), rand(0.2, 0.32), rand(0.085, 0.15)))
    })
  put(stone, cells, true)
  put(rune, glow, false)
  stone.receiveShadow = true
  group.add(stone, rune)

  // 떠다니는 돌덩이와 뒤쪽 기둥 불빛
  const rocks = []
  const rockGeo = new BoxGeometry(1, 1, 1)
  const rockMat = new MeshStandardMaterial({ map: tex, color: 0x3d3360, roughness: 0.95 })
  for (let i = 0; i < 9; i++) {
    const m = new Mesh(rockGeo, rockMat)
    const side = i % 2 ? 1 : -1
    m.position.set(side * rand(2.5, 4), rand(0.4, 3.7), rand(-3.2, -1))
    m.scale.setScalar(rand(0.1, 0.32))
    m.rotation.set(rand(0, 3), rand(0, 3), rand(0, 3))
    m.userData = { y: m.position.y, w: rand(0, 6), s: rand(0.1, 0.4) }
    rocks.push(m)
    group.add(m)
  }
  const lampMat = new MeshBasicMaterial({ color: 0xa882ff })
  for (const [x, z, h] of [[-2.35, -1.35, 5], [2.35, -1.35, 5], [-1.6, -2.15, 7], [1.6, -2.15, 7]]) {
    const post = new Mesh(new BoxGeometry(0.24, h * 0.16, 0.24), rockMat)
    post.position.set(x, h * 0.08, z)
    post.castShadow = true
    const lamp = new Mesh(new BoxGeometry(0.2, 0.2, 0.2), lampMat)
    lamp.position.set(x, h * 0.16 + 0.14, z)
    lamp.userData = { y: lamp.position.y, w: x * 3, s: 0.4, lamp: true }
    rocks.push(lamp)
    group.add(post, lamp)
  }
  return { group, stone, rune, rocks, lampMat }
}

// 이 기기에서 3D를 쓸 수 있는지 — 처음 부를 때 캔버스를 만든다
export function init({ lite = false } = {}) {
  if (failed) return false
  if (ctx) return true
  try {
    ctx = build(lite)
    if (import.meta.env?.DEV) window.__boss3d = Object.assign(ctx, { step: (dt) => ((ctx.t += dt), step(dt)) }) // 시험할 때 들여다보고, 시간을 손으로 흘려 보낸다
    return true
  } catch {
    failed = true
    return false
  }
}

// ─── 화면에 붙이기 ───
// 등장 장면(위를 덮는 화면)과 전투 칸이 함께 있을 수 있다 — priority가 높은 칸에 캔버스를 둔다
export function attach(host, { priority = 1, span = 4.1 } = {}) {
  if (!init() || !host) return false
  ctx.hosts = [...ctx.hosts.filter((h) => h.el !== host), { el: host, priority, span }].sort((a, b) => b.priority - a.priority)
  settle()
  return true
}
export function detach(host) {
  if (!ctx) return
  ctx.hosts = ctx.hosts.filter((h) => h.el !== host)
  settle()
}
function settle() {
  const top = ctx.hosts[0] || null
  if (top?.el !== ctx.host?.el) {
    ctx.ro?.disconnect()
    ctx.ro = null
    ctx.host = top
    if (top) {
      top.el.appendChild(ctx.canvas)
      ctx.ro = new ResizeObserver(fit)
      ctx.ro.observe(top.el)
    } else ctx.canvas.remove()
  } else ctx.host = top
  fit()
  if (top && !ctx.raf) {
    ctx.last = 0
    ctx.warm = 0
    ctx.raf = requestAnimationFrame(loop)
  }
}
function fit() {
  const host = ctx?.host
  if (!host) return
  const w = host.el.clientWidth
  const h = host.el.clientHeight
  if (!w || !h) return
  ctx.renderer.setPixelRatio([Math.min(window.devicePixelRatio || 1, 1.5), 1, 0.7][ctx.quality] || 1)
  ctx.renderer.setSize(w, h, false)
  const cam = ctx.camera
  cam.aspect = w / h
  cam.updateProjectionMatrix()
  const tan = Math.tan((FOV * Math.PI) / 360)
  // 위아래로 span, 양옆으로 4.6이 들어오게
  ctx.camDist = Math.max(host.span / 2 / tan, 4.6 / 2 / (tan * cam.aspect))
}

// ─── 보스 올리기 ───
const models = new Map()
async function loadModel(art, url) {
  if (models.has(art)) return models.get(art)
  const img = new Image()
  img.decoding = 'async'
  img.src = url
  await img.decode()
  const c = document.createElement('canvas')
  c.width = img.naturalWidth
  c.height = img.naturalHeight
  const g = c.getContext('2d', { willReadFrequently: true })
  g.drawImage(img, 0, 0)
  const { data } = g.getImageData(0, 0, c.width, c.height)
  const model = buildVoxels(data, c.width, c.height, art)
  models.set(art, model)
  return model
}
export const preload = (art, url) => (art && url ? loadModel(art, url).catch(() => null) : null)

// 아주 어두운 점은 조금 밝힌다 — 어두운 무대에서 보스가 배경에 묻히지 않게
function lift([r, g, b]) {
  const top = Math.max(r, g, b) / 255
  const add = Math.max(0, 0.34 - top) * 0.62
  return [r / 255 + add * 0.86, g / 255 + add * 0.8, b / 255 + add]
}

// key가 같으면 그대로 둔다. enter: 'assemble'(블록이 모이는 등장) · 'pop'(바로 나타남 — 새로고침했을 때)
export async function setBoss(key, { art, url, enter = 'pop', frac = 1 }) {
  if (!init()) return
  if (ctx.wantKey === key) return
  ctx.wantKey = key
  let model
  try {
    model = await loadModel(art, url)
  } catch {
    if (ctx.wantKey === key) ctx.wantKey = ''
    return trouble('lost')
  }
  if (ctx.wantKey !== key) return // 그 사이에 다른 보스로 넘어갔다
  dropBoss()
  const n = model.blocks.length
  const mat = new MeshStandardMaterial({ map: ctx.tex, roughness: 0.62, emissive: 0xffffff, emissiveIntensity: 0 })
  const mesh = new InstancedMesh(ctx.box, mat, n)
  mesh.instanceMatrix.setUsage(DynamicDrawUsage)
  mesh.castShadow = true
  mesh.receiveShadow = true
  mesh.frustumCulled = false
  const base = new Float32Array(n * 3)
  const byPixel = new Map()
  model.blocks.forEach((b, i) => {
    base.set([b.x * U, (b.y + 0.5) * U, b.z * U], i * 3)
    const k = rand(0.94, 1.05)
    const [cr, cg, cb] = lift(b.c)
    mesh.setColorAt(i, col.setRGB(cr * k, cg * k, cb * k, SRGBColorSpace))
    if (!byPixel.has(b.p)) byPixel.set(b.p, [])
    byPixel.get(b.p).push(i)
  })
  ctx.bossGroup.add(mesh)
  const front = model.blocks.map((b, i) => ({ b, i })).filter(({ b }) => b.z >= 2).map(({ i }) => i)
  ctx.boss = {
    key, art, model, mesh, mat, base, byPixel, n,
    front: front.length ? front : model.blocks.map((_, i) => i),
    hidden: new Uint8Array(n), chipped: 0, H: model.height * U, W: model.width * U,
    fit: clamp(3.15 / Math.max(model.height * U, model.width * U), 1, 1.35), // 작은 보스는 키운다
    wing: WINGED.test(art) ? 1 : 0.3, mode: enter === 'assemble' ? 'assemble' : 'live', t: 0,
    parts: null, flash: 0, push: 0, pushV: 0, tilt: 0, tiltV: 0, flashAt: -9, laugh: 9, roar: 9, landed: enter !== 'assemble', pop: enter === 'assemble' ? 1 : 0,
  }
  ctx.accent.setRGB(...model.accent.map((v) => v / 255), SRGBColorSpace)
  if (enter === 'assemble') scatter(ctx.boss)
  setHp(frac, true)
}
function dropBoss() {
  const b = ctx.boss
  if (!b) return
  ctx.bossGroup.remove(b.mesh)
  b.mesh.dispose()
  b.mat.dispose()
  ctx.boss = null
}
export function clearBoss() {
  if (!ctx) return
  ctx.wantKey = ''
  dropBoss()
}

// 등장: 블록마다 흩어진 자리와 출발 시각을 정한다 — 발끝부터 머리까지 차례로 쌓인다
function scatter(b) {
  b.parts = Array.from({ length: b.n }, (_, i) => {
    const h = b.base[i * 3 + 1] / b.H
    return { a: rand(0, Math.PI * 2), r: rand(2.2, 4.2), y: rand(-0.4, 3.6), delay: h * 0.75 + rand(0, 0.3), rx: rand(-4, 4), ry: rand(-4, 4) }
  })
}

// 남은 체력(0~1) — 줄어든 만큼 바깥쪽 블록이 떨어져 나간다. quiet: 파편 없이(새로고침했을 때)
export function setHp(frac, quiet = false) {
  const b = ctx?.boss
  if (!b || b.mode === 'shatter' || b.mode === 'away') return
  const want = Math.floor((1 - clamp(frac, 0, 1)) * b.model.order.length)
  while (b.chipped < want) {
    const p = b.model.order[b.chipped++]
    for (const i of b.byPixel.get(p) || []) {
      b.hidden[i] = 1
      if (!quiet) spawnFrom(b, i, 1.6)
    }
  }
}
export function setRage(on) {
  if (ctx) ctx.rage = !!on
}

// 공격이 닿았다 — 번쩍이고 밀리고 파편이 튄다. color: 스킬이면 그 직업의 색으로 바닥에 충격파가 퍼진다
export function hit(special = false, color = null) {
  const b = ctx?.boss
  if (!b || b.mode !== 'live') return
  // 25명이 한꺼번에 맞혀도 화면이 번쩍거리지 않게 — 보통 공격은 살짝 밝아지기만 하고, 필살기 번쩍임은 0.7초에 한 번까지
  const big = special && ctx.t - b.flashAt > 0.7
  if (big) b.flashAt = ctx.t
  b.flash = big ? Math.max(b.flash, 0.6) : Math.min(Math.max(b.flash, 0.2), b.flash + 0.12)
  b.pushV -= special ? 2.6 : 0.9
  b.tiltV += rand(-1, 1) * (special ? 2.4 : 1)
  if (special) ctx.shake = Math.max(ctx.shake, 0.5)
  if (big && color) startWave(color)
  for (let k = 0; k < (special ? 12 : 3); k++) spawnFrom(b, b.front[Math.floor(Math.random() * b.front.length)], special ? 3.4 : 2.2)
}
export function laugh() {
  if (ctx?.boss) ctx.boss.laugh = 0
}
// 앞으로 확 다가와 으르렁댄다(보스가 말할 때)
export function roar() {
  if (ctx?.boss?.mode === 'live') ctx.boss.roar = 0
}
export function shatter() {
  const b = ctx?.boss
  if (!b || b.mode === 'shatter' || b.mode === 'away') return
  const { x: px, y: py, z: pz } = ctx.bossGroup.position
  // 지금 자세 그대로에서 터지게 — 바닥이 무대와 맞도록 세계 좌표로 옮겨 놓고 시작한다
  ctx.bossGroup.updateMatrixWorld(true)
  b.parts = Array.from({ length: b.n }, (_, i) => {
    v3.fromArray(b.base, i * 3).applyMatrix4(ctx.bossGroup.matrixWorld)
    const out = Math.atan2(v3.z - pz, v3.x - px) + rand(-0.6, 0.6)
    const sp = rand(0.6, 3.6)
    return { x: v3.x, y: v3.y, z: v3.z, vx: Math.cos(out) * sp, vy: rand(0.8, 4.6) + (v3.y - py) * 0.5, vz: Math.sin(out) * sp + rand(0, 1.4), rx: 0, ry: 0, wx: rand(-9, 9), wy: rand(-9, 9), wait: rand(0, 0.12) }
  })
  ctx.bossGroup.position.set(0, 0, 0)
  ctx.bossGroup.rotation.set(0, 0, 0)
  ctx.bossGroup.scale.setScalar(1)
  b.mode = 'shatter'
  b.t = 0
  b.flash = 1
  ctx.shake = 1
  startWave()
}
export function leave() {
  const b = ctx?.boss
  if (!b || b.mode === 'shatter' || b.mode === 'away') return
  b.mode = 'away'
  b.t = 0
}
function startWave(color = null) {
  ctx.waveT = 0
  ctx.waveCol = color ? new Color(color) : null
  ctx.wave.visible = true
}

function spawnFrom(b, i, speed) {
  v3.fromArray(b.base, i * 3).applyMatrix4(ctx.bossGroup.matrixWorld)
  const d = ctx.debris[ctx.nextDebris]
  const k = ctx.nextDebris
  ctx.nextDebris = (ctx.nextDebris + 1) % DEBRIS
  const a = rand(0, Math.PI * 2)
  Object.assign(d, {
    life: rand(1.1, 1.9), x: v3.x, y: v3.y, z: v3.z,
    vx: Math.cos(a) * speed * rand(0.2, 0.8), vy: rand(0.4, 1) * speed, vz: rand(0.15, 0.8) * speed,
    rx: 0, ry: 0, wx: rand(-10, 10), wy: rand(-10, 10), s: rand(0.55, 1),
  })
  b.mesh.getColorAt(i, col)
  ctx.debrisMesh.setColorAt(k, col)
  ctx.debrisMesh.instanceColor.needsUpdate = true
}

// 무대 위(반지름 안)에서는 튕기고, 밖으로 나가면 떨어진다
function fall(p, dt, floor = U / 2) {
  p.vy += GRAVITY * dt
  p.x += p.vx * dt
  p.y += p.vy * dt
  p.z += p.vz * dt
  if (p.y < floor && p.vy < 0 && Math.hypot(p.x, p.z) < ARENA_R) {
    p.y = floor
    p.vy *= -0.36
    p.vx *= 0.62
    p.vz *= 0.62
    p.wx *= 0.5
    p.wy *= 0.5
    if (Math.abs(p.vy) < 0.35) p.vy = 0
  }
  p.rx += p.wx * dt
  p.ry += p.wy * dt
}

// ─── 한 장면씩 그리기 ───
function loop(ms) {
  if (!ctx?.host || failed) {
    if (ctx) ctx.raf = 0
    return
  }
  ctx.raf = requestAnimationFrame(loop)
  if (ctx.lite && ctx.last && ms - ctx.last < 30) return // 학생 기기는 1초에 30번까지만 — 배터리와 발열을 아낀다
  const real = ctx.last ? ms - ctx.last : 16
  ctx.last = ms
  const dt = Math.min(0.05, real / 1000)
  ctx.t += dt
  ctx.frames++
  watchSpeed(real)
  step(dt)
  ctx.renderer.render(ctx.scene, ctx.camera)
}

// 느린 기기 — 먼저 그림자와 해상도를 낮추고, 그래도 느리면 알려서 예전 그림으로 돌아가게 한다
function watchSpeed(real) {
  if (real > 400) return // 다른 탭에 갔다 온 것
  ctx.ms += (real - ctx.ms) * 0.06
  if (ctx.warm < 50) {
    ctx.warm++ // 막 시작했을 때의 버벅임은 세지 않는다
    ctx.ms = 16
    return
  }
  ctx.slowN = ctx.ms > (ctx.lite ? 58 : 38) ? ctx.slowN + 1 : 0
  if (ctx.slowN < 40) return
  ctx.slowN = 0
  ctx.warm = 0
  if (ctx.quality < 2) {
    ctx.quality++
    ctx.renderer.shadowMap.enabled = false
    ctx.sun.castShadow = false
    fit()
  } else trouble('slow')
}

function step(dt) {
  const { t } = ctx
  const b = ctx.boss
  ctx.rageMix += ((ctx.rage ? 1 : 0) - ctx.rageMix) * Math.min(1, dt * 3)
  if (b) stepBoss(b, dt)
  stepDebris(dt)

  // 무대 색 — 보스의 대표 색, 화나면 붉게
  col.copy(ctx.accent).lerp(RED, ctx.rageMix)
  const pulse = 0.75 + 0.25 * Math.sin(t * (2 + ctx.rageMix * 5))
  ctx.rimL.color.copy(col)
  ctx.rimL.intensity = 40 + 30 * ctx.rageMix * pulse
  ctx.arena.lampMat.color.copy(col).multiplyScalar(1.2)
  ctx.arena.rune.material.color.copy(col).multiplyScalar(0.55 + 0.5 * pulse)
  ctx.emberMesh.material.color.copy(col)
  for (const m of ctx.arena.rocks) {
    m.position.y = m.userData.y + Math.sin(t * 0.8 + m.userData.w) * (m.userData.lamp ? 0.04 : 0.12)
    m.rotation.y += dt * m.userData.s
  }
  const pos = ctx.emberMesh.geometry.attributes.position
  ctx.embers.forEach((e, i) => {
    e.y += e.s * dt * (1 + ctx.rageMix * 1.6)
    if (e.y > 4.6) {
      e.y = 0
      e.x = rand(-3.4, 3.4)
    }
    pos.setXYZ(i, e.x + Math.sin(t + e.w) * 0.16, e.y, e.z)
  })
  pos.needsUpdate = true
  // 충격파
  if (ctx.waveT < 0.8) {
    ctx.waveT += dt
    const k = ctx.waveT / 0.8
    ctx.wave.scale.setScalar(0.6 + k * 3.6)
    ctx.wave.material.opacity = 0.9 * (1 - k)
    ctx.wave.material.color.copy(ctx.waveCol || col)
  } else ctx.wave.visible = false

  // 카메라 — 아주 천천히 좌우로 움직이고, 큰 공격에는 흔들린다
  ctx.shake = Math.max(0, ctx.shake - dt * 1.9)
  const s = ctx.shake ** 2 * 0.16
  const yaw = Math.sin(t * 0.23) * 0.13
  const D = ctx.camDist
  ctx.camera.position.set(Math.sin(yaw) * D + rand(-s, s), 1.62 + D * 0.13 + rand(-s, s), Math.cos(yaw) * D)
  ctx.camera.lookAt(0, 1.62, 0)
}
const RED = new Color(0xff2d46)
const HOT = new Color()

function stepBoss(b, dt) {
  const { t } = ctx
  b.t += dt
  const g = ctx.bossGroup
  const m = b.mesh.instanceMatrix.array
  b.flash = Math.max(0, b.flash - dt * 4.2)
  // 번쩍임(하양) + 화남(붉은 맥박)
  const angry = ctx.rageMix * (0.15 + 0.09 * Math.sin(t * 5))
  HOT.setRGB(1, 1, 1).lerp(RED, angry / (angry + b.flash * 0.6 + 0.001))
  b.mat.emissive.copy(HOT)
  b.mat.emissiveIntensity = b.flash * 0.6 + angry

  if (b.mode === 'shatter') {
    const end = 3.4
    b.parts.forEach((p, i) => {
      if (b.hidden[i]) return b.mesh.setMatrixAt(i, HIDE.matrix)
      if (b.t > p.wait) fall(p, dt)
      tmp.position.set(p.x, p.y, p.z)
      tmp.rotation.set(p.rx, p.ry, 0)
      tmp.scale.setScalar(b.fit * clamp((end - b.t) / 0.9, 0, 1))
      tmp.updateMatrix()
      b.mesh.setMatrixAt(i, tmp.matrix)
    })
    b.mesh.instanceMatrix.needsUpdate = true
    b.mesh.visible = b.t < end
    return
  }

  // 몸 전체의 자세
  b.pushV += (-b.push * 70 - b.pushV * 9) * dt
  b.push += b.pushV * dt
  b.tiltV += (-b.tilt * 60 - b.tiltV * 8) * dt
  b.tilt += b.tiltV * dt
  b.laugh += dt
  b.roar += dt
  const fast = 1 + ctx.rageMix * 0.9
  let y = b.model.floating ? 0.34 + Math.sin(t * 1.5 * fast) * 0.09 : 0
  if (b.laugh < 1.1) y += Math.abs(Math.sin(b.laugh * 11)) * 0.2 * (1 - b.laugh / 1.1)
  const lunge = b.roar < 0.9 ? Math.sin((b.roar / 0.9) * Math.PI) : 0
  g.position.set(0, y, b.push * 0.5 + lunge * 0.55)
  g.rotation.set(b.push * 0.16 + lunge * 0.1, Math.sin(t * 0.55 * fast) * 0.42 * (1 - lunge), b.tilt * 0.07 + (b.laugh < 1.1 ? Math.sin(b.laugh * 22) * 0.05 : 0))
  let scale = b.fit * (1 + lunge * 0.05)
  if (b.pop < 1) {
    b.pop = Math.min(1, b.pop + dt * 2.4)
    scale *= 1 - (1 - b.pop) ** 3
  }
  if (b.mode === 'away') {
    // 뒤로 물러나며 빙글 돌아 사라진다
    const k = clamp(b.t / 1.5, 0, 1)
    g.position.z -= k * k * 5
    g.position.y += k * k * 2.6
    g.rotation.y += k * k * 5
    scale *= 1 - k * k
    b.mesh.visible = k < 1
  }
  g.scale.setScalar(scale)

  if (b.mode === 'assemble') {
    const T = 0.75
    let done = true
    b.parts.forEach((p, i) => {
      const k = clamp((b.t - p.delay) / T, 0, 1)
      if (k < 1) done = false
      const e = 1 - (1 - k) ** 3
      const a = p.a + (1 - e) * 2.4 + b.t * 0.6 * (1 - e)
      tmp.position.set(
        b.base[i * 3] * e + Math.cos(a) * p.r * (1 - e),
        b.base[i * 3 + 1] * e + p.y * (1 - e),
        b.base[i * 3 + 2] * e + Math.sin(a) * p.r * (1 - e),
      )
      tmp.rotation.set(p.rx * (1 - e), p.ry * (1 - e), 0)
      tmp.scale.setScalar(b.hidden[i] ? 0 : 0.45 + 0.55 * e)
      tmp.updateMatrix()
      b.mesh.setMatrixAt(i, tmp.matrix)
    })
    g.rotation.y = (1 - smooth(0, 1.8, b.t)) * -2.2
    b.mesh.instanceMatrix.needsUpdate = true
    if (done) {
      b.mode = 'live'
      b.parts = null
      b.landed = true
      b.flash = 1
      b.roar = 0
      ctx.shake = 0.9
      startWave()
      for (let k = 0; k < 40; k++) spawnFrom(b, Math.floor(Math.random() * b.n), 2.6)
    }
    return
  }

  // 살아 있는 듯한 움직임 — 숨쉬기, 머리 흔들기, 날갯짓. 블록은 돌지 않고 자리만 옮기니 가볍다.
  const breathe = Math.sin(t * 2 * fast)
  const headX = Math.sin(t * 1.15 * fast) * 0.09
  const headZ = Math.sin(t * 0.85 * fast + 1) * 0.1 + lunge * 0.35
  const flap = Math.sin(t * 2.7 * fast)
  const half = b.W / 2
  for (let i = 0; i < b.n; i++) {
    const o = i * 16
    if (b.hidden[i]) {
      m[o] = m[o + 5] = m[o + 10] = 0
      continue
    }
    const x = b.base[i * 3]
    const yy = b.base[i * 3 + 1]
    const z = b.base[i * 3 + 2]
    const h = yy / b.H
    const h2 = h * h
    const side = Math.abs(x) / half
    const w = smooth(0.42, 1, side) * smooth(0.22, 0.62, h) * b.wing
    m[o] = m[o + 5] = m[o + 10] = 1
    m[o + 1] = m[o + 2] = m[o + 3] = m[o + 4] = m[o + 6] = m[o + 7] = m[o + 8] = m[o + 9] = m[o + 11] = 0
    m[o + 12] = x * (1 + 0.012 * breathe * h) + headX * h2 - Math.sign(x) * w * 0.12 * (1 + flap)
    m[o + 13] = yy * (1 + 0.012 * breathe) + w * 0.13 * flap
    m[o + 14] = z * (1 + 0.05 * breathe * h) + headZ * h2 - w * (0.34 + 0.3 * flap)
    m[o + 15] = 1
  }
  b.mesh.instanceMatrix.needsUpdate = true
}

function stepDebris(dt) {
  let any = false
  ctx.debris.forEach((d, i) => {
    if (d.life <= 0) return
    any = true
    d.life -= dt
    if (d.life <= 0) return ctx.debrisMesh.setMatrixAt(i, HIDE.matrix)
    fall(d, dt, (U * d.s) / 2)
    tmp.position.set(d.x, d.y, d.z)
    tmp.rotation.set(d.rx, d.ry, 0)
    tmp.scale.setScalar(d.s * clamp(d.life / 0.4, 0, 1))
    tmp.updateMatrix()
    ctx.debrisMesh.setMatrixAt(i, tmp.matrix)
  })
  if (any) ctx.debrisMesh.instanceMatrix.needsUpdate = true
}
