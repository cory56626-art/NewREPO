// Arenas. Each draws a parallax backdrop in screen space and its ground and
// platforms in world space (ground at y = 0, up is negative).
import { lerp, seeded, TAU, rand } from './core.js';

function layer(ctx, g, W, H, p, fn) {
  const c = g.cam, mid = 900;
  const zl = c.z * (0.5 + 0.5 * p);
  const gy = -c.y * c.z + H / 2;
  const hy = Math.min(lerp(H * 0.5, gy, p), gy);
  ctx.save();
  ctx.translate(W / 2, hy); ctx.scale(zl, zl); ctx.translate(-(mid + (c.x - mid) * p), 0);
  fn(ctx);
  ctx.restore();
}

function pattern(ctx, size, paint) {
  const cv = document.createElement('canvas');
  cv.width = cv.height = size;
  paint(cv.getContext('2d'));
  return ctx.createPattern(cv, 'repeat');
}

function steps(seed, from, to, w, lo, hi, step) {
  const r = seeded(seed), out = [];
  let h = (lo + hi) / 2;
  for (let x = from; x < to; x += w) {
    h = Math.max(lo, Math.min(hi, h + (Math.floor(r() * 3) - 1) * step));
    out.push([x, h]);
  }
  return out;
}

const plains = {
  id: 'plains', name: 'Blocky Plains', w: 1800, chip: ['#5cb8ff', '#5dbb3f'],
  platforms: [{ x: 330, y: -185, w: 240 }, { x: 1230, y: -185, w: 240 }, { x: 780, y: -330, w: 240 }],
  init() {
    const r = seeded(7);
    this.clouds = Array.from({ length: 12 }, () => ({ x: r() * 3600, y: -700 - r() * 500, w: 120 + r() * 180, h: 40 + r() * 30, v: 0.15 + r() * 0.2 }));
    this.far = steps(11, -1500, 3400, 60, 90, 330, 30);
    this.near = steps(23, -1200, 3100, 40, 40, 190, 40);
    this.trees = Array.from({ length: 14 }, (_, i) => ({ x: -900 + i * 260 + r() * 120, h: 70 + r() * 60 }));
  },
  drawBack(ctx, g, W, H) {
    const sky = ctx.createLinearGradient(0, 0, 0, H);
    sky.addColorStop(0, '#3f9ee8'); sky.addColorStop(1, '#c4e8ff');
    ctx.fillStyle = sky; ctx.fillRect(0, 0, W, H);
    const sz = Math.min(W, H) * 0.12;
    ctx.fillStyle = 'rgba(255,250,200,.3)'; ctx.fillRect(W * 0.8 - sz * 0.85, H * 0.15 - sz * 0.85, sz * 1.7, sz * 1.7);
    ctx.fillStyle = '#fff6b0'; ctx.fillRect(W * 0.8 - sz / 2, H * 0.15 - sz / 2, sz, sz);
    layer(ctx, g, W, H, 0.1, c => {
      c.fillStyle = 'rgba(255,255,255,.92)';
      for (const cl of this.clouds) {
        const x = ((cl.x + g.tick * cl.v) % 3600) - 900;
        c.fillRect(x, cl.y, cl.w, cl.h); c.fillRect(x + cl.w * 0.2, cl.y - cl.h * 0.6, cl.w * 0.5, cl.h * 0.6);
      }
    });
    layer(ctx, g, W, H, 0.3, c => {
      c.fillStyle = '#8fcf82'; c.beginPath(); c.moveTo(-1500, 3000);
      for (const [x, h] of this.far) { c.lineTo(x, -h); c.lineTo(x + 60, -h); }
      c.lineTo(3400, 3000); c.fill();
    });
    layer(ctx, g, W, H, 0.6, c => {
      c.fillStyle = '#62b153'; c.beginPath(); c.moveTo(-1200, 3000);
      for (const [x, h] of this.near) { c.lineTo(x, -h); c.lineTo(x + 40, -h); }
      c.lineTo(3100, 3000); c.fill();
      for (const t of this.trees) {
        c.fillStyle = '#6b4a2b'; c.fillRect(t.x - 8, -t.h - 60, 16, t.h + 60);
        c.fillStyle = '#3f8f35'; c.fillRect(t.x - 40, -t.h - 120, 80, 64); c.fillRect(t.x - 26, -t.h - 150, 52, 32);
        c.fillStyle = '#4fa443'; c.fillRect(t.x - 40, -t.h - 120, 80, 14);
      }
    });
  },
  drawWorld(ctx, g) {
    const W = this.w;
    this.dirt ??= pattern(ctx, 40, c => {
      c.fillStyle = '#8a5a32'; c.fillRect(0, 0, 40, 40);
      const r = seeded(3);
      for (let i = 0; i < 14; i++) { c.fillStyle = r() < 0.5 ? '#6e4526' : '#a3703f'; c.fillRect(((r() * 8) | 0) * 5, ((r() * 8) | 0) * 5, 5, 5); }
    });
    this.rock ??= pattern(ctx, 40, c => {
      c.fillStyle = '#55565e'; c.fillRect(0, 0, 40, 40);
      const r = seeded(5);
      for (let i = 0; i < 16; i++) { c.fillStyle = r() < 0.5 ? '#2f3036' : '#7a7c86'; c.fillRect(((r() * 8) | 0) * 5, ((r() * 8) | 0) * 5, 5, 5); }
    });
    ctx.fillStyle = this.dirt; ctx.fillRect(-2400, 0, W + 4800, 2800);
    ctx.fillStyle = '#5dbb3f'; ctx.fillRect(-2400, 0, W + 4800, 12);
    ctx.fillStyle = '#4a9a31';
    for (let x = -2400; x < W + 2400; x += 20) ctx.fillRect(x, 12, 10, 4 + ((x / 20) % 3 === 0 ? 6 : 0));
    ctx.fillStyle = this.rock; ctx.fillRect(-600, -1600, 600, 1600); ctx.fillRect(W, -1600, 600, 1600);
    ctx.fillStyle = 'rgba(0,0,0,.35)'; ctx.fillRect(-8, -1600, 8, 1600); ctx.fillRect(W, -1600, 8, 1600);
    for (const p of this.platforms) {
      ctx.fillStyle = '#2b1a0d'; ctx.fillRect(p.x - 3, p.y - 3, p.w + 6, 22);
      ctx.fillStyle = '#b8894f'; ctx.fillRect(p.x, p.y, p.w, 16);
      ctx.fillStyle = '#9a6f3c'; for (let x = p.x; x < p.x + p.w; x += 40) ctx.fillRect(x + 38, p.y, 2, 16);
      ctx.fillStyle = '#d3a66a'; ctx.fillRect(p.x, p.y, p.w, 3);
    }
  },
};

const sky = {
  id: 'sky', name: 'Sky Tournament', w: 1800, chip: ['#7fd0ff', '#e6dcc4'],
  platforms: [{ x: 300, y: -200, w: 220 }, { x: 1280, y: -200, w: 220 }, { x: 790, y: -350, w: 220 }],
  init() {
    const r = seeded(19);
    this.puffs = Array.from({ length: 40 }, (_, i) => ({ x: -1600 + i * 130 + r() * 60, y: -20 - r() * 60, r: 60 + r() * 70 }));
    this.spires = Array.from({ length: 11 }, (_, i) => ({ x: -1200 + i * 420 + r() * 160, w: 70 + r() * 70, h: 280 + r() * 360 }));
  },
  drawBack(ctx, g, W, H) {
    const s = ctx.createLinearGradient(0, 0, 0, H);
    s.addColorStop(0, '#3aa0f0'); s.addColorStop(0.7, '#bfe7ff'); s.addColorStop(1, '#f2fbff');
    ctx.fillStyle = s; ctx.fillRect(0, 0, W, H);
    const gr = ctx.createRadialGradient(W * 0.2, H * 0.18, 0, W * 0.2, H * 0.18, Math.min(W, H) * 0.35);
    gr.addColorStop(0, 'rgba(255,255,240,.95)'); gr.addColorStop(0.2, 'rgba(255,250,220,.6)'); gr.addColorStop(1, 'rgba(255,255,255,0)');
    ctx.fillStyle = gr; ctx.fillRect(0, 0, W, H);
    layer(ctx, g, W, H, 0.25, c => {
      for (const sp of this.spires) {
        c.fillStyle = '#7fae8a'; c.beginPath();
        c.moveTo(sp.x - sp.w / 2, 400); c.lineTo(sp.x - sp.w * 0.42, -sp.h + 30); c.quadraticCurveTo(sp.x, -sp.h - 30, sp.x + sp.w * 0.42, -sp.h + 30); c.lineTo(sp.x + sp.w / 2, 400); c.fill();
        c.fillStyle = '#5f8f6c'; c.fillRect(sp.x + sp.w * 0.1, -sp.h + 20, sp.w * 0.32, sp.h + 380);
        c.fillStyle = '#5fbf5a'; c.beginPath(); c.ellipse(sp.x, -sp.h + 18, sp.w * 0.55, 22, 0, 0, TAU); c.fill();
      }
    });
    layer(ctx, g, W, H, 0.45, c => {
      c.fillStyle = '#ffffff';
      for (const p of this.puffs) { c.beginPath(); c.arc(p.x, p.y + 80, p.r, 0, TAU); c.fill(); }
      c.fillRect(-1700, 80, 5400, 3000);
      c.fillStyle = 'rgba(160,200,235,.5)';
      for (const p of this.puffs) { c.beginPath(); c.arc(p.x + 30, p.y + 120, p.r * 0.7, 0, TAU); c.fill(); }
    });
  },
  drawWorld(ctx) {
    const W = this.w;
    this.tiles ??= pattern(ctx, 60, c => {
      c.fillStyle = '#e8dcc0'; c.fillRect(0, 0, 60, 60);
      c.fillStyle = '#b9ab88'; c.fillRect(0, 0, 60, 3); c.fillRect(0, 30, 60, 3); c.fillRect(0, 0, 3, 30); c.fillRect(30, 30, 3, 30);
      c.fillStyle = '#f4ecd8'; c.fillRect(3, 3, 54, 3); c.fillRect(3, 33, 54, 3);
    });
    ctx.fillStyle = '#ffffff'; ctx.fillRect(-2400, 160, W + 4800, 2600);
    ctx.fillStyle = '#8c7f6c';
    ctx.beginPath(); ctx.moveTo(-120, 0); ctx.lineTo(W + 120, 0); ctx.lineTo(W - 40, 220); ctx.lineTo(W * 0.6, 320); ctx.lineTo(W * 0.35, 300); ctx.lineTo(40, 220); ctx.closePath(); ctx.fill();
    ctx.fillStyle = this.tiles; ctx.fillRect(-120, 0, W + 240, 90);
    ctx.fillStyle = '#6e624f'; ctx.fillRect(-120, 90, W + 240, 10);
    ctx.fillStyle = '#d6c9a8'; ctx.fillRect(-120, 0, W + 240, 4);
    for (const x of [-140, W]) {
      ctx.fillStyle = '#cfc2a2'; ctx.fillRect(x, -1600, 140, 1600);
      ctx.fillStyle = '#a99a78'; ctx.fillRect(x + (x < 0 ? 100 : 0), -1600, 40, 1600);
      ctx.fillStyle = '#e8dcc0'; for (let y = -1600; y < 0; y += 120) ctx.fillRect(x, y, 140, 6);
    }
    for (const p of this.platforms) {
      ctx.fillStyle = '#8c7f6c';
      ctx.beginPath(); ctx.moveTo(p.x + 10, p.y + 18); ctx.lineTo(p.x + p.w - 10, p.y + 18); ctx.lineTo(p.x + p.w / 2 + 20, p.y + 60); ctx.lineTo(p.x + p.w / 2 - 25, p.y + 52); ctx.closePath(); ctx.fill();
      ctx.fillStyle = '#4a4033'; ctx.fillRect(p.x - 3, p.y - 3, p.w + 6, 24);
      ctx.fillStyle = '#e8dcc0'; ctx.fillRect(p.x, p.y, p.w, 18);
      ctx.fillStyle = '#b9ab88'; for (let x = p.x + 55; x < p.x + p.w; x += 55) ctx.fillRect(x, p.y, 3, 18);
    }
  },
};

const moon = {
  id: 'moon', name: 'Blood Moon', w: 1800, chip: ['#5a0a16', '#ff5a4a'],
  platforms: [{ x: 320, y: -190, w: 230 }, { x: 1250, y: -190, w: 230 }, { x: 785, y: -340, w: 230 }],
  init() {
    const r = seeded(31);
    this.ridge = steps(41, -1600, 3400, 50, 120, 420, 60);
    this.props = Array.from({ length: 18 }, (_, i) => ({ x: -1000 + i * 210 + r() * 90, kind: r() < 0.45 ? 'tree' : 'grave', h: 60 + r() * 90, lean: (r() - 0.5) * 0.3 }));
  },
  ambient(g) {
    if (g.tick % 6 === 0) g.fx.add({ x: rand(0, this.w), y: rand(-20, 0), vx: rand(-0.4, 0.4), vy: -rand(0.8, 2), drag: 1, life: rand(80, 140), size: rand(1.5, 3), color: '#ff6a3d' });
  },
  drawBack(ctx, g, W, H) {
    const s = ctx.createLinearGradient(0, 0, 0, H);
    s.addColorStop(0, '#16030a'); s.addColorStop(0.55, '#5a0a16'); s.addColorStop(1, '#b3202c');
    ctx.fillStyle = s; ctx.fillRect(0, 0, W, H);
    const R = Math.min(W, H) * 0.17, mx = W * 0.68, my = H * 0.27;
    const glow = ctx.createRadialGradient(mx, my, R * 0.8, mx, my, R * 2.6);
    glow.addColorStop(0, 'rgba(255,90,74,.45)'); glow.addColorStop(1, 'rgba(255,90,74,0)');
    ctx.fillStyle = glow; ctx.fillRect(0, 0, W, H);
    ctx.fillStyle = '#ff5a4a'; ctx.beginPath(); ctx.arc(mx, my, R, 0, TAU); ctx.fill();
    ctx.fillStyle = '#e0412f';
    for (const [dx, dy, r] of [[-0.3, -0.2, 0.22], [0.25, 0.15, 0.16], [-0.05, 0.4, 0.12], [0.35, -0.35, 0.09]]) { ctx.beginPath(); ctx.arc(mx + dx * R, my + dy * R, r * R, 0, TAU); ctx.fill(); }
    layer(ctx, g, W, H, 0.2, c => {
      c.fillStyle = '#3a0710'; c.beginPath(); c.moveTo(-1600, 3000);
      for (const [x, h] of this.ridge) c.lineTo(x + 25, -h);
      c.lineTo(3400, 3000); c.fill();
    });
    layer(ctx, g, W, H, 0.5, c => {
      c.fillStyle = '#1c0408';
      c.fillRect(-1500, -10, 5000, 3000);
      for (const p of this.props) {
        c.save(); c.translate(p.x, 0); c.rotate(p.lean);
        if (p.kind === 'grave') {
          c.beginPath(); c.moveTo(-18, 0); c.lineTo(-18, -p.h * 0.6); c.arc(0, -p.h * 0.6, 18, Math.PI, 0); c.lineTo(18, 0); c.fill();
          c.fillRect(-4, -p.h * 0.6 - 40, 8, 30); c.fillRect(-14, -p.h * 0.6 - 30, 28, 8);
        } else {
          c.lineCap = 'round'; c.strokeStyle = '#1c0408'; c.lineWidth = 14;
          c.beginPath(); c.moveTo(0, 0); c.lineTo(4, -p.h * 1.6); c.stroke();
          c.lineWidth = 6;
          c.beginPath(); c.moveTo(2, -p.h); c.lineTo(-40, -p.h * 1.5); c.moveTo(3, -p.h * 1.3); c.lineTo(44, -p.h * 1.8); c.moveTo(-20, -p.h * 1.25); c.lineTo(-30, -p.h * 1.6); c.stroke();
        }
        c.restore();
      }
    });
    const fog = ctx.createLinearGradient(0, H * 0.55, 0, H);
    fog.addColorStop(0, 'rgba(255,150,140,0)'); fog.addColorStop(1, 'rgba(255,150,140,.12)');
    ctx.fillStyle = fog; ctx.fillRect(0, H * 0.55, W, H * 0.45);
  },
  drawWorld(ctx, g) {
    const W = this.w;
    this.stone ??= pattern(ctx, 80, c => {
      c.fillStyle = '#2b1a21'; c.fillRect(0, 0, 80, 80);
      c.fillStyle = '#211319'; c.fillRect(0, 38, 80, 4); c.fillRect(38, 0, 4, 40); c.fillRect(0, 0, 4, 80);
      c.fillStyle = '#35222a'; c.fillRect(6, 4, 28, 4); c.fillRect(46, 44, 28, 4);
    });
    ctx.fillStyle = this.stone; ctx.fillRect(-2400, 0, W + 4800, 2800);
    ctx.fillStyle = '#4a2b36'; ctx.fillRect(-2400, 0, W + 4800, 8);
    const pulse = 0.55 + 0.35 * Math.sin(g.tick * 0.05);
    ctx.strokeStyle = `rgba(255,70,50,${pulse})`; ctx.lineWidth = 3;
    ctx.beginPath();
    for (const x of [140, 520, 980, 1390, 1700]) { ctx.moveTo(x, 8); ctx.lineTo(x + 26, 40); ctx.lineTo(x + 10, 70); ctx.moveTo(x + 26, 40); ctx.lineTo(x + 60, 55); }
    ctx.stroke();
    for (const x of [-160, W]) {
      ctx.fillStyle = '#140308'; ctx.fillRect(x, -1600, 160, 1600);
      ctx.fillStyle = '#2a0a12'; for (let y = -1600; y < 0; y += 90) ctx.fillRect(x, y, 160, 8);
      ctx.fillStyle = '#ff5a4a'; ctx.fillRect(x < 0 ? -6 : W, -1600, 6, 1600);
    }
    for (const p of this.platforms) {
      ctx.fillStyle = `rgba(255,70,50,${0.35 * pulse})`; ctx.fillRect(p.x + 8, p.y + 20, p.w - 16, 6);
      ctx.fillStyle = '#0d0306'; ctx.fillRect(p.x - 3, p.y - 3, p.w + 6, 24);
      ctx.fillStyle = '#3a2730'; ctx.fillRect(p.x, p.y, p.w, 18);
      ctx.fillStyle = '#d9cfc1'; ctx.fillRect(p.x, p.y, p.w, 3);
    }
  },
};

export const STAGES = [plains, sky, moon];
for (const s of STAGES) s.init();
export const stageById = id => STAGES.find(s => s.id === id) || STAGES[(Math.random() * STAGES.length) | 0];
