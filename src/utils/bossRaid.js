// 반 전체 보스전 — 규칙 (화면·서버와 상관없는 순수 함수)
// TV에 보스가 나오고, 반 전체가 각자 기기로 같은 문제를 푼다. 맞힌 사람 수만큼 보스 체력이 깎인다.
// 탈락은 없다 — 틀려도 다음 문제를 계속 푼다. 문제를 다 쓰기 전에 체력을 0으로 만들면 보스를 잡는다.
import { isCorrect } from './questionPicker.js'
import { seededRandom } from './worksheet.js'

// 목표 정답률 — 보스 체력 = 학생 수 × 그 보스의 문제 수 × 목표 정답률.
// 반 전체가 이 정답률을 넘기면 보스를 잡는다(학생 수와 상관없이 같은 어려움).
export const RAID_LEVELS = {
  easy: { id: 'easy', label: '순한 맛', target: 0.5, desc: '반의 절반이 맞히면 이겨요' },
  normal: { id: 'normal', label: '보통 맛', target: 0.65, desc: '세 명 중 두 명이 맞혀야 해요' },
  hard: { id: 'hard', label: '매운 맛', target: 0.8, desc: '다섯 명 중 네 명이 맞혀야 해요' },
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
// 단원 이름에 맞는 보스. 여러 단원을 섞으면 단원마다 다른 보스가 나온다.
const BOSS_BY_UNIT = [
  [/직육면체/, '🧊', '상자 골렘'],
  [/평균과 가능성/, '🎲', '주사위 마왕'],
  [/소수의 곱셈/, '🫧', '소수점 슬라임'],
  [/합동과 대칭/, '🦋', '거울 나비'],
  [/분수의 곱셈/, '🍕', '조각 도깨비'],
  [/분수의 덧셈/, '🦇', '분수 박쥐'],
  [/약분과 통분/, '🦀', '약분 게'],
  [/다각형의 넓이/, '🦖', '넓이 공룡'],
  [/곱셈구구/, '🐙', '구구단 문어'],
  [/방언|국어/, '🦜', '사투리 앵무새'],
  [/유교|조선|사회|역사/, '👹', '역사 도깨비'],
  [/과학/, '🧪', '실험실 유령'],
  [/영어/, '👽', '알파벳 외계인'],
]
const GENERIC = ['🐲', '문제 드래곤']
const STAGE_TITLE = { 1: [''], 2: ['', ' 대왕'], 3: ['아기 ', '', ' 대왕'] } // 단계가 오를수록 세진다

export function bossOf(unit, stage = 0, stages = 1) {
  const hit = BOSS_BY_UNIT.find(([re]) => re.test(unit || ''))
  const [emoji, name] = hit ? [hit[1], hit[2]] : GENERIC
  const title = STAGE_TITLE[stages] || STAGE_TITLE[3]
  const t = title[Math.min(stage, title.length - 1)]
  return { emoji, name: t.endsWith(' ') ? t + name : name + t }
}

// 문제를 보스에게 나눈다 — 돌려주는 것: [{ name, emoji, unit, from, to }] (from 이상 to 미만, 빈틈없이 이어진다)
// · 단원이 2~6개면 단원마다 보스 한 마리
// · 단원이 하나(또는 너무 많으면) 문제를 셋으로 나눠 아기 → 보통 → 대왕
export function planBosses(questions) {
  const n = questions.length
  if (!n) return []
  const units = [...new Set(questions.map((q) => q.unit || ''))]
  if (units.length >= 2 && units.length <= 6) {
    const out = []
    let from = 0
    for (const u of units) {
      let to = from
      while (to < n && (questions[to].unit || '') === u) to++
      if (to > from) out.push({ ...bossOf(u), unit: u, from, to })
      from = to
    }
    // 단원이 차례대로 모여 있지 않으면(섞인 목록) 단계 보스로
    if (from === n && out.length === units.length) return out
  }
  const stages = n >= 9 ? 3 : n >= 6 ? 2 : 1
  const unit = units.length === 1 ? units[0] : ''
  const out = []
  for (let s = 0; s < stages; s++) {
    const from = Math.round((n * s) / stages)
    const to = Math.round((n * (s + 1)) / stages)
    out.push({ ...bossOf(unit, s, stages), unit, from, to })
  }
  return out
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
    .map((p) => ({ id: p.id, name: p.name, avatar: p.avatar, joinedAt: p.joinedAt || 0, score: board[p.id]?.s || 0, best: board[p.id]?.b || 0 }))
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
