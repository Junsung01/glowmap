/**
 * 미국 주 모드: 3번 추측 후 공개되는 "이 주에서 유명한 것" 글자 힌트.
 * 주 이름이 그대로 드러나지 않도록 작성했습니다.
 */

export const US_FACT_HINT_AFTER_TRIES = 3;

export const US_STATE_FACT_HINTS = Object.freeze({
  Alabama: '현대자동차 미국 공장 · 미식축구에 열광하는 주',
  Arizona: '사구아로 선인장 · 일 년 내내 뜨거운 사막',
  Arkansas: '월마트 본사가 있어요',
  California: '영화 산업과 IT 기업의 중심 · 미국 인구 1위 주',
  Colorado: '로키산맥 스키 리조트 · 해발 1마일 도시',
  Connecticut: '예일대학교 · 보험회사의 수도',
  Delaware: '미국 헌법을 가장 먼저 비준한 "첫 번째 주"',
  Florida: '오렌지 주스와 악어 · 은퇴자들의 낙원',
  Georgia: '코카콜라 본사 · 기아차 공장 · 복숭아',
  Idaho: '감자로 유명해요',
  Illinois: '딥디시 피자 · 시카고 불스',
  Indiana: '농구 열기가 대단한 옥수수밭의 주',
  Iowa: '옥수수·돼지 생산 1위 · 대선 첫 경선지',
  Kansas: '밀 생산 1위 · 오즈의 마법사 도로시의 고향',
  Kentucky: '버번 위스키의 고향 · 프라이드치킨 할아버지의 고향',
  Louisiana: '재즈와 마디그라 축제 · 케이준 요리',
  Maine: '랍스터로 유명해요',
  Maryland: '블루크랩(꽃게) 요리 · 수도 워싱턴 D.C. 바로 옆',
  Massachusetts: '하버드·MIT · 미국 독립혁명이 시작된 곳',
  Michigan: '미국 자동차 산업의 중심(GM·포드) · 손바닥 모양 주',
  Minnesota: '"1만 개의 호수의 땅" · 미국 최대 쇼핑몰',
  Mississippi: '엘비스 프레슬리 출생지 · 목화 농업의 중심지 "델타"',
  Missouri: '바비큐 · 마크 트웨인의 고향',
  Montana: '"빅 스카이 컨트리" · 카우보이',
  Nebraska: '옥수수와 소고기 · 워런 버핏의 고향',
  Nevada: '카지노와 네온사인의 사막 도시',
  'New Hampshire': '대선 첫 예비선거 · "자유 아니면 죽음을" 표어',
  'New Jersey': '뉴욕 바로 옆 · 애틀랜틱시티 카지노',
  'New Mexico': '칠리 고추와 흙집(어도비) · "브레이킹 배드" 촬영지',
  'New York': '세계 금융의 중심지 · 뮤지컬 극장가',
  'North Carolina': '라이트 형제의 첫 비행 · 대학 농구',
  'North Dakota': '석유 붐 · 영화 "파고"의 무대',
  Ohio: '대선 승부처 · 라이트 형제가 자란 곳',
  Oklahoma: '토네이도가 잦은 평원 · 원주민 인구가 많은 주',
  Oregon: '나이키 본사 · 비 많은 숲',
  Pennsylvania: '필리 치즈스테이크 · 허쉬 초콜릿',
  'Rhode Island': '미국에서 가장 작은 주',
  'South Carolina': '남북전쟁 첫 포성 · 야자수가 그려진 주 깃발',
  'South Dakota': '오토바이 축제 스터지스 · 옥수수 궁전',
  Tennessee: '컨트리 음악 · 엘비스의 그레이스랜드 · 잭 다니엘스',
  Texas: '카우보이·바비큐·석유 · 삼성 반도체 공장',
  Utah: '2002 동계올림픽 · 몰몬교의 중심지',
  Vermont: '메이플 시럽 · 벤앤제리스 아이스크림',
  Virginia: '미국 대통령 8명의 고향 · 펜타곤',
  Washington: '세계적인 커피 체인의 1호점 · 비가 잦은 북서부',
  'West Virginia': '석탄 광산 · 노래 "Take Me Home, Country Roads"',
  Wisconsin: '치즈와 맥주 · 미식축구 팬 "치즈헤드"',
  Wyoming: '미국에서 인구가 가장 적은 주 · 옐로스톤',
});

export function usFactHintFor(stateName) {
  if (!stateName) return null;
  return US_STATE_FACT_HINTS[stateName] || null;
}
