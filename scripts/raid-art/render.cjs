// 보스전 2D 그림 뽑기 — 게임과 같은 3D 캐릭터를 찍어 src/assets/raid/art/에 PNG로 저장한다.
// 먼저 개발 서버를 켠다(npx vite --port 5185). 그다음: node scripts/raid-art/render.cjs [heroes|bosses|all|room]
// room: 던전 배경 한 장(room.webp) — 3D를 못 쓰는 기기와, 3D 던전이 서기 전에 보스 뒤에 깐다. all에는 들어 있지 않다.
// playwright와 sharp가 있어야 한다(없으면 NODE_PATH로 알려 준다). 생김새를 바꾸면(raid/looks.js) 다시 돌린다.
const { chromium } = require('playwright')
const sharp = require('sharp')
const path = require('path')
const OUT = path.join(__dirname, '../../src/assets/raid/art')
const BASE = process.env.BASE || 'http://127.0.0.1:5185'
const GL = ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist']

// 둘레의 빈 곳을 잘라 내고 정사각형에 맞춘다. foot: 발이 아래쪽 같은 높이에 오게
async function save(dataUrl, name, size, { foot = true, pad = 0.04 } = {}) {
  const raw = Buffer.from(dataUrl.split(',')[1], 'base64')
  const cut = await sharp(raw).trim({ threshold: 2 }).toBuffer({ resolveWithObject: true })
  const inner = Math.round(size * (1 - pad * 2))
  const fit = await sharp(cut.data).resize(inner, inner, { fit: 'inside' }).toBuffer({ resolveWithObject: true })
  const left = Math.round((size - fit.info.width) / 2)
  const top = foot ? size - Math.round(size * pad) - fit.info.height : Math.round((size - fit.info.height) / 2)
  await sharp({ create: { width: size, height: size, channels: 4, background: { r: 0, g: 0, b: 0, alpha: 0 } } })
    .composite([{ input: fit.data, left, top }])
    .png({ palette: true, quality: 92, effort: 9 })
    .toFile(path.join(OUT, `${name}.png`))
}

;(async () => {
  const what = process.argv[2] || 'all'
  const b = await chromium.launch({ args: GL })
  if (what === 'room') {
    // 전투 장면(stage.html)에서 보스 없이 던전만 찍는다 — 화면 칸이 세로로 길어도 가로로 길어도 가운데가 남게 정사각형으로
    const r = await b.newPage({ viewport: { width: 960, height: 960 } })
    r.on('pageerror', (e) => console.log('PAGEERR', String(e).slice(0, 400)))
    await r.goto(`${BASE}/scripts/raid-art/stage.html?empty=1&wide=1.5`)
    await r.waitForFunction('window.ready && window.three.hasRoom()', null, { timeout: 60000 })
    await r.waitForTimeout(1500)
    await sharp(await r.screenshot({ type: 'png' })).resize(800, 800).webp({ quality: 72, effort: 6 }).toFile(path.join(OUT, 'room.webp'))
    console.log('room')
    await b.close()
    return
  }
  const p = await b.newPage({ viewport: { width: 900, height: 900 } })
  p.on('pageerror', (e) => console.log('PAGEERR', String(e).slice(0, 400)))
  await p.goto(`${BASE}/scripts/raid-art/studio.html`)
  await p.waitForFunction('window.ready', null, { timeout: 60000 })
  const names = await p.evaluate(() => ({ heroes: Object.keys(window.LOOKS.HERO_LOOKS), bosses: Object.keys(window.LOOKS.BOSS_LOOKS) }))
  if (what !== 'bosses') {
    for (const id of names.heroes) {
      await save(await p.evaluate((id) => window.shootHero(id, { size: 640, yaw: -0.42 }), id), `hero-${id}`, 384)
      await save(await p.evaluate((id) => window.shootHero(id, { size: 384, yaw: -0.3, crop: 'face', shadow: false }), id), `face-${id}`, 192, { foot: false, pad: 0 })
    }
    console.log('heroes', names.heroes.length)
  }
  if (what !== 'heroes') {
    for (const art of names.bosses) await save(await p.evaluate((art) => window.shootBoss(art, { size: 900, yaw: -0.3, t: 0.6 }), art), `boss-${art}`, 512)
    console.log('bosses', names.bosses.length)
  }
  await b.close()
})()
