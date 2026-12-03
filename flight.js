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
  const api = { parseFlights, parseMailBody, legEvents, layovers, airportCode: code };
  if(typeof module !== 'undefined' && module.exports) module.exports = api; else root.HanFlight = api;
})(typeof window !== 'undefined' ? window : globalThis);
