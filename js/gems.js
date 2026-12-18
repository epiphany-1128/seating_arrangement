// 보석 30종: 색 × 모양 조합. 앱 안에서 직접 그린 SVG.
import { randomInt } from './model.js';

const PALETTE = {
  red:    { name: '루비',         light: '#FFA3B0', base: '#E5384F', dark: '#A3172E' },
  blue:   { name: '사파이어',     light: '#9CC0FF', base: '#2F6FE0', dark: '#1A3E9C' },
  green:  { name: '에메랄드',     light: '#8AE6B6', base: '#1FA463', dark: '#0C6B3C' },
  purple: { name: '자수정',       light: '#D6B6FF', base: '#8E4FD6', dark: '#5A2697' },
  clear:  { name: '다이아몬드',   light: '#FFFFFF', base: '#D6E6F3', dark: '#7E97AE' },
  yellow: { name: '토파즈',       light: '#FFEDA0', base: '#F6C62E', dark: '#B88A06' },
  aqua:   { name: '아쿠아마린',   light: '#B5F2FC', base: '#3CC6E0', dark: '#1585A0' },
  garnet: { name: '가넷',         light: '#E0707F', base: '#9B1B30', dark: '#5E0A19' },
  lime:   { name: '페리도트',     light: '#E2F8A8', base: '#9BD22F', dark: '#5E8A0E' },
  opal:   { name: '오팔',         light: '#FFFFFF', base: '#E9DDF7', dark: '#9C88B4',
            stops: ['#FFE3F3', '#C8F2F8', '#FFF4C2', '#E0D2FF', '#C9F5DD'] },
  orange: { name: '시트린',       light: '#FFD2A1', base: '#F28C28', dark: '#B05A0A' },
  pink:   { name: '핑크 사파이어', light: '#FFCBE3', base: '#F273B0', dark: '#B23C78' },
  indigo: { name: '탄자나이트',   light: '#ABA3F5', base: '#4B3FB8', dark: '#2A2178' },
  teal:   { name: '투르말린',     light: '#8AEAE1', base: '#14A39A', dark: '#0A6A64' },
  black:  { name: '오닉스',       light: '#9A9CB2', base: '#3A3B4A', dark: '#15161F' },
};

const SHAPES = {
  heart:    { name: '하트',   cy: 50 },
  star:     { name: '별',     cy: 55 },
  round:    { name: '라운드', cy: 50 },
  drop:     { name: '물방울', cy: 62 },
  square:   { name: '사각',   cy: 50 },
  hexagon:  { name: '육각',   cy: 50 },
  oval:     { name: '타원',   cy: 50 },
  cushion:  { name: '쿠션',   cy: 50 },
};

// 비슷한 색끼리는 모양이 겹치지 않도록 고른 조합
// (12-18) 삼각·마키즈(얇은 낱알) 모양은 쓰지 않고 라운드·별·하트로 바꿈
const LIST = [
  ['red', 'heart'], ['red', 'star'],
  ['blue', 'round'], ['blue', 'drop'],
  ['green', 'square'], ['green', 'heart'],
  ['purple', 'drop'], ['purple', 'hexagon'],
  ['clear', 'round'], ['clear', 'star'],
  ['yellow', 'star'], ['yellow', 'oval'],
  ['aqua', 'hexagon'], ['aqua', 'heart'],
  ['garnet', 'cushion'], ['garnet', 'round'],
  ['lime', 'heart'], ['lime', 'round'],
  ['opal', 'oval'], ['opal', 'cushion'],
  ['orange', 'heart'], ['orange', 'square'],
  ['pink', 'drop'], ['pink', 'square'],
  ['indigo', 'oval'], ['indigo', 'cushion'],
  ['teal', 'round'], ['teal', 'star'],
  ['black', 'oval'],
  ['pearl', 'pearl'],
];

export const GEMS = LIST.map(([color, shape]) => ({
  id: shape === 'pearl' ? 'pearl' : `${color}-${shape}`,
  color,
  shape,
  name: shape === 'pearl' ? '진주' : `${SHAPES[shape].name} ${PALETTE[color].name}`,
}));
export const GEMS_BY_ID = new Map(GEMS.map((g) => [g.id, g]));

function pts(list) {
  return list.map(([x, y]) => `${x.toFixed(1)},${y.toFixed(1)}`).join(' ');
}
function starPoints(cx, cy, ro, ri) {
  const p = [];
  for (let i = 0; i < 10; i++) {
    const r = i % 2 ? ri : ro;
    const a = -Math.PI / 2 + (i * Math.PI) / 5;
    p.push([cx + r * Math.cos(a), cy + r * Math.sin(a)]);
  }
  return pts(p);
}
function polygonPoints(cx, cy, r, n) {
  const p = [];
  for (let i = 0; i < n; i++) {
    const a = (i * 2 * Math.PI) / n;
    p.push([cx + r * Math.cos(a), cy + r * Math.sin(a)]);
  }
  return pts(p);
}

const SHAPE_EL = {
  heart: (a) => `<path d="M50 86 C22 67 9 49 17 33 C25 17 44 17 50 31 C56 17 75 17 83 33 C91 49 78 67 50 86 Z" ${a}/>`,
  star: (a) => `<polygon points="${starPoints(50, 55, 41, 19)}" ${a}/>`,
  round: (a) => `<circle cx="50" cy="50" r="36" ${a}/>`,
  drop: (a) => `<path d="M50 11 C60 31 81 46 81 64 C81 80 67 89 50 89 C33 89 19 80 19 64 C19 46 40 31 50 11 Z" ${a}/>`,
  square: (a) => `<polygon points="30,17 70,17 83,30 83,70 70,83 30,83 17,70 17,30" ${a}/>`,
  hexagon: (a) => `<polygon points="${polygonPoints(50, 50, 38, 6)}" ${a}/>`,
  oval: (a) => `<ellipse cx="50" cy="50" rx="28" ry="38" ${a}/>`,
  cushion: (a) => `<rect x="16" y="16" width="68" height="68" rx="21" ${a}/>`,
};

function sparkle(x, y, s) {
  return `<path d="M${x} ${y - s} Q${x} ${y} ${x + s} ${y} Q${x} ${y} ${x} ${y + s} Q${x} ${y} ${x - s} ${y} Q${x} ${y} ${x} ${y - s} Z" fill="#FFFFFF"/>`;
}

function gemSymbol(p, gem) {
  const sid = `${p}gem-${gem.id}`;
  if (gem.shape === 'pearl') {
    const gid = `${sid}-g`;
    return `<symbol id="${sid}" viewBox="0 0 100 100">
      <radialGradient id="${gid}" cx="38%" cy="34%" r="72%">
        <stop offset="0" stop-color="#FFFFFF"/><stop offset=".5" stop-color="#F6ECF2"/><stop offset="1" stop-color="#C9B9C7"/>
      </radialGradient>
      <circle cx="50" cy="51" r="33" fill="url(#${gid})" stroke="#A3949F" stroke-width="3.5"/>
      <ellipse cx="38" cy="37" rx="11" ry="6.5" transform="rotate(-32 38 37)" fill="#FFFFFF" opacity=".95"/>
      <circle cx="62" cy="66" r="4" fill="#FFFFFF" opacity=".6"/>
    </symbol>`;
  }
  const c = PALETTE[gem.color];
  const cy = SHAPES[gem.shape].cy;
  const gid = `${sid}-g`;
  const stops = c.stops
    ? c.stops.map((col, i) => `<stop offset="${(i / (c.stops.length - 1)).toFixed(2)}" stop-color="${col}"/>`).join('')
    : `<stop offset="0" stop-color="${c.light}"/><stop offset=".45" stop-color="${c.base}"/><stop offset="1" stop-color="${c.dark}"/>`;
  const shape = SHAPE_EL[gem.shape];
  const outer = shape(`fill="url(#${gid})" stroke="${c.dark}" stroke-width="3.5" stroke-linejoin="round"`);
  const inner = shape(`fill="${c.light}" fill-opacity=".5" stroke="#FFFFFF" stroke-opacity=".7" stroke-width="4" stroke-linejoin="round"`);
  return `<symbol id="${sid}" viewBox="0 0 100 100">
    <linearGradient id="${gid}" x1=".15" y1=".05" x2=".85" y2=".95">${stops}</linearGradient>
    ${outer}
    <g transform="translate(50 ${cy}) scale(.5) translate(-50 ${-cy})">${inner}</g>
    <ellipse cx="38" cy="${cy - 15}" rx="9" ry="5" transform="rotate(-35 38 ${cy - 15})" fill="#FFFFFF" opacity=".85"/>
    ${sparkle(62, cy - 8, 6)}
  </symbol>`;
}

// p: SVG마다 다른 접두어 (한 화면에 여러 SVG가 있어도 id가 겹치지 않도록)
export function gemDefs(p, gemIds) {
  const ids = new Set(gemIds);
  return GEMS.filter((g) => ids.has(g.id)).map((g) => gemSymbol(p, g)).join('');
}

export function gemUse(p, gemId, x, y, size) {
  const id = GEMS_BY_ID.has(gemId) ? gemId : GEMS[0].id;
  return `<use href="#${p}gem-${id}" x="${x}" y="${y}" width="${size}" height="${size}"/>`;
}

// 보석이 없는 학생에게 아직 쓰이지 않은 보석을 무작위로 지정
export function ensureGems(students) {
  const used = new Set();
  for (const s of students) {
    if (GEMS_BY_ID.has(s.gemId) && !used.has(s.gemId)) used.add(s.gemId);
    else s.gemId = null;
  }
  for (const s of students) {
    if (s.gemId) continue;
    const free = GEMS.filter((g) => !used.has(g.id));
    // 30명을 넘으면 보석을 다시 씀 (D6: 한 반 최대 30명)
    const pick = free.length ? free[randomInt(free.length)] : GEMS[randomInt(GEMS.length)];
    s.gemId = pick.id;
    used.add(pick.id);
  }
}
