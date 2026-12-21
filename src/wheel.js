// 트랙패드 스크롤 도중에는 빠른 스와이프가 마우스 휠처럼 보여도 계속 이동으로 처리합니다.
export const WHEEL_PAN_LATCH_MS = 200;

/**
 * wheel 이벤트를 트랙패드 핀치('pinch'), 트랙패드 두 손가락 스크롤('pan'),
 * 마우스 휠('zoom')으로 분류합니다.
 * @param {{ ctrlKey?: boolean, deltaMode?: number, deltaX?: number, deltaY?: number }} event
 * @returns {'pinch' | 'pan' | 'zoom'}
 */
export function classifyWheel(event) {
  if (event?.ctrlKey) return 'pinch';
  const deltaMode = event?.deltaMode || 0;
  if (deltaMode !== 0) return 'zoom';

  const dx = event?.deltaX || 0;
  const dy = event?.deltaY || 0;
  const absY = Math.abs(dy);
  const isNearInteger = Math.abs(absY - Math.round(absY)) < 1e-6;
  if (dx === 0 && absY >= 50 && isNearInteger) {
    return 'zoom';
  }
  return 'pan';
}

/**
 * d3.zoom이 연결된 SVG에 Mac 트랙패드 친화적 휠(두 손가락 팬, 핀치 줌) 및
 * 마우스 휠 줌 핸들러를 생성해 반환합니다.
 * @param {{
 *   getSvg: () => any,
 *   getZoomBehavior: () => any,
 *   getTransform: () => { k?: number } | null,
 * }} deps
 * @returns {(event: WheelEvent) => void}
 */
export function createTrackpadWheelHandler({ getSvg, getZoomBehavior, getTransform }) {
  let lastWheelPanAt = -Infinity;

  return function handleWheel(event) {
    event.preventDefault();
    const svg = getSvg();
    const zoomBehavior = getZoomBehavior();
    if (!zoomBehavior || !svg) return;

    const d3 = window.d3;
    let kind = classifyWheel(event);
    const now = performance.now();
    if (
      kind === 'zoom' &&
      event.deltaMode === 0 &&
      now - lastWheelPanAt < WHEEL_PAN_LATCH_MS
    ) {
      kind = 'pan';
    }
    if (kind === 'pan') {
      lastWheelPanAt = now;
    }

    if (kind === 'pan') {
      const k = getTransform()?.k || 1;
      const dx = -(event.deltaX || 0) / k;
      const dy = -(event.deltaY || 0) / k;
      if (dx !== 0 || dy !== 0) {
        zoomBehavior.translateBy(svg, dx, dy);
      }
      return;
    }

    const point = d3.pointer(event, svg.node());
    const dy = event.deltaY || 0;
    if (dy === 0) return;

    const factor =
      kind === 'pinch'
        ? Math.pow(2, -dy * 0.01)
        : Math.pow(
            2,
            -dy * (event.deltaMode === 1 ? 0.05 : event.deltaMode ? 1 : 0.002)
          );

    zoomBehavior.scaleBy(svg, factor, point);
  };
}
