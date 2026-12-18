// FPS 本体（three.js）。PvP（FFA）と協力 PvE
import * as THREE from 'three';
import { RARITIES, stats, roll } from './gacha.js';

const PVP_TIME = 180;     // PvP の試合時間（秒）
const PVP_KILLS = 15;     // これだけキルしたら勝ち
const PVE_WAVES = 8;      // これだけ耐えたらクリア
const PVE_LIVES = 10;     // チーム共有の残機
const MAX_HP = 100;
export const EMOTES = ['GG', 'ナイス！', 'ありがとう', 'こっち！', 'ヘルプ！', 'ダンス♪'];

function rng(seed) {
  return () => { seed |= 0; seed = seed + 0x6D2B79F5 | 0; let t = Math.imul(seed ^ seed >>> 15, 1 | seed); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; };
}

export function startGame(opt) {
  const { net, mode, seed, weapon, name, onEnd } = opt;
  const ffa = mode !== 'pve'; // PvP と BOT戦は個人戦
  const W = stats(weapon);
  const wColor = new THREE.Color(RARITIES[weapon.r].color);
  const root = document.getElementById('game');
  const canvas = document.getElementById('view');
  const hud = id => document.getElementById(id);
  root.hidden = false;

  // ---- シーン ----
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: true });
  renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
  const scene = new THREE.Scene();
  scene.background = new THREE.Color('#0d1016');
  scene.fog = new THREE.Fog('#0d1016', 30, 90);
  const camera = new THREE.PerspectiveCamera(75, 1, 0.05, 300);
  scene.add(camera);
  scene.add(new THREE.HemisphereLight('#bcd', '#223', 1.1));
  const sun = new THREE.DirectionalLight('#fff', 1.2); sun.position.set(20, 40, 10); scene.add(sun);

  const solids = [];   // 当たり判定のある箱 { min, max, mesh }
  const hitMeshes = []; // レイの当たり先
  const R = rng(seed);
  const SIZE = 36;
  const floor = new THREE.Mesh(new THREE.PlaneGeometry(SIZE * 2, SIZE * 2), new THREE.MeshStandardMaterial({ color: '#1c222c' }));
  floor.rotation.x = -Math.PI / 2; scene.add(floor); hitMeshes.push(floor);
  const worldMeshes = [floor];
  const grid = new THREE.GridHelper(SIZE * 2, 36, '#2b3442', '#232a35'); grid.position.y = 0.01; scene.add(grid);
  function box(x, z, w, d, h, color) {
    const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), new THREE.MeshStandardMaterial({ color }));
    m.position.set(x, h / 2, z); scene.add(m); hitMeshes.push(m); worldMeshes.push(m);
    solids.push({ min: new THREE.Vector3(x - w / 2, 0, z - d / 2), max: new THREE.Vector3(x + w / 2, h, z + d / 2) });
  }
  box(0, -SIZE, SIZE * 2, 1, 6, '#2a3140'); box(0, SIZE, SIZE * 2, 1, 6, '#2a3140');
  box(-SIZE, 0, 1, SIZE * 2, 6, '#2a3140'); box(SIZE, 0, 1, SIZE * 2, 6, '#2a3140');
  for (let i = 0; i < 34; i++) {
    const x = (R() - 0.5) * SIZE * 1.7, z = (R() - 0.5) * SIZE * 1.7;
    if (Math.hypot(x, z) < 4) continue;
    const tall = R() < 0.4;
    box(x, z, 1.5 + R() * 3, 1.5 + R() * 3, tall ? 3 + R() * 3 : 1 + R() * 0.4, tall ? '#3a4458' : '#6b5638');
  }

  // ---- 手元の銃 ----
  const gun = new THREE.Group();
  const gb = new THREE.Mesh(new THREE.BoxGeometry(0.09, 0.11, 0.55), new THREE.MeshStandardMaterial({ color: '#222', metalness: 0.6, roughness: 0.4 }));
  const gl = new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.03, 0.4), new THREE.MeshStandardMaterial({ color: wColor, emissive: wColor, emissiveIntensity: 0.8 }));
  gl.position.set(0, 0.07, -0.02);
  if (W.melee) {
    // 近接武器は刃の形にする
    gb.geometry = new THREE.BoxGeometry(0.05, 0.05, 0.25); gb.position.z = 0.12;
    gl.geometry = new THREE.BoxGeometry(0.03, 0.1, W.range * 0.22); gl.position.set(0, 0, -W.range * 0.11);
  }
  gun.add(gb, gl); gun.scale.setScalar(0.6); gun.position.set(0.2, -0.17, -0.45); camera.add(gun);
  const flash = new THREE.PointLight(wColor, 0, 6); flash.position.set(0.22, -0.15, -0.8); camera.add(flash);

  // ---- 自分 ----
  const me = { pos: new THREE.Vector3(), vy: 0, yaw: 0, pitch: 0, hp: MAX_HP, alive: true, ammo: W.mag, reloadT: 0, cool: 0, respawnT: 0, onGround: true,
    crouch: false, eye: 1.6, dashT: 0, dashCd: 0, dashDir: new THREE.Vector3() };
  const DASH_CD = 2, DASH_TIME = 0.18, DASH_SPEED = 22;
  const spawn = () => {
    for (let k = 0; k < 50; k++) {
      const p = new THREE.Vector3((Math.random() - 0.5) * SIZE * 1.6, 0, (Math.random() - 0.5) * SIZE * 1.6);
      if (!solids.some(s => p.x > s.min.x - 0.6 && p.x < s.max.x + 0.6 && p.z > s.min.z - 0.6 && p.z < s.max.z + 0.6)) { me.pos.copy(p); break; }
    }
    me.vy = 0; me.hp = MAX_HP; me.alive = true; me.ammo = W.mag; me.reloadT = 0;
  };
  spawn();

  // ---- 他プレイヤー ----
  const others = {}; // id -> { mesh, target, yaw, hp, alive, name }
  const scores = {}; // id -> { name, kills, deaths }
  const myScore = scores[net.id] = { name, kills: 0, deaths: 0 };
  function otherOf(id, nm) {
    if (others[id]) return others[id];
    const color = new THREE.Color().setHSL((parseInt(id, 36) % 360) / 360, 0.6, 0.55);
    const g = new THREE.Group();
    const body = new THREE.Mesh(new THREE.CapsuleGeometry(0.4, 1.0, 4, 8), new THREE.MeshStandardMaterial({ color }));
    body.position.y = 0.9; body.userData = { player: id };
    const head = new THREE.Mesh(new THREE.BoxGeometry(0.5, 0.18, 0.2), new THREE.MeshStandardMaterial({ color: '#111' }));
    head.position.set(0, 1.5, -0.3);
    g.add(body, head); scene.add(g); hitMeshes.push(body);
    const label = makeLabel(nm || '?'); label.position.y = 2.2; g.add(label);
    return others[id] = { g, body, head, target: new THREE.Vector3(), yaw: 0, alive: true, crouch: false, spin: 0, bubble: null, name: nm || '?' };
  }
  // 頭の上の吹き出し（エモート）
  function bubble(o, text) {
    if (o.bubble) { o.g.remove(o.bubble.s); }
    const c = document.createElement('canvas'); c.width = 512; c.height = 128;
    const x = c.getContext('2d');
    x.fillStyle = '#ffb52e'; x.beginPath(); x.roundRect(16, 12, 480, 92, 40); x.fill();
    x.font = 'bold 56px sans-serif'; x.textAlign = 'center'; x.fillStyle = '#1a1200'; x.fillText(text, 256, 78);
    const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: new THREE.CanvasTexture(c), depthTest: false }));
    s.scale.set(2.4, 0.6, 1); s.position.y = 2.8; o.g.add(s);
    o.bubble = { s, t: 3 };
  }
  function makeLabel(text) {
    const c = document.createElement('canvas'); c.width = 256; c.height = 64;
    const x = c.getContext('2d'); x.font = 'bold 30px sans-serif'; x.textAlign = 'center'; x.fillStyle = '#fff'; x.fillText(text.slice(0, 14), 128, 42);
    const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: new THREE.CanvasTexture(c), depthTest: false }));
    s.scale.set(1.6, 0.4, 1); return s;
  }

  // ---- 敵（PvE、ホストが動かす） ----
  const isHost = net.isLeader;
  const enemies = {}; // id -> { g, body, pos, hp, max, atk }
  const pve = { wave: 0, lives: PVE_LIVES, waveT: 3, eid: 0, over: false };
  function enemyMesh(id, max) {
    const g = new THREE.Group();
    const body = new THREE.Mesh(new THREE.BoxGeometry(0.9, 1.6, 0.9), new THREE.MeshStandardMaterial({ color: max > 200 ? '#c0392b' : '#8e44ad', emissive: '#300', emissiveIntensity: 0.4 }));
    body.position.y = 0.8; body.userData = { enemy: id };
    g.add(body); scene.add(g); hitMeshes.push(body);
    return { g, body, pos: new THREE.Vector3(), hp: max, max, atk: 0 };
  }
  function removeEnemy(id) {
    const e = enemies[id]; if (!e) return;
    scene.remove(e.g); hitMeshes.splice(hitMeshes.indexOf(e.body), 1); delete enemies[id];
  }
  function spawnWave() {
    pve.wave++;
    const n = 4 + pve.wave * 2 + Object.keys(others).length * 2;
    for (let i = 0; i < n; i++) {
      const id = 'e' + (pve.eid++);
      const boss = pve.wave % 4 === 0 && i === 0;
      const max = boss ? 400 + pve.wave * 60 : 60 + pve.wave * 15;
      const e = enemies[id] = enemyMesh(id, max);
      const a = Math.random() * Math.PI * 2;
      e.pos.set(Math.cos(a) * (SIZE - 3), 0, Math.sin(a) * (SIZE - 3));
    }
    feed(`WAVE ${pve.wave}`);
  }

  // ---- 入力 ----
  const keys = {};
  let mouseDown = false, running = true, showBoard = false;
  const touch = matchMedia('(pointer: coarse)').matches || navigator.maxTouchPoints > 0 && !matchMedia('(pointer: fine)').matches;
  const tMove = { x: 0, y: 0 };
  let tCrouch = false;
  root.classList.toggle('touch', touch);
  const active = () => touch || document.pointerLockElement === canvas;
  const onKey = e => {
    const down = e.type === 'keydown';
    keys[e.code] = down;
    if (!down || e.repeat) { if (e.code === 'Tab') { e.preventDefault(); showBoard = false; } return; }
    if (e.code === 'KeyR') reload();
    if (e.code === 'KeyQ') dash();
    if (e.code === 'Tab') { e.preventDefault(); showBoard = true; }
    const n = parseInt(e.key);
    if (n >= 1 && n <= EMOTES.length) emote(n - 1);
  };

  // ---- ダッシュ ----
  function dash() {
    if (!me.alive || me.dashCd > 0) return;
    const f = (keys.KeyW ? 1 : 0) - (keys.KeyS ? 1 : 0) - tMove.y, s = (keys.KeyD ? 1 : 0) - (keys.KeyA ? 1 : 0) + tMove.x;
    let dx = -Math.sin(me.yaw) * f + Math.cos(me.yaw) * s, dz = -Math.cos(me.yaw) * f - Math.sin(me.yaw) * s;
    if (Math.hypot(dx, dz) < 0.1) { dx = -Math.sin(me.yaw); dz = -Math.cos(me.yaw); }
    me.dashDir.set(dx, 0, dz).normalize();
    me.dashT = DASH_TIME; me.dashCd = DASH_CD;
  }

  // ---- エモート ----
  function emote(i) {
    const e = EMOTES[i];
    net.send({ t: 'emo', i });
    const d = hud('myEmote'); d.textContent = e; d.classList.remove('on'); void d.offsetWidth; d.classList.add('on');
    hud('emoteMenu').hidden = true;
  }
  hud('emoteMenu').innerHTML = EMOTES.map((e, i) => `<button data-i="${i}"><small>${i + 1}</small>${e}</button>`).join('');
  hud('emoteMenu').onclick = e => { const b = e.target.closest('button'); if (b) emote(+b.dataset.i); };

  // ---- スマホ操作 ----
  const tc = {};
  function bindHold(id, on, off) {
    const el = hud(id);
    el.ontouchstart = e => { e.preventDefault(); e.stopPropagation(); on(); };
    el.ontouchend = el.ontouchcancel = e => { e.preventDefault(); off?.(); };
  }
  if (touch) {
    hud('lockHint').hidden = true;
    bindHold('tFire', () => mouseDown = true, () => mouseDown = false);
    bindHold('tJump', () => keys.Space = true, () => keys.Space = false);
    bindHold('tDash', dash);
    bindHold('tReload', reload);
    bindHold('tCrouch', () => { tCrouch = !tCrouch; hud('tCrouch').classList.toggle('on', tCrouch); });
    bindHold('tEmote', () => hud('emoteMenu').hidden = !hud('emoteMenu').hidden);
    bindHold('tBoard', () => showBoard = true, () => showBoard = false);
    const stick = hud('stick'), knob = hud('knob');
    canvas.ontouchstart = stick.ontouchstart = e => {
      for (const t of e.changedTouches) {
        if (t.clientX < innerWidth * 0.4 && tc.move == null) {
          tc.move = t.identifier; tc.mx = t.clientX; tc.my = t.clientY;
          stick.style.left = t.clientX + 'px'; stick.style.top = t.clientY + 'px'; stick.classList.add('on');
        } else if (tc.look == null) { tc.look = t.identifier; tc.lx = t.clientX; tc.ly = t.clientY; }
      }
      e.preventDefault();
    };
    canvas.ontouchmove = stick.ontouchmove = e => {
      for (const t of e.changedTouches) {
        if (t.identifier === tc.move) {
          let dx = t.clientX - tc.mx, dy = t.clientY - tc.my;
          const l = Math.hypot(dx, dy), max = 50;
          if (l > max) { dx *= max / l; dy *= max / l; }
          tMove.x = dx / max; tMove.y = dy / max;
          knob.style.transform = `translate(${dx}px, ${dy}px)`;
        } else if (t.identifier === tc.look) {
          me.yaw -= (t.clientX - tc.lx) * 0.006; me.pitch -= (t.clientY - tc.ly) * 0.006;
          me.pitch = Math.max(-1.5, Math.min(1.5, me.pitch));
          tc.lx = t.clientX; tc.ly = t.clientY;
        }
      }
      e.preventDefault();
    };
    canvas.ontouchend = canvas.ontouchcancel = stick.ontouchend = e => {
      for (const t of e.changedTouches) {
        if (t.identifier === tc.move) { tc.move = null; tMove.x = tMove.y = 0; knob.style.transform = ''; stick.classList.remove('on'); }
        if (t.identifier === tc.look) tc.look = null;
      }
    };
  }
  const onMove = e => {
    if (document.pointerLockElement !== canvas) return;
    me.yaw -= e.movementX * 0.0022; me.pitch -= e.movementY * 0.0022;
    me.pitch = Math.max(-1.5, Math.min(1.5, me.pitch));
  };
  const onDown = e => { if (document.pointerLockElement !== canvas) { canvas.requestPointerLock()?.catch?.(() => {}); return; } if (e.button === 0) mouseDown = true; };
  const onUp = e => { if (e.button === 0) mouseDown = false; };
  const onLock = () => { hud('lockHint').hidden = document.pointerLockElement === canvas; };
  addEventListener('keydown', onKey); addEventListener('keyup', onKey);
  addEventListener('mousemove', onMove); canvas.addEventListener('mousedown', onDown); addEventListener('mouseup', onUp);
  document.addEventListener('pointerlockchange', onLock);
  hud('quitBtn').onclick = () => finish('quit');

  function reload() { if (me.reloadT > 0 || me.ammo === W.mag || !me.alive) return; me.reloadT = W.reload; }

  // ---- 弾道 ----
  const ray = new THREE.Raycaster();
  const tracers = [];
  function tracer(from, to, color) {
    const geo = new THREE.BufferGeometry().setFromPoints([from, to]);
    const l = new THREE.Line(geo, new THREE.LineBasicMaterial({ color, transparent: true, opacity: 0.9 }));
    scene.add(l); tracers.push({ l, t: 0.08 });
  }
  function shoot() {
    if (W.melee) return swing();
    me.ammo--; me.cool = 1 / W.rate; flash.intensity = 3;
    gun.position.z = -0.38;
    const origin = camera.getWorldPosition(new THREE.Vector3());
    const dir0 = camera.getWorldDirection(new THREE.Vector3());
    const hitsP = {}, hitsE = {};
    const lines = [];
    for (let i = 0; i < W.pellets; i++) {
      const dir = dir0.clone().add(new THREE.Vector3((Math.random() - 0.5), (Math.random() - 0.5), (Math.random() - 0.5)).multiplyScalar(W.spread * 2)).normalize();
      ray.set(origin, dir); ray.far = W.range;
      const hit = ray.intersectObjects(hitMeshes, false).find(h => h.object.userData.player !== net.id);
      const end = hit ? hit.point : origin.clone().addScaledVector(dir, W.range);
      const muzzle = gun.localToWorld(new THREE.Vector3(0, 0, -0.3));
      tracer(muzzle, end, wColor); lines.push([muzzle.toArray(), end.toArray()]);
      if (!hit) continue;
      const u = hit.object.userData;
      if (u.player && ffa && others[u.player]?.alive) hitsP[u.player] = (hitsP[u.player] || 0) + W.dmg;
      if (u.enemy) hitsE[u.enemy] = (hitsE[u.enemy] || 0) + W.dmg;
    }
    net.send({ t: 'shot', lines, c: '#' + wColor.getHexString() });
    for (const [pid, dmg] of Object.entries(hitsP)) { hitPlayer(pid, dmg); hitMark(); }
    for (const [eid, dmg] of Object.entries(hitsE)) {
      hitMark();
      if (isHost) damageEnemy(eid, dmg, net.id); else net.sendTo(net.leaderId, { t: 'ehit', eid, dmg });
    }
    if (me.ammo <= 0) reload();
  }
  // 近接：前方に扇状にレイを出し、当たった相手に1回ずつダメージ
  let swingT = 0;
  function swing() {
    me.cool = 1 / W.rate; swingT = 0.25;
    const origin = camera.getWorldPosition(new THREE.Vector3());
    const hitP = new Set(), hitE = new Set();
    for (const a of [-0.35, -0.17, 0, 0.17, 0.35]) {
      const dir = new THREE.Vector3(0, 0, -1).applyEuler(new THREE.Euler(me.pitch, me.yaw + a, 0, 'YXZ'));
      ray.set(origin, dir); ray.far = W.range;
      const hit = ray.intersectObjects(hitMeshes, false).find(h => h.object.userData.player !== net.id);
      if (!hit) continue;
      const u = hit.object.userData;
      if (u.player && ffa && others[u.player]?.alive) hitP.add(u.player);
      if (u.enemy) hitE.add(u.enemy);
    }
    net.send({ t: 'swing' });
    for (const pid of hitP) { hitPlayer(pid, W.dmg); hitMark(); }
    for (const eid of hitE) { hitMark(); if (isHost) damageEnemy(eid, W.dmg, net.id); else net.sendTo(net.leaderId, { t: 'ehit', eid, dmg: W.dmg }); }
  }
  function hitPlayer(pid, dmg) {
    if (bots[pid] || pid.startsWith('bot')) { if (isHost) damageBot(pid, dmg, net.id); else net.sendTo(net.leaderId, { t: 'bhit', id: pid, dmg }); }
    else net.sendTo(pid, { t: 'hit', dmg });
  }
  function hitMark() { const h = hud('hitmark'); h.classList.remove('on'); void h.offsetWidth; h.classList.add('on'); }

  function damageEnemy(eid, dmg, by) {
    const e = enemies[eid]; if (!e) return;
    e.hp -= dmg;
    if (e.hp <= 0) {
      removeEnemy(eid);
      addKill(by);
      net.send({ t: 'ekill', eid, by });
    }
  }
  function addKill(by) {
    const s = scores[by]; if (s) s.kills++;
  }

  function takeDamage(dmg, from) {
    if (!me.alive) return;
    me.hp -= dmg;
    hud('dmg').classList.remove('on'); void hud('dmg').offsetWidth; hud('dmg').classList.add('on');
    if (me.hp <= 0) {
      me.alive = false; me.hp = 0; me.respawnT = ffa ? 3 : 5;
      myScore.deaths++;
      if (from && scores[from]) scores[from].kills++;
      net.send({ t: 'dead', by: from });
      feed(`${from ? (scores[from]?.name || '敵') : '敵'} → ${name}`);
      if (mode === 'pve') loseLife();
    }
  }
  function loseLife() {
    if (!isHost) return;
    pve.lives--;
    net.send({ t: 'lives', lives: pve.lives });
    if (pve.lives <= 0) endPve(false);
  }
  function endPve(win) {
    if (pve.over) return; pve.over = true;
    net.send({ t: 'pveEnd', win, wave: pve.wave });
    finish(win ? 'clear' : 'over');
  }

  // ---- ボット（BOT戦、ホストが動かす） ----
  const DIFF = {
    easy:   { aim: 0.09,  dmg: 0.5,  rate: 1.7,  react: 0.8,  speed: 0.8,  luck: 1 },
    normal: { aim: 0.05,  dmg: 0.75, rate: 1.3,  react: 0.45, speed: 0.95, luck: 5 },
    hard:   { aim: 0.02,  dmg: 1.0,  rate: 1.0,  react: 0.2,  speed: 1.05, luck: 40 },
  }[opt.diff || 'normal'];
  const BOT_NAMES = ['ヒカリ', 'ソラ', 'レン', 'ミオ', 'カイ', 'ユズ', 'ハル', 'ツバサ', 'ナギ', 'リク'];
  const bots = {};
  function spawnPoint() {
    for (let k = 0; k < 50; k++) {
      const p = new THREE.Vector3((Math.random() - 0.5) * SIZE * 1.6, 0, (Math.random() - 0.5) * SIZE * 1.6);
      if (!solids.some(s => p.x > s.min.x - 0.6 && p.x < s.max.x + 0.6 && p.z > s.min.z - 0.6 && p.z < s.max.z + 0.6)) return p;
    }
    return new THREE.Vector3();
  }
  if (mode === 'bot' && isHost) {
    const n = Math.max(3, 8 - (opt.humans || 1));
    for (let i = 0; i < n; i++) {
      const id = 'bot' + i, nm = 'BOT ' + BOT_NAMES[i % BOT_NAMES.length];
      const w = roll(DIFF.luck), ws = stats(w);
      bots[id] = { id, name: nm, w: ws, pos: spawnPoint(), yaw: 0, hp: MAX_HP, alive: true, respawnT: 0, ammo: ws.mag, reloadT: 0, cool: 0,
        think: Math.random() * 0.3, target: null, seen: 0, goal: spawnPoint(), strafe: 1, strafeT: 1 };
      scores[id] = { name: nm, kills: 0, deaths: 0 };
      otherOf(id, nm);
    }
  }
  function damageBot(id, dmg, by) {
    const b = bots[id]; if (!b || !b.alive) return;
    b.hp -= dmg;
    if (by && by !== id && b.target == null) b.seen = 0; // 撃たれたら振り向く
    if (b.hp > 0) return;
    b.alive = false; b.respawnT = 3;
    if (scores[id]) scores[id].deaths++;
    if (by && scores[by]) scores[by].kills++;
    net.send({ t: 'dead', who: id, by });
    feed(`${scores[by]?.name || '?'} → ${b.name}`);
  }
  // 目線が通るか（壁と箱だけで判定）
  const losRay = new THREE.Raycaster();
  function canSee(a, b) {
    const from = new THREE.Vector3(a.x, a.y + 1.4, a.z), to = new THREE.Vector3(b.x, b.y + 1.2, b.z);
    const d = to.clone().sub(from); const len = d.length();
    losRay.set(from, d.normalize()); losRay.far = len;
    return losRay.intersectObjects(worldMeshes, false).length === 0;
  }
  function botTargets() {
    const list = [];
    if (me.alive) list.push({ id: net.id, p: me.pos });
    for (const [id, o] of Object.entries(others)) if (o.alive && !bots[id]) list.push({ id, p: o.g.position });
    for (const b of Object.values(bots)) if (b.alive) list.push({ id: b.id, p: b.pos });
    return list;
  }
  function botDamage(tid, dmg, from) {
    if (tid === net.id) takeDamage(dmg, from);
    else if (bots[tid]) damageBot(tid, dmg, from);
    else net.sendTo(tid, { t: 'hit', dmg, from });
  }
  function updateBots(dt) {
    const targets = botTargets();
    for (const b of Object.values(bots)) {
      const o = others[b.id];
      if (!b.alive) {
        if ((b.respawnT -= dt) <= 0) { b.alive = true; b.hp = MAX_HP; b.pos.copy(spawnPoint()); b.ammo = b.w.mag; b.target = null; o.g.position.copy(b.pos); }
        o.alive = b.alive; o.g.visible = b.alive; continue;
      }
      // 0.3秒ごとに狙う相手を決める
      if ((b.think -= dt) <= 0) {
        b.think = 0.3;
        let best = null, bd = 45;
        for (const t of targets) {
          if (t.id === b.id) continue;
          const d = b.pos.distanceTo(t.p);
          if (d < bd && canSee(b.pos, t.p)) { bd = d; best = t; }
        }
        if (best?.id !== b.target?.id) b.seen = 0;
        b.target = best;
      }
      const sp = 5 * b.w.speed * DIFF.speed * dt;
      let move = new THREE.Vector3();
      if (b.target) {
        const tp = b.target.p, d = b.pos.distanceTo(tp);
        b.yaw = Math.atan2(-(tp.x - b.pos.x), -(tp.z - b.pos.z));
        const want = b.w.melee ? 1.2 : Math.min(b.w.range * 0.5, 14);
        const to = tp.clone().sub(b.pos).setY(0).normalize();
        if (d > want + 2) move.add(to); else if (d < want - 2) move.sub(to);
        if ((b.strafeT -= dt) <= 0) { b.strafeT = 0.8 + Math.random() * 1.2; b.strafe = Math.random() < 0.5 ? -1 : 1; }
        if (!b.w.melee) move.add(new THREE.Vector3(-to.z, 0, to.x).multiplyScalar(b.strafe * 0.8));
        // 撃つ
        b.seen += dt; b.cool -= dt;
        if (b.reloadT > 0) { if ((b.reloadT -= dt) <= 0) b.ammo = b.w.mag; }
        else if (b.seen > DIFF.react && b.cool <= 0) {
          b.cool = 1 / b.w.rate * DIFF.rate;
          if (b.w.melee) { if (d < b.w.range) botDamage(b.target.id, Math.round(b.w.dmg * DIFF.dmg), b.id); }
          else {
            const from = new THREE.Vector3(b.pos.x, 1.4, b.pos.z);
            const aim = new THREE.Vector3(tp.x, tp.y + 1.1, tp.z).sub(from).normalize();
            const lines = [];
            for (let i = 0; i < b.w.pellets; i++) {
              const dir = aim.clone().add(new THREE.Vector3(Math.random() - 0.5, Math.random() - 0.5, Math.random() - 0.5).multiplyScalar((b.w.spread + DIFF.aim) * 2)).normalize();
              ray.set(from, dir); ray.far = b.w.range;
              const hit = ray.intersectObjects(hitMeshes, false).find(h => h.object.userData.player !== b.id);
              // 自分（カメラ）には体がないので、近くを通ったら当たりにする
              let end = hit ? hit.point : from.clone().addScaledVector(dir, b.w.range);
              const meHit = me.alive && b.target.id === net.id && ray.ray.distanceToPoint(new THREE.Vector3(me.pos.x, me.pos.y + (me.crouch ? 0.6 : 0.9), me.pos.z)) < (me.crouch ? 0.35 : 0.45)
                && from.distanceTo(me.pos) < (hit ? hit.distance + 0.5 : b.w.range);
              if (meHit) { botDamage(net.id, Math.round(b.w.dmg * DIFF.dmg), b.id); end = me.pos.clone().setY(me.pos.y + 1); }
              else if (hit?.object.userData.player && hit.object.userData.player !== net.id) botDamage(hit.object.userData.player, Math.round(b.w.dmg * DIFF.dmg), b.id);
              tracer(from, end, '#ff8a8a'); lines.push([from.toArray(), end.toArray()]);
            }
            net.send({ t: 'shot', lines, c: '#ff8a8a' });
            if (--b.ammo <= 0) b.reloadT = b.w.reload;
          }
        }
      } else {
        // 目的地へうろうろ
        if (b.pos.distanceTo(b.goal) < 2) b.goal = spawnPoint();
        move.add(b.goal.clone().sub(b.pos).setY(0).normalize());
        b.yaw = Math.atan2(-move.x, -move.z);
      }
      if (move.lengthSq() > 0) b.pos.addScaledVector(move.normalize(), sp);
      collide(b.pos, 0); b.pos.y = 0;
      b.pos.x = Math.max(-SIZE + 1, Math.min(SIZE - 1, b.pos.x)); b.pos.z = Math.max(-SIZE + 1, Math.min(SIZE - 1, b.pos.z));
      o.target.copy(b.pos); o.yaw = b.yaw; o.alive = true; o.g.visible = true;
    }
  }

  // ---- 受信 ----
  net.on('st', (m, pid) => {
    const o = otherOf(pid, m.n);
    o.target.fromArray(m.p); o.yaw = m.y; o.alive = m.a; o.crouch = !!m.c;
    o.g.visible = m.a;
    scores[pid] ||= { name: m.n, kills: 0, deaths: 0 };
  });
  net.on('emo', (m, pid) => {
    const o = others[pid]; const e = EMOTES[m.i]; if (!o || !e) return;
    bubble(o, e);
    if (e.startsWith('ダンス')) o.spin = 2.5;
  });
  net.on('shot', m => { for (const [a, b] of m.lines) tracer(new THREE.Vector3(...a), new THREE.Vector3(...b), m.c); });
  net.on('hit', (m, pid) => takeDamage(m.dmg, m.enemy ? null : (m.from || pid)));
  net.on('bhit', (m, pid) => { if (isHost) damageBot(m.id, m.dmg, pid); });
  net.on('bs', m => {
    if (isHost) return;
    for (const [id, nm, x, z, y, a] of m.b) {
      const o = otherOf(id, nm); o.target.set(x, 0, z); o.yaw = y; o.alive = !!a; o.g.visible = !!a;
      scores[id] ||= { name: nm, kills: 0, deaths: 0 };
    }
  });
  net.on('dead', (m, pid) => {
    const victim = m.who || pid;
    const s = scores[victim]; if (s) s.deaths++;
    if (m.by && scores[m.by]) scores[m.by].kills++;
    feed(`${m.by ? (scores[m.by]?.name || '?') : '敵'} → ${s?.name || '?'}`);
    if (mode === 'pve') loseLife();
  });
  net.on('ehit', (m, pid) => { if (isHost) damageEnemy(m.eid, m.dmg, pid); });
  net.on('ekill', m => { removeEnemy(m.eid); addKill(m.by); });
  net.on('es', m => {
    if (isHost) return;
    const seen = new Set();
    for (const [id, x, z, hp, max] of m.e) {
      seen.add(id);
      const e = enemies[id] || (enemies[id] = enemyMesh(id, max));
      e.pos.set(x, 0, z); e.hp = hp;
    }
    for (const id of Object.keys(enemies)) if (!seen.has(id)) removeEnemy(id);
    pve.wave = m.w; pve.lives = m.l;
  });
  net.on('lives', m => { pve.lives = m.lives; });
  net.on('pveEnd', m => { pve.over = true; pve.wave = m.wave; finish(m.win ? 'clear' : 'over'); });
  net.on('leave', (m, pid) => {
    const o = others[pid]; if (!o) return;
    scene.remove(o.g); hitMeshes.splice(hitMeshes.indexOf(o.body), 1); delete others[pid];
  });

  function feed(text) {
    const d = document.createElement('div'); d.textContent = text; hud('feed').prepend(d);
    setTimeout(() => d.remove(), 4000);
  }

  // ---- 移動と当たり判定 ----
  function collide(p, dy) {
    let ground = 0;
    for (const s of solids) {
      const inX = p.x > s.min.x - 0.35 && p.x < s.max.x + 0.35;
      const inZ = p.z > s.min.z - 0.35 && p.z < s.max.z + 0.35;
      if (!inX || !inZ) continue;
      if (p.y >= s.max.y - 0.3 && dy <= 0) { ground = Math.max(ground, s.max.y); continue; }
      if (p.y + 1.7 < s.min.y) continue;
      // 一番浅い方向に押し出す
      const dx1 = s.max.x + 0.35 - p.x, dx2 = p.x - (s.min.x - 0.35);
      const dz1 = s.max.z + 0.35 - p.z, dz2 = p.z - (s.min.z - 0.35);
      const m = Math.min(dx1, dx2, dz1, dz2);
      if (m === dx1) p.x += dx1; else if (m === dx2) p.x -= dx2; else if (m === dz1) p.z += dz1; else p.z -= dz2;
    }
    return ground;
  }

  // ---- ループ ----
  let last = performance.now(), sendT = 0, timeLeft = PVP_TIME, raf = 0;
  function frame(now) {
    if (!running) return;
    const dt = Math.max(0, Math.min(0.05, (now - last) / 1000)); last = now;
    raf = requestAnimationFrame(frame);

    // 自分
    if (me.alive) {
      // しゃがみ（C / 左Ctrl を押している間、スマホは切り替え）
      me.crouch = !!(keys.KeyC || keys.ControlLeft || tCrouch);
      me.eye += ((me.crouch ? 1.0 : 1.6) - me.eye) * Math.min(1, dt * 14);
      const f = (keys.KeyW ? 1 : 0) - (keys.KeyS ? 1 : 0) - tMove.y, s = (keys.KeyD ? 1 : 0) - (keys.KeyA ? 1 : 0) + tMove.x;
      const amt = Math.min(1, Math.hypot(f, s));
      const sprint = (keys.ShiftLeft || (touch && amt > 0.95)) && !me.crouch;
      const sp = (me.crouch ? 2.8 : sprint ? 8 : 5.5) * W.speed * dt * amt;
      const fx = -Math.sin(me.yaw), fz = -Math.cos(me.yaw);
      let mx = fx * f + Math.cos(me.yaw) * s, mz = fz * f - Math.sin(me.yaw) * s;
      const l = Math.hypot(mx, mz) || 1;
      me.pos.x += mx / l * sp; me.pos.z += mz / l * sp;
      // ダッシュ（Q）
      me.dashCd = Math.max(0, me.dashCd - dt);
      if (me.dashT > 0) { me.dashT -= dt; me.pos.addScaledVector(me.dashDir, DASH_SPEED * dt); }
      if (keys.Space && me.onGround && !me.crouch) { me.vy = 6.5; me.onGround = false; }
      me.vy -= 18 * dt; me.pos.y += me.vy * dt;
      const g = collide(me.pos, me.vy);
      if (me.pos.y <= g) { me.pos.y = g; me.vy = 0; me.onGround = true; } else me.onGround = false;
      me.pos.x = Math.max(-SIZE + 1, Math.min(SIZE - 1, me.pos.x)); me.pos.z = Math.max(-SIZE + 1, Math.min(SIZE - 1, me.pos.z));

      me.cool -= dt;
      if (me.reloadT > 0) { me.reloadT -= dt; if (me.reloadT <= 0) { me.reloadT = 0; me.ammo = W.mag; } }
      else if (mouseDown && me.cool <= 0 && me.ammo > 0 && active()) {
        shoot();
        if (W.rate < 2) mouseDown = false; // 単発系は押し直し
      }
    } else {
      me.respawnT -= dt;
      if (me.respawnT <= 0 && !(mode === 'pve' && pve.lives <= 0)) spawn();
    }
    camera.position.set(me.pos.x, me.pos.y + me.eye, me.pos.z);
    camera.rotation.set(me.pitch, me.yaw, 0, 'YXZ');
    gun.position.z += (-0.45 - gun.position.z) * Math.min(1, dt * 14);
    if (swingT > 0) { swingT -= dt; const k = Math.max(0, swingT) / 0.25; gun.rotation.set(-Math.sin(k * Math.PI) * 1.2, Math.sin(k * Math.PI) * 0.6, 0); }
    flash.intensity *= 0.6;
    gun.visible = me.alive;

    // 他プレイヤー
    for (const o of Object.values(others)) {
      o.g.position.lerp(o.target, Math.min(1, dt * 12));
      // しゃがみ・ダンス・吹き出し
      const sy = o.crouch ? 0.65 : 1;
      o.body.scale.y += (sy - o.body.scale.y) * Math.min(1, dt * 12);
      o.body.position.y = 0.9 * o.body.scale.y;
      o.head.position.y = 1.5 * o.body.scale.y;
      if (o.spin > 0) { o.spin -= dt; o.g.rotation.y = o.yaw + (2.5 - o.spin) * 8; o.g.position.y = o.target.y + Math.abs(Math.sin(o.spin * 8)) * 0.3; }
      else o.g.rotation.y = o.yaw;
      if (o.bubble && (o.bubble.t -= dt) <= 0) { o.g.remove(o.bubble.s); o.bubble = null; }
    }

    // 敵
    if (mode === 'pve') {
      if (isHost && !pve.over) {
        if (!Object.keys(enemies).length) {
          if (pve.wave >= PVE_WAVES) endPve(true);
          else { pve.waveT -= dt; if (pve.waveT <= 0) { pve.waveT = 4; spawnWave(); } }
        }
        const targets = [{ id: net.id, p: me.pos, alive: me.alive }, ...Object.entries(others).map(([id, o]) => ({ id, p: o.g.position, alive: o.alive }))].filter(t => t.alive);
        for (const e of Object.values(enemies)) {
          let best = null, bd = 1e9;
          for (const t of targets) { const d = e.pos.distanceTo(t.p); if (d < bd) { bd = d; best = t; } }
          e.atk -= dt;
          if (!best) continue;
          if (bd > 1.3) {
            const dir = best.p.clone().sub(e.pos).setY(0).normalize();
            e.pos.addScaledVector(dir, (e.max > 200 ? 2.2 : 3.2 + pve.wave * 0.15) * dt);
            collide(e.pos, 0);
          } else if (e.atk <= 0) {
            e.atk = 0.8;
            const dmg = e.max > 200 ? 30 : 10 + pve.wave;
            if (best.id === net.id) takeDamage(dmg, null); else net.sendTo(best.id, { t: 'hit', dmg, enemy: true });
          }
        }
      }
      for (const e of Object.values(enemies)) {
        e.g.position.lerp(e.pos, isHost ? 1 : Math.min(1, dt * 10));
        e.body.scale.y = 0.6 + 0.4 * Math.max(0, e.hp / e.max);
      }
    }

    if (mode === 'bot' && isHost) updateBots(dt);

    // 弾の線
    for (let i = tracers.length - 1; i >= 0; i--) {
      const t = tracers[i]; t.t -= dt; t.l.material.opacity = Math.max(0, t.t / 0.08);
      if (t.t <= 0) { scene.remove(t.l); t.l.geometry.dispose(); tracers.splice(i, 1); }
    }

    // 送信（15回/秒）
    sendT -= dt;
    if (sendT <= 0) {
      sendT = 1 / 15;
      net.send({ t: 'st', n: name, p: me.pos.toArray().map(v => +v.toFixed(2)), y: +me.yaw.toFixed(2), a: me.alive, c: me.crouch });
      if (mode === 'bot' && isHost) net.send({ t: 'bs', b: Object.values(bots).map(b => [b.id, b.name, +b.pos.x.toFixed(2), +b.pos.z.toFixed(2), +b.yaw.toFixed(2), b.alive ? 1 : 0]) });
      if (mode === 'pve' && isHost) net.send({ t: 'es', w: pve.wave, l: pve.lives, e: Object.entries(enemies).map(([id, e]) => [id, +e.pos.x.toFixed(2), +e.pos.z.toFixed(2), Math.round(e.hp), e.max]) });
    }

    // 時間と勝敗
    if (ffa) {
      timeLeft -= dt;
      if (timeLeft <= 0) return finish('time');
      if (Object.values(scores).some(s => s.kills >= PVP_KILLS)) return finish('kills');
    }

    drawHud();
    resize();
    renderer.render(scene, camera);
  }

  function drawHud() {
    hud('hpBar').style.width = me.hp + '%';
    hud('hpText').textContent = Math.ceil(me.hp);
    hud('ammo').textContent = W.melee ? '近接' : me.reloadT > 0 ? 'RELOAD' : `${me.ammo} / ${W.mag}`;
    hud('wname').textContent = weapon.name;
    hud('wname').style.color = RARITIES[weapon.r].color;
    hud('dead').hidden = me.alive;
    hud('dashBar').style.width = (1 - me.dashCd / DASH_CD) * 100 + '%';
    hud('dashBox').classList.toggle('ready', me.dashCd === 0);
    hud('dead').textContent = mode === 'pve' && pve.lives <= 0 ? '全滅…' : `復活まで ${Math.ceil(Math.max(0, me.respawnT))}`;
    if (ffa) {
      const t = Math.max(0, Math.ceil(timeLeft));
      hud('top').textContent = `${mode === 'bot' ? 'BOT戦' : 'FFA'}  ${Math.floor(t / 60)}:${String(t % 60).padStart(2, '0')}  ·  ${myScore.kills} / ${PVP_KILLS} キル`;
    } else {
      hud('top').textContent = `WAVE ${pve.wave} / ${PVE_WAVES}  ·  残機 ${pve.lives}  ·  敵 ${Object.keys(enemies).length}`;
    }
    const b = hud('board'); b.hidden = !showBoard;
    if (showBoard) b.innerHTML = boardHtml();
  }
  function boardHtml() {
    return '<table><tr><th>名前</th><th>キル</th><th>デス</th></tr>' +
      Object.values(scores).sort((a, b) => b.kills - a.kills).map(s => `<tr><td>${esc(s.name)}</td><td>${s.kills}</td><td>${s.deaths}</td></tr>`).join('') + '</table>';
  }

  let lw = 0, lh = 0;
  function resize() {
    const w = canvas.clientWidth, h = canvas.clientHeight;
    if (w === lw && h === lh) return; lw = w; lh = h;
    renderer.setSize(w, h, false); camera.aspect = w / h; camera.updateProjectionMatrix();
  }

  function finish(reason) {
    if (!running) return;
    running = false;
    cancelAnimationFrame(raf);
    removeEventListener('keydown', onKey); removeEventListener('keyup', onKey);
    removeEventListener('mousemove', onMove); canvas.removeEventListener('mousedown', onDown); removeEventListener('mouseup', onUp);
    document.removeEventListener('pointerlockchange', onLock);
    for (const t of ['bs', 'bhit', 'emo', 'st', 'shot', 'hit', 'dead', 'ehit', 'ekill', 'es', 'lives', 'pveEnd', 'leave']) delete net.handlers[t];
    if (document.pointerLockElement) document.exitPointerLock();
    renderer.dispose();
    for (const id of ['tFire', 'tJump', 'tDash', 'tReload', 'tCrouch', 'tEmote', 'tBoard']) { const el = hud(id); el.ontouchstart = el.ontouchend = el.ontouchcancel = null; }
    canvas.ontouchstart = canvas.ontouchmove = canvas.ontouchend = canvas.ontouchcancel = null;
    hud('emoteMenu').hidden = true;
    root.hidden = true;
    const ranking = Object.values(scores).sort((a, b) => b.kills - a.kills);
    onEnd({ reason, mode, kills: myScore.kills, deaths: myScore.deaths, wave: pve.wave, win: ffa ? ranking[0] === myScore : reason === 'clear', board: boardHtml() });
  }

  raf = requestAnimationFrame(frame);
  canvas.requestPointerLock?.()?.catch?.(() => {});
}

export function esc(s) { return String(s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c])); }
