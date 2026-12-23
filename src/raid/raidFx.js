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
  el.style.cssText = `position:fixed;left:0;top:0;z-index:60;pointer-events:none;line-height:1;font-size:${size}px;font-weight:900;will-change:transform,opacity;opacity:0;white-space:nowrap`
  document.body.appendChild(el)
  return el
}

// 그림 글자 하나가 from에서 to로 휘어서 날아간다. 닿으면 onHit({ x, y }) — 맞은 자리.
export function flyEmoji(from, to, emoji, { duration = 520, size = 34, delay = 0, onHit } = {}) {
  const a = typeof document === 'undefined' ? null : pointOf(from)
  const b = typeof document === 'undefined' ? null : pointOf(to)
  if (!b) return void onHit?.(null)
  // 보스 몸 여기저기에 맞게
  const hit = { x: b.x + (Math.random() - 0.5) * b.w * 0.4, y: b.y + (Math.random() - 0.5) * b.h * 0.4 }
  if (!a || prefersReducedMotion() || flying >= MAX_FLYING || typeof document.body.animate !== 'function') return void setTimeout(() => onHit?.(hit), delay)
  flying += 1
  const el = sprite(emoji, size)
  const dx = hit.x - a.x
  const dy = hit.y - a.y
  const lift = -Math.min(170, 50 + Math.abs(dx) * 0.2)
  const at = (t, up) => `translate(${a.x + dx * t - size / 2}px, ${a.y + dy * t + up - size / 2}px)`
  const anim = el.animate(
    [
      { transform: `${at(0, 0)} scale(0.5) rotate(0deg)`, opacity: 0 },
      { transform: `${at(0.15, lift * 0.55)} scale(1.2) rotate(50deg)`, opacity: 1, offset: 0.15 },
      { transform: `${at(0.55, lift)} scale(1) rotate(200deg)`, opacity: 1, offset: 0.55 },
      { transform: `${at(1, 0)} scale(0.75) rotate(360deg)`, opacity: 1 },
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
