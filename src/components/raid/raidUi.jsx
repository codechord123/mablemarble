import { useEffect, useMemo, useRef, useState } from 'react'
import { HEROES, heroOf } from '../../data/raidHeroes.js'
import { cheer } from '../../utils/fx.js'
import { rushAwards } from '../../utils/bossRaid.js'
import { BossArt, HeroArt, WeaponArt } from '../../raid/raidArt.jsx'
import { weaponById, bestWeapon, powerText } from '../../data/raidWeapons.js'
import Boss3D from './Boss3D.jsx'
import { MissedBoard, WrongList } from './RaidNotes.jsx'

// 보스전 공용 — 남은 시간, 보스 모습, 체력 막대, 캐릭터 고르기, 보스 등장 장면, 대기실·결과 화면

// 남은 초 — 진행 화면은 방 문서의 시작 시각(startAt)부터, 학생 기기는 문제가 도착한 순간부터 잰다
// (기기마다 시계가 달라도 어긋나지 않게).
export function useRemaining(key, secs, running, startAt = null) {
  // eslint-disable-next-line react-hooks/exhaustive-deps
  const base = useMemo(() => startAt || Date.now(), [key])
  const [now, setNow] = useState(Date.now())
  useEffect(() => {
    if (!running) return
    setNow(Date.now())
    const t = setInterval(() => setNow(Date.now()), 200)
    return () => clearInterval(t)
  }, [running, key])
  // now는 최대 0.2초 늦다(문제가 막 바뀐 렌더에서는 앞 문제 때의 값) — 시작 시각보다 이르면 아직 0초 지난 것으로 본다
  const left = Math.max(0, Math.min(secs, secs - (Math.max(now, base) - base) / 1000))
  return { left, frac: secs ? left / secs : 0 }
}

// 체력 막대 — 깎인 만큼이 잠깐 하얗게 남았다가 뒤따라 줄어든다. 얼마 안 남으면 붉게 깜빡인다.
export function HpBar({ hp, maxHp, className = '' }) {
  const pct = maxHp ? Math.max(0, Math.min(100, (hp / maxHp) * 100)) : 0
  const color = pct > 50 ? '#22c55e' : pct > 20 ? '#f59e0b' : '#ef4444'
  return (
    <div className={`relative overflow-hidden rounded-full bg-black/40 ring-2 ring-white/20 ${pct > 0 && pct <= 20 ? 'raid-hp-low' : ''} ${className}`}>
      <div className="absolute inset-y-0 left-0 rounded-full bg-white/80 transition-[width] delay-300 duration-700 ease-out" style={{ width: `${pct}%` }} />
      <div className="absolute inset-y-0 left-0 rounded-full transition-[width] duration-200 ease-out" style={{ width: `${pct}%`, background: color }} />
      <div className="absolute inset-0 grid place-items-center text-[0.7em] font-black tabular-nums text-white drop-shadow" data-testid="raid-hp">
        {Math.max(0, hp)} / {maxHp}
      </div>
    </div>
  )
}

// 보스 — 그림을 크게. state: idle(둥실) · rage(체력이 얼마 안 남음) · hit(맞음) · laugh(안 맞음) · down(쓰러짐) · away(도망)
export function Boss({ boss, state = 'idle', className = '' }) {
  return (
    <div className={`raid-boss raid-boss-${state} select-none leading-none ${className}`} aria-hidden="true">
      <BossArt boss={boss} />
    </div>
  )
}

// 보스의 말풍선 — 보스 머리 위(부모는 relative)
export function Bubble({ text }) {
  if (!text) return null
  return (
    <div className="pointer-events-none absolute inset-x-0 top-0 z-10 flex justify-center px-2">
      <div className="raid-bubble max-w-full rounded-2xl bg-white px-4 py-2 text-base font-black text-[#1b1440] shadow-xl sm:text-2xl">{text}</div>
    </div>
  )
}

// 등장 장면의 제목 — 각자 속도 모드는 final·bonus를 방 문서에 싣고, 한 문제씩 모드는 마지막 보스가 최종 보스
export const introTitle = (boss) =>
  boss.bonus ? '⚠️ 숨은 보스 등장 ⚠️' : boss.final || (boss.count > 1 && boss.index === boss.count - 1) ? '⚠️ 최종 보스 등장 ⚠️' : '⚠️ 보스 등장 ⚠️'
export const bossNo = (boss) => (boss.count ? `보스 ${boss.index + 1} / ${boss.count}` : `${boss.index + 1}번째 보스`)

// 보스 등장 장면 — 화면 전체를 덮는다(TV). 장면이 끝난 뒤에 싸움이 시작된다.
// three: 3D 장면(있으면 흩어진 블록이 모여 보스가 된다)
export function BossIntro({ boss, hp = 0, three = null }) {
  if (three)
    return (
      <div className="raid-intro" role="status" aria-label={`보스 등장: ${boss.name}`} data-testid="raid-intro">
        <Boss3D api={three} boss={boss} scene="intro" />
        <div className="raid-warn absolute inset-x-0 top-0 h-6 sm:h-9" />
        <div className="raid-warn absolute inset-x-0 bottom-0 h-6 sm:h-9" />
        <div className="raid-intro-title absolute inset-x-0 top-[8%] px-4 text-center text-2xl font-black tracking-[0.25em] text-amber-300 sm:text-4xl">{introTitle(boss)}</div>
        <div className="absolute inset-x-0 bottom-[7%] px-4 text-center">
          <div className="raid-intro-name text-[clamp(2.2rem,7vw,5.5rem)] font-black leading-tight text-white" style={{ animationDelay: '1.7s', textShadow: '0 4px 0 #000, 0 0 24px rgba(0,0,0,0.9)' }}>{boss.name}</div>
          <div className="raid-intro-name text-xl font-black text-rose-200 sm:text-3xl" style={{ animationDelay: '2.05s', textShadow: '0 2px 8px #000' }}>
            {bossNo(boss)}{hp > 0 ? ` · 체력 ${hp}` : ''}
          </div>
        </div>
      </div>
    )
  return (
    <div className="raid-intro" role="status" aria-label={`보스 등장: ${boss.name}`} data-testid="raid-intro">
      <div className="raid-warn absolute inset-x-0 top-0 h-6 sm:h-9" />
      <div className="raid-warn absolute inset-x-0 bottom-0 h-6 sm:h-9" />
      <div className="px-4 text-center">
        <div className="raid-intro-title text-2xl font-black tracking-[0.25em] text-amber-300 sm:text-4xl">
          {introTitle(boss)}
        </div>
        <div className="raid-intro-glow mt-3">
          <div className="raid-intro-boss text-[clamp(8rem,26vw,17rem)] leading-none"><BossArt boss={boss} /></div>
        </div>
        <div className="raid-intro-name mt-3 text-[clamp(2.2rem,7vw,5.5rem)] font-black leading-tight text-white">{boss.name}</div>
        <div className="raid-intro-name mt-1 text-xl font-black text-rose-200 sm:text-3xl" style={{ animationDelay: '1.45s' }}>
          {bossNo(boss)}
          {hp > 0 ? ` · 체력 ${hp}` : ''}
        </div>
      </div>
    </div>
  )
}

// 캐릭터 고르기 — 기본 공격의 힘은 모두 같고, 에너지를 모아 쓰는 스킬이 다르다
// skills: 스킬을 쓰는 방식(각자 속도)인지 — 방에 들어가기 전에는 모르니 늘 보여 준다
// own: 가진 무기(로그인한 학생) — 캐릭터 옆에 작게 보여 준다
export function HeroPicker({ value, onChange, own = [] }) {
  const picked = HEROES.find((h) => h.id === value) || HEROES[0]
  const held = bestWeapon(own, picked.id)
  return (
    <div>
      <div className="grid grid-cols-5 gap-1.5" role="radiogroup" aria-label="캐릭터 고르기">
        {HEROES.map((h) => {
          const on = h.id === picked.id
          return (
            <button
              key={h.id}
              type="button"
              role="radio"
              aria-checked={on}
              aria-label={h.name}
              onClick={() => onChange(h.id)}
              className={`rounded-2xl px-0.5 py-2 text-center transition active:scale-95 ${on ? 'bg-amber-300 text-amber-950 shadow-lg ring-4 ring-white' : 'bg-white/10 text-white hover:bg-white/20'}`}
            >
              <div className={`relative text-4xl leading-none ${on ? 'raid-boss-idle' : ''}`}><HeroArt p={{ hero: h.id }} scale={1.25} />{bestWeapon(own, h.id) && <span className="absolute bottom-0 right-0 text-lg"><WeaponArt w={bestWeapon(own, h.id)} scale={1.3} /></span>}</div>
              <div className="mt-1 whitespace-nowrap text-[11px] font-black tracking-tight">{h.name}</div>
            </button>
          )
        })}
      </div>
      <p className="mt-2 min-h-[3.25rem] rounded-2xl bg-white/10 px-3 py-2 text-center text-sm font-bold leading-snug text-white/85 break-keep" data-testid="raid-skill-info">
        ✨ <b className="text-amber-200">{picked.special}</b>
        <span className="block">{picked.skill.text}</span>
        {held && <span className="block text-amber-200" data-testid="raid-held"><WeaponArt w={held} scale={1.4} /> {held.name} · {powerText(held)}</span>}
      </p>
    </div>
  )
}

// 보스 진행 표시 — 잡은 보스 ✔, 도망간 보스 ✖, 지금 보스 ●
export function BossDots({ count, log = [], current }) {
  return (
    <span className="inline-flex items-center gap-1">
      {Array.from({ length: count }, (_, i) => {
        const done = log[i]
        return (
          <span
            key={i}
            className={`grid h-6 w-6 place-items-center rounded-full text-xs font-black ${
              done ? (done.defeated ? 'bg-emerald-500 text-white' : 'bg-white/15 text-white/50') : i === current ? 'bg-amber-400 text-amber-950' : 'bg-white/10 text-white/40'
            }`}
          >
            {done ? (done.defeated ? '✔' : '✖') : i + 1}
          </span>
        )
      })}
    </span>
  )
}

export const medal = (r) => (r === 1 ? '🥇' : r === 2 ? '🥈' : r === 3 ? '🥉' : `${r}등`)
export const stars = (n) => '★'.repeat(n) + '☆'.repeat(Math.max(0, 3 - n))

// 별이 하나씩 쾅쾅 찍힌다
function Stars({ n, className = '' }) {
  return (
    <div className={`font-black tracking-widest ${className}`} aria-label={`별 ${n}개`}>
      {[0, 1, 2].map((i) => (
        <span key={i} className={`raid-stamp inline-block ${i < n ? 'text-amber-300' : 'text-white/25'}`} style={{ animationDelay: `${0.25 + i * 0.3}s` }}>
          {i < n ? '★' : '☆'}
        </span>
      ))}
    </div>
  )
}

// ─── TV: 대기실 ───
// 번호를 크게 띄우고, 들어온 친구(캐릭터)가 톡톡 나타난다. 오늘의 보스는 그림자로만 보여 준다.
export function RaidLobby({ code, list, bosses, note, busy, onStart, onKick, endless = false }) {
  const shown = endless ? bosses.slice(0, 4) : bosses
  return (
    <div className="flex flex-1 flex-col items-center justify-center text-center">
      <p className="text-xl font-bold text-white/80 sm:text-3xl">
        각자 기기에서 <b className="text-amber-300">부르마블 → ⚔️ 보스전 → 번호 입력</b>
      </p>
      <div className="mt-3 rounded-3xl bg-white px-10 py-4 text-[clamp(4rem,13vw,8.5rem)] font-black leading-none tracking-[0.15em] text-[#1b1440] shadow-2xl" data-testid="raid-code">
        {code}
      </div>
      <div className="mt-3 flex items-end justify-center gap-5" aria-label={endless ? '오늘의 보스' : `오늘의 보스 ${bosses.length}마리`}>
        {shown.map((b, i) => (
          <div key={i} className="text-center">
            <div className="raid-boss-idle text-6xl leading-none sm:text-7xl" style={{ filter: 'brightness(0) drop-shadow(0 0 9px rgba(192, 132, 252, 0.95))', animationDelay: `${i * 0.4}s` }} aria-hidden="true">
              <BossArt boss={b} />
            </div>
            <div className="mt-1 text-xs font-black text-white/50">보스 {i + 1} · ???</div>
          </div>
        ))}
        {endless && <div className="pb-6 text-xl font-black text-white/50">계속…</div>}
      </div>
      <p className="mt-3 text-lg font-bold text-white/70 sm:text-2xl">
        지금 {list.length}명 들어왔어요{note ? ` · ${note}` : ''}
      </p>
      <div className="mt-2 flex max-h-[20vh] max-w-5xl flex-wrap justify-center gap-1.5 overflow-y-auto">
        {list.map((p) => (
          <button key={p.id} onClick={() => onKick(p)} title="눌러서 내보내기" className="raid-pop rounded-full bg-[#2a2158] px-3 py-1 text-sm font-extrabold text-white ring-1 ring-white/25 sm:text-base">
            <HeroArt p={p} scale={1.5} /> {p.name}
          </button>
        ))}
      </div>
      <button onClick={onStart} disabled={busy || list.length === 0} className="mt-5 rounded-2xl bg-amber-400 px-10 py-4 text-2xl font-black text-amber-950 shadow-lg active:scale-[0.98] disabled:opacity-40">
        ⚔️ 보스전 시작
      </button>
    </div>
  )
}

// ─── TV: 결과 ───
// scoreLabel: 순위의 점수가 무엇인지(맞힌 문제 수 · 준 피해)
// missed: 우리 반이 많이 틀린 문제 [{ q, who }] — 있으면 순위와 번갈아 볼 수 있다
export function RaidEnd({ raid, scoreLabel = '맞힌 문제 수', rankTitle = '기여 순위', missed = [], onNew }) {
  const [tab, setTab] = useState('rank')
  const res = raid.result
  const ranking = raid.ranking || []
  useEffect(() => {
    if (res?.stars >= 1) cheer(res.stars >= 3 ? 6 : res.stars >= 2 ? 3 : 1)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])
  const best = ranking.reduce((m, p) => Math.max(m, p.best || 0), 0)
  // 각자 속도 모드(푼 문제 수가 함께 온다)는 공격왕·정확왕·연속왕을, 아니면 가장 긴 연속 정답만
  const awards = ranking.some((p) => p.tried != null) ? rushAwards(ranking) : []
  const streakers = !awards.length && best >= 3 ? ranking.filter((p) => p.best === best).slice(0, 4) : []
  return (
    <div className="flex flex-1 flex-col items-center text-center">
      {res ? (
        <>
          <Stars n={res.stars} className="text-[clamp(2.2rem,5vw,4rem)] leading-none" />
          <h2 className="raid-stamp text-[clamp(1.8rem,4.2vw,3.4rem)] font-black leading-tight" style={{ animationDelay: '1.1s' }}>{res.title}</h2>
          <p className="mt-1 text-lg font-bold text-white/80 sm:text-2xl">{res.text}</p>
          <div className="mt-3 flex flex-wrap justify-center gap-2">
            {(raid.bossLog || []).map((b, i) => (
              <span key={i} className={`rounded-full px-4 py-1.5 text-base font-black sm:text-xl ${b.defeated ? 'bg-emerald-500' : 'bg-white/15 text-white/60'}`}>
                <BossArt boss={b} scale={1.35} /> {b.name} {b.defeated ? '✔' : '도망'}
              </span>
            ))}
          </div>
          <p className="mt-3 text-base font-bold text-white/70 sm:text-xl">
            참가 {res.players}명 · 반 전체 정답률 {res.accuracy}% · 맞힌 답 {res.right}개
            {res.damage != null ? ` · 준 피해 ${res.damage}` : ''}
          </p>
          {awards.length > 0 && (
            <div className="mt-2 flex flex-wrap justify-center gap-2">
              {awards.map((a, i) => (
                <span key={a.title} className="raid-stamp rounded-2xl bg-amber-300 px-4 py-1.5 text-base font-black text-amber-950 sm:text-xl" style={{ animationDelay: `${1.5 + i * 0.3}s` }}>
                  {a.icon} {a.title} {a.names.join(' · ')} <span className="text-sm font-bold opacity-70">({a.text})</span>
                </span>
              ))}
            </div>
          )}
          {streakers.length > 0 && (
            <p className="mt-1 text-base font-bold text-amber-200 sm:text-xl">
              🔥 가장 긴 연속 정답 {best}번 — {streakers.map((p) => p.name).join(' · ')}
            </p>
          )}
          {missed.length > 0 && (
            <div className="mt-3 flex gap-2" role="tablist">
              {[['rank', '🏅 순위'], ['why', `💡 많이 틀린 문제 풀이 ${missed.length}`]].map(([id, label]) => (
                <button key={id} role="tab" aria-selected={tab === id} onClick={() => setTab(id)} className={`rounded-full px-5 py-2 text-base font-black sm:text-xl ${tab === id ? 'bg-amber-300 text-amber-950' : 'bg-white/15'}`}>
                  {label}
                </button>
              ))}
            </div>
          )}
          {tab === 'why' && <MissedBoard items={missed} />}
          {tab === 'rank' && ranking.length > 0 && (
            <div className="mt-3 w-full rounded-3xl bg-white/10 p-3 text-left">
              <div className="text-center text-lg font-black text-amber-200 sm:text-xl">
                🏅 {rankTitle} <span className="text-sm font-bold text-white/60">({ranking.length}명 · {scoreLabel})</span>
              </div>
              <ol className="mt-2 grid gap-1.5" style={{ gridTemplateColumns: `repeat(auto-fill, minmax(${ranking.length > 40 ? 170 : 200}px, 1fr))` }}>
                {ranking.map((p) => (
                  <li key={p.id} className={`flex items-center gap-1.5 rounded-xl px-2.5 py-1 ${p.rank <= 3 ? 'bg-amber-300 text-amber-950' : 'bg-white/90 text-[#1b1440]'}`}>
                    <span className="w-11 shrink-0 whitespace-nowrap text-center text-base font-black">{medal(p.rank)}</span>
                    <span className="text-base"><HeroArt p={p} scale={1.5} /></span>
                    <span className="min-w-0 flex-1 truncate text-base font-black">{p.name}</span>
                    <span className="shrink-0 text-base font-black">{p.score}점</span>
                  </li>
                ))}
              </ol>
            </div>
          )}
        </>
      ) : (
        <p className="mt-10 text-2xl font-bold text-white/70">보스전을 닫았어요.</p>
      )}
      <button onClick={onNew} className="mt-4 rounded-2xl bg-white/15 px-6 py-2.5 text-base font-black hover:bg-white/25">새 보스전 만들기</button>
    </div>
  )
}

// ─── 학생 기기: 결과 ───
// wrong: 내가 틀린 문제들(RaidNotes의 WrongList), note: 오답 노트에 저장했는지
// points: 이번 판에서 모은 포인트 · shop: 무기 상점(로그인한 학생만)
export function PlayerEnd({ score, scoreTitle = '내가 맞힌 문제', pid, raid, wrong = [], note = '', onLeave, points = 0, shop = null }) {
  const ranking = raid.ranking || []
  const mine = ranking.find((p) => p.id === pid)
  const res = raid.result
  // 반 친구가 많아도 내 줄이 바로 보이게 — 순위 칸 안에서만 움직인다(화면이 풀이를 지나쳐 내려가지 않게)
  const myRow = useRef(null)
  const listEl = useRef(null)
  useEffect(() => {
    const box = listEl.current
    const row = myRow.current
    if (box && row) box.scrollTop = row.offsetTop - box.clientHeight / 2 + row.clientHeight / 2
  }, [ranking.length])
  useEffect(() => {
    if (res?.stars >= 1) cheer(res.stars >= 3 ? 3 : 1)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])
  return (
    <div className="flex flex-1 flex-col items-center py-4 text-center">
      {res ? (
        <>
          <Stars n={res.stars} className="text-4xl" />
          <p className="mt-1 text-3xl font-black">{res.title}</p>
          <p className="mt-1 text-sm font-bold text-white/70">{res.text} · 반 전체 정답률 {res.accuracy}%</p>
        </>
      ) : (
        <p className="mt-6 text-2xl font-black">보스전이 끝났어요</p>
      )}
      <div className="mt-3 rounded-2xl bg-white px-6 py-3 text-[#1b1440] shadow-xl">
        <div className="text-sm font-extrabold text-slate-500">{scoreTitle}</div>
        <div className="text-4xl font-black">⭐ {mine?.score ?? score ?? 0}점</div>
        {mine?.tried > 0 && <div className="mt-0.5 text-base font-extrabold text-slate-600" data-testid="raid-solved">{mine.tried}문제 풀어서 {mine.right}문제 맞혔어요</div>}
        {mine && (
          <div className="mt-1 text-xl font-black text-amber-600">
            {medal(mine.rank)} <span className="text-base font-bold text-slate-500">/ {ranking.length}명</span>
          </div>
        )}
      </div>
      {points > 0 && <p className="mt-2 text-base font-black text-amber-200" data-testid="raid-earned">이번 보스전에서 포인트 💰 {points}점을 모았어요</p>}
      {shop && <div className="mt-3 w-full max-w-2xl">{shop}</div>}
      {!!ranking.length && (
        <div className="mt-4 w-full max-w-sm">
        <p className="pb-1 text-center text-sm font-black text-amber-200">🏅 순위 ({ranking.length}명)</p>
        <ol ref={listEl} className="relative max-h-[42vh] space-y-1 overflow-y-auto rounded-2xl bg-black/20 p-2 text-left">
          {ranking.map((p) => (
            <li key={p.id} ref={p.id === pid ? myRow : undefined} className={`flex items-center gap-2 rounded-xl px-3 py-1.5 text-sm font-bold ${p.id === pid ? 'bg-amber-300 text-amber-950 ring-2 ring-white' : 'bg-white/10 text-white/90'}`}>
              <span className="w-9 shrink-0 text-center font-black">{medal(p.rank)}</span>
              <span><HeroArt p={p} scale={1.6} /></span>
              <span className="min-w-0 flex-1 truncate font-black">{p.name}</span>
              <span className="shrink-0 font-black">{p.score}점</span>
            </li>
          ))}
        </ol>
        </div>
      )}
      <WrongList items={wrong} note={note} />
      <button onClick={onLeave} className="mt-6 rounded-2xl bg-white/15 px-6 py-3 font-black">처음으로</button>
    </div>
  )
}

// 캐릭터 한 칸 — TV의 '우리 반 용사들'. 공격이 여기서 날아간다(바깥에서 ref로 자리를 잡는다). ready: 에너지가 다 차서 스킬을 쓸 수 있다
export function HeroTile({ p, value, sub, dim = false, ready = false, innerRef, small = false }) {
  const h = heroOf(p)
  const w = weaponById(p.wp)
  return (
    <div ref={innerRef} className={`relative rounded-xl px-1 py-1 text-center transition ${dim ? 'bg-white/5 opacity-45' : 'bg-white/10'} ${ready ? 'raid-ready' : ''}`} style={dim ? undefined : { boxShadow: `inset 0 -3px 0 ${h.color}` }}>
      {ready && <span className="absolute right-0.5 top-0 text-sm" aria-label="스킬 준비">✨</span>}
      <div className={`relative ${small ? 'text-2xl' : 'text-3xl'} leading-none`}>
        <HeroArt p={p} scale={small ? 1.2 : 1.45} />
        {w && <span className="absolute bottom-0 left-[54%] text-[0.62em]" data-testid="raid-tile-weapon"><WeaponArt w={w} scale={1.5} /></span>}
      </div>
      <div className="mt-0.5 truncate text-[11px] font-black leading-tight text-white/90">{p.name}</div>
      {value != null && <div className="text-xs font-black leading-tight text-amber-300">{value}{sub || ''}</div>}
    </div>
  )
}
