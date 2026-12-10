// Keyboard and touch input. Presses are buffered with a timestamp so a tap is
// never lost between fixed-rate game steps, and stale ones expire.
const held = new Set();
const pending = new Map();
const GAME_KEYS = new Set([
  'ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown', 'Space',
  'Comma', 'Period', 'Slash', 'Semicolon', 'Quote',
]);

addEventListener('keydown', e => {
  if (GAME_KEYS.has(e.code) && !(e.target instanceof HTMLInputElement)) e.preventDefault();
  if (e.repeat) return;
  held.add(e.code);
  pending.set(e.code, performance.now());
});
addEventListener('keyup', e => held.delete(e.code));
addEventListener('blur', () => held.clear());

function consume(code) {
  if (pending.has(code)) { pending.delete(code); return true; }
  return false;
}

export function pruneInput(now) {
  for (const [k, t] of pending) if (now - t > 180) pending.delete(k);
  for (const [k, t] of touch.pending) if (now - t > 180) touch.pending.delete(k);
}
export function clearInput() { pending.clear(); touch.pending.clear(); }

export const MAPS = {
  solo: {
    left: ['KeyA', 'ArrowLeft'], right: ['KeyD', 'ArrowRight'], up: ['KeyW', 'ArrowUp', 'Space'], down: ['KeyS', 'ArrowDown'],
    attack: ['KeyJ', 'KeyZ'], a1: ['KeyK', 'KeyX'], a2: ['KeyL', 'KeyC'], a3: ['KeyU', 'KeyV'], ult: ['KeyI', 'KeyB'],
  },
  p1: {
    left: ['KeyA'], right: ['KeyD'], up: ['KeyW'], down: ['KeyS'],
    attack: ['KeyF'], a1: ['KeyG'], a2: ['KeyH'], a3: ['KeyR'], ult: ['KeyT'],
  },
  p2: {
    left: ['ArrowLeft'], right: ['ArrowRight'], up: ['ArrowUp'], down: ['ArrowDown'],
    attack: ['Numpad1', 'Comma'], a1: ['Numpad2', 'Period'], a2: ['Numpad3', 'Slash'], a3: ['Numpad4', 'Semicolon'], ult: ['Numpad5', 'Quote'],
  },
};

const blank = () => ({ left: false, right: false, down: false, jump: false, attack: false, a1: false, a2: false, a3: false, ult: false, mash: false });

export class KeyController {
  constructor(map) { this.map = map; this.human = true; }
  read() {
    const m = this.map;
    const h = k => m[k].some(c => held.has(c));
    const p = k => m[k].reduce((acc, c) => consume(c) || acc, false);
    const i = blank();
    i.left = h('left'); i.right = h('right'); i.down = h('down');
    i.jump = p('up'); i.attack = p('attack');
    i.a1 = p('a1'); i.a2 = p('a2'); i.a3 = p('a3'); i.ult = p('ult');
    i.mash = i.attack || i.a1 || i.a2 || i.a3 || i.ult || i.jump;
    return i;
  }
}

// Touch state is written by the on-screen pad (see main.js).
export const touch = { ax: 0, ay: 0, held: {}, pending: new Map(), tick: 0 };

export class TouchController {
  constructor() { this.human = true; }
  read() {
    const p = k => { if (touch.pending.has(k)) { touch.pending.delete(k); return true; } return false; };
    const i = blank();
    i.left = touch.ax < -0.35; i.right = touch.ax > 0.35; i.down = touch.ay > 0.55;
    i.jump = p('jump');
    i.attack = p('attack') || (touch.held.attack && ++touch.tick % 9 === 0);
    i.a1 = p('a1'); i.a2 = p('a2'); i.a3 = p('a3'); i.ult = p('ult');
    i.mash = i.attack || i.a1 || i.a2 || i.a3 || i.ult || i.jump;
    return i;
  }
}

// Lets one fighter listen to several devices at once (keyboard + touch).
export class MergeController {
  constructor(...cs) { this.cs = cs; this.human = true; }
  read(f, g) {
    const out = blank();
    for (const c of this.cs) { const i = c.read(f, g); for (const k in out) out[k] = out[k] || i[k]; }
    return out;
  }
}
