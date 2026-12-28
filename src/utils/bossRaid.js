// 반 전체 보스전 — 규칙 (화면·서버와 상관없는 순수 함수)
// TV에 보스가 나오고, 반 전체가 각자 기기로 같은 문제를 푼다. 맞힌 사람 수만큼 보스 체력이 깎인다.
// 탈락은 없다 — 틀려도 다음 문제를 계속 푼다. 문제를 다 쓰기 전에 체력을 0으로 만들면 보스를 잡는다.
import { isCorrect } from './questionPicker.js'
import { seededRandom } from './worksheet.js'

// 목표 정답률 — 보스 체력 = 학생 수 × 그 보스의 문제 수 × 목표 정답률.
// 반 전체가 이 정답률을 넘기면 보스를 잡는다(학생 수와 상관없이 같은 어려움).
export const RAID_LEVELS = {
  easy: { id: 'easy', label: '쉬움', target: 0.5, desc: '반의 절반이 맞히면 이겨요' },
  normal: { id: 'normal', label: '보통', target: 0.65, desc: '세 명 중 두 명이 맞혀야 해요' },
  hard: { id: 'hard', label: '어려움', target: 0.8, desc: '다섯 명 중 네 명이 맞혀야 해요' },
}
// 치명타 — 반의 80% 이상이 맞히면 피해가 1.5배
export const CRIT_RATE = 0.8
export const CRIT_MULT = 1.5

function shuffled(arr, rnd) {
  const a = [...arr]
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(rnd() * (i + 1))
    ;[a[i], a[j]] = [a[j], a[i]]
  }
  return a
}

// ─── 문제 고르기 ───
// sets: [{ name, questions }] — 단원마다 같은 수만큼, 그 안에서는 영역을 돌아가며 고르게 뽑는다.
// 돌려주는 문제는 단원 순서대로, 단원 안에서는 쉬운 것부터. 문제마다 unit(단원 이름)을 싣는다.
export function pickRaidQuestions({ sets, count = 15, seed = 1 }) {
  const rnd = seededRandom(seed)
  const lines = sets.map((set) => {
    const cats = [...new Set(set.questions.map((q) => q.category))]
    const queues = cats.map((c) => shuffled(set.questions.filter((q) => q.category === c), rnd))
    const line = []
    for (let i = 0; queues.some((qq) => i < qq.length); i++) for (const qq of queues) if (i < qq.length) line.push(qq[i])
    return line.map((q) => ({ ...q, unit: set.name }))
  })
  // 단원을 돌아가며 한 문제씩 — 모자란 단원이 있으면 다른 단원이 채운다
  const taken = lines.map(() => [])
  let n = 0
  for (let i = 0; n < count && lines.some((l) => i < l.length); i++) {
    for (let s = 0; s < lines.length && n < count; s++) {
      if (i < lines[s].length) {
        taken[s].push(lines[s][i])
        n++
      }
    }
  }
  return taken.flatMap((list) => list.map((q, i) => ({ q, i })).sort((a, b) => a.q.difficulty - b.q.difficulty || a.i - b.i).map((x) => x.q))
}

// ─── 보스 ───
// 단원과 상관없이 판마다 다른 보스가 나온다(같은 보스만 보면 금방 질린다).
// 뒤로 갈수록 센 보스 — tier 1(문지기) → 2(강적) → 3(군주). 마지막 보스는 언제나 군주다.
// art: 생김새의 이름(3D는 raid/looks.js, 2D 그림은 src/assets/raid/art/boss-*.png), emoji: 그림을 못 쓸 때의 글자
// 방에 저장된 보스가 여기 없는 이름이면(예전에 만든 방) 단계에 맞는 보스의 그림으로 대신한다.
// family: 갈래(해골·악당·용·박쥐·슬라임·고대 기계) — 몸집과 움직임이 서로 다르다. 한 판에서는 갈래가 골고루 섞여 나온다.
export const BOSS_ROSTER = [
  // 1단계 — 문지기
  { art: 'slime_venom', name: '맹독 슬라임', tier: 1, emoji: '🟢', family: 'slime' },
  { art: 'slime_magma', name: '용암 슬라임', tier: 1, emoji: '🌋', family: 'slime' },
  { art: 'bat_cave', name: '동굴 박쥐', tier: 1, emoji: '🦇', family: 'bat' },
  { art: 'mech_scout', name: '고철 정찰병', tier: 1, emoji: '🤖', family: 'mech' },
  { art: 'bone_soldier', name: '해골 병사', tier: 1, emoji: '💀', family: 'bone' },
  { art: 'bone_archer', name: '해골 저격수', tier: 1, emoji: '🏹', family: 'bone' },
  { art: 'bone_adept', name: '해골 주술사', tier: 1, emoji: '🔮', family: 'bone' },
  // 2단계 — 강적
  { art: 'bat_blood', name: '흡혈 박쥐', tier: 2, emoji: '🦇', family: 'bat' },
  { art: 'drake_frost', name: '서리 비룡', tier: 2, emoji: '🐲', family: 'dragon' },
  { art: 'slime_king', name: '슬라임 대왕', tier: 2, emoji: '👑', family: 'slime' },
  { art: 'mech_walker', name: '외눈 보행 병기', tier: 2, emoji: '🤖', family: 'mech' },
  { art: 'mech_guard', name: '강철 파수꾼', tier: 2, emoji: '🤖', family: 'mech' },
  { art: 'dark_knight', name: '암흑 기사', tier: 2, emoji: '⚔️', family: 'human' },
  { art: 'berserker', name: '오크 광전사', tier: 2, emoji: '👹', family: 'human' },
  { art: 'night_stalker', name: '그림자 암살자', tier: 2, emoji: '🌑', family: 'human' },
  { art: 'warlock', name: '흑마법사', tier: 2, emoji: '🧙', family: 'human' },
  { art: 'bone_knight', name: '해골 기사', tier: 2, emoji: '⚔️', family: 'bone' },
  { art: 'ice_lich', name: '서리 리치', tier: 2, emoji: '🧊', family: 'bone' },
  // 3단계 — 군주(마지막 보스)
  { art: 'dragon_red', name: '화염룡', tier: 3, emoji: '🐉', family: 'dragon' },
  { art: 'dragon_shadow', name: '그림자 용', tier: 3, emoji: '🐉', family: 'dragon' },
  { art: 'dragon_storm', name: '폭풍룡', tier: 3, emoji: '🐉', family: 'dragon' },
  { art: 'mech_titan', name: '고대 병기 타이탄', tier: 3, emoji: '🤖', family: 'mech' },
  { art: 'bone_king', name: '해골 왕', tier: 3, emoji: '👑', family: 'bone' },
  { art: 'lich_king', name: '리치 왕', tier: 3, emoji: '☠️', family: 'bone' },
  { art: 'death_knight', name: '죽음의 기사', tier: 3, emoji: '💀', family: 'bone' },
]
// 예전에는 해골이 17마리라 다 비슷해 보였다. 색만 다른 해골 9마리(이끼 해골·무덤 도굴꾼·녹슨 문지기·서리 해골·불씨 망령·맹독 주술사·
// 서리 황제·화염 군주·심연의 군주)는 새 판에 나오지 않는다 — 생김새와 그림은 남겨 두어 예전에 만든 방에서는 그대로 보인다.
export const BOSS_FAMILIES = { slime: '슬라임', bat: '박쥐', dragon: '용', mech: '고대 기계', human: '악당', bone: '해골' }
export const bossFamily = (art) => BOSS_ROSTER.find((b) => b.art === art)?.family || 'bone'
// 갈래가 골고루 나오게 pool에서 하나 꺼낸다. seen: 지금까지 나온 갈래들
// · 먼저 갈래를 고른다 — 지금까지 가장 적게 나온 갈래들 가운데서 제비뽑기. 그다음 그 갈래의 보스 하나(pool은 이미 섞여 있다).
//   보스가 많은 갈래가 더 자주 뽑히지 않는다(예전에는 문지기 7마리 가운데 해골이 3마리라 첫 보스가 해골일 때가 43%였다).
// · 해골은 다른 갈래의 절반만큼만 뽑힌다(BONE_WEIGHT) — 모든 단계에 다 있어서, 그냥 두면 다른 갈래보다 먼저 나오기 쉽다.
//   아이들이 "보스가 해골밖에 없다"고 했다. 그래도 없애지는 않는다 — 여섯 마리에 한 번쯤, 단계에 맞는 해골이 섞여 나온다.
// · avoid: 바로 옆자리에 놓일 보스의 갈래 — 같은 갈래가 잇달아 나오지 않게 되도록 피한다
const BONE_WEIGHT = 0.5
function takeVaried(pool, seen, avoid, rnd) {
  const fams = [...new Set(pool.map((b) => b.family))].sort()
  const score = (f) => seen.filter((x) => x === f).length * 1000 + (avoid.includes(f) ? 1500 : 0)
  const best = Math.min(...fams.map(score))
  const ties = fams.filter((f) => score(f) === best)
  const weight = (f) => (f === 'bone' ? BONE_WEIGHT : 1)
  let r = rnd() * ties.reduce((n, f) => n + weight(f), 0)
  const fam = ties.find((f) => (r -= weight(f)) < 0) || ties[ties.length - 1]
  const pick = pool.find((b) => b.family === fam)
  pool.splice(pool.indexOf(pick), 1)
  seen.push(fam)
  return pick
}
// 보스 n마리의 단계 — 마지막은 3, 그 앞은 절반씩 1과 2
export function bossTiers(n) {
  return Array.from({ length: n }, (_, i) => (i === n - 1 ? 3 : i < (n - 1) / 2 ? 1 : 2))
}
// 보스 n마리를 고른다 — 같은 seed면 언제나 같은 보스(새로고침해도 그대로), 한 판 안에서는 겹치지 않고 갈래도 섞인다
export function pickBosses(n, seed = 1) {
  const rnd = seededRandom(seed)
  const pools = {}
  for (const t of [1, 2, 3]) pools[t] = shuffled(BOSS_ROSTER.filter((b) => b.tier === t), rnd)
  const tiers = bossTiers(n)
  const got = new Array(n).fill(null)
  const seen = []
  // 마지막 보스(군주)부터 고른다 — 고를 수 있는 갈래가 가장 적어서, 나중에 고르면 앞의 보스와 갈래가 겹친다
  for (const i of [n - 1, ...Array.from({ length: Math.max(0, n - 1) }, (_, k) => k)]) {
    const t = tiers[i]
    if (!pools[t].length) pools[t] = shuffled(BOSS_ROSTER.filter((b) => b.tier === t), rnd)
    got[i] = takeVaried(pools[t], seen, [got[i - 1]?.family, got[i + 1]?.family], rnd)
  }
  return got.map((b, i) => ({ art: b.art, name: b.name, emoji: b.emoji, tier: b.tier, final: i === n - 1 }))
}

// 문제를 보스에게 나눈다 — 돌려주는 것: [{ name, art, emoji, tier, final, unit, from, to }] (from 이상 to 미만, 빈틈없이 이어진다)
// · 단원이 2~6개면 단원마다 보스 한 마리
// · 단원이 하나(또는 너무 많으면) 문제를 셋으로 나눠 보스 세 마리
// seed: 어떤 보스가 나올지 정한다(판마다 다르게)
export function planBosses(questions, seed = 1) {
  const n = questions.length
  if (!n) return []
  const units = [...new Set(questions.map((q) => q.unit || ''))]
  let parts = null
  if (units.length >= 2 && units.length <= 6) {
    const out = []
    let from = 0
    for (const u of units) {
      let to = from
      while (to < n && (questions[to].unit || '') === u) to++
      if (to > from) out.push({ unit: u, from, to })
      from = to
    }
    // 단원이 차례대로 모여 있지 않으면(섞인 목록) 단계 보스로
    if (from === n && out.length === units.length) parts = out
  }
  if (!parts) {
    const stages = n >= 9 ? 3 : n >= 6 ? 2 : 1
    const unit = units.length === 1 ? units[0] : ''
    parts = []
    for (let s = 0; s < stages; s++) parts.push({ unit, from: Math.round((n * s) / stages), to: Math.round((n * (s + 1)) / stages) })
  }
  const who = pickBosses(parts.length, seed)
  return parts.map((part, i) => ({ ...who[i], ...part }))
}

export const bossHp = (players, questionCount, target) => Math.max(1, Math.round(players * questionCount * target))

// ─── 한 문제 판정 ───
// key: 이 문제의 번호(ans.k와 같아야 그 문제의 답). players: [{ id, ans: { k, c } }]
export function judgeRaid(q, key, players) {
  const counts = q.type === 'short_answer' ? null : q.choices.map(() => 0)
  const correct = []
  const wrong = []
  const silent = []
  for (const p of players) {
    const a = p.ans && p.ans.k === key ? p.ans.c : null
    if (a == null || a === '') {
      silent.push(p)
      continue
    }
    if (counts && counts[a] != null) counts[a] += 1
    if (isCorrect(q, a)) correct.push(p)
    else wrong.push(p)
  }
  return { correct, wrong, silent, counts, answered: correct.length + wrong.length }
}

// 피해 — 맞힌 사람 수. 반의 80% 이상이 맞히면 치명타(1.5배, 올림).
export function raidDamage(correctCount, playerCount) {
  const crit = playerCount > 0 && correctCount / playerCount >= CRIT_RATE && correctCount > 0
  return { crit, damage: crit ? Math.ceil(correctCount * CRIT_MULT) : correctCount }
}

// ─── 점수판 ───
// 학생마다 문서를 고치면 문제마다 학생 수만큼 쓰기·읽기가 든다. 그래서 모두의 기록을 방 문서의 점수판(board) 하나에 적는다.
// board[학생] = { s: 맞힌 수, k: 지금 연속 정답, b: 가장 긴 연속, t: 답한 문제 수, q: 마지막으로 판정받은 문제, ok: 그 문제를 맞혔는지 }
export function applyRound(board, r, qi) {
  const next = { ...(board || {}) }
  const put = (p, ok) => {
    const e = next[p.id] || {}
    if (e.q === qi) return // 이 문제는 이미 적었다
    const k = ok ? (e.k || 0) + 1 : 0
    next[p.id] = { s: (e.s || 0) + (ok ? 1 : 0), k, b: Math.max(e.b || 0, k), t: (e.t || 0) + 1, q: qi, ok }
  }
  r.correct.forEach((p) => put(p, true))
  r.wrong.forEach((p) => put(p, false))
  // 답을 안 낸 친구는 연속 정답만 끊긴다
  r.silent.forEach((p) => {
    const e = next[p.id]
    if (e && e.k) next[p.id] = { ...e, k: 0 }
  })
  return next
}

// ─── 끝난 뒤 ───
// 기여 순위 — 맞힌 문제 수. 같은 점수는 같은 등수, 그 안에서는 가장 긴 연속 정답 → 먼저 들어온 순.
// players: [{ id, name, avatar, joinedAt }], board: 점수판
export function rankRaid(players, board = {}) {
  const list = players
    .map((p) => ({ id: p.id, name: p.name, avatar: p.avatar, hero: p.hero || null, joinedAt: p.joinedAt || 0, score: board[p.id]?.s || 0, best: board[p.id]?.b || 0 }))
    .sort((a, b) => b.score - a.score || b.best - a.best || a.joinedAt - b.joinedAt)
  return list.map((p) => ({ ...p, rank: 1 + list.filter((o) => o.score > p.score).length }))
}
// 반 전체 정답률(%) — 낸 답 가운데 맞힌 답
export function boardAccuracy(board = {}) {
  const all = Object.values(board)
  const tried = all.reduce((n, e) => n + (e.t || 0), 0)
  const right = all.reduce((n, e) => n + (e.s || 0), 0)
  return { tried, right, accuracy: tried ? Math.round((right / tried) * 100) : 0 }
}

export function raidGrade(defeated, total) {
  if (total > 0 && defeated >= total) return { stars: 3, title: '완벽한 승리!', text: '보스를 모두 물리쳤어요' }
  if (defeated * 2 >= total && defeated > 0) return { stars: 2, title: '승리!', text: `보스 ${total}마리 중 ${defeated}마리를 물리쳤어요` }
  if (defeated > 0) return { stars: 1, title: '아슬아슬!', text: `보스 ${total}마리 중 ${defeated}마리를 물리쳤어요` }
  return { stars: 0, title: '다음엔 꼭!', text: '보스가 모두 도망갔어요. 다시 도전해요' }
}

// ─── 학생 기기에 보내는 문제 — 정답과 풀이는 뺀다 ───
// inputMode: 단답형의 입력 칸 종류(integer·decimal·fraction·text) — 정답 없이도 칸을 그릴 수 있게 진행 화면이 정해 보낸다
export function publicQuestion(q, inputMode = null) {
  const out = { id: q.id, type: q.type, question: q.question, choices: q.choices || [], category: q.category || '', difficulty: q.difficulty || 1 }
  if (q.unit) out.unit = q.unit
  if (q.figure) out.figure = q.figure
  if (q.type === 'short_answer') out.inputMode = q.inputMode || inputMode || 'text'
  return out
}

// 정답을 글로 — 공개할 때 화면에 보여 준다
export function answerText(q) {
  if (q.type === 'true_false') return q.answer === 0 ? 'O' : 'X'
  if (q.type === 'multiple_choice') return String(q.choices?.[q.answer] ?? '')
  return String(q.answer).split(/[,，]/)[0].trim()
}

// ─── 보스의 한마디 (TV 말풍선) ───
// 반 전체에게 하는 말이다 — 누구 한 사람을 놀리는 말은 넣지 않는다.
const pickLine = (arr, n) => arr[Math.abs(n | 0) % arr.length]
// 정답 공개 때 — 판정 결과(stats)에 따라
export function bossLine(st, qi = 0) {
  if (!st) return ''
  if (st.defeated) return pickLine(['크윽…! 내가… 지다니…', '이 힘… 인정하지 않을 수 없군.', '훌륭하다. 너희의 승리다…'], qi)
  if (st.escaped) return pickLine(['오늘은 여기까지다. 다음은 없다.', '시간이 날 살렸군. 다시 만나자.', '아직 나를 쓰러뜨리기엔 이르다.'], qi)
  if (!(st.damage > 0)) return pickLine(['그게 전부인가?', '스치지도 않았다.'], qi)
  if (st.crit) return pickLine(['크아악…! 한꺼번에…!', '이 정도일 줄은…!', '방어가… 뚫렸다!'], qi)
  if (st.players > 0 && st.correct / st.players >= 0.5) return pickLine(['제법이군.', '꽤 날카롭다…!', '방심했다…!'], qi)
  return pickLine(['그 정도로는 쓰러지지 않는다.', '아직 멀었다.', '조금 따끔했을 뿐이다.'], qi)
}
// 문제를 푸는 동안 — 새 보스의 첫 문제, 체력이 얼마 안 남았을 때만
export function bossTaunt(boss, qi = 0) {
  if (!boss) return ''
  if (boss.maxHp > 0 && boss.hp / boss.maxHp <= 0.3) return pickLine(['아직… 끝나지 않았다…!', '여기서 물러설 수는 없다!'], qi)
  if (qi === boss.from) return pickLine(['나를 넘을 수 있겠느냐.', '어디, 실력을 보여 봐라.', '오너라, 도전자들이여.'], boss.index || 0)
  return ''
}
// 보스가 화난 상태인지(체력 30% 이하) — 붉게 달아오르고 더 빨리 움직인다
export const bossRaging = (boss) => !!boss && boss.maxHp > 0 && boss.hp > 0 && boss.hp / boss.maxHp <= 0.3

// ═══════════════ 각자 속도 모드 ═══════════════
// 같은 문제를 함께 푸는 대신, 학생마다 자기 속도로 문제를 풀어 나간다.
// 맞히면 바로 보스 체력이 깎이고 다음 문제로 넘어간다 — 빠른 친구는 기다리지 않고, 느린 친구도 쫓기지 않는다.
export const RAID_MODES = {
  rush: { id: 'rush', label: '⚡ 각자 속도로', desc: '자기 속도로 풀고, 맞힐 때마다 바로 공격해요' },
  sync: { id: 'sync', label: '📺 다 같이 한 문제씩', desc: 'TV에 뜬 같은 문제를 함께 풀어요' },
}
// 선생님은 전투 시간만 정한다. 시간이 끝날 때까지 보스가 계속 나온다 — 쓰러뜨릴수록 더 센 보스가 나오고,
// 문제도 끝이 없다. 빨리 푸는 친구는 그만큼 더 풀고, 반이 많이 풀수록 보스를 더 많이 잡는다.
export const RUSH_TOTALS = [600, 900, 1200, 1800]
export const RUSH_TOTAL = 900
export const RUSH_POOL = 300 // 한 판에 싣는 문제 수(많아야) — 학생마다 차례가 다르고, 다 풀면 새 차례로 다시 돈다
export const RUSH_MIN_LEFT = 40 // 이보다 적게 남았으면 새 보스를 부르지 않고 끝낸다
// ─── 에너지와 스킬 ───
// 맞히면 에너지가 1칸, 연속 정답 3번째마다 1칸 더 찬다. 틀려도 모은 에너지는 줄지 않는다.
// 다 차면 학생이 스킬 단추를 눌러 쓴다(언제 쓸지는 스스로 고른다). 효과는 직업마다 다르다(data/raidHeroes.js).
export const ENERGY_MAX = 5
export const STREAK_BONUS = 3

// ─── 마구 찍기 막기 ───
// 찍어서 맞히는 것이 제대로 푸는 것보다 이득이면 아이들은 금방 찍기 시작한다. 그래서:
// · 고르는 문제는 문제가 보이고 아주 잠깐(0.7~1.5초) 뒤에야 보기를 누를 수 있다 — 손이 먼저 나가는 것만 막는다.
//   처음에는 1.8~4.5초였는데, 아이들이 '읽는 시간 때문에 보기가 너무 늦게 눌린다'고 해서 줄였다.
//   찍는 것은 이 시간이 아니라 아래의 쉬는 시간과 '찍기 멈춤'이 막는다(찍으면 손해라는 것은 시험이 지킨다).
//   again: 이미 읽은 문제(틀려서 다시 나온 문제·보스가 바뀌거나 쉬고 와서 다시 보이는 문제)는 잘못 누르는 것만 막는다.
// · 틀리면 정답과 풀이를 보고 나서 넘어간다. 연달아 틀릴수록 그 시간이 길어진다(4초 → 8초 → 12초).
const STUN_STEPS = [4000, 8000, 12000]
export const stunMs = (wrongRun) => STUN_STEPS[Math.min(STUN_STEPS.length, Math.max(1, wrongRun | 0)) - 1]
export const READ_AGAIN_MS = 500
export function readLockMs(q, again = false) {
  if (!q || q.type === 'short_answer') return 0
  if (again) return READ_AGAIN_MS
  return Math.max(700, Math.min(1500, 500 + 20 * String(q.question || '').length))
}
// 고르는 문제를 읽을 만한 시간(ms) — 보기를 잠그는 데는 쓰지 않는다. '빨리 찍은 답'을 가릴 때만 쓴다(guessFastMs)
const readNeedMs = (q) => Math.max(1800, Math.min(4500, 1200 + 55 * String(q.question || '').length))

// ─── 찍기 멈춤 ───
// 위의 쉬는 시간(4~12초)만으로는 계속 찍는 아이를 막지 못한다. 찍어서 계속 틀리면 잠깐 멈춘다. 두 가지로 알아챈다:
// · 빨리 찍은 답 — 문제를 풀 만한 시간(guessFastMs)이 안 됐는데 낸 틀린 답. 최근 GUESS_SEEN문제 안에 GUESS_FAST번이면 멈춘다.
//   멈춤은 20초 → 30초 → 45초로 길어지고, 맞히면 처음(20초)으로 돌아간다.
// · 연달아 틀림 — 천천히 풀었어도 GUESS_RUN번 연달아 틀리면 20초 멈춘다. 그 뒤로도 맞힐 때까지 틀릴 때마다 20초
//   (길어지지 않는다 — 몰라서 틀리는 아이를 벌주려는 것이 아니라 풀이를 읽게 하려는 것).
// 치유 역할의 '깨우기'로는 풀리지 않는다. 기록: gh 최근 답(o 맞힘 · x 틀림 · f 빨리 찍어 틀림) · gl 멈춤 단계 · gz 멈춘 횟수
export const GUESS_STEPS = [20000, 30000, 45000]
export const GUESS_SEEN = 4
export const GUESS_FAST = 2
export const GUESS_RUN = 4
// 문제를 풀 만한 시간(ms) — 문제가 보인 때부터 이보다 빨리 낸 틀린 답은 '찍은 답'으로 본다.
// 고르는 문제: 읽을 만한 시간 + 2초(3.8~6.5초). 쓰는 문제: 5~8초(문제가 길수록 길다).
export function guessFastMs(q) {
  if (!q) return 0
  if (q.type === 'short_answer') return Math.max(5000, Math.min(8000, 2500 + 70 * String(q.question || '').length))
  return readNeedMs(q) + 2000
}
// 방금 낸 답으로 멈춤이 걸리는가. wrongRun: 이 답까지 연달아 틀린 수.
// 돌려주는 것: { gh, gl, gz, pause 멈추는 시간(ms, 0이면 멈추지 않는다), why 'fast' | 'run' | '' }
export function guessCheck(st, ok, fast, wrongRun) {
  const s = st || {}
  const mark = ok ? 'o' : fast ? 'f' : 'x'
  const gh = (String(s.gh || '') + mark).slice(-GUESS_SEEN)
  if (ok) return { gh, gl: 0, gz: s.gz || 0, pause: 0, why: '' }
  const quick = mark === 'f' && [...gh].filter((c) => c === 'f').length >= GUESS_FAST
  if (quick) {
    const gl = (s.gl || 0) + 1
    return { gh: '', gl, gz: (s.gz || 0) + 1, pause: GUESS_STEPS[Math.min(gl, GUESS_STEPS.length) - 1], why: 'fast' }
  }
  // 연달아 틀림 — 단계를 올리지 않는다(찍다가 걸린 적이 있으면 그 단계의 시간만큼, 없으면 20초)
  if (wrongRun >= GUESS_RUN) return { gh, gl: s.gl || 0, gz: (s.gz || 0) + 1, pause: GUESS_STEPS[Math.min(Math.max(1, s.gl || 0), GUESS_STEPS.length) - 1], why: 'run' }
  return { gh, gl: s.gl || 0, gz: s.gz || 0, pause: 0, why: '' }
}

// 문제 하나의 기본 피해 — 어려운 문제(난이도 3)는 2
export const baseDamage = (q) => ((Number(q?.difficulty) || 1) >= 3 ? 2 : 1)
// 한 문제를 푸는 데 걸릴 만한 시간(초) — 보스 체력을 정할 때만 쓴다
export function expectedSecs(q) {
  const base = q.type === 'true_false' ? 8 : q.type === 'multiple_choice' ? 14 : 28
  return base + (q.figure ? 5 : 0) + Math.min(10, Math.floor(String(q.question || '').length / 20))
}
// 맞힌 답 하나의 평균 피해 — 기본 피해에 스킬 몫을 더한다(에너지 5칸 = 정답 4개쯤에 피해 4쯤, 바로 안 쓰는 때가 있어 조금 낮춰 잡는다)
export function avgDamage(pool) {
  return (pool.length ? pool.reduce((n, q) => n + baseDamage(q), 0) / pool.length : 1) + 0.8
}
// secs초 동안 한 명이 풀 만한 문제 수
export function rushReach(pool, secs) {
  const avg = pool.length ? pool.reduce((n, q) => n + expectedSecs(q), 0) / pool.length : 20
  return secs / (avg + 2)
}

// ─── 끝없이 나오는 보스 ───
// 보스 한 마리를 잡는 데 걸렸으면 하는 시간(초) — 뒤로 갈수록 길어진다
export const rushBossSecs = (index) => Math.min(320, 200 + index * 40)
// 지금까지 쓴 시간·남은 시간 — 보스 기록(bossLog)에서. 등장·결과 장면은 전투 시간에 넣지 않는다.
export const rushLeft = (total, log = []) => Math.max(0, total - log.reduce((n, b) => n + (b.usedSecs || 0), 0))
// 한 명이 1초에 줄 만한 피해(어림) — 정답률 75%로 본다
const guessPace = (pool) => (rushReach(pool, 60) / 60) * 0.75 * avgDamage(pool)
// 이 반의 실제 속도가 어림의 몇 배인가 — 가장 최근 보스와 싸운 기록에서
export function rushSpeed(pool, log = []) {
  const last = [...log].reverse().find((b) => b.usedSecs > 0 && b.players > 0 && b.dealt > 0)
  if (!last) return null
  return Math.max(0.25, Math.min(4, last.dealt / last.usedSecs / last.players / guessPace(pool)))
}
// 다음 보스 — 돌려주는 것: { index, final, bonus, maxHp, name, art, emoji, tier }. 시간이 거의 없으면 null(끝).
// · 체력 = 학생 수 × 한 명의 속도 × 목표 시간. 반이 빨랐으면 체력도 오르지만 절반만(제곱근) 따라간다
//   — 그래서 빨리 푸는 반일수록 보스를 더 많이 만난다.
// · 최종 보스까지 잡고도 시간이 남으면 숨은 보스(bonus)가 나온다.
// · 남은 시간이 보스 한 마리 몫밖에 안 되면 최종 보스(용) — 반의 속도로 시간 안에 잡을 만한 체력으로 맞춘다.
export function nextRushBoss({ bosses, log = [], total, players, pool }) {
  const left = rushLeft(total, log)
  if (left < RUSH_MIN_LEFT || !bosses.length) return null
  const index = log.length
  const want = rushBossSecs(index)
  const final = left <= want * 1.3
  const speed = rushSpeed(pool, log)
  const pace = guessPace(pool) * (speed == null ? 1 : final ? speed : Math.sqrt(speed))
  const secs = final ? left * 0.8 : want
  const maxHp = Math.max(1, players, Math.round(Math.max(1, players) * pace * secs))
  const met = new Set(log.map((b) => b.art))
  const fresh = bosses.filter((b) => !met.has(b.art))
  const who = (final && (fresh.find((b) => b.tier === 3) || bosses.find((b) => b.tier === 3))) || fresh[0] || bosses[index % bosses.length]
  return { index, final, bonus: log.some((b) => b.final), maxHp, name: who.name, art: who.art, emoji: who.emoji, tier: who.tier }
}
// 나올 보스의 차례 — 모두 다른 25마리. 문지기 → 강적 → 군주가 되풀이되고(단계에 맞는 보스), 여섯 갈래가 제비뽑기로 골고루 섞인다.
// 해골도 그 가운데 하나다 — 여섯 마리에 한 번쯤, 어느 자리에 나올지는 판마다 다르다.
export function planRushBosses(seed = 1) {
  const rnd = seededRandom(seed)
  const [gate, foe, lord] = [1, 2, 3].map((t) => shuffled(BOSS_ROSTER.filter((b) => b.tier === t), rnd))
  const out = []
  const seen = []
  while (gate.length || foe.length || lord.length) {
    const before = out[out.length - 1]?.family
    // 한 바퀴(문지기 → 강적 → 군주)를 고를 때는 군주부터 — 고를 수 있는 갈래가 가장 적다
    const c = lord.length ? takeVaried(lord, seen, [], rnd) : null
    const a = gate.length ? takeVaried(gate, seen, [before], rnd) : null
    const b = foe.length ? takeVaried(foe, seen, [a ? a.family : before, c?.family], rnd) : null
    for (const x of [a, b, c]) if (x) out.push(x)
  }
  return out.map(({ name, art, emoji, tier }) => ({ name, art, emoji, tier }))
}
// 끝난 뒤 별 — 최종 보스를 잡았거나 나타난 보스를 모두 잡았으면 별 셋
export function rushGrade(log) {
  const n = log.filter((b) => b.defeated).length
  if (!n) return { stars: 0, title: '다음엔 꼭!', text: '보스가 끝까지 버텼어요. 다시 도전해요' }
  if (n === log.length) return { stars: 3, title: '완벽한 승리!', text: `나타난 보스 ${n}마리를 모두 물리쳤어요` }
  if (log.some((b) => b.final && b.defeated)) return { stars: 3, title: '완벽한 승리!', text: `최종 보스까지 ${n}마리를 물리쳤어요` }
  if (n >= 2) return { stars: 2, title: '승리!', text: `보스 ${n}마리를 물리쳤어요` }
  return { stars: 1, title: '아슬아슬!', text: '보스 1마리를 물리쳤어요' }
}

function hashText(text) {
  let h = 2166136261
  for (const ch of String(text)) h = Math.imul(h ^ ch.codePointAt(0), 16777619)
  return (h >>> 0) % 2147483646 + 1
}
// 학생마다 다른 문제 차례 — 돌려주는 것은 questions의 번호 목록.
// 고른 단원을 모두 섞고, 10문제마다 쉬운 것에서 어려운 것으로 간다.
// 같은 학생이면 언제나 같은 차례(새로고침해도 그대로). lap: 다 풀고 다시 도는 바퀴 — 바퀴마다 차례가 새로 섞인다.
export function rushOrder(questions, who, lap = 0) {
  const all = shuffled(questions.map((_, i) => i), seededRandom(hashText(`${who}:${lap}`)))
  const out = []
  for (let s = 0; s < all.length; s += 10) out.push(...all.slice(s, s + 10).sort((a, b) => (Number(questions[a].difficulty) || 2) - (Number(questions[b].difficulty) || 2)))
  return out
}
// 이 학생이 t번째(0부터)로 풀 문제의 번호 — 끝이 없다
export function rushQuestionAt(questions, who, t) {
  const n = questions.length
  if (!n) return -1
  let order = null
  // 바퀴가 바뀌는 자리에서 방금 푼 문제가 바로 또 나오지 않게, 겹치면 맨 뒤로 보낸다
  for (let lap = 0; lap <= Math.floor(t / n); lap++) {
    const last = order?.[n - 1]
    order = rushOrder(questions, who, lap)
    if (n > 1 && order[0] === last) order.push(order.shift())
  }
  return order[t % n]
}

// 그 보스에게 피해를 더한 기록
function hurt(st, bossIndex, damage) {
  const key = String(bossIndex)
  return { d: (st.d || 0) + damage, bd: { ...(st.bd || {}), [key]: (st.bd?.[key] || 0) + damage } }
}
// ─── 포인트와 '다시 도전' ───
// 맞히면 1점, 어려운 문제는 2점(준 피해가 아니라 푼 문제로만 — 센 무기를 가진 친구가 포인트까지 더 벌지 않게).
// 틀린 문제는 다섯 문제쯤 뒤에 한 번 다시 나오고, 이번에 맞히면 1점을 더 준다.
//   더 주는 점수가 크면 일부러 틀리는 게 이득이 된다: 쉬운 문제를 틀렸다가 맞히면 두 번에 2점 — 두 문제를 바로 맞힌 것과 같다.
export const RETRY_GAP = 5
export const RETRY_BONUS = 1
export const questionPoints = (q, retry = false) => baseDamage(q) + (retry ? RETRY_BONUS : 0)
// 이 학생이 지금 풀 문제 { idx, retry } — 다시 도전할 차례가 된 문제가 있으면 그것부터, 없으면 내 차례의 다음 문제
export function rushNext(questions, who, stats) {
  const t = stats?.t || 0
  const due = stats?.rq?.[0]
  if (due && t >= due.a && questions[due.i]) return { idx: due.i, retry: true }
  return { idx: rushQuestionAt(questions, who, Math.max(0, t - (stats?.rt || 0))), retry: false }
}
// 한 문제에 답한 뒤의 내 기록.
// s 맞힌 수 · d 준 피해 · k 지금 연속 정답 · b 가장 긴 연속 · t 푼 문제 수 · w 지금 연달아 틀린 수
// bd[보스] 그 보스에게 준 피해 · e 에너지 · u 스킬을 쓴 횟수 · fx 걸려 있는 스킬 효과 { n 남은 문제 수, plus, double, guard }
// x[문제 번호] 그 문제를 틀린 횟수 — 끝난 뒤 '많이 틀린 문제'와 내 오답 보기에 쓴다
// pt 이번 판에서 모은 포인트 · rq 다시 도전할 문제들 [{ i 문제 번호, a 몇 문제를 푼 뒤에 }] · rt 다시 도전한 횟수
// (own 산 무기 · wp 들고 있는 무기는 화면이 적는다 — 여기서는 그대로 둔다)
// every: 무기의 힘 — every번 맞힐 때마다 공격 +1(0이면 무기 없음). retry: 다시 도전한 문제인지
// 돌려주는 것: damage 준 피해 · power 스킬로 더해진 피해 · arm 무기로 더해진 피해 · points 얻은 포인트 · energy 이번에 찬 에너지 · kept 틀렸지만 연속이 지켜졌는지
// mult: 보스가 비틀거리는 동안(그로기)의 피해 배수 — 포인트는 그대로다
// fast: 문제를 풀 만한 시간이 안 됐는데 낸 답인가(찍기 멈춤에 쓴다) → 돌려주는 것에 pause(멈추는 시간 ms) · why가 더해진다
export function rushAnswer(stats, bossIndex, q, ok, qIndex = null, { every = 0, retry = false, mult = 1, fast = false } = {}) {
  const st = stats || {}
  const fx = st.fx?.n > 0 ? st.fx : null
  const kept = !ok && !!fx?.guard && (st.k || 0) > 0
  const k = ok ? (st.k || 0) + 1 : kept ? st.k : 0
  const s = (st.s || 0) + (ok ? 1 : 0)
  const t = (st.t || 0) + 1
  const base = ok ? baseDamage(q) : 0
  const power = ok ? base * (fx?.double ? 1 : 0) + (fx?.plus || 0) : 0
  const arm = ok && every > 0 && s % every === 0 ? 1 : 0
  const damage = (base + power + arm) * Math.max(1, mult)
  const points = ok ? questionPoints(q, retry) : 0
  const e = Math.min(ENERGY_MAX, (st.e || 0) + (ok ? 1 + (k % STREAK_BONUS === 0 ? 1 : 0) : 0))
  const x = { ...(st.x || {}) }
  const rq = retry ? (st.rq || []).slice(1) : [...(st.rq || [])]
  if (!ok && qIndex != null) {
    const key = String(qIndex)
    x[key] = (x[key] || 0) + 1
    // 처음 틀린 문제만 한 번 다시 — 다시 도전하는 문제 사이에는 새 문제가 하나는 끼게
    if (x[key] === 1) rq.push({ i: qIndex, a: Math.max(t + RETRY_GAP, (rq[rq.length - 1]?.a || 0) + 2) })
  }
  const w = ok ? 0 : (st.w || 0) + 1
  const guess = guessCheck(st, ok, !ok && fast, w)
  return {
    damage,
    power,
    arm,
    points,
    energy: e - (st.e || 0),
    kept,
    pause: guess.pause,
    why: guess.why,
    stats: {
      ...st,
      s,
      k,
      b: Math.max(st.b || 0, k),
      t,
      w,
      gh: guess.gh,
      gl: guess.gl,
      gz: guess.gz,
      ...hurt(st, bossIndex, damage),
      e,
      u: st.u || 0,
      fx: fx && fx.n > 1 ? { ...fx, n: fx.n - 1 } : null,
      x,
      pt: (st.pt || 0) + points,
      rq,
      rt: (st.rt || 0) + (retry ? 1 : 0),
    },
  }
}
// 스킬 쓰기 — skill: 직업의 스킬(data/raidHeroes.js), hpFrac: 보스의 남은 체력(0~1). 에너지가 덜 찼으면 null.
// mult: 그로기 동안의 피해 배수
export function castSkill(stats, bossIndex, skill, hpFrac = 1, mult = 1) {
  const st = stats || {}
  if ((st.e || 0) < ENERGY_MAX || !skill) return null
  const damage = ((skill.now || 0) + (hpFrac > 0.5 ? skill.high || 0 : skill.low || 0) + Math.min(skill.streak || 0, st.k || 0)) * Math.max(1, mult)
  return {
    damage,
    stats: { ...st, ...hurt(st, bossIndex, damage), e: skill.back || 0, u: (st.u || 0) + 1, fx: skill.next ? { ...skill.next } : st.fx || null },
  }
}
// 그 보스가 지금까지 받은 피해(모두의 합)
export const rushDealt = (players, bossIndex) => players.reduce((n, p) => n + (p.bd?.[String(bossIndex)] || 0), 0)
// 공격 순위 — 준 피해가 큰 순. 같으면 같은 등수(그 안에서는 맞힌 수 → 먼저 들어온 순). bossIndex를 주면 그 보스에게 준 피해로.
export function rankRush(players, bossIndex = null) {
  const dmg = (p) => (bossIndex == null ? p.d || 0 : p.bd?.[String(bossIndex)] || 0)
  const list = players
    .map((p) => ({ id: p.id, name: p.name, avatar: p.avatar, hero: p.hero || null, joinedAt: p.joinedAt || 0, score: dmg(p), right: p.s || 0, tried: p.t || 0, best: p.b || 0, skills: p.u || 0, wu: p.wu || 0, mh: p.mh || 0, mk: p.mk || 0, gd: p.gd || 0 }))
    .sort((a, b) => b.score - a.score || b.right - a.right || a.joinedAt - b.joinedAt)
  return list.map((p) => ({ ...p, rank: 1 + list.filter((o) => o.score > p.score).length }))
}
// 반 전체 정답률 — 학생 기록에서
export function rushAccuracy(players) {
  const tried = players.reduce((n, p) => n + (p.t || 0), 0)
  const right = players.reduce((n, p) => n + (p.s || 0), 0)
  return { tried, right, accuracy: tried ? Math.round((right / tried) * 100) : 0 }
}

// 싸우는 동안 보스가 가끔 하는 말 — 남은 체력(0~1)과 남은 시간에 따라. 반 전체에게 하는 말이다.
export function rushTaunt(frac, leftSecs, n = 0) {
  if (leftSecs <= 20 && frac > 0.3) return pickLine(['시간은 내 편이다.', '곧 끝이다. 버티기만 하면 된다.'], n)
  if (frac <= 0.3) return pickLine(['크윽… 힘이 빠진다…!', '이럴 리가 없다…!', '아직이다… 아직 쓰러지지 않는다!'], n)
  if (frac <= 0.7) return pickLine(['제법이군.', '이 힘은 어디서…!', '아직 끝나지 않았다.'], n)
  return pickLine(['오너라, 도전자들이여!', '그 정도로는 흠집도 나지 않는다.', '이 문제들을 넘을 수 있겠느냐.'], n)
}
// 끝난 뒤 칭찬 — 빠른 친구만이 아니라 정확한 친구·꾸준한 친구도 이름이 불리게.
// ranking: [{ id, name, score, right, tried, best }] → [{ icon, title, names, text }]
export function rushAwards(ranking) {
  const out = []
  const top = ranking.filter((p) => p.rank === 1 && p.score > 0)
  const add = (icon, title, who, text) => out.push({ icon, title, names: who.slice(0, 3).map((p) => p.name), more: Math.max(0, who.length - 3), ids: who.map((p) => p.id), text })
  if (top.length) add('⚔️', '공격왕', top, `피해 ${top[0].score}`)
  // 문제왕 — 가장 많이 맞힌 친구(찍은 문제는 세지 않는다)
  const most = ranking.reduce((m, p) => Math.max(m, p.right || 0), 0)
  if (most >= 5) add('📚', '문제왕', ranking.filter((p) => p.right === most), `${most}문제 맞힘`)
  // 정확왕 — 5문제 이상 푼 친구 가운데 정답률이 가장 높은 친구
  const acc = ranking.filter((p) => (p.tried || 0) >= 5).map((p) => ({ ...p, rate: p.right / p.tried }))
  const bestRate = acc.reduce((m, p) => Math.max(m, p.rate), 0)
  if (bestRate > 0) {
    const who = acc.filter((p) => p.rate === bestRate).sort((a, b) => b.tried - a.tried)
    add('🎯', '정확왕', who, `정답률 ${Math.round(bestRate * 100)}%`)
  }
  const bestRun = ranking.reduce((m, p) => Math.max(m, p.best || 0), 0)
  if (bestRun >= 3) add('🔥', '연속왕', ranking.filter((p) => p.best === bestRun), `${bestRun}번 연속`)
  const skills = ranking.reduce((m, p) => Math.max(m, p.skills || 0), 0)
  if (skills >= 2) add('✨', '스킬왕', ranking.filter((p) => p.skills === skills), `${skills}번 사용`)
  return out
}
// 역할 시상 — 역할마다 제 몫을 가장 잘한 친구. 피해 순위와 달리 빨리 풀지 못해도, 보스의 기술이 나올 때 제 역할을 한 친구가 받는다.
// ranking의 role: 역할(tank·dps·magic·heal) · mk: 주인공 역할로 기술을 막은 점수 · mh: 기술을 막는 데 보탠 모든 점수 · gd: 비틀거리는 보스에게 준 피해 · skills: 스킬 횟수
// 돌려주는 것: [{ icon, title, names(셋까지), more(그 밖에 몇 명), ids(받은 사람 모두), text }] — 25명이 함께 하면 같은 점수가 흔해서 함께 받는다
function topBy(list, value) {
  const best = list.reduce((m, p) => Math.max(m, value(p)), 0)
  if (!(best > 0)) return null
  const who = list.filter((p) => value(p) === best)
  return { best, first: who[0], names: who.slice(0, 3).map((p) => p.name), more: Math.max(0, who.length - 3), ids: who.map((p) => p.id) }
}
const prize = (icon, title, top, text) => ({ icon, title, names: top.names, more: top.more, ids: top.ids, text })
export function roleAwards(ranking) {
  const out = []
  const of = (role) => ranking.filter((p) => p.role === role)
  const tank = topBy(of('tank'), (p) => p.mk || 0)
  if (tank) out.push(prize('🛡️', '최고의 방패', tank, `방패 ${tank.best}점`))
  const magic = topBy(of('magic'), (p) => p.mk || 0)
  if (magic) out.push(prize('🔮', '주문 차단왕', magic, `주문 끊기 ${magic.best}점`))
  // 치유 — 치유 스킬(한 번을 6점으로 친다), 독 안개를 걷어 낸 점수, 깨운 친구(한 명을 3점으로)
  const heal = topBy(of('heal'), (p) => (p.skills || 0) * 6 + (p.mk || 0) + (p.wu || 0) * 3)
  if (heal) out.push(prize('💚', '최고의 치유사', heal, heal.first.wu > 0 ? `치유 ${heal.first.skills || 0}번 · 깨우기 ${heal.first.wu}명` : heal.first.skills > 0 ? `치유 스킬 ${heal.first.skills}번` : `정화 ${heal.first.mk}점`))
  const dps = topBy(of('dps'), (p) => p.gd || 0)
  if (dps) out.push(prize('💥', '그로기 공격왕', dps, `그로기 피해 ${dps.best}`))
  // 협동왕 — 역할과 상관없이 보스의 기술을 막는 데 가장 많이 보탠 친구
  const team = topBy(ranking, (p) => p.mh || 0)
  if (team) out.push(prize('🤝', '협동왕', team, `함께 막기 ${team.best}점`))
  return out
}
// 내가 받은 상 — 학생 화면에 보여 준다
export const myAwards = (ranking, id) => (id ? [...rushAwards(ranking), ...roleAwards(ranking)].filter((a) => a.ids.includes(id)) : [])
// 우리 반이 많이 틀린 문제 — 틀린 친구가 많은 순(같으면 틀린 횟수가 많은 순). 두 명 이상 틀린 문제만, 이름은 싣지 않는다.
// 돌려주는 것: [{ i: 문제 번호, who: 틀린 사람 수, n: 틀린 횟수 }]
export function mostMissed(players, limit = 5) {
  const by = new Map()
  for (const p of players)
    for (const [i, n] of Object.entries(p.x || {})) {
      const e = by.get(i) || { i: Number(i), who: 0, n: 0 }
      e.who += 1
      e.n += n
      by.set(i, e)
    }
  return [...by.values()].filter((e) => e.who >= 2).sort((a, b) => b.who - a.who || b.n - a.n || a.i - b.i).slice(0, limit)
}
