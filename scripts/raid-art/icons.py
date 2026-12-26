"""보스전 무기·날아가는 공격·화면 아이콘 그림 만들기.
python3 -I scripts/raid-art/icons.py <Quaternius 'Ultimate RPG Items' 아이콘 폴더> <3D로 찍은 무기 폴더> <src/assets/raid/art>
아이콘(CC0)을 색만 바꿔 무기 30개를 만들고, 빛덩이·별·할퀸 자국은 직접 그린다."""
import sys, math, colorsys
import numpy as np
from PIL import Image, ImageDraw, ImageFilter

ICONS, MADE, OUT = [a.rstrip('/') + '/' for a in sys.argv[1:4]]

def load(name):
    return Image.open((MADE if name.startswith('@') else ICONS + 'Icons_') + name.lstrip('@') + '.png').convert('RGBA')

def hsv(a):
    r, g, b = [a[..., i] / 255.0 for i in range(3)]
    mx = np.max(a[..., :3], axis=-1) / 255.0
    mn = np.min(a[..., :3], axis=-1) / 255.0
    d = mx - mn
    h = np.zeros_like(mx)
    m = d > 0
    rm = m & (mx == r); gm = m & (mx == g) & ~rm; bm = m & ~rm & ~gm
    h[rm] = ((g - b)[rm] / d[rm]) % 6
    h[gm] = (b - r)[gm] / d[gm] + 2
    h[bm] = (r - g)[bm] / d[bm] + 4
    return h * 60, np.where(mx > 0, d / np.maximum(mx, 1e-6), 0), mx

def rgb(h, s, v):
    c = v * s
    x = c * (1 - np.abs((h / 60) % 2 - 1))
    m = v - c
    z = np.zeros_like(h)
    k = (h // 60).astype(int) % 6
    r = np.choose(k, [c, x, z, z, x, c]); g = np.choose(k, [x, c, c, x, z, z]); b = np.choose(k, [z, z, x, c, c, x])
    return np.stack([(r + m) * 255, (g + m) * 255, (b + m) * 255], -1)

def within(v, r):
    if r is None: return np.ones_like(v, bool)
    return (v >= r[0]) & (v <= r[1]) if r[0] <= r[1] else (v >= r[0]) | (v <= r[1])

def recolor(im, rules):
    """rules: [{h,s,v 범위 → to(색상)·turn·sat·val}] — 위에서부터 처음 맞는 규칙 하나"""
    if not rules: return im
    a = np.array(im).astype(float)
    h, s, v = hsv(a)
    done = np.zeros(h.shape, bool)
    for r in rules:
        m = within(h, r.get('h')) & within(s, r.get('s')) & within(v, r.get('v')) & ~done
        hh = np.where(m, (r['to'] if 'to' in r else h + r.get('turn', 0)) % 360, h)
        ss = np.where(m, np.clip(s * r.get('sat', 1) + r.get('add', 0), 0, 1), s)
        vv = np.where(m, np.clip(v * r.get('val', 1), 0, 1), v)
        h, s, v = hh, ss, vv
        done |= m
    a[..., :3] = rgb(h, s, v)
    return Image.fromarray(a.clip(0, 255).astype('uint8'), 'RGBA')

def fit(im, size, pad=0.06):
    im = im.crop(im.getbbox())
    inner = int(size * (1 - pad * 2))
    k = inner / max(im.size)
    im = im.resize((max(1, round(im.width * k)), max(1, round(im.height * k))), Image.LANCZOS)
    out = Image.new('RGBA', (size, size), (0, 0, 0, 0))
    out.paste(im, ((size - im.width) // 2, (size - im.height) // 2), im)
    return out

def save(im, name, size):
    fit(im, size).quantize(255, method=Image.Quantize.FASTOCTREE, dither=Image.Dither.NONE).save(OUT + name + '.png', optimize=True)

BLADE = dict(h=(195, 255), s=(0.04, 0.5))      # 쇠 날(푸르스름한 회색)
GOLD = dict(h=(38, 62), s=(0.35, 1))           # 금빛
WOOD = dict(h=(300, 359.9), s=(0.08, 0.4), v=(0, 0.65))  # 활의 나무(어두운 자줏빛 갈색)
CORD = dict(h=(5, 28), s=(0.2, 0.45), v=(0.15, 0.72))  # 목걸이 줄
GEM_RED = dict(h=(340, 20), s=(0.5, 1)); GEM_CYAN = dict(h=(150, 200), s=(0.4, 1)); GEM_PURPLE = dict(h=(240, 290), s=(0.4, 1))

def crossed(im):
    """같은 무기 두 자루를 엇갈려 놓는다"""
    w = im.width
    out = Image.new('RGBA', (w, w), (0, 0, 0, 0))
    out.alpha_composite(im.transpose(Image.FLIP_LEFT_RIGHT))
    out.alpha_composite(im)
    return out

def thick(im, r=5):
    """가는 그림(활·목걸이 줄)을 두껍게 — 둘레로 조금씩 밀어 겹친다"""
    out = Image.new('RGBA', im.size, (0, 0, 0, 0))
    for i in range(12):
        a = i * math.pi / 6
        out.alpha_composite(im.transform(im.size, Image.AFFINE, (1, 0, math.cos(a) * r, 0, 1, math.sin(a) * r)))
    out.alpha_composite(im)
    return out

def pendant(im):
    """목걸이는 줄이 길어 보석이 작다 — 보석 쪽을 크게, 줄은 금빛으로"""
    w, h = im.size
    im = recolor(thick(im, 6), [dict(CORD, to=44, add=0.4, val=2.1)])
    return im.crop((int(w * 0.02), int(h * 0.36), int(w * 0.6), int(h * 0.94)))

ARMS = {
    'knight1': ('Sword', []), 'knight2': ('Sword', [dict(BLADE, to=14, sat=1, add=0.72, val=1.25)]), 'knight3': ('Sword_Big_Golden', []),
    'paladin1': ('Sword_Big', []), 'paladin2': ('Sword_Golden', []), 'paladin3': ('Hammer_Double_Golden', []),
    'dwarf1': ('Axe_Small', []), 'dwarf2': ('Axe_Double', []), 'dwarf3': ('Axe_Double_Golden', [dict(GOLD, to=12, sat=1.5, val=1.05)]),
    'rogue1': ('Dagger', []), 'rogue2': ('Dagger', [dict(BLADE, to=112, sat=1, add=0.6, val=1.15)]), 'rogue3': ('Dagger_Golden', [dict(GOLD, to=268, sat=1.1, val=0.95)], crossed),
    'archer1': ('Bow_Wooden', [dict(WOOD, to=212, sat=0.9, val=2.7)], thick), 'archer2': ('Bow_Wooden', [dict(WOOD, to=122, add=0.5, val=2.3)], thick), 'archer3': ('Bow_Golden', [dict(GOLD, to=198, sat=1.15, val=1.05)], thick),
    'cat1': ('Necklace1', [], pendant), 'cat2': ('Necklace2', [dict(GEM_RED, to=72, sat=1.1, val=1.1)], pendant), 'cat3': ('Necklace3', [dict(GEM_CYAN, to=242, sat=1.2, val=1.05)], pendant),
    'mage1': ('@staff_star', []), 'mage2': ('@staff_swirl', []), 'mage3': ('@staff_arch', []),
    'frost1': ('@staff_frost', []), 'frost2': ('@spear', []), 'frost3': ('Sword_Big', [dict(BLADE, to=196, sat=1, add=0.45, val=1.3)]),
    'flame1': ('@staff_torch', []), 'flame2': ('@staff_lava', []), 'flame3': ('@staff_phoenix', []),
    'water1': ('@trident1', []), 'water2': ('@staff_sea', []), 'water3': ('@trident3', []),
}
for wid, spec in ARMS.items():
    im = recolor(load(spec[0]), spec[1])
    if len(spec) > 2: im = spec[2](im)
    save(im, f'arm-{wid}', 256)

# ─── 날아가는 공격 ───
S = 256  # 크게 그려서 줄인다
def canvas(): return Image.new('RGBA', (S, S), (0, 0, 0, 0))
def col(hexs): return tuple(int(hexs[i:i + 2], 16) for i in (1, 3, 5))

def orb(inner, outer, ring=None, spark=True, r=0.33):
    """빛덩이 — 하얀 심, 색 구슬, 바깥으로 번지는 빛"""
    y, x = np.mgrid[0:S, 0:S]
    d = np.hypot(x - S / 2, y - S / 2) / (S * r)
    ci, co = np.array(col(inner), float), np.array(col(outer), float)
    t = np.clip((d - 0.35) / 0.65, 0, 1)[..., None]
    c = (1 - t) * ci + t * co
    w = np.clip(1 - d / 0.5, 0, 1)[..., None] ** 0.8
    c = c * (1 - w) + 255 * w
    ball = np.clip((1.0 - d) / 0.08, 0, 1)                       # 또렷한 구슬
    halo = np.clip(1 - (d - 1) / 0.45, 0, 1) ** 2 * 0.6 * (d >= 1)  # 번지는 빛
    a = np.maximum(ball, halo)
    c = np.where((d >= 1)[..., None], co, c)
    im = Image.fromarray(np.dstack([c, a * 255]).clip(0, 255).astype('uint8'), 'RGBA')
    dr = ImageDraw.Draw(im)
    dr.ellipse([S * 0.35, S * 0.31, S * 0.44, S * 0.38], fill=(255, 255, 255, 255))  # 반짝이는 점
    if ring:
        dr.arc([S * 0.04, S * 0.33, S * 0.96, S * 0.67], 0, 180, fill=col(ring) + (255,), width=9)
    if spark:
        for px, py, k in [(0.82, 0.2, 1), (0.16, 0.78, 0.8)]:
            for dx, dy in [(1, 0), (0, 1)]:
                ln = S * 0.07 * k
                dr.polygon([(S * px - dx * ln, S * py - dy * ln), (S * px + dy * 4, S * py + dx * 4), (S * px + dx * ln, S * py + dy * ln), (S * px - dy * 4, S * py - dx * 4)], fill=(255, 255, 255, 235))
    return im

def glow(shape, color, blur=14):
    """도형에 같은 색 빛을 두른다"""
    halo = Image.new('RGBA', (S, S), (0, 0, 0, 0))
    solid = Image.new('RGBA', (S, S), col(color) + (255,))
    halo.paste(solid, (0, 0), shape.split()[3])
    halo = halo.filter(ImageFilter.GaussianBlur(blur))
    out = canvas()
    out.alpha_composite(halo); out.alpha_composite(halo); out.alpha_composite(shape)
    return out

def star(color, light, points=4, rin=0.13, rout=0.42, turn=0.0):
    sh = canvas()
    dr = ImageDraw.Draw(sh)
    pts = []
    for i in range(points * 2):
        r = S * (rout if i % 2 == 0 else rin)
        a = turn + i * math.pi / points - math.pi / 2
        pts.append((S / 2 + math.cos(a) * r, S / 2 + math.sin(a) * r))
    dr.polygon(pts, fill=col(light) + (255,))
    dr.polygon([(S / 2 + (x - S / 2) * 0.55, S / 2 + (y - S / 2) * 0.55) for x, y in pts], fill=(255, 255, 255, 255))
    return glow(sh, color)

def comet(color, light):
    """오른쪽으로 날아가는 조각 — 머리가 오른쪽"""
    sh = canvas()
    dr = ImageDraw.Draw(sh)
    for i in range(18):
        t = i / 17
        x = S * (0.1 + 0.62 * t)
        hgt = S * 0.02 + S * 0.11 * t
        dr.ellipse([x - S * 0.07, S / 2 - hgt, x + S * 0.07, S / 2 + hgt], fill=col(color) + (int(40 + 200 * t),))
    dr.polygon([(S * 0.58, S * 0.34), (S * 0.95, S / 2), (S * 0.58, S * 0.66), (S * 0.5, S / 2)], fill=col(light) + (255,))
    dr.polygon([(S * 0.62, S * 0.42), (S * 0.88, S / 2), (S * 0.62, S * 0.58)], fill=(255, 255, 255, 255))
    return glow(sh, color, 10)

def claw(color, light):
    sh = canvas()
    dr = ImageDraw.Draw(sh)
    for k, off in enumerate([-0.2, 0, 0.2]):
        pts_top, pts_bot = [], []
        for i in range(21):
            t = i / 20
            x = S * (0.14 + 0.74 * t)
            y = S * (0.5 + off) + math.sin(t * math.pi) * -S * 0.1 + (t - 0.5) * S * 0.16
            wd = S * 0.045 * math.sin(t * math.pi) ** 0.7 + 1
            pts_top.append((x, y - wd)); pts_bot.append((x, y + wd))
        dr.polygon(pts_top + pts_bot[::-1], fill=col(light) + (255,))
    return glow(sh, color, 9)

def crescent(color, light):
    sh = canvas()
    dr = ImageDraw.Draw(sh)
    dr.ellipse([S * 0.14, S * 0.14, S * 0.86, S * 0.86], fill=col(light) + (255,))
    cut = Image.new('L', (S, S), 255)
    ImageDraw.Draw(cut).ellipse([S * 0.34, S * 0.08, S * 1.0, S * 0.74], fill=0)
    sh.putalpha(Image.composite(sh.split()[3], Image.new('L', (S, S), 0), cut))
    return glow(sh, color)

def eye_orb():
    im = orb('#f4ff7a', '#6fd62a', spark=False)
    ImageDraw.Draw(im).ellipse([S * 0.45, S * 0.22, S * 0.55, S * 0.78], fill=(20, 30, 10, 255))
    return im

def arrow(shaft, head, color):
    """오른쪽으로 날아가는 화살 — 작게 보여도 또렷하게"""
    sh = canvas()
    dr = ImageDraw.Draw(sh)
    m = S / 2
    dr.rectangle([S * 0.14, m - 7, S * 0.74, m + 7], fill=col(shaft) + (255,))
    dr.polygon([(S * 0.68, m - 34), (S * 0.97, m), (S * 0.68, m + 34), (S * 0.76, m)], fill=col(head) + (255,))
    for x in (0.08, 0.17):
        dr.polygon([(S * x, m - 30), (S * (x + 0.13), m - 6), (S * (x + 0.13), m + 6), (S * x, m + 30), (S * (x + 0.05), m)], fill=col(head) + (255,))
    return glow(sh, color, 10)

def aim(im):
    """오른쪽 위를 보는 그림을 오른쪽을 보게 돌린다"""
    return im.rotate(-45, resample=Image.BICUBIC, expand=True)

SHOTS = {
    'shot-sword': load('Sword'), 'shot-dagger': load('Dagger'), 'shot-axe': load('Axe_Small'), 'shot-arrow': arrow('#b98a5a', '#e9eef8', '#ffffff'),
    'shot-holy': star('#ffcf3a', '#ffe98a'), 'shot-magic': orb('#e9b8ff', '#9b4dff'), 'shot-frost': orb('#e4fbff', '#3fc8ff'),
    'shot-flame': orb('#ffe27a', '#ff5a1f'), 'shot-water': orb('#bfe8ff', '#2f7dff'), 'shot-claw': claw('#b36bff', '#f0d9ff'),
    'bolt-mage1': star('#ffd23a', '#fff1a8'), 'bolt-mage2': star('#b05cff', '#e6c4ff', points=6, rin=0.2, turn=0.3), 'bolt-mage3': orb('#ffc4f4', '#e23dff', ring='#ffe9a8', r=0.4),
    'bolt-archer1': arrow('#c9d4e8', '#f4f8ff', '#8fc8ff'), 'bolt-archer2': arrow('#5a9a3a', '#b6ff6a', '#5cff4a'), 'bolt-archer3': arrow('#ffd24a', '#fff3b0', '#ffb01f'),
    'bolt-cat1': crescent('#8fc8ff', '#eaf6ff'), 'bolt-cat2': eye_orb(), 'bolt-cat3': orb('#d9c4ff', '#3b2fb8', ring='#b9a8ff'),
    'bolt-frost1': comet('#5cc8ff', '#c9f1ff'), 'bolt-frost2': comet('#2f9dff', '#e4fbff'), 'bolt-frost3': orb('#ffffff', '#49b8ff', ring='#d9f6ff', r=0.4),
    'bolt-flame1': orb('#ffe27a', '#ff6a1f'), 'bolt-flame2': star('#ff4a1f', '#ffc04a', points=5, rin=0.19), 'bolt-flame3': orb('#fff3b0', '#ff2d1f', ring='#ffd24a', r=0.4),
    'bolt-water1': orb('#c9efff', '#2f8fff'), 'bolt-water2': orb('#a8d8ff', '#1f3fd6', ring='#7fd6ff'), 'bolt-water3': star('#2fd6ff', '#c9fbff', points=3, rin=0.16),
}
for name, im in SHOTS.items(): save(im, name, 128)

# ─── 화면 아이콘 ───
UI = {
    'coin': 'Coin_Star', 'star': 'Star', 'heart': 'Heart', 'skull': 'Skull2', 'crown': 'Crown2', 'chest': 'Chest_Closed', 'chest-open': 'Chest_Ingots',
    'scroll': 'Parchment', 'lock': 'Padlock', 'key': 'Key1', 'gem': 'Crystal5', 'potion': 'Potion1_Filled_Red', 'book': 'Book1_Open', 'gold': 'Gold_Ingots',
    'sword': 'Sword_Golden', 'bow': 'Bow_Golden', 'shield': '@shield', 'staff': '@staff',
}
for name, src in UI.items(): save(load(src), f'ico-{name}', 128)
print('arms', len(ARMS), 'shots', len(SHOTS), 'ui', len(UI))
