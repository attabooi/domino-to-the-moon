// 달까지 도미노 — 게임 로직 (DOM 없음: 브라우저와 Node 테스트에서 모두 실행)
// 고정 60Hz step(state, input). 결정적 난수(mulberry32, 상태에 저장). 이벤트는 state.events 에 쌓인다.
import * as B from './balance.js';
import { targetAt, dominoesNeeded } from './scale.js';
import { FEATS, unlockFeats, featBonus } from './feats.js';

export const SAVE_VERSION = 3; // v3: 업적(feats)·출석(daily)·직접 탭 연속(hand) 추가 (v2 저장은 기본값으로 채움)
export const STEP = 1 / 60;
export const UPGRADE_IDS = B.UPGRADES.map((u) => u.id);
export const MOM_IDS = B.MOM_UPGRADES.map((u) => u.id);
const FEAT_SET = new Set(FEATS.map((f) => f.id));
const NONE = -99; // '기록 없음' 로그 크기 (JSON 에 -Infinity 를 못 넣어서)

// ---- 결정적 난수: 상태 안의 32비트 정수 하나 ----
export function rand(s) {
  let a = (s.rng = (s.rng + 0x6d2b79f5) >>> 0);
  let t = a;
  t = Math.imul(t ^ (t >>> 15), t | 1);
  t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
}
export function mulberry32(seed) {
  const s = { rng: seed >>> 0 };
  return () => rand(s);
}

export function newState(seed = 1) {
  const s = {
    v: SAVE_VERSION,
    seed: seed >>> 0,
    rng: (Math.imul(seed >>> 0 || 1, 2654435761) >>> 0) || 1,
    coins: 0,
    chain: B.START_CHAIN,
    mat: 0,
    up: { restack: 0, robot: 0, metro: 0 },
    targetIdx: 0, // 이번 회차에서 다음으로 노리는 목표물
    atlas: 0, // 지금까지 넘어뜨린 목표물 수 (항상 앞에서부터 차례로 넘어가므로 개수 = 도감)
    mom: 0, // 남은 운동량
    momTotal: 0,
    mu: { amp: 0, head: 0, gold: 0, off: 0 },
    crunches: 0,
    combo: 1, // 코인 배율 (PERFECT 연속)
    streak: 0, // 연속 성공(PERFECT/GOOD) 수
    hand: 0, // 직접 탭으로 맞힌 연속 수 (메트로놈 자동 판정은 세지도 끊지도 않음)
    cycleBest: NONE, // 이번 회차 최대 도미노 크기 (log10 m)
    best: NONE,
    goldenNext: 40,
    boostUntil: 0, // 보상형 광고 ×2 (초, st.time 기준)
    rate: 0, // 최근 수입 속도 (코인/초, 이동평균)
    feats: {}, // 달성한 업적 id → 달성 시각(st.time 초)
    daily: { last: 0, streak: 0, best: 0, gift: 0 }, // 출석: 마지막 날(YYYYMMDD) · 연속 일수 · 최고 · 받을 선물(연속 일수, 0=없음)
    st: {
      time: 0, cycleTime: 0, runs: 0, cycleRuns: 0, pushes: 0, autoPushes: 0,
      perfect: 0, good: 0, miss: 0, taps: 0, maxCombo: 1, maxStreak: 0,
      earned: 0, spent: 0, cycleEarned: 0, cycleSpent: 0, toppled: 0, golden: 0, goldenHit: 0, offline: 0,
      handP: 0, maxHand: 0, maxChain: B.START_CHAIN, maxMat: 0, gifts: 0,
    },
    flags: {},
    // ---- 저장하지 않는 상태 ----
    fb: 0, // 업적 수입 보너스 합 (feats 에서 계산)
    tk: 0, // step 카운터 (업적 확인 주기)
    phase: 'ready', // ready | fall | result | restack
    phaseT: 0,
    run: null,
    queued: false,
    robotT: 0,
    last: null,
    lastPushT: -1,
    events: [],
  };
  return s;
}

// ---- 파생 값 ----
export function ratio(s) {
  return B.ratioOf(s.mu.amp);
}
export function payoutMult(s) {
  let m = Math.pow(B.MAT_MULT, s.mat) * B.milestoneMult(s.chain) * (1 + B.MOM_BONUS * s.mom) * (1 + s.fb);
  if (s.boostUntil > s.st.time) m *= 2;
  return m;
}
export function metroChance(s) {
  return Math.min(0.9, B.METRO_P * s.up.metro);
}
export function levelOf(s, id) {
  if (id === 'domino') return s.chain;
  if (id === 'mat') return s.mat;
  return s.up[id] | 0;
}
export function isUnlocked(s, id) {
  const u = B.UPGRADES.find((x) => x.id === id);
  return !!u && (!u.needsCrunch || s.crunches > 0);
}
export function isMaxed(s, id) {
  const u = B.UPGRADES.find((x) => x.id === id);
  return !u || levelOf(s, id) >= u.max;
}
export function costOf(s, id) {
  if (id === 'domino') return B.dominoCost(s.chain, ratio(s));
  return B.upgradeCost(id, levelOf(s, id));
}
export function canBuy(s, id) {
  return isUnlocked(s, id) && !isMaxed(s, id) && s.coins >= costOf(s, id) * (1 - 1e-12);
}
export function nextTarget(s) {
  return targetAt(s.targetIdx);
}
// 다음 목표물까지 더 필요한 도미노 수 (0 이면 이미 닿음)
export function needFor(s) {
  return Math.max(0, dominoesNeeded(nextTarget(s).h, ratio(s)) - s.chain);
}

function ev(s, e) {
  if (s.events.length < 600) s.events.push(e);
}
// 새로 만족한 업적 → 기록 + 수입 보너스 갱신 + 'feat' 이벤트
export function checkFeats(s) {
  const got = unlockFeats(s);
  if (!got) return 0;
  s.fb = featBonus(s);
  for (const f of got) ev(s, { type: 'feat', id: f.id, tier: f.tier });
  return got.length;
}
function addCoins(s, v) {
  if (!(v > 0)) return;
  v = Math.min(v, B.COIN_CAP);
  s.coins = Math.min(B.COIN_CAP, s.coins + v);
  s.st.earned = Math.min(B.COIN_CAP, s.st.earned + v);
  s.st.cycleEarned = Math.min(B.COIN_CAP, s.st.cycleEarned + v);
}

export function buy(s, id) {
  if (!canBuy(s, id)) return false;
  const c = costOf(s, id);
  s.coins = Math.max(0, s.coins - c);
  s.st.spent = Math.min(B.COIN_CAP, s.st.spent + c);
  s.st.cycleSpent = Math.min(B.COIN_CAP, s.st.cycleSpent + c);
  if (id === 'domino') {
    s.chain++;
    s.flags.bought = 1;
    if (s.chain > s.st.maxChain) s.st.maxChain = s.chain;
  } else if (id === 'mat') {
    s.mat++;
    if (s.mat > s.st.maxMat) s.st.maxMat = s.mat;
  } else s.up[id]++;
  ev(s, { type: 'buy', id, lv: levelOf(s, id) });
  checkFeats(s);
  return true;
}
export function buyMax(s, id, limit = 1000) {
  let n = 0;
  while (n < limit && buy(s, id)) n++;
  return n;
}

// ---- 런 계획: 충돌 시각과 도미노 크기 (순수 계산 + 황금 도미노 추첨) ----
export function runTimes(n) {
  const t = new Float64Array(n + 1);
  const nReal = Math.min(n, B.REAL_COUNT), nWarp = n - nReal;
  let acc = 0;
  for (let k = 1; k <= nWarp; k++) {
    const e = Math.min(k - 1, nWarp - k);
    acc += Math.max(B.WARP_MIN, B.REAL_DT0 * Math.pow(B.WARP_DECAY, e + 1));
    t[k] = acc;
  }
  for (let j = 0; j < nReal; j++) {
    const u = (B.REAL_COUNT - nReal + j) / (B.REAL_COUNT - 1);
    acc += B.REAL_DT0 + (B.REAL_DT1 - B.REAL_DT0) * u;
    t[nWarp + 1 + j] = acc;
  }
  return t;
}

export function planRun(s, { noGolden = false } = {}) {
  const n = s.chain, r = ratio(s), lr = Math.log10(r);
  const ls = new Float64Array(n);
  for (let i = 0; i < n; i++) ls[i] = B.LOG_H0 + i * lr;
  const t = runTimes(n);
  const firstReal = n - Math.min(n, B.REAL_COUNT) + 1;
  let golden = -1;
  if (!noGolden && n >= 4 && s.st.time >= s.goldenNext) {
    // 실시간 구간 끝쪽 도미노 하나가 황금 (그 도미노가 맞는 순간에 탭)
    const span = Math.min(4, n - firstReal);
    golden = Math.max(firstReal, n - 1 - Math.floor(rand(s) * Math.max(1, span)));
    s.goldenNext = s.st.time + B.goldenInterval(s.mu.gold, rand(s));
  }
  return {
    n, r, lr, ls, t, firstReal,
    judged: new Int8Array(n + 1), // 0 미판정 · 1 GOOD · 2 PERFECT · 3 놓침
    auto: new Uint8Array(n + 1), // 메트로놈 자동 판정
    golden, goldenHit: false,
    tIdx: s.targetIdx, target: targetAt(s.targetIdx),
    next: 1, exp: firstReal,
    runT: 0, coins: 0, bonus: 0, reachBoost: 0, perfects: 0, goods: 0,
    resolved: false, toppled: false, newAtlas: false, need: 0, endT: Infinity, resolveT: 0,
    lastLog: 0, reachLog: 0,
  };
}

function push(s, auto) {
  if (s.last && s.lastPushT >= 0) {
    const dtc = s.st.time - s.lastPushT;
    const earned = s.last.coins - s.last.bonus;
    if (dtc > 0.2) {
      const r = earned / dtc;
      s.rate = s.rate > 0 ? s.rate * 0.55 + r * 0.45 : r;
    }
  }
  s.lastPushT = s.st.time;
  s.run = planRun(s);
  s.phase = 'fall';
  s.phaseT = 0;
  s.queued = false;
  s.robotT = 0;
  s.st.pushes++;
  if (auto) s.st.autoPushes++;
  s.flags.pushed = 1;
  ev(s, { type: 'push', auto: !!auto, golden: s.run.golden });
}

function impact(s, k) {
  const R = s.run;
  const j = k - 1;
  let v = B.P0 * Math.pow(10, Math.min(300, R.ls[j] - B.LOG_H0)) * payoutMult(s) * s.combo;
  if (R.goldenHit) v *= B.GOLD_MULT;
  addCoins(s, v);
  R.coins += v;
  ev(s, { type: 'impact', k, v, real: k >= R.firstReal, last: k === R.n });
}

function applyJudge(s, k, grade, auto) {
  const R = s.run;
  R.judged[k] = grade;
  if (auto) R.auto[k] = 1;
  if (grade === 2) {
    s.combo = Math.min(B.comboCap(s.up.metro), Math.round((s.combo + B.COMBO_STEP) * 1000) / 1000);
    s.st.perfect++;
    R.perfects++;
  } else {
    s.st.good++;
    R.goods++;
  }
  s.streak++;
  if (s.streak > s.st.maxStreak) s.st.maxStreak = s.streak;
  if (s.combo > s.st.maxCombo) s.st.maxCombo = s.combo;
  if (!auto) {
    s.hand++;
    if (s.hand > s.st.maxHand) s.st.maxHand = s.hand;
    if (grade === 2) s.st.handP++;
  }
  // 박자가 증폭에 직결: 맞힌 도미노부터 그 런의 비율이 r → r + 보너스
  const lb = Math.log10((R.r + (grade === 2 ? B.BOOST_PERFECT : B.BOOST_GOOD)) / R.r);
  if (k < R.n) for (let j = k; j < R.n; j++) R.ls[j] += lb;
  else R.reachBoost += lb;
  if (k === R.golden && !R.goldenHit) {
    R.goldenHit = true;
    const extra = R.coins * (B.GOLD_MULT - 1);
    addCoins(s, extra);
    R.coins += extra;
    s.st.goldenHit++;
    ev(s, { type: 'golden', k, extra });
  }
  if (grade === 2 && !auto) s.flags.perfect = 1;
  ev(s, { type: grade === 2 ? 'perfect' : 'good', k, auto: !!auto, combo: s.combo, streak: s.streak });
}

function breakCombo(s, why) {
  const had = s.combo > 1 || s.streak > 1;
  const prev = s.streak;
  s.combo = 1;
  s.streak = 0;
  s.hand = 0;
  if (had) ev(s, { type: 'break', why, prev });
}

// 탭 판정: at = 런 시각(초). 가장 가까운 미판정 실시간 충돌 기준
function judgeTap(s, at) {
  const R = s.run;
  s.st.taps++;
  if (R.resolved) {
    s.queued = true; // 연출 중 탭 = 다음 런 예약
    return;
  }
  let best = -1, bd = Infinity;
  for (let k = R.exp; k <= R.n; k++) {
    if (R.judged[k]) continue;
    const d = Math.abs(R.t[k] - at);
    if (d < bd) { bd = d; best = k; }
    if (R.t[k] > at + B.GUARD_W) break;
  }
  if (best >= 0 && bd <= B.GOOD_W) {
    applyJudge(s, best, bd <= B.PERFECT_W ? 2 : 1, false);
    return;
  }
  if (best >= 0 && bd <= B.GUARD_W) return; // 애매한 구간: 판정 없음
  if (at < R.t[R.firstReal] - B.GUARD_W) return; // 워프 중 탭은 무시
  s.st.miss++;
  breakCombo(s, 'miss');
  ev(s, { type: 'miss', at });
}

function expire(s, k) {
  const R = s.run;
  if (R.judged[k]) return;
  const p = metroChance(s);
  if (p > 0 && rand(s) < p) {
    applyJudge(s, k, 2, true);
    return;
  }
  R.judged[k] = 3;
  breakCombo(s, 'skip');
}

function resolve(s) {
  const R = s.run;
  R.resolved = true;
  R.resolveT = R.runT;
  R.lastLog = R.ls[R.n - 1];
  R.reachLog = R.lastLog + R.lr + R.reachBoost;
  if (R.lastLog > s.cycleBest) s.cycleBest = R.lastLog;
  R.newBest = R.lastLog > s.best + 1e-9;
  if (R.newBest) s.best = R.lastLog;
  const T = R.target, tl = Math.log10(T.h);
  if (R.reachLog >= tl - 1e-9) {
    R.toppled = true;
    let bonus = B.TUNE.TARGET_BONUS * B.P0 * Math.pow(10, Math.min(300, tl - B.LOG_H0)) * payoutMult(s);
    if (R.goldenHit) bonus *= B.GOLD_MULT;
    addCoins(s, bonus);
    R.coins += bonus;
    R.bonus = bonus;
    s.targetIdx = R.tIdx + 1;
    if (s.targetIdx > s.atlas) {
      s.atlas = s.targetIdx;
      R.newAtlas = true;
    }
    s.st.toppled++;
    R.endT = R.runT + B.TOPPLE_T;
    ev(s, { type: 'topple', idx: R.tIdx, id: T.id, newAtlas: R.newAtlas, bonus, n: R.n });
  } else {
    R.need = Math.max(1, Math.ceil((tl - R.reachLog) / R.lr - 1e-9));
    R.endT = R.runT + B.BLOCK_T;
    ev(s, { type: 'blocked', idx: R.tIdx, need: R.need });
  }
}

function finishRun(s) {
  const R = s.run;
  s.phase = 'result';
  s.phaseT = 0;
  s.st.runs++;
  s.st.cycleRuns++;
  if (R.golden >= 0) s.st.golden++;
  s.last = {
    coins: R.coins, bonus: R.bonus, lastLog: R.lastLog, reachLog: R.reachLog, toppled: R.toppled,
    tIdx: R.tIdx, need: R.need, perfects: R.perfects, goods: R.goods, n: R.n,
    golden: R.golden >= 0, goldenHit: R.goldenHit, newAtlas: R.newAtlas, best: s.best, cycleBest: s.cycleBest, newBest: !!R.newBest,
    // 박자 → 크기: 이번 런에서 PERFECT/GOOD 로 늘어난 도달 크기(log10), 전부 PERFECT 였을 때의 최대치, 목표물까지 남은 차이
    boostLog: R.reachLog - (B.LOG_H0 + R.n * R.lr),
    maxBoostLog: (R.n - R.firstReal + 1) * Math.log10((R.r + B.BOOST_PERFECT) / R.r),
    gapLog: R.toppled ? 0 : Math.log10(R.target.h) - R.reachLog,
  };
  ev(s, { type: 'runEnd', ...s.last });
}

// input: { tap?: bool, tapAt?: 런 시각(봇/테스트용 정확한 시각), age?: 탭 후 지난 초 }
// 무슨 일이 생긴 step(이벤트 발생)과 32 step 마다 업적을 확인한다
export function step(s, input) {
  const n0 = s.events.length;
  stepInner(s, input);
  s.tk = (s.tk + 1) | 0;
  if (s.events.length !== n0 || (s.tk & 31) === 0) checkFeats(s);
}
function stepInner(s, input) {
  const dt = STEP;
  s.st.time += dt;
  s.st.cycleTime += dt;
  const tap = !!(input && input.tap);
  if (s.phase === 'ready') {
    s.phaseT += dt;
    if (tap || s.queued) return push(s, false);
    if (s.up.robot > 0) {
      s.robotT += dt;
      if (s.robotT >= B.robotDelay(s.up.robot)) push(s, true);
    }
    return;
  }
  if (s.phase === 'fall') {
    const R = s.run;
    R.runT += dt;
    s.phaseT = R.runT;
    if (tap) judgeTap(s, input.tapAt != null ? input.tapAt : R.runT - B.LATENCY - (input.age || 0));
    while (R.next <= R.n && R.t[R.next] <= R.runT) impact(s, R.next++);
    const lim = R.runT - B.GOOD_W - B.LATENCY - 0.02;
    while (R.exp <= R.n && R.t[R.exp] < lim) expire(s, R.exp++);
    if (!R.resolved && R.next > R.n && R.runT >= R.t[R.n] + B.RESOLVE) resolve(s);
    if (R.resolved && R.runT >= R.endT) finishRun(s);
    return;
  }
  // result / restack
  s.phaseT += dt;
  if (tap) s.queued = true;
  if (s.phase === 'result' && s.phaseT >= B.RESULT_HOLD) {
    s.phase = 'restack';
    s.phaseT = 0;
    ev(s, { type: 'restack' });
  } else if (s.phase === 'restack' && s.phaseT >= B.restackDur(s.up.restack)) {
    s.phase = 'ready';
    s.phaseT = 0;
    s.robotT = 0;
    ev(s, { type: 'ready' });
  }
}

// ---- 빅 크런치 ----
export function crunchUnlocked(s) {
  return s.cycleBest >= B.CRUNCH_MIN_LOG;
}
export function canCrunch(s) {
  return crunchUnlocked(s) && s.phase !== 'fall';
}
export function crunchGain(s) {
  return B.momentumGain(s.cycleBest);
}
export function crunch(s) {
  if (!canCrunch(s)) return 0;
  const g = crunchGain(s);
  s.mom += g;
  s.momTotal += g;
  s.crunches++;
  s.coins = 0;
  s.chain = B.START_CHAIN + s.mu.head;
  s.mat = 0;
  s.up = { restack: 0, robot: Math.min(1, s.up.robot), metro: 0 }; // 로봇 손가락 1단계는 남긴다
  s.targetIdx = 0;
  s.cycleBest = NONE;
  s.combo = 1;
  s.streak = 0;
  s.hand = 0;
  s.st.cycleTime = 0;
  s.st.cycleRuns = 0;
  s.st.cycleEarned = 0;
  s.st.cycleSpent = 0;
  s.phase = 'ready';
  s.phaseT = 0;
  s.run = null;
  s.queued = false;
  s.robotT = 0;
  s.last = null;
  s.lastPushT = -1;
  s.rate = 0;
  s.goldenNext = s.st.time + 30;
  ev(s, { type: 'crunch', gain: g });
  checkFeats(s);
  return g;
}
export function momCostOf(s, id) {
  return B.momCost(id, s.mu[id] | 0);
}
export function canBuyMom(s, id) {
  return s.mom >= momCostOf(s, id);
}
export function buyMom(s, id) {
  if (!canBuyMom(s, id)) return false;
  s.mom -= momCostOf(s, id);
  s.mu[id]++;
  if (id === 'head') {
    s.chain = Math.max(s.chain, B.START_CHAIN + s.mu.head);
    if (s.chain > s.st.maxChain) s.st.maxChain = s.chain;
  }
  ev(s, { type: 'buyMom', id, lv: s.mu[id] });
  checkFeats(s);
  return true;
}

// ---- 해석 계산: 자동 런 1회 기대 수입과 사이클 시간 (오프라인·봇·ETA 가 공유) ----
const durMemo = [];
export function runDuration(n) {
  if (durMemo[n] === undefined) durMemo[n] = runTimes(n)[n];
  return durMemo[n];
}
export function cycleTime(s, pushDelay) {
  return runDuration(s.chain) + B.RESOLVE + B.BLOCK_T + B.RESULT_HOLD + B.restackDur(s.up.restack) + pushDelay + 2.5 * STEP;
}
// Σ_{j<m} r^j
function geo(r, m) {
  if (m <= 0) return 0;
  return (Math.pow(r, Math.min(m, 300 / Math.log10(r))) - 1) / (r - 1);
}
// p: 실시간 충돌마다 PERFECT 확률. 콤보는 상태 분포(DP)로, 크기 보너스는 기대 배율로 계산.
// 프레임 시뮬레이션과 같은 공식(도미노 j 지급 = P0 × r^j × 배율 × 콤보)을 쓴다.
const dpA = new Float64Array(64), dpB = new Float64Array(64);
export function expectedRunPayout(s, p = metroChance(s), withGolden = true) {
  const n = s.chain, r = ratio(s), lr = Math.log10(r);
  const M = payoutMult(s);
  if (!(p > 0)) return Math.min(B.COIN_CAP, B.P0 * M * geo(r, n));
  const nReal = Math.min(n, B.REAL_COUNT);
  const firstReal = n - nReal + 1;
  const warpSum = geo(r, firstReal - 1);
  const steps = Math.min(60, Math.round((B.comboCap(s.up.metro) - 1) / B.COMBO_STEP));
  const fP = (r + B.BOOST_PERFECT) / r;
  let dist = dpA, nd = dpB;
  dist.fill(0);
  dist[0] = 1;
  let total = 0;
  // 앞 런에서 이어진 콤보까지 반영하려고 같은 런을 두 번 돌려 정상 상태 분포에서 시작
  for (let pass = 0; pass < 2; pass++) {
    let ec = 0;
    for (let m = 0; m <= steps; m++) ec += dist[m] * (1 + m * B.COMBO_STEP);
    total = warpSum * ec;
    let boost = 1;
    for (let k = firstReal; k <= n; k++) {
      ec = 0;
      for (let m = 0; m <= steps; m++) ec += dist[m] * (1 + m * B.COMBO_STEP);
      total += Math.pow(10, Math.min(300, (k - 1) * lr)) * ec * boost;
      nd.fill(0);
      for (let m = 0; m <= steps; m++) {
        nd[Math.min(steps, m + 1)] += dist[m] * p;
        nd[0] += dist[m] * (1 - p);
      }
      const tmp = dist; dist = nd; nd = tmp;
      if (k < n) boost *= 1 - p + p * fP;
    }
  }
  total *= B.P0 * M;
  if (withGolden) {
    const meanGap = ((B.GOLD_MIN + B.GOLD_MAX) / 2) * Math.pow(0.85, s.mu.gold);
    const share = Math.min(1, cycleTime(s, B.robotDelay(Math.max(1, s.up.robot))) / meanGap);
    total *= 1 + (B.GOLD_MULT - 1) * p * share;
  }
  return Math.min(B.COIN_CAP, total);
}

export function offlineGain(s, sec) {
  const zero = { coins: 0, runs: 0, sec: 0, eff: B.offlineEff(s.mu.off), cap: B.offlineCap(s.mu.off) };
  if (!(s.up.robot > 0) || !Number.isFinite(sec)) return zero;
  const t = Math.min(Math.max(0, sec), zero.cap);
  if (t < B.OFF_MIN) return zero;
  const cyc = cycleTime(s, B.robotDelay(s.up.robot));
  const pay = expectedRunPayout(s);
  const runs = t / cyc;
  return { ...zero, coins: Math.min(B.COIN_CAP, pay * runs * zero.eff), runs: Math.floor(runs), sec: t };
}
// 외부 보상(보상형 광고 등)으로 코인 지급 — 회계에 포함
export function grantCoins(s, v) {
  addCoins(s, v);
  checkFeats(s);
}
export function applyOffline(s, sec) {
  const g = offlineGain(s, sec);
  if (g.coins > 0) {
    addCoins(s, g.coins);
    s.st.offline += g.sec;
    checkFeats(s);
  }
  return g;
}

// 지금 손으로 플레이할 때의 대략적인 수입 속도 (코인/초): 박자 60% · 빠른 푸시 기준. 출석 선물 크기에 쓴다
export function incomeRate(s) {
  const p = Math.max(0.6, metroChance(s));
  const delay = Math.min(0.8, B.robotDelay(s.up.robot));
  return expectedRunPayout(s, p) / cycleTime(s, delay);
}

// ---- 출석 ----
// key = 현지 날짜 YYYYMMDD (숫자). 시계는 main 이 읽어서 넘긴다 (sim 은 시계를 모름 → 테스트 가능)
export function dayKey(ms) {
  const d = new Date(ms);
  return d.getFullYear() * 10000 + (d.getMonth() + 1) * 100 + d.getDate();
}
export function nextDay(key) {
  const y = Math.floor(key / 10000), m = Math.floor((key % 10000) / 100), d = key % 100;
  return dayKey(new Date(y, m - 1, d + 1, 12).getTime());
}
const validDay = (k) => Number.isInteger(k) && k > 19000101 && k < 99991232;
// 오늘 처음이면 연속 일수를 갱신하고 선물을 준비한다 (돌려주는 값: 선물 받을 연속 일수, 없으면 0)
// 첫 방문 날은 조용히 1일째만 기록 (첫 30초 흐름을 막지 않게). 같은 날·시계 되돌림이면 아무것도 안 함
export function dailyCheck(s, key) {
  const D = s.daily;
  if (!validDay(key)) return 0;
  if (!D.last) {
    D.last = key;
    D.streak = 1;
    D.best = Math.max(D.best, 1);
    return 0;
  }
  if (key <= D.last) return 0;
  D.streak = key === nextDay(D.last) ? Math.min(D.streak + 1, 9999) : 1;
  D.last = key;
  D.best = Math.max(D.best, D.streak);
  D.gift = D.streak;
  checkFeats(s);
  return D.gift;
}
// 선물 크기: (5 + 5 × 연속 일수(최대 7)) 분 동안의 수입, 최소 = 다음 +도미노 가격 × 3
export function dailyGift(s, streak = s.daily.gift) {
  if (!(streak > 0)) return 0;
  const min = B.DAILY_MIN0 + B.DAILY_MIN_STEP * Math.min(streak, B.DAILY_MAX);
  const dc = B.dominoCost(s.chain, ratio(s));
  const floor = Number.isFinite(dc) ? dc * B.DAILY_FLOOR : 0;
  const v = Math.max(floor, incomeRate(s) * 60 * min);
  return Number.isFinite(v) ? Math.min(B.COIN_CAP, v) : 0;
}
export function claimDaily(s, mult = 1) {
  const g = dailyGift(s) * mult;
  s.daily.gift = 0;
  if (!(g > 0)) return 0;
  addCoins(s, g);
  s.st.gifts++;
  checkFeats(s);
  return g;
}

// 다음 목표물까지 예상 시간(초). 수입 속도를 모르면 null
export function etaNext(s, rate = s.rate) {
  const need = needFor(s);
  if (need <= 0) return 0;
  if (!(rate > 0)) return null;
  const r = ratio(s);
  let sum = 0;
  for (let j = 0; j < need && j < 400; j++) sum += B.dominoCost(s.chain + j, r);
  return Math.max(0, sum - s.coins) / rate;
}

// 빅 크런치 추천: 다음 목표까지 stall 초보다 오래 걸리고(또는 모름) 받을 운동량이 지금까지 받은 것의 절반 이상이거나,
// 15분 넘게 걸리는데 15% 이상일 때. HUD 안내와 봇이 같은 기준을 쓴다 (봇 = '안내를 따르는 사람')
export function crunchAdvice(s, rate = s.rate, stall = B.ADVISE_STALL) {
  if (!crunchUnlocked(s)) return false;
  const g = crunchGain(s);
  if (g < B.ADVISE_MIN_GAIN || g < B.ADVISE_LONG_SHARE * s.momTotal) return false;
  const eta = etaNext(s, rate);
  if (eta == null) return true;
  return (eta > stall && g >= B.ADVISE_SHARE * s.momTotal) || eta > B.ADVISE_LONG;
}

// ---- 저장 ----
const PERSIST = ['v', 'seed', 'rng', 'coins', 'chain', 'mat', 'up', 'targetIdx', 'atlas', 'mom', 'momTotal', 'mu',
  'crunches', 'combo', 'streak', 'hand', 'cycleBest', 'best', 'goldenNext', 'boostUntil', 'rate', 'feats', 'daily', 'st', 'flags'];
export function serialize(s) {
  const o = {};
  for (const k of PERSIST) o[k] = s[k];
  return JSON.parse(JSON.stringify(o));
}
function num(v, d, lo = -Infinity, hi = Infinity) {
  return typeof v === 'number' && Number.isFinite(v) ? Math.min(hi, Math.max(lo, v)) : d;
}
function int(v, d, lo, hi) {
  return Math.floor(num(v, d, lo, hi));
}
// 손상·구버전 저장도 받아서 정상 상태로 만든다 (실패하면 새 게임)
export function deserialize(o, seed = 1) {
  const s = newState(seed);
  if (!o || typeof o !== 'object') return s;
  if (o.v === 1) o = migrate1(o);
  s.seed = int(o.seed, s.seed, 0, 4294967295);
  s.rng = int(o.rng, s.rng, 0, 4294967295) || 1;
  s.coins = num(o.coins, 0, 0, B.COIN_CAP);
  s.mu.amp = int(o.mu?.amp, 0, 0, B.AMP_MAX);
  s.mu.head = int(o.mu?.head, 0, 0, 99);
  s.mu.gold = int(o.mu?.gold, 0, 0, 99);
  s.mu.off = int(o.mu?.off, 0, 0, 99);
  s.chain = int(o.chain, B.START_CHAIN + s.mu.head, B.START_CHAIN, 5000);
  s.mat = int(o.mat, 0, 0, B.UPGRADES.find((u) => u.id === 'mat').max);
  for (const id of ['restack', 'robot', 'metro']) s.up[id] = int(o.up?.[id], 0, 0, B.UPGRADES.find((u) => u.id === id).max);
  s.targetIdx = int(o.targetIdx, 0, 0, 1e6);
  s.atlas = Math.max(int(o.atlas, 0, 0, 1e6), s.targetIdx);
  s.mom = num(o.mom, 0, 0, 1e15);
  s.momTotal = Math.max(num(o.momTotal, 0, 0, 1e15), s.mom);
  s.crunches = int(o.crunches, 0, 0, 1e9);
  s.combo = num(o.combo, 1, 1, B.comboCap(s.up.metro));
  s.streak = int(o.streak, 0, 0, 1e9);
  s.cycleBest = num(o.cycleBest, NONE, NONE, 1e6);
  s.best = Math.max(num(o.best, NONE, NONE, 1e6), s.cycleBest);
  s.rate = num(o.rate, 0, 0, B.COIN_CAP);
  const st = o.st && typeof o.st === 'object' ? o.st : {};
  for (const k of Object.keys(s.st)) s.st[k] = num(st[k], s.st[k], 0, k === 'maxCombo' ? 99 : B.COIN_CAP);
  s.st.maxCombo = Math.max(1, s.st.maxCombo);
  s.goldenNext = num(o.goldenNext, s.st.time + 40, 0, 1e15);
  s.boostUntil = num(o.boostUntil, 0, 0, 1e15);
  if (o.flags && typeof o.flags === 'object') for (const k of Object.keys(o.flags)) if (typeof o.flags[k] === 'number') s.flags[k] = o.flags[k];
  // v3: 직접 탭 연속 · 업적 · 출석 (없으면 기본값). 지난 기록에서 알 수 있는 최댓값은 채운다
  s.hand = int(o.hand, 0, 0, 1e9);
  s.st.maxHand = Math.max(s.st.maxHand, s.hand);
  s.st.maxChain = Math.max(s.st.maxChain, s.chain);
  s.st.maxMat = Math.max(s.st.maxMat, s.mat);
  if (o.feats && typeof o.feats === 'object' && !Array.isArray(o.feats)) {
    // 저장된 순서(= 달성 순서)를 유지한다 (같은 상태 = 같은 해시)
    for (const id of Object.keys(o.feats)) {
      const v = o.feats[id];
      if (FEAT_SET.has(id) && typeof v === 'number' && Number.isFinite(v)) s.feats[id] = Math.max(0, Math.round(v));
    }
  }
  const d = o.daily && typeof o.daily === 'object' ? o.daily : {};
  s.daily.last = validDay(d.last) ? d.last : 0;
  s.daily.streak = s.daily.last ? int(d.streak, 1, 1, 9999) : 0;
  s.daily.best = Math.max(int(d.best, 0, 0, 9999), s.daily.streak);
  s.daily.gift = int(d.gift, 0, 0, 9999);
  s.fb = featBonus(s);
  return s;
}
// v1: 재질 이름 문자열 + 업그레이드 평면 필드였다고 가정한 예전 형식
function migrate1(o) {
  const MATS = ['wood', 'ivory', 'jade', 'ruby', 'gold', 'obsidian', 'crystal', 'star'];
  return {
    ...o,
    v: 2,
    mat: typeof o.material === 'string' ? Math.max(0, MATS.indexOf(o.material)) : o.mat,
    up: o.up || { restack: o.restack, robot: o.robot, metro: o.metro },
    mu: o.mu || { amp: o.amp, head: o.head, gold: o.gold, off: o.off },
  };
}

// 같은 시드 = 같은 상태 확인용 해시 (FNV-1a)
export function hashState(s) {
  const str = JSON.stringify(serialize(s));
  let h = 0x811c9dc5;
  for (let i = 0; i < str.length; i++) {
    h ^= str.charCodeAt(i);
    h = Math.imul(h, 0x01000193) >>> 0;
  }
  return h.toString(16);
}

// ================= 봇 (autoplay·테스트·밸런스 리포트) =================
// idle: 박자 탭 0%, 느린 푸시 · casual: 60% · active: 90%. 런이 끝날 때마다 탐욕적 ROI 구매, 정체되면 크런치.
export const BOT_KINDS = {
  idle: { acc: 0, pushDelay: 3, stall: 120 },
  casual: { acc: 0.6, pushDelay: 0.6, stall: 90 },
  active: { acc: 0.9, pushDelay: 0.3, stall: 75 },
};

export function makeBot(kind = 'active', seed = 1, over = {}) {
  const cfg = { ...(BOT_KINDS[kind] || BOT_KINDS.active), ...over };
  const bot = { kind, cfg, rs: { rng: (seed * 7919 + 13) >>> 0 || 1 }, runRef: null, taps: [], ti: 0, shopped: -1, log: [] };
  bot.input = (s) => botInput(bot, s);
  bot.manage = (s) => botManage(bot, s);
  return bot;
}

function botInput(bot, s) {
  const { acc, pushDelay } = bot.cfg;
  if (s.phase === 'ready') {
    const robot = B.robotDelay(s.up.robot);
    if (robot <= pushDelay) return null;
    return s.phaseT + STEP >= pushDelay ? { tap: true } : null;
  }
  if (s.phase !== 'fall') return null;
  const R = s.run;
  if (bot.runRef !== R) {
    bot.runRef = R;
    bot.taps = [];
    bot.ti = 0;
    if (acc > 0) {
      for (let k = R.firstReal; k <= R.n; k++) {
        const u = rand(bot.rs);
        let off = null;
        if (u < acc) off = (rand(bot.rs) * 2 - 1) * 0.06;
        else if (u < acc + (1 - acc) * 0.45) off = (rand(bot.rs) < 0.5 ? -1 : 1) * (0.11 + rand(bot.rs) * 0.06);
        if (off != null) bot.taps.push(R.t[k] + off);
      }
      bot.taps.sort((a, b) => a - b);
    }
  }
  if (bot.ti < bot.taps.length && bot.taps[bot.ti] <= R.runT + STEP) {
    return { tap: true, tapAt: bot.taps[bot.ti++] };
  }
  return null;
}

// 봇의 기대 수입 속도 (코인/초)
function botRate(s, cfg) {
  const p = Math.max(cfg.acc, metroChance(s));
  const delay = Math.min(cfg.pushDelay, B.robotDelay(s.up.robot));
  return expectedRunPayout(s, p) / cycleTime(s, delay);
}

function withTemp(s, fn, mut) {
  const save = { chain: s.chain, mat: s.mat, restack: s.up.restack, robot: s.up.robot, metro: s.up.metro };
  mut();
  const v = fn();
  s.chain = save.chain; s.mat = save.mat; s.up.restack = save.restack; s.up.robot = save.robot; s.up.metro = save.metro;
  return v;
}

export function botPick(s, cfg) {
  const base = botRate(s, cfg);
  let best = null, bestScore = Infinity;
  for (const id of UPGRADE_IDS) {
    if (!isUnlocked(s, id) || isMaxed(s, id)) continue;
    const cost = costOf(s, id);
    if (!Number.isFinite(cost)) continue;
    let gain = withTemp(s, () => botRate(s, cfg), () => {
      if (id === 'domino') s.chain++;
      else if (id === 'mat') s.mat++;
      else s.up[id]++;
    }) - base;
    if (id === 'domino' && needFor(s) === 1) {
      // 다음 목표물에 닿게 해 주는 도미노는 보너스까지 계산
      const T = nextTarget(s);
      gain += (B.TUNE.TARGET_BONUS * B.P0 * (T.h / B.H0) * payoutMult(s)) / 25;
    }
    // 사람처럼: 로봇 손가락 1단계는 체인 9개쯤이면 산다
    if (id === 'robot' && s.up.robot === 0 && s.chain >= 9) gain = Math.max(gain, base * 0.6);
    if (!(gain > 0)) continue;
    const wait = Math.max(0, cost - s.coins) / Math.max(base, 1e-9);
    const score = wait + cost / gain;
    if (score < bestScore) { bestScore = score; best = id; }
  }
  return best;
}

function botManage(bot, s) {
  if (s.phase !== 'result' && !(s.phase === 'ready' && s.st.runs === 0)) return;
  if (bot.shopped === s.st.runs) return;
  bot.shopped = s.st.runs;
  // 크런치: HUD 의 '빅 크런치 추천'과 같은 기준 (봇마다 기다리는 시간만 다름)
  if (s.phase === 'result' && crunchAdvice(s, botRate(s, bot.cfg), bot.cfg.stall)) {
    const g = crunchGain(s);
    const t = s.st.time;
    crunch(s);
    botSpendMomentum(s);
    bot.log.push({ t, type: 'crunch', gain: g, amp: s.mu.amp });
    return;
  }
  for (let guard = 0; guard < 300; guard++) {
    const id = botPick(s, bot.cfg);
    if (!id || !buy(s, id)) break;
  }
}

export function botSpendMomentum(s) {
  for (let guard = 0; guard < 500; guard++) {
    const a = momCostOf(s, 'amp');
    if (s.mu.amp < B.AMP_MAX && s.mom >= a) { buyMom(s, 'amp'); continue; }
    if (s.mu.head < 2 + (s.mu.amp >> 1) && canBuyMom(s, 'head') && momCostOf(s, 'head') <= a * 0.7) { buyMom(s, 'head'); continue; }
    if (s.mu.off < 1 + Math.floor(s.mu.amp / 6) && canBuyMom(s, 'off') && momCostOf(s, 'off') <= a * 0.7) { buyMom(s, 'off'); continue; }
    if (s.mu.gold < Math.floor(s.mu.amp / 5) && canBuyMom(s, 'gold') && momCostOf(s, 'gold') <= a * 0.7) { buyMom(s, 'gold'); continue; }
    break;
  }
}

// 봇으로 N초 진행 (?warp=N, 테스트). onStep(s) 로 관찰 가능
export function runBot(s, bot, seconds, onStep) {
  const steps = Math.round(seconds / STEP);
  for (let i = 0; i < steps; i++) {
    bot.manage(s);
    step(s, bot.input(s));
    if (onStep) onStep(s);
    s.events.length = 0;
  }
  return s;
}
