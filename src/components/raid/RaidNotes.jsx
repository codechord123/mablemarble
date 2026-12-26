import { useState } from 'react'
import MathText from '../ui/MathText.jsx'
import ShapeDiagram from '../ui/ShapeDiagram.jsx'
import { answerText } from '../../utils/bossRaid.js'
import { Ico } from '../../raid/raidArt.jsx'

// 보스전이 끝난 뒤의 풀이 — 학생 기기의 '내가 틀린 문제', TV의 '우리 반이 많이 틀린 문제'

// 학생이 고른 답을 글로(고르는 문제는 보기 번호라서)
function myAnswerText(q, a) {
  if (a == null || a === '') return ''
  if (q.type === 'true_false') return Number(a) === 0 ? 'O' : 'X'
  if (q.type === 'multiple_choice') return String(q.choices?.[a] ?? '')
  return String(a)
}

// items: [{ q, mine, n }] — mine: 내가 낸 답(모르면 null), n: 틀린 횟수
// note: 'saved' 내 오답 노트에 저장했다 · 'saving' · 'fail' 저장 못 함(다음에 다시) · 'guest' 로그인하지 않았다
export function WrongList({ items, note }) {
  const [open, setOpen] = useState(true)
  if (!items.length) return null
  const line = {
    saved: '🎒 내 오답 노트에 저장했어요. 메뉴의 ‘오답 다시 풀기’에서 다시 풀 수 있어요.',
    saving: '🎒 내 오답 노트에 저장하는 중…',
    fail: '📡 아직 오답 노트에 저장하지 못했어요. 다음에 부르마블을 열고 ‘오답 다시 풀기’에 들어가면 저장돼요.',
    guest: '부르마블에 로그인하고 들어오면 틀린 문제가 내 오답 노트에 저장돼요.',
  }[note]
  return (
    <section className="mt-4 w-full max-w-2xl text-left" data-testid="raid-wrong">
      <button type="button" onClick={() => setOpen((v) => !v)} aria-expanded={open} className="flex w-full items-center justify-between rounded-2xl bg-rose-500/25 px-4 py-3 text-lg font-black text-rose-50">
        <span><Ico name="book" /> 내가 틀린 문제 {items.length}개</span>
        <span className="text-sm">{open ? '접기 ▲' : '풀이 보기 ▼'}</span>
      </button>
      {line && <p className={`mt-1.5 px-1 text-sm font-bold ${note === 'fail' ? 'text-amber-200' : 'text-white/75'}`} data-testid="raid-note">{line}</p>}
      {open && (
        <ol className="mt-2 grid gap-2">
          {items.map(({ q, mine, n }) => (
            <li key={q.id} className="rounded-2xl bg-white p-4 text-slate-800">
              <div className="text-xs font-bold text-slate-400">{q.category}{n > 1 ? ` · ${n}번 틀림` : ''}</div>
              <div className="mt-0.5 text-lg font-extrabold leading-snug break-keep"><MathText>{q.question}</MathText></div>
              {q.figure && <ShapeDiagram figure={q.figure} className="mx-auto mt-2 w-full max-w-[240px] [&>svg]:h-auto [&>svg]:w-full" />}
              <div className="mt-2 flex flex-wrap gap-x-4 gap-y-1 text-base font-black">
                <span className="text-emerald-700">정답 <MathText>{answerText(q)}</MathText></span>
                {myAnswerText(q, mine) !== '' && <span className="text-rose-600">내 답 <MathText>{myAnswerText(q, mine)}</MathText></span>}
              </div>
              {q.explanation && <p className="mt-1.5 rounded-xl bg-amber-50 px-3 py-2 text-sm font-bold leading-relaxed text-slate-700"><Ico name="scroll" /> <MathText>{q.explanation}</MathText></p>}
            </li>
          ))}
        </ol>
      )}
    </section>
  )
}

// TV: 한 문제씩 크게. 먼저 문제만 보여 주고, 단추를 누르면 정답과 풀이가 나온다.
// items: [{ q, who }] — who: 틀린 사람 수(이름은 보여 주지 않는다)
export function MissedBoard({ items }) {
  const [at, setAt] = useState(0)
  const [shown, setShown] = useState(false)
  const it = items[Math.min(at, items.length - 1)]
  if (!it) return null
  const { q, who } = it
  const go = (d) => {
    setAt((i) => Math.max(0, Math.min(items.length - 1, i + d)))
    setShown(false)
  }
  return (
    <div className="mt-3 w-full max-w-5xl rounded-3xl bg-white p-5 text-left text-slate-900 sm:p-7" data-testid="raid-missed">
      <div className="flex items-center gap-3 text-base font-extrabold sm:text-xl">
        <span className="rounded-full bg-rose-100 px-3 py-1 text-rose-700">{who}명이 틀렸어요</span>
        <span className="min-w-0 truncate text-slate-400">{q.category}</span>
        <span className="ml-auto shrink-0 text-slate-400">{at + 1} / {items.length}</span>
      </div>
      <div className={q.figure ? 'mt-3 grid items-center gap-5 sm:grid-cols-[minmax(0,2fr)_minmax(0,3fr)]' : 'mt-3'}>
        {q.figure && <ShapeDiagram figure={q.figure} className="mx-auto w-full max-w-[340px] [&>svg]:h-auto [&>svg]:w-full" />}
        <div>
          <div className="text-[clamp(1.4rem,2.7vw,2.5rem)] font-extrabold leading-snug break-keep"><MathText>{q.question}</MathText></div>
          {q.type === 'multiple_choice' && (
            <ol className="mt-3 grid gap-2 sm:grid-cols-2">
              {q.choices.map((c, i) => (
                <li key={i} className={`rounded-2xl px-4 py-2 text-lg font-extrabold sm:text-2xl ${shown && i === q.answer ? 'bg-emerald-600 text-white' : 'bg-slate-100'} ${shown && i !== q.answer ? 'opacity-45' : ''}`}>
                  {'①②③④⑤⑥'[i]} <MathText>{c}</MathText>
                </li>
              ))}
            </ol>
          )}
        </div>
      </div>
      {shown ? (
        <div className="mt-4 rounded-2xl bg-amber-50 px-5 py-4">
          <div className="text-xl font-black text-emerald-700 sm:text-3xl">정답 <MathText>{answerText(q)}</MathText></div>
          {q.explanation && <p className="mt-1.5 text-lg font-bold leading-relaxed text-slate-700 sm:text-2xl"><Ico name="scroll" /> <MathText>{q.explanation}</MathText></p>}
        </div>
      ) : (
        <button onClick={() => setShown(true)} className="rk-btn mt-4 w-full py-3.5 text-xl sm:text-2xl"><Ico name="scroll" /> 정답과 풀이 보기</button>
      )}
      <div className="mt-3 flex justify-between gap-2">
        <button onClick={() => go(-1)} disabled={at === 0} className="rounded-xl bg-slate-100 px-5 py-2.5 text-base font-black disabled:opacity-30">◀ 앞 문제</button>
        <button onClick={() => go(1)} disabled={at >= items.length - 1} className="rounded-xl bg-slate-100 px-5 py-2.5 text-base font-black disabled:opacity-30">다음 문제 ▶</button>
      </div>
    </div>
  )
}
