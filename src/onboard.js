// 달까지 도미노 — 첫 판 안내 (DOM 없음 → Node 테스트)
// 화면 위 짧은 배너 한 줄만 쓴다 (긴 튜토리얼 없음). 한 번 본 안내는 s.flags 에 남아 다시 나오지 않는다.
// 배너는 pointer-events 가 없어서 탭을 가로채지 않고, 자동 플레이(?autoplay)에서는 아무것도 띄우지 않는다.
import { canBuy, crunchUnlocked } from './sim.js';
import { featCount } from './feats.js';

const RHYTHM_RUNS = 8; // 박자 안내는 런 2~7 동안만 (그 뒤엔 '아깝다' 넛지만)

// 화면 쪽 안내 상태 (저장 안 함)
export function newHints() {
  return { key: null, until: 0, nudgeUntil: 0, toast: null };
}

// 한 번만 보여 주는 안내: flags 에 기록하고 ms 동안 띄운다
function once(s, h, now, flag, key, ms) {
  s.flags[flag] = 1;
  h.until = now + ms;
  return key;
}

// 지금 띄울 배너 키 (없으면 null). now = ms. h.toast 에 같이 띄울 토스트 키가 담길 수 있다
export function pickHint(s, h, now, autoplay = false) {
  h.toast = null;
  if (autoplay) return (h.key = null);
  const f = s.flags;
  const calm = s.phase !== 'fall'; // 런 도중엔 새 안내를 시작하지 않는다 (박자에 집중)
  let key = null;
  if (now < h.nudgeUntil) key = 'banner.nearBeat';
  else if (!f.pushed) key = 'banner.hook';
  else if (calm && s.st.runs >= 1 && !f.bought && canBuy(s, 'domino')) key = 'banner.buy';
  else if (!f.perfect && s.st.runs >= 2 && s.st.runs < RHYTHM_RUNS && (s.phase === 'fall' || s.phase === 'ready')) key = 'banner.rhythm';
  else if (f.perfect === 1 && !f.rhythm2) key = once(s, h, now, 'rhythm2', 'banner.rhythm2', 3500);
  else if (now < h.until) key = h.key;
  else if (!calm) key = null;
  else if (!f.hintRobot && s.up.robot === 0 && canBuy(s, 'robot')) key = once(s, h, now, 'hintRobot', 'banner.robot', 4000);
  else if (!f.hintAway && s.up.robot > 0) key = once(s, h, now, 'hintAway', 'banner.away', 4500);
  else if (!f.hintMat && s.mat === 0 && canBuy(s, 'mat')) key = once(s, h, now, 'hintMat', 'banner.mat', 4000);
  else if (!f.hintFeat && featCount(s) >= 2) key = once(s, h, now, 'hintFeat', 'banner.feat', 4500);
  else if (!f.hintCrunch && crunchUnlocked(s)) {
    key = once(s, h, now, 'hintCrunch', 'banner.crunch', 5000);
    h.toast = 'toast.crunchUnlocked';
  } else if (!f.hintAmp && s.crunches >= 1) key = once(s, h, now, 'hintAmp', 'banner.amp', 4500);
  h.key = key;
  return key;
}

// 런이 끝났는데 아깝게 못 넘겼고, 박자를 다 맞췄으면 넘어갔을 때 → '아깝다' 넛지 (간격은 점점 길게)
export function nearBeat(e) {
  return !e.toppled && e.gapLog > 0 && e.gapLog <= e.maxBoostLog - e.boostLog + 1e-9;
}
