// 학생 명단 화면: 붙여넣기·파일로 한꺼번에 입력, 한 명씩 추가·수정·삭제, 보석 바꾸기
import { createStudent, fitLayout, growToFit, pruneMissingStudents, randomAssignment, seatUnseated, LIMITS } from './model.js';
import { GEMS, GEMS_BY_ID, ensureGems } from './gems.js';
import { gemSvg } from './board.js';
import { parseText, parseCsv, decodeText, rowsToStudents } from './roster.js';
import { readXlsx, isOldXls } from './xlsx.js';

const $ = (id) => document.getElementById(id);

// 받침이 있으면 '과', 없으면 '와' (홍길동과, 이서와)
function withAnd(name) {
  const code = name.charCodeAt(name.length - 1) - 0xac00;
  if (code < 0 || code > 11171) return '와';
  return code % 28 ? '과' : '와';
}

export function setupRoster({ getClass, onChange }) {
  const dialog = $('rosterDialog');
  let pending = null; // 읽어 들인 명단 (아직 반영 전)

  function open() {
    clearPreview();
    banner('');
    renderTable();
    dialog.showModal();
    if (!getClass().students.length) $('pasteBox').focus();
  }

  // ── 저장 안내 ─────────────────────────────────────────────

  // 저장하고 결과를 위쪽 초록 띠로 보여 줌. ids: 방금 저장된 학생 줄을 잠깐 표시
  function save(text, ids = [], { redraw = true } = {}) {
    const ok = onChange() !== false;
    if (redraw) renderTable(); // 표 칸을 고칠 때는 다시 그리지 않음 (Tab으로 다음 칸 이동이 끊기지 않게)
    banner(ok ? `✔ ${text}` : '⚠️ 저장하지 못했습니다. 브라우저 저장 공간이 가득 찼거나 막혀 있습니다.', !ok);
    for (const id of ids) {
      const tr = $('rosterBody').querySelector(`tr[data-id="${id}"]`);
      if (!tr) continue;
      tr.classList.add('just-saved');
      setTimeout(() => tr.classList.remove('just-saved'), 1500);
    }
    return ok;
  }

  function banner(text, warn = false) {
    const el = $('rosterSaved');
    el.hidden = !text;
    el.textContent = text;
    el.style.cssText = warn ? 'background:#FEF2F2;border-color:#FCA5A5;color:#991B1B' : '';
    el.classList.remove('flash');
    void el.offsetWidth;
    if (text) el.classList.add('flash');
  }

  // ── 한꺼번에 입력 ─────────────────────────────────────────

  function clearPreview() {
    pending = null;
    $('importPreview').hidden = true;
    $('importMsg').textContent = '';
  }

  function showPreview(result, source) {
    const box = $('importPreview');
    box.hidden = false;
    const msg = $('importMsg');
    const list = $('importList');
    list.replaceChildren();
    if (!result.students.length) {
      pending = null;
      msg.textContent = `${source}에서 학생 이름을 찾지 못했습니다. 한 줄에 한 명씩 "번호 이름" 또는 "이름"으로 넣어 주세요.`;
      msg.className = 'import-msg warn';
      $('importReplace').hidden = true;
      $('importAppend').hidden = true;
      $('importUnsaved').hidden = true;
      return;
    }
    pending = result.students;
    let text = `${source}에서 ${result.students.length}명을 읽었습니다.`;
    if (result.skipped) text += ` (이름이 아닌 줄 ${result.skipped}개는 건너뜀)`;
    if (result.students.length > LIMITS.students) text += ` 한 반 ${LIMITS.students}명을 넘으면 보석이 겹칠 수 있습니다.`;
    msg.textContent = text;
    msg.className = 'import-msg';
    $('importUnsaved').hidden = false;
    for (const s of result.students) {
      const li = document.createElement('li');
      li.textContent = `${s.number} ${s.name}${s.nickname ? ` (${s.nickname})` : ''}`;
      list.append(li);
    }
    const hasRoster = getClass().students.length > 0;
    $('importReplace').hidden = false;
    $('importReplace').textContent = hasRoster ? '💾 지금 명단을 이 명단으로 바꿔 저장' : `💾 이 명단 저장하기 (${result.students.length}명)`;
    $('importAppend').hidden = !hasRoster;
  }

  $('readPaste').addEventListener('click', () => {
    const text = $('pasteBox').value;
    if (!text.trim()) {
      $('pasteBox').focus();
      return;
    }
    showPreview(parseText(text), '붙여넣은 명단');
  });

  $('rosterFile').addEventListener('change', async (e) => {
    const file = e.target.files[0];
    e.target.value = '';
    if (!file) return;
    try {
      const buf = await file.arrayBuffer();
      let rows;
      if (/\.csv$/i.test(file.name)) rows = parseCsv(decodeText(buf));
      else if (isOldXls(buf)) {
        throw new Error('옛날 엑셀 형식(.xls)은 읽을 수 없습니다. 엑셀에서 [다른 이름으로 저장] → "Excel 통합 문서(.xlsx)"로 저장한 뒤 올려 주세요.');
      } else rows = await readXlsx(buf);
      showPreview(rowsToStudents(rows), `"${file.name}"`);
    } catch (err) {
      pending = null;
      $('importPreview').hidden = false;
      $('importList').replaceChildren();
      $('importReplace').hidden = true;
      $('importAppend').hidden = true;
      $('importUnsaved').hidden = true;
      $('importMsg').textContent = err.message || '파일을 읽지 못했습니다.';
      $('importMsg').className = 'import-msg warn';
    }
  });

  $('importReplace').addEventListener('click', () => {
    if (!pending) return;
    const c = getClass();
    if (c.students.length && !confirm(`지금 명단(${c.students.length}명)을 지우고 새 명단(${pending.length}명)으로 바꿀까요?\n자리도 새 명단의 학생 수에 맞춰 다시 만듭니다.`)) return;
    c.students = pending.map((s) => Object.assign(createStudent(s.number, s.name, s.nickname), { gender: s.gender }));
    ensureGems(c.students);
    pruneMissingStudents(c);
    fitLayout(c.layout, c.students.length);
    c.current = { assignment: randomAssignment(c.students, c.layout) };
    $('pasteBox').value = '';
    clearPreview();
    save(`학생 ${c.students.length}명을 저장했습니다. 아래 [2 저장된 명단]에서 이름을 확인하세요.`);
    $('rosterCount').scrollIntoView({ block: 'start', behavior: 'smooth' });
  });

  $('importAppend').addEventListener('click', () => {
    if (!pending) return;
    const c = getClass();
    const added = pending.map((s) => Object.assign(createStudent(s.number, s.name, s.nickname), { gender: s.gender }));
    c.students.push(...added);
    ensureGems(c.students);
    growToFit(c.layout, c.students.length);
    seatUnseated(c);
    $('pasteBox').value = '';
    clearPreview();
    save(`${added.length}명을 추가해 저장했습니다 (모두 ${c.students.length}명).`, added.map((s) => s.id));
  });

  $('importCancel').addEventListener('click', clearPreview);

  // ── 지금 명단 표 ──────────────────────────────────────────

  function renderTable() {
    const c = getClass();
    $('rosterTitle').textContent = `학생 명단 · ${c.name}`;
    $('rosterCount').textContent = `${c.students.length}명`;
    const body = $('rosterBody');
    body.replaceChildren();
    const sorted = [...c.students].sort((a, b) => a.number - b.number || a.name.localeCompare(b.name, 'ko'));
    sorted.forEach((s, i) => {
      const tr = document.createElement('tr');
      tr.dataset.id = s.id;
      tr.innerHTML = `
        <td><input class="num" type="number" min="1" max="999" data-field="number" aria-label="번호"></td>
        <td><input type="text" maxlength="20" data-field="name" aria-label="이름"></td>
        <td><input type="text" maxlength="20" data-field="nickname" aria-label="닉네임" placeholder="없음"></td>
        <td><button type="button" class="gem-btn" data-action="gem" title="보석 바꾸기">${gemSvg(s.gemId, `r${i}`)}</button></td>
        <td><button type="button" class="del-btn" data-action="delete" title="명단에서 빼기">✕</button></td>`;
      tr.querySelector('[data-field="number"]').value = s.number;
      tr.querySelector('[data-field="name"]').value = s.name;
      tr.querySelector('[data-field="nickname"]').value = s.nickname;
      tr.querySelector('.gem-btn').setAttribute('aria-label', `보석 바꾸기: ${GEMS_BY_ID.get(s.gemId)?.name ?? ''}`);
      body.append(tr);
    });
    $('rosterEmpty').hidden = c.students.length > 0;
    $('newNumber').value = String(Math.max(0, ...c.students.map((s) => s.number)) + 1);
  }

  const findStudent = (id) => getClass().students.find((s) => s.id === id);

  $('rosterBody').addEventListener('change', (e) => {
    const input = e.target.closest('input[data-field]');
    if (!input) return;
    const s = findStudent(input.closest('tr').dataset.id);
    const v = input.value.trim();
    if (input.dataset.field === 'name') {
      if (!v) { input.value = s.name; return; } // 이름은 비울 수 없음
      s.name = v;
    } else if (input.dataset.field === 'nickname') {
      s.nickname = v;
    } else if (input.dataset.field === 'number') {
      const n = parseInt(v, 10);
      if (!(n >= 1)) { input.value = s.number; return; }
      s.number = n;
    }
    const what = { name: '이름을', nickname: '닉네임을', number: '번호를' }[input.dataset.field];
    save(`${s.number}번 ${s.name} 학생의 ${what} 저장했습니다.`, [s.id], { redraw: false });
  });

  $('rosterBody').addEventListener('click', (e) => {
    const btn = e.target.closest('button[data-action]');
    if (!btn) return;
    const s = findStudent(btn.closest('tr').dataset.id);
    if (btn.dataset.action === 'delete') {
      if (!confirm(`${s.number}번 ${s.name} 학생을 명단에서 뺄까요?`)) return;
      const c = getClass();
      c.students = c.students.filter((x) => x.id !== s.id);
      pruneMissingStudents(c);
      save(`${s.number}번 ${s.name} 학생을 명단에서 빼고 저장했습니다 (모두 ${c.students.length}명).`);
    } else if (btn.dataset.action === 'gem') {
      openGemPicker(s);
    }
  });

  $('addStudentForm').addEventListener('submit', (e) => {
    e.preventDefault();
    const name = $('newName').value.trim();
    if (!name) { $('newName').focus(); return; }
    const c = getClass();
    const number = parseInt($('newNumber').value, 10) || Math.max(0, ...c.students.map((s) => s.number)) + 1;
    const added = createStudent(number, name, $('newNickname').value.trim());
    c.students.push(added);
    ensureGems(c.students);
    const grew = growToFit(c.layout, c.students.length);
    const left = seatUnseated(c);
    $('newName').value = '';
    $('newNickname').value = '';
    save(`${number}번 ${name} 학생을 추가해 저장했습니다 (모두 ${c.students.length}명).`, [added.id]);
    $('rosterNote').textContent = left
      ? `${name} 학생이 앉을 자리가 없습니다. 창을 닫고 분단 수를 늘리거나 비워 둔 자리를 되살려 주세요.`
      : grew ? '자리가 모자라 자리를 늘렸습니다. 교실 구조에서 바꿀 수 있습니다.' : '';
    $('newName').focus();
  });

  // ── 보석 고르기 (다른 학생의 보석을 고르면 서로 바꿈) ─────

  const picker = $('gemPicker');
  let pickFor = null;

  function openGemPicker(student) {
    pickFor = student;
    const owners = new Map(getClass().students.map((s) => [s.gemId, s]));
    $('gemPickerTitle').textContent = `${student.name} 학생의 보석`;
    const grid = $('gemPickerGrid');
    grid.replaceChildren();
    GEMS.forEach((g, i) => {
      const owner = owners.get(g.id);
      const b = document.createElement('button');
      b.type = 'button';
      b.className = 'gem-choice' + (g.id === student.gemId ? ' current' : '') + (owner && owner !== student ? ' taken' : '');
      b.dataset.gem = g.id;
      b.innerHTML = `<span class="gem-circle">${gemSvg(g.id, `p${i}`)}</span>`;
      const label = document.createElement('span');
      label.textContent = g.name;
      const who = document.createElement('small');
      who.textContent = owner && owner !== student ? `${owner.name}${withAnd(owner.name)} 바꾸기` : g.id === student.gemId ? '지금 보석' : '';
      b.append(label, who);
      grid.append(b);
    });
    picker.showModal();
  }

  $('gemPickerGrid').addEventListener('click', (e) => {
    const b = e.target.closest('button[data-gem]');
    if (!b || !pickFor) return;
    const gem = b.dataset.gem;
    const other = getClass().students.find((s) => s.gemId === gem && s !== pickFor);
    if (other) other.gemId = pickFor.gemId;
    pickFor.gemId = gem;
    picker.close();
    save(`${pickFor.name} 학생의 보석을 바꿔 저장했습니다.`, [pickFor.id]);
  });
  $('gemPickerClose').addEventListener('click', () => picker.close());

  // 저장하지 않은 내용이 있으면 닫기 전에 물어봄 (완료 버튼, Esc 모두)
  function unsavedWork() {
    if (pending) return `확인한 명단(${pending.length}명)을 아직 저장하지 않았습니다.`;
    if ($('pasteBox').value.trim()) return '붙여넣은 명단을 아직 확인·저장하지 않았습니다.';
    if ($('newName').value.trim()) return `"${$('newName').value.trim()}" 학생을 아직 추가하지 않았습니다.`;
    return '';
  }
  function tryClose() {
    const left = unsavedWork();
    if (left && !confirm(`${left}\n저장하지 않고 닫을까요?`)) return;
    $('pasteBox').value = '';
    $('newName').value = '';
    clearPreview();
    dialog.close();
  }
  $('rosterClose').addEventListener('click', tryClose);
  dialog.addEventListener('cancel', (e) => {
    e.preventDefault();
    tryClose();
  });

  return { open };
}
