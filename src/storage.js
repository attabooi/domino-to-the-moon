// 저장소 래퍼. localStorage 는 시크릿 모드·iframe·용량 초과에서 예외를 던질 수 있으므로 모든 접근을 감싼다.
// 막혀 있으면 메모리에만 두고(그 세션 안에서는 정상), available() 로 알 수 있다.
// 포털 SDK(예: CrazyGames Data 모듈)가 생기면 setBackend 로 교체한다.
const PREFIX = 'dtm_';
const memory = new Map();
let backend = null;
let probed = null;

function ls() {
  if (backend) return backend;
  if (probed === false) return null;
  try {
    const s = globalThis.localStorage;
    const k = PREFIX + '__probe__';
    s.setItem(k, '1');
    s.removeItem(k);
    probed = true;
    return s;
  } catch {
    probed = false;
    return null;
  }
}

export function setBackend(b) {
  backend = b;
}
export function available() {
  return !!ls();
}
export function loadRaw(key) {
  try {
    const s = ls();
    if (s) {
      const v = s.getItem(PREFIX + key);
      if (v != null) return v;
    }
  } catch {}
  return memory.has(key) ? memory.get(key) : null;
}
export function saveRaw(key, value) {
  memory.set(key, value);
  try {
    const s = ls();
    if (s) {
      s.setItem(PREFIX + key, value);
      return true;
    }
  } catch {}
  return false;
}
export function remove(key) {
  memory.delete(key);
  try {
    const s = ls();
    if (s) s.removeItem(PREFIX + key);
  } catch {}
}
export function load(key, fallback) {
  const v = loadRaw(key);
  if (v == null) return fallback;
  try {
    const parsed = JSON.parse(v);
    return parsed == null ? fallback : parsed;
  } catch {
    return fallback;
  }
}
export function save(key, value) {
  try {
    return saveRaw(key, JSON.stringify(value));
  } catch {
    return false;
  }
}
