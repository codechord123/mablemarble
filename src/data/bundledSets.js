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
import joseonSocietyQuestions from './joseonSocietyQuestions.json'
import joseonLateQuestions from './joseonLateQuestions.json'
import joseonLatePlusQuestions from './joseonLatePlusQuestions.json'
import heatQuestions from './heatQuestions.json'
import colonialRuleQuestions from './colonialRuleQuestions.json'
import liberationWarQuestions from './liberationWarQuestions.json'

export const BUNDLED_SETS = [
  // 사회 3단원 — 단원평가를 바탕으로 만든 문제. 주제 둘을 따로 두어서 하나만 하거나 섞어서 할 수 있다
  {
    id: 'bundled:colonial-rule-5-2-ch3-1',
    name: '✊ 사회 5-2 · 3단원 (1) 식민 통치와 저항',
    subject: '사회',
    questions: colonialRuleQuestions,
  },
  {
    id: 'bundled:liberation-war-5-2-ch3-2',
    name: '🕊️ 사회 5-2 · 3단원 (2) 8·15 광복과 6·25 전쟁',
    subject: '사회',
    questions: liberationWarQuestions,
  },
  // 과학 — 교과서·단원평가를 바탕으로 만든 문제
  {
    id: 'bundled:heat-5-2-ch3',
    name: '🌡️ 과학 5-2 · 3단원 열과 우리 생활',
    subject: '과학',
    questions: heatQuestions,
  },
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
  // 사회 — 역사 골든벨(탐험의 지도)의 단원 문제를 옮겨 온 것
  {
    id: 'bundled:joseon-society-5-2-ch2-1',
    name: '🏯 사회 5-2 · 2단원 (1) 유교 문화와 조선 사회',
    subject: '사회',
    questions: joseonSocietyQuestions,
  },
  {
    id: 'bundled:joseon-late-5-2-ch2-2',
    name: '📜 사회 5-2 · 2단원 (2) 조선 후기 사회 변화',
    subject: '사회',
    questions: joseonLateQuestions,
  },
  {
    id: 'bundled:joseon-late-plus-5-2-ch2-2',
    name: '🔥 사회 5-2 · 2단원 (2) 도전! 조선 후기~개항 (심화)',
    subject: '사회',
    questions: joseonLatePlusQuestions,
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

// ─── 여러 단원 섞기 (총정리) ───
// 세트 번호는 'mix:세트1+세트2+…' — 이어하기·마지막 세트 기억에 그대로 쓸 수 있게 글자 하나로 적는다.
// 섞은 문제마다 원래 단원 이름(unit)을 실어서, 오답 노트·통계가 '총정리'가 아니라 원래 단원으로 쌓인다.
export const MIX_PREFIX = 'mix:'
export const isMixId = (id) => typeof id === 'string' && id.startsWith(MIX_PREFIX)
export const mixIdOf = (ids) => MIX_PREFIX + BUNDLED_SETS.filter((s) => ids.includes(s.id)).map((s) => s.id.replace('bundled:', '')).join('+')
export function mixParts(id) {
  if (!isMixId(id)) return []
  const want = id.slice(MIX_PREFIX.length).split('+').map((x) => 'bundled:' + x)
  return BUNDLED_SETS.filter((s) => want.includes(s.id))
}
export function buildMixSet(id) {
  const parts = mixParts(id)
  if (parts.length < 2) return null
  const seen = new Set()
  const questions = []
  for (const s of parts) for (const q of s.questions) {
    if (seen.has(q.id)) continue
    seen.add(q.id)
    questions.push({ ...q, unit: s.name })
  }
  return { id: mixIdOf(parts.map((s) => s.id)), name: `🎓 총정리 (${parts.length}개 단원)`, parts, questions }
}
// 처음 '섞기'를 고르면 체크돼 있는 단원 — 수학 5-2 단원 모두
export const SEMESTER_MIX_IDS = BUNDLED_SETS.filter((s) => s.name.includes('수학 5-2')).map((s) => s.id)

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
