# 보스전 그림·소리·글꼴 출처

그림과 소리는 모두 CC0(퍼블릭 도메인 기증) 자료예요. 출처 표시 의무는 없지만 만든 분들께 감사하는 뜻으로 적어 둬요.

- 캐릭터·몬스터·던전 3D 모델(`models/`)과 그 모델을 찍은 그림(`art/hero-*`, `art/face-*`, `art/boss-*`):
  Kay Lousberg, "KayKit" — Adventurers, Skeletons, Dungeon Remastered 묶음 — https://kaylousberg.com/game-assets (CC0)
- 용·박쥐·슬라임 보스(`models/mon-dragon`, `mon-bat`, `mon-slime`과 그 그림): Quaternius, "LowPoly Animated Monsters" —
  https://opengameart.org/content/lowpoly-animated-monsters (CC0). 색을 바꾸고 뿔·왕관을 덧붙였어요.
- 고대 기계 보스(`models/mon-mech_*`와 그 그림): Quaternius, "Animated Mech Pack" — https://quaternius.com (CC0). 한 마리는 색을 바꿨어요.
- 무기·화면 아이콘(`art/arm-*`, `art/ico-*`, 일부 `art/shot-*`): Quaternius, "Ultimate RPG Items Pack" — https://quaternius.com (CC0).
  색을 바꾸거나 두 개를 겹쳐서 썼어요. 지팡이·방패는 KayKit 모델을 찍었고, 삼지창·창과 빛덩이·별·화살(`art/bolt-*`)은 직접 그렸어요.
- 효과음(`sfx/`): Juhani Junkala, "The Essential Retro Video Game Sound Effects Collection [512 sounds]" — https://opengameart.org/content/512-sound-effects-8-bit-style (CC0)
- 음악(`music/`): Juhani Junkala, "4 Chiptunes (Adventure)" — https://opengameart.org/content/4-chiptunes-adventure,
  "5 Chiptunes (Action)" — https://opengameart.org/content/5-chiptunes-action (CC0)
- 제목 글꼴: Black Han Sans(검은고딕) — SIL Open Font License 1.1. `@fontsource/black-han-sans`로 함께 싣는다.

파일 이름은 쓰임새에 맞게 바꿨어요. 모델은 필요한 것만 골라 용량을 줄였고(캐릭터와 해골의 뼈대·움직임은 `rig.glb` 하나를 함께 쓰고,
용·박쥐·슬라임·기계는 몸과 움직임이 `mon-*.glb` 한 파일에 들어 있다),
소리는 mp3(모노)로 바꿨어요. 그림을 다시 만드는 방법은 `scripts/raid-art/README.md`에 있어요.
