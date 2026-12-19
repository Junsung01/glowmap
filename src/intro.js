export const INTRO_SEEN_KEY = 'glowmap.introSeen';

function defaultStorage() {
  try {
    return window.localStorage;
  } catch (_err) {
    return null;
  }
}

/**
 * 사용자가 인트로 안내를 이미 확인했는지 반환합니다.
 * @param {Pick<Storage, 'getItem'> | null} [storage]
 * @returns {boolean}
 */
export function hasSeenIntro(storage = defaultStorage()) {
  if (!storage) return false;
  try {
    return storage.getItem(INTRO_SEEN_KEY) === '1';
  } catch (_err) {
    return false;
  }
}

/**
 * 인트로 안내를 확인했음을 localStorage에 저장합니다.
 * @param {Pick<Storage, 'setItem'> | null} [storage]
 */
export function markIntroSeen(storage = defaultStorage()) {
  if (!storage) return;
  try {
    storage.setItem(INTRO_SEEN_KEY, '1');
  } catch (_err) {
    // 저장소 접근이 제한된 환경에서는 무시합니다.
  }
}

/**
 * 첫 방문 시 인트로 모달을 표시해야 하는지 반환합니다.
 * @param {Pick<Storage, 'getItem'> | null} [storage]
 * @returns {boolean}
 */
export function shouldShowIntroOnLoad(storage = defaultStorage()) {
  return !hasSeenIntro(storage);
}
