export const VALID_CONTINENTS = [
  '아시아',
  '유럽',
  '북아메리카',
  '남아메리카',
  '아프리카',
  '오세아니아',
];

/**
 * 전 세계 모든 유인 대륙에 걸쳐 선별된 48개의 실제 야외 명소/거리 좌표입니다.
 * Google Street View 커버리지가 풍부하고 위성 사진에서도 지형적 특징이 뚜렷한 곳들로 구성했습니다.
 */
export const LOCATIONS = [
  // 아시아 (10)
  { name: '광화문 광장', country: '대한민국', continent: '아시아', lat: 37.5724, lng: 126.9769 },
  { name: '해운대 해수욕장', country: '대한민국', continent: '아시아', lat: 35.1587, lng: 129.1604 },
  { name: '시부야 스크램블 교차로', country: '일본', continent: '아시아', lat: 35.6595, lng: 139.7004 },
  { name: '교토 기온 하나미코지', country: '일본', continent: '아시아', lat: 35.0037, lng: 135.7751 },
  { name: '타이베이 101 앞 거리', country: '대만', continent: '아시아', lat: 25.0338, lng: 121.5645 },
  { name: '마리나 베이 산책로', country: '싱가포르', continent: '아시아', lat: 1.2834, lng: 103.8585 },
  { name: '방콕 랏차담넌 거리', country: '태국', continent: '아시아', lat: 13.7563, lng: 100.5018 },
  { name: '홍콩 침사추이 해변 산책로', country: '홍콩', continent: '아시아', lat: 22.2932, lng: 114.1722 },
  { name: '뉴델리 인디아 게이트 원형 도로', country: '인도', continent: '아시아', lat: 28.6129, lng: 77.2295 },
  { name: '두바이 셰이크 모하메드 빈 라시드 대로', country: '아랍에미리트', continent: '아시아', lat: 25.1972, lng: 55.2744 },

  // 유럽 (13)
  { name: '이스탄불 갈라타 다리', country: '튀르키예', continent: '유럽', lat: 41.0201, lng: 28.9732 },
  { name: '파리 에펠탑 샹 드 마르스', country: '프랑스', continent: '유럽', lat: 48.8566, lng: 2.2978 },
  { name: '런던 트래펄가 광장', country: '영국', continent: '유럽', lat: 51.5080, lng: -0.1281 },
  { name: '로마 콜로세움 앞 광장', country: '이탈리아', continent: '유럽', lat: 41.8902, lng: 12.4922 },
  { name: '베네치아 산 마르코 광장', country: '이탈리아', continent: '유럽', lat: 45.4342, lng: 12.3388 },
  { name: '바르셀로나 사그라다 파밀리아 앞 거리', country: '스페인', continent: '유럽', lat: 41.4036, lng: 2.1744 },
  { name: '베를린 브란덴부르크 문 광장', country: '독일', continent: '유럽', lat: 52.5163, lng: 13.3777 },
  { name: '암스테르담 담 광장', country: '네덜란드', continent: '유럽', lat: 52.3731, lng: 4.8926 },
  { name: '프라하 구시가지 광장', country: '체코', continent: '유럽', lat: 50.0875, lng: 14.4213 },
  { name: '아테네 신타그마 광장', country: '그리스', continent: '유럽', lat: 37.9755, lng: 23.7348 },
  { name: '리스본 코메르시우 광장', country: '포르투갈', continent: '유럽', lat: 38.7078, lng: -9.1366 },
  { name: '레이캬비크 할그림스키르캬 앞 거리', country: '아이슬란드', continent: '유럽', lat: 64.1420, lng: -21.9272 },
  { name: '스톡홀름 감라스탄 왕궁 앞', country: '스웨덴', continent: '유럽', lat: 59.3268, lng: 18.0717 },

  // 북아메리카 (8)
  { name: '뉴욕 타임스 스퀘어', country: '미국', continent: '북아메리카', lat: 40.7580, lng: -73.9855 },
  { name: '샌프란시스코 금문교 전망 도로', country: '미국', continent: '북아메리카', lat: 37.8078, lng: -122.4750 },
  { name: '라스베이거스 스트립 대로', country: '미국', continent: '북아메리카', lat: 36.1147, lng: -115.1728 },
  { name: '시카고 미시간 애비뉴', country: '미국', continent: '북아메리카', lat: 41.8826, lng: -87.6244 },
  { name: '마이애미 사우스 비치 오션 드라이브', country: '미국', continent: '북아메리카', lat: 25.7807, lng: -80.1304 },
  { name: '토론토 영-던다스 광장', country: '캐나다', continent: '북아메리카', lat: 43.6561, lng: -79.3802 },
  { name: '밴쿠버 스탠리 파크 해안 도로', country: '캐나다', continent: '북아메리카', lat: 49.3017, lng: -123.1417 },
  { name: '멕시코시티 소칼로 광장', country: '멕시코', continent: '북아메리카', lat: 19.4326, lng: -99.1332 },

  // 남아메리카 (6)
  { name: '리우데자네이루 코파카바나 해변 대로', country: '브라질', continent: '남아메리카', lat: -22.9711, lng: -43.1822 },
  { name: '상파울루 파울리스타 대로', country: '브라질', continent: '남아메리카', lat: -23.5614, lng: -46.6559 },
  { name: '부에노스아이레스 오벨리스크 교차로', country: '아르헨티나', continent: '남아메리카', lat: -34.6037, lng: -58.3816 },
  { name: '산티아고 아르마스 광장', country: '칠레', continent: '남아메리카', lat: -33.4378, lng: -70.6504 },
  { name: '리마 미라플로레스 케네디 공원 앞', country: '페루', continent: '남아메리카', lat: -12.1219, lng: -77.0297 },
  { name: '보고타 볼리바르 광장', country: '콜롬비아', continent: '남아메리카', lat: 4.5981, lng: -74.0758 },

  // 아프리카 (6)
  { name: '케이프타운 V&A 워터프런트', country: '남아프리카공화국', continent: '아프리카', lat: -33.9036, lng: 18.4205 },
  { name: '요하네스버그 샌튼 중심 거리', country: '남아프리카공화국', continent: '아프리카', lat: -26.1076, lng: 28.0567 },
  { name: '나이로비 케냐타 애비뉴', country: '케냐', continent: '아프리카', lat: -1.2841, lng: 36.8219 },
  { name: '아크라 독립 광장', country: '가나', continent: '아프리카', lat: 5.5486, lng: -0.1924 },
  { name: '다카르 르네상스 기념비 앞 도로', country: '세네갈', continent: '아프리카', lat: 14.7224, lng: -17.4949 },
  { name: '튀니스 하비브 부르기바 대로', country: '튀니지', continent: '아프리카', lat: 36.7999, lng: 10.1815 },

  // 오세아니아 (5)
  { name: '호놀룰루 와이키키 칼라카우아 대로', country: '미국', continent: '오세아니아', lat: 21.2766, lng: -157.8278 },
  { name: '시드니 서큘러 키', country: '호주', continent: '오세아니아', lat: -33.8615, lng: 151.2108 },
  { name: '멜버른 플린더스 스트리트 역 앞', country: '호주', continent: '오세아니아', lat: -37.8183, lng: 144.9671 },
  { name: '오클랜드 퀸 스트리트', country: '뉴질랜드', continent: '오세아니아', lat: -36.8466, lng: 174.7654 },
  { name: '퀸스타운 와카티푸 호숫가 도로', country: '뉴질랜드', continent: '오세아니아', lat: -45.0312, lng: 168.6626 },
];

/**
 * 중복 없이 무작위로 n개의 장소를 선택해 반환합니다.
 * @param {number} n
 * @returns {Array<{ name: string, country: string, continent: string, lat: number, lng: number }>}
 */
export function pickLocations(n) {
  const count = Math.min(Math.max(0, n), LOCATIONS.length);
  const pool = LOCATIONS.slice();
  for (let i = pool.length - 1; i > 0; i -= 1) {
    const j = Math.floor(Math.random() * (i + 1));
    [pool[i], pool[j]] = [pool[j], pool[i]];
  }
  return pool.slice(0, count);
}
