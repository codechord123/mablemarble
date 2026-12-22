// 오답 문제지 — 인쇄용 묶음과 알림장에 붙여 넣을 글.
export const CIRCLED = ['①', '②', '③', '④', '⑤', '⑥', '⑦', '⑧']

export function answerLine(q) {
  if (q.type === 'true_false') return q.answer === 0 ? '○' : '×'
  if (q.type === 'multiple_choice') return `${CIRCLED[q.answer] || q.answer + 1} ${q.choices?.[q.answer] ?? ''}`.trim()
  return String(q.answer).split(/[,，]/)[0].trim()
}

const today = () => {
  const d = new Date()
  return `${d.getMonth() + 1}월 ${d.getDate()}일`
}

// answers: 'end' 맨 뒤에 정답 | 'inline' 문제마다 정답 | 'none' 정답 없이
export function worksheetText({ title, subtitle = '', questions, answers = 'end' }) {
  const lines = [`📒 ${title} (${today()})`]
  if (subtitle) lines.push(subtitle)
  lines.push('')
  questions.forEach((q, i) => {
    lines.push(`${i + 1}. ${q.question}`)
    if (q.type === 'multiple_choice') lines.push(`   ${q.choices.map((c, j) => `${CIRCLED[j]} ${c}`).join('   ')}`)
    else lines.push('   답: ________')
    if (answers === 'inline') lines.push(`   → 정답: ${answerLine(q)}`)
    lines.push('')
  })
  if (answers === 'end') {
    lines.push('[정답과 풀이]')
    questions.forEach((q, i) => lines.push(`${i + 1}. ${answerLine(q)}${q.explanation ? ` — ${q.explanation}` : ''}`))
  }
  return lines.join('\n').trim()
}


// ═══════════ 학습지 만들기 (A4 양면 — 한 면 20칸) ═══════════
// 같은 씨앗(seed)이면 같은 학습지가 나온다 — '다른 문제로'는 씨앗만 바꾼다.
export function seededRandom(seed = 1) {
  let a = (Number(seed) || 1) >>> 0
  return () => {
    a = (a + 0x6d2b79f5) >>> 0
    let t = a
    t = Math.imul(t ^ (t >>> 15), t | 1)
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61)
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}
function shuffled(arr, rnd) {
  const a = [...arr]
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(rnd() * (i + 1))
    ;[a[i], a[j]] = [a[j], a[i]]
  }
  return a
}

// 글자 너비 어림 — 한글·한자는 1, 숫자·영문·띄어쓰기는 0.55 (글자 크기 = 1)
export const textWidth = (s) => [...String(s ?? '')].reduce((w, c) => w + (c.codePointAt(0) > 0x2e80 ? 1 : 0.55), 0)

// ─── 칸 나누기 ───
// A4 한 면은 2단, 한 단에 10칸 = 20칸. 보통 문제는 1칸, 그림 문제·긴 문제는 2칸을 쓴다(넉넉하게 모드는 모두 2칸).
export const SLOT_ROWS = 10
export const SLOTS_PER_PAGE = SLOT_ROWS * 2
const LINE_EM = [24, 27] // 한 줄에 들어가는 글자 수: 보통 글씨 / 작은 글씨
const SIDE_EM = [11.5, 13] // 그림 옆(보기 자리) 한 줄 글자 수
const MAX_LINES = { 1: 4, 2: 9 } // 칸 높이에 들어가는 줄 수(문제 + 보기)
const FIG_Q_LINES = 4 // 그림 칸: 문제 글은 4줄까지, 그림 옆 보기는 7줄까지
const FIG_CHOICE_LINES = 7

const questionLines = (q, em) => Math.max(1, Math.ceil(textWidth(q.question) / em)) + (/\d\/\d/.test(q.question) ? 0.5 : 0) // 분수는 줄이 조금 높다
const choiceWidth = (c) => textWidth(c) + 2.2 // ① 표시와 사이 띄기
// 보기를 줄에 이어 쓸 때 몇 줄이 되는지 — 보기 하나는 줄 가운데서 끊기지 않는다(줄보다 긴 보기만 여러 줄)
function flowLines(choices, em) {
  let lines = 0
  let room = 0
  for (const c of choices) {
    const w = choiceWidth(c)
    if (w > em) {
      lines += Math.ceil(w / em)
      room = 0
    } else if (w <= room) {
      room -= w
    } else {
      lines += 1
      room = em - w
    }
  }
  return lines
}
// 보기 늘어놓기: cols 4(한 줄에 나란히) · 2(두 줄에 나란히) · 0(줄에 이어 쓰기) 와 차지하는 줄 수
export function choiceLayout(q, em) {
  if (q.type !== 'multiple_choice') return { cols: 0, lines: 0 }
  const widest = Math.max(...q.choices.map(choiceWidth))
  if (widest * q.choices.length <= em) return { cols: q.choices.length, lines: 1 }
  const flow = flowLines(q.choices, em)
  if (q.choices.length === 4 && widest * 2 <= em && flow >= 2) return { cols: 2, lines: 2 }
  return { cols: 0, lines: flow }
}

// 이 문제를 어떤 칸에 넣을지: { span: 1|2(칸 수), small: 작은 글씨, cols: 보기 칸 수 } — 2칸에도 안 들어가면 null
export function cellPlan(q, roomy = false) {
  if (q.figure) {
    for (const k of [0, 1]) {
      const side = q.type === 'multiple_choice' ? flowLines(q.choices, SIDE_EM[k]) : 0
      if (questionLines(q, LINE_EM[k]) <= FIG_Q_LINES && side <= FIG_CHOICE_LINES) return { span: 2, small: k === 1, cols: 0 }
    }
    return null
  }
  for (const span of roomy ? [2] : [1, 2]) {
    for (const k of [0, 1]) {
      const ch = choiceLayout(q, LINE_EM[k])
      if (questionLines(q, LINE_EM[k]) + ch.lines <= MAX_LINES[span]) return { span, small: k === 1, cols: ch.cols }
    }
  }
  return null
}

// 학습지에 쓸 수 있는 문제 모음 — 단원(sets)에서 영역·난이도 조건에 맞는 것.
// big: 그림 문제·긴 문제(2칸짜리)도 넣을지. roomy: 넉넉하게(모든 문제가 2칸).
// 문제마다 unit(단원 이름), _plan(칸), 차례(_o: 단원 → 영역 → 난이도 → 원래 순서)를 붙인다.
export function worksheetPool({ sets, categories = null, difficulties = [1, 2, 3], big = false, roomy = false }) {
  const out = []
  sets.forEach((set, si) => {
    const cats = [...new Set(set.questions.map((q) => q.category))]
    set.questions.forEach((q, qi) => {
      if (categories && !categories.includes(q.category)) return
      if (!difficulties.includes(q.difficulty)) return
      const plan = cellPlan(q, roomy)
      if (!plan) return
      if (!big && (q.figure || (!roomy && plan.span === 2))) return
      out.push({ ...q, unit: set.name, _plan: plan, _set: si, _cat: cats.indexOf(q.category), _o: [si, cats.indexOf(q.category), q.difficulty, qi] })
    })
  })
  return out
}
const byOrder = (a, b) => {
  for (let i = 0; i < 4; i++) if (a._o[i] !== b._o[i]) return a._o[i] - b._o[i]
  return 0
}

// 문제를 면 → 단 → 칸에 차례로 놓는다. 단의 남은 칸에 안 들어가는 문제(2칸짜리)는 건너뛰고 들어가는 다음 문제를 먼저 놓는다.
// 돌려주는 것: { pages: [[단, 단], …] 단 = [{ q, n(번호), span } | { filler: true, span }], placed: 번호 순서대로 놓인 문제 }
export function layoutSheet(questions, pages = 2) {
  const rest = [...questions]
  const placed = []
  const out = []
  for (let p = 0; p < pages; p++) {
    const page = []
    for (let c = 0; c < 2; c++) {
      const col = []
      let free = SLOT_ROWS
      while (free > 0) {
        const i = rest.findIndex((q) => q._plan.span <= free)
        if (i < 0) break
        const [q] = rest.splice(i, 1)
        placed.push(q)
        col.push({ q, n: placed.length, span: q._plan.span })
        free -= q._plan.span
      }
      if (free > 0) col.push({ filler: true, span: free })
      page.push(col)
    }
    out.push(page)
  }
  return { pages: out, placed }
}

// 학습지 만들기 — 단원끼리, 그 안에서는 영역끼리 돌아가며 하나씩 뽑아 고르게 담고, 칸이 찰 때까지 채운다.
// pages: 쪽수(2 = 양면 한 장). order: 'book' 단원·영역 순서대로(쉬운 것부터) | 'mixed' 섞어서
// 돌려주는 것: { questions(번호 순서), pages(칸 배치), available(조건에 맞는 문제 수), short(칸을 다 못 채웠는지) }
export function buildWorksheet({ sets, categories = null, difficulties = [1, 2, 3], big = false, roomy = false, pages = 2, order = 'book', seed = 1 }) {
  const rnd = seededRandom(seed)
  const pool = worksheetPool({ sets, categories, difficulties, big, roomy })
  // 단원마다: 영역별로 섞은 줄을 만들고, 영역을 돌아가며 하나씩 꺼낸 한 줄로
  const perSet = sets.map((_, si) => {
    const mine = pool.filter((q) => q._set === si)
    const cats = [...new Set(mine.map((q) => q._cat))].sort((a, b) => a - b)
    const queues = cats.map((c) => shuffled(mine.filter((q) => q._cat === c), rnd))
    const line = []
    for (let i = 0; queues.some((qq) => i < qq.length); i++) for (const qq of queues) if (i < qq.length) line.push(qq[i])
    return line
  })
  const capacity = pages * SLOTS_PER_PAGE
  const picked = []
  let used = 0
  for (let i = 0; used < capacity && perSet.some((l) => i < l.length); i++) {
    for (const l of perSet) {
      if (i >= l.length) continue
      const span = l[i]._plan.span
      if (used + span > capacity) continue // 남은 한 칸에 2칸짜리는 못 넣는다
      picked.push(l[i])
      used += span
    }
  }
  const ordered = order === 'mixed' ? shuffled(picked, rnd) : [...picked].sort(byOrder)
  const sheet = layoutSheet(ordered, pages)
  const filled = sheet.placed.reduce((n, q) => n + q._plan.span, 0)
  return { questions: sheet.placed, pages: sheet.pages, available: pool.length, short: filled < capacity }
}

// 한 문제만 다른 문제로 — 칸 수가 같은 문제 가운데 같은 단원·같은 영역에서, 없으면 같은 단원, 그래도 없으면 아무 데서나.
// 바꿀 게 없으면 그대로 돌려준다.
export function swapQuestion(questions, index, pool, seed = 1) {
  const cur = questions[index]
  if (!cur) return questions
  const used = new Set(questions.map((q) => q.id))
  const free = pool.filter((q) => !used.has(q.id) && q._plan.span === cur._plan.span)
  const rnd = seededRandom(seed)
  const pick = (list) => (list.length ? list[Math.floor(rnd() * list.length)] : null)
  const next =
    pick(free.filter((q) => q._set === cur._set && q._cat === cur._cat && q.difficulty === cur.difficulty)) ||
    pick(free.filter((q) => q._set === cur._set && q._cat === cur._cat)) ||
    pick(free.filter((q) => q._set === cur._set)) ||
    pick(free)
  if (!next) return questions
  const out = [...questions]
  out[index] = next
  return out
}

// 풀이·답 기록지 — 문제는 게임 화면에 나오므로 종이에는 번호와 풀이 자리, 답 칸만 둔다.
// roomy면 한 면 10칸(칸마다 두 칸 높이), 아니면 한 면 20칸. 돌려주는 모양은 layoutSheet와 같다.
export function blankSheet(pages = 2, roomy = false) {
  const span = roomy ? 2 : 1
  const perCol = SLOT_ROWS / span
  let n = 0
  const out = []
  for (let p = 0; p < pages; p++) {
    out.push([0, 1].map(() => Array.from({ length: perCol }, () => ({ blank: true, n: ++n, span }))))
  }
  return { pages: out, total: n }
}
