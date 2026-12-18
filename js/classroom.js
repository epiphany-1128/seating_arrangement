// 교실 모드 (전자칠판): 자리 뽑기 → 3·2·1 → 학생 시점으로 공개
// 비밀 유지 (D5): 이 화면에는 이름·보석·자리만 그림. 조건, ⚠️, 실패 이유는 절대 보여 주지 않음
import { renderBoard } from './board.js';
import { exportPng } from './export.js';
import { solve } from './solver.js';

const $ = (id) => document.getElementById(id);
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const nextFrame = () => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r)));

// 학생 시점으로 보이는 복사본 (저장된 교사 화면 설정은 바꾸지 않음)
const studentView = (cls) => ({ ...cls, design: { ...cls.design, viewMode: 'student' } });

export function setupClassroom({ getClass, onDrawn, onConfirm }) {
  const stage = $('stage');
  const board = $('stageBoard');
  const intro = $('stageIntro');
  const count = $('countdown');
  const bar = $('stageBar');
  let busy = false;
  let drawn = false;     // 이번에 뽑은 결과가 있는지
  let confirmed = false; // 뽑은 결과를 기록에 저장했는지

  function show(part) {
    intro.hidden = part !== 'intro';
    count.hidden = part !== 'count';
    bar.hidden = part !== 'result';
    board.style.visibility = part === 'result' ? 'visible' : 'hidden';
  }

  function message(text) {
    const el = $('stageMsg');
    el.textContent = text;
    el.hidden = !text;
  }

  function reveal() {
    renderBoard(board, studentView(getClass()), { mode: 'classroom', prefix: 'c' });
    // 자리마다 무작위 순서로 하나씩 나타남 (모두 같은 방식이라 조건이 드러나지 않음)
    const seats = [...board.querySelectorAll('g.seat')];
    const order = seats.map((_, i) => i).sort(() => Math.random() - 0.5);
    const step = Math.min(70, 1600 / Math.max(seats.length, 1));
    order.forEach((idx, k) => {
      seats[idx].classList.add('pop');
      seats[idx].style.animationDelay = `${Math.round(k * step)}ms`;
    });
    show('result');
  }

  async function countdown() {
    show('count');
    const num = $('countNum');
    for (const n of [3, 2, 1]) {
      num.textContent = String(n);
      num.classList.remove('tick');
      void num.offsetWidth; // 애니메이션 다시 시작
      num.classList.add('tick');
      await sleep(1000);
    }
  }

  async function draw() {
    if (busy) return;
    busy = true;
    message('');
    const c = getClass();
    const counting = countdown();
    await nextFrame(); // "3"이 먼저 보이고 나서 계산
    let r = solve(c);
    if (!r.ok) r = solve(c, { timeLimit: 2500 }); // 드물게 막히면 조용히 한 번 더
    await counting; // 계산 시간과 상관없이 항상 3초 뒤 공개
    if (r.ok) {
      onDrawn(r.assignment);
      drawn = true;
      confirmed = false;
      $('stageConfirm').disabled = false;
      $('stageConfirm').textContent = '✔ 이 자리로 확정';
      reveal();
    } else {
      show(drawn ? 'result' : 'intro');
      message('잠시 후 다시 뽑아 주세요.');
    }
    busy = false;
  }

  async function open() {
    drawn = false;
    confirmed = false;
    $('stageClass').textContent = getClass().name;
    message('');
    stage.hidden = false;
    show('intro');
    try {
      await stage.requestFullscreen();
    } catch {
      // 전체 화면이 막혀 있으면 창 안에서만 크게 표시
    }
  }

  function close() {
    stage.hidden = true;
    board.innerHTML = '';
    if (document.fullscreenElement) document.exitFullscreen();
  }

  function askClose() {
    if (busy) return;
    if (drawn && !confirmed && !confirm('뽑은 자리를 확정하지 않았습니다.\n그래도 교실 모드를 끝낼까요? (자리는 준비 화면에 남아 있습니다)')) return;
    if ((!drawn || confirmed) && !confirm('교실 모드를 끝낼까요?')) return;
    close();
  }

  $('drawBtn').addEventListener('click', draw);
  $('redraw').addEventListener('click', draw);
  $('showCurrent').addEventListener('click', () => {
    message('');
    reveal();
  });
  $('stageConfirm').addEventListener('click', () => {
    if (!drawn || confirmed) return;
    onConfirm();
    confirmed = true;
    $('stageConfirm').disabled = true;
    $('stageConfirm').textContent = '✔ 확정했습니다';
  });
  $('stageSavePng').addEventListener('click', async (e) => {
    const btn = e.currentTarget;
    btn.disabled = true;
    try {
      await exportPng(studentView(getClass()));
    } finally {
      btn.disabled = false;
    }
  });
  $('stageExit').addEventListener('click', askClose);
  document.addEventListener('keydown', (e) => {
    if (stage.hidden) return;
    if (e.key === 'Escape') askClose();
    else if ((e.key === ' ' || e.key === 'Enter') && !intro.hidden && document.activeElement === document.body) draw();
  });

  return { open };
}
