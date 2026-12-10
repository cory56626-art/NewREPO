// NARUTO: knucklehead ninja. Shadow clones, the Rasengan, a Substitution counter,
// Nine-Tails chakra when he's nearly beaten, and the Rasenshuriken.
import { POSES, pose, seq, solve, runPose, blend, drawStick } from '../stickman.js';
import { Entity, Projectile, TNT, popHittables } from '../entities.js';
import { clamp, rand, sgn, TAU, GRAV, approach, overlap, circleRect, rrect } from '../core.js';

const look = {
  outline: '#1a1210', torso: '#ff8a1f', uarm: '#ff8a1f', larm: '#ff8a1f',
  thigh: '#ff8a1f', shin: '#ff8a1f', skin: '#f3c595',
};
const BLACK = '#25222b', SANDAL = '#2c4fb8', CLOTH = '#24345c';

const ST = pose(POSES.stance, { lean: 0.3, head: -0.12, fu: 0.95, fl: 1.75, bu: -0.5, bl: -0.05, ftu: 0.6, ftl: 0.05, btu: -0.5, btl: -0.6 });
const P = o => pose(ST, o);
const SIGN = P({ lean: 0.05, head: 0.05, fu: 0.85, fl: 2.75, bu: 0.75, bl: 2.7 }); // hand seal
const ninjaRun = ph => pose(runPose(ph), { lean: 0.6, head: -0.25, fu: -1.25, fl: -1.0, bu: -1.4, bl: -1.15 });

const HAIR = [[11, -6], [16, -12], [8, -12], [10, -22], [2, -14], [-2, -26], [-6, -14], [-14, -23], [-12, -10], [-23, -13], [-14, -3], [-21, 4], [-12, 2], [-10, 8], [-7, 2]];

function drawHead(ctx, J, f, o) {
  const fox = f.kyuubi > 0, t = (f.game?.tick ?? 0) * 0.15;
  ctx.save();
  ctx.translate(J.head.x, J.head.y); ctx.rotate(J.rot); ctx.scale(J.facing, 1);
  // headband tails flutter behind
  ctx.strokeStyle = o.flash ? '#fff' : CLOTH; ctx.lineWidth = 3.5; ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(-11, -7); ctx.quadraticCurveTo(-19, -6, -27, -3 + Math.sin(t) * 3);
  ctx.moveTo(-11, -5); ctx.quadraticCurveTo(-18, -1, -24, 4 + Math.sin(t + 1) * 3);
  ctx.stroke();
  ctx.fillStyle = o.flash ? '#fff' : look.outline;
  ctx.beginPath(); ctx.arc(0, 0, 14.5, 0, TAU); ctx.fill();
  ctx.fillStyle = look.skin;
  ctx.beginPath(); ctx.arc(0, 0, 12, 0, TAU); ctx.fill();
  ctx.fillStyle = '#ffd23a'; ctx.strokeStyle = look.outline; ctx.lineWidth = 2.5; ctx.lineJoin = 'round';
  ctx.beginPath(); HAIR.forEach(([x, y], i) => (i ? ctx.lineTo(x, y) : ctx.moveTo(x, y))); ctx.closePath();
  ctx.stroke(); ctx.fill();
  // forehead protector
  ctx.save(); ctx.beginPath(); ctx.arc(0, 0, 13.6, 0, TAU); ctx.clip();
  ctx.fillStyle = CLOTH; ctx.fillRect(-15, -10, 30, 5.5);
  ctx.restore();
  ctx.fillStyle = '#cfd5df'; ctx.strokeStyle = look.outline; ctx.lineWidth = 1.6;
  ctx.fillRect(4, -11.5, 10, 7.5); ctx.strokeRect(4, -11.5, 10, 7.5);
  ctx.strokeStyle = '#4b5361'; ctx.lineWidth = 1.1;
  ctx.beginPath(); ctx.arc(9, -7.8, 2.2, 0.4, TAU - 0.3); ctx.lineTo(11.6, -6.2); ctx.stroke();
  // face
  if (o.dead) {
    ctx.strokeStyle = '#1a1210'; ctx.lineWidth = 2;
    ctx.beginPath(); ctx.moveTo(4, -2); ctx.lineTo(9, 3); ctx.moveTo(9, -2); ctx.lineTo(4, 3); ctx.stroke();
  } else if (f.state === 'hitstun') {
    ctx.strokeStyle = '#1a1210'; ctx.lineWidth = 2;
    ctx.beginPath(); ctx.moveTo(4, 0); ctx.lineTo(10, 0); ctx.stroke();
  } else {
    ctx.fillStyle = '#1a1210'; ctx.fillRect(5.5, -2.5, 4, 4.5);
    ctx.fillStyle = fox ? '#e0201b' : '#2f6bd6'; ctx.fillRect(6.5, -1.6, 2.4, 2.8);
    if (fox) { ctx.fillStyle = '#1a1210'; ctx.fillRect(7.4, -1.6, 0.8, 2.8); }
  }
  ctx.strokeStyle = '#5b3420'; ctx.lineWidth = fox ? 1.8 : 1.1;
  ctx.beginPath();
  for (let k = 0; k < 3; k++) { ctx.moveTo(0.5, 3 + k * 2.2); ctx.lineTo(5, 3.6 + k * 2.4); }
  ctx.stroke();
  ctx.strokeStyle = '#7a3b22'; ctx.lineWidth = 1.6;
  ctx.beginPath();
  if (f.state === 'win') ctx.arc(8.5, 6.5, 3, 0, Math.PI); else { ctx.moveTo(7, 8); ctx.lineTo(11, 7.4); }
  ctx.stroke();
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

function drawRasengan(ctx, x, y, r, t) {
  const g = ctx.createRadialGradient(x, y, 0, x, y, r * 1.9);
  g.addColorStop(0, '#fff'); g.addColorStop(0.45, 'rgba(110,200,255,.95)'); g.addColorStop(1, 'rgba(60,140,255,0)');
  ctx.fillStyle = g; ctx.beginPath(); ctx.arc(x, y, r * 1.9, 0, TAU); ctx.fill();
  ctx.strokeStyle = 'rgba(255,255,255,.85)'; ctx.lineWidth = 1.6;
  for (let i = 0; i < 3; i++) {
    const a = t * 0.5 + i * 2.1;
    ctx.beginPath(); ctx.ellipse(x, y, r, r * 0.45, a, 0, Math.PI * 1.3); ctx.stroke();
  }
}

function drawShuriken(ctx, x, y, s, spin) {
  ctx.save();
  ctx.translate(x, y); ctx.rotate(spin); ctx.scale(s, s);
  ctx.fillStyle = 'rgba(200,240,255,.28)';
  ctx.beginPath(); ctx.arc(0, 0, 52, 0, TAU); ctx.fill();
  for (let i = 0; i < 4; i++) {
    ctx.rotate(TAU / 4);
    ctx.fillStyle = 'rgba(240,252,255,.92)';
    ctx.beginPath(); ctx.moveTo(10, -6); ctx.quadraticCurveTo(34, -16, 54, -2); ctx.quadraticCurveTo(32, -2, 10, 6); ctx.closePath(); ctx.fill();
    ctx.strokeStyle = 'rgba(80,160,240,.8)'; ctx.lineWidth = 1.5; ctx.stroke();
  }
  ctx.restore();
  drawRasengan(ctx, x, y, 13 * s + 4, spin * 2);
}

function deco(ctx, J, f, layer, o) {
  if (o.flash) return;
  if (layer === 'back') {
    band(ctx, J.bk, J.bf, 0.82, 1, 6, SANDAL);
    band(ctx, J.sh, J.be, 0, 0.45, 6, BLACK);
  } else if (layer === 'body') {
    band(ctx, J.hip, J.neck, 0.62, 1, 7, BLACK);
    band(ctx, J.fk, J.ff, 0.82, 1, 6, SANDAL);
  } else if (layer === 'front') {
    band(ctx, J.sh, J.fe, 0, 0.45, 6, BLACK);
    const m = f.move, t = f.game?.tick ?? 0;
    if (!m) return;
    if (m.id === 'rasengan') drawRasengan(ctx, J.fh.x + J.facing * 6, J.fh.y, Math.min(13, 3 + m.frame * 0.7), t);
    else if (m.id === 'grind' && m.frame < 31) drawRasengan(ctx, J.fh.x + J.facing * 6, J.fh.y, 13 + Math.sin(t * 0.9) * 2, t);
    else if (m.id === 'ult' && m.frame < 40) drawShuriken(ctx, J.fh.x, J.fh.y - 10, 0.25 + 0.6 * Math.min(1, m.frame / 32), t * 0.45);
  }
}

function aimAt(f, lim) {
  const o = f.opp;
  if (!o || !o.alive) return 0;
  return clamp(Math.atan2((o.y - 56) - (f.y - 100), Math.abs(o.x - f.x) || 1), -lim, lim);
}

// A Shadow Clone: runs at the enemy, throws a punch and a kick, then vanishes. One hit pops it.
class ShadowClone extends Entity {
  constructor(game, owner, x, delay) {
    super(game, owner);
    this.x = x; this.y = owner.y; this.vx = 0; this.vy = 0; this.facing = owner.facing;
    this.delay = delay; this.life = 280; this.mode = 'run'; this.st = 0; this.ph = rand(0, 6);
    this.hittable = true; this.onGround = true; this.hitDone = new Set();
    this.pose = { ...ST }; this.J = solve(this.pose, x, this.y, this.facing);
    this.look = { state: 'run', game, kyuubi: owner.kyuubi };
  }
  get box() { return { x: this.x - 15, y: this.y - 112, w: 30, h: 112 }; }
  onMelee(att) { if (att !== this.owner) this.poof(); }
  onBlast(x, y, r) { if (Math.hypot(this.x - x, this.y - 56 - y) < r + 25) this.poof(); }
  poof() {
    if (this.dead) return;
    this.dead = true;
    this.game.fx.smoke(this.x, this.y - 56, 8, 2.5, 24);
    this.game.play('pop');
  }
  update() {
    const g = this.game, o = this.owner.opp;
    if (this.delay > 0) {
      if (--this.delay === 0) g.fx.smoke(this.x, this.y - 56, 6, 2, 22);
      return;
    }
    this.age++;
    if (--this.life <= 0 || !this.owner.alive || !o || !o.alive || g.phase !== 'fight') { this.poof(); return; }
    const dx = o.x - this.x, py = this.y;
    if (this.mode === 'run') {
      this.facing = sgn(dx);
      this.vx = approach(this.vx, this.facing * 7.2, 0.8);
      if (this.onGround && o.y < this.y - 60 && Math.abs(dx) < 170) { this.vy = -14; this.onGround = false; }
      if (Math.abs(dx) < 62 && Math.abs(o.y - this.y) < 70) { this.mode = 'atk'; this.st = 0; }
      this.ph += Math.abs(this.vx) * 0.045 + 0.05;
    } else {
      this.st++;
      this.vx = approach(this.vx, 0, 0.8);
      const hb = this.st >= 4 && this.st <= 7 ? { id: 'p', x: 8, y: -102, w: 60, h: 34, dmg: 3.5, kb: [2, -1.5], stun: 18 }
        : this.st >= 12 && this.st <= 16 ? { id: 'k', x: 5, y: -125, w: 74, h: 64, dmg: 4.5, kb: [5, -6], stun: 22 } : null;
      if (hb && !this.hitDone.has(hb.id)) {
        const R = { x: this.facing > 0 ? this.x + hb.x : this.x - hb.x - hb.w, y: this.y + hb.y, w: hb.w, h: hb.h };
        if (!o.hidden && overlap(R, o.hurtbox())) {
          this.hitDone.add(hb.id);
          g.hit(this.owner, o, { dmg: hb.dmg, kb: hb.kb, stun: hb.stun, stop: 3, dir: this.facing, x: clamp(o.x, R.x, R.x + R.w), y: o.y - 70 });
        }
      }
      if (this.st >= 28) { this.poof(); return; }
    }
    this.vy = Math.min(this.vy + GRAV, 17);
    this.x = clamp(this.x + this.vx, 15, g.stage.w - 15);
    this.y += this.vy;
    this.onGround = false;
    if (this.y >= 0) { this.y = 0; this.vy = 0; this.onGround = true; }
    else if (this.vy >= 0) {
      for (const p of g.stage.platforms) {
        if (this.x > p.x && this.x < p.x + p.w && py <= p.y + 0.01 && this.y >= p.y) { this.y = p.y; this.vy = 0; this.onGround = true; break; }
      }
    }
    const target = this.mode === 'atk' ? CLONE_ATK(Math.min(1, this.st / 28)) : this.onGround ? ninjaRun(this.ph) : POSES.jump;
    this.pose = blend(this.pose, target, 0.5);
    this.J = solve(this.pose, this.x, this.y, this.facing);
  }
  draw(ctx) {
    if (this.delay > 0) return;
    ctx.globalAlpha = 0.9;
    drawStick(ctx, this.J, this.owner.ch, this.look, {});
    ctx.globalAlpha = 1;
  }
}
const CLONE_ATK = seq([[0, ST], [0.15, P({ lean: 0.4, fu: 1.55, fl: 1.55, bu: -0.3, bl: 0.4 })], [0.3, P({ lean: 0.38, fu: 1.5, fl: 1.5, bu: -0.3, bl: 0.4 })],
  [0.45, P({ lean: -0.3, ftu: 1.9, ftl: 1.75, btu: -0.2, btl: -0.3, fu: 0.6, fl: 1.6, bu: -0.7, bl: 0 })], [0.62, P({ lean: -0.28, ftu: 1.85, ftl: 1.7, btu: -0.2, btl: -0.3, fu: 0.6, fl: 1.6, bu: -0.7, bl: 0 })], [1, ST]]);

// The log left behind by the Substitution Jutsu.
class Log extends Entity {
  constructor(game, owner, x, y) {
    super(game, owner);
    this.x = x; this.y = y; this.vx = rand(-1, 1); this.vy = -2; this.rot = 0; this.vr = (Math.random() < 0.5 ? -1 : 1) * 0.07; this.life = 90;
  }
  update() {
    this.age++;
    this.vy += 0.5; this.x += this.vx; this.y += this.vy;
    if (Math.abs(this.rot) < Math.PI / 2) this.rot += this.vr; else this.rot = sgn(this.rot) * Math.PI / 2;
    const hh = 32 * Math.abs(Math.cos(this.rot)) + 11 * Math.abs(Math.sin(this.rot));
    if (this.y > -hh) { this.y = -hh; this.vy = 0; this.vx *= 0.8; }
    if (--this.life <= 0) { this.dead = true; this.game.fx.smoke(this.x, this.y, 5, 1.5, 18); }
  }
  draw(ctx) {
    ctx.save();
    ctx.translate(this.x, this.y); ctx.rotate(this.rot);
    if (this.life < 15) ctx.globalAlpha = this.life / 15;
    ctx.fillStyle = '#1a1210'; rrect(ctx, -13, -34, 26, 68, 7); ctx.fill();
    ctx.fillStyle = '#8a5a32'; rrect(ctx, -10.5, -31.5, 21, 63, 5); ctx.fill();
    ctx.strokeStyle = '#5e3a1d'; ctx.lineWidth = 1.6;
    ctx.beginPath(); ctx.moveTo(-4, -22); ctx.lineTo(-4, 8); ctx.moveTo(4, -10); ctx.lineTo(4, 22); ctx.stroke();
    ctx.fillStyle = '#c89a62'; ctx.beginPath(); ctx.ellipse(0, -30, 10, 3.5, 0, 0, TAU); ctx.fill();
    ctx.restore();
  }
}

// Thrown wind-blade orb: flies until it touches something, then becomes a shredding vortex.
class Rasenshuriken extends Entity {
  constructor(game, owner, x, y, ang) {
    super(game, owner);
    this.x = x; this.y = y; this.facing = owner.facing;
    this.vx = Math.cos(ang) * 14 * this.facing; this.vy = Math.sin(ang) * 14;
    this.mode = 'fly'; this.r = 28; this.R = 0; this.bt = 0; this.spin = 0; this.travel = 0;
  }
  threat(f) {
    if (this.mode === 'fly') {
      const dx = f.x - this.x;
      return sgn(dx) === sgn(this.vx) && Math.abs(dx) < 420 && Math.abs((f.y - 60) - this.y) < 110 ? 'jump' : null;
    }
    return Math.hypot(f.x - this.x, f.y - 60 - this.y) < this.R + 90 ? 'away' : null;
  }
  burst() {
    if (this.mode !== 'fly') return;
    const g = this.game;
    this.mode = 'burst'; this.vx = this.vy = 0;
    g.play('explode'); g.shake(10); g.flashA = Math.max(g.flashA, 0.3);
    g.fx.ring(this.x, this.y, '#e9fbff', 120, 18, 8);
  }
  update() {
    const g = this.game, own = this.owner;
    this.age++;
    this.spin += this.mode === 'fly' ? 0.45 : 0.7;
    if (this.mode === 'fly') {
      // Steers gently toward its target and bursts when it gets close.
      const o = own.opp;
      if (o?.alive && !o.hidden) {
        const tx = o.x - this.x, ty = o.y - 56 - this.y;
        if (Math.hypot(tx, ty) < 115) { this.burst(); return; }
        if (sgn(tx) === sgn(this.vx)) {
          const sp = Math.hypot(this.vx, this.vy), a = Math.atan2(this.vy, this.vx), want = Math.atan2(ty, tx);
          let da = want - a; while (da > Math.PI) da -= TAU; while (da < -Math.PI) da += TAU;
          const na = a + Math.max(-0.035, Math.min(0.035, da));
          this.vx = Math.cos(na) * sp; this.vy = Math.sin(na) * sp;
        }
      }
      this.x += this.vx; this.y += this.vy; this.travel += Math.hypot(this.vx, this.vy);
      if (this.age % 2 === 0) g.fx.add({ type: 'streak', x: this.x - this.vx * 2, y: this.y + rand(-16, 16), vx: -this.vx * 0.4, drag: 0.9, life: 12, size: 2.5, color: '#e9fbff' });
      for (const f of g.fighters) if (f !== own && f.alive && !f.hidden && circleRect(this.x, this.y, this.r, f.hurtbox())) this.burst();
      for (const b of g.blocks) if (!b.dead && circleRect(this.x, this.y, this.r, b.rect)) this.burst();
      popHittables(g, own, e => circleRect(this.x, this.y, this.r, e.box));
      if (this.y >= -24) { this.y = -24; this.burst(); }
      if (this.x < 30 || this.x > g.stage.w - 30 || this.travel > 1500) this.burst();
      return;
    }
    this.bt++;
    this.R = Math.min(150, this.R + 14);
    const R = this.R;
    if (this.bt % 4 === 0 && this.bt < 46) {
      for (const f of g.fighters) {
        if (f === own || !f.alive || f.hidden) continue;
        const cx = f.x, cy = f.y - 56;
        if (Math.hypot(cx - this.x, cy - this.y) > R + 18) continue;
        if (g.hit(own, f, { dmg: 1.5, kb: [0.2, -0.2], stun: 16, stop: 0, x: cx, y: cy, dir: sgn(cx - this.x), spark: '#e9fbff', p: 0.3, pierce: 0.5 }) && f.state === 'hitstun') {
          f.vx = (this.x - cx) * 0.1; f.vy = (this.y + 56 - f.y) * 0.1; // dragged into the vortex
        }
      }
    }
    for (const b of g.blocks) if (Math.hypot(b.x + 20 - this.x, b.y + 20 - this.y) < R) b.damage(3);
    for (const e of g.entities) {
      if (e === this || e.dead || Math.hypot(e.x - this.x, e.y - this.y) > R) continue;
      if (e instanceof TNT) e.detonate();
      else if (e instanceof Projectile && e.owner !== own) e.die();
    }
    popHittables(g, own, e => Math.hypot(e.x - this.x, e.y - 56 - this.y) < R);
    g.shake(3);
    if (this.bt % 2 === 0) {
      const a = rand(0, TAU);
      g.fx.add({ type: 'streak', x: this.x + Math.cos(a) * R, y: this.y + Math.sin(a) * R, vx: -Math.sin(a) * 6, vy: Math.cos(a) * 6, drag: 0.9, life: 12, size: 2.5, color: '#ffffff' });
    }
    if (this.bt === 48) {
      for (const f of g.fighters) {
        if (f === own || !f.alive || Math.hypot(f.x - this.x, f.y - 56 - this.y) > R + 40) continue;
        g.hit(own, f, { dmg: 10, kb: [9, -13], stun: 44, stop: 10, x: f.x, y: f.y - 60, dir: sgn(f.x - this.x), spark: '#ffffff', sfx: 'heavy', heavy: true, pierce: 0.5 });
      }
      g.fx.ring(this.x, this.y, '#ffffff', R + 60, 22, 10); g.fx.burst(this.x, this.y, '#d9f6ff', 24, 10, 7, 30);
      g.play('explode'); g.shake(14);
      this.dead = true;
    }
  }
  draw(ctx) {
    if (this.mode === 'fly') { drawShuriken(ctx, this.x, this.y, 0.85, this.spin); return; }
    const R = this.R, k = this.bt > 40 ? (48 - this.bt) / 8 : 1;
    ctx.save();
    ctx.globalAlpha = Math.max(0, k);
    const g = ctx.createRadialGradient(this.x, this.y, 0, this.x, this.y, R);
    g.addColorStop(0, 'rgba(255,255,255,.95)'); g.addColorStop(0.35, 'rgba(190,235,255,.55)'); g.addColorStop(1, 'rgba(120,200,255,.08)');
    ctx.fillStyle = g; ctx.beginPath(); ctx.arc(this.x, this.y, R, 0, TAU); ctx.fill();
    ctx.strokeStyle = 'rgba(255,255,255,.8)'; ctx.lineWidth = 2;
    for (let i = 0; i < 6; i++) {
      const a = this.spin + i * TAU / 6;
      ctx.beginPath(); ctx.arc(this.x, this.y, R * (0.45 + (i % 3) * 0.18), a, a + 1.4); ctx.stroke();
    }
    ctx.restore();
  }
}

const moves = {
  n1: {
    frames: 14, chain: 7, next: 'n2', lunge: [1, 5, 3], sfx: 'swing', sfxAt: 2,
    pose: seq([[0, ST], [0.3, P({ lean: 0.4, fu: 1.55, fl: 1.55, bu: -0.3, bl: 0.4 })], [0.55, P({ lean: 0.38, fu: 1.5, fl: 1.5, bu: -0.3, bl: 0.4 })], [1, ST]]),
    hits: [{ from: 4, to: 6, x: 10, y: -100, w: 56, h: 32, dmg: 5, kb: [1.8, -1.2], stun: 16, stop: 3 }],
  },
  n2: {
    frames: 14, chain: 7, next: 'n3', lunge: [1, 5, 3], sfx: 'swing', sfxAt: 2,
    pose: seq([[0, P({ lean: 0.38, fu: 1.5, fl: 1.5 })], [0.3, P({ lean: 0.45, bu: 1.6, bl: 1.55, fu: 0.3, fl: 2.3 })], [0.55, P({ lean: 0.42, bu: 1.55, bl: 1.5, fu: 0.3, fl: 2.3 })], [1, ST]]),
    hits: [{ from: 4, to: 6, x: 10, y: -100, w: 58, h: 32, dmg: 5, kb: [2, -1.5], stun: 16, stop: 3 }],
  },
  n3: {
    frames: 22, chain: 12, next: 'n4', lunge: [2, 8, 3.5], sfx: 'swing', sfxAt: 4,
    pose: seq([[0, ST], [0.32, P({ lean: -0.3, ftu: 1.9, ftl: 1.75, btu: -0.2, btl: -0.3, fu: 0.6, fl: 1.6, bu: -0.7, bl: 0 })], [0.6, P({ lean: -0.28, ftu: 1.85, ftl: 1.7, btu: -0.2, btl: -0.3, fu: 0.6, fl: 1.6, bu: -0.7, bl: 0 })], [1, ST]]),
    hits: [{ from: 6, to: 9, x: 5, y: -125, w: 78, h: 62, dmg: 7, kb: [4, -5], stun: 22 }],
  },
  // Uzumaki Barrage: a clone pops up under the opponent and they kick them skyward together.
  n4: {
    frames: 32, sfx: 'swing', sfxAt: 6,
    start(f, g) {
      if (f.onGround) { f.vy = -8.5; f.onGround = false; }
      g.fx.smoke(f.x + f.facing * 60, f.y - 20, 5, 2, 16); g.play('pop');
    },
    pose: seq([[0, ST], [0.18, P({ lean: 0.3, ftu: 0.9, ftl: -0.3, btu: 0.1, btl: -0.9 })], [0.42, P({ lean: -0.35, head: -0.2, ftu: 2.9, ftl: 3.05, btu: -0.25, btl: -0.45, fu: 0.4, fl: 1.0, bu: -0.6, bl: 0 })], [0.7, P({ lean: -0.25, ftu: 2.5, ftl: 2.7, btu: -0.2, btl: -0.4, fu: 0.4, fl: 1.0, bu: -0.6, bl: 0 })], [1, POSES.fall]]),
    hits: [{ from: 7, to: 13, x: -5, y: -170, w: 70, h: 135, dmg: 10, kb: [3.5, -13], stun: 36, stop: 7, heavy: true, sfx: 'heavy' }],
    onHit(f, t, g) { if (Math.random() < 0.5) g.popup('U-ZU-MA-KI!', f.color); },
  },
  air: {
    frames: 24, endOnLand: true, sfx: 'swing', sfxAt: 3,
    gravFn: fr => (fr < 4 ? 0.3 : 1.4),
    start(f) { f.vx = f.facing * 8; f.vy = Math.max(f.vy, 2); },
    pose: seq([[0, POSES.jump], [0.15, P({ lean: 0.2, ftu: 0.85, ftl: 0.9, btu: 0.2, btl: -1.4, fu: 1.9, fl: 2.4, bu: -0.5, bl: 0 })], [0.85, P({ lean: 0.2, ftu: 0.85, ftl: 0.9, btu: 0.2, btl: -1.4, fu: 1.9, fl: 2.4, bu: -0.5, bl: 0 })], [1, POSES.fall]]),
    hits: [{ from: 3, to: 20, x: 0, y: -62, w: 54, h: 66, dmg: 8, kb: [6, -5], stun: 22, stop: 5 }],
    onHit(f) { f.vy = -6; f.vx = -f.facing * 2.5; },
  },
  clone: {
    frames: 26,
    pose: seq([[0, ST], [0.3, SIGN], [0.8, SIGN], [1, ST]]),
    frame(f, g, m, fr) {
      if (fr !== 12) return;
      const n = f.kyuubi > 0 ? 3 : 2;
      for (let i = 0; i < n; i++) {
        const side = i % 2 ? -1 : 1;
        g.spawn(new ShadowClone(g, f, clamp(f.x + side * (42 + i * 18), 30, g.stage.w - 30), 1 + i * 5));
      }
      g.popup('SHADOW CLONE JUTSU!', f.color);
      g.play('pop');
    },
  },
  rasengan: {
    frames: 46, lunge: [15, 29, 15],
    start(f, g) { g.play('charge'); },
    pose: seq([
      [0, ST],
      [0.25, P({ lean: 0.35, fu: 1.15, fl: 1.45, bu: 1.0, bl: 1.95, ftu: 0.8, ftl: -0.1, btu: -0.5, btl: -0.9 })],
      [0.32, P({ lean: 0.35, fu: 1.15, fl: 1.45, bu: 1.0, bl: 1.95, ftu: 0.8, ftl: -0.1, btu: -0.5, btl: -0.9 })],
      [0.38, P({ lean: 0.6, fu: 1.5, fl: 1.5, bu: -0.9, bl: -0.5, ftu: 1.0, ftl: 0.3, btu: -0.8, btl: -0.6 })],
      [0.65, P({ lean: 0.6, fu: 1.5, fl: 1.5, bu: -0.9, bl: -0.5, ftu: 1.0, ftl: 0.3, btu: -0.8, btl: -0.6 })],
      [1, ST],
    ]),
    frame(f, g, m, fr) {
      if (fr === 15) { g.play('swing'); g.fx.dust(f.x, f.y, 6); }
      if (fr > 15 && fr < 30 && fr % 2) g.fx.add({ type: 'streak', x: f.x - f.facing * 20, y: f.y - rand(30, 100), vx: -f.facing * 6, drag: 0.85, life: 10, size: 2, color: '#cfefff' });
    },
    hits: [{ from: 15, to: 30, x: 14, y: -100, w: 52, h: 56, dmg: 3, kb: [1, -0.4], stun: 30, stop: 3, spark: '#9fe8ff' }],
    onHit(f, t) { f.startMove('grind'); f.move.data.t = t; },
  },
  // The Rasengan drills into the opponent, then blasts them away.
  grind: {
    frames: 38,
    pose: seq([[0, P({ lean: 0.6, fu: 1.5, fl: 1.5, bu: -0.9, bl: -0.5, ftu: 1.0, ftl: 0.3, btu: -0.8, btl: -0.6 })], [0.8, P({ lean: 0.62, fu: 1.52, fl: 1.52, bu: -0.9, bl: -0.5, ftu: 1.0, ftl: 0.3, btu: -0.8, btl: -0.6 })], [1, ST]]),
    frame(f, g, m, fr) {
      const t = m.data.t, h = f.J.fh;
      if (!t || !t.alive) return;
      if (fr < 30 && t.state === 'hitstun') {
        f.vx = 0;
        t.x = approach(t.x, clamp(f.x + f.facing * 52, 15, g.stage.w - 15), 4); t.vx = 0; t.vy = Math.min(t.vy, 0) * 0.5;
        if (fr % 5 === 0) g.hit(f, t, { dmg: 1.8, kb: [0.3, -0.2], stun: 20, stop: 1, dir: f.facing, x: h.x, y: h.y, spark: '#9fe8ff', p: 0.4 });
        if (fr % 2 === 0) { const a = rand(0, TAU); g.fx.add({ type: 'streak', x: h.x, y: h.y, vx: Math.cos(a) * 7, vy: Math.sin(a) * 7, drag: 0.85, life: 10, size: 2, color: '#d9f6ff' }); }
        g.shake(2);
      }
      if (fr === 30) {
        g.hit(f, t, { dmg: 8, kb: [15, -7], stun: 42, stop: 10, dir: f.facing, x: h.x, y: h.y, spark: '#d9f6ff', heavy: true, sfx: 'heavy' });
        g.fx.ring(h.x, h.y, '#9fe8ff', 90, 18, 8); g.fx.burst(h.x, h.y, '#bfefff', 16, 8, 6, 24);
        g.popup('RASENGAN!', '#7fd8ff');
        f.vx = -f.facing * 3;
      }
    },
  },
  // Substitution Jutsu: if anything hits him during the seal, a log takes the hit and he reappears behind the attacker.
  sub: {
    frames: 34, counter: [2, 26],
    pose: seq([[0, ST], [0.2, pose(SIGN, { ftu: 0.7, ftl: -0.2, btu: -0.3, btl: -0.8 })], [0.85, pose(SIGN, { ftu: 0.7, ftl: -0.2, btu: -0.3, btl: -0.8 })], [1, ST]]),
    onCounter(f, att, g) {
      g.spawn(new Log(g, f, f.x, f.y - 40));
      g.fx.smoke(f.x, f.y - 56, 10, 3, 28);
      g.play('pop');
      g.popup('SUBSTITUTION!', f.color);
      let tx = att.x - att.facing * 72;
      if (tx < 30 || tx > g.stage.w - 30) tx = att.x + att.facing * 72;
      f.x = clamp(tx, 20, g.stage.w - 20); f.y = Math.min(att.y, 0); f.vx = 0; f.vy = 0;
      f.onGround = f.y >= 0;
      f.invuln = 22;
      f.facing = sgn(att.x - f.x);
      g.fx.smoke(f.x, f.y - 56, 6, 2, 20);
      f.startMove('subKick');
    },
  },
  subKick: {
    frames: 26, sfx: 'swing', sfxAt: 4,
    pose: seq([[0, SIGN], [0.3, P({ lean: -0.35, ftu: 2.1, ftl: 2.3, btu: -0.2, btl: -0.3, fu: 0.9, fl: 1.8, bu: -0.6, bl: 0 })], [0.55, P({ lean: -0.3, ftu: 2.0, ftl: 2.2, btu: -0.2, btl: -0.3, fu: 0.9, fl: 1.8, bu: -0.6, bl: 0 })], [1, ST]]),
    hits: [{ from: 5, to: 10, x: 5, y: -130, w: 80, h: 76, dmg: 10, kb: [9, -7], stun: 30, stop: 6, heavy: true }],
  },
  ult: {
    frames: 66, armor: true,
    start(f, g) { g.play('charge'); },
    pose: seq([
      [0, ST],
      [0.15, P({ lean: -0.1, head: -0.3, fu: 3.0, fl: 3.1, bu: 0.6, bl: 1.7 })],
      [0.55, P({ lean: -0.1, head: -0.3, fu: 3.0, fl: 3.1, bu: 0.6, bl: 1.7 })],
      [0.62, P({ lean: 0.45, head: 0.1, fu: 1.45, fl: 1.4, bu: -0.4, bl: 0.2, ftu: 0.9, ftl: 0.1, btu: -0.5, btl: -0.7 })],
      [0.85, P({ lean: 0.45, head: 0.1, fu: 1.45, fl: 1.4, bu: -0.4, bl: 0.2, ftu: 0.9, ftl: 0.1, btu: -0.5, btl: -0.7 })],
      [1, ST],
    ]),
    frame(f, g, m, fr) {
      if (fr < 36 && fr % 2 === 0) {
        const h = f.J.fh, a = rand(0, TAU), r = rand(50, 90);
        g.fx.add({ x: h.x + Math.cos(a) * r, y: h.y - 10 + Math.sin(a) * r, vx: -Math.cos(a) * 5, vy: -Math.sin(a) * 5, life: 16, size: 3, color: '#e9fbff' });
      }
      if (fr === 38) m.data.aim = aimAt(f, 0.4);
      if (fr === 40) {
        g.spawn(new Rasenshuriken(g, f, f.x + f.facing * 50, f.y - 100, m.data.aim || 0));
        g.play('swing'); g.shake(6);
      }
    },
  },
};

const svg = (body) => `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 32 32">${body}</svg>`;

export default {
  id: 'naruto', name: 'NARUTO', title: 'The Knucklehead Ninja',
  blurb: 'Never gives up. Floods the stage with shadow clones, drills through guards with the Rasengan, and turns into Nine-Tails mode when he is nearly beaten. Triple jump.',
  color: '#ff8a1f', look, held: null, maxJumps: 3, range: 62,
  stance: ST, runPose: ninjaRun,
  stats: { hp: 110, speed: 6.2, jump: 14.6, weight: 0.97 },
  ratings: { power: 3, speed: 4, range: 3, defense: 3 },
  combo: 'n1', air: 'air', moves, drawHead, deco,
  passiveInfo: { name: 'Nine-Tails Chakra', desc: 'Once a round, below 30% health: orange chakra cloak and fox eyes, heals a little, hits harder, moves faster and makes three clones.' },
  abilities: [
    { name: 'Shadow Clone Jutsu', desc: 'Two clones (three in Nine-Tails mode) rush the opponent, punch, kick and vanish. One hit pops a clone.', cd: 480, move: 'clone',
      icon: svg('<g stroke="#1a1210" stroke-width="1.6"><circle cx="20" cy="9" r="5" fill="#ffd23a" opacity=".55"/><path d="M14 30 V19 Q20 14 26 19 V30z" fill="#ff8a1f" opacity=".55"/><circle cx="11" cy="11" r="5" fill="#ffd23a"/><path d="M5 31 V21 Q11 16 17 21 V31z" fill="#ff8a1f"/></g><circle cx="27" cy="6" r="3" fill="#e7e2dc"/><circle cx="29" cy="11" r="2.2" fill="#e7e2dc"/>') },
    { name: 'Rasengan', desc: 'Charges a spinning chakra sphere, dashes in and drills it into the opponent before it blasts them away.', cd: 420, move: 'rasengan',
      icon: svg('<circle cx="16" cy="16" r="12" fill="#7fd8ff" stroke="#1a1210" stroke-width="1.8"/><path d="M16 6 A10 10 0 0 1 26 16 M16 26 A10 10 0 0 1 6 16 M9 9 A9 9 0 0 1 23 9" fill="none" stroke="#fff" stroke-width="2"/><circle cx="16" cy="16" r="4" fill="#fff"/>') },
    { name: 'Substitution Jutsu', desc: 'A counter. If he is hit during the hand seal, a log takes it and he reappears behind the attacker with a kick.', cd: 360, move: 'sub',
      icon: svg('<rect x="9" y="4" width="14" height="25" rx="4" fill="#8a5a32" stroke="#1a1210" stroke-width="1.8"/><ellipse cx="16" cy="6" rx="6" ry="2.5" fill="#c89a62"/><path d="M13 12 v10 M19 14 v9" stroke="#5e3a1d" stroke-width="1.4"/><circle cx="5" cy="24" r="3.5" fill="#e7e2dc"/><circle cx="27" cy="21" r="3" fill="#e7e2dc"/><circle cx="26" cy="27" r="2.4" fill="#e7e2dc"/>') },
  ],
  ult: { name: 'Rasenshuriken', call: 'Rasenshuriken!', desc: 'Throws a screaming orb of wind blades that curves toward the opponent and bursts near them into a shredding vortex that sucks them in.', move: 'ult',
    icon: svg('<path d="M16 2 L19 13 L16 16 L13 13z M30 16 L19 19 L16 16 L19 13z M16 30 L13 19 L16 16 L19 19z M2 16 L13 13 L16 16 L13 19z" fill="#e9fbff" stroke="#3b7bd6" stroke-width="1.4"/><circle cx="16" cy="16" r="6" fill="#7fd8ff" stroke="#1a1210" stroke-width="1.6"/><circle cx="16" cy="16" r="2.5" fill="#fff"/>') },
  // Nine-Tails chakra: once per round, below 30% health.
  passive(f, g) {
    if (f.kyuubiUsed || !f.alive || f.hp <= 0 || f.hp >= f.maxHp * 0.3) return;
    f.kyuubiUsed = true; f.kyuubi = 720;
    f.hp = Math.min(f.maxHp, f.hp + 6);
    g.popup('NINE-TAILS CHAKRA!', '#ff8a1f');
    g.fx.ring(f.x, f.y - 60, '#ff8a1f', 150, 22, 9);
    g.flashA = Math.max(g.flashA, 0.3); g.shake(8); g.play('power');
  },
  aiCounter: 'a3',
  ai(f, o, g) {
    const dx = Math.abs(o.x - f.x), dy = o.y - f.y;
    if (f.cd[0] <= 0 && dx > 160 && dx < 700 && Math.random() < 0.6) return 'a1';
    if (f.cd[1] <= 0 && dx > 90 && dx < 300 && Math.abs(dy) < 60 && o.state !== 'guard' && Math.random() < 0.6) return 'a2';
    if (f.cd[2] <= 0 && g.incoming(f) && Math.random() < 0.5) return 'a3';
    return null;
  },
  ultOk(f, o) { return o.alive && Math.abs(o.x - f.x) < 900 && Math.abs(o.y - f.y) < 260; },
};
