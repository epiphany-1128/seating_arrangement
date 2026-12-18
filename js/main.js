// 준비 모드 미리보기: 반 관리, 교실 구조, 배치도, 보석. 바뀔 때마다 자동 저장.
import {
  LIMITS, activeClass, columnRows, createClass, createState, enabledSeats, fitLayout, fixDuplicateIds,
  normalizeLayout, randomAssignment, randomInt, setAllRows, setColumnRows, setColumns, studentLabel,
} from './model.js';
import { loadState, saveNow, saveState } from './storage.js';
import { GEMS, ensureGems } from './gems.js';
import { renderBoard, gemSvg } from './board.js';
import { exportPng } from './export.js';
import { setupRoster } from './roster-ui.js';
import { setupRules } from './rules-ui.js';
import { solve, check, violations } from './solver.js';
import { setupDrag } from './drag.js';
import { setupClassroom } from './classroom.js';
import { classroomScene, chalk } from './scene.js';

const $ = (id) => document.getElementById(id);

function newClass(name) {
  const c = createClass(name, []);
  c.current = { assignment: {} };
  return c;
}

let state = loadState();
if (!state) {
  state = createState(newClass('우리 반'));
} else {
  // 없어진 보석(예: 삼각·마키즈)을 가진 학생은 남은 보석 중 하나로 바꿈. 나머지 학생의 보석은 그대로
  for (const c of state.classes) {
    fixDuplicateIds(c);
    ensureGems(c.students);
  }
}
saveState(state);
const cls = () => activeClass(state);

let editing = false; // 자리 비우기 편집 중인지
// 배치도(학생 이름)를 펼쳐 보는 중인지. 기본은 교실 그림으로 가림. 새로 열면 다시 가려짐
let boardShown = false;
let notice = '';      // 잠깐 보여 줄 안내

function fillSelect(sel, from, to) {
  for (let i = from; i <= to; i++) sel.add(new Option(String(i), String(i)));
}
fillSelect($('columns'), ...LIMITS.columns);
fillSelect($('allRows'), ...LIMITS.rows);

// ── 화면 갱신 ──────────────────────────────────────────────

function syncControls() {
  const c = cls();
  const sel = $('classSelect');
  sel.replaceChildren(...state.classes.map((k) => new Option(k.name, k.id)));
  sel.value = c.id;
  $('deleteClass').disabled = state.classes.length <= 1;

  $('studentSummary').textContent = c.students.length ? `학생 ${c.students.length}명 · ✔ 저장됨` : '아직 명단이 없습니다';
  $('columns').value = String(c.layout.columns);
  $('firstColumnSide').value = c.layout.firstColumnSide;
  $('emptyAt').value = c.layout.emptyAt ?? 'back';

  const rows = c.layout.columnRows;
  $('allRows').value = rows.every((r) => r === rows[0]) ? String(rows[0]) : '';

  // 분단별 줄 수: 화면 순서와 같게 (교사 시점 기준 복도 쪽이 왼쪽)
  const box = $('columnRows');
  box.replaceChildren();
  for (let i = 1; i <= c.layout.columns; i++) {
    const label = document.createElement('label');
    label.className = 'col-row';
    const s = document.createElement('select');
    fillSelect(s, ...LIMITS.rows);
    s.value = String(columnRows(c.layout, i));
    s.dataset.col = String(i);
    label.append(`${i}분단`, s);
    box.append(label);
  }

  $('viewToggle').textContent = c.design.viewMode === 'teacher' ? '👀 교사 시점 → 학생 시점' : '👀 학생 시점 → 교사 시점';
  $('editSeats').textContent = editing ? '✔ 비우기 끝내기' : '자리 비우기';
  $('editSeats').setAttribute('aria-pressed', String(editing));
  $('editSeats').classList.toggle('active', editing);
}

function updateSeatInfo() {
  const c = cls();
  const seats = enabledSeats(c.layout).length;
  const off = c.layout.disabledSeats.length;
  const n = c.students.length;
  const lines = [`학생 ${n}명 / 사용 가능한 자리 ${seats}석` + (off ? ` (비워 둔 자리 ${off}석)` : '')];
  let warn = false;
  if (!n) {
    lines.push('[명단 입력·편집]에서 학생 명단을 먼저 입력해 주세요.');
  } else if (n > seats) {
    lines.push(`자리가 ${n - seats}석 부족합니다. [학생 수에 맞추기]를 누르거나 줄을 늘려 주세요.`);
    warn = true;
  } else if (n < seats) {
    const extra = seats - n;
    lines.push(extra % 2
      ? `남는 ${extra}석은 무작위로 비워집니다. 홀수라 한 명은 혼자 앉습니다.`
      : `남는 ${extra}석은 ${(c.layout.emptyAt ?? 'back') === 'back' ? '맨 뒷줄 책상부터' : '아무 곳이나'} 책상째 비워져 모두 짝과 앉습니다.`);
  } else {
    lines.push('학생 수와 자리 수가 딱 맞습니다.');
  }
  if (editing) lines.unshift('✋ 비워 둘 자리를 누르세요. 다시 누르면 되살아납니다.');
  if (notice) {
    lines.unshift(notice);
    warn = true;
  }
  const el = $('seatInfo');
  el.replaceChildren(...lines.map((t) => Object.assign(document.createElement('span'), { textContent: t })));
  el.classList.toggle('warn', warn);
}

function rulesSummary(c) {
  const r = c.rules;
  const parts = [];
  if (r.separate.length) parts.push(`분리 ${r.separate.length}`);
  if (r.fixed.length) parts.push(`고정 ${r.fixed.length}`);
  if (r.frontRows.length) parts.push(`앞자리 ${r.frontRows.length}`);
  if (r.avoidLastPartner) parts.push('지난번 짝 피하기');
  return parts.length ? parts.join(' · ') : '조건 없음';
}

function renderTray(c) {
  const seated = new Set(Object.values(c.current?.assignment ?? {}));
  const waiting = c.students.filter((s) => !seated.has(s.id)).sort((a, b) => a.number - b.number);
  $('tray').hidden = !waiting.length;
  $('board').classList.toggle('placing', waiting.length > 0);
  $('trayCount').textContent = `${waiting.length}명`;
  $('trayList').replaceChildren(...waiting.map((s, i) => {
    const b = document.createElement('button');
    b.type = 'button';
    b.className = 'chip';
    b.dataset.student = s.id;
    b.innerHTML = `<span class="chip-gem">${gemSvg(s.gemId, `t${i}`)}</span>`;
    b.append(studentLabel(s));
    return b;
  }));
}

function render() {
  const c = cls();
  syncControls();
  updateSeatInfo();
  $('rulesSummary').textContent = rulesSummary(c);
  $('undo').disabled = !undoStack.some((u) => u.classId === c.id);
  $('board').classList.toggle('editing', editing);
  renderTray(c);
  // 학생이 있어도 기본은 교실 그림으로 배치도를 가림 (전자칠판에 띄워도 이름이 보이지 않게)
  if (c.students.length && !editing && !boardShown) {
    $('tray').hidden = true;
    $('board').classList.remove('placing');
    $('board').innerHTML = `
      <div class="welcome">
        <svg class="welcome-scene" viewBox="0 0 1200 630" role="button" tabindex="0" aria-label="배치도 보기" data-show-board>
          ${classroomScene({
            p: 'w',
            board: chalk('교실 자리 뽑기', 200, 108, '#F7FBF6', 'letter-spacing="6"')
              + chalk('누구랑 짝이 될까?', 290, 50, '#FDE68A'),
          })}
        </svg>
        <button type="button" class="welcome-btn ghost-btn" data-show-board>👀 배치도 보기 <small>(학생 이름이 보여요)</small></button>
      </div>`;
    return;
  }
  // 명단이 없으면 배치도 대신 교실 그림 첫 화면 (그림이나 버튼을 누르면 명단 입력)
  if (!c.students.length && !editing) {
    $('board').innerHTML = `
      <div class="welcome">
        <svg class="welcome-scene" viewBox="0 0 1200 630" role="button" tabindex="0" aria-label="학생 명단 입력하기" data-open-roster>
          ${classroomScene({
            p: 'w',
            board: chalk('교실 자리 뽑기', 170, 108, '#F7FBF6', 'letter-spacing="6"')
              + chalk('학생들 이름을 입력하세요', 285, 58, '#FDE68A'),
          })}
        </svg>
        <button type="button" class="primary welcome-btn" data-open-roster>✏️ 학생 이름 입력하기</button>
      </div>`;
    return;
  }
  const warnings = editing ? null : violations(c);
  renderBoard($('board'), c, { mode: editing ? 'edit' : 'prep', prefix: 'b', warnings });
  if (c.students.length && !editing) {
    const hide = document.createElement('button');
    hide.type = 'button';
    hide.className = 'hide-board';
    hide.dataset.hideBoard = '';
    hide.textContent = '🙈 숨기기';
    $('board').append(hide);
  }
}

// 배치도를 펼치거나 가림
function setBoardShown(v) {
  if (boardShown === v) return;
  boardShown = v;
  render();
}

// ── 배치하기: 자동 배치, 점검, 직접 배치, 되돌리기, 확정 ─────────

const undoStack = []; // { classId, assignment }

function pushUndo() {
  const c = cls();
  undoStack.push({ classId: c.id, current: { ...c.current, assignment: { ...(c.current?.assignment ?? {}) } } });
  if (undoStack.length > 50) undoStack.shift();
}

function undo() {
  const c = cls();
  for (let i = undoStack.length - 1; i >= 0; i--) {
    if (undoStack[i].classId !== c.id) continue;
    c.current = undoStack.splice(i, 1)[0].current;
    saveState(state);
    showResult('', []);
    render();
    return;
  }
}

function showResult(kind, lines) {
  const box = $('arrangeResult');
  box.hidden = !lines.length;
  box.className = `arrange-result ${kind}`;
  box.replaceChildren(...lines.map((t) => Object.assign(document.createElement('p'), { textContent: t })));
}

// 조건을 반영해 자동 배치. 실패하면 지금 배치를 그대로 두고 이유를 보여 줌
function autoArrange({ quiet = false } = {}) {
  const c = cls();
  if (!c.students.length) return;
  const r = solve(c);
  if (r.ok) {
    pushUndo();
    c.current = { assignment: r.assignment, base: c.history.length };
    if (!quiet) showResult('ok', ['자동 배치를 마쳤습니다. 끌어다 놓아 고칠 수 있습니다.']);
  } else {
    showResult('fail', [...r.reasons, '→ 조건을 고치거나, 학생을 끌어다 놓아 직접 배치해 주세요.']);
  }
  saveState(state);
  render();
  return r.ok;
}

// 교실 구조가 바뀌면 다시 배치 (조건을 만족할 수 없으면 일단 무작위로 앉히고 위반을 표시)
function rearrangeAfterLayout() {
  const c = cls();
  const r = solve(c);
  c.current = { assignment: r.ok ? r.assignment : randomAssignment(c.students, c.layout), base: c.history.length };
  if (!r.ok && c.students.length) showResult('fail', [...r.reasons, '→ 일단 조건 없이 배치했습니다. ⚠️ 표시를 확인해 주세요.']);
  else showResult('', []);
}

$('autoArrange').addEventListener('click', () => { boardShown = true; autoArrange(); });
$('checkRules').addEventListener('click', () => {
  const r = check(cls());
  showResult(r.ok ? 'ok' : 'fail', r.ok
    ? ['✔ 모든 조건을 만족하는 배치가 가능합니다. 교실에서 안심하고 뽑으세요.']
    : [...r.reasons]);
});
$('clearArrange').addEventListener('click', () => {
  const c = cls();
  if (!c.students.length) return;
  boardShown = true;
  pushUndo();
  c.current = { assignment: {}, base: c.history.length };
  saveState(state);
  showResult('ok', ['모든 학생을 자리에서 뺐습니다. 아래 "자리 없는 학생"에서 끌어다 자리에 놓으세요.']);
  render();
});
$('undo').addEventListener('click', () => { boardShown = true; undo(); });
document.addEventListener('keydown', (e) => {
  if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'z' && $('stage').hidden && $('cover').hidden && !e.target.closest('input, textarea, select') && !document.querySelector('dialog[open]')) {
    e.preventDefault();
    boardShown = true;
    undo();
  }
});
function recordCurrent() {
  const c = cls();
  c.history.push({ date: new Date().toISOString(), assignment: { ...c.current.assignment } });
  saveState(state);
}

$('confirmArrange').addEventListener('click', () => {
  const c = cls();
  const a = c.current?.assignment ?? {};
  if (!Object.keys(a).length) return showResult('fail', ['배치된 학생이 없습니다.']);
  recordCurrent();
  const waiting = c.students.length - Object.keys(a).length;
  showResult('ok', [`기록에 저장했습니다 (기록 ${c.history.length}개).`, '다음 배치부터 이 배치의 짝을 피합니다.',
    ...(waiting ? [`자리가 없는 학생 ${waiting}명은 기록에 들어가지 않았습니다.`] : [])]);
  render();
});

// 끌어다 놓기
setupDrag({
  board: $('board'),
  tray: $('tray'),
  enabled: () => !editing,
  labelOf: (src) => {
    const c = cls();
    const id = src.student ?? c.current?.assignment?.[src.seat];
    const s = c.students.find((x) => x.id === id);
    return s ? studentLabel(s) : '';
  },
  onDrop: (from, to) => {
    const c = cls();
    if (!from || !to) return render();
    const a = (c.current ??= { assignment: {} }).assignment;
    pushUndo();
    if (from.seat && to.seat) {
      // 자리 ↔ 자리: 바꾸기 (빈자리면 옮기기)
      const moving = a[from.seat];
      const other = a[to.seat];
      a[to.seat] = moving;
      if (other) a[from.seat] = other;
      else delete a[from.seat];
    } else if (from.seat && to.tray) {
      delete a[from.seat];
    } else if (from.student && to.seat) {
      // 자리 없는 학생 → 자리 (앉아 있던 학생은 자리 없는 학생으로)
      a[to.seat] = from.student;
    }
    saveState(state);
    showResult('', []);
    render();
  },
});

const rules = setupRules({
  getClass: cls,
  onChange: () => {
    saveState(state);
    render();
  },
});
$('openRules').addEventListener('click', () => rules.open());

const roster = setupRoster({
  getClass: cls,
  // 명단은 바로 저장 (저장됐다고 알려 주므로 미루지 않음). 저장 성공 여부를 돌려줌
  onChange: () => {
    const ok = saveNow(state);
    notice = '';
    render();
    return ok;
  },
});
$('openRoster').addEventListener('click', () => roster.open());
$('board').addEventListener('click', (e) => {
  if (e.target.closest('[data-open-roster]')) roster.open();
  if (e.target.closest('[data-show-board]')) setBoardShown(true);
  if (e.target.closest('[data-hide-board]')) setBoardShown(false);
});
// 첫 화면 그림에 키보드로 가서 Enter/Space를 눌러도 명단 입력이 열림
$('board').addEventListener('keydown', (e) => {
  if ((e.key === 'Enter' || e.key === ' ') && e.target.matches?.('svg.welcome-scene')) {
    e.preventDefault();
    if (e.target.matches('[data-show-board]')) setBoardShown(true);
    else roster.open();
  }
});

function changed({ reshuffle = false } = {}) {
  const c = cls();
  normalizeLayout(c.layout);
  if (reshuffle) {
    pushUndo();
    rearrangeAfterLayout();
  }
  notice = '';
  saveState(state);
  render();
}

// ── 반 관리 ────────────────────────────────────────────────

$('classSelect').addEventListener('change', (e) => {
  state.activeClassId = e.target.value;
  editing = false;
  changed();
});

let dialogMode = 'add';
function openClassDialog(mode) {
  dialogMode = mode;
  const isAdd = mode === 'add';
  $('classDialogTitle').textContent = isAdd ? '새 반' : '반 이름 바꾸기';
  $('className').value = isAdd ? '' : cls().name;
  $('classDialogHint').hidden = !isAdd;
  $('classDialog').showModal();
  $('className').focus();
}
$('addClass').addEventListener('click', () => openClassDialog('add'));
$('renameClass').addEventListener('click', () => openClassDialog('rename'));
$('classCancel').addEventListener('click', () => $('classDialog').close());
$('classForm').addEventListener('submit', () => {
  const name = $('className').value.trim();
  if (!name) return;
  if (dialogMode === 'add') {
    const c = newClass(name);
    state.classes.push(c);
    state.activeClassId = c.id;
    editing = false;
    changed();
    roster.open(); // 새 반은 바로 명단 입력으로
    return;
  }
  cls().name = name;
  changed();
});

$('deleteClass').addEventListener('click', () => {
  if (state.classes.length <= 1) return;
  const c = cls();
  if (!confirm(`'${c.name}'을(를) 삭제할까요?\n이 반의 명단, 교실 구조, 기록이 모두 지워지고 되돌릴 수 없습니다.`)) return;
  state.classes = state.classes.filter((k) => k.id !== c.id);
  state.activeClassId = state.classes[0].id;
  editing = false;
  changed();
});

// ── 학생 수·교실 구조 ──────────────────────────────────────

$('columns').addEventListener('change', (e) => {
  setColumns(cls().layout, +e.target.value);
  changed({ reshuffle: true });
});
$('allRows').addEventListener('change', (e) => {
  if (!e.target.value) return;
  setAllRows(cls().layout, +e.target.value);
  changed({ reshuffle: true });
});
$('columnRows').addEventListener('change', (e) => {
  const col = e.target.dataset.col;
  if (!col) return;
  setColumnRows(cls().layout, +col, +e.target.value);
  changed({ reshuffle: true });
});
$('firstColumnSide').addEventListener('change', (e) => {
  cls().layout.firstColumnSide = e.target.value;
  changed();
});
$('emptyAt').addEventListener('change', (e) => {
  cls().layout.emptyAt = e.target.value;
  changed({ reshuffle: true });
});
$('fitLayout').addEventListener('click', () => {
  const c = cls();
  fitLayout(c.layout, c.students.length);
  changed({ reshuffle: true });
});
$('viewToggle').addEventListener('click', () => {
  const d = cls().design;
  d.viewMode = d.viewMode === 'teacher' ? 'student' : 'teacher';
  changed();
});

// ── 자리 비우기 ────────────────────────────────────────────

function toggleSeat(id) {
  const c = cls();
  const off = new Set(c.layout.disabledSeats);
  const assignment = (c.current ??= { assignment: {} }).assignment;
  notice = '';
  if (off.has(id)) {
    off.delete(id);
    // 자리가 모자라 못 앉은 학생이 있으면 되살린 자리에 앉힘
    const seated = new Set(Object.values(assignment));
    const waiting = c.students.filter((s) => !seated.has(s.id));
    if (waiting.length) assignment[id] = waiting[randomInt(waiting.length)].id;
  } else {
    const student = assignment[id];
    if (student) {
      const free = enabledSeats(c.layout).filter((s) => s.id !== id && !assignment[s.id]);
      if (!free.length) {
        notice = '옮겨 앉을 자리가 없어 비울 수 없습니다.';
        render();
        return;
      }
      assignment[free[randomInt(free.length)].id] = student;
    }
    delete assignment[id];
    off.add(id);
  }
  c.layout.disabledSeats = [...off];
  // 교사가 직접 누른 자리는 이제 교사가 정한 자리 (자동으로 되살리지 않음)
  c.layout.autoOff = (c.layout.autoOff ?? []).filter((s) => s !== id);
  saveState(state);
  render();
}

$('editSeats').addEventListener('click', () => {
  editing = !editing;
  boardShown = true;
  notice = '';
  render();
});
$('board').addEventListener('click', (e) => {
  if (!editing) return;
  const seat = e.target.closest('[data-seat]');
  if (seat) toggleSeat(seat.getAttribute('data-seat'));
});

// ── 이미지 저장·보석·전자칠판 ──────────────────────────────

$('savePng').addEventListener('click', async (e) => {
  const btn = e.currentTarget;
  btn.disabled = true;
  try {
    await exportPng(cls());
  } catch (err) {
    alert(err.message || '이미지를 저장하지 못했습니다.');
  } finally {
    btn.disabled = false;
  }
});

$('gallery').addEventListener('click', () => {
  const grid = $('gemGrid');
  if (!grid.childElementCount) {
    grid.innerHTML = GEMS.map((g, i) => `
      <div class="gem-card">
        <div class="gem-circle">${gemSvg(g.id, `g${i}`)}</div>
        <span>${g.name}</span>
      </div>`).join('');
  }
  $('gemDialog').showModal();
});
$('gemClose').addEventListener('click', () => $('gemDialog').close());

// 교실 모드: 자리 뽑기 → 3·2·1 → 학생 시점 공개
const classroom = setupClassroom({
  getClass: cls,
  onDrawn: (assignment) => {
    const c = cls();
    pushUndo();
    c.current = { assignment, base: c.history.length };
    saveState(state);
    showResult('', []);
    render(); // 뒤에 있는 준비 화면도 같은 자리로
  },
  onConfirm: () => {
    recordCurrent();
    showResult('ok', [`교실에서 뽑은 자리를 기록에 저장했습니다 (기록 ${cls().history.length}개).`]);
    render();
  },
});

$('classroomPreview').addEventListener('click', () => {
  const c = cls();
  if (!c.students.length) return roster.open();
  // 들어가기 전에 미리 점검 (D5): 교실에서 실패하거나 이유가 보이는 일이 없게
  const r = check(c);
  if (!r.ok) {
    showResult('fail', ['교실 모드에 들어가기 전에 조건을 고쳐 주세요.', ...r.reasons]);
    $('arrangeResult').scrollIntoView({ block: 'nearest' });
    return;
  }
  classroom.open();
});

// 글꼴이 늦게 로드되면 이름 칸 맞춤을 다시 계산
document.fonts?.ready.then(render);
render();

// ── 시작 화면: 열 때마다 교실 그림 먼저. 닫기 전까지 뒤쪽 화면은 누를 수도, Tab으로 갈 수도 없음 ──
const behindCover = [...document.body.children].filter((el) => el.id !== 'cover' && el.tagName !== 'SCRIPT');
behindCover.forEach((el) => { el.inert = true; });
$('coverScene').innerHTML = classroomScene({
  p: 'cv',
  board: chalk('교실 자리 뽑기', 170, 108, '#F7FBF6', 'letter-spacing="6"')
    + chalk('학생들 이름을 입력하세요', 285, 58, '#FDE68A'),
});
function closeCover() {
  if ($('cover').hidden) return;
  $('cover').hidden = true;
  behindCover.forEach((el) => { el.inert = false; });
  // 명단이 비어 있으면 바로 이름 입력으로
  if (!cls().students.length) roster.open();
}
$('coverStart').addEventListener('click', closeCover);
$('coverScene').addEventListener('click', closeCover);
$('coverStart').focus();

// 명단 창이 열려 있는 동안 뒤 배경을 교실 그림으로 덮음 (배치도의 학생 이름이 비치지 않게)
$('rosterBgScene').innerHTML = classroomScene({
  p: 'rb',
  board: chalk('교실 자리 뽑기', 170, 108, '#F7FBF6', 'letter-spacing="6"')
    + chalk('학생들 이름을 입력하세요', 285, 58, '#FDE68A'),
});
const syncRosterBg = () => { $('rosterBg').hidden = !$('rosterDialog').open; };
new MutationObserver(syncRosterBg).observe($('rosterDialog'), { attributes: true, attributeFilter: ['open'] });
syncRosterBg();
