// 교실 배치도 (SVG 한 장). 화면 크기에 맞춰 자동으로 늘고 줄어듦.
//
// mode
//   'prep'      : 준비 모드. 앉은 학생만 그림 (빈자리는 바닥만 보임)
//   'edit'      : 자리 비우기 편집. 모든 자리를 점선으로 보여 주고 눌러서 비우기/되살리기
//   'classroom' : 교실 모드·이미지 저장. 앉은 학생만 그림.
// 어느 모드도 배치 조건(rules)을 읽거나 그리지 않음 (D5)
import { allSeats, columnRows } from './model.js';
import { gemDefs, gemUse } from './gems.js';

const G = {
  SEAT_W: 170, PAIR_GAP: 10, COL_GAP: 60,
  // 보석 원 지름은 좌석 폭과 거의 같게 (보석 면적이 이전의 약 3배)
  GEM_D: 166, TAG_H: 86, OVERLAP: 22, ROW_GAP: 26, GEM_RATIO: 0.88,
  SIDE_PAD: 80, BACK_PAD: 34, LABEL_GAP: 16, LABEL_H: 46, FRONT_H: 136,
  WALL: 30, FRONT_WALL: 78,
  NAME_FS: 42, NICK_FS: 21,
};
G.SEAT_H = G.GEM_D + G.TAG_H - G.OVERLAP;
G.DESK_W = 2 * G.SEAT_W + G.PAIR_GAP;

export const FONT = "Pretendard, 'Pretendard Variable', 'Malgun Gothic', 'Apple SD Gothic Neo', 'Noto Sans KR', sans-serif";

function esc(s) {
  return String(s).replace(/[&<>"']/g, (ch) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[ch]));
}

// 교사 시점 좌표로 계산한 뒤, 학생 시점이면 180도 돌려 놓음 (글자는 돌리지 않음)
function geometry(layout, viewMode) {
  const C = layout.columns;
  const R = layout.rows;
  const floorW = 2 * G.SIDE_PAD + C * G.DESK_W + (C - 1) * G.COL_GAP;
  const rowsH = R * G.SEAT_H + (R - 1) * G.ROW_GAP;
  const floorH = G.BACK_PAD + rowsH + G.LABEL_GAP + G.LABEL_H + G.FRONT_H;
  const W = floorW + 2 * G.WALL;
  const H = floorH + G.WALL + G.FRONT_WALL;
  const floor = { x: G.WALL, y: G.WALL, w: floorW, h: floorH };
  const flip = viewMode === 'student';
  const place = (r) => (flip ? { ...r, x: W - r.x - r.w, y: H - r.y - r.h } : r);

  // 교사 시점: 왼쪽 복도, 오른쪽 운동장(창가). 1분단 기본 = 운동장 쪽
  const xIndex = (c) => (layout.firstColumnSide === 'window' ? C - c : c - 1);
  const deskRect = (c, r) => ({
    x: floor.x + G.SIDE_PAD + xIndex(c) * (G.DESK_W + G.COL_GAP),
    y: floor.y + G.BACK_PAD + (R - r) * (G.SEAT_H + G.ROW_GAP),
    w: G.DESK_W,
    h: G.SEAT_H,
  });
  const seatRect = (c, r, side) => {
    const d = deskRect(c, r);
    // 학생 시점에서는 책상 안의 L/R도 함께 뒤집힘 (place가 처리)
    return { x: d.x + (side === 'L' ? 0 : G.SEAT_W + G.PAIR_GAP), y: d.y, w: G.SEAT_W, h: G.SEAT_H };
  };
  const labelY = floor.y + G.BACK_PAD + rowsH + G.LABEL_GAP;
  const colLabel = (c) => {
    const d = deskRect(c, 1);
    return { x: d.x + G.DESK_W / 2 - 75, y: labelY, w: 150, h: G.LABEL_H };
  };
  const frontY = labelY + G.LABEL_H;
  const teacherDesk = { x: W / 2 - 150, y: frontY + (G.FRONT_H - 78) / 2, w: 300, h: 78 };
  const sideY = teacherDesk.y + 19;
  const hallway = { x: floor.x + 24, y: sideY, w: 220, h: 40, kind: 'hallway' };
  const playground = { x: floor.x + floor.w - 24 - 220, y: sideY, w: 220, h: 40, kind: 'playground' };
  const bbW = Math.min(1000, floorW * 0.6);
  const blackboard = { x: W / 2 - bbW / 2, y: floor.y + floorH + (G.FRONT_WALL - 54) / 2, w: bbW, h: 54 };

  return { W, H, floor, place, deskRect, seatRect, colLabel, teacherDesk, hallway, playground, blackboard };
}

function woodPattern(p) {
  // 흰 바닥, 아주 옅은 회색 이음매만 남김
  const seam = '#E3E6EB';
  return `<pattern id="${p}wood" width="180" height="480" patternUnits="userSpaceOnUse">
    <rect x="0" y="0" width="180" height="480" fill="#FFFFFF"/>
    <rect x="59" y="0" width="1.5" height="480" fill="${seam}"/>
    <rect x="119" y="0" width="1.5" height="480" fill="${seam}"/>
    <rect x="179" y="0" width="1.5" height="480" fill="${seam}"/>
    <rect x="0" y="300" width="60" height="1.5" fill="${seam}"/>
    <rect x="60" y="130" width="60" height="1.5" fill="${seam}"/>
    <rect x="120" y="390" width="60" height="1.5" fill="${seam}"/>
  </pattern>
  <linearGradient id="${p}silver" x1="0" y1="0" x2="1" y2="1">
    <stop offset="0" stop-color="#F1F3F6"/><stop offset=".5" stop-color="#B9C0CA"/><stop offset="1" stop-color="#8E96A3"/>
  </linearGradient>`;
}

// 조건 위반 표시 (준비 모드 전용, A-4). 교실 모드는 warnings를 받지 않음
function warnBadge(r, reasons) {
  const x = r.x + G.SEAT_W - 18;
  const y = r.y + G.GEM_D - G.OVERLAP + 4;
  return `<g class="warn-badge"><title>${esc(reasons.join('\n'))}</title>
    <circle cx="${x}" cy="${y}" r="19" fill="#F59E0B" stroke="#FFFFFF" stroke-width="4"/>
    <text x="${x}" y="${y + 9}" text-anchor="middle" font-size="26" font-weight="900" fill="#FFFFFF">!</text>
  </g>`;
}

// 준비 모드의 빈자리: 평소에는 보이지 않고, 끌어다 놓는 중에만 점선으로 보임
function dropSlotMarkup(r, seatIdAttr) {
  const tagY = r.y + G.GEM_D - G.OVERLAP;
  return `<g class="drop-slot" data-seat="${seatIdAttr}">
    <rect x="${r.x + 4}" y="${r.y + 6}" width="${G.SEAT_W - 8}" height="${tagY - r.y - 6 + G.TAG_H}" rx="18" fill="#FFFFFF" fill-opacity="0"/>
  </g>`;
}

function seatMarkup(p, r, student, color, seatIdAttr) {
  const cx = r.x + G.SEAT_W / 2;
  const tagY = r.y + G.GEM_D - G.OVERLAP;
  const gemR = G.GEM_D / 2 - 2;
  const gemSize = G.GEM_D * G.GEM_RATIO;
  const maxW = G.SEAT_W - 8 - 18;
  const hasNick = !!(student.nickname && student.nickname.trim());
  // 보석 원이 이름표 위쪽을 OVERLAP만큼 덮으므로 그 아래 영역의 가운데에 맞춤
  const top = tagY + G.OVERLAP;
  const nameY = hasNick ? top + 33 : top + (G.TAG_H - G.OVERLAP) / 2 + 15;
  const name = `<text x="${cx}" y="${nameY}" text-anchor="middle" font-size="${G.NAME_FS}" font-weight="800" fill="#111111" data-maxw="${maxW}" data-minfs="18">${esc(student.name)}</text>`;
  const nick = hasNick
    ? `<text x="${cx}" y="${top + 59}" text-anchor="middle" font-size="${G.NICK_FS}" font-weight="600" fill="#4B5563" data-maxw="${maxW}" data-minfs="12">${esc(student.nickname)}</text>`
    : '';
  return `<g class="seat" data-seat="${seatIdAttr}">
    <rect x="${r.x + 4}" y="${tagY}" width="${G.SEAT_W - 8}" height="${G.TAG_H}" rx="16" fill="#FFFFFF" stroke="${color}" stroke-width="4"/>
    ${name}${nick}
    <circle cx="${cx}" cy="${r.y + G.GEM_D / 2}" r="${gemR}" fill="#FFFFFF" stroke="url(#${p}silver)" stroke-width="5"/>
    ${gemUse(p, student.gemId, cx - gemSize / 2, r.y + G.GEM_D / 2 - gemSize / 2, gemSize)}
  </g>`;
}

// 자리 비우기 편집 중에만 그림: 비워 둔 자리 / 아직 아무도 없는 자리
function editSeatMarkup(r, disabled, seatIdAttr) {
  const cx = r.x + G.SEAT_W / 2;
  const tagY = r.y + G.GEM_D - G.OVERLAP;
  const textY = tagY + G.OVERLAP + (G.TAG_H - G.OVERLAP) / 2 + 9;
  const stroke = disabled ? '#B91C1C' : '#8B6B3E';
  return `<g class="seat-edit${disabled ? ' off' : ''}" data-seat="${seatIdAttr}">
    <rect x="${r.x + 4}" y="${tagY}" width="${G.SEAT_W - 8}" height="${G.TAG_H}" rx="16" fill="#FFFFFF" fill-opacity="${disabled ? 0.55 : 0.3}" stroke="${stroke}" stroke-width="3" stroke-dasharray="9 7"/>
    <circle cx="${cx}" cy="${r.y + G.GEM_D / 2}" r="${G.GEM_D / 2 - 2}" fill="#FFFFFF" fill-opacity="${disabled ? 0.55 : 0.3}" stroke="${stroke}" stroke-width="3" stroke-dasharray="9 7"/>
    ${disabled ? `<path d="M${cx - 18} ${r.y + G.GEM_D / 2 - 18} L${cx + 18} ${r.y + G.GEM_D / 2 + 18} M${cx + 18} ${r.y + G.GEM_D / 2 - 18} L${cx - 18} ${r.y + G.GEM_D / 2 + 18}" stroke="#B91C1C" stroke-width="5" stroke-linecap="round"/>` : ''}
    <text x="${cx}" y="${textY}" text-anchor="middle" font-size="24" font-weight="700" fill="${disabled ? '#B91C1C' : '#7A5A2E'}">${disabled ? '비움' : '자리'}</text>
  </g>`;
}

function sideLabel(g, rect, text) {
  const r = g.place(rect);
  const onLeft = r.x + r.w / 2 < g.W / 2;
  const label = onLeft ? `◀ ${text}` : `${text} ▶`;
  const x = onLeft ? r.x : r.x + r.w;
  return `<text x="${x}" y="${r.y + 30}" text-anchor="${onLeft ? 'start' : 'end'}" font-size="28" font-weight="700" fill="#6B4A22">${label}</text>`;
}

// cls에서 rules는 읽지 않음. 교실 모드에서 조건이 새어 나가지 않도록 필요한 값만 꺼내 씀
export function boardMarkup(cls, { mode = 'prep', prefix = 'b', warnings = null } = {}) {
  if (mode === 'classroom') warnings = null; // 교실 모드에는 조건 표시를 절대 넣지 않음 (D5)
  const { layout } = cls;
  const view = cls.design.viewMode;
  const colors = cls.design.columnColors;
  const p = `${prefix}-`;
  const g = geometry(layout, view);
  const students = new Map(cls.students.map((s) => [s.id, s]));
  const assignment = (cls.current && cls.current.assignment) || {};
  const disabled = new Set(layout.disabledSeats);
  const occupant = (id) => (disabled.has(id) ? null : students.get(assignment[id]) ?? null);

  const out = [];
  const usedGems = [];

  // 벽, 바닥, 칠판, 교탁, 방향 표시
  out.push(`<rect x="0" y="0" width="${g.W}" height="${g.H}" fill="#EEE7DC"/>`);
  out.push(`<rect x="${g.floor.x}" y="${g.floor.y}" width="${g.floor.w}" height="${g.floor.h}" fill="url(#${p}wood)" stroke="#D5D9E0" stroke-width="3"/>`);
  const bb = g.place(g.blackboard);
  out.push(`<rect x="${bb.x}" y="${bb.y}" width="${bb.w}" height="${bb.h}" rx="6" fill="#2F6B4F" stroke="#7A5530" stroke-width="7"/>`);
  out.push(`<text x="${bb.x + bb.w / 2}" y="${bb.y + bb.h / 2 + 10}" text-anchor="middle" font-size="28" font-weight="700" fill="#F2F7F2" letter-spacing="8">칠판</text>`);
  const td = g.place(g.teacherDesk);
  out.push(`<rect x="${td.x}" y="${td.y}" width="${td.w}" height="${td.h}" rx="12" fill="#A8743F" stroke="#7A4E24" stroke-width="4"/>`);
  out.push(`<text x="${td.x + td.w / 2}" y="${td.y + td.h / 2 + 11}" text-anchor="middle" font-size="30" font-weight="800" fill="#FFF5E6" letter-spacing="6">교탁</text>`);
  out.push(sideLabel(g, g.hallway, '복도'));
  out.push(sideLabel(g, g.playground, '운동장'));

  // 분단 라벨
  for (let c = 1; c <= layout.columns; c++) {
    const r = g.place(g.colLabel(c));
    out.push(`<rect x="${r.x}" y="${r.y}" width="${r.w}" height="${r.h}" rx="23" fill="#FFFFFF" fill-opacity=".88" stroke="${colors[c - 1]}" stroke-width="3"/>`);
    out.push(`<text x="${r.x + r.w / 2}" y="${r.y + r.h / 2 + 9}" text-anchor="middle" font-size="25" font-weight="800" fill="#1F2937">${c}분단</text>`);
  }

  // 책상 그림자 (짝 구분용). 평소에는 앉은 자리에만, 자리 비우기 편집 중에는 쓰는 자리에만
  const seats = allSeats(layout);
  for (let c = 1; c <= layout.columns; c++) {
    for (let r = 1; r <= columnRows(layout, c); r++) {
      const show = ['L', 'R'].filter((side) => {
        const id = `c${c}-r${r}-${side}`;
        return mode === 'edit' ? !disabled.has(id) : !!occupant(id);
      });
      if (!show.length) continue;
      const rects = show.map((side) => g.place(g.seatRect(c, r, side)));
      const x1 = Math.min(...rects.map((q) => q.x)) - 6;
      const x2 = Math.max(...rects.map((q) => q.x + q.w)) + 6;
      const y = rects[0].y + G.GEM_D - G.OVERLAP - 8;
      out.push(`<rect x="${x1}" y="${y}" width="${x2 - x1}" height="${G.TAG_H + 18}" rx="22" fill="#1F2937" fill-opacity=".07"/>`);
    }
  }

  // 좌석
  for (const s of seats) {
    const r = g.place(g.seatRect(s.col, s.row, s.side));
    const st = occupant(s.id);
    if (st) {
      usedGems.push(st.gemId);
      out.push(seatMarkup(p, r, st, colors[s.col - 1], s.id));
      if (mode === 'prep' && warnings?.has(s.id)) out.push(warnBadge(r, warnings.get(s.id)));
    } else if (mode === 'edit') {
      out.push(editSeatMarkup(r, disabled.has(s.id), s.id));
    } else if (mode === 'prep' && !disabled.has(s.id)) {
      out.push(dropSlotMarkup(r, s.id));
    }
  }

  const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${g.W} ${g.H}" preserveAspectRatio="xMidYMid meet" font-family="${FONT.replace(/"/g, "'")}">
    <defs>${woodPattern(p)}${gemDefs(p, usedGems)}</defs>
    ${out.join('\n')}
  </svg>`;
  return { svg, width: g.W, height: g.H };
}

export function renderBoard(host, cls, opts) {
  const { svg, width, height } = boardMarkup(cls, opts);
  host.innerHTML = svg;
  const el = host.querySelector('svg');
  el.classList.add('board');
  fitNames(el);
  return { el, width, height };
}

// 긴 이름·닉네임은 칸에 맞게 글자 크기를 줄임
export function fitNames(svgEl) {
  for (const t of svgEl.querySelectorAll('text[data-maxw]')) {
    const max = +t.getAttribute('data-maxw');
    const min = +t.getAttribute('data-minfs') || 12;
    const len = t.getComputedTextLength();
    if (!len || len <= max) continue;
    const fs = +t.getAttribute('font-size');
    const next = Math.max(min, Math.floor(fs * (max / len) * 0.97));
    t.setAttribute('font-size', next);
    if (t.getComputedTextLength() > max) {
      t.setAttribute('textLength', max);
      t.setAttribute('lengthAdjust', 'spacingAndGlyphs');
    }
  }
}

// 보석 하나만 그린 작은 SVG (보석 목록용)
export function gemSvg(gemId, prefix) {
  const p = `${prefix}-`;
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 100"><defs>${gemDefs(p, [gemId])}</defs>${gemUse(p, gemId, 0, 0, 100)}</svg>`;
}
