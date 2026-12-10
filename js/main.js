// Screens, menus, touch pad and the main loop.
import { ROSTER, byId, COMING_SOON } from './characters/index.js';
import { STAGES, stageById } from './stages.js';
import { Game } from './game.js';
import { KeyController, TouchController, MergeController, MAPS, touch, pruneInput, clearInput } from './input.js';
import { AIController, LEVELS } from './ai.js';
import { unlockAudio, sfx, settings, setSound } from './audio.js';
import { store, clamp, pick } from './core.js';
import { drawPuppet, idlePose, winPose, POSES } from './stickman.js';

const $ = (s, r = document) => r.querySelector(s);
const $$ = (s, r = document) => [...r.querySelectorAll(s)];
const cv = $('#cv'), ctx = cv.getContext('2d');
const isTouch = matchMedia('(pointer: coarse)').matches || 'ontouchstart' in window;
// Phones have no keyboard, so 2-player mode can't work there: say so on the button.
if (isTouch && !matchMedia('(any-pointer: fine)').matches) {
  const vs = document.querySelector('[data-mode="versus"] small');
  if (vs) vs.textContent = 'Needs a keyboard';
}
let W = 0, H = 0, DPR = 1;

const S = {
  screen: 'title', mode: 'fight',
  picks: [store.get('p1', 'steve'), store.get('p2', 'goku')],
  lvl: [2, store.get('lvl', 1)],
  stage: store.get('stage', 'random'),
  active: 0, focus: null,
  coins: store.get('coins', 100),
  betSlot: 0, betAmt: 25,
  game: null, attract: null, paused: false, setup: null,
  cheer: [0, 0], resultWinner: null,
};

const MODES = {
  fight: { label: 'Fight', ctrl: ['solo', 'cpu'] },
  watch: { label: 'Watch & bet', ctrl: ['cpu', 'cpu'] },
  versus: { label: '2 players', ctrl: ['p1', 'p2'] },
};
const KEYHINTS = {
  solo: ['J', 'K', 'L', 'U', 'I'], p1: ['F', 'G', 'H', 'R', 'T'], p2: ['Num1', 'Num2', 'Num3', 'Num4', 'Num5'],
};

// ---------- layout ----------
function resize() {
  DPR = Math.min(2, window.devicePixelRatio || 1);
  W = innerWidth; H = innerHeight;
  cv.width = Math.round(W * DPR); cv.height = Math.round(H * DPR);
  const s = clamp(Math.min(W, H) / 430, 0.72, 1.3);
  const top = $('#hud-top');
  top.style.top = `${(8 + 24 + 7.5 + 24) * s + 6}px`;
  document.documentElement.style.setProperty('--ps', clamp(Math.min(W, H) / 410, 0.78, 1.2).toFixed(3));
  const g = S.game || S.attract;
  if (g) g.bottomPad = bottomPad();
}
function bottomPad() {
  const padOn = $('#pad').classList.contains('on');
  if (!padOn) return H * 0.1;
  return W < H ? H * 0.36 : H * 0.16;
}
addEventListener('resize', resize);

// ---------- screens ----------
function show(name) {
  S.screen = name;
  for (const el of $$('.screen')) el.classList.toggle('on', el.id === name || (name === 'pause' && el.id === 'hud'));
  const menus = ['title', 'select', 'bet'];
  if (menus.includes(name) && !S.game) { if (!S.attract) makeAttract(); }
  if (name === 'help') $('#help').classList.add('on');
}

function makeAttract() {
  S.attract = new Game({
    p1: { char: pick(ROSTER), ctrl: new AIController(2) },
    p2: { char: pick(ROSTER), ctrl: new AIController(2) },
    stage: pick(STAGES), silent: true, noHud: true,
    onEnd: () => setTimeout(() => { if (!S.game) makeAttract(); }, 700),
  });
  S.attract.bottomPad = H * 0.1;
}

function setCoins(n) {
  S.coins = Math.max(0, Math.round(n));
  store.set('coins', S.coins);
  for (const el of $$('[data-coins]')) el.textContent = S.coins;
}

function soundLabel() { for (const b of $$('[data-sound]')) b.textContent = settings.sound ? 'Sound on' : 'Sound off'; }

// ---------- title ----------
for (const b of $$('[data-mode]')) b.addEventListener('click', () => { sfx.confirm(); openSelect(b.dataset.mode); });
for (const b of $$('[data-sound]')) b.addEventListener('click', () => { unlockAudio(); setSound(!settings.sound); soundLabel(); sfx.ui(); });
let helpReturn = 'title';
for (const b of $$('[data-help]')) b.addEventListener('click', () => { helpReturn = S.screen; sfx.ui(); $('#help').classList.add('on'); });
$('[data-close]').addEventListener('click', () => { $('#help').classList.remove('on'); sfx.ui(); });
(() => {
  const heads = $$('.keys thead th').map(th => th.textContent);
  for (const tr of $$('.keys tbody tr')) [...tr.cells].forEach((td, i) => { td.dataset.l = heads[i]; });
})();

// ---------- character select ----------
const slotEls = $$('.slot');
const cardCanvas = new Map();

function openSelect(mode) {
  S.mode = mode;
  S.active = 0; S.focus = null;
  $('#sel-mode').textContent = MODES[mode].label;
  $('#start-btn').textContent = mode === 'watch' ? 'To the bets' : 'Fight!';
  renderSelect();
  show('select');
  $('#select').scrollTop = 0;
}
$('[data-back]').addEventListener('click', () => { sfx.ui(); show('title'); });

function buildRoster() {
  const r = $('#roster');
  r.innerHTML = '';
  for (const ch of ROSTER) {
    const b = document.createElement('button');
    b.className = 'card'; b.dataset.id = ch.id;
    b.innerHTML = `<canvas width="180" height="198"></canvas><span class="badges"></span><span></span>`;
    b.lastElementChild.textContent = ch.name;
    b.addEventListener('click', () => pickChar(ch.id));
    r.appendChild(b);
    cardCanvas.set(ch.id, b.querySelector('canvas'));
  }
  const rnd = document.createElement('button');
  rnd.className = 'card'; rnd.dataset.id = 'random';
  rnd.innerHTML = '<canvas width="180" height="198"></canvas><span class="badges"></span><span>Random</span>';
  rnd.addEventListener('click', () => pickChar('random'));
  r.appendChild(rnd);
  cardCanvas.set('random', rnd.querySelector('canvas'));
  for (let i = 0; i < COMING_SOON; i++) {
    const d = document.createElement('div');
    d.className = 'card locked';
    d.innerHTML = '<span class="q">?</span><span>Soon</span>';
    d.addEventListener('click', () => { d.classList.remove('shake'); void d.offsetWidth; d.classList.add('shake'); sfx.lose(); });
    r.appendChild(d);
  }
  drawCards();
}

function drawCards() {
  for (const [id, c] of cardCanvas) {
    const x = c.getContext('2d');
    x.clearRect(0, 0, c.width, c.height);
    if (id === 'random') {
      x.font = '96px Bungee, Impact, sans-serif'; x.textAlign = 'center'; x.textBaseline = 'middle';
      x.fillStyle = '#ffd23f'; x.strokeStyle = '#140708'; x.lineWidth = 8;
      x.strokeText('?', 90, 88); x.fillText('?', 90, 88);
      continue;
    }
    const ch = byId(id);
    drawPuppet(x, ch, ch.stance || POSES.stance, 90, 172, 1, 1.25);
  }
}

function pickChar(id) {
  unlockAudio(); sfx.ui();
  S.picks[S.active] = id;
  store.set(S.active ? 'p2' : 'p1', id);
  S.focus = id === 'random' ? null : id;
  S.cheer[S.active] = 45;
  S.active = 1 - S.active;
  renderSelect();
}

function renderSelect() {
  const mode = MODES[S.mode];
  slotEls.forEach((el, i) => {
    const id = S.picks[i], ch = id === 'random' ? null : byId(id);
    const ctrl = mode.ctrl[i];
    const tag = ctrl === 'cpu' ? `CPU ${i + 1}` : S.mode === 'versus' ? `Player ${i + 1}` : 'You';
    el.classList.toggle('active', S.active === i);
    el.innerHTML = `<canvas width="256" height="320"></canvas><div class="slot-info"><span class="tag"></span><h3></h3><p class="ttl"></p><div class="ratings"></div><div class="lvl"></div></div>`;
    el.querySelector('.tag').textContent = tag;
    el.querySelector('h3').textContent = ch ? ch.name : 'RANDOM';
    el.querySelector('.ttl').textContent = ch ? ch.title : 'Who knows?';
    if (ch) {
      el.querySelector('.ratings').innerHTML = Object.entries(ch.ratings).map(([k, v]) => `<span>${k[0].toUpperCase() + k.slice(1)}</span><i style="--v:${v}"></i>`).join('');
    }
    const lv = el.querySelector('.lvl');
    if (ctrl === 'cpu') {
      lv.innerHTML = LEVELS.map((L, j) => `<button data-l="${j}" class="${S.lvl[i] === j ? 'on' : ''}">${L.name}</button>`).join('');
      for (const b of lv.querySelectorAll('button')) {
        b.addEventListener('click', e => { e.stopPropagation(); S.lvl[i] = +b.dataset.l; if (i === 1) store.set('lvl', S.lvl[1]); sfx.ui(); renderSelect(); });
      }
    }
  });
  $('#pick-hint').innerHTML = `Tap a fighter for <b style="color:var(${S.active ? '--p2' : '--p1'})">${S.mode === 'versus' ? 'Player ' + (S.active + 1) : MODES[S.mode].ctrl[S.active] === 'cpu' ? 'CPU ' + (S.active + 1) : 'you'}</b>`;
  for (const card of $$('#roster .card[data-id]')) {
    const id = card.dataset.id, a = S.picks[0] === id, b = S.picks[1] === id;
    card.classList.toggle('p1', a); card.classList.toggle('p2', b);
    card.querySelector('.badges').innerHTML = (a ? '<i class="b1">P1</i>' : '') + (b ? '<i class="b2">P2</i>' : '');
  }
  renderInfo();
  renderStages();
}

slotEls.forEach((el, i) => el.addEventListener('click', () => { S.active = i; const id = S.picks[i]; S.focus = id === 'random' ? null : id; sfx.ui(); renderSelect(); }));

function renderInfo() {
  const id = S.focus || (S.picks[S.active] !== 'random' ? S.picks[S.active] : S.picks[1 - S.active]);
  const box = $('#info');
  if (id === 'random') { box.innerHTML = '<h4>Random</h4><p class="blurb">A fighter is drawn when the match starts.</p>'; return; }
  const ch = byId(id);
  const slot = S.picks[0] === id ? 0 : S.picks[1] === id ? 1 : S.active;
  const ctrl = MODES[S.mode].ctrl[slot];
  const keys = !isTouch && KEYHINTS[ctrl];
  const rows = [...ch.abilities, ch.ult].map((a, i) => {
    const k = keys ? `<kbd>${keys[i + 1]}</kbd>` : '';
    return `<div class="ab${i === 3 ? ' ult' : ''}"><span class="ic">${a.icon}</span><b>${i === 3 ? 'Ultimate: ' : ''}${a.name}${k}</b><p>${a.desc}</p></div>`;
  }).join('');
  const dn = keys ? (ctrl === 'p2' ? '↓' : 'S') : '', atk = keys ? keys[0] : 'Attack';
  const how = { down: keys ? `${dn} + ${atk}` : 'Stick down + Attack', run: keys ? `${atk} while running` : 'Attack while running', airdown: keys ? `Air: ${dn} + ${atk}` : 'In the air: stick down + Attack' };
  const extra = [...(ch.extras || []).map(e => `<div class="ex"><b>${e.name}</b><kbd>${how[e.input]}</kbd><p>${e.desc}</p></div>`),
    ch.passiveInfo ? `<div class="ex pas"><b>Passive: ${ch.passiveInfo.name}</b><p>${ch.passiveInfo.desc}</p></div>` : ''].join('');
  box.innerHTML = `<h4></h4><p class="blurb"></p><div class="abil">${rows}</div>${extra ? `<div class="exs">${extra}</div>` : ''}`;
  box.querySelector('h4').textContent = `${ch.name}: ${ch.title}`;
  box.querySelector('.blurb').textContent = ch.blurb + (keys ? ` Attack is ${keys[0]}.` : '');
}

function renderStages() {
  const box = $('#stages');
  if (!box.childElementCount) {
    const opts = [{ id: 'random', name: 'Random' }, ...STAGES];
    for (const st of opts) {
      const b = document.createElement('button');
      b.className = 'stg'; b.dataset.id = st.id;
      b.innerHTML = '<canvas width="280" height="148"></canvas><span></span>';
      b.querySelector('span').textContent = st.name;
      b.addEventListener('click', () => { S.stage = st.id; store.set('stage', st.id); sfx.ui(); renderStages(); });
      box.appendChild(b);
      paintStageThumb(b.querySelector('canvas'), st.id === 'random' ? null : st);
    }
  }
  for (const b of box.children) b.classList.toggle('on', b.dataset.id === S.stage);
}

function paintStageThumb(c, st) {
  const x = c.getContext('2d'), w = c.width, h = c.height;
  if (!st) {
    const g = x.createLinearGradient(0, 0, w, h);
    g.addColorStop(0, '#e2402b'); g.addColorStop(1, '#5a0a16');
    x.fillStyle = g; x.fillRect(0, 0, w, h);
    x.font = '70px Bungee, Impact, sans-serif'; x.textAlign = 'center'; x.textBaseline = 'middle';
    x.fillStyle = '#ffd23f'; x.fillText('?', w / 2, h / 2 + 4);
    return;
  }
  const fake = { cam: { x: 900, y: 0, z: w / 1950 }, tick: 0, fx: { add() {} } };
  fake.cam.y = -(h * 0.27) / fake.cam.z;
  st.drawBack(x, fake, w, h);
  x.save();
  x.translate(w / 2, h / 2); x.scale(fake.cam.z, fake.cam.z); x.translate(-fake.cam.x, -fake.cam.y);
  st.drawWorld(x, fake);
  x.restore();
}

$('#start-btn').addEventListener('click', () => {
  unlockAudio(); sfx.confirm();
  const picks = S.picks.map(id => (id === 'random' ? pick(ROSTER).id : id));
  S.setup = { mode: S.mode, picks, ctrl: MODES[S.mode].ctrl, lvl: [...S.lvl], stage: S.stage === 'random' ? pick(STAGES).id : S.stage, bet: null };
  if (S.mode === 'watch') openBet(); else startMatch();
});

// ---------- betting ----------
function openBet() {
  if (S.coins < 10) { setCoins(S.coins + 50); }
  const box = $('#bet-pick');
  box.innerHTML = '';
  S.setup.picks.forEach((id, i) => {
    const ch = byId(id), b = document.createElement('button');
    b.innerHTML = `<canvas width="240" height="240"></canvas><span></span>`;
    b.querySelector('span').textContent = ch.name + (S.setup.picks[0] === S.setup.picks[1] ? ` ${i + 1}` : '');
    b.style.color = i ? 'var(--p2)' : 'var(--p1)';
    b.addEventListener('click', () => { S.betSlot = i; sfx.ui(); renderBet(); });
    box.appendChild(b);
  });
  renderBet();
  show('bet');
}
function renderBet() {
  if (!S.betAll && S.betAmt > S.coins) S.betAmt = Math.min(10, S.coins);
  $$('#bet-pick button').forEach((b, i) => b.classList.toggle('on', S.betSlot === i));
  const am = $('#amounts');
  const opts = [10, 25, 50, 100, 'all'];
  am.innerHTML = opts.map(v => `<button data-v="${v}">${v === 'all' ? 'All in' : v}</button>`).join('');
  for (const b of am.children) {
    const v = b.dataset.v === 'all' ? S.coins : +b.dataset.v;
    b.disabled = v > S.coins || v <= 0;
    b.classList.toggle('on', (b.dataset.v === 'all' && S.betAmt === S.coins && S.betAll) || (!S.betAll && +b.dataset.v === S.betAmt));
    b.addEventListener('click', () => { S.betAll = b.dataset.v === 'all'; S.betAmt = v; sfx.coin(); renderBet(); });
  }
}
$('#bet-skip').addEventListener('click', () => { sfx.ui(); S.setup.bet = null; startMatch(); });
$('#bet-go').addEventListener('click', () => {
  const amt = S.betAll ? S.coins : Math.min(S.betAmt, S.coins);
  if (amt <= 0) { S.setup.bet = null; startMatch(); return; }
  setCoins(S.coins - amt);
  sfx.coin();
  S.setup.bet = { slot: S.betSlot, amount: amt };
  startMatch();
});

// ---------- match ----------
function makeCtrl(kind, lvl) {
  if (kind === 'cpu') return new AIController(lvl);
  if (kind === 'solo') return new MergeController(new KeyController(MAPS.solo), new TouchController());
  if (kind === 'p1') return new MergeController(new KeyController(MAPS.p1), new TouchController());
  return new KeyController(MAPS.p2);
}

function startMatch() {
  const st = S.setup;
  S.attract = null;
  const chars = st.picks.map(byId);
  S.game = new Game({
    p1: { char: chars[0], ctrl: makeCtrl(st.ctrl[0], st.lvl[0]), tag: st.ctrl[0] === 'cpu' ? 'CPU' : st.mode === 'versus' ? 'P1' : 'YOU' },
    p2: { char: chars[1], ctrl: makeCtrl(st.ctrl[1], st.lvl[1]), tag: st.ctrl[1] === 'cpu' ? 'CPU' : 'P2' },
    stage: stageById(st.stage), bet: st.bet,
    onEnd: (w, g) => setTimeout(() => showResult(w, g), 700),
  });
  const humanTouch = isTouch && st.ctrl[0] !== 'cpu';
  $('#pad').classList.toggle('on', humanTouch);
  if (humanTouch) setupPad(chars[0]);
  $('#hud').classList.toggle('watching', st.mode === 'watch');
  S.game.speed = 1; $('#speed-btn').textContent = '1x';
  S.paused = false;
  clearInput();
  show('hud');
  resize();
  const rot = $('#rotate');
  rot.classList.remove('on');
  if (humanTouch && W < H) { void rot.offsetWidth; rot.classList.add('on'); }
}

function setPaused(p) {
  if (!S.game || S.game.ended) return;
  S.paused = p;
  show(p ? 'pause' : 'hud');
  if (!p) clearInput();
}
$('#pause-btn').addEventListener('click', () => { sfx.ui(); setPaused(true); });
$('#speed-btn').addEventListener('click', () => {
  const g = S.game; if (!g) return;
  g.speed = g.speed === 1 ? 2 : g.speed === 2 ? 0.5 : 1;
  $('#speed-btn').textContent = g.speed === 0.5 ? 'Slow-mo' : g.speed + 'x';
  sfx.ui();
});
for (const b of $$('[data-p]')) b.addEventListener('click', () => {
  sfx.ui();
  const a = b.dataset.p;
  if (a === 'resume') setPaused(false);
  if (a === 'restart') { refundBet(); startMatch(); }
  if (a === 'select') { refundBet(); quitGame(); openSelect(S.mode); }
  if (a === 'menu') { refundBet(); quitGame(); show('title'); }
});
function refundBet() { if (S.game?.bet && !S.game.ended) setCoins(S.coins + S.game.bet.amount); }
function quitGame() {
  S.game?.entities.forEach(e => e.end?.());
  S.game = null; S.paused = false;
  $('#pad').classList.remove('on');
}

addEventListener('keydown', e => {
  if (e.code === 'Escape' || e.code === 'KeyP') {
    if (S.screen === 'hud') setPaused(true);
    else if (S.screen === 'pause') setPaused(false);
    else if ($('#help').classList.contains('on')) $('#help').classList.remove('on');
  }
  unlockAudio();
});
document.addEventListener('visibilitychange', () => { if (document.hidden && S.screen === 'hud') setPaused(true); });
addEventListener('pointerdown', unlockAudio, { capture: true });

// ---------- result ----------
function showResult(w, g) {
  if (S.game !== g) return;
  S.resultWinner = w;
  const st = S.setup;
  const you = st.ctrl[0] === 'solo';
  $('#res-kicker').textContent = you ? (w.slot === 0 ? 'Victory' : 'Defeated') : 'Winner';
  const nm = $('#res-name');
  nm.textContent = w.name; nm.style.color = w.color;
  const [a, b] = g.fighters;
  const row = (label, f) => `<tr><td>${label}</td><td>${f(a)}</td><td>${f(b)}</td></tr>`;
  $('#res-stats').innerHTML = `<tr><th></th><th></th><th></th></tr>` +
    row('Hits landed', f => f.stats.hits) + row('Damage dealt', f => Math.round(f.stats.dmg)) + row('Best combo', f => f.stats.maxCombo) + row('Rounds won', f => g.wins[f.slot]);
  const ths = $$('#res-stats th');
  ths[1].textContent = a.name; ths[1].style.color = a.color;
  ths[2].textContent = b.name; ths[2].style.color = b.color;
  const rb = $('#res-bet');
  rb.textContent = '';
  if (g.bet) {
    if (g.bet.slot === w.slot) { setCoins(S.coins + g.bet.amount * 2); rb.textContent = `You won ${g.bet.amount * 2} coins. Bank: ${S.coins}`; sfx.coin(); }
    else { rb.textContent = `You lost ${g.bet.amount} coins. Bank: ${S.coins}`; sfx.lose(); }
  } else if (you) {
    rb.textContent = w.slot === 0 ? 'The CPU never stood a chance.' : 'Rematch? The CPU is getting cocky.';
  }
  $('#pad').classList.remove('on');
  show('result');
}
$('#rematch').addEventListener('click', () => {
  sfx.confirm();
  quitGame();
  if (S.setup.mode === 'watch') { S.setup.bet = null; openBet(); } else startMatch();
});
$('#change').addEventListener('click', () => { sfx.ui(); quitGame(); openSelect(S.setup.mode); });
$('#to-menu').addEventListener('click', () => { sfx.ui(); quitGame(); show('title'); });

// ---------- touch pad ----------
function setupPad(ch) {
  const btns = { a1: ch.abilities[0], a2: ch.abilities[1], a3: ch.abilities[2], ult: ch.ult };
  for (const [k, a] of Object.entries(btns)) {
    const b = $(`.pb[data-act="${k}"]`);
    b.innerHTML = a.icon;
    b.setAttribute('aria-label', a.name);
  }
}
for (const b of $$('.pb')) {
  const act = b.dataset.act;
  b.addEventListener('pointerdown', e => {
    e.preventDefault();
    try { b.setPointerCapture(e.pointerId); } catch { /* ignore */ }
    touch.held[act] = true; touch.pending.set(act, performance.now()); touch.tick = 0;
    b.classList.add('down');
  });
  const up = () => { touch.held[act] = false; b.classList.remove('down'); };
  b.addEventListener('pointerup', up); b.addEventListener('pointercancel', up); b.addEventListener('lostpointercapture', up);
  b.addEventListener('contextmenu', e => e.preventDefault());
}
(() => {
  const zone = $('#stick-zone'), base = $('#stick-base'), knob = $('#stick-knob');
  let id = null, ox = 0, oy = 0, flicked = false;
  const R = 52;
  zone.addEventListener('pointerdown', e => {
    if (id !== null) return;
    id = e.pointerId;
    try { zone.setPointerCapture(id); } catch { /* ignore */ }
    const r = zone.getBoundingClientRect();
    ox = e.clientX; oy = e.clientY;
    base.classList.add('live');
    base.style.left = `${ox - r.left}px`; base.style.top = `${oy - r.top}px`; base.style.bottom = 'auto';
  });
  zone.addEventListener('pointermove', e => {
    if (e.pointerId !== id) return;
    let dx = e.clientX - ox, dy = e.clientY - oy;
    const d = Math.hypot(dx, dy);
    if (d > R) { dx *= R / d; dy *= R / d; }
    touch.ax = dx / R; touch.ay = dy / R;
    knob.style.transform = `translate(${dx}px, ${dy}px)`;
    if (touch.ay < -0.75 && !flicked) { flicked = true; touch.pending.set('jump', performance.now()); }
    if (touch.ay > -0.4) flicked = false;
  });
  const end = e => {
    if (e.pointerId !== id) return;
    id = null; touch.ax = 0; touch.ay = 0; flicked = false;
    knob.style.transform = '';
    base.classList.remove('live'); base.style.left = ''; base.style.top = ''; base.style.bottom = '';
  };
  zone.addEventListener('pointerup', end); zone.addEventListener('pointercancel', end);
})();

function updatePad(g) {
  if (!$('#pad').classList.contains('on')) return;
  const f = g.fighters[0];
  ['a1', 'a2', 'a3'].forEach((k, i) => $(`.pb[data-act="${k}"]`).style.setProperty('--cd', (f.cd[i] / f.cdMax[i]).toFixed(3)));
  const u = $('.pb.ult');
  u.style.setProperty('--e', (f.energy / 100).toFixed(3));
  u.classList.toggle('ready', f.energy >= 100);
}

// ---------- previews ----------
function drawPreviews(t) {
  if (S.screen === 'select') {
    slotEls.forEach((el, i) => {
      const c = el.querySelector('canvas'); if (!c) return;
      const x = c.getContext('2d'), id = S.picks[i];
      x.clearRect(0, 0, c.width, c.height);
      const col = i ? '#ff5c7a' : '#3fd0ff';
      const g = x.createRadialGradient(128, 200, 10, 128, 200, 150);
      g.addColorStop(0, col + '55'); g.addColorStop(1, col + '00');
      x.fillStyle = g; x.fillRect(0, 0, c.width, c.height);
      x.fillStyle = 'rgba(0,0,0,.35)'; x.beginPath(); x.ellipse(128, 296, 60, 10, 0, 0, 7); x.fill();
      if (id === 'random') {
        x.font = '120px Bungee, Impact, sans-serif'; x.textAlign = 'center'; x.textBaseline = 'middle';
        x.fillStyle = '#ffd23f'; x.fillText('?', 128, 170);
        return;
      }
      const ch = byId(id);
      const cheer = S.cheer[i] > 0;
      if (cheer) S.cheer[i]--;
      const p = cheer ? winPose(t * 0.06) : idlePose(t * 0.06, ch.stance || POSES.stance);
      drawPuppet(x, ch, p, 128, 296, i ? -1 : 1, 2);
    });
  } else if (S.screen === 'bet') {
    $$('#bet-pick canvas').forEach((c, i) => {
      const x = c.getContext('2d'), ch = byId(S.setup.picks[i]);
      x.clearRect(0, 0, c.width, c.height);
      const on = S.betSlot === i;
      drawPuppet(x, ch, on ? winPose(t * 0.06) : idlePose(t * 0.06, ch.stance || POSES.stance), 120, 228, i ? -1 : 1, 1.7);
    });
  } else if (S.screen === 'result' && S.resultWinner) {
    const c = $('#res-cv'), x = c.getContext('2d'), f = S.resultWinner;
    x.clearRect(0, 0, c.width, c.height);
    drawPuppet(x, f.ch, winPose(t * 0.06), 180, 292, 1, 1.6, { state: 'win', ssj: f.ssj, blue: f.blue, ui: f.ui, gear: f.gear, kyuubi: f.kyuubi });
  }
}

// ---------- loop ----------
let last = performance.now();
function frame(now) {
  const dt = Math.min(0.1, (now - last) / 1000);
  last = now;
  const g = S.game || S.attract;
  if (g) {
    g.bottomPad = bottomPad();
    if (!(S.game && (S.paused || S.screen === 'result'))) g.advance(dt);
    g.render(ctx, W, H, DPR);
    if (S.game) updatePad(S.game);
  }
  drawPreviews(now);
  pruneInput(now);
  requestAnimationFrame(frame);
}

resize();
setCoins(S.coins);
soundLabel();
buildRoster();
renderSelect();
show('title');
requestAnimationFrame(frame);
if (document.fonts?.ready) document.fonts.ready.then(() => { drawCards(); });
window.BOTD = S;
