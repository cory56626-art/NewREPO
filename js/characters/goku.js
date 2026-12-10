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

// Hair and eyes follow the form: base, Super Saiyan, Super Saiyan Blue, Ultra Instinct.
const FORM_LOOK = {
  base: { hair: HAIR, fill: '#14141c', glow: null, eye: '#160f0c' },
  ssj: { hair: HAIR_SSJ, fill: '#ffd83d', glow: '#ffe14d', eye: '#19b59b' },
  blue: { hair: HAIR_SSJ, fill: '#3fb6ff', glow: '#7fd8ff', eye: '#1aa3d6' },
  ui: { hair: HAIR, fill: '#d9deea', glow: '#bcd6ff', eye: '#c8d0e0' },
};
const formOf = f => (f.ui > 0 ? 'ui' : f.blue > 0 ? 'blue' : f.ssj > 0 ? 'ssj' : 'base');

function drawHead(ctx, J, f, o) {
  const F = FORM_LOOK[formOf(f)], powered = F !== FORM_LOOK.base;
  ctx.save();
  ctx.translate(J.head.x, J.head.y); ctx.rotate(J.rot); ctx.scale(J.facing, 1);
  ctx.fillStyle = o.flash ? '#fff' : look.outline;
  ctx.beginPath(); ctx.arc(0, 0, 14.5, 0, TAU); ctx.fill();
  ctx.fillStyle = look.skin;
  ctx.beginPath(); ctx.arc(0, 0, 12, 0, TAU); ctx.fill();
  if (F.glow) { ctx.shadowColor = F.glow; ctx.shadowBlur = 14; }
  ctx.fillStyle = F.fill;
  ctx.strokeStyle = look.outline; ctx.lineWidth = 2.5; ctx.lineJoin = 'round';
  ctx.beginPath(); F.hair.forEach(([x, y], i) => (i ? ctx.lineTo(x, y) : ctx.moveTo(x, y))); ctx.closePath();
  ctx.stroke(); ctx.fill();
  ctx.shadowBlur = 0;
  if (o.dead) {
    ctx.strokeStyle = '#160f0c'; ctx.lineWidth = 2;
    ctx.beginPath(); ctx.moveTo(3, -3); ctx.lineTo(8, 2); ctx.moveTo(8, -3); ctx.lineTo(3, 2); ctx.stroke();
  } else if (f.state === 'hitstun') {
    ctx.strokeStyle = '#160f0c'; ctx.lineWidth = 2;
    ctx.beginPath(); ctx.moveTo(3, -1); ctx.lineTo(9, -1); ctx.stroke();
  } else {
    ctx.fillStyle = F.eye;
    ctx.fillRect(5, -3, 3, 4.5);
    if (powered) { ctx.strokeStyle = '#160f0c'; ctx.lineWidth = 1; ctx.strokeRect(5, -3, 3, 4.5); }
    ctx.strokeStyle = '#160f0c'; ctx.lineWidth = 2;
    ctx.beginPath(); ctx.moveTo(2, powered ? -7 : -6); ctx.lineTo(10, -4.5); ctx.stroke();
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
    hits: [{ from: 4, to: 7, x: 10, y: -102, w: 58, h: 32, dmg: 6, kb: [1.8, -1.2], stun: 17, stop: 3 }],
  },
  g2: {
    frames: 15, chain: 8, next: 'g3', lunge: [1, 5, 3], sfx: 'swing', sfxAt: 3,
    pose: seq([[0, P({ lean: 0.26, fu: 1.5, fl: 1.55 })], [0.3, P({ lean: 0.36, bu: 1.6, bl: 1.55, fu: 0.4, fl: 2.4 })], [0.55, P({ lean: 0.34, bu: 1.55, bl: 1.5, fu: 0.4, fl: 2.4 })], [1, ST]]),
    hits: [{ from: 4, to: 7, x: 10, y: -102, w: 60, h: 32, dmg: 6, kb: [2, -1.5], stun: 17, stop: 3 }],
  },
  g3: {
    frames: 21, chain: 12, next: 'g4', lunge: [3, 7, 3], sfx: 'swing', sfxAt: 5,
    pose: seq([[0, ST], [0.35, P({ lean: -0.25, ftu: 1.65, ftl: 1.55, btu: -0.15, btl: -0.1, fu: 1.0, fl: 2.0, bu: -0.4, bl: 0.2 })], [0.6, P({ lean: -0.22, ftu: 1.6, ftl: 1.5, btu: -0.15, btl: -0.1, fu: 1.0, fl: 2.0, bu: -0.4, bl: 0.2 })], [1, ST]]),
    hits: [{ from: 6, to: 9, x: 8, y: -95, w: 74, h: 46, dmg: 8, kb: [4, -4], stun: 21 }],
  },
  g4: {
    frames: 30, sfx: 'swing', sfxAt: 5,
    start(f) { if (f.onGround) { f.vy = -8; f.onGround = false; } },
    pose: seq([[0, ST], [0.18, P({ lean: 0.3, ftu: 0.9, ftl: -0.3, btu: 0.1, btl: -0.9 })], [0.42, P({ lean: -0.3, head: -0.2, ftu: 2.8, ftl: 3.0, btu: -0.2, btl: -0.4, fu: 0.5, fl: 1.0, bu: -0.5, bl: 0 })], [0.7, P({ lean: -0.2, ftu: 2.4, ftl: 2.6, btu: -0.2, btl: -0.4, fu: 0.5, fl: 1.0, bu: -0.5, bl: 0 })], [1, POSES.fall]]),
    hits: [{ from: 6, to: 13, x: -5, y: -165, w: 66, h: 130, dmg: 12, kb: [5, -12], stun: 34, stop: 7, heavy: true, sfx: 'heavy' }],
  },
  air: {
    frames: 24, endOnLand: true, sfx: 'swing', sfxAt: 3,
    gravFn: fr => (fr < 18 ? 0 : 1),
    start(f) { f.vx = f.facing * 10; f.vy = 5.5; },
    pose: seq([[0, POSES.jump], [0.15, P({ lean: 0.4, ftu: 1.1, ftl: 1.15, btu: 0.9, btl: -0.7, fu: 1.8, fl: 2.4, bu: -0.6, bl: -0.2 })], [0.8, P({ lean: 0.4, ftu: 1.1, ftl: 1.15, btu: 0.9, btl: -0.7, fu: 1.8, fl: 2.4, bu: -0.6, bl: -0.2 })], [1, POSES.fall]]),
    hits: [{ from: 3, to: 17, x: 2, y: -56, w: 50, h: 56, dmg: 9, kb: [6, -6], stun: 22, stop: 5 }],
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
    frames: 24, chain: 13, next: 'g3', sfx: 'swing', sfxAt: 3,
    pose: seq([[0, P({ lean: 0.2 })], [0.3, P({ lean: -0.35, ftu: 2.1, ftl: 2.3, btu: -0.2, btl: -0.3, fu: 0.9, fl: 1.8, bu: -0.6, bl: 0 })], [0.55, P({ lean: -0.3, ftu: 2.0, ftl: 2.2, btu: -0.2, btl: -0.3, fu: 0.9, fl: 1.8, bu: -0.6, bl: 0 })], [1, ST]]),
    hits: [{ from: 4, to: 9, x: 5, y: -138, w: 78, h: 76, dmg: 12, kb: [3.5, -4], stun: 30, stop: 6, heavy: true }],
    onHit(f, t, g) { if (Math.random() < 0.5) g.popup('TOO SLOW!', f.color); },
  },
  // Transform: base -> Super Saiyan; used again while golden -> Super Saiyan Blue.
  ssj: {
    frames: 54, aura: (f, m) => (m.data.blue ? 'blue' : 'ssj'),
    start(f, g, m) { m.data.blue = f.ssj > 0; f.invuln = 54; g.play('power'); },
    pose: seq([[0, ST], [0.25, P({ lean: -0.15, head: -0.35, fu: 0.25, fl: 0.05, bu: -0.25, bl: -0.05, ftu: 0.55, ftl: 0.2, btu: -0.55, btl: -0.25 })], [1, P({ lean: -0.18, head: -0.4, fu: 0.2, fl: 0.0, bu: -0.3, bl: -0.1, ftu: 0.55, ftl: 0.2, btu: -0.55, btl: -0.25 })]]),
    frame(f, g, m, fr) {
      const blue = m.data.blue, col = blue ? '#9fe0ff' : '#ffe766';
      if (fr < 32) {
        g.shake(blue ? 2.5 : 1.5);
        if (fr % 2 === 0) {
          const a = rand(0, TAU), r = rand(60, 110);
          g.fx.add({ x: f.x + Math.cos(a) * r, y: f.y - 60 + Math.sin(a) * r, vx: -Math.cos(a) * 5, vy: -Math.sin(a) * 5, life: 18, size: 3.5, color: col });
        }
      }
      if (fr === 32) {
        if (blue) { f.ssj = 0; f.blue = 600; } else f.ssj = 900;
        g.fx.ring(f.x, f.y - 60, blue ? '#5fc4ff' : '#ffe14d', blue ? 200 : 160, 24, 10);
        g.fx.glow(f.x, f.y - 60, 140, blue ? 'rgba(150,215,255,.9)' : 'rgba(255,240,150,.9)', 20);
        g.flashA = 0.45; g.shake(blue ? 14 : 10);
        g.popup(blue ? 'SUPER SAIYAN BLUE!' : 'SUPER SAIYAN!', blue ? '#5fc4ff' : '#ffd83d');
        const o = f.opp;
        if (o && o.alive && Math.abs(o.x - f.x) < 170 && Math.abs(o.y - f.y) < 150) {
          g.hit(f, o, { dmg: 4, kb: [10, -6], stun: 24, stop: 4, dir: Math.sign(o.x - f.x) || f.facing, x: o.x, y: o.y - 60, spark: '#ffe14d' });
        }
      }
    },
  },
  // Down + attack: a rising golden uppercut.
  dragon: {
    frames: 34, sfx: 'swing', sfxAt: 4,
    start(f) { f.vx = f.facing * 4; },
    frame(f, g, m, fr) {
      if (fr === 4 && f.onGround) { f.vy = -11.5; f.onGround = false; }
      if (fr >= 4 && fr <= 16) {
        const a = fr * 0.9;
        g.fx.add({ type: 'streak', x: f.x + Math.cos(a) * 26 * f.facing, y: f.y - 90 + Math.sin(a) * 18, vy: -5, drag: 0.9, life: 14, size: 3, color: '#ffd23f' });
      }
    },
    pose: seq([
      [0, P({ lean: 0.5, fu: 0.2, fl: 0.6, ftu: 0.9, ftl: -0.3, btu: -0.3, btl: -0.9 })],
      [0.15, P({ lean: 0.4, fu: 0.3, fl: 0.4, ftu: 0.9, ftl: -0.3, btu: -0.3, btl: -0.9 })],
      [0.3, P({ lean: -0.2, head: -0.3, fu: 2.9, fl: 3.0, bu: -0.4, bl: 0.2, ftu: 0.3, ftl: 0, btu: -0.5, btl: -0.4 })],
      [0.7, P({ lean: -0.2, head: -0.3, fu: 2.9, fl: 3.0, bu: -0.4, bl: 0.2, ftu: 0.3, ftl: 0, btu: -0.5, btl: -0.4 })],
      [1, POSES.fall],
    ]),
    hits: [{ from: 5, to: 14, x: -10, y: -185, w: 66, h: 160, dmg: 11, kb: [3, -15], stun: 38, stop: 8, heavy: true, sfx: 'heavy', spark: '#ffd23f' }],
    onHit(f, t, g) { if (Math.random() < 0.6) g.popup('DRAGON FIST!', '#ffd23f'); },
  },
  // Attack while running: a dashing elbow that flows into the combo.
  rush: {
    frames: 24, chain: 14, next: 'g3', sfx: 'swing', sfxAt: 2,
    frame(f, g, m, fr) {
      if (fr <= 9 && !m.data.hit) f.vx = f.facing * 12;
      if (fr < 10 && fr % 2 === 0) g.fx.add({ type: 'streak', x: f.x - f.facing * 18, y: f.y - rand(30, 100), vx: -f.facing * 5, drag: 0.85, life: 10, size: 2, color: '#fff2dc' });
    },
    pose: seq([[0, P({ lean: 0.7, fu: 1.3, fl: 0.4, bu: -0.8, bl: -0.4, ftu: 0.9, ftl: 0.3, btu: -0.9, btl: -0.7 })], [0.45, P({ lean: 0.7, fu: 1.3, fl: 0.4, bu: -0.8, bl: -0.4, ftu: 0.9, ftl: 0.3, btu: -0.9, btl: -0.7 })], [1, ST]]),
    hits: [{ from: 3, to: 11, x: 4, y: -112, w: 62, h: 62, dmg: 7, kb: [4.5, -3.5], stun: 24, stop: 5 }],
    onHit(f, t, g, m) { m.data.hit = true; f.vx = f.facing * 2; },
  },
  // Down + attack in the air: a double-fisted hammer that spikes the opponent into the floor.
  smash: {
    frames: 30, endOnLand: true, sfx: 'swing', sfxAt: 2,
    gravFn: fr => (fr < 5 ? 0 : 2.2),
    start(f) { f.vy = -2; f.vx *= 0.4; },
    pose: seq([
      [0, POSES.jump],
      [0.15, P({ lean: -0.2, head: -0.2, fu: 2.9, fl: 3.1, bu: 2.8, bl: 3.0, ftu: 0.6, ftl: -0.4, btu: 0.2, btl: -0.7 })],
      [0.3, P({ lean: 0.7, head: 0.3, fu: 1.0, fl: 0.6, bu: 0.9, bl: 0.5, ftu: 0.6, ftl: -0.4, btu: 0.2, btl: -0.7 })],
      [0.9, P({ lean: 0.7, head: 0.3, fu: 1.0, fl: 0.6, bu: 0.9, bl: 0.5, ftu: 0.6, ftl: -0.4, btu: 0.2, btl: -0.7 })],
      [1, POSES.fall],
    ]),
    hits: [{ from: 5, to: 22, x: -8, y: -90, w: 72, h: 110, dmg: 10, kb: [3, 11], stun: 34, stop: 8, heavy: true, sfx: 'heavy', spark: '#ffd23f' }],
    onHit(f, t, g) { f.vy = -7; g.popup('METEOR SMASH!', '#ffd23f'); },
    end(f, g) { if (f.onGround) { g.fx.dust(f.x, f.y, 10); g.shake(6); g.fx.ring(f.x, f.y - 4, '#fff2dc', 70, 14, 5); } },
  },
  // Ultra Instinct's automatic counter after a dodge.
  uiStrike: {
    frames: 18, sfx: 'swing', sfxAt: 2,
    pose: seq([[0, P({ lean: 0.1 })], [0.25, P({ lean: 0.45, fu: 1.55, fl: 1.5, bu: -0.6, bl: 0 })], [0.6, P({ lean: 0.45, fu: 1.55, fl: 1.5, bu: -0.6, bl: 0 })], [1, ST]]),
    hits: [{ from: 3, to: 7, x: 8, y: -112, w: 68, h: 52, dmg: 7, kb: [9, -6], stun: 26, stop: 6, heavy: true, spark: '#eef3ff' }],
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
  blurb: 'The strongest stick alive. Four-hit combos, a rising Dragon Fist, a teleport that ends behind your back, Super Saiyan and Super Saiyan Blue, and Ultra Instinct when he is nearly beaten.',
  color: '#ff9d2e', look, held: null, maxJumps: 2, range: 64,
  stance: ST,
  stats: { hp: 106, speed: 6.5, jump: 14, weight: 1.0 },
  ratings: { power: 5, speed: 5, range: 3, defense: 3 },
  combo: 'g1', air: 'air', upper: 'dragon', dash: 'rush', downAir: 'smash', moves, drawHead, deco,
  extras: [
    { name: 'Dragon Fist', input: 'down', desc: 'A rising golden uppercut that launches. Swats jumpers out of the air.' },
    { name: 'Meteor Rush', input: 'run', desc: 'A dashing elbow. Keep tapping attack to roll into the combo.' },
    { name: 'Meteor Smash', input: 'airdown', desc: 'Hammers straight down and bounces the opponent off the floor.' },
  ],
  passiveInfo: { name: 'Ultra Instinct', desc: 'Once a round, below 25% health: silver hair, faster and stronger, and his body dodges almost half of all hits on its own, often countering.' },
  abilities: [
    { name: 'Ki Blast', desc: 'Three quick energy shots, auto-aimed. Bigger, gold and stronger while Super Saiyan.', cd: 115, move: 'ki',
      icon: svg('<circle cx="18" cy="16" r="9" fill="#7fd8ff" stroke="#160f0c" stroke-width="1.8"/><circle cx="18" cy="16" r="4.5" fill="#fff"/><path d="M2 11 H8 M1 16 H7 M2 21 H8" stroke="#7fd8ff" stroke-width="2.4" stroke-linecap="round"/>') },
    { name: 'Instant Transmission', desc: 'Vanishes, reappears behind the opponent and kicks the back of their head. Tap attack to keep the combo going.', cd: 280, move: 'it',
      icon: svg('<circle cx="11" cy="16" r="7" fill="none" stroke="#e9fbff" stroke-width="2" stroke-dasharray="3 3"/><circle cx="23" cy="16" r="6" fill="#ff7a1a" stroke="#160f0c" stroke-width="1.8"/><path d="M15 6 Q23 3 26 9" fill="none" stroke="#e9fbff" stroke-width="2"/><path d="M26 9 l-4 -1 2 -3z" fill="#e9fbff"/>') },
    { name: 'Transform', desc: 'Super Saiyan for 15 seconds: golden hair, faster and stronger. Use it again while golden to go Super Saiyan Blue for 10 seconds: even stronger, and tougher too. The burst knocks back anyone close.', cd: f => (f.ssj > 0 ? 1100 : 480), move: 'ssj',
      canUse: f => f.blue <= 0 && f.ui <= 0,
      icon: svg('<path d="M4 26 L7 14 L10 20 L12 4 L16 17 L20 2 L22 18 L26 9 L28 26z" fill="#ffd83d" stroke="#160f0c" stroke-width="1.8" stroke-linejoin="round"/>') },
  ],
  ult: { name: 'Kamehameha', call: 'Ka me ha me haaaaa!', desc: 'Charges, then fires a screen-wide beam. Two beams that meet start a clash: mash any button to win it.', move: 'ult',
    icon: svg('<rect x="9" y="11" width="22" height="10" rx="5" fill="#a9e9ff"/><rect x="9" y="14" width="22" height="4" fill="#fff"/><circle cx="8" cy="16" r="7" fill="#7fd8ff" stroke="#160f0c" stroke-width="1.8"/><circle cx="8" cy="16" r="3.2" fill="#fff"/>') },
  ultName: f => (f.blue > 0 ? 'Super Kamehameha' : 'Kamehameha'),
  // Ultra Instinct: once per round, below 25% health.
  passive(f, g) {
    if (f.uiUsed || !f.alive || f.hp <= 0 || f.hp >= f.maxHp * 0.25) return;
    f.uiUsed = true; f.ssj = 0; f.blue = 0; f.ui = 660;
    g.popup('ULTRA INSTINCT!', '#dfe8ff');
    g.fx.ring(f.x, f.y - 60, '#eef3ff', 170, 24, 9); g.fx.glow(f.x, f.y - 60, 150, 'rgba(220,230,255,.85)', 22);
    g.flashA = Math.max(g.flashA, 0.4); g.shake(8); g.slowmo(0.4, 30); g.play('power');
  },
  // In Ultra Instinct the body dodges on its own, and often counters.
  evade(f, att, g) {
    if (f.ui <= 0 || Math.random() > 0.45) return false;
    const near = att && Math.abs(att.x - f.x) < 170 && Math.abs(att.y - f.y) < 130;
    g.fx.burst(f.x, f.y - 60, '#eef3ff', 10, 5, 4, 16);
    if (f.state === 'move') f.cancelMove();
    if (f.state === 'move' || f.state === 'hitstun') { f.state = f.onGround ? 'idle' : 'air'; f.st = 0; f.hitstun = 0; }
    if (near) {
      let tx = att.x - att.facing * 64;
      if (tx < 30 || tx > g.stage.w - 30) tx = att.x + att.facing * 64;
      f.x = clamp(tx, 20, g.stage.w - 20); f.y = att.y; f.vy = 0; f.vx = 0; f.onGround = att.onGround;
      f.facing = Math.sign(att.x - f.x) || f.facing;
      f.invuln = 12;
      if (Math.random() < 0.6) f.startMove('uiStrike');
    } else {
      f.x = clamp(f.x + (Math.random() < 0.5 ? -1 : 1) * 64, 20, g.stage.w - 20);
      f.invuln = 10;
    }
    g.popup('DODGED!', '#dfe8ff');
    g.play('teleport');
    return true;
  },
  ai(f, o, g) {
    const dx = Math.abs(o.x - f.x), dy = o.y - f.y;
    // Power up from a safe distance, or when things get serious; go Blue as soon as it is ready.
    if (f.cd[2] <= 0 && f.blue <= 0 && f.ui <= 0 && (f.ssj > 0 || dx > 220 || f.hp < f.maxHp * 0.5 || Math.random() < 0.15)) return 'a3';
    // Instant Transmission punishes anyone busy shooting, building or recovering.
    if (f.cd[1] <= 0 && dx > 150 && ((o.state === 'move' && !o.move.def.armor) || (o.state === 'hitstun' && o.hitstun > 18)) && Math.random() < 0.75) return 'a2';
    if (f.cd[0] <= 0 && dx > 220 && Math.abs(dy) < 200 && Math.random() < 0.7) return 'a1';
    if (f.cd[1] <= 0 && dx > 380 && Math.random() < 0.3) return 'a2';
    return null;
  },
  ultOk(f, o) { return o.alive && Math.abs(o.y - f.y) < 110 && Math.abs(o.x - f.x) < 1200; },
};
