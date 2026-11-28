// 스크린샷 캡처: node tools/shots.mjs [이름 필터]
// 결과: .shots/*.png. 각 장면은 조건(until)이 참이 될 때까지 기다린 뒤 찍는다.
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { startServer } from './serve.mjs';
import { launch, sleep } from './cdp.mjs';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const OUT = path.join(ROOT, '.shots');
fs.mkdirSync(OUT, { recursive: true });
const filter = process.argv[2] || '';

const PC = { width: 1280, height: 720, mobile: false };
const PORT = { width: 390, height: 844, mobile: true };
const LAND = { width: 844, height: 390, mobile: true };
const IFR = { width: 800, height: 450, mobile: false };
const inResult = `__game.screen==='play' && __game.state.phase==='result'`;
const SHOTS = [
  { name: 'title-1280', vp: PC, q: '?nosave=1&lang=ko', wait: 4200 },
  { name: 'title-en-1280', vp: PC, q: '?nosave=1&lang=en', wait: 6200 },
  { name: 'title-390', vp: PORT, q: '?nosave=1&lang=ko', wait: 4200 },
  { name: 'title-800', vp: IFR, q: '?nosave=1&lang=ko', wait: 5000 },
  { name: 'cover-1280', vp: PC, q: '?cover=1', wait: 2500 },
  { name: 'first-1280', vp: PC, q: '?nosave=1&lang=ko', wait: 600, click: true, after: 900 },
  { name: 'first-390', vp: PORT, q: '?nosave=1&lang=ko', wait: 600, click: true, after: 900 },
  { name: 'play-1280', vp: PC, q: '?autoplay=1&seed=3&lang=ko&warp=40', until: `__game.state.phase==='fall' && __game.state.run.runT > __game.state.run.t[__game.state.run.n]-1.6`, after: 0 },
  { name: 'result-1280', vp: PC, q: '?autoplay=1&seed=3&lang=ko&warp=25', until: inResult, after: 150 },
  { name: 'play-390', vp: PORT, q: '?autoplay=1&seed=3&lang=ko&warp=40', until: `__game.state.phase==='fall' && __game.state.run.runT > __game.state.run.t[__game.state.run.n]-1.6` },
  { name: 'result-390', vp: PORT, q: '?autoplay=1&seed=3&lang=ko&warp=25', until: inResult, after: 150 },
  { name: 'play-844', vp: LAND, q: '?autoplay=1&seed=3&lang=en&warp=90', until: `__game.state.phase==='fall' && __game.state.run.runT > __game.state.run.t[__game.state.run.n]-1.2` },
  { name: 'play-800', vp: IFR, q: '?autoplay=1&seed=3&lang=ko&warp=90', until: `__game.state.phase==='fall' && __game.state.run.runT > __game.state.run.t[__game.state.run.n]-1.2` },
  { name: 'city-1280', vp: PC, q: '?autoplay=1&seed=5&lang=ko&warp=150', until: `__game.state.phase==='fall' && __game.state.run.runT > __game.state.run.t[__game.state.run.n]-0.9` },
  { name: 'mountain-1280', vp: PC, q: '?autoplay=1&seed=5&lang=ko&warp=420', until: `__game.state.phase==='fall' && __game.state.run.runT > __game.state.run.t[__game.state.run.n]-0.5` },
  { name: 'space-1280', vp: PC, q: '?autoplay=1&seed=5&lang=ko&warp=800', until: `__game.state.phase==='fall' && __game.state.run.runT > __game.state.run.t[__game.state.run.n]-0.3` },
  { name: 'moon-1280', vp: PC, q: '?autoplay=1&seed=5&lang=ko&warp=1100', until: `__game.state.phase==='fall' && __game.state.run.runT > __game.state.run.t[__game.state.run.n]-0.2` },
  { name: 'pause-1280', vp: PC, q: '?nosave=1&lang=ko&warp=300', wait: 600, click: true, after: 600, eval: `document.getElementById('pauseBtn').click()`, after2: 400 },
  { name: 'crunch-1280', vp: PC, q: '?nosave=1&lang=ko&warp=200', wait: 600, click: true, after: 300, eval: `__game.state.cycleBest = 3.3; setTimeout(()=>document.getElementById('crunchBtn').click(), 300)`, after2: 800 },
  { name: 'shop-390', vp: PORT, q: '?nosave=1&lang=ko&warp=200', wait: 600, click: true, after: 300, eval: `__game.state.cycleBest = 3.3; setTimeout(()=>document.getElementById('crunchBtn').click(), 300); setTimeout(()=>document.getElementById('crGo').click(), 700)`, after2: 2100 },
  { name: 'result-844', vp: LAND, q: '?autoplay=1&seed=3&lang=ko&warp=60', until: inResult, after: 350 },
  { name: 'result-800', vp: IFR, q: '?autoplay=1&seed=3&lang=en&warp=60', until: inResult, after: 350 },
  { name: 'offline-390', vp: PORT, q: '?nosave=1&lang=ko&warp=200&offline=3600', wait: 600, click: true, after: 700 },
  { name: 'golden-1280', vp: PC, q: '?nosave=1&lang=ko&warp=120', wait: 500, click: true, pre: `(async()=>{await new Promise(r=>setTimeout(r,400));__game.state.goldenNext=0;__game.api.tap()})()`, until: `__game.state.run && __game.state.run.golden>=0 && __game.state.run.runT > __game.state.run.t[__game.state.run.golden]-0.22` },
  { name: 'crunchfx-1280', vp: PC, q: '?nosave=1&lang=ko&warp=200', wait: 500, click: true, after: 300, eval: `__game.state.cycleBest = 3.6; setTimeout(()=>document.getElementById('crunchBtn').click(), 250); setTimeout(()=>document.getElementById('crGo').click(), 550)`, after2: 1150 },
  { name: 'en-play-390', vp: PORT, q: '?autoplay=1&seed=8&lang=en&warp=260', until: `__game.state.phase==='fall' && __game.state.run.runT > __game.state.run.t[__game.state.run.n]-1.0` },
  { name: 'en-result-1280', vp: PC, q: '?autoplay=1&seed=8&lang=en&warp=330', until: inResult, after: 350 },
  { name: 'deep-1280', vp: PC, q: '?autoplay=1&seed=1&lang=ko&warp=14400', until: `__game.state.phase==='fall' && __game.state.run.runT > __game.state.run.t[__game.state.run.n]-0.25` },
  { name: 'deep2-1280', vp: PC, q: '?autoplay=1&seed=1&lang=en&warp=26000', until: `__game.state.phase==='fall' && __game.state.run.runT > __game.state.run.t[__game.state.run.n]-0.25` },
  { name: 'atlas-1280', vp: PC, q: '?nosave=1&lang=ko&warp=900', wait: 600, click: true, after: 600, eval: `document.getElementById('atlasBtn').click()`, after2: 400 },
  // 2단계: 업적 탭 · 출석 선물 · 빅 크런치 추천 · 업적 토스트 · 일시정지에서 연 상점 · 타이틀 전환
  { name: 'feats-1280', vp: PC, q: '?nosave=1&lang=ko&warp=900', wait: 600, click: true, after: 600, eval: `__game.api.welcome && document.getElementById('atlasBtn').click(); setTimeout(()=>document.getElementById('tabFeats').click(), 200)`, after2: 600 },
  { name: 'feats-390', vp: PORT, q: '?nosave=1&lang=en&warp=400', wait: 600, click: true, after: 600, eval: `document.getElementById('atlasBtn').click(); setTimeout(()=>document.getElementById('tabFeats').click(), 200)`, after2: 600 },
  { name: 'daily-390', vp: PORT, q: '?nosave=1&lang=ko&warp=300', wait: 600, click: true, after: 500, eval: `__game.api.welcome(0, 3)`, after2: 700 },
  { name: 'welcome-1280', vp: PC, q: '?nosave=1&lang=en&warp=300', wait: 600, click: true, after: 500, eval: `__game.api.welcome(5400, 9)`, after2: 700 },
  { name: 'advise-1280', vp: PC, q: '?nosave=1&lang=ko&warp=260', wait: 600, click: true, after: 400, eval: `(()=>{const s=__game.state;s.cycleBest=3.3;s.targetIdx=16;s.flags.hintCrunch=1})()`, after2: 900 },
  { name: 'advise-390', vp: PORT, q: '?nosave=1&lang=ko&warp=260', wait: 600, click: true, after: 400, eval: `(()=>{const s=__game.state;s.cycleBest=3.3;s.targetIdx=16;s.flags.hintCrunch=1})()`, after2: 900 },
  { name: 'feattoast-844', vp: LAND, q: '?nosave=1&lang=ko&seed=2', wait: 600, click: true, after: 900, eval: `(()=>{const s=__game.state;s.flags.pushed=1;s.st.maxChain=25;s.st.maxMat=1})()`, after2: 700 },
  { name: 'shopmid-390', vp: PORT, q: '?nosave=1&lang=ko&warp=600', wait: 600, click: true, after: 500, eval: `document.getElementById('pauseBtn').click(); setTimeout(()=>document.getElementById('optShop').click(), 250)`, after2: 700 },
  { name: 'pause-390', vp: PORT, q: '?nosave=1&lang=ko&warp=600', wait: 600, click: true, after: 500, eval: `document.getElementById('pauseBtn').click()`, after2: 500 },
  { name: 'leave-1280', vp: PC, q: '?nosave=1&lang=ko', wait: 1500, click: true, after: 160 },
  // 달을 처음 넘어뜨린 축하 화면
  { name: 'moon-cel-1280', vp: PC, q: '?nosave=1&lang=ko&seed=4', wait: 600, click: true, after: 400, pre: `(()=>{const s=__game.state;s.targetIdx=16;s.atlas=16;s.chain=51;s.mat=3;setTimeout(()=>__game.api.tap(),300)})()`, until: `__game.screen==='celebrate'`, after2: 0, wait2: 700 },
  { name: 'moon-cel-390', vp: PORT, q: '?nosave=1&lang=en&seed=4', wait: 600, click: true, after: 400, pre: `(()=>{const s=__game.state;s.targetIdx=16;s.atlas=16;s.chain=51;s.mat=3;setTimeout(()=>__game.api.tap(),300)})()`, until: `__game.screen==='celebrate'`, wait2: 700 },
  { name: 'moon-cel-844', vp: LAND, q: '?nosave=1&lang=ko&seed=4', wait: 600, click: true, after: 400, pre: `(()=>{const s=__game.state;s.targetIdx=16;s.atlas=16;s.chain=51;s.mat=3;setTimeout(()=>__game.api.tap(),300)})()`, until: `__game.screen==='celebrate'`, wait2: 700 },
];

const server = await startServer(0);
const base = `http://127.0.0.1:${server.address().port}/`;
const errors = [];
for (const s of SHOTS) {
  if (filter && !s.name.includes(filter)) continue;
  const page = await launch(s.vp);
  const errs = [];
  page.on((m) => {
    if (m.method === 'Runtime.exceptionThrown') errs.push(m.params.exceptionDetails.exception?.description || m.params.exceptionDetails.text);
    if (m.method === 'Runtime.consoleAPICalled' && m.params.type === 'error') errs.push(JSON.stringify(m.params.args.map((a) => a.value ?? a.description)));
  });
  try {
    await page.goto(base + s.q);
    if (s.wait) await sleep(s.wait);
    if (s.click) {
      const x = Math.round(s.vp.width / 2), y = Math.round(s.vp.height / 2);
      await page.send('Input.dispatchMouseEvent', { type: 'mousePressed', x, y, button: 'left', clickCount: 1 });
      await page.send('Input.dispatchMouseEvent', { type: 'mouseReleased', x, y, button: 'left', clickCount: 1 });
    }
    if (s.pre) {
      await sleep(400);
      await page.eval(s.pre);
    }
    if (s.until) {
      const t0 = Date.now();
      while (Date.now() - t0 < 25000) {
        if (await page.eval(`(()=>{try{return !!(${s.until})}catch(e){return false}})()`)) break;
        await sleep(20);
      }
    }
    if (s.wait2) await sleep(s.wait2);
    if (s.after) await sleep(s.after);
    if (s.eval) await page.eval(s.eval);
    if (s.after2) await sleep(s.after2);
    await page.screenshot(path.join(OUT, s.name + '.png'));
    const dbg = await page.eval('JSON.stringify(window.__game)').then(JSON.parse);
    const all = [...errs, ...dbg.errors];
    console.log(s.name, all.length ? 'ERR ' + all.join(' | ').slice(0, 400) : 'ok', `frames=${dbg.frames}`);
    if (all.length) errors.push(s.name);
  } catch (e) {
    console.log(s.name, 'FAIL', e.message);
    errors.push(s.name);
  } finally {
    await page.close();
  }
}
server.close();
if (errors.length) process.exitCode = 1;
