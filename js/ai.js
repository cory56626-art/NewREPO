// CPU brain. It produces the same input object a human controller does, so
// CPU fighters obey exactly the same rules as players.
import { Beam, KiBlast, Arrow, TNT, Anvil } from './entities.js';

export const LEVELS = [
  { name: 'Easy', think: 26, aggro: 0.45, guard: 0.05, dodge: 0.15, ability: 0.35, mash: 0.07, slack: 0.35 },
  { name: 'Normal', think: 14, aggro: 0.65, guard: 0.18, dodge: 0.35, ability: 0.6, mash: 0.1, slack: 0.15 },
  { name: 'Hard', think: 8, aggro: 0.8, guard: 0.32, dodge: 0.6, ability: 0.8, mash: 0.13, slack: 0.05 },
  { name: 'Insane', think: 4, aggro: 0.9, guard: 0.45, dodge: 0.85, ability: 1, mash: 0.16, slack: 0 },
];

const blank = () => ({ left: false, right: false, down: false, jump: false, attack: false, a1: false, a2: false, a3: false, ult: false, mash: false });

export class AIController {
  constructor(level = 1) {
    this.level = level; this.L = LEVELS[level]; this.human = false;
    this.t = 0; this.dir = 0; this.action = null; this.guardT = 0; this.seen = new Set(); this.lastX = 0; this.stuck = 0;
  }

  read(f, g) {
    const i = blank(), o = f.opp, L = this.L;
    if (!o || !o.alive) return i;
    if (g.clash && (g.clash.a.owner === f || g.clash.b.owner === f)) { i.mash = Math.random() < L.mash; return i; }
    if (f.state === 'move') {
      if (f.move.def.next && Math.abs(o.x - f.x) < f.ch.range + 40 && Math.random() < L.aggro * 0.5) i.attack = true;
      return i;
    }
    if (f.state === 'hitstun') return i;
    this.react(f, o, g);
    if (this.guardT > 0) { this.guardT--; i.down = true; return i; }
    if (--this.t <= 0) { this.think(f, o, g); this.t = L.think + ((Math.random() * L.think) | 0); }

    if (this.dir < 0) i.left = true; else if (this.dir > 0) i.right = true;
    if (this.dir && f.onGround && Math.abs(f.x - this.lastX) < 0.5) { if (++this.stuck > 10) { i.jump = true; this.stuck = 0; } }
    else this.stuck = 0;
    this.lastX = f.x;

    const a = this.action;
    this.action = null;
    if (a === 'drop') { i.down = true; i.jump = true; }
    else if (a) i[a] = true;
    return i;
  }

  // Fast reflexes: dodge things flying at us.
  react(f, o, g) {
    const L = this.L;
    for (const e of g.entities) {
      if (e.dead || e.owner === f || this.seen.has(e.id)) continue;
      let threat = false;
      if (e instanceof KiBlast || e instanceof Arrow) {
        const dx = f.x - e.x;
        threat = Math.sign(dx) === Math.sign(e.vx) && Math.abs(dx) < 240 && Math.abs((f.y - 60) - e.y) < 90;
      } else if (e instanceof Beam) {
        threat = Math.abs((f.y - 60) - e.o.y) < 110;
      } else if (e instanceof TNT) {
        threat = Math.hypot(f.x - e.x, f.y - 50 - e.y) < 170 && e.fuse < 50;
      } else if (e instanceof Anvil && !e.landed) {
        threat = Math.abs(f.x - e.x) < 60;
      }
      if (!threat) continue;
      this.seen.add(e.id);
      if (Math.random() > L.dodge) continue;
      if (e instanceof Anvil || e instanceof TNT) { this.dir = Math.sign(f.x - e.x) || 1; this.t = 20; }
      else if (f.onGround && (e instanceof Beam || Math.random() < 0.6)) this.action = 'jump';
      else this.guardT = 14;
      return;
    }
    if (this.seen.size > 200) this.seen.clear();
  }

  think(f, o, g) {
    const L = this.L, ch = f.ch;
    const dx = o.x - f.x, adx = Math.abs(dx), dy = o.y - f.y;
    this.dir = 0; this.action = null;
    if (Math.random() < L.slack) return;
    if (f.energy >= 100 && (!ch.ultOk || ch.ultOk(f, o, g)) && Math.random() < L.ability) { this.action = 'ult'; return; }
    if (o.state === 'move' && adx < 140 && Math.random() < L.guard) { this.guardT = 10 + ((Math.random() * 12) | 0); return; }
    if (Math.random() < L.ability * 0.5) { const a = ch.ai?.(f, o, g); if (a) { this.action = a; return; } }
    if (adx < ch.range && Math.abs(dy) < 70) {
      if (Math.random() < L.aggro) this.action = 'attack';
      else this.dir = -Math.sign(dx);
      return;
    }
    if (adx < ch.range + 30 && dy < -50 && !f.onGround) { this.action = 'attack'; return; }
    this.dir = Math.sign(dx) || 1;
    if (f.hp < f.maxHp * 0.3 && o.hp > f.hp && Math.random() < 0.3) this.dir = -this.dir;
    if (f.onGround && ((dy < -90 && Math.random() < 0.6) || Math.random() < 0.05)) this.action = 'jump';
    else if (dy > 80 && f.onPlatform && Math.random() < 0.6) this.action = 'drop';
  }
}
