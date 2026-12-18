// ガチャと武器の生成・所持品の保存
export const RARITIES = [
  { id: 'common',    name: 'Common',      chance: 2,       mult: 1.00, color: '#a7b0b8' },
  { id: 'uncommon',  name: 'Uncommon',    chance: 5,       mult: 1.15, color: '#5fd16b' },
  { id: 'rare',      name: 'Rare',        chance: 20,      mult: 1.30, color: '#4aa3ff' },
  { id: 'epic',      name: 'Epic',        chance: 100,     mult: 1.50, color: '#b46cff' },
  { id: 'legendary', name: 'Legendary',   chance: 500,     mult: 1.80, color: '#ffb52e' },
  { id: 'mythic',    name: 'Mythic',      chance: 2500,    mult: 2.20, color: '#ff4d6d' },
  { id: 'exotic',    name: 'Exotic',      chance: 15000,   mult: 2.70, color: '#2ef2e0' },
  { id: 'divine',    name: 'Divine',      chance: 100000,  mult: 3.30, color: '#fff27a' },
  { id: 'singular',  name: 'Singularity', chance: 1000000, mult: 4.00, color: '#ffffff' },
];

// 武器の種類（基本性能）
export const TYPES = {
  // ハンドガン
  pistol:     { name: 'Pistol',       cat: 'ハンドガン', dmg: 22, rate: 4,   mag: 12,  spread: 0.012, pellets: 1, reload: 1.1, range: 80 },
  revolver:   { name: 'Revolver',     cat: 'ハンドガン', dmg: 48, rate: 1.8, mag: 6,   spread: 0.008, pellets: 1, reload: 2.0, range: 90 },
  handcannon: { name: 'Hand Cannon',  cat: 'ハンドガン', dmg: 62, rate: 1.4, mag: 7,   spread: 0.015, pellets: 1, reload: 1.8, range: 90, minR: 2 },
  machpistol: { name: 'Machine Pistol', cat: 'ハンドガン', dmg: 11, rate: 14, mag: 20, spread: 0.04, pellets: 1, reload: 1.3, range: 50 },
  // サブマシンガン
  smg:        { name: 'SMG',          cat: 'SMG', dmg: 12, rate: 12,  mag: 32,  spread: 0.035, pellets: 1, reload: 1.6, range: 60 },
  mp5:        { name: 'MP5',          cat: 'SMG', dmg: 14, rate: 13,  mag: 30,  spread: 0.025, pellets: 1, reload: 1.7, range: 65 },
  uzi:        { name: 'UZI',          cat: 'SMG', dmg: 10, rate: 16,  mag: 32,  spread: 0.05,  pellets: 1, reload: 1.5, range: 45 },
  p90:        { name: 'P90',          cat: 'SMG', dmg: 12, rate: 15,  mag: 50,  spread: 0.03,  pellets: 1, reload: 2.1, range: 60, minR: 1 },
  // アサルトライフル
  m4:         { name: 'M4',           cat: 'ライフル', dmg: 19, rate: 10,  mag: 30,  spread: 0.014, pellets: 1, reload: 1.7, range: 110 },
  ak47:       { name: 'AK-47',        cat: 'ライフル', dmg: 26, rate: 9,   mag: 30,  spread: 0.025, pellets: 1, reload: 1.9, range: 100 },
  rifle:      { name: 'Rifle',        cat: 'ライフル', dmg: 20, rate: 8,   mag: 28,  spread: 0.018, pellets: 1, reload: 1.8, range: 100 },
  scar:       { name: 'SCAR',         cat: 'ライフル', dmg: 30, rate: 7,   mag: 20,  spread: 0.016, pellets: 1, reload: 2.0, range: 110, minR: 1 },
  famas:      { name: 'FAMAS',        cat: 'ライフル', dmg: 18, rate: 13,  mag: 25,  spread: 0.018, pellets: 1, reload: 1.8, range: 100, minR: 1 },
  // マシンガン
  lmg:        { name: 'LMG',          cat: 'マシンガン', dmg: 20, rate: 11, mag: 100, spread: 0.04,  pellets: 1, reload: 4.0, range: 100, minR: 1 },
  minigun:    { name: 'Minigun',      cat: 'マシンガン', dmg: 14, rate: 25, mag: 200, spread: 0.06,  pellets: 1, reload: 5.0, range: 80, minR: 3 },
  // ショットガン
  shotgun:    { name: 'Shotgun',      cat: 'ショットガン', dmg: 11, rate: 1.3, mag: 6,  spread: 0.09, pellets: 8,  reload: 2.2, range: 30 },
  doublebarrel: { name: 'Double Barrel', cat: 'ショットガン', dmg: 14, rate: 2.5, mag: 2, spread: 0.11, pellets: 10, reload: 1.8, range: 25 },
  autoshotgun:  { name: 'Auto Shotgun',  cat: 'ショットガン', dmg: 8,  rate: 4,   mag: 10, spread: 0.1,  pellets: 7,  reload: 2.6, range: 28, minR: 2 },
  // スナイパー
  sniper:     { name: 'Sniper',       cat: 'スナイパー', dmg: 85,  rate: 0.9, mag: 5,  spread: 0, pellets: 1, reload: 2.4, range: 200 },
  dmr:        { name: 'DMR',          cat: 'スナイパー', dmg: 45,  rate: 3,   mag: 10, spread: 0.004, pellets: 1, reload: 2.0, range: 160 },
  heavysniper:{ name: 'Heavy Sniper', cat: 'スナイパー', dmg: 140, rate: 0.6, mag: 4,  spread: 0, pellets: 1, reload: 3.0, range: 250, minR: 3 },
  // 特殊
  crossbow:   { name: 'Crossbow',     cat: '特殊', dmg: 70, rate: 1.0, mag: 1,  spread: 0, pellets: 1, reload: 1.2, range: 120, minR: 1 },
  laser:      { name: 'Laser Rifle',  cat: '特殊', dmg: 9,  rate: 20,  mag: 60, spread: 0.004, pellets: 1, reload: 2.0, range: 150, minR: 2 },
  railgun:    { name: 'Railgun',      cat: '特殊', dmg: 60, rate: 1.6, mag: 8,  spread: 0, pellets: 1, reload: 2.0, range: 200, minR: 4 },
  plasma:     { name: 'Plasma Cannon', cat: '特殊', dmg: 22, rate: 3, mag: 12, spread: 0.05, pellets: 5, reload: 2.4, range: 70, minR: 5 },
  // 近接
  dagger:     { name: 'Dagger',       cat: '近接', melee: true, dmg: 35,  rate: 3,   range: 2.3, speed: 1.2 },
  knife:      { name: 'Combat Knife', cat: '近接', melee: true, dmg: 30,  rate: 3.5, range: 2.2, speed: 1.2 },
  katana:     { name: 'Katana',       cat: '近接', melee: true, dmg: 55,  rate: 1.8, range: 2.9, speed: 1.15, minR: 1 },
  axe:        { name: 'Axe',          cat: '近接', melee: true, dmg: 75,  rate: 1.2, range: 2.5, speed: 1.05 },
  hammer:     { name: 'War Hammer',   cat: '近接', melee: true, dmg: 110, rate: 0.8, range: 2.6, speed: 0.95, minR: 2 },
  spear:      { name: 'Spear',        cat: '近接', melee: true, dmg: 50,  rate: 1.5, range: 3.8, speed: 1.1, minR: 1 },
  scythe:     { name: 'Scythe',       cat: '近接', melee: true, dmg: 80,  rate: 1.5, range: 3.5, speed: 1.15, minR: 5 },
};

const PREFIX = {
  common: ['Rusty', 'Plain', 'Old', 'Basic'],
  uncommon: ['Sturdy', 'Green', 'Tuned', 'Field'],
  rare: ['Azure', 'Swift', 'Frost', 'Keen'],
  epic: ['Violet', 'Phantom', 'Storm', 'Hex'],
  legendary: ['Golden', 'Sunfire', 'Royal', 'Blaze'],
  mythic: ['Crimson', 'Dragon', 'Bloodmoon', 'Inferno'],
  exotic: ['Aurora', 'Prism', 'Nebula', 'Tidal'],
  divine: ['Halo', 'Seraph', 'Radiant', 'Celestial'],
  singular: ['Void', 'Event Horizon', 'Zero', 'Infinity'],
};

const KEY = 'luckyshot.save.v1';

export function loadSave() {
  try {
    const s = JSON.parse(localStorage.getItem(KEY));
    if (s && Array.isArray(s.inv)) return s;
  } catch {}
  const starter = makeWeapon('pistol', 0);
  return { name: 'Player' + Math.floor(Math.random() * 9000 + 1000), inv: [starter], equip: starter.id, rolls: 0, boosts: 0, best: 0 };
}
export function save(s) { localStorage.setItem(KEY, JSON.stringify(s)); }

export function makeWeapon(type, rIdx) {
  const r = RARITIES[rIdx];
  const p = PREFIX[r.id];
  return {
    id: Math.random().toString(36).slice(2, 10),
    type, r: rIdx,
    name: p[Math.floor(Math.random() * p.length)] + ' ' + TYPES[type].name,
  };
}

// 武器の実際の性能（レア度で強くなる）
export function stats(w) {
  const t = TYPES[w.type], m = RARITIES[w.r].mult;
  if (t.melee) return { ...t, dmg: Math.round(t.dmg * m), mag: Infinity, reload: 0, spread: 0, pellets: 1, speed: t.speed || 1 };
  return { ...t, speed: 1, dmg: Math.round(t.dmg * m), mag: Math.round(t.mag * (1 + (m - 1) * 0.3)), reload: t.reload / (1 + (m - 1) * 0.25) };
}

// 1回引く。luck は倍率
export function roll(luck) {
  let rIdx = 0;
  for (let i = RARITIES.length - 1; i >= 1; i--) {
    if (Math.random() < luck / RARITIES[i].chance) { rIdx = i; break; }
  }
  // minR より下のレア度では出ない武器がある
  const pool = Object.keys(TYPES).filter(k => (TYPES[k].minR || 0) <= rIdx);
  const type = pool[Math.floor(Math.random() * pool.length)];
  return makeWeapon(type, rIdx);
}

export function oneIn(rIdx) { return '1/' + RARITIES[rIdx].chance.toLocaleString(); }
