// One match: two fighters, rounds (first to 2), camera, hits, K.O.s.
import { DT, clamp, lerp, sgn, rand } from './core.js';
import { FX } from './fx.js';
import { Fighter } from './fighter.js';
import { Beam, TNT } from './entities.js';
import { Ragdoll, solve } from './stickman.js';
import { drawHUD } from './hud.js';
import { sfx, say } from './audio.js';

export const P_COLORS = ['#3fd0ff', '#ff5c7a'];

export class Game {
  constructor(opts) {
    this.opts = opts;
    this.silent = !!opts.silent;
    this.stage = opts.stage;
    this.bet = opts.bet || null;
    this.fx = new FX();
    this.entities = []; this.blocks = []; this.timers = []; this.popups = []; this.banners = [];
    this.fighters = [opts.p1, opts.p2].map((p, i) => {
      const f = new Fighter(this, p.char, i, p.ctrl, P_COLORS[i]);
      f.tag = p.tag || (p.ctrl.human ? `P${i + 1}` : 'CPU');
      return f;
    });
    if (opts.p1.char === opts.p2.char) this.fighters[1].name += ' 2';
    this.wins = [0, 0]; this.round = 0; this.tick = 0;
    this.cam = { x: this.stage.w / 2, y: -200, z: 0.8 };
    this.vw = 800; this.vh = 450; this.bottomPad = 45;
    this.shakeAmt = 0; this.hitstop = 0; this.slow = null; this.flashA = 0; this.clash = null;
    this.speed = 1; this.acc = 0; this.winner = null; this.ended = false; this.cine = null;
    this.startRound();
  }

  play(name, p) { if (!this.silent && name && sfx[name]) sfx[name](p); }
  say(text, pitch) { if (!this.silent) say(text, pitch); }
  shake(n) { this.shakeAmt = Math.max(this.shakeAmt, n); }
  after(frames, fn) { this.timers.push({ f: frames, fn }); }
  spawn(e) { this.entities.push(e); }
  addBlock(b) {
    this.blocks.push(b);
    const mine = this.blocks.filter(x => x.owner === b.owner && !x.dead);
    if (mine.length > 9) mine[0].break();
  }
  popup(text, color = '#fff2dc') {
    if (this.popups.some(p => p.text === text && p.t < 20)) return;
    this.popups.push({ text, color, t: 0, dur: 70 });
    if (this.popups.length > 3) this.popups.shift();
  }
  banner(text, dur, color = '#fff2dc', small = false) { this.banners = [{ text, dur, color, small, t: 0 }]; }
  slowmo(scale, frames) { this.slow = { scale, f: frames }; }

  startRound() {
    this.round++;
    this.entities.forEach(e => e.end?.());
    this.entities = []; this.blocks = []; this.timers = []; this.clash = null; this.winner = null; this.koTarget = null;
    const W = this.stage.w, [a, b] = this.fighters;
    a.reset(W / 2 - 290, 1); b.reset(W / 2 + 290, -1);
    this.time = 99 * 60; this.phase = 'intro'; this.phaseT = 0; this.firstBlood = false;
    const final = this.wins[0] === 1 && this.wins[1] === 1;
    const label = final ? 'FINAL ROUND' : `ROUND ${this.round}`;
    this.banner(label, 66);
    this.say(final ? 'Final round' : `Round ${this.round}`);
    this.after(66, () => {
      this.banner('FIGHT!', 42, '#ffd23f');
      this.phase = 'fight';
      this.say('Fight!');
      this.play('bell');
    });
    this.snapCam = true;
  }

  advance(dt) {
    let scale = this.speed;
    if (this.slow) { scale *= this.slow.scale; this.slow.f -= dt * 60; if (this.slow.f <= 0) this.slow = null; }
    this.acc += dt * scale;
    let n = 0;
    while (this.acc >= DT && n < 8) { this.step(); this.acc -= DT; n++; }
    if (n >= 8) this.acc = 0;
    this.flashA = Math.max(0, this.flashA - dt * 2.5);
  }

  step() {
    this.tick++;
    for (const b of this.banners) b.t++;
    this.banners = this.banners.filter(b => b.t < b.dur);
    for (const p of this.popups) p.t++;
    this.popups = this.popups.filter(p => p.t < p.dur);
    this.shakeAmt *= 0.86;
    if (this.hitstop > 0) { this.hitstop--; this.updateCam(); return; }
    this.phaseT++;
    const due = this.timers.filter(t => --t.f <= 0);
    this.timers = this.timers.filter(t => t.f > 0);
    for (const t of due) t.fn();

    for (const f of this.fighters) f.update();
    this.pushApart();
    for (let i = 0, n = this.entities.length; i < n; i++) { const e = this.entities[i]; if (!e.dead) e.update(); }
    for (const b of this.blocks) if (!b.dead) b.update();
    this.updateClash();
    this.projectileClash();
    this.entities = this.entities.filter(e => !e.dead);
    this.blocks = this.blocks.filter(b => !b.dead);
    this.stage.ambient?.(this);
    this.fx.update();

    if (this.phase === 'fight' && --this.time <= 0) this.timeOver();
    this.updateCam();
  }

  pushApart() {
    const [a, b] = this.fighters;
    if (!a.alive || !b.alive || a.hidden || b.hidden) return;
    const dx = b.x - a.x;
    if (Math.abs(dx) < 28 && Math.abs(a.y - b.y) < 70) {
      const push = (28 - Math.abs(dx)) * 0.5, s = dx === 0 ? a.facing : sgn(dx);
      a.x = clamp(a.x - s * push, 15, this.stage.w - 15);
      b.x = clamp(b.x + s * push, 15, this.stage.w - 15);
    }
  }

  projectileClash() {
    const P = this.entities.filter(e => e.clashes && !e.dead);
    for (let i = 0; i < P.length; i++) for (let j = i + 1; j < P.length; j++) {
      const p = P[i], q = P[j];
      if (p.owner !== q.owner && !p.dead && !q.dead && Math.hypot(p.x - q.x, p.y - q.y) < p.r + q.r + 6) {
        p.die(); q.die();
        this.popup('DENIED!', '#fff2dc');
      }
    }
  }

  floorBelow(x, y) {
    let best = 0;
    for (const p of this.stage.platforms) if (x > p.x && x < p.x + p.w && p.y >= y - 1 && p.y < best) best = p.y;
    for (const b of this.blocks) if (x > b.x && x < b.x + 40 && b.y >= y - 1 && b.y < best) best = b.y;
    return best;
  }

  incoming(f) {
    return this.entities.some(e => e.owner !== f && (e.vx !== undefined) && !(e instanceof TNT) && Math.sign(f.x - e.x) === Math.sign(e.vx) && Math.abs(f.x - e.x) < 320);
  }

  hit(att, t, o) {
    if (!t.alive || t.invuln > 0 || t.hidden || this.phase !== 'fight') return false;
    const self = !att || att === t;
    // Counter stances (Substitution Jutsu) swap the hit for a counterattack.
    if (!self && t.ch.evade?.(t, att, this, o)) return false;
    const cm = t.state === 'move' ? t.move : null;
    if (!self && cm?.def.counter && cm.frame >= cm.def.counter[0] && cm.frame <= cm.def.counter[1]) {
      cm.def.onCounter(t, att, this, o);
      return false;
    }
    const dir = o.dir ?? sgn(t.x - (o.x ?? att?.x ?? t.x));
    let dmg = o.dmg * (self ? 1 : att.mult()) * t.takenMult();
    if (o.blunt && t.ch.rubber) { dmg *= 0.5; this.popup("IT'S RUBBER!", '#ffd23f'); }
    const cx = o.x ?? t.x, cy = o.y ?? t.y - 60;
    if (t.state === 'guard' && t.facing === -dir) {
      dmg *= o.pierce ?? 0.15;
      t.hp -= dmg; t.vx = dir * o.kb[0] * 0.35; t.energy = Math.min(100, t.energy + 2);
      this.fx.sparks(cx, cy, -dir, '#9fe8ff', 6, 7); this.fx.ring(cx, cy, '#9fe8ff', 34, 10, 3);
      this.play('block'); this.hitstop = Math.max(this.hitstop, 2);
      if (t.hp <= 0) this.ko(t);
      return true;
    }
    t.hp -= dmg; t.flash = 8;
    if (!self) {
      att.energy = Math.min(100, att.energy + dmg);
      att.stats.dmg += dmg; att.stats.hits++;
      att.combo = t.state === 'hitstun' && att.comboT > 0 ? att.combo + 1 : 1;
      att.comboT = 55;
      att.stats.maxCombo = Math.max(att.stats.maxCombo, att.combo);
      if (att.combo === 5) this.popup('COMBO MASTER!', att.color);
      if (att.combo === 8) this.popup('UNSTOPPABLE!', att.color);
    }
    t.energy = Math.min(100, t.energy + dmg * 0.6);
    const armored = t.state === 'move' && t.move?.def.armor;
    if (armored) t.armorT = 8;
    else {
      const scale = (1 + (1 - Math.max(0, t.hp) / t.maxHp) * 0.75) / t.ch.stats.weight;
      t.cancelMove();
      t.vx = dir * o.kb[0] * scale; t.vy = o.kb[1] * scale;
      if (o.kb[1] < 0) t.onGround = false;
      t.state = 'hitstun'; t.st = 0; t.hitstun = o.stun; t.facing = -dir; t.flip = 0;
      t.tumble = 0;
    }
    this.fx.sparks(cx, cy, dir, o.spark || '#fff', o.heavy ? 16 : 9, o.heavy ? 14 : 10);
    this.fx.burst(cx, cy, '#fff', 4, 3, 4, 10);
    if (o.heavy) this.fx.ring(cx, cy, '#fff', 70, 16, 6);
    if (dmg >= 1 && (o.p ?? 1) >= 0.5) this.fx.text(cx, cy - 34, Math.round(dmg), dmg >= 10 ? '#ffd23f' : '#fff', dmg >= 10 ? 30 : 22);
    this.hitstop = Math.max(this.hitstop, o.stop ?? 4);
    this.shake(o.heavy ? 9 : Math.min(6, dmg * 0.5));
    if (o.sfx !== null) this.play(o.sfx || 'hit', o.p ?? 1);
    if (att === t && dmg > 3) this.popup('SELF DESTRUCT!', '#ffb347');
    if (!this.firstBlood && !self) { this.firstBlood = true; this.popup('FIRST BLOOD', '#ff5c5c'); }
    if (t.hp <= 0) this.ko(t);
    return true;
  }

  explode(x, y, r, dmg, owner, kb = 15) {
    const fx = this.fx;
    fx.glow(x, y, r * 1.3, 'rgba(255,220,120,.95)', 16);
    fx.burst(x, y, '#ffd23f', 18, 10, 8, 28); fx.burst(x, y, '#ff7a1a', 14, 8, 7, 34);
    fx.smoke(x, y, 10, 3, 34); fx.ring(x, y, '#fff2dc', r, 20, 10);
    fx.debris(x, y, ['#3a2a20', '#6e4526', '#2b2b2b'], 8);
    for (const f of this.fighters) {
      if (!f.alive || f.hidden || f.invuln > 0) continue;
      const cx = f.x, cy = f.y - 55, d = Math.hypot(cx - x, cy - y);
      if (d > r + 25) continue;
      const k = 1 - clamp(d / (r + 25), 0, 1) * 0.55, a = Math.atan2(cy - y, cx - x);
      this.hit(owner, f, {
        dmg: dmg * k * (f === owner ? 0.6 : 1), dir: sgn(cx - x),
        kb: [Math.max(4, Math.abs(Math.cos(a)) * kb) * k, Math.min(-7, Math.sin(a) * kb) * k],
        stun: 36, stop: 7, x: cx, y: cy, spark: '#ffb347', sfx: null, heavy: true, blunt: true,
      });
    }
    for (const e of this.entities) e.onBlast?.(x, y, r);
    for (const b of this.blocks) if (Math.hypot(b.x + 20 - x, b.y + 20 - y) < r) b.break();
    for (const e of this.entities) if (e instanceof TNT && !e.dead && Math.hypot(e.x - x, e.y - y) < r) e.fuse = Math.min(e.fuse, 8);
    this.play('explode'); this.shake(16); this.flashA = Math.max(this.flashA, 0.45);
  }

  wallSplat(f, side) {
    this.fx.dust(f.x - side * 4, f.y - 60, 8); this.fx.ring(f.x, f.y - 60, '#fff', 50, 12, 5);
    this.shake(8); this.play('heavy');
    f.hp -= f.ch.rubber ? 2 : 4; f.flash = 6;
    this.popup('WALL SPLAT!', '#fff2dc');
    if (f.hp <= 0) this.ko(f);
  }

  ultStart(f) {
    this.slowmo(0.3, 45);
    this.cine = { f, t: 50 };
    const name = f.ch.ultName?.(f) || f.ch.ult.name;
    this.banner(name.toUpperCase() + '!', 60, f.color, true);
    this.say(f.ch.ult.call || name, 0.8);
    this.flashA = Math.max(this.flashA, 0.25);
  }

  updateClash() {
    if (!this.clash) {
      const beams = this.entities.filter(e => e instanceof Beam && !e.dead);
      if (beams.length < 2) return;
      const [a, b] = beams;
      if (a.owner === b.owner || a.facing === b.facing) return;
      const ta = a.tip, tb = b.tip;
      const crossed = a.facing > 0 ? ta.x >= tb.x : ta.x <= tb.x;
      if (crossed && Math.abs(a.o.y - b.o.y) < 120) {
        this.clash = { a, b, x: (ta.x + tb.x) / 2, y: (a.o.y + b.o.y) / 2, t: 0 };
        this.popup('BEAM CLASH!', '#a9e9ff');
        this.say('Beam clash!', 0.9);
      }
      return;
    }
    const c = this.clash;
    if (c.a.dead || c.b.dead) { this.clash = null; return; }
    c.t++;
    const pa = c.a.owner.lastInput.mash ? 1 : 0, pb = c.b.owner.lastInput.mash ? 1 : 0;
    c.x += (pa - pb) * 7 * c.a.facing + rand(-0.6, 0.6);
    this.shake(3);
    if (c.t % 2 === 0) this.fx.sparks(c.x, c.y, Math.random() < 0.5 ? 1 : -1, '#ffffff', 3, 12);
    if (c.t % 10 === 0) this.fx.ring(c.x, c.y, '#c6f4ff', 70, 14, 5);
    const da = Math.abs(c.x - c.a.o.x), db = Math.abs(c.x - c.b.o.x);
    if (db < 45) this.winClash(c.a, c.b);
    else if (da < 45) this.winClash(c.b, c.a);
    else if (c.t > 420) {
      this.clash = null;
      c.a.end(); c.b.end();
      this.explode(c.x, c.y, 260, 26, null, 20);
    }
  }

  winClash(w, l) {
    this.clash = null;
    l.end();
    w.life = 40;
    this.popup(`${w.owner.name} WINS THE CLASH!`, w.owner.color);
  }

  timeOver() {
    this.phase = 'ko'; this.phaseT = 0;
    this.banner('TIME!', 70, '#ff3b3b');
    this.say('Time!');
    const [a, b] = this.fighters, ra = a.hp / a.maxHp, rb = b.hp / b.maxHp;
    this.after(80, () => this.endRound(ra === rb ? null : ra > rb ? a : b));
  }

  ko(t) {
    if (!t.alive) return;
    t.hp = 0; t.alive = false; t.state = 'ko';
    t.cancelMove();
    if (t.pose.fs !== 1 || t.pose.bs !== 1 || t.pose.ls !== 1) {
      t.pose = { ...t.pose, fs: 1, bs: 1, ls: 1 };
      t.J = solve(t.pose, t.x, t.y, t.facing, t.ch.scale || 1);
    }
    const vx = t.vx || -t.facing * 6, vy = Math.min(t.vy, -6);
    t.ragdoll = new Ragdoll(t.J, vx * 1.15, vy * 1.1, t.ch, t);
    this.play('ko'); this.shake(14); this.flashA = Math.max(this.flashA, 0.6);
    this.fx.burst(t.x, t.y - 60, '#fff', 16, 9, 6, 30);
    this.after(55, () => { const h = t.ragdoll?.hip; if (h) this.fx.ghost(h.x, Math.min(h.y + 40, 0), t.color); });
    if (this.phase !== 'fight') return;
    this.phase = 'ko'; this.phaseT = 0; this.koTarget = t;
    this.slowmo(0.25, 80);
    this.banner('K.O.', 100, '#ff3b3b');
    this.say('K. O.!', 0.6);
    this.after(150, () => {
      const alive = this.fighters.filter(f => f.alive);
      this.endRound(alive.length === 1 ? alive[0] : null);
    });
  }

  endRound(w) {
    if (w) {
      this.wins[w.slot]++;
      this.winner = w;
      const r = w.hp / w.maxHp;
      this.banner(`${w.name} WINS`, 110, w.color, true);
      this.say(`${w.name.replace(' 2', ' two')} wins`);
      if (r >= 0.999) this.popup('PERFECT!', '#ffd23f');
      else if (r < 0.15) this.popup('CLUTCH!', '#ffd23f');
    } else {
      this.banner('DRAW', 100, '#fff2dc', true);
      this.say('Draw');
    }
    if (w && this.wins[w.slot] >= 2) {
      this.after(120, () => { this.ended = true; this.opts.onEnd?.(w, this); });
    } else {
      this.after(120, () => this.startRound());
    }
  }

  updateCam() {
    const W = this.vw, H = this.vh, cam = this.cam;
    const pts = this.fighters.map(f => (f.alive ? { x: f.x, y: f.y - 60 } : f.ragdoll ? { x: f.ragdoll.hip.x, y: f.ragdoll.hip.y } : { x: f.x, y: f.y - 60 }));
    let minX = Math.min(pts[0].x, pts[1].x), maxX = Math.max(pts[0].x, pts[1].x);
    let minY = Math.min(pts[0].y, pts[1].y), maxY = Math.max(pts[0].y, pts[1].y);
    let focus = null;
    if (this.cine && this.cine.t > 0) { this.cine.t--; focus = this.cine.f; }
    if (this.phase === 'ko' && this.koTarget && this.phaseT < 100) focus = this.koTarget;
    const margin = W < H ? 190 : 440;
    let zoom = Math.min(W / (maxX - minX + margin), (H - this.bottomPad * 0.6) / (maxY - minY + 400));
    const minZ = Math.max(W / this.stage.w, H / 1500), maxZ = Math.min(W, H) / 330;
    zoom = clamp(zoom, minZ, Math.max(minZ, maxZ));
    let cx = (minX + maxX) / 2, headTop = minY - 80;
    if (focus) {
      const p = focus.alive ? { x: focus.x, y: focus.y - 60 } : focus.ragdoll ? focus.ragdoll.hip : focus;
      cx = lerp(cx, p.x, 0.6); headTop = Math.min(headTop, p.y - 90);
      zoom = Math.min(zoom * 1.3, Math.max(minZ, maxZ) * 1.15);
    }
    const halfW = W / 2 / zoom;
    cx = this.stage.w <= halfW * 2 ? this.stage.w / 2 : clamp(cx, halfW, this.stage.w - halfW);
    const anchor = -(H / 2 - this.bottomPad) / zoom;
    const cy = Math.min(anchor, headTop - 40 + H / 2 / zoom);
    if (this.snapCam) { cam.x = cx; cam.y = cy; cam.z = zoom; this.snapCam = false; return; }
    cam.z += (zoom - cam.z) * 0.08;
    cam.x += (cx - cam.x) * 0.12;
    cam.y += (cy - cam.y) * 0.12;
  }

  render(ctx, W, H, dpr) {
    this.vw = W; this.vh = H;
    if (this.snapCam) this.updateCam();
    const cam = this.cam;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    this.stage.drawBack(ctx, this, W, H);
    const sx = (Math.random() - 0.5) * this.shakeAmt * 2, sy = (Math.random() - 0.5) * this.shakeAmt * 2;
    ctx.save();
    ctx.translate(W / 2 + sx, H / 2 + sy); ctx.scale(cam.z, cam.z); ctx.translate(-cam.x, -cam.y);
    this.stage.drawWorld(ctx, this);
    for (const b of this.blocks) b.draw(ctx);
    for (const e of this.entities) e.drawUnder?.(ctx);
    const order = [...this.fighters].sort((a, b) => (a.state === 'move') - (b.state === 'move') || a.alive - b.alive);
    for (const f of order) f.draw(ctx);
    for (const e of this.entities) e.draw(ctx);
    this.fx.draw(ctx);
    if (this.clash) {
      const c = this.clash, r = 46 + Math.sin(this.tick * 0.6) * 8;
      const gr = ctx.createRadialGradient(c.x, c.y, 0, c.x, c.y, r * 1.6);
      gr.addColorStop(0, '#fff'); gr.addColorStop(0.4, 'rgba(190,240,255,.9)'); gr.addColorStop(1, 'rgba(90,180,255,0)');
      ctx.fillStyle = gr; ctx.beginPath(); ctx.arc(c.x, c.y, r * 1.6, 0, 7); ctx.fill();
    }
    ctx.restore();
    if (this.flashA > 0) { ctx.fillStyle = `rgba(255,248,235,${this.flashA})`; ctx.fillRect(0, 0, W, H); }
    if (this.slow) {
      const v = ctx.createRadialGradient(W / 2, H / 2, Math.min(W, H) * 0.3, W / 2, H / 2, Math.max(W, H) * 0.75);
      v.addColorStop(0, 'rgba(20,7,8,0)'); v.addColorStop(1, 'rgba(20,7,8,.55)');
      ctx.fillStyle = v; ctx.fillRect(0, 0, W, H);
    }
    if (this.cine && this.cine.t > 0) {
      const k = Math.min(1, this.cine.t / 10, (50 - this.cine.t) / 8 + 0.2), bh = H * 0.09 * k;
      ctx.fillStyle = '#140708'; ctx.fillRect(0, 0, W, bh); ctx.fillRect(0, H - bh, W, bh);
    }
    if (!this.opts.noHud) drawHUD(ctx, this, W, H);
  }
}
