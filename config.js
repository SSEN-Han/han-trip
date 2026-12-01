// 출장 앱 설정 (공개 파일 — 연결 키는 여기에 넣지 않고 폰에만 저장)
window.HAN_CONFIG = {
  PAYER_PREFIX: 'HAN',        // 결제 칸: HAN(카드 뒷자리)
  WRITE_TODO: true,           // 할 일 체크를 ERP_TRIP에 저장 (false면 폰에서만)
  ALARM_SHORTCUT: '출장 알람', // 아이폰 단축어 이름
  RANKS: { '한병웅':'팀장', '박현성':'차장', '조양호':'과장', '김성우':'주임' }  // 출장자 직급 (기술부)
};
