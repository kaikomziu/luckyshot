// ホーム画面（ガチャ・所持品・パーティ）
import { RARITIES, TYPES, loadSave, save, roll, stats, oneIn } from './gacha.js';
import { Net } from './net.js';
import { startGame, esc } from './game.js';

export const VERSION = '0.5.0';
const ROLL_CD = 1.2; // ガチャの待ち時間（秒）

const $ = id => document.getElementById(id);
const S = loadSave();
const net = new Net();
let mode = 'pvp', diff = localStorage.getItem('luckyshot.diff') || 'normal', cd = 0, auto = false, inGame = false;

$('ver').textContent = 'v' + VERSION;
$('name').value = S.name;
$('name').onchange = () => { S.name = $('name').value.trim().slice(0, 14) || S.name; $('name').value = S.name; save(S); net.update({ name: S.name }); };

// ---- 運の倍率 ----
function luck() {
  let l = 1;
  if ((S.rolls + 1) % 10 === 0) l *= 2;
  if (S.boosts > 0) l *= 3;
  return l;
}

// ---- ガチャ ----
function doRoll() {
  if (cd > 0 || inGame) return;
  const l = luck();
  if (S.boosts > 0) S.boosts--;
  S.rolls++;
  const w = roll(l);
  S.inv.unshift(w);
  if (S.inv.length > 120) {
    // 古くて弱いものから捨てる（装備中は残す）
    const i = S.inv.map((x, k) => [x, k]).reverse().find(([x]) => x.id !== S.equip && x.r === 0);
    if (i) S.inv.splice(i[1], 1); else S.inv.pop();
  }
  if (w.r > S.best) S.best = w.r;
  save(S);
  cd = ROLL_CD;
  showResult(w);
  render();
}
function showResult(w) {
  const r = RARITIES[w.r];
  const card = $('result');
  card.style.setProperty('--c', r.color);
  card.innerHTML = `<div class="rr">${r.name.toUpperCase()}</div><div class="rn">${esc(w.name)}</div><div class="ro">${oneIn(w.r)}</div>`;
  card.classList.remove('pop'); void card.offsetWidth; card.classList.add('pop');
  if (w.r >= 3) {
    const f = $('flash');
    f.style.setProperty('--c', r.color);
    f.innerHTML = `<div>${r.name}</div><small>${esc(w.name)} · ${oneIn(w.r)}</small>`;
    f.hidden = false; f.classList.remove('on'); void f.offsetWidth; f.classList.add('on');
    setTimeout(() => f.hidden = true, w.r >= 5 ? 3200 : 1800);
  }
}
$('rollBtn').onclick = doRoll;
$('autoBtn').onclick = () => { auto = !auto; $('autoBtn').classList.toggle('on', auto); };
addEventListener('keydown', e => { if (!inGame && e.code === 'Space' && document.activeElement.tagName !== 'INPUT') { e.preventDefault(); doRoll(); } });

let lastT = performance.now();
(function tick(now) {
  const dt = (now - lastT) / 1000; lastT = now;
  if (cd > 0) cd = Math.max(0, cd - dt);
  if (auto && cd === 0) doRoll();
  $('rollBtn').disabled = cd > 0;
  $('rollFill').style.width = (1 - cd / ROLL_CD) * 100 + '%';
  requestAnimationFrame(tick);
})(lastT);

// ---- 表示 ----
function render() {
  const l = luck();
  $('luck').textContent = '×' + l;
  $('boostN').textContent = S.boosts;
  $('luckNote').textContent = [(S.rolls + 1) % 10 === 0 ? '10回目ボーナス ×2' : `あと${10 - (S.rolls + 1) % 10}回で ×2`, S.boosts > 0 ? `ブースト ×3（残り ${S.boosts}）` : ''].filter(Boolean).join(' · ');
  $('rolls').textContent = S.rolls.toLocaleString();
  $('best').textContent = RARITIES[S.best].name;
  $('best').style.color = RARITIES[S.best].color;

  $('odds').innerHTML = RARITIES.map(r => `<li style="--c:${r.color}"><span>${r.name}</span><b>1/${Math.max(1, Math.round(r.chance / l)).toLocaleString()}</b></li>`).join('');

  const eq = S.inv.find(w => w.id === S.equip) || S.inv[0];
  S.equip = eq.id;
  const st = stats(eq);
  // ロビー中央の大きな武器カード
  const bar = (label, v, max, txt) => `<div class="hbar"><span>${label}</span><i style="--w:${Math.min(100, v / max * 100)}%"></i><b>${txt}</b></div>`;
  $('lobbyEquip').style.setProperty('--c', RARITIES[eq.r].color);
  $('lobbyEquip').innerHTML = `<div class="hr">${RARITIES[eq.r].name.toUpperCase()}</div><div class="hn">${esc(eq.name)}</div><div class="hc">${TYPES[eq.type].cat}</div>
    <div class="hbars">${bar('威力', st.dmg * st.pellets, 200, st.dmg + (st.pellets > 1 ? '×' + st.pellets : ''))}${bar('連射', st.rate, 20, st.rate)}${st.melee ? bar('間合い', st.range, 4, st.range + 'm') : bar('弾数', st.mag, 120, st.mag)}${bar('移動', st.speed, 1.25, '×' + st.speed)}</div>
    <button class="btn small hgo" data-go="locker">ロッカーで変える</button>`;
  $('equip').style.setProperty('--c', RARITIES[eq.r].color);
  $('equip').innerHTML = `<div class="en">${esc(eq.name)}</div><div class="er">${RARITIES[eq.r].name} · ${TYPES[eq.type].cat}</div>
    <div class="es"><span>威力 ${st.dmg}${st.pellets > 1 ? '×' + st.pellets : ''}</span><span>連射 ${st.rate}/秒</span>${st.melee ? `<span>間合い ${st.range}m</span><span>移動 ×${st.speed}</span>` : `<span>弾 ${st.mag}</span><span>リロード ${st.reload.toFixed(1)}秒</span>`}</div>`;

  const cats = ['すべて', ...new Set(Object.values(TYPES).map(t => t.cat))];
  $('catFilter').innerHTML = cats.map(c => `<button class="${c === cat ? 'on' : ''}" data-cat="${c}">${c}</button>`).join('');
  const sorted = [...S.inv].filter(w => cat === 'すべて' || TYPES[w.type].cat === cat).sort((a, b) => b.r - a.r);
  $('inv').innerHTML = sorted.map(w => `<button class="item${w.id === S.equip ? ' eq' : ''}" data-id="${w.id}" style="--c:${RARITIES[w.r].color}">
    <span class="ic">${esc(TYPES[w.type].name)}</span><b>${esc(w.name)}</b><small>${RARITIES[w.r].name} · ${TYPES[w.type].cat}</small></button>`).join('');
  $('invCount').textContent = `${S.inv.length} / 120`;
}
let cat = 'すべて';
$('catFilter').onclick = e => { const b = e.target.closest('[data-cat]'); if (b) { cat = b.dataset.cat; render(); } };
// タブ切り替え
function showTab(t) {
  for (const b of document.querySelectorAll('.tab')) b.classList.toggle('on', b.dataset.tab === t);
  for (const p of document.querySelectorAll('.page')) p.hidden = p.dataset.page !== t;
}
for (const b of document.querySelectorAll('.tab')) b.onclick = () => showTab(b.dataset.tab);
document.addEventListener('click', e => { const g = e.target.closest('[data-go]'); if (g) showTab(g.dataset.go); });
$('inv').onclick = e => {
  const b = e.target.closest('.item'); if (!b) return;
  S.equip = b.dataset.id; save(S); render(); renderParty(); net.update({ weapon: curWeapon().name, r: curWeapon().r });
};
$('dumpBtn').onclick = () => {
  const n = S.inv.filter(w => w.r <= 1 && w.id !== S.equip).length;
  if (!n || !confirm(`Common と Uncommon を ${n} 個捨てます。よろしいですか？`)) return;
  S.inv = S.inv.filter(w => w.r > 1 || w.id === S.equip); save(S); render();
};
$('slots').onclick = e => { if (e.target.closest('.add')) { if (net.inParty) navigator.clipboard?.writeText(net.code).then(() => $('partyMsg').textContent = 'コードをコピーしました'); else $('createBtn').click(); } };
function curWeapon() { return S.inv.find(w => w.id === S.equip) || S.inv[0]; }

// ---- パーティ ----
function code4() { const c = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789'; return Array.from({ length: 5 }, () => c[Math.floor(Math.random() * c.length)]).join(''); }
async function joinParty(code) {
  $('partyMsg').textContent = '接続中…';
  try {
    await net.join(code, { name: S.name, weapon: curWeapon().name, r: curWeapon().r });
    $('partyMsg').textContent = '';
  } catch (e) {
    $('partyMsg').textContent = '接続できませんでした：' + e.message;
  }
  renderParty();
}
$('createBtn').onclick = () => joinParty(code4());
$('joinBtn').onclick = () => { const c = $('codeIn').value.trim(); if (c) joinParty(c); };
$('leaveBtn').onclick = async () => { await net.leave(); renderParty(); };
$('copyBtn').onclick = () => navigator.clipboard?.writeText(net.code);
for (const b of document.querySelectorAll('[data-mode]')) b.onclick = () => { mode = b.dataset.mode; renderParty(); };
for (const b of document.querySelectorAll('[data-diff]')) b.onclick = () => { diff = b.dataset.diff; localStorage.setItem('luckyshot.diff', diff); renderParty(); };

net.onMembers = renderParty;
function renderParty() {
  const inP = net.inParty;
  $('partyOut').hidden = inP; $('partyIn').hidden = !inP;
  for (const b of document.querySelectorAll('[data-mode]')) b.classList.toggle('on', b.dataset.mode === mode);
  for (const b of document.querySelectorAll('[data-diff]')) b.classList.toggle('on', b.dataset.diff === diff);
  $('diffRow').hidden = mode !== 'bot';
  // ロビーの4人分の枠
  const list = inP ? Object.entries(net.members) : [[net.id, { name: S.name, weapon: curWeapon().name }]];
  $('slots').innerHTML = Array.from({ length: 4 }, (_, i) => {
    const m = list[i];
    if (!m) return `<div class="slot add" title="パーティに招待">＋</div>`;
    return `<div class="slot filled${m[0] === net.id ? ' me' : ''}">${esc(m[1].name)}<small>${esc(m[1].weapon || '')}</small></div>`;
  }).join('');
  if (!inP) { $('startBtn').textContent = 'ソロで出撃'; $('startBtn').disabled = false; return; }
  $('code').textContent = net.code;
  const lead = net.leaderId;
  $('members').innerHTML = Object.entries(net.members).map(([id, m]) => {
    const ok = id === net.id || net.connected(id);
    return `<li><span class="dot ${ok ? 'ok' : ''}"></span>${esc(m.name)}${id === lead ? ' <em>リーダー</em>' : ''}${id === net.id ? ' <em>あなた</em>' : ''}
      <small style="color:${RARITIES[m.r ?? 0].color}">${esc(m.weapon || '')}</small></li>`;
  }).join('');
  $('startBtn').textContent = net.isLeader ? 'パーティで出撃' : 'リーダーの出撃を待っています';
  $('startBtn').disabled = !net.isLeader;
}
$('startBtn').onclick = () => {
  const info = { mode, diff, humans: net.inParty ? Object.keys(net.members).length : 1, seed: Math.floor(Math.random() * 1e9) };
  if (net.inParty) net.startMatch(info); else net.onStart(info);
};
net.onStart = info => {
  if (inGame) return;
  inGame = true; auto = false; $('autoBtn').classList.remove('on');
  $('home').hidden = true;
  startGame({ net, mode: info.mode, diff: info.diff, humans: info.humans, seed: info.seed, weapon: curWeapon(), name: S.name, onEnd });
};

function onEnd(r) {
  inGame = false;
  $('home').hidden = false;
  const gain = r.reason === 'quit' ? 0 : Math.min(20, r.kills + (r.win ? 3 : 0));
  S.boosts += gain; save(S); render();
  const title = r.reason === 'quit' ? '途中で抜けました' : r.mode !== 'pve' ? (r.win ? '優勝！' : '試合終了') : (r.win ? 'クリア！' : `WAVE ${r.wave} で全滅`);
  $('resTitle').textContent = title;
  showTab('lobby');
  $('resBody').innerHTML = `${r.board}<p>${r.kills} キル → ラックブースト <b>+${gain}</b> 回（運 ×3）</p>`;
  $('resModal').hidden = false;
}
$('resClose').onclick = () => $('resModal').hidden = true;

render();
renderParty();
