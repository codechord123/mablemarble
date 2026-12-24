// 보스전 그림 — 보스·캐릭터·공격 모양. Dungeon Crawl Stone Soup의 CC0 타일(32×32)을 크게 키워 쓴다.
// 그림은 글자 크기(1em)에 맞춰 그린다 — 예전에 그림 글자가 있던 자리에 그대로 들어간다.
import { heroOf } from '../data/raidHeroes.js'
import { weaponById } from '../data/raidWeapons.js'

const ART = import.meta.glob('../assets/raid/art/*.png', { eager: true, query: '?url', import: 'default' })
const urlOf = (name) => {
  const hit = Object.keys(ART).find((p) => p.endsWith(`/${name}.png`))
  return hit ? ART[hit] : null
}
export const bossArtUrl = (boss) => (boss?.art ? urlOf(`boss-${boss.art}`) : null)
export const heroArtUrl = (p) => urlOf(`hero-${heroOf(p).art}`)
export const shotArtUrl = (hero) => urlOf(`shot-${hero?.shot}`)

// 그림 한 장. 그림이 없으면(예전에 만든 방) 그림 글자로 대신한다.
export function Pix({ src, fallback = '', scale = 1, className = '', style }) {
  if (!src) return <span className={className} style={style} aria-hidden="true">{fallback}</span>
  return <img src={src} alt="" draggable={false} className={`raid-pix ${className}`} style={{ width: `${scale}em`, height: `${scale}em`, ...style }} />
}
export const BossArt = ({ boss, ...rest }) => <Pix src={bossArtUrl(boss)} fallback={boss?.emoji || '🐉'} {...rest} />
export const WeaponArt = ({ w, ...rest }) => <Pix src={w ? urlOf(w.art) : null} fallback="🗡️" {...rest} />
export const HeroArt = ({ p, ...rest }) => <Pix src={heroArtUrl(p)} fallback={p?.avatar || heroOf(p).emoji} {...rest} />
// 공격을 날릴 때 raidFx.flyEmoji에 넘기는 값 — 산 무기를 들고 있으면 그 무기의 공격이 날아간다
export function shotOf(hero, weaponId = null) {
  const w = weaponById(weaponId)
  return w ? { img: urlOf(w.shot), fly: w.fly } : { img: shotArtUrl(hero), fly: hero?.fly || 'spin' }
}
