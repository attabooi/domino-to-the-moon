// 달까지 도미노 — 스케일 사다리(목표물 데이터)와 숫자·크기 표기 (DOM 없음)
// 목표물은 데이터 한 줄로 추가된다. 필요한 도미노 수는 공식으로 자동 계산.
// 크기는 공개된 상식 값만, 이름은 일반명사만 (상표·특정 건축물 이름 없음).
import { H0 } from './balance.js';

// h: 실제 높이(지름) m · aspect: 폭/높이 · kind: 그리기 함수 이름 · react: 쓰러지는 방식 (tip 기울어 넘어짐 / roll 굴러감)
export const TARGETS = [
  { id: 'sugar', h: 0.02, aspect: 1, kind: 'sugar', react: 'tip', ko: '각설탕', en: 'Sugar Cube', fko: '도미노 4개면 충분', fen: 'Four dominoes will do' },
  { id: 'mug', h: 0.095, aspect: 1.05, kind: 'mug', react: 'roll', ko: '머그컵', en: 'Mug', fko: '커피 한 잔만큼', fen: 'One coffee tall' },
  { id: 'books', h: 0.3, aspect: 0.8, kind: 'books', react: 'tip', ko: '책 더미', en: 'Book Stack', fko: '숙제 높이', fen: 'Homework height' },
  { id: 'chair', h: 0.9, aspect: 0.55, kind: 'chair', react: 'tip', ko: '의자', en: 'Chair', fko: '고양이 세 마리를 쌓은 높이', fen: 'Three stacked cats' },
  { id: 'fridge', h: 1.8, aspect: 0.5, kind: 'fridge', react: 'tip', ko: '냉장고', en: 'Fridge', fko: '사람 키보다 조금 큼', fen: 'A bit taller than you' },
  { id: 'truck', h: 4, aspect: 1.9, kind: 'truck', react: 'tip', ko: '트럭', en: 'Truck', fko: '기린보다 조금 작음', fen: 'Almost a giraffe' },
  { id: 'house', h: 10, aspect: 1, kind: 'house', react: 'tip', ko: '집', en: 'House', fko: '기린 두 마리', fen: 'Two giraffes tall' },
  { id: 'tree', h: 30, aspect: 0.75, kind: 'tree', react: 'tip', ko: '큰 나무', en: 'Giant Tree', fko: '흰긴수염고래 몸길이', fen: 'A blue whale long' },
  { id: 'lighthouse', h: 50, aspect: 0.32, kind: 'lighthouse', react: 'tip', ko: '등대', en: 'Lighthouse', fko: '수영장 레인 길이', fen: 'An Olympic pool long' },
  { id: 'tower', h: 150, aspect: 0.3, kind: 'skyscraper', react: 'tip', ko: '고층빌딩', en: 'Skyscraper', fko: '축구장 한 개 반', fen: 'One and a half soccer fields' },
  { id: 'mast', h: 600, aspect: 0.28, kind: 'mast', react: 'tip', ko: '송신탑', en: 'Radio Mast', fko: '구름에 닿는 높이', fen: 'Scraping the clouds' },
  { id: 'hill', h: 1000, aspect: 1.7, kind: 'mountain', react: 'tip', ko: '산', en: 'Mountain', fko: '걸어서 한 시간 등산', fen: 'An hour of hiking' },
  { id: 'peak', h: 8849, aspect: 1.5, kind: 'peak', react: 'tip', ko: '가장 높은 산', en: 'Tallest Peak', fko: '여객기가 나는 높이', fen: 'Where airliners cruise' },
  { id: 'comet', h: 15000, aspect: 1, kind: 'comet', react: 'roll', ko: '혜성', en: 'Comet', fko: '꼬리는 수백만 km', fen: 'Its tail runs millions of km' },
  { id: 'asteroid', h: 1e5, aspect: 1, kind: 'asteroid', react: 'roll', ko: '소행성', en: 'Asteroid', fko: '도시 여러 개 크기', fen: 'Wider than several cities' },
  { id: 'dwarf', h: 9.5e5, aspect: 1, kind: 'dwarf', react: 'roll', ko: '왜소행성', en: 'Dwarf Planet', fko: '얼음과 바위의 작은 세계', fen: 'A tiny world of ice and rock' },
  { id: 'moon', h: 3.474e6, aspect: 1, kind: 'moon', react: 'roll', ko: '달', en: 'The Moon', fko: '집에서 38만 km', fen: '384,400 km from home' },
  { id: 'earth', h: 1.2742e7, aspect: 1, kind: 'earth', react: 'roll', ko: '지구', en: 'Earth', fko: '우리 집', fen: 'Home sweet home' },
  { id: 'gas', h: 1.4e8, aspect: 1, kind: 'gas', react: 'roll', ko: '가스 행성', en: 'Gas Giant', fko: '지구 11개를 늘어놓은 폭', fen: 'Eleven Earths wide' },
  { id: 'sun', h: 1.392e9, aspect: 1, kind: 'sun', react: 'roll', ko: '태양', en: 'The Sun', fko: '지구 109개', fen: '109 Earths wide' },
  { id: 'giant', h: 1.4e12, aspect: 1, kind: 'redgiant', react: 'roll', ko: '적색 초거성', en: 'Red Supergiant', fko: '태양 천 개', fen: 'A thousand Suns wide' },
  { id: 'system', h: 9e12, aspect: 1, kind: 'system', react: 'tip', ko: '태양계', en: 'Solar System', fko: '빛으로 8시간 거리', fen: 'Eight light-hours across' },
  { id: 'hole', h: 4e13, aspect: 1, kind: 'blackhole', react: 'roll', ko: '초거대 블랙홀', en: 'Supermassive Black Hole', fko: '빛도 못 빠져나옴', fen: 'Not even light escapes' },
  // 2단계: 후반 빈 구간(새 도감 없이 몇 시간)을 줄이려고 4개 추가 (일반명사, 공개된 대략값)
  { id: 'comets', h: 1.5e16, aspect: 1, kind: 'cometcloud', react: 'roll', ko: '혜성 구름', en: 'Comet Cloud', fko: '별을 감싼 얼음 혜성 수조 개', fen: 'Trillions of icy comets around a star' },
  { id: 'nebula', h: 2e17, aspect: 1.2, kind: 'nebula', react: 'tip', ko: '성운', en: 'Nebula', fko: '별이 태어나는 곳', fen: 'Where stars are born' },
  { id: 'globular', h: 2e18, aspect: 1, kind: 'globular', react: 'roll', ko: '구상성단', en: 'Globular Cluster', fko: '별 수십만 개가 공처럼', fen: 'A ball of a million stars' },
  { id: 'galaxy', h: 9.5e20, aspect: 1, kind: 'galaxy', react: 'roll', ko: '은하', en: 'Galaxy', fko: '별 수천억 개', fen: 'Hundreds of billions of stars' },
  { id: 'cluster', h: 1e23, aspect: 1.1, kind: 'cluster', react: 'tip', ko: '은하단', en: 'Galaxy Cluster', fko: '은하 수천 개', fen: 'Thousands of galaxies' },
  { id: 'supercluster', h: 5e24, aspect: 1.3, kind: 'supercluster', react: 'tip', ko: '초은하단', en: 'Supercluster', fko: '은하단들의 덩어리', fen: 'A cluster of clusters' },
  { id: 'web', h: 5e25, aspect: 1, kind: 'web', react: 'roll', ko: '우주 거대구조', en: 'Cosmic Web', fko: '은하가 실처럼 이어진 그물', fen: 'Galaxies strung like threads' },
  { id: 'universe', h: 8.8e26, aspect: 1, kind: 'universe', react: 'roll', ko: '관측 가능한 우주', en: 'Observable Universe', fko: '끝. 일단은.', fen: 'The end. For now.' },
];
export const MOON_IDX = TARGETS.findIndex((t) => t.id === 'moon');
export const HILL_IDX = TARGETS.findIndex((t) => t.id === 'hill');
export const UNIVERSE_H = TARGETS[TARGETS.length - 1].h;
// 포털 happytime 을 부를 큰 순간
export const BIG_TARGETS = new Set(['moon', 'earth', 'sun', 'galaxy', 'universe']);

// 목록 끝 다음은 무한 '멀티버스': 우주 ×10, ×100, ...
export function targetAt(idx) {
  if (idx < TARGETS.length) return TARGETS[idx];
  const k = idx - TARGETS.length + 1;
  return {
    id: 'multi' + k, h: UNIVERSE_H * Math.pow(10, k), aspect: 1, kind: 'universe', react: 'roll', multi: k,
    ko: `멀티버스 #${k}`, en: `Multiverse #${k}`, fko: `우주 ×10^${k}`, fen: `Universe ×10^${k}`,
  };
}

// 목표물을 넘어뜨리는 데 필요한 체인 길이 (마지막 도미노 × r ≥ 목표물)
export function dominoesNeeded(h, r) {
  return Math.max(1, Math.ceil(Math.log(h / H0) / Math.log(r) - 1e-9));
}

// 달리는 도미노 크기에 붙는 비교 문구 (동물·사람은 비교에만 쓴다)
export const COMPARISONS = [
  { h: 0.025, ko: '동전보다 큼', en: 'Bigger than a coin' },
  { h: 0.3, ko: '고양이보다 큼', en: 'Bigger than a cat' },
  { h: 1.7, ko: '사람 키 돌파', en: 'Taller than a person' },
  { h: 5.5, ko: '기린보다 큼', en: 'Taller than a giraffe' },
  { h: 30, ko: '고래보다 큼', en: 'Bigger than a whale' },
  { h: 100, ko: '축구장보다 큼', en: 'Longer than a soccer field' },
  { h: 1000, ko: '1km 돌파', en: 'One kilometer!' },
  { h: 42195, ko: '마라톤 거리 돌파', en: 'Longer than a marathon' },
  { h: 1e5, ko: '우주의 경계 돌파', en: 'Past the edge of space' },
  { h: 4e5, ko: '우주정거장 고도 돌파', en: 'Higher than the space station' },
  { h: 3.844e8, ko: '지구-달 거리 돌파', en: 'Longer than Earth–Moon' },
  { h: 1.496e11, ko: '지구-태양 거리 돌파', en: 'Longer than Earth–Sun' },
  { h: 9.461e15, ko: '1광년 돌파', en: 'One light-year!' },
  { h: 4.0e16, ko: '가장 가까운 별까지 거리 돌파', en: 'Past the nearest star' },
  { h: 2.5e20, ko: '은하 중심까지 거리 돌파', en: 'Past the galactic center' },
  { h: 2.4e22, ko: '이웃 은하까지 거리 돌파', en: 'Past a neighbor galaxy' },
  { h: 9.461e23, ko: '1억 광년 돌파', en: '100 million light-years!' },
  { h: 9.461e25, ko: '100억 광년 돌파', en: '10 billion light-years!' },
];

// ---- 숫자 표기: 1,234 → 12.3K → 4.56M → 7.89B → 1.23T → 지수 표기 ----
const SUFFIX = ['', 'K', 'M', 'B', 'T'];
export function formatNum(x) {
  if (!Number.isFinite(x)) return x > 0 ? '∞' : '0';
  if (x < 0) return '-' + formatNum(-x);
  if (x < 1000) return String(Math.floor(x + 1e-9));
  const e = Math.floor(Math.log10(x) + 1e-12);
  if (e < 15) {
    const tier = Math.floor(e / 3);
    const v = x / Math.pow(10, tier * 3);
    const s = v >= 100 ? Math.floor(v).toString() : v >= 10 ? trim(Math.floor(v * 10) / 10, 1) : trim(Math.floor(v * 100) / 100, 2);
    return s + SUFFIX[tier];
  }
  const m = x / Math.pow(10, e);
  return trim(Math.floor(m * 100) / 100, 2) + 'e' + e;
}
function trim(v, d) {
  return v.toFixed(d).replace(/\.?0+$/, '');
}
function group(v) {
  return Math.round(v).toString().replace(/\B(?=(\d{3})+(?!\d))/g, ',');
}
function amount(v) {
  if (v < 10) return trim(Math.round(v * 10) / 10, 1);
  if (v < 1e5) return group(v);
  return formatNum(v);
}

const EARTH_D = 1.2742e7;
const AU = 1.496e11;
const LY = 9.461e15;
// 크기 표기: mm → cm → m → km → 지구 지름 → AU → 광년 → 우주 ×n
export function formatSize(m, lang = 'ko') {
  if (!Number.isFinite(m) || m <= 0) return lang === 'ko' ? '0 mm' : '0 mm';
  if (m < 0.01) return amount(m * 1000) + ' mm';
  if (m < 1) return amount(m * 100) + ' cm';
  if (m < 1000) return amount(m) + ' m';
  if (m < 1e8) return amount(m / 1000) + ' km'; // 지구(12,742 km)까지는 km 로
  if (m < AU * 0.5) return (lang === 'ko' ? '지구 ×' : 'Earth ×') + amount(m / EARTH_D);
  if (m < LY * 0.5) return amount(m / AU) + ' AU';
  // 관측 가능한 우주(930억 광년) 자체까지는 광년, 그 너머(멀티버스)부터 '우주 ×n'
  if (m < UNIVERSE_H * 5) return amount(m / LY) + (lang === 'ko' ? ' 광년' : ' ly');
  return (lang === 'ko' ? '우주 ×' : 'Universe ×') + amount(m / UNIVERSE_H);
}

// 로그 크기(log10 m)에서 바로 표기 (1e300 넘어가도 안전)
export function formatLogSize(logM, lang = 'ko') {
  if (!Number.isFinite(logM)) return formatSize(0, lang);
  if (logM < 300) return formatSize(Math.pow(10, logM), lang);
  const u = logM - Math.log10(UNIVERSE_H);
  return (lang === 'ko' ? '우주 ×10^' : 'Universe ×10^') + Math.floor(u);
}

export function formatTime(sec, lang = 'ko') {
  sec = Math.max(0, Math.round(sec));
  const h = Math.floor(sec / 3600), m = Math.floor((sec % 3600) / 60), s = sec % 60;
  if (lang === 'ko') {
    if (h) return `${h}시간 ${m}분`;
    if (m) return s ? `${m}분 ${s}초` : `${m}분`;
    return `${s}초`;
  }
  if (h) return `${h}h ${m}m`;
  if (m) return s ? `${m}m ${s}s` : `${m}m`;
  return `${s}s`;
}
