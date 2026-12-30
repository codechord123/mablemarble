// 보스전 그림 — 보스·캐릭터·무기·공격·화면 아이콘.
// 보스와 캐릭터는 3D 모델(KayKit, CC0)을 찍은 그림이고, 무기·아이콘은 Quaternius의 CC0 아이콘이다(scripts/raid-art/).
// 그림은 글자 크기(1em)에 맞춰 그린다 — 글줄 안에도 그대로 들어간다.
import { useState } from 'react'
import { heroOf } from '../data/raidHeroes.js'
import { weaponById } from '../data/raidWeapons.js'
import { bossLookKey } from './looks.js'

import roomUrl from '../assets/raid/art/room.webp?url'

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
// 받다가 실패하면(교실 와이파이가 끊겼을 때) 조금 뒤에 두 번까지 다시 받아 보고, 그래도 안 되면 그림 글자로 — 빈칸으로 남지 않게.
const RETRY = 2
export function Pix({ src, fallback = '', scale = 1, className = '', style }) {
  const [fail, setFail] = useState({ src, n: 0 })
  const n = fail.src === src ? fail.n : 0
  if (!src || n > RETRY) return <span className={className} style={style} aria-hidden="true" data-pix-fallback={src ? '' : undefined}>{fallback}</span>
  const again = () => setTimeout(() => setFail((f) => ({ src, n: (f.src === src ? f.n : 0) + 1 })), 700 * (n + 1))
  return <img key={n} src={n ? `${src}${src.includes('?') ? '&' : '?'}again=${n}` : src} alt="" draggable={false} onError={again} className={`raid-pix ${className}`} style={{ width: `${scale}em`, height: `${scale}em`, ...style }} />
}
// 던전 배경 그림 한 장 — 3D 장면의 던전을 미리 찍어 둔 것이다(scripts/raid-art/render.cjs room). 부모는 relative여야 한다.
// 3D를 못 쓰는 기기(3D를 껐거나 힘이 약한 기기)에서는 보스 그림 뒤에 깔고, 3D 장면에서는 던전 모델을 받기 전까지 캔버스 뒤에 깔아 둔다.
// 받다가 실패하면 조금 뒤에 두 번까지 다시 받아 보고, 끝내 못 받으면 바탕색만 남는다.
// shade: 3D 장면과 같은 테두리·그늘을 두른다(3D 칸 안에 깔 때는 그 칸에 이미 있으므로 끈다)
export function RoomArt({ shade = true, className = '' }) {
  const [n, setN] = useState(0)
  const again = () => setTimeout(() => setN((x) => x + 1), 700 * (n + 1))
  return (
    <div className={`pointer-events-none absolute inset-0 overflow-hidden ${shade ? 'isolate rk-room' : ''} ${className}`} aria-hidden="true">
      {n <= RETRY && (
        <img key={n} src={n ? `${roomUrl}${roomUrl.includes('?') ? '&' : '?'}again=${n}` : roomUrl} alt="" draggable={false} onError={again} className="absolute inset-0 h-full w-full select-none object-cover" data-testid="raid-backdrop" />
      )}
    </div>
  )
}
// 곧 쓸 그림을 미리 받아 둔다(보스가 나타난 뒤에야 받기 시작하면 느린 와이파이에서는 한참 비어 보인다)
const warmed = new Set()
export function warmArt(url) {
  if (!url || warmed.has(url) || typeof Image === 'undefined') return
  warmed.add(url)
  const im = new Image()
  im.onerror = () => warmed.delete(url) // 못 받았으면 다음에 다시
  im.src = url
}
export const warmBossArt = (boss) => warmArt(bossArtUrl(boss))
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
