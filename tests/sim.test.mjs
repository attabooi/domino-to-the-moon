// 게임 로직 자동 테스트 (브라우저 없이 Node 에서): node --test tests/
import test from 'node:test';
import assert from 'node:assert/strict';
import * as B from '../src/balance.js';
import * as S from '../src/sim.js';
import { TARGETS, MOON_IDX, formatNum, formatSize, formatLogSize, formatTime, dominoesNeeded, targetAt } from '../src/scale.js';
import { makeGeo, fillNominal, pivotX, focusAt, focusIndex } from '../src/layout.js';
import { _tables } from '../src/i18n.js';
import { FEATS, featBonus, featCount, featProgress, FEAT_TOTAL } from '../src/feats.js';

const idx = (id) => TARGETS.findIndex((t) => t.id === id);

function checkFinite(s, where) {
  const nums = [s.coins, s.chain, s.mat, s.mom, s.momTotal, s.combo, s.rate, s.cycleBest, s.best, s.goldenNext, ...Object.values(s.st), ...Object.values(s.up), ...Object.values(s.mu)];
  for (const v of nums) assert.ok(Number.isFinite(v), `NaN/Infinity (${where}): ${JSON.stringify(S.serialize(s)).slice(0, 300)}`);
  assert.ok(s.coins >= 0 && s.coins <= B.COIN_CAP, `코인 범위 (${where})`);
}

// 봇으로 진행하면서 마일스톤 첫 도달 시각을 기록
function play(kind, seed, maxSec, marks = {}, every = 30) {
  const s = S.newState(seed);
  const bot = S.makeBot(kind, seed);
  const got = {};
  const steps = Math.round(maxSec / S.STEP);
  for (let i = 0; i < steps; i++) {
    bot.manage(s);
    S.step(s, bot.input(s));
    s.events.length = 0;
    if (i % every === 0) {
      for (const k in marks) if (got[k] == null && marks[k](s)) got[k] = s.st.time;
      if (Object.keys(got).length === Object.keys(marks).length) break;
    }
  }
  return { s, got, bot };
}

test('여러 시드 × 2시간: 예외·NaN·Infinity 없음, 코인 회계 일치', () => {
  for (let seed = 1; seed <= 10; seed++) {
    const kind = ['idle', 'casual', 'active'][seed % 3];
    const s = S.newState(seed);
    const bot = S.makeBot(kind, seed);
    const steps = Math.round(7200 / S.STEP);
    for (let i = 0; i < steps; i++) {
      bot.manage(s);
      S.step(s, bot.input(s));
      s.events.length = 0;
      if (i % 3600 === 0) {
        checkFinite(s, `seed ${seed} t=${s.st.time.toFixed(0)}`);
        const expect = s.st.cycleEarned - s.st.cycleSpent;
        assert.ok(Math.abs(s.coins - expect) <= 1e-6 * Math.max(1, s.st.cycleEarned), `코인 회계 seed ${seed}: ${s.coins} vs ${expect}`);
      }
    }
    checkFinite(s, `seed ${seed} 끝`);
    assert.ok(s.st.runs > 300, `런이 충분히 돌아야 함 (${s.st.runs})`);
    assert.ok(s.atlas >= idx('peak'), `2시간이면 가장 높은 산은 넘어야 함 (seed ${seed}, ${kind}, atlas ${s.atlas})`);
  }
});

test('같은 시드 = 같은 상태 해시 (결정적), 다른 시드는 다름', () => {
  const run = (seed) => play('casual', seed, 600).s;
  const a = run(42), b = run(42), c = run(43);
  assert.equal(S.hashState(a), S.hashState(b));
  assert.notEqual(S.hashState(a), S.hashState(c));
});

test('첫 30초: 첫 보상 < 30초, 첫 구매 ≤ 10초, 첫 목표물(각설탕) ≤ 15초, 머그 ≤ 40초', () => {
  for (const kind of ['casual', 'active']) {
    for (let seed = 1; seed <= 3; seed++) {
      const { got } = play(kind, seed, 120, {
        reward: (s) => s.coins > 0 || s.st.spent > 0,
        buy: (s) => s.st.spent > 0,
        sugar: (s) => s.atlas > idx('sugar'),
        mug: (s) => s.atlas > idx('mug'),
      }, 1);
      assert.ok(got.reward < 30, `${kind} 첫 보상 ${got.reward}`);
      assert.ok(got.buy <= 10, `${kind} 첫 구매 ${got.buy}`);
      assert.ok(got.sugar <= 15, `${kind} 각설탕 ${got.sugar}`);
      assert.ok(got.mug <= 40, `${kind} 머그 ${got.mug}`);
    }
  }
});

test('첫 세션 페이싱 (캐주얼 봇 60%): 사람 키·로봇 ≤ 3분, 고층빌딩 1.5~3분, 크런치 ≤ 8분, 달 12~18분', () => {
  for (let seed = 1; seed <= 3; seed++) {
    const { got } = play('casual', seed, 40 * 60, {
      person: (s) => s.best >= Math.log10(1.7),
      robot: (s) => s.up.robot > 0 || s.crunches > 0,
      tower: (s) => s.atlas > idx('tower'),
      crunch: (s) => S.crunchUnlocked(s) || s.crunches > 0,
      moon: (s) => s.atlas > MOON_IDX,
    });
    const m = (k) => (got[k] == null ? Infinity : got[k] / 60);
    console.log(`  casual seed ${seed}: 사람키 ${m('person').toFixed(1)}m · 로봇 ${m('robot').toFixed(1)}m · 빌딩 ${m('tower').toFixed(1)}m · 크런치 ${m('crunch').toFixed(1)}m · 달 ${m('moon').toFixed(1)}m`);
    assert.ok(m('person') <= 3 && m('robot') <= 3, 'person/robot');
    assert.ok(m('tower') >= 1.5 && m('tower') <= 3, `빌딩 ${m('tower')}`);
    assert.ok(m('crunch') <= 8, `크런치 ${m('crunch')}`);
    assert.ok(m('moon') >= 12 && m('moon') <= 18, `달 ${m('moon')}`);
  }
});

test('활동형 봇(90%)은 달 ≤ 14분, 방치형(0%)도 달 ≤ 45분', () => {
  const a = play('active', 2, 30 * 60, { moon: (s) => s.atlas > MOON_IDX }).got.moon;
  const i = play('idle', 2, 70 * 60, { moon: (s) => s.atlas > MOON_IDX }).got.moon;
  console.log(`  달: 활동형 ${(a / 60).toFixed(1)}분 · 방치형 ${(i / 60).toFixed(1)}분`);
  assert.ok(a <= 14 * 60, `active moon ${a}`);
  assert.ok(i <= 45 * 60, `idle moon ${i}`);
});

test('+도미노 비용: 증가율이 체인 길이에 따라 부드럽게 오르고(단조), 거대 체인은 Infinity 로 막힌다', () => {
  for (const r of [1.5, 1.8, 2]) {
    let prev = 0, prevG = 0;
    for (let c = B.START_CHAIN; c < 200; c++) {
      const a = B.dominoCost(c, r), b = B.dominoCost(c + 1, r);
      assert.ok(Number.isFinite(a) && b > a, `비용 증가 c=${c}`);
      const g = b / a;
      assert.ok(g >= r * B.TUNE.COST_Q - 1e-9 && g <= r * B.TUNE.COST_Q2 + 1e-9, `증가율 범위 c=${c} g=${g}`);
      assert.ok(g >= prevG - 1e-9, '증가율은 줄지 않는다');
      prevG = g;
      prev = a;
    }
    assert.ok(prev > 0);
  }
  assert.equal(B.dominoCost(B.START_CHAIN, 1.5), B.C0);
  assert.equal(B.dominoCost(5000, 2), Infinity);
});

test('장기: 활동형 봇 3시드의 중앙값으로 관측 가능한 우주를 4~12시간 사이에 넘어뜨린다 (코인 ≤ 1e60)', () => {
  // 크런치 시점에 따라 시드마다 들쭉날쭉해서(카오스) 한 시드가 아니라 중앙값으로 본다
  const times = [];
  for (const seed of [1, 2, 3]) {
    let maxCoins = 0;
    const s = S.newState(seed);
    const bot = S.makeBot('active', seed);
    const steps = Math.round((14 * 3600) / S.STEP);
    let done = null;
    for (let i = 0; i < steps; i++) {
      bot.manage(s);
      S.step(s, bot.input(s));
      s.events.length = 0;
      if (s.coins > maxCoins) maxCoins = s.coins;
      if (s.atlas >= TARGETS.length) {
        done = s.st.time;
        break;
      }
    }
    console.log(`  우주 (seed ${seed}): ${done == null ? '> 14' : (done / 3600).toFixed(2)}시간 · 크런치 ${s.crunches} · 증폭률 ×${S.ratio(s).toFixed(2)} · 최대 코인 ${maxCoins.toExponential(2)}`);
    assert.ok(maxCoins <= 1e60, `본편 코인 ≤ 1e60 (${maxCoins})`);
    times.push(done == null ? Infinity : done);
  }
  const med = times.sort((a, b) => a - b)[1];
  assert.ok(med >= 4 * 3600 && med <= 12 * 3600, `우주 중앙값 ${med}`);
});

test('후반 런 길이 ≤ 20초 (체인 400개까지), 워프는 앞부분만', () => {
  for (const n of [3, 12, 13, 51, 98, 167, 250, 400]) {
    const t = S.runTimes(n);
    const total = t[n] + B.RESOLVE + B.TOPPLE_T;
    assert.ok(total <= 20, `n=${n} 런 ${total.toFixed(1)}초`);
    for (let k = 1; k <= n; k++) assert.ok(t[k] > t[k - 1], '충돌 시각은 단조 증가');
    const real = Math.min(n, B.REAL_COUNT);
    for (let k = n - real + 2; k <= n; k++) assert.ok(t[k] - t[k - 1] >= B.REAL_DT0 - 1e-9, '실시간 구간 간격 ≥ 0.3초');
  }
});

// 판정 테스트용: 실시간 충돌 k 직전까지 진행
function runTo(s, k, before = 0.3) {
  S.step(s, { tap: true });
  const R = s.run;
  while (R.runT < R.t[k] - before) S.step(s, null);
  return R;
}

test('박자 판정 경계: PERFECT ±110ms · GOOD ±180ms · 애매 구간 무시 · 그 밖은 MISS(콤보 리셋)', () => {
  const mk = () => {
    const s = S.newState(9);
    s.chain = 8;
    return s;
  };
  assert.equal(B.PERFECT_W, 0.11);
  assert.equal(B.GOOD_W, 0.18);
  const cases = [
    [0, 'perfect'], [0.109, 'perfect'], [-0.109, 'perfect'], [0.111, 'good'], [-0.17, 'good'], [0.179, 'good'], [0.2, 'none'], [-0.21, 'none'],
  ];
  for (const [off, want] of cases) {
    const s = mk();
    const R = runTo(s, 5);
    const at = R.t[5] + off;
    while (R.runT < at - S.STEP) S.step(s, null);
    s.events.length = 0;
    S.step(s, { tap: true, tapAt: at });
    const got = s.events.find((e) => ['perfect', 'good', 'miss'].includes(e.type));
    assert.equal(got ? got.type : 'none', want, `오프셋 ${off}`);
  }
  // 충돌 사이 한가운데 탭 = MISS → 콤보 리셋, 연타(같은 충돌 두 번) = MISS
  const s = mk();
  const R = runTo(s, 4);
  S.step(s, { tap: true, tapAt: R.t[4] });
  assert.equal(s.combo, 1.1);
  while (R.runT < R.t[4] + 0.05) S.step(s, null);
  S.step(s, { tap: true, tapAt: R.t[4] + 0.05 });
  assert.equal(s.combo, 1, '같은 충돌 연타는 콤보 리셋');
  assert.ok(s.st.miss >= 1);
});

test('PERFECT 는 증폭에 직결: 다음 도미노가 커지고 최종 도달 크기가 늘어난다', () => {
  const play1 = (hit) => {
    const s = S.newState(3);
    s.chain = 14;
    S.step(s, { tap: true });
    const R = s.run;
    let k = R.firstReal;
    while (s.phase === 'fall') {
      let input = null;
      if (hit && k <= R.n && R.runT + S.STEP >= R.t[k]) input = { tap: true, tapAt: R.t[k++] };
      S.step(s, input);
    }
    return { reach: R.reachLog, coins: R.coins, combo: s.combo, last: s.last };
  };
  const a = play1(false), b = play1(true);
  const gain = Math.pow(10, b.reach - a.reach);
  assert.ok(gain > 1.4 && gain < 1.6, `12번 PERFECT 면 도달 크기 ≈ ×1.48 (${gain.toFixed(3)})`);
  assert.ok(b.coins > a.coins * 1.5, '콤보·크기 보너스로 코인도 늘어남');
  assert.equal(b.combo, B.COMBO_CAP);
  // 결과 카드에 보여 주는 박자 보너스 = 실제 도달 크기 차이, 전부 PERFECT 면 최대치
  assert.ok(Math.abs(a.last.boostLog) < 1e-9, "안 치면 보너스 0");
  assert.ok(Math.abs(b.last.boostLog - (b.reach - a.reach)) < 1e-9);
  assert.ok(Math.abs(b.last.boostLog - b.last.maxBoostLog) < 1e-9, "전부 PERFECT = 최대 보너스");
});

test('목표물: 마지막 도미노 × r ≥ 목표물이면 쓰러지고 도감 등록, 모자라면 남은 개수', () => {
  const s = S.newState(1);
  S.step(s, { tap: true });
  while (s.phase === 'fall') S.step(s, null);
  assert.equal(s.last.toppled, false);
  assert.equal(s.last.need, 1, '도미노 3개로는 각설탕까지 1개 더');
  assert.equal(dominoesNeeded(TARGETS[MOON_IDX].h, 1.5), 51, '1.5배면 51번째가 달');
  assert.equal(dominoesNeeded(TARGETS[MOON_IDX].h, 2), 30, '2배면 30개');
  assert.equal(dominoesNeeded(TARGETS.at(-1).h, 1.5), 167);
  assert.equal(dominoesNeeded(TARGETS.at(-1).h, 2), 98);
  s.chain = 4;
  while (s.phase !== 'ready') S.step(s, null);
  S.step(s, { tap: true });
  while (s.phase === 'fall') S.step(s, null);
  assert.equal(s.last.toppled, true);
  assert.equal(s.atlas, 1);
  assert.equal(s.targetIdx, 1);
});

function autoSim(metro, hours, golden) {
  const s = S.newState(5);
  s.chain = 22;
  s.mat = 2;
  s.up.robot = 2;
  s.up.restack = 2;
  s.up.metro = metro;
  s.crunches = metro ? 1 : 0;
  s.targetIdx = idx('universe'); // 닿지 않는 목표 → 보너스 없이 순수 반복 수입
  if (!golden) s.goldenNext = 1e12;
  // 업적 보너스는 처음부터 전부 켠 채로 고정 (도중에 새 업적이 열리면 수입이 바뀌므로) → 해석값에도 같은 배율이 들어가는지 함께 확인
  for (const f of FEATS) s.feats[f.id] = 0;
  s.fb = featBonus(s);
  const per = S.expectedRunPayout(s, S.metroChance(s), golden) / S.cycleTime(s, B.robotDelay(s.up.robot));
  const before = s.coins;
  for (let i = 0; i < hours * 3600 * 60; i++) {
    S.step(s, null);
    s.events.length = 0;
  }
  return { ideal: per * hours * 3600, real: s.coins - before, s };
}

test('오프라인: 해석값이 실제 자동 시뮬레이션과 ±5% 이내 (황금 포함은 6시간 평균), 한도·음수·NaN 처리', () => {
  for (const [metro, hours, golden] of [[0, 1, false], [4, 1, false], [8, 1, false], [4, 6, true]]) {
    const { ideal, real } = autoSim(metro, hours, golden);
    const err = Math.abs(ideal - real) / real;
    console.log(`  자동 수입(메트로놈 ${metro}, ${hours}시간, 황금 ${golden ? 'O' : 'X'}): 해석 ${ideal.toExponential(3)} vs 실제 ${real.toExponential(3)} (${(err * 100).toFixed(2)}%)`);
    assert.ok(err < 0.05, `±5% (${(err * 100).toFixed(2)}%)`);
  }
  // offlineGain = 같은 공식 × 효율
  const { s } = autoSim(0, 0, true);
  const g = S.offlineGain(s, 3600);
  const per = S.expectedRunPayout(s) / S.cycleTime(s, B.robotDelay(s.up.robot));
  assert.ok(Math.abs(g.coins - per * 3600 * g.eff) / g.coins < 1e-9);
  const z = S.newState(1);
  assert.equal(S.offlineGain(z, 3600).coins, 0, '로봇 손가락 없으면 오프라인 수입 없음');
  z.up.robot = 1;
  assert.equal(S.offlineGain(z, -500).coins, 0, '음수 시간(시계 되돌림)');
  assert.equal(S.offlineGain(z, NaN).coins, 0);
  assert.equal(S.offlineGain(z, 30).coins, 0, '1분 미만 무시');
  const capped = S.offlineGain(z, 1e9);
  assert.equal(capped.sec, B.offlineCap(0), '한도 8시간');
  assert.equal(S.offlineGain(z, 1e9).coins, S.offlineGain(z, B.offlineCap(0) + 1).coins);
  const c0 = z.coins;
  S.applyOffline(z, 7200);
  assert.ok(z.coins > c0);
});

test('저장 왕복 · 손상된 JSON · 구버전 마이그레이션', () => {
  const { s } = play('active', 7, 900);
  const json = JSON.stringify(S.serialize(s));
  const back = S.deserialize(JSON.parse(json), 1);
  assert.equal(S.hashState(back), S.hashState(s), '왕복 후 같은 상태');
  for (const bad of [null, undefined, 42, 'x', [], { coins: 'abc', chain: -5, mu: null, up: 7, st: 'no' }, { coins: Infinity, mom: NaN, cycleBest: 1e999 }]) {
    const d = S.deserialize(bad, 1);
    checkFinite(d, 'bad ' + JSON.stringify(bad));
    assert.ok(d.chain >= B.START_CHAIN);
  }
  let parsed = null;
  try {
    parsed = JSON.parse('{"v":2,"coins":12');
  } catch {
    parsed = null;
  }
  assert.equal(S.deserialize(parsed, 1).coins, 0, '깨진 JSON → 새 게임');
  const old = S.deserialize({ v: 1, coins: 500, chain: 9, material: 'jade', robot: 1, restack: 2, amp: 3, head: 1 }, 1);
  assert.equal(old.mat, 2);
  assert.equal(old.up.robot, 1);
  assert.equal(old.up.restack, 2);
  assert.equal(old.mu.amp, 3);
  assert.equal(old.chain, 9);
  // 저장된 상태로 계속 진행해도 에러 없음
  S.runBot(back, S.makeBot('casual', 2), 300);
  checkFinite(back, '불러온 뒤 진행');
});

test('빅 크런치: 1km 이상에서 해금, 운동량 획득·초기화, 증폭률 구매로 목표까지 필요한 도미노 감소', () => {
  const s = S.newState(2);
  assert.equal(S.crunchUnlocked(s), false);
  s.cycleBest = 3.2;
  s.coins = 1e9;
  s.chain = 31;
  s.mat = 3;
  s.up.robot = 3;
  s.atlas = 12;
  const g = S.crunch(s);
  assert.equal(g, Math.floor(Math.pow(4.2, 2)));
  assert.equal(s.coins, 0);
  assert.equal(s.chain, B.START_CHAIN);
  assert.equal(s.mat, 0);
  assert.equal(s.up.robot, 1, '로봇 손가락 1단계는 남음');
  assert.equal(s.atlas, 12, '도감은 남음');
  const before = dominoesNeeded(TARGETS[MOON_IDX].h, S.ratio(s));
  let bought = 0;
  while (S.buyMom(s, 'amp')) bought++;
  assert.ok(bought >= 5, `첫 크런치로 증폭률 여러 단계 (${bought})`);
  assert.ok(dominoesNeeded(TARGETS[MOON_IDX].h, S.ratio(s)) < before);
  assert.ok(S.isUnlocked(s, 'metro'), '메트로놈은 첫 크런치 뒤 해금');
});

test('숫자·크기 표기 1e0 ~ 1e300 (+ 지수 표기, 가드)', () => {
  let prevLen = 0;
  for (let e = 0; e <= 300; e++) {
    for (const m of [1, 2.5, 9.99]) {
      const v = m * Math.pow(10, e);
      const s = formatNum(v);
      assert.ok(!/NaN|undefined|Infinity/.test(s), s);
      assert.ok(s.length <= 9, `${v} → ${s}`);
    }
    prevLen = formatNum(Math.pow(10, e)).length;
  }
  assert.ok(prevLen > 0);
  assert.equal(formatNum(999), '999');
  assert.equal(formatNum(1234), '1.23K');
  assert.equal(formatNum(45600000), '45.6M');
  assert.equal(formatNum(1.5e12), '1.5T');
  assert.equal(formatNum(2.5e20), '2.5e20');
  assert.equal(formatNum(Infinity), '∞');
  assert.equal(formatNum(NaN), '0');
  for (let e = -3; e <= 300; e += 0.5) {
    for (const lang of ['ko', 'en']) {
      const s = formatLogSize(e, lang);
      assert.ok(s && !/NaN|undefined|Infinity/.test(s), `${e} → ${s}`);
    }
  }
  assert.equal(formatSize(0.005, 'ko'), '5 mm');
  assert.equal(formatSize(0.095, 'en'), '9.5 cm');
  assert.equal(formatSize(3.474e6, 'ko'), '3,474 km');
  assert.equal(formatLogSize(400, 'en').startsWith('Universe ×10^'), true);
  assert.equal(formatTime(3725, 'ko'), '1시간 2분');
  assert.equal(formatTime(75, 'en'), '1m 15s');
});

test('1e300 가드: 거대한 체인(멀티버스)에서도 코인·크기가 유한', () => {
  const s = S.newState(4);
  s.mu.amp = B.AMP_MAX;
  s.chain = 1200; // 2^1200 ≫ 1e300
  s.mat = 40;
  s.targetIdx = TARGETS.length + 5;
  s.coins = 1e299;
  S.step(s, { tap: true });
  while (s.phase === 'fall') S.step(s, null);
  checkFinite(s, '1e300');
  assert.ok(s.coins <= B.COIN_CAP);
  assert.ok(Number.isFinite(S.costOf(s, 'domino')) || S.costOf(s, 'domino') === Infinity);
  assert.ok(targetAt(TARGETS.length + 3).h > TARGETS.at(-1).h, '멀티버스 목표물');
});

test('1e27 줌에서도 화면 좌표가 유한하고 순서가 유지된다', () => {
  for (const [n, r] of [[167, 1.5], [98, 2], [400, 1.6]]) {
    const g = makeGeo();
    fillNominal(g, n, r);
    for (const f of [n - 1, n - 0.5, 0, n / 2]) {
      const F = focusAt(g, f, r, TARGETS.at(-1).h);
      const mpp = F.h / (0.25 * 720);
      let prev = -Infinity;
      for (let j = Math.max(0, Math.floor(f) - 20); j < Math.min(n, Math.floor(f) + 3); j++) {
        const x = 640 + (pivotX(g, j) - F.x) / mpp;
        const h = g.h[j] / mpp;
        assert.ok(Number.isFinite(x) && Number.isFinite(h), `n=${n} j=${j}`);
        assert.ok(x > prev, `순서 n=${n} j=${j}`);
        prev = x;
      }
    }
  }
  const t = S.runTimes(167);
  assert.equal(focusIndex(t, 167, 0), 0);
  assert.equal(focusIndex(t, 167, t[167] + 1), 167);
  assert.ok(Math.abs(focusIndex(t, 167, (t[100] + t[101]) / 2) - 100.5) < 1e-9);
});

test('다국어: ko 와 en 의 키가 같다', () => {
  const T = _tables();
  const ko = Object.keys(T.ko).sort(), en = Object.keys(T.en).sort();
  assert.deepEqual(ko, en);
  for (const k of ko) assert.ok(T.ko[k] && T.en[k], k);
  for (const t of TARGETS) assert.ok(t.ko && t.en && t.fko && t.fen, t.id);
});
