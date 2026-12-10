// A fighter: physics, a small state machine, and data-driven moves.
import { GRAV, MAX_FALL, TAU, clamp, sgn, approach, overlap } from './core.js';
import { POSES, solve, blend, idlePose, runPose, winPose, drawStick, mkPose } from './stickman.js';

export const NO_INPUT = Object.freeze({ left: false, right: false, down: false, jump: false, attack: false, a1: false, a2: false, a3: false, ult: false, mash: false });
const HW = 15;

export class Fighter {
  constructor(game, ch, slot, ctrl, color) {
    this.game = game; this.ch = ch; this.slot = slot; this.ctrl = ctrl; this.color = color;
    this.id = 'f' + slot; this.name = ch.name; this.maxHp = ch.stats.hp; this.h = 112;
    this.stats = { hits: 0, dmg: 0, maxCombo: 0 };
    this.energy = 0;
    this.reset(0, 1);
  }

  reset(x, facing) {
    Object.assign(this, {
      x, y: 0, vx: 0, vy: 0, facing, hp: this.maxHp, ghostHp: this.maxHp, state: 'idle', st: 0, move: null,
      hitstun: 0, invuln: 0, onGround: true, onPlatform: false, jumps: this.ch.maxJumps || 2, cd: [0, 0, 0],
      ssj: 0, flash: 0, hidden: false, dropT: 0, combo: 0, comboT: 0, held: this.ch.held || null,
      pose: mkPose({ ...POSES.stance }), runPh: 0, flip: 0, tumble: 0, ragdoll: null, alive: true,
      lastInput: NO_INPUT, armorT: 0, landT: 0,
    });
    this.J = solve(this.pose, x, 0, facing, this.ch.scale || 1);
  }

  get opp() { return this.game.fighters.find(f => f !== this); }
  hurtbox() { const h = this.state === 'guard' ? 98 : this.h; return { x: this.x - HW, y: this.y - h, w: HW * 2, h }; }
  mult() { return this.ssj > 0 ? 1.3 : 1; }
  setState(s) { if (this.state !== s) { this.state = s; this.st = 0; } }
  faceOpp() { const o = this.opp; if (o && Math.abs(o.x - this.x) > 4) this.facing = sgn(o.x - this.x); }

  update() {
    const g = this.game;
    if (!this.alive) { this.ragdoll?.update(g); return; }
    const inp = g.phase === 'fight' ? this.ctrl.read(this, g) : NO_INPUT;
    this.lastInput = inp;
    this.st++;
    for (let i = 0; i < 3; i++) if (this.cd[i] > 0) this.cd[i]--;
    if (this.invuln > 0) this.invuln--;
    if (this.flash > 0) this.flash--;
    if (this.dropT > 0) this.dropT--;
    if (this.armorT > 0) this.armorT--;
    if (this.landT > 0) this.landT--;
    if (this.comboT > 0 && --this.comboT === 0) this.combo = 0;
    if (this.ghostHp > this.hp) this.ghostHp = Math.max(this.hp, this.ghostHp - (this.state === 'hitstun' ? 0.15 : 0.9));
    if (this.ssj > 0) {
      this.ssj--;
      if (g.tick % 3 === 0) g.fx.add({ x: this.x + (Math.random() - 0.5) * 40, y: this.y - Math.random() * 100, vy: -2.5, drag: 0.97, life: 22, size: 4, color: '#ffe766' });
      if (this.ssj === 0) g.fx.burst(this.x, this.y - 70, '#fff3a6', 14, 5);
    }
    if (g.phase === 'fight') this.energy = Math.min(100, this.energy + 0.045);

    if (this.state === 'hitstun') {
      if (--this.hitstun <= 0) this.setState(this.onGround ? 'idle' : 'air');
    } else if (this.state === 'move') {
      this.updateMove(inp);
    } else {
      this.updateFree(inp);
    }
    this.physics();
    this.animate();
  }

  updateFree(inp) {
    const g = this.game, ch = this.ch;
    if (g.winner === this) { if (this.onGround) { this.vx = approach(this.vx, 0, 1); this.setState('win'); } return; }
    if (this.state === 'win') this.setState('idle');
    if (inp.ult && this.energy >= 100 && (!ch.ult.canUse || ch.ult.canUse(this, g))) {
      this.energy = 0;
      g.ultStart(this);
      this.startMove(ch.ult.move);
      return;
    }
    for (let i = 0; i < 3; i++) {
      const ab = ch.abilities[i];
      if (inp['a' + (i + 1)] && this.cd[i] <= 0 && (!ab.canUse || ab.canUse(this, g))) {
        this.cd[i] = ab.cd;
        this.startMove(ab.move);
        return;
      }
    }
    if (inp.attack) { this.startMove(this.onGround ? ch.combo : ch.air); return; }
    if (inp.down && inp.jump && this.onGround && this.onPlatform) {
      this.dropT = 14; this.y += 3; this.onGround = false; this.setState('air');
      return;
    }
    if (inp.down && this.onGround) {
      this.setState('guard');
      this.vx = approach(this.vx, 0, 1.2);
      this.faceOpp();
      return;
    }
    if (inp.jump && this.jumps > 0) {
      const first = this.onGround;
      this.vy = -(first ? ch.stats.jump : ch.stats.jump * 0.92);
      this.jumps--; this.onGround = false; this.flip = first ? 0 : 0.001;
      g.fx.dust(this.x, this.y, first ? 6 : 3);
      g.play('jump');
      this.setState('air');
    }
    const dir = (inp.right ? 1 : 0) - (inp.left ? 1 : 0);
    const spd = ch.stats.speed * (this.ssj > 0 ? 1.22 : 1);
    if (dir) { this.vx = approach(this.vx, dir * spd, this.onGround ? 1.1 : 0.55); this.facing = dir; }
    else if (this.onGround) this.vx = approach(this.vx, 0, 1.0);
    else this.vx *= 0.99;
    if (!dir) this.faceOpp();
    this.setState(this.onGround ? (dir ? 'run' : 'idle') : 'air');
  }

  startMove(id) {
    const def = this.ch.moves[id];
    if (!def) return;
    const m = { def, id, frame: 0, hit: new Set(), data: {}, queued: false };
    this.move = m;
    this.state = 'move'; this.st = 0;
    if (def.held !== undefined) this.held = def.held;
    if (def.sfx && def.sfxAt == null) this.game.play(def.sfx);
    def.start?.(this, this.game, m);
  }

  updateMove(inp) {
    const m = this.move, d = m.def, g = this.game;
    const fr = ++m.frame;
    if (inp.attack) m.queued = true;
    if (d.next && m.queued && fr >= d.chain) { this.startMove(d.next); return; }
    if (d.sfx && fr === d.sfxAt) g.play(d.sfx);
    if (d.lunge && fr >= d.lunge[0] && fr <= d.lunge[1]) this.vx = this.facing * d.lunge[2];
    if (d.drift) {
      const dir = (inp.right ? 1 : 0) - (inp.left ? 1 : 0);
      if (dir) this.vx = approach(this.vx, dir * this.ch.stats.speed * 0.8, 0.4);
    }
    d.frame?.(this, g, m, fr);
    if (this.move !== m || this.state !== 'move') return;
    if (d.hits) for (const hb of d.hits) if (fr >= hb.from && fr <= hb.to) this.applyHitbox(hb, m);
    if (this.move !== m) return;
    if (d.endOnLand && this.onGround && fr > 3) { this.endMove(); return; }
    if (fr >= d.frames) this.endMove();
  }

  hbRect(hb) {
    return { x: this.facing > 0 ? this.x + hb.x : this.x - hb.x - hb.w, y: this.y + hb.y, w: hb.w, h: hb.h };
  }

  applyHitbox(hb, m) {
    const g = this.game, R = this.hbRect(hb), key = hb.id || 'h';
    for (const t of g.fighters) {
      if (t === this || !t.alive || t.hidden || t.invuln > 0 || m.hit.has(key + t.id)) continue;
      if (overlap(R, t.hurtbox())) {
        m.hit.add(key + t.id);
        const landed = g.hit(this, t, {
          dmg: hb.dmg, kb: hb.kb, stun: hb.stun, stop: hb.stop ?? 4, dir: this.facing,
          x: clamp(t.x, R.x, R.x + R.w), y: clamp(t.y - 70, R.y, R.y + R.h),
          spark: hb.spark, sfx: hb.sfx, p: hb.p ?? 1, heavy: hb.heavy,
        });
        if (landed && m.def.onHit) m.def.onHit(this, t, g, m);
      }
    }
    for (const b of g.blocks) {
      if (!m.hit.has('b' + b.id) && overlap(R, b.rect)) { m.hit.add('b' + b.id); b.damage(hb.dmg * 1.5); }
    }
    for (const e of g.entities) {
      if (e.onMelee && !e.dead && !m.hit.has('e' + e.id) && overlap(R, e.box)) { m.hit.add('e' + e.id); e.onMelee(this); }
    }
  }

  endMove() {
    const m = this.move;
    this.move = null;
    m?.def.end?.(this, this.game, m);
    this.held = this.ch.held || null;
    this.hidden = false;
    if (this.state === 'move') this.state = this.onGround ? 'idle' : 'air';
    this.st = 0;
  }

  cancelMove() {
    const m = this.move;
    if (!m) return;
    this.move = null;
    m.def.onCancel?.(this, this.game, m);
    this.held = this.ch.held || null;
    this.hidden = false;
  }

  physics() {
    const g = this.game, st = g.stage, d = this.state === 'move' ? this.move.def : null;
    let gs = 1;
    if (d) gs = d.gravFn ? d.gravFn(this.move.frame) : d.grav ?? 1;
    if (this.hidden) gs = 0;
    this.vy = Math.min(this.vy + GRAV * gs, MAX_FALL);
    if (this.onGround) {
      if (this.state === 'hitstun') this.vx *= 0.86;
      else if (d && !(d.lunge && this.move.frame >= d.lunge[0] && this.move.frame <= d.lunge[1])) this.vx = approach(this.vx, 0, 0.9);
    }
    const px = this.x, py = this.y;
    this.x += this.vx;
    for (const b of g.blocks) {
      const R = b.rect;
      if (this.x + HW > R.x && this.x - HW < R.x + R.w && this.y > R.y + 0.5 && this.y - this.h < R.y + R.h) {
        this.x = px <= R.x + R.w / 2 ? R.x - HW : R.x + R.w + HW;
        if (this.state === 'hitstun' && Math.abs(this.vx) > 9) { this.vx *= -0.4; b.damage(12); } else this.vx = 0;
      }
    }
    if (this.x < HW || this.x > st.w - HW) {
      const side = this.x < HW ? -1 : 1;
      this.x = clamp(this.x, HW, st.w - HW);
      if (this.state === 'hitstun' && Math.abs(this.vx) > 10.5) { g.wallSplat(this, side); this.vx = -this.vx * 0.45; }
      else this.vx = 0;
    }
    this.y += this.vy;
    const was = this.onGround;
    this.onGround = false; this.onPlatform = false;
    if (this.y >= 0) this.land(0);
    else if (this.vy >= 0 && this.dropT <= 0) {
      for (const p of st.platforms) {
        if (this.x > p.x - 4 && this.x < p.x + p.w + 4 && py <= p.y + 0.01 && this.y >= p.y) { this.land(p.y); this.onPlatform = true; break; }
      }
    }
    for (const b of g.blocks) {
      const R = b.rect;
      if (this.x + HW - 1 > R.x && this.x - HW + 1 < R.x + R.w && this.y > R.y && this.y - this.h < R.y + R.h) {
        if (this.vy >= 0 && py <= R.y + 1) this.land(R.y);
        else if (this.vy < 0) { this.y = R.y + R.h + this.h; this.vy = 0; }
      }
    }
    if (!this.onGround && was && this.jumps === (this.ch.maxJumps || 2) && this.vy >= 0) this.jumps--;
  }

  land(yv) {
    const impact = this.vy;
    this.y = yv;
    if (this.state === 'hitstun' && impact > 9.5) {
      this.vy = -impact * 0.45;
      this.game.fx.dust(this.x, yv, 8);
      this.game.play('land');
      this.game.shake(4);
      return;
    }
    this.vy = 0; this.onGround = true; this.jumps = this.ch.maxJumps || 2; this.flip = 0; this.tumble = 0;
    if (impact > 7) { this.game.fx.dust(this.x, yv, 5); this.game.play('land'); this.landT = 7; }
    if (this.state === 'air') this.setState('idle');
  }

  animate() {
    const t = this.game.tick;
    let target, k = 0.35, spin = 0;
    switch (this.state) {
      case 'idle': target = this.landT > 0 ? POSES.land : idlePose(t, this.ch.stance || POSES.stance); break;
      case 'run': this.runPh += Math.abs(this.vx) * 0.045 + 0.05; target = runPose(this.runPh); k = 0.5; break;
      case 'air':
        target = this.vy < 0 ? POSES.jump : POSES.fall;
        if (this.flip > 0) { this.flip += 1 / 24; target = POSES.tuck; spin = this.flip * TAU; k = 0.6; if (this.flip >= 1) this.flip = 0; }
        break;
      case 'guard': target = POSES.guard; k = 0.55; break;
      case 'hitstun':
        target = POSES.hurt; k = 0.5;
        if (!this.onGround && Math.hypot(this.vx, this.vy) > 11) this.tumble += 0.28;
        spin = this.tumble;
        break;
      case 'win': target = winPose(t); break;
      case 'move': {
        const m = this.move;
        target = m.def.pose(Math.min(1, m.frame / m.def.frames), this, m);
        spin = target.spin || 0; k = m.def.snap ?? 0.55;
        break;
      }
      default: target = POSES.stance;
    }
    this.pose = blend(this.pose, target, k);
    this.pose.spin = spin;
    this.J = solve(this.pose, this.x, this.y, this.facing, this.ch.scale || 1);
  }

  draw(ctx) {
    if (!this.alive) { this.ragdoll?.draw(ctx); return; }
    if (this.hidden) return;
    const g = this.game, fy = g.floorBelow(this.x, this.y), hgt = fy - this.y, s = clamp(1 - hgt / 420, 0.3, 1);
    ctx.fillStyle = 'rgba(10,4,6,.28)';
    ctx.beginPath(); ctx.ellipse(this.x, fy, 26 * s, 6 * s, 0, 0, TAU); ctx.fill();
    if (this.ssj > 0 || (this.state === 'move' && this.move.def.aura)) this.drawAura(ctx);
    if (this.invuln > 0 && this.invuln % 6 < 3) ctx.globalAlpha = 0.55;
    drawStick(ctx, this.J, this.ch, this, { flash: this.flash > 3 || this.armorT % 4 > 1 });
    ctx.globalAlpha = 1;
    if (this.state === 'guard') {
      const a0 = this.facing > 0 ? -1.05 : Math.PI - 1.05;
      ctx.strokeStyle = 'rgba(120,220,255,.75)'; ctx.lineWidth = 4;
      ctx.beginPath(); ctx.arc(this.x + this.facing * 4, this.y - 56, 50, a0, a0 + 2.1); ctx.stroke();
    }
  }

  drawAura(ctx) {
    const t = this.game.tick, cx = this.x, cy = this.y - 58;
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    for (let i = 0; i < 3; i++) {
      const h = 88 + Math.sin(t * 0.4 + i * 2) * 10 + i * 8, w = 40 + i * 6;
      ctx.fillStyle = `rgba(255,${200 - i * 30},${60 - i * 20},${0.22 - i * 0.05})`;
      ctx.beginPath();
      ctx.moveTo(cx - w, cy + 58);
      ctx.quadraticCurveTo(cx - w * 1.15, cy - 10, cx - w * 0.3 + Math.sin(t * 0.5 + i) * 6, cy - h);
      ctx.quadraticCurveTo(cx, cy - h * 0.7, cx + w * 0.3 + Math.cos(t * 0.5 + i) * 6, cy - h);
      ctx.quadraticCurveTo(cx + w * 1.15, cy - 10, cx + w, cy + 58);
      ctx.closePath(); ctx.fill();
    }
    ctx.restore();
  }
}
