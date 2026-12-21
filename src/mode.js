export const GAME_MODES = Object.freeze({
  SATELLITE: 'satellite',
  LANDMARK: 'landmark',
  US_STATE: 'usstate',
});

export const MODE_STORAGE_KEY = 'glowmap.mode';

function defaultStorage() {
  try {
    return window.localStorage;
  } catch (_err) {
    return null;
  }
}

/**
 * 유효한 게임 모드 문자열인지 확인합니다.
 * @param {unknown} mode
 * @returns {boolean}
 */
export function isValidMode(mode) {
  return (
    mode === GAME_MODES.SATELLITE ||
    mode === GAME_MODES.LANDMARK ||
    mode === GAME_MODES.US_STATE
  );
}

/**
 * localStorage에 저장된 마지막 게임 모드를 불러옵니다. 기본값은 위성 모드입니다.
 * @param {Pick<Storage, 'getItem'> | null} [storage]
 * @returns {'satellite' | 'landmark'}
 */
export function loadSavedMode(storage = defaultStorage()) {
  if (!storage) return GAME_MODES.SATELLITE;
  try {
    const val = storage.getItem(MODE_STORAGE_KEY);
    return isValidMode(val) ? val : GAME_MODES.SATELLITE;
  } catch (_err) {
    return GAME_MODES.SATELLITE;
  }
}

/**
 * 선택한 게임 모드를 localStorage에 저장합니다.
 * @param {'satellite' | 'landmark'} mode
 * @param {Pick<Storage, 'setItem'> | null} [storage]
 */
export function saveMode(mode, storage = defaultStorage()) {
  if (!isValidMode(mode) || !storage) return;
  try {
    storage.setItem(MODE_STORAGE_KEY, mode);
  } catch (_err) {
    // 저장소 접근이 제한된 환경에서는 무시합니다.
  }
}

/**
 * 현재 모드의 반대 모드를 반환합니다.
 * @param {'satellite' | 'landmark'} mode
 * @returns {'satellite' | 'landmark'}
 */
export function oppositeMode(mode) {
  return mode === GAME_MODES.LANDMARK ? GAME_MODES.SATELLITE : GAME_MODES.LANDMARK;
}

/**
 * 모드 표시용 짧은 한국어 라벨을 반환합니다.
 * @param {'satellite' | 'landmark'} mode
 * @returns {string}
 */
export function modeDisplayLabel(mode) {
  if (mode === GAME_MODES.US_STATE) return '🇺🇸 미국 주 모드';
  if (mode === GAME_MODES.LANDMARK) return '🏛️ 랜드마크 모드';
  return '🛰️ 위성 모드';
}
