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
  pistol:  { name: 'Pistol',  dmg: 22, rate: 4,   mag: 12, spread: 0.012, pellets: 1, reload: 1.1, range: 80 },
  smg:     { name: 'SMG',     dmg: 12, rate: 12,  mag: 32, spread: 0.035, pellets: 1, reload: 1.6, range: 60 },
  m4:      { name: 'M4',      dmg: 19, rate: 10,  mag: 30, spread: 0.014, pellets: 1, reload: 1.7, range: 110 },
  rifle:   { name: 'Rifle',   dmg: 20, rate: 8,   mag: 28, spread: 0.018, pellets: 1, reload: 1.8, range: 100 },
  shotgun: { name: 'Shotgun', dmg: 11, rate: 1.3, mag: 6,  spread: 0.09,  pellets: 8, reload: 2.2, range: 30 },
  sniper:  { name: 'Sniper',  dmg: 85, rate: 0.9, mag: 5,  spread: 0.0,   pellets: 1, reload: 2.4, range: 200 },
  railgun: { name: 'Railgun', dmg: 60, rate: 1.6, mag: 8,  spread: 0.0,   pellets: 1, reload: 2.0, range: 200 },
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
  return { ...t, dmg: Math.round(t.dmg * m), mag: Math.round(t.mag * (1 + (m - 1) * 0.3)), reload: t.reload / (1 + (m - 1) * 0.25) };
}

// 1回引く。luck は倍率
export function roll(luck) {
  let rIdx = 0;
  for (let i = RARITIES.length - 1; i >= 1; i--) {
    if (Math.random() < luck / RARITIES[i].chance) { rIdx = i; break; }
  }
  // レールガンは Legendary 以上だけ
  const pool = Object.keys(TYPES).filter(k => k !== 'railgun' || rIdx >= 4);
  const type = pool[Math.floor(Math.random() * pool.length)];
  return makeWeapon(type, rIdx);
}

export function oneIn(rIdx) { return '1/' + RARITIES[rIdx].chance.toLocaleString(); }
