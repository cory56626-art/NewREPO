// LUFFY: rubber pirate. Stretchy reach, the Gatling flurry, a slingshot Rocket,
// Gear Second, the giant King Kong Gun, and a rubber body that shrugs off blunt hits.
import { POSES, pose, seq } from '../stickman.js';
import { Entity, Projectile, TNT, popHittables } from '../entities.js';
import { clamp, rand, sgn, TAU, shade, circleRect } from '../core.js';

const look = {
  outline: '#15100e', torso: '#d7262b', uarm: '#e8b48a', larm: '#e8b48a',
  thigh: '#2b5fb8', shin: '#e8b48a', skin: '#e8b48a',
};
// Gear Second: blood pumping, skin flushed pink.
const gearLook = { ...look, uarm: '#f08f8f', larm: '#f08f8f', shin: '#f08f8f', skin: '#f08f8f' };
const backOf = L => Object.fromEntries(Object.entries(L).map(([k, v]) => [k, shade(v, -0.28)]));
const gearBack = backOf(gearLook);
const CUFF = '#ece4cf', SASH = '#f0c419', SANDAL = '#7a4a2a', HAT = '#f2cf63';

const ST = pose(POSES.stance, { lean: 0.15, head: -0.05, fu: 0.7, fl: 2.3, bu: 0.45, bl: 2.1, ftu: 0.5, ftl: 0.1, btu: -0.35, btl: -0.5 });
const P = o => pose(ST, o);

const HAIR = [[12, -6], [9, -1], [7, -4], [3, -1], [0, -4], [-4, 1], [-7, -2], [-10, 4], [-13, 0], [-16, 6], [-15, -4], [-13, -9]];

function drawHead(ctx, J, f, o) {
  const L = f.gear > 0 ? gearLook : look;
  ctx.save();
  ctx.translate(J.head.x, J.head.y); ctx.rotate(J.rot); ctx.scale(J.facing, 1);
  ctx.fillStyle = o.flash ? '#fff' : look.outline;
  ctx.beginPath(); ctx.arc(0, 0, 14.5, 0, TAU); ctx.fill();
  ctx.fillStyle = L.skin;
  ctx.beginPath(); ctx.arc(0, 0, 12, 0, TAU); ctx.fill();
  ctx.fillStyle = '#17131a'; ctx.strokeStyle = look.outline; ctx.lineWidth = 2; ctx.lineJoin = 'round';
  ctx.beginPath(); HAIR.forEach(([x, y], i) => (i ? ctx.lineTo(x, y) : ctx.moveTo(x, y))); ctx.closePath();
  ctx.stroke(); ctx.fill();
  if (o.dead) {
    ctx.strokeStyle = '#15100e'; ctx.lineWidth = 2;
    ctx.beginPath(); ctx.moveTo(4, -3); ctx.lineTo(9, 2); ctx.moveTo(9, -3); ctx.lineTo(4, 2); ctx.stroke();
  } else if (f.state === 'hitstun') {
    ctx.strokeStyle = '#15100e'; ctx.lineWidth = 2;
    ctx.beginPath(); ctx.moveTo(4, -1); ctx.lineTo(10, -1); ctx.stroke();
  } else {
    ctx.fillStyle = '#15100e'; ctx.beginPath(); ctx.ellipse(7, -1.5, 1.8, 2.6, 0, 0, TAU); ctx.fill();
  }
  // the scar under his eye
  ctx.strokeStyle = '#8c4a3a'; ctx.lineWidth = 1.2;
  ctx.beginPath(); ctx.moveTo(4.5, 3); ctx.lineTo(9.5, 2.6); ctx.moveTo(5.8, 1.8); ctx.lineTo(5.8, 4); ctx.moveTo(8, 1.7); ctx.lineTo(8, 3.9); ctx.stroke();
  // the big grin
  if (o.dead) { ctx.strokeStyle = '#5a2a1a'; ctx.lineWidth = 1.6; ctx.beginPath(); ctx.moveTo(4, 8); ctx.lineTo(10, 8); ctx.stroke(); }
  else {
    ctx.fillStyle = '#fff'; ctx.strokeStyle = '#5a2a1a'; ctx.lineWidth = 1.4;
    ctx.beginPath(); ctx.moveTo(2, 5.5); ctx.quadraticCurveTo(7.5, f.state === 'hitstun' ? 8 : 12.5, 12.5, 5); ctx.closePath(); ctx.fill(); ctx.stroke();
  }
  // straw hat
  ctx.fillStyle = HAT; ctx.strokeStyle = look.outline; ctx.lineWidth = 2;
  ctx.beginPath(); ctx.ellipse(0, -11, 11.5, 9, 0, Math.PI, TAU); ctx.closePath(); ctx.fill(); ctx.stroke();
  ctx.fillStyle = '#d7262b'; ctx.fillRect(-11, -14.5, 22, 3.6);
  ctx.fillStyle = HAT;
  ctx.beginPath(); ctx.ellipse(0, -10.5, 21, 4.2, 0, 0, TAU); ctx.fill(); ctx.stroke();
  ctx.strokeStyle = '#c9a13f'; ctx.lineWidth = 1;
  ctx.beginPath(); ctx.ellipse(0, -10.5, 16, 2.6, 0, 0.2, Math.PI - 0.2); ctx.stroke();
  ctx.restore();
}

const along = (a, b, t) => ({ x: a.x + (b.x - a.x) * t, y: a.y + (b.y - a.y) * t });
function band(ctx, a, b, t0, t1, w, color) {
  const p = along(a, b, t0), q = along(a, b, t1);
  ctx.strokeStyle = look.outline; ctx.lineWidth = w + 4.5;
  ctx.beginPath(); ctx.moveTo(p.x, p.y); ctx.lineTo(q.x, q.y); ctx.stroke();
  ctx.strokeStyle = color; ctx.lineWidth = w + 1;
  ctx.beginPath(); ctx.moveTo(p.x, p.y); ctx.lineTo(q.x, q.y); ctx.stroke();
}

function fist(ctx, x, y, r, skin, alpha = 1) {
  ctx.globalAlpha = alpha;
  ctx.fillStyle = look.outline; ctx.beginPath(); ctx.arc(x, y, r + 2.2, 0, TAU); ctx.fill();
  ctx.fillStyle = skin; ctx.beginPath(); ctx.arc(x, y, r, 0, TAU); ctx.fill();
  ctx.globalAlpha = 1;
}

function deco(ctx, J, f, layer, o) {
  if (o.flash) return;
  const L = f.gear > 0 ? gearLook : look;
  if (layer === 'back') {
    band(ctx, J.hip, J.bk, 0.78, 1, 6, CUFF);
    band(ctx, J.bk, J.bf, 0.86, 1, 5, SANDAL);
  } else if (layer === 'body') {
    band(ctx, J.hip, J.neck, 0, 0.12, 7, SASH);
    band(ctx, J.hip, J.fk, 0.78, 1, 6, CUFF);
    band(ctx, J.fk, J.ff, 0.86, 1, 5, SANDAL);
  } else if (layer === 'front') {
    const m = f.move;
    if (!m) return;
    const t = f.game?.tick ?? 0;
    if (m.id === 'gatling' && m.frame > 5 && m.frame < 47) {
      // a blur of fists
      ctx.lineCap = 'round';
      for (let i = 0; i < 7; i++) {
        const k = ((t * 7 + i * 37) % 100) / 100, a = 1.25 + ((i * 53 + t * 11) % 60) / 100;
        const len = 70 + k * 95;
        const x = J.sh.x + Math.sin(a) * len * J.facing, y = J.sh.y + Math.cos(a) * len - 14;
        ctx.globalAlpha = 0.45; ctx.strokeStyle = L.skin; ctx.lineWidth = 5;
        ctx.beginPath(); ctx.moveTo(J.sh.x, J.sh.y); ctx.lineTo(x, y); ctx.stroke();
        fist(ctx, x, y, 6.5, L.skin, 0.75);
      }
      ctx.globalAlpha = 1;
    } else if (m.id === 'ult' && m.frame < 37) {
      // the fist inflating for the King Kong Gun
      const r = 8 + Math.min(1, m.frame / 30) * 38;
      fist(ctx, J.fh.x, J.fh.y, r, '#2a1414');
      ctx.strokeStyle = '#5a2a2a'; ctx.lineWidth = 2;
      for (let i = -1; i <= 1; i++) { ctx.beginPath(); ctx.moveTo(J.fh.x - r * 0.4, J.fh.y + i * r * 0.32); ctx.lineTo(J.fh.x + r * 0.4, J.fh.y + i * r * 0.32); ctx.stroke(); }
    }
  }
}

function aimAt(f, lim) {
  const o = f.opp;
  if (!o || !o.alive) return 0;
  return clamp(Math.atan2((o.y - 60) - (f.y - 84), Math.abs(o.x - f.x) || 1), -lim, lim);
}

// Gear Fourth's King Kong Gun: a giant fist on a giant arm.
class GiantFist extends Entity {
  constructor(game, owner, ang) {
    super(game, owner);
    this.ang = ang; this.facing = owner.facing; this.len = 30; this.mode = 'out'; this.R = 50;
  }
  get o() { const J = this.owner.J; return { x: J.sh.x, y: J.sh.y }; }
  get tip() { const o = this.o; return { x: o.x + Math.cos(this.ang) * this.len * this.facing, y: o.y + Math.sin(this.ang) * this.len }; }
  get x() { return this.tip.x; }
  get y() { return this.tip.y; }
  threat(f) { return this.mode === 'out' && Math.abs((f.y - 60) - this.o.y) < 150 && sgn(f.x - this.o.x) === this.facing ? 'jump' : null; }
  update() {
    const g = this.game, own = this.owner;
    if (!own.alive || own.state !== 'move' || own.move?.id !== 'ult') { this.dead = true; return; }
    this.age++;
    if (this.mode === 'back') { this.len -= 48; if (this.len <= 20) this.dead = true; return; }
    this.len += 30;
    const tp = this.tip, R = this.R;
    for (const f of g.fighters) {
      if (f === own || !f.alive || f.hidden || !circleRect(tp.x, tp.y, R, f.hurtbox())) continue;
      if (g.hit(own, f, { dmg: 24, kb: [18, -10], stun: 50, stop: 14, x: tp.x, y: tp.y, dir: this.facing, spark: '#ffd23f', sfx: 'heavy', heavy: true, pierce: 0.5 })) {
        g.popup('KING KONG GUN!', '#ffd23f');
        g.flashA = Math.max(g.flashA, 0.4); g.shake(18);
      }
      this.mode = 'back';
    }
    for (const b of g.blocks) if (circleRect(tp.x, tp.y, R, b.rect)) b.break();
    for (const e of g.entities) {
      if (e === this || e.dead || Math.hypot(e.x - tp.x, e.y - tp.y) > R + 10) continue;
      if (e instanceof TNT) e.detonate();
      else if (e instanceof Projectile && e.owner !== own) e.die();
    }
    popHittables(g, own, e => circleRect(tp.x, tp.y, R, e.box));
    if (this.age % 2 === 0) g.fx.add({ type: 'smoke', x: tp.x - Math.cos(this.ang) * this.facing * R, y: tp.y + rand(-20, 20), vy: -1, drag: 0.95, life: 20, size: 14, color: 'rgba(255,240,235,.4)' });
    if (tp.y > -12) { g.fx.dust(tp.x, 0, 10); g.shake(8); this.mode = 'back'; }
    if (this.len > 1350 || tp.x < -40 || tp.x > g.stage.w + 40) this.mode = 'back';
  }
  draw(ctx) {
    const o = this.o, tp = this.tip, R = this.R;
    ctx.lineCap = 'round';
    ctx.strokeStyle = look.outline; ctx.lineWidth = 30;
    ctx.beginPath(); ctx.moveTo(o.x, o.y); ctx.lineTo(tp.x, tp.y); ctx.stroke();
    ctx.strokeStyle = '#3a1c1c'; ctx.lineWidth = 24;
    ctx.beginPath(); ctx.moveTo(o.x, o.y); ctx.lineTo(tp.x, tp.y); ctx.stroke();
    fist(ctx, tp.x, tp.y, R, '#2a1414');
    ctx.save();
    ctx.translate(tp.x, tp.y); ctx.rotate(this.ang * this.facing); ctx.scale(this.facing, 1);
    ctx.strokeStyle = '#6a3232'; ctx.lineWidth = 3;
    for (let i = -1; i <= 1; i++) { ctx.beginPath(); ctx.moveTo(R * 0.1, i * R * 0.34); ctx.lineTo(R * 0.75, i * R * 0.34); ctx.stroke(); }
    ctx.restore();
  }
}

// Gatling: 14 quick jabs then a finisher.
const gatHits = Array.from({ length: 14 }, (_, i) => ({ id: 'g' + i, from: 6 + i * 3, to: 7 + i * 3, x: 20, y: -128, w: 150, h: 78, dmg: 1.4, kb: [1.0, -0.6], stun: 16, stop: 1, p: 0.4, spark: '#ffe0b0' }));
gatHits.push({ id: 'gf', from: 48, to: 50, x: 20, y: -128, w: 160, h: 78, dmg: 5, kb: [9, -6], stun: 30, stop: 6, heavy: true, sfx: 'heavy' });

const moves = {
  l1: {
    frames: 16, chain: 8, next: 'l2', sfx: 'swing', sfxAt: 2, snap: 0.75,
    pose: seq([[0, ST], [0.25, P({ lean: 0.3, fu: 1.57, fl: 1.57, fs: 2.4 })], [0.5, P({ lean: 0.3, fu: 1.57, fl: 1.57, fs: 2.4 })], [1, ST]]),
    hits: [{ from: 4, to: 7, x: 40, y: -104, w: 88, h: 36, dmg: 5.5, kb: [2, -1.2], stun: 17, stop: 3 }],
  },
  l2: {
    frames: 16, chain: 8, next: 'l3', sfx: 'swing', sfxAt: 2, snap: 0.75,
    pose: seq([[0, P({ lean: 0.3, fu: 1.57, fl: 1.57 })], [0.25, P({ lean: 0.35, bu: 1.57, bl: 1.57, bs: 2.4, fu: 0.4, fl: 2.2 })], [0.5, P({ lean: 0.35, bu: 1.57, bl: 1.57, bs: 2.4, fu: 0.4, fl: 2.2 })], [1, ST]]),
    hits: [{ from: 4, to: 7, x: 40, y: -104, w: 88, h: 36, dmg: 5.5, kb: [2.2, -1.4], stun: 17, stop: 3 }],
  },
  // Gum-Gum Pistol: wind back, then a punch from across the stage.
  l3: {
    frames: 30, sfx: 'swing', sfxAt: 10, snap: 0.9,
    pose: seq([[0, ST], [0.25, P({ lean: -0.1, fu: -1.3, fl: -1.0, fs: 1.6 })], [0.38, P({ lean: 0.4, fu: 1.57, fl: 1.57, fs: 5.2 })], [0.6, P({ lean: 0.4, fu: 1.57, fl: 1.57, fs: 5.2 })], [1, ST]]),
    hits: [{ from: 11, to: 16, x: 20, y: -106, w: 230, h: 38, dmg: 10, kb: [9, -4], stun: 28, stop: 7, heavy: true, sfx: 'heavy' }],
    onHit(f, t, g) { if (Math.random() < 0.4) g.popup('GUM-GUM PISTOL!', f.color); },
  },
  // Gum-Gum Stamp: a stretched stomp from the air.
  air: {
    frames: 26, endOnLand: true, drift: true, grav: 0.8, sfx: 'swing', sfxAt: 3,
    pose: seq([[0, POSES.jump], [0.2, P({ lean: -0.15, fu: 2.4, fl: 2.8, bu: 2.2, bl: 2.6, ftu: 0.9, ftl: 0.9, ls: 2.6, btu: -0.4, btl: -1.2 })], [0.8, P({ lean: -0.15, fu: 2.4, fl: 2.8, bu: 2.2, bl: 2.6, ftu: 0.9, ftl: 0.9, ls: 2.6, btu: -0.4, btl: -1.2 })], [1, POSES.fall]]),
    hits: [{ from: 4, to: 18, x: 40, y: -40, w: 92, h: 84, dmg: 8, kb: [7, -4], stun: 22, stop: 5 }],
  },
  gatling: {
    frames: 54, snap: 0.9,
    start(f, g) { g.popup('GUM-GUM GATLING!', f.color); },
    pose: (t, f, m) => {
      const k = m.frame;
      if (k < 6) return P({ lean: -0.1, fu: -0.6, fl: 0.2, bu: -0.5, bl: 0.3 });
      if (k > 47) return ST;
      return P({ lean: 0.35, fu: 1.4 + 0.25 * Math.sin(k * 1.3), fl: 1.4 + 0.25 * Math.sin(k * 1.3), fs: 2 + 1.6 * Math.abs(Math.sin(k * 0.9)), bu: 1.5 + 0.25 * Math.cos(k * 1.1), bl: 1.5 + 0.25 * Math.cos(k * 1.1), bs: 2 + 1.6 * Math.abs(Math.cos(k * 0.9)) });
    },
    frame(f, g, m, fr) { if (fr > 5 && fr < 47 && fr % 4 === 0) g.play('swing', 0.5); },
    hits: gatHits,
  },
  // Gum-Gum Rocket: grab something far away and slingshot yourself at it.
  rocket: {
    frames: 46, snap: 0.8,
    gravFn: fr => (fr < 15 ? 1 : 0.35),
    pose: seq([
      [0, ST],
      [0.2, P({ lean: 0.2, fu: 2.0, fl: 2.0, fs: 5.5, bu: 2.0, bl: 2.0, bs: 5.5 })],
      [0.3, P({ lean: 0.2, fu: 2.0, fl: 2.0, fs: 5.5, bu: 2.0, bl: 2.0, bs: 5.5 })],
      [0.34, P({ lean: 1.2, head: 0.4, fu: 2.6, fl: 2.6, bu: 2.5, bl: 2.5, fs: 1.2, bs: 1.2, ftu: -0.4, ftl: -0.6, btu: -0.6, btl: -0.8 })],
      [0.8, P({ lean: 1.2, head: 0.4, fu: 2.6, fl: 2.6, bu: 2.5, bl: 2.5, fs: 1.2, bs: 1.2, ftu: -0.4, ftl: -0.6, btu: -0.6, btl: -0.8 })],
      [1, POSES.fall],
    ]),
    frame(f, g, m, fr) {
      if (fr === 15) { f.vx = f.facing * 20; f.vy = -4.5; f.onGround = false; g.play('jump'); g.popup('GUM-GUM ROCKET!', f.color); }
      if (fr > 15 && fr < 34 && fr % 2) g.fx.add({ type: 'streak', x: f.x - f.facing * 30, y: f.y - rand(20, 90), vx: -f.facing * 6, drag: 0.85, life: 10, size: 2, color: '#fff2dc' });
      if (fr > 18 && f.onGround) f.endMove();
    },
    hits: [{ from: 15, to: 34, x: -10, y: -100, w: 72, h: 92, dmg: 11, kb: [12, -7], stun: 30, stop: 7, heavy: true }],
    onHit(f, t, g, m) { f.vx *= 0.25; f.vy = -6; m.frame = Math.max(m.frame, 34); },
  },
  gear: {
    frames: 44, aura: 'gear',
    start(f, g) { f.invuln = 40; g.play('power'); },
    pose: seq([[0, ST], [0.2, P({ lean: 0.6, head: 0.1, fu: 0.5, fl: 0.2, bu: 0.4, bl: 0.1, ftu: 0.9, ftl: -0.4, btu: -0.2, btl: -1.0 })], [0.75, P({ lean: 0.62, head: 0.15, fu: 0.5, fl: 0.2, bu: 0.4, bl: 0.1, ftu: 0.95, ftl: -0.45, btu: -0.2, btl: -1.0 })], [1, ST]]),
    frame(f, g, m, fr) {
      if (fr > 8 && fr < 30 && fr % 3 === 0) { g.fx.smoke(f.x + rand(-20, 20), f.y - rand(20, 90), 1, 1.5, 16); g.shake(1.5); }
      if (fr === 30) {
        f.gear = 780;
        g.popup('GEAR SECOND!', '#ff8aa0');
        g.fx.ring(f.x, f.y - 60, '#ffb0c0', 150, 22, 8); g.fx.smoke(f.x, f.y - 60, 10, 3, 28);
        g.shake(8);
      }
    },
  },
  // Gear Fourth: King Kong Gun.
  ult: {
    frames: 80, armor: true,
    start(f, g) { g.play('charge'); },
    pose: seq([
      [0, ST],
      [0.12, P({ lean: -0.15, head: -0.1, fu: -1.2, fl: -0.7, bu: 0.6, bl: 1.6, ftu: 0.7, ftl: 0, btu: -0.6, btl: -0.7 })],
      [0.4, P({ lean: -0.15, head: -0.1, fu: -1.2, fl: -0.7, bu: 0.6, bl: 1.6, ftu: 0.7, ftl: 0, btu: -0.6, btl: -0.7 })],
      [0.45, P({ lean: 0.45, fu: 1.55, fl: 1.55, fs: 0.2, bu: -0.6, bl: 0, ftu: 0.9, ftl: 0.2, btu: -0.7, btl: -0.6 })],
      [0.9, P({ lean: 0.45, fu: 1.55, fl: 1.55, fs: 0.2, bu: -0.6, bl: 0, ftu: 0.9, ftl: 0.2, btu: -0.7, btl: -0.6 })],
      [1, ST],
    ]),
    frame(f, g, m, fr) {
      if (fr < 34 && fr % 3 === 0) g.fx.smoke(f.x + rand(-24, 24), f.y - rand(30, 110), 1, 1.5, 16);
      if (fr === 34) m.data.aim = aimAt(f, 0.35);
      if (fr === 36) { m.data.fist = new GiantFist(g, f, m.data.aim || 0); g.spawn(m.data.fist); g.shake(8); g.play('swing'); }
      if (fr >= 44 && m.data.fist && !m.data.fist.dead) m.frame = 43;
    },
    onCancel(f, g, m) { if (m.data.fist) m.data.fist.dead = true; },
  },
};

const svg = (body) => `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 32 32">${body}</svg>`;

export default {
  id: 'luffy', name: 'LUFFY', title: 'The Rubber Pirate',
  blurb: 'Hits from across the stage with rubber arms, slingshots himself into people, and pumps up into Gear Second. His rubber body takes half damage from explosions, anvils and walls.',
  color: '#e8343a', look, held: null, maxJumps: 2, range: 118, rubber: true,
  altLook: f => (f.gear > 0 ? [gearLook, gearBack] : null),
  stance: ST,
  stats: { hp: 120, speed: 6.0, jump: 13.8, weight: 1.08 },
  ratings: { power: 4, speed: 3, range: 5, defense: 4 },
  combo: 'l1', air: 'air', moves, drawHead, deco,
  passiveInfo: { name: 'Rubber Body', desc: 'Takes half damage from explosions, anvils and wall splats.' },
  abilities: [
    { name: 'Gum-Gum Gatling', desc: 'A blur of stretched punches, 15 hits in under a second, ending with a shove.', cd: 330, move: 'gatling',
      icon: svg('<path d="M2 8 H17 M2 17 H20 M2 25 H15" stroke="#e8b48a" stroke-width="2.4" stroke-linecap="round" opacity=".8"/><g fill="#e8b48a" stroke="#15100e" stroke-width="1.5"><circle cx="23" cy="8" r="4.5"/><circle cx="26" cy="17" r="4.5"/><circle cx="21" cy="25" r="4.5"/><circle cx="14" cy="13" r="3.8"/></g>') },
    { name: 'Gum-Gum Rocket', desc: 'Stretches his arms across the stage and slingshots himself forward, body-first.', cd: 300, move: 'rocket',
      icon: svg('<path d="M14 18 L29 4 M14 18 L30 9" stroke="#e8b48a" stroke-width="2.5"/><circle cx="29" cy="5" r="2.6" fill="#e8b48a" stroke="#15100e"/><circle cx="30" cy="9.5" r="2.4" fill="#e8b48a" stroke="#15100e"/><path d="M3 27 L13 19" stroke="#d7262b" stroke-width="7" stroke-linecap="round"/><circle cx="12" cy="18" r="4.2" fill="#e8b48a" stroke="#15100e" stroke-width="1.4"/><path d="M1 22 h4 M2 30 l4 -2" stroke="#fff2dc" stroke-width="1.6"/>') },
    { name: 'Gear Second', desc: 'Pumps his blood faster for 13 seconds: pink skin, steam, faster and 30% stronger.', cd: 1000, move: 'gear',
      canUse: f => f.gear <= 0,
      icon: svg('<circle cx="16" cy="20" r="9" fill="#f08f8f" stroke="#15100e" stroke-width="1.8"/><path d="M12 19 q4 4 8 0" stroke="#15100e" stroke-width="1.6" fill="none"/><path d="M8 9 q-3 -3 0 -6 M16 8 q-3 -3 0 -6 M24 9 q-3 -3 0 -6" stroke="#f7f1ea" stroke-width="2.2" fill="none" stroke-linecap="round"/>') },
  ],
  ult: { name: 'King Kong Gun', call: 'Gum gum king kong gun!', desc: 'Gear Fourth. Inflates his fist to the size of a car and fires it across the stage. Smashes blocks, TNT and projectiles on the way.', move: 'ult',
    icon: svg('<path d="M2 20 L12 18" stroke="#3a1c1c" stroke-width="7" stroke-linecap="round"/><rect x="11" y="6" width="19" height="20" rx="7" fill="#2a1414" stroke="#15100e" stroke-width="1.8"/><path d="M15 11 h12 M15 16 h12 M15 21 h12" stroke="#6a3232" stroke-width="1.6"/>') },
  ai(f, o, g) {
    const dx = Math.abs(o.x - f.x), dy = o.y - f.y;
    if (f.cd[2] <= 0 && f.gear <= 0 && (dx > 200 || Math.random() < 0.15)) return 'a3';
    if (f.cd[0] <= 0 && dx < 165 && Math.abs(dy) < 70 && o.state !== 'guard' && Math.random() < 0.6) return 'a1';
    if (f.cd[1] <= 0 && dx > 260 && dx < 700 && Math.abs(dy) < 120 && Math.random() < 0.45) return 'a2';
    return null;
  },
  ultOk(f, o) { return o.alive && Math.abs(o.y - f.y) < 160 && Math.abs(o.x - f.x) < 1250; },
};
