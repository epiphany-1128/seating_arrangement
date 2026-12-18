// 배치도를 PNG로 저장 (단톡방 공유용).
// 항상 'classroom' 모드로 새로 그려서 저장하므로 조건 관련 표시가 들어갈 수 없음 (D5)
import { renderBoard } from './board.js';

export async function exportPng(cls, { scale = 1.5 } = {}) {
  const host = document.createElement('div');
  host.style.cssText = 'position:fixed;left:-20000px;top:0;width:1800px;height:1100px;visibility:hidden;pointer-events:none;';
  document.body.appendChild(host);
  try {
    const { el, width, height } = renderBoard(host, cls, { mode: 'classroom', prefix: 'x' });
    el.setAttribute('width', width);
    el.setAttribute('height', height);
    const xml = new XMLSerializer().serializeToString(el);
    const url = URL.createObjectURL(new Blob([xml], { type: 'image/svg+xml;charset=utf-8' }));
    try {
      const img = await loadImage(url);
      const canvas = document.createElement('canvas');
      canvas.width = Math.round(width * scale);
      canvas.height = Math.round(height * scale);
      const ctx = canvas.getContext('2d');
      ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
      const blob = await new Promise((res) => canvas.toBlob(res, 'image/png'));
      download(blob, `자리배치_${today()}.png`);
    } finally {
      URL.revokeObjectURL(url);
    }
  } finally {
    host.remove();
  }
}

function loadImage(url) {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => resolve(img);
    img.onerror = () => reject(new Error('이미지를 만들지 못했습니다.'));
    img.src = url;
  });
}

function today() {
  const d = new Date();
  const pad = (n) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
}

export function download(blob, filename) {
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob);
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(a.href), 1000);
}
