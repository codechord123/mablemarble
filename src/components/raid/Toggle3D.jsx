import { boss3dBroken, setBoss3dOn, useBoss3d } from './Boss3D.jsx'

// 위 띠의 작은 단추 — 3D 보스를 켜고 끈다. 화면이 버벅이면 끄면 되고, 3D를 못 쓰는 기기에서는 보이지 않는다.
// lite: 학생 기기
export default function Toggle3D({ lite = false }) {
  const on = !!useBoss3d({ lite })
  if (boss3dBroken()) return null
  return (
    <button
      type="button"
      onClick={() => setBoss3dOn(!on)}
      aria-pressed={on}
      aria-label={on ? '3D 보스 끄기' : '3D 보스 켜기'}
      title={on ? '3D 켜짐 — 화면이 버벅이면 끄세요' : '3D 꺼짐'}
      className={`h-9 rounded-full px-3 text-sm font-black transition ${on ? 'bg-white/90 text-[#1b1440] shadow' : 'bg-black/10 text-white opacity-60'}`}
    >
      3D
    </button>
  )
}
