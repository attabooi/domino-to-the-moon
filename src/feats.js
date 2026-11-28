// 달까지 도미노 — 업적 (DOM 없음 → Node 테스트)
// 하나 달성할 때마다 모든 수입이 영구히 +2% / +5% / +10% (빅 크런치해도 남음).
// 첫 몇 개는 첫 1~5분 안에 열려서 박자·로봇·재질 같은 핵심을 자연스럽게 가르치고,
// 뒤쪽은 달·태양·우주, 출석·자리 비움처럼 '다시 올 이유'가 된다.
// 이름·설명 문자열은 i18n.js 의 feat.<id> / feat.<id>.d
import { TARGETS } from './scale.js';
import { AMP_MAX, FEAT_BONUS } from './balance.js';

// 이 목표물까지 도감에 들어가면 atlas ≥ 이 값
const upTo = (id) => TARGETS.findIndex((t) => t.id === id) + 1;
const lg = (v) => (v > 0 ? Math.log10(v) : -1);

// icon: 'i-*' = index.html 의 SVG 심볼, 't:<목표물 id>' = 도감 그림
// val(s) ≥ goal 이면 달성. fmt: 진행 표시 방식 (n 개수 · size 로그 크기 · coin 로그 코인 · x 배율 · amp 증폭률 레벨 · time 초)
export const FEATS = [
  // ---- 첫 몇 분 (등급 1) ----
  { id: 'beat', tier: 1, icon: 'i-beat', goal: 1, val: (s) => s.st.handP },
  { id: 'robot', tier: 1, icon: 'i-robot', goal: 1, val: (s) => Math.min(1, s.up.robot + s.crunches) },
  { id: 'chain10', tier: 1, icon: 'i-domino', goal: 10, val: (s) => s.st.maxChain },
  { id: 'person', tier: 1, icon: 'i-ruler', goal: Math.log10(1.7), val: (s) => s.best, fmt: 'size' },
  { id: 'streak10', tier: 1, icon: 'i-beat', goal: 10, val: (s) => s.st.maxHand },
  { id: 'mat', tier: 1, icon: 'i-mat', goal: 1, val: (s) => s.st.maxMat },
  { id: 'combo', tier: 1, icon: 'i-beat', goal: 2, val: (s) => s.st.maxCombo, fmt: 'x' },
  // ---- 첫 세션 (등급 2) ----
  { id: 'golden', tier: 2, icon: 'i-gold', goal: 1, val: (s) => s.st.goldenHit },
  { id: 'atlas10', tier: 2, icon: 'i-atlas', goal: 10, val: (s) => s.atlas },
  { id: 'km', tier: 2, icon: 't:hill', goal: 3, val: (s) => s.best, fmt: 'size' },
  { id: 'crunch', tier: 2, icon: 'i-crunch', goal: 1, val: (s) => s.crunches },
  { id: 'away', tier: 2, icon: 'i-off', goal: 60, val: (s) => s.st.offline, fmt: 'time' },
  { id: 'chain25', tier: 2, icon: 'i-domino', goal: 25, val: (s) => s.st.maxChain },
  { id: 'streak25', tier: 2, icon: 'i-beat', goal: 25, val: (s) => s.st.maxHand },
  { id: 'goldmat', tier: 2, icon: 'i-mat', goal: 4, val: (s) => s.st.maxMat },
  { id: 'moon', tier: 3, icon: 't:moon', goal: upTo('moon'), val: (s) => s.atlas },
  { id: 'amp18', tier: 2, icon: 'i-amp', goal: 15, val: (s) => s.mu.amp, fmt: 'amp' },
  { id: 'daily3', tier: 2, icon: 'i-cal', goal: 3, val: (s) => s.daily.best },
  { id: 'rich', tier: 2, icon: 'i-coin', goal: 12, val: (s) => lg(s.st.earned), fmt: 'coin' },
  { id: 'away8', tier: 2, icon: 'i-off', goal: 8 * 3600, val: (s) => s.st.offline, fmt: 'time' },
  // ---- 긴 목표 (등급 3 위주) ----
  { id: 'sun', tier: 3, icon: 't:sun', goal: upTo('sun'), val: (s) => s.atlas },
  { id: 'streak50', tier: 3, icon: 'i-beat', goal: 50, val: (s) => s.st.maxHand },
  { id: 'chain50', tier: 2, icon: 'i-domino', goal: 50, val: (s) => s.st.maxChain },
  { id: 'runs', tier: 2, icon: 'i-restack', goal: 1000, val: (s) => s.st.runs },
  { id: 'amp2', tier: 3, icon: 'i-amp', goal: AMP_MAX, val: (s) => s.mu.amp, fmt: 'amp' },
  { id: 'galaxy', tier: 3, icon: 't:galaxy', goal: upTo('galaxy'), val: (s) => s.atlas },
  { id: 'daily7', tier: 3, icon: 'i-cal', goal: 7, val: (s) => s.daily.best },
  { id: 'universe', tier: 3, icon: 't:universe', goal: upTo('universe'), val: (s) => s.atlas },
  { id: 'chain100', tier: 3, icon: 'i-domino', goal: 100, val: (s) => s.st.maxChain },
  { id: 'multi', tier: 3, icon: 't:universe', goal: TARGETS.length + 1, val: (s) => s.atlas },
];
export const FEAT_IDS = FEATS.map((f) => f.id);
const byId = new Map(FEATS.map((f) => [f.id, f]));
export const featById = (id) => byId.get(id);
export const featReward = (f) => FEAT_BONUS[f.tier] || 0;
export const FEAT_TOTAL = FEATS.reduce((a, f) => a + featReward(f), 0);

// 달성한 업적들의 수입 보너스 합 (0.38 = +38%)
export function featBonus(s) {
  let b = 0;
  for (const id in s.feats) {
    const f = byId.get(id);
    if (f) b += featReward(f);
  }
  return Math.round(b * 1000) / 1000;
}
export function featCount(s) {
  let n = 0;
  for (const id in s.feats) if (byId.has(id)) n++;
  return n;
}
export function featDone(s, f) {
  return s.feats[f.id] != null;
}
// 진행도 0~1 (진행 바). 로그 값(크기·코인)은 시작점에서부터의 비율
export function featProgress(s, f) {
  if (featDone(s, f)) return 1;
  const v = f.val(s);
  if (!Number.isFinite(v)) return 0;
  if (f.fmt === 'size') return clamp01((v + 2.3) / (f.goal + 2.3)); // 5mm(-2.3) 부터
  if (f.fmt === 'coin') return clamp01(v / f.goal);
  if (f.fmt === 'x') return clamp01((v - 1) / (f.goal - 1));
  return clamp01(v / f.goal);
}
function clamp01(v) {
  return v < 0 ? 0 : v > 1 ? 1 : v;
}

// 새로 만족한 업적을 기록하고 목록을 돌려준다 (sim 이 이벤트로 알림)
export function unlockFeats(s) {
  let got = null;
  for (const f of FEATS) {
    if (s.feats[f.id] != null) continue;
    const v = f.val(s);
    if (v >= f.goal - 1e-9) {
      s.feats[f.id] = Math.round(s.st.time);
      (got || (got = [])).push(f);
    }
  }
  return got;
}
