import { useState } from 'react'
import { useAccount } from '../../account/store.js'
import { readSaved, HOST_KEY, JOIN_KEY } from '../../raid/raidStore.js'
import RaidHost from './RaidHost.jsx'
import RaidPlayer from './RaidPlayer.jsx'

// 반 전체 보스전 — 들어가는 곳. 학생은 번호로 들어가고, 선생님은 TV에 보스전을 연다.
export default function RaidHome({ onBack }) {
  const me = useAccount((s) => s.me)
  // 들어가 있던 방이 있으면(새로고침) 바로 그 화면으로
  const [mode, setMode] = useState(() => (readSaved(JOIN_KEY) ? 'play' : null))
  if (mode === 'host') return <RaidHost onBack={() => setMode(null)} />
  if (mode === 'play') return <RaidPlayer onQuit={() => setMode(null)} />
  const hosting = readSaved(HOST_KEY)
  const canHost = !me || me.role === 'teacher' // 로그인한 학생 기기에서는 여는 단추를 숨긴다
  return (
    <div className="raid-bg flex min-h-[100dvh] flex-col items-center justify-center px-5 py-8 text-white">
      <div className="w-full max-w-md text-center">
        <div className="raid-boss raid-boss-idle text-7xl">🐲</div>
        <h1 className="mt-2 text-3xl font-black">반 전체 보스전</h1>
        <p className="mt-2 text-sm font-semibold leading-relaxed text-white/70">
          반 전체가 힘을 모아 보스를 물리쳐요. 문제를 맞힌 친구 수만큼 보스 체력이 깎여요. 틀려도 탈락하지 않아요!
        </p>
        <button onClick={() => setMode('play')} className="mt-6 w-full rounded-2xl bg-amber-400 py-4 text-xl font-black text-amber-950 shadow-lg active:scale-[0.99]">
          🎮 번호로 들어가기
          <span className="block text-xs font-bold opacity-80">TV에 나온 번호 4자리</span>
        </button>
        {canHost && (
          <button onClick={() => setMode('host')} className="mt-3 w-full rounded-2xl bg-white/15 py-4 text-lg font-black shadow-lg hover:bg-white/25 active:scale-[0.99]">
            📺 TV에 보스전 열기 (선생님)
            <span className="block text-xs font-bold opacity-80">{hosting ? `하던 보스전이 있어요 (번호 ${hosting.code})` : '단원을 고르고 방 번호를 띄워요'}</span>
          </button>
        )}
        <button onClick={onBack} className="mt-5 text-sm font-bold text-white/60">← 메인 메뉴</button>
      </div>
    </div>
  )
}
