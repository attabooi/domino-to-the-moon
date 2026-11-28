// 달까지 도미노 — 진입점: 루프(고정 60Hz), 입력, 화면 전환, DOM UI, 저장·오프라인, 디버그 훅
import * as B from './balance.js';
import * as S from './sim.js';
import { TARGETS, MOON_IDX, BIG_TARGETS, targetAt, formatNum, formatSize, formatLogSize, formatTime, dominoesNeeded } from './scale.js';
import { createRenderer, resize, render, onEvent, popDomino, resetCamera, text as fxText, spawn } from './render.js';
import * as A from './audio.js';
import { Platform } from './platform.js';
import * as store from './storage.js';
import { t, detectLang, setLang, getLang, applyDom, matName } from './i18n.js';
import { drawTarget, drawDomino, sparkle, TARGET_ART } from './art.js';
import { FEATS, featById, featCount, featBonus, featProgress, featReward, featDone } from './feats.js';
import { newHints, pickHint, nearBeat } from './onboard.js';

const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
const params = new URLSearchParams(location.search);
const AUTOPLAY = params.has('autoplay');
const ACC = clamp(Number(params.get('acc') ?? 0.9) || 0, 0, 1);
const SEED = (Number(params.get('seed')) || ((Date.now() % 1e6) | 0) + 1) >>> 0;
const WARP = Math.max(0, Number(params.get('warp')) || 0);
const OFFLINE = params.has('offline') ? Math.max(0, Number(params.get('offline')) || 0) : null;
const NOSAVE = params.has('nosave') || AUTOPLAY || WARP > 0;
const COVER = params.get('cover');
// 출석 날짜 (?today=YYYYMMDD 로 바꿔 볼 수 있음: 테스트·캡처용)
const todayKey = () => {
  const q = Number(params.get('today'));
  return Number.isInteger(q) && q > 19000101 ? q : S.dayKey(Date.now());
};
const $ = (id) => document.getElementById(id);

// ---- 디버그 훅 (열거되지 않는 getter 라 JSON 직렬화엔 안 나옴) ----
const debug = { errors: [], frames: 0, steps: 0 };
window.__game = debug;
window.addEventListener('error', (e) => debug.errors.push(String(e.message || e)));
window.addEventListener('unhandledrejection', (e) => debug.errors.push(String(e.reason)));

// ---- 설정 · 언어 ----
if (params.has('reset')) store.remove('save');
const settings = Object.assign({ muted: false, reduce: false, music: true }, store.load('settings', {}));
let reduce = !!settings.reduce || (window.matchMedia && matchMedia('(prefers-reduced-motion: reduce)').matches && settings.reduce !== false && store.loadRaw('settings') == null);
let musicPref = settings.music !== false; // 설정의 '음악' (소리 전체 음소거와 따로)
A.setMuted(!!settings.muted || params.has('mute'));
A.setMusic(musicPref && !AUTOPLAY && !params.has('nomusic'));
setLang(detectLang(params));
if (COVER === 'en') setLang('en');
else if (COVER) setLang('ko');
const saveSettings = () => store.save('settings', { muted: A.isMuted(), reduce, music: musicPref });

// ---- 상태 ----
let sim = null;
let lastSeen = null;
if (!NOSAVE) {
  const saved = store.load('save', null);
  if (saved && saved.state) {
    try {
      sim = S.deserialize(saved.state, SEED);
      lastSeen = Number(saved.seen) || null;
    } catch (err) {
      debug.errors.push('load: ' + err);
      sim = null;
    }
  }
}
if (!sim) sim = S.newState(SEED);
const hadSave = sim.st.pushes > 0;
if (WARP > 0) {
  S.runBot(sim, S.makeBot('active', SEED, { acc: ACC }), WARP);
  sim.events.length = 0;
}
const bot = AUTOPLAY ? S.makeBot('active', SEED, { acc: ACC }) : null;

let screen = 'title'; // title | play | paused | crunch | crunching | shop | offline | atlas | celebrate
let prevScreen = 'play';
const canvas = $('game');
const R = createRenderer(canvas);
const body = document.body;

// 타이틀 데모: 1.5배 · 51개 체인이 책상에서 달까지
function newDemo() {
  const d = S.newState(7);
  d.chain = 51;
  d.targetIdx = MOON_IDX;
  d.flags.pushed = 1;
  d.goldenNext = 1e12;
  return d;
}
let demo = newDemo();
let demoHold = 0;

// ---- 레이아웃 ----
let sceneRect = { x: 0, y: 0, w: 1, h: 1 };
let coinTarget = { x: 40, y: 30 };
let topInset = 60;
function layout() {
  const W = window.innerWidth, H = window.innerHeight;
  const land = W >= H * 1.05;
  body.classList.toggle('land', land);
  body.classList.toggle('port', !land);
  if (land) {
    const pw = Math.round(clamp(W * 0.3, 250, 340));
    document.documentElement.style.setProperty('--pw', pw + 'px');
    body.classList.toggle('thin', pw < 290);
  } else {
    body.classList.remove('thin');
    // 패널 높이 = 카드 + 크런치 버튼 실제 높이 (화면의 절반을 넘지 않게)
    const cardsH = $('cards').offsetHeight || 290;
    const cb = $('crunchBtn');
    const extra = cb.classList.contains('hidden') ? 0 : cb.offsetHeight + 6;
    let ph = Math.round(Math.min(H * 0.5, cardsH + extra + 26));
    document.documentElement.style.setProperty('--ph', ph + 'px');
    const pn = $('panel');
    if (pn.offsetParent && pn.scrollHeight > pn.clientHeight + 1) {
      ph = Math.round(Math.min(H * 0.5, ph + pn.scrollHeight - pn.clientHeight + 2));
      document.documentElement.style.setProperty('--ph', ph + 'px');
    }
  }
  body.classList.toggle('short', H < 480);
  const r = $('sceneUI').getBoundingClientRect();
  sceneRect = { x: r.left, y: r.top, w: Math.max(1, r.width), h: Math.max(1, r.height) };
  // 좁은 장면은 HUD 를 두 줄로. 단 키가 낮은 가로 폰·800x450 은 세로 공간이 귀해서 한 줄(compact)로
  const compact = sceneRect.w < 600 && sceneRect.w >= 520 && H < 480;
  body.classList.toggle('narrow', sceneRect.w < 600 && !compact);
  body.classList.toggle('compact', compact);
  const hudR = $('hud').classList.contains('hidden') ? null : $('hud').getBoundingClientRect();
  topInset = hudR ? hudR.bottom - r.top : 0;
  document.documentElement.style.setProperty('--hudh', Math.round(topInset || 60) + 'px');
  resize(R, W, H, sceneRect);
  ladderKey = '';
  const cb = $('coinBox').getBoundingClientRect();
  if (cb.width) coinTarget = { x: cb.left + 20, y: cb.top + cb.height / 2 };
}
window.addEventListener('resize', layout);

// ---- 화면 전환 ----
function show(id, on) {
  $(id).classList.toggle('hidden', !on);
}
function setScreen(next) {
  const was = screen;
  screen = next;
  const playing = next !== 'title';
  body.classList.toggle('playing', playing);
  // 타이틀을 떠날 때: 로고는 위로, 버튼·안내는 아래로 빠지며 사라진다 (입력은 바로 게임으로)
  if (was === 'title' && playing && !reduce && !AUTOPLAY) {
    const ti = $('title');
    ti.classList.add('leaving');
    setTimeout(() => {
      ti.classList.remove('leaving');
      show('title', screen === 'title');
    }, 420);
  } else show('title', next === 'title');
  show('hud', playing);
  show('panel', playing);
  show('pause', next === 'paused');
  show('crunch', next === 'crunch');
  show('shop', next === 'shop');
  show('offline', next === 'offline');
  show('atlas', next === 'atlas');
  show('celebrate', next === 'celebrate');
  if (next === 'play') Platform.gameplayStart();
  else Platform.gameplayStop();
  if (was !== next) layout();
  if (next === 'play') A.resumeAudio();
  // 상점·축하 화면 도중에 돌아왔다면 복귀 보상은 플레이 화면으로 돌아온 뒤에 띄운다
  if (next === 'play' && deferredWelcome) {
    const d = deferredWelcome;
    deferredWelcome = null;
    maybeWelcome(d.away, d.gift);
  }
}

function startGame() {
  if (screen !== 'title') return;
  A.initAudio();
  A.sfxClick();
  resetCamera(R);
  if (!reduce) {
    R.flash = 0.75; // 크림색으로 살짝 덮였다 걷히며 책상 장면이 나타난다
    R.flashCol = '#F6EBD9';
  }
  setScreen('play');
  const away = OFFLINE != null ? OFFLINE : lastSeen ? (Date.now() - lastSeen) / 1000 : 0;
  lastSeen = null;
  const gift = AUTOPLAY || COVER ? 0 : S.dailyCheck(sim, todayKey()) || sim.daily.gift;
  if (!AUTOPLAY && (away > 0 || gift > 0)) maybeWelcome(away, gift);
  refreshUI(true);
  layout();
  if (!AUTOPLAY && !sim.flags.pushed) setTimeout(() => toast(t('toast.yourTurn'), true), 250);
  handleEvents();
}

// ---- 복귀 보상: 자리 비움 수입 + 출석 선물 (한 창에서 같이 받는다) ----
let pendingOffline = null;
let pendingDaily = 0;
let deferredWelcome = null;
function maybeWelcome(sec, giftDay = 0) {
  if (screen !== 'play' && screen !== 'paused' && screen !== 'offline') {
    deferredWelcome = { away: sec, gift: giftDay };
    return false;
  }
  const g = sec > 0 ? S.offlineGain(sim, sec) : null;
  const off = !!g && g.coins > 0;
  if (!off && !(giftDay > 0)) return false;
  pendingOffline = off ? g : null;
  pendingDaily = giftDay > 0 ? giftDay : 0;
  show('offBox', off);
  if (off) {
    $('offText').textContent = t('off.text', { t: formatTime(g.sec, getLang()), n: formatNum(g.runs) });
    $('offCoins').textContent = formatNum(g.coins);
    $('offInfo').textContent = t('off.info', { e: Math.round(g.eff * 100), h: Math.round(g.cap / 3600) });
  }
  show('dailyBox', pendingDaily > 0);
  if (pendingDaily) renderDaily();
  $('offTitle').textContent = off && pendingDaily ? t('off.both', { n: pendingDaily }) : off ? t('off.title') : t('daily.title', { n: pendingDaily });
  show('offDouble', Platform.hasRewarded);
  A.sfxFeat(1);
  setScreen('offline');
  return true;
}
// 출석: 7칸 점(받은 날 ✓ · 오늘은 굵은 테두리와 숫자) + 오늘 선물 + 내일 예고
function renderDaily() {
  const n = pendingDaily;
  $('dailyName').textContent = t('daily.gift', { n });
  $('dailyCoins').textContent = formatNum(S.dailyGift(sim, n));
  $('dailyNext').textContent = t('daily.next', { n: n + 1 });
  const dots = $('dailyDots');
  dots.innerHTML = '';
  const base = Math.floor((n - 1) / 7) * 7;
  for (let d = base + 1; d <= base + 7; d++) {
    const el = document.createElement('i');
    el.className = d < n ? 'got' : d === n ? 'today' : '';
    el.textContent = d < n ? '✓' : String(d);
    dots.appendChild(el);
  }
}
function takeOffline(mult = 1) {
  if (!pendingOffline && !pendingDaily) return setScreen('play');
  if (pendingOffline) {
    const g = S.applyOffline(sim, pendingOffline.sec);
    if (mult > 1 && g.coins > 0) S.grantCoins(sim, g.coins * (mult - 1));
  }
  if (pendingDaily) S.claimDaily(sim, mult);
  pendingOffline = null;
  pendingDaily = 0;
  A.sfxGift();
  const r = $('offTake').getBoundingClientRect();
  setScreen('play');
  if (r.width) coinBurst(r.left + r.width / 2, r.top, 14);
  handleEvents();
  persist();
}
// 화면 좌표(CSS px)에서 동전이 튀어 올라 코인 카운터로 날아간다 / 반짝이가 퍼진다
function coinBurst(x, y, n) {
  const d = R.dpr;
  for (let i = 0; i < n; i++) spawn(R, { kind: 'coin', x: x * d + (Math.random() - 0.5) * 60 * d, y: y * d, vx: 0, vy: -(250 + Math.random() * 380) * d, life: 0, max: 0.75 + Math.random() * 0.45, size: 9 });
}
function sparkBurst(x, y, n, color = '#FFC94A') {
  const d = R.dpr;
  for (let i = 0; i < n; i++) {
    const a = Math.random() * Math.PI * 2, sp = (120 + Math.random() * 260) * d;
    spawn(R, { kind: 'spark', x: x * d, y: y * d, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp, life: 0, max: 0.5 + Math.random() * 0.3, size: 8, color: i % 2 ? color : '#FFF6DA', drag: 3 });
  }
}
$('offTake').addEventListener('click', () => takeOffline(1));
$('offDouble').addEventListener('click', async () => {
  const ok = await Platform.rewardedBreak();
  takeOffline(ok ? 2 : 1);
});

// ---- 저장 ----
let saveT = 0;
function persist() {
  if (NOSAVE) return;
  store.save('save', { v: S.SAVE_VERSION, seen: Date.now(), state: S.serialize(sim) });
}
window.addEventListener('pagehide', persist);
document.addEventListener('visibilitychange', () => {
  if (document.hidden) {
    persist();
    hiddenAt = Date.now();
    if (screen === 'play' && !AUTOPLAY) togglePause();
    A.suspendAudio();
  } else {
    if (hiddenAt && screen !== 'title' && !AUTOPLAY) {
      const away = (Date.now() - hiddenAt) / 1000;
      const gift = S.dailyCheck(sim, todayKey()); // 자정을 넘겨 돌아왔으면 출석 선물도
      if ((away >= B.OFF_MIN && sim.up.robot > 0) || gift > 0) maybeWelcome(away, gift);
    }
    hiddenAt = 0;
    if (screen === 'play') A.resumeAudio();
  }
});
let hiddenAt = 0;
if (!store.available()) document.querySelectorAll('.storeWarn').forEach((el) => el.classList.remove('hidden'));

// ---- 입력: 탭 대기열 (박자 판정은 이벤트 시각으로) ----
const taps = [];
function queueTap(when = performance.now()) {
  if (taps.length < 4) taps.push(when);
}
canvas.addEventListener('pointerdown', (e) => {
  if (e.pointerType === 'mouse' && e.button !== 0) return;
  A.initAudio();
  if (screen === 'title') return startGame();
  if (screen !== 'play') return;
  const x = e.clientX, y = e.clientY;
  if (x < sceneRect.x || y < sceneRect.y || x > sceneRect.x + sceneRect.w || y > sceneRect.y + sceneRect.h) return;
  queueTap(e.timeStamp && e.timeStamp > 1e3 && e.timeStamp <= performance.now() + 5 ? e.timeStamp : performance.now());
});
$('title').addEventListener('pointerdown', (e) => {
  if (e.target.closest('.tcorner')) return;
  A.initAudio();
  startGame();
});
$('againBtn').addEventListener('pointerdown', (e) => {
  e.stopPropagation();
  A.initAudio();
  if (screen === 'play') queueTap(performance.now());
});

const KEYS = { Digit1: 0, Digit2: 1, Digit3: 2, Digit4: 3, Digit5: 4, Numpad1: 0, Numpad2: 1, Numpad3: 2, Numpad4: 3, Numpad5: 4 };
window.addEventListener('keydown', (e) => {
  A.initAudio();
  const c = e.code;
  if (c === 'Space' || c === 'Enter') {
    e.preventDefault();
    if (document.activeElement && document.activeElement !== document.body) document.activeElement.blur();
    if (e.repeat) return;
    if (screen === 'title') return startGame();
    if (screen === 'play') return queueTap(performance.now());
    if (screen === 'offline') return takeOffline(1);
    if (screen === 'paused') return togglePause();
    if (screen === 'shop') return startUniverse();
    if (screen === 'crunch') return doCrunch();
    if (screen === 'atlas') return closeAtlas();
    if (screen === 'celebrate') return closeCelebrate();
    return;
  }
  if (c === 'KeyP' || c === 'Escape') {
    if (screen === 'play' || screen === 'paused') togglePause();
    else if (screen === 'atlas') closeAtlas();
    else if (screen === 'crunch') setScreen('play');
    else if (screen === 'celebrate') closeCelebrate();
    else if (screen === 'shop' && shopMid) startUniverse();
    return;
  }
  if (c === 'KeyM') return toggleMute();
  if (screen === 'atlas' && (c === 'ArrowLeft' || c === 'ArrowRight')) {
    e.preventDefault();
    return switchTab(collTab === 'atlas' ? 'feats' : 'atlas');
  }
  if (screen === 'shop' && c in KEYS && KEYS[c] < S.MOM_IDS.length) return buyMomCard(S.MOM_IDS[KEYS[c]], e.repeat);
  if (screen !== 'play') return;
  if (c in KEYS) {
    const id = S.UPGRADE_IDS[KEYS[c]];
    if (e.shiftKey) buyMax(id);
    else tryBuy(id, e.repeat);
    return;
  }
  if (c === 'KeyC' && S.crunchUnlocked(sim)) openCrunch();
});
document.addEventListener('pointerup', () => {
  const a = document.activeElement;
  if (a && a.tagName === 'BUTTON') a.blur();
});
window.addEventListener('blur', () => stopHold());
document.addEventListener('contextmenu', (e) => e.preventDefault());

// ---- 업그레이드 카드 (누르고 있으면 연속 구매) ----
const ICON = { domino: 'i-domino', mat: 'i-mat', restack: 'i-restack', robot: 'i-robot', metro: 'i-metro' };
const cards = {};
for (const [i, id] of S.UPGRADE_IDS.entries()) {
  const b = document.createElement('button');
  b.className = 'card';
  b.dataset.id = id;
  // 살 수 없을 때는 가격표가 모인 만큼 차오른다 (--p, 색만이 아니라 채워진 길이로도 구분)
  b.innerHTML = `<span class="ic"><svg class="ico"><use href="#${ICON[id]}"/></svg></span><span class="tx"><b></b><small></small></span><span class="cost"><svg class="ico"><use href="#i-coin"/></svg><b></b></span><kbd class="pc">${i + 1}</kbd>`;
  const el = { b, name: b.querySelector('.tx b'), desc: b.querySelector('.tx small'), cost: b.querySelector('.cost b'), costBox: b.querySelector('.cost'), progW: -1, cache: {} };
  cards[id] = el;
  b.addEventListener('pointerdown', (e) => {
    if (e.pointerType === 'mouse' && e.button !== 0) return;
    e.preventDefault();
    A.initAudio();
    startHold((rep) => tryBuy(id, rep));
  });
  b.addEventListener('pointerup', stopHold);
  b.addEventListener('pointerleave', stopHold);
  b.addEventListener('pointercancel', stopHold);
  b.addEventListener('click', (e) => {
    if (e.detail === 0) tryBuy(id); // 키보드로 누른 클릭
  });
  $('cards').appendChild(b);
}
let hold = null;
// 누르고 있으면 점점 빨라지며 반복 구매. buyFn(repeat)
function startHold(buyFn) {
  stopHold();
  buyFn(false);
  let gap = 110;
  hold = { timer: setTimeout(function rep() {
    if (!hold) return;
    buyFn(true);
    gap = Math.max(40, gap * 0.88);
    hold.timer = setTimeout(rep, gap);
  }, 380) };
}
function stopHold() {
  if (hold) clearTimeout(hold.timer);
  hold = null;
}
function tryBuy(id, repeat = false) {
  if (screen !== 'play') return false;
  if (!S.isUnlocked(sim, id) || S.isMaxed(sim, id)) return false;
  if (!S.canBuy(sim, id)) {
    if (!repeat) A.sfxDeny();
    return false;
  }
  S.buy(sim, id);
  // 빠르게 세 번 이상 누르면 '누르고 있기' 요령을 한 번 알려 준다
  if (!repeat && !sim.flags.hintHold) {
    const now = performance.now();
    quickBuys.push(now);
    while (quickBuys.length && now - quickBuys[0] > 1600) quickBuys.shift();
    if (quickBuys.length >= 3) {
      sim.flags.hintHold = 1;
      toast(t('card.hold'));
    }
  }
  handleEvents();
  return true;
}
const quickBuys = [];
function buyMax(id) {
  let n = 0;
  while (n < 500 && tryBuy(id, true)) n++;
  return n;
}

// ---- 빅 크런치 · 운동량 상점 ----
function openCrunch() {
  if (!S.crunchUnlocked(sim) || screen !== 'play') return;
  const g = S.crunchGain(sim);
  $('crGain').textContent = formatNum(g);
  $('crInfo').textContent = t('crunch.info', { size: formatLogSize(sim.cycleBest, getLang()), r: S.ratio(sim).toFixed(2) });
  const nextLog = Math.floor(sim.cycleBest) + 1;
  const ng = B.momentumGain(nextLog);
  $('crBigger').textContent = ng > g ? t('crunch.bigger', { size: formatLogSize(nextLog, getLang()), n: formatNum(ng) }) : '';
  A.sfxClick();
  setScreen('crunch');
}
function doCrunch() {
  if (screen !== 'crunch') return;
  // 런 도중이면 끝까지 빨리 돌린 뒤 크런치
  for (let i = 0; i < 60 * 40 && sim.phase === 'fall'; i++) {
    S.step(sim, null);
    sim.events.length = 0;
  }
  if (!S.canCrunch(sim)) return setScreen('play');
  // 지금 우주가 한 점으로 빨려 들어가는 연출 → 그다음 실제 초기화와 상점
  A.sfxCrunch();
  setScreen('crunching');
  R.crunchT = performance.now() / 1000;
  setTimeout(() => {
    const g = S.crunch(sim);
    Platform.happytime();
    handleEvents();
    R.crunchT = 0;
    R.flash = 1;
    R.flashCol = '#FFFFFF';
    resetCamera(R);
    persist();
    if (g) openShop();
    else setScreen('play');
  }, reduce ? 150 : 1000);
}
const MOM_ICON = { amp: 'i-amp', head: 'i-head', gold: 'i-gold', off: 'i-off' };
const momCards = {};
for (const id of S.MOM_IDS) {
  const b = document.createElement('button');
  b.className = 'card';
  b.innerHTML = `<span class="ic"><svg class="ico"><use href="#${MOM_ICON[id]}"/></svg></span><span class="tx"><b></b><small></small></span><span class="cost"><b></b></span>`;
  b.dataset.id = id;
  b.addEventListener('pointerdown', (e) => {
    if (e.pointerType === 'mouse' && e.button !== 0) return;
    e.preventDefault();
    A.initAudio();
    startHold((rep) => buyMomCard(id, rep));
  });
  b.addEventListener('pointerup', stopHold);
  b.addEventListener('pointerleave', stopHold);
  b.addEventListener('pointercancel', stopHold);
  b.addEventListener('click', (e) => {
    if (e.detail === 0) buyMomCard(id); // 키보드로 누른 클릭
  });
  momCards[id] = { b, name: b.querySelector('.tx b'), desc: b.querySelector('.tx small'), cost: b.querySelector('.cost b') };
  $('momCards').appendChild(b);
}
function buyMomCard(id, repeat = false) {
  if (screen !== 'shop') return false;
  const c = momCards[id];
  if (S.buyMom(sim, id)) {
    A.sfxBuy('mom');
    c.b.classList.remove('bump');
    void c.b.offsetWidth;
    c.b.classList.add('bump');
    renderShop();
    return true;
  }
  if (!repeat) A.sfxDeny();
  return false;
}
function renderShop() {
  $('shopMom').innerHTML = t('shop.mom', { n: formatNum(sim.mom) });
  show('shopTip', sim.crunches === 1 && sim.mu.amp < 3 && !shopMid);
  for (const id of S.MOM_IDS) {
    const c = momCards[id];
    const lv = sim.mu[id];
    const max = B.MOM_UPGRADES.find((u) => u.id === id).max;
    const cost = S.momCostOf(sim, id);
    c.name.textContent = t(`shop.${id}.name`) + ` Lv.${lv}`;
    let d = '';
    if (id === 'amp') {
      const a = B.ratioOf(lv), b2 = B.ratioOf(lv + 1);
      d = t('shop.amp.desc', { a: a.toFixed(2), b: b2.toFixed(2), n: dominoesNeeded(TARGETS[MOON_IDX].h, lv >= max ? a : b2) });
    } else if (id === 'head') d = t('shop.head.desc', { a: B.START_CHAIN + lv, b: B.START_CHAIN + lv + 1 });
    else if (id === 'gold') d = t('shop.gold.desc');
    else d = t('shop.off.desc', { a: Math.round(B.offlineEff(lv) * 100), b: Math.round(B.offlineEff(lv + 1) * 100), h: Math.round(B.offlineCap(lv + 1) / 3600) });
    c.desc.textContent = d;
    const maxed = lv >= max;
    c.cost.textContent = maxed ? t('shop.maxed') : '◆ ' + formatNum(cost);
    c.b.classList.toggle('no', !maxed && sim.mom < cost);
    c.b.classList.toggle('max', maxed);
  }
}
// mid = 크런치 직후가 아니라 일시정지에서 연 상점 (남은 운동량 쓰기) → 닫으면 일시정지로
let shopMid = false;
function openShop(mid = false) {
  shopMid = mid;
  $('shopGo').textContent = t(mid ? 'shop.back' : 'shop.go');
  renderShop();
  setScreen('shop');
}
async function startUniverse() {
  if (screen !== 'shop') return;
  A.sfxClick();
  if (shopMid) {
    shopMid = false;
    renderPause();
    setScreen('paused');
    persist();
    return;
  }
  await Platform.commercialBreak();
  resetCamera(R);
  setScreen('play');
  refreshUI(true);
  persist();
}
$('crunchBtn').addEventListener('click', openCrunch);
$('crGo').addEventListener('click', doCrunch);
$('crCancel').addEventListener('click', () => setScreen('play'));
$('shopGo').addEventListener('click', startUniverse);

// ---- 일시정지 · 음소거 · 옵션 · 도감 ----
function togglePause() {
  if (screen === 'play') {
    renderPause();
    setScreen('paused');
    A.suspendAudio();
  } else if (screen === 'paused') {
    setScreen('play');
  }
}
function toggleMute() {
  A.setMuted(!A.isMuted());
  saveSettings();
  refreshMute();
  if (screen === 'paused') renderPause();
}
function refreshMute() {
  const icon = A.isMuted() ? '#i-mute' : '#i-sound';
  for (const id of ['muteBtn', 'titleMute']) $(id).querySelector('use').setAttribute('href', icon);
}
function renderPause() {
  const onOff = (v) => t(v ? 'pause.on' : 'pause.off');
  $('optSound').textContent = t('pause.sound', { v: onOff(!A.isMuted()) });
  $('optMusic').textContent = t('pause.music', { v: onOff(musicPref) });
  $('optMotion').textContent = t('pause.motion', { v: onOff(reduce) });
  for (const id of ['optSound', 'optMusic', 'optMotion']) $(id).setAttribute('aria-pressed', String(id === 'optSound' ? !A.isMuted() : id === 'optMusic' ? musicPref : reduce));
  show('optShop', sim.crunches > 0);
  $('optShop').textContent = t('pause.shop', { n: formatNum(sim.mom) });
  const st = sim.st;
  const judged = st.perfect + st.good + st.miss;
  const rows = [
    ['stats.time', formatTime(st.time, getLang())],
    ['stats.runs', formatNum(st.runs)],
    ['stats.best', formatLogSize(sim.best, getLang())],
    ['stats.atlas', `${Math.min(sim.atlas, TARGETS.length)}/${TARGETS.length}`],
    ['stats.perfect', judged ? Math.round((st.perfect / judged) * 100) + '%' : '-'],
    ['stats.combo', formatNum(st.maxStreak)],
    ['stats.crunch', formatNum(sim.crunches)],
    ['stats.amp', '×' + S.ratio(sim).toFixed(2)],
    ['stats.feats', `${featCount(sim)}/${FEATS.length}`],
    ['stats.bonus', '+' + Math.round(sim.fb * 100) + '%'],
    ['stats.daily', t('stats.days', { n: sim.daily.streak || 0 })],
    ['stats.away', sim.up.robot > 0 ? '+' + formatNum(S.offlineGain(sim, 3600).coins) : '-'],
  ];
  $('stats').innerHTML = rows.map(([k, v]) => `<div><span>${t(k)}</span><b>${v}</b></div>`).join('');
}
$('pauseBtn').addEventListener('click', togglePause);
$('resumeBtn').addEventListener('click', togglePause);
$('muteBtn').addEventListener('click', toggleMute);
$('titleMute').addEventListener('click', (e) => {
  e.stopPropagation();
  toggleMute();
});
$('optSound').addEventListener('click', toggleMute);
$('optMusic').addEventListener('click', () => {
  musicPref = !musicPref;
  A.setMusic(musicPref && !AUTOPLAY && !params.has('nomusic'));
  saveSettings();
  A.sfxTab();
  renderPause();
});
$('optMotion').addEventListener('click', () => {
  reduce = !reduce;
  body.classList.toggle('reduce', reduce);
  saveSettings();
  renderPause();
});
$('optShop').addEventListener('click', () => {
  if (screen === 'paused' && sim.crunches > 0) openShop(true);
});
function switchLang() {
  setLang(getLang() === 'ko' ? 'en' : 'ko', true);
  applyDom();
  for (const c of Object.values(cards)) c.cache = {};
  ladderKey = '';
  bannerKey = null;
  refreshUI(true);
  refreshBadge();
  if (screen === 'paused') renderPause();
  titleBest();
  A.sfxTab();
}
$('langBtn').addEventListener('click', (e) => {
  e.stopPropagation();
  switchLang();
});
$('optLang').addEventListener('click', switchLang);
// ---- 컬렉션: 스케일 도감 | 업적 (탭 두 개) ----
let collTab = 'atlas';
function openAtlas(tab) {
  if (screen !== 'play' && screen !== 'paused') return;
  prevScreen = screen;
  collTab = tab === 'feats' || tab === 'atlas' ? tab : (sim.flags.featNew || 0) > 0 ? 'feats' : 'atlas';
  renderColl();
  A.sfxClick();
  setScreen('atlas');
}
function closeAtlas() {
  if (prevScreen === 'paused') renderPause();
  setScreen(prevScreen === 'paused' ? 'paused' : 'play');
}
function switchTab(tab) {
  if (screen !== 'atlas' || tab === collTab) return;
  collTab = tab;
  A.sfxTab();
  renderColl();
}
function renderColl() {
  const feats = collTab === 'feats';
  for (const [id, on] of [['tabAtlas', !feats], ['tabFeats', feats]]) {
    $(id).classList.toggle('on', on);
    $(id).setAttribute('aria-selected', String(on));
  }
  $('atlasCount').textContent = `${Math.min(sim.atlas, TARGETS.length)}/${TARGETS.length}`;
  $('featCount').textContent = `${featCount(sim)}/${FEATS.length}`;
  show('atlasGrid', !feats);
  show('featPane', feats);
  if (feats) {
    buildFeats();
    sim.flags.featNew = 0;
    refreshBadge();
  } else buildAtlas();
}
$('atlasBtn').addEventListener('click', () => openAtlas());
$('optAtlas').addEventListener('click', () => openAtlas('atlas'));
$('optFeats').addEventListener('click', () => openAtlas('feats'));
$('tabAtlas').addEventListener('click', () => switchTab('atlas'));
$('tabFeats').addEventListener('click', () => switchTab('feats'));
$('atlasClose').addEventListener('click', closeAtlas);

// 업적 목록: 아이콘 · 이름 · 설명 · 진행 막대(미달성) · 보상(+%) · '✓ 달성' 또는 '7 / 10'
function featIcon(f) {
  const box = document.createElement('span');
  box.className = 'fic';
  if (f.icon.startsWith('t:')) {
    const T = TARGETS.find((x) => x.id === f.icon.slice(2)) || TARGETS[0];
    box.appendChild(targetThumb(T, 34, true));
  } else box.innerHTML = `<svg class="ico"><use href="#${f.icon}"/></svg>`;
  return box;
}
function featProgText(f) {
  const v = f.val(sim), L = getLang();
  if (f.fmt === 'size') return formatLogSize(Math.max(B.LOG_H0, v), L) + ' / ' + formatLogSize(f.goal, L);
  if (f.fmt === 'coin') return formatNum(sim.st.earned) + ' / ' + formatNum(Math.pow(10, f.goal));
  if (f.fmt === 'x') return '×' + v.toFixed(1) + ' / ×' + f.goal.toFixed(1);
  if (f.fmt === 'amp') return '×' + B.ratioOf(v).toFixed(2) + ' / ×' + B.ratioOf(f.goal).toFixed(2);
  if (f.fmt === 'time') return formatTime(Math.min(v, f.goal), L) + ' / ' + formatTime(f.goal, L);
  return formatNum(Math.min(Math.floor(v), f.goal)) + ' / ' + formatNum(f.goal);
}
function buildFeats() {
  const box = $('featList');
  box.innerHTML = '';
  $('featBonus').innerHTML = t('feats.bonus', { p: Math.round(sim.fb * 100) });
  for (const f of FEATS) {
    const done = featDone(sim, f);
    const row = document.createElement('div');
    row.className = 'feat' + (done ? ' done' : '');
    const tx = document.createElement('span');
    tx.className = 'ftx';
    const nm = document.createElement('b');
    nm.textContent = t('feat.' + f.id);
    const ds = document.createElement('small');
    ds.textContent = t('feat.' + f.id + '.d');
    tx.append(nm, ds);
    if (!done) {
      const bar = document.createElement('i');
      bar.className = 'fbar';
      bar.innerHTML = '<i></i>';
      bar.firstChild.style.width = Math.round(featProgress(sim, f) * 100) + '%';
      tx.appendChild(bar);
    }
    const rw = document.createElement('span');
    rw.className = 'frw';
    const pc = document.createElement('b');
    pc.textContent = '+' + Math.round(featReward(f) * 100) + '%';
    const st = document.createElement('small');
    st.textContent = done ? '✓ ' + t('feats.done') : featProgText(f);
    rw.append(pc, st);
    row.append(featIcon(f), tx, rw);
    box.appendChild(row);
  }
}
// 목표물 작은 그림 (도감 칸 · 사다리 · 업적 아이콘 공용)
function targetThumb(T, size, round) {
  const dpr = Math.min(2, window.devicePixelRatio || 1);
  const cv = document.createElement('canvas');
  cv.width = size * dpr;
  cv.height = size * dpr;
  cv.style.width = size + 'px';
  cv.style.height = size + 'px';
  const c = cv.getContext('2d');
  c.scale(dpr, dpr);
  const m = size / 2;
  const H = (size * 0.72) / Math.max(1, T.aspect * 0.9);
  if (round && TARGET_ART[T.kind].space) {
    c.fillStyle = '#0D1240';
    c.beginPath();
    c.arc(m, m, m - 1, 0, Math.PI * 2);
    c.fill();
  }
  drawTarget(c, T, m - (T.aspect * H) / 2, m + H / 2, H, 0, {});
  return cv;
}
// 새 업적 배지 (HUD 도감 버튼 · 업적 탭)
function refreshBadge() {
  const n = sim.flags.featNew || 0;
  for (const id of ['featBadge', 'tabBadge']) {
    $(id).textContent = '★' + n;
    show(id, n > 0);
  }
  $('atlasBtn').setAttribute('aria-label', t('hud.atlas') + (n > 0 ? ' · ' + t('hud.newFeats', { n }) : ''));
}
// 열린 업적은 런이 끝난 뒤(박자 구간엔 방해하지 않게) 토스트 하나로 묶어서 알린다
let featQueue = [];
function flushFeats() {
  if (!featQueue.length) return;
  if (screen === 'play' && sim.phase === 'fall') return;
  const list = featQueue;
  featQueue = [];
  const p = Math.round(sim.fb * 100);
  const rw = Math.round(list.reduce((a, f) => a + featReward(f), 0) * 100);
  toast(list.length === 1 ? t('toast.feat', { name: t('feat.' + list[0].id), r: rw, p }) : t('toast.feats', { n: list.length, r: rw, p }), 'feat');
  A.sfxFeat(Math.max(...list.map((f) => f.tier)));
  if (!AUTOPLAY) sim.flags.featNew = (sim.flags.featNew || 0) + list.length;
  refreshBadge();
  const r = $('atlasBtn').getBoundingClientRect();
  if (r.width && !reduce && screen === 'play') sparkBurst(r.left + r.width / 2, r.top + r.height / 2, 12);
  if (screen === 'atlas' && collTab === 'feats') renderColl();
}
function buildAtlas() {
  const grid = $('atlasGrid');
  grid.innerHTML = '';
  const dpr = Math.min(2, window.devicePixelRatio || 1);
  TARGETS.forEach((T, i) => {
    const known = i < sim.atlas;
    const cell = document.createElement('div');
    cell.className = 'acell' + (known ? '' : ' unk') + (i === sim.atlas ? ' next' : '');
    const cv = document.createElement('canvas');
    cv.width = 64 * dpr;
    cv.height = 64 * dpr;
    const c = cv.getContext('2d');
    c.scale(dpr, dpr);
    const H = 46 / Math.max(1, T.aspect * 0.9);
    const left = 32 - (T.aspect * H) / 2;
    if (TARGET_ART[T.kind].space) {
      c.fillStyle = '#0D1240';
      c.beginPath();
      c.arc(32, 32, 31, 0, Math.PI * 2);
      c.fill();
    }
    drawTarget(c, T, left, 32 + H / 2, H, 0, { mood: known ? 'idle' : 'idle' });
    if (!known) {
      c.globalCompositeOperation = 'source-atop';
      c.fillStyle = '#5a5060';
      c.fillRect(0, 0, 64, 64);
      c.globalCompositeOperation = 'source-over';
    }
    cell.appendChild(cv);
    const nm = document.createElement('b');
    nm.textContent = known || i === sim.atlas ? (getLang() === 'ko' ? T.ko : T.en) : t('atlas.unknown');
    const sz = document.createElement('small');
    sz.textContent = known || i === sim.atlas ? formatSize(T.h, getLang()) : '';
    cell.append(nm, sz);
    if (known) cell.title = getLang() === 'ko' ? T.fko : T.fen;
    grid.appendChild(cell);
  });
}

// ---- 큰 순간: 달·우주를 처음 넘어뜨렸을 때 (제목이 한 약속을 지킨 순간) ----
let pendingCel = null;
function openCelebrate(T, n) {
  const key = T.id === 'universe' ? 'universe' : 'moon';
  $('celTitle').textContent = t(`cel.${key}.title`);
  $('celSub').innerHTML = t(`cel.${key}.sub`, { n: Math.round(n) });
  const st = sim.st;
  const rows = [['cel.time', formatTime(st.time, getLang())], ['cel.runs', formatNum(st.runs)], ['cel.perfect', formatNum(st.perfect)]];
  $('celStats').innerHTML = rows.map(([k, v]) => `<div><b>${v}</b><span>${t(k)}</span></div>`).join('');
  $('celNext').textContent = t(`cel.next.${key}`);
  drawCelebrateArt(T);
  A.sfxFanfare();
  buzz([40, 60, 40, 60, 120]);
  setScreen('celebrate');
}
function drawCelebrateArt(T) {
  const cv = $('celArt');
  const dpr = Math.min(2, window.devicePixelRatio || 1);
  cv.width = 150 * dpr;
  cv.height = 150 * dpr;
  const c = cv.getContext('2d');
  c.setTransform(dpr, 0, 0, dpr, 0, 0);
  c.fillStyle = '#0D1240';
  c.beginPath();
  c.arc(75, 75, 73, 0, Math.PI * 2);
  c.fill();
  for (let i = 0; i < 9; i++) sparkle(c, 75 + Math.cos(i * 2.4) * (30 + ((i * 17) % 40)), 75 + Math.sin(i * 2.4) * (30 + ((i * 23) % 38)), 2.5 + (i % 3), '#FFF6DA');
  // 기울며 넘어가는 목표물 + 거기에 기댄 도미노
  drawTarget(c, T, 58, 124, 76, 0, { tip: 0.4, mood: 'dizzy' });
  drawDomino(c, 50, 124, 62, 0.62, sim.mat, 7, {});
  c.strokeStyle = '#FFC94A';
  c.lineWidth = 4;
  c.beginPath();
  c.arc(75, 75, 72, 0, Math.PI * 2);
  c.stroke();
}
function closeCelebrate() {
  if (screen !== 'celebrate') return;
  A.sfxClick();
  setScreen('play');
}
$('celGo').addEventListener('click', closeCelebrate);

// ---- 스케일 사다리: 다음 목표물 몇 개 + 달 ----
let ladderKey = '';
function buildLadder() {
  const r = S.ratio(sim);
  const key = sim.targetIdx + '|' + sim.chain + '|' + r + '|' + getLang();
  if (key === ladderKey) return;
  ladderKey = key;
  const box = $('ladderRows');
  box.innerHTML = '';
  const L = getLang();
  const idx = [];
  for (let i = sim.targetIdx; i < sim.targetIdx + 4; i++) idx.push(i);
  if (sim.targetIdx + 4 <= MOON_IDX) idx.push(MOON_IDX);
  const dpr = Math.min(2, window.devicePixelRatio || 1);
  for (const i of idx) {
    const T = targetAt(i);
    const row = document.createElement('div');
    row.className = 'lrow' + (i === sim.targetIdx ? ' now' : '') + (i === MOON_IDX ? ' moon' : '');
    const cv = document.createElement('canvas');
    cv.width = 40 * dpr;
    cv.height = 40 * dpr;
    const c = cv.getContext('2d');
    c.scale(dpr, dpr);
    const H = 30 / Math.max(1, T.aspect * 0.85);
    if (TARGET_ART[T.kind].space) {
      c.fillStyle = '#0D1240';
      c.beginPath();
      c.arc(20, 20, 19, 0, Math.PI * 2);
      c.fill();
    }
    drawTarget(c, T, 20 - (T.aspect * H) / 2, 20 + H / 2, H, 0, {});
    const need = dominoesNeeded(T.h, r) - sim.chain;
    const tx = document.createElement('div');
    tx.innerHTML = `<b></b><small></small>`;
    tx.firstChild.textContent = L === 'ko' ? T.ko : T.en;
    tx.lastChild.textContent = formatSize(T.h, L) + ' · ' + t('ladder.in', { n: dominoesNeeded(T.h, r) });
    const em = document.createElement('em');
    em.textContent = need > 0 ? t('ladder.need', { n: need }) : t('hud.ready');
    row.append(cv, tx, em);
    box.appendChild(row);
  }
  fitLadder();
}
// 패널 남는 높이에 맞게 사다리 줄 수를 줄인다 (마지막 '달' 줄은 남김)
function fitLadder() {
  const lad = $('ladder'), box = $('ladderRows');
  if (!lad.offsetParent) return;
  let guard = 8;
  while (guard-- > 0 && box.children.length > 1 && lad.scrollHeight > lad.clientHeight + 1) box.children[box.children.length - 2].remove();
  lad.style.visibility = lad.scrollHeight > lad.clientHeight + 1 ? 'hidden' : '';
}

// ---- 안내 배너 · 토스트 ----
let bannerKey = null;
function banner(key) {
  const vars = key === 'banner.amp' ? { r: S.ratio(sim).toFixed(2) } : null;
  const text = key ? t(key, vars) : '';
  if (bannerKey === key && $('banner').textContent === text) return;
  bannerKey = key;
  const el = $('banner');
  if (!key) return show('banner', false);
  el.textContent = text;
  show('banner', true);
  el.style.animation = 'none';
  void el.offsetWidth;
  el.style.animation = '';
}
// kind: true/'gold' 금색 · 'feat' 업적(트로피 아이콘)
function toast(msg, kind = false) {
  const box = $('toasts');
  while (box.children.length >= 3) box.firstChild.remove();
  const el = document.createElement('div');
  el.className = 'toast' + (kind === 'feat' ? ' feat' : kind ? ' gold' : '');
  if (kind === 'feat') el.innerHTML = '<svg class="ico" aria-hidden="true"><use href="#i-trophy"/></svg>';
  el.appendChild(document.createTextNode(msg));
  box.appendChild(el);
  setTimeout(() => el.remove(), kind === 'feat' ? 3200 : 2700);
}
// 첫 판 안내는 onboard.js 가 고른다 (한 번 본 안내는 다시 안 나옴)
const hint = newHints();
let nudgeNext = 0;
let nudgeGap = 45000;
function hints(now) {
  // 창(일시정지·상점·복귀 보상 등)이 떠 있으면 안내를 쉬게 한다 (한 번뿐인 안내를 창 뒤에서 흘려보내지 않게)
  if (screen !== 'play') return banner(null);
  // 다음 목표가 너무 멀면 회차마다 한 번 '빅 크런치 추천' 배너
  if (!AUTOPLAY && advise && sim.flags.adv !== sim.crunches + 1 && sim.phase !== 'fall') {
    sim.flags.adv = sim.crunches + 1;
    hint.key = 'banner.advise';
    hint.until = now + 4500;
  }
  const key = pickHint(sim, hint, now, AUTOPLAY);
  if (hint.toast) toast(t(hint.toast), true);
  banner(key);
}

// ---- HUD · 카드 · 결과 카드 갱신 (바뀐 것만 DOM 에 씀) ----
const cache = {};
function setText(id, v) {
  if (cache[id] === v) return;
  cache[id] = v;
  $(id).textContent = v;
}
function cardText(id) {
  const lv = S.levelOf(sim, id);
  if (id === 'domino') return [t('card.domino.name'), t('card.domino.desc', { a: sim.chain, b: sim.chain + 1 })];
  if (id === 'mat') return [t('card.mat.name') + ' · ' + matName(sim.mat), t('card.mat.desc', { a: matName(sim.mat), b: matName(sim.mat + 1) })];
  if (id === 'restack') return [t('card.restack.name'), `Lv.${lv} · ` + t('card.restack.desc', { a: B.restackDur(lv).toFixed(2), b: B.restackDur(lv + 1).toFixed(2) })];
  if (id === 'robot') return [t('card.robot.name'), lv ? `Lv.${lv} · ` + t('card.robot.desc', { a: B.robotDelay(lv).toFixed(2), b: B.robotDelay(lv + 1).toFixed(2) }) : t('card.robot.desc0')];
  if (id === 'metro') return [t('card.metro.name'), `Lv.${lv} · ` + t('card.metro.desc', { a: Math.round(S.metroChance(sim) * 100), b: Math.round(Math.min(0.9, B.METRO_P * (lv + 1)) * 100), c: B.comboCap(lv + 1).toFixed(2).replace(/0$/, '') })];
  return ['', ''];
}
function refreshCards(force) {
  for (const id of S.UPGRADE_IDS) {
    const c = cards[id];
    const unlocked = S.isUnlocked(sim, id);
    const maxed = S.isMaxed(sim, id);
    const cost = S.costOf(sim, id);
    const can = unlocked && !maxed && sim.coins >= cost;
    const [nm, ds] = unlocked ? cardText(id) : [t(`card.${id}.name`), t('card.locked')];
    const costTxt = !unlocked ? '—' : maxed ? t('card.max') : formatNum(cost);
    const glow = !AUTOPLAY && can && ((id === 'domino' && !sim.flags.bought) || (id === 'robot' && sim.up.robot === 0) || (id === 'mat' && sim.mat === 0));
    // 모으는 중 막대 (1% 단위로만 다시 씀)
    const pw = unlocked && !maxed && !can && Number.isFinite(cost) ? Math.floor(clamp(sim.coins / cost, 0, 0.99) * 100) : -1;
    if (pw !== c.progW) {
      c.progW = pw;
      c.b.style.setProperty('--p', Math.max(0, pw) + '%');
    }
    const key = nm + '|' + ds + '|' + costTxt + '|' + can + '|' + unlocked + '|' + maxed + '|' + glow;
    if (!force && c.cache.key === key) continue;
    c.cache.key = key;
    c.name.textContent = nm;
    c.desc.textContent = ds;
    c.cost.textContent = costTxt;
    c.b.classList.toggle('no', unlocked && !maxed && !can);
    c.b.classList.toggle('max', maxed);
    c.b.classList.toggle('lock', !unlocked);
    c.b.classList.toggle('glow', glow);
  }
}
let uiT = 0;
let advise = false; // 빅 크런치 추천 중
let dispCoins = -1;
let noticeY = 0; // 안내 줄(배너·토스트) 아래 끝
let resBox = null; // 결과 카드 사각형
function refreshUI(force = false) {
  if (screen === 'title') return;
  const L = getLang();
  // 코인 숫자가 굴러 올라간다 (줄어들 땐 바로)
  if (!(dispCoins >= 0) || sim.coins < dispCoins || force) dispCoins = sim.coins;
  else dispCoins += (sim.coins - dispCoins) * 0.35 + 0.5;
  if (dispCoins > sim.coins) dispCoins = sim.coins;
  setText('coins', formatNum(dispCoins));
  setText('rate', sim.rate > 0 ? t('hud.perSec', { n: formatNum(sim.rate) }) : '');
  const T = S.nextTarget(sim);
  const need = S.needFor(sim);
  setText('goalName', `${t('hud.next')}: ${L === 'ko' ? T.ko : T.en} · ${formatSize(T.h, L)}`);
  setText('goalMore', need > 0 ? t('hud.more', { n: need }) : t('hud.ready'));
  $('goalMore').classList.toggle('ok', need <= 0);
  // 진행 바: 이전 목표물 → 다음 목표물 사이에서 지금 닿는 크기 (로그)
  const r = S.ratio(sim);
  const reach = B.LOG_H0 + sim.chain * Math.log10(r);
  const prev = sim.targetIdx > 0 ? Math.log10(targetAt(sim.targetIdx - 1).h) : B.LOG_H0;
  const prog = clamp((reach - prev) / Math.max(1e-9, Math.log10(T.h) - prev), 0, 1);
  const pw = Math.round(prog * 100) + '%';
  if (cache.bar !== pw) {
    cache.bar = pw;
    $('goalBar').firstElementChild.style.width = pw;
  }
  // 빅 크런치 추천: 다음 목표가 너무 멀면 ETA 자리에 안내, 버튼에 '추천' 리본 (봇과 같은 기준)
  advise = !AUTOPLAY && S.crunchAdvice(sim);
  const eta = S.etaNext(sim);
  setText('goalEta', advise && need > 0 ? '★ ' + t('hud.advise') : need > 0 && eta != null && eta > 0 ? t('hud.eta', { t: formatTime(eta, L) }) : '');
  $('goalEta').classList.toggle('advise', advise);
  setText('atlasN', `${Math.min(sim.atlas, TARGETS.length)}/${TARGETS.length}`);
  refreshCards(force);
  buildLadder();
  // 크런치 버튼
  const cu = S.crunchUnlocked(sim);
  if ($('crunchBtn').classList.contains('hidden') === cu) {
    show('crunchBtn', cu);
    layout();
  }
  if (cu) setText('crunchGain', t('crunch.gain', { n: formatNum(S.crunchGain(sim)) }));
  if (cache.advise !== advise) {
    cache.advise = advise;
    show('crunchAdvise', advise);
    $('crunchBtn').classList.toggle('advise', advise);
  }
  // 결과 카드: 런이 끝난 뒤 다음 푸시까지
  const last = sim.last;
  const showRes = !!last && sim.phase !== 'fall' && screen === 'play';
  show('result', showRes);
  if (showRes) {
    const T2 = targetAt(last.tIdx);
    const name = L === 'ko' ? T2.ko : T2.en;
    const title = last.toppled ? t('res.toppled', { name }) : t('res.blocked', { name, n: last.need });
    setText('resTitle', title);
    $('resTitle').className = last.toppled ? 'win' : 'lose';
    const parts = [t('res.size', { size: formatLogSize(last.lastLog, L) })];
    parts.push(last.newBest && sim.st.runs > 1 ? `<em>${t('res.newBest')}</em>` : t('res.best', { size: formatLogSize(sim.best, L) }));
    parts.push('+' + formatNum(last.coins));
    if (last.perfects) parts.push(t('res.perfect', { n: last.perfects }));
    if (last.boostLog > 0.004) parts.push(t('res.boost', { x: Math.pow(10, last.boostLog).toFixed(2) }));
    if (last.goldenHit) parts.push(`<em>${t('res.golden')}</em>`);
    const html = parts.map((p) => `<span class="nw">${p}</span>`).join(' · '); // 항목 중간에서 줄이 끊기지 않게
    if (cache.resLine !== html) {
      cache.resLine = html;
      $('resLine').innerHTML = html;
    }
    const auto = sim.up.robot > 0 && sim.phase === 'ready' ? clamp(sim.robotT / B.robotDelay(sim.up.robot), 0, 1) : 0;
    $('againAuto').style.width = Math.round(auto * 100) + '%';
  }
  body.classList.toggle('dark', R.L > 4.8);
  // HUD 높이가 바뀌면(수입 줄이 처음 생길 때 등) 안내 배너 위치를 다시 맞춘다
  const hb = $('hud').getBoundingClientRect().bottom - sceneRect.y;
  if (hb > 0 && Math.abs(hb - topInset) > 1) {
    topInset = hb;
    document.documentElement.style.setProperty('--hudh', Math.round(hb) + 'px');
  }
  // 캔버스 글자가 DOM 안내·결과 카드와 겹치지 않게 위치를 넘겨 준다 (장면 기준 CSS px)
  const nt = $('notices');
  noticeY = nt.offsetHeight > 0 ? nt.getBoundingClientRect().bottom - sceneRect.y : 0;
  if (showRes) {
    const rr = $('result').getBoundingClientRect();
    resBox = { x: rr.left - sceneRect.x, y: rr.top - sceneRect.y, w: rr.width, h: rr.height };
  } else resBox = null;
}

// 진동 (터치 기기, 소리 켜져 있을 때만)
const canBuzz = 'vibrate' in navigator && matchMedia('(pointer: coarse)').matches;
function buzz(ms) {
  if (!canBuzz || A.isMuted() || AUTOPLAY) return;
  try {
    navigator.vibrate(ms);
  } catch {}
}

// ---- 시뮬레이션 이벤트 → 소리·효과·UI ----
function view() {
  return { s: screen === 'title' ? demo : sim, demo: screen === 'title', t: performance.now() / 1000, lang: getLang(), reduce, coinTarget, topInset, noticeY, resBox: screen === 'play' ? resBox : null, narrow: body.classList.contains('narrow') };
}
function handleEvents() {
  const s = sim;
  const V = view();
  for (const e of s.events) {
    onEvent(R, e, s, V);
    switch (e.type) {
      case 'impact': {
        const run = s.run;
        if (!run) break;
        if (e.real) {
          const slot = B.REAL_COUNT - (run.n - e.k) - 1;
          A.sfxImpact(slot, run.ls[e.k - 1], e.last, s.mat);
        } else A.sfxWarp(e.k);
        break;
      }
      case 'perfect':
        A.sfxPerfect(e.combo);
        if (!e.auto) buzz(12);
        break;
      case 'good':
        A.sfxGood();
        break;
      case 'miss':
        A.sfxMiss();
        break;
      case 'break':
        if (e.why === 'miss') A.sfxBreak();
        break;
      case 'golden':
        A.sfxGolden();
        break;
      case 'topple': {
        const T = targetAt(e.idx);
        const big = BIG_TARGETS.has(T.id);
        A.sfxTopple(big || e.newAtlas);
        buzz(big ? [30, 40, 60] : 30);
        if (big) Platform.happytime();
        if (e.newAtlas && (T.id === 'moon' || T.id === 'universe') && !AUTOPLAY) pendingCel = { T, n: e.n, at: performance.now() + 1500 };
        if (e.newAtlas) toast(t('toast.atlas', { name: getLang() === 'ko' ? T.ko : T.en, n: Math.min(s.atlas, TARGETS.length), m: TARGETS.length }), true);
        const tg = R._target;
        if (tg) fxText(R, { text: (getLang() === 'ko' ? T.ko : T.en) + '!', x: clamp(tg.left + (T.aspect * tg.H) / 2, R.scene.x + 80 * R.dpr, R.scene.x + R.scene.w - 80 * R.dpr), y: clamp(tg.bottom - tg.H - 30 * R.dpr, R.scene.y + (topInset + 70) * R.dpr, R.scene.y + R.scene.h * 0.6), size: 34, color: '#FFF6DA', max: 1.4, vy: -20 });
        break;
      }
      case 'blocked': {
        A.sfxBlocked();
        const tg = R._target;
        if (tg) fxText(R, { text: t('hud.more', { n: e.need }) + '!', x: clamp(tg.left + 40 * R.dpr, R.scene.x + 80 * R.dpr, R.scene.x + R.scene.w - 80 * R.dpr), y: clamp(tg.bottom - Math.min(tg.H, R.scene.h * 0.6) * 0.7, R.scene.y + (topInset + 60) * R.dpr, R.scene.y + R.scene.h * 0.7), size: 32, color: '#FF6B5B', stroke: '#FFFFFF', max: 1.3, vy: -14 });
        break;
      }
      case 'restack':
        A.sfxRestack(B.restackDur(s.up.restack));
        break;
      case 'buy': {
        A.sfxBuy(e.id);
        const c = cards[e.id];
        if (c) {
          c.b.classList.remove('bump');
          void c.b.offsetWidth;
          c.b.classList.add('bump');
        }
        if (e.id === 'domino') {
          s.flags.bought = 1;
          popDomino(R, e.lv - 1, s.phase === 'ready' ? V.t : -1);
          if (e.lv % B.MILESTONE_EVERY === 0) {
            toast(t('toast.milestone', { n: e.lv }), true);
            A.sfxMilestone();
            // 체인 끝(목표물 앞)에서 '×2' 가 튀어 오른다
            const tg = R._target;
            if (tg && R.scene.w) fxText(R, { text: '×2!', x: clamp(tg.left - 30 * R.dpr, R.scene.x + 60 * R.dpr, R.scene.x + R.scene.w - 60 * R.dpr), y: clamp(tg.bottom - Math.min(tg.H, R.scene.h * 0.45) - 20 * R.dpr, R.scene.y + (topInset + 60) * R.dpr, R.scene.y + R.scene.h * 0.7), size: 44, color: '#FFC94A', max: 1.2, vy: -26 });
          }
        } else if (e.id === 'mat') toast(t('toast.mat', { name: matName(e.lv) }));
        break;
      }
      case 'runEnd':
        if (e.perfects >= 8) A.sfxMilestone();
        // 아깝게 못 넘겼는데 박자를 다 맞췄으면 넘어갔을 때: 박자 탭이 크기로 이어진다는 걸 알려 준다
        if (nearBeat(e) && !AUTOPLAY) {
          const now = performance.now();
          if (now > nudgeNext) {
            nudgeNext = now + nudgeGap; // 45초 → 90초 → … 최대 10분 (귀찮지 않게)
            nudgeGap = Math.min(600000, nudgeGap * 2);
            hint.nudgeUntil = now + 3400;
          }
        }
        break;
      case 'feat': {
        const f = featById(e.id);
        if (f) featQueue.push(f);
        break;
      }
      default:
    }
  }
  s.events.length = 0;
  flushFeats();
}

// ---- 루프 ----
const STEP = S.STEP;
let acc = 0;
let lastT = performance.now();
let titleT = 0;
function titleBest() {
  const el = $('titleBest');
  if (hadSave || sim.st.pushes > 0) {
    $('startBtn').textContent = t('title.continue');
    el.textContent = t('title.best', { size: formatLogSize(sim.best, getLang()), n: Math.min(sim.atlas, TARGETS.length), m: TARGETS.length, f: featCount(sim), fm: FEATS.length });
  } else el.textContent = '';
}

function stepDemo(dt) {
  if (COVER) {
    // 커버: 51번째 도미노가 달에 닿기 직전 장면에서 정지
    if (demo.phase === 'ready') S.step(demo, { tap: true });
    while (demo.phase === 'fall' && demo.run.runT < demo.run.t[demo.run.n] - 0.12) S.step(demo, null);
    demo.events.length = 0;
    return;
  }
  titleT += dt;
  let n = 0;
  while (titleT >= STEP && n < 8) {
    titleT -= STEP;
    n++;
    if (demo.phase === 'ready') S.step(demo, demo.phaseT > 0.7 ? { tap: true } : null);
    else if (demo.phase === 'result') {
      demoHold += STEP;
      if (demoHold > 1.3) {
        demoHold = 0;
        S.step(demo, null);
      } else demo.phaseT = 0;
    } else S.step(demo, null);
    demo.events.length = 0;
  }
}

function frame(now) {
  const dt = Math.min(0.1, (now - lastT) / 1000);
  lastT = now;
  debug.frames++;
  try {
    if (screen === 'title') {
      stepDemo(dt);
    } else if (screen === 'play') {
      acc += dt;
      const wall0 = now - acc * 1000;
      let k = 0;
      while (acc >= STEP && screen === 'play') {
        acc -= STEP;
        k++;
        const stepWall = wall0 + k * STEP * 1000;
        let input = null;
        if (bot) {
          bot.manage(sim);
          input = bot.input(sim);
        } else if (taps.length && taps[0] <= stepWall + 1) {
          const at = taps.shift();
          input = { tap: true, age: Math.max(0, (stepWall - at) / 1000) };
        }
        S.step(sim, input);
        debug.steps++;
        handleEvents();
      }
      if (taps.length && taps[0] < now - 1000) taps.length = 0;
      saveT += dt;
      if (saveT > 5) {
        saveT = 0;
        persist();
      }
    } else acc = 0;
    if (screen !== 'title') {
      uiT += dt;
      if (uiT > 0.066) {
        uiT = 0;
        refreshUI();
        hints(now);
        flushFeats();
        if (pendingCel && now >= pendingCel.at && screen === 'play') {
          const p = pendingCel;
          pendingCel = null;
          openCelebrate(p.T, p.n);
        }
        const run = sim.run;
        A.musicTick(R.L > 5.8 ? 2 : R.L > 1.2 ? 1 : 0, screen === 'play' && sim.phase === 'fall' && !!run && run.runT > run.t[run.firstReal] - 0.7);
        const pn = $('panel');
        if (body.classList.contains('port') && pn.scrollHeight > pn.clientHeight + 1 && pn.clientHeight < window.innerHeight * 0.5 - 2) layout();
        if (R.coinPing) {
          R.coinPing = 0;
          A.sfxCoinTick();
          const cb = $('coinBox');
          cb.classList.add('ping');
          setTimeout(() => cb.classList.remove('ping'), 90);
        }
      }
    }
    render(R, view());
  } catch (err) {
    debug.errors.push(String(err && err.stack ? err.stack : err));
    console.error(err);
  }
  requestAnimationFrame(frame);
}

// ---- 시작 ----
applyDom();
body.classList.toggle('reduce', reduce);
if (COVER) body.classList.add('cover');
refreshMute();
refreshBadge();
titleBest();
layout();
Platform.init().then(() => {
  Platform.loadingFinished();
  if (AUTOPLAY) startGame();
  requestAnimationFrame((t0) => {
    lastT = t0;
    frame(t0);
  });
});

// 테스트·디버그용 API (열거 안 됨)
Object.defineProperty(debug, 'state', { get: () => sim });
Object.defineProperty(debug, 'screen', { get: () => screen });
Object.defineProperty(debug, 'platform', { get: () => Platform.log.slice() });
Object.defineProperty(debug, 'api', {
  value: {
    nextImpact() {
      const r = sim.run;
      if (!r || sim.phase !== 'fall' || r.resolved) return null;
      for (let k = r.exp; k <= r.n; k++) if (!r.judged[k] && r.t[k] - r.runT > -0.05) return { k, dt: r.t[k] - r.runT };
      return null;
    },
    buy: (id) => tryBuy(id),
    tap: () => queueTap(performance.now()),
    offline: (sec) => maybeWelcome(sec, 0),
    welcome: (sec, day) => maybeWelcome(sec, day),
    hint: () => hint.key,
    feats: () => ({ n: featCount(sim), bonus: sim.fb, unseen: sim.flags.featNew || 0 }),
    settings: () => ({ muted: A.isMuted(), music: musicPref, reduce, lang: getLang() }),
    audio: () => A.musicStats(),
  },
});
