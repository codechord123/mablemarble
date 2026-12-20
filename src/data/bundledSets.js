// 앱에 기본 내장된 문제 세트 목록. 사용자가 따로 업로드하지 않아도 게임 가능.

import sampleQuestions from './sampleQuestions.json'
import fractionsAddSubQuestions from './fractionsAddSubQuestions.json'
import fractionsQuestions from './fractionsQuestions.json'
import polygonAreaQuestions from './polygonAreaQuestions.json'
import fractionMultiplyQuestions from './fractionMultiplyQuestions.json'
import multiplicationQuestions from './multiplicationQuestions.json'
import dialectQuestions from './dialectQuestions.json'
import congruenceQuestions from './congruenceQuestions.json'
import decimalMultiplyQuestions from './decimalMultiplyQuestions.json'
import averageChanceQuestions from './averageChanceQuestions.json'
import cuboidQuestions from './cuboidQuestions.json'

export const BUNDLED_SETS = [
  {
    id: 'bundled:cuboid-5-2-ch5',
    name: '🧊 수학 5-2 · 5단원 직육면체',
    subject: '수학',
    questions: cuboidQuestions,
  },
  {
    id: 'bundled:average-chance-5-2-ch6',
    name: '📊 수학 5-2 · 6단원 평균과 가능성',
    subject: '수학',
    questions: averageChanceQuestions,
  },
  {
    id: 'bundled:decimal-multiply-5-2-ch4',
    name: '🔢 수학 5-2 · 4단원 소수의 곱셈',
    subject: '수학',
    questions: decimalMultiplyQuestions,
  },
  {
    id: 'bundled:congruence-symmetry-5-2-ch3',
    name: '🔷 수학 5-2 · 3단원 합동과 대칭',
    subject: '수학',
    questions: congruenceQuestions,
  },
  {
    id: 'bundled:fraction-multiply-5-2-ch1',
    name: '✖️ 수학 5-2 · 분수의 곱셈',
    subject: '수학',
    questions: fractionMultiplyQuestions,
  },
  {
    id: 'bundled:korean-dialect-ch3',
    name: '🗣️ 국어 · 3단원 표준어와 방언',
    subject: '국어',
    questions: dialectQuestions,
  },
  {
    id: 'bundled:polygon-area-5-1-ch6',
    name: '📏 수학 5-1 · 6단원 다각형의 넓이 (넓이 구하기)',
    subject: '수학',
    questions: polygonAreaQuestions,
  },
  {
    id: 'bundled:fractions-5-1-ch5',
    name: '➕ 수학 5-1 · 5단원 분수의 덧셈과 뺄셈',
    subject: '수학',
    questions: fractionsAddSubQuestions,
  },
  {
    id: 'bundled:fractions-5-1-ch4',
    name: '📐 수학 5-1 · 4단원 약분과 통분',
    subject: '수학',
    questions: fractionsQuestions,
  },
  {
    id: 'bundled:multiplication-2-2-ch2',
    name: '✳️ 수학 2-2 · 2단원 곱셈구구',
    subject: '수학',
    questions: multiplicationQuestions,
  },
  {
    id: 'bundled:sample-mixed',
    name: '🎲 기본 샘플 (사회/수학/과학/국어)',
    subject: '종합',
    questions: sampleQuestions,
  },
]

export const DEFAULT_BUNDLED_ID = BUNDLED_SETS[0].id

export function getBundledSet(id) {
  return BUNDLED_SETS.find((s) => s.id === id)
}

// 문제 번호들로 어느 내장 세트였는지 알아낸다 — 세트를 적어 두지 않던 예전 '이어하기' 기록용.
// 단원마다 번호 앞머리가 달라서(cu, av, dm …) 가장 많이 겹치는 세트를 고른다. 모르면 null.
export function inferBundledSetId(questionIds = []) {
  const ids = new Set(questionIds)
  if (!ids.size) return null
  let best = null
  let bestHit = 0
  for (const s of BUNDLED_SETS) {
    const hit = s.questions.reduce((n, q) => n + (ids.has(q.id) ? 1 : 0), 0)
    if (hit > bestHit) {
      best = s.id
      bestHit = hit
    }
  }
  return best
}
