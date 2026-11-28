// 달까지 도미노 — 코드로 그리는 그림: 도미노(재질 8종), 목표물 27종 실루엣 + 표정, 손가락
// 외부 이미지 0. 모든 목표물은 같은 스타일(두꺼운 외곽선 + 평면 색 + 하이라이트 하나 + 눈).

export const INK = '#2A1B12';
const NAVY = '#0B0D2E';

export const MATERIALS = [
  { id: 'wood', body: '#D39A62', dark: '#A86F3E', pip: '#3B2416', line: '#3B2416', hi: '#F4CC98', pat: 'grain' },
  { id: 'ivory', body: '#FAF1E0', dark: '#E2D0B0', pip: '#2E2A26', line: '#5A4632', hi: '#FFFFFF', pat: 'sheen' },
  { id: 'jade', body: '#53C08F', dark: '#2E9A6B', pip: '#0F3D2B', line: '#0F3D2B', hi: '#B2F5D4', pat: 'swirl' },
  { id: 'ruby', body: '#E4475B', dark: '#AE2340', pip: '#FFF0F2', line: '#560E1D', hi: '#FFA3B0', pat: 'facet' },
  { id: 'gold', body: '#FFC94A', dark: '#DE9E1A', pip: '#6B4A00', line: '#6B4A00', hi: '#FFF6C8', pat: 'shine' },
  { id: 'obsidian', body: '#2E2444', dark: '#17101F', pip: '#ECE2FF', line: '#07050B', hi: '#9A78EE', pat: 'gloss' },
  { id: 'crystal', body: '#C4EEFF', dark: '#86CDEE', pip: '#1D5A80', line: '#1D5A80', hi: '#FFFFFF', pat: 'facet' },
  { id: 'star', body: '#232A7A', dark: '#141A55', pip: '#FFF6DA', line: '#070926', hi: '#FFE9A8', pat: 'stars' },
];
const STAR_TINTS = ['#232A7A', '#4A1F6E', '#0F5A6E', '#6E1F48', '#1F6E3A', '#6E4A1F'];
export function material(tier) {
  if (tier < MATERIALS.length) return MATERIALS[tier];
  const m = MATERIALS[7];
  return { ...m, body: STAR_TINTS[(tier - 7) % STAR_TINTS.length], plus: tier - 6 };
}
const GOLDEN = { id: 'golden', body: '#FFD45C', dark: '#E8A317', pip: '#6B4300', line: '#5C3A00', hi: '#FFFBE0', pat: 'shine' };

export function roundRect(ctx, x, y, w, h, r) {
  r = Math.max(0, Math.min(r, w / 2, h / 2));
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.lineTo(x + w - r, y);
  ctx.quadraticCurveTo(x + w, y, x + w, y + r);
  ctx.lineTo(x + w, y + h - r);
  ctx.quadraticCurveTo(x + w, y + h, x + w - r, y + h);
  ctx.lineTo(x + r, y + h);
  ctx.quadraticCurveTo(x, y + h, x, y + h - r);
  ctx.lineTo(x, y + r);
  ctx.quadraticCurveTo(x, y, x + r, y);
  ctx.closePath();
}

const PIPS = {
  1: [[0, 0]],
  2: [[-1, -1], [1, 1]],
  3: [[-1, -1], [0, 0], [1, 1]],
  4: [[-1, -1], [1, -1], [-1, 1], [1, 1]],
  5: [[-1, -1], [1, -1], [0, 0], [-1, 1], [1, 1]],
  6: [[-1, -1], [1, -1], [-1, 0], [1, 0], [-1, 1], [1, 1]],
};
function pipsOf(j) {
  return [1 + ((j * 5 + 2) % 6), 1 + ((j * 3 + 1) % 6)];
}

// 도미노 하나. (px, py) = 회전 중심(오른쪽 아래 모서리), hp = 화면 높이(px), ang = 기울기(시계방향)
export function drawDomino(ctx, px, py, hp, ang, tier, j, o = {}) {
  const w = hp * 0.5;
  const m = o.golden ? GOLDEN : material(tier);
  ctx.save();
  ctx.translate(px, py);
  if (ang) ctx.rotate(ang);
  if (o.scale && o.scale !== 1) {
    ctx.translate(-w / 2, 0);
    ctx.scale(o.scale, o.scale);
    ctx.translate(w / 2, 0);
  }
  if (hp < 3) {
    ctx.fillStyle = m.line === '#07050B' || m.line === NAVY ? m.hi : m.body;
    ctx.fillRect(-Math.max(1, w), -hp, Math.max(1, w), hp);
    ctx.restore();
    return;
  }
  const r = w * 0.16;
  const lw = Math.max(1, Math.min(6, w * 0.075));
  if (o.glow) {
    ctx.fillStyle = o.glow;
    roundRect(ctx, -w - lw * 2.5, -hp - lw * 2.5, w + lw * 5, hp + lw * 5, r + lw * 2);
    ctx.fill();
  }
  roundRect(ctx, -w, -hp, w, hp, r);
  ctx.fillStyle = m.body;
  ctx.fill();
  if (hp >= 14) {
    ctx.save();
    ctx.clip();
    pattern(ctx, m, -w, -hp, w, hp, j);
    // 아래·오른쪽 음영 + 위·왼쪽 하이라이트 (장난감 같은 입체감)
    ctx.fillStyle = 'rgba(0,0,0,0.13)';
    ctx.fillRect(-w * 0.16, -hp, w * 0.16, hp);
    ctx.fillRect(-w, -hp * 0.07, w, hp * 0.07);
    ctx.fillStyle = 'rgba(255,255,255,0.28)';
    ctx.fillRect(-w, -hp, w * 0.1, hp);
    ctx.restore();
    // 가운데 칸막이
    ctx.strokeStyle = m.line;
    ctx.lineWidth = lw * 0.7;
    ctx.beginPath();
    ctx.moveTo(-w * 0.86, -hp / 2);
    ctx.lineTo(-w * 0.14, -hp / 2);
    ctx.stroke();
    if (hp >= 22) {
      const [a, b] = pipsOf(j);
      ctx.fillStyle = m.pip;
      const pr = w * 0.085;
      const d = w * 0.24;
      for (const [half, v] of [[0, a], [1, b]]) {
        const cx = -w / 2, cy = -hp + w / 2 + half * w;
        for (const [ix, iy] of PIPS[v]) {
          ctx.beginPath();
          ctx.arc(cx + ix * d, cy + iy * d, pr, 0, Math.PI * 2);
          ctx.fill();
        }
      }
    }
  }
  ctx.strokeStyle = m.line;
  ctx.lineWidth = lw;
  roundRect(ctx, -w, -hp, w, hp, r);
  ctx.stroke();
  if (o.flash > 0) {
    ctx.globalAlpha = Math.min(1, o.flash);
    ctx.fillStyle = '#FFF6DA';
    roundRect(ctx, -w, -hp, w, hp, r);
    ctx.fill();
    ctx.globalAlpha = 1;
  }
  ctx.restore();
}

function pattern(ctx, m, x, y, w, h, j) {
  const p = m.pat;
  if (p === 'grain') {
    ctx.strokeStyle = m.dark;
    ctx.lineWidth = Math.max(1, w * 0.035);
    for (let k = 0; k < 5; k++) {
      const yy = y + h * (0.12 + k * 0.19) + ((j * 7 + k * 3) % 5) * h * 0.01;
      ctx.beginPath();
      ctx.moveTo(x, yy);
      ctx.bezierCurveTo(x + w * 0.3, yy - h * 0.04, x + w * 0.6, yy + h * 0.05, x + w, yy - h * 0.01);
      ctx.stroke();
    }
  } else if (p === 'sheen') {
    ctx.fillStyle = 'rgba(255,255,255,0.55)';
    ctx.beginPath();
    ctx.moveTo(x + w * 0.2, y);
    ctx.lineTo(x + w * 0.45, y);
    ctx.lineTo(x, y + h * 0.55);
    ctx.lineTo(x, y + h * 0.3);
    ctx.fill();
    ctx.fillStyle = 'rgba(190,160,120,0.18)';
    for (let k = 1; k < 6; k++) ctx.fillRect(x, y + (h * k) / 6, w, h * 0.012);
  } else if (p === 'swirl') {
    ctx.fillStyle = m.dark;
    ctx.globalAlpha = 0.55;
    ctx.beginPath();
    ctx.ellipse(x + w * 0.3, y + h * 0.3, w * 0.35, h * 0.08, 0.6, 0, Math.PI * 2);
    ctx.ellipse(x + w * 0.75, y + h * 0.72, w * 0.3, h * 0.07, -0.5, 0, Math.PI * 2);
    ctx.fill();
    ctx.globalAlpha = 1;
    ctx.fillStyle = m.hi;
    ctx.globalAlpha = 0.45;
    ctx.beginPath();
    ctx.ellipse(x + w * 0.6, y + h * 0.18, w * 0.18, h * 0.04, 0.4, 0, Math.PI * 2);
    ctx.fill();
    ctx.globalAlpha = 1;
  } else if (p === 'facet') {
    ctx.fillStyle = m.hi;
    ctx.globalAlpha = 0.5;
    ctx.beginPath();
    ctx.moveTo(x, y);
    ctx.lineTo(x + w * 0.7, y);
    ctx.lineTo(x, y + h * 0.35);
    ctx.fill();
    ctx.beginPath();
    ctx.moveTo(x + w, y + h * 0.5);
    ctx.lineTo(x + w, y + h * 0.8);
    ctx.lineTo(x + w * 0.4, y + h);
    ctx.lineTo(x + w * 0.2, y + h);
    ctx.fill();
    ctx.globalAlpha = 0.35;
    ctx.fillStyle = m.dark;
    ctx.beginPath();
    ctx.moveTo(x + w, y);
    ctx.lineTo(x + w, y + h * 0.4);
    ctx.lineTo(x + w * 0.3, y + h * 0.62);
    ctx.fill();
    ctx.globalAlpha = 1;
  } else if (p === 'shine') {
    ctx.fillStyle = m.hi;
    ctx.globalAlpha = 0.75;
    ctx.beginPath();
    ctx.moveTo(x + w * 0.55, y);
    ctx.lineTo(x + w * 0.85, y);
    ctx.lineTo(x + w * 0.05, y + h * 0.7);
    ctx.lineTo(x, y + h * 0.62);
    ctx.lineTo(x, y + h * 0.48);
    ctx.fill();
    ctx.globalAlpha = 1;
    sparkle(ctx, x + w * 0.72, y + h * 0.18, w * 0.16, '#FFFFFF');
  } else if (p === 'gloss') {
    ctx.fillStyle = m.hi;
    ctx.globalAlpha = 0.5;
    ctx.fillRect(x + w * 0.62, y, w * 0.12, h);
    ctx.globalAlpha = 0.25;
    ctx.fillRect(x + w * 0.12, y, w * 0.06, h);
    ctx.globalAlpha = 1;
  } else if (p === 'stars') {
    ctx.fillStyle = m.hi;
    for (let k = 0; k < 7; k++) {
      const u = ((j * 37 + k * 53) % 97) / 97, v = ((j * 61 + k * 29) % 89) / 89;
      const s = w * (0.03 + ((k * 13) % 5) * 0.012);
      ctx.fillRect(x + u * w - s / 2, y + v * h - s / 2, s, s);
    }
    sparkle(ctx, x + w * 0.3, y + h * 0.15, w * 0.14, '#FFF6DA');
  }
}

export function sparkle(ctx, x, y, s, col) {
  ctx.fillStyle = col;
  ctx.beginPath();
  ctx.moveTo(x, y - s);
  ctx.quadraticCurveTo(x, y, x + s, y);
  ctx.quadraticCurveTo(x, y, x, y + s);
  ctx.quadraticCurveTo(x, y, x - s, y);
  ctx.quadraticCurveTo(x, y, x, y - s);
  ctx.fill();
}

// ================= 목표물 =================
// 지역 좌표: x ∈ [0, aspect], y ∈ [-1, 0] (위가 음수). lw 는 지역 단위 선 두께
function poly(ctx, pts) {
  ctx.beginPath();
  ctx.moveTo(pts[0], pts[1]);
  for (let i = 2; i < pts.length; i += 2) ctx.lineTo(pts[i], pts[i + 1]);
  ctx.closePath();
}
function fillStroke(ctx, fill, ink = INK) {
  ctx.fillStyle = fill;
  ctx.fill();
  ctx.strokeStyle = ink;
  ctx.stroke();
}
function circle(ctx, x, y, r) {
  ctx.beginPath();
  ctx.arc(x, y, r, 0, Math.PI * 2);
}
function planet(ctx, a, base, hi, ink = NAVY) {
  const g = ctx.createRadialGradient(a * 0.38, -0.66, 0.05, a * 0.5, -0.5, 0.55);
  g.addColorStop(0, hi);
  g.addColorStop(1, base);
  circle(ctx, a * 0.5, -0.5, 0.5);
  ctx.fillStyle = g;
  ctx.fill();
}
function halo(ctx, cx, cy, r, col, alpha = 0.5) {
  const g = ctx.createRadialGradient(cx, cy, r * 0.4, cx, cy, r);
  g.addColorStop(0, col);
  g.addColorStop(1, 'rgba(0,0,0,0)');
  ctx.globalAlpha = alpha;
  ctx.fillStyle = g;
  circle(ctx, cx, cy, r);
  ctx.fill();
  ctx.globalAlpha = 1;
}
function rng(seed) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
function blob(ctx, cx, cy, rx, ry, n, seed, amp = 0.18) {
  const R = rng(seed);
  const k = [];
  for (let i = 0; i < n; i++) k.push(1 - amp + R() * amp * 2);
  ctx.beginPath();
  for (let i = 0; i <= n; i++) {
    const a0 = (i / n) * Math.PI * 2, a1 = ((i + 0.5) / n) * Math.PI * 2;
    const f0 = k[i % n], f1 = (k[i % n] + k[(i + 1) % n]) / 2;
    const x0 = cx + Math.cos(a0) * rx * f0, y0 = cy + Math.sin(a0) * ry * f0;
    if (i === 0) ctx.moveTo(x0, y0);
    else ctx.quadraticCurveTo(cx + Math.cos(a1 - Math.PI / n) * rx * f0 * 1.05, cy + Math.sin(a1 - Math.PI / n) * ry * f0 * 1.05, x0, y0);
    void f1;
  }
  ctx.closePath();
}

// 각 목표물: draw(ctx, a, t) + face [x, y, 크기] (지역 좌표)
export const TARGET_ART = {
  sugar: {
    face: [0.5, -0.46, 0.5],
    draw(ctx, a) {
      ctx.beginPath();
      roundRect(ctx, 0.02, -0.98, 0.96, 0.96, 0.1);
      fillStroke(ctx, '#FFFDF6');
      ctx.fillStyle = 'rgba(150,190,230,0.35)';
      ctx.fillRect(0.72, -0.94, 0.22, 0.9);
      ctx.fillStyle = 'rgba(200,210,225,0.9)';
      const R = rng(7);
      for (let i = 0; i < 26; i++) ctx.fillRect(0.08 + R() * 0.8, -0.92 + R() * 0.84, 0.035, 0.035);
    },
  },
  mug: {
    face: [0.41, -0.42, 0.5],
    draw(ctx, a, t) {
      ctx.beginPath();
      ctx.arc(0.8, -0.52, 0.2, -Math.PI / 2, Math.PI / 2);
      ctx.lineWidth *= 3.2;
      ctx.strokeStyle = INK;
      ctx.stroke();
      ctx.lineWidth /= 3.2;
      ctx.beginPath();
      ctx.arc(0.8, -0.52, 0.2, -Math.PI / 2, Math.PI / 2);
      ctx.lineWidth *= 1.6;
      ctx.strokeStyle = '#FF8A7C';
      ctx.stroke();
      ctx.lineWidth /= 1.6;
      ctx.beginPath();
      roundRect(ctx, 0.02, -0.86, 0.8, 0.86, 0.1);
      fillStroke(ctx, '#FF6B5B');
      ctx.fillStyle = '#FFF1E0';
      ctx.fillRect(0.02, -0.66, 0.8, 0.12);
      ctx.fillStyle = 'rgba(255,255,255,0.3)';
      ctx.fillRect(0.08, -0.8, 0.07, 0.7);
      ctx.beginPath();
      ctx.ellipse(0.42, -0.86, 0.36, 0.06, 0, 0, Math.PI * 2);
      fillStroke(ctx, '#6B3E22');
      ctx.strokeStyle = 'rgba(255,255,255,0.7)';
      for (let i = 0; i < 2; i++) {
        const x = 0.3 + i * 0.22, ph = t * 2 + i;
        ctx.beginPath();
        ctx.moveTo(x, -0.95);
        ctx.bezierCurveTo(x + 0.06 * Math.sin(ph), -1.02, x - 0.06 * Math.sin(ph), -1.1, x + 0.03, -1.18);
        ctx.stroke();
      }
    },
  },
  books: {
    face: [0.4, -0.52, 0.34],
    draw(ctx) {
      const B = [[0.02, -0.24, 0.78, 0.24, '#2F6DB5'], [0.08, -0.48, 0.68, 0.24, '#FFC94A'], [0.0, -0.74, 0.74, 0.26, '#FF6B5B'], [0.1, -1, 0.6, 0.26, '#53C08F']];
      for (const [x, y, w, h, c] of B) {
        ctx.beginPath();
        roundRect(ctx, x, y, w, h, 0.04);
        fillStroke(ctx, c);
        ctx.fillStyle = '#FFF6E6';
        ctx.fillRect(x + w - 0.08, y + 0.05, 0.05, h - 0.1);
        ctx.fillStyle = 'rgba(0,0,0,0.18)';
        ctx.fillRect(x + 0.06, y + 0.05, 0.04, h - 0.1);
      }
    },
  },
  chair: {
    face: [0.15, -0.8, 0.2],
    draw(ctx) {
      const c = '#B87B4B';
      poly(ctx, [0.04, -1, 0.26, -1, 0.26, -0.56, 0.04, -0.56]);
      fillStroke(ctx, c);
      poly(ctx, [0.04, -0.56, 0.12, -0.56, 0.12, 0, 0.04, 0]);
      fillStroke(ctx, '#8A5A3B');
      poly(ctx, [0.44, -0.5, 0.52, -0.5, 0.52, 0, 0.44, 0]);
      fillStroke(ctx, '#8A5A3B');
      ctx.beginPath();
      roundRect(ctx, 0.02, -0.56, 0.53, 0.08, 0.02);
      fillStroke(ctx, '#D39A62');
      ctx.fillStyle = 'rgba(255,255,255,0.25)';
      ctx.fillRect(0.06, -0.97, 0.04, 0.38);
    },
  },
  fridge: {
    face: [0.25, -0.75, 0.3],
    draw(ctx) {
      ctx.beginPath();
      roundRect(ctx, 0.01, -1, 0.48, 1, 0.06);
      fillStroke(ctx, '#EAF4F7');
      ctx.strokeStyle = INK;
      ctx.beginPath();
      ctx.moveTo(0.01, -0.6);
      ctx.lineTo(0.49, -0.6);
      ctx.stroke();
      ctx.fillStyle = '#8FA3AE';
      ctx.fillRect(0.41, -0.92, 0.035, 0.22);
      ctx.fillRect(0.41, -0.52, 0.035, 0.3);
      ctx.fillStyle = '#FF6B5B';
      circle(ctx, 0.12, -0.4, 0.035);
      ctx.fill();
      ctx.fillStyle = '#FFC94A';
      ctx.fillRect(0.18, -0.32, 0.08, 0.06);
      ctx.fillStyle = 'rgba(255,255,255,0.6)';
      ctx.fillRect(0.05, -0.96, 0.04, 0.88);
    },
  },
  truck: {
    face: [1.62, -0.52, 0.22],
    draw(ctx) {
      ctx.beginPath();
      roundRect(ctx, 0.02, -1, 1.25, 0.82, 0.04);
      fillStroke(ctx, '#FFC94A');
      ctx.fillStyle = 'rgba(0,0,0,0.12)';
      for (let i = 1; i < 6; i++) ctx.fillRect(0.02 + i * 0.21, -0.96, 0.02, 0.74);
      poly(ctx, [1.3, -0.74, 1.66, -0.74, 1.86, -0.46, 1.88, -0.18, 1.3, -0.18]);
      fillStroke(ctx, '#FF6B5B');
      poly(ctx, [1.42, -0.68, 1.62, -0.68, 1.76, -0.48, 1.42, -0.48]);
      fillStroke(ctx, '#BDEBFF');
      for (const x of [0.3, 0.98, 1.6]) {
        circle(ctx, x, -0.14, 0.13);
        fillStroke(ctx, '#3A3A48');
        circle(ctx, x, -0.14, 0.05);
        ctx.fillStyle = '#C9CED8';
        ctx.fill();
      }
    },
  },
  house: {
    face: [0.5, -0.38, 0.38],
    draw(ctx) {
      ctx.beginPath();
      roundRect(ctx, 0.7, -0.98, 0.1, 0.3, 0.01);
      fillStroke(ctx, '#B05B4B');
      poly(ctx, [0.1, -0.6, 0.9, -0.6, 0.9, 0, 0.1, 0]);
      fillStroke(ctx, '#F6EBD9');
      poly(ctx, [0, -0.58, 0.5, -1, 1, -0.58]);
      fillStroke(ctx, '#FF6B5B');
      ctx.beginPath();
      roundRect(ctx, 0.42, -0.22, 0.16, 0.22, 0.03);
      fillStroke(ctx, '#8A5A3B');
      ctx.fillStyle = 'rgba(0,0,0,0.08)';
      ctx.fillRect(0.1, -0.6, 0.8, 0.06);
    },
  },
  tree: {
    face: [0.38, -0.66, 0.36],
    draw(ctx) {
      poly(ctx, [0.32, 0, 0.44, 0, 0.42, -0.42, 0.34, -0.42]);
      fillStroke(ctx, '#8A5A3B');
      ctx.beginPath();
      ctx.arc(0.22, -0.56, 0.2, 0, Math.PI * 2);
      ctx.arc(0.54, -0.56, 0.21, 0, Math.PI * 2);
      ctx.moveTo(0.62, -0.78);
      ctx.arc(0.38, -0.78, 0.24, 0, Math.PI * 2);
      fillStroke(ctx, '#4FAE5C');
      ctx.fillStyle = 'rgba(255,255,255,0.18)';
      circle(ctx, 0.3, -0.86, 0.08);
      ctx.fill();
      ctx.fillStyle = '#FF6B5B';
      for (const [x, y] of [[0.18, -0.5], [0.6, -0.62], [0.46, -0.92]]) {
        circle(ctx, x, y, 0.025);
        ctx.fill();
      }
    },
  },
  lighthouse: {
    face: [0.16, -0.36, 0.18],
    draw(ctx, a, t) {
      ctx.globalAlpha = 0.25 + 0.15 * Math.sin(t * 2);
      ctx.fillStyle = '#FFF3B8';
      poly(ctx, [0.16, -0.9, -0.9, -1.02, -0.9, -0.8]);
      ctx.fill();
      ctx.globalAlpha = 1;
      poly(ctx, [0.03, 0, 0.29, 0, 0.24, -0.78, 0.08, -0.78]);
      fillStroke(ctx, '#FFF6EA');
      ctx.fillStyle = '#FF6B5B';
      for (let i = 0; i < 3; i++) {
        const y0 = -0.12 - i * 0.24, y1 = y0 - 0.12;
        const k0 = (-y0 / 0.78) * 0.05, k1 = (-y1 / 0.78) * 0.05;
        poly(ctx, [0.03 + k0, y0, 0.29 - k0, y0, 0.29 - k1, y1, 0.03 + k1, y1]);
        ctx.fill();
      }
      poly(ctx, [0.03, 0, 0.29, 0, 0.24, -0.78, 0.08, -0.78]);
      ctx.strokeStyle = INK;
      ctx.stroke();
      ctx.beginPath();
      roundRect(ctx, 0.05, -0.82, 0.22, 0.05, 0.01);
      fillStroke(ctx, '#3A3A48');
      ctx.beginPath();
      roundRect(ctx, 0.09, -0.92, 0.14, 0.1, 0.01);
      fillStroke(ctx, '#FFE07A');
      poly(ctx, [0.07, -0.92, 0.25, -0.92, 0.16, -1]);
      fillStroke(ctx, '#FF6B5B');
    },
  },
  skyscraper: {
    face: [0.15, -0.55, 0.2],
    draw(ctx) {
      poly(ctx, [0.14, -1, 0.16, -1, 0.16, -0.88, 0.14, -0.88]);
      fillStroke(ctx, '#3A3A48');
      poly(ctx, [0.06, -0.88, 0.24, -0.88, 0.24, -0.8, 0.06, -0.8]);
      fillStroke(ctx, '#7FA2C8');
      poly(ctx, [0.01, -0.8, 0.29, -0.8, 0.29, 0, 0.01, 0]);
      fillStroke(ctx, '#6C8FB8');
      ctx.fillStyle = '#BFE3FF';
      for (let r = 0; r < 12; r++) for (let c = 0; c < 3; c++) if ((r * 3 + c) % 5) ctx.fillRect(0.04 + c * 0.085, -0.76 + r * 0.062, 0.05, 0.035);
      ctx.fillStyle = 'rgba(255,255,255,0.22)';
      ctx.fillRect(0.02, -0.79, 0.04, 0.78);
    },
  },
  mast: {
    face: [0.14, -0.3, 0.14],
    draw(ctx, a, t) {
      ctx.strokeStyle = INK;
      poly(ctx, [0.01, 0, 0.27, 0, 0.15, -0.97, 0.13, -0.97]);
      ctx.fillStyle = 'rgba(255,107,91,0.15)';
      ctx.fill();
      ctx.stroke();
      ctx.lineWidth *= 0.7;
      for (let i = 0; i < 9; i++) {
        const y0 = -i * 0.105, y1 = y0 - 0.105;
        const hw0 = 0.13 * (1 + y0 * 0.94), hw1 = 0.13 * (1 + y1 * 0.94);
        ctx.strokeStyle = i % 2 ? '#FF6B5B' : '#F6EBD9';
        ctx.beginPath();
        ctx.moveTo(0.14 - hw0, y0);
        ctx.lineTo(0.14 + hw1, y1);
        ctx.moveTo(0.14 + hw0, y0);
        ctx.lineTo(0.14 - hw1, y1);
        ctx.stroke();
      }
      ctx.lineWidth /= 0.7;
      ctx.fillStyle = Math.sin(t * 4) > 0 ? '#FF3B2E' : '#7A1E18';
      circle(ctx, 0.14, -0.99, 0.025);
      ctx.fill();
    },
  },
  mountain: {
    face: [0.82, -0.5, 0.34],
    draw(ctx) {
      poly(ctx, [0, 0, 0.5, -0.72, 0.7, -0.62, 0.86, -1, 1.12, -0.7, 1.3, -0.78, 1.7, 0]);
      fillStroke(ctx, '#78A27C');
      poly(ctx, [0.72, -0.66, 0.86, -1, 1.02, -0.78, 0.94, -0.74, 0.86, -0.8, 0.8, -0.7]);
      ctx.fillStyle = '#FFFFFF';
      ctx.fill();
      ctx.fillStyle = 'rgba(0,0,0,0.1)';
      poly(ctx, [0.86, -1, 1.12, -0.7, 1.3, -0.78, 1.7, 0, 1.0, 0]);
      ctx.fill();
    },
  },
  peak: {
    face: [0.72, -0.48, 0.3],
    draw(ctx) {
      poly(ctx, [0, 0, 0.3, -0.42, 0.42, -0.4, 0.62, -0.82, 0.74, -1, 0.9, -0.84, 1.06, -0.62, 1.2, -0.66, 1.5, 0]);
      fillStroke(ctx, '#8D93A8');
      poly(ctx, [0.56, -0.7, 0.62, -0.82, 0.74, -1, 0.9, -0.84, 1.0, -0.7, 0.88, -0.72, 0.8, -0.64, 0.7, -0.74]);
      ctx.fillStyle = '#FFFFFF';
      ctx.fill();
      ctx.fillStyle = 'rgba(20,20,60,0.14)';
      poly(ctx, [0.74, -1, 0.9, -0.84, 1.06, -0.62, 1.2, -0.66, 1.5, 0, 0.8, 0]);
      ctx.fill();
    },
  },
  comet: {
    face: [0.5, -0.5, 0.42],
    space: true,
    draw(ctx, a, t) {
      const g = ctx.createLinearGradient(0.5, -0.5, 2.6, -2.2);
      g.addColorStop(0, 'rgba(160,240,255,0.75)');
      g.addColorStop(1, 'rgba(160,240,255,0)');
      ctx.fillStyle = g;
      ctx.beginPath();
      ctx.moveTo(0.2, -0.75);
      ctx.quadraticCurveTo(1.4, -1.6 + 0.05 * Math.sin(t), 2.7, -2.3);
      ctx.quadraticCurveTo(1.6, -1.1, 0.8, -0.2);
      ctx.fill();
      halo(ctx, 0.5, -0.5, 0.9, 'rgba(170,240,255,0.9)', 0.35);
      blob(ctx, 0.5, -0.5, 0.48, 0.45, 9, 3);
      fillStroke(ctx, '#C9DCE6', NAVY);
      ctx.fillStyle = 'rgba(255,255,255,0.5)';
      circle(ctx, 0.36, -0.68, 0.1);
      ctx.fill();
    },
  },
  asteroid: {
    face: [0.5, -0.5, 0.42],
    space: true,
    draw(ctx) {
      blob(ctx, 0.5, -0.5, 0.49, 0.44, 11, 11, 0.16);
      fillStroke(ctx, '#9A8B76', NAVY);
      ctx.fillStyle = 'rgba(0,0,0,0.22)';
      for (const [x, y, r] of [[0.25, -0.3, 0.08], [0.72, -0.66, 0.1], [0.66, -0.28, 0.06], [0.3, -0.72, 0.05]]) {
        circle(ctx, x, y, r);
        ctx.fill();
      }
      ctx.fillStyle = 'rgba(255,255,255,0.22)';
      circle(ctx, 0.34, -0.74, 0.12);
      ctx.fill();
    },
  },
  dwarf: {
    face: [0.5, -0.5, 0.42],
    space: true,
    draw(ctx, a) {
      planet(ctx, a, '#B79F86', '#F1E2CC');
      ctx.fillStyle = 'rgba(255,255,255,0.45)';
      blob(ctx, 0.62, -0.38, 0.18, 0.14, 7, 21);
      ctx.fill();
      ctx.fillStyle = 'rgba(90,60,40,0.25)';
      blob(ctx, 0.3, -0.62, 0.12, 0.1, 6, 5);
      ctx.fill();
      circle(ctx, a * 0.5, -0.5, 0.5);
      ctx.strokeStyle = NAVY;
      ctx.stroke();
    },
  },
  moon: {
    face: [0.5, -0.47, 0.46],
    space: true,
    draw(ctx, a) {
      halo(ctx, 0.5, -0.5, 0.72, 'rgba(230,236,255,0.9)', 0.25);
      planet(ctx, a, '#B9BDC7', '#F3F4F8');
      ctx.fillStyle = 'rgba(80,86,110,0.22)';
      for (const [x, y, r] of [[0.28, -0.3, 0.1], [0.72, -0.72, 0.12], [0.76, -0.32, 0.07], [0.3, -0.78, 0.06], [0.55, -0.16, 0.05]]) {
        circle(ctx, x, y, r);
        ctx.fill();
      }
      circle(ctx, 0.5, -0.5, 0.5);
      ctx.strokeStyle = NAVY;
      ctx.stroke();
    },
  },
  earth: {
    face: [0.5, -0.47, 0.46],
    space: true,
    draw(ctx, a, t) {
      halo(ctx, 0.5, -0.5, 0.66, 'rgba(120,200,255,0.9)', 0.4);
      planet(ctx, a, '#2F6DB5', '#7FC2F2');
      ctx.save();
      circle(ctx, 0.5, -0.5, 0.5);
      ctx.clip();
      ctx.fillStyle = '#5DB868';
      blob(ctx, 0.3, -0.62, 0.22, 0.2, 8, 31, 0.3);
      ctx.fill();
      blob(ctx, 0.72, -0.34, 0.2, 0.16, 8, 17, 0.3);
      ctx.fill();
      blob(ctx, 0.62, -0.84, 0.14, 0.08, 6, 9, 0.3);
      ctx.fill();
      ctx.fillStyle = 'rgba(255,255,255,0.75)';
      const o = (t * 0.02) % 1;
      for (const [x, y, w] of [[0.2, -0.4, 0.22], [0.6, -0.62, 0.26], [0.42, -0.2, 0.18]]) {
        ctx.beginPath();
        ctx.ellipse(x + o * 0.2, y, w, 0.035, 0, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.restore();
      circle(ctx, 0.5, -0.5, 0.5);
      ctx.strokeStyle = NAVY;
      ctx.stroke();
    },
  },
  gas: {
    face: [0.5, -0.47, 0.42],
    space: true,
    draw(ctx, a) {
      planet(ctx, a, '#D9935A', '#F8E0B8');
      ctx.save();
      circle(ctx, 0.5, -0.5, 0.5);
      ctx.clip();
      const bands = ['#F3D3A6', '#C98552', '#EBC290', '#B86F45', '#F3D3A6'];
      for (let i = 0; i < 5; i++) {
        ctx.fillStyle = bands[i];
        ctx.globalAlpha = 0.65;
        ctx.fillRect(0, -0.92 + i * 0.19, 1, 0.08);
      }
      ctx.globalAlpha = 1;
      ctx.fillStyle = '#C0533A';
      ctx.beginPath();
      ctx.ellipse(0.68, -0.32, 0.1, 0.055, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
      circle(ctx, 0.5, -0.5, 0.5);
      ctx.strokeStyle = NAVY;
      ctx.stroke();
    },
  },
  sun: {
    face: [0.5, -0.47, 0.44],
    space: true,
    draw(ctx, a, t) {
      halo(ctx, 0.5, -0.5, 1.0, 'rgba(255,200,80,1)', 0.55);
      ctx.beginPath();
      const n = 18;
      for (let i = 0; i <= n * 2; i++) {
        const ang = (i / (n * 2)) * Math.PI * 2 + t * 0.15;
        const r = i % 2 ? 0.6 + 0.03 * Math.sin(t * 3 + i) : 0.52;
        const x = 0.5 + Math.cos(ang) * r, y = -0.5 + Math.sin(ang) * r;
        i ? ctx.lineTo(x, y) : ctx.moveTo(x, y);
      }
      ctx.fillStyle = '#FFB13B';
      ctx.fill();
      planet(ctx, a, '#FF9A2E', '#FFF0A0');
      circle(ctx, 0.5, -0.5, 0.5);
      ctx.strokeStyle = '#8A3A00';
      ctx.stroke();
    },
  },
  redgiant: {
    face: [0.5, -0.47, 0.42],
    space: true,
    draw(ctx, a) {
      halo(ctx, 0.5, -0.5, 0.95, 'rgba(255,90,60,1)', 0.45);
      planet(ctx, a, '#C2412C', '#FF9A6E');
      ctx.fillStyle = 'rgba(255,200,150,0.25)';
      for (const [x, y, r] of [[0.3, -0.35, 0.12], [0.66, -0.7, 0.14], [0.7, -0.3, 0.09]]) {
        circle(ctx, x, y, r);
        ctx.fill();
      }
      circle(ctx, 0.5, -0.5, 0.5);
      ctx.strokeStyle = '#4A0E08';
      ctx.stroke();
    },
  },
  system: {
    face: [0.5, -0.5, 0.2],
    space: true,
    draw(ctx, a, t) {
      circle(ctx, 0.5, -0.5, 0.5);
      ctx.fillStyle = 'rgba(40,50,130,0.55)';
      ctx.fill();
      ctx.strokeStyle = 'rgba(255,246,218,0.45)';
      for (let i = 1; i <= 5; i++) {
        circle(ctx, 0.5, -0.5, 0.09 * i);
        ctx.stroke();
      }
      const cols = ['#C9CED8', '#FFC94A', '#4F9BE8', '#FF6B5B', '#E8B77A'];
      for (let i = 1; i <= 5; i++) {
        const ang = t * (0.9 / i) + i * 1.7;
        ctx.fillStyle = cols[i - 1];
        circle(ctx, 0.5 + Math.cos(ang) * 0.09 * i, -0.5 + Math.sin(ang) * 0.09 * i, 0.018 + i * 0.004);
        ctx.fill();
      }
      halo(ctx, 0.5, -0.5, 0.16, 'rgba(255,210,90,1)', 0.9);
      circle(ctx, 0.5, -0.5, 0.5);
      ctx.strokeStyle = 'rgba(255,246,218,0.8)';
      ctx.stroke();
    },
  },
  blackhole: {
    face: [0.5, -0.5, 0.36],
    space: true,
    draw(ctx, a, t) {
      halo(ctx, 0.5, -0.5, 0.9, 'rgba(255,150,60,1)', 0.35);
      ctx.save();
      ctx.translate(0.5, -0.5);
      ctx.rotate(-0.25);
      ctx.lineWidth = 0.09;
      ctx.strokeStyle = '#FFB13B';
      ctx.beginPath();
      ctx.ellipse(0, 0, 0.62, 0.16, 0, Math.PI, Math.PI * 2);
      ctx.stroke();
      ctx.restore();
      circle(ctx, 0.5, -0.5, 0.42);
      ctx.fillStyle = '#05050F';
      ctx.fill();
      ctx.strokeStyle = 'rgba(255,190,110,0.9)';
      ctx.stroke();
      ctx.save();
      ctx.translate(0.5, -0.5);
      ctx.rotate(-0.25);
      ctx.lineWidth = 0.09;
      ctx.strokeStyle = '#FFD27A';
      ctx.beginPath();
      ctx.ellipse(0, 0, 0.62, 0.16, 0, 0, Math.PI);
      ctx.stroke();
      ctx.restore();
      void t;
    },
  },
  nebula: {
    face: [0.6, -0.5, 0.3],
    space: true,
    draw(ctx, a, t) {
      const parts = [[0.4, -0.55, 0.42, '#FF7BC8'], [0.75, -0.45, 0.38, '#7B6BFF'], [0.6, -0.72, 0.3, '#5CE0D0'], [0.35, -0.3, 0.26, '#FFB86B']];
      for (const [x, y, r, c] of parts) halo(ctx, x, y, r, c, 0.75);
      ctx.fillStyle = '#FFF6DA';
      const R = rng(4);
      for (let i = 0; i < 14; i++) {
        const s = 0.01 + R() * 0.02 + 0.006 * Math.sin(t * 3 + i);
        ctx.fillRect(0.1 + R() * 1.0, -0.9 + R() * 0.8, s, s);
      }
    },
  },
  galaxy: {
    face: [0.5, -0.5, 0.24],
    space: true,
    draw(ctx, a, t) {
      halo(ctx, 0.5, -0.5, 0.55, 'rgba(160,140,255,1)', 0.45);
      ctx.save();
      ctx.translate(0.5, -0.5);
      ctx.rotate(t * 0.05);
      for (let arm = 0; arm < 2; arm++) {
        for (let i = 0; i < 40; i++) {
          const k = i / 40;
          const ang = arm * Math.PI + k * 5.2;
          const r = 0.05 + k * 0.45;
          ctx.fillStyle = i % 3 ? 'rgba(200,190,255,0.85)' : 'rgba(255,240,200,0.9)';
          const s = 0.035 * (1 - k * 0.6);
          ctx.beginPath();
          ctx.arc(Math.cos(ang) * r, Math.sin(ang) * r, s, 0, Math.PI * 2);
          ctx.fill();
        }
      }
      ctx.restore();
      halo(ctx, 0.5, -0.5, 0.18, 'rgba(255,245,210,1)', 1);
    },
  },
  cluster: {
    face: [0.55, -0.5, 0.24],
    space: true,
    draw(ctx) {
      halo(ctx, 0.55, -0.5, 0.65, 'rgba(120,110,255,1)', 0.35);
      const R = rng(12);
      for (let i = 0; i < 14; i++) {
        const x = 0.15 + R() * 0.8, y = -0.15 - R() * 0.7, r = 0.04 + R() * 0.07;
        ctx.fillStyle = ['#FFE7B8', '#C9C2FF', '#FFB8D8'][i % 3];
        ctx.beginPath();
        ctx.ellipse(x, y, r, r * 0.55, R() * 3, 0, Math.PI * 2);
        ctx.fill();
      }
    },
  },
  // 2단계 추가 4종: 혜성 구름 · 구상성단 · 초은하단 · 우주 거대구조
  cometcloud: {
    face: [0.5, -0.5, 0.3],
    space: true,
    draw(ctx, a, t) {
      halo(ctx, 0.5, -0.5, 0.62, 'rgba(150,210,255,1)', 0.35);
      circle(ctx, 0.5, -0.5, 0.47);
      ctx.fillStyle = 'rgba(160,210,255,0.14)';
      ctx.fill();
      ctx.setLineDash([0.06, 0.045]);
      ctx.strokeStyle = 'rgba(205,235,255,0.75)';
      ctx.stroke();
      ctx.setLineDash([]);
      const R = rng(31);
      ctx.strokeStyle = 'rgba(190,230,255,0.65)';
      ctx.fillStyle = '#FFFFFF';
      for (let i = 0; i < 24; i++) {
        const ang = R() * Math.PI * 2, rr = 0.16 + Math.sqrt(R()) * 0.28;
        const x = 0.5 + Math.cos(ang) * rr, y = -0.5 + Math.sin(ang) * rr;
        const ta = ang + 0.5 + 0.05 * Math.sin(t + i);
        ctx.beginPath();
        ctx.moveTo(x, y);
        ctx.lineTo(x + Math.cos(ta) * 0.07, y + Math.sin(ta) * 0.07);
        ctx.stroke();
        ctx.fillRect(x - 0.012, y - 0.012, 0.024, 0.024);
      }
    },
  },
  globular: {
    face: [0.5, -0.5, 0.3],
    space: true,
    draw(ctx, a, t) {
      halo(ctx, 0.5, -0.5, 0.56, 'rgba(255,214,140,1)', 0.55);
      const R = rng(57);
      for (let i = 0; i < 80; i++) {
        const ang = R() * Math.PI * 2, rr = Math.pow(R(), 1.7) * 0.46;
        const s = 0.012 + R() * 0.016 + 0.004 * Math.sin(t * 2 + i);
        ctx.fillStyle = i % 4 ? '#FFF1C9' : '#FFC27A';
        ctx.fillRect(0.5 + Math.cos(ang) * rr - s / 2, -0.5 + Math.sin(ang) * rr - s / 2, s, s);
      }
      halo(ctx, 0.5, -0.5, 0.22, 'rgba(255,250,228,1)', 0.85);
    },
  },
  supercluster: {
    face: [0.68, -0.5, 0.26],
    space: true,
    draw(ctx, a) {
      for (const [x, y, r] of [[0.35, -0.55, 0.42], [0.92, -0.45, 0.38], [0.62, -0.28, 0.3]]) halo(ctx, x, y, r, 'rgba(140,120,255,1)', 0.4);
      const R = rng(77);
      for (let i = 0; i < 34; i++) {
        const x = 0.08 + R() * (a - 0.16), y = -0.1 - R() * 0.8, r = 0.02 + R() * 0.045;
        ctx.fillStyle = ['#FFE7B8', '#C9C2FF', '#FFB8D8', '#B8F0FF'][i % 4];
        ctx.beginPath();
        ctx.ellipse(x, y, r, r * 0.5, R() * 3, 0, Math.PI * 2);
        ctx.fill();
      }
    },
  },
  web: {
    face: [0.5, -0.5, 0.28],
    space: true,
    draw(ctx, a, t) {
      halo(ctx, 0.5, -0.5, 0.64, 'rgba(255,140,220,1)', 0.28);
      const R = rng(123);
      const pts = [];
      for (let i = 0; i < 16; i++) {
        const ang = (i / 16) * Math.PI * 2 + R() * 0.3, rr = 0.2 + R() * 0.28;
        pts.push([0.5 + Math.cos(ang) * rr, -0.5 + Math.sin(ang) * rr]);
      }
      ctx.strokeStyle = 'rgba(255,195,240,' + (0.65 + 0.2 * Math.sin(t * 1.5)) + ')';
      ctx.lineWidth *= 1.5;
      ctx.beginPath();
      for (let i = 0; i < pts.length; i++) {
        const p = pts[i], q = pts[(i + 1) % pts.length], c = pts[(i * 5 + 7) % pts.length];
        ctx.moveTo(p[0], p[1]);
        ctx.lineTo(q[0], q[1]);
        ctx.moveTo(p[0], p[1]);
        ctx.lineTo(c[0], c[1]);
      }
      ctx.stroke();
      ctx.lineWidth /= 1.5;
      for (const [x, y] of pts) halo(ctx, x, y, 0.055, 'rgba(255,244,252,1)', 0.95);
    },
  },
  universe: {
    face: [0.5, -0.46, 0.4],
    space: true,
    draw(ctx, a, t) {
      halo(ctx, 0.5, -0.5, 0.8, 'rgba(190,120,255,1)', 0.5);
      planet(ctx, a, '#2A1B6E', '#6A4FD0');
      ctx.save();
      circle(ctx, 0.5, -0.5, 0.49);
      ctx.clip();
      const R = rng(99);
      const pts = [];
      for (let i = 0; i < 22; i++) pts.push([0.05 + R() * 0.9, -0.95 + R() * 0.9]);
      ctx.strokeStyle = 'rgba(255,200,255,0.45)';
      ctx.lineWidth *= 0.6;
      for (let i = 0; i < pts.length; i++) {
        const [x, y] = pts[i], [x2, y2] = pts[(i * 7 + 3) % pts.length];
        ctx.beginPath();
        ctx.moveTo(x, y);
        ctx.lineTo(x2, y2);
        ctx.stroke();
      }
      ctx.fillStyle = '#FFF6DA';
      for (const [x, y] of pts) ctx.fillRect(x - 0.008, y - 0.008, 0.016, 0.016);
      ctx.restore();
      ctx.lineWidth /= 0.6;
      circle(ctx, 0.5, -0.5, 0.5);
      ctx.strokeStyle = 'rgba(255,230,255,' + (0.6 + 0.3 * Math.sin(t * 2)) + ')';
      ctx.stroke();
    },
  },
};

// 표정: mood = idle | worry | shock | smug | dizzy. look = -1(왼쪽) .. 1
export function drawFace(ctx, x, y, s, mood, t, look = -0.6, blink = false, lw = s * 0.05) {
  const ew = s * 0.18, eh = s * (mood === 'worry' || mood === 'shock' ? 0.26 : 0.21);
  const gap = s * 0.24;
  const ink = '#1C1420';
  ctx.lineWidth = Math.min(lw, s * 0.08);
  for (const side of [-1, 1]) {
    const ex = x + side * gap, ey = y;
    if (mood === 'dizzy') {
      ctx.strokeStyle = ink;
      ctx.beginPath();
      ctx.moveTo(ex - ew * 0.8, ey - ew * 0.8);
      ctx.lineTo(ex + ew * 0.8, ey + ew * 0.8);
      ctx.moveTo(ex + ew * 0.8, ey - ew * 0.8);
      ctx.lineTo(ex - ew * 0.8, ey + ew * 0.8);
      ctx.stroke();
      continue;
    }
    if (mood === 'smug' || blink) {
      ctx.strokeStyle = ink;
      ctx.beginPath();
      ctx.arc(ex, ey + (blink ? 0 : eh * 0.2), ew * 0.9, Math.PI * 1.05, Math.PI * 1.95);
      ctx.stroke();
      continue;
    }
    ctx.fillStyle = '#FFFFFF';
    ctx.beginPath();
    ctx.ellipse(ex, ey, ew, eh, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = ink;
    ctx.stroke();
    const pr = mood === 'shock' ? ew * 0.34 : ew * 0.5;
    ctx.fillStyle = ink;
    ctx.beginPath();
    ctx.arc(ex + look * ew * 0.42, ey + eh * 0.12, pr, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#FFFFFF';
    ctx.beginPath();
    ctx.arc(ex + look * ew * 0.42 - pr * 0.35, ey + eh * 0.12 - pr * 0.35, pr * 0.32, 0, Math.PI * 2);
    ctx.fill();
  }
  // 입
  const my = y + s * 0.26;
  ctx.strokeStyle = ink;
  ctx.fillStyle = '#5A1E2A';
  if (mood === 'shock' || mood === 'dizzy') {
    ctx.beginPath();
    ctx.ellipse(x, my + s * 0.03, s * 0.09, s * 0.12, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
  } else if (mood === 'worry') {
    ctx.beginPath();
    ctx.ellipse(x, my, s * 0.06, s * 0.05, 0, 0, Math.PI * 2);
    ctx.fill();
    // 땀
    ctx.fillStyle = '#8FD3F4';
    ctx.beginPath();
    const sx = x + s * 0.48, sy = y - s * 0.22 + ((t * 0.6) % 1) * s * 0.1;
    ctx.moveTo(sx, sy - s * 0.1);
    ctx.quadraticCurveTo(sx + s * 0.07, sy + s * 0.02, sx, sy + s * 0.04);
    ctx.quadraticCurveTo(sx - s * 0.07, sy + s * 0.02, sx, sy - s * 0.1);
    ctx.fill();
  } else if (mood === 'smug') {
    ctx.beginPath();
    ctx.arc(x + s * 0.03, my - s * 0.06, s * 0.13, 0.25 * Math.PI, 0.85 * Math.PI);
    ctx.stroke();
  } else {
    ctx.beginPath();
    ctx.arc(x, my - s * 0.08, s * 0.1, 0.2 * Math.PI, 0.8 * Math.PI);
    ctx.stroke();
  }
  // 볼
  if (mood !== 'dizzy') {
    ctx.fillStyle = 'rgba(255,107,91,0.35)';
    for (const side of [-1, 1]) {
      ctx.beginPath();
      ctx.ellipse(x + side * s * 0.4, y + s * 0.18, s * 0.08, s * 0.05, 0, 0, Math.PI * 2);
      ctx.fill();
    }
  }
}

// 목표물 하나. (left, bottom) 화면 px, H 화면 높이 px. st = { tip, roll, rot, wob, mood, look, blink }
export function drawTarget(ctx, T, left, bottom, H, t, st = {}) {
  const art = TARGET_ART[T.kind] || TARGET_ART.universe;
  const a = T.aspect;
  if (H < 1) return;
  ctx.save();
  if (st.roll) {
    const cx = left + (a * H) / 2 + st.roll, cy = bottom - H / 2;
    ctx.translate(cx, cy);
    ctx.rotate(st.rot || 0);
    ctx.translate(-(a * H) / 2, H / 2);
  } else {
    const ang = (st.tip || 0) + (st.wob || 0);
    if (ang >= 0) {
      ctx.translate(left + a * H, bottom);
      ctx.rotate(ang);
      ctx.translate(-a * H, 0);
    } else {
      ctx.translate(left, bottom);
      ctx.rotate(ang);
    }
  }
  if (H < 6) {
    ctx.fillStyle = art.space ? '#E8E4FF' : INK;
    ctx.fillRect(0, -H, Math.max(1, a * H), H);
    ctx.restore();
    return;
  }
  ctx.scale(H, H);
  const lw = Math.max(1.2, Math.min(7, H * 0.028));
  ctx.lineWidth = lw / H;
  ctx.lineJoin = 'round';
  ctx.lineCap = 'round';
  art.draw(ctx, a, t);
  if (H >= 26 && art.face) {
    const [fx, fy, fs] = art.face;
    drawFace(ctx, fx, fy, fs, st.mood || 'idle', t, st.look ?? -0.6, st.blink, Math.max(1.2, lw * 0.8) / H);
  }
  ctx.restore();
}

// 화면에 미는 손가락 (첫 판 안내 · 로봇 손가락)
export function drawFinger(ctx, x, y, s, robot = false, press = 0) {
  ctx.save();
  ctx.translate(x - press * s * 0.25, y);
  ctx.rotate(-0.15);
  ctx.lineWidth = Math.max(1.5, s * 0.06);
  ctx.strokeStyle = INK;
  ctx.fillStyle = robot ? '#C9D3E0' : '#FFD9B8';
  roundRect(ctx, -s * 1.15, -s * 0.2, s * 1.05, s * 0.4, s * 0.2);
  ctx.fill();
  ctx.stroke();
  roundRect(ctx, -s * 2.1, -s * 0.45, s * 1.05, s * 0.95, s * 0.3);
  ctx.fill();
  ctx.stroke();
  ctx.fillStyle = robot ? '#8FA3AE' : 'rgba(255,255,255,0.7)';
  roundRect(ctx, -s * 0.42, -s * 0.13, s * 0.26, s * 0.26, s * 0.08);
  ctx.fill();
  if (robot) {
    ctx.fillStyle = '#FF6B5B';
    ctx.beginPath();
    ctx.arc(-s * 1.6, -s * 0.05, s * 0.1, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.restore();
}

export function drawCoin(ctx, x, y, r) {
  ctx.fillStyle = '#FFC94A';
  ctx.beginPath();
  ctx.arc(x, y, r, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = '#8A5A00';
  ctx.lineWidth = Math.max(1, r * 0.22);
  ctx.stroke();
  ctx.fillStyle = '#FFF1B0';
  ctx.fillRect(x - r * 0.18, y - r * 0.5, r * 0.36, r);
}
