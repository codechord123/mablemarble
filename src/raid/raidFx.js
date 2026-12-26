// 보스전 화면 효과 — 리렌더 없이 그 자리에서 그렸다 지운다(공격이 한꺼번에 많이 날아가도 화면이 버벅이지 않게).
// '움직임 줄이기'를 켠 기기에서는 날아가는 그림 없이 결과만 알린다.
import { prefersReducedMotion } from '../utils/juice.js'

const MAX_FLYING = 28 // 한꺼번에 떠 있는 그림 글자 수 — 넘으면 그림 없이 바로 맞은 것으로 한다
let flying = 0

function pointOf(target) {
  if (!target) return null
  if (typeof target.x === 'number' && typeof target.y === 'number' && !(target instanceof Element)) return { x: target.x, y: target.y, w: 0, h: 0 }
  const r = target.getBoundingClientRect()
  if (!r.width && !r.height) return null
  return { x: r.left + r.width / 2, y: r.top + r.height / 2, w: r.width, h: r.height }
}

function sprite(text, size) {
  const el = document.createElement('div')
  el.textContent = text
  el.setAttribute('aria-hidden', 'true')
  el.style.cssText = `position:fixed;left:0;top:0;z-index:60;pointer-events:none;line-height:1;font-size:${size}px;font-weight:900;font-family:var(--raid-display);-webkit-text-stroke:0.06em rgba(20,10,40,0.9);paint-order:stroke fill;will-change:transform,opacity;opacity:0;white-space:nowrap`
  document.body.appendChild(el)
  return el
}

// 날아가는 그림 한 장
function picture(src, size) {
  const el = document.createElement('img')
  el.src = src
  el.alt = ''
  el.setAttribute('aria-hidden', 'true')
  el.style.cssText = `position:fixed;left:0;top:0;z-index:60;pointer-events:none;width:${size}px;height:${size}px;object-fit:contain;will-change:transform,opacity;opacity:0;filter:drop-shadow(0 0 8px rgba(255,255,255,0.6))`
  document.body.appendChild(el)
  return el
}

// 공격 하나가 from에서 to로 휘어서 날아간다. 닿으면 onHit({ x, y }) — 맞은 자리.
// emoji: 그림 글자. img를 주면 그 그림이 날아간다. fly: spin(빙글빙글) · aim(날아가는 쪽을 향한다, 그림은 오른쪽을 보고 있어야 한다) · pulse(빛덩이)
export function flyEmoji(from, to, emoji, { duration = 520, size = 34, delay = 0, onHit, img = null, fly = 'spin' } = {}) {
  const a = typeof document === 'undefined' ? null : pointOf(from)
  const b = typeof document === 'undefined' ? null : pointOf(to)
  if (!b) return void onHit?.(null)
  // 보스 몸 여기저기에 맞게
  const hit = { x: b.x + (Math.random() - 0.5) * b.w * 0.4, y: b.y + (Math.random() - 0.5) * b.h * 0.4 }
  if (!a || prefersReducedMotion() || flying >= MAX_FLYING || typeof document.body.animate !== 'function') return void setTimeout(() => onHit?.(hit), delay)
  flying += 1
  if (img) size = Math.round(size * 1.5) // 그림은 둘레에 빈 곳이 있어 조금 크게
  const el = img ? picture(img, size) : sprite(emoji, size)
  const dx = hit.x - a.x
  const dy = hit.y - a.y
  const lift = -Math.min(170, 50 + Math.abs(dx) * 0.2)
  const pts = [[0, 0], [0.15, lift * 0.55], [0.55, lift], [1, 0]].map(([t, up]) => ({ x: a.x + dx * t, y: a.y + dy * t + up }))
  const at = (i) => `translate(${pts[i].x - size / 2}px, ${pts[i].y - size / 2}px)`
  // 그림이 도는 각도 — aim은 지나가는 길의 기울기를 따라간다
  let rot = [0, 50, 200, 360]
  if (img && fly === 'pulse') rot = [0, 0, 0, 0]
  else if (img && fly === 'aim') {
    const ang = (p, q) => (Math.atan2(q.y - p.y, q.x - p.x) * 180) / Math.PI
    const r0 = ang(pts[0], pts[1])
    const near = (v, ref) => v + Math.round((ref - v) / 360) * 360 // 한 바퀴 돌아 버리지 않게 가까운 각도로
    const r1 = near(ang(pts[1], pts[2]), r0)
    const r2 = near(ang(pts[2], pts[3]), r1)
    rot = [r0, r0, r1, r2]
  }
  const sc = img && fly === 'pulse' ? [0.4, 1.3, 1, 1.15] : [0.5, 1.2, 1, 0.75]
  const anim = el.animate(
    [
      { transform: `${at(0)} scale(${sc[0]}) rotate(${rot[0]}deg)`, opacity: 0 },
      { transform: `${at(1)} scale(${sc[1]}) rotate(${rot[1]}deg)`, opacity: 1, offset: 0.15 },
      { transform: `${at(2)} scale(${sc[2]}) rotate(${rot[2]}deg)`, opacity: 1, offset: 0.55 },
      { transform: `${at(3)} scale(${sc[3]}) rotate(${rot[3]}deg)`, opacity: 1 },
    ],
    { duration, delay, easing: 'cubic-bezier(0.45, 0, 0.85, 0.65)', fill: 'both' },
  )
  const done = (ok) => {
    flying = Math.max(0, flying - 1)
    el.remove()
    if (ok) onHit?.(hit)
  }
  anim.onfinish = () => done(true)
  anim.oncancel = () => done(false)
}

// 글자가 그 자리에서 튀어 올랐다 사라진다 — 피해 숫자, 필살기 이름
export function popText(at, text, { color = '#fda4af', size = 44, rise = 90, duration = 1100 } = {}) {
  const p = typeof document === 'undefined' ? null : pointOf(at)
  if (!p) return
  const el = sprite(text, size)
  el.style.color = color
  el.style.textShadow = '0 3px 0 rgba(0,0,0,0.5), 0 0 14px rgba(0,0,0,0.45)'
  if (prefersReducedMotion() || typeof el.animate !== 'function') {
    el.style.opacity = '1'
    el.style.transform = `translate(${p.x}px, ${p.y - rise / 2}px) translate(-50%, -50%)`
    return void setTimeout(() => el.remove(), duration)
  }
  const at2 = (up, s) => `translate(${p.x}px, ${p.y + up}px) translate(-50%, -50%) scale(${s})`
  el.animate(
    [
      { transform: at2(0, 0.4), opacity: 0 },
      { transform: at2(-rise * 0.35, 1.3), opacity: 1, offset: 0.18 },
      { transform: at2(-rise * 0.7, 1), opacity: 1, offset: 0.7 },
      { transform: at2(-rise, 0.9), opacity: 0 },
    ],
    { duration, easing: 'ease-out', fill: 'both' },
  ).onfinish = () => el.remove()
}

// 맞은 자리에서 번쩍 퍼지는 동그라미
export function spark(at, { size = 130, color = 'rgba(253, 224, 71, 0.9)', duration = 420 } = {}) {
  const p = typeof document === 'undefined' ? null : pointOf(at)
  if (!p || prefersReducedMotion()) return
  const el = document.createElement('div')
  el.setAttribute('aria-hidden', 'true')
  el.style.cssText = `position:fixed;left:${p.x - size / 2}px;top:${p.y - size / 2}px;width:${size}px;height:${size}px;border-radius:9999px;z-index:59;pointer-events:none;background:radial-gradient(circle, #fff 0%, ${color} 35%, transparent 70%)`
  document.body.appendChild(el)
  if (typeof el.animate !== 'function') return void setTimeout(() => el.remove(), duration)
  el.animate([{ transform: 'scale(0.2)', opacity: 1 }, { transform: 'scale(1.5)', opacity: 0 }], { duration, easing: 'ease-out', fill: 'both' }).onfinish = () => el.remove()
}

// 화면 전체가 한 번 은은하게 번쩍 — 치명타·필살기 (눈이 아프지 않게 옅고 짧게)
export function flashScreen(color = 'rgba(255, 247, 204, 0.5)', duration = 420) {
  if (typeof document === 'undefined' || prefersReducedMotion()) return
  const el = document.createElement('div')
  el.setAttribute('aria-hidden', 'true')
  el.style.cssText = `position:fixed;inset:0;z-index:58;pointer-events:none;background:${color}`
  document.body.appendChild(el)
  if (typeof el.animate !== 'function') return void setTimeout(() => el.remove(), duration)
  el.animate([{ opacity: 1 }, { opacity: 0 }], { duration, easing: 'ease-out', fill: 'both' }).onfinish = () => el.remove()
}

// 휴대폰이 짧게 떨린다(되는 기기에서만)
export function buzz(ms = 40) {
  try {
    if (typeof navigator !== 'undefined' && typeof navigator.vibrate === 'function') navigator.vibrate(ms)
  } catch {
    /* 안 되는 기기는 그냥 넘어간다 */
  }
}
