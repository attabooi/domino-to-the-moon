// 달까지 도미노 — 효과음과 배경 음악: WebAudio 실시간 합성 (음원 파일 없음)
// 충돌음 = 재질마다 다른 음색(나무 우드블록 · 비취 유리 · 금 금속 · 별빛 반짝임 …). 도미노 번호를 펜타토닉 하강 음계에 매핑 → 매 런이 짧은 멜로디.
// 배경 음악 = 패드 + 마림바/종 아르페지오 + 베이스 + 가벼운 타악기. 구간(책상·하늘·우주)마다 편곡이 바뀌고, 박자 구간에선 작아진다.
let ac = null;
let master = null;
let musBus = null;
let muted = false;
let noise = null;
const last = {};
const MASTER = 0.55;

export function initAudio() {
  if (ac) {
    if (ac.state === 'suspended') ac.resume().catch(() => {});
    return;
  }
  const AC = window.AudioContext || window.webkitAudioContext;
  if (!AC) return;
  try {
    ac = new AC();
  } catch {
    ac = null;
    return;
  }
  const comp = ac.createDynamicsCompressor();
  comp.threshold.value = -16;
  comp.ratio.value = 4;
  master = ac.createGain();
  master.gain.value = muted ? 0 : MASTER;
  master.connect(comp);
  comp.connect(ac.destination);
  const len = Math.floor(ac.sampleRate * 1);
  noise = ac.createBuffer(1, len, ac.sampleRate);
  const d = noise.getChannelData(0);
  for (let i = 0; i < len; i++) d[i] = Math.random() * 2 - 1;
}
export function setMuted(m) {
  muted = !!m;
  if (master) master.gain.setTargetAtTime(muted ? 0 : MASTER, ac.currentTime, 0.02);
}
export function isMuted() {
  return muted;
}
export function suspendAudio() {
  if (ac && ac.state === 'running') ac.suspend().catch(() => {});
}
export function resumeAudio() {
  if (ac && ac.state === 'suspended') ac.resume().catch(() => {});
}
function ok(name, gap) {
  if (!ac || muted || ac.state !== 'running') return false;
  const now = ac.currentTime;
  if (gap && last[name] && now - last[name] < gap) return false;
  last[name] = now;
  return true;
}

function osc(type, f0, f1, t, dur, vol, dest = master, attack = 0.004) {
  const o = ac.createOscillator();
  const g = ac.createGain();
  o.type = type;
  o.frequency.setValueAtTime(f0, t);
  if (f1 !== f0) o.frequency.exponentialRampToValueAtTime(Math.max(20, f1), t + Math.min(dur, 0.6));
  g.gain.setValueAtTime(0.0001, t);
  g.gain.exponentialRampToValueAtTime(vol, t + attack);
  g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  o.connect(g);
  g.connect(dest);
  o.start(t);
  o.stop(t + dur + 0.02);
}
function burst(t, dur, vol, type, f0, f1, q = 1, dest = master) {
  const src = ac.createBufferSource();
  src.buffer = noise;
  const flt = ac.createBiquadFilter();
  flt.type = type;
  flt.Q.value = q;
  flt.frequency.setValueAtTime(f0, t);
  if (f1 !== f0) flt.frequency.exponentialRampToValueAtTime(Math.max(30, f1), t + dur);
  const g = ac.createGain();
  g.gain.setValueAtTime(vol, t);
  g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  src.connect(flt);
  flt.connect(g);
  g.connect(dest);
  src.start(t, Math.random() * 0.5);
  src.stop(t + dur + 0.02);
}
const midi = (m) => 440 * Math.pow(2, (m - 69) / 12);
// 실시간 구간 12음: 펜타토닉 하강 (C6 → A3)
const SCALE = [84, 81, 79, 76, 74, 72, 69, 67, 64, 62, 60, 57];

// 재질별 충돌음: p = [배음 배수, 볼륨, 길이 배수] 목록 · sub 낮은 몸통 · click 딸깍 밝기(배수) · glide 처음 음높이(배수)
const TIMBRE = [
  { p: [[1, 0.32, 1]], sub: 0.12, click: 2.2, glide: 1.5 }, // 나무: 우드블록
  { p: [[1, 0.28, 0.9], [3, 0.07, 0.45]], sub: 0.1, click: 3.2, glide: 1.25 }, // 상아: 단단한 딸깍
  { p: [[1, 0.26, 1.5], [2.76, 0.08, 0.8]], sub: 0.08, click: 2.6, glide: 1.1 }, // 비취: 유리 마림바
  { p: [[1, 0.24, 1.6], [2.4, 0.09, 1.1], [4.1, 0.04, 0.7]], sub: 0.08, click: 3, glide: 1.05 }, // 루비: 작은 종
  { p: [[1, 0.22, 2], [2, 0.09, 1.6], [3, 0.05, 1.2]], sub: 0.1, click: 4, glide: 1.02 }, // 금: 금속
  { p: [[0.5, 0.26, 1.3], [1, 0.2, 0.9]], sub: 0.16, click: 1.6, glide: 1.4 }, // 흑요석: 묵직
  { p: [[1, 0.2, 2.4], [4, 0.06, 2]], sub: 0.06, click: 5, glide: 1 }, // 수정: 풍경
  { p: [[1, 0.2, 2.2], [1.5, 0.07, 2], [2, 0.05, 2.6]], sub: 0.06, click: 4, glide: 1, echo: true }, // 별빛: 반짝 + 메아리
];

// slot: 실시간 구간 안의 순서(0~11, 짧은 체인은 뒤쪽 음부터), logSize: log10(도미노 높이 m), mat: 재질 단계
export function sfxImpact(slot, logSize, last, mat = 0) {
  if (!ok('impact', 0.03)) return;
  const t = ac.currentTime;
  const f = midi(SCALE[Math.max(0, Math.min(11, slot))]);
  const big = Math.max(0, Math.min(1, (logSize + 1) / 9));
  const tb = TIMBRE[Math.min(TIMBRE.length - 1, Math.max(0, mat | 0))];
  const len = 0.1 + big * 0.12;
  for (const [mul, v, l] of tb.p) osc('sine', f * mul * tb.glide, f * mul, t, len * l, v);
  osc('triangle', f / 2, f / 2, t, 0.16 + big * 0.25, tb.sub + big * 0.1);
  burst(t, 0.03, 0.22, 'bandpass', f * tb.click, f * tb.click, 2);
  if (tb.echo) osc('sine', f * 2, f * 2, t + 0.09, 0.35, 0.05);
  if (logSize > 0.5) {
    const sub = 70 - Math.min(28, logSize * 1.2);
    osc('sine', sub * 1.6, sub, t, 0.25 + big * 0.5, 0.25 + big * 0.35);
  }
  if (last) burst(t, 0.18 + big * 0.3, 0.18, 'lowpass', 1800, 200);
}
// 워프 구간: 빠르게 내려가는 지퍼 소리
export function sfxWarp(k) {
  if (!ok('warp', 0.045)) return;
  const t = ac.currentTime;
  const f = 2400 * Math.pow(0.985, k);
  osc('sine', f, f * 0.8, t, 0.04, 0.07);
}
export function sfxPerfect(combo) {
  if (!ok('perfect', 0.05)) return;
  const t = ac.currentTime;
  const step = Math.round((combo - 1) * 10);
  const f0 = midi(76 + Math.min(12, step));
  for (const [m, v] of [[1, 0.16], [2.756, 0.06], [5.404, 0.025]]) osc('sine', f0 * m, f0 * m, t, 0.7, v);
  osc('sine', f0 * 1.5, f0 * 1.5, t + 0.015, 0.55, 0.08);
  osc('sine', f0 * 1.26, f0 * 1.26, t + 0.03, 0.5, 0.06);
}
export function sfxGood() {
  if (!ok('good', 0.05)) return;
  const t = ac.currentTime;
  osc('sine', 660, 660, t, 0.3, 0.1);
  osc('sine', 990, 990, t, 0.2, 0.04);
}
export function sfxMiss() {
  if (!ok('miss', 0.08)) return;
  const t = ac.currentTime;
  burst(t, 0.12, 0.2, 'lowpass', 500, 200);
  osc('sine', 130, 80, t, 0.16, 0.16);
}
export function sfxBreak() {
  if (!ok('break', 0.3)) return;
  const t = ac.currentTime;
  osc('triangle', 520, 260, t, 0.18, 0.06);
}
export function sfxCoin() {
  if (!ok('coin', 0.06)) return;
  const t = ac.currentTime;
  osc('square', 1568, 1568, t, 0.07, 0.035);
  osc('square', 2093, 2093, t + 0.055, 0.12, 0.035);
}
export function sfxCoinTick() {
  if (!ok('coinTick', 0.07)) return;
  const t = ac.currentTime;
  osc('sine', 2200 + Math.random() * 300, 2600, t, 0.05, 0.025);
}
export function sfxBuy(kind) {
  if (!ok('buy', 0.04)) return;
  const t = ac.currentTime;
  if (kind === 'domino') {
    // 체인이 길수록 살짝 낮게 (같은 소리 반복이 덜 지루하게)
    const j = 1 + (Math.random() - 0.5) * 0.08;
    osc('sine', 380 * j, 980 * j, t, 0.09, 0.22);
    osc('sine', 1400 * j, 1400 * j, t + 0.05, 0.08, 0.05);
  } else if (kind === 'mom') {
    osc('triangle', 392, 392, t, 0.12, 0.12);
    osc('triangle', 587, 587, t + 0.06, 0.16, 0.12);
    osc('sine', 1175, 1175, t + 0.1, 0.3, 0.06);
  } else {
    osc('triangle', 523, 523, t, 0.1, 0.12);
    osc('triangle', 784, 784, t + 0.06, 0.16, 0.12);
    osc('sine', 1568, 1568, t + 0.1, 0.2, 0.05);
  }
}
export function sfxDeny() {
  if (!ok('deny', 0.12)) return;
  const t = ac.currentTime;
  osc('square', 180, 150, t, 0.1, 0.05);
}
export function sfxTopple(big) {
  if (!ok('topple', 0.3)) return;
  const t = ac.currentTime;
  burst(t, 0.7, 0.35, 'lowpass', 3500, 250);
  osc('sine', 80, 38, t, 0.9, 0.45);
  const arp = big ? [72, 76, 79, 84, 88, 91] : [72, 76, 79, 84];
  arp.forEach((m, i) => osc('triangle', midi(m), midi(m), t + 0.12 + i * 0.075, 0.35, 0.14));
  if (big) [60, 64, 67, 72].forEach((m) => osc('sawtooth', midi(m), midi(m), t + 0.15, 1.4, 0.025, master, 0.2));
}
export function sfxBlocked() {
  if (!ok('blocked', 0.3)) return;
  const t = ac.currentTime;
  osc('sine', 190, 95, t, 0.18, 0.25);
  osc('triangle', 330, 160, t + 0.12, 0.35, 0.1);
}
export function sfxGolden() {
  if (!ok('golden', 0.2)) return;
  const t = ac.currentTime;
  [84, 88, 91, 96, 100].forEach((m, i) => osc('sine', midi(m), midi(m), t + i * 0.04, 0.4, 0.09));
}
export function sfxRestack(dur) {
  if (!ok('restack', 0.25)) return;
  const t = ac.currentTime;
  const d = Math.max(0.2, dur);
  burst(t, d, 0.08, 'bandpass', 300, 2400, 3);
  for (let i = 0; i < 5; i++) osc('sine', 900 + i * 180, 900 + i * 180, t + (i * d) / 6, 0.04, 0.04);
}
export function sfxCrunch() {
  if (!ok('crunch', 0.5)) return;
  const t = ac.currentTime;
  burst(t, 0.9, 0.3, 'lowpass', 5000, 80);
  osc('sine', 900, 40, t, 1.0, 0.25);
  osc('sine', 55, 30, t + 0.85, 1.2, 0.5);
  [48, 55, 60, 67].forEach((m) => osc('sawtooth', midi(m), midi(m), t + 0.9, 1.6, 0.03, master, 0.1));
}
export function sfxClick() {
  if (!ok('click', 0.03)) return;
  const t = ac.currentTime;
  osc('sine', 1200, 900, t, 0.04, 0.08);
}
// 탭 전환 · 작은 토글
export function sfxTab() {
  if (!ok('tab', 0.03)) return;
  const t = ac.currentTime;
  osc('triangle', 880, 990, t, 0.06, 0.07);
}
// 큰 순간 팡파르 (달·우주를 처음 넘어뜨렸을 때): 상승 아르페지오 + 화음 + 종
export function sfxFanfare() {
  if (!ok('fanfare', 1)) return;
  const t = ac.currentTime;
  [60, 64, 67, 72, 76, 79, 84].forEach((m, i) => osc('triangle', midi(m), midi(m), t + i * 0.07, 0.32, 0.12));
  for (const m of [60, 67, 72, 76]) osc('sawtooth', midi(m), midi(m), t + 0.5, 1.6, 0.03, master, 0.08);
  for (const [mul, v] of [[1, 0.14], [2.756, 0.05], [5.404, 0.02]]) osc('sine', midi(84) * mul, midi(84) * mul, t + 0.5, 1.4, v);
  osc('sine', 70, 40, t + 0.48, 0.9, 0.4);
}
export function sfxMilestone() {
  if (!ok('milestone', 0.3)) return;
  const t = ac.currentTime;
  [67, 72, 76, 79].forEach((m, i) => osc('triangle', midi(m), midi(m), t + i * 0.06, 0.3, 0.12));
}
// 업적: 등급이 높을수록 길고 밝게 (종 + 상승 3화음)
export function sfxFeat(tier = 1) {
  if (!ok('feat', 0.25)) return;
  const t = ac.currentTime;
  const notes = tier >= 3 ? [72, 76, 79, 84, 88] : tier === 2 ? [74, 79, 83, 86] : [76, 81, 84];
  notes.forEach((m, i) => osc('triangle', midi(m), midi(m), t + i * 0.055, 0.28, 0.1));
  const top = midi(notes[notes.length - 1] + 12);
  const at = t + notes.length * 0.055;
  for (const [mul, v] of [[1, 0.09], [2.756, 0.03]]) osc('sine', top * mul, top * mul, at, 0.9, v);
}
// 출석 선물 · 복귀 보상: 동전이 쏟아지는 소리
export function sfxGift() {
  if (!ok('gift', 0.5)) return;
  const t = ac.currentTime;
  for (let i = 0; i < 7; i++) {
    const f = 1568 * Math.pow(2, (i % 4) / 12) * (1 + Math.random() * 0.03);
    osc('square', f, f, t + i * 0.06, 0.07, 0.03);
    osc('square', f * 1.335, f * 1.335, t + i * 0.06 + 0.04, 0.1, 0.025);
  }
  osc('sine', midi(84), midi(84), t + 0.45, 0.9, 0.08);
}

// ================= 배경 음악 =================
// 96 BPM · 8분음표 단위 스케줄러(0.35초 앞까지 미리 예약). 화음은 C D E G A 펜타토닉 충돌 멜로디와 어울리는 C6 · Am7 · Fmaj7 · Gsus4
const E8 = 60 / 96 / 2;
const BARS = [
  { root: 48, pad: [60, 64, 67, 69], arp: [72, 76, 79, 81] },
  { root: 45, pad: [57, 60, 64, 67], arp: [69, 72, 76, 79] },
  { root: 41, pad: [53, 57, 60, 64], arp: [69, 72, 76, 81] },
  { root: 43, pad: [55, 60, 62, 67], arp: [67, 72, 74, 79] },
];
const ARP = [
  [0, 2, 1, 3, 2, 1, 3, 2],
  [3, 2, 0, 1, 3, 1, 2, 0],
];
// zone 0 책상 · 1 하늘/땅 · 2 우주: 아르페지오가 나오는 8분음표 자리
const MASK = [
  [1, 0, 1, 0, 1, 0, 1, 1],
  [1, 1, 1, 0, 1, 1, 1, 0],
  [1, 0, 0, 1, 0, 0, 1, 0],
];
let musicOn = false;
let mus = null; // { next: 다음 8분음표 시각, k: 8분음표 번호, zone, duck }
const MUS_VOL = 0.6;

function musicSetup() {
  if (musBus) return;
  const flt = ac.createBiquadFilter();
  flt.type = 'lowpass';
  flt.frequency.value = 3200;
  musBus = ac.createGain();
  musBus.gain.value = 0;
  musBus.connect(flt);
  flt.connect(master);
}
function marimba(t, f, vol) {
  osc('sine', f, f, t, 0.42, vol, musBus, 0.006);
  osc('sine', f * 4, f * 4, t, 0.09, vol * 0.12, musBus, 0.003);
}
function bell(t, f, vol) {
  osc('sine', f, f, t, 1.3, vol, musBus, 0.01);
  osc('sine', f * 2.756, f * 2.756, t, 0.6, vol * 0.22, musBus, 0.01);
}
function pad(t, notes, dur, vol, type) {
  for (const m of notes) {
    const o = ac.createOscillator();
    const g = ac.createGain();
    o.type = type;
    o.frequency.value = midi(m);
    o.detune.value = (Math.random() - 0.5) * 10;
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(vol, t + 0.7);
    g.gain.setValueAtTime(vol, t + dur - 0.5);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur + 0.4);
    o.connect(g);
    g.connect(musBus);
    o.start(t);
    o.stop(t + dur + 0.45);
  }
}
function musicStep(t, k, zone) {
  const s8 = k % 8;
  const bar = BARS[Math.floor(k / 8) % 4];
  const cycle = Math.floor(k / 32);
  if (s8 === 0) {
    pad(t, bar.pad, E8 * 8, zone === 2 ? 0.026 : 0.018, zone === 2 ? 'sine' : 'triangle');
    if (zone === 2) osc('sine', midi(bar.root - 12), midi(bar.root - 12), t, E8 * 8, 0.05, musBus, 0.6);
  }
  if (zone < 2 && (s8 === 0 || s8 === 4 || (zone === 1 && s8 === 7 && cycle % 2))) {
    const f = midi(bar.root - (s8 === 7 ? 0 : 12) + (s8 === 4 ? 7 : 0));
    osc('sine', f, f, t, 0.5, 0.07, musBus, 0.01);
    osc('triangle', f * 2, f * 2, t, 0.25, 0.015, musBus, 0.01);
  }
  if (MASK[zone][s8]) {
    const m = bar.arp[ARP[cycle % 2][s8]];
    if (zone === 2) bell(t, midi(m + 12), 0.035);
    else marimba(t, midi(m + (cycle % 4 === 3 ? 12 : 0)), s8 % 2 ? 0.035 : 0.05);
  }
  if (zone === 1 && (s8 === 0 || s8 === 4)) osc('sine', 120, 45, t, 0.16, 0.08, musBus, 0.002);
  if (zone < 2 && s8 % 2 === 1) burst(t, 0.045, zone === 1 ? 0.035 : 0.018, 'highpass', 7500, 7500, 0.7, musBus);
}
// 매 UI 틱(~15Hz)마다 부른다. zone 0 책상 · 1 하늘 · 2 우주, duck = 박자 구간(충돌 멜로디가 잘 들리게 작게)
export function musicTick(zone = 0, duck = false) {
  if (!ac || ac.state !== 'running' || muted || !musicOn) return;
  musicSetup();
  const now = ac.currentTime;
  if (!mus) mus = { next: now + 0.1, k: 0, zone, duck: null };
  if (mus.next < now) mus.next = now + 0.05; // 탭이 숨었다 돌아오면 다시 맞춤
  if (mus.duck !== duck || mus.on !== true) {
    musBus.gain.setTargetAtTime(MUS_VOL * (duck ? 0.4 : 1), now, duck ? 0.08 : 0.6);
    mus.duck = duck;
    mus.on = true;
  }
  while (mus.next < now + 0.35) {
    musicStep(mus.next, mus.k, zone);
    mus.next += E8;
    mus.k++;
  }
}
export function setMusic(on) {
  musicOn = !!on;
  if (!musicOn && musBus && ac) {
    musBus.gain.setTargetAtTime(0, ac.currentTime, 0.15);
    if (mus) mus.on = false;
  }
}
export function isMusicOn() {
  return musicOn;
}
// 테스트·디버그용: 지금까지 예약한 8분음표 수 (음소거·음악 끔이면 늘지 않아야 함)
export function musicStats() {
  return { on: musicOn, running: !!ac && ac.state === 'running', steps: mus ? mus.k : 0 };
}
