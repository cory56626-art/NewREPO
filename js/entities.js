// World objects that abilities create: blocks, projectiles, TNT, anvils, beams.
// threat(f) tells the CPU how to avoid an object: 'dodge' (jump or block), 'jump', 'guard' or 'away'.
// Objects with hittable = true (Naruto's clones) can be popped by anything that hits fighters.
import { clamp, rand, sgn, circleRect, segDist, overlap, nextId, TAU } from './core.js';
import { beamLoop } from './audio.js';

const DIRT = ['#8a5a32', '#6e4526', '#a3703f'];

export class Entity {
  constructor(game, owner) { this.game = game; this.owner = owner; this.id = nextId(); this.dead = false; this.age = 0; }
  update() {}
  draw() {}
  threat() { return null; }
}

// Enemy clones and other hittable objects inside a circle or along a segment.
export function popHittables(g, owner, test) {
  for (const e of g.entities) if (e.hittable && !e.dead && e.owner !== owner && test(e)) e.poof();
}

// A placeable grass block: solid to fighters, breakable by anything.
export class Block extends Entity {
  constructor(game, owner, x, y) {
    super(game, owner);
    this.x = x; this.y = y; this.hp = this.max = 30; this.life = 780; this.solid = true; this.pop = 10;
    this.seed = (Math.random() * 1e4) | 0;
    this.rect = { x, y, w: 40, h: 40 };
  }
  damage(n) {
    if (this.dead) return;
    this.hp -= n;
    this.game.fx.debris(this.x + 20, this.y + 20, DIRT, 3);
    if (this.hp <= 0) this.break(); else this.game.play('thunk');
  }
  break() {
    if (this.dead) return;
    this.dead = true;
    this.game.fx.debris(this.x + 20, this.y + 20, [...DIRT, '#5dbb3f'], 14);
    this.game.play('crumble');
  }
  update() { this.age++; if (this.pop > 0) this.pop--; if (--this.life <= 0) this.break(); }
  draw(ctx) {
    const s = 1 + this.pop * 0.025;
    ctx.save();
    if (this.life < 60 && this.life % 10 < 5) ctx.globalAlpha = 0.5;
    ctx.translate(this.x + 20, this.y + 20); ctx.scale(s, s);
    ctx.fillStyle = '#2a170c'; ctx.fillRect(-21, -21, 42, 42);
    ctx.fillStyle = '#8a5a32'; ctx.fillRect(-19, -19, 38, 38);
    let r = this.seed;
    const rnd = () => (r = (r * 9301 + 49297) % 233280) / 233280;
    for (let i = 0; i < 9; i++) {
      ctx.fillStyle = rnd() < 0.5 ? '#6e4526' : '#a3703f';
      ctx.fillRect(-19 + ((rnd() * 8) | 0) * 4.75, -19 + ((rnd() * 8) | 0) * 4.75, 4.75, 4.75);
    }
    ctx.fillStyle = '#5dbb3f'; ctx.fillRect(-19, -19, 38, 8);
    ctx.fillStyle = '#4a9a31';
    for (let i = 0; i < 4; i++) ctx.fillRect(-19 + i * 9.5, -11, 4.75, 3 + (i % 2) * 4);
    const d = 1 - this.hp / this.max;
    if (d > 0.3) {
      ctx.strokeStyle = '#1d0f07'; ctx.lineWidth = 2; ctx.beginPath();
      ctx.moveTo(-10, -12); ctx.lineTo(-2, -2); ctx.lineTo(-8, 8);
      if (d > 0.6) { ctx.moveTo(-2, -2); ctx.lineTo(10, 4); ctx.lineTo(14, 14); ctx.moveTo(6, -16); ctx.lineTo(2, -6); }
      ctx.stroke();
    }
    ctx.restore();
  }
}

export class Projectile extends Entity {
  constructor(game, owner, x, y, vx, vy) {
    super(game, owner);
    Object.assign(this, { x, y, vx, vy });
    this.r = 8; this.grav = 0; this.life = 120; this.clashes = true; this.dmg = 5;
  }
  update() {
    const g = this.game;
    this.age++;
    this.vy += this.grav; this.x += this.vx; this.y += this.vy;
    for (const f of g.fighters) {
      if (f === this.owner || !f.alive || f.hidden || f.invuln > 0) continue;
      if (circleRect(this.x, this.y, this.r, f.hurtbox())) { this.hitFighter(f); if (this.dead) return; }
    }
    for (const b of g.blocks) {
      if (!b.dead && circleRect(this.x, this.y, this.r, b.rect)) { this.hitBlock(b); if (this.dead) return; }
    }
    for (const t of g.entities) {
      if (t instanceof TNT && !t.dead && Math.hypot(t.x - this.x, t.y - this.y) < this.r + 16) { t.detonate(); this.die(); return; }
      if (t.hittable && !t.dead && t.owner !== this.owner && circleRect(this.x, this.y, this.r, t.box)) { t.poof(); this.die(); return; }
    }
    if (this.y >= 0) { this.hitGround(); return; }
    if (this.x < -60 || this.x > g.stage.w + 60 || --this.life <= 0) this.die();
  }
  hitFighter() {}
  hitBlock(b) { b.damage(this.dmg * 1.5); this.die(); }
  hitGround() { this.die(); }
  die() { this.dead = true; }
  threat(f) {
    const dx = f.x - this.x;
    if (this.stuck || sgn(dx) !== sgn(this.vx) || Math.abs(dx) > 260 || Math.abs((f.y - 60) - this.y) > 90) return null;
    return 'dodge';
  }
}

export class KiBlast extends Projectile {
  constructor(game, owner, x, y, ang) {
    const sp = 12.5;
    super(game, owner, x, y, Math.cos(ang) * sp * owner.facing, Math.sin(ang) * sp);
    this.tint = owner.blue > 0 || owner.ui > 0 ? '170,225,255' : owner.ssj > 0 ? '255,220,80' : null;
    this.gold = !!this.tint;
    this.r = this.gold ? 12 : 9; this.dmg = this.gold ? 7 : 6; this.life = 100; this.trail = [];
  }
  update() {
    this.trail.push({ x: this.x, y: this.y });
    if (this.trail.length > 7) this.trail.shift();
    super.update();
  }
  hitFighter(f) {
    this.game.hit(this.owner, f, { dmg: this.dmg, kb: [3, -2.5], stun: 14, stop: 3, x: this.x, y: this.y, dir: sgn(this.vx), spark: this.gold ? '#ffe14d' : '#8fe6ff', p: 0.6 });
    this.die();
  }
  die() {
    if (this.dead) return;
    this.dead = true;
    const g = this.game;
    g.fx.burst(this.x, this.y, this.gold ? '#ffe680' : '#a9ecff', 8, 4, 4, 16);
    g.fx.ring(this.x, this.y, '#cff6ff', 26, 12, 3);
    g.play('pop');
  }
  draw(ctx) {
    const c1 = this.tint || '90,200,255';
    this.trail.forEach((t, i) => {
      ctx.fillStyle = `rgba(${c1},${(i + 1) / this.trail.length * 0.35})`;
      ctx.beginPath(); ctx.arc(t.x, t.y, this.r * (0.4 + i / 14), 0, TAU); ctx.fill();
    });
    const gr = ctx.createRadialGradient(this.x, this.y, 0, this.x, this.y, this.r * 2.2);
    gr.addColorStop(0, '#fff'); gr.addColorStop(0.35, `rgba(${c1},.95)`); gr.addColorStop(1, `rgba(${c1},0)`);
    ctx.fillStyle = gr; ctx.beginPath(); ctx.arc(this.x, this.y, this.r * 2.2, 0, TAU); ctx.fill();
    ctx.fillStyle = '#fff'; ctx.beginPath(); ctx.arc(this.x, this.y, this.r * 0.55, 0, TAU); ctx.fill();
  }
}

export class Arrow extends Projectile {
  constructor(game, owner, x, y, vx, vy) {
    super(game, owner, x, y, vx, vy);
    this.r = 5; this.grav = 0.16; this.dmg = 8; this.life = 160; this.stuck = 0; this.ang = Math.atan2(vy, vx);
  }
  update() {
    if (this.stuck) { if (--this.stuck <= 0) this.dead = true; return; }
    this.ang = Math.atan2(this.vy, this.vx);
    super.update();
  }
  hitFighter(f) {
    this.game.hit(this.owner, f, { dmg: this.dmg, kb: [4, -3], stun: 18, stop: 3, x: this.x, y: this.y, dir: sgn(this.vx), p: 0.7 });
    this.dead = true;
  }
  hitBlock(b) { b.damage(8); this.stick(); }
  hitGround() { this.y = 0; this.stick(); }
  stick() { this.vx = this.vy = 0; this.stuck = 90; this.clashes = false; this.game.play('thunk'); }
  die() {
    if (this.dead) return;
    this.dead = true;
    this.game.fx.debris(this.x, this.y, ['#8a6a44', '#ddd'], 4);
  }
  draw(ctx) {
    ctx.save();
    ctx.translate(this.x, this.y); ctx.rotate(this.ang);
    if (this.stuck && this.stuck < 30) ctx.globalAlpha = this.stuck / 30;
    ctx.strokeStyle = '#1a120c'; ctx.lineWidth = 5; ctx.lineCap = 'round';
    ctx.beginPath(); ctx.moveTo(-32, 0); ctx.lineTo(0, 0); ctx.stroke();
    ctx.strokeStyle = '#a8814f'; ctx.lineWidth = 2.5;
    ctx.beginPath(); ctx.moveTo(-32, 0); ctx.lineTo(-2, 0); ctx.stroke();
    ctx.fillStyle = '#cfd3da'; ctx.strokeStyle = '#1a120c'; ctx.lineWidth = 1.5;
    ctx.beginPath(); ctx.moveTo(4, 0); ctx.lineTo(-5, -4.5); ctx.lineTo(-5, 4.5); ctx.closePath(); ctx.fill(); ctx.stroke();
    ctx.fillStyle = '#f4f1ea';
    ctx.beginPath(); ctx.moveTo(-26, 0); ctx.lineTo(-36, -6); ctx.lineTo(-33, 0); ctx.lineTo(-36, 6); ctx.closePath(); ctx.fill(); ctx.stroke();
    ctx.restore();
  }
}

// Lit TNT: bounces, can be smacked back by any melee hit, chain-reacts.
export class TNT extends Entity {
  constructor(game, owner, x, y, vx, vy) {
    super(game, owner);
    Object.assign(this, { x, y, vx, vy });
    this.fuse = 96; this.rot = 0; this.vr = vx * 0.02;
  }
  get box() { return { x: this.x - 14, y: this.y - 14, w: 28, h: 28 }; }
  onMelee(att) {
    this.vx = att.facing * 11; this.vy = -7; this.vr = att.facing * 0.3; this.owner = att;
    this.game.popup('RETURN TO SENDER!', att.color);
  }
  update() {
    const g = this.game;
    this.age++;
    this.vy += 0.5; this.x += this.vx; this.y += this.vy; this.rot += this.vr;
    let floor = 0;
    for (const p of g.stage.platforms) if (this.x > p.x && this.x < p.x + p.w && this.y - this.vy + 13 <= p.y + 1) floor = Math.min(floor, p.y);
    for (const b of g.blocks) if (this.x > b.x - 6 && this.x < b.x + 46 && this.y - this.vy + 13 <= b.y + 1) floor = Math.min(floor, b.y);
    if (this.y + 13 >= floor && this.vy >= 0) {
      this.y = floor - 13; this.vy *= -0.35; this.vx *= 0.72; this.vr *= 0.6;
      if (Math.abs(this.vy) < 1.2) { this.vy = 0; this.rot *= 0.8; }
    }
    if (this.x < 14) { this.x = 14; this.vx = Math.abs(this.vx) * 0.6; }
    if (this.x > g.stage.w - 14) { this.x = g.stage.w - 14; this.vx = -Math.abs(this.vx) * 0.6; }
    if (this.fuse % 12 === 0) g.play('fuse');
    if (--this.fuse <= 0) this.detonate();
  }
  detonate() {
    if (this.dead) return;
    this.dead = true;
    this.game.explode(this.x, this.y, 135, 22, this.owner, 15);
  }
  threat(f) { return Math.hypot(f.x - this.x, f.y - 50 - this.y) < 180 && this.fuse < 55 ? 'away' : null; }
  draw(ctx) {
    ctx.save();
    ctx.translate(this.x, this.y); ctx.rotate(this.rot);
    ctx.fillStyle = '#1a0a08'; ctx.fillRect(-15, -15, 30, 30);
    ctx.fillStyle = '#d8322b'; ctx.fillRect(-13, -13, 26, 26);
    ctx.fillStyle = '#a11f1a'; for (let i = 0; i < 4; i++) ctx.fillRect(-13 + i * 6.5, -13, 3, 26);
    ctx.fillStyle = '#f4efe6'; ctx.fillRect(-13, -5, 26, 10);
    ctx.fillStyle = '#1a0a08'; ctx.font = '900 8px Rubik, Arial, sans-serif'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    ctx.fillText('TNT', 0, 0.5);
    ctx.strokeStyle = '#2a2a2a'; ctx.lineWidth = 2.5; ctx.beginPath(); ctx.moveTo(0, -15); ctx.quadraticCurveTo(4, -20, 2, -24); ctx.stroke();
    if (this.fuse < 45 && this.fuse % 8 < 4) { ctx.fillStyle = 'rgba(255,255,255,.7)'; ctx.fillRect(-13, -13, 26, 26); }
    ctx.fillStyle = this.age % 4 < 2 ? '#ffd23f' : '#ff7a1a';
    ctx.beginPath(); ctx.arc(2, -25, 3.5 + Math.random() * 1.5, 0, TAU); ctx.fill();
    ctx.restore();
  }
}

// Falls from the sky with a growing warning shadow.
export class Anvil extends Entity {
  constructor(game, owner, x) {
    super(game, owner);
    this.x = x; this.y = -950; this.vy = 9; this.landed = 0; this.hitSet = new Set(); this.tilt = rand(-0.15, 0.15);
  }
  update() {
    const g = this.game;
    this.age++;
    if (this.landed) { if (++this.landed > 45) this.dead = true; return; }
    this.vy = Math.min(this.vy + 0.8, 26);
    this.y += this.vy;
    const R = { x: this.x - 28, y: this.y - 34, w: 56, h: 34 };
    for (const f of g.fighters) {
      if (f === this.owner || !f.alive || f.hidden || this.hitSet.has(f.id)) continue;
      if (overlap(R, f.hurtbox())) {
        this.hitSet.add(f.id);
        if (g.hit(this.owner, f, { dmg: 15, kb: [2, 9], dir: sgn(f.x - this.x) || 1, stun: 34, stop: 6, x: f.x, y: this.y - 17, spark: '#dfe3ea', sfx: 'clang', heavy: true, blunt: true, pierce: 0.6 })) {
          g.popup("ANVIL'D!", '#dfe3ea');
        }
      }
    }
    for (const b of g.blocks) if (overlap(R, b.rect)) b.break();
    popHittables(g, this.owner, e => overlap(R, e.box));
    if (this.y >= 0) {
      this.y = 0; this.landed = 1;
      // Shockwave: a near miss on the ground still hurts.
      for (const f of g.fighters) {
        if (f === this.owner || !f.alive || f.hidden || this.hitSet.has(f.id) || !f.onGround || Math.abs(f.x - this.x) > 85) continue;
        g.hit(this.owner, f, { dmg: 4, kb: [5, -5], dir: sgn(f.x - this.x) || 1, stun: 20, stop: 3, x: f.x, y: f.y - 20, spark: '#dfe3ea', sfx: null, blunt: true, pierce: 0.6 });
      }
      g.shake(7); g.fx.dust(this.x, 0, 10); g.fx.debris(this.x, -6, ['#6c6f78', '#3c3e44'], 5); g.play('clang');
    }
  }
  threat(f) { return !this.landed && Math.abs(f.x - this.x) < 90 ? 'away' : null; }
  drawUnder(ctx) {
    if (this.landed) return;
    const k = clamp(1 - -this.y / 950, 0.1, 1);
    ctx.fillStyle = `rgba(20,8,8,${0.15 + k * 0.35})`;
    ctx.beginPath(); ctx.ellipse(this.x, 0, 34 * k + 8, 7 * k + 2, 0, 0, TAU); ctx.fill();
    ctx.strokeStyle = `rgba(255,59,59,${0.35 + 0.4 * Math.abs(Math.sin(this.age * 0.3))})`;
    ctx.lineWidth = 3; ctx.beginPath(); ctx.ellipse(this.x, 0, 40, 9, 0, 0, TAU); ctx.stroke();
  }
  draw(ctx) {
    ctx.save();
    ctx.translate(this.x, this.y); ctx.rotate(this.landed ? 0 : this.tilt);
    if (this.landed > 30) ctx.globalAlpha = (45 - this.landed) / 15;
    ctx.fillStyle = '#14161a';
    ctx.beginPath();
    ctx.moveTo(-34, -40); ctx.lineTo(34, -40); ctx.lineTo(34, -28); ctx.lineTo(16, -22); ctx.lineTo(14, -10);
    ctx.lineTo(26, -4); ctx.lineTo(26, 2); ctx.lineTo(-26, 2); ctx.lineTo(-26, -4); ctx.lineTo(-14, -10); ctx.lineTo(-16, -22);
    ctx.lineTo(-40, -30); ctx.closePath(); ctx.fill();
    ctx.fillStyle = '#5d626d';
    ctx.beginPath();
    ctx.moveTo(-31, -37); ctx.lineTo(31, -37); ctx.lineTo(31, -30); ctx.lineTo(13, -24); ctx.lineTo(11, -9);
    ctx.lineTo(23, -2); ctx.lineTo(-23, -2); ctx.lineTo(-11, -9); ctx.lineTo(-13, -24); ctx.lineTo(-35, -31); ctx.closePath(); ctx.fill();
    ctx.fillStyle = '#8f96a3'; ctx.fillRect(-31, -37, 62, 4);
    ctx.restore();
  }
}

// The big energy beam. Multi-hits along its length and can clash with a rival beam.
export class Beam extends Entity {
  constructor(game, owner, ang) {
    super(game, owner);
    this.ang = ang; this.facing = owner.facing; this.len = 0; this.life = 64;
    this.w = owner.blue > 0 ? 64 : owner.ssj > 0 || owner.ui > 0 ? 56 : 48; this.hits = new Map(); this.snd = game.silent ? { stop() {} } : beamLoop();
  }
  get o() {
    const J = this.owner.J;
    return { x: (J.fh.x + J.bh.x) / 2 + this.facing * 6, y: (J.fh.y + J.bh.y) / 2 };
  }
  get dir() { return { x: Math.cos(this.ang) * this.facing, y: Math.sin(this.ang) }; }
  get tip() { const o = this.o, d = this.dir; return { x: o.x + d.x * this.len, y: o.y + d.y * this.len }; }
  touching(f, extra = 0) {
    const o = this.o, t = this.tip, hb = f.hurtbox();
    for (const py of [hb.y + 14, hb.y + hb.h / 2, hb.y + hb.h - 10]) {
      if (segDist(f.x, py, o.x, o.y, t.x, t.y) < this.w / 2 + 12 + extra) return true;
    }
    return false;
  }
  end() { if (this.dead) return; this.dead = true; this.snd.stop(); }
  threat(f) { return Math.abs((f.y - 60) - this.o.y) < 110 && sgn(f.x - this.o.x) === this.facing ? 'guard' : null; }
  update() {
    const g = this.game, own = this.owner;
    if (!own.alive || own.state !== 'move' || !own.move || own.move.id !== 'ult') { this.end(); return; }
    this.age++;
    const o = this.o;
    const c = g.clash;
    if (c && (c.a === this || c.b === this)) {
      this.ang = Math.atan2(c.y - o.y, (c.x - o.x) * this.facing);
      this.len = Math.max(10, Math.hypot(c.x - o.x, c.y - o.y));
      return;
    }
    const d = this.dir;
    const maxLen = Math.min(2600, d.x > 0 ? (g.stage.w + 120 - o.x) / d.x : (o.x + 120) / -d.x);
    this.len = Math.min(this.len + 75, maxLen);
    const tip = this.tip;
    for (const f of g.fighters) {
      if (f === own || !f.alive || f.hidden) continue;
      if (this.touching(f)) {
        const last = this.hits.get(f.id) ?? -99;
        if (this.age - last >= 5) {
          this.hits.set(f.id, this.age);
          g.hit(own, f, { dmg: 2.2, kb: [3.2, -1.6], stun: 14, stop: 0, x: f.x, y: f.y - 60, dir: this.facing, spark: '#c6f4ff', p: 0.35, pierce: 0.3 });
        }
      }
    }
    for (const b of g.blocks) if (segDist(b.x + 20, b.y + 20, o.x, o.y, tip.x, tip.y) < this.w / 2 + 20) b.damage(8);
    popHittables(g, own, e => segDist(e.x, e.y - 56, o.x, o.y, tip.x, tip.y) < this.w / 2 + 20);
    for (const e of g.entities) {
      if (e === this || e.dead || e.owner === own) continue;
      if (e instanceof TNT) { if (segDist(e.x, e.y, o.x, o.y, tip.x, tip.y) < this.w / 2 + 14) e.detonate(); }
      else if (e instanceof KiBlast || e instanceof Arrow) { if (segDist(e.x, e.y, o.x, o.y, tip.x, tip.y) < this.w / 2 + 8) e.die(); }
    }
    if (this.age % 3 === 0) {
      const k = Math.random();
      g.fx.add({ x: o.x + d.x * this.len * k, y: o.y + d.y * this.len * k + rand(-this.w / 2, this.w / 2), vx: d.x * 6, vy: rand(-1, 1), drag: 0.9, life: 16, size: 4, color: '#e6fbff' });
    }
    g.shake(2.5);
    if (--this.life <= 0) {
      for (const f of g.fighters) {
        if (f !== own && f.alive && this.touching(f, 20)) {
          g.hit(own, f, { dmg: 11, kb: [13, -9], stun: 42, stop: 10, x: f.x, y: f.y - 60, dir: this.facing, spark: '#ffffff', sfx: 'heavy', heavy: true, pierce: 0.35 });
        }
      }
      g.fx.burst(tip.x, tip.y, '#bdf4ff', 18, 9, 7, 30);
      g.fx.ring(tip.x, tip.y, '#ffffff', 110, 20, 8);
      this.end();
    }
  }
  draw(ctx) {
    const o = this.o, d = this.dir, L = this.len;
    const grow = Math.min(1, this.age / 6) * (this.life < 10 ? this.life / 10 : 1);
    const w = this.w * (1 + Math.sin(this.age * 0.8) * 0.08) * grow;
    ctx.save();
    ctx.translate(o.x, o.y); ctx.rotate(Math.atan2(d.y, d.x));
    const layers = [[w * 1.6, 'rgba(40,120,255,.22)'], [w, 'rgba(80,180,255,.7)'], [w * 0.64, '#a9e9ff'], [w * 0.32, '#ffffff']];
    for (const [ww, c] of layers) {
      ctx.fillStyle = c;
      ctx.beginPath();
      ctx.moveTo(0, -ww * 0.3); ctx.lineTo(L, -ww / 2);
      ctx.arc(L, 0, ww / 2, -Math.PI / 2, Math.PI / 2);
      ctx.lineTo(0, ww * 0.3); ctx.closePath(); ctx.fill();
    }
    ctx.strokeStyle = 'rgba(255,255,255,.65)'; ctx.lineWidth = 2;
    for (let i = 0; i < 3; i++) {
      const yy = Math.sin(this.age * 0.5 + i * 2) * w * 0.28;
      ctx.beginPath(); ctx.moveTo(10, yy); ctx.lineTo(L * (0.5 + 0.5 * ((this.age * 0.07 + i * 0.3) % 1)), yy * 0.6); ctx.stroke();
    }
    const gr = ctx.createRadialGradient(0, 0, 0, 0, 0, w * 0.9);
    gr.addColorStop(0, '#fff'); gr.addColorStop(0.5, 'rgba(140,220,255,.9)'); gr.addColorStop(1, 'rgba(60,150,255,0)');
    ctx.fillStyle = gr; ctx.beginPath(); ctx.arc(0, 0, w * 0.9, 0, TAU); ctx.fill();
    ctx.restore();
  }
}
