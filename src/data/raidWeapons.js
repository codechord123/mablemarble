// 보스전 무기 — 문제를 맞혀 모은 포인트로 산다. 직업마다 3단계.
// 힘: 'n번 맞힐 때마다 공격 +1'. 가장 좋은 무기도 피해가 30%를 넘게 늘지 않게 했다 — 차이가 크면 잘하는 친구만 보스를 잡고 나머지는 구경하게 된다.
// 값: 한 판(15분)에 보통 25~35점을 모은다. 첫 무기는 첫 판에, 가장 좋은 무기는 여러 판을 모아야 산다.
// id는 학생 계정에 저장된다 — 이미 있는 id의 뜻(직업·단계)을 바꾸지 않는다.
// art: 상점·캐릭터 옆에 보이는 그림(src/assets/raid/art/arm-*.png)
// bolt: 날아가는 그림이 따로 있으면 그 모양(raidHeroes.js의 fly와 같다). 없으면 무기가 빙글빙글 날아간다
import { heroById } from './raidHeroes.js'

export const WEAPON_TIERS = [
  { price: 15, every: 5 },
  { price: 40, every: 3 },
  { price: 90, every: 2 },
]
const NAMES = {
  knight: [['강철 검'], ['불꽃 검'], ['용 사냥꾼의 검']],
  mage: [['별빛 지팡이', 'spin'], ['소용돌이 지팡이', 'spin'], ['대마법사의 지팡이', 'pulse']],
  archer: [['은빛 활', 'aim'], ['숲의 활', 'aim'], ['폭풍의 활', 'aim']],
  rogue: [['강철 단검'], ['맹독 단검'], ['그림자 쌍칼']],
  paladin: [['은빛 대검'], ['축복의 검'], ['태양의 철퇴']],
  frost: [['서리 지팡이', 'aim'], ['얼음 창', 'aim'], ['영원한 겨울의 검', 'pulse']],
  flame: [['횃불 지팡이', 'pulse'], ['용암 지팡이', 'spin'], ['불사조 지팡이', 'pulse']],
  water: [['물결 삼지창', 'pulse'], ['깊은 바다의 지팡이', 'pulse'], ['바다 왕의 삼지창', 'spin']],
  dwarf: [['강철 도끼'], ['쌍날 도끼'], ['용암 도끼']],
  cat: [['달빛 목걸이', 'spin'], ['고양이 눈 목걸이', 'pulse'], ['밤하늘 목걸이', 'pulse']],
}
export const WEAPONS = Object.entries(NAMES).flatMap(([hero, list]) =>
  list.map(([name, bolt], i) => {
    const id = `${hero}${i + 1}`
    return { id, hero, tier: i + 1, name, ...WEAPON_TIERS[i], art: `arm-${id}`, shot: bolt ? `bolt-${id}` : `arm-${id}`, fly: bolt || 'spin' }
  }),
)
const BY_ID = new Map(WEAPONS.map((w) => [w.id, w]))
export const weaponById = (id) => BY_ID.get(id) || null
export const weaponsOf = (heroId) => WEAPONS.filter((w) => w.hero === heroById(heroId)?.id)
// 가진 무기 가운데 그 직업의 가장 좋은 것 — 따로 고르지 않아도 저절로 든다
export const bestWeapon = (own, heroId) => weaponsOf(heroId).filter((w) => (own || []).includes(w.id)).pop() || null
export const powerText = (w) => `${w.every}번 맞힐 때마다 공격 +1`
// '강철 검을' · '용암 도끼를'
export function withEul(name) {
  const c = name.charCodeAt(name.length - 1) - 0xac00
  return `${name}${c >= 0 && c < 11172 && c % 28 ? '을' : '를'}`
}
