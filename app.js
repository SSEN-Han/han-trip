/* 출장 (HAN 앱) — 구글 시트 · Gmail 직접 연결 PWA */
'use strict';
{
const APP_VERSION = '1.5.9';
const DEMO = !!window.HAN_DEMO;   // 시안용: 서버 없이 예시 데이터
const C = window.HAN_CONFIG;

/* ---------- 공통 ---------- */
const $ = id => document.getElementById(id);
const mem = {};
/* 1.5.4: 공유 링크(…#view=중계주소|공유번호)로 연 보기 화면 — 연결 없는 폰은 저장해 둔 링크로 다시 엶. 저장 칸은 v: 로 따로 씀 */
const VIEWRAW = (() => {
  if(DEMO) return window.HAN_DEMO.view ? 'demo|demo' : '';
  const m = location.hash.match(/view=([^&\s]+)/);
  try{
    if(m){ let r; try{ r = decodeURIComponent(m[1]); }catch(e){ r = m[1]; } localStorage.setItem('han-viewlink', r); return r; }
    return localStorage.getItem('han-conn') ? '' : (localStorage.getItem('han-viewlink') || '');
  }catch(e){ return ''; }
})();
const SP = VIEWRAW ? 'v:' : '';
const store = {
  get(k){ k = SP + k; try{ return localStorage.getItem(k); }catch(e){ return k in mem ? mem[k] : null; } },
  set(k,v){ k = SP + k; try{ localStorage.setItem(k,v); }catch(e){ mem[k] = v; } },
  del(k){ k = SP + k; try{ localStorage.removeItem(k); }catch(e){ delete mem[k]; } },
  json(k, d){ try{ const v = this.get(k); return v ? JSON.parse(v) : d; }catch(e){ return d; } },
  put(k, v){ this.set(k, JSON.stringify(v)); }
};
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const W = '일월화수목금토';
const pD = s => { const [y,m,d] = String(s).slice(0,10).split('-').map(Number); return new Date(y, m-1, d); };
const fD = d => `${d.getMonth()+1}/${d.getDate()}(${W[d.getDay()]})`;
const ymd = d => `${d.getFullYear()}-${String(d.getMonth()+1).padStart(2,'0')}-${String(d.getDate()).padStart(2,'0')}`;
const sheetIdOf = url => (String(url || '').match(/\/spreadsheets\/d\/([\w-]+)/) || [])[1] || '';
const q = s => `'${String(s).replace(/'/g, "''")}'`;
let tt; const toast = m => { $('toast').textContent = m; $('toast').classList.add('on'); clearTimeout(tt); tt = setTimeout(() => $('toast').classList.remove('on'), 2600); };
function kstNow(){ const d = new Date(Date.now() + 9*3600e3); return d.toISOString().slice(0,19) + '+09:00'; }

/* ---------- 연결 (Apps Script 중계 주소 + 연결 키, 폰에만 저장) ---------- */
const conn = () => store.json('han-conn', null);
/* 회사 주소(…/a/macros/ssen-eng.com/s/…)는 로그인 화면으로 넘어가 앱에서 못 씀 → 일반 주소(…/macros/s/…)로 */
const plainUrl = u => String(u || '').trim().replace(/\/a\/macros\/[^\/]+\/(s\/)/, '/macros/$1');
const VIEW = (() => { if(!VIEWRAW) return null; const [u, tok] = VIEWRAW.split('|'); return DEMO ? { url: 'demo', tok: 'demo' } : /^https:\/\/script\.google\.com\//.test(u) && tok ? { url: plainUrl(u), tok } : null; })();
const WHO = ['HAN', 'KIM'];
function token(){ if(VIEW && !DEMO) return { url: VIEW.url, key: '' }; if(DEMO) return { url: 'demo', key: 'demo' }; const c = conn(); return c && c.url && c.key ? { url: plainUrl(c.url), key: c.key } : null; }
/* 연결 링크(…#connect=주소|키) 또는 「주소|키」 글에서 주소 · 키 꺼내기 */
function parseConnect(text){
  const s = String(text || '').trim(); let raw = s;
  const m = s.match(/connect=([^&\s]+)/); if(m){ try{ raw = decodeURIComponent(m[1]); }catch(e){ raw = m[1]; } }
  let [url, key] = raw.split('|').map(x => (x || '').trim()); url = plainUrl(url);
  return /^https:\/\/script\.google\.com\//.test(url) && key ? { url, key } : null;
}
/* 홈 화면 앱으로 열렸는지 (아이폰은 사파리와 홈 화면 앱이 저장 공간을 따로 씀) */
const isStandalone = () => navigator.standalone === true || (window.matchMedia && matchMedia('(display-mode: standalone)').matches);
/* 안드로이드(크롬): 앱 설치는 크롬이 주는 설치 창(beforeinstallprompt)으로, 없으면 메뉴 ⋮ → 「앱 설치」 안내. 알람은 아이폰=단축어, 안드로이드=시계 앱 알람 화면(intent SET_ALARM) */
const IS_ANDROID = /Android/i.test(navigator.userAgent);
let installEvt = null;
window.addEventListener('beforeinstallprompt', e => { e.preventDefault(); installEvt = e; });
function offerInstall(){
  if(isStandalone()) return;
  openSheet('홈 화면에 앱 설치', `<div class="gfoot" style="margin-top:0">연결은 저장했어요. 앱으로 설치하면 홈 화면 아이콘으로 바로 열려요.</div>
    ${installEvt ? '<button class="pbtn" id="instGo">앱 설치</button>' : '<div class="group" style="padding:12px 14px;line-height:1.7">크롬 오른쪽 위 메뉴 <b>⋮</b> → <b>「앱 설치」</b> (또는 「홈 화면에 추가」)</div>'}
    <button class="pbtn" id="instLater" style="background:none;color:var(--primary)">나중에</button>`);
  if($('instGo')) $('instGo').onclick = async () => { const e = installEvt; installEvt = null; closeSheet(); try{ e.prompt(); await e.userChoice; }catch(x){} };
  $('instLater').onclick = closeSheet;
}
function takeConnectLink(){
  if(!/connect=/.test(location.hash)) return;
  const link = location.href, c = parseConnect(link);
  history.replaceState(null, '', location.pathname);
  if(!c) return;
  const save = () => { if(plainUrl((conn() || {}).url) !== c.url) store.del('han-mailscan'); store.put('han-conn', { url: c.url, key: c.key }); store.del('han-badkey'); setTimeout(() => toast('연결했어요'), 300); };
  if(isStandalone()) return save();
  // 안드로이드 크롬은 브라우저와 설치한 앱이 저장 공간을 같이 씀 → 바로 저장하고 설치만 안내
  if(IS_ANDROID){ save(); setTimeout(offerInstall, 900); return; }
  // 사파리에서 열림: 홈 화면 앱에는 이 연결이 넘어가지 않으므로 먼저 안내
  setTimeout(() => {
    openSheet('먼저 홈 화면에 추가해 주세요', `<div class="gfoot" style="margin-top:0">아이폰은 사파리와 홈 화면 앱이 따로 저장해요.</div>
      <div class="group" style="padding:12px 14px;line-height:1.7">1. 아래 <b>[링크 복사]</b>를 누르세요<br>2. 공유 ⬆︎ → 「홈 화면에 추가」<br>3. 홈 화면 아이콘으로 열고 「연결하기」에 붙여 넣기</div>
      <button class="pbtn" id="cgCopy">링크 복사</button>
      <button class="pbtn" id="cgHere" style="background:none;color:var(--primary)">사파리에서 그냥 쓰기</button>`);
    $('cgCopy').onclick = async () => { try{ await navigator.clipboard.writeText(link); $('cgCopy').textContent = '복사됨 · 이제 홈 화면에 추가하세요'; }catch(e){ prompt('이 링크를 복사하세요', link); } };
    $('cgHere').onclick = () => { closeSheet(); save(); sync(true); };
  }, 200);
}
function login(){ openConnect(); }
class NeedLogin extends Error {}
async function rpc(action, args = {}){
  if(DEMO) return window.HAN_DEMO.rpc(action, args);
  const c = token(); if(!c) throw new NeedLogin();
  const r = await fetch(c.url, { method: 'POST', body: JSON.stringify(Object.assign(VIEW ? { share: VIEW.tok, action } : { key: c.key, action }, args)) });
  if(!r.ok){ const e = new Error('HTTP ' + r.status); e.status = r.status >= 500 ? r.status : 503; throw e; }
  const j = await r.json();
  if(!j.ok){ if(VIEW && j.error === 'NO_SHARE'){ viewOff(); throw new NeedLogin(); }
    if(j.error === 'BAD_KEY'){ store.put('han-badkey', { url: c.url, at: Date.now() }); store.del('han-conn'); toast('연결 키가 맞지 않아요. 키를 다시 받아 주세요'); throw new NeedLogin(); } const e = new Error(j.error); e.status = 400; throw e; }
  return j.data;
}
async function myEmail(){ return store.get('han-email') || ''; }

/* ---------- 데이터: ERP_TRIP ---------- */
const KIND = { '구조':'S', '용접':'W', '설치':'I' };
function tripFromRow(r, rowNo){
  let j = {}; try{ j = JSON.parse(r[3] || '{}'); }catch(e){}
  if(j.personal){ const nm = j.name || String(r[1] || '').trim() || '개인 여행';   // 개인 여행 (1.5.0): 내 드라이브 시트에만 있음
    return { id: r[0], row: rowNo, project: nm, owner: r[2], raw: j, personal: true, code: nm, kind: '개인 여행',
      start: j.start || '', end: j.end || '', traveler: '', inspector: '', phone: '', docs: {}, rev: j.rev || 0 }; }
  const checks = (j.checks || []).filter(c => c && c.kind);
  const codes = checks.map(c => `${KIND[c.kind] || 'E'}${c.round || 1}`);
  const proj = String(r[1] || '').trim();
  return { id: r[0], row: rowNo, project: proj, owner: r[2], raw: j,
    code: codes.length ? `${proj}-${codes.join(',')}` : proj,
    kind: checks.map(c => `${c.kind}검사 ${c.round || 1}차`).join(' · ') || '출장',
    start: j.start || '', end: j.end || '', traveler: j.traveler || '', inspector: j.inspector || '',
    phone: ((j.inspectorPhone || '').match(/0\d{1,2}-?\d{3,4}-?\d{4}/) || [''])[0],
    docs: (j.documents && j.documents.trip) || {}, rev: j.rev || 0 };
}
async function loadTrips(){
  const d = await rpc('trips'); const rows = d.rows || []; if(d.owner) store.set('han-email', d.owner);
  let trips = rows.map((r, i) => tripFromRow(r, i + 2)).filter(t => t.id && t.project && !t.personal);
  trips = trips.concat((d.mine || []).map((r, i) => tripFromRow(r, i + 2)).filter(t => t.id && t.personal));
  trips = withPendingPTrips(trips);
  store.put('han-trips', { at: Date.now(), trips });
  return trips;
}
/* 개인 여행: 아직 못 올린 만들기 · 고치기 · 지우기를 목록에 반영 (인터넷이 끊겨도 바로 보이게) */
const localPTrip = tr => tripFromRow([tr.id, tr.name, '', JSON.stringify({ personal: true, name: tr.name, start: tr.start, end: tr.end || tr.start, events: [] })], 0);
function withPendingPTrips(L){
  queue().filter(x => x.type === 'ptrip').forEach(op => {
    const tr = op.trip || {};
    if(op.op === 'add' && !L.some(t => t.id === tr.id)) L.push(localPTrip(tr));
    if(op.op === 'del') L = L.filter(t => t.id !== tr.id);
    if(op.op === 'edit'){ const x = L.find(t => t.id === tr.id); if(x){ Object.assign(x.raw, tr); x.code = x.project = tr.name || x.code; x.start = tr.start || x.start; x.end = tr.end || x.end; } }
  });
  return L;
}
const saveTripsCache = () => { const c = store.json('han-trips', null); store.put('han-trips', { at: c ? c.at : Date.now(), trips }); };

/* ---------- 데이터: SSEN_Note (업체명 · KEA 아이템) ---------- */
function expandTab(title){
  const toks = String(title).split(/[,&_\s]+/).filter(Boolean), out = [];
  let year = '';
  toks.forEach(t => { const m = t.match(/^(\d{2})-(\d{1,3})/); if(m){ year = m[1]; out.push(`${m[1]}-${m[2].padStart(3,'0')}`); } else if(/^\d{1,3}$/.test(t) && year) out.push(`${year}-${t.padStart(3,'0')}`); });
  return out;
}
function parseNote(values){
  const out = { company: '', items: [], sum: '' };
  const head = String((values[0] || [])[0] || '');
  if(head.includes('_')) out.company = head.split('_').slice(1).join('_').trim();
  const hi = values.findIndex(r => r && r.some(c => String(c).trim() === 'No') && r.some(c => String(c).trim() === 'Model'));
  if(hi < 0) return out;
  const H = values[hi].map(c => String(c).trim()), H2 = (values[hi + 1] || []).map(c => String(c).trim());
  const col = f => H.findIndex(f);
  const cNo = col(c => c === 'No'), cModel = col(c => c === 'Model'), cVol = col(c => /^Vol/.test(c)), cQty = col(c => c === 'Qty'), cSN = col(c => c === 'SN');
  const all = (lab) => H2.map((c,i) => c === lab ? i : -1).filter(i => i >= 0);
  const certs = all('Certificate Number'), insp = all('Inspector'), dates = all('Date');
  const V = (r, i) => i >= 0 ? String((r || [])[i] ?? '').trim() : '';
  const rows = []; let blank = 0;
  for(let i = hi + 2; i < values.length && blank < 2; i++){
    const r = values[i] || [];
    const has = [cNo, cModel, cSN, ...certs].some(c => V(r, c) && V(r, c) !== '-') || (V(r, cSN) === '-' && rows.length);
    if(!has){ blank++; continue; } blank = 0; rows.push(r);
  }
  const groups = []; rows.forEach(r => { if(V(r, cNo) || !groups.length) groups.push([r]); else groups[groups.length - 1].push(r); });
  groups.forEach(g => {
    const no = V(g[0], cNo) || String(groups.indexOf(g) + 1), model = V(g[0], cModel), vol = V(g[0], cVol);
    g.forEach((r, k) => out.items.push({ no: g.length > 1 ? `${no}-${k + 1}` : no, model: V(r, cModel) || model, vol: V(r, cVol) || vol,
      qty: V(r, cQty) || '1', sn: V(r, cSN), w: V(r, certs[0]), wi: [V(r, dates[0]), V(r, insp[0])].filter(Boolean).join(' · '),
      s: V(r, certs[1]), si: [V(r, dates[1]), V(r, insp[1])].filter(Boolean).join(' · ') }));
  });
  out.sum = `${groups.length}종${out.items.length}기`;
  return out;
}
/* ---------- 데이터: 출장 상세 (노트 · 경비 내역서, 한 번에) ---------- */
function expRows(v, first){
  const rows = [];
  (v || []).forEach((r, i) => { const g = k => String(r[k] ?? '').trim(); if((g(0) || g(4) || g(12) || g(23)) && !(g(12) === '내역' || g(20) === '단위' || g(23) === '금액')) rows.push({ at: first + i, a: g(0), e: g(4), i: g(8), m: g(12), u: g(20), x: g(23), ab: g(27), k: g(32) }); });
  return rows;
}
async function loadDetail(t){
  if(t.personal){   // 1.5.2: 개인 경비 = 개인 여행 파일의 「경비」 탭 (여행별)
    const d = await rpc('pexp', { op: 'list', tripId: t.id });
    return { note: null, meta: { personal: true, id: d.id, title: d.title, tab: '경비', gid: d.gid, units: null, files: {} }, rows: (d.rows || []).map(r => Object.assign({ k: '' }, r)) };
  }
  const d = await rpc('detail', { project: t.project, expenseId: sheetIdOf(t.docs.expense) });
  let n = { company: '', items: [], sum: '', gid: null };
  if(d.note){ n = parseNote(d.note.values); n.gid = d.note.gid; }
  const m = d.exp ? { id: d.exp.id, title: d.exp.title, tab: d.exp.tab, gid: d.exp.gid, units: d.exp.units || null, files: d.exp.files || {}, folder: d.exp.folder || '' } : null;
  return { note: n, meta: m, rows: d.exp ? expRows(d.exp.rows, d.exp.first) : [] };
}

/* ---------- 캐시 (출장별) ---------- */
const cacheKey = id => 'han-trip-' + id;
const tripCache = id => store.json(cacheKey(id), {});
const saveTripCache = (id, patch) => store.put(cacheKey(id), Object.assign(tripCache(id), patch));

/* ---------- 쓰기 대기열 (인터넷이 끊겨도 보관했다가 올림) ---------- */
const queue = () => store.json('han-queue', []);
const saveQueue = qu => store.put('han-queue', qu);
function enqueue(op){ const qu = queue(); qu.push(Object.assign({ qid: Date.now() + Math.random().toString(36).slice(2,6) }, op)); saveQueue(qu); renderStatus(); flush(); }
let flushing = false;
async function flush(){
  if(flushing || !navigator.onLine || !token()) return;
  flushing = true; let done = 0;
  try{
    for(const op of queue()){
      try{
        if(op.type === 'expense') op.result = await writeExpense(op);
        else if(op.type === 'todo') await writeTodo(op);
        else if(op.type === 'tpl'){ if(queue().some(x => x.type === 'tpl' && x.qid > op.qid)){ saveQueue(queue().filter(x => x.qid !== op.qid)); continue; } await rpc('tpl', { op: 'set', name: op.name, items: op.items }); }
        else if(op.type === 'event'){ const r = await rpc('event', { tripId: op.tripId, op: op.action, match: op.match, ev: op.ev }); const tr = trips.find(t => t.id === op.tripId); if(tr && r && r.events){ tr.raw.events = r.events; tr.rev = r.rev; } }
        else if(op.type === 'ptrip') await rpc('ptrip', { op: op.op, trip: op.trip });
        else if(op.type === 'editExpense' && op.meta && op.meta.personal) await rpc('pexp', { op: 'edit', tripId: op.tripId, eid: op.at, row: op.row });
        else if(op.type === 'delExpense' && op.meta && op.meta.personal) await rpc('pexp', { op: 'del', tripId: op.tripId, eid: op.at });
        else if(op.type === 'editExpense') await rpc('editExpense', { id: op.meta.id, tab: op.meta.tab, row: op.at, match: op.match, data: op.row });
        else if(op.type === 'delExpense') await rpc('delExpense', { id: op.meta.id, tab: op.meta.tab, row: op.at, match: op.match });
        saveQueue(queue().filter(x => x.qid !== op.qid)); done++;
        if(op.type === 'editExpense'){ toast('경비 수정을 시트에 저장했어요'); if(cur && cur.id === op.tripId) refreshCosts(true); }
        if(op.type === 'delExpense'){ toast('경비를 지웠어요'); if(cur && cur.id === op.tripId) refreshCosts(true); }
        if(op.type === 'expense'){ toast(op.meta && op.meta.personal ? '개인 경비에 기록했어요' : `경비 내역서 ${op.result}행에 기록했어요`); if(cur && cur.id === op.tripId) refreshCosts(true); }
      }catch(e){
        if(e instanceof NeedLogin) break;
        if(e.status >= 400 && e.status < 500 && e.status !== 429){ op.error = e.message; if(/Expense|event/.test(op.type)) toast('저장 실패: ' + e.message); saveQueue(queue().map(x => x.qid === op.qid ? op : x)); }
        else break;
      }
    }
  } finally { flushing = false; renderStatus(); }
  if(done && queue().length) return flush();   // 보내는 동안 새로 쌓인 것까지
}
window.addEventListener('online', flush);

async function writeExpense(op){
  if(op.meta && op.meta.personal){ const tr = trips.find(x => x.id === op.tripId); await rpc('pexp', { op: 'add', tripId: op.tripId, tripName: tr ? tr.code : '', eid: op.qid, row: op.row, raw: op.raw }); return 0; }
  const r = await rpc('addExpense', { id: op.meta.id, tab: op.meta.tab, row: op.row, raw: op.raw });
  return r.row;
}
async function writeTodo(op){
  const r = await rpc('todo', { tripId: op.tripId, op: op.action, k: op.key, done: op.done, n: op.n, item: op.item, items: op.items, keys: op.keys, who: op.who });
  const tr = trips.find(t => t.id === op.tripId); if(tr && r && r.prep){ tr.raw.prep = r.prep; tr.rev = r.rev; }
}

/* ---------- PDF: Gmail 첨부를 앱 안에 저장 (IndexedDB) ---------- */
let dbp;
function idb(){ return dbp || (dbp = new Promise((ok, no) => { const r = indexedDB.open('han-files', 1); r.onupgradeneeded = () => r.result.createObjectStore('f'); r.onsuccess = () => ok(r.result); r.onerror = () => no(r.error); })); }
async function fget(k){ const d = await idb(); return new Promise(ok => { const r = d.transaction('f').objectStore('f').get(k); r.onsuccess = () => ok(r.result || null); r.onerror = () => ok(null); }); }
async function fput(k, v){ const d = await idb(); return new Promise(ok => { const t = d.transaction('f', 'readwrite'); t.objectStore('f').put(v, k); t.oncomplete = () => ok(); t.onerror = () => ok(); }); }
async function fkeys(){ const d = await idb(); return new Promise(ok => { const r = d.transaction('f').objectStore('f').getAllKeys(); r.onsuccess = () => ok(r.result || []); r.onerror = () => ok([]); }); }
async function fsizes(){ const d = await idb(); return new Promise(ok => { const out = {}; const r = d.transaction('f').objectStore('f').openCursor();
  r.onsuccess = () => { const c = r.result; if(c){ out[c.key] = (c.value && c.value.size) || 0; c.continue(); } else ok(out); }; r.onerror = () => ok(out); }); }
async function fdel(keys){ const d = await idb(); return new Promise(ok => { const t = d.transaction('f', 'readwrite'), st = t.objectStore('f'); keys.forEach(k => st.delete(k)); t.oncomplete = () => ok(); t.onerror = () => ok(); }); }
async function fclear(){ const d = await idb(); return new Promise(ok => { const t = d.transaction('f', 'readwrite'); t.objectStore('f').clear(); t.oncomplete = () => ok(); t.onerror = () => ok(); }); }
const mailIdOf = url => (String(url || '').match(/#[^/]*\/([0-9a-f]{10,})/i) || [])[1] || '';
const mailUserOf = url => decodeURIComponent((String(url || '').match(/authuser=([^#&]+)/) || [])[1] || '');
function tripFiles(t){
  const seen = new Set(), out = [];
  (t.raw.events || []).forEach(e => (e.attachments || []).forEach(n => { const id = mailIdOf(e.mailUrl), k = `${id}/${n}`; if(id && !seen.has(k)){ seen.add(k); out.push({ key: k, id, name: n, user: mailUserOf(e.mailUrl) }); } }));
  return out;
}
const b64 = s => { const b = atob(s.replace(/-/g, '+').replace(/_/g, '/')); const u = new Uint8Array(b.length); for(let i = 0; i < b.length; i++) u[i] = b.charCodeAt(i); return u; };
let gotKeys = new Set(), dlState = null;
async function downloadFiles(t, bg){
  const me = (await myEmail()).toLowerCase();
  const files = tripFiles(t), mine = files.filter(f => !f.user || f.user.toLowerCase() === me);
  gotKeys = new Set(await fkeys());
  const todo = mine.filter(f => !gotKeys.has(f.key));
  const st = { total: mine.length, done: mine.length - todo.length, other: files.length - mine.length, fail: 0 };
  if(cur && cur.id === t.id){ dlState = st; renderDl(); }
  for(const f of todo){
    if(!bg && (!cur || cur.id !== t.id)) return;
    try{
      const d = await rpc('file', { id: f.id, name: f.name });
      await fput(f.key, new Blob([b64(d.data)], { type: d.mime || 'application/pdf' }));
      gotKeys.add(f.key); st.done++;
    }catch(e){ if(e instanceof NeedLogin) throw e; st.fail++; }
    if(cur && cur.id === t.id){ dlState = st; renderDl(); renderPlan(true); }
  }
  if(cur && cur.id === t.id){ dlState = st; renderDl(); }
}

/* ---------- 테마 ---------- */
const mq = window.matchMedia ? matchMedia('(prefers-color-scheme: dark)') : null;
const mode = () => store.get('han-theme') || 'system';
function applyTheme(){
  const m = mode(), dark = m === 'dark' || (m === 'system' && mq && mq.matches);
  document.documentElement.dataset.theme = dark ? 'dark' : 'light';
  document.querySelector('meta[name=theme-color]').content = getComputedStyle(document.documentElement).getPropertyValue('--bg').trim();
  document.querySelectorAll('[data-mode]').forEach(b => b.classList.toggle('on', b.dataset.mode === m));
}
if(mq) (mq.addEventListener ? mq.addEventListener('change', applyTheme) : mq.addListener(applyTheme));

/* ---------- 화면: 목록 ---------- */
let trips = [], cur = null, note = null, meta = null, costs = [], syncing = false, lastErr = '';
const OPNAME = { ptrip: '개인 여행', expense: '경비 추가', editExpense: '경비 수정', delExpense: '경비 삭제', event: '일정', todo: '할 일' };
function opText(op){
  const t = trips.find(x => x.id === op.tripId), code = t ? t.code : '';
  let d = '';
  if(op.type === 'expense' || op.type === 'editExpense') d = `${op.row.m} · ${fmtAmt(op.row.x, op.row.u)} ${op.row.u}`;
  else if(op.type === 'delExpense') d = `${op.match.m} · ${op.at}행`;
  else if(op.type === 'event') d = `${{ add: '추가', edit: '수정', del: '삭제' }[op.action] || ''} · ${(op.ev || op.match || {}).title || ''}`;
  else if(op.type === 'todo') d = op.action === 'addMany' ? `기본 할 일 ${op.items.length}개 추가` : op.action === 'delMany' ? '기본 할 일 되돌리기' : op.action === 'del' ? '삭제' : op.item ? `${op.action === 'edit' ? '수정' : '추가'} · ${op.item.title || (op.item.steps || []).join(' > ')}` : `${op.action === 'step' ? '단계' : '체크'} 변경`;
  else if(op.type === 'tpl') d = `내 기본 할 일 ${op.items.length}개 저장`;
  else if(op.type === 'ptrip') d = `${{ add: '만들기', edit: '수정', del: '삭제' }[op.op] || ''} · ${(op.trip || {}).name || ''}`;
  return { name: OPNAME[op.type] || op.type, code, d };
}
function openQueue(){
  const q = queue();
  if(!q.length){ closeSheet(); renderStatus(); return; }
  openSheet(`올리지 못한 변경 · ${q.length}건`, `<div class="group">${q.map(op => { const o = opText(op); return `<div class="cell"><div class="body"><div class="t" style="font-size:15px"><b>${esc(o.name)}</b>${o.code ? ' · ' + esc(o.code) : ''}</div><div class="m">${esc(o.d)}</div><div class="m" style="color:${op.error ? 'var(--danger)' : 'var(--warning)'}">${op.error ? '오류: ' + esc(op.error) : '올리는 중 · 연결되면 저장'}</div></div><button class="qdrop" data-q="${esc(op.qid)}" style="border:0;background:none;color:var(--danger);font-size:15px">버리기</button></div>`; }).join('')}</div>
    <button class="pbtn" id="qRetry">모두 다시 보내기</button><div class="gfoot">버리면 폰에서만 지워지고 시트는 그대로예요. 같은 경비를 여러 번 고치면 마지막 수정 1건만 남아요.</div>`);
  document.querySelectorAll('.qdrop').forEach(b => b.onclick = () => {
    const op = queue().find(x => x.qid === b.dataset.q); if(!op) return;
    if(!confirm(`"${opText(op).d}" 변경을 버릴까요?`)) return;
    saveQueue(queue().filter(x => x.qid !== b.dataset.q));
    if(cur && op.tripId === cur.id && /Expense|expense/.test(op.type)) refreshCosts(true);
    openQueue(); renderStatus();
  });
  $('qRetry').onclick = async () => { saveQueue(queue().map(x => { delete x.error; return x; })); closeSheet(); await flush(); renderStatus(); if(queue().length) toast(`아직 ${queue().length}건이 남았어요`); else toast('모두 저장했어요'); };
}
function renderStatus(){
  const c = store.json('han-trips', null), n = queue().length, err = queue().filter(x => x.error).length;
  const at = c ? new Date(c.at) : null;
  $('status').innerHTML = !token() && !c ? '' : `<span class="dot ${navigator.onLine && token() ? '' : 'off'}"></span>
    <span>${syncing ? '<span class="spin"></span> 맞추는 중' : at ? `${at.getMonth()+1}/${at.getDate()} ${String(at.getHours()).padStart(2,'0')}:${String(at.getMinutes()).padStart(2,'0')} 기준` : ''}</span>
    ${n ? `<a href="#" id="qOpen" style="color:var(--warning);text-decoration:none">올리지 못한 변경 ${n}건${err ? ` (오류 ${err})` : ''} ›</a>` : ''}
    ${!token() ? '<button id="reLogin">연결하기</button>' : '<button id="reSync">↻ 가져오기</button>'}
    ${lastErr ? `<span style="color:var(--danger)">${esc(lastErr)}</span>` : ''}`;
  if($('qOpen')) $('qOpen').onclick = e => { e.preventDefault(); openQueue(); };
  if($('reLogin')) $('reLogin').onclick = login;
  if($('reSync')) $('reSync').onclick = fetchAll;
}
const withRank = s => String(s || '').split(/\s*,\s*/).filter(Boolean).map(n => { const r = (C.RANKS || {})[n.trim()]; return r && !n.includes(r) ? `${n.trim()} ${r}` : n.trim(); }).join(', ');
const myName = () => (store.get('han-myname') || '').trim();
const who = () => myName() ? (store.get('han-who') || 'mine') : 'all';
const isMine = t => { if(t.personal) return true; const n = myName(); return !!n && String(t.traveler || '').replace(/\s/g,'').startsWith(n.replace(/\s/g,'')); };
function tripState(t){ const td = ymd(new Date()); if(t.raw.closed) return 'closed'; return t.end && t.end < td ? 'past' : (t.start && t.start <= td ? 'now' : 'soon'); }
function renderList(){
  renderStatus();
  if(!trips.length && !token()){
    $('tripList').innerHTML = token() ? `<div class="ghead">출장</div><div class="group"><div class="empty">${syncing ? '불러오는 중…' : 'ERP에 등록된 출장이 없어요.'}</div></div>`
      : `<div class="login"><p>받은 <b>연결 링크</b>를 복사해서<br>「연결하기」에 붙여 넣으면<br>ERP에 등록한 출장이 여기에 나와요.</p>${store.json('han-badkey', null) ? '<div class="note err" style="margin:0 0 12px">연결 키가 맞지 않아요.<br>받은 키(또는 연결 링크)를 다시 확인해 주세요.</div>' : ''}<button class="pbtn" id="loginBtn">연결하기</button></div>`;
    if($('loginBtn')) $('loginBtn').onclick = login;
    return;
  }
  const work = trips.filter(t => !t.personal), mineP = trips.filter(t => t.personal);
  const w = who(), shown = w === 'mine' ? work.filter(isMine) : work, hidden = work.length - shown.length;
  const g = { now: [], soon: [], past: [], closed: [] }; shown.forEach(t => g[tripState(t)].push(t));
  g.now.sort((a,b) => a.start.localeCompare(b.start)); g.soon.sort((a,b) => a.start.localeCompare(b.start)); g.past.sort((a,b) => b.start.localeCompare(a.start)); g.closed.sort((a,b) => b.start.localeCompare(a.start));
  const lab = { now: '진행 중', soon: '다가오는 출장', past: '지난 출장 · 마감 필요', closed: '마감됨' };   // 마감(PC [마감] 버튼과 같은 closed)은 맨 아래
  const seg = `<div class="seg" id="whoSeg" style="margin-top:8px"><button data-w="mine" class="${w === 'mine' ? 'on' : ''}">내 출장</button><button data-w="all" class="${w === 'all' ? 'on' : ''}">전체</button></div>`;
  const VERLINE = () => `<div class="status verline">v${APP_VERSION}</div>`;
  $('tripList').innerHTML = seg + (shown.length ? '' : `<div class="ghead">출장</div><div class="group"><div class="empty">${!work.length ? (syncing ? '불러오는 중…' : 'ERP에 등록된 출장이 없어요.') : myName() ? `출장자가 "${esc(myName())}"인 출장이 없어요.` : ''}</div></div>`) + ['now','soon','past','closed'].filter(k => g[k].length).map(k => `<div class="ghead">${lab[k]} · ${g[k].length}</div><div class="group">${g[k].map(t => {
    const co = tripCache(t.id).company || '';
    const per = t.start ? (() => { const a = pD(t.start), b = pD(t.end || t.start), n = Math.round((b - a) / 864e5) + 1; return `${fD(a)} ~ ${fD(b)} · ${n-1}박 ${n}일`; })() : '날짜 미정';
    const p = t.raw.prep || {}, its = todoItems(t), done = its.filter(x => x.done).length;
    return `<div class="cell press trow" data-id="${esc(t.id)}"><div class="body"><div class="t">${esc(t.code)} · ${esc(t.kind)}</div>
      <div class="m">${[co, withRank(t.traveler), t.inspector].filter(Boolean).map(esc).join(' · ')}</div><div class="m">${per}${(k === 'now' || k === 'soon') && its.length ? ` · 할 일 ${done}/${its.length}` : ''}</div></div>
      ${k === 'now' ? '<span class="badge">진행 중</span>' : k === 'past' ? '<span class="badge due">● 마감 필요</span>' : k === 'closed' ? '<span class="badge done">마감</span>' : ''}<span class="chev">›</span></div>`; }).join('')}</div>`).join('')
    + (w === 'mine' && hidden ? `<div class="gfoot">다른 사람 출장 ${hidden}건은 "전체"에서 볼 수 있어요.</div>` : '') + personalGroup(mineP) + VERLINE();
  document.querySelectorAll('.trow').forEach(r => r.onclick = () => openTrip(r.dataset.id));
  if($('ptAdd')) $('ptAdd').onclick = () => editPTrip(null);
  document.querySelectorAll('#whoSeg button').forEach(b => b.onclick = () => {
    if(b.dataset.w === 'mine' && !myName()){ toast('설정에서 내 이름을 먼저 넣어 주세요'); $('setBtn').onclick(); return; }
    store.set('han-who', b.dataset.w); renderList(); });
}
/* 개인 여행 묶음 (출장 목록 맨 아래) */
function perText(t){ if(!t.start) return '날짜 미정'; const a = pD(t.start), b = pD(t.end || t.start), n = Math.round((b - a) / 864e5) + 1; return `${fD(a)} ~ ${fD(b)} · ${n-1}박 ${n}일`; }
function personalGroup(L){
  const td = ymd(new Date()), up = L.filter(t => (t.end || t.start) >= td).sort((a,b) => a.start.localeCompare(b.start)), old = L.filter(t => !up.includes(t)).sort((a,b) => b.start.localeCompare(a.start));
  return `<div class="ghead">✈︎ 개인 여행${L.length ? ' · ' + L.length : ''}</div><div class="group">${up.concat(old).map(t => `<div class="cell press trow" data-id="${esc(t.id)}"><div class="body"><div class="t">${esc(t.code)}</div><div class="m">${perText(t)}</div></div>${tripState(t) === 'now' ? '<span class="badge">여행 중</span>' : ''}<span class="chev">›</span></div>`).join('')}
    <div class="cell press" id="ptAdd"><span class="body" style="color:var(--primary)">＋ 개인 여행 추가</span></div></div>
    <div class="gfoot">개인 여행은 내 구글 드라이브에만 저장돼요. 회사 출장 시트 · PC · 동료에게는 보이지 않아요.</div>`;
}
function editPTrip(t){
  openSheet(t ? '개인 여행 정보' : '개인 여행 추가', `<div class="group frm"><div class="cell"><input id="ptN" placeholder="이름 (예: 도쿄 가족여행)" value="${esc(t ? t.code : '')}"></div>
    <div class="cell"><span class="body">시작</span><input id="ptS" type="date" value="${esc(t ? t.start : '')}"></div>
    <div class="cell"><span class="body">끝</span><input id="ptE" type="date" value="${esc(t ? t.end : '')}"></div></div>
    <button class="pbtn" id="ptGo">${t ? '저장' : '만들기'}</button>${t ? '<button class="pbtn" id="ptDel" style="background:none;color:var(--danger)">이 여행 지우기</button>' : ''}
    <div class="gfoot">내 구글 드라이브의 「SSEN출장 개인 여행」 시트에만 저장돼요. 일정 가져오기 · 붙여넣기 · 알람은 출장과 같아요.</div>`);
  $('ptS').onchange = () => { if(!$('ptE').value || $('ptE').value < $('ptS').value) $('ptE').value = $('ptS').value; };
  $('ptGo').onclick = () => {
    const name = $('ptN').value.trim(), start = $('ptS').value, end = $('ptE').value || start;
    if(!name || !start){ toast('이름과 시작 날짜를 넣어 주세요'); return; }
    if(end < start){ toast('끝 날짜가 시작보다 앞이에요'); return; }
    if(t){
      Object.assign(t.raw, { name, start, end }); t.code = t.project = name; t.start = start; t.end = end;
      enqueue({ type: 'ptrip', op: 'edit', tripId: t.id, trip: { id: t.id, name, start, end } });
      saveTripsCache(); closeSheet(); renderPlan(true); renderPTripBar(); toast('저장했어요');
    } else {
      const id = 'p_' + Date.now().toString(36) + Math.random().toString(36).slice(2, 5), tr = { id, name, start, end };
      trips.push(localPTrip(tr)); enqueue({ type: 'ptrip', op: 'add', tripId: id, trip: tr });
      saveTripsCache(); closeSheet(); openTrip(id); toast('개인 여행을 만들었어요');
    }
  };
  if($('ptDel')) $('ptDel').onclick = () => {
    if(!confirm(`"${t.code}" 여행과 일정을 모두 지울까요?`)) return;
    trips = trips.filter(x => x.id !== t.id); store.del(cacheKey(t.id));
    enqueue({ type: 'ptrip', op: 'del', tripId: t.id, trip: { id: t.id, name: t.code } });
    saveTripsCache(); closeSheet(); showList(); toast('지웠어요');
  };
}
function renderPTripBar(){
  const b = $('ptBar'); if(!b) return;
  b.innerHTML = '';   // 1.5.2: 개인 여행 정보 · 수정은 개요 탭으로 옮김
}
function showList(){
  cur = null; document.body.classList.remove('personal'); document.body.classList.add('listmode'); $('v-list').classList.add('on'); $('v-trip').classList.remove('on');
  $('navLeft').style.display = 'none'; $('smallTitle').textContent = '출장'; renderList(); window.scrollTo(0,0); onScroll();
}
$('backBtn').onclick = showList;

/* ---------- 화면: 출장 ---------- */
const closedDays = new Set();
function openTrip(id){
  cur = trips.find(t => t.id === id); if(!cur) return;
  const c = tripCache(id); note = c.note || null; meta = c.meta || null; costs = c.costs || [];
  document.body.classList.remove('listmode'); $('v-list').classList.remove('on'); $('v-trip').classList.add('on'); $('navLeft').style.display = '';
  closedDays.clear(); clearSms(); dlState = null; RO = null;
  document.body.classList.toggle('personal', !!cur.personal); renderPTripBar();
  document.querySelector('#tabbar [data-t=docs]').classList.toggle('lock', !!cur.personal);
  fkeys().then(k => { gotKeys = new Set(k); renderPlan(true); });
  if(cur.personal){   // 1.5.2: 개인 여행도 하단 메뉴 4칸 (문서·사진만 잠금), 경비는 개인 파일 「경비」 탭
    tplBan = null; renderInfo(); renderPlan(); renderCosts(); buildBillTo(); showTab('info');
    if(token() && navigator.onLine) loadTripDetail(cur, !VIEW);   // 1.5.4: 개인 여행도 일정 첨부(PDF)를 받아 둠
    renderView();
    return;
  }
  tplBan = null; applyTpl(cur);
  renderInfo(); renderPlan(); renderDocs(); renderCosts(); buildBillTo(); showTab('info');
  if(token() && navigator.onLine) loadTripDetail(cur, !('note' in c));   // 1.3.1: PC처럼 이전 화면 먼저, 뒤에서 시트를 새로 읽음 (영수증 · 단위도 최신으로)
}
async function loadTripDetail(t, withFiles){
  try{
    const d = await loadDetail(t);
    if(cur !== t) return;
    const old = tripCache(t.id);
    if(!withFiles && JSON.stringify([old.note, old.meta, old.costs]) === JSON.stringify([d.note, d.meta, d.rows])) return;   // 바뀐 게 없으면 다시 그리지 않음
    note = d.note; meta = d.meta; setCosts(t, d.rows);
    saveTripCache(t.id, { note, meta, company: note && note.company, costs: d.rows });
    renderInfo(); if(!t.personal) renderDocs(); buildBillTo(); renderCosts();
    renderView();
    if(withFiles && cur === t && !VIEW) await downloadFiles(t);
  }catch(e){ if(e instanceof NeedLogin){ renderDl(); } }
}
function showTab(t){
  document.querySelectorAll('.tab').forEach(s => s.classList.toggle('on', s.id === 't-' + t));
  document.querySelectorAll('#tabbar button').forEach(b => b.classList.toggle('on', b.dataset.t === t));
  $('smallTitle').textContent = $('t-' + t).dataset.title; window.scrollTo(0,0); onScroll();
}
document.querySelectorAll('#tabbar button').forEach(b => b.onclick = () => { if(b.classList.contains('lock')){ toast('개인 여행에는 문서·사진이 없어요'); return; } showTab(b.dataset.t); });
const onScroll = () => $('nav').classList.toggle('scrolled', window.scrollY > 30);
window.addEventListener('scroll', onScroll, { passive: true });

/* 개요 · 할 일 */
function todoItems(t){
  const p = t.raw.prep || {}, done = p.done || {}, step = p.step || {}, items = p.items || [], order = p.order || [], out = [], used = new Set();
  const byId = Object.fromEntries(items.map(x => [x.id, x]));
  const push = (key, text, steps, tag, who) => { if(used.has(key)) return; used.add(key);
    const n = steps && steps.length ? Math.min(+step[key] || 0, steps.length) : 0;
    out.push({ key, text, steps, tag, who: who === 'KIM' ? 'KIM' : 'HAN', n, done: !!done[key] || !!(steps && steps.length && n >= steps.length) }); };
  order.forEach(k => { if(byId[k]) push(k, byId[k].title, byId[k].steps, null, byId[k].who); else if(k.startsWith('sug:')) push(k, k.slice(4), null, '추천'); });
  items.forEach(x => push(x.id, x.title, x.steps, null, x.who));
  return out.filter(x => x.text || (x.steps && x.steps.length));
}
function renderInfo(){
  const t = cur, co = (note && note.company) || tripCache(t.id).company || '';
  $('infoSub').innerHTML = VIEW ? `<b>✈︎ ${esc(t.code)}</b> · ${sharedBy(t)}` : t.personal ? `<b>✈︎ ${esc(t.code)}</b> · ${t.raw.share ? '공유 중인 개인 여행' : '나만 보는 개인 여행'}` : `<b>${esc(t.code)}</b>${co ? ' · ' + esc(co) : ''}`;
  const a = t.start ? pD(t.start) : null, b = t.end ? pD(t.end) : a, n = a ? Math.round((b - a) / 864e5) + 1 : 0;
  $('hero').innerHTML = `<div class="wide"><span class="kind">${esc(t.kind)}</span></div>
    <div class="wide"><div><div class="k">기간</div><div class="v">${a ? `${fD(a)} ~ ${fD(b)}` : '미정'}</div></div>${n ? `<span class="pill">${n-1}박 ${n}일</span>` : ''}</div>
    ${VIEW ? `<div class="wide"><div><div class="k">공유</div><div class="v">일정 · 경비는 보기만 · 할 일은 같이 써요</div></div></div>`
      : t.personal ? `<div class="wide"><div><div class="k">저장</div><div class="v">내 구글 드라이브 · SSEN출장 개인 여행</div></div><button class="sbtn" id="ptEdit">수정</button></div>`
      : `<div><div class="k">출장자</div><div class="v">${esc(withRank(t.traveler) || '-')}</div></div>
    <div><div class="k">검사원</div><div class="v">${esc(t.inspector || '-')}</div></div>`}
` + (t.raw.closed ? `<div class="wide closebar"><span>마감됨 · ${esc(t.raw.closed.at ? new Intl.DateTimeFormat('sv-SE', { timeZone: 'Asia/Seoul' }).format(new Date(t.raw.closed.at)) : '')} ${esc(t.raw.closed.by || '')}</span><button class="sbtn" id="closeBtn" data-on="">마감 풀기</button></div>`
    : tripState(t) === 'past' ? `<div class="wide closebar due"><span>● 기한이 지났어요. 경비 · 영수증 정리 후 마감</span><button class="sbtn blue" id="closeBtn" data-on="1">마감</button></div>` : '');
  if($('closeBtn')) $('closeBtn').onclick = () => setClosed(t, !!$('closeBtn').dataset.on);
  if($('ptEdit')) $('ptEdit').onclick = () => editPTrip(t);
  renderShare(t);
  const its = todoItems(t), open = its.filter(x => !x.done), done = its.filter(x => x.done), pend = queue().some(x => x.type === 'todo' && x.tripId === t.id);
  $('todoHead').textContent = `${t.personal ? '여행' : '출장'} 전 해야 할 일 · ${done.length}/${its.length}`;
  const label = x => x.steps && x.steps.length ? `<span class="chain">${x.steps.map((s, i) => `<span class="st ${x.done || i < x.n ? 'ok' : (i === x.n ? 'nx' : '')}" data-k="${esc(x.key)}" data-j="${i}">${esc(s)}</span>`).join('→')}</span>` : esc(x.text);
  const inT = x => !t.personal && tplHas(x), W2 = 144, wOn = whoOn(t);
  const chip = x => wOn ? `<button class="who ${x.who}" data-k="${esc(x.key)}">${x.who}</button>` : '';
  const cell = x => VIEW ? `<div class="cell${x.done ? ' done' : ''}"><input type="checkbox" class="chk" data-k="${esc(x.key)}"${x.done ? ' checked' : ''}><div class="body"><div class="t">${label(x)}</div></div>${chip(x)}</div>`
    : `<div class="sw two" data-w="${W2}"><button class="starx" data-k="${esc(x.key)}">${inT(x) ? '★<br>기본 빼기' : '☆<br>기본 추가'}</button><button class="delx" data-k="${esc(x.key)}">🗑<br>삭제</button><div class="cell${x.done ? ' done' : ''}"><input type="checkbox" class="chk" data-k="${esc(x.key)}"${x.done ? ' checked' : ''}><div class="body tdb" data-k="${esc(x.key)}"><div class="t">${label(x)}${inT(x) ? '<span class="tstar">★</span>' : ''}</div></div>${chip(x)}${x.tag && !x.done ? `<span class="pill" style="background:var(--secondary-tint);color:var(--secondary)">${esc(x.tag)}</span>` : ''}</div></div>`;
  $('tplBan').innerHTML = tplBan === t.id ? `<div class="note" style="display:flex;gap:8px;align-items:center;margin:10px 16px 0">⭐ 내 기본 할 일 ${tplN}개를 넣었어요<a href="#" id="tplUndo" style="margin-left:auto;color:var(--primary)">되돌리기</a></div>` : '';
  if($('tplUndo')) $('tplUndo').onclick = e => { e.preventDefault(); undoTpl(); };
  $('todo').innerHTML = open.map(cell).join('') || `<div class="empty">${its.length ? '모두 완료했어요 👍' : '할 일이 없어요.'}</div>`;
  $('doneBox').hidden = !done.length; $('todoDone').innerHTML = done.map(cell).join(''); $('todoDone').hidden = !showDone;
  $('doneTogT').textContent = `완료 ${done.length}개`; $('doneTog').classList.toggle('open', showDone);
  $('doneFoot').innerHTML = C.WRITE_TODO ? (pend ? '<span style="color:var(--warning)">● 아직 올리지 못했어요 · 연결되면 저장</span>' : (t.personal ? '<span style="color:var(--success)">● 내 드라이브에 저장</span>' : '<span style="color:var(--success)">● PC(ERP)와 같은 목록</span>')) : '';
  document.querySelectorAll('#todo .chk, #todoDone .chk').forEach(c => c.onchange = () => setTodo(c.dataset.k, c.checked));
  document.querySelectorAll('.chain .st').forEach(b => b.onclick = e => { e.preventDefault(); e.stopPropagation(); tapStep(b.dataset.k, +b.dataset.j); });
  document.querySelectorAll('#todo .who, #todoDone .who').forEach(b => b.onclick = e => { e.stopPropagation(); setWho(b.dataset.k); });
  $('todoWho').hidden = !wOn; $('todoWho').innerHTML = WHO.map(w => `<b class="${w}${w === addWho ? ' on' : ''}" data-w="${w}">${w}</b>`).join('');
  $('todoWho').querySelectorAll('b').forEach(b => b.onclick = () => { addWho = b.dataset.w; renderInfo(); });
  $('todoNew').placeholder = VIEW || wOn ? '할 일 추가' : '할 일 추가 (단계는 > 로 구분)';
  if(VIEW) $('doneFoot').innerHTML = pend ? '<span style="color:var(--warning)">● 아직 올리지 못했어요 · 연결되면 저장</span>' : `<span style="color:var(--success)">● 체크 · 추가는 ${esc(sharedName(t) || '보낸 사람')} 앱에도 바로 보여요</span>`;
  if(VIEW) return;
  bindSwipe('#todo', null, null); bindSwipe('#todoDone', null, null);
  document.querySelectorAll('#todo .starx, #todoDone .starx').forEach(b => b.onclick = () => toggleTpl(b.dataset.k));
  document.querySelectorAll('#todo .delx, #todoDone .delx').forEach(b => b.onclick = () => delTodo(b.dataset.k));
  document.querySelectorAll('.tdb').forEach(b => b.onclick = () => { const now = Date.now(); if(now - (+b.dataset.tap || 0) < 400){ b.dataset.tap = 0; editTodo(b.dataset.k); } else b.dataset.tap = now; });
}
/* 마감 · 풀기: ERP_TRIP 의 closed (PC [마감] 버튼과 같은 칸). 바로 저장하므로 인터넷 필요 */
async function setClosed(t, on){
  if(!(navigator.onLine && token())){ toast('인터넷이 연결되어 있을 때 할 수 있어요'); return; }
  if(!confirm(on ? `${t.code} 출장을 마감할까요?\n마감하면 목록 맨 아래 「마감됨」으로 내려가요.` : `${t.code} 마감을 풀까요?`)) return;
  const b = $('closeBtn'); if(b){ b.disabled = true; b.textContent = '저장 중…'; }
  try{
    const d = await rpc('close', { tripId: t.id, on, by: myName() });
    if(d.closed) t.raw.closed = d.closed; else delete t.raw.closed; t.raw.rev = d.rev;
    const c = store.json('han-trips', null); if(c){ const x = c.trips.find(y => y.id === t.id); if(x){ x.raw = t.raw; store.put('han-trips', c); } }
    renderInfo(); toast(on ? '마감했어요' : '마감을 풀었어요');
  }catch(e){ if(b){ b.disabled = false; b.textContent = on ? '마감' : '마감 풀기'; } toast('저장하지 못했어요: ' + (e.message || e)); }
}

/* 할 일: 삭제 · 수정 */
function prepOf(t){ const p = t.raw.prep = t.raw.prep || {}; p.items = p.items || []; p.done = p.done || {}; p.step = p.step || {}; p.order = p.order || []; return p; }
function delTodo(key){
  const p = prepOf(cur); p.items = p.items.filter(x => x.id !== key); p.order = p.order.filter(k => k !== key); delete p.done[key]; delete p.step[key];
  if(C.WRITE_TODO) enqueue({ type: 'todo', tripId: cur.id, action: 'del', key });
  renderInfo(); toast('이번 출장에서 지웠어요 (기본 목록은 그대로)');
}
function editTodo(key){
  const x = todoItems(cur).find(y => y.key === key); if(!x) return;
  const v = x.steps && x.steps.length ? x.steps.join(' > ') : x.text;
  openSheet('할 일 수정', `<div class="group"><label class="cell"><input id="tdEdit" style="text-align:left" value="${esc(v)}"></label></div>
    <div class="gfoot">단계는 <b>&gt;</b> 로 나눠요. 예: 통역공고 &gt; 컨텍</div><button class="pbtn" id="tdSave">저장</button>`);
  setTimeout(() => $('tdEdit').focus(), 50);
  $('tdSave').onclick = () => {
    const nv = $('tdEdit').value.trim(); if(!nv){ closeSheet(); return; }
    const parts = nv.split('>').map(s => s.trim()).filter(Boolean), item = parts.length > 1 ? { title: '', steps: parts } : { title: nv, steps: null };
    const p = prepOf(cur), it = p.items.find(y => y.id === key);
    if(it){ it.title = item.title; if(item.steps) it.steps = item.steps; else delete it.steps; if(C.WRITE_TODO) enqueue({ type: 'todo', tripId: cur.id, action: 'edit', key, item }); }
    else { const nu = Object.assign({ id: newId(), group: 'todo' }, item.steps ? item : { title: nv }); p.order = p.order.map(k => k === key ? nu.id : k); p.items.push(nu);
      if(C.WRITE_TODO){ enqueue({ type: 'todo', tripId: cur.id, action: 'del', key }); enqueue({ type: 'todo', tripId: cur.id, action: 'add', item: nu }); } }
    closeSheet(); renderInfo();
  };
}
const newId = () => crypto.randomUUID ? crypto.randomUUID() : Date.now().toString(36) + Math.random().toString(36).slice(2, 6);
/* 내 기본 할 일 (사람별 · 시트 [기본할일] 탭) */
const tplList = () => (store.json('han-tpl', null) || { items: [] }).items || [];
const tplSig = x => x.steps && x.steps.length ? x.steps.join('>') : String(x.text || x.title || '');
const tplHas = x => tplList().some(y => tplSig(y) === tplSig(x));
function saveTpl(items){ store.put('han-tpl', { name: myName(), items }); if(myName()) enqueue({ type: 'tpl', name: myName(), items }); }
function toggleTpl(key){
  if(!myName()){ toast('설정에서 내 이름을 먼저 넣어 주세요'); return; }
  const x = todoItems(cur).find(y => y.key === key); if(!x) return;
  const L = tplList(), sig = tplSig(x);
  if(L.some(y => tplSig(y) === sig)){ saveTpl(L.filter(y => tplSig(y) !== sig)); toast('내 기본 목록에서 뺐어요'); }
  else { saveTpl(L.concat([x.steps && x.steps.length ? { title: '', steps: x.steps } : { title: x.text }])); toast('내 기본 목록에 추가했어요 · 다음 출장부터 들어가요'); }
  closeSwipes(); renderInfo();
}
let tplBan = null, tplN = 0, tplIds = [];
function applyTpl(t){
  if(!C.WRITE_TODO || !isMine(t) || tripState(t) === 'past') return;
  const p = prepOf(t), L = tplList(); if(p.tplApplied || todoItems(t).length || !L.length) return;
  const items = L.map(x => Object.assign({ id: newId(), group: 'todo' }, x.steps && x.steps.length ? { title: '', steps: x.steps.slice() } : { title: x.title }));
  p.items = p.items.concat(items); p.tplApplied = true;
  enqueue({ type: 'todo', tripId: t.id, action: 'addMany', items });
  tplBan = t.id; tplN = items.length; tplIds = items.map(x => x.id);
}
function undoTpl(){
  const p = prepOf(cur); p.items = p.items.filter(x => !tplIds.includes(x.id));
  enqueue({ type: 'todo', tripId: cur.id, action: 'delMany', keys: tplIds });
  tplBan = null; renderInfo(); toast('되돌렸어요');
}
let showDone = false;
$('doneTog').onclick = () => { showDone = !showDone; renderInfo(); };
function setStep(key, n){
  const p = cur.raw.prep = cur.raw.prep || {}; p.step = p.step || {}; p.done = p.done || {};
  if(n > 0) p.step[key] = n; else delete p.step[key];
  delete p.done[key];
  if(C.WRITE_TODO) enqueue({ type: 'todo', tripId: cur.id, action: 'step', key, n });
  renderInfo();
}
function tapStep(key, j){ const x = todoItems(cur).find(y => y.key === key); if(!x) return; const n = x.done ? x.steps.length : x.n; setStep(key, j < n ? j : j + 1); }
function setTodo(key, on){
  const x = todoItems(cur).find(y => y.key === key);
  if(x && x.steps && x.steps.length) return setStep(key, on ? x.steps.length : 0);
  const p = cur.raw.prep = cur.raw.prep || {}; p.done = p.done || {};
  if(on) p.done[key] = true; else delete p.done[key];
  if(C.WRITE_TODO) enqueue({ type: 'todo', tripId: cur.id, action: 'done', key, done: on });
  renderInfo();
}
function addTodo(){
  const v = $('todoNew').value.trim(); if(!v) return;
  const parts = v.split('>').map(x => x.trim()).filter(Boolean);
  const item = Object.assign({ id: newId(), group: 'todo' }, parts.length > 1 && !VIEW ? { title: '', steps: parts } : { title: v });
  if(whoOn(cur)) item.who = addWho;
  const p = cur.raw.prep = cur.raw.prep || {}; (p.items = p.items || []).push(item);
  if(C.WRITE_TODO) enqueue({ type: 'todo', tripId: cur.id, action: 'add', item });
  $('todoNew').value = ''; renderInfo();
}
$('todoAddBtn').onclick = addTodo;
/* 1.5.4: 할 일 담당 HAN · KIM (공유한 개인 여행) — 칩을 누르면 바뀜 */
let addWho = VIEW ? 'KIM' : 'HAN';
const whoOn = t => !!(VIEW || (t && t.personal && (t.raw.share || ((t.raw.prep || {}).items || []).some(x => x.who))));
function setWho(key){
  const it = prepOf(cur).items.find(x => x.id === key); if(!it) return;
  it.who = it.who === 'KIM' ? 'HAN' : 'KIM';
  if(C.WRITE_TODO) enqueue({ type: 'todo', tripId: cur.id, action: 'who', key, who: it.who });
  renderInfo();
}
const sharedName = t => ((t.raw.share || {}).by || '').trim();
const sharedBy = t => sharedName(t) ? `${esc(sharedName(t))}님이 공유한 여행` : '공유받은 여행';
/* 공유 링크: 내 폰 개요 「공유」 칸 — 켜기 · 보내기 · 끄기 (인터넷 필요) */
const shareLink = t => { const c = token(); return c && t.raw.share && t.raw.share.tok ? `${new URL('./', location.href).href}#view=${encodeURIComponent(c.url + '|' + t.raw.share.tok)}` : ''; };
function renderShare(t){
  const box = $('shareBox'); if(!box) return;
  if(VIEW || !t.personal){ box.innerHTML = ''; return; }
  const on = !!(t.raw.share && t.raw.share.tok);
  box.innerHTML = `<div class="ghead">공유</div><div class="group shbox"><div class="cell"><div class="body"><div class="t">🔗 공유 링크 · ${on ? '켜짐' : '꺼짐'}</div><div class="m">${on ? '링크를 받은 사람은 일정 · 경비를 보고, 할 일은 같이 써요' : '켜면 가족에게 링크로 이 여행을 보여 줄 수 있어요 (일정 · 경비는 보기만, 할 일은 같이)'}</div></div></div>
    <div class="cell">${on ? '<button class="sbtn blue" id="shSend" style="flex:1">카톡 · 메시지로 보내기</button><button class="sbtn" id="shOff" style="margin-left:8px">링크 끄기</button>' : '<button class="sbtn blue" id="shOn" style="flex:1">공유 링크 만들기</button>'}</div></div>
    <div class="gfoot">${on ? '끄면 보낸 링크가 바로 막혀요. 다시 켜면 새 링크가 만들어져요.' : '링크를 아는 사람은 누구나 볼 수 있어요. 필요 없으면 끄세요.'}</div>`;
  if($('shOn')) $('shOn').onclick = () => setShare(t, true);
  if($('shOff')) $('shOff').onclick = () => { if(confirm('공유 링크를 끌까요?\n보낸 링크로는 더 이상 볼 수 없어요.')) setShare(t, false); };
  if($('shSend')) $('shSend').onclick = () => sendShare(t);
}
async function setShare(t, on){
  if(!(navigator.onLine && token())){ toast('인터넷이 연결되어 있을 때 할 수 있어요'); return; }
  const b = $(on ? 'shOn' : 'shOff'); if(b){ b.disabled = true; b.textContent = '저장 중…'; }
  try{
    const d = await rpc('ptrip', { op: 'share', tripId: t.id, on, by: myName() });
    if(d.share) t.raw.share = d.share; else delete t.raw.share; if(d.rev) t.raw.rev = d.rev;
    const c = store.json('han-trips', null); if(c){ const x = c.trips.find(y => y.id === t.id); if(x){ x.raw = t.raw; store.put('han-trips', c); } }
    renderInfo(); toast(on ? '공유 링크를 만들었어요' : '공유 링크를 껐어요');
    if(on) sendShare(t);
  }catch(e){ renderInfo(); toast('저장하지 못했어요: ' + (e.message || e)); }
}
async function sendShare(t){
  const url = shareLink(t); if(!url) return;
  const text = `✈︎ ${t.code} 일정 · 경비 (할 일은 같이 써요)`;
  try{ if(navigator.share){ await navigator.share({ title: t.code, text, url }); return; } }catch(e){ if(e && e.name === 'AbortError') return; }
  try{ await navigator.clipboard.writeText(url); toast('링크를 복사했어요 · 카톡에 붙여 넣으세요'); }catch(e){ prompt('이 링크를 복사하세요', url); }
}
/* 받은 사람: 링크가 꺼졌을 때 */
function viewOff(){
  store.del('han-trips'); trips = []; cur = null;
  openSheet('공유가 꺼졌어요', '<div class="gfoot" style="margin-top:0">보낸 사람이 공유 링크를 껐어요. 다시 보려면 새 링크를 받아 주세요.</div>');
}
$('todoNew').addEventListener('keydown', e => { if(e.key === 'Enter') addTodo(); });

/* 일정 */
const ALM = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="13" r="7.5"/><path d="M12 9.5V13l2.2 1.6M4 5.5 6.5 3M20 5.5 17.5 3"/></svg>';
const alarms = () => store.json('han-alarms', {});
const evKey = (t, e) => `${t.id}|${e.date}|${e.time}|${e.title}`;
function planDays(t){
  const ev = (t.raw.events || []).slice().sort((a,b) => (a.date + (a.time || '')).localeCompare(b.date + (b.time || '')));
  const days = []; ev.forEach(e => { const d = days[days.length - 1]; if(d && d.d === e.date) d.items.push(e); else days.push({ d: e.date, items: [e] }); });
  return days;
}
function renderDl(){
  const files = cur ? tripFiles(cur) : [];
  if(!files.length){ $('dlBox').innerHTML = ''; return; }
  if(!token() && !dlState){ $('dlBox').innerHTML = `<div class="dl">파일 ${files.length}개 · 연결하면 받아 둘게요</div>`; return; }
  if(!dlState){ $('dlBox').innerHTML = `<div class="dl"><span class="spin"></span> 파일 확인 중</div>`; return; }
  const s = dlState, other = s.other ? ` · 다른 사람 메일함 ${s.other}개는 원문 메일로` : '', fail = s.fail ? ` · 실패 ${s.fail}` : '';
  $('dlBox').innerHTML = s.done + s.fail >= s.total
    ? `<div class="dl ok">⬇ 파일 ${s.done}개 받음 · 인터넷 없이 열 수 있어요${other}${fail}</div>`
    : `<div class="dl"><span>파일 받는 중 ${s.done}/${s.total}</span><span class="bar2"><i style="width:${s.total ? s.done / s.total * 100 : 0}%"></i></span></div>`;
}
function renderPlan(keepScroll){
  if(!cur) return;
  const lays = window.HanFlight ? HanFlight.layovers(cur.raw.events || []) : new Map();
  const shownMail = new Set();
  const days = planDays(cur), total = days.reduce((n,d) => n + d.items.length, 0), today = ymd(new Date()), al = alarms();
  $('planSub').textContent = days.length ? `${days.length}일 · ${total}건` : cur.personal ? '일정이 아직 없어요. ＋ 일정 추가 · 📋 붙여넣기 · ↻ 가져오기(예약 메일)로 넣으세요.' : 'ERP에 등록된 일정이 아직 없어요.';
  renderDl();
  $('days').innerHTML = days.map(day => {
    const closed = closedDays.has(day.d);
    return `<div class="ghead dayh ${closed ? 'closed' : ''}" data-d="${esc(day.d)}"><span>${day.d === today ? '<b class="today">오늘 · </b>' : ''}${fD(pD(day.d))} · ${day.items.length}건</span><span class="chev">›</span></div>
      ${closed ? '' : `<div class="group">${day.items.map(e => {
        const k = evKey(cur, e), a = al[k], mid = mailIdOf(e.mailUrl);
        const firstOfMail = !mid || !shownMail.has(mid); if(mid) shownMail.add(mid);
        const files = (firstOfMail ? (e.attachments || []) : []).map(n => { const fk = `${mid}/${n}`, got = gotKeys.has(fk);
          return `<a class="file ${got ? '' : 'none'}" href="#" data-fk="${esc(fk)}" data-name="${esc(n)}" data-mail="${esc(e.mailUrl || '')}">${got ? '<span class="got">⬇</span> ' : ''}${esc(n)}</a>`; }).join('');
        const mail = e.mailUrl && firstOfMail ? `<a class="file mailx" href="#" data-mail="${esc(e.mailUrl)}">원문 메일</a>` : '';
        const ly = lays.get(e), idx = (cur.raw.events || []).indexOf(e);
        return `<div class="sw"><button class="delx" data-i="${idx}">삭제</button><div class="cell ev" data-i="${idx}"><span class="time">${esc(e.time || '')}</span><div class="body">
          ${e.lounge ? loungeCard(e, idx) : ''}<div class="t"${e.lounge ? ' hidden' : ''}>${esc(e.title)}${e.via ? '<span class="etag via">경유편</span>' : ''}${e.src === 'app' ? '<span class="etag app">앱에서 추가</span>' : ''}${e.hint ? ` <span class="pill acc" style="font-size:12px">${esc(e.hint)}</span>` : ''}</div>
          ${!e.lounge && (e.detail || ly) ? `<div class="m">${e.detail ? linkify(e.detail) : ''}${ly ? `${e.detail ? ' · ' : ''}<span class="lay">환승 대기 ${esc(ly.text)}${ly.move ? ' · ' + esc(ly.move) : ''}</span>` : ''}</div>` : ''}
          ${a ? `<div class="alm-when">⏰ ${esc(a)}</div>` : ''}
          ${files || mail ? `<div class="files">${files}${mail}</div>` : ''}
        </div>${addrOf(e) ? `<button class="bigbtn" aria-label="주소 크게" data-i="${idx}">🔍</button>` : ''}${e.time ? `<button class="alm ${a ? 'on' : ''}" aria-label="알람" data-k="${esc(k)}">${ALM}</button>` : ''}</div></div>`; }).join('')}</div>`}`;
  }).join('');
  document.querySelectorAll('.dayh').forEach(h => h.onclick = () => { const k = h.dataset.d; closedDays.has(k) ? closedDays.delete(k) : closedDays.add(k); renderPlan(true); });
  document.querySelectorAll('.alm').forEach(b => b.onclick = () => openAlarm(b.dataset.k));
  document.querySelectorAll('#days .file[data-fk]').forEach(f => f.onclick = ev => { ev.preventDefault(); openFile(f.dataset.fk, f.dataset.name, f.dataset.mail); });
  document.querySelectorAll('#days .mailx').forEach(f => f.onclick = ev => { ev.preventDefault(); ev.stopPropagation(); openMail(f.dataset.mail); });
  if(!VIEW) bindSwipe('#days', i => askDelEvent(+i), i => editEvent(+i));
  document.querySelectorAll('#days .lgc').forEach(b => b.onclick = ev => { ev.stopPropagation(); showLounge(cur.raw.events[+b.dataset.i]); });
  document.querySelectorAll('#days .bigbtn').forEach(b => b.onclick = ev => { ev.stopPropagation(); showBig(cur.raw.events[+b.dataset.i]); });
}

/* 주소 크게 보기 (택시 · 우버 기사에게 보여 주기) */
const FLIGHT = /^(출국|출발|도착|귀국)\s*·\s*[A-Z0-9]{2}\d/;
function addrOf(e){
  if(!e || !e.detail || e.lounge || FLIGHT.test(e.title)) return null;
  let d = String(e.detail).replace(/https?:\/\/\S+/g, '').trim();
  const telM = d.match(/\+?\d[\d\s-]{7,}\d/), tel = telM && /\d{3}/.test(telM[0]) && /[+-]|\s/.test(telM[0]) ? telM[0].trim() : '';
  if(tel) d = d.replace(telM[0], ' ');
  const seg = d.split(/\s*·\s*/).map(x => x.trim()).filter(Boolean).filter(x => !/^\d{1,2}:\d{2}\s*-\s*\d{1,2}:\d{2}/.test(x) && !/예약번호|PNR/.test(x));
  const k = seg.findIndex(x => /\d/.test(x) && /[A-Za-z가-힣]/.test(x) && (x.includes(',') || x.length >= 15));
  if(k < 0) return null;
  const a = seg[k].replace(/\s{2,}/g, ' ').replace(/[\s,]+$/, '');
  const n = k > 0 ? seg[k - 1] : String(e.title).replace(/^[^·]*·\s*/, '') || e.title;
  return { n: n || e.title, a, tel };
}
let wake = null;
async function showBig(e){
  const x = addrOf(e); if(!x) return;
  const f = document.createElement('div'); f.className = 'bigview';
  f.innerHTML = `<div class="nm">${esc(x.n)}</div><div class="ad">${esc(x.a)}</div>${x.tel ? `<div class="tl">☎ ${esc(x.tel)}</div>` : ''}
    <div class="bt"><button id="bvMap">지도 열기</button><button id="bvCopy">복사</button><button class="x" id="bvClose">닫기</button></div>`;
  document.body.appendChild(f);
  try{ wake = await navigator.wakeLock.request('screen'); }catch(err){}
  const close = () => { f.remove(); try{ wake && wake.release(); }catch(err){} wake = null; };
  f.querySelector('#bvClose').onclick = close;
  f.querySelector('#bvCopy').onclick = async () => { try{ await navigator.clipboard.writeText(x.a); f.querySelector('#bvCopy').textContent = '복사됨'; }catch(err){ toast(x.a); } };
  f.querySelector('#bvMap').onclick = () => window.open('https://maps.apple.com/?q=' + encodeURIComponent((x.n ? x.n + ', ' : '') + x.a), '_blank');
}

/* ---------- 1.5.7: 라운지 이용권 (트립닷컴 VIP 라운지) ----------
   e.lounge 에 메일 내용(이름 · 위치 · 시간 · 사람별 QR 글자)을 넣어 두고 QR 은 폰에서 그림 → 인터넷 없이 열림 */
function loungeCard(e, i){
  const g = e.lounge;
  return `<button class="lgc" data-i="${i}" aria-label="${esc(e.title)} 이용권 열기"><span class="lgt"><span>LOUNGE</span><span>${esc(g.airport)}</span></span>
    <b>${esc(e.title)}</b><span class="lgs">${esc(e.hint || '')}</span>
    <span class="lgw">${esc(String(g.way || g.place || '').replace(/^에어사이드\(Airside\)[^.]*\.\s*/, ''))}</span>
    <span class="lgb"><span>${g.guests.length}명</span><span class="lgq">QR 보기</span></span></button>`;
}
async function showLounge(e){
  const g = e && e.lounge; if(!g || document.querySelector('.lgv')) return;
  let n = 0; const f = document.createElement('div'); f.className = 'lgv';
  const row = (k, v) => v ? `<div class="lgr"><span>${k}</span><b>${esc(v)}</b></div>` : '';
  const dt = s => s ? s.replace(/-/g, '.') : '';
  const draw = () => { const x = g.guests[n]; let qr = ''; try{ qr = window.hanQR(x.qr, 8); }catch(err){}
    f.innerHTML = `<div class="lgp"><div class="lgh"><span>LOUNGE</span><b>${esc(e.title)}</b><span>${esc(g.airport)} · ${esc(fD(pD(e.date)))} ${esc(e.time || '')}부터</span></div>
      ${g.guests.length > 1 ? `<div class="lgn">${g.guests.map((y, i) => `<button data-n="${i}" class="${i === n ? 'on' : ''}">${esc(y.name)}</button>`).join('')}</div>` : ''}
      <div class="lgx">${qr || '<p>QR을 그리지 못했어요. 아래 코드를 보여 주세요.</p>'}<b>${esc(x.name)}</b><span>${esc(x.code)}</span></div>
      <div class="lgi">${row('위치', [g.airport, g.place].filter(Boolean).join(' · '))}${row('찾아가기', g.way)}${row('운영시간', g.hours)}${row('이용 시간', `최대 ${g.max}시간`)}${row('비행기', [g.flight, g.dep && g.dep + ' 출발'].filter(Boolean).join(' '))}${row('유효기간', g.from && `${dt(g.from)} ~ ${dt(g.to)}`)}
      <p>탑승권과 여권도 같이 보여 주세요.</p></div></div><button class="lgz">닫기</button>`;
    f.querySelectorAll('.lgn button').forEach(b => b.onclick = () => { n = +b.dataset.n; draw(); });
    f.querySelector('.lgz').onclick = () => { f.remove(); try{ wake && wake.release(); }catch(err){} wake = null; };
  };
  draw(); document.body.appendChild(f);
  try{ const w = await navigator.wakeLock.request('screen'); if(f.isConnected) wake = w; else w.release(); }catch(err){}
}

/* 일정 추가 · 수정 · 삭제 (ERP events 에 저장) */
const evMatch = e => ({ date: e.date, time: e.time || '', title: e.title });
function evForm(e){
  return `<div class="group frm"><div class="cell"><span class="body">날짜</span><input id="evD" type="date" value="${esc(e.date || cur.start || '')}"></div>
    <div class="cell"><span class="body">시간</span><input id="evT" type="time" value="${esc(e.time || '')}"></div>
    <div class="cell"><input id="evTi" placeholder="제목 (예: 출발 · 6E6673 · DEL → PNQ)" value="${esc(e.title || '')}"></div>
    <div class="cell"><input id="evM" placeholder="메모 (장소 · 링크)" value="${esc(e.detail || '')}"></div></div>`;
}
function readForm(){ return { date: $('evD').value, time: $('evT').value, title: $('evTi').value.trim(), detail: $('evM').value.trim() }; }
function saveEventOp(action, match, ev){
  const evs = cur.raw.events = cur.raw.events || [];
  if(action === 'add') evs.push(ev);
  else { const i = evs.findIndex(x => x.date === match.date && (x.time || '') === match.time && x.title === match.title); if(i >= 0){ if(action === 'del') evs.splice(i, 1); else Object.assign(evs[i], ev); } }
  enqueue({ type: 'event', tripId: cur.id, action, match, ev });
  const c = store.json('han-trips', null); if(c){ const t = c.trips.find(x => x.id === cur.id); if(t){ t.raw.events = evs; store.put('han-trips', c); } }
  renderPlan(true);
}
function editEvent(i){
  const e = (cur.raw.events || [])[i]; if(!e) return;
  openSheet('일정 수정', evForm(e) + (e.mailUrl ? '<div class="gfoot">메일에서 온 일정이에요. 고쳐도 메일 링크와 PDF는 그대로 남아요.</div>' : '') + '<button class="pbtn" id="evSave">저장</button>');
  $('evSave').onclick = () => { const f = readForm(); if(!f.date || !f.title){ toast('날짜와 제목은 꼭 넣어 주세요'); return; }
    const m = evMatch(e), al = alarms()[evKey(cur, e)];
    saveEventOp('edit', m, f); closeSheet(); if(al && f.time !== m.time) toast('시간이 바뀌었어요 · 알람을 다시 만들어 주세요'); };
}
function askDelEvent(i){
  const e = (cur.raw.events || [])[i]; if(!e) return;
  openSheet('일정 삭제', `<div class="note warn" style="margin:0 0 12px">${esc(e.date)} ${esc(e.time || '')} · ${esc(e.title)}<br>${e.mailUrl ? '메일에서 온 일정이에요. ' : ''}지우면 PC(ERP)에서도 사라져요.</div><button class="pbtn" id="evDel" style="background:#ff3b30">삭제</button>`);
  $('evDel').onclick = () => { saveEventOp('del', evMatch(e), null); closeSheet(); };
}
/* 붙여넣기로 일정 추가: 사진 글자(라이브 텍스트) · 메일 글자를 붙이면 HanFlight.parsePaste 로 후보를 만들고 고른 것만 넣음 */
$('evPasteBtn').onclick = () => {
  if(!cur) return;
  openSheet('붙여넣기로 일정 추가', `<div class="ghead" style="margin-top:4px">사진 · 메일 글자<button id="psClear">지우기</button></div>
    <div class="group"><textarea id="psText" style="min-height:118px" placeholder="${IS_ANDROID ? '사진 앱(구글 렌즈)에서 「텍스트 복사」' : '사진에서 글자를 길게 눌러 「모두 선택 → 복사」'} 후 여기에 붙여 넣으세요"></textarea></div>
    <div id="psOut"></div><div class="gfoot">항공 · 호텔 · 렌트카 예약 글은 예약 규칙으로, 나머지는 「날짜 · 시간 · 내용」 줄을 일정으로 읽어요.</div>`);
  let found = [];
  const run = () => {
    const t = cur, txt = $('psText').value;
    found = txt.trim() ? HanFlight.parsePaste(txt, { start: t.start, end: t.end }).map(e => Object.assign(e, { dup: hasEvent(t, e) })) : [];
    const fresh = found.filter(e => !e.dup).length;
    $('psOut').innerHTML = !txt.trim() ? '' : !found.length
      ? '<div class="note warn">읽은 일정이 없어요. 「＋ 일정 추가」로 직접 적어 주세요.</div>'
      : `<div class="note ok">일정 ${found.length}개를 찾았어요${found.length > fresh ? ` · 이미 있는 ${found.length - fresh}개는 뺐어요` : ''}. 고를 것만 남기고 추가하세요.</div>
        <div class="group cgrp" style="margin-top:12px">${found.map((e, i) => `<label class="cell cand"><input type="checkbox" class="lck" data-i="${i}"${e.dup ? ' disabled' : ' checked'}><div class="body"><div class="t" style="font-size:15px">${fD(pD(e.date))} ${esc(e.time || '')} · ${esc(e.title)}${e.dup ? ' <span class="pill">이미 있음</span>' : ''}</div>${e.detail ? `<div class="m">${esc(e.detail)}</div>` : ''}</div></label>`).join('')}</div>
        <button class="pbtn" id="psGo"></button>`;
    const go = $('psGo'); if(!go) return;
    const count = () => { const n = document.querySelectorAll('#psOut .lck:checked').length; go.textContent = `선택한 일정 추가 (${n})`; go.disabled = !n; };
    document.querySelectorAll('#psOut .lck').forEach(x => x.onchange = count); count();
    go.onclick = () => {
      const pick = [...document.querySelectorAll('#psOut .lck:checked')].map(x => found[+x.dataset.i]);
      pick.forEach(e => saveEventOp('add', null, { date: e.date, time: e.time || '', title: e.title, detail: e.detail || '', src: 'app' }));
      closeSheet(); toast(`일정 ${pick.length}개를 추가했어요`);
    };
  };
  $('psText').oninput = run;
  $('psClear').onclick = () => { $('psText').value = ''; run(); $('psText').focus(); };
  setTimeout(() => $('psText').focus(), 300);
};
$('evAddBtn').onclick = () => {
  if(!cur) return;
  openSheet('일정 추가', evForm({}) + '<div class="gfoot">ERP에 저장되어 PC에도 보여요. 인터넷이 없으면 연결될 때 저장해요.</div><button class="pbtn" id="evSave">추가</button>');
  $('evSave').onclick = () => { const f = readForm(); if(!f.date || !f.title){ toast('날짜와 제목은 꼭 넣어 주세요'); return; }
    saveEventOp('add', null, Object.assign(f, { src: 'app' })); closeSheet(); };
};
function linkify(s){ return esc(s).replace(/https?:\/\/[^\s<]+/g, u => `<a class="tel" href="${u}" target="_blank" rel="noopener">지도 ↗</a>`); }
/* 원문 메일 — 폰 Gmail 은 메일 번호 링크를 못 열어(받은편지함만 뜸) 중계가 본문 글자를 가져와 앱에서 보여 줌 */
const mailCache = new Map();
function mailText(s){
  const re = /<?(https?:\/\/[^\s<>]+)>?/g; let out = '', at = 0, m;
  while((m = re.exec(s))){ out += esc(s.slice(at, m.index)) + `<a href="${esc(m[1])}" target="_blank" rel="noopener">링크 ↗</a>`; at = re.lastIndex; }
  return out + esc(s.slice(at));
}
async function openMail(url){
  const id = mailIdOf(url), user = mailUserOf(url).toLowerCase(), me = (await myEmail()).toLowerCase();
  if(!id){ toast('메일 번호가 없어요'); return; }
  if(user && me && user !== me){ openSheet('원문 메일', `<div class="note warn" style="margin:0">${esc(user.split('@')[0])}@ 메일함의 메일이라 이 폰에서는 열 수 없어요.<br>그 사람 폰이나 PC에서 열어 주세요.</div>`); return; }
  openSheet('원문 메일', '<div class="dl"><span class="spin"></span> 메일 불러오는 중</div>');
  try{
    const d = mailCache.get(id) || await rpc('mail', { id });
    mailCache.set(id, d);
    if(!$('sheet').classList.contains('on') || $('sheetTitle').textContent !== '원문 메일') return;
    $('sheetBody').innerHTML = `<div class="mailv"><div class="ms">${esc(d.subject || '(제목 없음)')}</div>
      <div class="mf">${esc(String(d.from || '').replace(/\s*<[^>]*>/, ''))} · ${esc(d.date || '')}</div>
      ${(d.atts || []).length ? `<div class="files">${d.atts.map(n => `<a class="file" href="#" data-fk="${esc(id + '/' + n)}" data-name="${esc(n)}">${gotKeys.has(id + '/' + n) ? '<span class="got">⬇</span> ' : ''}${esc(n)}</a>`).join('')}</div>` : ''}
      <div class="mb">${mailText(d.body || '')}</div></div>`;
    $('sheetBody').querySelectorAll('.file[data-fk]').forEach(f => f.onclick = ev => { ev.preventDefault(); openFile(f.dataset.fk, f.dataset.name); });
  }catch(e){
    if(e instanceof NeedLogin){ closeSheet(); return; }
    $('sheetBody').innerHTML = `<div class="note warn" style="margin:0">메일을 열지 못했어요 (${esc(e.message === 'NO_ACTION' ? '중계를 새 버전으로 배포해야 해요' : e.message)})</div>`;
  }
}
async function openFile(fk, name, mail){
  const blob = await fget(fk);
  if(!blob){ if(mail) openMail(mail); else toast('아직 받지 못한 파일이에요'); return; }
  const url = URL.createObjectURL(blob);
  openSheet(name, `<div class="group"><a class="cell press" href="${url}" target="_blank" rel="noopener"><span class="body">보기</span><span class="chev">›</span></a>
    ${navigator.canShare ? '<div class="cell press" id="shareFile"><span class="body">공유 · 파일 앱에 저장</span><span class="chev">›</span></div>' : ''}</div>
    <div class="gfoot">앱 안에 저장된 파일이라 인터넷 없이 열려요.</div>`);
  if($('shareFile')) $('shareFile').onclick = async () => { const file = new File([blob], name, { type: blob.type || 'application/pdf' });
    try{ if(navigator.canShare({ files: [file] })) await navigator.share({ files: [file], title: name }); }catch(e){} };
}
function openAlarm(k){
  const [, d, t, title] = k.split('|'); const [h, m] = t.split(':').map(Number), base = h * 60 + m;
  const opts = [['일정 시각',0],['30분 전',30],['1시간 전',60],['3시간 전',180]].map(([l,o]) => { const v = (base - o + 1440) % 1440; return [l, `${String(Math.floor(v/60)).padStart(2,'0')}:${String(v%60).padStart(2,'0')}`]; });
  const cur0 = alarms()[k];
  openSheet('알람', `<div class="ghead">${fD(pD(d))} ${esc(t)} · ${esc(title)}</div>
    <div class="group">${opts.map(([l,v]) => `<div class="cell press" data-v="${v}" data-l="${l}"><span class="body">${l}</span><span class="val">${v}</span></div>`).join('')}</div>
    ${IS_ANDROID ? `<div class="gfoot">시계 앱 알람 화면이 시각 · 이름이 채워진 채로 열려요. 저장만 누르세요.<br>시계 앱 알람은 날짜 없이 가장 가까운 그 시각에 울리니, 전날 맞춰 두세요.</div>` : `<div class="gfoot">아이폰 시계 앱에 알람이 만들어져요. 처음 한 번 단축어 "${esc(C.ALARM_SHORTCUT)}"가 있어야 해요. <a href="#" id="almHow">만드는 법 ›</a></div>
    <div class="group" id="almGuide" hidden style="font-size:15px;line-height:1.6;padding:12px 16px">단축어 앱 → ＋ → 이름 <b>${esc(C.ALARM_SHORTCUT)}</b> (띄어쓰기까지 똑같이)<br>
    1. 검색에서 <b>알람 생성</b> 추가<br>2. 시간 칸(매번 묻기)을 눌러 <b>변수 선택 → 단축어 입력</b><br>3. 레이블은 <b>출장</b> 등 원하는 이름</div>`}
    ${cur0 ? '<div class="group" style="margin-top:20px"><div class="cell press" id="almOff" style="color:var(--danger)">알람 표시 지우기</div></div>' : ''}`);
  document.querySelectorAll('#sheetBody [data-v]').forEach(c => c.onclick = () => {
    const A = alarms(); A[k] = `${c.dataset.v} (${c.dataset.l})`; store.put('han-alarms', A); closeSheet(); renderPlan(true);
    if(IS_ANDROID) return androidAlarm(c.dataset.v, title);
    location.href = `shortcuts://run-shortcut?name=${encodeURIComponent(C.ALARM_SHORTCUT)}&input=text&text=${encodeURIComponent(c.dataset.v)}`;
  });
  if($('almHow')) $('almHow').onclick = e => { e.preventDefault(); $('almGuide').hidden = !$('almGuide').hidden; };
  if($('almOff')) $('almOff').onclick = () => { const A = alarms(); delete A[k]; store.put('han-alarms', A); closeSheet(); renderPlan(true); };
}

/* 안드로이드: 시계 앱의 알람 만들기 화면(SET_ALARM)을 시각 · 이름을 채워 엶. 앱으로 넘어가지 않으면 안내 */
function androidAlarm(hm, title){
  const [h, m] = hm.split(':').map(Number), msg = ('출장 · ' + title).slice(0, 60);
  let left = false; const onHide = () => { if(document.hidden) left = true; };
  document.addEventListener('visibilitychange', onHide);
  location.href = `intent:#Intent;action=android.intent.action.SET_ALARM;i.android.intent.extra.alarm.HOUR=${h};i.android.intent.extra.alarm.MINUTES=${m};S.android.intent.extra.alarm.MESSAGE=${encodeURIComponent(msg)};end`;
  setTimeout(() => { document.removeEventListener('visibilitychange', onHide); if(!left) toast(`시계 앱이 열리지 않았어요 · 시계 앱에서 ${hm} 로 직접 맞춰 주세요`); }, 1800);
}

/* 문서 · 사진 · KEA 아이템 */
function renderDocs(){
  const t = cur, d = t.docs, co = t.code.split('-').slice(2).join('-');
  const row = (url, ic, cls, title, code) => url ? `<a class="cell press doc" href="${esc(url)}" target="_blank" rel="noopener"><span class="ic ${cls}">${ic}</span>
    <div class="body"><div class="t">${esc(title)}</div><div class="m">${t.start ? fD(pD(t.start)).replace(/\(.\)/,'') + ' · ' : ''}${esc(withRank(t.traveler))}</div><div class="code">${esc(code)}</div></div><span class="chev">›</span></a>` : '';
  $('reports').innerHTML = row(d.report, 'DOC', 'd', `${t.kind} · 보고서`, t.code) || '<div class="empty">PC에서 등록한 보고서가 없어요.</div>';
  $('photos').innerHTML = row(d.album || d.photo, 'IMG', 'p', `${t.kind} · 사진 앨범`, `${t.code}-PHOTO`) || '<div class="empty">PC에서 등록한 사진이 없어요.</div>';
  const L = (note && note.items) || [];
  $('itemSum').textContent = note ? note.sum || '0기' : '불러오는 중';
  $('noteLink').href = note && note.gid != null ? `https://docs.google.com/spreadsheets/d/1qAmlz1pOiLePqoZk69ZoGGtCcptLG68NO9uGF6OX1Ko/edit#gid=${note.gid}` : '#';
  $('items').innerHTML = L.length ? L.map(x => `<div class="cell it" style="align-items:flex-start"><span class="no">${esc(x.no)}</span><div class="body">
    <div class="t">${esc(x.model)} <span style="font-weight:400;color:var(--ink-sub);font-size:15px">· ${esc(x.vol)} m³ · ${esc(x.qty)}대</span></div>
    ${x.w ? `<div class="cert"><b>용접</b><button class="w" data-c="${esc(x.w)}">${esc(x.w)}</button><small>${esc(x.wi)}</small></div>` : ''}
    ${x.s ? `<div class="cert"><b>구조</b><button class="s" data-c="${esc(x.s)}">${esc(x.s)}</button><small>${esc(x.si)}</small></div>` : ''}
  </div></div>`).join('') : `<div class="empty">${note ? '프로젝트 노트에 등록된 아이템이 없어요.' : '불러오는 중…'}</div>`;
  document.querySelectorAll('.cert button').forEach(b => b.onclick = async () => { try{ await navigator.clipboard.writeText(b.dataset.c); toast('복사됨 · ' + b.dataset.c); }catch(e){ toast(b.dataset.c); } });
}

/* 경비 */
/* 통화 소수점 (PC 검사·출장과 같음, 2026-12-06): 1단위가 큰 통화만 2자리, 나머지는 정수. 들어온 소수는 지우지 않는다 */
const DEC2 = ['EUR','USD','GBP','CHF','CAD','AUD','SGD'];
const fmtAmt = (v, c) => { const n = Number(String(v).replace(/,/g,'')); if(isNaN(n)) return esc(v); const d = DEC2.includes(c) || n % 1 ? 2 : 0; return n.toLocaleString('en-US', { minimumFractionDigits: d, maximumFractionDigits: 2 }); };
const inAmt = (v, c) => { const n = Number(v); return DEC2.includes(c) || n % 1 ? n.toFixed(2) : String(n); };
/* 카드 문자의 가려진 이름 → 결제 칸 앞글자 (PC trip_expense.js SMS_NAMES 와 같음). 사람이 늘면 한 줄씩 */
const SMS_NAMES = { '조*호': 'CHO', '박*성': 'PARK' };
const SMS_TAIL = /고객센터|^※|카드사 홈페이지|해외원화결제/;   // 사용처 줄 아래 안내문
function parseSms(txt){
  const lines = txt.replace(/\[Web발신\]/g, '').split(/\n/).map(x => x.replace(/\s+/g, ' ').replace(/\s*총?누적.*$|\s*잔액.*$/, '').trim()).filter(x => x && !/채널 추가|마케팅/.test(x));   // 누적 · 잔액은 그 뒤만 지움 (한 줄 문자도 읽게)
  const s = lines.join(' ').replace(/\s+/g, ' ').trim(), r = {};
  const nm = Object.keys(SMS_NAMES).find(k => s.includes(k)); if(nm) r.payer = SMS_NAMES[nm];
  const c = s.match(/\((\d{4})\)/); if(c) r.card = c[1];
  else if(/\((?=[\d*]*\*)[\d*]{4}\)/.test(s) || /[가-힣](?=[\d*]*\*)[\d*]{4}승인/.test(s)) r.personal = true;   // 하나3*0*승인 처럼 괄호 없이 가린 번호도   // 가려진 번호(7*4*) = 개인카드
  let m = s.match(/\b([A-Z]{3})\s*(-?[\d,]+(?:\.\d+)?)/);
  if(m){ r.cur = m[1]; r.amt = parseFloat(m[2].replace(/,/g,'')); }
  else if((m = s.match(/(?:₹|\bRs\.?)\s*(-?[\d,]+(?:\.\d+)?)/))){ r.cur = 'INR'; r.amt = parseFloat(m[1].replace(/,/g,'')); }
  else if((m = s.match(/(-?[\d,]+)\s*원/))){ r.cur = 'KRW'; r.amt = parseInt(m[1].replace(/,/g,''), 10); }
  const d = s.match(/(\d{1,2})\/(\d{1,2})\s+(\d{1,2}):(\d{2})/);
  if(d){ const now = new Date(); let y = now.getFullYear(); if(+d[1] > now.getMonth() + 2) y--;
    r.date = `${y}-${d[1].padStart(2,'0')}-${d[2].padStart(2,'0')}`;
    // 사용처: 날짜 뒤 같은 줄, 없으면 다음 한 줄 (고객센터 · ※ 안내문은 넣지 않음)
    const di = lines.findIndex(x => x.includes(d[0]));
    let rest = di < 0 ? '' : lines[di].slice(lines[di].indexOf(d[0]) + d[0].length).trim();
    // 다음 줄들 중 안내문(고객센터) · 주소( ( … ) ) · 제목(■)이 아닌 첫 줄. ※ 부터는 안 봄
    if(!rest && di >= 0) for(let k = di + 1; k < lines.length; k++){ const L = lines[k]; if(/^※/.test(L)) break; if(SMS_TAIL.test(L) || /^[(（■□]/.test(L)) continue; rest = L; break; }
    rest = rest.replace(/누적.*$|잔액.*$/, '').trim(); if(rest) r.shop = rest; }
  if(!r.shop && lines.length && !/\d{1,2}\/\d{1,2}|원|승인|^[■□※]/.test(lines[0])) r.shop = lines[0];   // 알림톡: 첫 줄이 사용처
  // 1.5.3 개인 카드: 가린 번호 · 카드 이름 · 성 (개인 여행 결제 칸 「카드종류_성」)
  let k = s.match(/([가-힣A-Za-z+]+)\s*\(((?=[\d*]*\*)[\d*]{4})\)/) || s.match(/((?:[A-Za-z]+\+?\s*)?[가-힣]+)((?=[\d*]*\*)[\d*]{4})승인/);
  if(k){ r.mask = k[2]; r.cardName = k[1].replace(/\s+/g, ''); }
  const sn = s.match(/([가-힣])\*[가-힣]/); if(sn) r.sur = sn[1];
  r.cancel = /취소/.test(s); r.overseas = /해외/.test(s);
  return r;
}
/* 경비 단위 목록 (2026-12-15): 기본 7개 + 직접 넣은 통화(이 폰에 계속 남음) + 이 출장에 쓴 통화 + 「＋ 직접 입력」. 카드 문자에서 읽은 새 통화도 자동으로 남김 */
const BASE_CURS = ['KRW','EUR','USD','JPY','GBP','CHF','CNY'];
const customCurs = () => store.json('han-curs', []);
function rememberCur(c){ if(!/^[A-Z]{3}$/.test(c || '') || BASE_CURS.includes(c)) return; const L = customCurs(); if(!L.includes(c)){ L.push(c); store.put('han-curs', L); } }
const unitList = extra => [...new Set([...BASE_CURS, ...customCurs(), ...costs.map(r => r.u).filter(u => /^[A-Z]{3}$/.test(u || '')), extra].filter(Boolean))];
function fillCurSel(el, pick){
  const keep = pick || (el.value !== '__new' && el.value) || 'KRW', L = unitList(keep);
  el.innerHTML = L.map(o => `<option value="${esc(o)}">${esc(o)}</option>`).join('') + '<option value="__new">＋ 직접 입력</option>';
  el.value = keep; el.dataset.prev = keep;
}
function pickCur(el){
  if(el.value === '__new'){
    const v = (prompt('통화 코드 3글자 (예: INR, THB, VND)', '') || '').trim().toUpperCase();
    if(/^[A-Z]{3}$/.test(v)){ rememberCur(v); fillCurSel(el, v); } else { el.value = el.dataset.prev || 'KRW'; if(v) toast('통화는 영문 3글자로 넣어 주세요'); }
  }
  el.dataset.prev = el.value;
}
const shortName = c => String(c || '').replace(/\(주\)|주식회사|\(유\)/g, '').trim();
const customBills = () => store.json('han-billto', []);
function buildBillTo(){
  const co = shortName((note && note.company) || (cur && tripCache(cur.id).company) || '');
  const opts = cur && cur.personal ? ['개인', ...customBills().filter(x => x !== '개인')] : ['SSEN', ...(co ? [co] : []), ...customBills().filter(x => x !== co && x !== 'SSEN')];
  const keep = $('f-a').value;
  $('f-a').innerHTML = opts.map(o => `<option value="${esc(o)}">${esc(o)}</option>`).join('') + '<option value="__new">＋ 직접 입력</option>';
  $('f-a').value = opts.includes(keep) ? keep : opts[0]; if($('f-a').value !== '__new') $('f-a2').style.display = 'none'; paintBill();
  fillCurSel($('f-u'));
}
function paintBill(){ const v = $('f-a').value; $('f-a').classList.toggle('ssen-sel', v === 'SSEN'); $('f-a').classList.toggle('client-sel', v !== 'SSEN' && v !== '개인' && v !== '__new'); }
$('f-a').addEventListener('change', () => { const n = $('f-a').value === '__new'; $('f-a2').style.display = n ? '' : 'none'; if(n) $('f-a2').focus(); paintBill(); });
/* 개인 여행 결제 칸: 카드종류_성 (예: MG+하나_HAN · 롯데_HAN · ○○_KIM). 한 번 고쳐 저장하면 같은 카드(가린 번호 + 성)는 다음부터 그 이름 */
const CARD_ALIAS = { '라스베가스': '롯데' };
const SUR_EN = { '한': 'HAN', '김': 'KIM', '조': 'CHO', '박': 'PARK', '이': 'LEE', '최': 'CHOI', '정': 'JUNG' };
let smsCardKey = '';
function pCardLabel(r){
  const L = store.json('han-pcards', {}), key = (r.mask || '') + '|' + (r.sur || '');
  if(r.mask && L[key]) return L[key];
  const nm = CARD_ALIAS[r.cardName] || r.cardName;
  return nm ? `${nm}_${SUR_EN[r.sur] || C.PAYER_PREFIX}` : '개인';
}
function fillFromSms(){
  const raw = $('sms').value.trim(); if(!raw){ $('smsMsg').innerHTML = ''; return; }
  const r = parseSms(raw);
  $('f-a').value = cur && cur.personal ? '개인' : 'SSEN'; $('f-a2').style.display = 'none'; paintBill(); $('f-i').value = '-';
  $('f-e').value = r.date || ''; $('f-m').value = r.shop || ''; rememberCur(r.cur); fillCurSel($('f-u'), r.cur || 'KRW');
  $('f-x').value = r.amt != null ? inAmt(r.cancel ? -Math.abs(r.amt) : r.amt, $('f-u').value) : ''; negAmt($('f-x'));
  $('f-ab').value = r.card ? `${r.payer || C.PAYER_PREFIX}(${r.card})` : r.personal ? (cur && cur.personal ? pCardLabel(r) : '개인') : '';
  smsCardKey = cur && cur.personal && r.personal && r.mask ? r.mask + '|' + (r.sur || '') : '';
  ['f-e','f-m','f-x','f-ab'].forEach(id => $(id).classList.toggle('miss', !$(id).value));
  const miss = [!r.date && '날짜', !r.shop && '내역', r.amt == null && '금액', !r.card && !r.personal && '카드'].filter(Boolean);
  $('smsMsg').innerHTML = r.cancel ? '<div class="note warn">취소 문자예요. 금액을 마이너스로 넣었어요.</div>'
    : miss.length ? `<div class="note warn">${miss.join(' · ')}을(를) 못 읽었어요. 직접 넣어 주세요.</div>`
    : `<div class="note ok">읽었어요${r.overseas ? ' · 해외 결제' : ''}. 확인 후 추가를 누르세요.</div>`;
  $('addMsg').innerHTML = '';
}
let fillT; $('sms').addEventListener('input', () => { clearTimeout(fillT); fillT = setTimeout(fillFromSms, 250); });
function clearSms(){ smsCardKey = ''; $('sms').value = ''; $('smsMsg').innerHTML = ''; $('addMsg').innerHTML = ''; ['f-e','f-m','f-x','f-ab'].forEach(id => { $(id).value = ''; $(id).classList.remove('miss'); }); negAmt($('f-x')); $('f-u').value = 'KRW'; $('f-i').value = '-'; }
$('clearBtn').onclick = clearSms;
$('rcptNo').onclick = () => { const nums = costs.map(r => parseInt(r.i, 10)).filter(n => !isNaN(n)); $('f-i').value = String((nums.length ? Math.max(...nums) : 0) + 1); };
$('rcptDash').onclick = () => { $('f-i').value = '-'; };
/* 1.5.5: ± 버튼 — 아이폰 숫자 자판에 「−」 키가 없어 환불 · 취소 금액을 손으로 넣을 수 있게. 빈 칸에 누르면 「-」 먼저 */
const negAmt = el => el.classList.toggle('neg', /^\s*[-−]/.test(el.value));
function bindPm(btn, el){
  btn.onpointerdown = e => e.preventDefault();   // 자판이 닫히지 않게
  btn.onclick = () => { const v = el.value.trim(); el.value = /^[-−]/.test(v) ? v.slice(1) : '-' + v; negAmt(el); el.focus(); };
  el.addEventListener('input', () => negAmt(el)); el.addEventListener('blur', () => { if(/^\s*[-−]\s*$/.test(el.value)) el.value = ''; negAmt(el); }); negAmt(el);
}
bindPm($('f-pm'), $('f-x'));
const reAmt = () => { const v = parseFloat(String($('f-x').value).replace(/,/g,'')); if(!isNaN(v)) $('f-x').value = inAmt(v, $('f-u').value); };
$('f-x').addEventListener('blur', reAmt); $('f-u').addEventListener('change', () => { pickCur($('f-u')); reAmt(); });
function addExpense(force){
  if(RO){ toast('순서 바꾸기를 먼저 끝내 주세요'); return; }
  if(!meta && cur.personal) meta = { personal: true, id: '', title: 'SSEN출장 개인 여행', tab: '경비', gid: 0, units: null, files: {} };   // 아직 못 읽었어도 기록 가능
  if(!meta){ $('addMsg').innerHTML = '<div class="note err">이 출장에 경비 내역서가 연결되어 있지 않아요. ERP에서 경비 시트를 등록해 주세요.</div>'; return; }
  const amt = parseFloat(String($('f-x').value).replace(/,/g, ''));
  const bill = $('f-a').value === '__new' ? $('f-a2').value.trim() : $('f-a').value;
  if(!bill){ $('addMsg').innerHTML = '<div class="note err">청구처 업체명을 넣어 주세요.</div>'; return; }
  const cur2 = $('f-u').value, amtN = Math.round(amt * 100) / 100;
  const row = { a: bill, e: $('f-e').value, i: $('f-i').value.trim() || '-', m: $('f-m').value.trim(), u: cur2, x: amtN, ab: $('f-ab').value.trim() };
  if(!row.e || !row.m || isNaN(amt)){ $('addMsg').innerHTML = '<div class="note err">날짜 · 내역 · 금액은 꼭 넣어 주세요.</div>'; return; }
  if(!force){
    const dup = costs.find(x => x.e === row.e && Number(String(x.x).replace(/,/g,'')) === amtN && x.ab === row.ab);
    if(dup){ $('addMsg').innerHTML = `<div class="note warn">${meta.personal ? '이미 있는 경비' : dup.at + '행'}과 날짜 · 금액 · 카드가 같아요. 중복인가요?<button id="forceAdd">그래도 추가</button></div>`; $('forceAdd').onclick = () => addExpense(true); return; }
  }
  if($('f-a').value === '__new'){ const L = customBills(); if(!L.includes(bill)){ L.push(bill); store.put('han-billto', L); } }
  if(smsCardKey && row.ab){ const L = store.json('han-pcards', {}); L[smsCardKey] = row.ab; store.put('han-pcards', L); smsCardKey = ''; }
  const raw = $('sms').value.trim();
  const qid = Date.now() + Math.random().toString(36).slice(2,6);
  costs.push(Object.assign({ at: '…', pending: true, qid }, row));
  enqueue({ qid, type: 'expense', tripId: cur.id, meta, row, raw });
  $('addMsg').innerHTML = `<div class="note ok">${navigator.onLine && token() ? (meta.personal ? '개인 경비에' : '경비 내역서에') + ' 기록하는 중…' : '인터넷이 연결되면 ' + (meta.personal ? '개인 경비에' : '경비 내역서에') + ' 기록할게요.'}</div>`;
  $('sms').value = ''; $('smsMsg').innerHTML = ''; ['f-e','f-m','f-x','f-ab'].forEach(id => $(id).value = ''); negAmt($('f-x')); $('f-i').value = '-'; buildBillTo();
  renderCosts();
  setTimeout(() => { $('sms').scrollIntoView({ behavior: 'smooth', block: 'center' }); try{ $('sms').focus({ preventScroll: true }); }catch(e){} }, 900);
}
$('addBtn').onclick = () => addExpense(false);
let costNewest = store.get('han-cost-sort') !== 'old';
$('costSort').onclick = () => { costNewest = !costNewest; store.set('han-cost-sort', costNewest ? 'new' : 'old'); renderCosts(); };
function setCosts(t, rows){
  if(RO && !RO.saving && JSON.stringify(RO.base) !== JSON.stringify(rows.map(roKey))){ RO = null; toast('경비가 바뀌어 순서 바꾸기를 취소했어요'); }
  const q = queue().filter(x => x.tripId === t.id), gone = new Set(q.filter(x => x.type === 'delExpense').map(x => x.at));
  const pend = q.filter(x => x.type === 'expense').map(x => Object.assign({ at: '…', pending: true, qid: x.qid }, x.row));
  const edits = q.filter(x => x.type === 'editExpense');
  costs = rows.filter(r => !gone.has(r.at)).map(r => { const e = edits.filter(x => x.at === r.at).pop(); return e ? Object.assign({}, r, e.row, { editing: !e.error, err: e.error }) : r; }).concat(pend);
}
async function refreshCosts(silent){
  if(!cur) return;
  try{ const t = cur, d = await loadDetail(t); if(cur !== t) return;
    meta = d.meta; setCosts(t, d.rows); saveTripCache(t.id, { costs: d.rows, meta }); renderCosts(); }
  catch(e){ if(!silent) toast('경비를 불러오지 못했어요'); }
}
/* 외국 돈 줄 아래 원화(대략): 시트 AG(원화 환산) 값. KRW · 값 없음 · 0 은 그대로 */
function krwAmt(r, amt){
  if(r.u === 'KRW' || r.k == null || r.k === '') return amt;
  const n = Number(String(r.k).replace(/[^\d.-]/g, ''));
  return n && isFinite(n) ? `<span class="amtw">${amt}<span class="krw">약 ${Math.round(n).toLocaleString('ko-KR')} KRW</span></span>` : amt;
}
function renderCosts(){
  if(!cur) return;
  $('sheetCard').innerHTML = meta && meta.personal ? (meta.id ? `<a class="cell press doc" href="https://docs.google.com/spreadsheets/d/${esc(meta.id)}/edit#gid=${esc(meta.gid)}" target="_blank" rel="noopener">
    <span class="ic s">XLS</span><div class="body"><div class="t">개인 경비</div><div class="m">경비 탭 · ${costs.length}건 · 나만 봄</div><div class="code">${esc(meta.title)}</div></div><span class="chev">›</span></a>` : '<div class="empty">불러오는 중…</div>')
    : cur.personal ? '<div class="empty">불러오는 중…</div>'
    : meta ? `<a class="cell press doc" href="https://docs.google.com/spreadsheets/d/${esc(meta.id)}/edit#gid=${esc(meta.gid)}" target="_blank" rel="noopener">
    <span class="ic s">XLS</span><div class="body"><div class="t">경비 내역서</div><div class="m">${esc(meta.tab)} · ${costs.length}건</div><div class="code">${esc(meta.title)}</div></div><span class="chev">›</span></a>`
    : `<div class="empty">${cur.docs.expense ? '불러오는 중…' : 'ERP에 경비 시트가 연결되어 있지 않아요.'}</div>`;
  $('costOrder').style.display = costs.length > 1 && !RO ? '' : 'none'; $('costSort').style.display = RO ? 'none' : '';
  $('costHead').classList.toggle('ro', !!RO); $('roBtns').style.display = RO ? '' : 'none';
  if(RO){ renderOrder(); return; }
  const list = costs.slice(); if(costNewest) list.reverse();
  $('costSort').textContent = costNewest ? '최신순 ↓' : '오래된순 ↑';
  $('costCount').textContent = `${costs.length}건`;
  $('costs').innerHTML = list.length ? list.map(r => `<div class="sw"><button class="delx" data-at="${esc(r.at)}" data-q="${esc(r.qid || '')}">삭제</button><div class="cell" data-i="${esc(r.qid ? 'q:' + r.qid : 'r:' + r.at)}"><div class="body"><div class="t">${esc(r.m)}</div>
      <div class="m"><span class="${r.a === 'SSEN' ? 'ssen' : r.a === '개인' ? '' : 'client'}">${esc(r.a)}</span> · ${r.e && /^\d{4}-\d{2}-\d{2}/.test(r.e) ? fD(pD(r.e)) : esc(r.e || '날짜 없음')} · ${esc(r.ab)}${r.pending || r.editing ? ' · <span style="color:var(--warning)">올리는 중</span>' : ''}${r.err ? ' · <span style="color:var(--danger)">저장 실패</span>' : ''}</div>${r.pending ? '' : rcCardOf(r)}</div>
      ${krwAmt(r, `<span class="amt${/^\s*-/.test(String(r.x)) ? ' neg' : ''}">${fmtAmt(r.x, r.u)}<span class="cur">${esc(r.u)}</span></span>`)}</div></div>`).join('') : '<div class="empty">아직 기록된 경비가 없어요.</div>';
  swipeInit();
  const num = v => { const n = Number(String(v ?? '').replace(/[^\d.-]/g, '')); return isNaN(n) ? 0 : n; };
  const sum = {}; let krw = 0;
  costs.forEach(r => { const n = num(r.x); if(r.u) sum[r.u] = (sum[r.u] || 0) + n; krw += r.k ? num(r.k) : (r.u === 'KRW' ? n : 0); });
  const order = ['KRW','EUR','USD','JPY'], curList = Object.keys(sum).sort((a,b) => (order.indexOf(a) + 1 || 9) - (order.indexOf(b) + 1 || 9));
  $('sumBox').innerHTML = costs.length ? `<div class="cell" style="display:block"><div class="sumrow">${cur.personal ? '<span class="t">통화별 합계</span>' : `<span class="t">원화 환산 <span class="hint">대략</span></span><span class="amt">₩${Math.round(krw).toLocaleString('ko-KR')}</span>`}</div>
    <div class="m curs">${curList.map(c => `<span>${esc(c)} ${fmtAmt(sum[c], c)}</span>`).join('')}</div>${(() => { const U = meta && meta.units, miss = U && U.length ? curList.filter(c => !U.includes(c)) : [];
      return miss.length ? `<div class="uwarn">${esc(miss.join(' · '))} 은(는) 시트 「사용 합계」 표에 단위 줄이 없어 합계에 빠져요. 시트에서 단위 줄을 추가해 주세요.</div>` : ''; })()}</div>` : '<div class="empty">아직 기록된 경비가 없어요.</div>';
}

/* ---------- 1.5.6: 경비 순서 바꾸기 ----------
   RO.list = 화면에 보이는 순서. 「완료」 때 최신순이면 뒤집어 시트 순서로 보냄. 저장은 중계가 한 번에(백업 → 옮기기 → 검사). 대기열을 쓰지 않고 바로 저장 */
let RO = null;
const roKey = r => [r.at, r.e, r.i, r.m, r.u, r.x, r.ab].map(v => String(v ?? ''));
const roBusy = () => queue().some(x => cur && x.tripId === cur.id && ['expense', 'editExpense', 'delExpense'].includes(x.type));
const roOnline = () => navigator.onLine && token();
$('costOrder').onclick = () => {
  if(!cur || VIEW) return;
  if(!roOnline()){ toast('인터넷이 연결되어 있을 때 바꿀 수 있어요'); return; }
  if(roBusy() || costs.some(r => r.pending || r.editing)){ toast('경비 전송이 끝난 뒤에 바꿀 수 있어요'); return; }
  const list = costs.slice(); if(costNewest) list.reverse();
  RO = { list, base: costs.map(roKey), start: list.map(r => r.at).join('|') }; renderCosts();
};
$('roCancel').onclick = () => { if(RO && RO.saving) return; RO = null; renderCosts(); };
$('roDate').onclick = () => {
  if(!RO || RO.saving) return;
  const day = r => { const m = String(r.e || '').match(/^(\d{4})\D+(\d{1,2})\D+(\d{1,2})/); return m ? m[1] + m[2].padStart(2, '0') + m[3].padStart(2, '0') : '99999999'; };   // 날짜 없는 줄은 맨 뒤
  const L = RO.list.slice(); if(costNewest) L.reverse();
  L.sort((a, b) => day(a).localeCompare(day(b)));   // 같은 날짜는 지금 순서 그대로
  if(costNewest) L.reverse(); RO.list = L; renderOrder(); toast('날짜순으로 놓았어요 · 완료를 누르면 저장');
};
/* 중계 firstUnitBad_ 와 같은 규칙: 시트의 회계 환산이 맨 위 경비를 KRW 로 봄 (시트 순서 기준, 전체 · 청구처별 · 개인 결제) */
function roFirstBad(old, L){
  const S = v => String(v ?? '').trim(), hit = f => { const p = old.find(f), q = L.find(f); return p && S(p.u) === 'KRW' && S(q.u) !== 'KRW'; };
  if(hit(r => S(r.u))) return '전체';
  for(const a of new Set(old.map(r => S(r.a)).filter(Boolean))) if(hit(r => S(r.a) === a && S(r.u))) return a + ' 청구분';
  return hit(r => S(r.ab).includes('개인') && S(r.u)) ? '개인 결제분' : '';
}
$('roDone').onclick = async () => {
  if(!RO || RO.saving) return;
  if(RO.list.map(r => r.at).join('|') === RO.start){ RO = null; renderCosts(); return; }
  if(!roOnline()){ toast('인터넷이 연결되어 있을 때 저장할 수 있어요'); return; }
  if(roBusy()){ toast('경비 전송이 끝난 뒤에 저장할 수 있어요'); return; }
  const t = cur, me = RO, L = RO.list.slice(); if(costNewest) L.reverse();
  const fb = t.personal ? '' : roFirstBad(costs, L); if(fb){ toast(`${fb}의 맨 위는 KRW 경비여야 해요 (시트 환율 계산 때문)`); return; }
  RO.saving = true; renderCosts();
  let msg = '순서를 저장했어요';
  try{
    if(t.personal) await rpc('pexp', { op: 'order', tripId: t.id, eids: L.map(r => r.at) });
    else await rpc('reorder', { id: meta.id, tab: meta.tab, order: L.map(r => ({ at: r.at, e: r.e, i: r.i, m: r.m, u: r.u, x: r.x, ab: r.ab })) });
  }catch(e){ msg = e instanceof NeedLogin ? '' : e.message === 'NO_ACTION' ? '중계를 새 버전으로 바꾼 뒤 쓸 수 있어요' : e.status >= 400 && e.status < 500 ? e.message : '저장됐는지 확인하지 못했어요. 새로 불러온 순서를 봐 주세요'; }
  if(RO === me) RO = null;
  if(cur === t){ renderCosts(); await refreshCosts(); }
  if(msg) toast(msg);
};
function renderOrder(){
  const S = RO.saving; ['roDate', 'roCancel', 'roDone'].forEach(k => $(k).disabled = !!S); $('roDone').textContent = S ? '저장 중…' : '완료';
  $('costs').innerHTML = RO.list.map((r, i) => `<div class="ror" data-n="${i}"><div class="cell"><div class="body"><div class="t">${esc(r.m)}</div>
      <div class="m">${r.e && /^\d{4}-\d{2}-\d{2}/.test(r.e) ? fD(pD(r.e)) : esc(r.e || '날짜 없음')}${numbered(r) ? ' · 영수증 #' + esc(String(r.i).replace(/^#/, '')) : ''}</div></div>
      <span class="amt${/^\s*-/.test(String(r.x)) ? ' neg' : ''}">${fmtAmt(r.x, r.u)}<span class="cur">${esc(r.u)}</span></span><i class="grip" aria-label="끌어서 옮기기">☰</i></div></div>`).join('');
  if(!S) document.querySelectorAll('#costs .grip').forEach(bindGrip);
}
/* ☰ 끌기: 끄는 동안 나머지 줄은 자리만 비켜 주고, 놓을 때 목록을 다시 그림 */
function bindGrip(g){
  g.onpointerdown = e => {
    if(!RO || RO.saving || (e.button || 0) > 0) return; e.preventDefault();
    const row = g.closest('.ror'), rows = [...document.querySelectorAll('#costs .ror')], n = rows.indexOf(row), H = row.offsetHeight, me = RO;
    const mid = rows.map(x => x.offsetTop + x.offsetHeight / 2), y0 = e.clientY + window.scrollY; let y = e.clientY, to = n, raf = 0;
    try{ g.setPointerCapture(e.pointerId); }catch(x){} row.classList.add('drag');
    const place = () => {
      const top = rows[0].offsetTop, end = rows[rows.length - 1].offsetTop + rows[rows.length - 1].offsetHeight;
      const d = Math.max(top - row.offsetTop, Math.min(end - H - row.offsetTop, y + window.scrollY - y0)), up = row.offsetTop + d, dn = up + H;
      row.style.transform = `translateY(${d}px)`; to = n;
      for(let i = n - 1; i >= 0; i--) if(up < mid[i]) to = i;
      for(let i = n + 1; i < rows.length; i++) if(dn > mid[i]) to = i;
      rows.forEach((x, i) => { if(x !== row) x.style.transform = i >= to && i < n ? `translateY(${H}px)` : i <= to && i > n ? `translateY(${-H}px)` : ''; });
    };
    const tick = () => { const hi = 130, lo = window.innerHeight - 110, v = y < hi ? -Math.min(12, (hi - y) / 5) : y > lo ? Math.min(12, (y - lo) / 5) : 0; if(v){ window.scrollBy(0, v); place(); } raf = requestAnimationFrame(tick); };
    g.onpointermove = ev => { y = ev.clientY; place(); };
    const stop = ok => { cancelAnimationFrame(raf); g.onpointermove = g.onpointerup = g.onpointercancel = null; if(RO !== me) return;
      if(ok && to !== n){ const L = RO.list.slice(), [r] = L.splice(n, 1); L.splice(to, 0, r); RO.list = L; } renderOrder(); };
    g.onpointerup = () => stop(true); g.onpointercancel = () => stop(false); raf = requestAnimationFrame(tick);
  };
}

/* 경비 삭제: 왼쪽으로 밀기 */
function closeSwipes(except){ document.querySelectorAll('.sw>.cell').forEach(c => { if(c !== except && c.dataset.o){ c.style.transform = ''; c.dataset.o = ''; } }); }
function swipeInit(){ if(VIEW) return; bindSwipe('#costs', null, i => editCost(i)); document.querySelectorAll('#costs .delx').forEach(b => b.onclick = () => askDelCost(b.dataset.at, b.dataset.q)); bindRc('#costs'); }
function bindSwipe(root, onDel, onTap){
  document.querySelectorAll(root + ' .sw>.cell').forEach(f => { let x0 = null, y0 = 0, dx = 0, lock = ''; const SW = +f.parentNode.dataset.w || 84;
    f.onpointerdown = e => { x0 = e.clientX; y0 = e.clientY; dx = f.dataset.o ? -SW : 0; lock = ''; f.style.transition = 'none'; closeSwipes(f); };
    f.onpointermove = e => { if(x0 == null) return; const ddx = e.clientX - x0, ddy = e.clientY - y0;
      if(!lock){ if(Math.abs(ddx) < 6 && Math.abs(ddy) < 6) return; lock = Math.abs(ddx) > Math.abs(ddy) ? 'x' : 'y'; }
      if(lock !== 'x') return; f.dataset.d = '1'; dx = Math.min(0, Math.max(-SW, ddx + (f.dataset.o ? -SW : 0))); f.style.transform = `translateX(${dx}px)`; };
    f.onpointerup = e => { if(x0 == null) return; x0 = null; f.style.transition = ''; delete f.dataset.d;
      if(!lock){ if(onTap && !f.dataset.o && !e.target.closest('a,button')) onTap(f.dataset.i); return; }
      if(lock !== 'x') return; const o = dx < -40; f.style.transform = o ? `translateX(${-SW}px)` : ''; f.dataset.o = o ? '1' : ''; };
    f.onpointercancel = () => { x0 = null; delete f.dataset.d; f.style.transition = ''; f.style.transform = f.dataset.o ? `translateX(${-SW}px)` : ''; };
  });
  if(onDel) document.querySelectorAll(root + ' .delx').forEach(b => b.onclick = () => onDel(b.dataset.i));
}
document.addEventListener('pointerdown', e => { if(e.target.closest('.delx,.starx')) return; closeSwipes(e.target.closest('.sw>.cell')); }, true);
/* ---------- 영수증 파일 (PC 검사·출장과 같음, 2026-12-06) ----------
   영수증 칸이 '-' 가 아닌 줄만: 파일이 있으면 카드(누르면 열기), 없으면 점선 붙이기 카드.
   붙이기 = 경비 파일 옆 「<제목> 영수증」 폴더에 #번호_내역_통화금액.ext 로 올리고 영수증 칸(I)에 링크. 사진은 긴 변 1600px JPEG 로 줄여서 보냄.
   형식 배지는 PC 사내 폴더 · 메일 첨부의 fileIcon · fileColor 를 그대로 옮김 */
function escapeHtml(v){return String(v).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'})[c])}
function fileColor(type){const ext=type.toUpperCase();if(ext==='폴더'||ext==='DWG')return '#1D1D1F';if(ext==='PDF')return '#D94A4A';if(ext==='DXF')return '#3478D4';if(['XLSX','XLS'].includes(ext))return '#248A58';if(['DOCX','DOC'].includes(ext))return '#4267A9';if(['STEP','STP','IPT','IAM','IDW'].includes(ext))return '#8064B0';if(ext==='TXT')return '#0D9488';if(['ZIP','7Z'].includes(ext))return '#C78332';return '#6B7280'}
function fileIcon(type){const color=fileColor(type);if(type==='폴더')return `<svg viewBox="0 0 32 32" fill="none" aria-hidden="true"><path d="M3 9a3 3 0 0 1 3-3h8l3 3h9a3 3 0 0 1 3 3v14H3z" fill="#F4C963"/><path d="M3 13h26v12a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z" fill="#EAB94D"/></svg>`;const label=escapeHtml(type==='파일'?'FILE':type.slice(0,4));return `<svg viewBox="0 0 32 36" fill="none" aria-hidden="true"><path d="M6 2h13l8 8v22a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2z" fill="white" stroke="${color}" stroke-width="1.5"/><path d="M19 2v8h8" stroke="${color}" stroke-width="1.5"/><rect x="5" y="19" width="23" height="11" rx="3" fill="${color}"/><text x="16.5" y="26.7" fill="white" font-size="8" font-weight="700" text-anchor="middle">${label}</text></svg>`}
const numbered = r => { const i = String(r.i || '').trim(); return !!i && i !== '-'; };
const fileOf = r => (meta && meta.files && meta.files[r.at]) || null;

function rcCardOf(r){
  if(!numbered(r) || (meta && meta.personal)) return '';
  const no = String(r.i).replace(/^#/, ''), f = fileOf(r);
  if(f){ const ext = (String(f.name).split('.').pop() || '').toUpperCase();
    return `<button type="button" class="rc-card" data-rc-open="${esc(r.at)}" style="--fc:${fileColor(ext)}"><i class="fb">${fileIcon(ext)}</i><span class="nm"><b>${esc(f.name)}</b><small>영수증 #${esc(no)}${f.size ? ' · ' + fmtSize(f.size).replace(/(MB|KB|B)$/, ' $1') : ''}</small></span></button>`; }
  return `<button type="button" class="rc-card add" data-rc-pick="${esc(r.at)}"><i class="plus">＋</i><span class="nm"><b>영수증 #${esc(no)} 붙이기</b><small>사진 찍기 · 파일 고르기</small></span></button>`;
}
function bindRc(root){
  document.querySelectorAll(root + ' [data-rc-open]').forEach(b => b.onclick = e => { e.stopPropagation(); const r = costs.find(x => String(x.at) === b.dataset.rcOpen), f = r && fileOf(r); if(f) window.open(f.url, '_blank', 'noopener'); });
  document.querySelectorAll(root + ' [data-rc-pick]').forEach(b => b.onclick = e => { e.stopPropagation(); const r = costs.find(x => String(x.at) === b.dataset.rcPick); if(r) pickRc(r); });
}
function pickRc(r){
  if(!(navigator.onLine && token())){ toast('영수증은 인터넷이 연결되어 있을 때 올릴 수 있어요'); return; }
  const inp = document.createElement('input'); inp.type = 'file'; inp.accept = 'image/*,application/pdf';
  inp.onchange = () => { const f = inp.files && inp.files[0]; if(f) putRc(r, f); };
  inp.click();
}
/* 사진은 긴 변 1600px JPEG 로 (보통 0.3MB 안팎). PDF 는 그대로(20MB 까지) */
function shrink(file){
  if(!/^image\//.test(file.type) || /gif/.test(file.type)) return Promise.resolve(file);
  return new Promise(ok => { const img = new Image(), u = URL.createObjectURL(file);
    img.onload = () => { const k = Math.min(1, 1600 / Math.max(img.width, img.height)), c = document.createElement('canvas');
      c.width = Math.round(img.width * k); c.height = Math.round(img.height * k); c.getContext('2d').drawImage(img, 0, 0, c.width, c.height); URL.revokeObjectURL(u);
      c.toBlob(b => ok(b ? new File([b], 'receipt.jpg', { type: 'image/jpeg' }) : file), 'image/jpeg', 0.85); };
    img.onerror = () => { URL.revokeObjectURL(u); ok(file); }; img.src = u; });
}
const toB64 = blob => new Promise((ok, no) => { const fr = new FileReader(); fr.onload = () => ok(String(fr.result).split(',')[1] || ''); fr.onerror = () => no(fr.error); fr.readAsDataURL(blob); });
async function putRc(r, file){
  const t = cur, ext = (file.name.split('.').pop() || '').toLowerCase();
  if(!/^image\//.test(file.type) && ext !== 'pdf'){ toast('사진이나 PDF만 붙일 수 있어요'); return; }
  if(file.size > 20 * 1024 * 1024 && !/^image\//.test(file.type)){ toast('PDF는 20MB 까지예요'); return; }
  toast('영수증 올리는 중…');
  try{
    const f = await shrink(file), name = f.type === 'image/jpeg' ? 'receipt.jpg' : (f.name || file.name);
    const d = await rpc('receipt', { id: meta.id, tab: meta.tab, row: r.at, match: { m: r.m, x: r.x, ab: r.ab }, name, mime: f.type || file.type, data: await toB64(f) });
    if(cur !== t) return;
    meta.files = meta.files || {}; meta.files[r.at] = d.f; saveTripCache(t.id, { meta });
    closeSheet(); renderCosts(); toast(`붙였어요 · ${d.f.name}`);
  }catch(e){ toast('붙이지 못했어요: ' + (e.message || e)); }
}
async function detachRc(r){
  const t = cur; $('rcDel').disabled = true; $('rcMsg').textContent = '떼는 중…';
  try{
    await rpc('receiptDel', { id: meta.id, tab: meta.tab, row: r.at, match: { m: r.m, x: r.x, ab: r.ab } });
    if(cur !== t) return;
    if(meta.files) delete meta.files[r.at]; saveTripCache(t.id, { meta }); closeSheet(); renderCosts(); toast('영수증 파일을 뗐어요');
  }catch(e){ $('rcDel').disabled = false; $('rcMsg').textContent = '떼지 못했어요: ' + (e.message || e); }
}
function askDelCost(at, qid){
  const r = costs.find(x => qid ? x.qid === qid : String(x.at) === at); if(!r) return;
  if(!r.pending && !(navigator.onLine && token())){ closeSwipes(); toast('인터넷이 연결되어 있을 때 지울 수 있어요'); return; }
  openSheet('경비 삭제', `<div class="note warn" style="margin:0 0 12px">${esc(r.m)} · ${fmtAmt(r.x, r.u)} ${esc(r.u)}<br>${r.pending ? '아직 시트에 올라가지 않은 경비예요. 앱에서만 지워요.' : meta && meta.personal ? '개인 경비 탭에서 이 줄을 지워요.' : `경비 내역서 ${esc(r.at)}행을 지우고 아래 줄을 한 칸씩 당겨요. 수식 칸은 그대로예요.`}</div><button class="pbtn" id="delGo" style="background:#ff3b30">삭제</button>`);
  $('delGo').onclick = () => {
    if(r.pending){ saveQueue(queue().filter(x => x.qid !== r.qid)); costs = costs.filter(x => x !== r); }
    else { enqueue({ type: 'delExpense', tripId: cur.id, meta, at: r.at, match: { e: r.e, m: r.m, x: r.x, ab: r.ab } }); costs = costs.filter(x => x !== r); }
    closeSheet(); renderCosts(); renderStatus(); };
}

/* 경비 수정: 누르면 아래에서 수정 창 (추가와 같은 7칸 · 드롭다운) */
function editCost(id){
  const r = costs.find(x => id.startsWith('q:') ? x.qid === id.slice(2) : String(x.at) === id.slice(2)); if(!r) return;
  if(!r.pending && !(navigator.onLine && token())){ toast('인터넷이 연결되어 있을 때 고칠 수 있어요'); return; }
  const co = shortName((note && note.company) || (cur && tripCache(cur.id).company) || '');
  const bills = [...new Set((cur.personal ? ['개인'] : ['SSEN', ...(co ? [co] : [])]).concat(customBills(), r.a).filter(Boolean))];
  const units = unitList(r.u);
  const opt = (L, v) => L.map(o => `<option value="${esc(o)}"${o === v ? ' selected' : ''}>${esc(o)}</option>`).join('');
  const iso = /^\d{4}-\d{2}-\d{2}/.test(r.e) ? r.e.slice(0, 10) : '';
  openSheet('경비 수정', `<div class="group frm">
    <div class="cell"><span class="body">청구처</span><select id="ce-a" class="${r.a === 'SSEN' ? 'ssen' : 'client'}">${opt(bills, r.a)}<option value="__new">＋ 직접 입력</option></select></div>
    <div class="cell" id="ce-a2w" style="display:none"><input id="ce-a2" placeholder="청구처 이름"></div>
    <div class="cell"><span class="body">날짜</span><input id="ce-e" type="date" value="${esc(iso)}"></div>
    <div class="cell"><span class="body">영수증</span><input id="ce-i" value="${esc(r.i || '-')}"></div>
    <div class="cell"><span class="body">내역</span><input id="ce-m" value="${esc(r.m)}"></div>
    <div class="cell"><span class="body">단위</span><select id="ce-u">${opt(units, r.u)}<option value="__new">＋ 직접 입력</option></select></div>
    <div class="cell"><span class="body">금액</span><button class="sbtn pm" type="button" id="ce-pm" aria-label="플러스 마이너스 바꾸기">±</button><input id="ce-x" inputmode="decimal" value="${esc(String(r.x).replace(/,/g, ''))}"></div>
    <div class="cell"><span class="body">결제</span><input id="ce-ab" value="${esc(r.ab)}"></div></div>
    ${r.pending || (meta && meta.personal) ? '' : `<div class="ghead">영수증 파일</div><div class="rcbox">${rcCardOf(r) || '<div class="gfoot" style="margin:0">영수증 칸에 번호를 넣고 저장하면 파일을 붙일 수 있어요.</div>'}${fileOf(r) ? `<div class="rcbtns"><button class="sbtn" data-rc-open="${esc(r.at)}">열기</button><button class="sbtn" data-rc-pick="${esc(r.at)}">바꾸기</button><button class="sbtn red" id="rcDel">떼기</button></div>` : ''}</div><div class="gfoot" id="rcMsg">드라이브 「${esc(meta ? meta.title : '경비 파일')} 영수증」 폴더에 #번호_내역_통화금액 이름으로 저장하고 영수증 칸에 링크를 걸어요. PC와 같은 폴더예요.</div>`}
    <div class="gfoot">${r.pending ? '아직 시트에 올라가지 않은 경비예요. 올라갈 내용을 고쳐요.' : meta && meta.personal ? '개인 경비 탭의 이 줄을 다시 저장해요.' : `경비 내역서 ${esc(r.at)}행의 7칸만 다시 저장해요. 수식 칸과 문자 원문 메모는 그대로예요.`}</div>
    <button class="pbtn" id="ceSave">저장</button>`);
  bindRc('#sheetBody'); bindPm($('ce-pm'), $('ce-x'));
  if($('rcDel')) $('rcDel').onclick = () => { const b = $('rcDel'); if(!b.dataset.sure){ b.dataset.sure = '1'; b.textContent = '정말 떼기'; $('rcMsg').innerHTML = '<span style="color:var(--danger)">영수증 칸 링크를 지우고 파일은 드라이브 휴지통으로 보내요. 영수증 번호는 그대로예요.</span>'; return; } detachRc(r); };
  const a = $('ce-a'); a.onchange = () => { $('ce-a2w').style.display = a.value === '__new' ? '' : 'none'; a.className = a.value === 'SSEN' ? 'ssen' : 'client'; };
  $('ce-u').dataset.prev = r.u || 'KRW'; $('ce-u').onchange = () => pickCur($('ce-u'));
  $('ceSave').onclick = () => {
    let bill = a.value === '__new' ? $('ce-a2').value.trim() : a.value; if(!bill){ toast('청구처를 넣어 주세요'); return; }
    if(a.value === '__new'){ const L = customBills(); if(!L.includes(bill)){ L.push(bill); store.put('han-billto', L); } }
    const u = $('ce-u').value; rememberCur(u); const xv = Number($('ce-x').value.replace(/[^\d.-]/g, ''));
    if(!$('ce-m').value.trim() || isNaN(xv)){ toast('내역과 금액을 확인해 주세요'); return; }
    const row = { a: bill, e: $('ce-e').value, i: $('ce-i').value.trim() || '-', m: $('ce-m').value.trim(), u, x: inAmt(xv, u), ab: $('ce-ab').value.trim() };
    if(r.pending){
      const q = queue(), op = q.find(x => x.qid === r.qid); if(op){ op.row = row; saveQueue(q); }
    } else {
      const q = queue(), prev = q.filter(x => x.type === 'editExpense' && x.tripId === cur.id && x.at === r.at && !x.sending);
      const match = prev.length ? prev[0].match : { m: r.m, x: r.x, ab: r.ab };   // 시트에는 아직 처음 값이 있음
      if(prev.length) saveQueue(q.filter(x => !prev.includes(x)));
      enqueue({ type: 'editExpense', tripId: cur.id, meta, at: r.at, match, row });
    }
    Object.assign(r, row, r.pending ? {} : { editing: true }); closeSheet(); renderCosts(); renderStatus(); toast(r.pending ? '고쳤어요' : '고쳤어요 · 시트에 저장 중');
  };
}

/* ---------- 시트(아래에서 올라오는 창) · 설정 ---------- */
function openSheet(title, html){ $('sheetTitle').textContent = title; $('sheetBody').innerHTML = html; $('scrim').classList.add('on'); $('sheet').classList.add('on'); }
function closeSheet(){ $('scrim').classList.remove('on'); $('sheet').classList.remove('on'); }
$('scrim').onclick = closeSheet; $('sheetDone').onclick = closeSheet;
document.addEventListener('keydown', e => { if(e.key === 'Escape') closeSheet(); });
$('setBtn').onclick = () => {
  const qu = queue();
  openSheet('설정', `<div class="ghead">내 이름</div>
    <div class="group"><label class="cell"><span class="lab">이름</span><input id="myName" placeholder="예: 한병웅" value="${esc(myName())}"></label></div>
    <div class="gfoot">"내 출장"은 출장자가 이 이름인 출장만 보여요.</div>
    <div class="ghead">내 기본 할 일</div><div class="group" id="tplBox"></div>
    <div class="group" style="margin-top:8px"><div class="cell"><input id="tplNew" style="text-align:left" placeholder="항목 추가 (단계는 > 로 구분)"><button class="sbtn" id="tplAdd">추가</button></div></div>
    <div class="gfoot">내가 출장자인 새 출장을 처음 열면 자동으로 들어가요. 시트 [기본할일] 탭에 저장돼요.</div>
    <div class="ghead"><span>저장 공간 · <b id="stTot" style="color:var(--ink)">계산 중</b></span></div>
    <div class="stbar" id="stBar"></div><div class="legend" id="stLeg"></div>
    <div class="ghead">출장별 PDF</div><div class="group" id="stList"><div class="empty">계산 중…</div></div>
    <div id="stConf"></div>
    <div class="gfoot">지운 PDF는 그 출장을 다시 열면 다시 받아요. 출장 기록(시트)은 지워지지 않아요.</div>
    <div class="group" style="margin-top:16px"><div class="cell press" id="delAll" style="color:var(--danger)">모든 PDF 지우기</div></div>
    <div class="ghead">화면 테마</div>
    <div class="seg"><button data-mode="system">시스템 설정</button><button data-mode="light">라이트</button><button data-mode="dark">다크</button></div>
    <div class="gfoot">처음에는 시스템 설정을 따라요.</div>
    <div class="ghead">연결</div>
    <div class="group"><div class="cell"><span class="lab">계정</span><span class="val">${esc(store.get('han-email') || '연결 안 됨')}</span></div>
      <div class="cell"><span class="lab">대기</span><span class="val">${qu.length}건</span></div>
      ${qu.some(x => x.error) ? '<div class="cell press" id="dropErr" style="color:var(--danger)">오류 난 변경 지우기</div>' : ''}
      <div class="cell press" id="relog" style="color:var(--primary)">${token() ? '연결 정보 바꾸기' : '연결하기'}</div></div>
    <div class="ver">SSEN출장 v${APP_VERSION} · 새로고침하면 새 버전을 확인해요</div>`);
  document.querySelectorAll('#sheetBody [data-mode]').forEach(b => b.onclick = () => { store.set('han-theme', b.dataset.mode); applyTheme(); });
  $('myName').addEventListener('change', () => { store.set('han-myname', $('myName').value.trim()); if(!cur) renderList(); });
  renderStorage(); renderTplBox();
  $('tplAdd').onclick = () => { const v = $('tplNew').value.trim(); if(!v) return; if(!myName()){ toast('내 이름을 먼저 넣어 주세요'); return; } const p = v.split('>').map(x => x.trim()).filter(Boolean); saveTpl(tplList().concat([p.length > 1 ? { title: '', steps: p } : { title: v }])); $('tplNew').value = ''; renderTplBox(); };
  $('relog').onclick = () => openConnect();
  if($('dropErr')) $('dropErr').onclick = () => { saveQueue(queue().filter(x => !x.error)); closeSheet(); renderStatus(); };
  applyTheme();
};

function renderTplBox(){
  const L = tplList();
  $('tplBox').innerHTML = L.length ? L.map((x, i) => `<div class="cell"><div class="body">${x.steps && x.steps.length ? x.steps.map(esc).join(' → ') : esc(x.title)}</div><button class="sbtn tplUp" data-i="${i}"${i ? '' : ' disabled'}>↑</button><button class="sbtn tplDel" data-i="${i}" style="color:var(--danger)">✕</button></div>`).join('') : '<div class="empty">할 일 줄을 왼쪽으로 밀어 ☆ 기본 추가를 누르거나, 아래에서 추가하세요.</div>';
  document.querySelectorAll('.tplDel').forEach(b => b.onclick = () => { saveTpl(tplList().filter((_, i) => i !== +b.dataset.i)); renderTplBox(); });
  document.querySelectorAll('.tplUp').forEach(b => b.onclick = () => { const L = tplList(), i = +b.dataset.i; [L[i-1], L[i]] = [L[i], L[i-1]]; saveTpl(L); renderTplBox(); });
}
function openConnect(){
  const bad = store.json('han-badkey', null), c = conn() || (bad ? { url: bad.url } : {});
  openSheet('연결', `<div class="ghead">연결 링크</div><div class="group"><label class="cell"><input id="cLink" style="text-align:left" placeholder="받은 링크를 붙여 넣으세요" autocomplete="off"><button class="sbtn" id="cPaste" type="button" style="flex:none">붙여넣기</button></label></div>
    <div class="gfoot">붙여 넣으면 아래 주소와 키가 채워져요. 또는 직접 입력.</div>
    <div class="ghead">Apps Script 주소</div><div class="group"><label class="cell"><input id="cUrl" style="text-align:left" placeholder="https://script.google.com/macros/s/…/exec" value="${esc(c.url || '')}"></label></div>
    <div class="ghead">연결 키</div><div class="group"><label class="cell"><input id="cKey" style="text-align:left" placeholder="키" value="${esc(c.key || '')}"></label></div>
    <button class="pbtn" id="cSave">저장하고 불러오기</button><div id="cMsg"></div>
    <div class="gfoot">이 폰에만 저장돼요.</div>`);
  if(bad && !conn()) $('cMsg').innerHTML = '<div class="note err">지난번 연결 키가 맞지 않았어요. 주소는 그대로 두고 키만 다시 넣어 주세요.</div>';
  const fill = v => { const p = parseConnect(v); if(!p) return false; $('cUrl').value = p.url; $('cKey').value = p.key; $('cMsg').innerHTML = '<div class="note ok">링크에서 주소와 키를 채웠어요.</div>'; return true; };
  $('cLink').oninput = () => { const v = $('cLink').value; if(v.trim() && !fill(v)) $('cMsg').innerHTML = '<div class="note err">연결 링크가 아니에요.</div>'; };
  $('cPaste').onclick = async () => { try{ const t = await navigator.clipboard.readText(); $('cLink').value = t; if(!fill(t)) $('cMsg').innerHTML = '<div class="note err">복사한 글이 연결 링크가 아니에요.</div>'; }catch(e){ $('cLink').focus(); } };
  $('cSave').onclick = () => {
    if($('cLink').value.trim()) fill($('cLink').value);
    const url = plainUrl($('cUrl').value), key = $('cKey').value.trim();
    if(!/^https:\/\/script\.google\.com\//.test(url) || !key){ $('cMsg').innerHTML = '<div class="note err">주소와 키를 확인해 주세요.</div>'; return; }
    if(plainUrl((conn() || {}).url) !== url) store.del('han-mailscan');   // 다른 중계(다른 계정 메일함)로 바뀌면 메일을 처음부터(최근 30일) 다시 찾음
    store.put('han-conn', { url, key }); store.del('han-badkey'); closeSheet(); sync(true);
  };
}

const fmtSize = b => b >= 1048576 ? (b / 1048576).toFixed(1) + 'MB' : b >= 1024 ? Math.round(b / 1024) + 'KB' : b + 'B';
let stAsk = null;
async function renderStorage(){
  if(!$('stList')) return;
  const sizes = await fsizes(), keys = Object.keys(sizes);
  let data = 0; try{ for(let i = 0; i < localStorage.length; i++){ const k = localStorage.key(i); data += (k.length + (localStorage.getItem(k) || '').length) * 2; } }catch(e){}
  const pdf = keys.reduce((a, k) => a + sizes[k], 0);
  let total = pdf + data; try{ const e = await navigator.storage.estimate(); if(e && e.usage > total) total = e.usage; }catch(e){}
  const shell = Math.max(total - pdf - data, 0);
  $('stTot').textContent = fmtSize(total);
  const pc = v => total ? (v / total * 100) + '%' : '0';
  $('stBar').innerHTML = `<i style="width:${pc(pdf)};background:var(--primary)"></i><i style="width:${pc(data)};background:var(--accent)"></i><i style="width:${pc(shell)};background:var(--ink-faint)"></i>`;
  $('stLeg').innerHTML = `<span><b style="background:var(--primary)"></b>PDF ${fmtSize(pdf)}</span><span><b style="background:var(--accent)"></b>출장 기록 ${fmtSize(data)}</span><span><b style="background:var(--ink-faint)"></b>앱 ${fmtSize(shell)}</span>`;
  const used = new Set(), rows = trips.map(t => { const ks = tripFiles(t).map(f => f.key).filter(k => k in sizes); ks.forEach(k => used.add(k)); return { t, ks, size: ks.reduce((a, k) => a + sizes[k], 0) }; })
    .filter(r => r.ks.length).sort((a, b) => b.size - a.size);
  const orphan = keys.filter(k => !used.has(k));
  if(orphan.length) rows.push({ t: { id: '__old', code: '목록에 없는 출장' }, ks: orphan, size: orphan.reduce((a, k) => a + sizes[k], 0) });
  const lab = { now: '진행 중', soon: '다가오는 출장', past: '지난 출장' };
  $('stList').innerHTML = rows.length ? rows.map(r => `<div class="cell"><div class="body"><div class="t">${esc(r.t.code)}</div><div class="m">${r.t.id === '__old' ? '' : lab[tripState(r.t)] + ' · '}PDF ${r.ks.length}개</div></div>
      <span class="size">${fmtSize(r.size)}</span><button class="delbtn" data-id="${esc(r.t.id)}">지우기</button></div>`).join('')
    : '<div class="empty">받아 둔 PDF가 없어요.</div>';
  document.querySelectorAll('#stList .delbtn').forEach(b => b.onclick = () => { const r = rows.find(x => x.t.id === b.dataset.id); stAsk = r; stConfirm(); });
  $('delAll').onclick = () => { stAsk = { all: true, size: pdf, ks: keys }; stConfirm(); };
  stConfirm();
}
function stConfirm(){
  const a = stAsk;
  $('stConf').innerHTML = a ? `<div class="confirm">${a.all ? '모든 출장의 PDF' : esc(a.t.code) + '의 PDF ' + a.ks.length + '개'}(${fmtSize(a.size)})를 이 폰에서 지울까요?
    <button id="stYes" style="background:var(--danger);color:#fff">지우기</button><button id="stNo" style="background:var(--surface);color:var(--ink)">취소</button></div>` : '';
  if(!a) return;
  $('stNo').onclick = () => { stAsk = null; stConfirm(); };
  $('stYes').onclick = async () => { if(a.all) await fclear(); else await fdel(a.ks); gotKeys = new Set(await fkeys()); stAsk = null; toast('지웠어요'); renderStorage(); if(cur) renderPlan(true); };
}

/* ---------- 맞추기 ---------- */
async function sync(manual){
  if(syncing) return; syncing = true; lastErr = ''; renderStatus();
  try{
    trips = await loadTrips(); await flush();
    if(myName() && !queue().some(x => x.type === 'tpl')){ try{ const T = await rpc('tpl', { op: 'get', name: myName() }); if(T && T.items) store.put('han-tpl', { name: myName(), items: T.items }); }catch(e){ if(e instanceof NeedLogin) throw e; } }
    if(cur){ const t = trips.find(x => x.id === cur.id); if(t){ cur = t; renderInfo(); if(!t.personal) renderDocs(); renderPlan(true); renderPTripBar(); } }
    else renderList();
    if(manual) toast('최신으로 맞췄어요');
  }catch(e){ if(!(e instanceof NeedLogin)) lastErr = '불러오지 못했어요 (' + e.message + ')'; }
  finally{ syncing = false; cur ? null : renderList(); renderStatus(); }
}


/* ---------- 가져오기: 누를 때만 새로 받기 + 예약 메일 · 빠진 경유편 ---------- */
let pdfjsP = null;
function pdfjs(){ return pdfjsP || (pdfjsP = import('./lib/pdf.min.mjs').then(m => { m.GlobalWorkerOptions.workerSrc = new URL('lib/pdf.worker.min.mjs', location.href).href; return m; })); }
async function pdfText(blob){
  const lib = await pdfjs(), doc = await lib.getDocument({ data: new Uint8Array(await blob.arrayBuffer()) }).promise, out = [];
  for(let p = 1; p <= doc.numPages; p++){
    const tc = await (await doc.getPage(p)).getTextContent(); let y = null, line = '';
    tc.items.forEach(it => { const yy = Math.round(it.transform[5]); if(y !== null && Math.abs(yy - y) > 2){ out.push(line); line = ''; } line += (line ? ' ' : '') + it.str; y = yy; });
    out.push(line);
  }
  return out.map(x => x.replace(/\s+/g, ' ').trim()).filter(Boolean).join('\n');
}
const TICKET = /항공권|e-?ticket|itinerary|여정/i;
const td0 = () => ymd(new Date());
const activeTrips = () => trips.filter(t => !t.end || t.end >= td0());
function tripsForDate(d){ const day = 864e5, x = pD(d); return activeTrips().filter(t => t.start && x >= new Date(pD(t.start) - day) && x <= new Date(+pD(t.end || t.start) + day)); }
/* 예약 메일 → 출장: 날짜가 맞는 출장이 1개면 그것, 여러 개면 메일 주인(=나)이 출장자인 것, 그래도 여러 개면 직접 선택 */
function resolveTrip(dates){ const L = [...new Set(dates.flatMap(d => tripsForDate(d)))]; if(L.length <= 1) return { t: L[0] || null, opts: L }; const mine = L.filter(isMine); return { t: mine.length === 1 ? mine[0] : null, opts: mine.length ? mine.concat(L.filter(x => !mine.includes(x))) : L }; }
// 호텔 · 렌트카는 같은 예약(또는 같은 호텔)일 때만 같은 일정으로 본다 — 다른 호텔의 같은 시각 체크아웃을 지우지 않도록
function hasEvent(t, e){
  if(e.lounge) return (t.raw.events || []).some(x => x.lounge && x.date === e.date && x.title === e.title && e.lounge.guests.every(g => x.lounge.guests.some(y => y.qr === g.qr)));
  const stayKind = e.kind === 'hotel' || e.kind === 'car';
  const same = x => !stayKind || (e.booking && x.booking === e.booking) || (e.hotel && (x.hotel === e.hotel || String(x.detail || '').includes(e.hotel) || String(x.title || '').includes(e.hotel)));
  return (t.raw.events || []).some(x => x.date === e.date && ((((x.time || '') === e.time) && same(x)) || (e.flight && String(x.title).includes(e.flight)) || (stayKind && x.title === e.title && same(x))));
}
let fetching = false;
if(store.get('han-scanver') !== '1.5.9'){ store.del('han-mailscan'); store.set('han-scanver', '1.5.9'); }   // 1.5.9: 못 읽고 지나간 호텔 메일을 다시 읽도록 한 번만 최근 30일부터
async function fetchAll(){
  if(!token()){ login(); return; }
  if(fetching) return; fetching = true; $('fetchBtn').classList.add('busy');
  const P = cur && cur.personal ? cur : null;   // 1.5.3: 개인 여행 안에서 누르면 ERP 출장 · 경비 · 노트 단계는 건너뜀
  const steps = P ? ['내 개인 여행 · 경비 · PDF', '빠진 경유편', '새 예약 메일'] : ['ERP 출장 · 일정', '경비 · 프로젝트 노트 · PDF', '빠진 경유편', '새 예약 메일'];
  const prog = n => { const i = P ? Math.max(0, n - 1) : n; return openSheet('가져오기', `<div class="group">${steps.map((x, k) => `<div class="cell"><span class="body">${x}</span><span>${k < i ? '✓' : k === i ? '<span class="spin"></span>' : ''}</span></div>`).join('')}</div>`); };
  const cands = []; let mailErr = '', lgNote = '';
  try{
    prog(0); await sync(false);
    if(!P) prog(1);
    for(const t of P ? [trips.find(x => x.id === P.id) || P] : activeTrips()){
      try{ const d = await loadDetail(t); saveTripCache(t.id, { note: d.note, meta: d.meta, company: d.note && d.note.company, costs: d.rows });
        if(cur && cur.id === t.id){ note = d.note; meta = d.meta; setCosts(t, d.rows); renderInfo(); if(!t.personal) renderDocs(); buildBillTo(); renderCosts(); } }catch(e){ if(e instanceof NeedLogin) throw e; }
      await downloadFiles(t, true);   // 1.5.4: 개인 여행도 첨부 받기
    }
    gotKeys = new Set(await fkeys());
    prog(2);
    const seen = new Set(), push = (e, src, fixed) => { const k = `${e.date}|${e.time}|${e.flight || e.title}`; if(seen.has(k)) return; seen.add(k); cands.push({ e, src, fixed }); };
    for(const t of P ? [trips.find(x => x.id === P.id) || P] : activeTrips()){
      const done = new Set();
      for(const ev of (t.raw.events || [])){
        const mid = mailIdOf(ev.mailUrl); if(!mid) continue;
        for(const n of (ev.attachments || []).filter(n => TICKET.test(n))){
          const k = `${mid}/${n}`; if(done.has(k)) continue; done.add(k);
          const blob = await fget(k); if(!blob) continue;
          try{ HanFlight.legEvents(HanFlight.parseFlights(await pdfText(blob)), { mailUrl: ev.mailUrl, booking: ev.booking, attachments: ev.attachments }).forEach(e => push(Object.assign(e, { via: true }), 'via', t)); }catch(e){}
        }
      }
    }
    prog(3);
    const me = await myEmail(), since = +store.get('han-mailscan') || Math.floor(Date.now() / 1000) - 30 * 86400;
    try{
      const r = await rpc('mailScan', { after: since, max: 30 }), lounges = []; let oldRelay = false;
      const gone = (r.messages || []).filter(m => /라운지 취소 완료/.test(m.subject || '')).map(m => ({ date: m.date, conf: (String(m.body || '').replace(/[\u200b-\u200f\u2060\ufeff]/g, '').match(/예약번호\s*(\d{8,})/) || [])[1] }));
      for(const m of (r.messages || [])){
        const url = `https://mail.google.com/mail/?authuser=${encodeURIComponent(me)}#all/${m.id}`;
        if(/라운지 (예약|취소) 완료/.test(m.subject || '')){   // 1.5.7
          if(/취소/.test(m.subject)) continue;
          if(m.lounge === undefined){ oldRelay = true; continue; }
          const L = HanFlight.parseLounge(m.lounge, m.subject); if(L) lounges.push({ L, url, off: gone.some(g => g.conf && g.conf === L.conf && g.date > m.date) });
          continue;
        }
        // 항공권 PDF를 먼저 읽고, 본문과 비교해서 구간이 더 많은 쪽을 씀
        let parsed = { legs: [] };
        const pdfs = (m.atts || []).filter(n => TICKET.test(n));
        for(const n of pdfs){ try{ const k = `${m.id}/${n}`; let blob = await fget(k); if(!blob){ const d = await rpc('file', { id: m.id, name: n }); blob = new Blob([b64(d.data)], { type: 'application/pdf' }); await fput(k, blob); } const p = HanFlight.parseFlights(await pdfText(blob)); if(p.legs.length > parsed.legs.length) parsed = p; if(parsed.legs.length) break; }catch(e){} }
        const fromBody = HanFlight.parseFlights(m.body || '');
        if(fromBody.legs.length > parsed.legs.length) parsed = fromBody;
        if(parsed.legs.length) HanFlight.legEvents(parsed, { mailUrl: url, attachments: m.atts || [] }).forEach(e => push(e, 'new'));
        else { const car = HanFlight.parseCar(m.body || '', m.subject || ''), o = { mailUrl: url, attachments: m.atts || [] };
          (car ? HanFlight.carEvents(car, o) : HanFlight.hotelEvents(HanFlight.parseHotel(m.body || '', m.subject || ''), o)).forEach(e => push(e, 'new')); }
      }
      const LG = []; let noFl = 0;
      lounges.forEach(({ L, url, off }) => {
        const hit = activeTrips().map(t => ({ t, f: HanFlight.loungeFlight(L, t.raw.events) })).filter(x => x.f), mine = hit.length === 1 ? hit[0] : P && hit.find(x => x.t.id === P.id);
        const f = mine ? mine.f : hit.length ? hit[0].f : HanFlight.loungeFlight(L, cands.map(c => c.e)); if(!f){ noFl++; return; }
        const e = HanFlight.loungeEvent(L, f, { mailUrl: url }), fixed = mine ? mine.t : undefined; if(off) e.off = true;
        const same = LG.find(x => x.fixed === fixed && !x.e.off && !off && x.e.date === e.date && x.e.time === e.time && x.e.title === e.title);
        if(same) same.e.lounge = HanFlight.mergeLounge(same.e.lounge, e.lounge); else LG.push({ e, fixed });
      });
      LG.forEach(x => cands.push({ e: x.e, src: 'new', fixed: x.fixed }));
      if(noFl) lgNote = `라운지 메일 ${noFl}통은 날짜와 공항이 맞는 비행기 일정이 없어 넣지 못했어요. 항공권을 먼저 넣고 메일을 다시 찾아 주세요.`;
      if(oldRelay) lgNote = '라운지 메일은 중계를 새 버전으로 바꾼 뒤 읽을 수 있어요.';
      else store.set('han-mailscan', String(r.now || Math.floor(Date.now() / 1000)));
    }catch(e){ if(e instanceof NeedLogin) throw e; mailErr = e.message; }
    showCands(cands, mailErr, lgNote);
  }catch(e){ closeSheet(); if(!(e instanceof NeedLogin)) toast('가져오지 못했어요 (' + e.message + ')'); }
  finally{ fetching = false; $('fetchBtn').classList.remove('busy'); renderStatus(); }
}
function showCands(cands, mailErr, lgNote){
  // 예약(메일)별 묶음 → 출장 결정 → 이미 있는 구간 빼기
  const G = new Map();
  cands.forEach(c => { const k = (c.fixed ? c.fixed.id + '|' : '') + (c.e.mailUrl || c.e.booking || c.e.flight); if(!G.has(k)) G.set(k, { src: c.src, fixed: c.fixed, legs: [] }); G.get(k).legs.push(c.e); });
  const groups = [...G.values()].map(g => { const r = g.fixed ? { t: g.fixed, opts: [g.fixed] } : resolveTrip(g.legs.map(e => e.date)); return Object.assign(g, r); })
    .map(g => Object.assign(g, { legs: g.legs.filter(e => !(g.t ? [g.t] : (g.opts || [])).some(t => hasEvent(t, e))) }))
    .filter(g => g.legs.length && g.opts.length);
  const rescan = '<button class="pbtn" id="reScan" style="background:var(--surface-2);color:var(--primary)">최근 30일 메일 다시 찾기</button>';
  const bindRescan = () => { if($('reScan')) $('reScan').onclick = () => { store.set('han-mailscan', String(Math.floor(Date.now() / 1000) - 30 * 86400)); closeSheet(); fetchAll(); }; };
  if(!groups.length){ openSheet('가져오기', `<div class="note ok" style="margin:0">최신으로 맞췄어요. 새로 추가할 일정은 없어요.</div>${lgNote ? `<div class="note warn">${esc(lgNote)}</div>` : ''}${rescan}<div class="gfoot">예전에 받은 항공권·호텔·렌트카 메일이 빠졌다면 다시 찾기를 눌러 주세요.</div>${mailErr ? `<div class="gfoot">메일 확인 실패: ${esc(mailErr)} (중계 스크립트를 새 버전으로 배포했는지 확인)</div>` : ''}`); bindRescan(); return; }
  const who = e => { const m = String(e.mailUrl || '').match(/authuser=([^#&]+)/); return m ? decodeURIComponent(m[1]).split('@')[0] + '@ 메일' : ''; };
  const trip = t => t.personal ? '✈︎ ' + esc(t.code) + ' · 개인 여행' : [t.code, tripCache(t.id).company, withRank(t.traveler)].filter(Boolean).map(esc).join(' · ');
  const html = groups.map((g, gi) => {
    const head = g.src === 'via' ? '빠진 경유편' : g.legs[0].kind === 'lounge' ? `라운지 · ${g.legs[0].lounge.guests.length}명${g.legs[0].off ? ' · 취소 메일 있음' : ''}` : g.legs[0].kind === 'hotel' ? `호텔 · ${g.legs[0].hotel || ''}` : g.legs[0].kind === 'car' ? `렌트카 · ${g.legs[0].hotel || ''}` : (g.legs[0].booking ? String(g.legs[0].booking).split(':')[0] + ' 항공권' : '예약 메일');
    const pick = g.t ? `<div class="m">출장: <b style="color:var(--primary)">${trip(g.t)}</b>${g.src === 'via' ? '' : ' (자동)'}</div>`
      : `<div class="m" style="color:var(--warning)">날짜가 겹치는 출장 ${g.opts.length}개 · 출장을 골라야 추가돼요</div><select class="gsel" data-g="${gi}"><option value="">출장 선택…</option>${g.opts.map((t, i) => `<option value="${esc(t.id)}">${trip(t)}${i === 0 && isMine(t) ? ' (추천)' : ''}</option>`).join('')}</select>`;
    return `<div class="group cgrp" data-g="${gi}" style="margin-top:12px"><div class="cell cand ghd"><input type="checkbox" class="gck"${g.t ? (g.legs.every(e => e.off) ? '' : ' checked') : ' disabled'}><div class="body"><div class="t" style="font-size:15px"><b>${esc(head)}</b> ${esc(who(g.legs[0]))}</div>${pick}</div></div>`
      + g.legs.map((e, li) => `<label class="cell cand" style="padding-left:44px"><input type="checkbox" class="lck" data-l="${li}"${g.t ? (e.off ? '' : ' checked') : ' disabled'}><div class="body"><div class="t" style="font-size:15px">${fD(pD(e.date))} ${esc(e.time)} · ${esc(e.title)}</div>${e.detail ? `<div class="m">${esc(e.detail)}</div>` : ''}</div></label>`).join('') + '</div>';
  }).join('');
  openSheet('가져오기 결과', `<div class="gfoot" style="margin-top:0">${cur && cur.personal ? "개인 여행 · 경비를" : "ERP · 경비 · PDF는"} 최신으로 맞췄어요. 같은 예약의 구간은 한 묶음으로 같은 출장에 들어가요.</div>${html}${lgNote ? `<div class="note warn">${esc(lgNote)}</div>` : ''}<button class="pbtn" id="candGo"></button>${rescan}${mailErr ? `<div class="gfoot">메일 확인 실패: ${esc(mailErr)}</div>` : ''}`);
  bindRescan();
  const count = () => { $('candGo').textContent = `선택한 일정 추가 (${document.querySelectorAll('.cgrp .lck:checked').length})`; };
  document.querySelectorAll('.cgrp').forEach(box => { const g = groups[+box.dataset.g], gck = box.querySelector('.gck'), L = [...box.querySelectorAll('.lck')], sel = box.querySelector('.gsel');
    gck.onchange = () => { L.forEach(x => x.checked = gck.checked); count(); };
    L.forEach(x => x.onchange = () => { gck.checked = L.some(y => y.checked); count(); });
    if(sel) sel.onchange = () => { g.t = g.opts.find(t => t.id === sel.value) || null; const on = !!g.t; gck.disabled = !on; gck.checked = on; L.forEach(x => { x.disabled = !on; x.checked = on; }); count(); };
  });
  count();
  $('candGo').onclick = () => {
    const keep = cur; let n = 0;
    document.querySelectorAll('.cgrp').forEach(box => { const g = groups[+box.dataset.g]; if(!g.t) return;
      box.querySelectorAll('.lck:checked').forEach(c => { const ev = Object.assign({}, g.legs[+c.dataset.l]); delete ev.leg; delete ev.kind; delete ev.hotel; delete ev.off; cur = g.t;
        const old = ev.lounge && (cur.raw.events || []).find(x => x.lounge && x.date === ev.date && x.title === ev.title);   // 이미 있는 라운지에 사람만 더하기
        if(old) saveEventOp('edit', evMatch(old), { lounge: HanFlight.mergeLounge(old.lounge, ev.lounge) }); else saveEventOp('add', null, ev); n++; }); });
    cur = keep; closeSheet(); if(cur) renderPlan(true); toast(n ? `일정 ${n}개를 추가했어요` : '추가한 일정이 없어요');
  };
}
$('fetchBtn').onclick = () => VIEW ? viewRefresh() : fetchAll();
async function viewRefresh(){ await sync(true); if(cur) loadTripDetail(cur, false); }
/* 받은 사람 화면: 일정 · 경비 위 안내 줄 */
function renderView(){
  if(!VIEW || !cur) return; const t = cur, at = (store.json('han-trips', null) || {}).at;
  const a = t.start ? pD(t.start) : null, b = t.end ? pD(t.end) : a, tm = at ? new Date(at) : null;
  const html = `<b>✈︎ ${esc(t.code)}${a ? ` · ${fD(a)} ~ ${fD(b)}` : ''}</b><br>${esc(sharedName(t) || '보낸 사람')}님이 공유 · 보기만 가능${tm ? ` · ${tm.getMonth() + 1}/${tm.getDate()} ${String(tm.getHours()).padStart(2, '0')}:${String(tm.getMinutes()).padStart(2, '0')} 기준` : ''}`;
  $('vbarP').innerHTML = html; $('vbarC').innerHTML = html;
}

/* ---------- 시작 ---------- */
takeConnectLink();
applyTheme();
const cached = store.json('han-trips', null);
trips = cached ? cached.trips : [];
showList();
if(VIEW){   // 1.5.4: 받은 사람 — 목록 없이 그 여행 하나만
  document.body.classList.add('viewer'); $('fetchBtn').textContent = '↻ 새로고침';
  if(trips[0]) openTrip(trips[0].id);
  sync(false).then(() => { if(!cur && trips[0]) openTrip(trips[0].id); renderView(); });
} else if(token() && !cached) sync(false);
document.addEventListener('visibilitychange', () => { if(document.visibilityState === 'visible' && token()) { flush(); } });

// 업데이트 확인: 새로고침하면 새 버전을 받음
(function(){
  const last = store.get('han-ver'); if(last && last !== APP_VERSION) setTimeout(() => toast(`업데이트됨 v${APP_VERSION}`), 500);
  store.set('han-ver', APP_VERSION);
  if(!DEMO && 'serviceWorker' in navigator && (location.protocol === 'https:' || location.hostname === 'localhost')){
    navigator.serviceWorker.register('sw.js', { updateViaCache: 'none' }).then(r => r.update()).catch(() => {});
    let reloaded = false; navigator.serviceWorker.addEventListener('controllerchange', () => { if(!reloaded){ reloaded = true; location.reload(); } });
  }
})();
window.__han = { addrOf, parseSms, parseNote, expandTab, tripFromRow, todoItems, state: () => ({ trips, cur, note, meta, costs, queue: queue() }) };
}
