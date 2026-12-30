// 보스전 3D 장면 — three.js. Boss3D.jsx가 필요할 때만 불러온다.
// 횃불이 켜진 던전 한가운데에 보스(raid/actors.js가 조립한 3D 캐릭터)가 서 있다.
// · 등장: 땅에서 솟아오른다(사람 모습 보스는 뛰어내린다)   · 맞으면: 하얗게 번쩍이고 뒤로 밀리며 불꽃이 튄다
// · 체력이 줄면: 방패, 투구가 차례로 날아간다              · 쓰러지면: 넘어진 뒤 빛 조각이 되어 흩어진다
// 교실 TV에서는 그림자까지, 학생 기기(lite)에서는 가볍게(그림자 없이, 1초에 30번까지) 그린다.
// WebGL 캔버스는 하나만 만들어 두고, 화면에 보이는 칸으로 옮겨 붙인다(등장 장면 → 전투 칸).
import {
  ACESFilmicToneMapping,
  AdditiveBlending,
  BoxGeometry,
  BufferAttribute,
  BufferGeometry,
  CanvasTexture,
  CircleGeometry,
  Color,
  DirectionalLight,
  DynamicDrawUsage,
  Fog,
  Group,
  HemisphereLight,
  InstancedMesh,
  Mesh,
  MeshBasicMaterial,
  Object3D,
  PCFSoftShadowMap,
  PerspectiveCamera,
  PlaneGeometry,
  PointLight,
  Points,
  PointsMaterial,
  RingGeometry,
  Scene,
  Sprite,
  SpriteMaterial,
  Vector3,
  WebGLRenderer,
} from 'three'
import { loadModel, makeActor } from './actors.js'
import { bossLook, bossLookKey } from './looks.js'

const FOV = 30
const DEBRIS = 260
const EMBERS = 80
const GRAVITY = -15
const ROOM = 1.3 // 던전 조각을 이만큼 키운다
const DARK = 0x0d0920
const clamp = (v, a, b) => Math.min(b, Math.max(a, v))
const rand = (a, b) => a + Math.random() * (b - a)
const ease = (k) => 1 - (1 - k) ** 3

let ctx = null
let failed = false
const listeners = new Set()
// 3D를 더 못 쓰게 됐을 때 알려 준다 — why: 'lost'(WebGL이 끊김) · 'slow'(이 기기에서 너무 느림)
export function onTrouble(fn) {
  listeners.add(fn)
  return () => listeners.delete(fn)
}
const trouble = (why) => listeners.forEach((fn) => fn(why))
// 그 보스가 지금 무대에 올라와 있는가(모델을 다 받아 세웠는가).
// 모델은 처음 한 번 내려받는다 — 와이파이가 느리면 한참 걸리므로, 그동안 화면(Boss3D.jsx)은 미리 뽑아 둔 그림을 대신 보여 준다.
const bossSubs = new Set()
export function onBoss(fn) {
  bossSubs.add(fn)
  return () => bossSubs.delete(fn)
}
export const hasBoss = (key) => !!ctx?.boss && ctx.boss.key === key
const bossChanged = () => bossSubs.forEach((fn) => fn())
// 던전(배경)이 무대에 섰는가. 던전 모델도 처음 한 번 내려받는다 — 서기 전까지 화면(Boss3D.jsx)은 미리 뽑아 둔 던전 그림을 캔버스 뒤에 깔아 둔다.
export const hasRoom = () => !!ctx?.room

const HIDE = new Object3D()
HIDE.scale.setScalar(0)
HIDE.updateMatrix()
const tmp = new Object3D()
const col = new Color()
const v3 = new Vector3()
const RED = new Color(0xff2d46)
const WHITE = new Color(0xffffff)

// ─── 그려서 만드는 무늬 ───
function canvasTex(size, draw) {
  const c = document.createElement('canvas')
  c.width = c.height = size
  draw(c.getContext('2d'), size)
  return new CanvasTexture(c)
}
// 둥근 빛
const glowTex = () =>
  canvasTex(64, (g, s) => {
    const grad = g.createRadialGradient(s / 2, s / 2, 0, s / 2, s / 2, s / 2)
    grad.addColorStop(0, 'rgba(255,255,255,1)')
    grad.addColorStop(0.35, 'rgba(255,255,255,0.55)')
    grad.addColorStop(1, 'rgba(255,255,255,0)')
    g.fillStyle = grad
    g.fillRect(0, 0, s, s)
  })
// 발밑 그림자
const shadeTex = () =>
  canvasTex(128, (g, s) => {
    const grad = g.createRadialGradient(s / 2, s / 2, s * 0.08, s / 2, s / 2, s / 2)
    grad.addColorStop(0, 'rgba(0,0,0,0.62)')
    grad.addColorStop(1, 'rgba(0,0,0,0)')
    g.fillStyle = grad
    g.fillRect(0, 0, s, s)
  })
// 바닥의 마법진
const sealTex = () =>
  canvasTex(512, (g, s) => {
    const c = s / 2
    g.strokeStyle = '#fff'
    g.fillStyle = '#fff'
    g.lineCap = 'round'
    const ring = (r, w) => {
      g.lineWidth = w
      g.beginPath()
      g.arc(c, c, r, 0, Math.PI * 2)
      g.stroke()
    }
    ring(246, 5)
    ring(222, 2)
    ring(150, 3)
    // 뾰족한 별 두 겹
    for (const [n, r, turn] of [[3, 222, 0], [3, 222, Math.PI / 3]]) {
      g.lineWidth = 3
      g.beginPath()
      for (let i = 0; i <= n; i++) {
        const a = turn + (i / n) * Math.PI * 2 - Math.PI / 2
        g[i ? 'lineTo' : 'moveTo'](c + Math.cos(a) * r, c + Math.sin(a) * r)
      }
      g.stroke()
    }
    // 바깥 띠의 눈금과 글자 같은 무늬
    for (let i = 0; i < 36; i++) {
      const a = (i / 36) * Math.PI * 2
      g.save()
      g.translate(c + Math.cos(a) * 234, c + Math.sin(a) * 234)
      g.rotate(a + Math.PI / 2)
      if (i % 3 === 0) g.fillRect(-7, -5, 14, 10)
      else g.fillRect(-1.5, -6, 3, 12)
      g.restore()
    }
    for (let i = 0; i < 6; i++) {
      const a = (i / 6) * Math.PI * 2
      g.beginPath()
      g.arc(c + Math.cos(a) * 150, c + Math.sin(a) * 150, 12, 0, Math.PI * 2)
      g.fill()
    }
  })

function build(lite) {
  const renderer = new WebGLRenderer({ antialias: !lite, alpha: true, powerPreference: 'high-performance' })
  renderer.setClearColor(DARK, 0) // 던전이 서기 전에는 빈 곳이 비쳐 보인다 — 뒤에 깔아 둔 던전 그림이 보인다(buildRoom에서 막는다)
  renderer.toneMapping = ACESFilmicToneMapping
  renderer.toneMappingExposure = 1.2
  renderer.shadowMap.enabled = !lite
  renderer.shadowMap.type = PCFSoftShadowMap
  const canvas = renderer.domElement
  canvas.style.cssText = 'position:absolute;inset:0;width:100%;height:100%;display:block;pointer-events:none'
  canvas.setAttribute('aria-hidden', 'true')
  canvas.dataset.testid = 'raid-3d'

  const scene = new Scene()
  scene.fog = new Fog(DARK, 17, 44)
  const camera = new PerspectiveCamera(FOV, 1.4, 0.1, 80)

  scene.add(new HemisphereLight(0x8f9dff, 0x1d1430, 0.62))
  const sun = new DirectionalLight(0xffeedd, 1.9)
  sun.position.set(-5, 11, 9)
  sun.castShadow = !lite
  sun.shadow.mapSize.set(1024, 1024)
  Object.assign(sun.shadow.camera, { left: -9, right: 9, top: 10, bottom: -4, near: 1, far: 34 })
  sun.shadow.bias = -0.0008
  sun.shadow.normalBias = 0.04
  scene.add(sun)
  // 보스 뒤에서 비추는 빛 — 보스의 색. 윤곽이 배경에서 떠오른다
  const rim = new PointLight(0xa882ff, 55, 24, 1.7)
  rim.position.set(0, 4.2, -5.2)
  scene.add(rim)
  // 횃불 두 개
  const glow = glowTex()
  const torches = [-1, 1].map((side) => {
    const light = new PointLight(0xff8a3a, 60, 22, 1.7)
    light.position.set(side * 6.4, 5.2, -3.1)
    const flame = new Sprite(new SpriteMaterial({ map: glow, color: 0xffb35a, blending: AdditiveBlending, depthWrite: false, transparent: true }))
    flame.position.set(side * 6.63, 5.05, -3.8)
    flame.scale.setScalar(1.5)
    flame.visible = false // 횃불대(던전 모델)가 서면 켠다 — 그 전에는 불꽃만 허공에 떠 보인다
    scene.add(light, flame)
    return { light, flame, w: rand(0, 9) }
  })

  // 튀는 조각(불꽃·뼛조각)
  const debrisMesh = new InstancedMesh(new BoxGeometry(0.13, 0.13, 0.13), new MeshBasicMaterial({ toneMapped: false }), DEBRIS)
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
    const e = { x: rand(-9, 9), y: rand(0, 8), z: rand(-6, 4), s: rand(0.25, 0.9), w: rand(0, 6.28) }
    emberPos.set([e.x, e.y, e.z], i * 3)
    return e
  })
  emberGeo.setAttribute('position', new BufferAttribute(emberPos, 3).setUsage(DynamicDrawUsage))
  const emberMesh = new Points(emberGeo, new PointsMaterial({ map: glow, size: 0.2, transparent: true, depthWrite: false, blending: AdditiveBlending, color: 0xa882ff }))
  emberMesh.frustumCulled = false
  scene.add(emberMesh)

  // 바닥: 마법진, 충격파, 발밑 그림자
  const flat = (geo, mat, y) => {
    const m = new Mesh(geo, mat)
    m.rotation.x = -Math.PI / 2
    m.position.y = y
    scene.add(m)
    return m
  }
  const seal = flat(new PlaneGeometry(1, 1), new MeshBasicMaterial({ map: sealTex(), transparent: true, opacity: 0, depthWrite: false, blending: AdditiveBlending, fog: false }), 0.08)
  const wave = flat(new RingGeometry(0.86, 1, 56), new MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0, depthWrite: false, blending: AdditiveBlending, fog: false }), 0.1)
  wave.visible = false
  const shade = flat(new CircleGeometry(1, 28), new MeshBasicMaterial({ map: shadeTex(), transparent: true, depthWrite: false, opacity: 0 }), 0.07)

  const bossGroup = new Group()
  scene.add(bossGroup)

  canvas.addEventListener('webglcontextlost', (e) => {
    e.preventDefault()
    failed = true
    trouble('lost')
  })

  const made = {
    renderer, canvas, scene, camera, sun, rim, torches, debrisMesh, debris, nextDebris: 0,
    emberMesh, embers, seal, wave, waveT: 9, shade, bossGroup, boss: null, wantKey: '', flung: [],
    hosts: [], host: null, ro: null, raf: 0, last: 0, t: 0, shake: 0, camDist: 13, camY: 2.2, wantDist: 13, wantY: 2.2,
    accent: new Color(0xa882ff), rage: false, rageMix: 0, room: null, mood: null, moodCol: new Color(0xffffff), castMix: 0, grogMix: 0, starAt: 0,
    lite, quality: lite ? 1 : 0, slowN: 0, warm: 0, frames: 0, ms: 16, waveCol: null,
    roomJob: null, roomTry: 0, roomBad: false,
  }
  wantRoom(made)
  return made
}

// 던전 모델 받기 — 가장 큰 파일이라 교실 와이파이가 잠깐 끊기면 이것만 못 받는 일이 있다.
// 못 받으면 조금씩 더 기다렸다가 다시 받는다. 그래도 안 되면 다음 보스가 설 때마다 한 번씩 더 해 본다(setBoss).
const ROOM_WAIT = [1500, 4000, 8000, 15000, 30000]
function wantRoom(c) {
  if (c.room || c.roomJob || c.roomBad) return
  c.roomJob = loadModel('arena')
    .then(
      (gltf) => {
        try {
          buildRoom(c, gltf)
          c.renderer.setClearColor(DARK, 1) // 던전이 섰다 — 이제 빈 곳이 비치지 않는다
          for (const f of c.torches) f.flame.visible = true
        } catch {
          c.roomBad = true // 받은 모델로 못 세웠다 — 다시 받아도 같으니 그만둔다(던전 그림이 계속 비친다)
        }
      },
      () => {
        const wait = ROOM_WAIT[c.roomTry++]
        if (wait) setTimeout(() => wantRoom(c), wait)
      },
    )
    .finally(() => {
      c.roomJob = null
    })
}

// 던전 — 돌바닥, 뒷벽과 쇠창살 문, 기둥, 횃불, 깃발, 보물
const STONE = new Color(0x8d86b4)
function buildRoom(c, gltf) {
  const stone = new Set()
  const room = new Group()
  room.scale.setScalar(ROOM)
  const put = (name, x, y, z, turn = 0, size = 1) => {
    const src = gltf.scene.getObjectByName(`pc_${name}`)
    if (!src) return null
    const o = src.clone()
    o.position.set(x, y, z)
    o.rotation.y = turn
    o.scale.setScalar(size)
    room.add(o)
    return o
  }
  for (let ix = -3; ix <= 3; ix++) for (let iz = -1; iz <= 3; iz++) put(Math.abs(ix) === 3 && iz % 2 === 0 ? 'floor_tile_large_rocks' : 'floor_tile_large', ix * 4, -0.05, iz * 4 - 2)
  const wallZ = -5.5
  const low = ['wall_broken', 'wall', 'wall_cracked', 'wall_gated', 'wall', 'wall_cracked', 'wall']
  low.forEach((name, i) => {
    put(name, (i - 3) * 4, 0, wallZ)
    put(i === 3 ? 'wall_arched' : 'wall', (i - 3) * 4, 4, wallZ)
  })
  for (const side of [-1, 1]) {
    put('pillar_decorated', side * 5.1, 0, wallZ + 1.35)
    put('pillar', side * 5.1, 4, wallZ + 1.35)
    put('torch_mounted', side * 5.1, 3.3, wallZ + 2.1)
    put('banner_patternA_red', side * 2.55, 2.7, wallZ + 0.15)
    put('banner_shield_red', side * 8.4, 3.1, wallZ + 0.15)
    put('wall', side * 13.5, 0, -1.5, Math.PI / 2)
    put('wall', side * 13.5, 4, -1.5, Math.PI / 2)
  }
  put('sword_shield_gold', 0, 6.1, wallZ + 0.55, 0, 1.25)
  put('barrel_large', -7.6, 0, wallZ + 1.6)
  put('barrel_small_stack', -9.3, 0, wallZ + 1.5, 0.3)
  put('keg_decorated', -10.6, 0, -0.4, 1.2)
  put('crates_stacked', 9.6, 0, wallZ + 1.8, -0.2)
  put('chest_gold', 7.3, 0, wallZ + 2.4, -0.45)
  put('coin_stack_large', 8.9, 0, -1.2, 0.6)
  put('box_large', 11, 0, 0.6, 0.4)
  put('candle_triple', -6.3, 0, wallZ + 2.5)
  room.traverse((o) => {
    if (!o.isMesh) return
    o.receiveShadow = true
    o.castShadow = !/floor|wall/.test(o.parent?.name || o.name)
    if (stone.has(o.material)) return
    stone.add(o.material)
    o.material.metalness = 0
    o.material.roughness = 0.92
    o.material.color.multiply(STONE) // 밝은 모래색 돌을 어둑한 푸른 돌로
  })
  c.scene.add(room)
  c.room = room
}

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
// wide: 보스 둘레를 얼마나 넓게 볼지(1이 전투 칸)
export function attach(host, { priority = 1, wide = 1 } = {}) {
  if (!init() || !host) return false
  ctx.hosts = [...ctx.hosts.filter((h) => h.el !== host), { el: host, priority, wide }].sort((a, b) => b.priority - a.priority)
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
      ctx.ro = new ResizeObserver(() => fit())
      ctx.ro.observe(top.el)
    } else ctx.canvas.remove()
    fit(true)
  } else {
    ctx.host = top
    fit()
  }
  if (top && !ctx.raf) {
    ctx.last = 0
    ctx.warm = 0
    ctx.raf = requestAnimationFrame(loop)
  }
}
// 보스 키에 맞춰 카메라 거리를 정한다. jump: 천천히 옮기지 않고 바로
function fit(jump = false) {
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
  const H = ctx.boss?.H || 3.8
  const W = Math.max(H * 1.55, (ctx.boss?.actor.width || 0) * 1.08) // 날개를 편 몸은 키보다 옆으로 넓다
  // 위아래로는 보스 키보다 조금 넉넉하게, 양옆으로는 무기를 든 팔까지 들어오게
  ctx.wantDist = Math.max(((H * 1.2 + 1.5) * host.wide) / 2 / tan, (W + 1.2) / 2 / (tan * cam.aspect))
  ctx.wantY = H * 0.5 + 0.15
  if (jump) {
    ctx.camDist = ctx.wantDist
    ctx.camY = ctx.wantY
  }
}

// ─── 보스 올리기 ───
// 다음 보스의 모델을 미리 받아 둔다
export function preload(boss) {
  if (!boss) return null
  const look = bossLook(boss)
  const files = look.model ? [`mon-${look.model}`] : [`body-${look.body}`, 'rig', 'props']
  return Promise.all(files.map(loadModel)).catch(() => null)
}

const HEAD = /Helmet|Hat|Hood/
const OFF = /^left$|Shield|Offhand|Spellbook/
// 체력이 줄 때 떨어져 나가는 장비 — [남은 체력이 이 아래로 내려가면, 장비 이름]
function breakPlan(actor) {
  const names = Object.keys(actor.gear)
  const off = names.find((n) => OFF.test(n))
  const head = names.find((n) => HEAD.test(n))
  if (off && head) return [[0.62, off], [0.32, head]]
  return off || head ? [[0.45, off || head]] : []
}

// key가 같으면 그대로 둔다. enter: 'rise'(등장 장면 — 땅에서 솟아오른다) · 'pop'(바로 나타남 — 새로고침했을 때)
export async function setBoss(key, { boss, enter = 'pop', frac = 1 }) {
  if (!init()) return
  if (ctx.wantKey === key) return
  if (!ctx.room && ctx.roomTry >= ROOM_WAIT.length) wantRoom(ctx) // 던전을 끝내 못 받았으면 새 보스가 설 때 한 번 더
  ctx.wantKey = key
  const look = bossLook(boss)
  let actor
  try {
    actor = await makeActor(look)
  } catch {
    if (ctx.wantKey === key) ctx.wantKey = ''
    return trouble('lost')
  }
  if (ctx.wantKey !== key) return actor.dispose() // 그 사이에 다른 보스로 넘어갔다
  dropBoss()
  actor.root.traverse((o) => {
    if (o.isMesh) o.receiveShadow = false
  })
  ctx.bossGroup.add(actor.root)
  const rise = enter === 'rise'
  ctx.boss = {
    key, art: bossLookKey(boss), actor, look, H: actor.height, plan: breakPlan(actor), broke: 0,
    mode: rise ? 'enter' : 'live', t: 0, busy: false, flash: 0, flashCol: WHITE, push: 0, pushV: 0, tilt: 0, tiltV: 0,
    flashAt: -9, hurtAt: -9, swingAt: 0, lunge: 9, pop: rise ? 1 : 0, eye: new Color(look.eye || '#ffffff'),
  }
  ctx.accent.set(look.aura || '#a882ff')
  fit(!rise && !ctx.frames)
  const b = ctx.boss
  if (rise) {
    // 솟아오르는 동작은 앞부분이 땅속이라 조금 건너뛴다
    const act = actor.play(look.enter, { loop: false, fade: 0 })
    if (act) act.time = look.enter === 'Spawn_Ground_Skeletons' ? 0.95 : 0
    else if (look.arrive) actor.play(look.idle, { fade: 0, speed: 1.5 }) // 동작이 없는 몬스터는 날아 내려오거나 부풀어 오른다(stepBoss)
    else b.mode = 'live'
    b.enterEnd = act ? actor.clipTime(look.enter) - act.time : look.arrive === 'drop' ? 0.8 : look.arrive ? 1.25 : 0
    actor.mixer.update(0)
  } else idle(b, 0)
  setHp(frac, true)
  bossChanged()
}
function dropBoss() {
  const b = ctx.boss
  for (const f of ctx.flung) ctx.scene.remove(f.obj)
  ctx.flung = []
  if (!b) return
  ctx.bossGroup.remove(b.actor.root)
  b.actor.dispose()
  ctx.boss = null
  bossChanged()
}
export function clearBoss() {
  if (!ctx) return
  ctx.wantKey = ''
  dropBoss()
}

function idle(b, fade = 0.2) {
  b.busy = false
  // 큰 기술을 준비할 때는 두 팔을 들고 버틴다. 막혀서 비틀거릴 때는 맞은 동작을 느리게 되풀이한다
  if (ctx.mood === 'cast' && b.look.model) b.actor.play(b.look.cast || b.look.idle, { fade: 0.3, speed: b.look.castSpeed || 0.6 }) // 몬스터는 준비 동작을 느리게 되풀이한다
  else if (ctx.mood === 'cast') b.actor.play('Spellcast_Raise', { loop: false, hold: true, fade: 0.3, speed: 0.5 })
  else if (ctx.mood === 'grog') b.actor.play(b.look.hurt, { fade, speed: 0.32 })
  else b.actor.play(b.look.idle || 'Idle', { fade, speed: 1 + ctx.rageMix * 0.7 })
}
// 한 번 하고 돌아오는 동작(맞기·비웃기·휘두르기). 하는 중에는 다른 동작이 끼어들지 않는다
function act(b, name, speed = 1) {
  if (b.mode !== 'live' || b.busy || !name) return false
  b.busy = true
  b.actor.play(name, { loop: false, fade: 0.1, speed, then: () => b.mode === 'live' && idle(b) })
  return true
}

// 장비 하나가 떨어져 날아간다
function fling(b, name, power = 1) {
  const o = b.actor.gear[name]
  if (!o?.visible || o.parent === ctx.scene) return
  ctx.scene.attach(o)
  const a = rand(0.5, 2.6)
  ctx.flung.push({ obj: o, vx: Math.cos(a) * rand(2, 4.5) * power, vy: rand(5, 8) * power, vz: rand(0.5, 3), wx: rand(-9, 9), wy: rand(-9, 9), wz: rand(-9, 9), life: 3.2, r: o.scale.x })
  burst(o.position, 10, 3, 0xd9d2c4)
}

// 남은 체력(0~1) — 줄어들면 방패, 투구가 차례로 날아간다. quiet: 연출 없이(새로고침했을 때)
export function setHp(frac, quiet = false) {
  const b = ctx?.boss
  if (!b || b.mode === 'down' || b.mode === 'away') return
  while (b.broke < b.plan.length && frac <= b.plan[b.broke][0]) {
    const name = b.plan[b.broke++][1]
    if (quiet || b.mode !== 'live') b.actor.drop(name)
    else {
      fling(b, name)
      b.flash = 0.7
      ctx.shake = Math.max(ctx.shake, 0.6)
    }
  }
}
// 보스의 큰 기술 — mood: 'cast'(기술을 준비한다) · 'grog'(막혀서 비틀거린다) · null(평소). color: 기술의 색
export function setMood(mood = null, color = null) {
  if (!ctx) return
  if (color) ctx.moodCol.set(color)
  if (ctx.mood === mood) return
  ctx.mood = mood
  const b = ctx.boss
  if (!b || b.mode !== 'live') return
  idle(b, 0.3)
  if (mood === 'cast') {
    ctx.shake = Math.max(ctx.shake, 0.5)
    startWave(ctx.moodCol)
  } else if (mood === 'grog') {
    b.flashCol = WHITE
    b.flash = 1
    b.pushV -= 5
    ctx.shake = Math.max(ctx.shake, 0.8)
    burst(bodyPoint(b), 22, 6, 0xfde047)
  }
}
// 기술을 못 막았다 — 보스가 앞으로 다가와 내려친다
export function strike() {
  const b = ctx?.boss
  if (!b || b.mode !== 'live') return
  b.busy = false
  if (act(b, b.look.attack, 0.9)) b.lunge = 0
  b.flashCol = RED
  b.flash = 0.9
  ctx.shake = Math.max(ctx.shake, 1.3)
  startWave(RED)
}
export function setRage(on) {
  if (ctx) ctx.rage = !!on
}

// 보스 몸 앞쪽의 한 점
function bodyPoint(b, out = v3) {
  return out.set(rand(-0.22, 0.22) * b.H, rand(0.3, 0.82) * b.H, 0.28 * b.H).add(ctx.bossGroup.position)
}
// 조각이 튄다
function burst(at, n, speed, color, up = 1) {
  for (let k = 0; k < n; k++) {
    const d = ctx.debris[ctx.nextDebris]
    const i = ctx.nextDebris
    ctx.nextDebris = (ctx.nextDebris + 1) % DEBRIS
    const a = rand(0, Math.PI * 2)
    Object.assign(d, {
      life: rand(0.7, 1.5), x: at.x, y: at.y, z: at.z,
      vx: Math.cos(a) * speed * rand(0.2, 1), vy: rand(0.5, 1.3) * speed * up, vz: Math.sin(a) * speed * rand(0.2, 1) + speed * 0.35,
      rx: 0, ry: 0, wx: rand(-12, 12), wy: rand(-12, 12), s: rand(0.3, 0.75),
    })
    ctx.debrisMesh.setColorAt(i, col.set(color).multiplyScalar(rand(0.8, 1.25)))
  }
  ctx.debrisMesh.instanceColor.needsUpdate = true
}

// 공격이 닿았다 — 번쩍이고 밀리고 불꽃이 튄다. color: 스킬이면 그 직업의 색으로 바닥에 충격파가 퍼진다
export function hit(special = false, color = null) {
  const b = ctx?.boss
  if (!b || b.mode !== 'live') return
  // 25명이 한꺼번에 맞혀도 화면이 번쩍거리지 않게 — 보통 공격은 살짝 밝아지기만 하고, 필살기 번쩍임은 0.7초에 한 번까지
  const big = special && ctx.t - b.flashAt > 0.7
  if (big) b.flashAt = ctx.t
  b.flashCol = WHITE
  b.flash = big ? Math.max(b.flash, 0.75) : Math.min(Math.max(b.flash, 0.22), b.flash + 0.14)
  b.pushV -= special ? 3.4 : 1.1
  b.tiltV += rand(-1, 1) * (special ? 2.6 : 1)
  if (special) ctx.shake = Math.max(ctx.shake, 0.55)
  if (big && color) startWave(color)
  burst(bodyPoint(b), special ? 10 : 3, special ? 5.5 : 3.6, special && color ? color : 0xfff1b8)
  // 움찔하는 동작은 큰 공격이거나 한동안 없었을 때만 — 공격이 몰려도 덜덜 떨지 않게
  if (!ctx.mood && (big || ctx.t - b.hurtAt > 1.6) && act(b, b.look.hurt, 1.25)) b.hurtAt = ctx.t
}
export function laugh() {
  const b = ctx?.boss
  if (b) act(b, b.look.taunt)
}
// 앞으로 확 다가와 무기를 휘두른다(보스가 말할 때)
export function roar() {
  const b = ctx?.boss
  if (b && act(b, b.look.attack)) b.lunge = 0
}
// 쓰러진다
export function shatter() {
  const b = ctx?.boss
  if (!b || b.mode === 'down' || b.mode === 'away') return
  b.mode = 'down'
  b.t = 0
  b.busy = true
  ctx.rage = false
  ctx.mood = null
  b.flash = 1
  b.flashCol = WHITE
  ctx.shake = 1
  startWave()
  for (const name of Object.keys(b.actor.gear)) if (HEAD.test(name) || OFF.test(name)) fling(b, name, 1.2)
  for (let k = 0; k < 4; k++) burst(bodyPoint(b), 12, 6, 0xfff1b8)
  const slow = b.look.die === 'Death_B'
  b.actor.play(b.look.die, { loop: false, fade: 0.08, speed: slow ? 1.7 : 1 })
  b.downAt = b.actor.clipTime(b.look.die) / (slow ? 1.7 : 1) + 0.25
}
// 도망간다 — 나온 곳으로 되돌아간다
export function leave() {
  const b = ctx?.boss
  if (!b || b.mode === 'down' || b.mode === 'away') return
  b.mode = 'away'
  b.t = 0
  b.busy = true
  ctx.rage = false
  ctx.mood = null
  const a = b.actor.play(b.look.enter, { loop: false, fade: 0.15, speed: -1.5 })
  if (a) a.time = b.actor.clipTime(b.look.enter)
  b.awayEnd = a ? (b.actor.clipTime(b.look.enter) - (b.look.enter === 'Spawn_Ground_Skeletons' ? 1.1 : 0)) / 1.5 : b.look.arrive ? 0.9 : 0.4
}
function startWave(color = null) {
  ctx.waveT = 0
  ctx.waveCol = color ? new Color(color) : null
  ctx.wave.visible = true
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

// 느린 기기 — 먼저 그림자와 해상도를 낮추고, 그래도 느리면 알려서 2D 그림으로 돌아가게 한다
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
  const live = b?.mode === 'live'
  ctx.castMix += ((live && ctx.mood === 'cast' ? 1 : 0) - ctx.castMix) * Math.min(1, dt * 4)
  ctx.grogMix += ((live && ctx.mood === 'grog' ? 1 : 0) - ctx.grogMix) * Math.min(1, dt * 5)
  if (b) stepBoss(b, dt)
  stepDebris(dt)
  stepFlung(dt)

  // 무대 색 — 보스의 색, 화나면 붉게
  col.copy(ctx.accent).lerp(RED, ctx.rageMix).lerp(ctx.moodCol, ctx.castMix * 0.9)
  const pulse = 0.75 + 0.25 * Math.sin(t * (2 + ctx.rageMix * 5))
  ctx.rim.color.copy(col)
  ctx.rim.intensity = 55 + 60 * ctx.rageMix * pulse + 110 * ctx.castMix * (0.6 + 0.4 * Math.sin(t * 9))
  ctx.emberMesh.material.color.copy(col)
  ctx.seal.material.color.copy(col)
  ctx.seal.rotation.z = t * 0.16
  for (const f of ctx.torches) {
    const k = 0.84 + 0.1 * Math.sin(t * 11 + f.w) + 0.06 * Math.sin(t * 23 + f.w * 2)
    f.light.intensity = 60 * k
    f.flame.scale.setScalar(1.5 * (0.9 + 0.22 * (k - 0.8) * 5))
  }
  const pos = ctx.emberMesh.geometry.attributes.position
  ctx.embers.forEach((e, i) => {
    e.y += e.s * dt * (1 + ctx.rageMix * 1.6)
    if (e.y > 8.4) {
      e.y = 0
      e.x = rand(-9, 9)
    }
    pos.setXYZ(i, e.x + Math.sin(t + e.w) * 0.25, e.y, e.z)
  })
  pos.needsUpdate = true
  // 충격파
  if (ctx.waveT < 0.8) {
    ctx.waveT += dt
    const k = ctx.waveT / 0.8
    ctx.wave.scale.setScalar(1 + k * 8)
    ctx.wave.material.opacity = 0.9 * (1 - k)
    ctx.wave.material.color.copy(ctx.waveCol || col)
  } else ctx.wave.visible = false

  // 카메라 — 아주 천천히 좌우로 움직이고, 큰 공격에는 흔들린다
  ctx.camDist += (ctx.wantDist - ctx.camDist) * Math.min(1, dt * 4)
  ctx.camY += (ctx.wantY - ctx.camY) * Math.min(1, dt * 4)
  ctx.shake = Math.max(0, ctx.shake - dt * 1.9)
  const s = ctx.shake ** 2 * 0.3
  const yaw = Math.sin(t * 0.23) * 0.12
  const D = ctx.camDist
  ctx.camera.position.set(Math.sin(yaw) * D + rand(-s, s), ctx.camY + D * 0.11 + rand(-s, s), Math.cos(yaw) * D)
  ctx.camera.lookAt(0, ctx.camY, 0)
}

function stepBoss(b, dt) {
  const { t } = ctx
  const g = ctx.bossGroup
  const a = b.actor
  b.t += dt
  a.mixer.update(dt)
  a.tick?.(t)
  // 번쩍임 + 화났을 때 붉은 맥박
  b.flash = Math.max(0, b.flash - dt * 4.2)
  const angry = ctx.rageMix * (0.12 + 0.08 * Math.sin(t * 5))
  const charge = ctx.castMix * (0.2 + 0.16 * Math.sin(t * 9)) // 기술을 준비하는 동안 기술의 색으로 빠르게 맥박친다
  if (b.flash > Math.max(angry, charge)) a.flash(b.flash, b.flashCol)
  else if (charge > angry) a.flash(charge, ctx.moodCol)
  else a.flash(angry, RED)
  col.copy(b.eye).lerp(RED, ctx.rageMix)
  a.setEye(col, 2.4 + ctx.rageMix * 1.6 * (0.7 + 0.3 * Math.sin(t * 6)))

  // 발밑 — 마법진과 그림자
  let seal = 0.2 + 0.12 * Math.sin(t * 2) + ctx.rageMix * 0.25
  let scale = 1
  let y = 0

  if (b.mode === 'enter') {
    seal = 0.95
    if (b.t < 0.9 && Math.random() < 0.6) burst(v3.set(rand(-0.3, 0.3) * b.H, 0.1, rand(-0.2, 0.3) * b.H), 2, 3.2, 0x8a7a6a, 1.4)
    if (b.look.arrive) {
      const k = clamp(b.t / b.enterEnd, 0, 1)
      if (b.look.arrive === 'swoop') {
        y = (1 - ease(k)) * b.H * 1.5 // 위에서 날아 내려온다
        scale = 0.55 + 0.45 * ease(k)
      } else if (b.look.arrive === 'drop') y = (1 - k * k) * b.H * 1.7 // 위에서 쿵 떨어진다
      else scale = Math.max(0.02, ease(k) * (1 + 0.25 * Math.sin(k * Math.PI * 3) * (1 - k))) // 바닥에서 출렁이며 부풀어 오른다
    }
    if (b.t >= b.enterEnd) {
      b.mode = 'live'
      b.flash = 1
      b.flashCol = ctx.accent
      ctx.shake = 0.9
      startWave()
      burst(v3.set(0, b.H * 0.5, 0), 26, 6, ctx.accent)
      idle(b, 0.25)
      roar()
    }
  } else if (b.mode === 'down') {
    // 넘어진 뒤 빛 조각이 되어 흩어진다
    const k = clamp((b.t - b.downAt) / 0.5, 0, 1)
    seal = 0.3 * (1 - k)
    if (k > 0) {
      scale = 1 - k * k
      b.flash = Math.max(b.flash, k * 0.9)
      b.flashCol = ctx.accent
      if (!b.gone && Math.random() < 0.8) burst(v3.set(rand(-0.3, 0.3) * b.H, rand(0.1, 0.5) * b.H, rand(-0.1, 0.3) * b.H), 3, 4.5, ctx.accent, 1.8)
    }
    if (k >= 1 && !b.gone) {
      b.gone = true
      a.root.visible = false
      startWave()
    }
  } else if (b.mode === 'away') {
    const k = clamp(b.t / b.awayEnd, 0, 1)
    seal = 0.9 * Math.sin(k * Math.PI)
    if (b.look.arrive === 'swoop' || b.look.arrive === 'drop') y = k * k * b.H * 1.8 // 날아올라 사라진다
    else if (b.look.arrive) scale = Math.max(0.02, 1 - k * k)
    if (k >= 1) a.root.visible = false
  } else {
    // 살아 있을 때 — 맞으면 밀리고, 화나면 가끔 무기를 휘두른다
    if (!ctx.mood && ctx.rageMix > 0.6 && t - b.swingAt > 4.2 && act(b, b.look.attack, 1.2)) {
      b.swingAt = t
      b.lunge = 0
    }
    if (b.pop < 1) {
      b.pop = Math.min(1, b.pop + dt * 2.6)
      scale = ease(b.pop) * (1 + 0.12 * Math.sin(b.pop * Math.PI))
    }
    // 기술을 준비한다 — 몸이 커지며 떠오르고 마법진이 빠르게 빛난다
    if (ctx.castMix > 0.01) {
      scale *= 1 + ctx.castMix * (0.1 + 0.02 * Math.sin(t * 9))
      y = b.H * 0.05 * ctx.castMix
      seal = Math.max(seal, ctx.castMix * (0.75 + 0.25 * Math.sin(t * 9)))
      if (Math.random() < 0.5 * ctx.castMix) {
        const ang = rand(0, Math.PI * 2)
        burst(v3.set(Math.cos(ang) * b.H * 0.7, 0.05, Math.sin(ang) * b.H * 0.5), 1, 2.2, ctx.moodCol, 2.4)
      }
    }
    // 비틀거린다 — 머리 위로 별이 돈다
    if (ctx.grogMix > 0.5 && t - ctx.starAt > 0.16) {
      ctx.starAt = t
      const ang = t * 5
      burst(v3.set(Math.cos(ang) * b.H * 0.22, b.H * 1.02, Math.sin(ang) * b.H * 0.16 + g.position.z), 1, 0.9, 0xfde047, 0.5)
    }
  }
  b.pushV += (-b.push * 70 - b.pushV * 9) * dt
  b.push += b.pushV * dt
  b.tiltV += (-b.tilt * 60 - b.tiltV * 8) * dt
  b.tilt += b.tiltV * dt
  b.lunge += dt
  const lunge = b.lunge < 0.9 ? Math.sin((b.lunge / 0.9) * Math.PI) : 0
  g.position.set(0, y, b.push * 0.45 + lunge * Math.min(0.9, b.H * 0.2)) // 작은 보스는 카메라가 가까워서 조금만 다가온다
  const dizzy = ctx.grogMix
  g.rotation.set(b.push * 0.1 + dizzy * 0.2, Math.sin(t * 0.5) * 0.14 + dizzy * Math.sin(t * 2.2) * 0.3, b.tilt * 0.05 + dizzy * Math.sin(t * 3.1) * 0.16)
  g.scale.setScalar(scale)

  const R = b.H * 0.95
  ctx.seal.scale.set(R * 2, R * 2, 1)
  ctx.seal.material.opacity = seal
  ctx.shade.scale.setScalar(b.H * 0.42 * scale)
  ctx.shade.position.z = g.position.z
  ctx.shade.material.opacity = ctx.sun.castShadow || !a.root.visible ? 0 : 1
}

function fall(p, dt, floor) {
  p.vy += GRAVITY * dt
  p.x += p.vx * dt
  p.y += p.vy * dt
  p.z += p.vz * dt
  if (p.y < floor && p.vy < 0) {
    p.y = floor
    p.vy *= -0.38
    p.vx *= 0.6
    p.vz *= 0.6
    p.wx *= 0.5
    p.wy *= 0.5
    if (Math.abs(p.vy) < 0.5) p.vy = 0
  }
  p.rx += p.wx * dt
  p.ry += p.wy * dt
}
function stepDebris(dt) {
  let any = false
  ctx.debris.forEach((d, i) => {
    if (d.life <= 0) return
    any = true
    d.life -= dt
    if (d.life <= 0) return ctx.debrisMesh.setMatrixAt(i, HIDE.matrix)
    fall(d, dt, 0.1)
    tmp.position.set(d.x, d.y, d.z)
    tmp.rotation.set(d.rx, d.ry, 0)
    tmp.scale.setScalar(d.s * clamp(d.life / 0.35, 0, 1))
    tmp.updateMatrix()
    ctx.debrisMesh.setMatrixAt(i, tmp.matrix)
  })
  if (any) ctx.debrisMesh.instanceMatrix.needsUpdate = true
}
// 날아간 장비 — 바닥에 튕기다 작아져 사라진다
function stepFlung(dt) {
  if (!ctx.flung.length) return
  ctx.flung = ctx.flung.filter((f) => {
    f.life -= dt
    const o = f.obj
    if (f.life <= 0) {
      ctx.scene.remove(o)
      return false
    }
    f.vy += GRAVITY * dt
    o.position.x += f.vx * dt
    o.position.y += f.vy * dt
    o.position.z += f.vz * dt
    if (o.position.y < 0.3 && f.vy < 0) {
      o.position.y = 0.3
      f.vy *= -0.42
      f.vx *= 0.6
      f.vz *= 0.6
      f.wx *= 0.5
      f.wy *= 0.5
      f.wz *= 0.5
    }
    o.rotation.x += f.wx * dt
    o.rotation.y += f.wy * dt
    o.rotation.z += f.wz * dt
    o.scale.setScalar(f.r * clamp(f.life / 0.5, 0, 1))
    return true
  })
}
