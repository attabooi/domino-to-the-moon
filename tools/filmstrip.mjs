// 움직임 점검용 필름스트립: 게임 캔버스를 일정 간격으로 복사해 격자 한 장(.shots/strip-*.png)으로 저장
// 사용: node tools/filmstrip.mjs <이름> "<쿼리>" [프레임 수=16] [간격 ms=400] [시작 전 대기 ms=800] [시작 탭 0|1]
import path from 'node:path';
import fs from 'node:fs';
import { fileURLToPath } from 'node:url';
import { startServer } from './serve.mjs';
import { launch, sleep } from './cdp.mjs';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const [name = 'demo', query = '?nosave=1', n = '16', gap = '400', pre = '800', start = '0', w = '1280', h = '720'] = process.argv.slice(2);
const server = await startServer(0);
const page = await launch({ width: Number(w), height: Number(h), mobile: false });
try {
  await page.goto(`http://127.0.0.1:${server.address().port}/${query}`);
  await sleep(Number(pre));
  if (start === '1') {
    await page.send('Input.dispatchMouseEvent', { type: 'mousePressed', x: 300, y: 300, button: 'left', clickCount: 1 });
    await page.send('Input.dispatchMouseEvent', { type: 'mouseReleased', x: 300, y: 300, button: 'left', clickCount: 1 });
  }
  const N = Number(n), cols = 4, rows = Math.ceil(N / cols), sc = 0.3;
  await page.eval(`(()=>{const g=document.getElementById('game');const c=document.createElement('canvas');c.width=Math.round(g.width*${sc})*${cols};c.height=Math.round(g.height*${sc})*${rows};window.__strip=c;window.__stripI=0;})()`);
  for (let i = 0; i < N; i++) {
    await page.eval(`(()=>{const g=document.getElementById('game');const c=window.__strip;const x=c.getContext('2d');const fw=Math.round(g.width*${sc}),fh=Math.round(g.height*${sc});const i=window.__stripI++;x.drawImage(g,(i%${cols})*fw,Math.floor(i/${cols})*fh,fw,fh);x.fillStyle='#000';x.font='bold 16px sans-serif';x.fillText(String(i)+' '+(__game.state?__game.state.phase:''),(i%${cols})*fw+6,Math.floor(i/${cols})*fh+18);})()`);
    await sleep(Number(gap));
  }
  const url = await page.eval(`window.__strip.toDataURL('image/png')`);
  const out = path.join(ROOT, '.shots', `strip-${name}.png`);
  fs.writeFileSync(out, Buffer.from(url.split(',')[1], 'base64'));
  const dbg = await page.eval('JSON.stringify(window.__game)');
  console.log('saved', out, dbg);
} finally {
  await page.close();
  server.close();
}
