// Particle effects: sparks, dust, debris, floating numbers and K.O. ghosts.
import { rand, TAU } from './core.js';

export class FX {
  constructor() { this.p = []; }

  add(o) {
    if (this.p.length > 650) this.p.splice(0, 50);
    const q = Object.assign({ x: 0, y: 0, vx: 0, vy: 0, g: 0, drag: 1, life: 30, size: 4, color: '#fff', type: 'dot', rot: 0, vr: 0 }, o);
    q.max = q.life;
    this.p.push(q);
    return q;
  }

  sparks(x, y, dir, color = '#fff', n = 8, spd = 10) {
    for (let i = 0; i < n; i++) {
      const a = (dir > 0 ? 0 : Math.PI) + rand(-0.9, 0.9), s = rand(spd * 0.4, spd);
      this.add({ type: 'streak', x, y, vx: Math.cos(a) * s, vy: Math.sin(a) * s, drag: 0.86, life: rand(8, 16), size: rand(2, 4), color });
    }
  }
  burst(x, y, color, n = 12, spd = 6, size = 5, life = 26) {
    for (let i = 0; i < n; i++) {
      const a = rand(0, TAU), s = rand(spd * 0.3, spd);
      this.add({ x, y, vx: Math.cos(a) * s, vy: Math.sin(a) * s, drag: 0.92, life: rand(life * 0.6, life), size: rand(size * 0.5, size), color });
    }
  }
  ring(x, y, color, r = 60, life = 18, w = 6) { this.add({ type: 'ring', x, y, size: r, life, color, w }); }
  glow(x, y, r, color, life = 14) { this.add({ type: 'glow', x, y, size: r, life, color }); }
  smoke(x, y, n = 6, spd = 2, size = 22) {
    for (let i = 0; i < n; i++) {
      this.add({ type: 'smoke', x: x + rand(-10, 10), y: y + rand(-10, 10), vx: rand(-spd, spd), vy: rand(-spd * 1.2, -0.2), drag: 0.95, life: rand(30, 55), size: rand(size * 0.5, size), color: 'rgba(70,60,60,.45)' });
    }
  }
  dust(x, y, n = 6, color = 'rgba(235,220,200,.7)') {
    for (let i = 0; i < n; i++) {
      const d = i % 2 ? 1 : -1;
      this.add({ type: 'smoke', x, y: y - 3, vx: d * rand(1, 3.5), vy: rand(-1.4, -0.2), drag: 0.9, life: rand(16, 28), size: rand(6, 12), color });
    }
  }
  debris(x, y, colors, n = 10) {
    for (let i = 0; i < n; i++) {
      this.add({ type: 'debris', x, y, vx: rand(-5, 5), vy: rand(-9, -2), g: 0.5, drag: 0.99, life: rand(30, 55), size: rand(4, 8), color: colors[i % colors.length], vr: rand(-0.3, 0.3) });
    }
  }
  text(x, y, str, color = '#fff', size = 24) {
    this.add({ type: 'text', x: x + rand(-12, 12), y, vy: -1.6, drag: 0.95, life: 46, size, color, str: String(str) });
  }
  ghost(x, y, color) { this.add({ type: 'ghost', x, y, vy: -0.7, life: 200, size: 1, color }); }

  update() {
    const P = this.p;
    let j = 0;
    for (let i = 0; i < P.length; i++) {
      const q = P[i];
      q.vx *= q.drag; q.vy = q.vy * q.drag + q.g;
      q.x += q.vx; q.y += q.vy; q.rot += q.vr;
      if (q.type === 'debris' && q.y > 0) { q.y = 0; q.vy *= -0.35; q.vx *= 0.6; }
      if (--q.life > 0) P[j++] = q;
    }
    P.length = j;
  }

  draw(ctx) {
    for (const q of this.p) {
      const k = q.life / q.max;
      switch (q.type) {
        case 'dot':
          ctx.globalAlpha = Math.min(1, k * 1.5); ctx.fillStyle = q.color;
          ctx.beginPath(); ctx.arc(q.x, q.y, q.size * (0.4 + 0.6 * k), 0, TAU); ctx.fill();
          break;
        case 'streak':
          ctx.globalAlpha = k; ctx.strokeStyle = q.color; ctx.lineWidth = q.size; ctx.lineCap = 'round';
          ctx.beginPath(); ctx.moveTo(q.x, q.y); ctx.lineTo(q.x - q.vx * 2.2, q.y - q.vy * 2.2); ctx.stroke();
          break;
        case 'ring':
          ctx.globalAlpha = k; ctx.strokeStyle = q.color; ctx.lineWidth = q.w * k + 1;
          ctx.beginPath(); ctx.arc(q.x, q.y, q.size * Math.sqrt(1 - k) + 4, 0, TAU); ctx.stroke();
          break;
        case 'glow': {
          ctx.globalAlpha = k;
          const g = ctx.createRadialGradient(q.x, q.y, 0, q.x, q.y, q.size);
          g.addColorStop(0, q.color); g.addColorStop(1, 'rgba(255,255,255,0)');
          ctx.fillStyle = g; ctx.beginPath(); ctx.arc(q.x, q.y, q.size, 0, TAU); ctx.fill();
          break;
        }
        case 'smoke':
          ctx.globalAlpha = k * 0.9; ctx.fillStyle = q.color;
          ctx.beginPath(); ctx.arc(q.x, q.y, q.size * (1.6 - k * 0.6), 0, TAU); ctx.fill();
          break;
        case 'debris':
          ctx.globalAlpha = Math.min(1, k * 2); ctx.fillStyle = q.color;
          ctx.save(); ctx.translate(q.x, q.y); ctx.rotate(q.rot); ctx.fillRect(-q.size / 2, -q.size / 2, q.size, q.size); ctx.restore();
          break;
        case 'text': {
          const s = q.size * (k > 0.85 ? 1 + (k - 0.85) * 4 : 1);
          ctx.globalAlpha = Math.min(1, k * 2.5);
          ctx.font = `${s | 0}px Bungee, Impact, sans-serif`; ctx.textAlign = 'center';
          ctx.lineWidth = 5; ctx.strokeStyle = '#140708'; ctx.strokeText(q.str, q.x, q.y);
          ctx.fillStyle = q.color; ctx.fillText(q.str, q.x, q.y);
          break;
        }
        case 'ghost': {
          const t = q.max - q.life, sway = Math.sin(t * 0.08) * 10;
          ctx.globalAlpha = Math.min(0.75, k * 1.2);
          ctx.save(); ctx.translate(q.x + sway, q.y);
          ctx.fillStyle = 'rgba(255,255,255,.85)'; ctx.strokeStyle = q.color; ctx.lineWidth = 3;
          ctx.beginPath(); ctx.arc(0, -70, 12, Math.PI, 0);
          ctx.lineTo(12, -30);
          for (let i = 0; i < 4; i++) ctx.lineTo(12 - (i + 0.5) * 6, -30 + (i % 2 ? -6 : 4) + Math.sin(t * 0.3 + i) * 2);
          ctx.lineTo(-12, -30); ctx.closePath(); ctx.fill(); ctx.stroke();
          ctx.fillStyle = '#140708'; ctx.fillRect(-6, -74, 3, 5); ctx.fillRect(3, -74, 3, 5);
          ctx.strokeStyle = '#ffd23f'; ctx.lineWidth = 3; ctx.beginPath(); ctx.ellipse(0, -90, 12, 4, 0, 0, TAU); ctx.stroke();
          ctx.restore();
          break;
        }
      }
    }
    ctx.globalAlpha = 1;
  }
}
