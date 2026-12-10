// CPU brain. It produces the same input object a human controller does, so
// CPU fighters obey exactly the same rules as players.
//
// It reads the opponent's real hitboxes, so it can block or counter attacks it
// sees coming, punish whiffs, anti-air jump-ins and only continue combos that
// connected. Each level sets how human it is:
//   react   frames before it notices an attack (reaction time)
//   block   chance to guard, counter or interrupt an attack it noticed
//   dodge   chance to avoid a projectile, beam, TNT, anvil or giant fist
//   punish  chance to hit back when the opponent whiffs or lands
//   smart   chance to make the clever play: anti-airs, jump-ins, ult timing, corner escapes
import { overlap, sgn } from './core.js';

export const LEVELS = [
  { name: 'Easy', think: 26, aggro: 0.45, react: 20, block: 0.12, dodge: 0.2, punish: 0.12, smart: 0.1, ability: 0.35, mash: 0.07, slack: 0.35 },
  { name: 'Normal', think: 13, aggro: 0.65, react: 11, block: 0.35, dodge: 0.45, punish: 0.4, smart: 0.35, ability: 0.6, mash: 0.1, slack: 0.12 },
  { name: 'Hard', think: 7, aggro: 0.8, react: 6, block: 0.6, dodge: 0.72, punish: 0.7, smart: 0.65, ability: 0.8, mash: 0.13, slack: 0.04 },
  { name: 'Insane', think: 4, aggro: 0.9, react: 3, block: 0.82, dodge: 0.9, punish: 0.9, smart: 0.9, ability: 1, mash: 0.16, slack: 0 },
];

const blank = () => ({ left: false, right: false, down: false, jump: false, attack: false, a1: false, a2: false, a3: false, ult: false, mash: false });
const roll = p => Math.random() < p;

// When the opponent's current move will reach `f`: frames until its first
// hitbox that can connect, and until its last one ends. Null if nothing can.
function incoming(o, f) {
  const m = o.move, d = m?.def;
  if (!d?.hits) return null;
  const H = f.hurtbox();
  let reach = 24 + Math.abs(o.vx) * 5;
  if (d.lunge && m.frame <= d.lunge[1]) reach += d.lunge[2] * (d.lunge[1] - Math.max(m.frame, d.lunge[0]) + 1);
  let first = Infinity, last = -1;
  for (const hb of d.hits) {
    if (hb.to < m.frame) continue;
    const R = o.hbRect(hb);
    const P = { x: o.facing > 0 ? R.x : R.x - reach, y: R.y - 16, w: R.w + reach, h: R.h + 32 };
    if (!overlap(P, H)) continue;
    first = Math.min(first, Math.max(0, hb.from - m.frame));
    last = Math.max(last, hb.to - m.frame);
  }
  return last < 0 ? null : { first, last };
}

// Is the opponent stuck finishing a move with nothing left that can hit, or landing?
function recovering(o) {
  if (o.state !== 'move') return o.landT > 0;
  const m = o.move, d = m.def;
  if (d.armor || d.counter || d.next || !d.hits?.length) return false;
  return d.hits.every(hb => hb.to < m.frame) && d.frames - m.frame > 8;
}

export class AIController {
  constructor(level = 1) {
    this.level = level; this.L = LEVELS[level]; this.human = false;
    this.t = 0; this.dir = 0; this.action = null; this.guardT = 0; this.awayT = 0; this.awayX = 0;
    this.seen = new Set(); this.seenMove = null; this.punished = null; this.aaT = 0;
    this.plan = null; this.lastX = 0; this.stuck = 0;
  }

  read(f, g) {
    const i = blank(), o = f.opp, L = this.L;
    if (!o || !o.alive) return i;
    if (g.clash && (g.clash.a.owner === f || g.clash.b.owner === f)) { i.mash = roll(L.mash); return i; }
    if (this.aaT > 0) this.aaT--;
    if (f.state === 'move') return this.inMove(f, o, g, i);
    if (f.state === 'hitstun') { this.plan = null; this.action = null; this.guardT = 0; return i; }

    this.react(f, o, g);
    this.defend(f, o, g);
    if (this.guardT > 0) {
      this.guardT--;
      if (f.onGround && !this.action) { i.down = true; return i; }
    }
    if (!this.action) this.opportunity(f, o, g);
    if (--this.t <= 0) {
      if (!this.action && !this.plan) this.think(f, o, g);
      this.t = L.think + ((Math.random() * L.think) | 0);
    }
    this.runPlan(f, o, g);
    if (this.awayT > 0) { this.awayT--; this.dir = sgn(f.x - this.awayX); }

    if (this.dir < 0) i.left = true; else if (this.dir > 0) i.right = true;
    if (this.dir && f.onGround && Math.abs(f.x - this.lastX) < 0.5) { if (++this.stuck > 10) { i.jump = true; this.stuck = 0; } }
    else this.stuck = 0;
    this.lastX = f.x;

    const a = this.action;
    this.action = null;
    if (a === 'drop') { i.down = true; i.jump = true; }
    else if (a === 'upper' || a === 'dair') { i.down = true; i.attack = true; }
    else if (a) i[a] = true;
    return i;
  }

  // While our own move plays: only keep a combo going if it connected,
  // and steer air attacks onto the target.
  inMove(f, o, g, i) {
    const L = this.L, d = f.move.def, adx = Math.abs(o.x - f.x);
    if (d.next && adx < f.ch.range + 60) {
      if (o.state === 'hitstun') { if (roll(Math.max(L.aggro, L.smart))) i.attack = true; }
      else if (!roll(L.smart) && roll(L.aggro * 0.4)) i.attack = true;
    }
    if (d.drift && adx > 12) { if (o.x < f.x) i.left = true; else i.right = true; }
    return i;
  }

  // Projectiles, beams, TNT, anvils and giant fists say how to avoid them.
  react(f, o, g) {
    const L = this.L;
    for (const e of g.entities) {
      if (e.dead || e.owner === f || this.seen.has(e.id)) continue;
      const th = e.threat?.(f);
      if (!th) continue;
      this.seen.add(e.id);
      if (!roll(L.dodge)) continue;
      this.plan = null;
      if (th === 'away') { this.awayX = e.x; this.awayT = 26; if (f.onGround && roll(0.3)) this.action = 'jump'; }
      else if (th === 'jump') this.action = 'jump';
      else if (th === 'guard') { if (f.onGround) this.guardT = 34; else { this.awayX = e.x; this.awayT = 18; } }
      else if (f.onGround && roll(0.55)) this.action = 'jump';
      else if (f.onGround) this.guardT = 16;
      else { this.awayX = e.x; this.awayT = 12; }
      break;
    }
    if (this.seen.size > 200) this.seen.clear();
  }

  // Melee: read the attack, then counter it, beat it to the punch or block it.
  defend(f, o, g) {
    const L = this.L;
    if (o.state !== 'move' || o.move === this.seenMove || o.move.frame < L.react) return;
    const inc = incoming(o, f);
    if (!inc) return;
    this.seenMove = o.move;
    if (!roll(L.block)) return;
    const ch = f.ch, d = o.move.def, adx = Math.abs(o.x - f.x);
    this.plan = null; this.action = null;
    const ci = ch.aiCounter ? +ch.aiCounter.slice(1) - 1 : -1;
    if (ci >= 0 && f.cd[ci] <= 0 && inc.first < 22 && !d.armor && roll(L.smart)) { this.action = ch.aiCounter; return; }
    if (inc.first > 11 && !d.armor && adx < ch.range && Math.abs(o.y - f.y) < 60 && roll(L.smart * 0.5)) { this.action = 'attack'; return; }
    if (f.onGround) this.guardT = Math.min(70, inc.last + 4);
    else { this.awayX = o.x; this.awayT = 14; }
  }

  // Things worth doing the instant they happen: punishes, anti-airs, follow-ups.
  opportunity(f, o, g) {
    const L = this.L, ch = f.ch, dx = o.x - f.x, adx = Math.abs(dx), dy = o.y - f.y;
    // Punish a whiff or a landing, once per opening.
    if (!recovering(o)) { if (o.state !== 'move') this.punished = null; }
    else if (this.punished !== (o.move || 'land')) {
      this.punished = o.move || 'land';
      if (roll(L.punish)) {
        if (adx < ch.range + 25 && Math.abs(dy) < 70 && f.onGround) { this.action = 'attack'; return; }
        if (adx < ch.range + 220) { this.dir = sgn(dx); this.t = Math.max(this.t, 10); return; }
      }
    }
    // Keep hitting a stunned opponent.
    if (o.state === 'hitstun' && adx < ch.range + 20 && Math.abs(dy) < 70 && roll(L.smart * 0.25)) { this.action = 'attack'; return; }
    if (o.state === 'hitstun' && dy < -80 && adx < 160 && f.onGround && roll(L.smart * 0.08)) {
      this.action = 'jump'; this.plan = { type: 'juggle', t: 45 }; return;
    }
    // Anti-air: they jump in, we uppercut.
    if (this.aaT <= 0 && !o.onGround && o.state !== 'hitstun' && dy < -45 && dy > -190 && adx < 105 && o.vy > -4 && f.onGround) {
      this.aaT = 30;
      if (roll(L.smart)) {
        if (ch.upper) { this.action = 'upper'; this.dir = 0; }
        else { this.action = 'jump'; this.plan = { type: 'juggle', t: 30 }; }
      }
    }
  }

  runPlan(f, o, g) {
    const p = this.plan;
    if (!p) return;
    const dx = o.x - f.x, adx = Math.abs(dx), dy = o.y - f.y, ch = f.ch;
    p.start ??= p.t;
    if (--p.t <= 0 || (f.onGround && p.start - p.t > 6)) { this.plan = null; return; }
    if (p.type === 'cross') {
      // Out of the corner by jumping over them.
      this.dir = p.side;
      if (!f.onGround && f.vy > -2 && f.jumps > 0 && adx < 60) this.action = 'jump';
      if (sgn(o.x - f.x) === -p.side && adx > 40) this.plan = null;
      return;
    }
    // jumpin / juggle: drift onto them and swing when in reach
    this.dir = adx > 20 ? sgn(dx) : 0;
    if (!f.onGround && adx < ch.range + 15 && Math.abs(dy) < 95) {
      this.action = dy > 35 && ch.downAir ? 'dair' : 'attack';
      this.plan = null;
    } else if (p.type === 'juggle' && !f.onGround && dy < -60 && f.vy > -3 && f.jumps > 0) this.action = 'jump';
  }

  think(f, o, g) {
    const L = this.L, ch = f.ch, W = g.stage.w;
    const dx = o.x - f.x, adx = Math.abs(dx), dy = o.y - f.y;
    this.dir = 0;
    if (roll(L.slack)) return;

    // The ultimate: smart CPUs save it for an opening.
    if (f.energy >= 100 && (!ch.ultOk || ch.ultOk(f, o, g)) && roll(L.ability)) {
      const opening = o.state === 'hitstun' || recovering(o) || (o.state === 'idle' && adx > 260);
      if (opening || !roll(L.smart) || roll(0.12)) { this.action = 'ult'; return; }
    }
    // Pop enemy clones that are in our face.
    for (const e of g.entities) {
      if (!e.hittable || e.dead || e.owner === f) continue;
      const ex = e.x - f.x;
      if (Math.abs(ex) < ch.range + 30 && Math.abs(e.y - f.y) < 80 && roll(L.smart)) { this.dir = sgn(ex); this.action = 'attack'; return; }
    }
    // Cornered and crowded: jump over them.
    const wall = f.x < 150 ? 1 : f.x > W - 150 ? -1 : 0;
    if (wall && sgn(dx) === wall && adx < 170 && f.onGround && roll(L.smart * 0.6)) {
      this.action = 'jump'; this.plan = { type: 'cross', side: wall, t: 60 }; this.dir = wall; return;
    }
    // Careful: block a fighter who is already swinging nearby.
    if (o.state === 'move' && adx < 140 && roll(L.block * 0.3)) { this.guardT = 8 + ((Math.random() * 10) | 0); return; }

    if (roll(L.ability * 0.5)) { const a = ch.ai?.(f, o, g); if (a) { this.action = a; return; } }

    const reach = ch.range;
    if (adx < reach && Math.abs(dy) < 70) {
      // Long arms keep their distance instead of getting crowded.
      if (reach > 100 && adx < 55 && roll(L.smart)) { this.dir = -sgn(dx); if (roll(0.4)) this.action = 'jump'; return; }
      if (roll(L.aggro)) this.action = o.state === 'guard' && ch.upper && roll(L.smart * 0.3) ? 'upper' : 'attack';
      else this.dir = -sgn(dx);
      return;
    }
    if (adx < reach + 30 && dy < -50 && !f.onGround) { this.action = 'attack'; return; }
    // Jump in from just outside their reach.
    if (adx > reach && adx < reach + 200 && Math.abs(dy) < 60 && f.onGround && roll(L.smart * 0.35)) {
      this.action = 'jump'; this.plan = { type: 'jumpin', t: 55 }; this.dir = sgn(dx); return;
    }
    this.dir = sgn(dx);
    if (f.hp < f.maxHp * 0.3 && o.hp > f.hp && roll(0.3)) this.dir = -this.dir;
    if (f.onGround && ((dy < -90 && roll(0.6)) || roll(0.05))) this.action = 'jump';
    else if (dy > 80 && f.onPlatform && roll(0.6)) this.action = 'drop';
  }
}
