import { useEffect } from 'react'
import { playRaidMusic, stopRaidMusic, fightTrack, preloadRaidAudio, RAID_TRACKS } from './raidAudio.js'

// 보스전 음악 — 대기실, 보스마다 전투 곡(마지막 보스는 보스 곡), 막바지(hurry)에는 빨라진다.
// 반 전체 보스전에서는 TV(진행 화면)만 튼다. 친구 방에는 TV가 없어서 학생 기기가 저마다 튼다(기기 위쪽의 🎵 단추로 끌 수 있다).
// on: 이 화면이 음악을 맡는가
export function useRaidMusic(on, { phase, boss, hurry }) {
  useEffect(() => {
    if (!on) return undefined
    preloadRaidAudio(RAID_TRACKS)
    return () => stopRaidMusic()
  }, [on])
  useEffect(() => {
    if (!on || !phase) return
    if (phase === 'lobby' || phase === 'clear') playRaidMusic('lobby')
    else if (phase === 'end') playRaidMusic('ending')
    else if (phase === 'intro') stopRaidMusic() // 등장 장면은 경보음만 — 싸움이 시작될 때 곡이 터진다
    else if (boss) playRaidMusic(boss.final ? 'boss' : fightTrack(boss.index, 99), hurry ? 1.1 : 1)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [on, phase, boss?.index, hurry])
}
