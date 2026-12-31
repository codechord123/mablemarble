import { Suspense, useEffect, useRef, useState } from 'react'
import { lazyScreen } from './utils/lazyScreen.js'
import { useGameStore } from './stores/gameStore.js'
import { getTile } from './utils/gameEngine.js'
import useViewport from './hooks/useViewport.js'
import Board from './components/board/Board.jsx'
import PlayerCard from './components/game/PlayerCard.jsx'
import DiceRoller, { DICE_SETTLE_MS, preloadDice3d } from './components/game/DiceRoller.jsx'
import TurnAnnouncement from './components/game/TurnAnnouncement.jsx'
import BigEvent from './components/game/BigEvent.jsx'
import useGameFx from './hooks/useGameFx.js'
import { duckMusic } from './utils/bgm.js'
import GameSetup from './components/game/GameSetup.jsx'
import TileActionPanel from './components/game/TileActionPanel.jsx'
import DifficultyPicker from './components/game/DifficultyPicker.jsx'
import SellModal from './components/game/SellModal.jsx'
import { activeRoundEvent, underdogId, ITEMS, DIFFICULTY_DISCOUNT, SKIP_QUIZ, tollRefund } from './utils/rules.js'
import QuestionModal from './components/game/QuestionModal.jsx'
import ResultBanner from './components/game/ResultBanner.jsx'
import GameOverScreen from './components/game/GameOverScreen.jsx'
import MainMenu from './components/game/MainMenu.jsx'
import GoldenKeyModal from './components/game/GoldenKeyModal.jsx'
import IslandPanel from './components/game/IslandPanel.jsx'
import SpaceTravelModal from './components/game/SpaceTravelModal.jsx'
import CoinIcon from './components/ui/CoinIcon.jsx'
import Toast from './components/ui/Toast.jsx'
import ConfirmDialog from './components/ui/ConfirmDialog.jsx'
import { loadLastSetup } from './utils/persistence.js'
import { initAccount, useAccount, clearNoteToast } from './account/store.js'

const QuestionManager = lazyScreen(() => import('./components/questions/QuestionManager.jsx'))
const FractionDrill = lazyScreen(() => import('./components/drill/FractionDrill.jsx'))
const DecimalShop = lazyScreen(() => import('./components/drill/DecimalShop.jsx'))
const WrongReview = lazyScreen(() => import('./components/account/WrongReview.jsx'))
const TeacherStats = lazyScreen(() => import('./components/account/TeacherStats.jsx'))
const QuestionBrowser = lazyScreen(() => import('./components/account/QuestionBrowser.jsx'))
const WorksheetMaker = lazyScreen(() => import('./components/account/WorksheetMaker.jsx'))
const RaidHome = lazyScreen(() => import('./components/raid/RaidHome.jsx'))

// 굴리기를 누른 순간부터 주사위가 멈추고 합이 뜨기까지(ms). 말은 그다음에 출발한다.
const DICE_LAND_MS = DICE_SETTLE_MS + 100
// 주사위가 멈춘 뒤 나온 눈을 읽을 수 있게 칸 선택지를 띄우기 전 최소한 기다리는 시간(ms)
const DICE_SHOW_MS = DICE_LAND_MS + 600

function FullScreenSpinner({ label = '불러오는 중…' }) {
  return (
    <div className="min-h-screen app-bg flex items-center justify-center">
      <div className="text-amber-700 font-bold animate-pulse">{label}</div>
    </div>
  )
}

// 문제 머리띠에 보여 줄 '무엇을 걸었나' 한 줄
function stakeLabel(action) {
  if (action?.type === 'skip-quiz') return `맞히면 +${SKIP_QUIZ.win}원 · 틀리면 −${SKIP_QUIZ.lose}원`
  if (action?.type === 'toll-quiz')
    return action.paid > 0
      ? `통행료 ${action.paid.toLocaleString()}원 냈어요 · 맞히면 은행에서 30%(${tollRefund(action.paid).toLocaleString()}원) 돌려받기`
      : '통행료는 면제 · 문제는 꼭 풀어요'
  if (!action?.difficulty) return null
  const stars = '★'.repeat(action.difficulty)
  const off = DIFFICULTY_DISCOUNT[action.difficulty]
  return `${stars} 도전 · ${off ? `맞히면 ${Math.round(off * 100)}% 할인` : '정가'}`
}

export default function App() {
  const players = useGameStore((s) => s.players)
  const currentTurn = useGameStore((s) => s.currentTurn)
  const phase = useGameStore((s) => s.phase)
  const lastRoll = useGameStore((s) => s.lastRoll)
  const ownership = useGameStore((s) => s.ownership)
  const welfarePool = useGameStore((s) => s.welfarePool)
  const currentQuestion = useGameStore((s) => s.currentQuestion)
  const pendingAction = useGameStore((s) => s.pendingAction)
  const lastResult = useGameStore((s) => s.lastResult)
  const currentCard = useGameStore((s) => s.currentCard)

  const initGame = useGameStore((s) => s.initGame)
  const rollAndMove = useGameStore((s) => s.rollAndMove)
  const attemptPurchase = useGameStore((s) => s.attemptPurchase)
  const payToll = useGameStore((s) => s.payToll)
  const attemptSkipQuiz = useGameStore((s) => s.attemptSkipQuiz)
  const payTax = useGameStore((s) => s.payTax)
  const claimWelfare = useGameStore((s) => s.claimWelfare)
  const skipTile = useGameStore((s) => s.skipTile)
  const submitAnswer = useGameStore((s) => s.submitAnswer)
  const closeResult = useGameStore((s) => s.closeResult)
  const restart = useGameStore((s) => s.restart)
  const drawCard = useGameStore((s) => s.drawCard)
  const confirmCard = useGameStore((s) => s.confirmCard)
  const goToSpacePick = useGameStore((s) => s.goToSpacePick)
  const pickSpaceDestination = useGameStore((s) => s.pickSpaceDestination)
  const cancelSpacePick = useGameStore((s) => s.cancelSpacePick)
  const attemptIslandEscape = useGameStore((s) => s.attemptIslandEscape)
  const skipIslandTurn = useGameStore((s) => s.skipIslandTurn)
  const attemptUpgrade = useGameStore((s) => s.attemptUpgrade)
  const salaryReceived = useGameStore((s) => s.salaryReceived)
  const clearSalaryToast = useGameStore((s) => s.clearSalaryToast)
  const extraTurnReason = useGameStore((s) => s.extraTurnReason)
  const poolJustReset = useGameStore((s) => s.poolJustReset)
  const clearExtraTurnToast = useGameStore((s) => s.clearExtraTurnToast)
  const clearPoolResetToast = useGameStore((s) => s.clearPoolResetToast)
  const currentRound = useGameStore((s) => s.currentRound)
  const turnLimit = useGameStore((s) => s.turnLimit)
  const resumeGame = useGameStore((s) => s.resumeGame)
  const persistError = useGameStore((s) => s.persistError)
  const clearPersistError = useGameStore((s) => s.clearPersistError)
  const hotelFirstBuilt = useGameStore((s) => s.hotelFirstBuilt)
  const clearHotelHint = useGameStore((s) => s.clearHotelHint)

  const { isLandscape } = useViewport()
  const [view, setView] = useState('menu')
  const bigEvent = useGameStore((s) => s.bigEvent)
  const roundEventRaw = useGameStore((s) => s.roundEvent)
  const roundEvent = activeRoundEvent(roundEventRaw, currentRound)
  const sellerId = useGameStore((s) => s.sellerId)
  const sellTile = useGameStore((s) => s.sellTile)
  const chooseDifficulty = useGameStore((s) => s.chooseDifficulty)
  const cancelDifficulty = useGameStore((s) => s.cancelDifficulty)
  const useAngelCard = useGameStore((s) => s.useAngelCard)
  const useHalfCoupon = useGameStore((s) => s.useHalfCoupon)
  const useTeleport = useGameStore((s) => s.useTeleport)
  const spaceMode = useGameStore((s) => s.spaceMode)
  const salaryNote = useGameStore((s) => s.salaryNote)
  const clearBigEvent = useGameStore((s) => s.clearBigEvent)
  // 통행료 동전·환급 동전·땅과 건물 축하 같은 화면 효과
  useGameFx(bigEvent, lastResult)
  const [showAnnouncement, setShowAnnouncement] = useState(false)
  const [confirmEnd, setConfirmEnd] = useState(false)
  const [showBoardHint, setShowBoardHint] = useState(false)
  // 말이 목적지에 실제로 도착했는지. 도착 전에 '살까요?'를 물으면
  // 결과가 말보다 먼저 와서 움직임이 가짜처럼 보인다.
  // '칸 도착 처리'에 들어올 때마다 번호를 하나 올리고, 말이 도착한 번호를 기억한다.
  // 예전에는 effect에서 moveSettled를 false로 내렸는데, 그 전 한 프레임 동안
  // 선택지 패널이 먼저 그려지면서 주사위가 빠졌다가 새로 생겨 굴림 동작이 사라졌다.
  // 렌더 중에 바로 계산하면 그 틈이 없다.
  const tileKeyRef = useRef(0)
  const prevPhaseRef = useRef(phase)
  if (phase === 'tile' && prevPhaseRef.current !== 'tile') tileKeyRef.current += 1
  prevPhaseRef.current = phase
  const tileKey = tileKeyRef.current
  const [settledKey, setSettledKey] = useState(0)
  const moveSettled = phase !== 'tile' || settledKey === tileKey
  const tileEnteredAt = useRef(0)
  const landedTimer = useRef(null)
  const lastAnnouncedTurn = useRef(-1)

  // 역사게임에서 넘어온 입장권·이 기기에 로그인해 둔 학생 확인
  useEffect(() => {
    initAccount()
  }, [])

  // 오답 노트 저장 알림 (저장됨 / 실패) — 잠깐 보여 주고 사라진다
  const noteToast = useAccount((s) => s.noteToast)
  useEffect(() => {
    if (!noteToast) return
    const t = setTimeout(clearNoteToast, noteToast.ok ? 2200 : 5000)
    return () => clearTimeout(t)
  }, [noteToast])

  useEffect(() => {
    if (!extraTurnReason) return
    const t = setTimeout(clearExtraTurnToast, 1500)
    return () => clearTimeout(t)
  }, [extraTurnReason, clearExtraTurnToast])

  useEffect(() => {
    if (!salaryReceived) return
    const t = setTimeout(clearSalaryToast, 2200)
    return () => clearTimeout(t)
  }, [salaryReceived, clearSalaryToast])

  useEffect(() => {
    if (!poolJustReset) return
    const t = setTimeout(clearPoolResetToast, 2500)
    return () => clearTimeout(t)
  }, [poolJustReset, clearPoolResetToast])

  useEffect(() => {
    if (!persistError) return
    const t = setTimeout(clearPersistError, 4000)
    return () => clearTimeout(t)
  }, [persistError, clearPersistError])

  // T17: 첫 호텔 건설 안내 (게임당 1회)
  useEffect(() => {
    if (!hotelFirstBuilt) return
    const t = setTimeout(clearHotelHint, 4000)
    return () => clearTimeout(t)
  }, [hotelFirstBuilt, clearHotelHint])

  useEffect(() => {
    if (phase === 'setup' || phase === 'gameover') {
      lastAnnouncedTurn.current = -1
      setShowAnnouncement(false)
      return
    }
    // 통행료·파산 연출이 도는 중이면 끝난 뒤에 알린다 — 두 연출이 겹치지 않게
    if (bigEvent) return
    if (lastAnnouncedTurn.current !== currentTurn) {
      lastAnnouncedTurn.current = currentTurn
      setShowAnnouncement(true)
      const t = setTimeout(() => setShowAnnouncement(false), 1000) // T2: 1.5s → 1.0s
      return () => clearTimeout(t)
    }
  }, [currentTurn, phase, bigEvent])

  // T10: 첫 게임에서 보드 클릭 안내 (한 번만)
  useEffect(() => {
    if (phase !== 'rolling') return
    if (currentRound !== 1) return
    if (currentTurn !== 0) return
    try {
      if (localStorage.getItem('boomarble_seen_board_hint')) return
      setShowBoardHint(true)
      localStorage.setItem('boomarble_seen_board_hint', '1')
      const t = setTimeout(() => setShowBoardHint(false), 5000)
      return () => clearTimeout(t)
    } catch { /* ignore */ }
  }, [phase, currentRound, currentTurn])

  useEffect(() => {
    if (phase !== 'tile') return
    tileEnteredAt.current = Date.now()
    // 말의 착지 콜백이 정확한 시점을 알려 주지만, 제자리 이동 등으로 콜백이
    // 오지 않는 경우를 대비해 이동 거리 기준 상한을 둔다. 판이 멈추면 안 된다.
    const steps = Math.min(lastRoll?.total ?? 0, 20)
    const cap = DICE_LAND_MS + Math.max(500, steps * 180) + 400
    const key = tileKey
    const t = setTimeout(() => setSettledKey(key), Math.max(cap, DICE_SHOW_MS))
    return () => clearTimeout(t)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [phase, tileKey])

  // 말이 도착해도 주사위가 나온 눈을 보여 주며 멈추는 장면은 끝까지 보여 준다
  const handleTokenLanded = () => {
    const wait = Math.max(0, DICE_SHOW_MS - (Date.now() - tileEnteredAt.current))
    const key = tileKeyRef.current
    clearTimeout(landedTimer.current)
    landedTimer.current = setTimeout(() => setSettledKey(key), wait)
  }

  // 문제를 푸는 동안에는 배경음악을 작게 줄인다
  useEffect(() => {
    duckMusic(phase === 'question')
  }, [phase])

  // 설정 화면은 세로로 길어서 '게임 시작!'을 누르려면 아래로 스크롤해야 한다.
  // 그 스크롤 위치가 그대로 남아 게임에 들어오면 보드 윗줄(출발 칸 — 시작 시
  // 말 전원이 모여 있는 곳)이 화면 위로 잘린다. 진입 시 맨 위로 되돌린다.
  // 3D 주사위는 처음 화면이 뜬 뒤 조용히 미리 불러 둔다
  useEffect(() => {
    const id = setTimeout(preloadDice3d, 1500)
    return () => clearTimeout(id)
  }, [])

  useEffect(() => {
    if (phase === 'setup' || phase === 'gameover') return
    window.scrollTo({ top: 0, behavior: 'auto' })
    preloadDice3d()
    // 게임에 들어올 때 한 번만
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [phase === 'setup'])

  // 메뉴 라우팅
  if (phase === 'setup') {
    if (view === 'menu') {
      return (
        <MainMenu
          onNewGame={() => setView('setup')}
          onManageQuestions={() => setView('questions')}
          onDrill={() => setView('drill')}
          onDecimal={() => setView('decimal')}
          onReview={() => setView('review')}
          onTeacherStats={() => setView('teacher-stats')}
          onCheckQuestions={() => setView('question-check')}
          onWorksheet={() => setView('worksheet')}
          onRaid={() => setView('raid')}
          onResume={() => { resumeGame() }}
        />
      )
    }
    if (view === 'drill') {
      return (
        <Suspense fallback={<FullScreenSpinner label="수련장 불러오는 중…" />}>
          <FractionDrill onBack={() => setView('menu')} />
        </Suspense>
      )
    }
    if (view === 'decimal') {
      return (
        <Suspense fallback={<FullScreenSpinner label="가게 여는 중…" />}>
          <DecimalShop onBack={() => setView('menu')} />
        </Suspense>
      )
    }
    if (view === 'teacher-stats') {
      return (
        <Suspense fallback={<FullScreenSpinner label="우리 반 기록 불러오는 중…" />}>
          <TeacherStats onBack={() => setView('menu')} onCheckQuestions={() => setView('question-check')} />
        </Suspense>
      )
    }
    if (view === 'raid') {
      return (
        <Suspense fallback={<FullScreenSpinner label="보스전 준비 중…" />}>
          <RaidHome onBack={() => setView('menu')} onReview={() => setView('raidReview')} />
        </Suspense>
      )
    }
    if (view === 'worksheet') {
      return (
        <Suspense fallback={<FullScreenSpinner label="학습지 준비 중…" />}>
          <WorksheetMaker onBack={() => setView('menu')} />
        </Suspense>
      )
    }
    if (view === 'question-check') {
      return (
        <Suspense fallback={<FullScreenSpinner label="문제 불러오는 중…" />}>
          <QuestionBrowser onBack={() => setView('menu')} />
        </Suspense>
      )
    }
    // 오답 다시 풀기 — 메뉴에서 왔으면 메뉴로, 보스전에서 왔으면 보스전으로 돌아간다
    if (view === 'review' || view === 'raidReview') {
      return (
        <Suspense fallback={<FullScreenSpinner label="오답 노트 불러오는 중…" />}>
          <WrongReview onBack={() => setView(view === 'raidReview' ? 'raid' : 'menu')} backLabel={view === 'raidReview' ? '← 보스전으로' : undefined} />
        </Suspense>
      )
    }
    if (view === 'questions') {
      return (
        <Suspense fallback={<FullScreenSpinner label="문제 관리 페이지 불러오는 중…" />}>
          <QuestionManager onBack={() => setView('menu')} />
        </Suspense>
      )
    }
    return <GameSetup onStart={initGame} onBack={() => setView('menu')} />
  }

  if (phase === 'gameover') {
    const lastSetup = loadLastSetup()
    const handleRematch = lastSetup
      ? () => initGame(lastSetup.players, lastSetup.modeId)
      : null
    return (
      <GameOverScreen
        players={players}
        ownership={ownership}
        onRestart={() => { restart(); setView('menu') }}
        onRematch={handleRematch}
      />
    )
  }

  const current = players[currentTurn]
  const currentTile = current ? getTile(current.position) : null

  const handleTileAction = (action) => {
    if (action.type === 'attempt-purchase') return attemptPurchase(currentTile)
    if (action.type === 'pay-toll') return payToll(currentTile, action.toll)
    if (action.type === 'pay-tax') return payTax(action.amount)
    if (action.type === 'claim-welfare') return claimWelfare()
    if (action.type === 'draw-card') return drawCard()
    if (action.type === 'space-pick') return goToSpacePick()
    if (action.type === 'upgrade') return attemptUpgrade(currentTile)
    if (action.type === 'skip') return skipTile()
    if (action.type === 'skip-quiz') return attemptSkipQuiz(currentTile)
    if (action.type === 'use-angel') return useAngelCard(currentTile, action.toll)
    if (action.type === 'use-half') return useHalfCoupon(currentTile, action.toll)
  }

  const onIsland = phase === 'rolling' && current?.islandTurnsLeft > 0
  const underdog = underdogId(players, ownership)

  return (
    <div className="min-h-screen game-bg safe-padded">
      <TurnAnnouncement player={current} show={showAnnouncement} />
      <BigEvent event={bigEvent} onDone={clearBigEvent} />
      <Toast show={!!noteToast} color={noteToast?.ok ? 'bg-violet-600' : 'bg-rose-600'} position="bottom">
        {noteToast?.text}
      </Toast>
      <Toast show={!!extraTurnReason} color="bg-rose-500">
        {extraTurnReason === 'double' ? '🎲 더블! 한 번 더 굴리기' : '⚡ 카드 효과 — 한 번 더!'}
      </Toast>
      <Toast show={salaryReceived > 0} color="bg-emerald-600">
        🏁 출발 통과! +{salaryReceived.toLocaleString()}원 월급
        {salaryNote === 'underdog' && ' 💪 역전 보너스 1.5배!'}
        {salaryNote === 'boom' && ' 📈 호황 2배!'}
      </Toast>
      <Toast show={poolJustReset} color="bg-sky-500" position="bottom">
        🔁 문제 풀이 다시 시작됩니다 (모든 문제 출제 완료)
      </Toast>
      <Toast show={persistError} color="bg-rose-500" position="bottom">
        ⚠️ 자동 저장 실패 — 새로고침 시 진행 상황이 사라집니다
      </Toast>
      <Toast show={hotelFirstBuilt} color="bg-rose-600" position="bottom">
        🏨 첫 호텔 완성! 호텔 도시는 통행료가 가장 비싸요
      </Toast>

      {phase === 'difficulty' && pendingAction && current && (
        <DifficultyPicker
          action={pendingAction}
          player={current}
          ownership={ownership}
          roundEvent={roundEvent}
          onPick={chooseDifficulty}
          onCancel={cancelDifficulty}
        />
      )}

      {phase === 'sell' && sellerId != null && players[sellerId] && (
        <SellModal player={players[sellerId]} ownership={ownership} onSell={sellTile} />
      )}

      {/* 통행료 연출(돈이 넘어가는 장면)이 끝난 뒤에 통행료 문제를 띄운다 */}
      {phase === 'question' && currentQuestion && !(bigEvent && pendingAction?.type === 'toll-quiz') && (
        <QuestionModal
          question={currentQuestion}
          stake={stakeLabel(pendingAction)}
          streak={current?.streak || 0}
          intent={pendingAction?.type}
          player={current}
          onSubmit={submitAnswer}
        />
      )}

      <ResultBanner result={lastResult} onClose={closeResult} />

      {phase === 'golden-key' && currentCard && (
        <GoldenKeyModal card={currentCard} onConfirm={confirmCard} />
      )}

      {phase === 'space-pick' && (
        <SpaceTravelModal mode={spaceMode} onPick={pickSpaceDestination} onCancel={cancelSpacePick} />
      )}

      <ConfirmDialog
        open={confirmEnd}
        title="게임 종료"
        description="지금 게임을 종료하면 현재 자산 기준으로 우승자를 가립니다."
        confirmLabel="종료"
        variant="danger"
        onConfirm={() => {
          setConfirmEnd(false)
          useGameStore.setState({ phase: 'gameover' })
        }}
        onCancel={() => setConfirmEnd(false)}
      />

      {/* 액션 패널 콘텐츠 (보드 옆 또는 아래에 렌더) */}
      {(() => {
        const actionContent = (
          <>
            {/* 굴리기 → 말 이동이 끝날 때까지 같은 주사위를 유지한다. 그래야 굴러가던
                주사위가 나온 눈을 보여 주며 멈추는 장면이 끊기지 않는다. */}
            {((phase === 'rolling' && !onIsland) || (phase === 'tile' && !moveSettled && lastRoll)) && (
              <DiceRoller
                lastRoll={lastRoll}
                onRoll={rollAndMove}
                disabled={showAnnouncement || !!bigEvent}
                showResult={phase === 'tile'}
              />
            )}
            {phase === 'rolling' && !onIsland && current?.items?.includes('teleport') && (
              <button
                type="button"
                onClick={useTeleport}
                disabled={showAnnouncement || !!bigEvent}
                className="px-3 py-1.5 rounded-full bg-violet-600 text-white font-bold text-sm shadow-[0_3px_0_#4c1d95] active:translate-y-[2px] active:shadow-none disabled:opacity-50"
              >
                {ITEMS.teleport.icon} 순간이동 카드 쓰기
              </button>
            )}
            {phase === 'rolling' && onIsland && (
              <IslandPanel
                player={current}
                onEscapeAttempt={attemptIslandEscape}
                onSkipTurn={skipIslandTurn}
              />
            )}
            {phase === 'tile' && currentTile && (
              // 말이 가는 동안은 위의 주사위가 결과를 보여 주고, 도착하면 선택지가 뜬다.
              moveSettled && (
                <TileActionPanel
                  tile={currentTile}
                  player={current}
                  players={players}
                  ownership={ownership}
                  lastRoll={lastRoll}
                  roundEvent={roundEvent}
                  onAction={handleTileAction}
                />
              )
            )}
            {phase === 'question' && <div className="text-amber-700 text-sm">문제에 답해 주세요…</div>}
            {phase === 'result' && <div className="text-amber-700 text-sm">결과 확인 중…</div>}
            {phase === 'golden-key' && <div className="text-amber-700 text-sm">카드 확인 중…</div>}
            {phase === 'space-pick' && <div className="text-amber-700 text-sm">목적지 선택 중…</div>}
            {phase === 'difficulty' && <div className="text-amber-700 text-sm">난이도 고르는 중…</div>}
            {phase === 'sell' && <div className="text-amber-700 text-sm">땅 파는 중…</div>}
          </>
        )


        const sidebarInfo = (
          <>
            {/* 떠 있는 토스트였을 때는 '사회복지 풀' 금액을 336x48px 덮었다 */}
            {showBoardHint && (
              <div className="surface-quiet px-3 py-2 t-body text-amber-800 text-center">
                💡 보드의 칸을 탭하면 통행료와 정보를 볼 수 있어요
              </div>
            )}

            <div
              className={`grid gap-2 sm:gap-3 content-start ${
                isLandscape
                  ? 'grid-cols-1'
                  : players.length >= 4
                    ? 'grid-cols-2 sm:grid-cols-5'
                    : 'grid-cols-2 sm:grid-cols-3'
              }`}
            >
              {players.map((p, i) => {
                const isOddLast = !isLandscape && i === players.length - 1 && players.length % 2 === 1
                return (
                  <div key={p.id} className={isOddLast ? 'col-span-2 sm:col-span-1' : ''}>
                    <PlayerCard player={p} isCurrent={i === currentTurn} underdog={underdog === p.id} />
                  </div>
                )
              })}
            </div>

            {welfarePool > 0 && (
              <div className="surface-quiet px-3 py-2.5 flex items-baseline justify-between">
                <div className="t-label">사회복지 풀</div>
                <div className="t-title text-amber-900 flex items-center gap-1">
                  <CoinIcon size={15} /> {welfarePool.toLocaleString()}원
                </div>
              </div>
            )}

            <button
              onClick={() => setConfirmEnd(true)}
              className="w-full py-2 t-body font-semibold text-white/85 bg-sky-950/15 hover:text-rose-600 hover:bg-rose-50/80 rounded-lg transition"
            >
              게임 종료
            </button>
          </>
        )

        const makeBoard = (centerStage) => (
          <Board
            players={players}
            ownership={ownership}
            currentPlayer={current}
            lastRoll={lastRoll}
            currentRound={currentRound}
            turnLimit={turnLimit}
            isLandscape={isLandscape}
            centerStage={centerStage}
            onTokenLanded={handleTokenLanded}
            moveDelay={phase === 'tile' && lastRoll ? DICE_LAND_MS / 1000 : 0}
            roundEvent={roundEvent}
          />
        )

        if (isLandscape) {
          // 가로: 보드(좌) | 액션+사이드(우) — 액션 패널이 위에 고정, 나머지는 스크롤
          return (
            <div className="flex flex-row gap-3 sm:gap-4 mx-auto p-2 sm:p-3 max-w-[120rem] items-start">
              <div className="flex-1 min-w-0 flex flex-col items-center">
                {makeBoard(actionContent)}
              </div>
              <aside
                className="w-72 lg:w-80 xl:w-96 flex-shrink-0 flex flex-col gap-2 sm:gap-3"
                style={{ maxHeight: 'calc(100vh - 1rem)' }}
              >
                <div className="flex-1 overflow-y-auto pr-1 space-y-2 sm:space-y-3 min-h-0">
                  {sidebarInfo}
                </div>
              </aside>
            </div>
          )
        }

        // 세로: 주사위·액션이 보드 중앙 무대 안으로 들어간다.
        // 별도 액션 패널이 사라져 보드가 커지고, 굴리기→말 이동을 한자리에서 본다.
        return (
          <div className="flex flex-col gap-3 sm:gap-4 mx-auto p-2 sm:p-4 pb-32 max-w-3xl items-center">
            {makeBoard(actionContent)}
            <aside className="w-full max-w-2xl space-y-2 sm:space-y-3">
              {sidebarInfo}
            </aside>
          </div>
        )
      })()}
    </div>
  )
}
