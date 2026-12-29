import { Fragment, useEffect, useRef, useState } from 'react'
import { useAccount } from '../../account/store.js'
import { raidPlayerId, createRaid, joinRaid, loadRaidKey, closeRaid, closeLeftRaid, dropRaidKey, kickPlayer, readSaved, saveRoom, PARTY_KEY, PARTY_LAST_KEY } from '../../raid/raidStore.js'
import { bestWeapon } from '../../data/raidWeapons.js'
import { useWallet, armsOf, loadWallet, sendNotes } from '../../raid/raidWallet.js'
import { forgetWrong } from '../../raid/raidNotes.js'
import { raidSfx } from '../../raid/raidAudio.js'
import { Ico } from '../../raid/raidArt.jsx'
import { useHideSoundToggle, SoundMini } from '../ui/MuteToggle.jsx'
import { usePlaySetup, PlaySetupFields } from './playSetup.jsx'
import RaidHostRush from './RaidHostRush.jsx'
import RaidPlayerRush from './RaidPlayerRush.jsx'

// 반 전체 보스전 — 친구 방. 학생이 방을 열고 번호를 친구에게 알려 준다. 방을 연 학생(방장)도 함께 싸운다.
// TV가 없다: TV의 진행 규칙(RaidHostRush)이 방장 기기에서 화면 없이 돌고, 방장에게는 학생 화면(RaidPlayerRush)이 보인다.
// 친구들은 '번호로 들어가기'로 들어온다(반 전체 보스전과 같은 길). 방은 서버에 있다 — 읽기·쓰기가 반 전체 보스전처럼 든다(사람 수만큼).
// 방장 기기가 꺼지거나 화면이 잠기면 진행이 멈춘다(TV를 끈 것과 같다). 새로고침하면 하던 방으로 돌아온다.
const SETUP_KEY = 'boomarble_raid_party_setup' // 지난번에 고른 것 { units, secs }
const MAX_JSON = 900_000 // 문제 전체를 문서 하나에 담는다(한 문서는 1MB까지)
const RESUME_MS = 45 * 60000 // 새로고침했을 때 이어서 하는 것은 연 지 이만큼 안 된 방만(15분짜리 판에 쉬는 시간을 더해도 넉넉하다)

// 이 기기가 열어 둔 친구 방(이어서 할 수 있는 것만)
export const partySaved = () => {
  const s = readSaved(PARTY_KEY)
  return s && Date.now() - s.at < RESUME_MS ? s : null
}

export default function RaidParty({ onQuit }) {
  useHideSoundToggle() // 왼쪽 아래 큰 소리 단추가 '방 만들기' 단추를 가리지 않게 — 위에 작은 단추를 둔다
  const me = useAccount((s) => s.me)
  const pid = raidPlayerId(me)
  const setup = usePlaySetup(SETUP_KEY, me)
  const { secs, myName, hero } = setup
  const [err, setErr] = useState('')
  const [busy, setBusy] = useState(false)
  const [run, setRun] = useState(null) // 열어 둔 방 { code, self, questions, bosses }
  const [roster, setRoster] = useState([]) // 들어와 있는 학생들(나도 있다)
  const [hostErr, setHostErr] = useState('') // 진행하다 생긴 문제(진행 규칙은 화면이 없어서 여기서 보여 준다)
  const control = useRef(null) // 뒤에서 도는 진행 규칙에게 '시작'·'다음 보스'를 시킨다
  const arms = armsOf(useWallet(), me)
  const playing = !!run
  // 내 포인트와 무기를 새로 읽고, 못 보낸 문제와 포인트가 있으면 마저 보낸다(들어올 때, 방에서 나왔을 때)
  useEffect(() => {
    if (me && !playing) loadWallet(me, { fresh: true }).then(() => sendNotes(me)).catch(() => {})
  }, [me, playing])

  const mine = () => ({ name: myName, avatar: hero.emoji, hero: hero.id, wp: arms ? bestWeapon(arms.own, hero.id)?.id || null : undefined })
  const enter = (code, res, questions, bosses) => {
    setRoster([])
    setHostErr('')
    setRun({ code, self: { ...res.me, mode: 'rush', key: res.key, room: res.raid.createdAt || null }, questions, bosses })
  }

  // 새로고침했으면 하던 방으로 바로. 너무 오래된 방은 닫아 둔다(남아 있던 친구 기기가 나올 수 있게)
  const tried = useRef(false)
  useEffect(() => {
    if (tried.current) return
    tried.current = true
    const old = readSaved(PARTY_KEY)
    const saved = partySaved()
    if (old && !saved) {
      closeLeftRaid(old).then(() => dropRaidKey(old))
      saveRoom(PARTY_KEY, null)
    }
    if (!saved || !myName) return
    setBusy(true)
    ;(async () => {
      try {
        const k = await loadRaidKey(saved.code)
        // 이 기기가 연 방이 아직 살아 있을 때만(번호가 같아도 다른 사람이 새로 연 방일 수 있다)
        if (!k || k.raid.closed || k.raid.phase === 'end' || !k.raid.party || k.raid.hostId !== pid) return saveRoom(PARTY_KEY, null)
        const res = await joinRaid(saved.code, pid, mine())
        enter(saved.code, res, k.questions, k.bosses)
      } catch (e) {
        setErr(`하던 방으로 돌아가지 못했어요. ${e.message || ''} 새로고침하면 다시 해 봐요.`)
      } finally {
        setBusy(false)
      }
    })()
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  async function open() {
    const made = setup.build()
    if (made.error) return setErr(made.error)
    const { questions, bosses } = made
    // 글자 수가 아니라 바이트로 잰다(한글 한 글자는 3바이트)
    if (new TextEncoder().encode(JSON.stringify(questions)).length > MAX_JSON) return setErr('고른 문제의 그림이나 글이 너무 많아요. 단원을 줄여 주세요.')
    setBusy(true)
    setErr('')
    try {
      const code = await createRaid({ hostName: myName, title: '친구 방', questions, bosses, mode: 'rush', totalSecs: secs, party: { hostId: pid } })
      // 닫지 않고 두고 온 내 방이 있으면 닫는다 — 그 방에 남아 있던 친구 기기가 저절로 나와 새 번호를 넣을 수 있게
      const left = [readSaved(PARTY_LAST_KEY), readSaved(PARTY_KEY)].filter((x, i, a) => x && x.code !== code && a.findIndex((y) => y?.code === x.code) === i)
      left.forEach((x) => closeLeftRaid(x).then(() => dropRaidKey(x))) // 다 쓴 문제 묶음도 지운다
      saveRoom(PARTY_LAST_KEY, code)
      saveRoom(PARTY_KEY, code)
      const res = await joinRaid(code, pid, mine())
      forgetWrong(code, pid) // 같은 번호의 예전 방에서 틀린 문제가 섞이지 않게
      setup.remember()
      enter(code, res, questions, bosses)
      raidSfx.join()
    } catch (e) {
      setErr(e.message || '방을 열지 못했어요.')
    } finally {
      setBusy(false)
    }
  }
  // 방에서 나온다. 싸우는 중이거나 대기실이면 방을 닫는다(친구들 기기도 나온다).
  // 끝난 방은 닫지 않는다 — 친구들이 결과를 마저 볼 수 있게(다음에 새 방을 열 때 닫힌다).
  // 어느 쪽이든 이 방의 문제 묶음은 이제 쓸 일이 없으니 지운다(친구들은 이미 받아 두었다).
  function leave() {
    const saved = [readSaved(PARTY_KEY), readSaved(PARTY_LAST_KEY)].find((x) => x && x.code === run?.code)
    if (run && control.current?.phase() !== 'end') {
      closeRaid(run.code, false).catch(() => {}).then(() => dropRaidKey(saved))
      saveRoom(PARTY_LAST_KEY, null)
    } else dropRaidKey(saved)
    gone()
  }
  // 방이 없어졌다(닫혔거나 내보내졌다) — 고르는 화면으로
  function gone() {
    saveRoom(PARTY_KEY, null)
    setRun(null)
  }

  if (run)
    return (
      <Fragment key={run.code}>
        <RaidHostRush code={run.code} questions={run.questions} bosses={run.bosses} party control={control} onRoster={setRoster} onError={setHostErr} onClose={gone} onBack={gone} />
        <RaidPlayerRush
          code={run.code}
          pid={pid}
          self={run.self}
          keyData={run.self.key}
          onLeave={leave}
          onKicked={gone}
          onClosed={gone}
          party={{ roster, err: hostErr, start: () => control.current?.next(), next: () => control.current?.next(), vs: () => control.current?.vs(), kick: (id) => kickPlayer(run.code, id).catch(() => {}) }}
        />
      </Fragment>
    )

  return (
    <div className="raid-bg flex min-h-[100dvh] flex-col items-center px-5 py-6 text-white">
      <div className="my-auto w-full max-w-md text-center">
        <div className="flex justify-end"><SoundMini /></div>
        <h1 className="rk-title text-4xl"><Ico name="sword" /> 친구와 보스전</h1>
        <p className="mt-1 text-sm font-semibold leading-relaxed text-white/70 break-keep">내가 방을 열고, 방 번호를 친구에게 알려 줘요. 나도 같이 싸워요. 문제와 규칙은 반 전체 보스전과 같아요.</p>
        <PlaySetupFields setup={setup} me={me} arms={arms} timeLabel="싸우는 시간" />
        <p className="mt-3 text-xs font-bold leading-relaxed text-white/60 break-keep">방을 연 기기가 보스전을 진행해요. 끝날 때까지 이 화면을 켜 두세요.</p>
        {err && <p className="mt-3 rounded-xl bg-rose-500/25 px-3 py-2 text-sm font-bold text-rose-100">{err}</p>}
        <button onClick={open} disabled={busy} className="rk-btn mt-4 w-full py-4 text-xl disabled:opacity-60" data-testid="raid-party-open">{busy ? '방을 여는 중…' : '방 만들기'}</button>
        <button onClick={onQuit} className="mt-4 text-sm font-bold text-white/60">← 돌아가기</button>
      </div>
    </div>
  )
}
