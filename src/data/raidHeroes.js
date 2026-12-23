// 반 전체 보스전 — 고르는 캐릭터.
// 힘은 모두 같다(누가 골라도 공평하게). 공격 모양과 필살기 이름만 다르다.
export const HEROES = [
  { id: 'sword', emoji: '🤺', name: '검사', weapon: '🗡️', special: '회오리 베기', color: '#ef4444' },
  { id: 'mage', emoji: '🧙', name: '마법사', weapon: '🔥', special: '불꽃 메테오', color: '#8b5cf6' },
  { id: 'archer', emoji: '🧝', name: '궁수', weapon: '🏹', special: '화살비', color: '#22c55e' },
  { id: 'ninja', emoji: '🥷', name: '닌자', weapon: '🌀', special: '그림자 분신술', color: '#64748b' },
  { id: 'hero', emoji: '🦸', name: '영웅', weapon: '⚡', special: '번개 펀치', color: '#f59e0b' },
  { id: 'fairy', emoji: '🧚', name: '요정', weapon: '✨', special: '별가루 폭풍', color: '#ec4899' },
  { id: 'robot', emoji: '🤖', name: '로봇', weapon: '🚀', special: '로켓 주먹', color: '#0ea5e9' },
  { id: 'cat', emoji: '🐱', name: '고양이 기사', weapon: '🐾', special: '냥냥 펀치', color: '#f97316' },
]
export const DEFAULT_HERO = HEROES[0]
export const heroById = (id) => HEROES.find((h) => h.id === id) || null
// 저장된 그림 글자만 있을 때(예전 방·다른 화면)도 공격 모양을 찾는다
export const heroByEmoji = (emoji) => HEROES.find((h) => h.emoji === emoji) || null
export const heroOf = (p) => heroById(p?.hero) || heroByEmoji(p?.avatar) || DEFAULT_HERO
