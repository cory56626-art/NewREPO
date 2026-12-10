// STEVE: blocky miner. Long sword reach, TNT, block walls, bow, and anvils from the sky.
import { POSES, pose, seq } from '../stickman.js';
import { TNT, Arrow, Block, Anvil } from '../entities.js';
import { clamp, rand, TAU } from '../core.js';

const look = {
  outline: '#15110f', torso: '#1fa5a8', uarm: '#1fa5a8', larm: '#c48a5c',
  thigh: '#3949b4', shin: '#2f3d99', skin: '#c48a5c', hair: '#4b2e1b',
};

const ST = pose(POSES.stance, { fu: 0.5, fl: 1.9 });
const P = o => pose(ST, o);

function drawHead(ctx, J, f, o) {
  ctx.save();
  ctx.translate(J.head.x, J.head.y); ctx.rotate(J.rot); ctx.scale(J.facing, 1);
  const h = 13;
  ctx.fillStyle = o.flash ? '#fff' : look.outline; ctx.fillRect(-h - 2.5, -h - 2.5, 2 * h + 5, 2 * h + 5);
  ctx.fillStyle = look.skin; ctx.fillRect(-h, -h, 2 * h, 2 * h);
  ctx.fillStyle = look.hair; ctx.fillRect(-h, -h, 2 * h, 7); ctx.fillRect(-h, -h, 7, 15);
  const hurt = f.state === 'hitstun';
  if (o.dead) {
    ctx.strokeStyle = '#1b1030'; ctx.lineWidth = 2.2;
    for (const ex of [3, 9]) { ctx.beginPath(); ctx.moveTo(ex - 2.5, -4); ctx.lineTo(ex + 2.5, 1); ctx.moveTo(ex + 2.5, -4); ctx.lineTo(ex - 2.5, 1); ctx.stroke(); }
  } else if (hurt) {
    ctx.fillStyle = '#1b1030'; ctx.fillRect(0, -2, 6, 2); ctx.fillRect(8, -2, 4, 2);
  } else {
    ctx.fillStyle = '#fff'; ctx.fillRect(0, -4, 3.5, 4); ctx.fillRect(8, -4, 3.5, 4);
    ctx.fillStyle = '#4a3fb0'; ctx.fillRect(3.5, -4, 3, 4); ctx.fillRect(11.5, -4, 1.5, 4);
  }
  ctx.fillStyle = '#9c6a44'; ctx.fillRect(5, 1, 4, 3);
  ctx.fillStyle = '#6b4430'; ctx.fillRect(1, 6, 11, 3);
  if (f.state === 'win' || o.dead) { ctx.fillStyle = '#2b160c'; ctx.fillRect(3, 6, 7, 4); }
  ctx.restore();
}

function drawSword(ctx, J) {
  const a = Math.atan2(J.fh.y - J.fe.y, J.fh.x - J.fe.x) - 0.55 * J.facing;
  ctx.save();
  ctx.translate(J.fh.x, J.fh.y); ctx.rotate(a);
  ctx.fillStyle = '#120c08';
  ctx.fillRect(-9, -4, 14, 8); ctx.fillRect(3, -10, 7, 20); ctx.fillRect(8, -5.5, 38, 11);
  ctx.beginPath(); ctx.moveTo(45, -5.5); ctx.lineTo(53, 0); ctx.lineTo(45, 5.5); ctx.fill();
  ctx.fillStyle = '#7a5130'; ctx.fillRect(-7, -2, 11, 4);
  ctx.fillStyle = '#2c2f38'; ctx.fillRect(5, -8, 3, 16);
  ctx.fillStyle = '#4fe3d7'; ctx.fillRect(10, -3.5, 35, 7);
  ctx.beginPath(); ctx.moveTo(44, -3.5); ctx.lineTo(50, 0); ctx.lineTo(44, 3.5); ctx.fill();
  ctx.fillStyle = '#c7fff9'; ctx.fillRect(10, -3.5, 34, 2.5);
  ctx.fillStyle = '#23a89e'; ctx.fillRect(10, 1.5, 34, 2);
  ctx.restore();
}

function drawBow(ctx, J) {
  const a = Math.atan2(J.fh.y - J.fe.y, J.fh.x - J.fe.x);
  ctx.save();
  ctx.translate(J.fh.x, J.fh.y); ctx.rotate(a);
  const tipA = { x: -6, y: -30 }, tipB = { x: -6, y: 30 };
  ctx.lineCap = 'round';
  ctx.strokeStyle = '#120c08'; ctx.lineWidth = 7;
  ctx.beginPath(); ctx.moveTo(tipA.x, tipA.y); ctx.quadraticCurveTo(16, 0, tipB.x, tipB.y); ctx.stroke();
  ctx.strokeStyle = '#8c5d33'; ctx.lineWidth = 3.5;
  ctx.beginPath(); ctx.moveTo(tipA.x, tipA.y); ctx.quadraticCurveTo(16, 0, tipB.x, tipB.y); ctx.stroke();
  ctx.restore();
  // string to the drawing hand
  const ca = Math.cos(a), sa = Math.sin(a);
  const w = (p) => ({ x: J.fh.x + p.x * ca - p.y * sa, y: J.fh.y + p.x * sa + p.y * ca });
  const A = w(tipA), B = w(tipB);
  ctx.strokeStyle = '#efe9dc'; ctx.lineWidth = 1.5;
  ctx.beginPath(); ctx.moveTo(A.x, A.y); ctx.lineTo(J.bh.x, J.bh.y); ctx.lineTo(B.x, B.y); ctx.stroke();
}

function drawHeldTNT(ctx, J) {
  ctx.save();
  ctx.translate(J.fh.x, J.fh.y - 8);
  ctx.fillStyle = '#1a0a08'; ctx.fillRect(-11, -11, 22, 22);
  ctx.fillStyle = '#d8322b'; ctx.fillRect(-9, -9, 18, 18);
  ctx.fillStyle = '#f4efe6'; ctx.fillRect(-9, -3, 18, 6);
  ctx.fillStyle = '#ffd23f'; ctx.beginPath(); ctx.arc(2, -14, 3, 0, TAU); ctx.fill();
  ctx.restore();
}

function drawHeld(ctx, J, f) {
  if (f.held === 'sword') drawSword(ctx, J);
  else if (f.held === 'bow') drawBow(ctx, J);
  else if (f.held === 'tnt') drawHeldTNT(ctx, J);
}

// Aim a shot at the opponent's chest, allowing for gravity drop.
function aimAt(f, speed, grav, lim = [-0.7, 0.45]) {
  const o = f.opp;
  if (!o || !o.alive) return -0.05;
  const dx = Math.abs(o.x - f.x), dy = (o.y - 60) - (f.y - 78);
  const T = dx / speed, drop = 0.5 * grav * T * T;
  return clamp(Math.atan2(dy - drop, dx), lim[0], lim[1]);
}

function placeWall(f, g) {
  if (!f.onGround) {
    const top = Math.min(f.y, -40);
    g.addBlock(new Block(g, f, f.x - 20, top));
    f.y = top; f.vy = 0; f.onGround = true; f.jumps = 2;
    g.popup('NERD POLE!', f.color);
    g.play('thunk');
    return;
  }
  const bx = f.x + f.facing * 58 - 20;
  const o = f.opp;
  for (let i = 1; i <= 3; i++) {
    const R = { x: bx, y: f.y - 40 * i, w: 40, h: 40 };
    if (o && o.alive && R.x < o.x + 15 && R.x + 40 > o.x - 15 && R.y < o.y && R.y + 40 > o.y - o.h) continue;
    if (g.blocks.some(b => Math.abs(b.x - R.x) < 30 && Math.abs(b.y - R.y) < 30)) continue;
    g.addBlock(new Block(g, f, R.x, R.y));
  }
  g.play('thunk');
}

const moves = {
  s1: {
    frames: 22, chain: 11, next: 's2', lunge: [3, 9, 3.5], sfx: 'swing', sfxAt: 6,
    pose: seq([[0, ST], [0.3, P({ lean: -0.05, fu: 2.9, fl: 3.3, bu: 0.2, bl: 1.2 })], [0.45, P({ lean: 0.35, fu: 1.1, fl: 0.7, bu: -0.3, bl: 0.6 })], [0.7, P({ lean: 0.3, fu: 1.0, fl: 0.6, bu: -0.3, bl: 0.6 })], [1, ST]]),
    hits: [{ from: 8, to: 11, x: 5, y: -112, w: 84, h: 100, dmg: 7, kb: [3, -3], stun: 18 }],
  },
  s2: {
    frames: 24, chain: 12, next: 's3', lunge: [2, 8, 3], sfx: 'swing', sfxAt: 6,
    pose: seq([[0, P({ lean: 0.3, fu: 1.0, fl: 0.6 })], [0.25, P({ lean: 0.25, fu: 0.2, fl: 0.0 })], [0.5, P({ lean: -0.12, fu: 2.6, fl: 2.95 })], [0.7, P({ lean: -0.1, fu: 2.5, fl: 2.9 })], [1, ST]]),
    hits: [{ from: 7, to: 11, x: 0, y: -145, w: 82, h: 125, dmg: 7, kb: [2.5, -7.5], stun: 22 }],
  },
  s3: {
    frames: 34, lunge: [3, 12, 4], sfx: 'swing', sfxAt: 12,
    start(f) { if (f.onGround) f.vy = -7; f.onGround = false; },
    pose: seq([[0, P({ lean: -0.1, fu: 2.6, fl: 2.9 })], [0.32, P({ lean: -0.2, fu: 3.1, fl: 3.7, ftu: 0.9, ftl: -0.1, btu: 0.1, btl: -0.8 })], [0.46, P({ lean: 0.55, head: 0.2, fu: 1.0, fl: 0.45, ftu: 0.65, ftl: 0.1, btu: -0.55, btl: -0.6 })], [0.75, P({ lean: 0.5, fu: 0.95, fl: 0.4, ftu: 0.65, ftl: 0.1, btu: -0.55, btl: -0.6 })], [1, ST]]),
    frame(f, g, m, fr) {
      if (fr === 15) { g.fx.dust(f.x + f.facing * 70, f.y, 10); g.shake(5); g.fx.debris(f.x + f.facing * 70, f.y - 4, ['#8a5a32', '#5dbb3f'], 5); }
    },
    hits: [{ from: 14, to: 18, x: 0, y: -115, w: 108, h: 118, dmg: 12, kb: [9, -9], stun: 34, stop: 8, heavy: true, sfx: 'heavy' }],
  },
  air: {
    frames: 26, endOnLand: true, drift: true, grav: 0.6, sfx: 'swing', sfxAt: 3,
    pose: (t) => pose(POSES.tuck, { fu: 1.7, fl: 1.5, spin: t < 0.75 ? (t / 0.75) * TAU : 0 }),
    snap: 0.7,
    hits: [{ from: 3, to: 18, x: -64, y: -128, w: 128, h: 132, dmg: 8, kb: [5, -5], stun: 20 }],
  },
  tnt: {
    frames: 24, held: 'tnt',
    pose: seq([[0, ST], [0.4, P({ lean: -0.15, fu: 2.6, fl: 3.5 })], [0.55, P({ lean: 0.3, fu: 1.4, fl: 1.3 })], [1, ST]]),
    frame(f, g, m, fr) {
      if (fr === 12) {
        const h = f.J.fh;
        g.spawn(new TNT(g, f, h.x, Math.min(h.y, f.y - 30), f.facing * 7.5 + f.vx * 0.4, -9));
        f.held = null;
        g.play('swing');
      }
    },
  },
  wall: {
    frames: 20,
    pose: seq([[0, ST], [0.35, P({ lean: 0.45, fu: 1.25, fl: 1.0, ftu: 0.8, ftl: -0.2, btu: -0.1, btl: -0.8 })], [0.7, P({ lean: 0.4, fu: 1.2, fl: 1.0, ftu: 0.8, ftl: -0.2, btu: -0.1, btl: -0.8 })], [1, ST]]),
    frame(f, g, m, fr) { if (fr === 7) placeWall(f, g); },
  },
  bow: {
    frames: 30, held: 'bow',
    start(f, g, m) { m.data.aim = aimAt(f, 19, 0.16); },
    pose: (t, f, m) => {
      const a = Math.PI / 2 - m.data.aim;
      const draw = t < 0.6 ? Math.min(1, t / 0.4) : 0;
      return P({ lean: 0.02, head: -m.data.aim * 0.5, fu: a, fl: a, bu: -1.1 - draw * 0.4, bl: lerpN(1.2, 1.85, draw) });
    },
    frame(f, g, m, fr) {
      if (fr === 18) {
        const h = f.J.fh, a = m.data.aim;
        g.spawn(new Arrow(g, f, h.x + f.facing * 6, h.y, Math.cos(a) * 19 * f.facing, Math.sin(a) * 19));
        g.play('bow');
      }
    },
  },
  ult: {
    frames: 58,
    pose: seq([[0, ST], [0.2, P({ lean: -0.15, head: -0.35, fu: 3.0, fl: 3.15, bu: 0.3, bl: 0.9, ftu: 0.4, btu: -0.4 })], [0.85, P({ lean: -0.15, head: -0.35, fu: 3.05, fl: 3.2, bu: 0.3, bl: 0.9, ftu: 0.4, btu: -0.4 })], [1, ST]]),
    frame(f, g, m, fr) {
      if (fr === 12) {
        g.fx.ring(f.J.fh.x, f.J.fh.y, '#ffd23f', 60, 18, 5);
        // On them first, then boxing them in from both sides.
        const pattern = [0, -115, 115, 0, -210, 210, -55, 55];
        pattern.forEach((off, i) => {
          g.after(i * 9, () => {
            const o = f.opp;
            if (!o || g.phase !== 'fight') return;
            const lead = o.vx * 18;
            g.spawn(new Anvil(g, f, clamp(o.x + lead + off + rand(-20, 20), 40, g.stage.w - 40)));
          });
        });
      }
    },
  },
};

function lerpN(a, b, t) { return a + (b - a) * t; }

const svg = (body) => `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 32 32">${body}</svg>`;

export default {
  id: 'steve', name: 'STEVE', title: 'The Blocky Brawler',
  blurb: 'Slow, sturdy and full of tricks. Out-reaches everyone with a diamond sword and builds his way out of trouble.',
  color: '#2ee6d6', look, held: 'sword', maxJumps: 2, range: 92,
  stance: ST,
  stats: { hp: 122, speed: 5.3, jump: 13.2, weight: 1.12 },
  ratings: { power: 4, speed: 2, range: 5, defense: 4 },
  combo: 's1', air: 'air', moves, drawHead, drawHeld,
  abilities: [
    { name: 'TNT Toss', desc: 'Lobs lit TNT that bounces, then blows up everything nearby, Steve included.', cd: 330, move: 'tnt',
      icon: svg('<rect x="5" y="8" width="22" height="20" fill="#d8322b" stroke="#120c08" stroke-width="2"/><rect x="5" y="14" width="22" height="7" fill="#f4efe6"/><path d="M16 8 Q19 5 17 2" stroke="#120c08" stroke-width="2" fill="none"/><circle cx="17" cy="2.5" r="2.2" fill="#ffd23f"/>') },
    { name: 'Block Wall', desc: 'Drops a three-block wall in front. In mid-air it builds a block under his feet instead.', cd: 420, move: 'wall',
      icon: svg('<g stroke="#120c08" stroke-width="1.6"><rect x="3" y="17" width="13" height="13" fill="#8a5a32"/><rect x="16" y="17" width="13" height="13" fill="#8a5a32"/><rect x="9.5" y="4" width="13" height="13" fill="#8a5a32"/></g><rect x="3.8" y="17.8" width="11.4" height="3.4" fill="#5dbb3f"/><rect x="16.8" y="17.8" width="11.4" height="3.4" fill="#5dbb3f"/><rect x="10.3" y="4.8" width="11.4" height="3.4" fill="#5dbb3f"/>') },
    { name: 'Bow Shot', desc: 'Quick auto-aimed arrow. Sticks in the ground, chips blocks, pops TNT.', cd: 150, move: 'bow',
      icon: svg('<path d="M9 3 Q25 16 9 29" fill="none" stroke="#8c5d33" stroke-width="3"/><path d="M9 3 L9 29" stroke="#efe9dc" stroke-width="1.2"/><path d="M4 16 H28" stroke="#120c08" stroke-width="2"/><path d="M28 16 l-5 -3 v6z" fill="#cfd3da" stroke="#120c08"/>') },
  ],
  ult: { name: 'Anvil Rain', call: 'Anvil rain!', desc: 'Eight anvils crash down around the opponent, boxing them in. Each landing sends out a shockwave. Watch the red shadows and run.', move: 'ult',
    icon: svg('<path d="M3 9 H29 V13 L22 15 L21 21 L25 24 V27 H7 V24 L11 21 L10 15 L1 12z" fill="#5d626d" stroke="#120c08" stroke-width="1.6"/><path d="M8 3 v4 M16 1 v5 M24 3 v4" stroke="#ff3b3b" stroke-width="2"/>') },
  ai(f, o, g) {
    const dx = Math.abs(o.x - f.x), dy = o.y - f.y;
    if (f.cd[2] <= 0 && dx > 230 && Math.abs(dy) < 220 && Math.random() < 0.55) return 'a3';
    if (f.cd[0] <= 0 && dx > 150 && dx < 560 && Math.random() < 0.4) return 'a1';
    if (f.cd[1] <= 0 && dx > 100 && dx < 320 && (o.state === 'move' || g.incoming(f)) && Math.random() < 0.4) return 'a2';
    return null;
  },
  ultOk(f, o) { return o.alive; },
};

