/**
 * 소원 트리 - Google Apps Script (스프레드시트에 연결된 스크립트)
 *
 * 1) 스프레드시트 > 확장 프로그램 > Apps Script 에 이 코드 전체를 붙여넣기
 * 2) 프로젝트 설정 > 스크립트 속성 에 아래 두 개 추가
 *      ADMIN_PASSWORD : 관리자 비밀번호 (직접 정한 값, 어디에도 적어 두지 마세요) → 관리자 쓰기, 승인, 삭제
 *      ※ 사진은 내 구글 드라이브 '소원트리 사진' 폴더에 저장됩니다 (링크가 있는 사람 보기 가능).
 *      (선택) WRITE_PASSWORD : 기본 쓰기에도 비밀번호를 걸고 싶을 때만 추가.
 *                       없으면 누구나 기본 쓰기 가능 (승인 후 공개)
 *    비밀번호는 코드에 적지 않습니다. GitHub에 코드가 공개되어도 안전하도록.
 * 3) 함수 선택 > setup 실행 (권한 허용)
 * 4) 배포 > 새 배포 > 웹 앱 / 실행: 나 / 액세스: 모든 사용자 → /exec 주소 복사
 */

const SHEET_NAME = 'wishes';
const HEADERS = ['id', 'createdAt', 'level', 'grade', 'author', 'message', 'status', 'source', 'ban', 'photo'];
const NCOL = HEADERS.length;
const LEVELS = ['kinder', 'elem', 'middle', 'high', 'deaf', 'major', 'staff', 'principal'];
const MAX_MSG = 300, MAX_AUTHOR = 30, MAX_GRADE = 20, MAX_BAN = 10;
const MAX_PHOTO_BYTES = 6 * 1024 * 1024;   // 사진 1장 최대 6MB (화면에서 미리 줄여서 보냄)

function setup() {
  const sh = getSheet_();
  const p = PropertiesService.getScriptProperties();
  Logger.log('시트: ' + sh.getName());
  Logger.log('사진 폴더: ' + getPhotoFolder_().getName());   // 구글 드라이브 권한 요청
  Logger.log(p.getProperty('ADMIN_PASSWORD') ? '✅ ADMIN_PASSWORD 설정됨' : '⚠️ ADMIN_PASSWORD 를 스크립트 속성에 추가해 주세요.');
  Logger.log(p.getProperty('WRITE_PASSWORD') ? '✅ WRITE_PASSWORD 설정됨' : 'ℹ️ WRITE_PASSWORD 없음 → 누구나 기본 쓰기 가능');
}

function getSheet_() {
  const ss = SpreadsheetApp.getActiveSpreadsheet();
  let sh = ss.getSheetByName(SHEET_NAME);
  if (!sh) sh = ss.insertSheet(SHEET_NAME);
  if (sh.getLastRow() === 0) {
    sh.getRange(1, 1, 1, NCOL).setValues([HEADERS]).setFontWeight('bold');
    sh.setFrozenRows(1);
    sh.getRange(1, 1, sh.getMaxRows(), NCOL).setNumberFormat('@'); // 모든 칸 텍스트
    sh.setColumnWidth(6, 420);
  }
  const head = sh.getRange(1, 1, 1, NCOL).getDisplayValues()[0];   // 예전 시트에 새 열(반, 사진) 추가
  HEADERS.forEach((h, i) => { if (head[i] !== h) { sh.getRange(1, i + 1).setValue(h).setFontWeight('bold'); sh.getRange(1, i + 1, sh.getMaxRows(), 1).setNumberFormat('@'); } });
  return sh;
}

function json_(obj) {
  return ContentService.createTextOutput(JSON.stringify(obj)).setMimeType(ContentService.MimeType.JSON);
}

function readAll_() {
  const sh = getSheet_();
  const last = sh.getLastRow();
  if (last < 2) return [];
  return sh.getRange(2, 1, last - 1, NCOL).getDisplayValues()
    .filter(r => r[2] && r[5])
    .map(r => ({
      id: String(r[0]), createdAt: r[1], level: String(r[2]).trim(), grade: r[3], author: r[4], message: r[5],
      status: String(r[6] || 'approved').trim(),   // 시트에 직접 입력한 줄(상태 빈칸)은 승인으로 봄
      source: r[7] || 'sheet', ban: r[8] || '', photo: r[9] || ''
    }));
}

// ---------- 읽기: 트리 화면은 '승인된' 소원만 ----------
function doGet(e) {
  try {
    const action = (e && e.parameter && e.parameter.action) || 'list';
    if (action !== 'list') return json_({ ok: false, error: '알 수 없는 요청' });
    const pub = readAll_().filter(w => w.status === 'approved')
      .map(w => ({ id: w.id, createdAt: w.createdAt, level: w.level, grade: w.grade, ban: w.ban, author: w.author, message: w.message, photo: w.photo }));
    return json_({ ok: true, wishes: pub });
  } catch (err) {
    return json_({ ok: false, error: String(err) });
  }
}

// ---------- 쓰기 ----------
function doPost(e) {
  try {
    const b = JSON.parse((e && e.postData && e.postData.contents) || '{}');
    switch (b.action) {
      case 'verifyWrite': checkWrite_(b.writePassword); return json_({ ok: true });
      case 'submit':      checkWrite_(b.writePassword); rateLimit_(); return json_({ ok: true, added: addRows_(b.level, b.grade, [b], 'pending', 'basic') });   // b.ban 포함
      case 'verify':      checkAdmin_(b.password); return json_({ ok: true });
      case 'adminList':   checkAdmin_(b.password); return json_({ ok: true, wishes: readAll_() });
      case 'add':         checkAdmin_(b.password); return json_({ ok: true, added: addRows_(b.level, b.grade, b.items, 'approved', 'admin') });
      case 'addSamples':  checkAdmin_(b.password); return json_({ ok: true, added: addRows_(b.level, b.grade, b.items, null, 'sample') });
      case 'deleteSamples': checkAdmin_(b.password); return json_({ ok: true, deleted: deleteSamples_() });
      case 'setStatus':   checkAdmin_(b.password); return json_({ ok: true, changed: setStatus_(String(b.id || ''), b.status) });
      case 'delete':      checkAdmin_(b.password); return json_({ ok: true, deleted: deleteRow_(String(b.id || '')) });
    }
    return json_({ ok: false, error: '알 수 없는 요청' });
  } catch (err) {
    return json_({ ok: false, error: err && err.message ? err.message : String(err) });
  }
}

// 연속 실패 시 잠금(10분 동안 20회 실패하면 10분 잠금)
function fail_(msg) {
  const cache = CacheService.getScriptCache();
  const n = Number(cache.get('fails') || 0) + 1;
  cache.put('fails', String(n), 600);
  if (n >= 20) cache.put('locked', '1', 600);
  throw new Error(msg);
}
function notLocked_() {
  if (CacheService.getScriptCache().get('locked')) throw new Error('비밀번호를 너무 많이 틀렸어요. 10분 뒤에 다시 시도해 주세요.');
}
function checkAdmin_(pw) {
  const saved = PropertiesService.getScriptProperties().getProperty('ADMIN_PASSWORD');
  if (!saved) throw new Error('서버에 관리자 비밀번호(ADMIN_PASSWORD)가 설정되지 않았어요.');
  notLocked_();
  if (String(pw || '') !== saved) fail_('비밀번호가 틀렸어요.');
}
function checkWrite_(pw) {
  const p = PropertiesService.getScriptProperties();
  const w = p.getProperty('WRITE_PASSWORD');
  if (!w) return; // 기본 쓰기 비밀번호가 없으면 누구나
  notLocked_();
  const v = String(pw || '');
  if (v !== w && v !== p.getProperty('ADMIN_PASSWORD')) fail_('비밀번호가 틀렸어요.');
}
// 기본 쓰기 남용 방지: 1분에 40개까지
function rateLimit_() {
  const cache = CacheService.getScriptCache();
  const n = Number(cache.get('subs') || 0) + 1;
  if (n > 40) throw new Error('지금 소원이 너무 많이 들어오고 있어요. 잠시 후 다시 시도해 주세요.');
  cache.put('subs', String(n), 60);
}

// 수식으로 해석되지 않도록 정리
function clean_(s, max) {
  let v = String(s == null ? '' : s).replace(/\r/g, '').trim().slice(0, max);
  if (/^[=+\-@]/.test(v)) v = "'" + v;
  return v;
}

// items 의 각 줄은 자기 학교급(level)·학년(grade)을 가질 수 있음 (없으면 공통 값 사용)
// status 가 null 이면 각 줄의 status 사용 (예시 소원용)
function addRows_(level, grade, items, status, source) {
  items = Array.isArray(items) ? items.slice(0, 200) : [];
  items.forEach(it => { const lv = String(it.level || level || ''); if (LEVELS.indexOf(lv) < 0) throw new Error('학교급이 올바르지 않아요.'); });
  const now = Utilities.formatDate(new Date(), 'Asia/Seoul', 'yyyy-MM-dd HH:mm');
  const base = Date.now();
  const rows = items
    .map((it, i) => [String(base) + String(i).padStart(2, '0'), now, String(it.level || level), clean_(it.grade != null ? it.grade : grade, MAX_GRADE),
      clean_(it.author, MAX_AUTHOR), clean_(it.message, MAX_MSG),
      status || (it.status === 'pending' ? 'pending' : 'approved'), source, clean_(it.ban, MAX_BAN), ''])
    .filter(r => r[5]);
  // 사진은 구글 드라이브 '소원트리 사진' 폴더에 저장하고, 시트에는 파일 ID만 기록
  rows.forEach((r, i) => { const it = items[i]; if (it && it.photo) r[9] = savePhoto_(it.photo, r[0]); });
  if (!rows.length) throw new Error('소원 내용을 입력해 주세요.');
  const lock = LockService.getScriptLock();
  lock.waitLock(10000);
  try {
    const sh = getSheet_();
    sh.getRange(sh.getLastRow() + 1, 1, rows.length, NCOL).setNumberFormat('@').setValues(rows);
  } finally { lock.releaseLock(); }
  return rows.length;
}

// ---------- 사진 ----------
function getPhotoFolder_() {
  const p = PropertiesService.getScriptProperties();
  const id = p.getProperty('PHOTO_FOLDER_ID');
  if (id) { try { return DriveApp.getFolderById(id); } catch (e) {} }
  const f = DriveApp.createFolder('소원트리 사진');
  p.setProperty('PHOTO_FOLDER_ID', f.getId());
  return f;
}
function savePhoto_(dataUrl, name) {
  const m = String(dataUrl).match(/^data:(image\/(?:jpeg|png|webp));base64,([A-Za-z0-9+/=]+)$/);
  if (!m) throw new Error('사진 형식이 올바르지 않아요. (jpg, png만 가능)');
  const bytes = Utilities.base64Decode(m[2]);
  if (bytes.length > MAX_PHOTO_BYTES) throw new Error('사진이 너무 커요.');
  const file = getPhotoFolder_().createFile(Utilities.newBlob(bytes, m[1], name + '.' + m[1].split('/')[1]));
  try { file.setSharing(DriveApp.Access.ANYONE_WITH_LINK, DriveApp.Permission.VIEW); }
  catch (e) { throw new Error('사진 공유 설정이 막혀 있어요. 학교(기관) 구글 계정이라면 개인 계정으로 배포해 주세요.'); }
  return file.getId();
}

function findRow_(sh, id) {
  const last = sh.getLastRow();
  if (last < 2) return -1;
  const ids = sh.getRange(2, 1, last - 1, 1).getDisplayValues();
  for (let i = ids.length - 1; i >= 0; i--) if (String(ids[i][0]) === id) return i + 2;
  return -1;
}

function setStatus_(id, status) {
  if (['approved', 'pending'].indexOf(status) < 0) throw new Error('상태 값이 올바르지 않아요.');
  const lock = LockService.getScriptLock();
  lock.waitLock(10000);
  try {
    const sh = getSheet_();
    const r = findRow_(sh, id);
    if (r < 0) throw new Error('소원을 찾지 못했어요.');
    sh.getRange(r, 7).setValue(status);
    return 1;
  } finally { lock.releaseLock(); }
}

function deleteSamples_() {
  const lock = LockService.getScriptLock();
  lock.waitLock(10000);
  try {
    const sh = getSheet_();
    const last = sh.getLastRow();
    if (last < 2) return 0;
    const src = sh.getRange(2, 8, last - 1, 1).getDisplayValues();
    let n = 0;
    for (let i = src.length - 1; i >= 0; i--) if (String(src[i][0]) === 'sample') { sh.deleteRow(i + 2); n++; }
    return n;
  } finally { lock.releaseLock(); }
}

function deleteRow_(id) {
  if (!id) throw new Error('삭제할 소원을 찾지 못했어요.');
  const lock = LockService.getScriptLock();
  lock.waitLock(10000);
  try {
    const sh = getSheet_();
    const r = findRow_(sh, id);
    if (r < 0) throw new Error('이미 삭제되었거나 없는 소원이에요.');
    const photo = sh.getRange(r, 10).getDisplayValue();
    if (photo) { try { DriveApp.getFileById(photo).setTrashed(true); } catch (e) {} }   // 사진도 휴지통으로
    sh.deleteRow(r);
    return 1;
  } finally { lock.releaseLock(); }
}
