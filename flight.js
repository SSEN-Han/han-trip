// 항공 예약(전자항공권 PDF·메일 본문) → 구간 목록. 브라우저·node 공용.
(function(root){
  const AIRPORT = [
    [/인천/, 'ICN'], [/김포/, 'GMP'], [/김해|부산/, 'PUS'], [/제주/, 'CJU'],
    [/인디라 ?간디|뉴델리|델리/, 'DEL'], [/푸네/, 'PNQ'], [/뭄바이|차트라파티/, 'BOM'], [/벵갈루루|방갈로르/, 'BLR'], [/첸나이/, 'MAA'],
    [/수완나품/, 'BKK'], [/돈므앙/, 'DMK'], [/스히폴|암스테르담/, 'AMS'], [/프랑크푸르트/, 'FRA'], [/뮌헨/, 'MUC'], [/샤를 ?드 ?골|파리/, 'CDG'],
    [/히드로|런던/, 'LHR'], [/나리타/, 'NRT'], [/하네다/, 'HND'], [/간사이|오사카/, 'KIX'], [/창이|싱가포르/, 'SIN'], [/홍콩/, 'HKG'],
    [/푸둥|상하이/, 'PVG'], [/베이징|서우두|다싱/, 'PEK'], [/타오위안|타이베이/, 'TPE'], [/두바이/, 'DXB'], [/도하|하마드/, 'DOH'],
    [/이스탄불/, 'IST'], [/헬싱키/, 'HEL'], [/로스앤젤레스/, 'LAX'], [/샌프란시스코/, 'SFO'], [/존 ?F\.? ?케네디|뉴욕/, 'JFK'],
    [/시카고|오헤어/, 'ORD'], [/애틀랜타/, 'ATL'], [/시애틀/, 'SEA'], [/토론토/, 'YYZ'], [/밴쿠버/, 'YVR'], [/호찌민|떤선녓/, 'SGN'],
    [/하노이|노이바이/, 'HAN'], [/쿠알라룸푸르/, 'KUL'], [/자카르타|수카르노/, 'CGK'], [/마닐라/, 'MNL'], [/시드니/, 'SYD'], [/멜버른/, 'MEL']];
  const KOREA = ['ICN','GMP','PUS','CJU'];
  const code = name => { for(const [re, c] of AIRPORT) if(re.test(name)) return c; const m = String(name).match(/\b([A-Z]{3})\b/); return m ? m[1] : ''; };
  const clean = s => String(s || '').replace(/ /g, ' ').replace(/[ \t]*\([ \t]*/g, ' (').replace(/[ \t]*\)/g, ')').replace(/[ \t]+([,.])/g, '$1').replace(/[ \t]+/g, ' ');
  const pt = (y, mo, d, hm, place) => {
    place = place.trim().replace(/\s+/g, ' ');
    const tm = place.match(/\s(T\d+|터미널\s*\d+)\s*$/), term = tm ? tm[1].replace(/터미널\s*/, 'T') : '';
    const ap = tm ? place.slice(0, tm.index).trim() : place;
    return { date: `${y}-${String(mo).padStart(2,'0')}-${String(d).padStart(2,'0')}`, time: hm.padStart(5, '0'), airport: ap, term, code: code(ap) };
  };
  function parseFlights(text){
    const t = clean(text), lines = t.split(/\n/).map(s => s.trim()).filter(Boolean);
    const booking = (t.match(/(?:트립닷컴|Trip\.com)\s*예약번호\s*(\d{8,})/i) || [])[1] || '';
    // PNR: '예약 정보' 쪽 구간 제목 다음 줄들에서 끝 6자리
    const pnr = {}; let route = null;
    const infoEnd = lines.findIndex(l => /^항공편 정보/.test(l));
    lines.slice(0, infoEnd < 0 ? lines.length : infoEnd).forEach(l => {
      const r = l.match(/^([^\d()]+?)\s+-\s+([^\d()]+)$/); if(r){ route = `${r[1].trim()} - ${r[2].trim()}`; return; }
      const p = l.match(/\b([A-Z0-9]{6})$/); if(route && p && !pnr[route] && /[A-Z]/.test(p[1])) pnr[route] = p[1];
    });
    const legs = []; route = null; let cur = null;
    const D = /(출발|도착)\s*(\d{4})\s*년\s*(\d{1,2})\s*월\s*(\d{1,2})\s*일\s*(\d{1,2}:\d{2})\s*,\s*(.+)$/;
    lines.slice(infoEnd < 0 ? 0 : infoEnd + 1).forEach(l => {
      if(/^수하물/.test(l)) route = '__end';
      if(route === '__end') return;
      const r = l.match(/^([^\d()]+?)\s+-\s+([^\d()]+)$/); if(r){ route = `${r[1].trim()} - ${r[2].trim()}`; cur = { route, pnr: pnr[route] || '' }; legs.push(cur); return; }
      const m = l.match(D); if(m && cur){ cur[m[1] === '출발' ? 'dep' : 'arr'] = pt(m[2], m[3], m[4], m[5], m[6]); return; }
      const a = l.match(/^항공사\s+(.+)$/); if(a && cur){
        const parts = a[1].split('/').map(s => s.trim()), f0 = parts[0].match(/^(.*?)\s*([A-Z0-9]{2}\s?\d{1,4})$/);
        cur.airline = f0 ? f0[1].trim() : parts[0]; cur.flight = f0 ? f0[2].replace(/\s/g, '') : '';
        if(parts[1]){ const f1 = parts[1].match(/([A-Z0-9]{2}\s?\d{1,4})/); cur.codeshare = f1 ? f1[1].replace(/\s/g, '') : ''; }
      }
    });
    const ok = legs.filter(x => x.dep && x.arr);
    if(ok.length) return { booking, legs: ok };
    return parseMailBody(text);
  }
  // trip.com 예약 확정 메일 본문: "가는편: 서울 - 취리히 | 2026년 12월 14일" / "13:30  ICN 인천국제공항 T1" / "루프트한자 LH719 | 일반석" / "12월 18일"
  function parseMailBody(text){
    const t = String(text || '').replace(/[\u200b-\u200f\u202a-\u202e\u2060\ufeff]/g, '').replace(/\u00a0/g, ' ');
    const L = t.split(/\n/).map(x => x.replace(/[\t ]+/g, ' ').trim()).filter(Boolean);
    const booking = ((t.match(/예약번호\s*([\d\s]{12,})/) || [])[1] || '').replace(/\s/g, '');
    const pnr = (t.match(/PNR\)?\s*[:：]\s*([A-Z0-9]{6})/) || [])[1] || '';
    let y = 0, mo = 0, d = 0, cur = null; const legs = [], pts = [];
    const day = () => `${y}-${String(mo).padStart(2,'0')}-${String(d).padStart(2,'0')}`;
    L.forEach(l => {
      let m;
      if((m = l.match(/(\d{4})\s*년\s*(\d{1,2})\s*월\s*(\d{1,2})\s*일/))){ y = +m[1]; mo = +m[2]; d = +m[3]; return; }
      if(y && (m = l.match(/^(\d{1,2})\s*월\s*(\d{1,2})\s*일$/))){ const nm = +m[1]; if(nm < mo) y++; mo = nm; d = +m[2]; if(pts.length % 2 === 1) pts[pts.length - 1].dayChange = day(); return; }
      if(y && (m = l.match(/^(\d{1,2}:\d{2})\s+([A-Z]{3})\s+(.+)$/))){
        const tm = m[3].match(/\s(T\d+)$/);
        pts.push({ time: m[1].padStart(5, '0'), code: m[2], airport: tm ? m[3].slice(0, tm.index).trim() : m[3].trim(), term: tm ? tm[1] : '', date: day() });
        if(pts.length % 2 === 1){ cur = { dep: pts[pts.length - 1], pnr }; legs.push(cur); } else if(cur){ cur.arr = pts[pts.length - 1]; }
        return;
      }
      if(cur && !cur.flight && (m = l.match(/^(.+?)\s+([A-Z0-9]{2}\d{1,4})\s*\|/))){ cur.airline = m[1].trim(); cur.flight = m[2]; }
    });
    // 날짜가 바뀐 줄("12월 18일")은 그 다음 도착 시간에 적용
    legs.forEach(g => { if(g.dep.dayChange && g.arr) g.arr.date = g.dep.dayChange; });
    return { booking, legs: legs.filter(g => g.dep && g.arr) };
  }

  // 호텔 예약 확정 메일(메리어트 본보이 · 힐튼 아너스 · 트립닷컴) → 체크인/체크아웃
  function parseHotel(text, subject){
    const raw = String(text || '').replace(/[​-‏‪-‮⁠﻿]/g, '').replace(/ /g, ' ');
    const L = raw.split(/\n/).map(x => x.replace(/[\t ]+/g, ' ').trim()).filter(Boolean);
    // 전달(FW) 메일: 맨 위 「-----Original Message----- / From: … / Subject: …」 머리글과 그림 자리 줄을 떼어 냄 — 메리어트는 첫 줄을 호텔 이름으로 봄
    const fwd = L.slice(0, 4).findIndex(l => /^-{2,}\s*(Original Message|Forwarded message|원본 메시지|전달된 메시지)|^(From|보낸 사람)\s*:/i.test(l));
    if(fwd >= 0){
      const sj = L.slice(fwd, fwd + 14).findIndex(l => /^(Subject|제목)\s*:/i.test(l));
      let s = sj >= 0 ? fwd + sj + 1 : fwd + 1;
      if(sj < 0) while(s < L.length && /^(From|To|Cc|Sent|Date|보낸 사람|받는 사람|참조|보낸 날짜|날짜)\s*:/i.test(L[s])) s++;
      while(s < L.length && /^\[(image|cid|그림)[^\]]*\]$/i.test(L[s])) s++;
      L.splice(0, s);
    }
    const subj = String(subject || '');
    const pad = n => String(n).padStart(2, '0');
    const ymd = (y, m, d) => `${y}-${pad(m)}-${pad(d)}`;
    const hm = s => { if(!s) return ''; let m = s.match(/(오전|오후)?\s*(\d{1,2}):(\d{2})\s*(AM|PM)?/i); if(!m) return ''; let h = +m[2]; const pm = m[1] === '오후' || /pm/i.test(m[4] || ''), am = m[1] === '오전' || /am/i.test(m[4] || ''); if(pm && h < 12) h += 12; if(am && h === 12) h = 0; return `${pad(h)}:${m[3]}`; };
    const H = { name: '', addr: '', tel: '', conf: '', inDate: '', inTime: '', outDate: '', outTime: '' };
    const idx = re => L.findIndex(l => re.test(l));
    if(/booking\.com/i.test(raw) && /체크인\s+\d{4}\s*년/.test(raw)){
      // Booking.com (2026-12-07): 제목 "감사합니다! 하얏트 푸네 예약이 확정되었습니다" / "체크인 2026년 12월 13일 일요일 (14:00부터)"
      //   "위치" 다음 1~2줄 주소, "전화 +91…", "예약번호: 5548687663". 먼저 봄 — 메리어트 호텔을 Booking.com 으로 예약한 경우도 있음
      H.name = (subj.match(/(?:감사합니다!?|확정!?)\s*(.+?)\s*예약이 확정/) || [])[1] || (raw.match(/,\s*(.+?)\s*에서 뵙겠습니다/) || [])[1] || '';
      H.conf = (raw.match(/예약\s*번호[:\s]*(\d{6,})/) || [])[1] || '';
      const at = (lab, k) => { const l = L.find(x => new RegExp('^' + lab + '\\s+\\d{4}\\s*년').test(x)); if(!l) return; const d = l.match(/(\d{4})\s*년\s*(\d{1,2})\s*월\s*(\d{1,2})\s*일/); H[k + 'Date'] = ymd(d[1], d[2], d[3]); const t = l.match(/\((?:[^)]*?)(\d{1,2}:\d{2})/); H[k + 'Time'] = t ? t[1].padStart(5, '0') : ''; };
      at('체크인', 'in'); at('체크아웃', 'out');
      const a = idx(/^위치$/); if(a >= 0) H.addr = [L[a + 1], /^(전화|기타 연락처)/.test(L[a + 2] || '') ? '' : L[a + 2]].filter(Boolean).join(' ');
      H.tel = ((raw.match(/(?:^|\n)\s*전화\s+(\+?[\d][\d\s-]{6,})/) || [])[1] || '').trim();
    } else if(/marriott|본보이|확약 번호/i.test(raw)){
      // 메리어트: 첫 줄 호텔명, 다음 줄 주소, 전화 / "체크인" 다음 줄 날짜 YYYY/MM/DD, 그다음 시간
      H.name = L[0]; H.addr = L[1] || ''; H.tel = (L[2] || '').match(/^\+?[\d\s-]{7,}$/) ? L[2] : '';
      H.conf = (raw.match(/확약 번호[:\s]*(\d+)/) || raw.match(/Confirmation (?:Number|#)[:\s]*(\d+)/i) || [])[1] || '';
      const at = (lab, k) => { const i = idx(new RegExp('^' + lab + '$')); if(i < 0) return; const d = (L[i + 1] || '').match(/(\d{4})[\/.-](\d{1,2})[\/.-](\d{1,2})/); if(d) H[k + 'Date'] = ymd(d[1], d[2], d[3]); H[k + 'Time'] = hm(L[i + 2]); };
      at('체크인', 'in'); at('체크아웃', 'out');
    } else if(/hilton|힐튼|Hilton Honors/i.test(raw)){
      // 힐튼: "예약 확인 번호 N" 다음 줄 호텔명, 주소, 전화 / "9월 28" + "체크인: 4:00 PM"
      const ci = idx(/예약 확인 번호|Confirmation (?:Number|#)/i);
      H.conf = (raw.match(/(?:예약 확인 번호|확인 no\.|Confirmation (?:Number|#)?)\s*#?\s*(\d{6,})/i) || [])[1] || '';
      if(ci >= 0){ H.name = L[ci + 1] || ''; H.addr = L[ci + 2] || ''; H.tel = /^\+?[\d\s().-]{7,}$/.test(L[ci + 3] || '') ? L[ci + 3] : ''; }
      const y0 = +((raw.match(/(\d{4})\s*예약이 확정|,\s*(\d{4})/) || [])[1] || (raw.match(/(20\d{2})/) || [])[1] || new Date().getFullYear());
      const at = (lab, k) => { const i = idx(new RegExp('^' + lab + '\\s*:')); if(i < 0) return; H[k + 'Time'] = hm(L[i]); for(let j = i - 1; j >= Math.max(0, i - 3); j--){ const d = L[j].match(/^(\d{1,2})\s*월\s*(\d{1,2})$/); if(d){ H[k + 'Mo'] = +d[1]; H[k + 'D'] = +d[2]; break; } } };
      at('체크인', 'in'); at('체크아웃', 'out');
      if(H.inMo){ H.inDate = ymd(y0, H.inMo, H.inD); if(H.outMo) H.outDate = ymd(H.outMo < H.inMo ? y0 + 1 : y0, H.outMo, H.outD); }
    } else {
      // 트립닷컴: "체크인" 다음 줄 "2026년 8월 28일 15:00~00:30" / "주소" 다음 줄 / "전화 문의+45-…" / 제목 "[예약 확정 안내] 호텔명 예약이"
      H.name = (subj.match(/\]\s*(.+?)\s*예약이 확정/) || [])[1] || '';
      // 1.5.8: 「확정번호 안내」 메일은 제목이 "호텔명 예약 확정번호가 제공되었습니다" — 전화 줄 위가 "숙소에 메시지 보내기"라 제목 · 인사말에서 이름을 읽음
      if(!H.name) H.name = (subj.match(/^(?:(?:FW|FWD|RE|전달)\s*:\s*)*(.+?)\s*예약 확정번호가 제공/i) || [])[1] || (raw.match(/님,\s*(.+?)에서 제공한 숙소 확정번호/) || [])[1] || (raw.match(/(?:^|\n)[\s|]*(.+?)\s*숙박\s*\(체크인:/) || [])[1] || '';
      if(!H.name){ const t = idx(/^전화 문의/); if(t >= 2) H.name = L[t - 2]; }
      H.tel = ((raw.match(/전화 문의\s*([+\d][\d\s-]{6,})/) || [])[1] || '').trim();
      const a = idx(/^주소$/), a1 = L.find(l => /^주소[\s|*:]+\S/.test(l)); if(a >= 0) H.addr = L[a + 1] || ''; else if(a1) H.addr = a1.replace(/^주소[\s|*:]+/, '');
      H.conf = ((raw.match(/예약 번호[\s|*]*(\d{10,})/) || [])[1] || '');
      // 1.5.9: 새 양식은 「체크인」과 날짜가 같은 줄 — 같은 줄 · 다음 줄 모두 읽고, 표에서 못 찾으면 맨 위 「숙박(체크인: …; 체크아웃: …)」 문장에서 날짜만
      const all = L.join('\n'), dt = '(\\d{4})\\s*년\\s*(\\d{1,2})\\s*월\\s*(\\d{1,2})\\s*일';
      const at = (lab, k) => { const d = all.match(new RegExp('^[|*\\s]*' + lab + '[|*\\s]*' + dt + '[|*\\s]*(\\d{1,2}:\\d{2})?', 'm')) || all.match(new RegExp(lab + ':\\s*' + dt)); if(d){ H[k + 'Date'] = ymd(d[1], d[2], d[3]); H[k + 'Time'] = d[4] ? d[4].padStart(5, '0') : ''; } };
      at('체크인', 'in'); at('체크아웃', 'out');
    }
    return H.name && H.inDate && H.outDate ? H : null;
  }
  // 렌터카 예약 확정 메일(트립닷컴 · 렌탈카닷컴) → 인수/반납
  function parseCar(text, subject){
    const raw = String(text || '').replace(/[​-‏‪-‮⁠﻿]/g, '').replace(/ /g, ' ');
    if(!/렌터카|렌트카|car rental|rental car|rentalcars/i.test(raw + ' ' + (subject || ''))) return null;
    const L = raw.split(/\n/).map(x => x.replace(/[\t ]+/g, ' ').trim()).filter(Boolean);
    const after = (re, n) => { const i = L.findIndex(l => re.test(l)); return i < 0 ? '' : (L[i + (n || 1)] || ''); };
    const dt = s => { const m = String(s).match(/(\d{4})-(\d{2})-(\d{2})\s*(\d{1,2}:\d{2})?/); return m ? { d: `${m[1]}-${m[2]}-${m[3]}`, t: (m[4] || '').padStart(5, '0') } : null; };
    const C = { conf: '', car: '', pick: null, drop: null, pickLoc: '', pickAddr: '', pickTel: '', dropLoc: '', dropAddr: '' };
    C.conf = (raw.match(/예약번호[:\s]*([\d]{8,})/) || raw.match(/(?:Booking|Reservation) (?:number|reference)[:\s#]*([A-Z0-9-]{6,})/i) || [])[1] || '';
    C.car = after(/^차량 모델 정보$/) || ((raw.match(/이용하실 (.+?)\s*예약이 확정/) || [])[1] || '');
    C.pick = dt(after(/^인수 시간:?$/)) || dt((raw.match(/인수:\s*([\d-]+ [\d:]+)/) || [])[1] || '');
    C.drop = dt(after(/^반납일시:?$/)) || dt((raw.match(/반납:\s*([\d-]+ [\d:]+)/) || [])[1] || '');
    const blk = (lab, k) => { const i = L.findIndex(l => new RegExp('^' + lab + ':?$').test(l)); if(i < 0) return; C[k + 'Loc'] = L[i + 1] || ''; for(let j = i + 2; j < Math.min(L.length, i + 6); j++){ if(/^\+?[\d][\d\s-]{6,}$/.test(L[j])) C[k + 'Tel'] = L[j]; else if(/\d/.test(L[j]) && /,/.test(L[j]) && !/영업|open/i.test(L[j])) { C[k + 'Addr'] = L[j]; break; } } };
    blk('인수지점', 'pick'); blk('반납지점', 'drop');
    return C.pick && C.drop ? C : null;
  }
  function carEvents(C, opt){
    opt = opt || {}; if(!C) return [];
    const base = { mailUrl: opt.mailUrl || '', booking: C.conf ? `car:${C.conf}` : '', attachments: opt.attachments || [], kind: 'car', hotel: C.car };
    return [
      Object.assign({ date: C.pick.d, time: C.pick.t || '', title: '렌트카 인수', hint: C.pickLoc, detail: [C.car, C.pickLoc, C.pickAddr, C.pickTel, C.conf ? `예약번호 ${C.conf}` : ''].filter(Boolean).join(' · ') }, base),
      Object.assign({ date: C.drop.d, time: C.drop.t || '', title: '렌트카 반납', hint: C.dropLoc, detail: [C.car, C.dropLoc, C.dropAddr].filter(Boolean).join(' · ') }, base, { attachments: [] })
    ];
  }
  function hotelEvents(H, opt){
    opt = opt || {}; if(!H) return [];
    const base = { mailUrl: opt.mailUrl || '', booking: H.conf ? `hotel:${H.conf}` : '', attachments: opt.attachments || [], kind: 'hotel', hotel: H.name };
    return [
      Object.assign({ date: H.inDate, time: H.inTime || '15:00', title: '호텔 체크인', hint: H.inTime ? `체크인 ${H.inTime}부터` : '', detail: [H.name, H.addr, H.tel, H.conf ? `확인번호 ${H.conf}` : ''].filter(Boolean).join(' · ') }, base),
      Object.assign({ date: H.outDate, time: H.outTime || '11:00', title: '호텔 체크아웃', hint: H.outTime ? `체크아웃 ${H.outTime}까지` : '', detail: [H.name, H.addr].filter(Boolean).join(' · ') }, base, { attachments: [] })
    ];
  }
  // 트립닷컴 「VIP 라운지 예약 완료」 메일(중계가 줄 글자로 바꿔 준 것, QR 은 "[QR]내용" 줄) → 라운지 이용권
  function parseLounge(text, subject){
    if(!/라운지 예약 완료/.test(subject || '')) return null;
    const L = String(text || '').replace(/[\u200b-\u200f\u202a-\u202e\u2060\ufeff]/g, '').replace(/\u00a0/g, ' ').split(/\n/).map(x => x.replace(/\s+/g, ' ').trim()).filter(Boolean);
    const at = lab => L.indexOf(lab), val = lab => { const i = at(lab); return i < 0 ? '' : L[i + 1] || ''; };
    const h = at('운영시간'), p = at('위치정보'), q = at('라운지 이용 QR코드'); if(h < 1 || q < 0) return null;
    const guests = [];
    L.forEach((l, i) => { if(!l.startsWith('[QR]')) return;
      const c = (L[i - 1] || '').match(/^코드\s*:?\s*(\S+)/); guests.push({ name: (c ? L[i - 2] : L[i - 1]) || '', code: c ? c[1] : '', qr: l.slice(4) }); });
    if(!guests.length) return null;
    const v = L.join(' ').match(/(\d{4})년 (\d{1,2})월 (\d{1,2})일부터 (\d{4})년 (\d{1,2})월 (\d{1,2})일까지 유효/), d = (y, m, x) => `${y}-${String(m).padStart(2, '0')}-${String(x).padStart(2, '0')}`;
    const where = p >= 0 ? L[p + 1] || '' : '';
    return { name: L[h - 1], hours: val('운영시간'), max: parseInt(val('최대 이용 시간'), 10) || 3, place: val('위치'), airport: where, code: code(where),
      way: p >= 0 ? L.slice(p + 2, q).join(' ') : '', from: v ? d(v[1], v[2], v[3]) : '', to: v ? d(v[4], v[5], v[6]) : '',
      conf: (L.join(' ').match(/예약번호\s*(\d{8,})/) || [])[1] || '', guests };
  }
  // 라운지와 같은 공항에서, 유효 기간 안에 떠나는 비행기 (같은 예약번호 먼저, 그다음 빠른 날짜)
  function loungeFlight(L, events){
    const A = (events || []).filter(e => { const m = String(e.title).match(/^(?:출국|출발|귀국)\s*·[^·]*·\s*([A-Z]{3})\s*(?:→|->)/);
      return m && L.code && m[1] === L.code && /^\d{2}:\d{2}$/.test(e.time || '') && (!L.from || e.date >= L.from) && (!L.to || e.date <= L.to); });
    A.sort((a, b) => (a.date + a.time).localeCompare(b.date + b.time));
    return (L.conf && A.find(e => String(e.booking || '').includes(L.conf))) || A[0] || null;
  }
  // 라운지 일정: 비행기 시각에서 최대 이용 시간(3시간)을 뺀 때. 문 열기 전이면 문 여는 시각부터
  function loungeEvent(L, f, opt){
    opt = opt || {}; const pad = n => String(n).padStart(2, '0'), min = s => +s.slice(0, 2) * 60 + +s.slice(3, 5);
    let s = min(f.time) - L.max * 60, date = f.date, hint = `비행기 ${L.max}시간 전부터`;
    const o = String(L.hours).match(/^(\d{2}:\d{2})\s*[-~]\s*(\d{2}:\d{2})/);
    if(o && min(o[1]) < min(o[2]) && s < min(o[1]) && min(o[1]) < min(f.time)){ s = min(o[1]); hint = `${o[1]} 문 여는 때부터`; }
    if(s < 0){ s += 1440; const x = new Date(date + 'T00:00:00Z'); x.setUTCDate(x.getUTCDate() - 1); date = x.toISOString().slice(0, 10); }
    const { conf, code: air, ...keep } = L;
    return { date, time: `${pad(Math.floor(s / 60))}:${pad(s % 60)}`, title: L.name, hint, detail: [L.airport, L.place, L.way].filter(Boolean).join(' · '),
      kind: 'lounge', booking: conf ? `lounge:${conf}` : '', mailUrl: opt.mailUrl || '', attachments: [], lounge: Object.assign(keep, { flight: f.flight || (String(f.title).split('·')[1] || '').trim(), dep: f.time }) };
  }
  // 같은 라운지를 메일 여러 통으로 받았을 때 사람(코드)만 합침
  function mergeLounge(a, b){ return Object.assign({}, a, { guests: a.guests.concat(b.guests.filter(g => !a.guests.some(x => x.qr === g.qr))) }); }
  // 구간 → ERP 일정(출발·도착 한 쌍)
  function legEvents(parsed, opt){
    opt = opt || {}; const out = [], L = parsed.legs;
    L.forEach((g, i) => {
      const fromK = KOREA.includes(g.dep.code), toK = KOREA.includes(g.arr.code);
      const kind = fromK ? '출국' : toK ? '귀국' : '출발';
      const fl = g.flight || '', a = g.dep.code || g.dep.airport, b = g.arr.code || g.arr.airport;
      const airline = [g.airline, g.codeshare ? `${g.codeshare} 공동운항` : ''].filter(Boolean).join(' · ');
      const base = { mailUrl: opt.mailUrl || '', booking: parsed.booking ? `trip.com:${parsed.booking}` : (opt.booking || ''), attachments: opt.attachments || [] };
      out.push(Object.assign({ date: g.dep.date, time: g.dep.time, title: `${kind} · ${fl} · ${a} → ${b}`,
        detail: [[g.dep.airport, g.dep.term].filter(Boolean).join(' '), airline, g.pnr ? `예약번호(PNR) ${g.pnr}` : ''].filter(Boolean).join(' · '), flight: fl, leg: 'dep' }, base));
      out.push(Object.assign({ date: g.arr.date, time: g.arr.time, title: `도착 · ${fl} · ${b}`,
        detail: [g.arr.airport, g.arr.term].filter(Boolean).join(' '), flight: fl, leg: 'arr' }, base));
    });
    return out;
  }
  // 도착 → 다음 출발 사이 환승 대기 (같은 공항 코드)
  function layovers(events){
    const ev = events.slice().sort((x, y) => (x.date + x.time).localeCompare(y.date + y.time)), res = new Map();
    const parse = e => { const m = String(e.title).match(/^(출국|출발|귀국|도착)\s*·\s*([^·]*?)\s*·\s*([A-Z]{3})(?:\s*→\s*([A-Z]{3}))?/); return m ? { k: m[1], from: m[3], to: m[4] } : null; };
    const term = e => (String(e.detail).match(/\bT(\d+)\b/) || [])[0] || '';
    ev.forEach((e, i) => {
      const a = parse(e); if(!a || a.k !== '도착') return;
      const n = ev.slice(i + 1).find(x => parse(x)); const b = n && parse(n);
      if(!b || b.k === '도착' || b.from !== a.from) return;
      const mins = Math.round((new Date(`${n.date}T${n.time}:00`) - new Date(`${e.date}T${e.time}:00`)) / 60000);
      if(!(mins > 0 && mins < 24 * 60)) return;
      const t1 = term(e), t2 = term(n);
      res.set(e, { mins, text: `${Math.floor(mins / 60)}시간${mins % 60 ? ` ${mins % 60}분` : ''}`, move: t1 && t2 && t1 !== t2 ? `${t1} → ${t2} 터미널 이동` : '' });
    });
    return res;
  }
  // 붙여넣기(사진 글자 · 메일 글자) → 일정 후보. 예약 메일 모양이면 그 규칙으로, 아니면 「날짜 + 시간 + 내용」 줄을 일정으로.
  // opt.start · opt.end: 출장 기간(연도가 없는 날짜의 해를 정하고, 기간 밖 일정은 뺌). PC(assets/hantrip_flight.js)와 같은 파일.
  function parsePaste(text, opt){
    opt = opt || {};
    const raw = String(text || '').replace(/[​-‏‪-‮⁠﻿]/g, '').replace(/ /g, ' ');
    if(!raw.trim()) return [];
    const out = [], seen = new Set();
    const add = e => { if(!e || !e.date || !e.title) return; const k = `${e.date}|${e.time || ''}|${e.title}`; if(seen.has(k)) return; seen.add(k); out.push(e); };
    try{ const p = parseMailBody(raw); (p.legs.length ? legEvents(p) : legEvents(parseFlights(raw))).forEach(add); }catch(e){}
    try{ const c = parseCar(raw, ''); if(c) carEvents(c).forEach(add); }catch(e){}
    try{ const h = parseHotel(raw, ''); if(h && h.inDate) hotelEvents(h).filter(e => e.date).forEach(add); }catch(e){}
    const known = out.length;
    const inTrip = A => A.filter(e => (!opt.start || e.date >= opt.start) && (!opt.end || e.date <= opt.end)).sort((a, b) => (a.date + (a.time || '')).localeCompare(b.date + (b.time || '')));
    if(known) return inTrip(out); // 예약 메일 모양이면 그 결과만(본문의 다른 날짜 줄은 섞지 않음)
    // 일반 줄: 연도 없는 날짜는 출장 시작 해(12월 출장에 1월 날짜면 다음 해)
    const y0 = +(String(opt.start || '').slice(0, 4)) || new Date().getFullYear(), m0 = +(String(opt.start || '').slice(5, 7)) || 1;
    const MON = { jan:1, feb:2, mar:3, apr:4, may:5, jun:6, jul:7, aug:8, sep:9, oct:10, nov:11, dec:12 };
    const ymdOf = (y, m, d) => { y = +y || (+m < m0 - 6 ? y0 + 1 : y0); return `${y}-${String(m).padStart(2,'0')}-${String(d).padStart(2,'0')}`; };
    const DATE = [
      [/(\d{4})\s*[-./]\s*(\d{1,2})\s*[-./]\s*(\d{1,2})/, m => ymdOf(m[1], m[2], m[3])],
      [/(\d{4})\s*년\s*(\d{1,2})\s*월\s*(\d{1,2})\s*일/, m => ymdOf(m[1], m[2], m[3])],
      [/(\d{1,2})\s*월\s*(\d{1,2})\s*일/, m => ymdOf(0, m[1], m[2])],
      [/\b(\d{1,2})\s+(Jan|Feb|Mar|Apr|May|Jun|Jul|Aug|Sep|Oct|Nov|Dec)[a-z]*\.?(?:\s+(\d{4}))?/i, m => ymdOf(m[3], MON[m[2].slice(0,3).toLowerCase()], m[1])],
      [/\b(Jan|Feb|Mar|Apr|May|Jun|Jul|Aug|Sep|Oct|Nov|Dec)[a-z]*\.?\s+(\d{1,2})(?:,?\s+(\d{4}))?/i, m => ymdOf(m[3], MON[m[1].slice(0,3).toLowerCase()], m[2])],
      [/(?:^|[^\d/])(\d{1,2})\/(\d{1,2})(?![\d/])/, m => ymdOf(0, m[1], m[2])]
    ];
    const TIME = /(오전|오후|AM|PM)?\s*(\d{1,2}):(\d{2})\s*(AM|PM)?/gi;
    const L = raw.split(/\n/).map(x => x.replace(/[\t ]+/g, ' ').trim()).filter(Boolean);
    const hasDate = s => DATE.some(([re]) => re.test(s));
    L.forEach((line, i) => {
      let date = '', rest = line, at = 0;
      for(const [re, f] of DATE){ const m = line.match(re); if(m){ const v = f(m); const [yy, mm, dd] = v.split('-').map(Number); if(mm >= 1 && mm <= 12 && dd >= 1 && dd <= 31){ date = v; at = m.index; rest = line.replace(m[0], ' '); break; } } }
      if(!date) return;
      const times = []; rest = rest.replace(TIME, (s, a, h, mi, b) => { h = +h; const ap = String(a || b || '').toUpperCase(); if((ap === '오후' || ap === 'PM') && h < 12) h += 12; if((ap === '오전' || ap === 'AM') && h === 12) h = 0; if(h < 24) times.push(`${String(h).padStart(2,'0')}:${mi}`); return ' '; });
      if(!times.length && at > 2) return; // 시간 없는 줄은 날짜로 시작할 때만(본문 속 날짜 언급은 뺌)
      rest = rest.replace(/\((?:월|화|수|목|금|토|일|Mon|Tue|Wed|Thu|Fri|Sat|Sun)[a-z]*\)|\b(?:Mon|Tue|Wed|Thu|Fri|Sat|Sun)[a-z]*\b,?/gi, ' ').replace(/\s*[:：]\s*,?\s*/g, ' · ').replace(/^[\s~\-–·,:：|]+|[\s~\-–·,:：|]+$/g, '').replace(/\s{2,}/g, ' ');
      const prev = i > 0 && !hasDate(L[i - 1]) ? L[i - 1] : '', next = i + 1 < L.length && !hasDate(L[i + 1]) ? L[i + 1] : '';
      let title = rest, detail = '';
      if(!title || title.length < 2){ title = prev || next; detail = title === prev ? next : ''; }
      else if(/^(체크인|체크아웃|check[- ]?in|check[- ]?out)$/i.test(title)){ title = /아웃|out/i.test(title) ? '호텔 체크아웃' : '호텔 체크인'; detail = prev; }
      if(!title) return;
      // 「PNQ → BKK AI6589」 모양: 항공편으로, 시간이 둘이면 도착도
      const fl = title.match(/\b([A-Z]{3})\s*(?:→|->|-|–|~)\s*([A-Z]{3})\b/), no = (title.match(/\b([A-Z][A-Z0-9]|[A-Z0-9][A-Z])\s?(\d{2,4})\b/) || []);
      if(fl && no[0]){
        const f = no[1] + no[2], kind = KOREA.includes(fl[1]) ? '출국' : KOREA.includes(fl[2]) ? '귀국' : '출발';
        add({ date, time: times[0] || '', title: `${kind} · ${f} · ${fl[1]} → ${fl[2]}`, detail: next && next !== title ? next.split(/\s*(?:→|->)\s*/)[0] : '', flight: f, leg: 'dep' });
        if(times[1]) add({ date: times[1] < times[0] ? ymdOf(...(() => { const d = new Date(date + 'T00:00:00'); d.setDate(d.getDate() + 1); return [d.getFullYear(), d.getMonth() + 1, d.getDate()]; })()) : date, time: times[1], title: `도착 · ${f} · ${fl[2]}`, detail: next && next.includes('→') ? next.split(/\s*→\s*/)[1] || '' : '', flight: f, leg: 'arr' });
        return;
      }
      // 이미 예약 규칙으로 읽은 같은 날 · 같은 시각 일정이면 건너뜀
      if(out.slice(0, known).some(e => e.date === date && (e.time || '') === (times[0] || ''))) return;
      add({ date, time: times[0] || '', title: title.slice(0, 160), detail: detail && detail !== title ? detail.slice(0, 200) : '' });
    });
    return inTrip(out);
  }
  const api = { parseFlights, parseMailBody, parseHotel, hotelEvents, parseCar, carEvents, legEvents, layovers, parsePaste, parseLounge, loungeFlight, loungeEvent, mergeLounge, airportCode: code };
  if(typeof module !== 'undefined' && module.exports) module.exports = api; else root.HanFlight = api;
})(typeof window !== 'undefined' ? window : globalThis);
