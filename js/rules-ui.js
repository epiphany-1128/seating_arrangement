// 배치 조건 화면 (준비 모드 전용): 분리, 자리 고정, 앞쪽 N줄, 지난번 짝 피하기
// 이 화면의 내용은 교실 모드·이미지에 절대 나오지 않음 (D5)
import { enabledSeats, seatLabel, studentLabel } from './model.js';
import { lastPartners } from './solver.js';

const $ = (id) => document.getElementById(id);

export function setupRules({ getClass, onChange }) {
  const dialog = $('rulesDialog');

  const sorted = () => [...getClass().students].sort((a, b) => a.number - b.number);
  const label = (id) => {
    const s = getClass().students.find((x) => x.id === id);
    return s ? studentLabel(s) : '(명단에 없음)';
  };

  function fillStudents(select, placeholder) {
    select.replaceChildren(new Option(placeholder, ''), ...sorted().map((s) => new Option(studentLabel(s), s.id)));
  }

  function listItem(text, onRemove) {
    const li = document.createElement('li');
    const span = document.createElement('span');
    span.textContent = text;
    const del = document.createElement('button');
    del.type = 'button';
    del.className = 'del-btn';
    del.textContent = '✕';
    del.title = '조건 지우기';
    del.addEventListener('click', onRemove);
    li.append(span, del);
    return li;
  }

  function render() {
    const c = getClass();
    const r = c.rules;
    $('rulesTitle').textContent = `배치 조건 · ${c.name}`;

    // 분리
    $('sepList').replaceChildren(...r.separate.map(([a, b], i) => listItem(`${label(a)} ↔ ${label(b)}`, () => {
      r.separate.splice(i, 1);
      changed();
    })));
    $('sepEmpty').hidden = r.separate.length > 0;
    $('sepNeighbors').checked = r.separateNeighbors;
    fillStudents($('sepA'), '학생 선택');
    fillStudents($('sepB'), '학생 선택');

    // 자리 고정
    $('fixList').replaceChildren(...r.fixed.map((f, i) => listItem(`${label(f.studentId)} → ${seatLabel(f.seat)}`, () => {
      r.fixed.splice(i, 1);
      changed();
    })));
    $('fixEmpty').hidden = r.fixed.length > 0;
    fillStudents($('fixStudent'), '학생 선택');
    const seats = enabledSeats(c.layout).sort((a, b) => a.col - b.col || a.row - b.row || a.side.localeCompare(b.side));
    $('fixSeat').replaceChildren(new Option('자리 선택', ''), ...seats.map((s) => new Option(seatLabel(s.id), s.id)));

    // 앞쪽 N줄
    $('frontList').replaceChildren(...r.frontRows.map((f, i) => listItem(`${label(f.studentId)} → 앞쪽 ${f.maxRow}줄 안`, () => {
      r.frontRows.splice(i, 1);
      changed();
    })));
    $('frontEmpty').hidden = r.frontRows.length > 0;
    fillStudents($('frontStudent'), '학생 선택');
    $('frontRowsN').replaceChildren(...Array.from({ length: c.layout.rows }, (_, i) => new Option(`${i + 1}줄`, String(i + 1))));
    $('frontRowsN').value = '2';

    // 지난번 짝
    $('avoidLast').checked = r.avoidLastPartner;
    const last = c.history[c.history.length - 1];
    $('lastInfo').textContent = last
      ? `직전 기록: ${new Date(last.date).toLocaleString('ko-KR', { dateStyle: 'medium', timeStyle: 'short' })} (짝 ${lastPartners(c).size / 2}쌍)`
      : '아직 기록이 없습니다. [이 배치 확정]으로 기록을 남기면 다음 배치부터 적용됩니다.';
    $('rulesMsg').textContent = '';
  }

  function changed() {
    onChange();
    render();
  }

  function warn(text) {
    $('rulesMsg').textContent = text;
  }

  $('sepAdd').addEventListener('click', () => {
    const a = $('sepA').value;
    const b = $('sepB').value;
    const r = getClass().rules;
    if (!a || !b) return warn('분리할 학생 두 명을 골라 주세요.');
    if (a === b) return warn('서로 다른 두 학생을 골라 주세요.');
    if (r.separate.some((p) => p.includes(a) && p.includes(b))) return warn('이미 있는 조건입니다.');
    r.separate.push([a, b]);
    changed();
  });
  $('sepNeighbors').addEventListener('change', (e) => {
    getClass().rules.separateNeighbors = e.target.checked;
    changed();
  });

  $('fixAdd').addEventListener('click', () => {
    const studentId = $('fixStudent').value;
    const seat = $('fixSeat').value;
    const r = getClass().rules;
    if (!studentId || !seat) return warn('학생과 자리를 골라 주세요.');
    const other = r.fixed.find((f) => f.seat === seat && f.studentId !== studentId);
    if (other) return warn(`그 자리는 이미 ${label(other.studentId)}의 고정 자리입니다.`);
    // 한 학생은 한 자리에만 고정. 앞쪽 N줄 조건은 고정이 우선하므로 지움
    r.fixed = r.fixed.filter((f) => f.studentId !== studentId);
    r.frontRows = r.frontRows.filter((f) => f.studentId !== studentId);
    r.fixed.push({ studentId, seat });
    changed();
  });

  $('frontAdd').addEventListener('click', () => {
    const studentId = $('frontStudent').value;
    const r = getClass().rules;
    if (!studentId) return warn('학생을 골라 주세요.');
    if (r.fixed.some((f) => f.studentId === studentId)) return warn('자리가 고정된 학생입니다. 고정을 먼저 지워 주세요.');
    r.frontRows = r.frontRows.filter((f) => f.studentId !== studentId);
    r.frontRows.push({ studentId, maxRow: +$('frontRowsN').value });
    changed();
  });

  $('avoidLast').addEventListener('change', (e) => {
    getClass().rules.avoidLastPartner = e.target.checked;
    changed();
  });

  $('rulesClose').addEventListener('click', () => dialog.close());

  return {
    open() {
      render();
      dialog.showModal();
    },
  };
}
