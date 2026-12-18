// 끌어다 놓기 (A-2, A-3): 배치도의 학생 ↔ 자리, 자리 없는 학생 칸 ↔ 자리
// 마우스·터치(전자칠판) 모두 Pointer Events로 처리
//
// onDrop(from, to)
//   from: { seat } 배치도의 학생 | { student } 자리 없는 학생 칸
//   to:   { seat } 배치도의 자리 | { tray: true } 자리 없는 학생 칸

const MOVE_START = 6; // 이만큼 움직여야 끌기로 봄 (그냥 누른 것과 구분)

export function setupDrag({ board, tray, enabled, labelOf, onDrop }) {
  let drag = null;

  function sourceOf(target) {
    const chip = target.closest('[data-student]');
    if (chip && tray.contains(chip)) return { student: chip.dataset.student, el: chip };
    const seat = target.closest('g.seat[data-seat]');
    if (seat && board.contains(seat)) return { seat: seat.getAttribute('data-seat'), el: seat };
    return null;
  }

  function targetAt(x, y) {
    const el = document.elementFromPoint(x, y);
    if (!el) return null;
    const seat = el.closest('[data-seat]');
    if (seat && board.contains(seat)) return { seat: seat.getAttribute('data-seat'), el: seat };
    if (tray.contains(el) || el === tray) return { tray: true, el: tray };
    return null;
  }

  function onDown(e) {
    if (!enabled() || e.button > 0) return;
    const src = sourceOf(e.target);
    if (!src) return;
    drag = { src, x0: e.clientX, y0: e.clientY, started: false, ghost: null, over: null, id: e.pointerId };
  }

  function start(e) {
    drag.started = true;
    const ghost = document.createElement('div');
    ghost.className = 'drag-ghost';
    ghost.textContent = labelOf(drag.src);
    document.body.append(ghost);
    drag.ghost = ghost;
    drag.src.el.classList.add('drag-source');
    board.classList.add('dragging');
    tray.classList.add('dragging');
    tray.hidden = false;
    try { e.target.setPointerCapture?.(drag.id); } catch { /* 무시 */ }
  }

  function onMove(e) {
    if (!drag || e.pointerId !== drag.id) return;
    if (!drag.started) {
      if (Math.hypot(e.clientX - drag.x0, e.clientY - drag.y0) < MOVE_START) return;
      start(e);
    }
    e.preventDefault();
    drag.ghost.style.left = `${e.clientX}px`;
    drag.ghost.style.top = `${e.clientY}px`;
    const t = targetAt(e.clientX, e.clientY);
    if (drag.over?.el !== t?.el) {
      drag.over?.el.classList.remove('drop-over');
      t?.el.classList.add('drop-over');
      drag.over = t;
    }
  }

  function finish(e, cancel) {
    if (!drag || e.pointerId !== drag.id) return;
    const d = drag;
    drag = null;
    if (!d.started) return;
    d.ghost.remove();
    d.src.el.classList.remove('drag-source');
    d.over?.el.classList.remove('drop-over');
    board.classList.remove('dragging');
    tray.classList.remove('dragging');
    if (cancel) return onDrop(null, null);
    const t = targetAt(e.clientX, e.clientY);
    const same = t && ((t.seat && t.seat === d.src.seat) || (t.tray && d.src.student));
    onDrop(t && !same ? d.src : null, t && !same ? t : null);
  }

  for (const host of [board, tray]) {
    host.addEventListener('pointerdown', onDown);
  }
  window.addEventListener('pointermove', onMove, { passive: false });
  window.addEventListener('pointerup', (e) => finish(e, false));
  window.addEventListener('pointercancel', (e) => finish(e, true));
}
