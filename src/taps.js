/**
 * 지도 탭/클릭 판별 (세계·미국 지도 공용).
 *
 * 휴대폰에서 탭이 무시되던 문제를 막기 위해:
 * - 손가락을 뗀 신호(pointerup)를 놓쳐도 다음 첫 손가락(isPrimary) 터치에서 상태를 초기화하고,
 * - 뗀 신호를 지도 밖(힌트 팝업 위 등)에서도 받고,
 * - 손가락이 조금 밀려 브라우저가 click을 만들지 않아도 탭으로 처리합니다.
 */

const TOUCH_SLOP_PX = 14;
const MOUSE_SLOP_PX = 6;
/** pointerup 뒤 이 시간 안에 click이 오지 않으면 직접 탭으로 처리 */
const CLICK_WAIT_MS = 120;
const LONG_PRESS_MS = 800;
/** 직접 처리한 뒤 늦게 도착한 click이 방금 뜬 힌트 팝업 등을 누르지 않도록 무시하는 시간 */
const LATE_CLICK_MS = 700;

export function bindMapTap(svgNode, onTap) {
  const active = new Set();
  let multiTouch = false;
  let down = null;
  let fallbackTimer = null;
  let ignoreClickUntil = 0;

  const clearFallback = () => {
    if (fallbackTimer !== null) {
      clearTimeout(fallbackTimer);
      fallbackTimer = null;
    }
  };

  const movedTooFar = (e) =>
    Math.hypot(e.clientX - down.x, e.clientY - down.y) >
    (down.pointerType === 'mouse' ? MOUSE_SLOP_PX : TOUCH_SLOP_PX);

  svgNode.addEventListener('pointerdown', (e) => {
    if (e.pointerType === 'mouse' && e.button !== 0) return;
    // 첫 손가락이라면 남아 있는 기록은 모두 놓친 신호의 찌꺼기입니다.
    if (e.isPrimary) active.clear();
    active.add(e.pointerId);
    clearFallback();
    if (active.size > 1) {
      multiTouch = true;
      down = null;
      return;
    }
    multiTouch = false;
    down = {
      id: e.pointerId,
      x: e.clientX,
      y: e.clientY,
      time: e.timeStamp,
      pointerType: e.pointerType || 'mouse',
      dragged: false,
    };
  });

  window.addEventListener(
    'pointermove',
    (e) => {
      if (down && e.pointerId === down.id && active.has(e.pointerId) && movedTooFar(e)) {
        down.dragged = true;
      }
    },
    { capture: true, passive: true }
  );

  window.addEventListener(
    'pointerup',
    (e) => {
      if (!active.delete(e.pointerId)) return;
      if (!down || e.pointerId !== down.id || down.pointerType === 'mouse') return;
      if (multiTouch || down.dragged || movedTooFar(e)) return;
      if (e.timeStamp - down.time > LONG_PRESS_MS) return;
      const { clientX, clientY } = e;
      clearFallback();
      fallbackTimer = setTimeout(() => {
        fallbackTimer = null;
        const target = document.elementFromPoint(clientX, clientY);
        if (!target || !svgNode.contains(target)) return;
        ignoreClickUntil = performance.now() + LATE_CLICK_MS;
        down = null;
        onTap({ clientX, clientY, target });
      }, CLICK_WAIT_MS);
    },
    true
  );

  window.addEventListener(
    'pointercancel',
    (e) => {
      if (!active.delete(e.pointerId)) return;
      if (down && e.pointerId === down.id) down.dragged = true;
    },
    true
  );

  // 새로 화면을 누르면 그 click은 정상 입력이므로 무시하지 않습니다.
  window.addEventListener('pointerdown', () => { ignoreClickUntil = 0; }, true);
  window.addEventListener(
    'click',
    (e) => {
      if (performance.now() >= ignoreClickUntil) return;
      ignoreClickUntil = 0;
      e.stopPropagation();
      e.preventDefault();
    },
    true
  );

  svgNode.addEventListener('click', (e) => {
    clearFallback();
    if (multiTouch) {
      multiTouch = false;
      down = null;
      return;
    }
    if (down) {
      const isDrag = down.dragged || movedTooFar(e);
      down = null;
      if (isDrag) return;
    }
    onTap(e);
  });
}
