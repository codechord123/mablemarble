# 보스전 그림 만들기

게임에는 들어가지 않는, 그림을 다시 뽑을 때만 쓰는 도구예요. 결과물은 `src/assets/raid/art/`에 들어가요.

| 파일 | 하는 일 |
| --- | --- |
| `studio.html` · `studio.js` | 3D 캐릭터·보스·무기를 한 장씩 찍는 화면(`window.shoot`, `shootHero`, `shootBoss`, `shootPart`, `shootTrident`, `shootSpear`) |
| `stage.html` | 전투 장면(던전·보스)을 따로 띄워 보는 화면 — `?art=lich_king&tier=3&enter=rise` |
| `render.cjs` | 개발 서버를 띄운 채로 캐릭터(`hero-*`, `face-*`)와 보스(`boss-*`) 그림을 모두 찍는다 |
| `icons.py` | 무기(`arm-*`)·날아가는 공격(`shot-*`, `bolt-*`)·화면 아이콘(`ico-*`)을 만든다 |

```bash
npx vite --port 5185                      # 개발 서버
node scripts/raid-art/render.cjs all      # playwright, sharp가 있어야 한다 (heroes | bosses | all)
python3 scripts/raid-art/icons.py <Quaternius 아이콘 폴더> <3D로 찍은 무기 폴더> src/assets/raid/art   # Pillow, numpy
```

캐릭터·보스의 생김새(몸, 든 것, 색 바꾸기)는 `src/raid/looks.js` 한 곳에서 정해요. 거기를 고친 뒤 `render.cjs`를 다시 돌리면
2D 그림과 3D 장면이 같은 모습이 돼요. 모델(`src/assets/raid/models/*.glb`)은 KayKit 원본에서 필요한 것만 골라 줄인 것이에요.
