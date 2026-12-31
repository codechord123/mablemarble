import { useEffect, useState } from 'react'
import { useAccount } from '../../account/store.js'
import { readSaved, HOST_KEY, JOIN_KEY } from '../../raid/raidStore.js'
import { holdMusic } from '../../utils/bgm.js'
import { useFreshApp } from '../../utils/appVersion.js'
import { preloadRaidAudio } from '../../raid/raidAudio.js'
import { BossArt, Ico } from '../../raid/raidArt.jsx'
import '@fontsource/black-han-sans/korean-400.css'
import '@fontsource/black-han-sans/latin-400.css'
import RaidHost from './RaidHost.jsx'
import RaidPlayer from './RaidPlayer.jsx'
import RaidSolo from './RaidSolo.jsx'
import RaidParty, { partySaved } from './RaidParty.jsx'

// 반 전체 보스전 — 들어가는 곳. 학생은 번호로 들어가고, 선생님은 TV에 보스전을 연다. 번호 없이 혼자 연습할 수도 있고,
// 학생이 방을 열어 친구들과 할 수도 있다(친구 방 — 방을 연 학생의 기기가 진행한다).
export default function RaidHome({ onBack, onReview }) {
  const me = useAccount((s) => s.me)
  // 들어가 있던 방이 있으면(새로고침) 바로 그 화면으로 — 내가 열어 둔 친구 방이 먼저다(방장 기기가 없으면 방이 멈춘다)
  const [mode, setMode] = useState(() => (partySaved() ? 'party' : readSaved(JOIN_KEY) ? 'play' : null))
  // 보스전에는 전투 음악이 따로 있다 — 여기 있는 동안 지도 음악은 멈춰 둔다. 효과음은 미리 받아 둔다.
  useEffect(() => {
    holdMusic(true)
    preloadRaidAudio()
    return () => holdMusic(false)
  }, [])
  useFreshApp(mode === null) // 오래 열어 둔 화면이면 새 버전으로(첫 화면에 있을 때만)
  if (mode === 'host') return <RaidHost onBack={() => setMode(null)} />
  if (mode === 'play') return <RaidPlayer onQuit={() => setMode(null)} />
  if (mode === 'solo') return <RaidSolo onQuit={() => setMode(null)} />
  if (mode === 'party') return <RaidParty onQuit={() => setMode(null)} />
  const hosting = readSaved(HOST_KEY)
  const canHost = !me || me.role === 'teacher' // 로그인한 학생 기기에서는 여는 단추를 숨긴다
  return (
    <div className="raid-bg flex min-h-[100dvh] flex-col items-center justify-center px-5 pb-28 pt-8 text-white">
      <div className="w-full max-w-md text-center">
        <div className="raid-boss raid-boss-idle text-[13rem] leading-none"><BossArt boss={{ art: 'lich_king' }} /></div>
        <h1 className="rk-title mt-2 text-5xl">반 전체 보스전</h1>
        <p className="mt-2 text-sm font-semibold leading-relaxed text-white/70">
          반 전체가 공격대가 되어 보스를 쓰러뜨려요. 문제를 맞힐 때마다 보스 체력이 깎여요. 틀려도 탈락은 없어요.
        </p>
        <button onClick={() => setMode('play')} className="rk-btn mt-6 w-full py-4 text-xl">
          <Ico name="sword" /> 번호로 들어가기
          <span className="block text-xs font-bold opacity-80">TV에 나온 번호나 친구가 알려 준 번호 4자리</span>
        </button>
        <button onClick={() => setMode('solo')} className="rk-btn rk-btn-dark mt-3 w-full py-4 text-lg" data-testid="raid-solo-open">
          혼자 연습하기
          <span className="block text-xs font-bold opacity-80">번호 없이 혼자서 보스와 싸워요</span>
        </button>
        <button onClick={() => setMode('party')} className="rk-btn rk-btn-dark mt-3 w-full py-4 text-lg" data-testid="raid-party-home">
          친구와 방 만들기
          <span className="block text-xs font-bold opacity-80">내가 방을 열고 번호를 친구에게 알려 줘요</span>
        </button>
        {/* 보스전·부르마블에서 틀린 문제는 내 오답 노트에 모인다 — 로그인한 학생만. 여기서 바로 다시 풀 수 있게 */}
        {me && me.role !== 'teacher' && onReview && (
          <button onClick={onReview} className="rk-btn rk-btn-dark mt-3 w-full py-4 text-lg" data-testid="raid-review-open">
            <Ico name="book" /> 오답 다시 풀기
            <span className="block text-xs font-bold opacity-80">내가 틀린 문제만 모아서 풀어요</span>
          </button>
        )}
        {canHost && (
          <button onClick={() => setMode('host')} className="rk-btn rk-btn-dark mt-3 w-full py-4 text-lg">
            TV에 보스전 열기 (선생님)
            <span className="block text-xs font-bold opacity-80">{hosting ? `하던 보스전이 있어요 (번호 ${hosting.code})` : '단원을 고르고 방 번호를 띄워요'}</span>
          </button>
        )}
        <button onClick={onBack} className="mt-5 text-sm font-bold text-white/60">← 메인 메뉴</button>
      </div>
    </div>
  )
}
