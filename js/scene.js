// 교실 그림 (1200×630): 벽시계, 게시판 메모, 칠판, 책상 위 보석
// 링크 미리보기 이미지(og-image.html)와 명단이 없을 때의 첫 화면이 함께 씀.
// 칠판에 쓸 글씨와 이름표에 넣을 글자만 바꿔서 씀.
import { gemDefs, gemUse } from './gems.js';

// 귀여운 글씨체: 주아체 (Google Fonts). 인터넷이 안 되면 맑은 고딕으로 보임
export const SCENE_FONT = "'Jua', 'Malgun Gothic', sans-serif";

// 책상 4개(2인용) 위에 놓일 보석 8개
const GEMS = ['red-heart', 'blue-round', 'yellow-star', 'green-square', 'purple-hexagon', 'aqua-heart', 'pink-drop', 'teal-star'];

// 2인용 책상 하나: 나무 상판 + 다리, 위에 보석 두 개와 이름표
function desk(p, x, pair, tag) {
  const w = 236;
  const topY = 520;
  const out = [];
  out.push(`<ellipse cx="${x + w / 2}" cy="${topY + 100}" rx="${w / 2 + 6}" ry="12" fill="#C99B6A" opacity=".35"/>`);
  for (const lx of [x + 16, x + w - 26]) out.push(`<rect x="${lx}" y="${topY + 20}" width="10" height="82" rx="3" fill="#6B4A2E"/>`);
  out.push(`<rect x="${x - 6}" y="${topY - 8}" width="${w + 12}" height="18" rx="5" fill="#C98B4A"/>`);
  out.push(`<rect x="${x}" y="${topY + 10}" width="${w}" height="22" rx="3" fill="#8F5A2B"/>`);
  pair.forEach((id, k) => {
    const cx = x + 62 + k * 112;
    const cy = topY - 56;
    out.push(`<circle cx="${cx}" cy="${cy}" r="47" fill="#FFFFFF" stroke="url(#${p}silver)" stroke-width="5"/>`);
    out.push(gemUse(p, id, cx - 36, cy - 36, 72));
    out.push(`<rect x="${cx - 26}" y="${cy + 34}" width="52" height="30" rx="9" fill="#FFFFFF" stroke="#1E3A8A" stroke-width="3"/>`);
    if (tag) out.push(`<text x="${cx}" y="${cy + 57}" text-anchor="middle" font-family="${SCENE_FONT}" font-size="22" fill="#1E3A8A">${tag}</text>`);
  });
  return out.join('');
}

function clock(cx, cy, r) {
  const ticks = Array.from({ length: 12 }, (_, i) => {
    const a = (i / 12) * Math.PI * 2;
    const r1 = r - 12;
    const r2 = r - (i % 3 ? 18 : 24);
    return `<line x1="${cx + Math.sin(a) * r1}" y1="${cy - Math.cos(a) * r1}" x2="${cx + Math.sin(a) * r2}" y2="${cy - Math.cos(a) * r2}" stroke="#334155" stroke-width="${i % 3 ? 2 : 4}" stroke-linecap="round"/>`;
  }).join('');
  return `<g>
    <circle cx="${cx}" cy="${cy + 4}" r="${r + 2}" fill="#000" opacity=".08"/>
    <circle cx="${cx}" cy="${cy}" r="${r}" fill="#E53935"/>
    <circle cx="${cx}" cy="${cy}" r="${r - 9}" fill="#FFFFFF"/>
    ${ticks}
    <line x1="${cx}" y1="${cy}" x2="${cx}" y2="${cy - r * 0.55}" stroke="#1E3A8A" stroke-width="6" stroke-linecap="round"/>
    <line x1="${cx}" y1="${cy}" x2="${cx + r * 0.42}" y2="${cy + r * 0.12}" stroke="#1E3A8A" stroke-width="6" stroke-linecap="round"/>
    <circle cx="${cx}" cy="${cy}" r="6" fill="#1E3A8A"/>
  </g>`;
}

// 게시판 메모 (살짝 기울어진 종이 + 압정)
function note(x, y, w, h, rot, color, inner) {
  return `<g transform="rotate(${rot} ${x + w / 2} ${y + h / 2})">
    <rect x="${x + 3}" y="${y + 5}" width="${w}" height="${h}" fill="#000" opacity=".08"/>
    <rect x="${x}" y="${y}" width="${w}" height="${h}" fill="${color}"/>
    ${inner}
    <circle cx="${x + w / 2}" cy="${y + 8}" r="6" fill="#43A047"/>
  </g>`;
}

const seatChart = Array.from({ length: 12 }, (_, i) => {
  const c = i % 4;
  const r = Math.floor(i / 4);
  return `<rect x="${1056 + c * 24}" y="${255 + r * 22}" width="18" height="15" rx="3" fill="${i === 5 ? '#F59E0B' : '#93C5FD'}"/>`;
}).join('');

// 칠판 글씨 한 줄. 위치·크기·색은 칠판(가운데 x=600) 기준
export function chalk(text, y, size, fill = '#F7FBF6', extra = '') {
  const safe = String(text).replace(/[&<>"]/g, (ch) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[ch]);
  return `<text x="600" y="${y}" text-anchor="middle" font-family="${SCENE_FONT}" font-size="${size}" fill="${fill}" ${extra}>${safe}</text>`;
}

// svg 안에 넣을 그림 전체. board: 칠판에 쓸 글씨(svg), tag: 이름표 글자('' 이면 빈 이름표)
export function classroomScene({ p = 'sc', board = '', tag = '' } = {}) {
  return `
    <defs>
      ${gemDefs(p, [...GEMS, 'clear-star'])}
      <linearGradient id="${p}silver" x1="0" y1="0" x2="1" y2="1">
        <stop offset="0" stop-color="#F1F3F6"/><stop offset=".5" stop-color="#B9C0CA"/><stop offset="1" stop-color="#8E96A3"/>
      </linearGradient>
      <radialGradient id="${p}wall" cx="50%" cy="25%" r="80%">
        <stop offset="0" stop-color="#FFF7EC"/><stop offset="1" stop-color="#F9E4CC"/>
      </radialGradient>
      <linearGradient id="${p}board" x1="0" y1="0" x2="0" y2="1">
        <stop offset="0" stop-color="#237A4F"/><stop offset="1" stop-color="#145C38"/>
      </linearGradient>
    </defs>

    <rect width="1200" height="630" fill="url(#${p}wall)"/>
    <circle cx="40" cy="-40" r="260" fill="#FFFFFF" opacity=".35"/>
    <rect y="430" width="1200" height="200" fill="#F2D6B3"/>
    <rect y="426" width="1200" height="8" fill="#E7C49A"/>

    ${clock(118, 118, 62)}
    ${note(60, 230, 110, 92, -8, '#FFF59D', gemUse(p, 'clear-star', 82, 248, 64))}
    ${note(1040, 70, 112, 132, 4, '#FFFFFF', `
      <rect x="1052" y="92" width="88" height="10" rx="3" fill="#F87171"/>
      <rect x="1052" y="110" width="70" height="8" rx="3" fill="#CBD5E1"/>
      <rect x="1052" y="126" width="80" height="8" rx="3" fill="#CBD5E1"/>
      <rect x="1052" y="142" width="60" height="8" rx="3" fill="#CBD5E1"/>
      <rect x="1052" y="158" width="76" height="8" rx="3" fill="#CBD5E1"/>`)}
    ${note(1040, 232, 112, 100, -3, '#E0F2FE', seatChart)}

    <g class="scene-board">
      <rect x="204" y="32" width="792" height="356" rx="10" fill="#000" opacity=".12" transform="translate(6 8)"/>
      <rect x="204" y="32" width="792" height="356" rx="10" fill="#A0692E"/>
      <rect x="222" y="50" width="756" height="320" rx="4" fill="url(#${p}board)"/>
      <path d="M222 50 H978 V128 C760 200 420 210 222 160 Z" fill="#FFFFFF" opacity=".06"/>
      <rect x="196" y="380" width="808" height="16" rx="4" fill="#8A5A26"/>
      <rect x="300" y="372" width="46" height="9" rx="4" fill="#F8FAFC"/>
      <rect x="360" y="373" width="30" height="8" rx="4" fill="#FDE68A"/>
      ${board}
    </g>

    ${[0, 1, 2, 3].map((i) => desk(p, 46 + i * 292, GEMS.slice(i * 2, i * 2 + 2), tag)).join('')}
  `;
}
