// 보스전 그림 — 보스·캐릭터·무기·공격·화면 아이콘.
// 보스와 캐릭터는 3D 모델(KayKit, CC0)을 찍은 그림이고, 무기·아이콘은 Quaternius의 CC0 아이콘이다(scripts/raid-art/).
// 그림은 글자 크기(1em)에 맞춰 그린다 — 글줄 안에도 그대로 들어간다.
import { heroOf } from '../data/raidHeroes.js'
import { weaponById } from '../data/raidWeapons.js'
import { bossLookKey } from './looks.js'

const ART = import.meta.glob('../assets/raid/art/*.png', { eager: true, query: '?url', import: 'default' })
const urlOf = (name) => {
  const hit = Object.keys(ART).find((p) => p.endsWith(`/${name}.png`))
  return hit ? ART[hit] : null
}
// 예전에 만든 방에는 지금은 없는 보스 이름이 남아 있다 — 같은 단계의 보스 그림으로 대신한다
export const bossArtUrl = (boss) => (boss?.art ? urlOf(`boss-${boss.art}`) || urlOf(`boss-${bossLookKey(boss)}`) : null)
export const heroArtUrl = (p) => urlOf(`hero-${heroOf(p).art}`)
export const heroFaceUrl = (p) => urlOf(`face-${heroOf(p).art}`)
export const shotArtUrl = (hero) => urlOf(`shot-${hero?.shot}`)

// 그림 한 장. 그림이 없으면 그림 글자로 대신한다.
export function Pix({ src, fallback = '', scale = 1, className = '', style }) {
  if (!src) return <span className={className} style={style} aria-hidden="true">{fallback}</span>
  return <img src={src} alt="" draggable={false} className={`raid-pix ${className}`} style={{ width: `${scale}em`, height: `${scale}em`, ...style }} />
}
export const BossArt = ({ boss, ...rest }) => <Pix src={bossArtUrl(boss)} fallback={boss?.emoji || '💀'} {...rest} />
export const WeaponArt = ({ w, ...rest }) => <Pix src={w ? urlOf(w.art) : null} fallback="🗡️" {...rest} />
// 캐릭터 — 작은 자리에는 얼굴(가슴 위)을, full이면 온몸을 그린다
export const HeroArt = ({ p, full = false, ...rest }) => <Pix src={full ? heroArtUrl(p) : heroFaceUrl(p)} fallback={p?.avatar || heroOf(p).emoji} {...rest} />
// 화면 아이콘 — coin·star·heart·skull·crown·chest·chest-open·scroll·lock·key·gem·potion·book·gold·sword·bow·shield·staff
export const Ico = ({ name, scale = 1.15, ...rest }) => <Pix src={urlOf(`ico-${name}`)} scale={scale} {...rest} />
// 공격을 날릴 때 raidFx.flyEmoji에 넘기는 값 — 산 무기를 들고 있으면 그 무기의 공격이 날아간다
export function shotOf(hero, weaponId = null) {
  const w = weaponById(weaponId)
  return w ? { img: urlOf(w.shot), fly: w.fly } : { img: shotArtUrl(hero), fly: hero?.fly || 'spin' }
}
