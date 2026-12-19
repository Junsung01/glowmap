# Glowmap

실제 지구 어딘가의 장면을 보고 평면 세계 지도에서 위치를 맞히는 지리 추측 게임입니다.  
빌드 도구 없이 순수 HTML, CSS, ES 모듈과 고정 버전 CDN 라이브러리만으로 동작하는 정적 웹 앱입니다.

## 🎮 바로 플레이하기

**https://junsung01.github.io/glowmap/**

## 로컬에서 실행하기 (개발용)

저장소 루트에서 Python 내장 HTTP 서버를 실행하세요.

```bash
python3 -m http.server 8000
```

브라우저에서 아래 주소를 열면 바로 플레이할 수 있습니다.

- 게임: http://localhost:8000/
- 단위 테스트: http://localhost:8000/tests.html

## Google Maps Street View API 키 설정

기본 상태에서는 API 키 없이도 **Esri World Imagery 위성 모드**로 동작합니다.  
실제 Google Street View 파노라마를 사용하려면 `config.js`에 Google Maps JavaScript API 키를 입력하세요.

1. [Google Cloud Console](https://console.cloud.google.com/)에서 프로젝트를 선택하고 **Maps JavaScript API**를 활성화합니다.
2. API 키를 발급받습니다.
3. `config.js` 파일을 열고 키를 입력합니다.

```js
export const GOOGLE_MAPS_API_KEY = 'YOUR_API_KEY_HERE';
```

- Street View 파노라마는 주소/도로명 라벨을 숨긴 상태로 표시되며, 해당 위치 반경 50km 내에 야외 파노라마가 없으면 자동으로 위성 모드로 대체됩니다.

## 게임 규칙 및 점수 공식

- 한 게임은 무작위로 선별된 **5문제**로 구성됩니다.
- 문제당 **최대 5회** 지도를 클릭해 추측할 수 있습니다.
  - 클릭할 때마다 정답까지의 거리에 따라 클릭한 지점 반경 1,000km 이내의 해당 국가 영역과 마커가 색칠됩니다 (7,000km 이상은 흰색 `#fff0f0`, 1,500km 안쪽은 진한 빨강, 가까울수록 짙은 암적색 `#67000d`).
  - 작은 나라는 전체가 칠해지고, 큰 나라는 클릭한 주변 영역만 칠해지며, 원이 겹칠 때는 더 가까운 추측의 색상이 위에 표시됩니다.
  - 바다를 클릭하면 마커만 표시됩니다.
- 추측 거리가 **100km 미만**이면 즉시 만점(5,000점)으로 해당 문제가 종료됩니다.
- **2번 추측** 후에도 문제가 끝나지 않으면 점수 감점 없이 대륙 힌트가 공개됩니다.
- 문제 점수는 시도 중 **가장 가까웠던 추측(최고 점수)** 으로 결정됩니다.

### 점수 계산식

$$\text{score}(d) = \begin{cases} 5000 & \text{if } d < 100\text{ km} \\ \operatorname{round}\!\left(5000 \cdot e^{-d / 2000}\right) & \text{if } d \ge 100\text{ km} \end{cases}$$

- 문제당 최대 점수: **5,000점**
- 게임 전체 최대 점수 (5문제): **25,000점**

### 색상 보간식

거리 $d$를 아래 제어점 사이에서 구간 선형 보간해 색상 강도 $t \in [0, 1]$을 구합니다($7,000\text{ km}$ 이상은 $t = 0$).

- $0\text{ km} \to 1.00$, $300\text{ km} \to 0.92$, $1,500\text{ km} \to 0.65$, $3,000\text{ km} \to 0.35$, $5,000\text{ km} \to 0.12$, $7,000\text{ km}+ \to 0.00$

구한 $t$를 5단계 빨강 램프에 구간 선형(RGB) 보간합니다.

- $t = 0$ ($7,000\text{ km}$ 이상): `#fff0f0`
- $t = 0.25$: `#fcbba1`
- $t = 0.50$: `#fb6a4a`
- $t = 0.75$: `#cb181d`
- $t = 1$ (정답 위치, $0\text{ km}$): `#67000d`
