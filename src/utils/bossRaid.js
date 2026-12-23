// 반 전체 보스전 — 규칙 (화면·서버와 상관없는 순수 함수)
// TV에 보스가 나오고, 반 전체가 각자 기기로 같은 문제를 푼다. 맞힌 사람 수만큼 보스 체력이 깎인다.
// 탈락은 없다 — 틀려도 다음 문제를 계속 푼다. 문제를 다 쓰기 전에 체력을 0으로 만들면 보스를 잡는다.
import { isCorrect } from './questionPicker.js'
import { seededRandom } from './worksheet.js'

// 목표 정답률 — 보스 체력 = 학생 수 × 그 보스의 문제 수 × 목표 정답률.
// 반 전체가 이 정답률을 넘기면 보스를 잡는다(학생 수와 상관없이 같은 어려움).
export const RAID_LEVELS = {
  easy: { id: 'easy', label: '순한 맛', target: 0.5, desc: '반의 절반이 맞히면 이겨요', rushDesc: '천천히 풀어도 잡을 수 있어요' },
  normal: { id: 'normal', label: '보통 맛', target: 0.65, desc: '세 명 중 두 명이 맞혀야 해요', rushDesc: '꾸준히 풀어야 잡아요' },
  hard: { id: 'hard', label: '매운 맛', target: 0.8, desc: '다섯 명 중 네 명이 맞혀야 해요', rushDesc: '모두 집중해야 잡아요' },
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

// ─── 보스의 한마디 (TV 말풍선) ───
// 반 전체에게 하는 말이다 — 누구 한 사람을 놀리는 말은 넣지 않는다.
const pickLine = (arr, n) => arr[Math.abs(n | 0) % arr.length]
// 정답 공개 때 — 판정 결과(stats)에 따라
export function bossLine(st, qi = 0) {
  if (!st) return ''
  if (st.defeated) return pickLine(['으아악…! 내가 지다니…', '분하다…! 너희가 이겼다!', '이럴 수가… 완전히 졌어!'], qi)
  if (st.escaped) return pickLine(['흥! 오늘은 이만 봐주지!', '다음엔 각오해라! 후다닥!', '휴… 겨우 살았다!'], qi)
  if (!(st.damage > 0)) return pickLine(['하하하! 하나도 안 아프다!', '어라? 아무 일도 없는데?'], qi)
  if (st.crit) return pickLine(['아야야! 너무 아파!', '한꺼번에 덤비다니… 반칙이야!', '이, 이럴 수가!'], qi)
  if (st.players > 0 && st.correct / st.players >= 0.5) return pickLine(['제법인데…?', '꽤 아프군…!', '윽! 방심했다!'], qi)
  return pickLine(['그 정도로는 안 쓰러져!', '아직 멀었다!', '조금 따끔하군!'], qi)
}
// 문제를 푸는 동안 — 새 보스의 첫 문제, 체력이 얼마 안 남았을 때만
export function bossTaunt(boss, qi = 0) {
  if (!boss) return ''
  if (boss.maxHp > 0 && boss.hp / boss.maxHp <= 0.3) return pickLine(['헉… 헉… 아직이야!', '조, 조금만 더 버티면…!'], qi)
  if (qi === boss.from) return pickLine(['나를 이길 수 있을까?', '어디 한번 맞혀 봐라!', '덤벼라, 용사들아!'], boss.index || 0)
  return ''
}
// 보스가 화난 상태인지(체력 30% 이하) — 붉게 달아오르고 더 빨리 움직인다
export const bossRaging = (boss) => !!boss && boss.maxHp > 0 && boss.hp > 0 && boss.hp / boss.maxHp <= 0.3

// ═══════════════ 각자 속도 모드 ═══════════════
// 같은 문제를 함께 푸는 대신, 학생마다 자기 속도로 문제를 풀어 나간다.
// 맞히면 바로 보스 체력이 깎이고 다음 문제로 넘어간다 — 빠른 친구는 기다리지 않고, 느린 친구도 쫓기지 않는다.
// 보스마다 제한 시간이 있다. 그 안에 체력을 0으로 만들면 잡고, 못 하면 도망간다.
export const RAID_MODES = {
  rush: { id: 'rush', label: '⚡ 각자 속도로', desc: '자기 속도로 풀고, 맞힐 때마다 바로 공격해요' },
  sync: { id: 'sync', label: '📺 다 같이 한 문제씩', desc: 'TV에 뜬 같은 문제를 함께 풀어요' },
}
export const RUSH_SECS = [120, 180, 300] // 보스 한 마리의 제한 시간
export const RUSH_PER_BOSS = 30 // 보스 한 마리가 가진 문제 수(학생마다 차례가 다르다)
export const SPECIAL_EVERY = 3 // 연속 정답 3번마다 필살기(+1)

// ─── 마구 찍기 막기 ───
// 찍어서 맞히는 것이 제대로 푸는 것보다 이득이면 아이들은 금방 찍기 시작한다. 그래서:
// · 고르는 문제는 문제를 읽을 만한 시간이 지나야 보기를 누를 수 있다(읽는 아이는 느끼지 못하는 길이).
// · 틀리면 정답과 풀이를 보고 나서 넘어간다. 연달아 틀릴수록 그 시간이 길어진다(4초 → 8초 → 12초).
const STUN_STEPS = [4000, 8000, 12000]
export const stunMs = (wrongRun) => STUN_STEPS[Math.min(STUN_STEPS.length, Math.max(1, wrongRun | 0)) - 1]
export function readLockMs(q) {
  if (!q || q.type === 'short_answer') return 0
  return Math.max(1800, Math.min(4500, 1200 + 55 * String(q.question || '').length))
}

// 문제 하나의 기본 피해 — 어려운 문제(난이도 3)는 2
export const baseDamage = (q) => ((Number(q?.difficulty) || 1) >= 3 ? 2 : 1)
// 한 문제를 푸는 데 걸릴 만한 시간(초) — 보스 체력을 정할 때만 쓴다
export function expectedSecs(q) {
  const base = q.type === 'true_false' ? 8 : q.type === 'multiple_choice' ? 14 : 28
  return base + (q.figure ? 5 : 0) + Math.min(10, Math.floor(String(q.question || '').length / 20))
}
// 보스 체력 = 학생 수 × (제한 시간 동안 한 명이 풀 만한 문제 수) × 목표 정답률 × (맞힌 답 하나의 평균 피해).
// 평균 피해에는 필살기(연속 3번마다 +1 → 답 하나에 0.3쯤)를 더한다. 적어도 학생 수만큼은 된다(한 명이 한 번씩은 맞혀야 잡는다).
export function rushHp(players, pool, secs, target) {
  const avg = pool.length ? pool.reduce((n, q) => n + expectedSecs(q), 0) / pool.length : 20
  const per = (pool.length ? pool.reduce((n, q) => n + baseDamage(q), 0) / pool.length : 1) + 0.3
  return Math.max(1, players, Math.round(players * (secs / (avg + 2)) * target * per))
}

function hashText(text) {
  let h = 2166136261
  for (const ch of String(text)) h = Math.imul(h ^ ch.codePointAt(0), 16777619)
  return (h >>> 0) % 2147483646 + 1
}
// 학생마다 다른 문제 차례 — 쉬운 문제부터, 같은 난이도 안에서는 학생마다 섞어서.
// 돌려주는 것은 questions의 번호 목록. 같은 학생·같은 보스면 언제나 같은 차례(새로고침해도 그대로).
export function rushOrder(questions, boss, who) {
  const rnd = seededRandom(hashText(`${who}:${boss.index}`))
  const list = []
  for (let i = boss.from; i < boss.to; i++) list.push({ i, t: Number(questions[i]?.difficulty) || 2, r: rnd() })
  return list.sort((a, b) => a.t - b.t || a.r - b.r).map((x) => x.i)
}

// 한 문제에 답한 뒤의 내 기록.
// s 맞힌 수 · d 준 피해 · k 지금 연속 정답 · b 가장 긴 연속 · t 푼 문제 수 · w 지금 연달아 틀린 수
// bd[보스] 그 보스에게 준 피해 · qn[보스] 그 보스에서 푼 문제 수
export function rushAnswer(stats, bossIndex, q, ok) {
  const st = stats || {}
  const key = String(bossIndex)
  const k = ok ? (st.k || 0) + 1 : 0
  const special = ok && k % SPECIAL_EVERY === 0
  const damage = ok ? baseDamage(q) + (special ? 1 : 0) : 0
  return {
    damage,
    special,
    stats: {
      s: (st.s || 0) + (ok ? 1 : 0),
      d: (st.d || 0) + damage,
      k,
      b: Math.max(st.b || 0, k),
      t: (st.t || 0) + 1,
      w: ok ? 0 : (st.w || 0) + 1,
      bd: { ...(st.bd || {}), [key]: (st.bd?.[key] || 0) + damage },
      qn: { ...(st.qn || {}), [key]: (st.qn?.[key] || 0) + 1 },
    },
  }
}
// 그 보스가 지금까지 받은 피해(모두의 합)
export const rushDealt = (players, bossIndex) => players.reduce((n, p) => n + (p.bd?.[String(bossIndex)] || 0), 0)
// 공격 순위 — 준 피해가 큰 순. 같으면 같은 등수(그 안에서는 맞힌 수 → 먼저 들어온 순). bossIndex를 주면 그 보스에게 준 피해로.
export function rankRush(players, bossIndex = null) {
  const dmg = (p) => (bossIndex == null ? p.d || 0 : p.bd?.[String(bossIndex)] || 0)
  const list = players
    .map((p) => ({ id: p.id, name: p.name, avatar: p.avatar, joinedAt: p.joinedAt || 0, score: dmg(p), right: p.s || 0, tried: p.t || 0, best: p.b || 0 }))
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
  if (leftSecs <= 20 && frac > 0.3) return pickLine(['조금만 버티면 내가 이긴다!', '시간이 없을 텐데? 흐흐!'], n)
  if (frac <= 0.3) return pickLine(['아, 안 돼…! 그만!', '이럴 수가…! 힘이 빠진다!', '잠깐, 잠깐! 쉬었다 하자!'], n)
  if (frac <= 0.7) return pickLine(['윽… 제법인데?', '어디서 이런 힘이…!', '아직 안 끝났다!'], n)
  return pickLine(['덤벼라, 꼬마 용사들!', '그 정도로는 간지럽지도 않다!', '이 문제들을 풀 수 있겠느냐?'], n)
}
// 끝난 뒤 칭찬 — 빠른 친구만이 아니라 정확한 친구·꾸준한 친구도 이름이 불리게.
// ranking: [{ id, name, score, right, tried, best }] → [{ icon, title, names, text }]
export function rushAwards(ranking) {
  const out = []
  const top = ranking.filter((p) => p.rank === 1 && p.score > 0)
  if (top.length) out.push({ icon: '⚔️', title: '공격왕', names: top.slice(0, 3).map((p) => p.name), text: `피해 ${top[0].score}` })
  // 정확왕 — 5문제 이상 푼 친구 가운데 정답률이 가장 높은 친구
  const acc = ranking.filter((p) => (p.tried || 0) >= 5).map((p) => ({ ...p, rate: p.right / p.tried }))
  const bestRate = acc.reduce((m, p) => Math.max(m, p.rate), 0)
  if (bestRate > 0) {
    const who = acc.filter((p) => p.rate === bestRate).sort((a, b) => b.tried - a.tried)
    out.push({ icon: '🎯', title: '정확왕', names: who.slice(0, 3).map((p) => p.name), text: `정답률 ${Math.round(bestRate * 100)}%` })
  }
  const bestRun = ranking.reduce((m, p) => Math.max(m, p.best || 0), 0)
  if (bestRun >= 3) out.push({ icon: '🔥', title: '연속왕', names: ranking.filter((p) => p.best === bestRun).slice(0, 3).map((p) => p.name), text: `${bestRun}번 연속` })
  return out
}
