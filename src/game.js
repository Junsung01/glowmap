import { haversineKm, scoreForDistance, colorForDistance } from './geo.js';

export const TOTAL_QUESTIONS = 5;
export const MAX_TRIES = 5;
export const HINT_AFTER_TRIES = 2;
// Keep in sync with PERFECT_DISTANCE_KM in geo.js (a test checks they match).
export const PERFECT_DISTANCE_KM = 100;
export const MAX_SCORE_PER_QUESTION = 5000;
export const MAX_TOTAL_SCORE = TOTAL_QUESTIONS * MAX_SCORE_PER_QUESTION;

export class GameState {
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

  /**
   * 새 게임을 시작합니다.
   * @param {Array<{ name: string, country: string, continent?: string, lat: number, lng: number }>} locations
   */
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
    return this.guesses.reduce((best, g) => (g.km < best.km ? g : best), this.guesses[0]);
  }

  get currentBestScore() {
    const best = this.bestGuess;
    return best ? best.score : 0;
  }

  get totalScore() {
    const completedSum = this.history.reduce((sum, item) => sum + item.score, 0);
    // 현재 문제가 아직 진행 중일 때는 현재 최고 점수를 실시간 합산하고,
    // 종료되어 history에 반영된 뒤에는 중복 합산하지 않습니다.
    return completedSum + (this.questionOver || this.gameOver ? 0 : this.currentBestScore);
  }

  get canGuess() {
    return this.sceneReady && !this.questionOver && !this.gameOver && this.activeAnswer != null;
  }

  /**
   * 2번 추측 후 문제가 아직 끝나지 않았을 때 대륙 힌트를 반환합니다.
   * 공개된 힌트는 해당 문제가 끝날 때까지 유지되며, 다음 문제로 넘어가면 초기화됩니다.
   * @returns {string | null}
   */
  get continentHint() {
    if (!this.hintUnlocked || !this.currentLocation) return null;
    return this.currentLocation.continent || null;
  }

  /**
   * 장면 로드가 완료되면 실제 정답 좌표를 설정하고 추측을 허용합니다.
   * @param {{ lat: number, lng: number }} answerCoords
   */
  setSceneReady(answerCoords) {
    if (this.gameOver || this.questionOver) return;
    this.activeAnswer = { lat: answerCoords.lat, lng: answerCoords.lng };
    this.sceneReady = true;
  }

  /**
   * 지도 클릭 추측을 처리합니다.
   * @param {{ lat: number, lng: number, countryId?: string | null, countryName?: string | null }} click
   */
  submitGuess(click) {
    if (!this.canGuess) return null;

    const km = haversineKm({ lat: click.lat, lng: click.lng }, this.activeAnswer);
    const score = scoreForDistance(km);
    const color = colorForDistance(km);
    const tryNumber = this.guesses.length + 1;

    const guess = {
      tryNumber,
      lat: click.lat,
      lng: click.lng,
      km,
      score,
      color,
      countryId: click.countryId ?? null,
      countryName: click.countryName ?? null,
    };

    this.guesses.push(guess);

    const hitPerfect = km < PERFECT_DISTANCE_KM;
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
      continentHint: this.continentHint,
      hintJustUnlocked,
      bestGuess: this.bestGuess,
      currentBestScore: this.currentBestScore,
      totalScore: this.totalScore,
      remainingTries: this.remainingTries,
    };
  }

  /**
   * 다음 문제로 넘어가거나 5번째 문제 이후에는 게임을 종료합니다.
   * @returns {{ gameOver: boolean, location: object | null }}
   */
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
