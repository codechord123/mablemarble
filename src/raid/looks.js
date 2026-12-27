// 보스전 3D 캐릭터의 생김새 — 어떤 몸에, 무엇을 들고, 어떤 색으로 칠할지. 조립은 raid/actors.js가 한다.
// 같은 표로 화면의 3D 보스도 만들고, 2D 그림(src/assets/raid/art/hero-*·boss-*.png)도 뽑는다(scripts/raid-art).
// 색 규칙(paint)은 actors.js에 설명이 있다. 원래 색: 망토 빨강 345~15 · 금 35~50 · 보라 240~250 · 자주 325~335 · 청록 180~195 · 초록 150~180 · 파랑 200~210 · 뼈 15~40(옅음)

// 자주 쓰는 색 규칙
const RED = { h: [335, 15], s: [0.5, 1] }
const PURPLE = { h: [215, 262], s: [0.25, 1] }
const PINK = { h: [318, 334], s: [0.4, 1] }
const TEAL = { h: [178, 196], s: [0.4, 1] }
const GREEN = { h: [72, 180], s: [0.55, 1] }
const BLUE = { h: [198, 212], s: [0.3, 1] }
const BONE = { h: [14, 42], s: [0, 0.48], v: [0.5, 1] }
const PALE = { h: [195, 215], s: [0, 0.4], v: [0.55, 1] } // 해골의 푸르스름한 뼈
const CRIMSON = { h: [318, 360], s: [0.45, 1] }
const STEEL = { s: [0, 0.15], v: [0.25, 1] }
const SCARF = { h: [12, 26.5], s: [0.28, 0.82], v: [0.8, 1] } // 해골 병사의 주황 목도리(뼈보다 붉다) — 뼈 규칙보다 먼저 적는다
const SKIN = { h: [16, 27], s: [0.28, 0.66], v: [0.8, 1] }
const skin = (tint, k = 0.75) => ({ ...SKIN, tint, k, keep: true })
const bone = (tint, k = 0.7) => [{ ...BONE, tint, k, keep: true }, { ...PALE, tint, k, keep: true }]

// ─── 학생 캐릭터 10명 — id는 data/raidHeroes.js와 같다 ───
export const HERO_LOOKS = {
  knight: { body: 'knight', parts: ['1H_Sword', 'Badge_Shield', 'Knight_Helmet', 'Knight_Cape'], paint: [{ ...RED, to: 208, sat: 0.95 }], attack: '1H_Melee_Attack_Slice_Horizontal' },
  paladin: { body: 'knight', parts: ['2H_Sword', 'Knight_Cape'], paint: [{ ...RED, to: 44, sat: 0.9, val: 1.1 }, { ...STEEL, tint: '#ffe9a8', k: 0.6, keep: true }], idle: '2H_Melee_Idle', attack: '2H_Melee_Attack_Chop' },
  mage: { body: 'mage', parts: ['2H_Staff', 'Mage_Hat', 'Mage_Cape'], paint: [{ ...PURPLE, to: 272, sat: 1.5, val: 1.35 }], attack: 'Spellcast_Shoot' },
  frost: { body: 'mage', parts: ['1H_Wand', 'Spellbook', 'Mage_Hat', 'Mage_Cape'], paint: [{ ...PURPLE, to: 192, sat: 1.3, val: 1.75 }, { ...PINK, to: 205, sat: 0.35, val: 1.3 }, { ...TEAL, to: 215 }], attack: 'Spellcast_Shoot' },
  flame: { body: 'mage', parts: ['2H_Staff', 'Mage_Cape'], paint: [{ ...PURPLE, to: 4, sat: 1.9, val: 1.5 }, { ...PINK, to: 32, val: 1.2 }, { ...TEAL, to: 48, val: 1.6 }], attack: 'Spellcast_Shoot' },
  water: { body: 'mage', parts: ['1H_Wand', 'Spellbook_open', 'Mage_Hat'], paint: [{ ...PURPLE, to: 218, sat: 1.9, val: 1.5 }, { ...PINK, to: 176, sat: 0.9, val: 1.2 }], attack: 'Spellcast_Shoot' },
  archer: { body: 'hood', parts: ['2H_Crossbow', 'Rogue_Cape'], attack: '2H_Ranged_Shoot' },
  rogue: { body: 'rogue', parts: ['Knife', 'Knife_Offhand', 'Rogue_Cape'], paint: [{ ...GREEN, to: 250, sat: 0.4, val: 0.85 }], attack: 'Dualwield_Melee_Attack_Slice' },
  dwarf: { body: 'barbarian', parts: ['2H_Axe', 'Barbarian_Hat', 'Barbarian_Cape'], paint: [{ ...BLUE, to: 20, sat: 2, val: 1.35 }], idle: '2H_Melee_Idle', attack: '2H_Melee_Attack_Chop' },
  cat: {
    body: 'hood', parts: ['Rogue_Cape'], paint: [{ ...GREEN, to: 268, sat: 0.3, val: 0.42 }], attack: 'Dualwield_Melee_Attack_Slice',
    extras: [
      { on: 'head', kind: 'cone', at: [0.33, 1.02, -0.02], turn: [0, 0, -0.32], size: [0.2, 0.42], color: '#2a2536' },
      { on: 'head', kind: 'cone', at: [-0.33, 1.02, -0.02], turn: [0, 0, 0.32], size: [0.2, 0.42], color: '#2a2536' },
      { on: 'head', kind: 'cone', at: [0.33, 1.0, 0.03], turn: [0, 0, -0.32], size: [0.11, 0.26], color: '#f0a3c0' },
      { on: 'head', kind: 'cone', at: [-0.33, 1.0, 0.03], turn: [0, 0, 0.32], size: [0.11, 0.26], color: '#f0a3c0' },
      { on: 'hips', kind: 'tail', at: [0, 0.1, -0.3], color: '#2a2536' },
    ],
  },
}

// ─── 보스 — art는 utils/bossRaid.js의 BOSS_ROSTER와 같다 ───
// aura: 무대의 빛과 불티 색
const sk = (body, more) => ({ body: `sk_${body}`, idle: 'Idle_Combat', hurt: 'Hit_A', die: 'Death_A', enter: 'Spawn_Ground_Skeletons', taunt: 'Taunt', ...more })
const man = (body, more) => ({ body, idle: 'Idle_Combat', hurt: 'Hit_B', die: 'Death_B', enter: 'Spawn_Air', taunt: 'Taunt', ...more })
const dark = (to, val = 0.5) => [{ s: [0.3, 1], h: [26, 14], to, sat: 0.9, val }, { ...STEEL, val: 0.55 }]

export const BOSS_LOOKS = {
  // 1단계 — 문지기
  bone_soldier: sk('minion', { right: 'Blade', left: 'Shield_Small_A', paint: [{ ...SCARF, to: 356, sat: 1.05 }], eye: '#5cf2ff', aura: '#5ad0ff', attack: '1H_Melee_Attack_Chop' }),
  bone_archer: sk('rogue', { parts: ['Skeleton_Rogue_Hood', 'Skeleton_Rogue_Cape'], right: 'Crossbow', paint: [{ ...PURPLE, to: 130, sat: 1.3 }, { ...CRIMSON, to: 100 }], eye: '#8dff5c', aura: '#7be05a', attack: '1H_Ranged_Shoot' }),
  moss_bones: sk('minion', { right: 'Axe', paint: [{ ...SCARF, to: 75, sat: 1.1, val: 0.7 }, ...bone('#9fc46a', 0.6), { ...PURPLE, to: 95, val: 0.8 }, { ...CRIMSON, to: 60 }], eye: '#e7ff5c', aura: '#b6e04a', attack: '1H_Melee_Attack_Chop' }),
  tomb_thief: sk('rogue', { parts: ['Skeleton_Rogue_Hood', 'Skeleton_Rogue_Cape'], right: 'Blade', left: 'Blade', eye: '#ff5ce1', aura: '#d86bff', attack: 'Dualwield_Melee_Attack_Slice' }),
  bone_adept: sk('mage', { parts: ['Skeleton_Mage_Hat'], right: 'Staff', eye: '#5cf2ff', aura: '#7aa2ff', attack: 'Spellcast_Shoot' }),
  rust_guard: sk('warrior', { parts: ['Skeleton_Warrior_Helmet'], right: 'Axe', left: 'Shield_Small_B', paint: [{ ...BONE, tint: '#d99a62', k: 0.55, keep: true }, { ...PALE, tint: '#d99a62', k: 0.55, keep: true }, { ...STEEL, tint: '#b5683a', k: 0.6, keep: true }, { ...PURPLE, to: 24, sat: 1.2 }], eye: '#ffb347', aura: '#ff9a3d', attack: '1H_Melee_Attack_Chop' }),
  frost_bones: sk('minion', { right: 'Blade', paint: [{ ...SCARF, to: 215, sat: 1.3, val: 0.95 }, ...bone('#8ccfff', 0.8), { ...PURPLE, to: 205, sat: 1.4, val: 1.3 }, { ...CRIMSON, to: 195 }], eye: '#e8fbff', aura: '#8fe3ff', attack: '1H_Melee_Attack_Slice_Horizontal' }),
  // 2단계 — 강적
  bone_knight: sk('warrior', { parts: ['Skeleton_Warrior_Helmet'], right: 'Blade', left: 'Shield_Large_A', paint: [{ ...PURPLE, to: 352, sat: 1.8, val: 1.2 }], eye: '#ff4d4d', aura: '#ff5a5a', attack: '1H_Melee_Attack_Chop' }),
  ice_lich: sk('mage', { parts: ['Skeleton_Mage_Hat'], right: 'Staff', paint: [{ ...BONE, tint: '#bfe6ff', k: 0.65, keep: true }, { ...PALE, tint: '#bfe6ff', k: 0.65, keep: true }, { ...PURPLE, to: 200, sat: 1.6, val: 1.45 }, { ...CRIMSON, to: 188, val: 1.3 }], eye: '#c9f6ff', aura: '#7fdcff', attack: 'Spellcast_Shoot' }),
  ember_wraith: sk('rogue', { parts: ['Skeleton_Rogue_Hood', 'Skeleton_Rogue_Cape'], right: 'Axe', paint: [{ ...BONE, tint: '#4a4046', k: 0.85, keep: true }, { ...PALE, tint: '#4a4046', k: 0.85, keep: true }, { ...PURPLE, to: 12, sat: 2, val: 1.3 }, { ...CRIMSON, to: 28, val: 1.4 }], eye: '#ff8a1f', aura: '#ff7a2a', attack: '2H_Melee_Attack_Chop' }),
  venom_shaman: sk('mage', { parts: ['Skeleton_Mage_Hat'], right: 'Staff', paint: [{ ...BONE, tint: '#c9d989', k: 0.5, keep: true }, { ...PURPLE, to: 140, sat: 1.5, val: 1.1 }, { ...CRIMSON, to: 82, val: 1.2 }], eye: '#b6ff3d', aura: '#8fe83c', attack: 'Spellcast_Raise' }),
  dark_knight: man('knight', { parts: ['2H_Sword', 'Knight_Helmet', 'Knight_Cape'], paint: [{ ...RED, to: 275, sat: 1, val: 0.75 }, { h: [16, 50], s: [0.3, 1], to: 280, sat: 0.5, val: 0.4 }, { ...STEEL, tint: '#3a3550', k: 0.75, keep: true }], aura: '#a46bff', idle: '2H_Melee_Idle', attack: '2H_Melee_Attack_Chop' }),
  berserker: man('barbarian', { parts: ['1H_Axe', '1H_Axe_Offhand', 'Barbarian_Hat', 'Barbarian_Cape'], paint: [{ ...BLUE, to: 356, sat: 2, val: 0.95 }, skin('#7fb069', 0.85)], aura: '#9be04a', attack: 'Dualwield_Melee_Attack_Slice' }),
  night_stalker: man('hood', { parts: ['Knife', 'Knife_Offhand', 'Rogue_Cape'], paint: [{ ...GREEN, to: 262, sat: 0.55, val: 0.5 }, skin('#b8a6e8')], aura: '#8f6bff', attack: 'Dualwield_Melee_Attack_Slice' }),
  warlock: man('mage', { parts: ['2H_Staff', 'Mage_Hat', 'Mage_Cape'], paint: [{ ...PURPLE, to: 350, sat: 1.4, val: 0.8 }, { ...PINK, to: 285 }, skin('#9fb7d6')], aura: '#ff4d7a', attack: 'Spellcast_Shoot' }),
  // 3단계 — 마지막 보스
  bone_king: sk('warrior', { parts: ['Skeleton_Warrior_Helmet'], right: 'Blade', left: 'Shield_Large_B', paint: [{ ...BONE, tint: '#ffd36b', k: 0.6, keep: true }, { ...PALE, tint: '#ffd36b', k: 0.6, keep: true }, { ...STEEL, tint: '#ffcf5a', k: 0.7, keep: true }, { ...PURPLE, to: 278, sat: 1.9, val: 1.5 }], eye: '#fff2a8', aura: '#ffd24a', attack: '1H_Melee_Attack_Chop', crown: '#ffd24a' }),
  lich_king: sk('mage', { parts: ['Skeleton_Mage_Hat'], right: 'Staff', paint: [{ ...BONE, tint: '#d8c8ff', k: 0.45, keep: true }, { ...PURPLE, to: 285, sat: 2, val: 1.2 }, { ...CRIMSON, to: 300, val: 1.2 }], eye: '#ff5cf0', aura: '#d24aff', attack: 'Spellcast_Raise' }),
  death_knight: sk('warrior', { parts: ['Skeleton_Warrior_Helmet'], right: 'Axe', paint: [{ ...BONE, tint: '#3c3a44', k: 0.9, keep: true }, { ...PALE, tint: '#3c3a44', k: 0.9, keep: true }, { ...STEEL, tint: '#2c2a36', k: 0.6, keep: true }, { ...PURPLE, to: 0, sat: 2, val: 1.1 }], eye: '#ff2d2d', aura: '#ff3030', idle: '2H_Melee_Idle', attack: '2H_Melee_Attack_Chop' }),
  frost_emperor: sk('warrior', { parts: ['Skeleton_Warrior_Helmet'], right: 'Blade', left: 'Shield_Large_A', paint: [...bone('#7cc4ff', 0.82), { ...STEEL, tint: '#d8f2ff', k: 0.6, keep: true }, { ...PURPLE, to: 210, sat: 1.8, val: 1.5 }, { ...CRIMSON, to: 190, val: 1.3 }], eye: '#ffffff', aura: '#6fd0ff', attack: '1H_Melee_Attack_Slice_Horizontal' }),
  inferno_lord: sk('mage', { parts: ['Skeleton_Mage_Hat'], right: 'Staff', paint: [{ ...BONE, tint: '#55393a', k: 0.85, keep: true }, { ...PALE, tint: '#55393a', k: 0.85, keep: true }, { ...PURPLE, to: 8, sat: 2.2, val: 1.5 }, { ...CRIMSON, to: 36, val: 1.5 }], eye: '#ffb01f', aura: '#ff6a1f', attack: 'Spellcast_Raise' }),
  abyss_lord: sk('rogue', { parts: ['Skeleton_Rogue_Hood', 'Skeleton_Rogue_Cape'], right: 'Blade', left: 'Blade', paint: [{ ...BONE, tint: '#2f4a52', k: 0.85, keep: true }, { ...PALE, tint: '#2f4a52', k: 0.85, keep: true }, { ...PURPLE, to: 178, sat: 1.6, val: 0.9 }, { ...CRIMSON, to: 165, val: 1.1 }], eye: '#3dffd0', aura: '#2fe0c0', attack: 'Dualwield_Melee_Attack_Slice' }),
}
// ─── 통짜 몬스터(용·박쥐·슬라임) ─── 해골·사람과 몸집부터 다르다. 색은 재질 이름으로 정한다(raid/actors.js의 makeMonster).
// h: 키(학생 캐릭터가 2.4쯤) · lift: 떠 있는 높이(키의 몇 배) · bob: 둥실거리는 폭 · glow: 은은하게 빛나는 재질
const mon = (model, more) => ({ model, idle: 'Flying', hurt: 'Hit', die: 'Death', enter: null, taunt: 'Attack2', attack: 'Attack', cast: 'Attack2', ...more })
// 덧붙이는 장식 — 자리와 크기의 단위는 몸의 키(raid/actors.js)
const crownOn = (on, y, r, color) => [
  { on, kind: 'ring', at: [0, y, 0], turn: [Math.PI / 2, 0, 0], size: [r, r * 0.16], color, glow: true },
  ...Array.from({ length: 6 }, (_, i) => ({ on, kind: 'cone', at: [Math.cos((i / 6) * Math.PI * 2) * r, y + r * 0.45, Math.sin((i / 6) * Math.PI * 2) * r], size: [r * 0.22, r * 0.8], color, glow: true })),
]
const horns = (color, { y = 0.15, x = 0.07, long = 0.22 } = {}) => [-1, 1].map((d) => ({ on: 'Head', kind: 'cone', at: [d * x, y, -0.04], turn: [-0.55, 0, -d * 0.4], size: [long * 0.16, long], sides: 5, color }))
const dragon = (colors, more) => mon('dragon', { h: 2.9, lift: 0.1, bob: 0.03, arrive: 'swoop', colors, ...more })
const bat = (colors, more) => mon('bat', { h: 2.5, lift: 0.22, bob: 0.05, arrive: 'swoop', colors, ...more })
const slime = (colors, more) => mon('slime', { h: 1.5, turn: -Math.PI / 2, arrive: 'grow', idle: 'Idle', hurt: 'Walk', taunt: 'Walk', cast: 'Walk', castSpeed: 1.6, colors, ...more })
Object.assign(BOSS_LOOKS, {
  // 1단계
  slime_venom: slime({ Body: '#5fd23a' }, { eye: '#eaff7a', aura: '#8ff04a', glow: { Body: '#0e2a05' } }),
  slime_magma: slime({ Body: '#e2521c' }, { eye: '#fff07a', aura: '#ff7a2e', glow: { Body: '#5a1400' } }),
  bat_cave: bat({ Main: '#4b3a8c', Black: '#1b1630', Belly: '#d9a441', Nose: '#e58aa6' }, { eye: '#ff5c7a', aura: '#9c7bff' }),
  // 2단계
  bat_blood: bat({ Main: '#7a1626', Black: '#16080c', Belly: '#2a2026', Nose: '#3a0a12' }, { eye: '#ffd24a', aura: '#ff3d5a', h: 2.6 }),
  drake_frost: dragon({ Main: '#3f8fd8', Wings: '#b8e6ff', Belly: '#e6f6ff', Claws: '#f2fbff' }, { eye: '#e8fbff', aura: '#8fe3ff' }),
  slime_king: slime({ Body: '#8d4be0' }, { eye: '#ffe14a', aura: '#c77bff', glow: { Body: '#22084a' }, h: 1.9, extras: crownOn('Head', 0.3, 0.2, '#ffd24a') }),
  // 3단계 — 마지막 보스
  dragon_red: dragon({ Main: '#a51d18', Wings: '#2a0a0c', Belly: '#e89a2c', Claws: '#1c1416' }, { eye: '#ffe14a', aura: '#ff5a2e', extras: horns('#2a1a1c') }),
  dragon_shadow: dragon({ Main: '#221d36', Wings: '#7a3bd6', Belly: '#4a3470', Claws: '#c9b8ff' }, { eye: '#d77bff', aura: '#a04aff', glow: { Wings: '#1c0a3a' }, extras: horns('#b79bff', { long: 0.28 }) }),
  dragon_storm: dragon({ Main: '#17666d', Wings: '#f2d24a', Belly: '#bfe9d6', Claws: '#fff4b0' }, { eye: '#fff36b', aura: '#4af0d8', extras: horns('#f2d24a') }),
})
// 고대 기계 병기 — 몸에 그림(texture)이 있어 색은 paint 규칙으로 바꾼다
const mech = (model, more) => ({ model: `mech_${model}`, h: 2.7, arrive: 'drop', idle: 'Idle', hurt: 'HitRecieve_1', die: 'Death', enter: null, taunt: 'Hello', attack: 'Punch', cast: 'Jump', castSpeed: 0.5, rough: 0.55, ...more })
Object.assign(BOSS_LOOKS, {
  mech_scout: mech('scout', { aura: '#7be05a' }),
  mech_walker: mech('walker', { aura: '#ffb347', attack: 'Kick' }),
  mech_guard: mech('guard', { aura: '#4af0d8' }),
  mech_titan: mech('heavy', { aura: '#ff5a5a', h: 2.9, paint: [{ h: [150, 260], s: [0.06, 1], to: 356, sat: 2.4, val: 0.62 }, { s: [0, 0.06], v: [0.55, 1], val: 0.5 }] }),
})
// 단계별 크기(학생 캐릭터의 몇 배인지)
export const TIER_SCALE = { 1: 1.45, 2: 1.75, 3: 2.1 }
// 모르는 보스(예전 방)는 단계에 맞는 보스로
const FALLBACK = { 1: 'bone_soldier', 2: 'bone_knight', 3: 'bone_king' }
export const bossLookKey = (boss) => (BOSS_LOOKS[boss?.art] ? boss.art : FALLBACK[boss?.tier] || FALLBACK[2])
export const bossLook = (boss) => ({ ...BOSS_LOOKS[bossLookKey(boss)], scale: TIER_SCALE[boss?.tier] || TIER_SCALE[2] })
