// 명단 읽기: 붙여넣은 글, CSV, 엑셀 표(행 배열)를 학생 목록으로 바꿈.
// 결과: { students: [{ number, name, nickname, gender }], skipped: 건너뛴 줄 수 }

const HEAD = {
  number: /^(번호|번|출석\s*번호|학번|no\.?|num(ber)?)$/i,
  name: /^(이름|성명|학생\s*이름|학생명|name)$/i,
  nickname: /^(닉네임|별명|별칭|nickname|nick)$/i,
  gender: /^(성별|gender|sex)$/i,
};

const isInt = (v) => /^\d{1,6}$/.test(v);
// 이름: 한글·영문으로 시작하고 숫자가 없음 ("2학년 3반" 같은 제목 줄을 거름)
const looksName = (v) => /^[가-힣A-Za-z][가-힣A-Za-z·.\-' ]{0,19}$/.test(v) && !isHeaderWord(v);
// 닉네임: 날짜·전화번호처럼 숫자가 이어진 값, 메일 주소는 제외
const looksNickname = (v) => v.length <= 15 && !/\d{2,}/.test(v) && !v.includes('@') && !isHeaderWord(v);

function isHeaderWord(v) {
  return Object.values(HEAD).some((re) => re.test(v));
}

export function genderOf(v) {
  if (/^(남|남자|남학생|m|male)$/i.test(v)) return 'M';
  if (/^(여|여자|여학생|f|female)$/i.test(v)) return 'F';
  return null;
}

function splitLine(line) {
  if (line.includes('\t')) return line.split('\t');
  if (line.includes(',')) return line.split(',');
  return line.split(/\s+/);
}

export function parseText(text) {
  const rows = text
    .replace(/\r\n?/g, '\n')
    .split('\n')
    .map((l) => l.trim())
    .filter(Boolean)
    .map(splitLine);
  return rowsToStudents(rows);
}

export function parseCsv(text) {
  const rows = [];
  let row = [];
  let cell = '';
  let quoted = false;
  for (let i = 0; i < text.length; i++) {
    const ch = text[i];
    if (quoted) {
      if (ch === '"' && text[i + 1] === '"') { cell += '"'; i++; }
      else if (ch === '"') quoted = false;
      else cell += ch;
    } else if (ch === '"') quoted = true;
    else if (ch === ',') { row.push(cell); cell = ''; }
    else if (ch === '\n' || ch === '\r') {
      if (ch === '\r' && text[i + 1] === '\n') i++;
      row.push(cell); rows.push(row); row = []; cell = '';
    } else cell += ch;
  }
  if (cell || row.length) { row.push(cell); rows.push(row); }
  return rows;
}

// 엑셀에서 저장한 CSV는 한글이 EUC-KR(CP949)인 경우가 많음
export function decodeText(buffer) {
  const bytes = new Uint8Array(buffer);
  try {
    return new TextDecoder('utf-8', { fatal: true }).decode(bytes).replace(/^\uFEFF/, '');
  } catch {
    return new TextDecoder('euc-kr').decode(bytes);
  }
}

export function rowsToStudents(rawRows) {
  const rows = rawRows
    .map((r) => r.map((c) => String(c ?? '').trim()))
    .filter((r) => r.some(Boolean));

  // 제목 행 찾기 (앞쪽 10행 안에 "이름"·"성명" 칸이 있으면)
  const headerAt = rows.slice(0, 10).findIndex((r) => r.some((c) => HEAD.name.test(c)));
  const out = [];
  let skipped = 0;

  if (headerAt >= 0) {
    const head = rows[headerAt];
    const col = (re) => head.findIndex((c) => re.test(c));
    const ci = { number: col(HEAD.number), name: col(HEAD.name), nickname: col(HEAD.nickname), gender: col(HEAD.gender) };
    const isStudentId = ci.number >= 0 && /학번/.test(head[ci.number]);
    skipped += headerAt; // 제목 행 위의 줄(표 제목 등)
    for (const r of rows.slice(headerAt + 1)) {
      const name = r[ci.name] ?? '';
      if (!looksName(name)) { skipped++; continue; }
      let number = ci.number >= 0 && isInt(r[ci.number] ?? '') ? +r[ci.number] : null;
      // 학번(예: 20315)이면 끝 두 자리가 번호
      if (number !== null && isStudentId && number >= 100) number %= 100;
      out.push({
        number,
        name,
        nickname: ci.nickname >= 0 ? (r[ci.nickname] ?? '').slice(0, 20) : '',
        gender: ci.gender >= 0 ? genderOf(r[ci.gender] ?? '') : null,
      });
    }
  } else {
    // 제목 행이 없으면 줄마다 추측: 첫 정수 = 번호, 첫 이름다운 값 = 이름, 그다음 값 = 닉네임
    for (const r of rows) {
      const cells = r.filter(Boolean);
      const nameIdx = cells.findIndex((c) => looksName(c) && !genderOf(c));
      if (nameIdx < 0) { skipped++; continue; }
      const numCell = cells.find(isInt);
      const gender = cells.map(genderOf).find(Boolean) ?? null;
      const nick = cells.slice(nameIdx + 1).find((c) => !isInt(c) && !genderOf(c) && looksNickname(c)) ?? '';
      out.push({ number: numCell ? +numCell : null, name: cells[nameIdx], nickname: nick, gender });
    }
  }

  // 번호가 없는 학생은 가장 큰 번호 다음부터 차례로
  let next = Math.max(0, ...out.map((s) => s.number ?? 0)) + 1;
  for (const s of out) if (s.number === null) s.number = next++;
  return { students: out, skipped };
}
