// =====================================================
//  소원 트리 설정 파일
//  ▶ Apps Script 웹 앱을 배포한 뒤, 아래 APPS_SCRIPT_URL에
//    끝이 /exec 로 끝나는 주소를 붙여넣으세요.
//  ▶ 비워 두면 '체험 모드'로 작동합니다 (이 기기 브라우저에만 저장,
//    기본 쓰기는 비밀번호 없음 / 체험용 관리자 비밀번호 0000).
//  ※ 실제 비밀번호는 여기에 적지 않습니다. (Apps Script 스크립트 속성에 저장)
// =====================================================
window.WISH_CONFIG = {
  APPS_SCRIPT_URL: 'https://script.google.com/macros/s/AKfycbwY1dTLHAUZjoUt69kjcoP4nEPNgRxkSNIpcnV4EwEHrnemyQf16ifn-mr0vLuV0c3FEQ/exec',

  // 실제 사이트 주소 (미리보기에서 '실제 소원 트리 열기' 버튼에 쓰임)
  SITE_URL: 'https://jjhh29792979-sys.github.io/wish-tree/',

  // 트리 페이지가 소원을 다시 불러오는 간격(초)
  REFRESH_SECONDS: 60,

  // 페이지 제목
  TITLE: '우리 학교 소원 트리',

  // 학교급(그룹) 목록 — 위에서 아래 순서 = 트리 꼭대기에서 아래 순서
  // key 는 스프레드시트 level 열에 저장되는 값이므로 바꾸지 마세요.
  LEVELS: [
    { key: 'principal', name: '교장선생님', ornament: '트리 꼭대기 별', emoji: '⭐', color: '#ffd54a' },
    { key: 'staff',     name: '교직원',     ornament: '황금 랜턴',     emoji: '🏮', color: '#ffb347' },
    { key: 'major',     name: '전공과',     ornament: '선물 상자',     emoji: '🎁', color: '#ff6b6b' },
    { key: 'deaf',      name: '청각',       ornament: '황금 종',       emoji: '🔔', color: '#f4c430' },
    { key: 'high',      name: '고등',       ornament: '지팡이 사탕',   emoji: '🍬', color: '#ff8fa3' },
    { key: 'middle',    name: '중등',       ornament: '진저브레드 쿠키', emoji: '🍪', color: '#d08c4a' },
    { key: 'elem',      name: '초등',       ornament: '빨간 방울 볼',  emoji: '🔴', color: '#e63946' },
    { key: 'kinder',    name: '유치원',     ornament: '눈사람 볼',     emoji: '⛄', color: '#9fd8ef' },
    { key: 'anon',      name: '익명',       ornament: '은빛 눈꽃',     emoji: '❄️', color: '#cfe6ff' }
  ],

  // 반 선택 드롭다운에 나올 반 수 (1반 ~ BAN_MAX반)
  BAN_MAX: 5,

  // 목록(시트)에 보여 줄 순서: 학교급 → 학년 (위에서 아래)
  LEVEL_ORDER: ['kinder', 'elem', 'middle', 'high', 'deaf', 'major', 'staff', 'principal', 'anon'],

  // 학교급별 학년 선택지 (학교 사정에 맞게 고치세요. 빈 배열이면 학년 칸이 숨겨집니다)
  GRADES: {
    kinder:    ['3세반', '4세반', '5세반'],
    elem:      ['1학년', '2학년', '3학년', '4학년', '5학년', '6학년'],
    middle:    ['1학년', '2학년', '3학년'],
    high:      ['1학년', '2학년', '3학년'],
    deaf:      ['유치원', '초등', '중등', '고등'],
    major:     ['1학년', '2학년'],
    staff:     [],
    principal: [],
    anon:      []   // 익명: 학년·반·이름 없이 저장
  }
};
