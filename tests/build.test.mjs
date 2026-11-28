// 배포 빌드 검증: 용량 예산(200KB), 외부 URL 0, 문법, 주석 제거 후에도 같은 시뮬레이션 결과
import test from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import { build, stripJs, stripCss } from '../tools/build.mjs';

test('배포 빌드: 200KB 미만 · 외부 URL 0 · 모든 JS 문법 정상', () => {
  const r = build({ quiet: true });
  console.log(`  소스 ${(r.raw / 1024).toFixed(1)}KB → 배포 ${(r.shipped / 1024).toFixed(1)}KB · ZIP ${(r.zip / 1024).toFixed(1)}KB`);
  assert.deepEqual(r.problems, []);
  assert.ok(r.shipped < 200 * 1024, `배포 용량 ${r.shipped}`);
  for (const f of r.files.filter((x) => x.endsWith('.js'))) execFileSync(process.execPath, ['--check', path.join(r.outDir, f)]);
});

test('주석 제거기는 문자열·템플릿·정규식을 건드리지 않는다', () => {
  const src = [
    "const a = 'http://x // not comment'; // real comment",
    'const b = `tmpl // ${a /* in expr */ + `inner ${1}`} /* kept */`;',
    'const re = /\\/\\/[a-z]+\\//g; /* block */',
    'const d = 4 / 2 / 1; // division',
    "const e = { k: '}' }; const f = `${ { x: 1 }.x }`;",
  ].join('\n');
  const out = stripJs(src);
  assert.ok(out.includes("'http://x // not comment'"));
  assert.ok(out.includes('`tmpl // ${') && out.includes('`inner ${1}`} /* kept */`'), out);
  assert.ok(out.includes('/\\/\\/[a-z]+\\//g'));
  assert.ok(!out.includes('real comment') && !out.includes('block */') && !out.includes('division'));
  const fn = new Function(out + '\nreturn [a, b, re.source, d, e.k, f];');
  const [a, b, re, d, ek, f] = fn();
  assert.equal(a, 'http://x // not comment');
  assert.equal(b, 'tmpl // http://x // not commentinner 1 /* kept */');
  assert.equal(re, '\\/\\/[a-z]+\\/');
  assert.equal(d, 2);
  assert.equal(ek, '}');
  assert.equal(f, '1');
});

test('공백 압축 후에도 의미가 같다 (ASI · + + · - - · 정규식 · 템플릿 · 숫자 멤버)', () => {
  const snippets = [
    // ASI: 줄 앞 ++ 는 다음 문장, return 뒤 줄바꿈은 undefined
    'let x = 1\nlet y = x\n++x\nfunction g() {\n  return\n  42\n}\nconst h = g()\nreturn [x, y, h]',
    // 같은 부호가 이어지는 단항 연산자
    'let i = 1, j = 5\nconst a = i++ + +j - -1\nconst b = i - -j + - +1\nreturn [a, b, i]',
    // 나눗셈 · 정규식 · 주석 모양 문자열
    "const k = 3\n/ 1 / 2\nconst r = /[ /]+\\/x/g.source\nconst u = 'a // b /* c */'\nreturn [k, r, u, 10 / 2 / 5]",
    // 템플릿 안 공백 유지, ${ } 안 코드 압축
    'const v = 2\nconst s = `a  ${ v  +  1 }  b ${ `in ${ v * 2 } ner` }`\nreturn [s]',
    // 숫자 멤버 접근, 키워드 + 문자열/정규식
    "const n = 2 .toFixed(1)\nconst t = typeof 'q'\nfunction f(c) { switch (c) { case 'a': return /z/.test('z'); default: return 'd' } }\nreturn [n, t, f('a'), f('b')]",
    // 체인 · 객체 리터럴 · 화살표 · 삼항
    'const d = [1, 2, 3]\n  .map((v) => v * 2)\n  .filter((v) => v > 2)\nconst o = { a: 1, b: [ 2, 3 ] }\nconst q = o.a ? .5 : 1\nreturn [d, o, q]',
    // 클래스 · getter · async · 전개
    'class A { constructor (z) { this.z = z } get w () { return this.z * 2 } }\nconst e = async () => 1\nconst p = [...[1, 2], 3]\nreturn [new A(4).w, typeof e, p]',
  ];
  for (const src of snippets) {
    const out = stripJs(src);
    const a = new Function(src)();
    const b = new Function(out)();
    assert.deepEqual(b, a, `압축 전후 결과가 같아야 함:\n${src}\n---\n${out}`);
  }
  // 실제로 줄어드는지
  const big = 'const  a = 1 ;\nif ( a === 1 ) {\n  call ( a , 2 )\n}\n';
  assert.ok(stripJs(big).length < big.length * 0.75, stripJs(big));
});

test('CSS 압축: 선택자 띄어쓰기·calc 의 + - 는 남긴다', () => {
  const css = '/* c */\n.a  .b > * , .c:hover {\n  width: calc(100% - 20px) ;\n  font: 900 15px var(--f), sans-serif;\n}\n';
  const out = stripCss(css);
  assert.equal(out, '.a .b>*,.c:hover{width:calc(100% - 20px);font:900 15px var(--f),sans-serif}\n');
});

test('배포본 sim.js 로 돌려도 소스와 같은 상태 해시', async () => {
  const r = build({ quiet: true });
  const A = await import('../src/sim.js');
  const Bm = await import(pathToFileURL(path.join(r.outDir, 'src/sim.js')).href);
  const run = (S) => {
    const s = S.newState(11);
    S.runBot(s, S.makeBot('active', 11), 1200);
    return S.hashState(s);
  };
  assert.equal(run(Bm), run(A));
});
