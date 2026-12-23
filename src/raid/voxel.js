// 픽셀 그림 → 블록 모델 (화면과 상관없는 순수 함수)
// 32×32 보스 그림의 점 하나하나를 정육면체로 세운다. 몸통 가운데는 두껍고 날개·발톱 끝은 얇아서 옆에서 봐도 입체로 보인다.
import { seededRandom } from '../utils/worksheet.js'

// 검은 점이 몸의 일부인 그림 — 지우지 않고 어두운 보랏빛 블록으로 남긴다
const KEEP_BLACK = new Set(['shadow_fiend', 'kraken', 'cursed_skull'])
// 바닥에 서지 않고 떠 있는 보스
const FLOATING = new Set(['cursed_skull', 'evil_eye', 'shadow_fiend', 'quicksilver_dragon', 'ice_fiend'])
export const isFloating = (art) => FLOATING.has(art)

const N4 = [[1, 0], [-1, 0], [0, 1], [0, -1]]
const N8 = [...N4, [1, 1], [1, -1], [-1, 1], [-1, -1]]

// 그림에서 몸이 되는 점만 남긴다.
// 이 그림들은 바깥에 새까만 테두리와 발밑 그림자가 그려져 있다 — 입체로 세우면 검은 판자처럼 보여서, 바깥과 이어진 새까만 점을 지운다.
// rgba: 길이 w*h*4. 돌려주는 것: 길이 w*h의 배열 — 비었으면 null, 아니면 [r, g, b]
export function solidPixels(rgba, w, h, { keepBlack = false } = {}) {
  const at = (x, y) => (y * w + x) * 4
  const inside = (x, y) => x >= 0 && y >= 0 && x < w && y < h
  const alpha = (x, y) => rgba[at(x, y) + 3]
  const black = (x, y) => alpha(x, y) >= 128 && rgba[at(x, y)] + rgba[at(x, y) + 1] + rgba[at(x, y) + 2] === 0
  const gone = new Uint8Array(w * h)
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) if (alpha(x, y) < 128) gone[y * w + x] = 1 // 흐릿한 점(빛 번짐)도 뺀다
  const queue = []
  const push = (x, y) => {
    if (!inside(x, y) || gone[y * w + x] || !black(x, y)) return
    gone[y * w + x] = 1
    queue.push([x, y])
  }
  // 떠 있는 보스의 바닥 그림자처럼 몸과 떨어진 새까만 덩어리는 keepBlack이어도 지운다
  if (keepBlack) {
    for (const part of islands(gone, w, h)) if (part.every(([x, y]) => black(x, y))) for (const [x, y] of part) gone[y * w + x] = 1
  } else {
    for (let y = 0; y < h; y++) {
      for (let x = 0; x < w; x++) {
        if (x === 0 || y === 0 || x === w - 1 || y === h - 1 || N4.some(([dx, dy]) => gone[(y + dy) * w + x + dx])) push(x, y)
      }
    }
    while (queue.length) {
      const [x, y] = queue.pop()
      for (const [dx, dy] of N4) push(x + dx, y + dy)
    }
  }
  // 몸에서 떨어져 나온 부스러기(3점 이하)는 허공에 떠 보이니 뺀다
  for (const part of islands(gone, w, h)) if (part.length <= 3) for (const [x, y] of part) gone[y * w + x] = 1
  const out = new Array(w * h).fill(null)
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      if (gone[y * w + x]) continue
      const i = at(x, y)
      out[y * w + x] = black(x, y) ? [26, 16, 44] : [rgba[i], rgba[i + 1], rgba[i + 2]]
    }
  }
  return out
}

// 이어진 덩어리들(대각선도 이어진 것으로)
function islands(gone, w, h) {
  const seen = new Uint8Array(w * h)
  const out = []
  for (let s = 0; s < w * h; s++) {
    if (gone[s] || seen[s]) continue
    const part = []
    const stack = [s]
    seen[s] = 1
    while (stack.length) {
      const c = stack.pop()
      const x = c % w
      const y = (c - x) / w
      part.push([x, y])
      for (const [dx, dy] of N8) {
        const nx = x + dx
        const ny = y + dy
        const n = ny * w + nx
        if (nx < 0 || ny < 0 || nx >= w || ny >= h || gone[n] || seen[n]) continue
        seen[n] = 1
        stack.push(n)
      }
    }
    out.push(part)
  }
  return out
}

// 점마다 가장자리까지의 거리(가장자리 점이 1)
export function edgeDistance(cells, w, h) {
  const d = new Float32Array(w * h).fill(Infinity)
  const get = (x, y) => (x < 0 || y < 0 || x >= w || y >= h ? 0 : d[y * w + x])
  for (let i = 0; i < w * h; i++) if (!cells[i]) d[i] = 0
  const relax = (x, y, list) => {
    const i = y * w + x
    if (!cells[i]) return
    for (const [dx, dy, c] of list) d[i] = Math.min(d[i], get(x + dx, y + dy) + c)
  }
  const A = [[-1, 0, 1], [0, -1, 1], [-1, -1, 1.41], [1, -1, 1.41]]
  const B = A.map(([x, y, c]) => [-x, -y, c])
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) relax(x, y, A)
  // 오른쪽·아래에 빈 점이 없는 곳(그림 끝)도 가장자리다
  for (let y = h - 1; y >= 0; y--) for (let x = w - 1; x >= 0; x--) relax(x, y, B)
  return d
}

const saturation = ([r, g, b]) => {
  const max = Math.max(r, g, b)
  return max ? (max - Math.min(r, g, b)) / max : 0
}

// 보스의 대표 색 — 무대 조명과 불꽃에 쓴다. 진하고 밝은 점일수록 크게 친다.
export function accentOf(cells) {
  let r = 0
  let g = 0
  let b = 0
  let n = 0
  for (const c of cells) {
    if (!c) continue
    const k = saturation(c) ** 2 * (Math.max(...c) / 255) ** 2
    r += c[0] * k
    g += c[1] * k
    b += c[2] * k
    n += k
  }
  if (n < 2) return [168, 130, 255] // 회색 보스는 보랏빛
  const top = Math.max(r, g, b) / 255
  return [r, g, b].map((v) => Math.round(v / top))
}

// 블록 모델 만들기.
// 돌려주는 것: { blocks: [{ x, y, z, c: [r,g,b], p(점 번호) }], order(떨어져 나갈 점 차례), width, height, accent, floating }
// 좌표는 블록 한 칸이 1. x는 가운데가 0, y는 맨 아래가 0, z는 가운데가 0(+z가 앞).
export function buildVoxels(rgba, w, h, art = '') {
  const cells = solidPixels(rgba, w, h, { keepBlack: KEEP_BLACK.has(art) })
  const dist = edgeDistance(cells, w, h)
  let x0 = w
  let x1 = -1
  let y0 = h
  let y1 = -1
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      if (!cells[y * w + x]) continue
      x0 = Math.min(x0, x)
      x1 = Math.max(x1, x)
      y0 = Math.min(y0, y)
      y1 = Math.max(y1, y)
    }
  }
  const blocks = []
  const cx = (x0 + x1) / 2
  for (let y = y0; y <= y1; y++) {
    for (let x = x0; x <= x1; x++) {
      const p = y * w + x
      const c = cells[p]
      if (!c) continue
      const half = depthOf(dist[p])
      for (let z = -half; z <= half; z++) blocks.push({ x: x - cx, y: y1 - y, z, c, p })
    }
  }
  return {
    blocks,
    order: chipOrder(cells, w, h),
    width: x1 - x0 + 1,
    height: y1 - y0 + 1,
    accent: accentOf(cells),
    floating: isFloating(art),
  }
}
// 가장자리에서 d만큼 안쪽인 점의 두께(가운데에서 앞뒤로 몇 칸) — 가장자리는 얇고 몸통은 둥글게 두꺼워진다
export const depthOf = (d) => Math.min(5, Math.max(0, Math.round(1.75 * Math.sqrt(Math.max(0, d - 0.6)))))

// 보스가 맞을수록 떨어져 나갈 점의 차례 — 늘 바깥쪽부터 갉아 먹듯이, 몸에서 떨어진 조각이 허공에 남지 않게.
export function chipOrder(cells, w, h, share = 0.3) {
  const left = new Set()
  cells.forEach((c, i) => c && left.add(i))
  const total = left.size
  const rnd = seededRandom(total * 31 + 7)
  const open = (i) => {
    const x = i % w
    const y = (i - x) / w
    let n = 0
    for (const [dx, dy] of N8) {
      const nx = x + dx
      const ny = y + dy
      if (nx < 0 || ny < 0 || nx >= w || ny >= h || !left.has(ny * w + nx)) n++
    }
    return n
  }
  const out = []
  while (out.length < total * share) {
    const edge = [...left].filter((i) => open(i) >= 3)
    if (!edge.length) break
    // 가장 많이 드러난 점(귀퉁이)부터, 비슷하면 아무거나
    const pick = edge.map((i) => ({ i, s: open(i) + rnd() * 3 })).sort((a, b) => b.s - a.s).slice(0, 6)
    for (const { i } of pick) {
      left.delete(i)
      out.push(i)
    }
  }
  return out
}
