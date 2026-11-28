// 2단계 로직 테스트: 업적 · 출석 · 저장소 왕복 · 첫 판 안내(자동 플레이를 막지 않음) · 빅 크런치 추천
import test from 'node:test';
import assert from 'node:assert/strict';
import * as B from '../src/balance.js';
import * as S from '../src/sim.js';
import * as store from '../src/storage.js';
import { TARGETS, MOON_IDX } from '../src/scale.js';
import { FEATS, featCount, featProgress, FEAT_TOTAL } from '../src/feats.js';
import { newHints, pickHint, nearBeat } from '../src/onboard.js';
import { _tables, setLang, getLang } from '../src/i18n.js';

test('업적 데이터: id 유일 · 등급 1~3 · ko/en 이름·설명 · 아이콘 · 새 게임에서 진행도 0~1', () => {
  const T = _tables();
  const ids = new Set();
  const s = S.newState(1);
  for (const f of FEATS) {
    assert.ok(!ids.has(f.id), `중복 ${f.id}`);
    ids.add(f.id);
    assert.ok([1, 2, 3].includes(f.tier), f.id);
    assert.ok(Number.isFinite(f.goal), f.id);
    for (const L of ['ko', 'en']) assert.ok(T[L]['feat.' + f.id] && T[L]['feat.' + f.id + '.d'], `${L} 문자열 ${f.id}`);
    assert.ok(f.icon.startsWith('i-') || TARGETS.some((t) => 't:' + t.id === f.icon), `아이콘 ${f.id}`);
    const p = featProgress(s, f);
    assert.ok(p >= 0 && p <= 1, `진행도 ${f.id} ${p}`);
  }
  assert.equal(FEATS.length, 30);
  assert.ok(Math.abs(FEAT_TOTAL - 1.21) < 1e-9, `총 보너스 ${FEAT_TOTAL}`);
  assert.equal(featCount(s), 0, '새 게임은 업적 0');
});

test('업적 보너스: 달성하면 모든 지급이 (1 + 보너스) 배, 크런치·저장 왕복 뒤에도 유지, v2 저장은 소급', () => {
  const s = S.newState(2);
  const base = S.payoutMult(s);
  s.st.maxChain = 25; // chain10(+1%) · chain25(+3%)
  s.st.maxMat = 1; // mat(+1%)
  s.events.length = 0;
  assert.equal(S.checkFeats(s), 3);
  assert.deepEqual(s.events.filter((e) => e.type === 'feat').map((e) => e.id).sort(), ['chain10', 'chain25', 'mat']);
  assert.ok(Math.abs(s.fb - 0.05) < 1e-12, `보너스 ${s.fb}`);
  assert.ok(Math.abs(S.payoutMult(s) / base - 1.05) < 1e-12, '지급 배율에 들어감');
  assert.equal(S.checkFeats(s), 0, '이미 달성한 건 다시 안 열림');
  // 크런치해도 남는다 (+ 1km 넘긴 기록 → km, 크런치 → crunch)
  s.cycleBest = 3.5;
  s.best = 3.5;
  S.crunch(s);
  for (const id of ['chain10', 'chain25', 'mat', 'km', 'crunch', 'person', 'robot']) assert.ok(s.feats[id] != null, `크런치 뒤 ${id}`);
  // 저장 왕복: 업적·보너스 그대로
  const back = S.deserialize(JSON.parse(JSON.stringify(S.serialize(s))), 9);
  assert.equal(S.hashState(back), S.hashState(s));
  assert.equal(back.fb, s.fb);
  // 모르는 id · 이상한 값은 버린다
  const odd = S.deserialize({ v: 3, feats: { chain10: 5, nope: 1, mat: 'x', moon: Infinity } }, 1);
  assert.deepEqual(Object.keys(odd.feats), ['chain10']);
  assert.ok(Math.abs(odd.fb - 0.01) < 1e-12);
  // v2 저장(업적 없음)을 불러오면 지난 기록으로 알 수 있는 업적이 첫 확인에서 열린다
  const v2 = S.deserialize({ v: 2, chain: 30, mat: 4, atlas: 12, best: 3.2, crunches: 1, mu: { amp: 15 } }, 1);
  assert.equal(featCount(v2), 0);
  S.checkFeats(v2);
  for (const id of ['chain10', 'chain25', 'mat', 'goldmat', 'atlas10', 'km', 'crunch', 'amp18', 'person', 'robot']) assert.ok(v2.feats[id] != null, `소급 ${id}`);
});

test('업적 페이싱: 첫 업적 ≤ 30초 · 5분 안에 6개 이상 (캐주얼·활동형), 방치형도 첫 업적 ≤ 2분', () => {
  for (const [kind, first, five] of [['casual', 30, 6], ['active', 30, 6], ['idle', 120, 3]]) {
    const s = S.newState(7);
    const bot = S.makeBot(kind, 7);
    let firstAt = null;
    for (let i = 0; i < 5 * 60 * 60; i++) {
      bot.manage(s);
      S.step(s, bot.input(s));
      s.events.length = 0;
      if (firstAt == null && featCount(s) > 0) firstAt = s.st.time;
    }
    console.log(`  업적 ${kind}: 첫 업적 ${firstAt?.toFixed(1)}초 · 5분에 ${featCount(s)}개 · 수입 +${Math.round(s.fb * 100)}%`);
    assert.ok(firstAt != null && firstAt <= first, `${kind} 첫 업적 ${firstAt}`);
    assert.ok(featCount(s) >= five, `${kind} 5분 업적 ${featCount(s)}`);
  }
});

test('직접 탭 연속: 사람 탭만 세고, 메트로놈 자동 PERFECT 는 세지 않으며, 그냥 지나가면 끊긴다', () => {
  const s = S.newState(4);
  s.chain = 14;
  S.step(s, { tap: true });
  const R = s.run;
  for (const k of [R.firstReal, R.firstReal + 1]) {
    while (R.runT + S.STEP < R.t[k]) S.step(s, null);
    S.step(s, { tap: true, tapAt: R.t[k] });
  }
  assert.equal(s.hand, 2);
  assert.equal(s.st.handP, 2);
  while (s.phase === 'fall') S.step(s, null);
  assert.equal(s.hand, 0, '다음 충돌을 그냥 보내면 끊김');
  assert.equal(s.st.maxHand, 2);
  // 메트로놈: 자동 PERFECT 만 나오는 런 → 직접 탭 수는 그대로
  const m = S.newState(5);
  m.chain = 8;
  m.up.metro = 8;
  m.crunches = 1;
  S.step(m, { tap: true });
  while (m.phase === 'fall') S.step(m, null);
  assert.ok(m.st.perfect > 0, '자동 PERFECT 발생');
  assert.equal(m.st.handP, 0, '자동 판정은 직접 탭으로 안 셈');
});

test('출석: 첫날 조용히 1일째 · 다음 날 선물 · 같은 날/시계 되돌림 없음 · 하루 건너뛰면 1일부터 · 월·연 경계 · 저장', () => {
  assert.equal(S.nextDay(20261128), 20261129);
  assert.equal(S.nextDay(20261130), 20261201);
  assert.equal(S.nextDay(20261231), 20270101);
  assert.equal(S.nextDay(20280228), 20280229, '윤년');
  assert.equal(S.dayKey(new Date(2026, 10, 28, 23, 59).getTime()), 20261128);
  const s = S.newState(1);
  assert.equal(S.dailyCheck(s, 20261128), 0, '첫날은 선물 없음 (첫 30초를 막지 않게)');
  assert.deepEqual([s.daily.last, s.daily.streak, s.daily.best, s.daily.gift], [20261128, 1, 1, 0]);
  assert.equal(S.dailyCheck(s, 20261128), 0, '같은 날');
  assert.equal(S.dailyCheck(s, 20261127), 0, '시계 되돌림');
  assert.equal(S.dailyCheck(s, 'x'), 0);
  assert.equal(S.dailyCheck(s, NaN), 0);
  assert.equal(S.dailyCheck(s, 20261129), 2, '다음 날 = 2일째 선물');
  const c0 = s.coins, e0 = s.st.earned;
  const g = S.claimDaily(s);
  assert.ok(g > 0 && Number.isFinite(g));
  assert.ok(Math.abs(s.coins - c0 - g) < 1e-9 && Math.abs(s.st.earned - e0 - g) < 1e-9, '코인 회계에 포함');
  assert.equal(s.daily.gift, 0);
  assert.equal(S.claimDaily(s), 0, '두 번 못 받음');
  assert.equal(S.dailyCheck(s, 20261130), 3);
  S.claimDaily(s);
  assert.ok(s.feats.daily3 != null, '3일 연속 업적');
  assert.equal(S.dailyCheck(s, 20261202), 1, '하루 건너뛰면 1일째부터');
  assert.equal(s.daily.best, 3, '최고 기록은 남음');
  // 선물은 연속 일수(최대 7일)만큼 커지고 유한
  const t = S.newState(2);
  t.chain = 30;
  t.mat = 3;
  t.up.robot = 2;
  let prev = 0;
  for (let d = 2; d <= 10; d++) {
    const v = S.dailyGift(t, d);
    assert.ok(Number.isFinite(v) && v > 0, `선물 ${d}일 ${v}`);
    assert.ok(d <= 7 ? v > prev : Math.abs(v - prev) < 1e-6 * v, `7일까지 커지고 그 뒤는 같음 (${d})`);
    prev = v;
  }
  // 저장 왕복 + 이상한 값
  const back = S.deserialize(JSON.parse(JSON.stringify(S.serialize(s))), 1);
  assert.deepEqual(back.daily, s.daily);
  const bad = S.deserialize({ v: 3, daily: { last: 'yesterday', streak: -4, best: 1e99, gift: NaN } }, 1);
  assert.deepEqual(bad.daily, { last: 0, streak: 0, best: 9999, gift: 0 });
  // 거대한 체인에서도 선물이 유한
  const huge = S.newState(3);
  huge.chain = 4900;
  huge.mu.amp = B.AMP_MAX;
  assert.ok(Number.isFinite(S.dailyGift(huge, 5)));
});

test('저장소: 접두사 dtm_ · 왕복 · 손상된 JSON 은 기본값 · 설정·언어 저장 · 막힌 저장소는 메모리로 계속 · 게임 저장 왕복', () => {
  const mem = new Map();
  const fake = { getItem: (k) => (mem.has(k) ? mem.get(k) : null), setItem: (k, v) => mem.set(k, String(v)), removeItem: (k) => mem.delete(k) };
  store.setBackend(fake);
  try {
    assert.equal(store.available(), true);
    assert.equal(store.save('settings', { muted: true, music: false, reduce: true }), true);
    assert.ok(mem.has('dtm_settings'), '접두사');
    assert.deepEqual(store.load('settings', {}), { muted: true, music: false, reduce: true });
    mem.set('dtm_bad', '{"v":2,"coins":1');
    assert.equal(store.load('bad', 'fallback'), 'fallback', '손상된 JSON');
    assert.equal(store.load('none', 7), 7);
    store.remove('settings');
    assert.equal(store.load('settings', null), null);
    // 언어 버튼 = setLang(..., true) → 저장
    setLang('en', true);
    assert.equal(store.load('lang', null), 'en');
    setLang('ko', true);
    assert.equal(store.load('lang', null), 'ko');
    assert.equal(getLang(), 'ko');
    // 게임 저장 왕복 (업적·출석 포함)
    const s = S.newState(8);
    S.runBot(s, S.makeBot('casual', 8), 400);
    S.dailyCheck(s, 20261128);
    S.dailyCheck(s, 20261129);
    store.save('save', { v: S.SAVE_VERSION, seen: 123, state: S.serialize(s) });
    const back = S.deserialize(store.load('save', null).state, 1);
    assert.equal(S.hashState(back), S.hashState(s));
    assert.ok(featCount(back) > 3 && back.daily.gift === 2);
    // 저장소가 예외를 던져도(시크릿·iframe) 메모리로 계속
    const broken = { getItem() { throw new Error('blocked'); }, setItem() { throw new Error('blocked'); }, removeItem() { throw new Error('blocked'); } };
    store.setBackend(broken);
    assert.equal(store.save('x', { a: 1 }), false);
    assert.deepEqual(store.load('x', null), { a: 1 }, '메모리에서 읽힘');
  } finally {
    store.setBackend(null);
  }
});

test('첫 판 안내: 자동 플레이에선 아무것도 안 띄우고 기록도 안 남김 · 방치형도 뒤 안내까지 다 봄 · 한 번씩만', () => {
  const a = S.newState(1);
  const bot = S.makeBot('active', 1);
  const h0 = newHints();
  for (let i = 0; i < 60 * 240; i++) {
    bot.manage(a);
    S.step(a, bot.input(a));
    a.events.length = 0;
    if (i % 10 === 0) assert.equal(pickHint(a, h0, i * 16.7, true), null);
  }
  assert.ok(!a.flags.hintRobot && !a.flags.hintCrunch && !a.flags.rhythm2 && !a.flags.hintFeat, '자동 플레이는 안내 기록을 안 남김');
  assert.ok(a.st.runs > 30 && a.st.maxChain > 15, '안내와 상관없이 자동 플레이 진행');
  // 박자를 전혀 안 맞히는 방치형도 결국 로봇·재질·업적·크런치 안내를 본다 (박자 안내가 뒤를 막지 않음)
  const s = S.newState(2);
  const idle = S.makeBot('idle', 2);
  const h = newHints();
  const seen = new Set();
  let now = 0;
  assert.equal(pickHint(s, h, now), 'banner.hook', '첫 화면은 1.5배 훅');
  for (let i = 0; i < 60 * 60 * 15; i++) {
    idle.manage(s);
    S.step(s, idle.input(s));
    s.events.length = 0;
    now += 1000 / 60;
    const k = pickHint(s, h, now); // 화면은 매 UI 틱마다 고른다 (봇은 결과 화면 첫 틱에 바로 크런치하므로 매 step 확인)
    if (k) seen.add(k);
  }
  for (const k of ['banner.hook', 'banner.buy', 'banner.rhythm', 'banner.robot', 'banner.away', 'banner.mat', 'banner.feat', 'banner.crunch', 'banner.amp']) assert.ok(seen.has(k), `안내 ${k} (본 것: ${[...seen].join(', ')})`);
  assert.ok(!seen.has('banner.rhythm2'), '박자를 안 맞혔으면 PERFECT 후속 안내 없음');
  // 다 본 뒤에는 아무 안내도 없음 (반복 잔소리 없음)
  let extra = 0;
  for (let i = 0; i < 60 * 60 * 5; i++) {
    idle.manage(s);
    S.step(s, idle.input(s));
    s.events.length = 0;
    now += 1000 / 60;
    if (i % 4 === 0 && now > h.until && pickHint(s, h, now)) extra++;
  }
  assert.equal(extra, 0, '모든 안내는 한 번씩만');
  // 아깝다 넛지 조건
  assert.equal(nearBeat({ toppled: false, gapLog: 0.05, maxBoostLog: 0.2, boostLog: 0.1 }), true);
  assert.equal(nearBeat({ toppled: false, gapLog: 0.15, maxBoostLog: 0.2, boostLog: 0.1 }), false);
  assert.equal(nearBeat({ toppled: true, gapLog: 0, maxBoostLog: 0.2, boostLog: 0 }), false);
});

test('빅 크런치 추천: 1km 전엔 없음 · 목표가 멀고 운동량이 충분할 때 · 아주 멀면 기준을 낮춤 · 런 도중에도 깜빡이지 않음', () => {
  const s = S.newState(3);
  assert.equal(S.crunchAdvice(s, 1), false, '해금 전');
  s.cycleBest = 3.2; // 1.6km → 운동량 17
  s.chain = 25;
  s.targetIdx = MOON_IDX;
  s.coins = 0;
  assert.equal(S.crunchAdvice(s, 1), true, '달까지 한참 → 추천');
  assert.equal(S.crunchAdvice(s, 1e30), false, '수입이 엄청나면 금방 닿으니 추천 안 함');
  // 다음 목표까지 2~15분: 지금까지 받은 운동량의 절반 이상일 때만
  const r = (sec) => (S.etaNext(s, 1) * 1) / sec; // ETA 가 sec 초가 되는 수입 속도
  s.momTotal = 100; // 17 < 50
  assert.equal(S.crunchAdvice(s, r(300)), false, '5분 · 운동량 적음');
  assert.equal(S.crunchAdvice(s, r(3600)), true, '1시간 넘게 걸리면 15% 이상이면 추천');
  s.momTotal = 1000; // 17 < 150 (15%)
  assert.equal(S.crunchAdvice(s, r(3600)), false, '너무 적으면 아주 멀어도 추천 안 함');
  s.momTotal = 20;
  s.phase = 'fall';
  assert.equal(S.crunchAdvice(s, 1), true, '런 도중에도 같은 답 (HUD 가 깜빡이지 않게)');
});
