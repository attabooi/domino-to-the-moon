// 달까지 도미노 — 체인 기하(위치·크기·기울기)와 카메라 초점 계산 (DOM 없음 → Node 에서 정밀도 테스트)
// 좌표는 실제 미터. float64 상대 정밀도(1e-16)라 10^27 m 줌에서도 화면 좌표 오차는 1e-10 px 수준.
import { LOG_H0 } from './balance.js';

export const DW = 0.5; // 도미노 폭/높이 (앞면 = 정사각형 두 칸)
export const DG = 0.6; // 다음 도미노까지 간격/높이
export const STEP_X = DW + DG;
export const THETA_C = Math.asin(DG); // 다음 도미노에 닿는 기울기
export const HALF_PI = Math.PI / 2;

export function makeGeo(cap = 64) {
  return { n: 0, ls: new Float64Array(cap), h: new Float64Array(cap), x: new Float64Array(cap + 1) };
}
function ensure(g, n) {
  if (g.h.length >= n + 1) return;
  const c = Math.max(n + 1, g.h.length * 2);
  g.ls = new Float64Array(c);
  g.h = new Float64Array(c);
  g.x = new Float64Array(c + 1);
}
// ls: log10(높이 m). x[i] = i번째 도미노 왼쪽 면, x[n] = 목표물 왼쪽 면
export function fillGeo(g, ls, n, lerpTo = null, u = 0) {
  ensure(g, n);
  g.n = n;
  let x = 0;
  for (let i = 0; i < n; i++) {
    let l = ls[i];
    if (lerpTo) l = l + (lerpTo(i) - l) * u;
    g.ls[i] = l;
    const h = Math.pow(10, Math.min(300, l));
    g.h[i] = h;
    g.x[i] = x;
    x += STEP_X * h;
  }
  g.x[n] = x;
  return g;
}
export function fillNominal(g, n, r) {
  const lr = Math.log10(r);
  ensure(g, n);
  g.n = n;
  let x = 0;
  for (let i = 0; i < n; i++) {
    const l = LOG_H0 + i * lr;
    g.ls[i] = l;
    const h = Math.pow(10, Math.min(300, l));
    g.h[i] = h;
    g.x[i] = x;
    x += STEP_X * h;
  }
  g.x[n] = x;
  return g;
}
export const pivotX = (g, i) => g.x[i] + DW * g.h[i];

// 부드러운 감속 바운스 (쓰러진 도미노가 바닥에 닿을 때)
export function easeOutBounce(u) {
  if (u < 0.72) return (u / 0.72) * (u / 0.72);
  const v = (u - 0.86) / 0.14;
  return 1 - 0.06 * Math.max(0, 1 - v * v);
}

// 도미노 j 가 다음 것(높이비 hr, 기울기 phi)에 기대어 있을 때 넘어갈 수 있는 최대 각
export function leanLimit(phi, hr) {
  if (phi > 0.95) return HALF_PI;
  const w = DW * hr;
  const a = (DG + w) * Math.cos(phi) - w;
  if (a <= -1 || a >= 1) return HALF_PI;
  return Math.min(HALF_PI, phi + Math.asin(a));
}

// 런 시각 t 에서 도미노 j 의 자유 낙하 각 (tj: 넘어지기 시작, tj1: 다음 것에 닿음)
export function freeAngle(t, tj, tj1) {
  if (t <= tj) return 0;
  if (t < tj1) {
    const u = (t - tj) / (tj1 - tj);
    return THETA_C * (0.12 * u + 0.88 * u * u);
  }
  const d = Math.max(0.1, (tj1 - tj) * 1.15);
  const u = Math.min(1, (t - tj1) / d);
  return THETA_C + (HALF_PI - THETA_C) * easeOutBounce(u);
}

// 목표물에 닿는 각: 목표물이 충분히 크면 모서리가 면에, 작으면 면이 목표물 모서리에 닿는다
export function targetContact(hDom, hT) {
  if (hT >= hDom * Math.sqrt(1 - DG * DG)) return THETA_C;
  return Math.atan2(DG * hDom, Math.max(1e-9, hT));
}

// 런 진행 중 카메라 초점(분수 인덱스): t_j~t_{j+1} 동안 j → j+1
export function focusIndex(times, n, t) {
  if (t <= 0) return 0;
  if (t >= times[n]) return n;
  // 이분 탐색
  let lo = 0, hi = n;
  while (hi - lo > 1) {
    const m = (lo + hi) >> 1;
    if (times[m] <= t) lo = m;
    else hi = m;
  }
  const a = times[lo], b = times[lo + 1];
  return lo + (b > a ? (t - a) / (b - a) : 0);
}

// 분수 인덱스 f 의 크기(로그 보간)와 피벗 x (선형 보간). f ≥ n-1 이면 목표물 쪽으로
export function focusAt(g, f, r, targetH) {
  const n = g.n;
  if (n <= 0) return { h: 0.005, x: 0 };
  if (f <= 0) return { h: g.h[0], x: pivotX(g, 0) };
  if (f >= n - 1) {
    const u = Math.min(1, f - (n - 1));
    const hl = g.h[n - 1];
    const hn = Math.min(hl * r, Math.max(hl, targetH || hl * r));
    const xl = pivotX(g, n - 1), xt = g.x[n] + 0.5 * DW * hn;
    return { h: hl * Math.pow(hn / hl, u), x: xl + (xt - xl) * u };
  }
  const i = Math.floor(f), u = f - i;
  return { h: g.h[i] * Math.pow(g.h[i + 1] / g.h[i], u), x: pivotX(g, i) + (pivotX(g, i + 1) - pivotX(g, i)) * u };
}

// 월드 → 화면 (cam: { x 월드 m, mpp m/px, sx, gy })
export function toScreenX(cam, x) {
  return cam.sx + (x - cam.x) / cam.mpp;
}
