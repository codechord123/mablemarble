// 반 전체 보스전 — 고르는 캐릭터.
// 힘은 모두 같다(누가 골라도 공평하게). 모습과 공격 모양, 필살기 이름만 다르다.
// art: 캐릭터 그림(src/assets/raid/art/hero-*.png) · shot: 날아가는 공격 그림(shot-*.png)
// fly: 날아가는 모양 — spin(빙글빙글) · aim(날아가는 쪽을 향한다) · pulse(빛덩이)
// sound: 공격 소리 — slash(칼·도끼) · zap(마법·화살)
// emoji: 그림을 못 쓰는 곳(글줄·예전 방)에 쓰는 글자, weapon: 글줄 앞에 붙이는 작은 표시
export const HEROES = [
  { id: 'knight', art: 'knight', shot: 'sword', fly: 'spin', sound: 'slash', emoji: '🛡️', name: '기사', weapon: '🗡️', special: '섬광 베기', color: '#38bdf8' },
  { id: 'mage', art: 'mage', shot: 'magic', fly: 'pulse', sound: 'zap', emoji: '🔮', name: '마법사', weapon: '🔮', special: '마력 폭발', color: '#a855f7' },
  { id: 'archer', art: 'archer', shot: 'arrow', fly: 'aim', sound: 'zap', emoji: '🏹', name: '궁수', weapon: '🏹', special: '관통 사격', color: '#22c55e' },
  { id: 'rogue', art: 'rogue', shot: 'dagger', fly: 'spin', sound: 'slash', emoji: '🥷', name: '도적', weapon: '🗡️', special: '그림자 습격', color: '#94a3b8' },
  { id: 'paladin', art: 'paladin', shot: 'holy', fly: 'spin', sound: 'slash', emoji: '⚜️', name: '성기사', weapon: '⚔️', special: '심판의 빛', color: '#facc15' },
  { id: 'frost', art: 'frost', shot: 'frost', fly: 'pulse', sound: 'zap', emoji: '❄️', name: '빙결술사', weapon: '❄️', special: '절대 영도', color: '#22d3ee' },
  { id: 'flame', art: 'flame', shot: 'flame', fly: 'pulse', sound: 'zap', emoji: '🔥', name: '화염술사', weapon: '🔥', special: '화염 폭풍', color: '#ef4444' },
  { id: 'water', art: 'water', shot: 'water', fly: 'pulse', sound: 'zap', emoji: '💧', name: '물의 현자', weapon: '💧', special: '해일', color: '#3b82f6' },
  { id: 'dwarf', art: 'dwarf', shot: 'axe', fly: 'spin', sound: 'slash', emoji: '🪓', name: '도끼 전사', weapon: '🪓', special: '대지 가르기', color: '#f97316' },
  { id: 'cat', art: 'cat', shot: 'claw', fly: 'aim', sound: 'slash', emoji: '🐈‍⬛', name: '검은 고양이', weapon: '🐾', special: '어둠 할퀴기', color: '#c084fc' },
]
export const DEFAULT_HERO = HEROES[0]
// 예전에 고른 캐릭터(이름이 바뀐 것)는 가장 비슷한 캐릭터로
const OLD_IDS = { sword: 'knight', ninja: 'rogue', hero: 'paladin', fairy: 'frost', robot: 'dwarf' }
export const heroById = (id) => HEROES.find((h) => h.id === id || h.id === OLD_IDS[id]) || null
// 저장된 그림 글자만 있을 때(다른 화면)도 캐릭터를 찾는다
export const heroByEmoji = (emoji) => HEROES.find((h) => h.emoji === emoji) || null
export const heroOf = (p) => heroById(p?.hero) || heroByEmoji(p?.avatar) || DEFAULT_HERO
