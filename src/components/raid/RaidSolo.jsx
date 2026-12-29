import { Fragment, useEffect, useRef, useState } from 'react'
import { useAccount } from '../../account/store.js'
import { raidPlayerId, subscribeRaid } from '../../raid/raidStore.js'
import { SOLO_PREFIX, openSolo, closeSolo } from '../../raid/raidLocal.js'
import { bestWeapon } from '../../data/raidWeapons.js'
import { useWallet, armsOf, loadWallet, sendNotes } from '../../raid/raidWallet.js'
import { raidSfx } from '../../raid/raidAudio.js'
import { Ico } from '../../raid/raidArt.jsx'
import { useHideSoundToggle, SoundMini } from '../ui/MuteToggle.jsx'
import { withRo } from './RaidPlayer.jsx'
import { usePlaySetup, PlaySetupFields, readJson, writeJson } from './playSetup.jsx'
import RaidHostRush from './RaidHostRush.jsx'
import RaidPlayerRush, { forgetLocalRuns } from './RaidPlayerRush.jsx'

// 반 전체 보스전 — 혼자 연습. 번호도 TV도 없이 이 기기에서 혼자 보스와 싸운다.
// 문제·보스·규칙은 '각자 속도로'와 같다: TV의 진행 규칙(RaidHostRush)이 화면 없이 뒤에서 돌고, 학생 화면(RaidPlayerRush)이 그대로 보인다.
// 방은 서버가 아니라 이 기기 안에 있다(raid/raidLocal.js) — 방을 읽고 쓰는 일로 서버를 쓰지 않는다.
// 계정에 가는 것은 반 전체 보스전과 같다: 맞힌 포인트와 오답 노트(보스 한 마리가 끝날 때 한 번).
const SETUP_KEY = 'boomarble_raid_solo_setup' // 지난번에 고른 것 { units, secs }
const BEST_KEY = 'boomarble_raid_solo_best' // 내 최고 기록 { 학생 id: { 분: { bosses, score, at } } }
export const readBest = (pid, mins) => readJson(BEST_KEY)?.[pid]?.[mins] || null
function writeBest(pid, mins, rec) {
  const all = readJson(BEST_KEY)
  writeJson(BEST_KEY, { ...all, [pid]: { ...(all[pid] || {}), [mins]: rec } })
}
// 보스를 더 많이 잡은 쪽이 낫다. 같으면 피해를 더 준 쪽
export const betterRun = (a, b) => !b || a.bosses > b.bosses || (a.bosses === b.bosses && a.score > b.score)

export default function RaidSolo({ onQuit }) {
  useHideSoundToggle() // 왼쪽 아래 큰 소리 단추가 '연습 시작' 단추를 가리지 않게 — 위에 작은 단추를 둔다
  const me = useAccount((s) => s.me)
  const pid = raidPlayerId(me)
  const setup = usePlaySetup(SETUP_KEY, me)
  const { secs, myName, hero } = setup
  const [err, setErr] = useState('')
  const [run, setRun] = useState(null) // 하고 있는 판 { code, self, questions, bosses, mins, best(이 판 전의 최고 기록), fresh }
  const control = useRef(null) // 뒤에서 도는 진행 규칙에게 '다음 보스'를 시킨다
  const arms = armsOf(useWallet(), me)
  const playing = !!run
  // 내 포인트와 무기를 새로 읽고, 못 보낸 문제와 포인트가 있으면 마저 보낸다(들어올 때, 판에서 나왔을 때)
  useEffect(() => {
    if (me && !playing) loadWallet(me, { fresh: true }).then(() => sendNotes(me)).catch(() => {})
  }, [me, playing])
  // 판이 끝나면 내 최고 기록과 견준다
  const code = run?.code
  useEffect(() => {
    if (!code) return undefined
    let done = false
    return subscribeRaid(code, (raid) => {
      if (done || raid?.phase !== 'end' || !raid.ranking) return
      done = true
      const rec = { bosses: (raid.bossLog || []).filter((b) => b.defeated).length, score: raid.ranking.find((p) => p.id === pid)?.score || 0, at: Date.now() }
      setRun((r) => {
        if (!r || r.code !== code) return r
        const fresh = rec.score > 0 && betterRun(rec, r.best)
        if (fresh) writeBest(pid, r.mins, rec)
        return { ...r, fresh: fresh && !!r.best }
      })
    })
  }, [code, pid])
  // 나가면(다른 화면으로 가도) 방을 치운다
  useEffect(() => () => closeSolo(), [])

  const mins = secs / 60
  const best = readBest(pid, mins)

  function start() {
    const made = setup.build()
    if (made.error) return setErr(made.error)
    setErr('')
    const { questions, bosses } = made
    forgetLocalRuns(SOLO_PREFIX)
    const res = openSolo({ questions, bosses, totalSecs: secs, id: pid, name: myName, avatar: hero.emoji, hero: hero.id, wp: arms ? bestWeapon(arms.own, hero.id)?.id || null : null })
    setup.remember()
    setRun({ code: res.raid.code, self: { ...res.me, mode: 'rush', key: res.key, room: res.raid.createdAt }, questions, bosses, mins, best: readBest(pid, mins), fresh: false })
    raidSfx.join()
  }
  function quit() {
    closeSolo()
    forgetLocalRuns(SOLO_PREFIX)
    setRun(null)
  }

  if (run)
    return (
      <Fragment key={run.code}>
        <RaidHostRush code={run.code} questions={run.questions} bosses={run.bosses} solo control={control} onClose={quit} onBack={quit} />
        <RaidPlayerRush
          code={run.code}
          pid={pid}
          self={run.self}
          keyData={run.self.key}
          onLeave={quit}
          onKicked={quit}
          onClosed={quit}
          solo={{ next: () => control.current?.next(), again: start, mins: run.mins, best: run.best, fresh: run.fresh }}
        />
      </Fragment>
    )

  return (
    <div className="raid-bg flex min-h-[100dvh] flex-col items-center px-5 py-6 text-white">
      <div className="my-auto w-full max-w-md text-center">
        <div className="flex justify-end"><SoundMini /></div>
        <h1 className="rk-title text-4xl"><Ico name="sword" /> 혼자 연습</h1>
        <p className="mt-1 text-sm font-semibold leading-relaxed text-white/70 break-keep">번호 없이 혼자서 보스와 싸워요. 문제와 규칙은 반 전체 보스전과 같아요.</p>
        <PlaySetupFields
          setup={setup}
          me={me}
          arms={arms}
          timeLabel="연습 시간"
          timeNote={
            <span className="ml-auto text-xs font-bold text-white/70" data-testid="raid-solo-record">
              {best ? <>내 최고 기록: 보스 <b className="text-amber-200">{best.bosses}</b>마리 · 피해 <b className="text-amber-200">{best.score}</b></> : '아직 기록이 없어요'}
            </span>
          }
        />
        {err && <p className="mt-3 rounded-xl bg-rose-500/25 px-3 py-2 text-sm font-bold text-rose-100">{err}</p>}
        <button onClick={start} className="rk-btn mt-4 w-full py-4 text-xl" data-testid="raid-solo-start">{withRo(hero.name)} 연습 시작</button>
        <button onClick={onQuit} className="mt-4 text-sm font-bold text-white/60">← 돌아가기</button>
      </div>
    </div>
  )
}
