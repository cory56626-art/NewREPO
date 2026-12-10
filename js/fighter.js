// A fighter: physics, a small state machine, and data-driven moves.
import { GRAV, MAX_FALL, TAU, clamp, sgn, approach, overlap } from './core.js';
import { POSES, solve, blend, idlePose, runPose, winPose, drawStick, mkPose } from './stickman.js';

export const NO_INPUT = Object.freeze({ left: false, right: false, down: false, jump: false, attack: false, a1: false, a2: false, a3: false, ult: false, mash: false });
const HW = 15;

// Timed power-ups (Super Saiyan, Gear Second, Nine-Tails). Each is a frame counter on the fighter.
export const BOOSTS = {
  ssj: { dmg: 1.22, spd: 1.18, taken: 1, rgb: [255, 200, 60], fleck: '#ffe766' },
  blue: { dmg: 1.36, spd: 1.26, taken: 0.9, rgb: [70, 170, 255], fleck: '#9fe0ff' },
  ui: { dmg: 1.3, spd: 1.32, taken: 1, rgb: [210, 220, 255], fleck: '#eef3ff' },
  gear: { dmg: 1.3, spd: 1.3, taken: 0.95, rgb: [255, 120, 150], fleck: 'rgba(255,235,240,.55)' },
  kyuubi: { dmg: 1.2, spd: 1.15, taken: 0.9, rgb: [255, 100, 20], fleck: '#ff8a1f' },
};
const BOOST_KEYS = Object.keys(BOOSTS);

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
      ssj: 0, blue: 0, ui: 0, uiUsed: false, gear: 0, kyuubi: 0, kyuubiUsed: false, cdMax: [1, 1, 1], flash: 0, hidden: false, dropT: 0, combo: 0, comboT: 0, held: this.ch.held || null,
      pose: mkPose({ ...POSES.stance }), runPh: 0, flip: 0, tumble: 0, ragdoll: null, alive: true,
      lastInput: NO_INPUT, armorT: 0, landT: 0,
    });
    this.J = solve(this.pose, x, 0, facing, this.ch.scale || 1);
  }

  get opp() { return this.game.fighters.find(f => f !== this); }
  hurtbox() { const h = this.state === 'guard' ? 98 : this.h; return { x: this.x - HW, y: this.y - h, w: HW * 2, h }; }
  boostProd(k) { let v = 1; for (const b of BOOST_KEYS) if (this[b] > 0) v *= BOOSTS[b][k]; return v; }
  mult() { return this.boostProd('dmg'); }
  spdMult() { return this.boostProd('spd'); }
  takenMult() { return this.boostProd('taken'); }
  get boosted() { return BOOST_KEYS.find(b => this[b] > 0) || null; }
  setState(s) { if (this.state !== s) { this.state = s; this.st = 0; } }
  faceOpp() { const o = this.opp; if (o && Math.abs(o.x - this.x) > 4) this.facing = sgn(o.x - this.x); }

  update() {
    const g = this.game, ch = this.ch;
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
    for (const b of BOOST_KEYS) {
      if (this[b] <= 0) continue;
      this[b]--;
      const B = BOOSTS[b];
      if (g.tick % 3 === 0) {
        const steam = b === 'gear';
        g.fx.add({ type: steam ? 'smoke' : 'dot', x: this.x + (Math.random() - 0.5) * 40, y: this.y - Math.random() * 100, vx: steam ? (Math.random() - 0.5) * 1.5 : 0, vy: steam ? -1.8 : -2.5, drag: 0.97, life: steam ? 30 : 22, size: steam ? 12 : 4, color: B.fleck });
      }
      if (this[b] === 0) g.fx.burst(this.x, this.y - 70, B.fleck, 14, 5);
    }
    if (g.phase === 'fight') {
      this.energy = Math.min(100, this.energy + 0.045);
      ch.passive?.(this, g);
    }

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
        this.cd[i] = this.cdMax[i] = typeof ab.cd === 'function' ? ab.cd(this) : ab.cd;
        this.startMove(ab.move);
        return;
      }
    }
    if (inp.attack) {
      // Contextual moves: down + attack, attack while running, down + attack in the air.
      let mv = ch.combo;
      if (!this.onGround) mv = inp.down && ch.downAir ? ch.downAir : ch.air;
      else if (inp.down && ch.upper) mv = ch.upper;
      else if (this.state === 'run' && Math.abs(this.vx) > ch.stats.speed * 0.75 && ch.dash) mv = ch.dash;
      this.startMove(mv);
      return;
    }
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
    const spd = ch.stats.speed * this.spdMult();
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
      if (dir) this.vx = approach(this.vx, dir * this.ch.stats.speed * this.spdMult() * 0.8, 0.4);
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
      case 'run': this.runPh += Math.abs(this.vx) * 0.045 + 0.05; target = (this.ch.runPose || runPose)(this.runPh); k = 0.5; break;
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
    const ma = this.state === 'move' && this.move.def.aura;
    const ak = this.boosted || (typeof ma === 'function' ? ma(this, this.move) : ma);
    if (ak) this.drawAura(ctx, BOOSTS[ak]);
    if (this.invuln > 0 && this.invuln % 6 < 3) ctx.globalAlpha = 0.55;
    drawStick(ctx, this.J, this.ch, this, { flash: this.flash > 3 || this.armorT % 4 > 1 });
    ctx.globalAlpha = 1;
    if (this.state === 'guard') {
      const a0 = this.facing > 0 ? -1.05 : Math.PI - 1.05;
      ctx.strokeStyle = 'rgba(120,220,255,.75)'; ctx.lineWidth = 4;
      ctx.beginPath(); ctx.arc(this.x + this.facing * 4, this.y - 56, 50, a0, a0 + 2.1); ctx.stroke();
    }
  }

  drawAura(ctx, B = BOOSTS.ssj) {
    const t = this.game.tick, cx = this.x, cy = this.y - 58, [r, gg, bb] = B.rgb;
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    if (B === BOOSTS.kyuubi) {
      // chakra tails streaming out behind
      ctx.strokeStyle = `rgba(${r},${gg},${bb},.32)`; ctx.lineCap = 'round';
      for (let i = 0; i < 3; i++) {
        ctx.lineWidth = 13 - i * 2;
        const sway = Math.sin(t * 0.12 + i * 1.7) * 26;
        ctx.beginPath(); ctx.moveTo(cx, cy + 18);
        ctx.quadraticCurveTo(cx - this.facing * (50 + i * 12), cy + 10 - i * 26, cx - this.facing * (78 + i * 10), cy - 40 - i * 22 + sway);
        ctx.stroke();
      }
    }
    for (let i = 0; i < 3; i++) {
      const h = 88 + Math.sin(t * 0.4 + i * 2) * 10 + i * 8, w = 40 + i * 6;
      ctx.fillStyle = `rgba(${r},${Math.max(0, gg - i * 30)},${Math.max(0, bb - i * 20)},${(B === BOOSTS.gear ? 0.12 : 0.22) - i * 0.05})`;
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
