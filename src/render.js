// 달까지 도미노 — Canvas 렌더러. 로그 줌 카메라 + 실제 크기 배경 소품 + 체인·목표물·효과
import * as B from './balance.js';
import { ratio, nextTarget } from './sim.js';
import { formatSize, COMPARISONS } from './scale.js';
import { makeGeo, fillGeo, fillNominal, pivotX, freeAngle, leanLimit, targetContact, focusIndex, focusAt, THETA_C, HALF_PI, DW, STEP_X } from './layout.js';
import { drawDomino, drawTarget, drawFinger, drawCoin, TARGET_ART, roundRect, sparkle, INK } from './art.js';

const FOCUS = 0.25; // 넘어지는 도미노 = 장면 높이의 25% (좁은 세로 화면은 폭 기준으로 줄여 체인이 더 보이게)
const GROUND = 0.8; // 지면선 = 장면 높이의 80%
// 세로로 긴 타이틀 화면은 로고와 버튼 사이 빈 하늘에 체인이 크게 보이게 지면을 올리고 더 크게
const tallTitle = (R) => !!(R.view && R.view.demo) && R.scene.h > R.scene.w * 1.2;
const focusPx = (R) => FOCUS * Math.min(R.scene.h, R.scene.w * (tallTitle(R) ? 1.35 : 0.8));
const groundAt = (R) => (tallTitle(R) ? 0.74 : GROUND);
const TAU = Math.PI * 2;
const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
const sstep = (a, b, x) => {
  const u = clamp((x - a) / (b - a), 0, 1);
  return u * u * (3 - 2 * u);
};
const band = (a0, a1, b0, b1, x) => sstep(a0, a1, x) * (1 - sstep(b0, b1, x));
const easeInOut = (u) => (u < 0.5 ? 2 * u * u : 1 - Math.pow(-2 * u + 2, 2) / 2);

function hex(c) {
  const n = parseInt(c.slice(1), 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
}
function mix(a, b, u) {
  const A = hex(a), Bc = hex(b);
  return `rgb(${Math.round(A[0] + (Bc[0] - A[0]) * u)},${Math.round(A[1] + (Bc[1] - A[1]) * u)},${Math.round(A[2] + (Bc[2] - A[2]) * u)})`;
}
function rgba(c, a) {
  const A = hex(c);
  return `rgba(${A[0]},${A[1]},${A[2]},${a})`;
}

// 하늘 색: L = log10(화면 높이에 보이는 미터)
const SKY = [
  [-3, '#F8EEDE', '#EFDDC1'],
  [0.25, '#F6E7CF', '#EBD4B2'],
  [0.85, '#9FD9F6', '#E0F4FF'],
  [2.6, '#88CDF1', '#D1F0FF'],
  [3.8, '#62B0E7', '#B8E3F8'],
  [4.8, '#2C60A9', '#8EC6ED'],
  [5.8, '#101B57', '#3D6CB2'],
  [6.8, '#0D1240', '#1B2367'],
  [12, '#0B0F38', '#1D1B5C'],
  [18, '#0D1240', '#2E2470'],
  [24, '#100C36', '#3C2C7A'],
  [40, '#120A2A', '#3C2C7A'],
];
function skyAt(L) {
  if (L <= SKY[0][0]) return [SKY[0][1], SKY[0][2]];
  for (let i = 1; i < SKY.length; i++) {
    if (L <= SKY[i][0]) {
      const a = SKY[i - 1], b = SKY[i];
      const u = sstep(a[0], b[0], L);
      return [mix(a[1], b[1], u), mix(a[2], b[2], u)];
    }
  }
  const z = SKY[SKY.length - 1];
  return [z[1], z[2]];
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

// 실제 크기 배경 소품 (월드 좌표 m). 한 번만 만든다
function buildProps() {
  const R = rng(20261128);
  const houses = [];
  for (let x = -24; x < 700; ) {
    const tree = R() < 0.4;
    if (tree) {
      const h = 4 + R() * 11;
      houses.push({ x, w: h * 0.6, h, tree: true, c: ['#5DAE63', '#4C9E58', '#6CBF6A'][Math.floor(R() * 3)] });
      x += h * 0.6 + 2 + R() * 10;
    } else {
      const w = 7 + R() * 6, h = 5.5 + R() * 4.5;
      houses.push({ x, w, h, c: ['#F6EBD9', '#FFE4B8', '#E6F2F7', '#F8D9CF'][Math.floor(R() * 4)], roof: ['#FF6B5B', '#8A5A3B', '#5B7FB8', '#E89A4F'][Math.floor(R() * 4)] });
      x += w + 3 + R() * 14;
    }
  }
  const city = [];
  for (let x = -160; x < 6500; ) {
    const w = 18 + R() * 46, h = 30 + Math.pow(R(), 1.6) * 390;
    city.push({ x, w, h, c: ['#A9C3DE', '#93B1D3', '#B7CCE3', '#8FA8C8'][Math.floor(R() * 4)], ant: R() < 0.25 });
    x += w + R() * 22;
  }
  const mts = [];
  for (let x = -4000; x < 160000; ) {
    const h = 600 + Math.pow(R(), 1.5) * 7600, w = h * (1.6 + R() * 1.8);
    mts.push({ x, w, h, p: 0.35 + R() * 0.3, c: ['#8FB3A8', '#7FA39D', '#9DBBB0'][Math.floor(R() * 3)] });
    x += w * (0.35 + R() * 0.4);
  }
  const clouds = [];
  for (let i = 0; i < 34; i++) clouds.push({ x: -3000 + R() * 130000, y: 800 + R() * 2400, s: 180 + Math.pow(R(), 1.7) * 1400 });
  const stars = [];
  for (let i = 0; i < 160; i++) stars.push({ x: R() * 2 - 1, y: R() * 2 - 1, s: 0.5 + R() * 1.8, tw: R() * TAU });
  const blobs = [];
  for (let i = 0; i < 18; i++) blobs.push({ x: R() * 2 - 1, y: R() * 2 - 1, s: 0.08 + R() * 0.22, c: ['#FF7BC8', '#7B6BFF', '#5CE0D0', '#FFB86B'][i % 4] });
  const gals = [];
  for (let i = 0; i < 30; i++) gals.push({ x: R() * 2 - 1, y: R() * 2 - 1, s: 0.012 + R() * 0.03, a: R() * TAU, c: ['#E0D8FF', '#FFE7C2', '#C2E8FF'][i % 3] });
  const land = [];
  for (let i = 0; i < 7; i++) land.push({ a: R() * TAU, r: 0.25 + R() * 0.3, d: R() * 0.6 });
  return { houses, city, mts, clouds, stars, blobs, gals, land };
}

export function createRenderer(canvas) {
  const ctx = canvas.getContext('2d');
  return {
    canvas, ctx, w: 0, h: 0, dpr: 1, scene: { x: 0, y: 0, w: 0, h: 0 },
    cam: { fi: 0, zb: 0.35, ax: 0.18, init: false, lastL: -2.3 },
    zoomSpeed: 0,
    geo: makeGeo(256),
    disp: new Float64Array(256),
    dispRun: null,
    props: buildProps(),
    parts: [],
    texts: [],
    rings: [],
    shake: 0,
    flash: 0,
    flashCol: '#FFFFFF',
    pops: new Map(),
    tgtPop: 0,
    lastTarget: null,
    comboPulse: 0,
    coinPing: 0,
    lastCmp: -1,
    cmpText: null,
    lastT: 0,
    view: null,
  };
}

export function resize(R, cssW, cssH, scene) {
  const dpr = Math.min(window.devicePixelRatio || 1, 2);
  R.dpr = dpr;
  R.w = Math.max(1, Math.round(cssW * dpr));
  R.h = Math.max(1, Math.round(cssH * dpr));
  R.canvas.width = R.w;
  R.canvas.height = R.h;
  R.scene = { x: scene.x * dpr, y: scene.y * dpr, w: scene.w * dpr, h: scene.h * dpr };
}

// ---- 어떤 체인을 그릴지: 런 중이면 런 계획(PERFECT 로 커진 크기 포함), 아니면 현재 체인 ----
function currentGeo(R, s, demo) {
  const g = R.geo;
  const run = s.run;
  const ph = s.phase;
  if (run && (ph === 'fall' || ph === 'result' || ph === 'restack')) {
    if (R.dispRun !== run) {
      R.dispRun = run;
      if (R.disp.length < run.n) R.disp = new Float64Array(run.n * 2);
      for (let i = 0; i < run.n; i++) R.disp[i] = run.ls[i];
    }
    // PERFECT 로 커지는 크기를 0.15초에 걸쳐 부풀림
    for (let i = 0; i < run.n; i++) R.disp[i] += (run.ls[i] - R.disp[i]) * 0.35;
    if (ph === 'restack') {
      const u = clamp(s.phaseT / B.restackDur(s.up.restack), 0, 1);
      const lr = Math.log10(run.r);
      fillGeo(g, R.disp, run.n, (i) => B.LOG_H0 + i * lr, u);
    } else fillGeo(g, R.disp, run.n);
    return { g, run, n: run.n };
  }
  fillNominal(g, s.chain, ratio(s));
  return { g, run: null, n: s.chain };
}

function cameraGoal(R, s, G, demo) {
  const sc = R.scene;
  const readyPx = Math.min(0.11 * sc.h, 0.085 * sc.w);
  let zbReady = Math.log10(focusPx(R) / readyPx);
  const axReady = clamp((120 * R.dpr) / sc.w, 0.14, 0.3);
  // 목표물이 들어갈 세로 공간: HUD 아래 ~ 지면 (가로 폰처럼 낮은 화면에서 HUD 에 가리지 않게)
  const hudPx = ((R.view && R.view.topInset) || 60) * R.dpr;
  const availH = Math.max(0.35 * sc.h, groundAt(R) * sc.h - hudPx - 34 * R.dpr);
  if (!demo) {
    // 체인이 짧으면(첫 화면 등) 다음 목표물까지 잘리지 않게 조금 물러난다 (최대 2.5배)
    const T0 = nextTarget(s), r = ratio(s), n = s.chain;
    const span = (STEP_X * B.H0 * (Math.pow(r, n) - 1)) / (r - 1) + T0.aspect * T0.h - DW * B.H0;
    const mppReady = B.H0 / readyPx;
    const mppNeed = Math.max(mppReady, span / ((0.95 - axReady) * sc.w), T0.h / availH);
    if (mppNeed <= mppReady * 2.5) zbReady += Math.log10(mppNeed / mppReady);
  }
  const ph = s.phase, run = G.run;
  if (!run || ph === 'ready') return { fi: 0, zb: zbReady, ax: axReady, rate: 5 };
  const T = run.target;
  const g = G.g, n = G.n;
  const endFit = () => {
    const f = focusAt(g, n - 0.35, run.r, T.h);
    // 목표물이 HUD 아래 공간·폭 50% 안에 들어오게 (세로 화면에서 넓은 목표물도 잘리지 않게)
    const need = (Math.max(T.h / availH, (T.aspect * T.h) / (0.5 * sc.w)) * focusPx(R)) / f.h;
    return { fi: n - 0.35, zb: clamp(Math.log10(Math.max(1, need)), 0, Math.log10(5)), ax: 0.4 };
  };
  // 짧은 체인은 전체(첫 도미노 ~ 목표물)가 한 화면에 들어오면 줌인 없이 전체를 보여 준다
  const overview = (fi, base) => {
    const f = focusAt(g, fi, run.r, T.h);
    const mppF = (f.h / focusPx(R)) * Math.pow(10, base.zb);
    const x0 = g.x[0], x1 = g.x[n] + T.aspect * T.h;
    const mppO = Math.max((x1 - x0) / (0.84 * sc.w), T.h / availH);
    if (mppO <= mppF || mppO > f.h / (0.07 * sc.h)) return base;
    const cx = (x0 + x1) / 2;
    return { ...base, fi, zb: Math.log10(mppO / (f.h / focusPx(R))), ax: 0.5 + (f.x - cx) / (mppO * sc.w) };
  };
  if (ph === 'fall') {
    const t = run.runT;
    if (t < run.t[run.n]) {
      const fi = focusIndex(run.t, run.n, t);
      // 끝에 가까워지면 목표물이 보이게 조금씩 줌아웃
      const e = endFit();
      const near = sstep(run.n - 2.2, run.n - 0.2, fi);
      return overview(fi, { fi, zb: e.zb * near, ax: 0.42 - 0.04 * near, rate: 40 });
    }
    return { ...overview(n - 0.35, endFit()), rate: 6 };
  }
  if (ph === 'result') return { ...overview(n - 0.35, endFit()), rate: 6 };
  // restack: 마지막에서 처음으로 되감기 (모션 줄이기면 줌 없이 페이드)
  const D = B.restackDur(s.up.restack);
  const u = easeInOut(clamp(s.phaseT / D, 0, 1));
  if (R.view && R.view.reduce) return u < 0.5 ? { ...overview(n - 0.35, endFit()), rate: 6 } : { fi: 0, zb: zbReady, ax: axReady, rate: 1e3 };
  const e = overview(n - 0.35, endFit());
  return { fi: (n - 0.35) * (1 - u), zb: e.zb + (zbReady - e.zb) * u, ax: e.ax + (axReady - e.ax) * u, rate: 60 };
}

// ---- 메인 그리기 ----
export function render(R, V) {
  const { ctx, w, h } = R;
  if (!w || !h || !R.scene.w) return;
  const s = V.s;
  const t = V.t;
  const dt = clamp(t - R.lastT, 0, 0.1);
  R.lastT = t;
  R.view = V;
  const G = currentGeo(R, s, V.demo);
  const goal = cameraGoal(R, s, G, V.demo);
  const cam = R.cam;
  if (!cam.init) {
    Object.assign(cam, goal);
    cam.init = true;
  }
  const k = 1 - Math.exp(-goal.rate * dt);
  cam.fi += (goal.fi - cam.fi) * k;
  const k2 = 1 - Math.exp(-Math.min(goal.rate, 7) * dt);
  cam.zb += (goal.zb - cam.zb) * k2;
  cam.ax += (goal.ax - cam.ax) * k2;
  const sc = R.scene;
  const r = G.run ? G.run.r : ratio(s);
  const T = G.run ? G.run.target : nextTarget(s);
  const f = focusAt(G.g, cam.fi, r, T.h);
  const mpp = (f.h / focusPx(R)) * Math.pow(10, cam.zb);
  let shx = 0, shy = 0;
  if (R.shake > 0.3 && !V.reduce) {
    shx = (Math.random() - 0.5) * R.shake * R.dpr;
    shy = (Math.random() - 0.5) * R.shake * R.dpr;
  }
  R.shake = Math.max(0, R.shake - dt * R.shake * 6 - dt * 4);
  const C = { x: f.x, mpp, sx: sc.x + cam.ax * sc.w + shx, gy: sc.y + groundAt(R) * sc.h + shy };
  R.C = C;
  const L = Math.log10(mpp * sc.h);
  R.zoomSpeed = dt > 0 ? R.zoomSpeed * 0.8 + (0.2 * Math.abs(L - cam.lastL)) / dt : 0;
  cam.lastL = L;
  R.L = L;

  drawBackdrop(R, C, L, t);
  drawChainAndTarget(R, V, G, C, L, t, T);
  drawEffects(R, V, C, dt, t, L);
  drawHudCanvas(R, V, G, C, L, t, T);
}

const X = (C, x) => C.sx + (x - C.x) / C.mpp;
const Y = (C, y) => C.gy - y / C.mpp;

// ================= 배경 =================
function drawBackdrop(R, C, L, t) {
  const { ctx, w, h } = R;
  const [top, bot] = skyAt(L);
  const sky = ctx.createLinearGradient(0, 0, 0, C.gy);
  sky.addColorStop(0, top);
  sky.addColorStop(1, bot);
  ctx.fillStyle = sky;
  ctx.fillRect(0, 0, w, h);
  const P = R.props;
  const zc = { x: C.sx - 0.3 * R.scene.h, y: C.gy - 0.32 * R.scene.h };

  // 별 (줌아웃할수록 중심으로 빨려 들어가는 흐름)
  const aStar = sstep(4.9, 6.4, L);
  if (aStar > 0.01) {
    for (let layer = 0; layer < 3; layer++) {
      const ph = (((L / 1.6 + layer / 3) % 1) + 1) % 1;
      const scl = Math.pow(10, (0.5 - ph) * 1.6) * Math.max(w, h) * 0.9;
      const al = aStar * Math.sin(Math.PI * ph);
      for (let i = layer; i < P.stars.length; i += 3) {
        const st = P.stars[i];
        const x = zc.x + st.x * scl, y = zc.y + st.y * scl;
        if (x < -4 || y < -4 || x > w + 4 || y > h + 4) continue;
        ctx.globalAlpha = al * (0.55 + 0.45 * Math.sin(t * 2 + st.tw));
        ctx.fillStyle = '#FFF6DA';
        const z = st.s * R.dpr;
        ctx.fillRect(x - z / 2, y - z / 2, z, z);
      }
    }
    ctx.globalAlpha = 1;
  }
  // 성운 · 은하 (먼 우주)
  const aNeb = band(11, 14, 19, 22, L);
  if (aNeb > 0.01) flowSprites(ctx, P.blobs, zc, L, 2.2, aNeb * 0.32, w, h, (x, y, s, it) => {
    const g = ctx.createRadialGradient(x, y, 0, x, y, s);
    g.addColorStop(0, it.c);
    g.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.arc(x, y, s, 0, TAU);
    ctx.fill();
  });
  const aGal = sstep(18.5, 21, L);
  if (aGal > 0.01) flowSprites(ctx, P.gals, zc, L, 2, aGal * 0.9, w, h, (x, y, s, it) => {
    ctx.fillStyle = it.c;
    ctx.beginPath();
    ctx.ellipse(x, y, s, s * 0.38, it.a, 0, TAU);
    ctx.fill();
    ctx.fillStyle = '#FFFFFF';
    ctx.beginPath();
    ctx.arc(x, y, s * 0.25, 0, TAU);
    ctx.fill();
  });
  const aWeb = sstep(23.5, 26, L);
  if (aWeb > 0.01) {
    ctx.strokeStyle = `rgba(200,160,255,${aWeb * 0.25})`;
    ctx.lineWidth = 1.2 * R.dpr;
    const pts = P.gals;
    const scl = Math.max(w, h) * 0.8;
    ctx.beginPath();
    for (let i = 0; i < pts.length; i++) {
      const a = pts[i], b = pts[(i * 7 + 3) % pts.length];
      ctx.moveTo(zc.x + a.x * scl, zc.y + a.y * scl);
      ctx.lineTo(zc.x + b.x * scl, zc.y + b.y * scl);
    }
    ctx.stroke();
  }

  // 지구 (곡률 → 공 모양으로 멀어짐). 화면 반지름이 너무 크면 평평한 땅으로 대신한다
  const RE = 6.371e6;
  const rpx = RE / C.mpp;
  const aEarth = band(4.7, 5.2, 6.7, 7.4, L);
  if (aEarth > 0.01 && rpx < 60 * R.scene.h) {
    const cx = X(C, 0), cy = Y(C, -RE);
    ctx.globalAlpha = aEarth;
    const glow = ctx.createRadialGradient(cx, cy, rpx * 0.98, cx, cy, rpx * 1.06);
    glow.addColorStop(0, 'rgba(140,210,255,0.9)');
    glow.addColorStop(1, 'rgba(140,210,255,0)');
    ctx.fillStyle = glow;
    ctx.beginPath();
    ctx.arc(cx, cy, rpx * 1.06, 0, TAU);
    ctx.fill();
    const og = ctx.createRadialGradient(cx - rpx * 0.3, cy - rpx * 0.4, rpx * 0.1, cx, cy, rpx);
    og.addColorStop(0, '#5FA8E8');
    og.addColorStop(1, '#1F4E96');
    ctx.fillStyle = og;
    ctx.beginPath();
    ctx.arc(cx, cy, rpx, 0, TAU);
    ctx.fill();
    ctx.save();
    ctx.beginPath();
    ctx.arc(cx, cy, rpx, 0, TAU);
    ctx.clip();
    ctx.fillStyle = '#5DB868';
    for (const ld of P.land) {
      const a = -Math.PI / 2 + (ld.a - Math.PI) * 0.35;
      const lx = cx + Math.cos(a) * rpx * (0.55 + ld.d * 0.4), ly = cy + Math.sin(a) * rpx * (0.55 + ld.d * 0.4);
      ctx.beginPath();
      ctx.ellipse(lx, ly, rpx * ld.r * 0.5, rpx * ld.r * 0.3, ld.a, 0, TAU);
      ctx.fill();
    }
    ctx.fillStyle = 'rgba(255,255,255,0.55)';
    for (let i = 0; i < 5; i++) {
      const a = -Math.PI / 2 + (i - 2) * 0.32 + t * 0.01;
      ctx.beginPath();
      ctx.ellipse(cx + Math.cos(a) * rpx * 0.8, cy + Math.sin(a) * rpx * 0.8, rpx * 0.22, rpx * 0.03, a + Math.PI / 2, 0, TAU);
      ctx.fill();
    }
    ctx.restore();
    ctx.globalAlpha = 1;
  }

  // 산맥 · 구름
  const aMt = band(3.0, 3.6, 5.0, 5.5, L);
  if (aMt > 0.01) {
    const [, haze] = skyAt(L);
    for (const m of P.mts) {
      const x0 = X(C, m.x), x1 = X(C, m.x + m.w);
      if (x1 < 0 || x0 > w) continue;
      const hp = m.h / C.mpp;
      if (hp < 1) continue;
      const tall = 1 - sstep(R.scene.h * 0.7, R.scene.h * 1.3, hp);
      if (tall <= 0.01) continue;
      ctx.globalAlpha = aMt * tall;
      ctx.fillStyle = mixCss(m.c, haze, 0.35);
      ctx.beginPath();
      ctx.moveTo(x0, C.gy);
      ctx.lineTo(x0 + (x1 - x0) * m.p, C.gy - hp);
      ctx.lineTo(x1, C.gy);
      ctx.fill();
      if (m.h > 2800) {
        const px = x0 + (x1 - x0) * m.p, py = C.gy - hp;
        ctx.fillStyle = 'rgba(255,255,255,0.9)';
        ctx.beginPath();
        ctx.moveTo(px, py);
        ctx.lineTo(px - (x1 - x0) * m.p * 0.22, py + hp * 0.22);
        ctx.lineTo(px + (x1 - x0) * (1 - m.p) * 0.22, py + hp * 0.22);
        ctx.fill();
      }
    }
    ctx.globalAlpha = 1;
  }
  // 도시 스카이라인
  const aCity = band(1.75, 2.35, 3.6, 4.2, L);
  if (aCity > 0.01) {
    const [, haze] = skyAt(L);
    for (const b of P.city) {
      const x0 = X(C, b.x), bw = b.w / C.mpp;
      if (x0 + bw < 0 || x0 > w || bw < 0.6) continue;
      const hp = b.h / C.mpp;
      ctx.globalAlpha = aCity;
      ctx.fillStyle = mixCss(b.c, haze, 0.25);
      ctx.fillRect(x0, C.gy - hp, bw, hp);
      if (b.ant) ctx.fillRect(x0 + bw * 0.45, C.gy - hp * 1.18, Math.max(1, bw * 0.08), hp * 0.18);
      if (bw > 7) {
        ctx.fillStyle = 'rgba(255,255,255,0.35)';
        const cw = bw / 5, ch = Math.max(2, cw * 0.7);
        for (let yy = C.gy - hp + ch; yy < C.gy - ch; yy += ch * 2.2) for (let c = 0; c < 2; c++) ctx.fillRect(x0 + cw * (1 + c * 2), yy, cw, ch);
      }
    }
    ctx.globalAlpha = 1;
  }
  // 동네 (집·나무)
  const aTown = band(0.45, 0.95, 2.6, 3.2, L);
  if (aTown > 0.01) {
    for (const o of P.houses) {
      const x0 = X(C, o.x), bw = o.w / C.mpp;
      if (x0 + bw < 0 || x0 > w || bw < 0.8) continue;
      const hp = o.h / C.mpp;
      ctx.globalAlpha = aTown * 0.92;
      ctx.lineWidth = Math.max(1, bw * 0.04);
      ctx.strokeStyle = 'rgba(42,27,18,0.55)';
      if (o.tree) {
        ctx.fillStyle = '#9A7050';
        ctx.fillRect(x0 + bw * 0.42, C.gy - hp * 0.4, bw * 0.16, hp * 0.4);
        ctx.fillStyle = o.c;
        ctx.beginPath();
        ctx.ellipse(x0 + bw / 2, C.gy - hp * 0.66, bw * 0.5, hp * 0.36, 0, 0, TAU);
        ctx.fill();
        if (bw > 6) ctx.stroke();
      } else {
        ctx.fillStyle = o.c;
        ctx.fillRect(x0, C.gy - hp * 0.62, bw, hp * 0.62);
        if (bw > 6) ctx.strokeRect(x0, C.gy - hp * 0.62, bw, hp * 0.62);
        ctx.fillStyle = o.roof;
        ctx.beginPath();
        ctx.moveTo(x0 - bw * 0.06, C.gy - hp * 0.6);
        ctx.lineTo(x0 + bw / 2, C.gy - hp);
        ctx.lineTo(x0 + bw * 1.06, C.gy - hp * 0.6);
        ctx.fill();
        if (bw > 6) ctx.stroke();
        if (bw > 10) {
          ctx.fillStyle = '#9FD3F0';
          ctx.fillRect(x0 + bw * 0.15, C.gy - hp * 0.45, bw * 0.22, hp * 0.16);
          ctx.fillStyle = '#8A5A3B';
          ctx.fillRect(x0 + bw * 0.6, C.gy - hp * 0.3, bw * 0.18, hp * 0.3);
        }
      }
    }
    ctx.globalAlpha = 1;
  }
  const aCloud = band(2.5, 3.1, 4.5, 5.1, L);
  if (aCloud > 0.01) {
    for (const c of P.clouds) {
      const x = X(C, c.x), y = Y(C, c.y), s = c.s / C.mpp;
      if (x + s * 2 < 0 || x - s > w || s < 2) continue;
      const big = 1 - sstep(R.scene.h * 0.18, R.scene.h * 0.45, s);
      if (big <= 0.01) continue;
      ctx.globalAlpha = aCloud * 0.85 * big;
      ctx.fillStyle = '#FFFFFF';
      ctx.beginPath();
      ctx.arc(x, y, s * 0.5, 0, TAU);
      ctx.arc(x + s * 0.55, y - s * 0.18, s * 0.6, 0, TAU);
      ctx.arc(x + s * 1.15, y, s * 0.45, 0, TAU);
      ctx.fill();
      ctx.fillRect(x, y, s * 1.15, s * 0.42);
    }
    ctx.globalAlpha = 1;
  }

  // 책상 배경: 벽지 줄무늬 + 연필꽂이
  const aDesk = 1 - sstep(0.3, 0.8, L);
  if (aDesk > 0.01) {
    ctx.globalAlpha = aDesk * 0.35;
    ctx.fillStyle = '#E9D3B0';
    const stripe = 0.018 / C.mpp;
    if (stripe > 3) {
      const x0 = X(C, 0);
      const start = Math.floor((0 - x0) / stripe) - 1;
      for (let i = start; i * stripe + x0 < w; i++) if (i % 2 === 0) ctx.fillRect(x0 + i * stripe, 0, stripe * 0.35, C.gy);
    }
    ctx.globalAlpha = aDesk;
    // 연필꽂이 (실제 크기 9cm 컵 + 18cm 연필)
    const cx = X(C, -0.13), cw = 0.07 / C.mpp, ch = 0.09 / C.mpp;
    if (cx + cw > 0 && cx < w && cw > 3) {
      const cols = ['#FFC94A', '#53C08F', '#FF6B5B'];
      for (let i = 0; i < 3; i++) {
        const px = cx + cw * (0.2 + i * 0.25), ph = (0.17 + i * 0.012) / C.mpp;
        ctx.fillStyle = cols[i];
        ctx.fillRect(px, C.gy - ph, cw * 0.13, ph);
        ctx.fillStyle = '#F6D7A8';
        ctx.beginPath();
        ctx.moveTo(px, C.gy - ph);
        ctx.lineTo(px + cw * 0.065, C.gy - ph - cw * 0.2);
        ctx.lineTo(px + cw * 0.13, C.gy - ph);
        ctx.fill();
      }
      ctx.fillStyle = '#5B7FB8';
      roundRect(ctx, cx, C.gy - ch, cw, ch, cw * 0.12);
      ctx.fill();
      ctx.strokeStyle = INK;
      ctx.lineWidth = Math.max(1, cw * 0.04);
      ctx.stroke();
    }
    ctx.globalAlpha = 1;
  }

  // 땅
  const aGrass = sstep(0.3, 0.8, L) * (1 - sstep(4.9, 5.4, L));
  const gy = C.gy;
  if (gy < h) {
    if (aDesk > 0.01) {
      ctx.globalAlpha = aDesk;
      const wood = ctx.createLinearGradient(0, gy, 0, h);
      wood.addColorStop(0, '#A4704A');
      wood.addColorStop(1, '#7A4E32');
      ctx.fillStyle = wood;
      ctx.fillRect(0, gy, w, h - gy);
      // 나뭇결 (실제 크기 기준이라 줌에 따라 같이 줄어듦)
      ctx.strokeStyle = 'rgba(60,34,18,0.25)';
      ctx.lineWidth = Math.max(1, 0.0012 / C.mpp);
      const gap = 0.006 / C.mpp;
      if (gap > 3) {
        for (let k = 1; gy + k * gap < h; k++) {
          const yy = gy + k * gap;
          ctx.beginPath();
          ctx.moveTo(0, yy);
          for (let x = 0; x <= w; x += 40) ctx.lineTo(x, yy + Math.sin(x * 0.01 + k * 1.7) * gap * 0.12);
          ctx.stroke();
        }
      }
      // 자 (30cm, 밀리미터 눈금) — 크기 감각
      drawRuler(R, C);
      ctx.fillStyle = '#C48A5E';
      ctx.fillRect(0, gy, w, Math.max(2, R.dpr * 3));
    }
    if (aGrass > 0.01) {
      ctx.globalAlpha = aGrass;
      const gg = ctx.createLinearGradient(0, gy, 0, h);
      gg.addColorStop(0, mix('#86CF7F', '#6E9F7A', sstep(2.5, 4.5, L)));
      gg.addColorStop(1, mix('#5BA864', '#4E7A60', sstep(2.5, 4.5, L)));
      ctx.fillStyle = gg;
      ctx.fillRect(0, gy, w, h - gy);
      ctx.fillStyle = 'rgba(255,255,255,0.25)';
      ctx.fillRect(0, gy, w, Math.max(2, R.dpr * 2));
    }
    ctx.globalAlpha = 1;
  }
}
function mixCss(a, b, u) {
  if (b.startsWith('rgb(')) {
    const m = b.match(/\d+/g).map(Number);
    const A = hex(a);
    return `rgb(${Math.round(A[0] + (m[0] - A[0]) * u)},${Math.round(A[1] + (m[1] - A[1]) * u)},${Math.round(A[2] + (m[2] - A[2]) * u)})`;
  }
  return mix(a, b, u);
}
function flowSprites(ctx, items, zc, L, P, alpha, w, h, fn) {
  for (let layer = 0; layer < 2; layer++) {
    const ph = (((L / P + layer / 2) % 1) + 1) % 1;
    const scl = Math.pow(10, (0.5 - ph) * P) * Math.max(w, h) * 0.8;
    ctx.globalAlpha = alpha * Math.sin(Math.PI * ph);
    for (let i = layer; i < items.length; i += 2) {
      const it = items[i];
      const x = zc.x + it.x * scl, y = zc.y + it.y * scl, s = it.s * scl;
      if (x + s < 0 || y + s < 0 || x - s > w || y - s > h || s < 0.5) continue;
      fn(x, y, s, it);
    }
  }
  ctx.globalAlpha = 1;
}
function drawRuler(R, C) {
  const { ctx, w, h } = R;
  const x0 = X(C, -0.004), x1 = X(C, 0.3);
  const top = C.gy + Math.max(5 * R.dpr, Math.min(0.003 / C.mpp, R.scene.h * 0.025));
  const hh = Math.min(0.016 / C.mpp, R.scene.h * 0.075);
  if (x1 < 0 || x0 > w || hh < 6) return;
  ctx.fillStyle = '#FFE9A8';
  ctx.fillRect(x0, top, x1 - x0, Math.min(hh, h - top));
  ctx.strokeStyle = INK;
  ctx.lineWidth = Math.max(1, R.dpr);
  ctx.strokeRect(x0, top, x1 - x0, Math.min(hh, h - top));
  const mm = 0.001 / C.mpp;
  ctx.fillStyle = INK;
  const step = mm > 3 ? 1 : mm * 10 > 4 ? 10 : 0;
  if (!step) return;
  const fs = Math.max(9 * R.dpr, Math.min(hh * 0.36, 16 * R.dpr));
  ctx.font = `700 ${fs}px system-ui, sans-serif`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'top';
  for (let i = 0; i <= 300; i += step) {
    const x = X(C, i / 1000);
    if (x < -20 || x > w + 20) continue;
    const big = i % 10 === 0, mid = i % 5 === 0;
    const len = big ? hh * 0.42 : mid ? hh * 0.28 : hh * 0.17;
    ctx.fillRect(x - R.dpr * 0.5, top, Math.max(1, R.dpr), len);
    if (big && mm * 10 > fs * 1.4) ctx.fillText(String(i / 10), x, top + len + 1);
  }
}

// ================= 체인 · 목표물 =================
function drawChainAndTarget(R, V, G, C, L, t, T) {
  const { ctx, w, h } = R;
  const s = V.s;
  const { g, run, n } = G;
  const ph = s.phase;
  const rt = run ? (ph === 'fall' ? run.runT : 1e9) : 0;
  const space = L > 5.6;
  // 도미노 각도
  const ang = R._ang && R._ang.length >= n ? R._ang : (R._ang = new Float64Array(Math.max(256, n * 2)));
  if (run && ph !== 'ready') {
    const times = run.t;
    // 목표물 상태
    for (let j = n - 1; j >= 0; j--) {
      const tj = j === 0 ? 0 : times[j];
      let a = freeAngle(rt, tj, times[j + 1]);
      if (j < n - 1) {
        if (rt >= times[j + 1]) a = Math.min(a, leanLimit(ang[j + 1], g.h[j + 1] / g.h[j]));
      } else if (rt >= times[n]) {
        const tc = targetContact(g.h[j], T.h);
        if (!run.resolved || !run.toppled) a = Math.min(a, tc + (run.resolved ? 0 : 0.02 * Math.sin((rt - times[n]) * 40) * Math.exp(-(rt - times[n]) * 8)));
        else a = Math.min(a, tc + (HALF_PI - tc) * clamp((rt - run.resolveT) / 0.5, 0, 1));
      }
      ang[j] = a;
    }
    if (ph === 'restack') {
      // 역파동: 끝에서부터 차례로 일어선다
      const D = B.restackDur(s.up.restack);
      const u = clamp(s.phaseT / D, 0, 1);
      for (let j = 0; j < n; j++) {
        const start = ((n - 1 - j) / Math.max(1, n)) * 0.75;
        const v = clamp((u - start) / 0.25, 0, 1);
        ang[j] = ang[j] * (1 - easeInOut(v));
      }
    }
  } else for (let j = 0; j < n; j++) ang[j] = 0;

  // 목표물 위치·상태
  const tx = g.x[n];
  const tH = T.h / C.mpp;
  const tLeft = X(C, tx), tBottom = C.gy;
  const tst = targetState(R, V, run, T, rt, t, g, n);
  if (tst.alpha > 0.01 && tLeft < w + tH * 3 && tH > 0.5 && tH < h * 40) {
    ctx.globalAlpha = tst.alpha;
    const sc = tst.scale;
    if (sc !== 1) {
      ctx.save();
      ctx.translate(tLeft + (T.aspect * tH) / 2, tBottom);
      ctx.scale(sc, sc);
      ctx.translate(-(tLeft + (T.aspect * tH) / 2), -tBottom);
    }
    if (!space && tH > 4) {
      ctx.fillStyle = 'rgba(0,0,0,0.12)';
      ctx.beginPath();
      ctx.ellipse(tLeft + (T.aspect * tH) / 2, tBottom, (T.aspect * tH) / 2 + tH * 0.08, Math.max(2, tH * 0.04), 0, 0, TAU);
      ctx.fill();
    }
    drawTarget(ctx, T, tLeft, tBottom, tH, t, tst);
    if (sc !== 1) ctx.restore();
    ctx.globalAlpha = 1;
  }
  R._target = { left: tLeft, bottom: tBottom, H: tH, T, st: tst };

  // 도미노 (보이는 것만: 0.5px ~ 장면 4배)
  const tier = s.mat;
  const shadowA = space ? 0 : 0.16;
  const maxH = R.scene.h * 4;
  for (let j = 0; j < n; j++) {
    const hp = g.h[j] / C.mpp;
    if (hp < 0.5) continue;
    if (hp > maxH) break;
    const px = X(C, pivotX(g, j));
    if (px < -hp * 1.2 || px - hp * 0.5 > w + hp) continue;
    const a = ang[j];
    if (shadowA && hp > 3) {
      const cx = px - (hp * 0.25) * Math.cos(a) + hp * 0.5 * Math.sin(a);
      ctx.fillStyle = `rgba(40,20,10,${shadowA})`;
      ctx.beginPath();
      ctx.ellipse(cx, C.gy, hp * (0.32 + 0.4 * Math.sin(a)), Math.max(1.5, hp * 0.035), 0, 0, TAU);
      ctx.fill();
    }
    const o = {};
    if (run && run.golden === j && ph !== 'ready') {
      o.golden = true;
      o.glow = `rgba(255,214,92,${0.35 + 0.25 * Math.sin(t * 10)})`;
    } else if (space) o.glow = 'rgba(255,246,218,0.16)';
    if (run && ph === 'fall' && j >= 1 && j < n) {
      const since = rt - run.t[j];
      if (since >= 0 && since < 0.14 && j >= run.firstReal) o.flash = (1 - since / 0.14) * (run.judged[j] === 2 ? 0.9 : 0.45);
      if (run.judged[j] === 2 && since > -0.2 && since < 0.35 && !run.auto[j]) o.glow = 'rgba(255,201,74,0.55)';
    }
    // 재질을 바꾸면 체인 위로 반짝임이 지나간다
    if (R.matFlash && t - R.matFlash < 0.6) {
      const u = (t - R.matFlash) / 0.6;
      const wave = 1 - Math.min(1, Math.abs(u * 18 - (j - Math.max(0, n - 16))) / 3);
      if (wave > 0) o.flash = Math.max(o.flash || 0, wave * 0.75);
    }
    let pop = R.pops.get(j);
    if (pop === -1) {
      pop = t;
      R.pops.set(j, t);
    }
    if (pop != null) {
      const u = (t - pop) / 0.45;
      if (u >= 1) R.pops.delete(j);
      else o.scale = u < 0 ? 0.01 : 1 + Math.sin(u * Math.PI) * 0.25 * (1 - u) - (1 - Math.min(1, u * 3)) * 0.9;
    }
    drawDomino(ctx, px, C.gy, hp, a, tier, j, o);
    if (o.golden && a < 0.3) {
      // 황금 도미노: 반짝이 + ×7 배지 (재질이 금이어도 구분되게)
      const cx = px - hp * 0.25, top = C.gy - hp;
      for (let k = 0; k < 4; k++) {
        const ang = t * 2.2 + k * 1.57;
        sparkle(ctx, cx + Math.cos(ang) * hp * 0.42, top + hp * 0.5 + Math.sin(ang) * hp * 0.62, Math.max(4, hp * 0.07) * (0.7 + 0.3 * Math.sin(t * 9 + k)), '#FFF6DA');
      }
      const fs = clamp(hp * 0.2, 13 * R.dpr, 26 * R.dpr);
      ctx.font = `900 ${Math.round(fs)}px system-ui, sans-serif`;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'bottom';
      ctx.lineWidth = fs * 0.28;
      ctx.strokeStyle = '#5C3A00';
      ctx.strokeText('★×7', cx, top - fs * 0.25 - Math.abs(Math.sin(t * 5)) * fs * 0.3);
      ctx.fillStyle = '#FFD45C';
      ctx.fillText('★×7', cx, top - fs * 0.25 - Math.abs(Math.sin(t * 5)) * fs * 0.3);
    }
  }

  // 런 시작 전: 첫 판 손가락 / 로봇 손가락
  if (ph === 'ready' && !V.demo) {
    const hp0 = g.h[0] / C.mpp;
    const px0 = X(C, g.x[0]);
    const robot = s.up.robot > 0;
    if (!s.flags.pushed || robot || V.hintPush) {
      const fs = Math.max(26 * R.dpr, hp0 * 0.5);
      const press = robot ? clamp(s.robotT / B.robotDelay(s.up.robot), 0, 1) : 0.5 + 0.5 * Math.sin(t * 6);
      drawFinger(ctx, px0 - fs * 0.15, C.gy - hp0 * 0.72, fs, robot, robot ? Math.pow(press, 3) : press);
      if (!robot) {
        ctx.font = `900 ${Math.round(Math.max(20 * R.dpr, fs * 0.6))}px system-ui, sans-serif`;
        ctx.textAlign = 'center';
        ctx.textBaseline = 'bottom';
        ctx.lineWidth = 5 * R.dpr;
        ctx.strokeStyle = '#FFFFFF';
        ctx.fillStyle = '#FF6B5B';
        const ty = C.gy - hp0 * 0.72 - fs * 0.8 - Math.abs(Math.sin(t * 3)) * 6 * R.dpr;
        ctx.strokeText('TAP', px0 - fs * 1.2, ty);
        ctx.fillText('TAP', px0 - fs * 1.2, ty);
      }
    }
  }
}

function targetState(R, V, run, T, rt, t, g, n) {
  const s = V.s;
  const st = { tip: 0, roll: 0, rot: 0, wob: 0, mood: 'idle', look: -0.6, blink: (t % 3.3) < 0.12, alpha: 1, scale: 1 };
  const ph = s.phase;
  // 새 목표물 등장 팝
  if (R.lastTarget !== T) {
    if (R.lastTarget && ph !== 'fall') R.tgtPop = t;
    R.lastTarget = T;
  }
  const pu = (t - R.tgtPop) / 0.5;
  if (pu >= 0 && pu < 1) st.scale = 1 + Math.sin(pu * Math.PI) * 0.18 * (1 - pu) - (1 - Math.min(1, pu * 2.5)) * 0.7;
  if (!run || ph === 'ready') return st;
  const tn = run.t[run.n];
  const front = focusIndex(run.t, run.n, Math.min(rt, tn));
  if (front > run.n - 5) st.mood = 'worry';
  if (rt >= tn) st.mood = 'shock';
  if (run.resolved) {
    const u = clamp((rt - run.resolveT) / (B.TOPPLE_T * 0.75), 0, 1);
    if (run.toppled) {
      st.mood = u > 0.35 ? 'dizzy' : 'shock';
      if (T.react === 'roll') {
        const e = 1 - Math.pow(1 - u, 2);
        st.roll = e * T.aspect * (T.h / R.C.mpp) * 1.6;
        st.rot = st.roll / (T.h / R.C.mpp / 2);
      } else {
        st.tip = HALF_PI * (u < 0.8 ? Math.pow(u / 0.8, 2) : 1 - 0.05 * Math.sin(((u - 0.8) / 0.2) * Math.PI));
      }
      if (ph === 'restack') st.alpha = 1 - clamp(s.phaseT / 0.3, 0, 1);
    } else {
      st.mood = 'smug';
      const e = rt - run.resolveT;
      st.wob = -0.06 * Math.sin(e * 18) * Math.exp(-e * 5);
    }
  } else if (rt >= tn) {
    const e = rt - tn;
    st.wob = 0.03 * Math.sin(e * 30) * Math.exp(-e * 6);
  }
  if (ph === 'restack' && run.toppled) st.alpha = 1 - clamp(s.phaseT / 0.25, 0, 1);
  return st;
}

// ================= 효과 =================
export function spawn(R, p) {
  if (R.parts.length > 260) R.parts.shift();
  R.parts.push(p);
}
export function text(R, p) {
  if (R.texts.length > 40) R.texts.shift();
  R.texts.push({ life: 0, max: 1, vy: -40, size: 22, color: '#FFFFFF', ...p });
}

// 충돌 지점 (화면 px)
export function contactPoint(R, s, k) {
  const C = R.C, g = R.geo, run = s.run;
  if (!C || !run || k < 1 || k > g.n) return null;
  const hp = g.h[k - 1];
  const y = hp * Math.cos(k < g.n ? THETA_C : targetContact(hp, run.target.h));
  return { x: X(C, g.x[k]), y: Y(C, y), size: hp / C.mpp };
}

function drawEffects(R, V, C, dt, t, L) {
  const { ctx, w, h } = R;
  const s = V.s;
  const run = s.run;
  const dpr = R.dpr;
  // 워프 속도선
  if (!V.reduce && R.zoomSpeed > 1.2 && s.phase === 'fall') {
    const a = clamp((R.zoomSpeed - 1.2) / 4, 0, 0.5);
    const zc = { x: C.sx - 0.3 * R.scene.h, y: C.gy - 0.3 * R.scene.h };
    ctx.strokeStyle = L > 5.6 ? `rgba(255,246,218,${a})` : `rgba(255,255,255,${a})`;
    ctx.lineWidth = 2 * dpr;
    ctx.beginPath();
    for (let i = 0; i < 26; i++) {
      const ang = i * 2.399 + Math.floor(t * 20) * 0.37;
      const r0 = (0.35 + ((i * 37) % 10) / 20) * Math.max(w, h), r1 = r0 * 1.25;
      ctx.moveTo(zc.x + Math.cos(ang) * r1, zc.y + Math.sin(ang) * r1);
      ctx.lineTo(zc.x + Math.cos(ang) * r0, zc.y + Math.sin(ang) * r0);
    }
    ctx.stroke();
  }
  // 박자 링: 다가오는 실시간 충돌 지점이 빛으로 차오른다
  if (run && s.phase === 'fall' && !run.resolved && !V.demo) {
    const rt = run.runT;
    for (let k = run.exp; k <= run.n; k++) {
      const dtk = run.t[k] - rt;
      if (dtk > 0.62) break;
      if (run.judged[k] || dtk < -0.08) continue;
      const p = contactPoint(R, s, k);
      if (!p) continue;
      const u = clamp(1 - dtk / 0.6, 0, 1);
      const gold = k === run.golden;
      const base = (gold ? 22 : 16) * dpr + Math.min(26 * dpr, p.size * 0.06);
      const rr = base + (1 - u) * 72 * dpr;
      ctx.lineWidth = (gold ? 5 : 3.5) * dpr;
      ctx.strokeStyle = gold ? `rgba(255,201,74,${0.3 + 0.7 * u})` : `rgba(255,255,255,${0.25 + 0.75 * u})`;
      ctx.beginPath();
      ctx.arc(p.x, p.y, rr, 0, TAU);
      ctx.stroke();
      ctx.fillStyle = gold ? `rgba(255,201,74,${0.25 + 0.5 * u})` : `rgba(255,236,170,${0.2 + 0.5 * u})`;
      ctx.beginPath();
      ctx.arc(p.x, p.y, base * u, 0, TAU);
      ctx.fill();
      ctx.lineWidth = 2 * dpr;
      ctx.strokeStyle = 'rgba(42,27,18,0.5)';
      ctx.beginPath();
      ctx.arc(p.x, p.y, base, 0, TAU);
      ctx.stroke();
    }
  }
  // 퍼지는 링 (충돌 섬광)
  for (let i = R.rings.length - 1; i >= 0; i--) {
    const q = R.rings[i];
    q.life += dt;
    const u = q.life / q.max;
    if (u >= 1) {
      R.rings.splice(i, 1);
      continue;
    }
    ctx.strokeStyle = q.color;
    ctx.globalAlpha = 1 - u;
    ctx.lineWidth = q.width * (1 - u) + dpr;
    ctx.beginPath();
    ctx.arc(q.x, q.y, q.r0 + (q.r1 - q.r0) * (1 - Math.pow(1 - u, 2)), 0, TAU);
    ctx.stroke();
  }
  ctx.globalAlpha = 1;
  // 파티클
  const ct = V.coinTarget;
  for (let i = R.parts.length - 1; i >= 0; i--) {
    const p = R.parts[i];
    p.life += dt;
    if (p.life >= p.max) {
      if (p.kind === 'coin') R.coinPing = 1;
      R.parts.splice(i, 1);
      continue;
    }
    if (p.kind === 'coin' && ct) {
      const u = p.life / p.max;
      const tx = ct.x * dpr, ty = ct.y * dpr;
      const k2 = u * u;
      p.x += (tx - p.x) * Math.min(1, k2 * 0.5 + dt * 3);
      p.y += (ty - p.y) * Math.min(1, k2 * 0.5 + dt * 3) + p.vy * dt * (1 - u);
      p.vy += 900 * dpr * dt;
      drawCoin(ctx, p.x, p.y, p.size * dpr);
      continue;
    }
    p.vy += (p.g || 0) * dpr * dt;
    p.x += p.vx * dt;
    p.y += p.vy * dt;
    if (p.drag) {
      p.vx *= 1 - p.drag * dt;
      p.vy *= 1 - p.drag * dt;
    }
    const a = 1 - p.life / p.max;
    ctx.globalAlpha = Math.min(1, a * 1.5);
    if (p.kind === 'spark') sparkle(ctx, p.x, p.y, p.size * dpr * (0.4 + a), p.color);
    else if (p.kind === 'conf') {
      ctx.save();
      ctx.translate(p.x, p.y);
      ctx.rotate(p.life * p.spin);
      ctx.fillStyle = p.color;
      ctx.fillRect(-p.size * dpr, -p.size * 0.5 * dpr, p.size * 2 * dpr, p.size * dpr);
      ctx.restore();
    } else {
      ctx.fillStyle = p.color;
      ctx.beginPath();
      ctx.arc(p.x, p.y, p.size * dpr * a, 0, TAU);
      ctx.fill();
    }
  }
  ctx.globalAlpha = 1;
  // 되감기 (재정렬)
  if (s.phase === 'restack' && !V.demo) {
    const u = clamp(s.phaseT / B.restackDur(s.up.restack), 0, 1);
    const a = Math.sin(Math.PI * u);
    if (V.reduce) {
      ctx.fillStyle = `rgba(246,235,217,${a * 0.9})`;
      ctx.fillRect(0, 0, w, h);
    }
    ctx.fillStyle = `rgba(120,170,255,${0.08 * a})`;
    ctx.fillRect(0, 0, w, h);
    if (!V.reduce) {
      ctx.fillStyle = `rgba(255,255,255,${0.12 * a})`;
      for (let y = (t * 300 * dpr) % (9 * dpr); y < h; y += 9 * dpr) ctx.fillRect(0, y, w, dpr);
    }
    ctx.globalAlpha = a;
    ctx.fillStyle = '#FFFFFF';
    const x = R.scene.x + 18 * dpr, y = R.scene.y + R.scene.h - 26 * dpr;
    for (let i = 0; i < 2; i++) {
      ctx.beginPath();
      ctx.moveTo(x + i * 16 * dpr + 14 * dpr, y - 9 * dpr);
      ctx.lineTo(x + i * 16 * dpr, y);
      ctx.lineTo(x + i * 16 * dpr + 14 * dpr, y + 9 * dpr);
      ctx.fill();
    }
    ctx.globalAlpha = 1;
  }
  // 빅 크런치: 우주가 한 점으로 빨려 들어간다
  if (R.crunchT && t - R.crunchT < 1.1) {
    const u = (t - R.crunchT) / 1.1;
    const cx = R.scene.x + R.scene.w / 2, cy = R.scene.y + R.scene.h * 0.5;
    const rad = Math.max(w, h) * (1 - easeInOut(Math.min(1, u * 1.15)));
    ctx.fillStyle = 'rgba(13,18,64,0.96)';
    ctx.beginPath();
    ctx.rect(0, 0, w, h);
    ctx.arc(cx, cy, Math.max(0, rad), 0, TAU, true);
    ctx.fill('evenodd');
    const g = ctx.createRadialGradient(cx, cy, 0, cx, cy, 60 * dpr * (0.4 + u));
    g.addColorStop(0, 'rgba(255,246,218,1)');
    g.addColorStop(1, 'rgba(255,246,218,0)');
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.arc(cx, cy, 60 * dpr * (0.4 + u), 0, TAU);
    ctx.fill();
  }
  // 화면 번쩍
  if (R.flash > 0.01) {
    ctx.globalAlpha = R.flash;
    ctx.fillStyle = R.flashCol;
    ctx.fillRect(0, 0, w, h);
    ctx.globalAlpha = 1;
    R.flash = Math.max(0, R.flash - dt * 2.5);
  }
}

// ================= 캔버스 HUD: 판정 글자 · 콤보 · 크기 라벨 · 축척 막대 =================
function drawHudCanvas(R, V, G, C, L, t, T) {
  const { ctx } = R;
  const s = V.s;
  const dpr = R.dpr;
  const sc = R.scene;
  const lang = V.lang;
  const dark = L > 4.8;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  const run = G.run;
  // 떠오르는 글자
  const dt = 1 / 60;
  for (let i = R.texts.length - 1; i >= 0; i--) {
    const q = R.texts[i];
    q.life += dt;
    if (q.life >= q.max) {
      R.texts.splice(i, 1);
      continue;
    }
    const u = q.life / q.max;
    const pop = u < 0.15 ? 0.6 + (u / 0.15) * 0.55 : u < 0.25 ? 1.15 - ((u - 0.15) / 0.1) * 0.15 : 1;
    const y = q.y + q.vy * dpr * q.life;
    ctx.globalAlpha = u > 0.7 ? (1 - u) / 0.3 : 1;
    ctx.font = `900 ${Math.round(q.size * dpr * pop)}px system-ui, sans-serif`;
    ctx.lineWidth = Math.max(3, q.size * 0.22) * dpr;
    ctx.strokeStyle = q.stroke || 'rgba(30,16,8,0.85)';
    ctx.lineJoin = 'round';
    ctx.strokeText(q.text, q.x, y);
    ctx.fillStyle = q.color;
    ctx.fillText(q.text, q.x, y);
  }
  ctx.globalAlpha = 1;

  if (V.demo) return;
  // 콤보 배율 (장면 위쪽 가운데, 큰 숫자)
  // 콤보: 장면 왼쪽 위(코인 아래), 큰 숫자
  const comboY = V.narrow ? sc.y + 30 * dpr : sc.y + (V.topInset + 46) * dpr;
  if (s.combo > 1.001 || (s.streak >= 2 && s.phase === 'fall')) {
    R.comboPulse = Math.max(0, R.comboPulse - (1 / 60) * 3);
    const sz = ((V.narrow ? 27 : 34) + 10 * R.comboPulse) * dpr;
    ctx.font = `900 ${Math.round(sz)}px system-ui, sans-serif`;
    const cx = V.narrow ? sc.x + sc.w / 2 - ctx.measureText('×' + s.combo.toFixed(1)).width / 2 - 6 * dpr : sc.x + 16 * dpr;
    ctx.textAlign = 'left';
    ctx.font = `900 ${Math.round(sz)}px system-ui, sans-serif`;
    ctx.lineWidth = 7 * dpr;
    ctx.lineJoin = 'round';
    ctx.strokeStyle = 'rgba(60,30,0,0.85)';
    const txt = '×' + s.combo.toFixed(1);
    ctx.strokeText(txt, cx, comboY);
    ctx.fillStyle = '#FFC94A';
    ctx.fillText(txt, cx, comboY);
    ctx.font = `800 ${Math.round(13 * dpr)}px system-ui, sans-serif`;
    ctx.lineWidth = 4 * dpr;
    const sub = `COMBO ${s.streak}`;
    ctx.strokeText(sub, cx + 2 * dpr, comboY + sz * 0.64);
    ctx.fillStyle = '#FFF6DA';
    ctx.fillText(sub, cx + 2 * dpr, comboY + sz * 0.64);
    ctx.textAlign = 'center';
  }

  // 지금 넘어지는 도미노 크기 + 비교 문구
  let labelX = sc.x + sc.w / 2, labelY = C.gy + 22 * dpr;
  if (run && s.phase === 'fall') {
    const fi = Math.min(run.n - 1, Math.floor(focusIndex(run.t, run.n, run.runT)));
    const g = G.g;
    const hm = g.h[fi];
    const px = X(C, pivotX(g, fi) - DW * hm * 0.5);
    const label = `#${fi + 1} · ${formatSize(hm, lang)}`;
    labelX = clamp(px, sc.x + 80 * dpr, sc.x + sc.w - 80 * dpr);
    labelY = Math.min(C.gy + 22 * dpr, sc.y + sc.h - 48 * dpr);
    pill(ctx, label, labelX, labelY, 15 * dpr, dark);
    let ci = -1;
    for (let i = 0; i < COMPARISONS.length; i++) if (hm >= COMPARISONS[i].h) ci = i;
    if (ci > R.lastCmp && ci >= 0) {
      R.cmpText = { text: COMPARISONS[ci][lang] || COMPARISONS[ci].en, t };
    }
    R.lastCmp = Math.max(R.lastCmp, ci);
  }
  if (s.phase === 'ready') R.lastCmp = -1;
  if (R.cmpText && t - R.cmpText.t < 1.6 && !V.resBox) {
    const u = (t - R.cmpText.t) / 1.6;
    ctx.globalAlpha = u > 0.75 ? (1 - u) / 0.25 : 1;
    ctx.font = `800 ${Math.round(14 * dpr)}px system-ui, sans-serif`;
    const cw = ctx.measureText('★ ' + R.cmpText.text).width + 18 * dpr;
    pill(ctx, '★ ' + R.cmpText.text, clamp(labelX, sc.x + cw / 2 + 8 * dpr, sc.x + sc.w - cw / 2 - 8 * dpr), labelY + 31 * dpr, 14 * dpr, dark, dark ? '#FFC94A' : '#B5651D');
    ctx.globalAlpha = 1;
  }

  // 목표물 이름표 (서 있을 때)
  const tg = R._target;
  if (tg && tg.H > 8 && s.phase !== 'restack' && !(run && run.resolved && run.toppled)) {
    const name = (lang === 'ko' ? T.ko : T.en) + ' · ' + formatSize(T.h, lang);
    const top = tg.bottom - tg.H * (T.kind === 'comet' ? 1.1 : 1.04) - 16 * dpr;
    // 이름표가 장면 가장자리(오른쪽 패널)에 잘리지 않게 실제 글자 폭으로 가둔다
    ctx.font = `800 ${Math.round(14 * dpr)}px system-ui, sans-serif`;
    const half = Math.min(sc.w * 0.48, ctx.measureText(name).width / 2 + 17 * dpr);
    const x = clamp(tg.left + (T.aspect * tg.H) / 2, sc.x + half, sc.x + sc.w - half);
    // HUD·안내 배너·토스트 아래로 (안내가 생기고 사라질 때 부드럽게 따라감)
    const minY = sc.y + Math.max(V.topInset + 30, (V.noticeY || 0) + 22) * dpr;
    R.tagMin = R.tagMin == null ? minY : R.tagMin + (minY - R.tagMin) * 0.2;
    pill(ctx, name, x, clamp(top, R.tagMin, Math.max(R.tagMin, C.gy - 20 * dpr)), 14 * dpr, dark);
  }

  // 축척 막대 (지금 화면에서 1cm/1m/1km 가 얼마나 되는지)
  const target = 110 * dpr * C.mpp;
  const p10 = Math.pow(10, Math.floor(Math.log10(target)));
  const nice = target / p10 >= 5 ? 5 * p10 : target / p10 >= 2 ? 2 * p10 : p10;
  const len = nice / C.mpp;
  const bx = sc.x + 16 * dpr, by = sc.y + sc.h - 14 * dpr;
  const rb = V.resBox;
  const underCard = rb && bx < sc.x + (rb.x + rb.w) * dpr && bx + Math.max(len, 70 * dpr) > sc.x + rb.x * dpr && by > sc.y + (rb.y - 6) * dpr;
  if (s.phase !== 'restack' && !underCard) {
    ctx.strokeStyle = dark ? '#FFF6DA' : INK;
    ctx.lineWidth = 3 * dpr;
    ctx.beginPath();
    ctx.moveTo(bx, by - 6 * dpr);
    ctx.lineTo(bx, by);
    ctx.lineTo(bx + len, by);
    ctx.lineTo(bx + len, by - 6 * dpr);
    ctx.stroke();
    ctx.font = `800 ${Math.round(12 * dpr)}px system-ui, sans-serif`;
    ctx.textAlign = 'left';
    ctx.textBaseline = 'bottom';
    ctx.fillStyle = dark ? '#FFF6DA' : INK;
    ctx.fillText(formatSize(nice, lang), bx + 4 * dpr, by - 4 * dpr);
  }
}

function pill(ctx, label, x, y, fs, dark, color) {
  ctx.font = `800 ${Math.round(fs)}px system-ui, sans-serif`;
  const tw = ctx.measureText(label).width;
  const pw = tw + fs * 1.2, ph = fs * 1.75;
  ctx.fillStyle = dark ? 'rgba(13,18,64,0.78)' : 'rgba(255,253,246,0.9)';
  roundRect(ctx, x - pw / 2, y - ph / 2, pw, ph, ph / 2);
  ctx.fill();
  ctx.strokeStyle = dark ? 'rgba(255,246,218,0.5)' : 'rgba(42,27,18,0.35)';
  ctx.lineWidth = Math.max(1, fs * 0.08);
  ctx.stroke();
  ctx.fillStyle = color || (dark ? '#FFF6DA' : INK);
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(label, x, y + fs * 0.04);
}

// ---- 시뮬레이션 이벤트 → 화면 효과 ----
export function onEvent(R, e, s, V) {
  const dpr = R.dpr;
  const reduce = V.reduce;
  if (e.type === 'impact') {
    if (!e.real) return;
    const p = contactPoint(R, s, e.k);
    if (!p) return;
    const n = Math.min(5, 1 + Math.floor(Math.log10(1 + e.v) / 2));
    for (let i = 0; i < n; i++) spawn(R, { kind: 'coin', x: p.x, y: p.y, vx: 0, vy: -(200 + Math.random() * 300) * dpr, life: 0, max: 0.55 + Math.random() * 0.25, size: 7 });
    R.rings.push({ x: p.x, y: p.y, r0: 6 * dpr, r1: 46 * dpr, life: 0, max: 0.3, color: '#FFFFFF', width: 5 * dpr });
    if (e.last) R.shake = Math.max(R.shake, reduce ? 0 : 7);
    else R.shake = Math.max(R.shake, reduce ? 0 : 1.5 + Math.min(4, Math.max(0, R.L) * 0.4));
  } else if (e.type === 'perfect' || e.type === 'good') {
    const p = contactPoint(R, s, e.k);
    if (!p) return;
    const perfect = e.type === 'perfect';
    text(R, { text: perfect ? 'PERFECT' : 'GOOD', x: p.x, y: p.y - 46 * dpr, size: perfect ? 30 : 24, color: perfect ? '#FFC94A' : '#BDEBFF', max: 0.75, vy: -55 });
    if (perfect) {
      R.comboPulse = 1;
      for (let i = 0; i < (e.auto ? 5 : 12); i++) {
        const a = Math.random() * TAU, sp = (160 + Math.random() * 320) * dpr;
        spawn(R, { kind: 'spark', x: p.x, y: p.y, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp, life: 0, max: 0.45 + Math.random() * 0.3, size: 9, color: i % 2 ? '#FFC94A' : '#FFF6DA', drag: 3 });
      }
      R.rings.push({ x: p.x, y: p.y, r0: 10 * dpr, r1: 90 * dpr, life: 0, max: 0.4, color: '#FFC94A', width: 8 * dpr });
    }
  } else if (e.type === 'miss') {
    const sc = R.scene;
    text(R, { text: 'MISS', x: sc.x + sc.w / 2, y: sc.y + sc.h * 0.42, size: 24, color: '#FF6B5B', max: 0.6, vy: 30 });
  } else if (e.type === 'golden') {
    const p = contactPoint(R, s, e.k);
    const sc = R.scene;
    text(R, { text: '×7!', x: p ? p.x : sc.x + sc.w / 2, y: (p ? p.y : sc.y + sc.h / 2) - 80 * dpr, size: 54, color: '#FFC94A', max: 1.3, vy: -30 });
    R.flash = 0.35;
    R.flashCol = '#FFE9A8';
    for (let i = 0; i < 30; i++) {
      const a = Math.random() * TAU, sp = (200 + Math.random() * 500) * dpr;
      spawn(R, { kind: 'spark', x: p ? p.x : sc.x + sc.w / 2, y: p ? p.y : sc.y + sc.h / 2, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp, life: 0, max: 0.8, size: 12, color: '#FFC94A', drag: 2.5 });
    }
  } else if (e.type === 'topple') {
    const tg = R._target;
    const sc = R.scene;
    const x = tg ? clamp(tg.left + (tg.T.aspect * tg.H) / 2, sc.x + 40 * dpr, sc.x + sc.w - 40 * dpr) : sc.x + sc.w / 2;
    const y = tg ? clamp(tg.bottom - tg.H * 0.6, sc.y + 80 * dpr, sc.y + sc.h - 60 * dpr) : sc.y + sc.h / 2;
    R.shake = Math.max(R.shake, reduce ? 0 : 16);
    R.flash = 0.25;
    R.flashCol = '#FFFFFF';
    const cols = ['#FFC94A', '#FF6B5B', '#8FD3F4', '#7BC67E', '#FFF6DA', '#C29BFF'];
    for (let i = 0; i < 46; i++) {
      const a = -Math.PI / 2 + (Math.random() - 0.5) * 2.2, sp = (300 + Math.random() * 600) * dpr;
      spawn(R, { kind: 'conf', x, y, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp, g: 900, drag: 1.2, life: 0, max: 1.4 + Math.random() * 0.6, size: 5 + Math.random() * 4, spin: (Math.random() - 0.5) * 14, color: cols[i % cols.length] });
    }
    for (let i = 0; i < 10; i++) spawn(R, { kind: 'coin', x, y, vx: 0, vy: -(300 + Math.random() * 300) * dpr, life: 0, max: 0.8 + Math.random() * 0.4, size: 9 });
  } else if (e.type === 'push') {
    R.lastCmp = -1;
    R.cmpText = null;
    if (e.golden >= 0) {
      const sc = R.scene;
      text(R, { text: V.lang === 'ko' ? '황금 도미노! 맞는 순간 탭' : 'GOLDEN DOMINO! Tap its hit', x: sc.x + sc.w / 2, y: sc.y + sc.h * 0.3 + V.topInset * dpr, size: 22, color: '#FFC94A', max: 2.2, vy: -8 });
    }
  } else if (e.type === 'crunch') {
    R.cam.init = false;
  } else if (e.type === 'buy' && e.id === 'mat') {
    R.matFlash = V.t;
  } else if (e.type === 'break' && e.why === 'skip' && e.prev >= 5) {
    const sc = R.scene;
    text(R, { text: 'COMBO END', x: sc.x + sc.w / 2, y: sc.y + sc.h * 0.42, size: 18, color: '#E8E4FF', max: 0.7, vy: 20 });
  }
}

export function popDomino(R, j, t) {
  R.pops.set(j, t);
}
export function resetCamera(R) {
  R.cam.init = false;
  R.dispRun = null;
}
