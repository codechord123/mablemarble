// 반 전체 보스전 — 고르는 캐릭터.
// 기본 공격의 힘은 모두 같다. 직업마다 다른 것은 에너지를 모아 쓰는 스킬이다.
// skill — 효과를 적은 표(계산은 utils/bossRaid.js의 castSkill·rushAnswer). 정답률 75%인 학생이 쓰면 어느 스킬이든 피해 4쯤이 되게 맞췄다.
//   now 바로 주는 피해 · high/low 보스 체력이 절반 넘게/절반 아래로 남았을 때 더하는 피해 · streak 연속 정답 하나마다 +1(많아야 이만큼)
//   next 다음 n문제 동안 — plus 맞힐 때마다 더하는 피해, double 피해 2배, guard 틀려도 연속 정답이 안 끊김 · back 쓰고 나서 남는 에너지
//   text 학생에게 보여 주는 설명
// art: 캐릭터 그림(src/assets/raid/art/hero-*.png) · shot: 날아가는 공격 그림(shot-*.png)
// fly: 날아가는 모양 — spin(빙글빙글) · aim(날아가는 쪽을 향한다) · pulse(빛덩이)
// sound: 공격 소리 — slash(칼·도끼) · zap(마법·화살)
// emoji: 그림을 못 쓰는 곳(글줄·예전 방)에 쓰는 글자, weapon: 글줄 앞에 붙이는 작은 표시
export const HEROES = [
  { id: 'knight', art: 'knight', shot: 'sword', fly: 'spin', sound: 'slash', emoji: '🛡️', name: '기사', weapon: '🗡️', special: '섬광 베기', color: '#38bdf8',
    skill: { now: 4, text: '바로 피해 4' } },
  { id: 'mage', art: 'mage', shot: 'magic', fly: 'pulse', sound: 'zap', emoji: '🔮', name: '마법사', weapon: '🔮', special: '마력 폭발', color: '#a855f7',
    skill: { next: { n: 4, double: true }, text: '다음 4문제의 피해가 2배' } },
  { id: 'archer', art: 'archer', shot: 'arrow', fly: 'aim', sound: 'zap', emoji: '🏹', name: '궁수', weapon: '🏹', special: '관통 사격', color: '#22c55e',
    skill: { next: { n: 5, plus: 1 }, text: '다음 5문제 동안 맞힐 때마다 화살 한 발 더(+1)' } },
  { id: 'rogue', art: 'rogue', shot: 'dagger', fly: 'spin', sound: 'slash', emoji: '🥷', name: '도적', weapon: '🗡️', special: '그림자 습격', color: '#94a3b8',
    skill: { next: { n: 1, plus: 5 }, text: '다음 문제를 맞히면 급소 공격 +5, 틀리면 빗나가요' } },
  { id: 'paladin', art: 'paladin', shot: 'holy', fly: 'spin', sound: 'slash', emoji: '⚜️', name: '성기사', weapon: '⚔️', special: '심판의 빛', color: '#facc15',
    skill: { now: 3, next: { n: 5, guard: true }, text: '바로 피해 3, 다음 5문제는 틀려도 연속이 안 끊겨요' } },
  { id: 'frost', art: 'frost', shot: 'frost', fly: 'pulse', sound: 'zap', emoji: '❄️', name: '빙결술사', weapon: '❄️', special: '절대 영도', color: '#22d3ee',
    skill: { now: 2, next: { n: 3, plus: 1 }, text: '바로 피해 2, 얼어붙은 보스에게 다음 3문제 +1씩' } },
  { id: 'flame', art: 'flame', shot: 'flame', fly: 'pulse', sound: 'zap', emoji: '🔥', name: '화염술사', weapon: '🔥', special: '화염 폭풍', color: '#ef4444',
    skill: { now: 3, high: 2, text: '바로 피해 3, 보스 체력이 절반 넘게 남았으면 5' } },
  { id: 'water', art: 'water', shot: 'water', fly: 'pulse', sound: 'zap', emoji: '💧', name: '물의 현자', weapon: '💧', special: '해일', color: '#3b82f6',
    skill: { now: 2, streak: 3, text: '바로 피해 2, 연속 정답 하나마다 +1 (많으면 5)' } },
  { id: 'dwarf', art: 'dwarf', shot: 'axe', fly: 'spin', sound: 'slash', emoji: '🪓', name: '도끼 전사', weapon: '🪓', special: '대지 가르기', color: '#f97316',
    skill: { now: 3, low: 2, text: '바로 피해 3, 보스 체력이 절반 아래면 5' } },
  { id: 'cat', art: 'cat', shot: 'claw', fly: 'aim', sound: 'slash', emoji: '🐈‍⬛', name: '검은 고양이', weapon: '🐾', special: '어둠 할퀴기', color: '#c084fc',
    skill: { now: 3, back: 1, text: '바로 피해 3, 쓰고 나서도 에너지 1칸이 남아요' } },
]
export const DEFAULT_HERO = HEROES[0]
// 예전에 고른 캐릭터(이름이 바뀐 것)는 가장 비슷한 캐릭터로
const OLD_IDS = { sword: 'knight', ninja: 'rogue', hero: 'paladin', fairy: 'frost', robot: 'dwarf' }
export const heroById = (id) => HEROES.find((h) => h.id === id || h.id === OLD_IDS[id]) || null
// 저장된 그림 글자만 있을 때(다른 화면)도 캐릭터를 찾는다
export const heroByEmoji = (emoji) => HEROES.find((h) => h.emoji === emoji) || null
export const heroOf = (p) => heroById(p?.hero) || heroByEmoji(p?.avatar) || DEFAULT_HERO
