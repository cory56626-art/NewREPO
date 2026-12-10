// Skeletal stickman: poses are joint angles, solved into points each frame.
// Limb angles are measured from straight down, positive = toward facing.
import { lerp, smooth, GRAV } from './core.js';

export const DIM = { torso: 40, neck: 5, headR: 12, uarm: 23, larm: 22, thigh: 27, shin: 27 };
// fs, bs and ls stretch the front arm, back arm and front leg (1 = normal; Luffy goes far past it).
const KEYS = ['lean', 'head', 'fu', 'fl', 'bu', 'bl', 'ftu', 'ftl', 'btu', 'btl', 'fs', 'bs', 'ls'];
const PTS = ['hip', 'neck', 'head', 'sh', 'fe', 'fh', 'be', 'bh', 'fk', 'ff', 'bk', 'bf'];

export function mkPose(o = {}) {
  return Object.assign({ lean: 0, head: 0, fu: 0, fl: 0, bu: 0, bl: 0, ftu: 0, ftl: 0, btu: 0, btl: 0, fs: 1, bs: 1, ls: 1, spin: 0 }, o);
}
export const pose = (base, o) => mkPose({ ...base, spin: 0, ...o });

export function blend(a, b, t) {
  const o = { spin: t < 0.5 ? a.spin || 0 : b.spin || 0 };
  for (const k of KEYS) o[k] = lerp(a[k], b[k], t);
  return o;
}

// Keyframed pose track: [[t, pose], ...] with t in 0..1.
export function seq(frames) {
  return t => {
    if (t <= frames[0][0]) return frames[0][1];
    for (let i = 1; i < frames.length; i++) {
      const [t1, p1] = frames[i];
      if (t <= t1) {
        const [t0, p0] = frames[i - 1];
        return blend(p0, p1, smooth((t - t0) / (t1 - t0 || 1)));
      }
    }
    return frames[frames.length - 1][1];
  };
}

export const POSES = {
  stance: mkPose({ lean: 0.12, head: -0.05, fu: 0.45, fl: 2.05, bu: 0.2, bl: 1.75, ftu: 0.36, ftl: 0, btu: -0.3, btl: -0.42 }),
  guard: mkPose({ lean: -0.05, head: 0.12, fu: 1.0, fl: 2.95, bu: 0.8, bl: 2.8, ftu: 0.75, ftl: -0.25, btu: -0.05, btl: -0.75 }),
  jump: mkPose({ lean: 0.05, head: -0.1, fu: 2.3, fl: 2.9, bu: 1.9, bl: 2.5, ftu: 1.0, ftl: -0.2, btu: 0.25, btl: -0.9 }),
  fall: mkPose({ lean: 0.1, head: 0.05, fu: 1.5, fl: 1.9, bu: 1.2, bl: 1.5, ftu: 0.45, ftl: 0.1, btu: -0.25, btl: -0.4 }),
  tuck: mkPose({ lean: 0.5, head: 0.3, fu: 1.2, fl: 0.5, bu: 1.0, bl: 0.4, ftu: 1.7, ftl: -0.5, btu: 1.5, btl: -0.7 }),
  hurt: mkPose({ lean: -0.45, head: -0.4, fu: -0.7, fl: -0.2, bu: -1.0, bl: -0.5, ftu: 0.45, ftl: 0.3, btu: -0.15, btl: 0.1 }),
  win: mkPose({ lean: -0.05, head: -0.25, fu: 2.8, fl: 3.1, bu: 2.6, bl: 3.0, ftu: 0.22, ftl: 0.08, btu: -0.22, btl: -0.1 }),
  land: mkPose({ lean: 0.35, head: 0.1, fu: 0.9, fl: 1.8, bu: 0.6, bl: 1.5, ftu: 1.0, ftl: -0.35, btu: 0.1, btl: -0.95 }),
};

export function idlePose(t, base = POSES.stance) {
  const b = Math.sin(t * 0.07);
  return pose(base, { lean: base.lean + b * 0.03, fu: base.fu + b * 0.06, fl: base.fl + b * 0.05, bu: base.bu - b * 0.05, head: base.head - b * 0.03 });
}

export function runPose(ph) {
  const leg = p => { const tu = 0.2 + 0.85 * Math.sin(p); return [tu, tu - 0.2 - 1.25 * Math.max(0, Math.cos(p))]; };
  const arm = p => 0.35 - 0.85 * Math.sin(p);
  const [ftu, ftl] = leg(ph), [btu, btl] = leg(ph + Math.PI);
  const a = arm(ph), b = arm(ph + Math.PI);
  return mkPose({ lean: 0.32, head: -0.1, fu: a, fl: a + 1.6, bu: b, bl: b + 1.6, ftu, ftl, btu, btl });
}

export function winPose(t) {
  const b = Math.abs(Math.sin(t * 0.12));
  return pose(POSES.win, { fu: 2.6 + b * 0.4, bu: 2.4 + b * 0.4, head: -0.25 - b * 0.1, lean: -0.05 - b * 0.06 });
}

// Forward kinematics: pose + feet position -> joint points.
export function solve(p, x, y, f, s = 1) {
  const D = DIM;
  const lv = (a, b) => (D.thigh * Math.cos(a) + D.shin * Math.cos(b)) * s;
  const hipH = Math.max(lv(p.ftu, p.ftl), lv(p.btu, p.btl), 18 * s);
  const hip = { x, y: y - hipH };
  const seg = (o, ang, len) => ({ x: o.x + Math.sin(ang) * len * f, y: o.y + Math.cos(ang) * len });
  const neck = seg(hip, Math.PI - p.lean, D.torso * s);
  const head = seg(neck, Math.PI - p.lean - p.head, (D.neck + D.headR) * s);
  const sh = { x: lerp(neck.x, hip.x, 0.1), y: lerp(neck.y, hip.y, 0.1) };
  const fs = p.fs ?? 1, bs = p.bs ?? 1, ls = p.ls ?? 1;
  const fe = seg(sh, p.fu, D.uarm * s * fs), fh = seg(fe, p.fl, D.larm * s * fs);
  const be = seg(sh, p.bu, D.uarm * s * bs), bh = seg(be, p.bl, D.larm * s * bs);
  const fk = seg(hip, p.ftu, D.thigh * s * ls), ff = seg(fk, p.ftl, D.shin * s * ls);
  const bk = seg(hip, p.btu, D.thigh * s), bf = seg(bk, p.btl, D.shin * s);
  const J = { hip, neck, head, sh, fe, fh, be, bh, fk, ff, bk, bf, facing: f, rot: (p.lean + p.head) * f, s };
  if (p.spin) {
    const cx = hip.x, cy = hip.y - 10 * s, a = p.spin * f, ca = Math.cos(a), sa = Math.sin(a);
    for (const k of PTS) {
      const q = J[k], dx = q.x - cx, dy = q.y - cy;
      J[k] = { x: cx + dx * ca - dy * sa, y: cy + dx * sa + dy * ca };
    }
    J.rot += a;
  }
  return J;
}

// Draws a solved skeleton in layers: back limbs, body + head, front arm.
export function drawStick(ctx, J, ch, f, o = {}) {
  const alt = ch.altLook?.(f), L = alt ? alt[0] : ch.look, B = alt ? alt[1] : ch.backLook, w = 6 * (J.s || 1);
  const col = (c, back) => (o.flash ? '#ffffff' : back ? B[c] : L[c]);
  ctx.lineCap = 'round'; ctx.lineJoin = 'round';
  const group = (segs, back, fist) => {
    ctx.strokeStyle = L.outline; ctx.lineWidth = w + 4.5;
    ctx.beginPath();
    for (const [a, b] of segs) { ctx.moveTo(a.x, a.y); ctx.lineTo(b.x, b.y); }
    ctx.stroke();
    if (fist) { ctx.fillStyle = L.outline; ctx.beginPath(); ctx.arc(fist.x, fist.y, w * 0.75 + 2.2, 0, 7); ctx.fill(); }
    for (const [a, b, c] of segs) {
      ctx.strokeStyle = col(c, back); ctx.lineWidth = w;
      ctx.beginPath(); ctx.moveTo(a.x, a.y); ctx.lineTo(b.x, b.y); ctx.stroke();
    }
    if (fist) { ctx.fillStyle = col('larm', back); ctx.beginPath(); ctx.arc(fist.x, fist.y, w * 0.75, 0, 7); ctx.fill(); }
  };
  group([[J.hip, J.bk, 'thigh'], [J.bk, J.bf, 'shin']], true);
  group([[J.sh, J.be, 'uarm'], [J.be, J.bh, 'larm']], true, J.bh);
  ch.deco?.(ctx, J, f, 'back', o);
  group([[J.hip, J.neck, 'torso'], [J.hip, J.fk, 'thigh'], [J.fk, J.ff, 'shin']], false);
  ch.deco?.(ctx, J, f, 'body', o);
  ch.drawHead(ctx, J, f, o);
  ch.drawHeld?.(ctx, J, f, o);
  group([[J.sh, J.fe, 'uarm'], [J.fe, J.fh, 'larm']], false, J.fh);
  ch.deco?.(ctx, J, f, 'front', o);
}

// Verlet ragdoll that takes over a fighter's body on K.O.
const STICKS = [['head', 'neck'], ['neck', 'hip'], ['neck', 'fe'], ['fe', 'fh'], ['neck', 'be'], ['be', 'bh'],
  ['hip', 'fk'], ['fk', 'ff'], ['hip', 'bk'], ['bk', 'bf'], ['head', 'hip']];

export class Ragdoll {
  constructor(J, vx, vy, ch, f) {
    this.ch = ch; this.f = f; this.facing = J.facing; this.s = J.s || 1;
    this.p = {};
    for (const n of ['head', 'neck', 'hip', 'fe', 'fh', 'be', 'bh', 'fk', 'ff', 'bk', 'bf']) {
      const q = J[n];
      const k = n === 'head' || n === 'neck' ? 1.3 : n === 'ff' || n === 'bf' ? 0.7 : 1;
      this.p[n] = { x: q.x, y: q.y, ox: q.x - vx * k, oy: q.y - vy * k };
    }
    this.sticks = STICKS.map(([a, b]) => [this.p[a], this.p[b], Math.hypot(this.p[a].x - this.p[b].x, this.p[a].y - this.p[b].y)]);
  }
  get hip() { return this.p.hip; }
  update(g) {
    const W = g.stage.w;
    for (const k in this.p) {
      const q = this.p[k];
      const vx = (q.x - q.ox) * 0.99, vy = (q.y - q.oy) * 0.99;
      q.ox = q.x; q.oy = q.y; q.x += vx; q.y += vy + GRAV;
    }
    for (let it = 0; it < 5; it++) {
      for (const [a, b, len] of this.sticks) {
        const dx = b.x - a.x, dy = b.y - a.y, d = Math.hypot(dx, dy) || 0.001, k = (d - len) / d / 2;
        a.x += dx * k; a.y += dy * k; b.x -= dx * k; b.y -= dy * k;
      }
      for (const k in this.p) {
        const q = this.p[k];
        if (q.y > 0) { const vy = q.y - q.oy; q.y = 0; q.oy = vy * 0.35; q.ox = q.x - (q.x - q.ox) * 0.8; }
        for (const pl of g.stage.platforms) {
          if (q.x > pl.x && q.x < pl.x + pl.w && q.oy <= pl.y && q.y > pl.y) { const vy = q.y - q.oy; q.y = pl.y; q.oy = pl.y + vy * 0.35; q.ox = q.x - (q.x - q.ox) * 0.8; }
        }
        if (q.x < 4) { q.x = 4; q.ox = 4 + (q.x - q.ox) * 0.5; }
        if (q.x > W - 4) { q.x = W - 4; q.ox = W - 4 + (q.x - q.ox) * 0.5; }
      }
    }
  }
  joints() {
    const p = this.p;
    return { ...p, sh: p.neck, facing: this.facing, s: this.s, rot: Math.atan2(p.head.x - p.neck.x, -(p.head.y - p.neck.y)) };
  }
  draw(ctx) { drawStick(ctx, this.joints(), this.ch, this.f, { dead: true }); }
}

// Draw a character outside a fight (menus, portraits).
export function drawPuppet(ctx, ch, p, x, y, facing, scale = 1, st = {}) {
  ctx.save();
  ctx.translate(x, y); ctx.scale(scale, scale);
  const J = solve(p, 0, 0, facing);
  drawStick(ctx, J, ch, { ssj: 0, held: ch.held, state: 'idle', facing, ...st }, st.o || {});
  ctx.restore();
}

export function drawPortrait(ctx, ch, x, y, scale = 1, facing = 1, st = {}) {
  ctx.save();
  ctx.translate(x, y); ctx.scale(scale, scale);
  const J = { head: { x: 0, y: 0 }, neck: { x: 0, y: 14 }, rot: 0, facing, s: 1 };
  ch.drawHead(ctx, J, { ssj: 0, state: 'idle', ...st }, st.o || {});
  ctx.restore();
}
