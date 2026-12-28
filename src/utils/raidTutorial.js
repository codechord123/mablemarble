// 보스전 연습(튜토리얼) — 규칙을 직접 눌러 보며 익힌다. 이 기기 안에서만 돌아가고 서버에는 아무것도 적지 않는다.
// 누구나 맞힐 수 있는 쉬운 문제를 쓴다(문제를 푸는 연습이 아니라 게임 방법을 익히는 연습이라서).
export const TUT_QUESTIONS = [
  { q: '2 + 3 = ?', choices: ['4', '5', '6'], answer: 1, why: '2에 3을 더하면 5예요.' },
  { q: '10 − 4 = ?', choices: ['6', '5', '7'], answer: 0, why: '10에서 4를 빼면 6이에요.' },
  { q: '3 × 3 = ?', choices: ['6', '12', '9'], answer: 2, why: '3을 3번 더하면 9예요.' },
  { q: '8 ÷ 2 = ?', choices: ['4', '3', '6'], answer: 0, why: '8을 둘로 똑같이 나누면 4예요.' },
  { q: '7 + 7 = ?', choices: ['15', '14', '13'], answer: 1, why: '7에 7을 더하면 14예요.' },
  { q: '5 × 2 = ?', choices: ['10', '7', '12'], answer: 0, why: '5를 2번 더하면 10이에요.' },
  { q: '9 − 6 = ?', choices: ['2', '4', '3'], answer: 2, why: '9에서 6을 빼면 3이에요.' },
  { q: '4 + 8 = ?', choices: ['12', '11', '14'], answer: 0, why: '4에 8을 더하면 12예요.' },
]
// 차례 — 공격 → 스킬 → 보스의 큰 기술 → 함께하는 규칙 → 보물과 무기 → 끝
export const TUT_STEPS = [
  { id: 'attack', title: '맞히면 공격!', goal: '문제를 2번 맞혀 보세요' },
  { id: 'skill', title: '에너지를 모아 스킬', goal: '에너지를 다 채우고 스킬 버튼을 눌러 보세요' },
  { id: 'move', title: '보스의 큰 기술을 막아라', goal: '기술을 막고, 비틀거리는 보스를 때려 보세요' },
  { id: 'team', title: '우리는 한 공격대', goal: '' },
  { id: 'loot', title: '보물 상자와 무기', goal: '' },
  { id: 'done', title: '준비 끝!', goal: '' },
]
export const TUT_HP = 30
export const TUT_ENERGY = 5
export const TUT_HITS = 2 // 첫 단계에서 맞혀야 하는 수
export const TUT_GAUGE = 4 // 큰 기술을 막는 데 필요한 점수
export const TUT_SKILL = 6 // 스킬의 피해

// 처음 상태. qi: 지금 문제 번호 · last: 방금 답한 결과 { ok, damage, text }
export const tutInit = () => ({ step: 0, hp: TUT_HP, energy: 0, hits: 0, used: false, gauge: 0, cast: false, grog: false, grogHit: false, qi: 0, last: null })
const hurt = (s, n) => Math.max(1, s.hp - n) // 연습 보스는 쓰러지지 않는다
// 문제에 답했다. ok: 맞혔는가
export function tutAnswer(s, ok) {
  const id = TUT_STEPS[s.step]?.id
  if (!['attack', 'skill', 'move'].includes(id)) return s
  // 틀리면 같은 문제를 다시 — 진짜 게임에서는 풀이를 보고 잠깐 쉰다
  if (!ok) return { ...s, last: { ok: false, damage: 0, text: '틀리면 풀이를 보고 잠깐 쉬어요. 연달아 틀리면 더 오래 쉬어요.' } }
  const next = { ...s, qi: s.qi + 1, energy: Math.min(TUT_ENERGY, s.energy + 1) }
  if (id === 'move' && s.grog) return { ...next, hp: hurt(s, 2), grogHit: true, last: { ok: true, damage: 2, text: '비틀거리는 보스에게는 피해가 2배!' } }
  if (id === 'move' && s.cast) {
    const gauge = Math.min(TUT_GAUGE, s.gauge + 3)
    return { ...next, hp: hurt(s, 1), gauge, ...(gauge >= TUT_GAUGE ? { cast: false, grog: true } : {}), last: { ok: true, damage: 1, text: '내 역할이 불렸을 때 맞히면 3점! (다른 역할은 1점)' } }
  }
  return { ...next, hp: hurt(s, 1), hits: s.hits + 1, last: { ok: true, damage: 1, text: id === 'skill' ? '맞힐 때마다 에너지가 1칸 차요.' : '맞히면 바로 보스를 공격해요.' } }
}
// 친구들이 기술을 막는 것을 돕는다(연습에서는 저절로 1점씩)
export function tutFriend(s) {
  if (TUT_STEPS[s.step]?.id !== 'move' || !s.cast || s.gauge <= 0) return s
  const gauge = Math.min(TUT_GAUGE, s.gauge + 1)
  return { ...s, gauge, ...(gauge >= TUT_GAUGE ? { cast: false, grog: true } : {}) }
}
// 스킬 버튼 — 에너지가 다 찼을 때만
export function tutSkill(s) {
  if (s.energy < TUT_ENERGY) return s
  return { ...s, energy: 0, used: true, hp: hurt(s, TUT_SKILL), last: { ok: true, damage: TUT_SKILL, skill: true, text: '스킬은 큰 피해! 캐릭터마다 스킬이 달라요.' } }
}
// 이 단계에서 할 일을 다 했는가(다음으로 넘어갈 수 있는가)
export function tutCleared(s) {
  const id = TUT_STEPS[s.step]?.id
  if (id === 'attack') return s.hits >= TUT_HITS
  if (id === 'skill') return s.used
  if (id === 'move') return s.grogHit
  return id !== 'done'
}
// 다음 단계로 — 단계마다 보여 줄 장면을 차려 둔다
export function tutNext(s) {
  if (s.step >= TUT_STEPS.length - 1) return s
  const step = s.step + 1
  const id = TUT_STEPS[step].id
  return {
    ...s,
    step,
    last: null,
    ...(id === 'skill' ? { energy: TUT_ENERGY - 1, used: false } : {}), // 한 문제만 더 맞히면 스킬이 찬다
    ...(id === 'move' ? { gauge: 0, cast: true, grog: false, grogHit: false } : { cast: false, grog: false }),
  }
}
export const tutBack = (s) => (s.step > 0 ? { ...tutInit(), ...restore(s.step - 1) } : s)
// 앞 단계로 돌아가면 그 단계를 처음부터
function restore(step) {
  let s = tutInit()
  for (let i = 0; i < step; i++) s = tutNext(s)
  return s
}
// 연습을 마쳤는지 이 기기에 기억한다(대기실에서 '처음이면 해 보세요'를 보여 주려고)
const KEY = 'boomarble_raid_tutorial'
export const tutSeen = () => {
  try {
    return localStorage.getItem(KEY) === '1'
  } catch {
    return false
  }
}
export const tutMarkSeen = () => {
  try {
    localStorage.setItem(KEY, '1')
  } catch {
    /* 저장을 못 해도 연습은 된다 */
  }
}
