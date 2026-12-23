// 숫자를 바꾼 문제 — 25명이 오래 풀어도 문제가 모자라지 않게, 수학 단원의 문제를 틀에서 더 만든다(보스전에서 쓴다).
// 답과 풀이는 모두 계산으로 구한다. 분수 답은 언제나 기약분수(대분수는 '1과2/3' 모양)다.
// 갈래(category) 이름은 원래 단원 문제와 같다 — 선생님 통계에서 같은 갈래로 모이게.
import { frac, fmt, explain } from './fractionDrill.js'
import { seededRandom } from './worksheet.js'

const gcd = (a, b) => (b === 0 ? Math.abs(a) : gcd(b, a % b))
const lcm = (a, b) => (a / gcd(a, b)) * b
const int = (r, lo, hi) => lo + Math.floor(r() * (hi - lo + 1))
const pick = (r, list) => list[Math.floor(r() * list.length)]
// 숫자를 우리말로 읽었을 때의 끝소리(영·일·이·삼…, 십·백도 받침이 있다). 8 = ㄹ 받침
const DIGIT_JONG = [16, 8, 0, 16, 0, 0, 1, 8, 8, 0]
// 받침에 따라 조사 — josa('끈', '을', '를') → '끈을', josa(24, '으로', '로') → '24로'
// 분수는 '4분의 3'처럼 분자로 끝나게 읽으므로 end에 분자를 준다 — josa('3/4', '을', '를', 3) → '3/4을'
export function josa(word, withJong, without, end = word) {
  const last = String(end).slice(-1)
  const c = last.charCodeAt(0) - 0xac00
  const jong = /\d/.test(last) ? DIGIT_JONG[last] : c >= 0 && c < 11172 ? c % 28 : 0
  return word + (withJong === '으로' ? (jong === 0 || jong === 8 ? without : withJong) : jong ? withJong : without)
}

const modeOf = (answer) => (/[/과]/.test(answer) ? 'fraction' : /\./.test(answer) ? 'decimal' : 'integer')
const short = (category, difficulty, question, answer, explanation) => {
  const a = String(answer)
  return { category, difficulty, type: 'short_answer', question, choices: [], answer: a, explanation, inputMode: modeOf(a) }
}

// ─── 분수 도구 ───
const P = (n, d) => ({ kind: 'frac', n, d })
const M = (w, n, d) => ({ kind: 'mixed', w, n, d })
const K = (k) => ({ kind: 'int', k })
const show = (o) => (o.kind === 'int' ? `${o.k}` : o.kind === 'frac' ? `${o.n}/${o.d}` : `${o.w}과${o.n}/${o.d}`)
const val = (o) => (o.kind === 'int' ? frac(o.k) : o.kind === 'frac' ? frac(o.n, o.d) : frac(o.w * o.d + o.n, o.d))
const times = (ops) => ops.map(val).reduce((a, b) => frac(a.n * b.n, a.d * b.d))
function proper(r, lo, hi) {
  for (;;) {
    const d = int(r, lo, hi)
    const n = int(r, 1, d - 1)
    if (gcd(n, d) === 1) return P(n, d)
  }
}
// 시간에 쓰는 분수 — 분으로 바꿨을 때 딱 떨어지는 분모만
const HOUR_DEN = [2, 3, 4, 5, 6, 10, 12]
const POLY = { 3: '삼', 4: '사', 5: '오', 6: '육', 7: '칠', 8: '팔', 9: '구' }
const mixed = (r, wHi, lo, hi) => {
  const f = proper(r, lo, hi)
  return M(int(r, 1, wHi), f.n, f.d)
}
const mulWhy = (ops, unit) => {
  const e = explain(ops)
  return `${e.conversions.length ? `대분수를 가분수로 고쳐요. ${e.conversions.join(', ')}. ` : ''}${e.steps} (${unit})`
}

const FRACTION_MULTIPLY = [
  (r) => {
    const [a, k] = [proper(r, 3, 12), int(r, 2, 9)]
    const [q, u] = pick(r, [
      [`한 병에 주스가 ${show(a)} L씩 들어 있습니다. ${k}병에 든 주스는 모두 몇 L일까요?`, 'L'],
      [`리본 한 도막의 길이가 ${show(a)} m입니다. ${k}도막을 겹치지 않게 이으면 모두 몇 m일까요?`, 'm'],
      [`빵 한 판을 굽는 데 밀가루가 ${show(a)} kg 필요합니다. 빵 ${k}판을 구우려면 밀가루가 몇 kg 필요할까요?`, 'kg'],
      ...(HOUR_DEN.includes(a.d) ? [[`하루에 ${show(a)}시간씩 책을 읽었습니다. ${k}일 동안 책을 읽은 시간은 모두 몇 시간일까요?`, '시간']] : []),
      ...(k >= 3 ? [[`한 변의 길이가 ${show(a)} m인 정${POLY[k]}각형의 둘레는 몇 m일까요?`, 'm']] : []),
    ])
    const why = mulWhy([a, K(k)], u)
    return short('진분수×자연수', 1, q, fmt(times([a, K(k)])), q.includes('각형') ? `정${POLY[k]}각형은 변 ${k}개의 길이가 모두 같아요. ${why}` : why)
  },
  (r) => {
    const [a, k] = [mixed(r, 4, 2, 8), int(r, 2, 6)]
    const [q, u] = pick(r, [
      [`쌀 한 봉지의 무게가 ${show(a)} kg입니다. ${k}봉지의 무게는 모두 몇 kg일까요?`, 'kg'],
      [`물통 하나에 물이 ${show(a)} L씩 들어 있습니다. 물통 ${k}개에 든 물은 모두 몇 L일까요?`, 'L'],
      [`매일 ${show(a)} km씩 걸었습니다. ${k}일 동안 걸은 거리는 모두 몇 km일까요?`, 'km'],
    ])
    return short('대분수×자연수', 2, q, fmt(times([a, K(k)])), mulWhy([a, K(k)], u))
  },
  (r) => {
    const a = proper(r, 3, 9)
    const n = r() < 0.6 ? a.d * int(r, 2, 6) : int(r, 4, 20)
    const [q, u] = pick(r, [
      [`길이가 ${n} m인 끈의 ${show(a)}만큼을 사용했습니다. 사용한 끈은 몇 m일까요?`, 'm'],
      [`밀가루 ${n} kg의 ${show(a)}만큼을 사용하여 빵을 만들었습니다. 빵을 만드는 데 쓴 밀가루는 몇 kg일까요?`, 'kg'],
      [`넓이가 ${n} m²인 텃밭의 ${show(a)}에 상추를 심었습니다. 상추를 심은 넓이는 몇 m²일까요?`, 'm²'],
    ])
    return short('자연수×진분수', n % a.d ? 2 : 1, q, fmt(times([K(n), a])), mulWhy([K(n), a], u))
  },
  (r) => {
    const [a, n] = [mixed(r, 3, 2, 6), int(r, 3, 15)]
    const [q, u] = pick(r, [
      [`빨간 끈의 길이는 ${n} m이고, 파란 끈의 길이는 빨간 끈의 ${show(a)}배입니다. 파란 끈은 몇 m일까요?`, 'm'],
      [`작은 상자의 무게는 ${n} kg입니다. 큰 상자의 무게는 작은 상자의 ${show(a)}배입니다. 큰 상자는 몇 kg일까요?`, 'kg'],
    ])
    return short('자연수×대분수', 2, q, fmt(times([K(n), a])), mulWhy([K(n), a], u))
  },
  (r) => {
    const [a, b] = [proper(r, 2, 9), proper(r, 2, 9)]
    const [q, u] = pick(r, [
      [`가로가 ${show(a)} m, 세로가 ${show(b)} m인 직사각형의 넓이는 몇 m²일까요?`, 'm²'],
      [`우유 ${show(a)} L의 ${show(b)}만큼을 마셨습니다. 마신 우유는 몇 L일까요?`, 'L'],
      [`색 테이프 ${show(a)} m의 ${show(b)}만큼을 사용하여 꽃을 만들었습니다. 꽃을 만드는 데 쓴 색 테이프는 몇 m일까요?`, 'm'],
    ])
    return short('진분수×진분수', 2, q, fmt(times([a, b])), mulWhy([a, b], u))
  },
  (r) => {
    const [a, b] = [mixed(r, 3, 2, 6), mixed(r, 3, 2, 6)]
    const [q, u] = pick(r, [
      [`가로가 ${show(a)} m, 세로가 ${show(b)} m인 직사각형 모양 꽃밭의 넓이는 몇 m²일까요?`, 'm²'],
      [`고양이의 무게는 ${show(a)} kg이고, 강아지의 무게는 고양이의 ${show(b)}배입니다. 강아지의 무게는 몇 kg일까요?`, 'kg'],
    ])
    return short('대분수×대분수', 3, q, fmt(times([a, b])), mulWhy([a, b], u))
  },
  (r) => {
    const [a, b, n] = [proper(r, 2, 6), proper(r, 2, 6), int(r, 2, 10) * 6]
    return short('세 수의 곱셈', 3, `넓이가 ${n} m²인 텃밭의 ${show(a)}에 채소를 심고, 채소를 심은 곳의 ${show(b)}에 고추를 심었습니다. 고추를 심은 넓이는 몇 m²일까요?`, fmt(times([K(n), a, b])), `세 수를 한꺼번에 곱해요. ${mulWhy([K(n), a, b], 'm²')}`)
  },
]

// ─── 소수 — 소수점을 뗀 자연수(v)와 자리 수(p)로 계산해 오차가 없다 ───
const D = (v, p) => ({ v, p })
export function dec({ v, p }) {
  if (!p) return String(v)
  const s = String(v).padStart(p + 1, '0')
  return `${s.slice(0, -p)}.${s.slice(-p)}`.replace(/0+$/, '').replace(/\.$/, '')
}
const decimal = (r, p, lo, hi) => {
  for (;;) {
    const v = int(r, lo, hi)
    if (v % 10) return D(v, p) // 끝자리가 0이면 자리 수가 달라 보인다
  }
}
const decMul = (a, b) => D(a.v * b.v, a.p + b.p)
// '0.8 × 5 = 4.0, 소수점 아래 끝자리 0은 생략해서 4예요' — 끝자리에 0이 생기면 지우는 까닭까지 적는다
const decEq = (a, b) => {
  const c = decMul(a, b)
  const s = String(c.v).padStart(c.p + 1, '0')
  const raw = c.p ? `${s.slice(0, -c.p)}.${s.slice(-c.p)}` : s
  return `${dec(a)} × ${dec(b)} = ${raw === dec(c) ? raw : `${raw}. 소수점 아래 끝자리 0은 생략해서 ${josa(dec(c), '이에요', '예요')}.`}`
}
const decWhy = (a, b) => `소수점을 떼고 ${a.v} × ${b.v} = ${a.v * b.v}. 소수점 아래 자리 수는 ${a.p} + ${b.p} = ${a.p + b.p}자리이므로 ${decEq(a, b)}`
const DECIMAL_MULTIPLY = [
  (r) => {
    const a = r() < 0.6 ? decimal(r, 1, 2, 68) : decimal(r, 2, 12, 385)
    const k = D(int(r, 2, 9), 0)
    const q = pick(r, [
      `물통 하나에 물이 ${dec(a)} L씩 들어 있습니다. 물통 ${k.v}개에 든 물은 모두 몇 L일까요?`,
      `철사 한 도막의 길이가 ${dec(a)} m입니다. ${k.v}도막을 겹치지 않게 이으면 모두 몇 m일까요?`,
      `고구마 한 봉지의 무게가 ${dec(a)} kg입니다. ${k.v}봉지의 무게는 모두 몇 kg일까요?`,
      `하루에 ${dec(a)} km씩 달렸습니다. ${k.v}일 동안 달린 거리는 모두 몇 km일까요?`,
    ])
    return short('(소수)×(자연수)', a.p === 1 ? 1 : 2, q, dec(decMul(a, k)), decWhy(a, k))
  },
  (r) => {
    const n = D(int(r, 3, 28), 0)
    const b = r() < 0.6 ? decimal(r, 1, 2, 35) : decimal(r, 2, 11, 175)
    const q = pick(r, [
      `노란 끈의 길이는 ${n.v} m입니다. 파란 끈의 길이가 노란 끈의 ${dec(b)}배일 때, 파란 끈은 몇 m일까요?`,
      `물이 1분에 ${n.v} L씩 나오는 수도가 있습니다. ${dec(b)}분 동안 나오는 물은 몇 L일까요?`,
      ...(n.v >= 10 ? [`한 시간에 ${n.v} km를 가는 자전거가 있습니다. 같은 빠르기로 ${dec(b)}시간 동안 가는 거리는 몇 km일까요?`] : []),
    ])
    return short('(자연수)×(소수)', b.p === 1 ? 1 : 2, q, dec(decMul(n, b)), decWhy(n, b))
  },
  (r) => {
    const a = decimal(r, 1, 2, 48)
    const b = r() < 0.65 ? decimal(r, 1, 2, 36) : decimal(r, 2, 12, 145)
    const q = pick(r, [
      `가로가 ${dec(a)} m, 세로가 ${dec(b)} m인 직사각형의 넓이는 몇 m²일까요?`,
      `철근 1 m의 무게가 ${dec(a)} kg입니다. 이 철근 ${dec(b)} m의 무게는 몇 kg일까요?`,
      `빨간 끈의 길이는 ${dec(a)} m입니다. 파란 끈의 길이가 빨간 끈의 ${dec(b)}배일 때, 파란 끈은 몇 m일까요?`,
    ])
    return short('(소수)×(소수)', b.p === 1 ? 2 : 3, q, dec(decMul(a, b)), decWhy(a, b))
  },
  (r) => {
    const a = pick(r, [() => decimal(r, 1, 2, 199), () => decimal(r, 2, 12, 1999), () => decimal(r, 3, 101, 9999)])()
    const z = int(r, 1, 3)
    const k = 10 ** z
    const ans = a.p >= z ? D(a.v, a.p - z) : D(a.v * 10 ** (z - a.p), 0)
    return short('곱의 소수점 위치', 1, `구슬 한 개의 무게가 ${dec(a)} g입니다. 똑같은 구슬 ${k}개의 무게는 몇 g일까요?`, dec(ans), `${josa(k, '을', '를')} 곱하면 소수점이 오른쪽으로 ${z}자리 옮겨 가요.${a.p < z ? ' 옮길 자리가 없으면 0을 채워요.' : ''} ${dec(a)} × ${k} = ${dec(ans)}`)
  },
  (r) => {
    const [x, y] = [int(r, 12, 98), int(r, 2, 9)]
    const [p1, p2] = pick(r, [[1, 1], [1, 2], [2, 1], [2, 0], [0, 2]])
    const [a, b] = [D(x, p1), D(y, p2)]
    if (x % 10 === 0) return null
    return short('곱의 소수점 위치', 2, `${x} × ${y} = ${x * y}입니다. 이것을 이용하면 ${dec(a)} × ${dec(b)}의 값은 얼마일까요?`, dec(decMul(a, b)), `소수점 아래 자리 수는 ${p1} + ${p2} = ${p1 + p2}자리예요. 그래서 ${decEq(a, b)}`)
  },
]

// ─── 평균 ───
const AVERAGE_CONTEXT = [
  ['요일별로 읽은 책의 쪽수가', '쪽', '읽은 쪽수'], ['고리 던지기를 하며 판마다 얻은 점수가', '점', '얻은 점수'], ['모둠별로 모은 빈 병의 수가', '개', '모은 빈 병 수'],
  ['줄넘기 기록이', '번', '줄넘기 기록'], ['날마다 운동한 시간이', '분', '운동한 시간'], ['반별 학생 수가', '명', '반별 학생 수'],
]
function dataWithMean(r, n, lo, hi) {
  for (;;) {
    const list = Array.from({ length: n }, () => int(r, lo, hi))
    const sum = list.reduce((a, b) => a + b, 0)
    if (sum % n === 0 && new Set(list).size > 1) return { list, sum, mean: sum / n }
  }
}
const AVERAGE = [
  (r) => {
    const [ctx, u, what] = pick(r, AVERAGE_CONTEXT)
    const { list, sum, mean } = dataWithMean(r, int(r, 3, 6), 12, 48)
    return short('평균 구하기', list.length > 4 ? 2 : 1, `${ctx} ${list.map((v) => `${v}${u}`).join(', ')}입니다. ${what}의 평균은 몇 ${u}일까요?`, mean, `(평균) = (자료의 값을 모두 더한 수) ÷ (자료의 수) = (${list.join(' + ')}) ÷ ${list.length} = ${sum} ÷ ${list.length} = ${mean} (${u})`)
  },
  (r) => {
    const [n, mean] = [int(r, 3, 8), int(r, 11, 45)]
    const [q, u] = pick(r, [
      [`${n}일 동안 읽은 책의 쪽수의 평균이 ${mean}쪽입니다. ${n}일 동안 읽은 책은 모두 몇 쪽일까요?`, '쪽'],
      [`학생 ${n}명이 딴 딸기 수의 평균이 ${mean}개입니다. 학생들이 딴 딸기는 모두 몇 개일까요?`, '개'],
      [`줄넘기를 ${n}회 했습니다. 한 회에 넘은 횟수의 평균이 ${mean}번일 때, ${n}회 동안 넘은 횟수는 모두 몇 번일까요?`, '번'],
    ])
    return short('평균 이용하기', 2, q, n * mean, `(자료의 값을 모두 더한 수) = (평균) × (자료의 수) = ${mean} × ${n} = ${n * mean} (${u})`)
  },
  (r) => {
    const [ctx, u] = pick(r, AVERAGE_CONTEXT.slice(0, 5))
    const { list, sum, mean } = dataWithMean(r, int(r, 4, 5), 12, 48)
    const i = int(r, 0, list.length - 1)
    const rest = sum - list[i]
    const known = list.map((v, k) => (k === i ? '□' : `${v}${u}`)).join(', ')
    return short('평균 이용하기', 3, `${ctx} ${known}이고 평균은 ${mean}${u}입니다. □는 몇 ${u}일까요?`, list[i], `모두 더한 수는 ${mean} × ${list.length} = ${sum}. 아는 수를 더하면 ${rest}이므로 □ = ${sum} − ${rest} = ${list[i]} (${u})`)
  },
  (r) => {
    const a = dataWithMean(r, 4, 12, 40)
    const b = dataWithMean(r, 5, 12, 40)
    if (a.mean === b.mean) return null
    const [hi, lo, name] = a.mean > b.mean ? [a.mean, b.mean, '가'] : [b.mean, a.mean, '나']
    return short('평균 비교하기', 3, `두 모둠의 친구들이 한 명씩 고리를 던져 넣은 개수입니다. 가 모둠: ${a.list.join(', ')} · 나 모둠: ${b.list.join(', ')}. 두 모둠이 넣은 고리 수의 평균은 몇 개 차이일까요?`, hi - lo, `가 모둠 ${a.sum} ÷ 4 = ${a.mean}, 나 모둠 ${b.sum} ÷ 5 = ${b.mean}. ${name} 모둠의 평균이 ${hi} − ${lo} = ${hi - lo} (개) 더 많아요.`)
  },
]

// ─── 직육면체 ───
const CUBOID = [
  (r) => {
    const a = int(r, 3, 25)
    const thing = pick(r, ['정육면체', '정육면체 모양 상자'])
    return short('모서리 길이의 합', 1, `한 모서리의 길이가 ${a} cm인 ${josa(thing, '이', '가')} 있습니다. 모든 모서리의 길이의 합은 몇 cm일까요?`, a * 12, `정육면체의 모서리 12개는 길이가 모두 같아요. ${a} × 12 = ${a * 12} (cm)`)
  },
  (r) => {
    const [a, b, c] = [int(r, 3, 16), int(r, 3, 16), int(r, 3, 16)]
    if (a === b && b === c) return null
    return short('모서리 길이의 합', 2, `가로 ${a} cm, 세로 ${b} cm, 높이 ${c} cm인 직육면체의 모든 모서리의 길이의 합은 몇 cm일까요?`, (a + b + c) * 4, `길이가 같은 모서리가 4개씩 있어요. (${a} + ${b} + ${c}) × 4 = ${a + b + c} × 4 = ${(a + b + c) * 4} (cm)`)
  },
  (r) => {
    const a = int(r, 3, 25)
    return short('모서리 길이의 합', 2, `모든 모서리의 길이의 합이 ${a * 12} cm인 정육면체가 있습니다. 한 모서리의 길이는 몇 cm일까요?`, a, `모서리 12개의 길이가 모두 같으므로 ${a * 12} ÷ 12 = ${a} (cm)`)
  },
  (r) => {
    const [a, b, c] = [int(r, 3, 14), int(r, 3, 14), int(r, 3, 14)]
    const s = a + b + c
    return short('모서리 길이의 합', 3, `직육면체의 모든 모서리의 길이의 합이 ${s * 4} cm입니다. 가로가 ${a} cm, 세로가 ${b} cm이면 높이는 몇 cm일까요?`, c, `가로, 세로, 높이가 4개씩 있으니 (가로 + 세로 + 높이) = ${s * 4} ÷ 4 = ${s}. 높이는 ${s} − ${a} − ${b} = ${c} (cm)`)
  },
  (r) => {
    const [a, b, c] = [int(r, 3, 15), int(r, 3, 15), int(r, 3, 15)]
    return short('직육면체의 겨냥도', 3, `가로 ${a} cm, 세로 ${b} cm, 높이 ${c} cm인 직육면체의 겨냥도에서 보이지 않는 모서리의 길이의 합은 몇 cm일까요?`, a + b + c, `보이지 않는 모서리(점선)는 가로, 세로, 높이가 하나씩 3개예요. ${a} + ${b} + ${c} = ${a + b + c} (cm)`)
  },
  (r) => {
    const [a, b, c] = [int(r, 3, 12), int(r, 3, 12), int(r, 3, 12)]
    const s = a + b + c
    return short('직육면체의 겨냥도', 3, `가로 ${a} cm, 세로 ${b} cm, 높이 ${c} cm인 직육면체의 겨냥도에서 보이는 모서리의 길이의 합은 몇 cm일까요?`, s * 3, `보이는 모서리(실선)는 가로, 세로, 높이가 3개씩 9개예요. (${a} + ${b} + ${c}) × 3 = ${s} × 3 = ${s * 3} (cm)`)
  },
  (r) => {
    const [a, b] = [int(r, 3, 15), int(r, 3, 15)]
    if (a === b) return null
    const c = int(r, 3, 15)
    return short('평행한 면과 수직인 면', 3, `가로 ${a} cm, 세로 ${b} cm, 높이 ${c} cm인 직육면체가 있습니다. 가로 ${a} cm, 세로 ${b} cm인 면과 평행한 면의 둘레는 몇 cm일까요?`, (a + b) * 2, `서로 평행한 두 면은 모양과 크기가 같아요. (${a} + ${b}) × 2 = ${a + b} × 2 = ${(a + b) * 2} (cm)`)
  },
]

// ─── 합동과 대칭 ───
const CONGRUENCE = [
  (r) => {
    const [a, b, c] = [int(r, 5, 12), int(r, 5, 12), int(r, 5, 12)]
    if (new Set([a, b, c]).size < 3 || a + b <= c || a + c <= b || b + c <= a) return null
    const [name, mate, v] = pick(r, [['ㄹㅁ', 'ㄱㄴ', a], ['ㅁㅂ', 'ㄴㄷ', b], ['ㅂㄹ', 'ㄷㄱ', c]])
    return short('합동인 도형의 성질', 2, `삼각형 ㄱㄴㄷ과 삼각형 ㄹㅁㅂ은 서로 합동이고, 점 ㄱ과 점 ㄹ, 점 ㄴ과 점 ㅁ, 점 ㄷ과 점 ㅂ이 대응점입니다. 변 ㄱㄴ은 ${a} cm, 변 ㄴㄷ은 ${b} cm, 변 ㄷㄱ은 ${c} cm일 때, 변 ${name}은 몇 cm일까요?`, v, `변 ${name}의 대응변은 변 ${mate}이에요. 대응변의 길이는 서로 같으므로 ${v} cm예요.`)
  },
  (r) => {
    const [a, b] = [int(r, 5, 16) * 5, int(r, 5, 16) * 5]
    if (a + b >= 165) return null
    const c = 180 - a - b
    return short('합동인 도형의 성질', 3, `삼각형 ㄱㄴㄷ과 삼각형 ㄹㅁㅂ은 서로 합동이고, 점 ㄱ과 점 ㄹ, 점 ㄴ과 점 ㅁ, 점 ㄷ과 점 ㅂ이 대응점입니다. 각 ㄱ이 ${a}°, 각 ㄴ이 ${b}°일 때, 각 ㅂ은 몇 도일까요?`, c, `각 ㅂ의 대응각은 각 ㄷ이에요. 삼각형의 세 각의 합은 180°이므로 180 − ${a} − ${b} = ${c} (도)`)
  },
  (r) => {
    const a = int(r, 3, 24)
    return short('점대칭도형의 성질', 2, `점 ㅇ이 대칭의 중심인 점대칭도형에서 점 ㄱ의 대응점은 점 ㄹ입니다. 선분 ㄱㅇ의 길이가 ${a} cm일 때, 선분 ㄱㄹ의 길이는 몇 cm일까요?`, a * 2, `대칭의 중심에서 두 대응점까지의 거리는 같아요. ${a} × 2 = ${a * 2} (cm)`)
  },
  (r) => {
    const a = int(r, 3, 24)
    return short('선대칭도형의 성질', 2, `선대칭도형에서 점 ㄴ의 대응점은 점 ㅁ이고, 두 점을 이은 선분 ㄴㅁ의 길이는 ${a * 2} cm입니다. 점 ㄴ에서 대칭축까지의 거리는 몇 cm일까요?`, a, `대칭축은 대응점을 이은 선분을 똑같이 둘로 나눠요. ${a * 2} ÷ 2 = ${a} (cm)`)
  },
  (r) => {
    const s = [int(r, 4, 15), int(r, 4, 15), int(r, 4, 15), int(r, 4, 15)]
    const sum = s.reduce((a, b) => a + b, 0)
    if (Math.max(...s) * 2 >= sum || new Set(s).size < 3) return null
    return short('합동인 도형의 성질', 2, `사각형 ㄱㄴㄷㄹ과 사각형 ㅁㅂㅅㅇ은 서로 합동입니다. 사각형 ㄱㄴㄷㄹ의 네 변의 길이가 ${s.join(' cm, ')} cm일 때, 사각형 ㅁㅂㅅㅇ의 둘레는 몇 cm일까요?`, sum, `합동인 두 도형은 대응변의 길이가 서로 같아서 둘레도 같아요. ${s.join(' + ')} = ${sum} (cm)`)
  },
  (r) => {
    const [a, b, c] = [int(r, 5, 14), int(r, 5, 14), int(r, 5, 14)]
    if (new Set([a, b, c]).size < 3 || a + b <= c || a + c <= b || b + c <= a) return null
    if (c !== Math.max(a, b, c) && c !== Math.min(a, b, c)) return null
    const p = a + b + c
    return short('합동인 도형의 성질', 3, `둘레가 ${p} cm인 삼각형 모양 색종이 두 장이 있습니다. 두 장은 서로 합동입니다. 첫째 색종이의 두 변의 길이가 ${a} cm, ${b} cm일 때, 둘째 색종이의 가장 ${c === Math.max(a, b, c) ? '긴' : '짧은'} 변은 몇 cm일까요?`, c, `합동인 두 도형은 대응변의 길이가 같으니 첫째 색종이의 나머지 한 변을 구하면 돼요. ${p} − ${a} − ${b} = ${c} (cm). 세 변이 ${a} cm, ${b} cm, ${c} cm이므로 가장 ${c === Math.max(a, b, c) ? '긴' : '짧은'} 변은 ${c} cm예요.`)
  },
  (r) => {
    const a = int(r, 6, 60)
    return short('선대칭도형의 성질', 1, `선대칭도형을 대칭축을 따라 잘랐더니 한쪽의 넓이가 ${a} cm²였습니다. 자르기 전 선대칭도형의 넓이는 몇 cm²일까요?`, a * 2, `대칭축으로 나눈 두 도형은 서로 합동이라 넓이가 같아요. ${a} × 2 = ${a * 2} (cm²)`)
  },
  (r) => {
    const a = int(r, 10, 70) * 2
    return short('선대칭도형의 성질', 3, `이등변삼각형은 선대칭도형입니다. 길이가 같은 두 변 사이의 각이 ${a}°인 이등변삼각형에서 나머지 두 각 가운데 한 각의 크기는 몇 도일까요?`, (180 - a) / 2, `대칭축을 따라 접으면 나머지 두 각이 겹쳐서 크기가 같아요. 삼각형의 세 각의 합은 180°이므로 (180 − ${a}) ÷ 2 = ${180 - a} ÷ 2 = ${(180 - a) / 2} (도)`)
  },
  (r) => {
    const [a, b] = [int(r, 4, 20), int(r, 4, 20)]
    if (a === b) return null
    return short('점대칭도형의 성질', 2, `평행사변형 ㄱㄴㄷㄹ은 점대칭도형입니다. 변 ㄱㄴ의 길이가 ${a} cm, 변 ㄴㄷ의 길이가 ${b} cm일 때, 이 평행사변형의 둘레는 몇 cm일까요?`, (a + b) * 2, `점대칭도형은 대응변의 길이가 서로 같아서 ${a} cm인 변과 ${b} cm인 변이 2개씩 있어요. (${a} + ${b}) × 2 = ${a + b} × 2 = ${(a + b) * 2} (cm)`)
  },
]

// ─── 다각형의 넓이 ───
const POLYGON = [
  (r) => {
    const [a, b] = [int(r, 4, 25), int(r, 4, 20)]
    const t = pick(r, ['카드', '메모지', '화단', '도화지', '포장지'])
    const u = t === '화단' ? 'm' : 'cm'
    return short('직사각형넓이', 1, `가로 ${a} ${u}, 세로 ${b} ${u}인 직사각형 모양 ${josa(t, '이', '가')} 있습니다. 넓이는 몇 ${u}²일까요?`, a * b, `직사각형의 넓이 = 가로 × 세로 = ${a} × ${b} = ${a * b} (${u}²)`)
  },
  (r) => {
    const [a, b] = [int(r, 4, 20), int(r, 4, 20)]
    return short('직사각형넓이', 2, `넓이가 ${a * b} cm²인 직사각형이 있습니다. 가로가 ${a} cm이면 세로는 몇 cm일까요?`, b, `세로 = 넓이 ÷ 가로 = ${a * b} ÷ ${a} = ${b} (cm)`)
  },
  (r) => {
    const [a, b] = [int(r, 4, 24), int(r, 3, 18)]
    return short('평행사변형넓이', 1, `밑변의 길이가 ${a} cm, 높이가 ${b} cm인 평행사변형의 넓이는 몇 cm²일까요?`, a * b, `평행사변형의 넓이 = 밑변 × 높이 = ${a} × ${b} = ${a * b} (cm²)`)
  },
  (r) => {
    const [a, b] = [int(r, 4, 20), int(r, 3, 18)]
    return short('평행사변형넓이', 2, `넓이가 ${a * b} cm²인 평행사변형이 있습니다. 밑변의 길이가 ${a} cm이면 높이는 몇 cm일까요?`, b, `높이 = 넓이 ÷ 밑변 = ${a * b} ÷ ${a} = ${b} (cm)`)
  },
  (r) => {
    const [a, b] = [int(r, 4, 24), int(r, 3, 20)]
    if ((a * b) % 2) return null
    return short('삼각형넓이', 1, `밑변의 길이가 ${a} cm, 높이가 ${b} cm인 삼각형의 넓이는 몇 cm²일까요?`, (a * b) / 2, `삼각형의 넓이 = 밑변 × 높이 ÷ 2 = ${a} × ${b} ÷ 2 = ${(a * b) / 2} (cm²)`)
  },
  (r) => {
    const [a, b] = [int(r, 4, 20), int(r, 3, 18)]
    if ((a * b) % 2) return null
    const s = (a * b) / 2
    return short('삼각형넓이', 3, `넓이가 ${s} cm²인 삼각형이 있습니다. 밑변의 길이가 ${a} cm이면 높이는 몇 cm일까요?`, b, `높이 = 넓이 × 2 ÷ 밑변 = ${s} × 2 ÷ ${a} = ${b} (cm)`)
  },
  (r) => {
    const [a, b] = [int(r, 4, 24), int(r, 4, 20)]
    if ((a * b) % 2) return null
    return short('마름모넓이', 2, `두 대각선의 길이가 각각 ${a} cm, ${b} cm인 마름모의 넓이는 몇 cm²일까요?`, (a * b) / 2, `마름모의 넓이 = 한 대각선 × 다른 대각선 ÷ 2 = ${a} × ${b} ÷ 2 = ${(a * b) / 2} (cm²)`)
  },
  (r) => {
    const [a, b, c, d] = [int(r, 5, 16), int(r, 5, 14), int(r, 3, 12), int(r, 3, 12)]
    if (c >= a || d >= b) return null // 오려 낼 만큼 종이가 커야 한다
    return short('넓이차합', 3, `가로 ${a} cm, 세로 ${b} cm인 직사각형 종이에서 가로 ${c} cm, 세로 ${d} cm인 직사각형만큼 오려 냈습니다. 남은 종이의 넓이는 몇 cm²일까요?`, a * b - c * d, `${a} × ${b} = ${a * b}, ${c} × ${d} = ${c * d}. 남은 넓이는 ${a * b} − ${c * d} = ${a * b - c * d} (cm²)`)
  },
]

// ─── 분수의 덧셈과 뺄셈 ───
// 통분 → 자연수끼리·분수끼리 → 받아올림·받아내림 → 약분까지 한 단계씩 적는다
export function addSubWhy(a, op, b) {
  const [A, B] = [a, b].map((o) => (o.kind === 'mixed' ? o : { ...o, w: 0 }))
  const L = lcm(A.d, B.d)
  const [an, bn] = [(A.n * L) / A.d, (B.n * L) / B.d]
  const m = (w, n) => (n === 0 ? String(w) : w ? `${w}과${n}/${L}` : `${n}/${L}`)
  const steps = [`${show(a)} ${op} ${show(b)} = ${m(A.w, an)} ${op} ${m(B.w, bn)}`]
  let [w, n] = op === '+' ? [A.w + B.w, an + bn] : [A.w - B.w, an - bn]
  const mixedCase = A.w || B.w
  if (op === '−' && n < 0) {
    // 자연수 1을 분수로 바꿔 뺀다
    steps.push(`${m(A.w - 1, an + L)} − ${m(B.w, bn)}`)
    w -= 1
    n += L
  }
  steps.push(m(w, n))
  const total = frac(w * L + n, L)
  if (n >= L && (mixedCase || n > L) && n % L) steps.push(m(w + Math.floor(n / L), n % L))
  const ans = fmt(total)
  if (steps[steps.length - 1] !== ans) steps.push(ans)
  const head = A.d === B.d ? '분모가 같으니 분자끼리 계산해요.' : `분모를 ${josa(L, '으로', '로')} 통분해요.`
  return `${head} ${steps.join(' = ')}`
}
const addSub = (a, op, b) => {
  const [x, y] = [val(a), val(b)]
  const n = op === '+' ? x.n * y.d + y.n * x.d : x.n * y.d - y.n * x.d
  return frac(n, x.d * y.d)
}
// 분모가 서로 다르고 공통분모가 60을 넘지 않는 두 진분수
function twoFracs(r) {
  for (;;) {
    const [a, b] = [proper(r, 2, 12), proper(r, 2, 12)]
    if (a.d !== b.d && lcm(a.d, b.d) <= 60) return [a, b]
  }
}
const ADD_SUB = [
  (r) => {
    const [a, b] = twoFracs(r)
    const [q, u] = pick(r, [
      [`주스 ${show(a)} L와 물 ${show(b)} L를 섞었습니다. 모두 몇 L일까요?`, 'L'],
      [`빨간 끈 ${show(a)} m와 파란 끈 ${show(b)} m를 겹치지 않게 이었습니다. 이은 끈은 몇 m일까요?`, 'm'],
      ...(HOUR_DEN.includes(a.d) && HOUR_DEN.includes(b.d) ? [[`어제는 ${show(a)}시간, 오늘은 ${show(b)}시간 동안 책을 읽었습니다. 이틀 동안 책을 읽은 시간은 모두 몇 시간일까요?`, '시간']] : []),
    ])
    return short('다른분모덧셈', 1, `${q} (약분하여 가장 간단하게)`, fmt(addSub(a, '+', b)), `${addSubWhy(a, '+', b)} (${u})`)
  },
  (r) => {
    let [a, b] = twoFracs(r)
    if (a.n * b.d < b.n * a.d) [a, b] = [b, a]
    const [q, u] = pick(r, [
      [`우유 ${show(a)} L 가운데 ${show(b)} L를 마셨습니다. 남은 우유는 몇 L일까요?`, 'L'],
      [`끈 ${show(a)} m 가운데 ${show(b)} m를 잘라 썼습니다. 남은 끈은 몇 m일까요?`, 'm'],
      [`집에서 학교까지는 ${show(a)} km, 집에서 공원까지는 ${show(b)} km입니다. 집에서 학교까지는 집에서 공원까지보다 몇 km 더 멀까요?`, 'km'],
    ])
    return short('응용', 1, `${q} (약분하여 가장 간단하게)`, fmt(addSub(a, '−', b)), `${addSubWhy(a, '−', b)} (${u})`)
  },
  (r) => {
    const [f, g] = twoFracs(r)
    const [a, b] = [M(int(r, 1, 4), f.n, f.d), M(int(r, 1, 4), g.n, g.d)]
    const [q, u] = pick(r, [
      [`귤 ${show(a)} kg과 감 ${show(b)} kg을 샀습니다. 산 과일은 모두 몇 kg일까요?`, 'kg'],
      [`오전에 ${show(a)} km, 오후에 ${show(b)} km를 걸었습니다. 하루 동안 걸은 거리는 모두 몇 km일까요?`, 'km'],
    ])
    return short('대분수계산', 2, q, fmt(addSub(a, '+', b)), `${addSubWhy(a, '+', b)} (${u})`)
  },
  (r) => {
    const [f, g] = twoFracs(r)
    const w = int(r, 1, 4)
    const [a, b] = [M(w + int(r, 1, 3), f.n, f.d), M(w, g.n, g.d)]
    const [q, u] = pick(r, [
      [`리본 ${show(a)} m 가운데 ${show(b)} m를 사용했습니다. 남은 리본은 몇 m일까요?`, 'm'],
      [`밀가루 ${show(a)} kg 가운데 ${show(b)} kg으로 빵을 만들었습니다. 남은 밀가루는 몇 kg일까요?`, 'kg'],
    ])
    return short('대분수계산', f.n * g.d < g.n * f.d ? 3 : 2, q, fmt(addSub(a, '−', b)), `${addSubWhy(a, '−', b)} (${u})`)
  },
  (r) => {
    const [f, g] = twoFracs(r)
    const s = addSub(f, '+', g)
    return short('역연산', 3, `어떤 수에서 ${josa(show(f), '을', '를', f.n)} 뺐더니 ${josa(show(g), '이', '가', g.n)} 되었습니다. 어떤 수는 얼마일까요?`, fmt(s), `어떤 수는 거꾸로 더해서 구해요. ${addSubWhy(g, '+', f)}`)
  },
]

// ─── 약분과 통분 ───
const REDUCE = [
  (r) => {
    const f = proper(r, 2, 12)
    const k = int(r, 2, 6)
    const [all, some] = [f.d * k, f.n * k]
    const [q] = [pick(r, [
      `학생 ${all}명 가운데 ${some}명이 체험 학습에 참가했습니다. 참가한 학생은 전체의 얼마인지 기약분수로 나타내세요.`,
      `사탕 ${all}개 가운데 ${some}개를 친구들에게 나누어 주었습니다. 나누어 준 사탕은 전체의 얼마인지 기약분수로 나타내세요.`,
      `전체 ${all}문제 가운데 ${some}문제를 풀었습니다. 푼 문제는 전체의 얼마인지 기약분수로 나타내세요.`,
    ])]
    return short('응용약분', 2, q, `${f.n}/${f.d}`, `${some}/${all}의 분모와 분자를 최대공약수 ${josa(gcd(some, all), '으로', '로')} 나눠요. ${some}/${all} = ${f.n}/${f.d}`)
  },
  (r) => {
    const f = proper(r, 2, 9)
    const k = int(r, 2, 8)
    const up = r() < 0.5
    return up
      ? short('응용약분', 1, `분모가 ${f.d * k}이면서 ${josa(show(f), '과', '와', f.n)} 크기가 같은 분수가 있습니다. 이 분수의 분자는 얼마일까요?`, f.n * k, `분모에 ${josa(k, '을', '를')} 곱했으니 분자에도 ${josa(k, '을', '를')} 곱해요. ${f.n}/${f.d} = ${f.n * k}/${f.d * k}`)
      : short('응용약분', 1, `분수 ${josa(`${f.n * k}/${f.d * k}`, '을', '를', f.n * k)} 기약분수로 나타내세요.`, `${f.n}/${f.d}`, `분모와 분자를 최대공약수 ${josa(k, '으로', '로')} 나눠요. ${f.n * k}/${f.d * k} = ${f.n}/${f.d}`)
  },
  (r) => {
    const p = r() < 0.55 ? 1 : 2
    const v = p === 1 ? int(r, 1, 9) : int(r, 2, 98)
    const base = 10 ** p
    if (p === 2 && v % 10 === 0) return null
    const f = frac(v, base)
    const s = dec(D(v, p))
    return short('소수와분수', p, `물을 ${s} L 마셨습니다. 마신 물의 양을 기약분수로 나타내면 몇 L일까요?`, fmt(f), `${s} = ${v}/${base}${f.d === base ? '. 더 약분되지 않으니 그대로 기약분수예요.' : `이고, 약분하면 ${v}/${base} = ${fmt(f)}`}`)
  },
  (r) => {
    const [a, b] = twoFracs(r)
    const L = lcm(a.d, b.d)
    if (r() < 0.45) return short('크기비교', 1, `두 분수 ${show(a)}, ${josa(show(b), '을', '를', b.n)} 통분할 때, 공통분모가 될 수 있는 수 가운데 가장 작은 수는 얼마일까요?`, L, `가장 작은 공통분모는 두 분모 ${a.d}, ${b.d}의 최소공배수예요. 그래서 ${josa(L, '이에요', '예요')}.`)
    const [an, bn] = [(a.n * L) / a.d, (b.n * L) / b.d]
    if (an === bn) return null
    return {
      category: '크기비교', difficulty: 2, type: 'multiple_choice',
      question: `지우는 우유를 ${show(a)} L, 서준이는 ${show(b)} L 마셨습니다. 더 많이 마신 사람은 누구일까요?`,
      choices: ['지우', '서준', '두 사람이 똑같다'], answer: an > bn ? 0 : 1,
      explanation: `${josa(L, '으로', '로')} 통분하면 ${show(a)} = ${an}/${L}, ${show(b)} = ${bn}/${L}. ${josa(`${Math.max(an, bn)}/${L}`, '이', '가', Math.max(an, bn))} 더 크니 ${an > bn ? '지우가' : '서준이가'} 더 많이 마셨어요.`,
    }
  },
]

// ─── 곱셈구구 ───
const DAN = { 1: '1단과 0의 곱', 2: '2단과 5단', 5: '2단과 5단', 3: '3단과 6단', 6: '3단과 6단', 4: '4단과 8단', 8: '4단과 8단', 7: '7단과 9단', 9: '7단과 9단' }
const TIMES = [
  (r) => {
    const [a, b] = [int(r, 2, 9), int(r, 1, 9)]
    return short(DAN[a], 1, `${a} × ${b}의 값은 얼마일까요?`, a * b, b === 1 ? `${a}씩 1묶음이에요. ${a} × 1 = ${a}` : `${a}씩 ${b}묶음이에요. ${Array(b).fill(a).join(' + ')} = ${a * b}`)
  },
  (r) => {
    const [a, b] = [int(r, 2, 9), int(r, 2, 9)]
    return short(DAN[a], 2, `${a} × □ = ${a * b}에서 □에 알맞은 수는 얼마일까요?`, b, `${a}단에서 ${josa(a * b, '이', '가')} 되는 곳을 찾아요. ${a} × ${b} = ${a * b}이므로 □ = ${b}`)
  },
  (r) => {
    const [a, b] = [int(r, 2, 9), int(r, 2, 9)]
    const [q, u] = pick(r, [
      [`한 봉지에 귤이 ${a}개씩 들어 있습니다. ${b}봉지에 든 귤은 모두 몇 개일까요?`, '개'],
      [`한 줄에 ${a}명씩 ${b}줄로 섰습니다. 모두 몇 명일까요?`, '명'],
      [`꽃병 하나에 꽃을 ${a}송이씩 꽂았습니다. 꽃병 ${b}개에 꽂은 꽃은 모두 몇 송이일까요?`, '송이'],
      [`한 상자에 색연필이 ${a}자루씩 들어 있습니다. ${b}상자에 든 색연필은 모두 몇 자루일까요?`, '자루'],
    ])
    return short('생활 속 곱셈', 2, q, a * b, `${a}씩 ${b}묶음이므로 ${a} × ${b} = ${a * b} (${u})`)
  },
]

export const MAKERS = {
  'bundled:fraction-multiply-5-2-ch1': FRACTION_MULTIPLY,
  'bundled:decimal-multiply-5-2-ch4': DECIMAL_MULTIPLY,
  'bundled:average-chance-5-2-ch6': AVERAGE,
  'bundled:cuboid-5-2-ch5': CUBOID,
  'bundled:congruence-symmetry-5-2-ch3': CONGRUENCE,
  'bundled:polygon-area-5-1-ch6': POLYGON,
  'bundled:fractions-5-1-ch5': ADD_SUB,
  'bundled:fractions-5-1-ch4': REDUCE,
  'bundled:multiplication-2-2-ch2': TIMES,
}
export const canMakeMore = (setId) => !!MAKERS[setId]

function hash(text) {
  let h = 5381
  for (const ch of text) h = ((h * 33) ^ ch.codePointAt(0)) >>> 0
  return h.toString(36)
}
// 단원 setId의 문제를 count개 만든다 — 원래 문제(have)나 서로와 겹치지 않게. 번호는 문제 글에서 정해지므로 같은 문제면 언제나 같은 번호다.
export function makeMore(setId, count, seed = 1, have = []) {
  const makers = MAKERS[setId]
  if (!makers || count <= 0) return []
  const r = seededRandom(seed)
  const seen = new Set(have.map((q) => q.question))
  const out = []
  for (let i = 0; out.length < count && i < count * 40; i++) {
    const q = makers[i % makers.length](r)
    if (!q || seen.has(q.question)) continue
    seen.add(q.question)
    out.push({ id: `more:${hash(`${setId}|${q.question}`)}`, ...q, made: true })
  }
  return out
}
