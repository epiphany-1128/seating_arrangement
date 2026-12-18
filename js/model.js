// 데이터 모델: 학생, 교실 구조, 좌석 ID
// 좌석 ID 규칙: c{분단}-r{줄}-{L|R}  (줄 1 = 칠판 쪽 첫 줄, L/R = 교사 시점 기준 왼쪽/오른쪽)

export const SCHEMA_VERSION = 1;
export const LIMITS = { columns: [1, 6], rows: [1, 10], students: 30 };
export const DEFAULT_COLUMN_COLOR = '#1E3A8A';

export function seatId(col, row, side) {
  return `c${col}-r${row}-${side}`;
}

export function parseSeatId(id) {
  const m = /^c(\d+)-r(\d+)-([LR])$/.exec(id);
  return m ? { col: +m[1], row: +m[2], side: m[3] } : null;
}

export function allSeats(layout) {
  const out = [];
  for (let c = 1; c <= layout.columns; c++) {
    for (let r = 1; r <= columnRows(layout, c); r++) {
      for (const side of ['L', 'R']) out.push({ id: seatId(c, r, side), col: c, row: r, side });
    }
  }
  return out;
}

// 분단별 줄 수. layout.rows는 가장 긴 분단의 줄 수 (배치도 높이 계산용)
export function columnRows(layout, c) {
  return layout.columnRows?.[c - 1] ?? layout.rows;
}

function syncRows(layout) {
  layout.rows = Math.max(...layout.columnRows);
}

export function setColumns(layout, n) {
  const cur = layout.columnRows ?? Array(layout.columns).fill(layout.rows);
  const last = cur[cur.length - 1] ?? 4;
  layout.columnRows = Array.from({ length: n }, (_, i) => cur[i] ?? last);
  layout.columns = n;
  syncRows(layout);
  normalizeLayout(layout);
}

export function setColumnRows(layout, c, rows) {
  layout.columnRows[c - 1] = rows;
  syncRows(layout);
  normalizeLayout(layout);
}

export function setAllRows(layout, rows) {
  layout.columnRows = Array(layout.columns).fill(rows);
  syncRows(layout);
  normalizeLayout(layout);
}

export function enabledSeats(layout) {
  const off = new Set(layout.disabledSeats);
  return allSeats(layout).filter((s) => !off.has(s.id));
}

// 겹치지 않는 ID: 시간 + 64비트 무작위 값 (같은 순간에 여러 명을 만들어도 겹치지 않음)
export function newId(prefix) {
  const r = new Uint32Array(2);
  crypto.getRandomValues(r);
  return `${prefix}-${Date.now().toString(36)}${r[0].toString(36)}${r[1].toString(36)}`;
}

// 저장된 명단에 같은 ID가 있으면 새 ID로 바꿈 (예전 ID 규칙으로 만든 데이터 대비)
export function fixDuplicateIds(cls) {
  const seen = new Set();
  for (const s of cls.students) {
    if (seen.has(s.id)) s.id = newId('s');
    seen.add(s.id);
  }
}

// 공정한 무작위: Math.random 대신 crypto 사용
export function randomInt(n) {
  const buf = new Uint32Array(1);
  const limit = Math.floor(0x100000000 / n) * n;
  do crypto.getRandomValues(buf); while (buf[0] >= limit);
  return buf[0] % n;
}

export function shuffle(arr) {
  const a = arr.slice();
  for (let i = a.length - 1; i > 0; i--) {
    const j = randomInt(i + 1);
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}

export function createStudent(number, name, nickname = '') {
  return { id: newId('s'), number, name, nickname, gender: null, gemId: null };
}

export function createClass(name, students = []) {
  return {
    id: newId('class'),
    name,
    students,
    // 기본: 4분단 4줄. 명단을 넣으면 그 반의 학생 수에 딱 맞게 바뀜 (학생 수는 반마다 다름)
    layout: (() => {
      const base = { columns: 4, rows: 4, columnRows: [4, 4, 4, 4], firstColumnSide: 'window', emptyAt: 'back', disabledSeats: [] };
      return students.length ? fitLayout(base, students.length) : base;
    })(),
    rules: { separate: [], separateNeighbors: false, fixed: [], frontRows: [], avoidLastPartner: true },
    design: { columnColors: Array(LIMITS.columns[1]).fill(DEFAULT_COLUMN_COLOR), viewMode: 'teacher' },
    history: [],
    // 현재 화면에 보이는 배치 (기록과 별도). { seatId: studentId }
    current: null,
  };
}

export function createState(firstClass) {
  return { version: SCHEMA_VERSION, classes: [firstClass], activeClassId: firstClass.id, lastBackupAt: null };
}

export function activeClass(state) {
  return state.classes.find((c) => c.id === state.activeClassId) ?? state.classes[0];
}

// 학생 수에 딱 맞게 분단별 줄 수를 정함. 남는 자리는 복도 쪽 분단부터 맨 뒷줄을 한 줄씩 줄임.
// 홀수면 마지막에 복도 쪽 한 자리만 비워 1인석이 됨. 분단 수와 1분단 위치는 그대로 둠.
// 예) 4분단 28명 → 1·2분단 4줄, 3·4분단 3줄
export function fitLayout(layout, studentCount) {
  const C = layout.columns;
  const n = Math.max(1, studentCount);
  const rows = Math.min(LIMITS.rows[1], Math.ceil(n / (2 * C)));
  layout.columnRows = Array(C).fill(rows);
  layout.disabledSeats = [];
  layout.autoOff = []; // 학생 수에 맞추느라 자동으로 비운 자리 (교사가 비운 자리와 구분)
  let extra = rows * 2 * C - n;
  // 복도 쪽(교사 시점 왼쪽) 분단부터. L이 복도 쪽 자리
  const hallwayFirst = [];
  for (let c = 1; c <= C; c++) hallwayFirst.push(c);
  if (layout.firstColumnSide === 'window') hallwayFirst.reverse();
  for (const c of hallwayFirst) {
    if (extra <= 0) break;
    const r = layout.columnRows[c - 1];
    if (extra >= 2) {
      // 줄을 하나 줄이되, 분단이 사라지지 않도록 1줄은 남기고 그때는 자리를 비움
      if (r > 1) layout.columnRows[c - 1] = r - 1;
      else layout.disabledSeats.push(seatId(c, r, 'L'), seatId(c, r, 'R'));
      if (r <= 1) layout.autoOff.push(seatId(c, r, 'L'), seatId(c, r, 'R'));
      extra -= 2;
    } else {
      layout.disabledSeats.push(seatId(c, r, 'L'));
      layout.autoOff.push(seatId(c, r, 'L'));
      extra -= 1;
    }
  }
  syncRows(layout);
  return layout;
}

// 학생이 늘어 자리가 모자라면, 지금 교실 구조는 그대로 두고 줄 수가 가장 적은 분단부터 한 줄씩 늘림.
// 교사가 비워 둔 자리는 되살리지 않음. 늘렸으면 true
export function growToFit(layout, studentCount) {
  let grew = false;
  // 먼저 자동으로 비웠던 자리를 되살림
  const auto = new Set(layout.autoOff ?? []);
  while (enabledSeats(layout).length < studentCount && auto.size) {
    const id = auto.values().next().value;
    auto.delete(id);
    layout.disabledSeats = layout.disabledSeats.filter((s) => s !== id);
    grew = true;
  }
  layout.autoOff = [...auto];
  while (enabledSeats(layout).length < studentCount) {
    const rows = layout.columnRows;
    let best = -1;
    for (let i = 0; i < rows.length; i++) {
      if (rows[i] < LIMITS.rows[1] && (best < 0 || rows[i] < rows[best])) best = i;
    }
    if (best < 0) break; // 더 늘릴 수 없음 (최대 줄 수)
    rows[best]++;
    syncRows(layout);
    grew = true;
  }
  return grew;
}

// 교실 구조가 바뀐 뒤 범위를 벗어난 꺼진 자리를 정리
export function normalizeLayout(layout) {
  const valid = new Set(allSeats(layout).map((s) => s.id));
  layout.disabledSeats = layout.disabledSeats.filter((id) => valid.has(id));
  const off = new Set(layout.disabledSeats);
  layout.autoOff = (layout.autoOff ?? []).filter((id) => off.has(id));
}

// 명단에서 빠진 학생을 현재 배치와 조건에서 정리
export function pruneMissingStudents(cls) {
  const ids = new Set(cls.students.map((s) => s.id));
  const a = cls.current?.assignment;
  if (a) for (const [seat, sid] of Object.entries(a)) if (!ids.has(sid)) delete a[seat];
  const r = cls.rules;
  r.separate = r.separate.filter((pair) => pair.every((id) => ids.has(id)));
  r.fixed = r.fixed.filter((f) => ids.has(f.studentId));
  r.frontRows = r.frontRows.filter((f) => ids.has(f.studentId));
}

// 아직 자리가 없는 학생을 남은 자리에 무작위로 앉힘. 앉히지 못한 학생 수를 돌려줌
export function seatUnseated(cls) {
  const a = (cls.current ??= { assignment: {} }).assignment;
  const seated = new Set(Object.values(a));
  const waiting = shuffle(cls.students.filter((s) => !seated.has(s.id)));
  const off = new Set(cls.layout.disabledSeats);
  const partnerOf = (s) => seatId(s.col, s.row, s.side === 'L' ? 'R' : 'L');
  for (const st of waiting) {
    const free = enabledSeats(cls.layout).filter((s) => !a[s.id]);
    if (!free.length) return waiting.length - waiting.indexOf(st);
    // 혼자 앉은 학생 옆자리를 먼저 채움
    const besideAlone = free.filter((s) => a[partnerOf(s)] && !off.has(partnerOf(s)));
    const pool = besideAlone.length ? besideAlone : free;
    a[pool[randomInt(pool.length)].id] = st.id;
  }
  return 0;
}

// 남는 자리를 고름: 혼자 앉는 학생이 가장 적게 (D2, 12-18 변경)
//  1) 이미 1인석인 자리부터 비움 (혼자 앉을 학생이 줄어듦)
//  2) 그다음 짝 책상을 책상째 비움
//  3) 그래도 남으면(홀수) 짝 책상의 한 자리를 비움 → 이때만 한 명이 혼자 앉음
// layout.emptyAt
//   'back'   : 맨 뒷줄 책상부터 비움 (같은 줄 안에서는 무작위) — 기본
//   'random' : 아무 책상이나 무작위로 비움
// keep: 비우면 안 되는 자리 (예: 고정 자리). mode: emptyAt 대신 쓸 방식
export function chooseEmptySeats(layout, studentCount, { keep = new Set(), mode } = {}) {
  const seats = enabledSeats(layout).filter((s) => !keep.has(s.id));
  let extra = enabledSeats(layout).length - studentCount;
  const empty = new Set();
  if (extra <= 0) return empty;
  const back = (mode ?? layout.emptyAt ?? 'back') === 'back';
  // 무작위로 섞은 뒤, 'back'이면 뒷줄(줄 번호 큰 쪽)이 먼저 오도록 정렬 (같은 줄은 섞인 순서 유지)
  const order = (list, rowOf) => {
    const mixed = shuffle(list);
    return back ? mixed.sort((a, b) => rowOf(b) - rowOf(a)) : mixed;
  };
  const desks = new Map();
  for (const s of enabledSeats(layout)) {
    const key = `${s.col}-${s.row}`;
    if (!desks.has(key)) desks.set(key, []);
    desks.get(key).push(s);
  }
  // 비우면 안 되는 자리가 있는 책상은 책상째 비우지 않음
  const all = [...desks.values()].filter((d) => d.every((s) => !keep.has(s.id)));
  const deskRow = (d) => d[0].row;
  for (const d of order(all.filter((d) => d.length === 1), deskRow)) {
    if (!extra) break;
    empty.add(d[0].id);
    extra--;
  }
  for (const d of order(all.filter((d) => d.length === 2), deskRow)) {
    if (extra < 2) break;
    d.forEach((s) => empty.add(s.id));
    extra -= 2;
  }
  for (const s of order(seats.filter((s) => !empty.has(s.id)), (s) => s.row)) {
    if (!extra) break;
    empty.add(s.id);
    extra--;
  }
  return empty;
}

// 화면에 쓰는 자리 이름. L = 복도 쪽, R = 운동장 쪽 (교사 시점 기준, D4)
export function seatLabel(id) {
  const p = parseSeatId(id);
  if (!p) return id;
  return `${p.col}분단 ${p.row}줄 ${p.side === 'L' ? '복도 쪽' : '운동장 쪽'}`;
}

export function studentLabel(s) {
  return `${s.number}번 ${s.name}`;
}

// 받침에 맞는 조사: josa('홍길동', '과/와') → '홍길동과', josa('이서', '이/가') → '이서가'
export function josa(word, pair) {
  const [withBatchim, without] = pair.split('/');
  const code = word.charCodeAt(word.length - 1) - 0xac00;
  const has = code >= 0 && code <= 11171 ? code % 28 !== 0 : false;
  return word + (has ? withBatchim : without);
}

// 미리보기용 무작위 배치 (조건 미반영, 3단계에서 배치 엔진으로 대체)
export function randomAssignment(students, layout) {
  const empty = chooseEmptySeats(layout, students.length);
  const seats = shuffle(enabledSeats(layout).filter((s) => !empty.has(s.id)));
  const order = shuffle(students);
  const assignment = {};
  order.forEach((s, i) => {
    if (i < seats.length) assignment[seats[i].id] = s.id;
  });
  return assignment;
}
