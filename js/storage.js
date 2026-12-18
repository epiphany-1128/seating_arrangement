// 브라우저 저장소(localStorage)에만 저장. 서버로 전송하지 않음.
import { SCHEMA_VERSION } from './model.js';

const KEY = 'classroom-seating';

export function loadState() {
  let raw;
  try {
    raw = localStorage.getItem(KEY);
  } catch {
    return null;
  }
  if (!raw) return null;
  try {
    return migrate(JSON.parse(raw));
  } catch {
    return null;
  }
}

let timer = null;
export function saveState(state) {
  clearTimeout(timer);
  timer = setTimeout(() => saveNow(state), 150);
}

export function saveNow(state) {
  clearTimeout(timer);
  try {
    localStorage.setItem(KEY, JSON.stringify(state));
    return true;
  } catch {
    return false;
  }
}

export function clearAll() {
  localStorage.removeItem(KEY);
}

// 데이터 구조가 바뀔 때 이전 버전 데이터를 새 구조로 옮김
function migrate(state) {
  if (!state || typeof state !== 'object' || !Array.isArray(state.classes)) return null;
  if (state.version > SCHEMA_VERSION) return null;
  for (const cls of state.classes) {
    // 분단별 줄 수가 없던 데이터: 모든 분단을 같은 줄 수로
    if (!Array.isArray(cls.layout.columnRows)) {
      cls.layout.columnRows = Array(cls.layout.columns).fill(cls.layout.rows);
    }
  }
  return state;
}
