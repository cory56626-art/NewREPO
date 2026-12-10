// Fight HUD drawn on the canvas in screen space.
import { clamp, rrect, TAU } from './core.js';
import { drawPortrait } from './stickman.js';

const INK = '#140708', CREAM = '#fff2dc';

function hpColor(r, t) {
  if (r > 0.5) return '#ffd23f';
  if (r > 0.25) return '#ff9f1c';
  return t % 20 < 10 ? '#ff3b3b' : '#ff6b6b';
}

export function drawHUD(ctx, g, W, H) {
  const s = clamp(Math.min(W, H) / 430, 0.72, 1.3);
  const pad = 10 * s, top = 8 * s, tr = 24 * s, gap = 10 * s;
  const barW = Math.min(440 * s, (W - 2 * pad - 2 * (tr + gap)) / 2);
  const barH = 15 * s, barY = top + 24 * s;
  ctx.textBaseline = 'alphabetic';

  for (const f of g.fighters) {
    const left = f.slot === 0;
    const x0 = left ? W / 2 - tr - gap - barW : W / 2 + tr + gap;
    const outer = left ? x0 : x0 + barW;
    const inward = left ? 1 : -1;
    // portrait + name
    const px = outer + inward * 11 * s, py = top + 10 * s;
    ctx.fillStyle = INK; ctx.beginPath(); ctx.arc(px, py, 12 * s, 0, TAU); ctx.fill();
    ctx.strokeStyle = f.color; ctx.lineWidth = 2 * s; ctx.stroke();
    ctx.save(); ctx.beginPath(); ctx.arc(px, py, 11 * s, 0, TAU); ctx.clip();
    drawPortrait(ctx, f.ch, px, py + 3 * s, 0.6 * s, inward, { ssj: f.ssj, blue: f.blue, ui: f.ui, gear: f.gear, kyuubi: f.kyuubi });
    ctx.restore();
    ctx.font = `${13 * s}px Bungee, Impact, sans-serif`;
    ctx.textAlign = left ? 'left' : 'right';
    ctx.lineWidth = 3 * s; ctx.strokeStyle = INK; ctx.fillStyle = CREAM;
    const nx = outer + inward * 28 * s, ny = top + 15 * s;
    ctx.strokeText(f.name, nx, ny); ctx.fillText(f.name, nx, ny);
    const nw = ctx.measureText(f.name).width;
    ctx.font = `700 ${10 * s}px Rubik, sans-serif`; ctx.fillStyle = f.color;
    ctx.fillText(f.tag, nx + inward * (nw + 6 * s), ny - 1 * s);

    // health
    const r = clamp(f.hp / f.maxHp, 0, 1), gr = clamp(f.ghostHp / f.maxHp, 0, 1);
    rrect(ctx, x0 - 2 * s, barY - 2 * s, barW + 4 * s, barH + 4 * s, 4 * s); ctx.fillStyle = INK; ctx.fill();
    ctx.strokeStyle = CREAM; ctx.lineWidth = 1.5 * s; ctx.stroke();
    const fillAt = (k, col) => {
      if (k <= 0) return;
      const w = barW * k;
      ctx.fillStyle = col;
      ctx.fillRect(left ? x0 + barW - w : x0, barY, w, barH);
    };
    fillAt(gr, '#ff3b3b');
    fillAt(r, hpColor(r, g.tick));
    ctx.fillStyle = 'rgba(255,255,255,.28)';
    const w = barW * r; ctx.fillRect(left ? x0 + barW - w : x0, barY, w, barH * 0.35);

    // ult energy
    const ew = barW * 0.68, ey = barY + barH + 5 * s, eh = 6 * s, ex = left ? x0 + barW - ew : x0;
    ctx.fillStyle = INK; ctx.fillRect(ex - 1.5 * s, ey - 1.5 * s, ew + 3 * s, eh + 3 * s);
    const full = f.energy >= 100;
    ctx.fillStyle = full ? (g.tick % 16 < 8 ? '#ffd23f' : '#fff6c8') : '#4de1ff';
    const ewF = ew * f.energy / 100;
    ctx.fillRect(left ? ex + ew - ewF : ex, ey, ewF, eh);

    // round wins
    for (let i = 0; i < 2; i++) {
      const cx = (left ? x0 + barW - ew - 14 * s : x0 + ew + 14 * s) - inward * i * 14 * s, cy = ey + eh / 2;
      ctx.save(); ctx.translate(cx, cy); ctx.rotate(Math.PI / 4);
      ctx.fillStyle = i < g.wins[f.slot] ? '#ffd23f' : INK; ctx.strokeStyle = CREAM; ctx.lineWidth = 1.5 * s;
      ctx.fillRect(-4 * s, -4 * s, 8 * s, 8 * s); ctx.strokeRect(-4 * s, -4 * s, 8 * s, 8 * s);
      ctx.restore();
    }

    // ability cooldowns (most useful when watching CPUs)
    const isz = 17 * s, iy = ey + eh + 6 * s;
    const abs = [...f.ch.abilities.map((a, i) => [a, f.cd[i] / f.cdMax[i]]), [f.ch.ult, 1 - f.energy / 100]];
    abs.forEach(([a, k], i) => {
      const ix = left ? x0 + barW - (i + 1) * (isz + 4 * s) : x0 + i * (isz + 4 * s);
      ctx.fillStyle = 'rgba(20,7,8,.75)'; ctx.fillRect(ix, iy, isz, isz);
      if (a.img.complete && a.img.naturalWidth) {
        ctx.globalAlpha = k > 0 ? 0.35 : 1;
        ctx.drawImage(a.img, ix + 1.5 * s, iy + 1.5 * s, isz - 3 * s, isz - 3 * s);
        ctx.globalAlpha = 1;
      }
      if (i === 3 && k <= 0) {
        ctx.strokeStyle = g.tick % 16 < 8 ? '#ffd23f' : '#fff6c8'; ctx.lineWidth = 2.5 * s;
        ctx.strokeRect(ix - 1.5 * s, iy - 1.5 * s, isz + 3 * s, isz + 3 * s);
      }
      if (k > 0) {
        ctx.fillStyle = 'rgba(20,7,8,.55)';
        ctx.save(); ctx.beginPath(); ctx.rect(ix, iy, isz, isz); ctx.clip();
        ctx.beginPath(); ctx.moveTo(ix + isz / 2, iy + isz / 2);
        ctx.arc(ix + isz / 2, iy + isz / 2, isz * 0.7, -Math.PI / 2, -Math.PI / 2 + TAU * k); ctx.closePath(); ctx.fill();
        ctx.restore();
      }
    });

    // combo counter
    if (f.combo >= 2 && f.comboT > 0) {
      const size = (20 + Math.min(f.combo, 12) * 1.6) * s;
      ctx.globalAlpha = Math.min(1, f.comboT / 20);
      ctx.font = `${size}px Bungee, Impact, sans-serif`; ctx.textAlign = left ? 'left' : 'right';
      const cx = left ? pad + 4 * s : W - pad - 4 * s, cy = iy + isz + 30 * s;
      ctx.lineWidth = 5 * s; ctx.strokeStyle = INK; ctx.fillStyle = f.color;
      ctx.strokeText(`${f.combo} HITS`, cx, cy); ctx.fillText(`${f.combo} HITS`, cx, cy);
      ctx.globalAlpha = 1;
    }
  }

  // timer
  const ty = barY + barH / 2, secs = Math.ceil(g.time / 60);
  ctx.fillStyle = INK; ctx.beginPath(); ctx.arc(W / 2, ty, tr, 0, TAU); ctx.fill();
  ctx.strokeStyle = CREAM; ctx.lineWidth = 2 * s; ctx.stroke();
  ctx.font = `${19 * s}px Bungee, Impact, sans-serif`; ctx.textAlign = 'center';
  ctx.fillStyle = secs <= 10 && g.tick % 30 < 15 ? '#ff3b3b' : CREAM;
  ctx.fillText(String(Math.max(0, secs)).padStart(2, '0'), W / 2, ty + 7 * s);

  if (g.bet) {
    ctx.font = `700 ${11 * s}px Rubik, sans-serif`;
    const txt = `BET ${g.bet.amount} ON ${g.fighters[g.bet.slot].name}`;
    const tw = ctx.measureText(txt).width + 16 * s;
    rrect(ctx, W / 2 - tw / 2, ty + tr + 44 * s, tw, 18 * s, 9 * s); ctx.fillStyle = 'rgba(20,7,8,.8)'; ctx.fill();
    ctx.fillStyle = '#ffd23f'; ctx.fillText(txt, W / 2, ty + tr + 57 * s);
  }

  // commentary popups
  g.popups.forEach((p, i) => {
    const k = p.t / p.dur, sc = k < 0.12 ? 0.6 + (k / 0.12) * 0.4 : 1;
    ctx.globalAlpha = k > 0.8 ? (1 - k) / 0.2 : 1;
    ctx.save(); ctx.translate(W / 2, barY + 128 * s + i * 30 * s); ctx.scale(sc, sc); ctx.rotate(-0.04);
    ctx.font = `${22 * s}px Bungee, Impact, sans-serif`; ctx.textAlign = 'center';
    ctx.lineWidth = 6 * s; ctx.strokeStyle = INK; ctx.strokeText(p.text, 0, 0);
    ctx.fillStyle = p.color; ctx.fillText(p.text, 0, 0);
    ctx.restore(); ctx.globalAlpha = 1;
  });

  // big centre banners
  for (const b of g.banners) {
    const sc = b.t < 8 ? 2.2 - (b.t / 8) * 1.2 : 1;
    const size = clamp(W * 0.11, 34, 120) * (b.small ? 0.55 : 1);
    ctx.globalAlpha = b.dur - b.t < 10 ? (b.dur - b.t) / 10 : 1;
    ctx.save(); ctx.translate(W / 2, H * (b.small ? 0.5 : 0.4)); ctx.scale(sc, sc); ctx.rotate(-0.035);
    ctx.font = `${size}px Bungee, Impact, sans-serif`; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    ctx.lineWidth = size * 0.14; ctx.strokeStyle = INK; ctx.lineJoin = 'round';
    ctx.strokeText(b.text, 0, size * 0.06);
    ctx.fillStyle = b.color; ctx.fillText(b.text, 0, 0);
    ctx.restore(); ctx.globalAlpha = 1;
  }
  ctx.textBaseline = 'alphabetic';

  // beam clash tug-of-war
  if (g.clash) {
    const c = g.clash, a = c.a.owner, b = c.b.owner;
    const ax = c.a.o.x, bx = c.b.o.x, k = clamp((c.x - ax) / (bx - ax || 1), 0, 1);
    const cw = Math.min(W * 0.7, 420 * s), cx0 = W / 2 - cw / 2, cy = Math.max(H * 0.3, barY + 112 * s);
    const leftF = ax < bx ? a : b, rightF = ax < bx ? b : a, kk = ax < bx ? k : 1 - k;
    ctx.fillStyle = INK; ctx.fillRect(cx0 - 3 * s, cy - 3 * s, cw + 6 * s, 20 * s);
    ctx.fillStyle = leftF.color; ctx.fillRect(cx0, cy, cw * kk, 14 * s);
    ctx.fillStyle = rightF.color; ctx.fillRect(cx0 + cw * kk, cy, cw * (1 - kk), 14 * s);
    ctx.fillStyle = '#fff'; ctx.fillRect(cx0 + cw * kk - 3 * s, cy - 6 * s, 6 * s, 26 * s);
    if (g.tick % 20 < 13) {
      ctx.font = `${26 * s}px Bungee, Impact, sans-serif`; ctx.textAlign = 'center';
      ctx.lineWidth = 6 * s; ctx.strokeStyle = INK; ctx.strokeText('MASH!!', W / 2, cy - 12 * s);
      ctx.fillStyle = '#ffd23f'; ctx.fillText('MASH!!', W / 2, cy - 12 * s);
    }
  }
}
