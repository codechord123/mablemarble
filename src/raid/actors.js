// 보스전 3D 캐릭터 — KayKit 모델로 캐릭터 한 명을 조립한다.
// 몸(body-*.glb)과 동작(rig.glb)은 따로 있다. 모든 캐릭터가 같은 뼈대를 써서 동작을 함께 쓴다.
// 생김새(look)는 raid/looks.js에 적는다 — 어떤 몸에, 무엇을 들고, 어떤 색으로 칠할지.
import { AnimationMixer, Box3, CanvasTexture, CatmullRomCurve3, Color, ConeGeometry, Group, LoopOnce, LoopRepeat, Mesh, MeshStandardMaterial, SRGBColorSpace, SphereGeometry, TorusGeometry, TubeGeometry, Vector3 } from 'three'
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js'
import { MeshoptDecoder } from 'three/examples/jsm/libs/meshopt_decoder.module.js'
import { clone as cloneRig } from 'three/examples/jsm/utils/SkeletonUtils.js'

const FILES = import.meta.glob('../assets/raid/models/*.glb', { eager: true, query: '?url', import: 'default' })
const urlOf = (name) => FILES[`../assets/raid/models/${name}.glb`]
const loader = new GLTFLoader().setMeshoptDecoder(MeshoptDecoder)
const files = new Map()
// 모델 파일 하나 — 한 번 받은 것은 다시 받지 않는다
export function loadModel(name) {
  if (!files.has(name)) {
    const url = urlOf(name)
    const job = url ? loader.loadAsync(url) : Promise.reject(new Error(`모델이 없어요: ${name}`))
    files.set(name, job)
    job.catch(() => files.delete(name))
  }
  return files.get(name)
}

// ─── 색 칠하기 ───
// 모델의 그림(texture)은 색 띠를 모아 둔 팔레트다. 규칙에 맞는 색만 바꿔서 같은 몸으로 다른 캐릭터를 만든다.
// 규칙: { h: [부터, 까지](색상 0~360, 부터 > 까지면 0을 지나 한 바퀴), s: [..], v: [..](0~1) → to(색상을 이 값으로) · turn(색상을 이만큼 돌림) · sat·val(곱) · tint('#색'과 섞음, k 비율) }
// 위에서부터 처음 맞는 규칙 하나만 쓴다.
function toHsv(r, g, b) {
  const max = Math.max(r, g, b)
  const min = Math.min(r, g, b)
  const d = max - min
  let h = 0
  if (d) {
    if (max === r) h = ((g - b) / d) % 6
    else if (max === g) h = (b - r) / d + 2
    else h = (r - g) / d + 4
    h *= 60
    if (h < 0) h += 360
  }
  return [h, max ? d / max : 0, max / 255]
}
function toRgb(h, s, v) {
  const c = v * s
  const x = c * (1 - Math.abs(((h / 60) % 2) - 1))
  const m = v - c
  const [r, g, b] = h < 60 ? [c, x, 0] : h < 120 ? [x, c, 0] : h < 180 ? [0, c, x] : h < 240 ? [0, x, c] : h < 300 ? [x, 0, c] : [c, 0, x]
  return [(r + m) * 255, (g + m) * 255, (b + m) * 255]
}
const inRange = (v, r) => !r || (r[0] <= r[1] ? v >= r[0] && v <= r[1] : v >= r[0] || v <= r[1])
const tintCol = new Color()
function paintPixels(data, rules) {
  const tints = rules.map((r) => (r.tint ? tintCol.set(r.tint).convertLinearToSRGB().toArray().map((c) => c * 255) : null))
  for (let i = 0; i < data.length; i += 4) {
    const [h, s, v] = toHsv(data[i], data[i + 1], data[i + 2])
    const n = rules.findIndex((r) => inRange(h, r.h) && inRange(s, r.s) && inRange(v, r.v))
    if (n < 0) continue
    const r = rules[n]
    const hh = (((r.to ?? h + (r.turn || 0)) % 360) + 360) % 360
    let rgb = toRgb(hh, Math.min(1, s * (r.sat ?? 1) + (r.addSat || 0)), Math.min(1, v * (r.val ?? 1)))
    if (tints[n]) {
      const k = r.k ?? 0.5
      rgb = rgb.map((c, j) => c * (1 - k) + (tints[n][j] * (r.keep ? v : 1)) * k)
    }
    data[i] = rgb[0]
    data[i + 1] = rgb[1]
    data[i + 2] = rgb[2]
  }
}
const painted = new Map()
function paintedMap(map, rules, key) {
  if (painted.has(key)) return painted.get(key)
  const size = 256 // 팔레트 그림이라 작아도 똑같이 보인다
  const c = document.createElement('canvas')
  c.width = c.height = size
  const g = c.getContext('2d', { willReadFrequently: true })
  g.drawImage(map.image, 0, 0, size, size)
  const img = g.getImageData(0, 0, size, size)
  paintPixels(img.data, rules)
  g.putImageData(img, 0, 0)
  const tex = new CanvasTexture(c)
  tex.flipY = map.flipY
  tex.colorSpace = SRGBColorSpace
  tex.wrapS = map.wrapS
  tex.wrapT = map.wrapT
  tex.magFilter = map.magFilter
  tex.minFilter = map.minFilter
  tex.generateMipmaps = map.generateMipmaps
  painted.set(key, tex)
  return tex
}

// ─── 장식 ───
function shapeOf(x) {
  const [r = 0.2, h = 0.4] = x.size || []
  if (x.kind === 'cone') return new ConeGeometry(r, h, x.sides || 4)
  if (x.kind === 'ball') return new SphereGeometry(r, 8, 6)
  if (x.kind === 'ring') return new TorusGeometry(r, h, 5, 14)
  // 꼬리 — 위로 휘어 올라간다
  const path = new CatmullRomCurve3([new Vector3(0, 0, 0), new Vector3(0, -0.06, -0.3), new Vector3(0, 0.18, -0.52), new Vector3(0.05, 0.52, -0.5), new Vector3(0.12, 0.72, -0.36)])
  return new TubeGeometry(path, 10, 0.07, 5, false)
}
function extrasOf(look) {
  const list = [...(look.extras || [])]
  if (look.crown) {
    list.push({ on: 'head', kind: 'ring', at: [0, 1.2, 0], turn: [Math.PI / 2, 0, 0], size: [0.36, 0.06], color: look.crown, glow: true })
    for (let i = 0; i < 6; i++) {
      const a = (i / 6) * Math.PI * 2
      list.push({ on: 'head', kind: 'cone', at: [Math.cos(a) * 0.36, 1.36, Math.sin(a) * 0.36], size: [0.08, 0.3], color: look.crown, glow: true })
    }
  }
  return list
}

// ─── 조립 ───
const box = new Box3()
const size = new Vector3()

// look: { body, parts[보일 장비 이름], hide[숨길 몸 조각], right·left(손에 쥘 해골 무기), paint[색 규칙], eye('#색' — 빛나는 눈), scale, idle·attack·hurt·die·enter(동작 이름) }
// 돌려주는 것: { root(발이 y=0에 오는 Group), height, mixer, play(), still(), flash(), setEye(), drop(), dispose() }
export async function makeActor(look) {
  const [body, rig, props] = await Promise.all([loadModel(`body-${look.body}`), loadModel('rig'), look.right || look.left ? loadModel('props') : null])
  const inner = cloneRig(body.scene)
  const root = new Group()
  root.add(inner)
  const bones = {}
  const gear = {} // 떼어 낼 수 있는 장비(투구·방패·무기)
  const mats = []
  const eyes = []
  const show = new Set(look.parts || [])
  const hide = new Set(look.hide || [])
  const paintKey = look.paint ? `${look.body}:${JSON.stringify(look.paint)}` : ''
  inner.traverse((o) => {
    if (o.isBone) bones[o.name] = o
    else if (o.parent?.isBone) {
      o.visible = show.has(o.name)
      if (o.visible) gear[o.name] = o
    } else if (hide.has(o.name)) o.visible = false
  })
  const own = new Map()
  const prep = (o) => {
    if (!o.isMesh) return
    o.frustumCulled = false // 뼈대로 움직이는 몸은 테두리 상자가 맞지 않아 화면 밖으로 잘못 걸러진다
    o.castShadow = true
    const src = o.material
    if (!own.has(src)) {
      const m = src.clone()
      if (/glow/i.test(src.name)) {
        if (look.eye) m.emissive = new Color(look.eye)
        m.color = new Color(0x000000)
        m.emissiveIntensity = 2.4
        m.toneMapped = false
        eyes.push(m)
      } else {
        if (m.map && look.paint) m.map = paintedMap(m.map, look.paint, paintKey)
        m.metalness = 0
        m.roughness = look.rough ?? 0.72
        m.emissive = new Color(0x000000)
        mats.push(m)
      }
      own.set(src, m)
    }
    o.material = own.get(src)
  }
  inner.traverse(prep)
  // 해골 무기는 따로 있는 파일에서 가져와 손에 쥐여 준다
  const hold = (hand, name) => {
    const src = name && props?.scene.getObjectByName(`pc_${name}`)
    const slot = bones[`handslot${hand}`]
    if (!src || !slot) return
    const item = src.clone()
    item.name = hand === 'r' ? 'right' : 'left'
    item.traverse(prep)
    slot.add(item)
    gear[item.name] = item
  }
  hold('r', look.right)
  hold('l', look.left)
  // 덧붙이는 장식 — 고양이 귀·꼬리, 왕관
  for (const x of extrasOf(look)) {
    const bone = bones[x.on]
    if (!bone) continue
    const m = new MeshStandardMaterial({ color: x.color, roughness: 0.7, metalness: 0, flatShading: true, emissive: x.glow ? new Color(x.color) : new Color(0x000000), emissiveIntensity: x.glow ? 0.6 : 1 })
    if (!x.glow) mats.push(m)
    const mesh = new Mesh(shapeOf(x), m)
    mesh.position.fromArray(x.at || [0, 0, 0])
    mesh.rotation.fromArray(x.turn || [0, 0, 0])
    mesh.castShadow = true
    mesh.frustumCulled = false
    bone.add(mesh)
  }

  const mixer = new AnimationMixer(inner)
  const clip = (name) => rig.animations.find((a) => a.name === name) || null
  let now = null
  // 동작 하나를 튼다. loop가 아니면 한 번 하고 then()을 부른다(멈춘 자세로 남는다)
  function play(name, { loop = true, fade = 0.18, speed = 1, then = null, hold: stay = false } = {}) {
    const c = clip(name)
    if (!c) return void then?.()
    const act = mixer.clipAction(c)
    act.reset()
    act.setLoop(loop ? LoopRepeat : LoopOnce, loop ? Infinity : 1)
    act.clampWhenFinished = !loop
    act.timeScale = speed
    if (now && now !== act) act.crossFadeFrom(now, fade, false)
    act.play()
    now = act
    if (!loop) {
      const done = (e) => {
        if (e.action !== act) return
        mixer.removeEventListener('finished', done)
        if (!stay && now === act) now = act
        then?.()
      }
      mixer.addEventListener('finished', done)
    }
    return act
  }
  // 한 동작의 한 순간으로 멈춘다 — 그림을 뽑을 때
  function still(name, t = 0) {
    mixer.stopAllAction()
    const c = clip(name)
    if (!c) return
    const act = mixer.clipAction(c)
    act.play()
    act.paused = true
    act.time = Math.min(t, c.duration - 0.001)
    mixer.update(0)
  }
  root.scale.setScalar(look.scale || 1)
  still(look.idle || 'Idle', 0)
  root.updateMatrixWorld(true)
  // 지금 자세의 테두리 상자 — 보이는 조각만, 뼈대가 움직인 자리로 잰다
  const seen = (o) => {
    for (let p = o; p && p !== root.parent; p = p.parent) if (!p.visible) return false
    return true
  }
  const bounds = (out = new Box3()) => {
    root.updateMatrixWorld(true)
    out.makeEmpty()
    inner.traverse((o) => {
      if (!o.isMesh || !seen(o)) return
      o.skeleton?.update()
      out.expandByObject(o, true)
    })
    return out
  }
  bounds(box)
  box.getSize(size)
  mixer.stopAllAction()
  now = null

  let lit = 0
  return {
    root, look, bones, gear, mixer, play, still, bounds,
    height: size.y,
    clipTime: (name) => clip(name)?.duration || 0,
    // 맞았을 때 하얗게 번쩍 — k: 0~1
    flash(k, color = 0xffffff) {
      if (k === lit) return
      lit = k
      for (const m of mats) m.emissive.set(color).multiplyScalar(k * 0.9)
    },
    setEye(color, power = 2.4) {
      for (const m of eyes) {
        m.emissive.set(color)
        m.emissiveIntensity = power
      }
    },
    // 장비 하나를 떼어 낸다 — 떨어뜨린 자리(세계 좌표)를 돌려준다
    drop(name) {
      const o = gear[name]
      if (!o?.visible) return null
      o.visible = false
      return o.getWorldPosition(new Vector3())
    },
    fade(k) {
      for (const m of [...mats, ...eyes]) {
        m.transparent = k < 1
        m.opacity = k
      }
    },
    dispose() {
      mixer.stopAllAction()
      for (const m of [...mats, ...eyes]) m.dispose()
    },
  }
}
