// TV 진행 화면(RaidHostRush)이 쓰는 소리와 화면 효과 한 벌.
// 혼자 연습에서는 그 화면이 보이지 않고 진행 규칙만 돈다 — 소리와 효과는 학생 화면이 스스로 내므로, 그때는 모두 빈 것을 준다
// (같은 소리가 두 번 나거나, 보이지 않는 화면의 번쩍임이 학생 화면에 겹치지 않게). 음악은 여기에 넣지 않는다 — 혼자 할 때도 튼다.
import { cheer, burstAt, shake } from '../utils/fx.js'
import { flyEmoji, popText, spark, flashScreen } from './raidFx.js'
import { raidSfx } from './raidAudio.js'
import { hitBoss3d, strikeBoss3d } from '../components/raid/Boss3D.jsx'

const nothing = () => {}
const LOUD = { raidSfx, flyEmoji, popText, spark, flashScreen, shake, cheer, burstAt, hitBoss3d, strikeBoss3d }
const QUIET = {
  raidSfx: new Proxy({}, { get: () => nothing }),
  // 날아가는 그림은 없어도, 닿았을 때 하는 일(체력 반영)은 바로 한다
  flyEmoji: (from, to, emoji, opts) => void opts?.onHit?.(null),
  popText: nothing, spark: nothing, flashScreen: nothing, shake: nothing, cheer: nothing, burstAt: nothing, hitBoss3d: nothing, strikeBoss3d: nothing,
}
export const stageFx = (quiet) => (quiet ? QUIET : LOUD)
