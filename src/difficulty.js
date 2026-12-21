import {
  haversineKm,
  scoreForDistance,
  colorForDistance,
  PERFECT_DISTANCE_KM,
} from './geo.js';
import {
  TOTAL_QUESTIONS,
  MAX_TRIES,
  HINT_AFTER_TRIES,
  MAX_SCORE_PER_QUESTION,
} from './game.js';
import {
  US_STATE_KO,
  scoreForUsDistance,
  colorForUsDistance,
} from './usgame.js';
import { continentForClick, countryKoForAtlas } from './continents.js';
import { resolveCountryId } from './countryids.js';

export const MAP_TYPES = Object.freeze({
  WORLD: 'world',
  US: 'us',
});

export const PHOTO_TYPES = Object.freeze({
  SATELLITE: 'satellite',
  LANDMARK: 'landmark',
});

export const DIFFICULTIES = Object.freeze({
  EASY: 'easy',
  NORMAL: 'normal',
  HARD: 'hard',
});

export const CONFIG_STORAGE_KEY = 'glowmap.config';
export const LEGACY_MODE_KEY = 'glowmap.mode';

export const COUNTRY_TINY_TOLERANCE_KM = 50;
export const WORLD_HARD_PERFECT_KM = PERFECT_DISTANCE_KM; // 300 km
export const US_HARD_PERFECT_KM = 100;
export const US_HARD_GLOW_RADIUS_KM = 150;

export const WRONG_CLICK_SCORE_CAP = 500;
export const ACCURACY_BONUS_MAX = 1000;

export const ATTEMPT_SCORING = Object.freeze({
  'world-easy': Object.freeze({
    base: Object.freeze([4000, 2000, 500, 0, 0]),
    scaleKm: 1500,
  }),
  'world-normal': Object.freeze({
    base: Object.freeze([4000, 3000, 2000, 1000, 500]),
    scaleKm: 500,
  }),
  'us-normal': Object.freeze({
    base: Object.freeze([4000, 3000, 2000, 1000, 500]),
    scaleKm: 200,
  }),
});

/**
 * 쉬움·보통(시도 횟수 기본점 + 정확도 보너스) 및 어려움(기존 거리 공식) 점수와 내역을 계산합니다.
 * @param {{ map: string, difficulty: string, tryIndex: number, correct: boolean, km: number }} params
 * @returns {{ score: number, baseScore: number, accuracyBonus: number, isAttemptMode: boolean }}
 */
export function scoreForAttemptBreakdown({
  map,
  difficulty,
  tryIndex,
  correct,
  km,
}) {
  const isUs = map === MAP_TYPES.US;
  if (difficulty === DIFFICULTIES.HARD) {
    const score = correct
      ? MAX_SCORE_PER_QUESTION
      : isUs
        ? scoreForUsDistance(km, false)
        : scoreForDistance(km);
    return {
      score,
      baseScore: score,
      accuracyBonus: 0,
      isAttemptMode: false,
    };
  }

  const groupKey = `${isUs ? MAP_TYPES.US : MAP_TYPES.WORLD}-${difficulty}`;
  const table = ATTEMPT_SCORING[groupKey] || ATTEMPT_SCORING['world-normal'];

  if (!correct) {
    const raw = isUs ? scoreForUsDistance(km, false) : scoreForDistance(km);
    const capped = Math.min(WRONG_CLICK_SCORE_CAP, raw);
    return {
      score: capped,
      baseScore: capped,
      accuracyBonus: 0,
      isAttemptMode: true,
    };
  }

  const idx = Math.max(
    0,
    Math.min(table.base.length - 1, Math.floor(Number(tryIndex) || 0))
  );
  const safeKm = Math.max(0, Number.isFinite(km) ? km : 0);
  const baseScore = table.base[idx];
  const rawBonus = Math.round(
    ACCURACY_BONUS_MAX * Math.exp(-safeKm / table.scaleKm)
  );
  const total = Math.min(MAX_SCORE_PER_QUESTION, baseScore + rawBonus);
  const accuracyBonus = Math.max(0, total - baseScore);

  return {
    score: total,
    baseScore,
    accuracyBonus,
    isAttemptMode: true,
  };
}

/**
 * 쉬움·보통·어려움 단일 시도 점수를 정수로 반환합니다.
 * @param {{ map: string, difficulty: string, tryIndex: number, correct: boolean, km: number }} params
 * @returns {number}
 */
export function scoreForAttempt(params) {
  return scoreForAttemptBreakdown(params).score;
}

export const DEFAULT_CONFIG = Object.freeze({
  map: MAP_TYPES.WORLD,
  worldPhoto: PHOTO_TYPES.SATELLITE,
  usPhoto: PHOTO_TYPES.LANDMARK,
  worldDifficulty: DIFFICULTIES.HARD,
  usDifficulty: DIFFICULTIES.NORMAL,
});

function defaultStorage() {
  try {
    return window.localStorage;
  } catch (_err) {
    return null;
  }
}

export function isValidMap(v) {
  return v === MAP_TYPES.WORLD || v === MAP_TYPES.US;
}

export function isValidPhoto(v) {
  return v === PHOTO_TYPES.SATELLITE || v === PHOTO_TYPES.LANDMARK;
}

export function isValidWorldDifficulty(v) {
  return (
    v === DIFFICULTIES.EASY ||
    v === DIFFICULTIES.NORMAL ||
    v === DIFFICULTIES.HARD
  );
}

export function isValidUsDifficulty(v) {
  return v === DIFFICULTIES.NORMAL || v === DIFFICULTIES.HARD;
}

/**
 * 현재 선택된 지도에 적용되는 사진 종류를 반환합니다.
 * @param {{ map: string, worldPhoto?: string, usPhoto?: string, photo?: string }} config
 * @returns {'satellite' | 'landmark'}
 */
export function getActivePhoto(config) {
  if (config.map === MAP_TYPES.US) {
    return isValidPhoto(config.usPhoto) ? config.usPhoto : DEFAULT_CONFIG.usPhoto;
  }
  if (isValidPhoto(config.worldPhoto)) return config.worldPhoto;
  return isValidPhoto(config.photo) ? config.photo : DEFAULT_CONFIG.worldPhoto;
}

/**
 * 현재 선택된 지도에 적용되는 난이도를 반환합니다.
 * @param {{ map: string, worldDifficulty: string, usDifficulty: string }} config
 * @returns {'easy' | 'normal' | 'hard'}
 */
export function getActiveDifficulty(config) {
  return config.map === MAP_TYPES.US
    ? config.usDifficulty
    : config.worldDifficulty;
}

/**
 * 현재 설정에서 사용할 지도 채움 모드를 반환합니다.
 * @param {{ map: string, worldDifficulty: string, usDifficulty: string }} config
 * @returns {'continent' | 'country' | 'glow' | 'state' | 'us-glow'}
 */
export function mapFillModeForConfig(config) {
  const diff = getActiveDifficulty(config);
  if (config.map === MAP_TYPES.US) {
    return diff === DIFFICULTIES.HARD ? 'us-glow' : 'state';
  }
  if (diff === DIFFICULTIES.EASY) return 'continent';
  if (diff === DIFFICULTIES.NORMAL) return 'country';
  return 'glow';
}

/**
 * 구버전 glowmap.mode 문자열('satellite' | 'landmark' | 'usstate')을 새 설정 객체로 변환합니다.
 * @param {string | null | undefined} legacyMode
 */
export function migrateLegacyMode(legacyMode) {
  if (legacyMode === 'landmark') {
    return {
      ...DEFAULT_CONFIG,
      map: MAP_TYPES.WORLD,
      worldPhoto: PHOTO_TYPES.LANDMARK,
      worldDifficulty: DIFFICULTIES.HARD,
    };
  }
  if (legacyMode === 'usstate') {
    return {
      ...DEFAULT_CONFIG,
      map: MAP_TYPES.US,
      usPhoto: PHOTO_TYPES.LANDMARK,
      usDifficulty: DIFFICULTIES.NORMAL,
    };
  }
  return { ...DEFAULT_CONFIG };
}

/**
 * 임의의 객체를 안전한 설정 객체로 정규화합니다.
 * 기존 { map, photo, worldDifficulty, usDifficulty } 형식도 worldPhoto/usPhoto로 마이그레이션합니다.
 * @param {unknown} raw
 */
export function normalizeConfig(raw) {
  if (!raw || typeof raw !== 'object') {
    return { ...DEFAULT_CONFIG };
  }
  const obj = /** @type {Record<string, unknown>} */ (raw);
  const legacyPhoto = isValidPhoto(obj.photo) ? obj.photo : null;
  return {
    map: isValidMap(obj.map) ? obj.map : DEFAULT_CONFIG.map,
    worldPhoto: isValidPhoto(obj.worldPhoto)
      ? obj.worldPhoto
      : legacyPhoto || DEFAULT_CONFIG.worldPhoto,
    usPhoto: isValidPhoto(obj.usPhoto) ? obj.usPhoto : DEFAULT_CONFIG.usPhoto,
    worldDifficulty: isValidWorldDifficulty(obj.worldDifficulty)
      ? obj.worldDifficulty
      : DEFAULT_CONFIG.worldDifficulty,
    usDifficulty: isValidUsDifficulty(obj.usDifficulty)
      ? obj.usDifficulty
      : DEFAULT_CONFIG.usDifficulty,
  };
}

/**
 * localStorage에서 설정을 불러옵니다. 새 키가 없거나 손상되었으면 구버전 glowmap.mode에서 안전하게 마이그레이션합니다.
 * @param {Pick<Storage, 'getItem'> | null} [storage]
 */
export function loadSavedConfig(storage = defaultStorage()) {
  if (!storage) return { ...DEFAULT_CONFIG };
  try {
    const rawStr = storage.getItem(CONFIG_STORAGE_KEY);
    if (rawStr) {
      const parsed = JSON.parse(rawStr);
      if (parsed && typeof parsed === 'object') {
        return normalizeConfig(parsed);
      }
    }
  } catch (_err) {
    // 손상된 JSON이면 레거시 키로 폴백합니다.
  }

  try {
    const legacy = storage.getItem(LEGACY_MODE_KEY);
    return migrateLegacyMode(legacy);
  } catch (_err) {
    return { ...DEFAULT_CONFIG };
  }
}

/**
 * 설정을 localStorage에 저장합니다(세계/미국 난이도를 각각 기억).
 * @param {{ map: string, photo: string, worldDifficulty: string, usDifficulty: string }} config
 * @param {Pick<Storage, 'setItem'> | null} [storage]
 */
export function saveConfig(config, storage = defaultStorage()) {
  if (!storage) return;
  const clean = normalizeConfig(config);
  try {
    storage.setItem(CONFIG_STORAGE_KEY, JSON.stringify(clean));
    const legacyMode =
      clean.map === MAP_TYPES.US
        ? 'usstate'
        : clean.worldPhoto === PHOTO_TYPES.LANDMARK
          ? 'landmark'
          : 'satellite';
    storage.setItem(LEGACY_MODE_KEY, legacyMode);
  } catch (_err) {
    // 저장소 접근 제한 환경에서는 무시합니다.
  }
}

/**
 * 두 설정이 실질적으로 동일한 플레이 조합인지 비교합니다.
 */
export function isSameActiveCombination(a, b) {
  if (!a || !b) return false;
  if (a.map !== b.map) return false;
  if (getActivePhoto(a) !== getActivePhoto(b)) return false;
  return getActiveDifficulty(a) === getActiveDifficulty(b);
}

// --- 난이도별 정답 판정 함수 ---

export function isWorldEasyCorrect(clickedContinent, answerContinent) {
  return Boolean(
    clickedContinent && answerContinent && clickedContinent === answerContinent
  );
}

export function isWorldNormalCorrect(clickedCountryId, answerCountryId, km) {
  const idMatch = Boolean(
    clickedCountryId != null &&
      answerCountryId != null &&
      String(clickedCountryId) === String(answerCountryId)
  );
  const nearTiny = Number.isFinite(km) && km < COUNTRY_TINY_TOLERANCE_KM;
  return idMatch || nearTiny;
}

export function isWorldHardCorrect(km) {
  return Number.isFinite(km) && km < WORLD_HARD_PERFECT_KM;
}

export function isUsNormalCorrect(clickedStateName, answerStateName) {
  return Boolean(
    clickedStateName && answerStateName && clickedStateName === answerStateName
  );
}

export function isUsHardCorrect(km) {
  return Number.isFinite(km) && km < US_HARD_PERFECT_KM;
}

export function isGuessCorrectForConfig(
  config,
  { clickedContinent, clickedCountryId, clickedStateName, km },
  answerLoc,
  answerCountryId
) {
  const diff = getActiveDifficulty(config);
  if (config.map === MAP_TYPES.US) {
    if (diff === DIFFICULTIES.HARD) {
      return isUsHardCorrect(km);
    }
    return isUsNormalCorrect(clickedStateName, answerLoc?.state);
  }

  if (diff === DIFFICULTIES.EASY) {
    return isWorldEasyCorrect(clickedContinent, answerLoc?.continent);
  }
  if (diff === DIFFICULTIES.NORMAL) {
    const targetId = answerCountryId ?? resolveCountryId(answerLoc);
    return isWorldNormalCorrect(clickedCountryId, targetId, km);
  }
  return isWorldHardCorrect(km);
}

// --- 한국어 UI 라벨 헬퍼 ---

export function difficultyLabelKo(diff) {
  if (diff === DIFFICULTIES.EASY) return '쉬움';
  if (diff === DIFFICULTIES.NORMAL) return '보통';
  return '어려움';
}

export function formatHeaderComboDesktop(config) {
  const diffKo = difficultyLabelKo(getActiveDifficulty(config));
  const photoPart =
    getActivePhoto(config) === PHOTO_TYPES.LANDMARK ? '🏛️ 랜드마크' : '🛰️ 위성';
  const mapPart = config.map === MAP_TYPES.US ? '🇺🇸 미국' : '🌍 세계';
  return `${mapPart} · ${photoPart} · ${diffKo}`;
}

export function formatHeaderComboMobile(config) {
  const diffKo = difficultyLabelKo(getActiveDifficulty(config));
  const mapIcon = config.map === MAP_TYPES.US ? '🇺🇸' : '🌍';
  const photoIcon = getActivePhoto(config) === PHOTO_TYPES.LANDMARK ? '🏛️' : '🛰️';
  return `${mapIcon}${photoIcon} ${diffKo}`;
}

export function ruleSummaryForConfig(config) {
  const diff = getActiveDifficulty(config);
  if (config.map === MAP_TYPES.US) {
    return diff === DIFFICULTIES.HARD
      ? '기회 5회 · 100km 이내 즉시 만점'
      : '기회 5회 · 주 맞히기 · 가까울수록 보너스';
  }
  if (diff === DIFFICULTIES.EASY) return '기회 5회 · 대륙 맞히기 · 가까울수록 보너스';
  if (diff === DIFFICULTIES.NORMAL) return '기회 5회 · 나라 맞히기 · 가까울수록 보너스';
  return '기회 5회 · 300km 이내 즉시 만점';
}

export function emptyGuessHintForConfig(config) {
  const diff = getActiveDifficulty(config);
  if (config.map === MAP_TYPES.US) {
    return diff === DIFFICULTIES.HARD
      ? '미국 지도에서 이곳의 위치를 클릭해 보세요.'
      : '미국 지도에서 어느 주인지 클릭해 보세요.';
  }
  if (diff === DIFFICULTIES.EASY) return '세계 지도에서 어느 대륙인지 클릭해 보세요.';
  if (diff === DIFFICULTIES.NORMAL) return '세계 지도에서 어느 나라인지 클릭해 보세요.';
  return '세계 지도에서 이곳이 어디인지 클릭해 보세요.';
}

export function hasHintForConfig(config) {
  return !(
    config.map === MAP_TYPES.WORLD &&
    getActiveDifficulty(config) === DIFFICULTIES.EASY
  );
}

/**
 * 8가지 조합(세계 🛰️/🏛️ × 쉬움/보통/어려움, 미국 × 보통/어려움)을 모두 처리하는 게임 상태 머신.
 */
export class ModeGameState {
  constructor(config = DEFAULT_CONFIG) {
    this.config = normalizeConfig(config);
    this.locations = [];
    this.questionIndex = 0;
    this.activeAnswer = null;
    this.sceneReady = false;
    this.questionOver = false;
    this.gameOver = false;
    this.hintUnlocked = false;
    this.guesses = [];
    this.history = [];
  }

  startNewGame(locations, config = this.config) {
    this.config = normalizeConfig(config);
    this.locations = locations.slice(0, TOTAL_QUESTIONS);
    this.questionIndex = 0;
    this.activeAnswer = null;
    this.sceneReady = false;
    this.questionOver = false;
    this.gameOver = false;
    this.hintUnlocked = false;
    this.guesses = [];
    this.history = [];
  }

  get currentLocation() {
    return this.locations[this.questionIndex] || null;
  }

  get currentQuestionNumber() {
    return Math.min(this.questionIndex + 1, this.locations.length || TOTAL_QUESTIONS);
  }

  get remainingTries() {
    return Math.max(0, MAX_TRIES - this.guesses.length);
  }

  get bestGuess() {
    if (this.guesses.length === 0) return null;
    return this.guesses.reduce((best, g) => {
      if (g.score > best.score) return g;
      if (g.score === best.score && g.km < best.km) return g;
      return best;
    }, this.guesses[0]);
  }

  get currentBestScore() {
    const best = this.bestGuess;
    return best ? best.score : 0;
  }

  get totalScore() {
    const completedSum = this.history.reduce((sum, item) => sum + item.score, 0);
    return completedSum + (this.questionOver || this.gameOver ? 0 : this.currentBestScore);
  }

  get canGuess() {
    return (
      this.sceneReady &&
      !this.questionOver &&
      !this.gameOver &&
      this.activeAnswer != null
    );
  }

  get activeHint() {
    if (!this.hintUnlocked || !this.currentLocation) return null;
    if (!hasHintForConfig(this.config)) return null;
    if (this.config.map === MAP_TYPES.US) {
      return this.currentLocation.region
        ? `${this.currentLocation.region} 지역`
        : null;
    }
    return this.currentLocation.continent || null;
  }

  get continentHint() {
    return this.activeHint;
  }

  setSceneReady(answerCoords) {
    if (this.gameOver || this.questionOver) return;
    this.activeAnswer = { lat: answerCoords.lat, lng: answerCoords.lng };
    this.sceneReady = true;
  }

  submitGuess(click) {
    if (!this.canGuess || !this.currentLocation) return null;

    const isUs = this.config.map === MAP_TYPES.US;
    const diff = getActiveDifficulty(this.config);
    const km = haversineKm({ lat: click.lat, lng: click.lng }, this.activeAnswer);

    let clickedContinent = null;
    let clickedCountryId = click.countryId != null ? String(click.countryId) : null;
    let clickedCountryKo = null;
    let clickedStateName = click.stateName || null;
    let clickedStateKo =
      click.stateKo || (clickedStateName ? US_STATE_KO[clickedStateName] : null) || null;
    let answerCountryId = null;

    if (!isUs) {
      clickedContinent = continentForClick({
        countryId: clickedCountryId,
        countryName: click.countryName || null,
        lat: click.lat,
        lng: click.lng,
      });
      clickedCountryKo = countryKoForAtlas(clickedCountryId, click.countryName || null);
      answerCountryId = resolveCountryId(this.currentLocation);
    }

    const hitPerfect = isGuessCorrectForConfig(
      this.config,
      {
        clickedContinent,
        clickedCountryId,
        clickedStateName,
        km,
      },
      this.currentLocation,
      answerCountryId
    );

    const tryIndex = this.guesses.length;
    const tryNumber = tryIndex + 1;

    const breakdown = scoreForAttemptBreakdown({
      map: this.config.map,
      difficulty: diff,
      tryIndex,
      correct: hitPerfect,
      km,
    });
    const score = breakdown.score;

    const color = isUs
      ? colorForUsDistance(km, hitPerfect)
      : hitPerfect
        ? colorForDistance(0)
        : colorForDistance(km);

    const guess = {
      tryNumber,
      lat: click.lat,
      lng: click.lng,
      km,
      score,
      baseScore: breakdown.baseScore,
      accuracyBonus: breakdown.accuracyBonus,
      isAttemptMode: breakdown.isAttemptMode,
      color,
      hitPerfect,
      isCorrect: hitPerfect,
      isCorrectState: isUs && hitPerfect,
      countryId: clickedCountryId,
      countryName: click.countryName ?? null,
      countryKo: clickedCountryKo,
      continent: clickedContinent,
      stateId: click.stateId ?? null,
      stateName: clickedStateName,
      stateKo: clickedStateKo,
      fillMode: mapFillModeForConfig(this.config),
    };

    this.guesses.push(guess);

    const outOfTries = this.guesses.length >= MAX_TRIES;
    const wasHintUnlocked = this.hintUnlocked;
    let questionSummary = null;

    if (hitPerfect || outOfTries) {
      this.questionOver = true;
      const best = this.bestGuess;
      questionSummary = {
        questionNumber: this.currentQuestionNumber,
        location: this.currentLocation,
        answer: this.activeAnswer,
        answerCountryId: isUs ? null : answerCountryId,
        answerContinent: isUs ? null : this.currentLocation.continent || null,
        answerState: isUs ? this.currentLocation.state : null,
        answerStateKo: isUs ? this.currentLocation.stateKo : null,
        guesses: this.guesses.slice(),
        bestGuess: best,
        correctGuess: hitPerfect ? guess : null,
        correctTryNumber: hitPerfect ? tryNumber : null,
        baseScore: hitPerfect ? breakdown.baseScore : 0,
        accuracyBonus: hitPerfect ? breakdown.accuracyBonus : 0,
        isAttemptMode: breakdown.isAttemptMode,
        bestKm: best ? best.km : Infinity,
        score: best ? best.score : 0,
        hitPerfect,
        difficulty: diff,
      };
      this.history.push(questionSummary);
    } else if (
      hasHintForConfig(this.config) &&
      this.guesses.length >= HINT_AFTER_TRIES
    ) {
      this.hintUnlocked = true;
    }

    const hintJustUnlocked = !wasHintUnlocked && this.hintUnlocked;

    return {
      guess,
      questionOver: this.questionOver,
      isLastQuestion: this.questionIndex >= this.locations.length - 1,
      questionSummary,
      continentHint: this.activeHint,
      hintRegion:
        this.hintUnlocked &&
        this.config.map === MAP_TYPES.US &&
        this.currentLocation?.region
          ? this.currentLocation.region
          : null,
      hintJustUnlocked,
      bestGuess: this.bestGuess,
      currentBestScore: this.currentBestScore,
      totalScore: this.totalScore,
      remainingTries: this.remainingTries,
    };
  }

  advance() {
    if (!this.questionOver) {
      return { gameOver: this.gameOver, location: this.currentLocation };
    }

    if (this.questionIndex >= this.locations.length - 1) {
      this.gameOver = true;
      this.sceneReady = false;
      return { gameOver: true, location: null };
    }

    this.questionIndex += 1;
    this.activeAnswer = null;
    this.sceneReady = false;
    this.questionOver = false;
    this.hintUnlocked = false;
    this.guesses = [];
    return { gameOver: false, location: this.currentLocation };
  }
}
