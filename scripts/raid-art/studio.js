// 보스전 2D 그림 뽑기 — 개발 서버에서만 여는 쪽(게임에는 들어가지 않는다).
// 게임과 같은 3D 캐릭터(raid/actors.js·looks.js)를 사진 찍듯 그려 투명 PNG로 돌려준다. 쓰는 법은 README.md.
import { ACESFilmicToneMapping, Box3, BoxGeometry, CircleGeometry, ConeGeometry, CylinderGeometry, Group, MeshStandardMaterial, OctahedronGeometry, DirectionalLight, HemisphereLight, Mesh, MeshBasicMaterial, PerspectiveCamera, Scene, Vector3, WebGLRenderer, CanvasTexture } from 'three'
import { makeActor } from '/src/raid/actors.js'
import { BOSS_LOOKS, HERO_LOOKS, TIER_SCALE } from '/src/raid/looks.js'

const renderer = new WebGLRenderer({ antialias: true, alpha: true, preserveDrawingBuffer: true })
renderer.toneMapping = ACESFilmicToneMapping
renderer.toneMappingExposure = 1.15
renderer.setClearColor(0x000000, 0)

function blob() {
  const c = document.createElement('canvas')
  c.width = c.height = 128
  const g = c.getContext('2d')
  const grad = g.createRadialGradient(64, 64, 4, 64, 64, 62)
  grad.addColorStop(0, 'rgba(0,0,0,0.55)')
  grad.addColorStop(1, 'rgba(0,0,0,0)')
  g.fillStyle = grad
  g.fillRect(0, 0, 128, 128)
  return new CanvasTexture(c)
}
const shadowTex = blob()

// look 하나를 그린다. size: 한 변(px) · yaw: 몸을 돌린 각도 · clip/t: 자세 · crop: 'body'(온몸) | 'face'(얼굴과 어깨)
async function shoot(look, { size = 512, yaw = -0.45, clip = null, t = 0.3, crop = 'body', shadow = true, pitch = 0.12, pad = 1.08, rim = '#9db8ff', fixed = 0 } = {}) {
  const actor = await makeActor({ ...look, scale: 1 })
  actor.root.rotation.y = yaw
  actor.still(clip || look.idle || 'Idle', t)
  const scene = new Scene()
  scene.add(new HemisphereLight(0xffffff, 0x4b4270, 1.5))
  const key = new DirectionalLight(0xfff3df, 3.1)
  key.position.set(-2.5, 5, 6)
  const back = new DirectionalLight(rim, 2.6)
  back.position.set(3.5, 3, -5)
  scene.add(key, back, actor.root)
  const box = actor.bounds()
  const c = box.getCenter(new Vector3())
  const s = box.getSize(new Vector3())
  if (shadow && crop === 'body') {
    const m = new Mesh(new CircleGeometry(1.25, 24), new MeshBasicMaterial({ map: shadowTex, transparent: true, depthWrite: false }))
    m.rotation.x = -Math.PI / 2
    m.position.set(c.x, 0.01, c.z)
    scene.add(m)
  }
  const fov = 20
  const cam = new PerspectiveCamera(fov, 1, 0.1, 100)
  let target = c
  let span = Math.max(s.y, s.x) * pad
  if (crop === 'face') {
    const head = actor.bones.head.getWorldPosition(new Vector3())
    target = new Vector3(head.x, head.y + 0.55, head.z)
    span = 2.3
  }
  if (fixed) {
    target = new Vector3(0, fixed / 2 - 0.15, 0)
    span = fixed
  }
  window.lastHeight = s.y
  const dist = span / 2 / Math.tan((fov * Math.PI) / 360)
  cam.position.set(target.x, target.y + dist * Math.sin(pitch), target.z + dist * Math.cos(pitch))
  cam.lookAt(target)
  renderer.setPixelRatio(1)
  renderer.setSize(size, size, false)
  renderer.render(scene, cam)
  const url = renderer.domElement.toDataURL('image/png')
  actor.dispose()
  return url
}
window.shoot = shoot

// ─── 무기 하나만 찍기 ───
function frame(obj, size, turn) {
  const holder = new Group()
  holder.add(obj)
  holder.rotation.set(...turn)
  const scene = new Scene()
  scene.add(new HemisphereLight(0xffffff, 0x4b4270, 1.6))
  const key = new DirectionalLight(0xfff3df, 3)
  key.position.set(-2.5, 5, 6)
  const back = new DirectionalLight(0x9db8ff, 2.2)
  back.position.set(3.5, 3, -5)
  scene.add(key, back, holder)
  holder.updateMatrixWorld(true)
  const box = new Box3().setFromObject(holder)
  const c = box.getCenter(new Vector3())
  const s = box.getSize(new Vector3())
  const fov = 18
  const cam = new PerspectiveCamera(fov, 1, 0.1, 100)
  const dist = (Math.max(s.x, s.y) * 1.06) / 2 / Math.tan((fov * Math.PI) / 360)
  cam.position.set(c.x, c.y, c.z + dist)
  cam.lookAt(c)
  renderer.setPixelRatio(1)
  renderer.setSize(size, size, false)
  renderer.render(scene, cam)
  return renderer.domElement.toDataURL('image/png')
}
// 캐릭터가 들고 있는 무기(몸 모델 안의 조각)
window.shootPart = async ({ body, part, paint }, { size = 512, turn = [0.25, 0.5, -0.75] } = {}) => {
  const actor = await makeActor({ body, parts: [part], paint })
  const o = actor.gear[part]
  o.removeFromParent()
  o.position.set(0, 0, 0)
  o.rotation.set(0, 0, 0)
  o.scale.setScalar(1)
  return frame(o, size, turn)
}
// 모델이 없는 무기는 도형으로 만든다 — 삼지창·창
const solid = (color, glow = 0) => new MeshStandardMaterial({ color, roughness: 0.55, metalness: 0, flatShading: true, emissive: color, emissiveIntensity: glow })
function pole(wood, len = 1.7) {
  const g = new Group()
  const shaft = new Mesh(new CylinderGeometry(0.055, 0.06, len, 6), solid(wood))
  g.add(shaft)
  for (const y of [-0.5, -0.15]) {
    const wrap = new Mesh(new CylinderGeometry(0.075, 0.075, 0.1, 6), solid('#3b2a2a'))
    wrap.position.y = y
    g.add(wrap)
  }
  return g
}
window.shootTrident = ({ metal = '#c9d4e8', wood = '#6a4a3a', gem = '#3fb6ff', glow = 0 }, opts = {}) => {
  const g = pole(wood)
  const top = 0.85
  const bar = new Mesh(new BoxGeometry(0.9, 0.11, 0.11), solid(metal, glow))
  bar.position.y = top
  g.add(bar)
  for (const [x, h] of [[-0.4, 0.62], [0, 0.9], [0.4, 0.62]]) {
    const stem = new Mesh(new BoxGeometry(0.1, h * 0.55, 0.1), solid(metal, glow))
    stem.position.set(x, top + h * 0.275, 0)
    const tip = new Mesh(new ConeGeometry(0.13, h * 0.55, 4), solid(metal, glow))
    tip.position.set(x, top + h * 0.82, 0)
    g.add(stem, tip)
  }
  const jewel = new Mesh(new OctahedronGeometry(0.16), solid(gem, 0.5))
  jewel.position.y = top - 0.2
  g.add(jewel)
  return frame(g, opts.size || 512, opts.turn || [0.15, 0.35, -0.78])
}
window.shootSpear = ({ metal = '#bfe9ff', wood = '#5a6a8a', glow = 0.25 }, opts = {}) => {
  const g = pole(wood)
  const head = new Mesh(new OctahedronGeometry(0.28), solid(metal, glow))
  head.scale.set(0.8, 2.4, 0.45)
  head.position.y = 1.35
  const guard = new Mesh(new BoxGeometry(0.56, 0.09, 0.12), solid(metal, glow))
  guard.position.y = 0.82
  g.add(head, guard)
  return frame(g, opts.size || 512, opts.turn || [0.15, 0.35, -0.78])
}
window.shootHero = (id, opts) => shoot(HERO_LOOKS[id], opts)
window.shootBoss = (art, opts) => shoot(BOSS_LOOKS[art], opts)
window.LOOKS = { HERO_LOOKS, BOSS_LOOKS, TIER_SCALE }
window.ready = true
