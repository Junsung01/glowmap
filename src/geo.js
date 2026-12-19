const EARTH_RADIUS_KM = 6371.0088;
const DEG_TO_RAD = Math.PI / 180;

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
 * 25km 미만이면 만점(5000), 그 이상은 5000 * exp(-km / 2000) 반올림.
 * @param {number} km
 * @returns {number}
 */
export function scoreForDistance(km) {
  const d = Math.max(0, km);
  if (d < 25) return 5000;
  return Math.round(5000 * Math.exp(-d / 2000));
}

/**
 * 거리(km)에 따른 히트맵 색상(#rrggbb)을 계산합니다.
 * 3000km 이상은 정확히 #fff0f0, 가까워질수록 가파르게 짙은 암적색(#8b0000)으로 변합니다.
 * @param {number} km
 * @returns {string}
 */
export function colorForDistance(km) {
  const d = Math.max(0, km);
  const t = Math.pow(Math.max(0, 1 - d / 3000), 2); // 1 at 0 km, 0 at >= 3000 km

  const far = { r: 255, g: 240, b: 240 };  // #fff0f0
  const near = { r: 139, g: 0, b: 0 };     // #8b0000

  const r = Math.round(far.r + (near.r - far.r) * t);
  const g = Math.round(far.g + (near.g - far.g) * t);
  const b = Math.round(far.b + (near.b - far.b) * t);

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
 * 배경색(#rrggbb)에 대비되는 텍스트 색상을 반환합니다.
 * @param {string} hexColor
 * @returns {string}
 */
export function contrastTextColor(hexColor) {
  const hex = hexColor.replace('#', '');
  const r = parseInt(hex.slice(0, 2), 16);
  const g = parseInt(hex.slice(2, 4), 16);
  const b = parseInt(hex.slice(4, 6), 16);
  const luminance = (0.299 * r + 0.587 * g + 0.114 * b) / 255;
  return luminance > 0.62 ? '#1f2937' : '#ffffff';
}
