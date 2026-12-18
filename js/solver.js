// 자동 배치 엔진 (PRD 6장)
//  1) 고정 자리를 먼저 채우고
//  2) 선택지가 가장 적은 학생부터 무작위로 자리를 시도하며
//  3) 분리·지난번 짝 조건을 어기면 되돌아감(백트래킹)
// 남는 자리는 D2 규칙(책상째, 기본 맨 뒷줄부터)으로 먼저 정한 뒤 학생을 앉힘.
// 이 파일의 결과(조건, 이유 문구)는 준비 모드에서만 화면에 나옴. 교실 모드에는 배치 결과만 넘김 (D5)
import { chooseEmptySeats, enabledSeats, josa, parseSeatId, seatLabel, shuffle, studentLabel } from './model.js';

const deskKey = (id) => {
  const p = parseSeatId(id);
  return `${p.col}-${p.row}`;
};
const sameDesk = (a, b) => deskKey(a) === deskKey(b);
// 앞·뒤(같은 분단 ±1줄), 옆(같은 줄 ±1분단) 책상. 대각선 제외 (D3)
const nearDesk = (a, b) => {
  const p = parseSeatId(a);
  const q = parseSeatId(b);
  return (p.col === q.col && Math.abs(p.row - q.row) === 1) || (p.row === q.row && Math.abs(p.col - q.col) === 1);
};

// 기록의 짝: studentId → studentId. idx를 안 주면 가장 최근 기록
export function lastPartners(cls, idx = cls.history.length - 1) {
  const last = cls.history[idx];
  const map = new Map();
  if (!last) return map;
  const bySeat = last.assignment;
  for (const [seat, sid] of Object.entries(bySeat)) {
    const p = parseSeatId(seat);
    if (!p) continue;
    const other = bySeat[`c${p.col}-r${p.row}-${p.side === 'L' ? 'R' : 'L'}`];
    if (other) map.set(sid, other);
  }
  return map;
}

// 학생마다 피해야 할 학생 목록 { id, near } (near: 옆 책상까지 떨어뜨리기)
function avoidMap(cls, { useLast = true, useNear = true, skipPair = -1, lastIdx } = {}) {
  const ids = new Set(cls.students.map((s) => s.id));
  const map = new Map(cls.students.map((s) => [s.id, []]));
  const add = (a, b, near) => {
    if (!ids.has(a) || !ids.has(b)) return;
    map.get(a).push({ id: b, near });
    map.get(b).push({ id: a, near });
  };
  cls.rules.separate.forEach(([a, b], i) => {
    if (i !== skipPair) add(a, b, useNear && cls.rules.separateNeighbors);
  });
  if (useLast && cls.rules.avoidLastPartner) {
    for (const [a, b] of lastPartners(cls, lastIdx)) if (a < b) add(a, b, false);
  }
  return map;
}

const clash = (seatA, seatB, near) => sameDesk(seatA, seatB) || (near && nearDesk(seatA, seatB));

// ── 빠른 점검: 백트래킹 없이 바로 알 수 있는 문제 ─────────────

export function precheck(cls) {
  const reasons = [];
  const name = new Map(cls.students.map((s) => [s.id, studentLabel(s)]));
  const seats = enabledSeats(cls.layout);
  const seatIds = new Set(seats.map((s) => s.id));
  const n = cls.students.length;
  if (n > seats.length) reasons.push(`학생(${n}명)이 사용 가능한 자리(${seats.length}석)보다 많습니다.`);

  const fixedBySeat = new Map();
  for (const f of cls.rules.fixed) {
    if (!name.has(f.studentId)) continue;
    if (!seatIds.has(f.seat)) reasons.push(`${name.get(f.studentId)}의 고정 자리(${seatLabel(f.seat)})가 없거나 비워 둔 자리입니다.`);
    if (fixedBySeat.has(f.seat)) reasons.push(`${josa(name.get(fixedBySeat.get(f.seat)), '과/와')} ${josa(name.get(f.studentId), '이/가')} 같은 자리(${seatLabel(f.seat)})에 고정되어 있습니다.`);
    fixedBySeat.set(f.seat, f.studentId);
  }
  const fixedOf = new Map(cls.rules.fixed.filter((f) => name.has(f.studentId)).map((f) => [f.studentId, f.seat]));

  // 앞쪽 N줄: N 이하 조건 학생 수 > N줄 안 자리 수
  const fronts = cls.rules.frontRows.filter((f) => name.has(f.studentId));
  for (const N of [...new Set(fronts.map((f) => f.maxRow))].sort((a, b) => a - b)) {
    const need = fronts.filter((f) => f.maxRow <= N).length;
    // 고정 학생이 차지한 앞쪽 자리는 뺌
    const have = seats.filter((s) => s.row <= N && !fixedBySeat.has(s.id)).length;
    const taken = seats.filter((s) => s.row <= N).length - have;
    if (need > have) reasons.push(`앞쪽 ${N}줄 안에 앉아야 하는 학생이 ${need}명인데, 그 안의 자리는 ${have}석뿐입니다${taken ? ` (고정 자리 ${taken}석 제외)` : ''}.`);
  }
  for (const f of fronts) {
    const seat = fixedOf.get(f.studentId);
    if (seat && parseSeatId(seat).row > f.maxRow) {
      reasons.push(`${josa(name.get(f.studentId), '은/는')} ${seatLabel(seat)}에 고정되어 있어 앞쪽 ${f.maxRow}줄 조건을 지킬 수 없습니다.`);
    }
  }

  // 고정 자리끼리 분리·지난번 짝 조건 위반
  const avoid = avoidMap(cls);
  for (const [a, list] of avoid) {
    for (const { id: b, near } of list) {
      if (a >= b) continue;
      const sa = fixedOf.get(a);
      const sb = fixedOf.get(b);
      if (sa && sb && clash(sa, sb, near)) {
        reasons.push(`${josa(name.get(a), '과/와')} ${josa(name.get(b), '은/는')} 떨어져 앉아야 하는데 둘 다 가까운 자리에 고정되어 있습니다.`);
      }
    }
  }
  return reasons;
}

// ── 백트래킹 탐색 ───────────────────────────────────────────

function search(cls, seatIds, avoid, deadline) {
  const students = cls.students;
  const fixedOf = new Map(cls.rules.fixed.map((f) => [f.studentId, f.seat]));
  const frontOf = new Map(cls.rules.frontRows.map((f) => [f.studentId, f.maxRow]));
  const rowOf = new Map(seatIds.map((id) => [id, parseSeatId(id).row]));

  // 학생마다 앉을 수 있는 자리 (고정, 앞쪽 N줄 반영)
  const domain = new Map();
  for (const s of students) {
    let d = seatIds;
    if (fixedOf.has(s.id)) d = seatIds.includes(fixedOf.get(s.id)) ? [fixedOf.get(s.id)] : [];
    else if (frontOf.has(s.id)) d = seatIds.filter((id) => rowOf.get(id) <= frontOf.get(s.id));
    domain.set(s.id, d);
  }

  const seatOf = new Map(); // studentId → seatId
  const taken = new Set();
  let nodes = 0;
  let timedOut = false;

  const ok = (sid, seat) => {
    if (taken.has(seat)) return false;
    for (const { id, near } of avoid.get(sid)) {
      const other = seatOf.get(id);
      if (other && clash(seat, other, near)) return false;
    }
    return true;
  };

  const unplaced = new Set(students.map((s) => s.id));

  function step() {
    if (!unplaced.size) return true;
    if ((++nodes & 255) === 0 && performance.now() > deadline) {
      timedOut = true;
      return false;
    }
    // 선택지가 가장 적은 학생 (같으면 무작위)
    let best = null;
    let bestOpts = null;
    for (const sid of shuffle([...unplaced])) {
      const opts = domain.get(sid).filter((seat) => ok(sid, seat));
      if (!opts.length) return false;
      if (!best || opts.length < bestOpts.length) {
        best = sid;
        bestOpts = opts;
        if (opts.length === 1) break;
      }
    }
    unplaced.delete(best);
    for (const seat of shuffle(bestOpts)) {
      seatOf.set(best, seat);
      taken.add(seat);
      if (step()) return true;
      seatOf.delete(best);
      taken.delete(seat);
      if (timedOut) break;
    }
    unplaced.add(best);
    return false;
  }

  if (!step()) return null;
  const assignment = {};
  for (const [sid, seat] of seatOf) assignment[seat] = sid;
  return assignment;
}

function trySolve(cls, avoid, deadline) {
  const keep = new Set(cls.rules.fixed.map((f) => f.seat));
  const all = enabledSeats(cls.layout).map((s) => s.id);
  // 남는 자리 정하는 방식을 바꿔 가며 여러 번 시도 (맨 뒷줄이 막히면 다른 곳)
  const modes = [cls.layout.emptyAt ?? 'back', 'back', 'random', 'random', 'random', 'random'];
  for (let i = 0; performance.now() < deadline; i++) {
    const empty = chooseEmptySeats(cls.layout, cls.students.length, { keep, mode: modes[Math.min(i, modes.length - 1)] });
    const seats = all.filter((id) => !empty.has(id));
    const slice = Math.min(deadline, performance.now() + 150);
    const result = search(cls, seats, avoid, slice);
    if (result) return result;
    if (cls.students.length >= all.length && i > 0) {
      // 남는 자리가 없으면 다시 시도해도 같은 자리이므로 남은 시간 동안 한 번 더 깊게
      return search(cls, seats, avoid, deadline);
    }
  }
  return null;
}

// 자동 배치. 성공: { ok: true, assignment }, 실패: { ok: false, reasons }
export function solve(cls, { timeLimit = 800 } = {}) {
  if (!cls.students.length) return { ok: false, reasons: ['학생 명단이 없습니다.'] };
  const pre = precheck(cls);
  if (pre.length) return { ok: false, reasons: pre };
  const assignment = trySolve(cls, avoidMap(cls), performance.now() + timeLimit);
  if (assignment) return { ok: true, assignment };
  return { ok: false, reasons: diagnose(cls) };
}

// 미리 점검 (R-5): 여러 번 풀어 보고, 실패하면 원인을 찾음
export function check(cls) {
  const r = solve(cls, { timeLimit: 1500 });
  return r.ok ? { ok: true } : r;
}

// 조건을 하나씩 빼 보며 어떤 조건이 걸림돌인지 찾음
function diagnose(cls) {
  const name = new Map(cls.students.map((s) => [s.id, studentLabel(s)]));
  const quick = (opts) => !!trySolve(cls, avoidMap(cls, opts), performance.now() + 120);
  const found = [];
  if (cls.rules.avoidLastPartner && lastPartners(cls).size && quick({ useLast: false })) {
    found.push('"지난번 짝 피하기"를 끄면 배치할 수 있습니다.');
  }
  if (cls.rules.separateNeighbors && quick({ useNear: false })) {
    found.push('분리 조건의 "앞뒤·옆 책상까지 떨어뜨리기"를 끄면 배치할 수 있습니다.');
  }
  cls.rules.separate.forEach(([a, b], i) => {
    if (found.length < 3 && quick({ skipPair: i })) found.push(`${name.get(a)} ↔ ${name.get(b)} 분리 조건을 빼면 배치할 수 있습니다.`);
  });
  if (!found.length) found.push('분리·앞자리·고정 조건이 서로 너무 많이 겹칩니다. 조건을 줄이거나 직접 배치해 주세요.');
  return ['조건을 모두 만족하는 배치가 없습니다.', ...found];
}

// 지금 배치에서 조건을 어긴 곳 (A-4, 준비 모드 전용). seatId → [이유]
export function violations(cls) {
  const a = cls.current?.assignment ?? {};
  const seatOf = new Map(Object.entries(a).map(([seat, sid]) => [sid, seat]));
  const name = new Map(cls.students.map((s) => [s.id, studentLabel(s)]));
  const out = new Map();
  const add = (seat, text) => {
    if (!seat) return;
    if (!out.has(seat)) out.set(seat, []);
    out.get(seat).push(text);
  };
  for (const f of cls.rules.fixed) {
    const seat = seatOf.get(f.studentId);
    if (seat && seat !== f.seat) add(seat, `고정 자리(${seatLabel(f.seat)})가 아닙니다.`);
  }
  for (const f of cls.rules.frontRows) {
    const seat = seatOf.get(f.studentId);
    if (seat && parseSeatId(seat).row > f.maxRow) add(seat, `앞쪽 ${f.maxRow}줄 안에 앉아야 합니다.`);
  }
  // 이 배치를 만들 때의 직전 기록과 비교 (만든 뒤 확정하거나 손으로 고쳐도 기준은 그대로)
  const lastIdx = (cls.current?.base ?? cls.history.length) - 1;
  const lp = lastPartners(cls, lastIdx);
  for (const [x, list] of avoidMap(cls, { lastIdx })) {
    for (const { id: y, near } of list) {
      const sx = seatOf.get(x);
      const sy = seatOf.get(y);
      if (sx && sy && clash(sx, sy, near)) {
        const last = lp.get(x) === y && sameDesk(sx, sy);
        add(sx, last ? `${josa(name.get(y), '과/와')} 지난번에도 짝이었습니다.` : `${josa(name.get(y), '과/와')} 떨어져 앉아야 합니다.`);
      }
    }
  }
  return out;
}
