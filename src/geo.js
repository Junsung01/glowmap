const EARTH_RADIUS_KM = 6371.0088;
const DEG_TO_RAD = Math.PI / 180;
export const KM_PER_DEGREE = EARTH_RADIUS_KM * DEG_TO_RAD; // ≈ 111.195 km/deg
export const GLOW_RADIUS_KM = 1000;

/**
 * 지표면 거리(km)를 지오데식 각도(도, degrees)로 변환합니다.
 * @param {number} km
 * @returns {number}
 */
export function kmToDegrees(km) {
  return Math.max(0, km) / KM_PER_DEGREE;
}

/**
 * 두 좌표 { lat, lng } 사이의 대원 거리(km)를 하버사인 공식으로 계산합니다.
 * @param {{ lat: number, lng: number }} a
 * @param {{ lat: number, lng: number }} b
 * @returns {number}
 */
export function haversineKm(a, b) {
  const lat1 = a.lat * DEG_TO_RAD;
  const lat2 = b.lat * DEG_TO_RAD;
  const dLat = (b.lat - a.lat) * DEG_TO_RAD;
  const dLng = (b.lng - a.lng) * DEG_TO_RAD;

  const sinDLat = Math.sin(dLat / 2);
  const sinDLng = Math.sin(dLng / 2);
  const h =
    sinDLat * sinDLat +
    Math.cos(lat1) * Math.cos(lat2) * sinDLng * sinDLng;

  const clamped = Math.min(1, Math.max(0, h));
  return 2 * EARTH_RADIUS_KM * Math.asin(Math.sqrt(clamped));
}

/**
 * 거리(km)에 따른 점수(0~5000)를 계산합니다.
 * PERFECT_DISTANCE_KM(100km) 미만이면 만점(5000), 그 이상은 5000 * exp(-km / 2000) 반올림.
 * @param {number} km
 * @returns {number}
 */
export const PERFECT_DISTANCE_KM = 100;

export function scoreForDistance(km) {
  const d = Math.max(0, km);
  if (d < PERFECT_DISTANCE_KM) return 5000;
  return Math.round(5000 * Math.exp(-d / 2000));
}

export const COLOR_CURVE = [
  [0, 1.0],
  [300, 0.92],
  [1500, 0.65],
  [3000, 0.35],
  [5000, 0.12],
  [7000, 0],
];

export const COLOR_STOPS = [
  { t: 0, r: 255, g: 240, b: 240 },    // #fff0f0
  { t: 0.25, r: 252, g: 187, b: 161 }, // #fcbba1
  { t: 0.5, r: 251, g: 106, b: 74 },   // #fb6a4a
  { t: 0.75, r: 203, g: 24, b: 29 },   // #cb181d
  { t: 1, r: 103, g: 0, b: 13 },       // #67000d
];

/**
 * 거리(km)를 [0, 1] 범위의 색상 강도 t로 변환합니다.
 * COLOR_CURVE 제어점 사이를 구간 선형 보간하며, 7,000km 이상은 0을 반환합니다.
 * @param {number} km
 * @returns {number}
 */
export function colorIntensityForDistance(km) {
  const d = Math.max(0, km);
  const last = COLOR_CURVE[COLOR_CURVE.length - 1];
  if (d >= last[0]) return last[1];

  for (let i = 0; i < COLOR_CURVE.length - 1; i += 1) {
    const [d0, t0] = COLOR_CURVE[i];
    const [d1, t1] = COLOR_CURVE[i + 1];
    if (d >= d0 && d <= d1) {
      const f = d1 > d0 ? (d - d0) / (d1 - d0) : 0;
      return t0 + (t1 - t0) * f;
    }
  }
  return 0;
}

/**
 * 거리(km)에 따른 히트맵 색상(#rrggbb)을 계산합니다.
 * 구간 선형 강도 곡선(7,000km 컷오프)으로 t를 구하고 5단계 빨강 램프를 구간 선형 보간합니다.
 * @param {number} km
 * @returns {string}
 */
export function colorForDistance(km) {
  const t = colorIntensityForDistance(km);

  let low = COLOR_STOPS[0];
  let high = COLOR_STOPS[COLOR_STOPS.length - 1];
  for (let i = 0; i < COLOR_STOPS.length - 1; i += 1) {
    if (t >= COLOR_STOPS[i].t && t <= COLOR_STOPS[i + 1].t) {
      low = COLOR_STOPS[i];
      high = COLOR_STOPS[i + 1];
      break;
    }
  }

  const span = high.t - low.t;
  const f = span > 0 ? (t - low.t) / span : 0;
  const r = Math.round(low.r + (high.r - low.r) * f);
  const g = Math.round(low.g + (high.g - low.g) * f);
  const b = Math.round(low.b + (high.b - low.b) * f);

  const toHex = (v) => Math.max(0, Math.min(255, v)).toString(16).padStart(2, '0');
  return `#${toHex(r)}${toHex(g)}${toHex(b)}`;
}

export const SCALE_BAR_DISTANCES_KM = [
  10, 20, 50, 100, 200, 500, 1000, 2000, 3000, 5000, 10000,
];

/**
 * 현재 화면의 km당 픽셀 수(pxPerKm)에 맞는 깔끔한 축척 막대 거리(km)와 너비(px)를 고릅니다.
 * @param {number} pxPerKm
 * @param {number} [minPx=60]
 * @param {number} [maxPx=140]
 * @returns {{ km: number, widthPx: number } | null}
 */
export function pickScaleBar(pxPerKm, minPx = 60, maxPx = 140) {
  if (!Number.isFinite(pxPerKm) || pxPerKm <= 0) return null;

  const targetPx = (minPx + maxPx) / 2;
  const inRange = [];

  for (const km of SCALE_BAR_DISTANCES_KM) {
    const widthPx = km * pxPerKm;
    if (widthPx >= minPx && widthPx <= maxPx) {
      inRange.push({ km, widthPx });
    }
  }

  if (inRange.length > 0) {
    inRange.sort(
      (a, b) => Math.abs(a.widthPx - targetPx) - Math.abs(b.widthPx - targetPx)
    );
    return { km: inRange[0].km, widthPx: Math.round(inRange[0].widthPx) };
  }

  // 극단적 줌/화면 너비에서는 목표 범위에 가장 가까운 후보를 선택합니다.
  let best = null;
  let bestDiff = Infinity;
  for (const km of SCALE_BAR_DISTANCES_KM) {
    const widthPx = km * pxPerKm;
    const diff = widthPx < minPx ? minPx - widthPx : widthPx - maxPx;
    if (diff < bestDiff) {
      bestDiff = diff;
      best = { km, widthPx: Math.max(24, Math.min(maxPx, Math.round(widthPx))) };
    }
  }
  return best;
}

/**
 * 배경색(#rrggbb)에 대해 WCAG 상대 휘도 기준으로 가독성이 높은 텍스트 색상을 반환합니다.
 * @param {string} hexColor
 * @returns {string}
 */
export function contrastTextColor(hexColor) {
  const hex = hexColor.replace('#', '');
  const toLinear = (c) => {
    const s = c / 255;
    return s <= 0.03928 ? s / 12.92 : Math.pow((s + 0.055) / 1.055, 2.4);
  };
  const r = toLinear(parseInt(hex.slice(0, 2), 16));
  const g = toLinear(parseInt(hex.slice(2, 4), 16));
  const b = toLinear(parseInt(hex.slice(4, 6), 16));
  const relLuminance = 0.2126 * r + 0.7152 * g + 0.0722 * b;
  return relLuminance > 0.22 ? '#1f2937' : '#ffffff';
}
