// 배포 빌드: node tools/build.mjs
// - 주석·들여쓰기만 걷어 낸 사본을 dist/web/ 에 만들고 dist/domino-to-the-moon-web.zip 생성 (index.html 이 ZIP 최상단)
// - 소스는 그대로 두고(설명 주석 유지) 배포본만 작게. 문자열·템플릿·정규식 안은 건드리지 않는 토크나이저 방식.
// - 외부 URL 이 있으면 실패 (외부 요청 0 원칙)
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { makeZip } from './zip.mjs';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const SLUG = 'domino-to-the-moon';
const ALLOWED_URLS = ['http://www.w3.org/2000/svg'];
const BS = String.fromCharCode(92); // 역슬래시

// JS 에서 주석과 불필요한 공백을 지운다 (문자열·템플릿·정규식 안은 그대로).
// - 코드 안 공백: 단어끼리 붙을 때(return x), '+ +' / '- -', '/' 옆(주석·정규식 오인 방지)만 한 칸 남김
// - 줄바꿈: 앞이 { ( [ , ; = : ? & | 이거나 뒤가 } ) ] 일 때만 지움. 나머지는 남겨서 ASI(자동 세미콜론)를 지킴
const isWord = (c) => !!c && /[\w$\u0080-￿]/.test(c);
function keepSpace(p, nx) {
  if (!p || !nx) return false;
  if (isWord(p) && (isWord(nx) || nx === '.')) return true;
  if ((p === '+' || p === '-') && nx === p) return true;
  return p === '/' || nx === '/';
}
const NL_AFTER = '{([,;=:?&|';
const NL_BEFORE = '})]';
export function stripJs(src) {
  let out = '';
  let i = 0;
  const n = src.length;
  const stack = []; // 템플릿 ${ } 안의 중괄호 깊이
  let mode = 'code';
  const regexOk = (o) => {
    const p = o.replace(/\s+$/, '');
    if (!p) return true;
    if (/[(,=:[!&|?{};+\-*%<>~^]$/.test(p)) return true;
    return /(?:^|[^\w$])(?:return|typeof|case|do|else|in|of|new|delete|void|throw|yield|await)$/.test(p);
  };
  while (i < n) {
    const c = src[i];
    if (mode === 'tmpl') {
      if (c === BS) {
        out += src.slice(i, i + 2);
        i += 2;
      } else if (c === '`') {
        out += c;
        i++;
        mode = 'code';
      } else if (c === '$' && src[i + 1] === '{') {
        out += '${';
        i += 2;
        stack.push(0);
        mode = 'code';
      } else {
        out += c;
        i++;
      }
      continue;
    }
    const d = src[i + 1];
    if (c === '/' && d === '/') {
      while (i < n && src[i] !== '\n') i++;
      continue;
    }
    if (c === '/' && d === '*') {
      const e = src.indexOf('*/', i + 2);
      i = e < 0 ? n : e + 2;
      continue;
    }
    if (c === '"' || c === "'") {
      let j = i + 1;
      while (j < n && src[j] !== c) j += src[j] === BS ? 2 : 1;
      out += src.slice(i, j + 1);
      i = j + 1;
      continue;
    }
    if (c === '`') {
      out += c;
      i++;
      mode = 'tmpl';
      continue;
    }
    if (c === '/' && regexOk(out)) {
      let j = i + 1;
      let cls = false;
      while (j < n && src[j] !== '\n') {
        const ch = src[j];
        if (ch === BS) {
          j += 2;
          continue;
        }
        if (ch === '[') cls = true;
        else if (ch === ']') cls = false;
        else if (ch === '/' && !cls) break;
        j++;
      }
      j++;
      while (j < n && /[a-z]/i.test(src[j])) j++;
      out += src.slice(i, j);
      i = j;
      continue;
    }
    if (stack.length && c === '{') stack[stack.length - 1]++;
    if (stack.length && c === '}') {
      if (stack[stack.length - 1] === 0) {
        stack.pop();
        out += c;
        i++;
        mode = 'tmpl';
        continue;
      }
      stack[stack.length - 1]--;
    }
    if (c === ' ' || c === '\t' || c === '\r') {
      let j = i;
      while (j < n && (src[j] === ' ' || src[j] === '\t' || src[j] === '\r')) j++;
      if (keepSpace(out[out.length - 1], src[j]) && src[j] !== '\n') out += ' ';
      i = j;
      continue;
    }
    if (c === '\n') {
      out = out.replace(/[ \t]+$/, '');
      let j = i;
      while (j < n && /\s/.test(src[j])) j++;
      const p = out[out.length - 1];
      const nx = src[j];
      const comment = nx === '/' && (src[j + 1] === '/' || src[j + 1] === '*');
      const drop = !p || p === '\n' || (!comment && ((NL_AFTER.includes(p) && !(p === '+' || p === '-')) || NL_BEFORE.includes(nx)));
      if (!drop) out += '\n';
      i = j;
      continue;
    }
    out += c;
    i++;
  }
  return out.replace(/[ \t]+$/gm, '').replace(/\n{2,}/g, '\n').trim() + '\n';
}
// CSS: 주석 제거, 공백 접기, { } ; , > 둘레와 ':' 뒤 공백 제거 (calc 의 '+ -' 둘레와 선택자 띄어쓰기는 남김)
export function stripCss(src) {
  return (
    src
      .replace(/\/\*[\s\S]*?\*\//g, '')
      .replace(/\s+/g, ' ')
      .replace(/\s*([{};,>])\s*/g, '$1')
      .replace(/:\s+/g, ':')
      .replace(/;}/g, '}')
      .trim() + '\n'
  );
}
export function stripHtml(src) {
  return src.replace(/<!--[\s\S]*?-->/g, '').split('\n').map((l) => l.trim()).filter(Boolean).join('\n') + '\n';
}
export function badUrls(text) {
  const urls = text.match(/https?:\/\/[^\s'"`)<>]+/g) || [];
  return urls.filter((u) => !ALLOWED_URLS.some((a) => u.startsWith(a)));
}

export function build({ quiet = false } = {}) {
  const outDir = path.join(ROOT, 'dist', 'web');
  fs.rmSync(outDir, { recursive: true, force: true });
  const files = ['index.html', 'style.css', ...fs.readdirSync(path.join(ROOT, 'src')).filter((f) => f.endsWith('.js')).map((f) => `src/${f}`)];
  const entries = [];
  let raw = 0;
  let shipped = 0;
  const problems = [];
  for (const f of files) {
    const src = fs.readFileSync(path.join(ROOT, f), 'utf8');
    const out = f.endsWith('.js') ? stripJs(src) : f.endsWith('.css') ? stripCss(src) : stripHtml(src);
    const bad = badUrls(out);
    if (bad.length) problems.push(`${f}: 외부 URL ${bad.join(', ')}`);
    raw += Buffer.byteLength(src);
    shipped += Buffer.byteLength(out);
    fs.mkdirSync(path.dirname(path.join(outDir, f)), { recursive: true });
    fs.writeFileSync(path.join(outDir, f), out);
    entries.push({ name: f, data: Buffer.from(out) });
  }
  const zip = makeZip(entries);
  const zipPath = path.join(ROOT, 'dist', `${SLUG}-web.zip`);
  fs.writeFileSync(zipPath, zip);
  if (!quiet) {
    console.log(`소스 ${(raw / 1024).toFixed(1)}KB → 배포 ${(shipped / 1024).toFixed(1)}KB (ZIP ${(zip.length / 1024).toFixed(1)}KB)`);
    console.log(`→ ${path.relative(ROOT, outDir)}/ , ${path.relative(ROOT, zipPath)}`);
    for (const p of problems) console.error('문제:', p);
  }
  return { raw, shipped, zip: zip.length, problems, outDir, zipPath, files };
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const r = build();
  if (r.problems.length || r.shipped > 200 * 1024) process.exitCode = 1;
}
