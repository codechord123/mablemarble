import { useEffect, useState } from 'react'
import { BossArt, Ico } from '../../raid/raidArt.jsx'
import { loadRecord, saveRecord, addGame, clearRecord, dexList, dexCount, gameId, clock, DEX_TOTAL, TIER_NAMES } from '../../utils/raidRecord.js'

// ─── 우리 반 기록과 보스 도감 (TV) ─── 기록은 보스전을 여는 이 기기에만 남는다(서버에 적지 않는다).

// 대기실의 단추 — 도감을 몇 마리 채웠는지 보여 주고, 누르면 도감이 열린다
export function DexButton({ className = '' }) {
  const [open, setOpen] = useState(false)
  const [record, setRecord] = useState(loadRecord)
  return (
    <>
      <button onClick={() => (setRecord(loadRecord()), setOpen(true))} className={`rounded-2xl border-2 border-emerald-300/70 bg-white/10 px-5 py-3.5 text-xl font-black text-emerald-100 ${className}`} data-testid="raid-dex-open" data-got={dexCount(record)}>
        <Ico name="book" /> 보스 도감 {dexCount(record)}/{DEX_TOTAL}
      </button>
      {open && <Dex record={record} onClose={() => setOpen(false)} onClear={() => (clearRecord(), setRecord(loadRecord()))} />}
    </>
  )
}

const day = (at) => {
  const d = new Date(at)
  return `${d.getMonth() + 1}월 ${d.getDate()}일`
}
function Dex({ record, onClose, onClear }) {
  const list = dexList(record)
  const got = list.filter((b) => b.got).length
  useEffect(() => {
    const on = (e) => e.key === 'Escape' && onClose()
    window.addEventListener('keydown', on)
    return () => window.removeEventListener('keydown', on)
  }, [onClose])
  return (
    <div className="raid-bg fixed inset-0 z-[60] flex flex-col overflow-y-auto text-white" data-testid="raid-dex">
      <div className="mx-auto flex w-full max-w-7xl flex-1 flex-col px-4 py-3">
        <div className="flex items-center gap-3">
          <h2 className="rk-display text-3xl text-amber-200 sm:text-4xl">
            <Ico name="book" /> 우리 반 보스 도감 <span className="text-white">{got}</span>
            <span className="text-white/60"> / {DEX_TOTAL}</span>
          </h2>
          <p className="flex-1 text-right text-base font-bold text-white/80 sm:text-lg" data-testid="raid-dex-best">
            {record.games > 0 ? (
              <>
                보스전 <b className="text-amber-200">{record.games}판</b>
                {record.best?.defeated > 0 && (
                  <>
                    {' '}· 최고 기록 <b className="text-amber-200">보스 {record.best.defeated}마리</b> (피해 {record.best.damage.toLocaleString()} · {day(record.best.at)})
                  </>
                )}
              </>
            ) : (
              '아직 기록이 없어요. 보스를 쓰러뜨리면 도감에 올라가요!'
            )}
          </p>
          <button onClick={onClose} className="rounded-full bg-white/15 px-4 py-1.5 text-lg font-black" data-testid="raid-dex-close">닫기 ✕</button>
        </div>
        <ul className="mt-3 grid flex-1 grid-cols-3 content-start gap-2 sm:grid-cols-5 sm:content-stretch sm:[grid-auto-rows:1fr]">
          {list.map((b) => (
            <li key={b.art} className={`flex items-center gap-2 rounded-2xl border px-2 py-1.5 ${b.got ? 'border-amber-300/60 bg-white/10' : 'border-white/10 bg-black/25'}`} data-testid="raid-dex-card" data-got={b.got ? 1 : 0}>
              <span className="shrink-0 text-5xl leading-none sm:text-7xl" style={b.got ? undefined : { filter: 'brightness(0) drop-shadow(0 0 6px rgba(192, 132, 252, 0.7))', opacity: 0.85 }} aria-hidden="true">
                <BossArt boss={b} />
              </span>
              <span className="min-w-0 text-left">
                <span className={`block truncate text-base font-black sm:text-xl ${b.got ? '' : 'text-white/45'}`}>{b.got ? b.name : '???'}</span>
                <span className="block text-xs font-bold text-white/60 sm:text-sm">
                  {b.family} · {TIER_NAMES[b.tier]}
                </span>
                {b.got && (
                  <span className="block text-xs font-black text-amber-200 sm:text-sm">
                    {b.n}번 잡음{b.fast > 0 ? ` · 최단 ${clock(b.fast)}` : ''}
                  </span>
                )}
              </span>
            </li>
          ))}
        </ul>
        <p className="mt-2 flex items-center justify-between gap-2 text-xs font-bold text-white/45">
          <span>기록은 보스전을 여는 이 컴퓨터(이 브라우저)에 남아요. 학생 기록과는 따로예요.</span>
          {record.games > 0 && (
            <button onClick={() => window.confirm('우리 반 기록과 보스 도감을 지울까요? (학생 기록은 그대로예요)') && onClear()} className="underline" data-testid="raid-dex-clear">
              기록 지우기
            </button>
          )}
        </p>
      </div>
    </div>
  )
}

// 끝 화면 — 이 판을 기록에 더하고(한 번만), 새로 도감에 오른 보스와 신기록을 알린다
export function RecordNews({ raid, className = '' }) {
  const [news, setNews] = useState(null)
  useEffect(() => {
    const id = gameId(raid)
    if (!id || !raid.result) return
    const before = loadRecord()
    const after = addGame(before, { id, log: raid.bossLog || [], result: raid.result })
    if (after !== before) saveRecord(after)
    if (after.last?.id === id) setNews({ ...after.last, count: dexCount(after), names: dexList(after).filter((b) => after.last.dex.includes(b.art)).map((b) => b.name), defeated: after.best?.defeated || 0 })
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])
  if (!news || (!news.names.length && !news.best)) return null
  return (
    <div className={`flex flex-wrap items-center justify-center gap-2 ${className}`} data-testid="raid-record-news">
      {news.best && (
        <span className="raid-stamp rounded-2xl bg-rose-500 px-3.5 py-1 text-base font-black text-white sm:text-lg" style={{ animationDelay: '2.4s' }} data-testid="raid-record-best">
          🏆 우리 반 신기록! 보스 {news.defeated}마리
        </span>
      )}
      {news.names.length > 0 && (
        <span className="raid-stamp rounded-2xl bg-emerald-400 px-3.5 py-1 text-base font-black text-emerald-950 sm:text-lg" style={{ animationDelay: '2.6s' }} data-testid="raid-record-dex">
          <Ico name="book" /> 도감 새 등록 {news.names.length}마리 — {news.names.slice(0, 4).join(' · ')}
          {news.names.length > 4 ? ` 외 ${news.names.length - 4}` : ''} <span className="text-xs font-bold opacity-75 sm:text-sm">(도감 {news.count}/{DEX_TOTAL})</span>
        </span>
      )}
    </div>
  )
}
