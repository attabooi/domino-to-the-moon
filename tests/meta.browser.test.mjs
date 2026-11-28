// 2단계 브라우저 테스트: 자동 플레이를 안내가 막지 않음 · 설정 저장 · 업적 UI · 출석 선물 · 안내 배너가 탭을 가로채지 않음 · 남은 운동량 상점
// 브라우저(Chrome/Edge)가 없으면 건너뜀
import test from 'node:test';
import assert from 'node:assert/strict';
import { startServer } from '../tools/serve.mjs';
import { launch, findBrowser, sleep } from '../tools/cdp.mjs';
import { TARGETS } from '../src/scale.js';

const skip = !findBrowser() && '브라우저 없음';
const PC = { width: 1280, height: 720, mobile: false };
const PORT = { width: 390, height: 844, mobile: true };

async function withPage(vp, fn) {
  const server = await startServer(0);
  const base = `http://127.0.0.1:${server.address().port}/`;
  const page = await launch(vp);
  const seen = { consoleErrors: [], requests: [] };
  page.on((m) => {
    if (m.method === 'Runtime.exceptionThrown') seen.consoleErrors.push(m.params.exceptionDetails.exception?.description || m.params.exceptionDetails.text);
    if (m.method === 'Runtime.consoleAPICalled' && m.params.type === 'error') seen.consoleErrors.push(JSON.stringify(m.params.args.map((a) => a.value ?? a.description)));
    if (m.method === 'Network.requestWillBeSent') seen.requests.push(m.params.request.url);
  });
  await page.send('Network.enable');
  try {
    await fn(page, base, seen);
  } finally {
    await page.close();
    server.close();
  }
}
const ev = (page, expr) => page.eval(`(()=>{try{return ${expr}}catch(e){return 'ERR ' + e.message}})()`);
const external = (urls) => urls.filter((u) => !/^(https?:\/\/(127\.0\.0\.1|localhost)(:\d+)?\/|data:|blob:|about:)/.test(u));
async function tap(page, vp, x, y) {
  if (vp.mobile) {
    await page.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x, y }] });
    await page.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
  } else {
    await page.send('Input.dispatchMouseEvent', { type: 'mousePressed', x, y, button: 'left', clickCount: 1 });
    await page.send('Input.dispatchMouseEvent', { type: 'mouseReleased', x, y, button: 'left', clickCount: 1 });
  }
}
async function waitFor(page, expr, ms = 6000) {
  const t0 = Date.now();
  while (Date.now() - t0 < ms) {
    if ((await ev(page, expr)) === true) return true;
    await sleep(25);
  }
  return false;
}
const center = (page, sel) => ev(page, `(()=>{const r=document.querySelector('${sel}').getBoundingClientRect();return {x:Math.round(r.left+r.width/2),y:Math.round(r.top+r.height/2),w:r.width,h:r.height}})()`);
const visible = (sel) => `(()=>{const e=document.querySelector('${sel}');return !!e && !e.closest('.hidden') && e.getBoundingClientRect().width>0})()`;
const noErrors = async (page, seen) => {
  assert.deepEqual(JSON.parse(await page.eval('JSON.stringify(window.__game)')).errors, []);
  assert.deepEqual(seen.consoleErrors, []);
  assert.deepEqual(external(seen.requests), [], '외부 요청 0');
};
// 스튜디오 표준: 보이는 버튼 44px 이상, 보이는 글자 12px 이상
const UI_CHECK = `(()=>{
  const vis = (el) => { const r = el.getBoundingClientRect(); const cs = getComputedStyle(el); return r.width > 0 && r.height > 0 && cs.visibility !== 'hidden' && cs.display !== 'none' && el.closest('.hidden') == null; };
  const small = [...document.querySelectorAll('button')].filter(vis).map((b) => { const r = b.getBoundingClientRect(); return [b.id || b.className, Math.round(r.width), Math.round(r.height)]; }).filter(([, w, h]) => Math.min(w, h) < 44);
  const tiny = [...document.querySelectorAll('#wrap *')].filter((el) => [...el.childNodes].some((n) => n.nodeType === 3 && n.textContent.trim()) && vis(el)).map((el) => [el.tagName + (el.id ? '#' + el.id : '') + '.' + el.className, parseFloat(getComputedStyle(el).fontSize)]).filter(([, px]) => px < 12);
  return { small, tiny };
})()`;

test('자동 플레이: 첫 판 안내·업적 알림이 진행을 막지 않는다 (창·배너 없이 계속 플레이, 업적은 쌓임)', { skip, timeout: 60000 }, async () => {
  await withPage(PC, async (page, base, seen) => {
    await page.goto(`${base}?autoplay=1&seed=3&acc=0.9`);
    const screens = new Set();
    let bannerSeen = false;
    for (let i = 0; i < 24; i++) {
      await sleep(500);
      screens.add(await ev(page, '__game.screen'));
      if (await ev(page, visible('#banner'))) bannerSeen = true;
    }
    assert.deepEqual([...screens], ['play'], '자동 플레이는 끝까지 플레이 화면 (안내·업적 창이 끼어들지 않음)');
    assert.equal(bannerSeen, false, '자동 플레이엔 안내 배너 없음');
    const st = await ev(page, `({runs: __game.state.st.runs, feats: __game.api.feats(), chain: __game.state.chain})`);
    assert.ok(st.runs >= 3, `런 진행 ${st.runs}`);
    assert.ok(st.feats.n >= 1 && st.feats.bonus > 0, `자동 플레이에서도 업적은 쌓임 ${JSON.stringify(st.feats)}`);
    assert.equal(st.feats.unseen, 0, '자동 플레이는 새 업적 배지를 안 남김');
    await noErrors(page, seen);
  });
});

test('설정 저장: 소리 끄기·언어(타이틀) · 음악 끄기(일시정지)가 새로고침 뒤에도 유지된다', { skip, timeout: 60000 }, async () => {
  await withPage(PC, async (page, base, seen) => {
    await page.goto(`${base}?seed=5&lang=ko`);
    await sleep(500);
    assert.deepEqual(await ev(page, '__game.api.settings()'), { muted: false, music: true, reduce: false, lang: 'ko' });
    await page.eval(`document.getElementById('titleMute').click()`);
    // 언어 버튼은 ?lang 이 없을 때 의미가 있으므로 lang 없이 다시 연다
    await page.goto(`${base}?seed=5`);
    await sleep(400);
    assert.equal(await ev(page, '__game.api.settings().muted'), true, '소리 끄기 유지');
    assert.equal(await ev(page, `document.querySelector('#titleMute use').getAttribute('href')`), '#i-mute', '음소거 아이콘');
    const lang0 = await ev(page, '__game.api.settings().lang');
    await page.eval(`document.getElementById('langBtn').click()`);
    const lang1 = await ev(page, '__game.api.settings().lang');
    assert.notEqual(lang1, lang0, '언어 바뀜');
    await page.goto(`${base}?seed=5`);
    await sleep(400);
    assert.equal(await ev(page, '__game.api.settings().lang'), lang1, '언어 유지');
    assert.equal(await ev(page, 'document.documentElement.lang'), lang1);
    // 일시정지 → 음악 끄기
    await tap(page, PC, 640, 360);
    assert.ok(await waitFor(page, `__game.screen==='play'`, 3000));
    await page.eval(`document.getElementById('pauseBtn').click()`);
    assert.ok(await waitFor(page, `__game.screen==='paused'`, 1500));
    await sleep(400); // 창이 튀어나오는 애니메이션(scale .92 → 1)이 끝난 뒤 크기를 잰다
    const ui = await ev(page, UI_CHECK);
    assert.deepEqual(ui.small, [], '일시정지 버튼 44px 이상');
    assert.deepEqual(ui.tiny, [], '일시정지 글자 12px 이상');
    await page.eval(`document.getElementById('optMusic').click()`);
    assert.equal(await ev(page, '__game.api.settings().music'), false);
    assert.equal(await ev(page, `document.getElementById('optMusic').getAttribute('aria-pressed')`), 'false', '켜짐/꺼짐을 글자·aria 로도 표시');
    await page.goto(`${base}?seed=5`);
    await sleep(400);
    assert.deepEqual(await ev(page, '__game.api.settings()'), { muted: true, music: false, reduce: false, lang: lang1 });
    await noErrors(page, seen);
  });
});

test('업적: 달성 → 트로피 토스트 + ★배지 → 도감 버튼을 누르면 업적 탭(30개, 진행 막대·✓) → 배지 사라짐 → ←/→ 로 탭 전환', { skip, timeout: 60000 }, async () => {
  for (const vp of [PC, PORT]) {
    await withPage(vp, async (page, base, seen) => {
      await page.goto(`${base}?nosave=1&seed=2&lang=ko`);
      await sleep(500);
      await tap(page, vp, Math.round(vp.width / 2), Math.round(vp.height / 2));
      assert.ok(await waitFor(page, `__game.screen==='play'`, 3000));
      await page.eval(`(()=>{const s=__game.state;s.st.maxChain=25;s.st.maxMat=1})()`);
      assert.ok(await waitFor(page, `!!document.querySelector('.toast.feat')`, 3000), '업적 토스트');
      assert.ok((await ev(page, `document.querySelector('.toast.feat').textContent`)).includes('업적 3개 달성! 수입 +5% (총 +5%)'), '업적 토스트: 이번 보상과 합계를 함께');
      assert.ok(await waitFor(page, visible('#featBadge'), 1000), '새 업적 배지');
      assert.equal(await ev(page, `document.getElementById('featBadge').textContent`), '★3');
      assert.match(await ev(page, `document.getElementById('atlasBtn').getAttribute('aria-label')`), /새 업적 3개/);
      await page.eval(`document.getElementById('atlasBtn').click()`);
      assert.ok(await waitFor(page, `__game.screen==='atlas'`, 1500));
      await sleep(400);
      assert.equal(await ev(page, `document.getElementById('tabFeats').getAttribute('aria-selected')`), 'true', '새 업적이 있으면 업적 탭이 먼저');
      assert.equal(await ev(page, `document.querySelectorAll('#featList .feat').length`), 30);
      assert.equal(await ev(page, `document.querySelectorAll('#featList .feat.done').length`), 3);
      assert.ok((await ev(page, `[...document.querySelectorAll('#featList .feat.done .frw small')].every((e)=>e.textContent.includes('✓'))`)) === true, '달성은 ✓ 글자로도 표시');
      assert.ok((await ev(page, `document.querySelectorAll('#featList .feat:not(.done) .fbar').length`)) === 27, '미달성은 진행 막대');
      assert.equal(await ev(page, visible('#featBadge')), false, '배지 사라짐');
      assert.equal(await ev(page, '__game.api.feats().unseen'), 0);
      const ui = await ev(page, UI_CHECK);
      assert.deepEqual(ui.small, [], '버튼 44px 이상');
      assert.deepEqual(ui.tiny, [], '글자 12px 이상');
      const close = await center(page, '#atlasClose');
      assert.ok(close.y > 0 && close.y < vp.height, '닫기 버튼이 화면 안에 보인다 (목록만 스크롤)');
      await page.send('Input.dispatchKeyEvent', { type: 'keyDown', code: 'ArrowLeft', key: 'ArrowLeft', windowsVirtualKeyCode: 37 });
      await page.send('Input.dispatchKeyEvent', { type: 'keyUp', code: 'ArrowLeft', key: 'ArrowLeft', windowsVirtualKeyCode: 37 });
      assert.ok(await waitFor(page, `document.getElementById('tabAtlas').getAttribute('aria-selected')==='true'`, 1000), '←/→ 로 도감 탭');
      assert.equal(await ev(page, `document.querySelectorAll('#atlasGrid .acell').length`), TARGETS.length);
      const close2 = await center(page, '#atlasClose'); // 탭을 바꾸면 창 높이가 달라져 버튼 위치도 바뀜
      await tap(page, vp, close2.x, close2.y);
      assert.ok(await waitFor(page, `__game.screen==='play'`, 1500), '닫기');
      await noErrors(page, seen);
    });
  }
});

test('출석: 다음 날 들어오면 출석 선물 창(7칸, 2일째) → 받기 → 코인 증가 · 하루에 한 번만', { skip, timeout: 60000 }, async () => {
  await withPage(PORT, async (page, base, seen) => {
    await page.goto(`${base}?nosave=1&seed=2&lang=ko&today=20261129`);
    await sleep(500);
    await page.eval(`(()=>{const s=__game.state;s.daily.last=20261128;s.daily.streak=1;s.daily.best=1})()`);
    await tap(page, PORT, 195, 420);
    assert.ok(await waitFor(page, `__game.screen==='offline'`, 3000), '출석 선물 창');
    assert.match(await ev(page, `document.getElementById('offTitle').textContent`), /출석 2일째/);
    assert.equal(await ev(page, visible('#offBox')), false, '자리 비움 수입이 없으면 그 칸은 숨김');
    assert.equal(await ev(page, `document.querySelectorAll('#dailyDots i').length`), 7);
    assert.equal(await ev(page, `document.querySelector('#dailyDots i.today').textContent`), '2');
    assert.equal(await ev(page, `document.querySelector('#dailyDots i.got').textContent`), '✓');
    const ui = await ev(page, UI_CHECK);
    assert.deepEqual(ui.small, []);
    assert.deepEqual(ui.tiny, []);
    const c0 = await ev(page, '__game.state.coins');
    const take = await center(page, '#offTake');
    await tap(page, PORT, take.x, take.y);
    assert.ok(await waitFor(page, `__game.screen==='play'`, 2000));
    const d = await ev(page, `({coins: __game.state.coins, daily: __game.state.daily})`);
    assert.ok(d.coins > c0, `코인 증가 ${c0} → ${d.coins}`);
    assert.deepEqual(d.daily, { last: 20261129, streak: 2, best: 2, gift: 0 });
    // 같은 날 다시 와도(탭 전환) 선물 없음
    await page.eval(`document.dispatchEvent(new Event('visibilitychange'))`);
    await sleep(200);
    assert.equal(await ev(page, '__game.screen'), 'play');
    await noErrors(page, seen);
  });
});

test('첫 판 안내 배너는 탭을 가로채지 않는다: 배너 위를 탭해도 도미노가 밀린다', { skip, timeout: 60000 }, async () => {
  await withPage(PORT, async (page, base, seen) => {
    await page.goto(`${base}?nosave=1&seed=1&lang=ko`);
    await sleep(500);
    await tap(page, PORT, 195, 420);
    assert.ok(await waitFor(page, `__game.screen==='play'`, 3000));
    assert.ok(await waitFor(page, visible('#banner'), 2000), '첫 안내 배너');
    assert.equal(await ev(page, '__game.api.hint()'), 'banner.hook');
    await sleep(450); // 타이틀이 빠지는 전환이 끝난 뒤
    const b = await center(page, '#banner');
    await tap(page, PORT, b.x, b.y);
    assert.ok(await waitFor(page, `__game.state.phase==='fall'`, 2000), '배너 위 탭도 장면 탭으로 처리');
    assert.ok(await waitFor(page, `__game.api.hint()!=='banner.hook'`, 3000), '밀고 나면 훅 안내는 사라짐');
    await noErrors(page, seen);
  });
});

test('배경 음악: 플레이 중 절차적 루프가 예약되고, 음소거(M)·음악 끄기·일시정지 중에는 멈춘다', { skip, timeout: 60000 }, async () => {
  await withPage(PC, async (page, base, seen) => {
    await page.goto(`${base}?nosave=1&seed=6&lang=ko`);
    await sleep(500);
    await tap(page, PC, 640, 360);
    assert.ok(await waitFor(page, `__game.screen==='play'`, 3000));
    assert.ok(await waitFor(page, `__game.api.audio().steps > 6`, 4000), '음악이 예약됨 (96BPM 8분음표)');
    const key = async (code, vk) => {
      await page.send('Input.dispatchKeyEvent', { type: 'keyDown', code, key: code.slice(-1).toLowerCase(), windowsVirtualKeyCode: vk });
      await page.send('Input.dispatchKeyEvent', { type: 'keyUp', code, key: code.slice(-1).toLowerCase(), windowsVirtualKeyCode: vk });
    };
    const still = async (label) => {
      await sleep(400); // 이미 예약해 둔 0.35초 몫이 지나가게
      const a = await ev(page, '__game.api.audio().steps');
      await sleep(1200);
      assert.equal(await ev(page, '__game.api.audio().steps'), a, label);
    };
    await key('KeyM', 77);
    assert.equal(await ev(page, '__game.api.settings().muted'), true);
    await still('음소거면 새로 예약하지 않음');
    await key('KeyM', 77);
    const b = await ev(page, '__game.api.audio().steps');
    assert.ok(await waitFor(page, `__game.api.audio().steps > ${b + 3}`, 3000), '소리 켜면 다시 흐름');
    await key('KeyP', 80);
    assert.ok(await waitFor(page, `__game.screen==='paused'`, 1500));
    await still('일시정지 중엔 멈춤');
    await page.eval(`document.getElementById('optMusic').click()`);
    await key('KeyP', 80);
    assert.ok(await waitFor(page, `__game.screen==='play'`, 1500));
    await still('음악 끄기면 효과음만');
    await noErrors(page, seen);
  });
});

test('일시정지 → 운동량 상점(남은 운동량 쓰기) → 돌아가기: 크런치 직후가 아니어도 운동량을 쓸 수 있다', { skip, timeout: 60000 }, async () => {
  await withPage(PC, async (page, base, seen) => {
    await page.goto(`${base}?nosave=1&seed=4&lang=ko`);
    await sleep(500);
    await tap(page, PC, 640, 360);
    assert.ok(await waitFor(page, `__game.screen==='play'`, 3000));
    await page.eval(`(()=>{const s=__game.state;s.crunches=1;s.mom=40;s.momTotal=40})()`);
    await page.eval(`document.getElementById('pauseBtn').click()`);
    assert.ok(await waitFor(page, `__game.screen==='paused'`, 1500));
    assert.ok(await waitFor(page, visible('#optShop'), 1000), '크런치 경험이 있으면 상점 버튼');
    await page.eval(`document.getElementById('optShop').click()`);
    assert.ok(await waitFor(page, `__game.screen==='shop'`, 1500));
    assert.equal(await ev(page, `document.getElementById('shopGo').textContent`), '돌아가기');
    await page.eval(`document.querySelector('#momCards .card[data-id="amp"]').click()`);
    assert.equal(await ev(page, '__game.state.mu.amp'), 1, '증폭률 구매');
    await page.eval(`document.getElementById('shopGo').click()`);
    assert.ok(await waitFor(page, `__game.screen==='paused'`, 1500), '일시정지로 돌아감');
    const plat = await ev(page, '__game.platform');
    assert.ok(!plat.includes('commercialBreak'), '중간 상점은 광고 자리 아님');
    await noErrors(page, seen);
  });
});
