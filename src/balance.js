// 달까지 도미노 — 경제·타이밍 상수와 공식 (DOM 없음).
// 숫자는 전부 여기서만 바꾼다. tools/balance-report.mjs 의 봇 시간표로 튜닝한다.

// ---- 크기 ----
export const H0 = 0.005; // 첫 도미노 높이 (m) = 5mm
export const LOG_H0 = Math.log10(H0);
export const BASE_RATIO = 1.5; // 도미노는 1.5배 큰 도미노를 넘어뜨린다
export const AMP_STEP = 0.02; // 운동량 '증폭률' 레벨당 +0.02 → 25레벨이면 2.0
export const AMP_MAX = 25;
export const START_CHAIN = 3;

// ---- 런 타이밍 (초) ----
// 앞부분은 워프(빨리감기), 마지막 REAL_COUNT 개 충돌만 실시간이고 박자 판정을 받는다.
export const REAL_COUNT = 12;
export const REAL_DT0 = 0.3; // 실시간 구간 첫 간격
export const REAL_DT1 = 0.44; // 마지막 간격 (거대할수록 묵직하게 느려짐)
export const WARP_DECAY = 0.6; // 워프 구간 양 끝에서 간격이 줄어드는 비율
export const WARP_MIN = 0.022; // 워프 최소 간격
export const RESOLVE = 0.2; // 마지막 충돌 후 목표물 판정까지 (마지막 박자 판정창)
export const TOPPLE_T = 1.15; // 목표물 쓰러짐 연출
export const BLOCK_T = 0.7; // 못 넘겼을 때 연출
export const RESULT_HOLD = 0.3; // 결과 카드 뜬 뒤 재정렬 시작까지
export const RESTACK_BASE = 1.1; // 재정렬 시간 (빠른 재정렬 업그레이드로 줄어듦)
export const RESTACK_F = 0.78;
export const ROBOT_D0 = 1.6; // 로봇 손가락 1레벨 자동 푸시 대기
export const ROBOT_F = 0.7;

// ---- 박자 판정 (모바일 터치·오디오 지연을 고려해 넉넉하게) ----
export const PERFECT_W = 0.11; // ±110ms
export const GOOD_W = 0.18; // ±180ms (이웃 충돌 판정창이 겹치지 않게)
export const GUARD_W = 0.22; // 이 밖에서 친 탭은 MISS (연타 방지, 콤보 리셋)
export const LATENCY = 0.035; // 화면 표시·입력 처리 지연 보정 (사람 입력만)
export const COMBO_STEP = 0.1; // PERFECT 마다 코인 배율 +0.1
export const COMBO_CAP = 2; // 기본 상한 ×2
export const COMBO_CAP_METRO = 0.125; // 메트로놈 레벨당 상한 +0.125 (8레벨 → ×3)
export const BOOST_PERFECT = 0.05; // PERFECT: 다음 도미노가 ×1.5 대신 ×1.55
export const BOOST_GOOD = 0.02;

// ---- 경제 ----
export const P0 = 2; // 첫 도미노(5mm) 하나가 주는 코인
export const C0 = 5; // 첫 '+도미노' 가격
// 튜닝 노브 (봇 리포트·테스트가 바꿔 볼 수 있게 객체 하나에 모음)
export const TUNE = {
  // +도미노 비용 증가율 g = r × q (증폭률과 연동). q 는 체인 COST_N0~COST_N1 개 사이에서 COST_Q → COST_Q2 로 부드럽게 오른다
  // → 첫 세션(달까지)은 빠르게, 우주 끝까지의 긴 꼬리는 그대로
  COST_Q: 1.315, // 2단계: 업적 보너스(+최대 119%)만큼 느리게 (1.3 → 1.315)
  COST_Q2: 1.37, // (1.33 → 1.37) 후반: 빅 크런치 추천(15분+ 기준)을 따르면 크런치가 잦아져서 그만큼 비싸게
  COST_N0: 25,
  COST_N1: 60,
  MAT_BASE: 150, // 재질 1단계 가격
  MAT_G: 100, // 재질 단계마다 가격 × (MAT_G2^(k(k-1)/2) 가 더 붙어 높은 단계일수록 가파름)
  MAT_G2: 1.12,
  TARGET_BONUS: 3, // 목표물 보너스 = 목표물 크기의 도미노 하나 값 × 이 값
  MOM_K: 1, // 운동량 = floor(K × (log10(최대 크기 m) + 1)^2)
  AMP_BASE: 1, // 증폭률 가격 = AMP_BASE × AMP_G^L + AMP_B2 × AMP_G2^L (앞 레벨은 싸고 뒤 레벨은 가파르게)
  AMP_G: 1.12,
  AMP_B2: 0.015,
  AMP_G2: 1.65,
};
export const MILESTONE_EVERY = 10; // 체인 10개마다 전체 지급 ×2
export const MILESTONE_MULT = 2;
export const MAT_MULT = 2; // 재질 한 단계 = 지급 ×2
export const GOLD_MULT = 7; // 황금 도미노 충돌에 탭하면 이번 런 ×7
export const GOLD_MIN = 45;
export const GOLD_MAX = 90;
export const MOM_BONUS = 0.02; // 남은 운동량 1개당 수입 +2%
export const COIN_CAP = 1e300; // 표기·계산 가드

// 코인 업그레이드 (id 순서 = 키보드 1~5)
export const UPGRADES = [
  { id: 'domino', max: Infinity },
  { id: 'mat', max: 40, tune: 'MAT' }, // 0~7 은 이름 있는 재질, 그 뒤는 '별빛 ★n'
  { id: 'restack', max: 6, base: 30, growth: 5 },
  { id: 'robot', max: 6, base: 90, growth: 7 },
  { id: 'metro', max: 8, base: 2e4, growth: 9, needsCrunch: true },
];
export const METRO_P = 0.1; // 메트로놈 레벨당 자동 PERFECT 확률 +10%

// ---- 빅 크런치 / 운동량 ----
export const CRUNCH_MIN_LOG = 3; // 마지막 도미노가 1km(10^3 m) 이상이면 해금
export const MOM_UPGRADES = [
  { id: 'amp', max: AMP_MAX, tune: 'AMP' },
  { id: 'head', max: 12, base: 3, step: 2 },
  { id: 'gold', max: 5, base: 4, growth: 2 },
  { id: 'off', max: 4, base: 4, growth: 2 },
];

// ---- 오프라인 ----
export const OFF_EFF0 = 0.5; // 효율 50% → 레벨당 +12.5%
export const OFF_EFF_STEP = 0.125;
export const OFF_CAP0 = 8 * 3600; // 한도 8시간 → 레벨당 +2시간
export const OFF_CAP_STEP = 2 * 3600;
export const OFF_MIN = 60; // 1분 미만 자리비움은 무시

// ---- 업적 (영구 보너스: 빅 크런치해도 남음) ----
export const FEAT_BONUS = [0, 0.01, 0.03, 0.08]; // 등급 1·2·3 → 모든 수입 +1% · +3% · +8% (더하기로 쌓임, 30개 합 +119%)

// ---- 출석 (하루 첫 방문 선물) ----
// 둘째 날부터: (5 + 5 × 연속 일수, 최대 7일) 분 동안의 수입. 첫날은 선물 없음(첫 30초 흐름을 막지 않게)
export const DAILY_MIN0 = 5;
export const DAILY_MIN_STEP = 5;
export const DAILY_MAX = 7;
export const DAILY_FLOOR = 3; // 최소 = 다음 +도미노 가격 × 3

// ---- 빅 크런치 추천 (HUD·봇 공통): 다음 목표까지 이 시간(초)보다 오래 걸리고 운동량이 충분하면 ----
export const ADVISE_STALL = 120;
export const ADVISE_MIN_GAIN = 10;
export const ADVISE_SHARE = 0.5; // 지금까지 받은 운동량의 절반 이상을 새로 받을 때
// 다음 목표까지 아주 오래(15분+) 걸리면 기준을 낮춘다 (후반에 'ETA 수천 시간'인데 추천이 안 뜨는 일 방지)
export const ADVISE_LONG = 900;
export const ADVISE_LONG_SHARE = 0.15;

// ---- 공식 ----
export function ratioOf(ampLv) {
  return BASE_RATIO + AMP_STEP * Math.min(AMP_MAX, ampLv | 0);
}

// 체인 k 번째 도미노의 비용 증가율 q(k) (smoothstep)
function costQ(k) {
  const u = Math.min(1, Math.max(0, (k - TUNE.COST_N0) / (TUNE.COST_N1 - TUNE.COST_N0)));
  return TUNE.COST_Q + (TUNE.COST_Q2 - TUNE.COST_Q) * u * u * (3 - 2 * u);
}
// Σ log10 q 누적표 (TUNE 이 바뀌면 다시 만든다: 밸런스 실험용)
const qKey = [0, 0, 0, 0];
let qCum = [0];
function qLogSum(n) {
  if (qKey[0] !== TUNE.COST_Q || qKey[1] !== TUNE.COST_Q2 || qKey[2] !== TUNE.COST_N0 || qKey[3] !== TUNE.COST_N1) {
    qKey[0] = TUNE.COST_Q;
    qKey[1] = TUNE.COST_Q2;
    qKey[2] = TUNE.COST_N0;
    qKey[3] = TUNE.COST_N1;
    qCum = [0];
  }
  while (qCum.length <= n) {
    const m = qCum.length;
    qCum.push(qCum[m - 1] + Math.log10(costQ(START_CHAIN + m)));
  }
  return qCum[n];
}
// 다음 '+도미노' 가격: C0 × Π (r × q(k))
export function dominoCost(chain, r) {
  const n = Math.min(5000, Math.max(0, chain - START_CHAIN));
  const l = n * Math.log10(r) + qLogSum(n);
  return l + Math.log10(C0) > 308 ? Infinity : C0 * Math.pow(10, l);
}

export function upgradeCost(id, lv) {
  const u = UPGRADES.find((x) => x.id === id);
  if (!u || u.id === 'domino') return Infinity;
  if (lv >= u.max) return Infinity;
  if (u.id === 'mat') return TUNE.MAT_BASE * Math.pow(TUNE.MAT_G, lv) * Math.pow(TUNE.MAT_G2, (lv * (lv - 1)) / 2);
  return u.base * Math.pow(u.growth, lv);
}

export function momCost(id, lv) {
  const u = MOM_UPGRADES.find((x) => x.id === id);
  if (!u || lv >= u.max) return Infinity;
  if (u.step) return u.base + u.step * lv;
  if (u.id === 'amp') return Math.max(1, Math.round(TUNE.AMP_BASE * Math.pow(TUNE.AMP_G, lv) + TUNE.AMP_B2 * Math.pow(TUNE.AMP_G2, lv)));
  return Math.ceil(u.base * Math.pow(u.growth, lv));
}

export function milestoneMult(chain) {
  return Math.pow(MILESTONE_MULT, Math.floor(chain / MILESTONE_EVERY));
}

export function restackDur(lv) {
  return RESTACK_BASE * Math.pow(RESTACK_F, lv);
}

export function robotDelay(lv) {
  return lv > 0 ? ROBOT_D0 * Math.pow(ROBOT_F, lv - 1) : Infinity;
}

export function comboCap(metroLv) {
  return COMBO_CAP + COMBO_CAP_METRO * metroLv;
}

export function momentumGain(bestLog) {
  if (!(bestLog >= CRUNCH_MIN_LOG)) return 0;
  return Math.floor(TUNE.MOM_K * Math.pow(bestLog + 1, 2));
}

export function offlineEff(offLv) {
  return Math.min(1, OFF_EFF0 + OFF_EFF_STEP * offLv);
}

export function offlineCap(offLv) {
  return OFF_CAP0 + OFF_CAP_STEP * offLv;
}

export function goldenInterval(goldLv, u) {
  return (GOLD_MIN + (GOLD_MAX - GOLD_MIN) * u) * Math.pow(0.85, goldLv);
}
