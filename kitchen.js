// 안쪽 주문 확인 패드
const PER_PAGE = 8;
let ORDERS = [], DONE = [], PAGE = 0, SEEN = null, OK = false;
const PENDING_DONE = new Map();   // 제작 완료 후 5초 되돌리기 대기 중
const LOCAL = new Map();          // 서버 반영 전 화면에 먼저 보여 줄 결제 상태

// 쟁반 색: 현금 = 검정(k) / 계좌이체 + 쿠폰 = 회색(g) / 계좌이체만 = 흰색(w)
const hasCoupon = o => (Number(o.c1000) || 0) + (Number(o.c2000) || 0) > 0;
const trayKind = o => o.pay === 'cash' ? 'k' : hasCoupon(o) ? 'g' : 'w';
const payLabel = o => ({ k: '결제 완료', g: '입금·쿠폰 확인', w: '입금 확인' })[trayKind(o)];
const isBlack = o => trayKind(o) !== 'w';
const isPaid = o => (LOCAL.has(o.id) ? LOCAL.get(o.id) : o.payStatus) === '결제완료';

function visible() { return ORDERS.filter(o => !PENDING_DONE.has(o.id)); }

// 메뉴가 많으면 세로 2칸
function trayTall(o) {
  const w = o.lines.reduce((s, l) => s + (l.vend ? 2 : 1) + (l.shots && l.tumb ? 1 : 0) + (String(l.name).length > 9 && (l.shots || l.tumb) ? 0.5 : 0), 0);
  return w > 5;
}
function amountHtml(o) {
  const sub = Number(o.sub) || 0, td = Number(o.td) || 0, cd = Number(o.cd) || 0;
  const parts = [];
  if (td) parts.push(`텀블러 −${won(td)}`);
  if (cd) {
    const kinds = [Number(o.c1000) ? `1천×${o.c1000}` : '', Number(o.c2000) ? `2천×${o.c2000}` : ''].filter(Boolean).join(', ');
    parts.push(`쿠폰 −${won(cd)}${kinds ? ` (${kinds})` : ''}`);
  }
  const detail = parts.length ? `<div class="amt-d">원래 ${won(sub)} · ${parts.join(' · ')}</div>` : '';
  return `<div class="amtbox">${detail}<div class="amt-t"><span>${parts.length ? '최종 금액' : '결제 금액'}</span><b>${won(o.total)}</b></div></div>`;
}
function trayHtml(o, style) {
  const kind = trayKind(o); const paid = isPaid(o);
  const payTxt = o.pay === 'cash' ? (hasCoupon(o) ? '현금 · 쿠폰' : '현금') : (hasCoupon(o) ? '계좌이체 · 쿠폰' : '계좌이체');
  const name = o.nameImg && !o.name ? `<img src="${o.nameImg}" alt="손글씨 이름">` : esc(o.name || '(이름 없음)');
  const lines = o.lines.map(l => l.vend
    ? `<div style="font-size:15px;font-weight:700;margin-top:4px">자판기 계좌이체</div><div class="vend">현금 ${won(l.amount)} 전달</div>`
    : `<div class="ol"><span class="tt ${l.temp === '핫' ? 'hot' : 'ice'}">${esc(l.temp || '')}</span>
        <span>${esc(l.name)}${l.shots ? `<span class="sh">샷+${l.shots}</span>` : ''}${l.tumb ? `<span class="tu">텀블러${l.tumb}개</span>` : ''}</span>
        <span class="qq">${l.qty}${l.temp ? '잔' : '개'}</span></div>`).join('');
  const payBtn = paid ? `<span class="paid">✓ ${payLabel(o)}</span>`
    : `<button class="paybtn" data-k="pay" data-id="${esc(o.id)}">${payLabel(o)}</button>`;
  return `<div class="tray ${kind}" style="${style || ''}"><div class="hd"><span class="num">${o.no}</span><span class="tm">${esc(String(o.time).slice(0, 5))}</span><span class="pay">${payTxt}</span><button class="del" data-k="del" data-id="${esc(o.id)}">삭제</button></div>
    <div class="nm">${name}</div><div class="lines">${lines}</div>${amountHtml(o)}
    <div class="ft"><button class="mk" data-k="done" data-id="${esc(o.id)}">제작 완료</button><div>${payBtn}</div></div></div>`;
}

// 4칸 × 2줄 판에 왼쪽→오른쪽, 위→아래로 배치 (긴 주문은 세로 2칸). 자리가 없으면 다음 페이지
function layoutPages(list) {
  const pages = []; let grid, cur, items;
  const fresh = () => { grid = [[0, 0, 0, 0], [0, 0, 0, 0]]; cur = 0; items = []; pages.push(items); };
  fresh();
  list.forEach(o => {
    const h = trayTall(o) ? 2 : 1;
    const tryPlace = () => {
      for (let i = cur; i < 8; i++) {
        const r = Math.floor(i / 4), c = i % 4;
        if (r + h > 2) continue;
        if (grid[r][c] || (h === 2 && grid[1][c])) continue;
        grid[r][c] = 1; if (h === 2) grid[1][c] = 1;
        items.push({ o, r, c, h }); cur = i + 1; return true;
      }
      return false;
    };
    if (!tryPlace()) { fresh(); tryPlace(); }
  });
  return pages;
}

function render() {
  const list = visible();
  const laid = layoutPages(list); const pages = laid.length;
  PAGE = Math.min(PAGE, pages - 1);
  const slice = list.length ? laid[PAGE] : [];
  $('#grid').innerHTML = slice.length ? slice.map(it => trayHtml(it.o, `grid-row:${it.r + 1} / span ${it.h};grid-column:${it.c + 1}`)).join('') : '<div class="k-empty">대기 중인 주문이 없어요</div>';
  $('#pageNo').textContent = (PAGE + 1) + ' / ' + pages;
  $('#prev').disabled = PAGE === 0; $('#next').disabled = PAGE >= pages - 1;
  $('#kcount').innerHTML = `대기 <b>${list.length}</b>건 · 완료 <b>${DONE.length + PENDING_DONE.size}</b>건`;
}

async function poll() {
  try {
    const r = await apiGet('orders');
    ORDERS = r.orders || []; DONE = r.done || [];
    // 서버가 이미 반영한 결제 상태는 지역 표시 정리
    ORDERS.forEach(o => { if (LOCAL.has(o.id) && LOCAL.get(o.id) === o.payStatus) LOCAL.delete(o.id); });
    const ids = new Set(ORDERS.map(o => o.id));
    if (SEEN && ORDERS.some(o => !SEEN.has(o.id))) beep();
    SEEN = ids;
    setConn(true);
    render();
  } catch (e) { setConn(false); }
}
function setConn(ok) {
  OK = ok; const c = $('#conn');
  c.textContent = ok ? (isDemo() ? '● 데모 모드' : '● 연결됨') : '● 연결 끊김';
  c.style.color = ok ? '#7be08f' : '#ff8a73';
}

async function setPay(id) {
  LOCAL.set(id, '결제완료'); render();
  try { await apiPost('status', { id, field: 'pay', value: 'paid' }); }
  catch (e) { LOCAL.delete(id); render(); toast('저장하지 못했어요. 다시 눌러 주세요'); }
}
function askDone(id) {
  const o = ORDERS.find(x => x.id === id); if (!o) return;
  if (!isPaid(o)) {
    const el = document.createElement('div'); el.className = 'overlay';
    el.innerHTML = `<div class="dialog" style="width:520px"><div class="h2">${o.no}번 · ${esc(o.name || '손글씨 이름')}</div>
      <div style="font-size:19px;margin:12px 0 24px;line-height:1.5">아직 <b style="color:#e0533d">${payLabel(o)}</b> 전이에요.<br>그래도 제작 완료로 넘길까요?</div>
      <div class="row-btn"><button class="btn sec" style="flex:1" data-x="no">취소</button><button class="btn" style="flex:1;background:#151217;color:#fff" data-x="yes">그래도 완료</button></div></div>`;
    $('#stage').appendChild(el);
    el.addEventListener('click', e => { const x = e.target.closest('[data-x]'); if (!x) return; el.remove(); if (x.dataset.x === 'yes') markDone(o); });
  } else markDone(o);
}
function markDone(o) {
  // 5초 동안 되돌리기 가능, 그 뒤 서버에 저장
  const tm = setTimeout(async () => {
    try { await apiPost('status', { id: o.id, field: 'make', value: 'done' }); PENDING_DONE.delete(o.id); poll(); }
    catch (e) { PENDING_DONE.delete(o.id); render(); toast('저장하지 못했어요. 다시 눌러 주세요'); }
  }, 5000);
  PENDING_DONE.set(o.id, tm); render();
  toast(`${o.no}번 제작 완료 <button class="btn" style="height:40px;font-size:16px;background:#ffd84d;color:#151217" id="undoBtn">되돌리기</button>`, 5000);
  const b = $('#undoBtn'); if (b) b.onclick = () => { clearTimeout(PENDING_DONE.get(o.id)); PENDING_DONE.delete(o.id); render(); $('#toast').classList.remove('show'); };
}

// ───────── 주문 삭제 (사유 + 비밀번호, 시트에는 '삭제'로 남음) ─────────
const DEL_REASONS = ['잘못 주문', '중복 주문', '손님 취소', '개인 사유', '기타'];
function askDelete(o, after) {
  if (!o) return;
  let reason = '';
  const el = document.createElement('div'); el.className = 'overlay'; el.style.zIndex = 700;
  const summary = o.lines.map(l => l.vend ? '자판기 ' + won(l.amount) : `${esc(l.temp)} ${esc(l.name)} ${l.qty}${l.temp ? '잔' : '개'}`).join(', ');
  el.innerHTML = `<div class="dialog" style="width:640px">
    <div class="h2" style="color:#c62828">${o.no}번 주문을 정말 삭제하시겠습니까?</div>
    <div class="sub" style="font-size:17px;margin:8px 0 16px">${esc(o.name || '손글씨 이름')} · ${summary} · ${won(o.total)}<br>시트에는 지워지지 않고 <b>'삭제'</b>와 사유가 기록돼요.</div>
    <div style="font-weight:800;margin-bottom:8px">삭제 사유</div>
    <div class="reasons">${DEL_REASONS.map(r => `<button data-r="${r}">${r}</button>`).join('')}</div>
    <input class="field" id="delMemo" maxlength="60" placeholder="자세한 사유 (선택, '기타'는 꼭 적어 주세요)" style="margin-top:10px">
    <div style="font-weight:800;margin:16px 0 8px">비밀번호</div>
    <input class="field" id="delPin" type="password" inputmode="numeric" autocomplete="off" placeholder="삭제 비밀번호">
    <div class="row-btn" style="margin-top:20px"><button class="btn sec" style="flex:1" data-x="no">취소</button><button class="btn" style="flex:1;background:#c62828;color:#fff" data-x="yes">삭제하기</button></div></div>`;
  $('#stage').appendChild(el);
  el.addEventListener('click', async e => {
    const r = e.target.closest('[data-r]');
    if (r) { reason = r.dataset.r; $$('[data-r]', el).forEach(b => b.classList.toggle('on', b === r)); return; }
    const x = e.target.closest('[data-x]'); if (!x) return;
    if (x.dataset.x === 'no') { el.remove(); return; }
    const memo = $('#delMemo', el).value.trim(); const pin = $('#delPin', el).value.trim();
    if (!reason) { toast('삭제 사유를 골라 주세요'); return; }
    if (reason === '기타' && !memo) { toast("'기타'는 사유를 적어 주세요"); return; }
    if (!pin) { toast('비밀번호를 넣어 주세요'); return; }
    x.disabled = true;
    try {
      await apiPost('status', { id: o.id, field: 'delete', value: memo ? reason + ' - ' + memo : reason, pin });
      el.remove(); ORDERS = ORDERS.filter(y => y.id !== o.id); DONE = DONE.filter(y => y.id !== o.id); render();
      toast(`${o.no}번 주문을 삭제했어요 (${esc(reason)})`); if (after) after(); poll();
    } catch (err) {
      x.disabled = false;
      toast(/pin/.test(err.message) ? '비밀번호가 맞지 않아요' : '삭제하지 못했어요. 다시 눌러 주세요');
      if (/pin/.test(err.message)) { $('#delPin', el).value = ''; $('#delPin', el).focus(); }
    }
  });
}

function showHistory() {
  const el = document.createElement('div'); el.className = 'overlay';
  const rows = DONE.length ? DONE.map(o => `<div class="hr"><b style="font-size:22px">${o.no}</b><span>${esc(String(o.time).slice(0, 5))}</span>
      <span>${esc(o.name || '손글씨')} · ${o.lines.map(l => l.vend ? '자판기 ' + won(l.amount) : esc(l.temp + ' ' + l.name) + ' ' + l.qty).join(', ')}</span>
      <span>${o.pay === 'cash' ? '현금' : '계좌'} ${won(o.total)}</span><span style="display:flex;gap:6px"><button class="btn sec" style="height:44px;font-size:16px;padding:0 12px" data-x="restore" data-id="${esc(o.id)}">복구</button><button class="btn" style="height:44px;font-size:16px;padding:0 12px;background:#fdecec;color:#c62828" data-x="del" data-id="${esc(o.id)}">삭제</button></span></div>`).join('')
    : '<div class="sub" style="padding:30px 0;text-align:center">오늘 완료된 주문이 없어요</div>';
  el.innerHTML = `<div class="dialog hist"><div class="h2">오늘 완료 내역 <small>최근 40건</small></div><div style="margin:10px 0">${rows}</div>
    <div class="row-btn" style="justify-content:flex-end"><button class="btn pri" data-x="close">닫기</button></div></div>`;
  $('#stage').appendChild(el);
  el.addEventListener('click', async e => {
    const x = e.target.closest('[data-x]'); if (!x) return;
    if (x.dataset.x === 'close') el.remove();
    if (x.dataset.x === 'del') { const o = DONE.find(y => y.id === x.dataset.id); el.remove(); askDelete(o); return; }
    if (x.dataset.x === 'restore') {
      try { await apiPost('status', { id: x.dataset.id, field: 'make', value: 'wait' }); el.remove(); toast('주문을 다시 올렸어요'); poll(); }
      catch (err) { toast('복구하지 못했어요'); }
    }
  });
}

function init() {
  const PREVIEW = /preview/.test(location.search + location.hash);
  if (!PREVIEW && settings().role !== 'kitchen') { const s = settings(); s.role = 'kitchen'; saveSettings(s); }
  applyTheme({ snow: false }); fitStage();   // 직원 화면은 눈 효과 없이
  const d = new Date(); $('#kdate').textContent = `${d.getFullYear()}.${String(d.getMonth() + 1).padStart(2, '0')}.${String(d.getDate()).padStart(2, '0')}`;
  $('#grid').addEventListener('click', e => {
    const b = e.target.closest('[data-k]'); if (!b) return;
    if (b.dataset.k === 'pay') setPay(b.dataset.id);
    if (b.dataset.k === 'done') askDone(b.dataset.id);
    if (b.dataset.k === 'del') askDelete(ORDERS.find(x => x.id === b.dataset.id));
  });
  $('#prev').onclick = () => { PAGE = Math.max(0, PAGE - 1); render(); };
  $('#next').onclick = () => { PAGE++; render(); };
  $('#histBtn').onclick = showHistory;
  $('#startBtn').onclick = () => { $('#startOv').remove(); beep(); };
  longPress($('#ktitle'), 5000, () => openSettings());
  render(); poll();
  setInterval(poll, Math.max(2, settings().poll) * 1000);
  // 날짜가 바뀌면 새로고침 (주문번호 1번부터)
  setInterval(() => { const n = new Date(); if (n.getDate() !== d.getDate()) location.reload(); }, 60000);
  startVersionCheck(() => visible().length === 0);
}
init();
