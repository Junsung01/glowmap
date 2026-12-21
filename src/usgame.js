import { haversineKm } from './geo.js';
import {
  TOTAL_QUESTIONS,
  MAX_TRIES,
  HINT_AFTER_TRIES,
  MAX_SCORE_PER_QUESTION,
} from './game.js';

export const US_SCORE_SCALE_KM = 500;
export const US_COLOR_MAX_KM = 2000;

export const US_REGIONS = Object.freeze(['북동부', '중서부', '남부', '서부']);

export const US_LOWER48_BOUNDS = Object.freeze({
  minLat: 24.3,
  maxLat: 49.5,
  minLng: -125.0,
  maxLng: -66.8,
});

// 미국 본토 48개 주(us-atlas properties.name -> 한국어 주 이름)
export const US_STATE_KO = Object.freeze({
  Alabama: '앨라배마',
  Arizona: '애리조나',
  Arkansas: '아칸소',
  California: '캘리포니아',
  Colorado: '콜로라도',
  Connecticut: '코네티컷',
  Delaware: '델라웨어',
  Florida: '플로리다',
  Georgia: '조지아',
  Idaho: '아이다호',
  Illinois: '일리노이',
  Indiana: '인디애나',
  Iowa: '아이오와',
  Kansas: '캔자스',
  Kentucky: '켄터키',
  Louisiana: '루이지애나',
  Maine: '메인',
  Maryland: '메릴랜드',
  Massachusetts: '매사추세츠',
  Michigan: '미시간',
  Minnesota: '미네소타',
  Mississippi: '미시시피',
  Missouri: '미주리',
  Montana: '몬태나',
  Nebraska: '네브래스카',
  Nevada: '네바다',
  'New Hampshire': '뉴햄프셔',
  'New Jersey': '뉴저지',
  'New Mexico': '뉴멕시코',
  'New York': '뉴욕',
  'North Carolina': '노스캐롤라이나',
  'North Dakota': '노스다코타',
  Ohio: '오하이오',
  Oklahoma: '오클라호마',
  Oregon: '오리건',
  Pennsylvania: '펜실베이니아',
  'Rhode Island': '로드아일랜드',
  'South Carolina': '사우스캐롤라이나',
  'South Dakota': '사우스다코타',
  Tennessee: '테네시',
  Texas: '텍사스',
  Utah: '유타',
  Vermont: '버몬트',
  Virginia: '버지니아',
  Washington: '워싱턴',
  'West Virginia': '웨스트버지니아',
  Wisconsin: '위스콘신',
  Wyoming: '와이오밍',
});

// 미국 인구조사국(Census) 4대 권역 매핑 (48개 본토 주 + DC -> 남부)
export const US_STATE_REGION = Object.freeze({
  Connecticut: '북동부',
  Maine: '북동부',
  Massachusetts: '북동부',
  'New Hampshire': '북동부',
  'New Jersey': '북동부',
  'New York': '북동부',
  Pennsylvania: '북동부',
  'Rhode Island': '북동부',
  Vermont: '북동부',
  Illinois: '중서부',
  Indiana: '중서부',
  Iowa: '중서부',
  Kansas: '중서부',
  Michigan: '중서부',
  Minnesota: '중서부',
  Missouri: '중서부',
  Nebraska: '중서부',
  'North Dakota': '중서부',
  Ohio: '중서부',
  'South Dakota': '중서부',
  Wisconsin: '중서부',
  Alabama: '남부',
  Arkansas: '남부',
  Delaware: '남부',
  'District of Columbia': '남부',
  Florida: '남부',
  Georgia: '남부',
  Kentucky: '남부',
  Louisiana: '남부',
  Maryland: '남부',
  Mississippi: '남부',
  'North Carolina': '남부',
  Oklahoma: '남부',
  'South Carolina': '남부',
  Tennessee: '남부',
  Texas: '남부',
  Virginia: '남부',
  'West Virginia': '남부',
  Arizona: '서부',
  California: '서부',
  Colorado: '서부',
  Idaho: '서부',
  Montana: '서부',
  Nevada: '서부',
  'New Mexico': '서부',
  Oregon: '서부',
  Utah: '서부',
  Washington: '서부',
  Wyoming: '서부',
});

// 미국 스케일 거리-강도 제어점: ~150km 안쪽은 진한 빨강, 2,000km 이상은 흰색(t=0)
export const US_COLOR_CURVE = Object.freeze([
  [0, 1.0],
  [150, 0.85],
  [500, 0.58],
  [1000, 0.3],
  [1500, 0.12],
  [2000, 0.0],
]);

const RED_RAMP_STOPS = [
  { t: 0.0, r: 255, g: 240, b: 240 }, // #fff0f0
  { t: 0.25, r: 252, g: 187, b: 161 }, // #fcbba1
  { t: 0.5, r: 251, g: 106, b: 74 }, // #fb6a4a
  { t: 0.75, r: 203, g: 24, b: 29 }, // #cb181d
  { t: 1.0, r: 103, g: 0, b: 13 }, // #67000d
];

function toHex2(v) {
  return Math.max(0, Math.min(255, Math.round(v)))
    .toString(16)
    .padStart(2, '0');
}

/**
 * 미국 주 모드 점수 공식:
 * - 정답 주를 클릭하면 즉시 5,000점
 * - 그 외에는 round(5000 * e^(-km / 500))
 * @param {number} km
 * @param {boolean} [isCorrectState]
 * @returns {number}
 */
export function scoreForUsDistance(km, isCorrectState = false) {
  if (isCorrectState) return MAX_SCORE_PER_QUESTION;
  const clamped = Math.max(0, Number.isFinite(km) ? km : Infinity);
  if (!Number.isFinite(clamped)) return 0;
  return Math.round(MAX_SCORE_PER_QUESTION * Math.exp(-clamped / US_SCORE_SCALE_KM));
}

/**
 * 미국 주 모드 거리(km)에 대한 색상 강도 t ∈ [0, 1]을 반환합니다.
 * @param {number} km
 * @returns {number}
 */
export function colorIntensityForUsDistance(km) {
  const d = Math.max(0, Number.isFinite(km) ? km : US_COLOR_MAX_KM);
  if (d >= US_COLOR_MAX_KM) return 0;
  for (let i = 1; i < US_COLOR_CURVE.length; i += 1) {
    const [d0, t0] = US_COLOR_CURVE[i - 1];
    const [d1, t1] = US_COLOR_CURVE[i];
    if (d <= d1) {
      const f = (d - d0) / (d1 - d0);
      return t0 + (t1 - t0) * f;
    }
  }
  return 0;
}

/**
 * 미국 주 모드 거리(km)에 따른 주 채움 색상(#rrggbb)을 반환합니다.
 * @param {number} km
 * @param {boolean} [isCorrectState]
 * @returns {string}
 */
export function colorForUsDistance(km, isCorrectState = false) {
  const t = isCorrectState ? 1.0 : colorIntensityForUsDistance(km);
  let lo = RED_RAMP_STOPS[0];
  let hi = RED_RAMP_STOPS[RED_RAMP_STOPS.length - 1];

  for (let i = 1; i < RED_RAMP_STOPS.length; i += 1) {
    if (t <= RED_RAMP_STOPS[i].t) {
      lo = RED_RAMP_STOPS[i - 1];
      hi = RED_RAMP_STOPS[i];
      break;
    }
  }

  const span = hi.t - lo.t || 1;
  const f = Math.max(0, Math.min(1, (t - lo.t) / span));
  const r = lo.r + (hi.r - lo.r) * f;
  const g = lo.g + (hi.g - lo.g) * f;
  const b = lo.b + (hi.b - lo.b) * f;
  return `#${toHex2(r)}${toHex2(g)}${toHex2(b)}`;
}

/**
 * 미국 주 모드 게임 상태 머신 (GameState와 호환 인터페이스).
 */
export class UsGameState {
  constructor() {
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

  startNewGame(locations) {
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
    return this.sceneReady && !this.questionOver && !this.gameOver && this.activeAnswer != null;
  }

  /**
   * 2번 오답 후 공개되는 미국 지역 힌트(예: '남부 지역').
   * @returns {string | null}
   */
  get regionHint() {
    if (!this.hintUnlocked || !this.currentLocation || !this.currentLocation.region) {
      return null;
    }
    return `${this.currentLocation.region} 지역`;
  }

  get continentHint() {
    return this.regionHint;
  }

  setSceneReady(answerCoords) {
    if (this.gameOver || this.questionOver) return;
    this.activeAnswer = { lat: answerCoords.lat, lng: answerCoords.lng };
    this.sceneReady = true;
  }

  /**
   * 미국 지도 주 클릭 추측을 처리합니다.
   * @param {{ lat: number, lng: number, stateId?: string | null, stateName?: string | null, stateKo?: string | null }} click
   */
  submitGuess(click) {
    if (!this.canGuess || !this.currentLocation) return null;

    const clickedState = click.stateName || null;
    const isCorrectState = Boolean(
      clickedState && clickedState === this.currentLocation.state
    );
    const km = haversineKm({ lat: click.lat, lng: click.lng }, this.activeAnswer);
    const score = scoreForUsDistance(km, isCorrectState);
    const color = colorForUsDistance(km, isCorrectState);
    const tryNumber = this.guesses.length + 1;

    const stateKo =
      click.stateKo || (clickedState ? US_STATE_KO[clickedState] : null) || '';

    const guess = {
      tryNumber,
      lat: click.lat,
      lng: click.lng,
      km,
      score,
      color,
      stateId: click.stateId ?? null,
      stateName: clickedState,
      stateKo,
      countryId: click.stateId ?? null,
      countryName: stateKo,
      isCorrectState,
    };

    this.guesses.push(guess);

    const hitPerfect = isCorrectState;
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
        answerState: this.currentLocation.state,
        answerStateKo: this.currentLocation.stateKo,
        guesses: this.guesses.slice(),
        bestGuess: best,
        bestKm: best ? best.km : Infinity,
        score: best ? best.score : 0,
        hitPerfect,
      };
      this.history.push(questionSummary);
    } else if (this.guesses.length >= HINT_AFTER_TRIES) {
      this.hintUnlocked = true;
    }

    const hintJustUnlocked = !wasHintUnlocked && this.hintUnlocked;

    return {
      guess,
      questionOver: this.questionOver,
      isLastQuestion: this.questionIndex >= this.locations.length - 1,
      questionSummary,
      continentHint: this.regionHint,
      regionHint: this.regionHint,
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
