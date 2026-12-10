// GOKU: fast martial artist. Short reach, long combos, ki blasts, teleports,
// a Super Saiyan power-up and the Kamehameha (which can clash with another one).
import { POSES, pose, seq } from '../stickman.js';
import { KiBlast, Beam } from '../entities.js';
import { clamp, rand, TAU } from '../core.js';

const look = {
  outline: '#160f0c', torso: '#ff7a1a', uarm: '#f2c094', larm: '#f2c094',
  thigh: '#ff7a1a', shin: '#ff7a1a', skin: '#f2c094', band: '#1f4fd1',
};

const ST = pose(POSES.stance, { lean: 0.15, fu: 0.6, fl: 2.2, bu: 0.3, bl: 2.0 });
const P = o => pose(ST, o);

const HAIR = [[11, -2], [8, -8], [14, -13], [6, -12], [5, -22], [-1, -13], [-6, -24], [-7, -12], [-17, -19], [-12, -6], [-21, -6], [-12, 1], [-17, 8], [-9, 6], [-6, 2]];
const HAIR_SSJ = [[11, -3], [9, -9], [15, -18], [6, -14], [7, -29], [-1, -16], [-4, -32], [-7, -15], [-15, -28], [-12, -10], [-23, -15], [-13, -2], [-20, 5], [-9, 4], [-6, 2]];

function drawHead(ctx, J, f, o) {
  const ssj = f.ssj > 0;
  ctx.save();
  ctx.translate(J.head.x, J.head.y); ctx.rotate(J.rot); ctx.scale(J.facing, 1);
  ctx.fillStyle = o.flash ? '#fff' : look.outline;
  ctx.beginPath(); ctx.arc(0, 0, 14.5, 0, TAU); ctx.fill();
  ctx.fillStyle = look.skin;
  ctx.beginPath(); ctx.arc(0, 0, 12, 0, TAU); ctx.fill();
  const hair = ssj ? HAIR_SSJ : HAIR;
  if (ssj) { ctx.shadowColor = '#ffe14d'; ctx.shadowBlur = 14; }
  ctx.fillStyle = ssj ? '#ffd83d' : '#14141c';
  ctx.strokeStyle = look.outline; ctx.lineWidth = 2.5; ctx.lineJoin = 'round';
  ctx.beginPath(); hair.forEach(([x, y], i) => (i ? ctx.lineTo(x, y) : ctx.moveTo(x, y))); ctx.closePath();
  ctx.stroke(); ctx.fill();
  ctx.shadowBlur = 0;
  if (o.dead) {
    ctx.strokeStyle = '#160f0c'; ctx.lineWidth = 2;
    ctx.beginPath(); ctx.moveTo(3, -3); ctx.lineTo(8, 2); ctx.moveTo(8, -3); ctx.lineTo(3, 2); ctx.stroke();
  } else if (f.state === 'hitstun') {
    ctx.strokeStyle = '#160f0c'; ctx.lineWidth = 2;
    ctx.beginPath(); ctx.moveTo(3, -1); ctx.lineTo(9, -1); ctx.stroke();
  } else {
    ctx.fillStyle = ssj ? '#19b59b' : '#160f0c';
    ctx.fillRect(5, -3, 3, 4.5);
    if (ssj) { ctx.strokeStyle = '#160f0c'; ctx.lineWidth = 1; ctx.strokeRect(5, -3, 3, 4.5); }
    ctx.strokeStyle = '#160f0c'; ctx.lineWidth = 2;
    ctx.beginPath(); ctx.moveTo(2, ssj ? -7 : -6); ctx.lineTo(10, -4.5); ctx.stroke();
  }
  ctx.strokeStyle = '#7a3b22'; ctx.lineWidth = 1.6;
  ctx.beginPath();
  if (f.state === 'win') { ctx.arc(6.5, 5, 3, 0, Math.PI); } else { ctx.moveTo(4.5, 6.5); ctx.lineTo(9, 6); }
  ctx.stroke();
  ctx.restore();
}

const along = (a, b, t) => ({ x: a.x + (b.x - a.x) * t, y: a.y + (b.y - a.y) * t });
function band(ctx, a, b, t0, t1, w) {
  const p = along(a, b, t0), q = along(a, b, t1);
  ctx.strokeStyle = look.outline; ctx.lineWidth = w + 4.5;
  ctx.beginPath(); ctx.moveTo(p.x, p.y); ctx.lineTo(q.x, q.y); ctx.stroke();
  ctx.strokeStyle = look.band; ctx.lineWidth = w + 1;
  ctx.beginPath(); ctx.moveTo(p.x, p.y); ctx.lineTo(q.x, q.y); ctx.stroke();
}

function deco(ctx, J, f, layer, o) {
  if (o.flash) return;
  if (layer === 'back') { band(ctx, J.bk, J.bf, 0.62, 1, 6); band(ctx, J.be, J.bh, 0.6, 0.9, 6); }
  else if (layer === 'body') { band(ctx, J.fk, J.ff, 0.62, 1, 6); band(ctx, J.hip, J.neck, 0.02, 0.17, 7); }
  else if (layer === 'front') {
    band(ctx, J.fe, J.fh, 0.6, 0.9, 6);
    const m = f.move;
    if (m && m.id === 'ult' && m.frame < 46) {
      const c = along(J.fh, J.bh, 0.5), r = 4 + m.frame * 0.34;
      const g = ctx.createRadialGradient(c.x, c.y, 0, c.x, c.y, r * 2.2);
      g.addColorStop(0, '#fff'); g.addColorStop(0.35, 'rgba(120,210,255,.95)'); g.addColorStop(1, 'rgba(60,150,255,0)');
      ctx.fillStyle = g; ctx.beginPath(); ctx.arc(c.x, c.y, r * 2.2, 0, TAU); ctx.fill();
    }
  }
}

function aimAt(f, lim) {
  const o = f.opp;
  if (!o || !o.alive) return 0;
  return clamp(Math.atan2((o.y - 62) - (f.y - 82), Math.abs(o.x - f.x) || 1), -lim, lim);
}

function teleportBehind(f, g) {
  const o = f.opp;
  let tx = f.x, ty = f.y;
  if (o && o.alive) {
    tx = o.x - o.facing * 75;
    if (tx < 30 || tx > g.stage.w - 30) tx = o.x + o.facing * 75;
    ty = Math.min(o.y, 0);
  }
  f.x = clamp(tx, 20, g.stage.w - 20); f.y = ty; f.vx = 0; f.vy = ty < 0 ? -2 : 0;
  f.onGround = ty >= 0;
  f.hidden = false;
  f.faceOpp();
  g.fx.burst(f.x, f.y - 60, '#e9fbff', 10, 5, 4, 16);
  g.play('teleport');
}

const moves = {
  g1: {
    frames: 15, chain: 8, next: 'g2', lunge: [1, 5, 2.5], sfx: 'swing', sfxAt: 3,
    pose: seq([[0, ST], [0.3, P({ lean: 0.28, fu: 1.57, fl: 1.57, bu: 0.2, bl: 2.1 })], [0.55, P({ lean: 0.26, fu: 1.5, fl: 1.55, bu: 0.2, bl: 2.1 })], [1, ST]]),
    hits: [{ from: 4, to: 7, x: 10, y: -102, w: 56, h: 32, dmg: 5, kb: [1.8, -1.2], stun: 16, stop: 3 }],
  },
  g2: {
    frames: 15, chain: 8, next: 'g3', lunge: [1, 5, 3], sfx: 'swing', sfxAt: 3,
    pose: seq([[0, P({ lean: 0.26, fu: 1.5, fl: 1.55 })], [0.3, P({ lean: 0.36, bu: 1.6, bl: 1.55, fu: 0.4, fl: 2.4 })], [0.55, P({ lean: 0.34, bu: 1.55, bl: 1.5, fu: 0.4, fl: 2.4 })], [1, ST]]),
    hits: [{ from: 4, to: 7, x: 10, y: -102, w: 58, h: 32, dmg: 5, kb: [2, -1.5], stun: 16, stop: 3 }],
  },
  g3: {
    frames: 21, chain: 12, next: 'g4', lunge: [3, 7, 3], sfx: 'swing', sfxAt: 5,
    pose: seq([[0, ST], [0.35, P({ lean: -0.25, ftu: 1.65, ftl: 1.55, btu: -0.15, btl: -0.1, fu: 1.0, fl: 2.0, bu: -0.4, bl: 0.2 })], [0.6, P({ lean: -0.22, ftu: 1.6, ftl: 1.5, btu: -0.15, btl: -0.1, fu: 1.0, fl: 2.0, bu: -0.4, bl: 0.2 })], [1, ST]]),
    hits: [{ from: 6, to: 9, x: 8, y: -95, w: 72, h: 46, dmg: 7, kb: [4, -4], stun: 20 }],
  },
  g4: {
    frames: 30, sfx: 'swing', sfxAt: 5,
    start(f) { if (f.onGround) { f.vy = -8; f.onGround = false; } },
    pose: seq([[0, ST], [0.18, P({ lean: 0.3, ftu: 0.9, ftl: -0.3, btu: 0.1, btl: -0.9 })], [0.42, P({ lean: -0.3, head: -0.2, ftu: 2.8, ftl: 3.0, btu: -0.2, btl: -0.4, fu: 0.5, fl: 1.0, bu: -0.5, bl: 0 })], [0.7, P({ lean: -0.2, ftu: 2.4, ftl: 2.6, btu: -0.2, btl: -0.4, fu: 0.5, fl: 1.0, bu: -0.5, bl: 0 })], [1, POSES.fall]]),
    hits: [{ from: 6, to: 13, x: -5, y: -165, w: 66, h: 130, dmg: 10, kb: [5, -12], stun: 34, stop: 7, heavy: true, sfx: 'heavy' }],
  },
  air: {
    frames: 24, endOnLand: true, sfx: 'swing', sfxAt: 3,
    gravFn: fr => (fr < 18 ? 0 : 1),
    start(f) { f.vx = f.facing * 10; f.vy = 5.5; },
    pose: seq([[0, POSES.jump], [0.15, P({ lean: 0.4, ftu: 1.1, ftl: 1.15, btu: 0.9, btl: -0.7, fu: 1.8, fl: 2.4, bu: -0.6, bl: -0.2 })], [0.8, P({ lean: 0.4, ftu: 1.1, ftl: 1.15, btu: 0.9, btl: -0.7, fu: 1.8, fl: 2.4, bu: -0.6, bl: -0.2 })], [1, POSES.fall]]),
    hits: [{ from: 3, to: 17, x: 2, y: -56, w: 48, h: 54, dmg: 8, kb: [6, -6], stun: 22, stop: 5 }],
    onHit(f, t, g, m) { f.vx = -f.facing * 3; f.vy = -7; m.frame = Math.max(m.frame, 18); },
  },
  ki: {
    frames: 26,
    pose: (t, f, m) => {
      const k = m.frame, which = Math.floor((k - 2) / 6) % 2, out = k > 2 && (k - 2) % 6 < 4 && k < 22;
      const fwd = Math.PI / 2 - (m.data.aim || 0);
      if (!out) return P({ lean: 0.2 });
      return which === 0 ? P({ lean: 0.3, fu: fwd, fl: fwd, bu: 0.1, bl: 1.8 }) : P({ lean: 0.35, bu: fwd, bl: fwd, fu: 0.5, fl: 2.4 });
    },
    snap: 0.8,
    start(f, g, m) { m.data.aim = aimAt(f, 0.45); },
    frame(f, g, m, fr) {
      if (fr === 6 || fr === 12 || fr === 18) {
        const h = fr === 12 ? f.J.bh : f.J.fh;
        g.spawn(new KiBlast(g, f, h.x + f.facing * 8, h.y, m.data.aim + rand(-0.05, 0.05)));
        g.play('ki');
      }
    },
  },
  it: {
    frames: 30,
    pose: seq([[0, ST], [0.25, P({ lean: 0, head: 0.1, fu: 2.3, fl: 3.6, bu: 0.3, bl: 1.2 })], [1, P({ lean: 0, head: 0.1, fu: 2.3, fl: 3.6, bu: 0.3, bl: 1.2 })]]),
    frame(f, g, m, fr) {
      if (fr === 8) {
        f.hidden = true; f.invuln = 14;
        for (let i = 0; i < 8; i++) g.fx.add({ type: 'streak', x: f.x + rand(-14, 14), y: f.y - rand(10, 110), vx: 0, vy: -rand(4, 9), drag: 0.9, life: 14, size: 2, color: '#e9fbff' });
        g.play('teleport');
      }
      if (fr === 16) { teleportBehind(f, g); f.startMove('itKick'); }
    },
    onCancel(f) { f.hidden = false; },
  },
  itKick: {
    frames: 24, sfx: 'swing', sfxAt: 3,
    pose: seq([[0, P({ lean: 0.2 })], [0.3, P({ lean: -0.35, ftu: 2.1, ftl: 2.3, btu: -0.2, btl: -0.3, fu: 0.9, fl: 1.8, bu: -0.6, bl: 0 })], [0.55, P({ lean: -0.3, ftu: 2.0, ftl: 2.2, btu: -0.2, btl: -0.3, fu: 0.9, fl: 1.8, bu: -0.6, bl: 0 })], [1, ST]]),
    hits: [{ from: 4, to: 9, x: 5, y: -138, w: 74, h: 72, dmg: 9, kb: [8, -7], stun: 28, stop: 6, heavy: true }],
    onHit(f, t, g) { if (Math.random() < 0.5) g.popup('TOO SLOW!', f.color); },
  },
  ssj: {
    frames: 54, aura: true,
    start(f, g) { f.invuln = 54; g.play('power'); },
    pose: seq([[0, ST], [0.25, P({ lean: -0.15, head: -0.35, fu: 0.25, fl: 0.05, bu: -0.25, bl: -0.05, ftu: 0.55, ftl: 0.2, btu: -0.55, btl: -0.25 })], [1, P({ lean: -0.18, head: -0.4, fu: 0.2, fl: 0.0, bu: -0.3, bl: -0.1, ftu: 0.55, ftl: 0.2, btu: -0.55, btl: -0.25 })]]),
    frame(f, g, m, fr) {
      if (fr < 32) {
        g.shake(1.5);
        if (fr % 2 === 0) {
          const a = rand(0, TAU), r = rand(60, 110);
          g.fx.add({ x: f.x + Math.cos(a) * r, y: f.y - 60 + Math.sin(a) * r, vx: -Math.cos(a) * 5, vy: -Math.sin(a) * 5, life: 18, size: 3.5, color: '#ffe766' });
        }
      }
      if (fr === 32) {
        f.ssj = 660;
        g.fx.ring(f.x, f.y - 60, '#ffe14d', 160, 24, 10); g.fx.glow(f.x, f.y - 60, 140, 'rgba(255,240,150,.9)', 20);
        g.flashA = 0.45; g.shake(10);
        g.popup('SUPER SAIYAN!', '#ffd83d');
        const o = f.opp;
        if (o && o.alive && Math.abs(o.x - f.x) < 170 && Math.abs(o.y - f.y) < 150) {
          g.hit(f, o, { dmg: 4, kb: [10, -6], stun: 24, stop: 4, dir: Math.sign(o.x - f.x) || f.facing, x: o.x, y: o.y - 60, spark: '#ffe14d' });
        }
      }
    },
  },
  ult: {
    frames: 82, armor: true,
    start(f, g) { g.play('charge'); },
    pose: seq([
      [0, ST],
      [0.12, P({ lean: 0.08, head: 0.05, fu: -0.95, fl: 0.35, bu: -1.05, bl: 0.2, ftu: 0.7, ftl: 0.1, btu: -0.6, btl: -0.6 })],
      [0.5, P({ lean: 0.1, head: 0.05, fu: -1.0, fl: 0.3, bu: -1.1, bl: 0.15, ftu: 0.7, ftl: 0.1, btu: -0.6, btl: -0.6 })],
      [0.54, P({ lean: 0.38, head: 0.1, fu: 1.55, fl: 1.55, bu: 1.5, bl: 1.5, ftu: 0.75, ftl: 0.15, btu: -0.65, btl: -0.65 })],
      [0.8, P({ lean: 0.38, head: 0.1, fu: 1.55, fl: 1.55, bu: 1.5, bl: 1.5, ftu: 0.75, ftl: 0.15, btu: -0.65, btl: -0.65 })],
      [1, ST],
    ]),
    frame(f, g, m, fr) {
      if (fr < 42 && fr % 2 === 0) {
        const c = along(f.J.fh, f.J.bh, 0.5), a = rand(0, TAU), r = rand(40, 80);
        g.fx.add({ x: c.x + Math.cos(a) * r, y: c.y + Math.sin(a) * r, vx: -Math.cos(a) * 4.5, vy: -Math.sin(a) * 4.5, life: 16, size: 3, color: '#a9ecff' });
      }
      if (fr === 43) m.data.aim = aimAt(f, 0.3);
      if (fr === 45) {
        m.data.beam = new Beam(g, f, m.data.aim || 0);
        g.spawn(m.data.beam);
        g.shake(8);
      }
      if (fr > 45 && m.data.beam && !m.data.beam.dead) {
        f.vx = -f.facing * 0.35;
        if (fr >= 62) m.frame = 61;
      }
    },
    onCancel(f, g, m) { m.data.beam?.end(); },
  },
};

const svg = (body) => `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 32 32">${body}</svg>`;

export default {
  id: 'goku', name: 'GOKU', title: 'The Saiyan Speedster',
  blurb: 'Fragile but blindingly fast. Four-hit combos, blasts from range and a teleport that ends behind your back.',
  color: '#ff9d2e', look, held: null, maxJumps: 2, range: 64,
  stance: ST,
  stats: { hp: 100, speed: 6.3, jump: 14, weight: 0.95 },
  ratings: { power: 3, speed: 5, range: 3, defense: 2 },
  combo: 'g1', air: 'air', moves, drawHead, deco,
  abilities: [
    { name: 'Ki Blast', desc: 'Three quick energy shots, auto-aimed. Bigger and gold while Super Saiyan.', cd: 110, move: 'ki',
      icon: svg('<circle cx="18" cy="16" r="9" fill="#7fd8ff" stroke="#160f0c" stroke-width="1.8"/><circle cx="18" cy="16" r="4.5" fill="#fff"/><path d="M2 11 H8 M1 16 H7 M2 21 H8" stroke="#7fd8ff" stroke-width="2.4" stroke-linecap="round"/>') },
    { name: 'Instant Transmission', desc: 'Vanishes, reappears behind the opponent and kicks the back of their head.', cd: 360, move: 'it',
      icon: svg('<circle cx="11" cy="16" r="7" fill="none" stroke="#e9fbff" stroke-width="2" stroke-dasharray="3 3"/><circle cx="23" cy="16" r="6" fill="#ff7a1a" stroke="#160f0c" stroke-width="1.8"/><path d="M15 6 Q23 3 26 9" fill="none" stroke="#e9fbff" stroke-width="2"/><path d="M26 9 l-4 -1 2 -3z" fill="#e9fbff"/>') },
    { name: 'Super Saiyan', desc: 'Powers up for 11 seconds: golden hair, faster, 30% more damage. The burst knocks back anyone close.', cd: 1200, move: 'ssj',
      canUse: f => f.ssj <= 0,
      icon: svg('<path d="M4 26 L7 14 L10 20 L12 4 L16 17 L20 2 L22 18 L26 9 L28 26z" fill="#ffd83d" stroke="#160f0c" stroke-width="1.8" stroke-linejoin="round"/>') },
  ],
  ult: { name: 'Kamehameha', call: 'Ka me ha me haaaaa!', desc: 'Charges, then fires a screen-wide beam. Two beams that meet start a clash: mash any button to win it.', move: 'ult',
    icon: svg('<rect x="9" y="11" width="22" height="10" rx="5" fill="#a9e9ff"/><rect x="9" y="14" width="22" height="4" fill="#fff"/><circle cx="8" cy="16" r="7" fill="#7fd8ff" stroke="#160f0c" stroke-width="1.8"/><circle cx="8" cy="16" r="3.2" fill="#fff"/>') },
  ai(f, o, g) {
    const dx = Math.abs(o.x - f.x), dy = o.y - f.y;
    if (f.cd[2] <= 0 && f.ssj <= 0 && (dx > 260 || Math.random() < 0.12)) return 'a3';
    if (f.cd[0] <= 0 && dx > 240 && Math.abs(dy) < 220 && Math.random() < 0.55) return 'a1';
    if (f.cd[1] <= 0 && dx > 200 && Math.random() < 0.3) return 'a2';
    return null;
  },
  ultOk(f, o) { return o.alive && Math.abs(o.y - f.y) < 110 && Math.abs(o.x - f.x) < 1200; },
};
