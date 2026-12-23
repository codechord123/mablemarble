// Web Audio API로 즉석 생성하는 효과음. 오디오 파일 의존성 없음.
// 모바일 자동재생 정책을 위해 첫 사용자 상호작용 이후에만 작동.

let ctx = null
let muted = false

function ensureCtx() {
  if (typeof window === 'undefined') return null
  if (ctx) return ctx
  try {
    const AC = window.AudioContext || window.webkitAudioContext
    if (!AC) return null
    ctx = new AC()
    return ctx
  } catch {
    return null
  }
}

// 브라우저가 소리를 막아 둔 상태(suspended)로 만들어졌으면, 화면을 누르거나 키를 칠 때 풀어 준다
function resume() {
  if (ctx && ctx.state === 'suspended') ctx.resume().catch(() => {})
}
if (typeof window !== 'undefined' && typeof window.addEventListener === 'function') {
  window.addEventListener('pointerdown', resume, true)
  window.addEventListener('keydown', resume, true)
}

// 다른 소리 모듈(보스전 음악·효과음)이 같은 오디오 장치를 쓴다
export function getAudioContext() {
  return ensureCtx()
}

function tone(freq, duration = 200, type = 'sine', volume = 0.08, delay = 0) {
  const c = ensureCtx()
  if (!c || muted) return
  const now = c.currentTime + delay / 1000
  const osc = c.createOscillator()
  const gain = c.createGain()
  osc.type = type
  osc.frequency.setValueAtTime(freq, now)
  gain.gain.setValueAtTime(volume, now)
  gain.gain.exponentialRampToValueAtTime(0.0001, now + duration / 1000)
  osc.connect(gain).connect(c.destination)
  osc.start(now)
  osc.stop(now + duration / 1000)
}

export const sfx = {
  dice() {
    tone(440, 70, 'square', 0.06)
    tone(660, 70, 'square', 0.06, 80)
    tone(880, 100, 'square', 0.06, 160)
  },
  correct() {
    tone(523, 120, 'triangle', 0.1)
    tone(659, 120, 'triangle', 0.1, 120)
    tone(784, 200, 'triangle', 0.1, 240)
  },
  wrong() {
    tone(200, 350, 'sawtooth', 0.08)
  },
  coin() {
    tone(880, 80, 'sine', 0.08)
    tone(1320, 120, 'sine', 0.08, 80)
  },
  card() {
    tone(660, 120, 'triangle', 0.07)
    tone(880, 120, 'triangle', 0.07, 120)
  },
  // 입력 박스에 숫자 입력 — 가볍고 짧은 클릭
  tick() {
    tone(1200, 35, 'sine', 0.05)
  },
  // 객관식 보기 선택 — 부드러운 딩
  select() {
    tone(880, 60, 'triangle', 0.06)
    tone(1180, 90, 'triangle', 0.05, 55)
  },
  // 정답 제출 직전 카운트다운 임박 경고 틱
  tickUrgent() {
    tone(440, 60, 'square', 0.05)
  },
  victory() {
    const notes = [523, 659, 784, 1047, 1319]
    notes.forEach((f, i) => tone(f, 200, 'triangle', 0.1, i * 130))
  },
  // 더블 — 반짝이는 높은 아르페지오
  double() {
    ;[1047, 1319, 1568, 2093, 2637].forEach((f, i) => tone(f, 140, 'triangle', 0.07, i * 60))
  },
  // 동전 하나가 지갑에 닿을 때 — 짧고 맑은 딩 (여러 개가 이어지면 촤르륵)
  coinTick(i = 0) {
    tone(1400 + (i % 5) * 90, 55, 'sine', 0.05)
  },
  // 카드가 휙 뒤집힐 때
  flip() {
    tone(500, 60, 'triangle', 0.05)
    tone(900, 90, 'triangle', 0.05, 60)
  },
  // 건물이 쑥 솟을 때
  rise() {
    tone(392, 90, 'triangle', 0.07)
    tone(523, 90, 'triangle', 0.07, 80)
    tone(784, 160, 'triangle', 0.08, 160)
  },
  bankrupt() {
    tone(330, 200, 'sawtooth', 0.08)
    tone(220, 300, 'sawtooth', 0.08, 200)
  },
  // ─── 반 전체 보스전 ───
  // 보스 등장 — 낮게 깔리는 경고음
  bossAppear() {
    tone(110, 520, 'sawtooth', 0.09)
    tone(82, 760, 'sawtooth', 0.09, 260)
    ;[220, 208, 220, 208].forEach((f, i) => tone(f, 150, 'square', 0.05, 900 + i * 190))
    tone(147, 620, 'sawtooth', 0.08, 1700)
  },
  // 친구 한 명이 답을 냄(공격 준비) — 낼수록 조금씩 높아진다
  raidReady(i = 0) {
    tone(620 + (i % 10) * 55, 50, 'triangle', 0.04)
  },
  // 공격이 날아가는 소리
  raidShot(i = 0) {
    tone(900 + (i % 6) * 130, 55, 'square', 0.025)
  },
  // 보스가 맞음
  raidHit() {
    tone(170, 180, 'sawtooth', 0.1)
    tone(95, 260, 'square', 0.08, 40)
  },
  // 치명타 — 묵직한 한 방 뒤에 반짝
  raidCrit() {
    tone(210, 130, 'sawtooth', 0.11)
    tone(100, 420, 'square', 0.1, 60)
    ;[1319, 1568, 2093, 2637].forEach((f, i) => tone(f, 130, 'triangle', 0.07, 220 + i * 70))
  },
  // 필살기 — 기를 모았다가 터뜨린다
  raidSpecial() {
    ;[523, 659, 784, 1047, 1319, 1568].forEach((f, i) => tone(f, 70, 'square', 0.05, i * 45))
    tone(130, 380, 'sawtooth', 0.1, 290)
    ;[2093, 2637].forEach((f, i) => tone(f, 160, 'triangle', 0.07, 330 + i * 80))
  },
  // 하나도 안 맞았을 때 보스가 웃는다
  bossLaugh() {
    ;[392, 349, 392, 349, 311].forEach((f, i) => tone(f, 110, 'square', 0.05, i * 125))
  },
  // 보스가 쓰러짐 — 무너지는 소리 뒤에 승리 음
  bossDown() {
    ;[440, 392, 330, 262, 196, 131].forEach((f, i) => tone(f, 170, 'sawtooth', 0.08, i * 90))
    ;[523, 659, 784, 1047, 1319].forEach((f, i) => tone(f, 200, 'triangle', 0.1, 700 + i * 120))
  },
}

export function setMuted(value) {
  muted = !!value
}

export function isMuted() {
  return muted
}
