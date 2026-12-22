import { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react'
import { createPortal, flushSync } from 'react-dom'
import { BUNDLED_SETS, isMixId, mixParts } from '../../data/bundledSets.js'
import { useQuestionStore } from '../../stores/questionStore.js'
import MathText from '../ui/MathText.jsx'
import ShapeDiagram from '../ui/ShapeDiagram.jsx'
import { CIRCLED, answerLine, buildWorksheet, worksheetPool, layoutSheet, swapQuestion, blankSheet, SLOTS_PER_PAGE } from '../../utils/worksheet.js'

// 학습지 만들기 — A4 양면(앞 20칸 · 뒤 20칸)으로 바로 인쇄한다.
// · 풀이·답 기록지(기본): 문제는 게임 화면에 무작위로 나오므로 종이에는 번호와 풀이 자리, 답 칸만.
// · 문제 학습지: 단원 문제를 골라 칸마다 문제까지 인쇄하고, 정답지(정답과 풀이)는 따로 인쇄한다.
// 인쇄는 body 바로 아래에 인쇄용 쪽(print-root)을 그려 두고, 인쇄할 때 그것만 보이게 한다.

const SETS = BUNDLED_SETS.filter((s) => s.id !== 'bundled:sample-mixed')
const shortName = (name) => name.replace(/^\S+\s/, '') // 앞의 그림 글자(🧊 등) 빼기

function Choices({ q }) {
  if (q.type !== 'multiple_choice') return null
  const cols = q.figure ? 0 : q._plan.cols
  return (
    <div className={`ws-choices ${cols ? 'ws-cols' : 'ws-flow'}`} style={cols ? { gridTemplateColumns: `repeat(${cols}, minmax(0, 1fr))` } : undefined}>
      {q.choices.map((c, j) => (
        <span key={j} className="ws-choice">
          {CIRCLED[j]} <MathText>{c}</MathText>
        </span>
      ))}
    </div>
  )
}

function Cell({ c, onSwap, mark }) {
  if (c.filler) return <div className="ws-cell ws-filler" style={{ gridRow: `span ${c.span}` }} />
  if (c.blank)
    return (
      <div className="ws-cell ws-blank" style={{ gridRow: `span ${c.span}` }}>
        <div className="ws-num">{c.n}.</div>
        <div className="ws-main">
          <span className="ws-hint">풀이</span>
        </div>
        <div className="ws-answer">
          {mark && <span className="ws-mark">○ · ×</span>}
          <span>답</span>
          <span className="ws-box ws-box-wide" />
        </div>
      </div>
    )
  const { q, n, span } = c
  return (
    <div
      className={`ws-cell ${q._plan.small ? 'ws-small' : ''} ${onSwap ? 'ws-click' : ''}`}
      style={{ gridRow: `span ${span}` }}
      onClick={onSwap ? () => onSwap(n - 1) : undefined}
      title={onSwap ? '누르면 이 문제만 다른 문제로 바뀌어요' : undefined}
      data-qid={q.id}
    >
      <div className="ws-num">{n}.</div>
      <div className="ws-main">
        <div className="ws-q">
          <MathText>{q.question}</MathText>
        </div>
        {q.figure ? (
          <div className="ws-figrow">
            <div className="ws-fig">
              <ShapeDiagram figure={q.figure} />
            </div>
            <Choices q={q} />
          </div>
        ) : (
          <Choices q={q} />
        )}
      </div>
      <div className="ws-answer">
        <span>{q.type === 'true_false' ? '답(○, ×)' : '답'}</span>
        <span className="ws-box" />
      </div>
    </div>
  )
}

function SheetPage({ page, pageNo, pages, title, total, grade, onSwap, blank, mark }) {
  return (
    <div className="ws-page">
      <div className={`ws-head ${pageNo > 1 ? 'ws-head-sub' : ''}`}>
        <div className="ws-title">
          {title}
          {pages > 1 && <span className="ws-pageno"> ({pageNo}쪽)</span>}
        </div>
        {pageNo === 1 && blank ? (
          <div className="ws-name">
            <i />월 <i />일 &nbsp;{grade}학년 <i />반 <i />번 &nbsp;이름 <i className="ws-long" />
            {mark && (
              <>
                {' '}
                &nbsp;맞힌 문제 <i />개
              </>
            )}
          </div>
        ) : pageNo === 1 ? (
          <div className="ws-name">
            {grade}학년 <i />반 <i />번 &nbsp;이름 <i className="ws-long" /> &nbsp;점수 <i /> / {total}
          </div>
        ) : (
          <div className="ws-name">
            이름 <i className="ws-long" />
          </div>
        )}
      </div>
      <div className="ws-body">
        {page.map((col, i) => (
          <div key={i} className="ws-col">
            {col.map((c, j) => (
              <Cell key={c.filler ? `f${j}` : c.blank ? `b${c.n}` : c.q.id} c={c} onSwap={onSwap} mark={mark} />
            ))}
          </div>
        ))}
      </div>
    </div>
  )
}

function AnswerKey({ title, questions, full }) {
  return (
    <div className="ws-key">
      <div className="ws-key-title">정답{full ? '과 풀이' : ''} — {title}</div>
      <ol className={full ? 'ws-key-full' : 'ws-key-short'}>
        {questions.map((q, i) => (
          <li key={q.id}>
            <b>{i + 1}.</b>{' '}
            <b>
              <MathText>{answerLine(q)}</MathText>
            </b>
            {full && q.explanation && (
              <span>
                {' '}
                — <MathText>{q.explanation}</MathText>
              </span>
            )}
          </li>
        ))}
      </ol>
    </div>
  )
}

// 화면 미리 보기 — A4 쪽을 칸 너비에 맞게 줄여서 보여 준다
function Preview({ children, width }) {
  const zoom = Math.min(1, width / 794) // 210mm = 794px
  return (
    <div className="ws-preview" style={{ width: 794 * zoom, height: 1122 * zoom }}>
      <div style={{ zoom }}>{children}</div>
    </div>
  )
}

export default function WorksheetMaker({ onBack }) {
  // 처음엔 게임에서 마지막으로 고른 단원(섞기면 그 단원들)
  const last = useQuestionStore.getState().selectedSetId
  const [unitIds, setUnitIds] = useState(() => {
    const ids = isMixId(last) ? mixParts(last).map((s) => s.id) : [last]
    const ok = ids.filter((id) => SETS.some((s) => s.id === id))
    return ok.length ? ok : [SETS[0].id]
  })
  const [cats, setCats] = useState(null) // null = 모든 영역 (단원 하나일 때만 고른다)
  const [diffs, setDiffs] = useState([1, 2, 3])
  const [roomy, setRoomy] = useState(false)
  const [bigChoice, setBigChoice] = useState(null) // null = 알아서(칸을 못 채우면 넣기)
  const [pages, setPages] = useState(2)
  const [order, setOrder] = useState('book')
  const [seed, setSeed] = useState(() => 1 + Math.floor(Math.random() * 100000))
  const [titleEdit, setTitleEdit] = useState(null)
  const [keyFull, setKeyFull] = useState(true)
  const [custom, setCustom] = useState(null) // 문제를 하나씩 바꾼 뒤의 목록 { key, questions }
  const [printWhat, setPrintWhat] = useState('sheet')
  const [mode, setMode] = useState('blank') // blank: 풀이·답 기록지(문제 없음) | questions: 문제 학습지
  const [mark, setMark] = useState(false) // 기록지에 맞음·틀림 표시 칸을 둘지
  const [blankTitle, setBlankTitle] = useState('부르마블 풀이 학습지')
  const [boxW, setBoxW] = useState(794)
  const boxRef = useRef(null)

  const sets = useMemo(() => SETS.filter((s) => unitIds.includes(s.id)), [unitIds])
  const single = sets.length === 1 ? sets[0] : null
  const allCats = useMemo(() => (single ? [...new Set(single.questions.map((q) => q.category))] : []), [single])
  const categories = single && cats ? cats : null
  const capacity = pages * SLOTS_PER_PAGE

  // 그림·긴 문제(2칸짜리)를 빼고도 칸을 채울 수 있는지 — 못 채우면 알아서 넣는다
  const needBig = useMemo(() => {
    const p = worksheetPool({ sets, categories, difficulties: diffs, big: false, roomy })
    return p.reduce((n, q) => n + q._plan.span, 0) < capacity
  }, [sets, categories, diffs, roomy, capacity])
  const big = bigChoice ?? needBig

  const opts = { sets, categories, difficulties: diffs, big, roomy, pages, order, seed }
  const key = JSON.stringify([unitIds, categories, diffs, big, roomy, pages, order, seed])
  const base = useMemo(() => buildWorksheet(opts), [key]) // eslint-disable-line react-hooks/exhaustive-deps
  const sheet = useMemo(() => {
    if (custom?.key !== key) return base
    const laid = layoutSheet(custom.questions, pages)
    return { ...base, questions: laid.placed, pages: laid.pages }
  }, [base, custom, key, pages])
  const blank = mode === 'blank'
  const paper = useMemo(() => blankSheet(pages, roomy), [pages, roomy])
  const shown = blank ? paper.pages : sheet.pages
  const total = blank ? paper.total : sheet.questions.length

  const grade = single?.name.match(/(\d)-\d/)?.[1] || sets[0]?.name.match(/(\d)-\d/)?.[1] || '5'
  const autoTitle = single ? `${shortName(single.name)} 학습지` : `총정리 학습지 (${sets.length}개 단원)`
  const title = blank ? blankTitle : titleEdit ?? autoTitle

  useLayoutEffect(() => {
    const el = boxRef.current
    if (!el) return
    const measure = () => setBoxW(el.clientWidth)
    measure()
    const ro = typeof ResizeObserver !== 'undefined' ? new ResizeObserver(measure) : null
    ro?.observe(el)
    return () => ro?.disconnect()
  }, [])

  // 인쇄할 때 종이 크기와 여백 — 학습지는 쪽을 꽉 채워 그리고(여백 0), 정답지는 여백을 둔다
  useEffect(() => {
    const style = document.createElement('style')
    style.textContent = `@page { size: A4 portrait; margin: ${printWhat === 'key' ? '12mm' : '0'}; }`
    document.head.appendChild(style)
    return () => style.remove()
  }, [printWhat])

  // 정답지를 인쇄한 뒤에는 다시 학습지가 인쇄되게(Ctrl+P로 바로 인쇄해도 학습지가 나오도록)
  useEffect(() => {
    const back = () => setPrintWhat('sheet')
    window.addEventListener('afterprint', back)
    return () => window.removeEventListener('afterprint', back)
  }, [])

  function toggleUnit(id) {
    const next = unitIds.includes(id) ? unitIds.filter((x) => x !== id) : [...unitIds, id]
    if (!next.length) return
    setUnitIds(SETS.filter((s) => next.includes(s.id)).map((s) => s.id))
    setCats(null)
    setBigChoice(null)
    setTitleEdit(null)
  }
  function toggleCat(c) {
    const cur = cats || allCats
    const next = cur.includes(c) ? cur.filter((x) => x !== c) : [...cur, c]
    if (!next.length) return
    setCats(next.length === allCats.length ? null : allCats.filter((x) => next.includes(x)))
  }
  function toggleDiff(d) {
    const next = diffs.includes(d) ? diffs.filter((x) => x !== d) : [...diffs, d].sort()
    if (next.length) setDiffs(next)
  }
  function swap(index) {
    const pool = worksheetPool({ sets, categories, difficulties: diffs, big, roomy })
    const next = swapQuestion(sheet.questions, index, pool, Date.now() % 100000)
    if (next !== sheet.questions) setCustom({ key, questions: next })
  }
  function print(what) {
    flushSync(() => setPrintWhat(what))
    window.print()
  }

  const chip = (on) =>
    `rounded-full border-2 px-3 py-1.5 text-xs font-extrabold transition ${on ? 'border-amber-500 bg-amber-400 text-amber-950' : 'border-gray-200 bg-white text-gray-500 hover:border-amber-300'}`
  const Label = ({ children }) => <div className="mb-1.5 mt-4 text-sm font-black text-amber-900">{children}</div>
  const perPage = shown.map((p) => p.flat().filter((c) => !c.filler).length)
  const sideName = (i) => (pages === 1 ? '' : pages === 2 ? ['앞면', '뒷면'][i] : `${i + 1}쪽`)

  return (
    <div className="min-h-[100dvh] hero-bg-soft p-3 sm:p-6 print:hidden">
      <div className="mx-auto grid max-w-6xl gap-4 lg:grid-cols-[360px_minmax(0,1fr)]">
        {/* ── 고르기 ── */}
        <div className="self-start rounded-[1.75rem] bg-white p-5 pb-24 card-soft ring-1 ring-amber-900/5 lg:sticky lg:top-4 lg:max-h-[calc(100dvh-2rem)] lg:overflow-y-auto">
          <button onClick={onBack} className="text-sm font-semibold text-amber-700 hover:underline">← 뒤로</button>
          <h2 className="mt-2 text-2xl font-black text-amber-900">🖨️ 학습지 만들기</h2>
          <p className="mt-1 text-xs font-semibold text-amber-700">
            {blank ? '게임에 나오는 문제의 풀이와 답을 쓰는 종이예요. 번호와 풀이 자리, 답 칸만 있어요.' : '문제를 골라 칸마다 문제까지 인쇄해요. 풀이 자리와 답 칸이 있어요.'}
          </p>
          <div className="mt-3 grid grid-cols-2 gap-1.5 rounded-2xl bg-amber-50 p-1.5">
            <button onClick={() => setMode('blank')} className={`rounded-xl py-2.5 text-sm font-black transition ${blank ? 'bg-amber-500 text-white shadow' : 'text-amber-800 hover:bg-amber-100'}`}>
              ✏️ 풀이·답 기록지
              <span className="block text-[10px] font-bold opacity-90">문제 없이 칸만</span>
            </button>
            <button onClick={() => setMode('questions')} className={`rounded-xl py-2.5 text-sm font-black transition ${!blank ? 'bg-amber-500 text-white shadow' : 'text-amber-800 hover:bg-amber-100'}`}>
              📄 문제 학습지
              <span className="block text-[10px] font-bold opacity-90">문제까지 인쇄</span>
            </button>
          </div>

          {!blank && (
            <>
          <Label>단원 <span className="font-bold text-amber-600">(여러 개 고르면 섞어요)</span></Label>
          <div className="flex flex-wrap gap-1.5">
            {SETS.map((s) => (
              <button key={s.id} onClick={() => toggleUnit(s.id)} aria-pressed={unitIds.includes(s.id)} className={chip(unitIds.includes(s.id))}>
                {s.name}
              </button>
            ))}
          </div>

          {single && (
            <>
              <Label>영역</Label>
              <div className="flex flex-wrap gap-1.5">
                <button onClick={() => setCats(null)} className={chip(!cats)}>모두</button>
                {allCats.map((c) => (
                  <button key={c} onClick={() => toggleCat(c)} className={chip(!!cats && cats.includes(c))}>
                    {c}
                  </button>
                ))}
              </div>
            </>
          )}

          <Label>난이도</Label>
          <div className="flex flex-wrap gap-1.5">
            {[1, 2, 3].map((d) => (
              <button key={d} onClick={() => toggleDiff(d)} aria-pressed={diffs.includes(d)} className={chip(diffs.includes(d))}>
                {'★'.repeat(d)} {['쉬움', '보통', '어려움'][d - 1]}
              </button>
            ))}
          </div>

            </>
          )}

          <Label>칸 크기</Label>
          <div className="flex flex-wrap gap-1.5">
            <button onClick={() => setRoomy(false)} className={chip(!roomy)}>{blank ? '한 면 20칸' : '촘촘하게 · 한 면 20칸'}</button>
            <button onClick={() => setRoomy(true)} className={chip(roomy)}>{blank ? '넉넉하게 · 한 면 10칸' : '넉넉하게 · 한 면 10문제'}</button>
          </div>

          {blank && (
            <>
              <Label>맞음·틀림 표시 칸</Label>
              <div className="flex flex-wrap gap-1.5">
                <button onClick={() => setMark(false)} className={chip(!mark)}>없이 · 풀이와 답만</button>
                <button onClick={() => setMark(true)} className={chip(mark)}>넣기 · ○ × 표시</button>
              </div>
            </>
          )}

          {!blank && (
            <>
          <Label>{roomy ? '그림 문제' : '그림 문제 · 긴 문제'}</Label>
          <div className="flex flex-wrap gap-1.5">
            <button onClick={() => setBigChoice(false)} className={chip(!big)}>{roomy ? '빼기' : '빼기 · 한 면에 꼭 20문제'}</button>
            <button onClick={() => setBigChoice(true)} className={chip(big)}>{roomy ? '넣기' : '넣기 · 두 칸씩 차지해요'}</button>
          </div>
            </>
          )}

          <Label>종이</Label>
          <div className="flex flex-wrap gap-1.5">
            <button onClick={() => setPages(1)} className={chip(pages === 1)}>한 면만</button>
            <button onClick={() => setPages(2)} className={chip(pages === 2)}>양면 1장</button>
            <button onClick={() => setPages(4)} className={chip(pages === 4)}>양면 2장</button>
          </div>

          {!blank && (
            <>
          <Label>문제 순서</Label>
          <div className="flex flex-wrap gap-1.5">
            <button onClick={() => setOrder('book')} className={chip(order === 'book')}>단원 순서대로 (쉬운 것부터)</button>
            <button onClick={() => setOrder('mixed')} className={chip(order === 'mixed')}>섞어서</button>
          </div>
            </>
          )}

          <Label>제목</Label>
          <input
            value={title}
            onChange={(e) => (blank ? setBlankTitle(e.target.value) : setTitleEdit(e.target.value))}
            maxLength={40}
            className="w-full rounded-xl border-2 border-amber-200 p-2.5 text-sm font-bold text-amber-950 outline-none focus:border-amber-500"
          />

          <div className="mt-4 rounded-xl bg-amber-50 p-3 text-sm font-bold text-amber-900">
            {blank ? '칸' : '문제'} {total}개
            {pages > 1 && <span className="font-semibold text-amber-700"> · {perPage.map((n, i) => `${sideName(i)} ${n}`).join(' · ')}</span>}
            {!blank && sheet.short && (
              <div className="mt-1 text-xs font-bold text-rose-600">
                조건에 맞는 문제가 모자라서 칸을 다 채우지 못했어요. 단원·영역·난이도를 더 고르거나{!big ? ' 그림·긴 문제를 넣어' : ' 종이를 줄여'} 보세요.
              </div>
            )}
            {!blank && !sheet.short && big && !roomy && total < capacity && (
              <div className="mt-1 text-xs font-semibold text-amber-700">그림 문제와 긴 문제는 두 칸을 써서 한 면의 문제 수가 20개보다 적어요.</div>
            )}
          </div>

          <div className="mt-3 grid gap-2">
            {!blank && (
              <button onClick={() => { setSeed((s) => s + 1); setCustom(null) }} className="rounded-xl bg-amber-100 py-3 text-sm font-extrabold text-amber-900 hover:bg-amber-200">
                🔀 다른 문제로 다시 뽑기
              </button>
            )}
            <button onClick={() => print('sheet')} disabled={!total} className="rounded-xl bg-amber-600 py-3.5 text-base font-black text-white shadow disabled:opacity-40">
              🖨️ {blank ? '기록지' : '학습지'} 인쇄하기
            </button>
            <div className={`grid grid-cols-[1fr_auto] gap-2 ${blank ? 'hidden' : ''}`}>
              <button onClick={() => print('key')} disabled={!total} className="rounded-xl bg-emerald-600 py-3 text-sm font-extrabold text-white shadow disabled:opacity-40">
                🖨️ 정답지 인쇄하기
              </button>
              <button onClick={() => setKeyFull((v) => !v)} className="rounded-xl bg-emerald-50 px-3 text-xs font-extrabold text-emerald-800">
                {keyFull ? '정답과 풀이' : '정답만'}
              </button>
            </div>
          </div>
          <p className="mt-3 text-[11px] font-semibold leading-relaxed text-gray-500">
            인쇄 창에서 <b>양면 인쇄</b>(긴 쪽으로 넘김)를 켜 주세요. 배율은 <b>100%(기본값)</b> 그대로 두면 한 면에 딱 맞아요.{blank ? ' 학생 수만큼 매수를 정해 인쇄하면 돼요.' : ' 정답지는 따로 한 장만 인쇄하면 돼요.'}
          </p>
        </div>

        {/* ── 미리 보기 ── */}
        <div ref={boxRef} className="min-w-0">
          <p className="mb-2 rounded-full bg-white/80 px-3 py-1.5 text-center text-xs font-bold text-amber-800 ring-1 ring-amber-900/10">
            {blank ? '미리 보기 — 게임에서 문제가 나올 때마다 번호 순서대로 풀이와 답을 써요' : '미리 보기 — 문제를 누르면 그 문제만 다른 문제로 바뀌어요'}
          </p>
          <div className="grid justify-center gap-4">
            {shown.map((page, i) => (
              <Preview key={i} width={boxW}>
                <SheetPage page={page} pageNo={i + 1} pages={pages} title={title} total={total} grade={grade} onSwap={blank ? undefined : swap} blank={blank} mark={mark} />
              </Preview>
            ))}
            {total === 0 && <p className="rounded-2xl bg-white p-8 text-center font-bold text-amber-700">조건에 맞는 문제가 없어요.</p>}
          </div>
        </div>
      </div>

      {/* 인쇄할 때만 보이는 쪽 */}
      {createPortal(
        <div className="print-root ws-print hidden print:block">
          {printWhat === 'key' && !blank ? (
            <AnswerKey title={title} questions={sheet.questions} full={keyFull} />
          ) : (
            shown.map((page, i) => <SheetPage key={i} page={page} pageNo={i + 1} pages={pages} title={title} total={total} grade={grade} blank={blank} mark={mark} />)
          )}
        </div>,
        document.body,
      )}
    </div>
  )
}
