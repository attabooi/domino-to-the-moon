// 밸런스 리포트: 봇 3종(방치 0% / 캐주얼 60% / 활동 90%)으로 경제를 돌려 마일스톤 도달 시각표를 출력한다.
// 사용: node tools/balance-report.mjs [최대시간(시간)=10] [시드 수=3]
import { newState, makeBot, step, STEP, crunchUnlocked } from '../src/sim.js';
import { TARGETS } from '../src/scale.js';
import { featCount } from '../src/feats.js';

const HOURS = Number(process.argv[2] || 10);
const SEEDS = Number(process.argv[3] || 3);
const idx = (id) => TARGETS.findIndex((t) => t.id === id);
const MARKS = [
  ['첫 구매', (s) => s.st.spent > 0],
  ['각설탕', (s) => s.atlas > idx('sugar')],
  ['머그', (s) => s.atlas > idx('mug')],
  ['업적1', (s) => featCount(s) >= 1],
  ['업적5', (s) => featCount(s) >= 5],
  ['로봇', (s) => s.up.robot > 0 || s.crunches > 0],
  ['사람키', (s) => s.best >= Math.log10(1.7)],
  ['집', (s) => s.atlas > idx('house')],
  ['빌딩', (s) => s.atlas > idx('tower')],
  ['크런치가능', (s) => crunchUnlocked(s) || s.crunches > 0],
  ['첫크런치', (s) => s.crunches > 0],
  ['업적10', (s) => featCount(s) >= 10],
  ['최고봉', (s) => s.atlas > idx('peak')],
  ['달', (s) => s.atlas > idx('moon')],
  ['지구', (s) => s.atlas > idx('earth')],
  ['태양', (s) => s.atlas > idx('sun')],
  ['업적20', (s) => featCount(s) >= 20],
  ['태양계', (s) => s.atlas > idx('system')],
  ['은하', (s) => s.atlas > idx('galaxy')],
  ['우주', (s) => s.atlas > idx('universe')],
];
const fmt = (t) => (t == null ? '-' : t < 60 ? `${t.toFixed(0)}s` : t < 3600 ? `${(t / 60).toFixed(1)}m` : `${(t / 3600).toFixed(2)}h`);

export function simulate(kind, seed, hours = HOURS) {
  const s = newState(seed);
  const bot = makeBot(kind, seed);
  const got = {};
  const maxSteps = Math.round((hours * 3600) / STEP);
  let maxRun = 0, runStart = 0;
  for (let i = 0; i < maxSteps; i++) {
    bot.manage(s);
    const before = s.phase;
    step(s, bot.input(s));
    if (before !== 'fall' && s.phase === 'fall') runStart = s.st.time;
    if (before === 'fall' && s.phase !== 'fall') maxRun = Math.max(maxRun, s.st.time - runStart);
    s.events.length = 0;
    if ((i & 63) === 0) {
      for (const [name, f] of MARKS) if (got[name] == null && f(s)) got[name] = s.st.time;
      if (got['우주'] != null) break;
    }
  }
  return { s, got, bot, maxRun };
}

if (process.argv[1] && process.argv[1].endsWith('balance-report.mjs')) {
  const t0 = Date.now();
  for (const kind of ['idle', 'casual', 'active']) {
    console.log(`\n== ${kind} ==`);
    console.log(MARKS.map(([n]) => n.padStart(7)).join(' '));
    for (let seed = 1; seed <= SEEDS; seed++) {
      const { s, got, bot, maxRun } = simulate(kind, seed);
      console.log(MARKS.map(([n]) => fmt(got[n]).padStart(7)).join(' '));
      const cr = bot.log.filter((l) => l.type === 'crunch');
      console.log(
        `   runs ${s.st.runs} · crunch ${s.crunches} (${cr.slice(0, 6).map((c) => `${fmt(c.t)}:+${c.gain}→amp${c.amp}`).join(', ')}) · amp ${s.mu.amp} head ${s.mu.head} · chain ${s.chain} · atlas ${s.atlas}/${TARGETS.length} · coins ${s.coins.toExponential(2)} · maxRun ${maxRun.toFixed(1)}s · perfect ${s.st.perfect} · 업적 ${featCount(s)} (+${Math.round(s.fb * 100)}%)`,
      );
    }
  }
  console.log(`\n(${((Date.now() - t0) / 1000).toFixed(1)}s)`);
}
