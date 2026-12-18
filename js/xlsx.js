// 엑셀(.xlsx) 첫 번째 시트를 행 배열로 읽음. 외부 라이브러리 없이 브라우저 기능만 사용.
// .xlsx는 ZIP 안에 XML이 들어 있는 형식. 옛날 .xls(이진 형식)는 읽지 못함.

const REL_NS = 'http://schemas.openxmlformats.org/officeDocument/2006/relationships';

export function isOldXls(buffer) {
  const b = new Uint8Array(buffer, 0, Math.min(8, buffer.byteLength));
  return b[0] === 0xd0 && b[1] === 0xcf && b[2] === 0x11 && b[3] === 0xe0;
}

function unzip(buffer) {
  const view = new DataView(buffer);
  let eocd = -1;
  for (let i = buffer.byteLength - 22; i >= Math.max(0, buffer.byteLength - 65557); i--) {
    if (view.getUint32(i, true) === 0x06054b50) { eocd = i; break; }
  }
  if (eocd < 0) throw new Error('엑셀 파일이 아니거나 손상된 파일입니다.');
  const count = view.getUint16(eocd + 10, true);
  let p = view.getUint32(eocd + 16, true);
  const entries = new Map();
  const dec = new TextDecoder();
  for (let i = 0; i < count; i++) {
    if (view.getUint32(p, true) !== 0x02014b50) break;
    const method = view.getUint16(p + 10, true);
    const csize = view.getUint32(p + 20, true);
    const nameLen = view.getUint16(p + 28, true);
    const extraLen = view.getUint16(p + 30, true);
    const commentLen = view.getUint16(p + 32, true);
    const local = view.getUint32(p + 42, true);
    const name = dec.decode(new Uint8Array(buffer, p + 46, nameLen));
    const start = local + 30 + view.getUint16(local + 26, true) + view.getUint16(local + 28, true);
    entries.set(name, { method, csize, start });
    p += 46 + nameLen + extraLen + commentLen;
  }
  return entries;
}

async function readEntry(buffer, e) {
  const data = new Uint8Array(buffer, e.start, e.csize);
  if (e.method === 0) return new TextDecoder().decode(data);
  if (e.method !== 8) throw new Error('읽을 수 없는 압축 방식의 엑셀 파일입니다.');
  const stream = new Blob([data]).stream().pipeThrough(new DecompressionStream('deflate-raw'));
  return new Response(stream).text();
}

const xml = (s) => new DOMParser().parseFromString(s, 'application/xml');
const tags = (node, name) => [...node.getElementsByTagNameNS('*', name)];

function colIndex(ref) {
  let n = 0;
  for (const ch of ref.replace(/\d+$/, '')) n = n * 26 + (ch.charCodeAt(0) - 64);
  return n - 1;
}

export async function readXlsx(buffer) {
  const entries = unzip(buffer);
  const get = async (name) => (entries.has(name) ? readEntry(buffer, entries.get(name)) : null);

  // 첫 번째 시트 위치 찾기
  let sheetPath = 'xl/worksheets/sheet1.xml';
  const wb = await get('xl/workbook.xml');
  const rels = await get('xl/_rels/workbook.xml.rels');
  if (wb && rels) {
    const sheet = tags(xml(wb), 'sheet')[0];
    const rid = sheet && (sheet.getAttributeNS(REL_NS, 'id') || sheet.getAttribute('r:id'));
    const rel = tags(xml(rels), 'Relationship').find((r) => r.getAttribute('Id') === rid);
    if (rel) {
      const t = rel.getAttribute('Target');
      sheetPath = t.startsWith('/') ? t.slice(1) : `xl/${t}`;
    }
  }

  const ss = await get('xl/sharedStrings.xml');
  const strings = ss ? tags(xml(ss), 'si').map((si) => tags(si, 't').map((t) => t.textContent).join('')) : [];

  const sheetXml = await get(sheetPath);
  if (!sheetXml) throw new Error('엑셀 파일에서 시트를 찾지 못했습니다.');

  const rows = [];
  for (const row of tags(xml(sheetXml), 'row')) {
    const cells = [];
    let next = 0;
    for (const c of tags(row, 'c')) {
      const ref = c.getAttribute('r');
      const idx = ref ? colIndex(ref) : next;
      next = idx + 1;
      const type = c.getAttribute('t');
      const v = tags(c, 'v')[0]?.textContent ?? '';
      if (type === 's') cells[idx] = strings[+v] ?? '';
      else if (type === 'inlineStr') cells[idx] = tags(c, 't').map((t) => t.textContent).join('');
      else cells[idx] = v;
    }
    rows.push(Array.from(cells, (x) => x ?? ''));
  }
  return rows;
}
