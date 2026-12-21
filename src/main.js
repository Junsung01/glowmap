import { contrastTextColor, colorIntensityForDistance } from './geo.js';
import { LOCATIONS } from './locations.js';
import { LANDMARKS } from './landmarks.js';
import { WORLD_FACT_HINT_AFTER_TRIES, worldFactHintFor, weightedShuffle } from './worldhints.js';
import { US_LANDMARKS, pickUsLandmarks } from './usstates.js';
import { pickUsLocations } from './uslocations.js';
import { US_FACT_HINT_AFTER_TRIES, usFactHintFor } from './ushints.js';
import { SceneViewer } from './scene.js';
import { PhotoSceneViewer } from './photoscene.js';
import { WorldMap } from './worldmap.js';
import { UsMap } from './usmap.js';
import { shouldShowIntroOnLoad, markIntroSeen } from './intro.js';
import { TOTAL_QUESTIONS, MAX_TRIES, MAX_TOTAL_SCORE } from './game.js';
import { colorIntensityForUsDistance } from './usgame.js';
import {
  MAP_TYPES,
  PHOTO_TYPES,
  DIFFICULTIES,
  loadSavedConfig,
  saveConfig,
  getActivePhoto,
  getActiveDifficulty,
  mapFillModeForConfig,
  isSameActiveCombination,
  formatHeaderComboDesktop,
  formatHeaderComboMobile,
  ruleSummaryForConfig,
  emptyGuessHintForConfig,
  hasHintForConfig,
  ModeGameState,
} from './difficulty.js';
import {
  modeKeyForConfig,
  submitScore,
  submitScoreWithAvatar,
  prepareProfileForSave,
  fetchTop,
  fetchRank,
  validateNickname,
  loadSavedNickname,
  saveNickname,
  loadSavedAvatar,
  saveAvatar,
  clearSavedAvatar,
  processAvatarFile,
  avatarPublicUrl,
  avatarPlaceholderForNickname,
  formatRankDate,
  LEADERBOARD_ERRORS,
} from './leaderboard.js';

const els = {
  modeComboBtn: document.getElementById('mode-combo-btn'),
  comboTextDesktop: document.getElementById('combo-text-desktop'),
  comboTextMobile: document.getElementById('combo-text-mobile'),
  leaderboardBtn: document.getElementById('leaderboard-btn'),
  helpBtn: document.getElementById('help-btn'),
  introModal: document.getElementById('intro-modal'),
  introEyebrow: document.getElementById('intro-eyebrow'),
  introPhotoGroup: document.getElementById('intro-photo-group'),
  introDiffLabel: document.getElementById('intro-diff-label'),
  introDiffGrid: document.getElementById('intro-diff-grid'),
  introRulesToggle: document.getElementById('intro-rules-toggle'),
  introRulesSection: document.getElementById('intro-rules-section'),
  introStartBtn: document.getElementById('intro-start-btn'),
  introProfileRow: document.getElementById('intro-profile-row'),
  introProfileAvatarSlot: document.getElementById('intro-profile-avatar-slot'),
  introProfileNickname: document.getElementById('intro-profile-nickname'),
  introProfileEditBtn: document.getElementById('intro-profile-edit-btn'),
  mapChoiceBtns: Array.from(document.querySelectorAll('[data-map-choice]')),
  photoChoiceBtns: Array.from(document.querySelectorAll('[data-photo-choice]')),
  photoLandmarkDesc: document.querySelector('[data-photo-desc="landmark"]'),
  diffChoiceBtns: Array.from(document.querySelectorAll('[data-diff-choice]')),
  diffNormalDesc: document.querySelector('[data-diff-desc="normal"]'),
  hudQuestion: document.getElementById('hud-question'),
  hudTries: document.getElementById('hud-tries'),
  hudBest: document.getElementById('hud-best'),
  hudTotal: document.getElementById('hud-total'),
  sceneContainer: document.getElementById('scene-container'),
  photoContainer: document.getElementById('photo-container'),
  sceneLoading: document.getElementById('scene-loading'),
  mapContainer: document.getElementById('worldmap-container'),
  usMapContainer: document.getElementById('usmap-container'),
  mapHint: document.getElementById('map-hint'),
  legendFarLabel: document.getElementById('legend-far-label'),
  mapLegendTicks: document.getElementById('map-legend-ticks'),
  guessRule: document.getElementById('guess-rule'),
  continentHint: document.getElementById('continent-hint'),
  hintToast: document.getElementById('hint-toast'),
  hintToastBody: document.getElementById('hint-toast-body'),
  hintToastClose: document.getElementById('hint-toast-close'),
  guessList: document.getElementById('guess-list'),
  guessEmpty: document.getElementById('guess-empty'),
  revealBanner: document.getElementById('reveal-banner'),
  revealTitle: document.getElementById('reveal-title'),
  revealMeta: document.getElementById('reveal-meta'),
  revealSourceLink: document.getElementById('reveal-source-link'),
  revealNextBtn: document.getElementById('next-btn'),
  resultModal: document.getElementById('result-modal'),
  resultModeBadge: document.getElementById('result-mode-badge'),
  resultTotalScore: document.getElementById('result-total-score'),
  resultMaxScore: document.getElementById('result-max-score'),
  resultRows: document.getElementById('result-rows'),
  resultRankForm: document.getElementById('result-rank-form'),
  resultAvatarInput: document.getElementById('result-avatar-input'),
  resultAvatarBtn: document.getElementById('result-avatar-btn'),
  resultAvatarPlaceholder: document.getElementById('result-avatar-placeholder'),
  resultAvatarPreview: document.getElementById('result-avatar-preview'),
  resultAvatarRemove: document.getElementById('result-avatar-remove'),
  resultNicknameInput: document.getElementById('result-nickname-input'),
  resultSubmitBtn: document.getElementById('result-submit-btn'),
  resultSubmitFeedback: document.getElementById('result-submit-feedback'),
  resultSubmitNoPhotoBtn: document.getElementById('result-submit-no-photo-btn'),
  resultLbTitle: document.getElementById('result-lb-title'),
  resultLbStatus: document.getElementById('result-lb-status'),
  resultLbTable: document.getElementById('result-lb-table'),
  resultLbRows: document.getElementById('result-lb-rows'),
  resultMyRank: document.getElementById('result-my-rank'),
  restartBtn: document.getElementById('restart-btn'),
  switchModeBtn: document.getElementById('switch-mode-btn'),
  leaderboardModal: document.getElementById('leaderboard-modal'),
  leaderboardCloseX: document.getElementById('leaderboard-close-x'),
  leaderboardCloseBtn: document.getElementById('leaderboard-close-btn'),
  lbProfileAvatarSlot: document.getElementById('lb-profile-avatar-slot'),
  lbProfileNickname: document.getElementById('lb-profile-nickname'),
  lbProfileEditBtn: document.getElementById('lb-profile-edit-btn'),
  lbMapBtns: Array.from(document.querySelectorAll('[data-lb-map]')),
  lbPhotoBtns: Array.from(document.querySelectorAll('[data-lb-photo]')),
  lbDiffBtns: Array.from(document.querySelectorAll('[data-lb-diff]')),
  lbModalBoardTitle: document.getElementById('lb-modal-board-title'),
  lbModalStatus: document.getElementById('lb-modal-status'),
  lbModalTable: document.getElementById('lb-modal-table'),
  lbModalRows: document.getElementById('lb-modal-rows'),
  profileModal: document.getElementById('profile-modal'),
  profileForm: document.getElementById('profile-form'),
  profileAvatarInput: document.getElementById('profile-avatar-input'),
  profileAvatarBtn: document.getElementById('profile-avatar-btn'),
  profileAvatarPlaceholder: document.getElementById('profile-avatar-placeholder'),
  profileAvatarPreview: document.getElementById('profile-avatar-preview'),
  profileAvatarSelectBtn: document.getElementById('profile-avatar-select-btn'),
  profileAvatarRemoveBtn: document.getElementById('profile-avatar-remove-btn'),
  profileNicknameInput: document.getElementById('profile-nickname-input'),
  profileFeedback: document.getElementById('profile-feedback'),
  profileSaveNoPhotoBtn: document.getElementById('profile-save-no-photo-btn'),
  profileSaveBtn: document.getElementById('profile-save-btn'),
  profileSecondaryBtn: document.getElementById('profile-secondary-btn'),
  scoreTipModal: document.getElementById('score-tip-modal'),
  scoreTipText: document.getElementById('score-tip-text'),
  scoreTipExample: document.getElementById('score-tip-example'),
  scoreTipDontShow: document.getElementById('score-tip-dont-show'),
  scoreTipStartBtn: document.getElementById('score-tip-start-btn'),
  photoLightbox: document.getElementById('photo-lightbox'),
  photoLightboxImg: document.getElementById('photo-lightbox-img'),
  photoLightboxClose: document.getElementById('photo-lightbox-close'),
  photoLightboxAttr: document.getElementById('photo-lightbox-attr'),
};

let activeConfig = loadSavedConfig();
let pendingConfig = { ...activeConfig };
const game = new ModeGameState(activeConfig);

const HINT_TOAST_DURATION_MS = 3000;
let isIntroOpen = false;
let isLightboxOpen = false;
let isLeaderboardOpen = false;
let isProfileOpen = false;
let isScoreTipOpen = false;
let isMapReady = false;
let hasStartedInitialGame = false;
let hasSkippedProfileInSession = false;
let pendingStartAfterMapInit = false;
let scoreTipTargetConfig = null;
let scoreTipGroupKey = null;
let hintToastTimer = null;
let photoReservePool = [];
let questionLoadSeq = 0;

let resultSubmitted = false;
let resultSubmittedNickname = null;
let resultSubmittedScore = null;
let resultLbFetchSeq = 0;
let resultPendingAvatar = null; // { blob, type, ext, objectUrl }
let resultExistingAvatar = null; // localStorage에서 복원된 filename (UUID.webp|jpg)
let lbModalConfig = { ...activeConfig };
let lbModalFetchSeq = 0;

let profileModalContext = 'start'; // 'start' | 'intro-edit' | 'leaderboard-edit'
let profileStartTargetConfig = null;
let profilePendingAvatar = null; // { blob, type, ext, objectUrl }
let profileExistingAvatar = null;
let profileNickTouched = false;
let profileSaving = false;

function isUsMap(cfg = activeConfig) {
  return cfg.map === MAP_TYPES.US;
}

function isPhotoScene(cfg = activeConfig) {
  return getActivePhoto(cfg) === PHOTO_TYPES.LANDMARK;
}

function activeMap() {
  return isUsMap() ? usMap : worldMap;
}

function syncHeaderCombo() {
  const desktopLabel = formatHeaderComboDesktop(activeConfig);
  const mobileLabel = formatHeaderComboMobile(activeConfig);
  if (els.comboTextDesktop) els.comboTextDesktop.textContent = desktopLabel;
  if (els.comboTextMobile) els.comboTextMobile.textContent = mobileLabel;
  if (els.modeComboBtn) {
    els.modeComboBtn.setAttribute('aria-label', `${desktopLabel} · 모드 및 난이도 바꾸기`);
  }
}

function syncSceneContainers() {
  const showPhoto = isPhotoScene();
  els.sceneContainer.hidden = showPhoto;
  els.photoContainer.hidden = !showPhoto;
}

function syncMapContainers() {
  const showUs = isUsMap();
  els.mapContainer.hidden = showUs;
  if (els.usMapContainer) {
    els.usMapContainer.hidden = !showUs;
  }

  worldMap.setEnabled(false);
  usMap.setEnabled(false);

  const fillMode = mapFillModeForConfig(activeConfig);
  if (showUs) {
    if (typeof usMap.setFillMode === 'function') usMap.setFillMode(fillMode);
  } else if (typeof worldMap.setFillMode === 'function') {
    worldMap.setFillMode(fillMode);
  }

  const currentMap = activeMap();
  if (typeof currentMap.refreshSize === 'function') {
    currentMap.refreshSize();
    requestAnimationFrame(() => currentMap.refreshSize());
  }
}

function syncModeUiCopy() {
  const us = isUsMap();

  if (els.guessRule) {
    els.guessRule.textContent = ruleSummaryForConfig(activeConfig);
  }
  if (els.guessEmpty) {
    els.guessEmpty.textContent = emptyGuessHintForConfig(activeConfig);
  }

  if (els.legendFarLabel) {
    if (us) {
      els.legendFarLabel.textContent = '2,000km+';
      els.legendFarLabel.title = '2,000km ≈ 뉴욕–텍사스 중부 정도 거리';
    } else {
      els.legendFarLabel.textContent = '7,000km+';
      els.legendFarLabel.title = '7,000km ≈ 서울–두바이(약 6,800km)보다 조금 더 먼 거리';
    }
  }

  if (els.mapLegendTicks) {
    const ticks = us
      ? [
          { km: 1500, label: '1,500' },
          { km: 500, label: '500' },
          { km: 150, label: '150' },
        ]
      : [
          { km: 5000, label: '5,000' },
          { km: 1500, label: '1,500' },
          { km: 300, label: '300' },
        ];
    els.mapLegendTicks.innerHTML = '';
    for (const t of ticks) {
      const span = document.createElement('span');
      span.className = 'legend-tick';
      span.dataset.km = String(t.km);
      const pct =
        (us ? colorIntensityForUsDistance(t.km) : colorIntensityForDistance(t.km)) * 100;
      span.style.left = `${pct.toFixed(2)}%`;
      span.textContent = t.label;
      els.mapLegendTicks.appendChild(span);
    }
  }
}

const sceneViewer = new SceneViewer(els.sceneContainer, {
  onModeChange: () => {
    if (isPhotoScene()) return;
    syncHeaderCombo();
  },
});

const photoSceneViewer = new PhotoSceneViewer(els.photoContainer, {
  onModeChange: () => {
    if (!isPhotoScene()) return;
    syncHeaderCombo();
  },
  onLightboxChange: (open) => {
    isLightboxOpen = open;
    syncMapEnabled();
  },
  lightboxEl: els.photoLightbox,
  lightboxImgEl: els.photoLightboxImg,
  lightboxCloseEl: els.photoLightboxClose,
  lightboxAttrEl: els.photoLightboxAttr,
});

const worldMap = new WorldMap(els.mapContainer, {
  onGuess: handleMapGuess,
});

const usMap = new UsMap(els.usMapContainer, {
  onGuess: handleMapGuess,
});

function isGameInProgress() {
  return (
    hasStartedInitialGame &&
    (game.guesses.length > 0 || game.history.length > 0) &&
    !game.gameOver
  );
}

function hideHintToast() {
  if (hintToastTimer !== null) {
    clearTimeout(hintToastTimer);
    hintToastTimer = null;
  }
  if (els.hintToast) {
    els.hintToast.hidden = true;
  }
}

function showHintToast(hintText, { plain = false } = {}) {
  if (!els.hintToast || !els.hintToastBody || !hintText) return;
  if (!hasHintForConfig(activeConfig)) return;
  hideHintToast();

  els.hintToastBody.textContent = '';
  const strong = document.createElement('strong');
  strong.textContent = hintText;

  if (isUsMap() || plain) {
    els.hintToastBody.appendChild(strong);
  } else {
    els.hintToastBody.append(
      document.createTextNode('이곳은 '),
      strong,
      document.createTextNode('에 있습니다.')
    );
  }

  els.hintToast.hidden = false;
  hintToastTimer = window.setTimeout(() => {
    hideHintToast();
  }, HINT_TOAST_DURATION_MS);
}

function syncMapEnabled() {
  const canInteract =
    game.canGuess &&
    !isIntroOpen &&
    !isLightboxOpen &&
    !isLeaderboardOpen &&
    !isProfileOpen &&
    !isScoreTipOpen;
  worldMap.setEnabled(!isUsMap() && canInteract);
  usMap.setEnabled(isUsMap() && canInteract);
}

function setIntroRulesExpanded(expanded) {
  if (!els.introRulesSection || !els.introRulesToggle) return;
  els.introRulesSection.hidden = !expanded;
  els.introRulesToggle.setAttribute('aria-expanded', expanded ? 'true' : 'false');
  els.introRulesToggle.textContent = expanded ? '게임 방법 접기 ▴' : '게임 방법 보기 ▾';
  if (els.introEyebrow) {
    els.introEyebrow.textContent = expanded ? '게임 방법' : '모드 선택';
  }
}

function syncChooserUi() {
  const isUs = pendingConfig.map === MAP_TYPES.US;

  for (const btn of els.mapChoiceBtns) {
    const selected = btn.dataset.mapChoice === pendingConfig.map;
    btn.classList.toggle('is-selected', selected);
    btn.setAttribute('aria-pressed', selected ? 'true' : 'false');
  }

  if (els.introPhotoGroup) {
    els.introPhotoGroup.hidden = false;
  }
  const currentPhoto = getActivePhoto(pendingConfig);
  for (const btn of els.photoChoiceBtns) {
    const selected = btn.dataset.photoChoice === currentPhoto;
    btn.classList.toggle('is-selected', selected);
    btn.setAttribute('aria-pressed', selected ? 'true' : 'false');
  }
  if (els.photoLandmarkDesc) {
    els.photoLandmarkDesc.textContent = isUs
      ? '미국 48개 주 명소의 실제 사진'
      : '전 세계 명소의 실제 사진';
  }

  if (els.introDiffLabel) {
    els.introDiffLabel.textContent = '3. 난이도';
  }
  if (els.introDiffGrid) {
    els.introDiffGrid.classList.toggle('chooser-grid-2', isUs);
    els.introDiffGrid.classList.toggle('chooser-grid-3', !isUs);
  }
  const diffHardDesc = document.querySelector('[data-diff-desc="hard"]');
  if (diffHardDesc) {
    diffHardDesc.textContent = isUs ? '100km 이내면 만점' : '300km 이내면 만점';
  }
  if (els.diffNormalDesc) {
    els.diffNormalDesc.textContent = isUs
      ? '주 맞히기 · 정확한 위치에 가까울수록 고득점'
      : '나라 맞히기 · 정확한 위치에 가까울수록 고득점';
  }

  const currentDiff = getActiveDifficulty(pendingConfig);
  for (const btn of els.diffChoiceBtns) {
    const diff = btn.dataset.diffChoice;
    if (diff === DIFFICULTIES.EASY) {
      btn.hidden = isUs;
    }
    const selected = diff === currentDiff;
    btn.classList.toggle('is-selected', selected);
    btn.setAttribute('aria-pressed', selected ? 'true' : 'false');
  }

  if (!hasStartedInitialGame || game.gameOver) {
    els.introStartBtn.textContent = '시작하기';
  } else if (isGameInProgress()) {
    els.introStartBtn.textContent = isSameActiveCombination(pendingConfig, activeConfig)
      ? '계속하기'
      : '새 모드로 시작';
  } else {
    els.introStartBtn.textContent = '시작하기';
  }
}

function openIntro({ showRules = true } = {}) {
  pendingConfig = { ...activeConfig };
  setIntroRulesExpanded(showRules);
  syncChooserUi();
  syncIntroProfileRow();
  isIntroOpen = true;
  els.introModal.hidden = false;
  syncMapEnabled();
  els.introStartBtn.focus();
}

function applyConfigAndStart(nextConfig) {
  if (typeof sceneViewer.clear === 'function') sceneViewer.clear();
  photoSceneViewer.clear();
  worldMap.resetQuestion();
  usMap.resetQuestion();

  activeConfig = { ...nextConfig };
  pendingConfig = { ...activeConfig };
  saveConfig(activeConfig);
  syncHeaderCombo();
  syncSceneContainers();
  syncMapContainers();
  syncModeUiCopy();
  syncChooserUi();

  if (isMapReady) {
    startNewGame();
  } else {
    pendingStartAfterMapInit = true;
  }
}

const SCORE_TIP_DISMISS_PREFIX = 'glowmap.scoreTipDismissed.';

function scoreTipInfoForConfig(cfg) {
  const diff = getActiveDifficulty(cfg);
  if (diff === DIFFICULTIES.HARD) return null;
  if (cfg.map === MAP_TYPES.US) {
    return {
      groupKey: 'us-normal',
      body: '정답 주를 맞혀도 끝이 아니에요! 사진 속 실제 위치에 가까이 찍을수록 정확도 보너스(최대 1,000점)가 더 붙어요. 빨리 맞힐수록 기본 점수도 높아요.',
      example: '예) 1번째에 정답 + 100km 차이 → 4,000 + 607 = 4,607점',
    };
  }
  if (diff === DIFFICULTIES.EASY) {
    return {
      groupKey: 'world-easy',
      body: '정답 대륙을 맞혀도 끝이 아니에요! 사진 속 실제 위치에 가까이 찍을수록 정확도 보너스(최대 1,000점)가 더 붙어요. 빨리 맞힐수록 기본 점수도 높아요.',
      example: '예) 1번째에 정답 + 500km 차이 → 4,000 + 717 = 4,717점',
    };
  }
  return {
    groupKey: 'world-normal',
    body: '정답 나라를 맞혀도 끝이 아니에요! 사진 속 실제 위치에 가까이 찍을수록 정확도 보너스(최대 1,000점)가 더 붙어요. 빨리 맞힐수록 기본 점수도 높아요.',
    example: '예) 1번째에 정답 + 200km 차이 → 4,000 + 670 = 4,670점',
  };
}

function isScoreTipDismissed(groupKey) {
  try {
    return window.localStorage.getItem(`${SCORE_TIP_DISMISS_PREFIX}${groupKey}`) === '1';
  } catch (_err) {
    return false;
  }
}

function setScoreTipDismissed(groupKey) {
  try {
    window.localStorage.setItem(`${SCORE_TIP_DISMISS_PREFIX}${groupKey}`, '1');
  } catch (_err) {
    // 저장소 접근 제한 환경에서는 무시합니다.
  }
}

function proceedToStartGame(targetConfig) {
  const tipInfo = scoreTipInfoForConfig(targetConfig);
  if (tipInfo && els.scoreTipModal && !isScoreTipDismissed(tipInfo.groupKey)) {
    scoreTipTargetConfig = { ...targetConfig };
    scoreTipGroupKey = tipInfo.groupKey;
    if (els.scoreTipText) els.scoreTipText.textContent = tipInfo.body;
    if (els.scoreTipExample) els.scoreTipExample.textContent = tipInfo.example;
    if (els.scoreTipDontShow) els.scoreTipDontShow.checked = false;
    isScoreTipOpen = true;
    els.scoreTipModal.hidden = false;
    syncMapEnabled();
    if (els.scoreTipStartBtn) els.scoreTipStartBtn.focus();
    return;
  }
  applyConfigAndStart(targetConfig);
}

function confirmScoreTipAndStart() {
  if (!isScoreTipOpen) return;
  if (els.scoreTipDontShow?.checked && scoreTipGroupKey) {
    setScoreTipDismissed(scoreTipGroupKey);
  }
  const targetCfg = scoreTipTargetConfig || { ...activeConfig };
  isScoreTipOpen = false;
  scoreTipTargetConfig = null;
  scoreTipGroupKey = null;
  if (els.scoreTipModal) els.scoreTipModal.hidden = true;
  applyConfigAndStart(targetCfg);
}

function closeIntro({ applyPending = true } = {}) {
  if (!isIntroOpen) return;
  isIntroOpen = false;
  els.introModal.hidden = true;
  markIntroSeen();

  const shouldStartFresh =
    !hasStartedInitialGame ||
    (applyPending &&
      (!isSameActiveCombination(pendingConfig, activeConfig) || game.gameOver));

  if (shouldStartFresh) {
    const targetConfig = applyPending ? { ...pendingConfig } : { ...activeConfig };
    const savedNick = loadSavedNickname().trim();
    if (!savedNick && !hasSkippedProfileInSession && applyPending) {
      openProfileModal('start', { targetConfig });
      return;
    }
    proceedToStartGame(targetConfig);
    return;
  }

  pendingConfig = { ...activeConfig };
  syncMapEnabled();
}

function isTouchInput() {
  return (
    (typeof window.matchMedia === 'function' &&
      window.matchMedia('(pointer: coarse)').matches) ||
    navigator.maxTouchPoints > 0
  );
}

function readyMapHintText() {
  const diff = getActiveDifficulty(activeConfig);
  if (isUsMap()) {
    if (diff === DIFFICULTIES.NORMAL) {
      return isTouchInput()
        ? '주를 탭해서 추측 · 두 손가락으로 확대'
        : '주를 클릭해서 추측 · 드래그·두 손가락으로 이동 · 핀치·휠로 확대';
    }
    return isTouchInput()
      ? '위치를 탭해서 추측 · 두 손가락으로 확대'
      : '위치를 클릭해서 추측 · 드래그·두 손가락으로 이동 · 핀치·휠로 확대';
  }
  return isTouchInput()
    ? '탭해서 추측 · 두 손가락으로 확대'
    : '클릭해서 추측 · 드래그·두 손가락으로 이동 · 핀치·휠로 확대';
}

function formatNumber(n) {
  return Math.round(n).toLocaleString('ko-KR');
}

function updateHud() {
  els.hudQuestion.textContent = `${game.currentQuestionNumber} / ${TOTAL_QUESTIONS}`;
  els.hudTries.textContent = `${game.remainingTries} / ${MAX_TRIES}`;
  els.hudBest.textContent = formatNumber(game.currentBestScore);
  els.hudTotal.textContent = formatNumber(game.totalScore);
}

function factHintAfterTries() {
  return isUsMap() ? US_FACT_HINT_AFTER_TRIES : WORLD_FACT_HINT_AFTER_TRIES;
}

function activeFactHint() {
  if (!hasHintForConfig(activeConfig)) return null;
  const guesses = Array.isArray(game.guesses) ? game.guesses.length : 0;
  if (guesses < factHintAfterTries()) return null;
  const loc = game.currentLocation;
  if (!loc) return null;
  return isUsMap() ? usFactHintFor(loc.state) : worldFactHintFor(loc.country);
}

function updateHintBanner() {
  if (!hasHintForConfig(activeConfig)) {
    els.continentHint.hidden = true;
    return;
  }

  const hint = game.activeHint;
  if (hint) {
    els.continentHint.hidden = false;
    els.continentHint.className = 'continent-hint is-revealed';
    const base = isUsMap() ? `💡 힌트: ${hint}` : `💡 힌트: 이곳은 ${hint}에 있습니다.`;
    const fact = activeFactHint();
    if (fact) {
      els.continentHint.textContent = `💡 힌트: ${hint} · ${fact}`;
    } else if (!game.questionOver) {
      els.continentHint.textContent = `${base} (${factHintAfterTries()}번 추측 후 추가 힌트)`;
    } else {
      els.continentHint.textContent = base;
    }
  } else if (game.questionOver) {
    els.continentHint.hidden = true;
  } else {
    els.continentHint.hidden = false;
    els.continentHint.className = 'continent-hint is-pending';
    els.continentHint.textContent = isUsMap()
      ? '2번 추측 후 지역 힌트가 공개됩니다.'
      : '2번 추측 후 대륙 힌트가 공개됩니다.';
  }
}

function renderGuessList() {
  els.guessList.innerHTML = '';

  if (game.guesses.length === 0) {
    els.guessEmpty.hidden = false;
    return;
  }

  els.guessEmpty.hidden = true;
  const best = game.bestGuess;
  const us = isUsMap();
  const diff = getActiveDifficulty(activeConfig);

  for (const item of game.guesses) {
    const li = document.createElement('li');
    li.className = 'guess-item';
    if (best && item.tryNumber === best.tryNumber) {
      li.classList.add('is-best');
    }

    const badge = document.createElement('span');
    badge.className = 'guess-try-badge';
    badge.style.backgroundColor = item.color;
    badge.style.color = contrastTextColor(item.color);
    badge.textContent = String(item.tryNumber);

    const dist = document.createElement('span');
    dist.className = 'guess-distance';

    const score = document.createElement('span');
    score.className = 'guess-score';
    score.textContent = `${formatNumber(item.score)}점`;

    if (us) {
      const labelPlace = item.stateKo || '바다';
      dist.textContent = item.hitPerfect
        ? diff === DIFFICULTIES.HARD
          ? `${labelPlace} · ${formatNumber(item.km)} km · 만점!`
          : `${labelPlace} · 정답! · ${formatNumber(item.baseScore)} + 정확도 ${formatNumber(item.accuracyBonus)}`
        : `${labelPlace} · ${formatNumber(item.km)} km`;
      const spacer = document.createElement('span');
      spacer.className = 'guess-country';
      spacer.textContent = '';
      li.append(badge, dist, spacer, score);
    } else if (diff === DIFFICULTIES.EASY) {
      const labelCont = item.continent || '바다';
      dist.textContent = item.hitPerfect
        ? `${labelCont} · 정답! · ${formatNumber(item.baseScore)} + 정확도 ${formatNumber(item.accuracyBonus)}`
        : `${labelCont} · ${formatNumber(item.km)} km`;
      const spacer = document.createElement('span');
      spacer.className = 'guess-country';
      spacer.textContent = '';
      li.append(badge, dist, spacer, score);
    } else if (diff === DIFFICULTIES.NORMAL) {
      const labelCountry = item.countryKo || '바다';
      dist.textContent = item.hitPerfect
        ? `${labelCountry} · 정답! · ${formatNumber(item.baseScore)} + 정확도 ${formatNumber(item.accuracyBonus)}`
        : `${labelCountry} · ${formatNumber(item.km)} km`;
      const spacer = document.createElement('span');
      spacer.className = 'guess-country';
      spacer.textContent = '';
      li.append(badge, dist, spacer, score);
    } else {
      dist.textContent = `${formatNumber(item.km)} km`;
      const countrySpan = document.createElement('span');
      countrySpan.className = 'guess-country';
      countrySpan.textContent = item.countryKo || '바다';
      li.append(badge, dist, countrySpan, score);
    }

    if (best && item.tryNumber === best.tryNumber) {
      const bestTag = document.createElement('span');
      bestTag.className = 'best-tag';
      bestTag.textContent = item.hitPerfect ? (diff === DIFFICULTIES.HARD ? '만점' : '정답') : '최고';
      li.appendChild(bestTag);
    }

    els.guessList.appendChild(li);
  }
}

function showRevealBanner(summary, isLastQuestion) {
  const {
    location,
    bestKm,
    score,
    hitPerfect,
    difficulty,
    correctGuess,
    correctTryNumber,
    baseScore,
    accuracyBonus,
  } = summary;
  const us = isUsMap();
  const isAttemptMode = difficulty !== DIFFICULTIES.HARD;

  els.revealTitle.textContent = us
    ? `${location.name} (${location.stateKo})`
    : `${location.name} (${location.country})`;

  if (hitPerfect && isAttemptMode && correctGuess) {
    const tryNum = correctTryNumber || correctGuess.tryNumber;
    const exactKm = formatNumber(correctGuess.km);
    els.revealMeta.textContent = `${tryNum}번째에 정답! 기본 ${formatNumber(baseScore)}점 + 정확도 ${formatNumber(accuracyBonus)}점 (실제 위치까지 ${exactKm} km)`;
  } else if (hitPerfect) {
    els.revealMeta.textContent = `${us ? 100 : 300}km 이내 만점! 최단 거리 ${formatNumber(bestKm)} km · 획득 점수 ${formatNumber(score)}점`;
  } else {
    els.revealMeta.textContent = `최단 거리 ${formatNumber(bestKm)} km · 획득 점수 ${formatNumber(score)}점`;
  }

  if (els.revealSourceLink) {
    if (isPhotoScene() && location.sourceUrl) {
      els.revealSourceLink.href = location.sourceUrl;
      els.revealSourceLink.textContent = us ? '사진 출처 보기 ↗' : 'Wikimedia Commons ↗';
      els.revealSourceLink.hidden = false;
    } else {
      els.revealSourceLink.hidden = true;
      els.revealSourceLink.removeAttribute('href');
    }
  }

  els.revealNextBtn.textContent = isLastQuestion ? '결과 보기' : '다음 문제';
  els.revealBanner.hidden = false;
}

function clearPendingAvatarBlob() {
  if (resultPendingAvatar?.objectUrl) {
    URL.revokeObjectURL(resultPendingAvatar.objectUrl);
  }
  resultPendingAvatar = null;
}

function syncResultAvatarPickerUi() {
  const nick = els.resultNicknameInput ? els.resultNicknameInput.value : '';
  const ph = avatarPlaceholderForNickname(nick);
  if (els.resultAvatarPlaceholder) {
    els.resultAvatarPlaceholder.textContent = ph.label;
    els.resultAvatarPlaceholder.style.backgroundColor = ph.bg;
  }

  const previewUrl = resultPendingAvatar?.objectUrl || avatarPublicUrl(resultExistingAvatar);
  if (els.resultAvatarPreview) {
    if (previewUrl) {
      els.resultAvatarPreview.src = previewUrl;
      els.resultAvatarPreview.hidden = false;
    } else {
      els.resultAvatarPreview.hidden = true;
      els.resultAvatarPreview.removeAttribute('src');
    }
  }
  if (els.resultAvatarRemove) {
    els.resultAvatarRemove.hidden = !previewUrl;
    els.resultAvatarRemove.disabled = resultSubmitted;
  }
}

function buildAvatarElement(nickname, avatarFilename) {
  const wrap = document.createElement('span');
  wrap.className = 'rank-avatar-wrap';

  const phInfo = avatarPlaceholderForNickname(nickname);
  const ph = document.createElement('span');
  ph.className = 'avatar-placeholder';
  ph.style.backgroundColor = phInfo.bg;
  ph.textContent = phInfo.label;
  wrap.appendChild(ph);

  const safeUrl = avatarPublicUrl(avatarFilename);
  if (safeUrl) {
    const img = document.createElement('img');
    img.className = 'rank-avatar-thumb';
    img.width = 28;
    img.height = 28;
    img.alt = '';
    img.loading = 'lazy';
    img.referrerPolicy = 'no-referrer';
    img.src = safeUrl;
    img.addEventListener('error', () => {
      img.remove();
      if (avatarFilename && loadSavedAvatar() === avatarFilename) {
        clearSavedAvatar();
      }
    });
    wrap.appendChild(img);
  }

  return wrap;
}

function renderLeaderboardRows(tbodyEl, rows, highlightNickname = null) {
  if (!tbodyEl) return false;
  tbodyEl.textContent = '';
  let highlighted = false;

  rows.forEach((row, idx) => {
    const tr = document.createElement('tr');
    const nick = typeof row.nickname === 'string' ? row.nickname : '';
    if (highlightNickname && nick === highlightNickname) {
      tr.classList.add('is-me');
      highlighted = true;
    }

    const tdRank = document.createElement('td');
    tdRank.className = 'col-rank';
    tdRank.textContent = `${idx + 1}위`;

    const tdNick = document.createElement('td');
    tdNick.className = 'col-nick';
    const nickCell = document.createElement('div');
    nickCell.className = 'rank-nick-cell';
    nickCell.appendChild(buildAvatarElement(nick, row.avatar));
    const nickSpan = document.createElement('span');
    nickSpan.className = 'rank-nick-text';
    nickSpan.textContent = nick;
    nickCell.appendChild(nickSpan);
    tdNick.appendChild(nickCell);

    const tdScore = document.createElement('td');
    tdScore.className = 'col-lb-score';
    tdScore.textContent = `${formatNumber(row.score)}점`;

    const tdDate = document.createElement('td');
    tdDate.className = 'col-date';
    tdDate.textContent = formatRankDate(row.created_at);

    tr.append(tdRank, tdNick, tdScore, tdDate);
    tbodyEl.appendChild(tr);
  });

  return highlighted;
}

function setResultSubmitFeedback(message, kind = 'error', { showNoPhotoFallback = false } = {}) {
  if (els.resultSubmitNoPhotoBtn) {
    els.resultSubmitNoPhotoBtn.hidden = !showNoPhotoFallback;
  }
  if (!els.resultSubmitFeedback) return;
  if (!message) {
    els.resultSubmitFeedback.hidden = true;
    els.resultSubmitFeedback.textContent = '';
    els.resultSubmitFeedback.className = 'rank-feedback';
    return;
  }
  els.resultSubmitFeedback.hidden = false;
  els.resultSubmitFeedback.textContent = message;
  els.resultSubmitFeedback.className =
    kind === 'success'
      ? 'rank-feedback is-success'
      : kind === 'info'
        ? 'rank-feedback'
        : 'rank-feedback is-error';
}

async function refreshResultLeaderboard({ highlightNickname = null, myScore = null } = {}) {
  const seq = ++resultLbFetchSeq;
  const modeKey = modeKeyForConfig(activeConfig);
  if (els.resultLbTitle) {
    els.resultLbTitle.textContent = `${formatHeaderComboDesktop(activeConfig)} 랭킹 TOP 10`;
  }
  if (els.resultLbStatus) {
    els.resultLbStatus.hidden = false;
    els.resultLbStatus.className = 'rank-status';
    els.resultLbStatus.textContent = '불러오는 중…';
  }
  if (els.resultLbTable) els.resultLbTable.hidden = true;
  if (els.resultMyRank) els.resultMyRank.hidden = true;

  try {
    const rows = await fetchTop(modeKey, 10);
    if (seq !== resultLbFetchSeq) return;

    if (rows.length === 0) {
      if (els.resultLbStatus) {
        els.resultLbStatus.hidden = false;
        els.resultLbStatus.className = 'rank-status';
        els.resultLbStatus.textContent = '아직 기록이 없어요. 첫 번째 주인공이 되어 보세요!';
      }
      if (els.resultLbTable) els.resultLbTable.hidden = true;
    } else {
      const isInTop = renderLeaderboardRows(els.resultLbRows, rows, highlightNickname);
      if (els.resultLbStatus) els.resultLbStatus.hidden = true;
      if (els.resultLbTable) els.resultLbTable.hidden = false;

      if (highlightNickname && !isInTop && Number.isFinite(myScore)) {
        try {
          const rank = await fetchRank(modeKey, myScore);
          if (seq !== resultLbFetchSeq) return;
          if (els.resultMyRank) {
            els.resultMyRank.textContent = `내 순위: ${formatNumber(rank)}위 · ${formatNumber(myScore)}점`;
            els.resultMyRank.hidden = false;
          }
        } catch (_rankErr) {
          // 순위 조회 실패 시 TOP 10 표는 유지합니다.
        }
      }
    }
  } catch (err) {
    if (seq !== resultLbFetchSeq) return;
    if (els.resultLbStatus) {
      els.resultLbStatus.hidden = false;
      els.resultLbStatus.className = 'rank-status is-error';
      els.resultLbStatus.textContent = err?.message || LEADERBOARD_ERRORS.NETWORK;
    }
    if (els.resultLbTable) els.resultLbTable.hidden = true;
  }
}

function showFinalResults() {
  const us = isUsMap();
  const diff = getActiveDifficulty(activeConfig);
  if (els.resultModeBadge) {
    els.resultModeBadge.textContent = `${formatHeaderComboDesktop(activeConfig)} · 5문제 완료`;
  }
  els.resultTotalScore.textContent = formatNumber(game.totalScore);
  els.resultMaxScore.textContent = `/ ${formatNumber(MAX_TOTAL_SCORE)}`;
  els.resultRows.textContent = '';

  for (const item of game.history) {
    const tr = document.createElement('tr');

    const tdNum = document.createElement('td');
    tdNum.className = 'col-num';
    tdNum.textContent = String(item.questionNumber);

    const tdPlace = document.createElement('td');
    tdPlace.className = 'col-place';
    const nameDiv = document.createElement('div');
    nameDiv.className = 'place-name';
    nameDiv.textContent = item.location.name;
    const countryDiv = document.createElement('div');
    countryDiv.className = 'place-country';
    countryDiv.textContent = us ? item.location.stateKo : item.location.country;
    tdPlace.append(nameDiv, countryDiv);

    const tdDist = document.createElement('td');
    tdDist.className = 'col-dist';
    const isAttemptWin = item.hitPerfect && diff !== DIFFICULTIES.HARD;
    const tryNum = item.correctTryNumber || item.correctGuess?.tryNumber;
    tdDist.textContent =
      isAttemptWin && tryNum
        ? `정답 (${tryNum}번째)`
        : `${formatNumber(item.bestKm)} km`;

    const tdScore = document.createElement('td');
    tdScore.className = 'col-score';
    tdScore.textContent = `${formatNumber(item.score)}점`;

    tr.append(tdNum, tdPlace, tdDist, tdScore);
    els.resultRows.appendChild(tr);
  }

  resultSubmitted = false;
  resultSubmittedNickname = null;
  resultSubmittedScore = null;
  clearPendingAvatarBlob();
  resultExistingAvatar = loadSavedAvatar();
  if (els.resultAvatarInput) {
    els.resultAvatarInput.value = '';
  }
  if (els.resultAvatarBtn) {
    els.resultAvatarBtn.disabled = false;
  }
  if (els.resultNicknameInput) {
    els.resultNicknameInput.disabled = false;
    els.resultNicknameInput.value = loadSavedNickname();
  }
  if (els.resultSubmitBtn) {
    els.resultSubmitBtn.disabled = false;
    els.resultSubmitBtn.textContent = '등록';
  }
  syncResultAvatarPickerUi();
  setResultSubmitFeedback('');

  els.resultModal.hidden = false;

  // 저장된 프로필(유효한 닉네임)이 있으면 결과 화면이 뜨는 즉시 자동으로 랭킹에 등록합니다.
  const autoNick = loadSavedNickname().trim();
  if (autoNick && validateNickname(autoNick).ok) {
    performResultRankSubmit({ auto: true });
  } else {
    refreshResultLeaderboard();
  }
}

function syncLeaderboardModalPickers() {
  const isUs = lbModalConfig.map === MAP_TYPES.US;
  for (const btn of els.lbMapBtns) {
    const selected = btn.dataset.lbMap === lbModalConfig.map;
    btn.classList.toggle('is-selected', selected);
    btn.setAttribute('aria-pressed', selected ? 'true' : 'false');
  }
  const photo = getActivePhoto(lbModalConfig);
  for (const btn of els.lbPhotoBtns) {
    const selected = btn.dataset.lbPhoto === photo;
    btn.classList.toggle('is-selected', selected);
    btn.setAttribute('aria-pressed', selected ? 'true' : 'false');
  }
  const diff = getActiveDifficulty(lbModalConfig);
  for (const btn of els.lbDiffBtns) {
    const d = btn.dataset.lbDiff;
    if (d === DIFFICULTIES.EASY) {
      btn.hidden = isUs;
    }
    const selected = d === diff;
    btn.classList.toggle('is-selected', selected);
    btn.setAttribute('aria-pressed', selected ? 'true' : 'false');
  }
  if (els.lbModalBoardTitle) {
    els.lbModalBoardTitle.textContent = `${formatHeaderComboDesktop(lbModalConfig)} 랭킹 TOP 10`;
  }
}

async function refreshLeaderboardModal() {
  const seq = ++lbModalFetchSeq;
  const modeKey = modeKeyForConfig(lbModalConfig);
  if (els.lbModalStatus) {
    els.lbModalStatus.hidden = false;
    els.lbModalStatus.className = 'rank-status';
    els.lbModalStatus.textContent = '불러오는 중…';
  }
  if (els.lbModalTable) els.lbModalTable.hidden = true;

  try {
    const rows = await fetchTop(modeKey, 10);
    if (seq !== lbModalFetchSeq) return;
    if (rows.length === 0) {
      if (els.lbModalStatus) {
        els.lbModalStatus.hidden = false;
        els.lbModalStatus.className = 'rank-status';
        els.lbModalStatus.textContent = '아직 기록이 없어요. 첫 번째 주인공이 되어 보세요!';
      }
      if (els.lbModalTable) els.lbModalTable.hidden = true;
    } else {
      const savedNick = loadSavedNickname().trim() || null;
      renderLeaderboardRows(els.lbModalRows, rows, savedNick);
      if (els.lbModalStatus) els.lbModalStatus.hidden = true;
      if (els.lbModalTable) els.lbModalTable.hidden = false;
    }
  } catch (err) {
    if (seq !== lbModalFetchSeq) return;
    if (els.lbModalStatus) {
      els.lbModalStatus.hidden = false;
      els.lbModalStatus.className = 'rank-status is-error';
      els.lbModalStatus.textContent = err?.message || LEADERBOARD_ERRORS.NETWORK;
    }
    if (els.lbModalTable) els.lbModalTable.hidden = true;
  }
}

function syncIntroProfileRow() {
  if (!els.introProfileRow) return;
  const savedNick = loadSavedNickname().trim();
  if (!savedNick) {
    els.introProfileRow.hidden = true;
    return;
  }
  const savedAvatar = loadSavedAvatar();
  if (els.introProfileAvatarSlot) {
    els.introProfileAvatarSlot.textContent = '';
    els.introProfileAvatarSlot.appendChild(buildAvatarElement(savedNick, savedAvatar));
  }
  if (els.introProfileNickname) {
    els.introProfileNickname.textContent = savedNick;
  }
  els.introProfileRow.hidden = false;
}

function syncLeaderboardProfileBar() {
  const savedNick = loadSavedNickname().trim();
  const savedAvatar = loadSavedAvatar();
  if (els.lbProfileAvatarSlot) {
    els.lbProfileAvatarSlot.textContent = '';
    els.lbProfileAvatarSlot.appendChild(buildAvatarElement(savedNick, savedAvatar));
  }
  if (els.lbProfileNickname) {
    els.lbProfileNickname.textContent = savedNick || '미설정';
  }
}

function clearProfilePendingAvatarBlob() {
  if (profilePendingAvatar?.objectUrl) {
    URL.revokeObjectURL(profilePendingAvatar.objectUrl);
  }
  profilePendingAvatar = null;
}

function setProfileFeedback(message, kind = 'error', { showNoPhotoFallback = false } = {}) {
  if (els.profileSaveNoPhotoBtn) {
    els.profileSaveNoPhotoBtn.hidden = !showNoPhotoFallback;
    els.profileSaveNoPhotoBtn.textContent =
      profileModalContext === 'start' ? '사진 없이 시작' : '사진 없이 저장';
  }
  if (!els.profileFeedback) return;
  if (!message) {
    els.profileFeedback.hidden = true;
    els.profileFeedback.textContent = '';
    els.profileFeedback.className = 'rank-feedback';
    return;
  }
  els.profileFeedback.hidden = false;
  els.profileFeedback.textContent = message;
  els.profileFeedback.className =
    kind === 'success' ? 'rank-feedback is-success' : 'rank-feedback is-error';
}

function syncProfileModalUi({ showNickFeedback = profileNickTouched } = {}) {
  const rawNick = els.profileNicknameInput ? els.profileNicknameInput.value : '';
  const ph = avatarPlaceholderForNickname(rawNick);
  if (els.profileAvatarPlaceholder) {
    els.profileAvatarPlaceholder.textContent = ph.label;
    els.profileAvatarPlaceholder.style.backgroundColor = ph.bg;
  }

  const previewUrl =
    profilePendingAvatar?.objectUrl || avatarPublicUrl(profileExistingAvatar);
  if (els.profileAvatarPreview) {
    if (previewUrl) {
      els.profileAvatarPreview.src = previewUrl;
      els.profileAvatarPreview.hidden = false;
    } else {
      els.profileAvatarPreview.hidden = true;
      els.profileAvatarPreview.removeAttribute('src');
    }
  }
  if (els.profileAvatarRemoveBtn) {
    els.profileAvatarRemoveBtn.hidden = !previewUrl;
    els.profileAvatarRemoveBtn.disabled = profileSaving;
  }

  const check = validateNickname(rawNick);
  if (els.profileSaveBtn) {
    els.profileSaveBtn.disabled = profileSaving || !check.ok;
    if (!profileSaving) {
      els.profileSaveBtn.textContent =
        profileModalContext === 'start' ? '저장하고 시작' : '저장';
    }
  }
  if (els.profileSecondaryBtn) {
    els.profileSecondaryBtn.disabled = profileSaving;
    els.profileSecondaryBtn.textContent =
      profileModalContext === 'start' ? '나중에 하기' : '취소';
  }
  if (els.profileAvatarBtn) els.profileAvatarBtn.disabled = profileSaving;
  if (els.profileAvatarSelectBtn) els.profileAvatarSelectBtn.disabled = profileSaving;
  if (els.profileNicknameInput) els.profileNicknameInput.disabled = profileSaving;

  if (showNickFeedback && !profileSaving) {
    if (!check.ok) {
      setProfileFeedback(check.error, 'error');
    } else {
      setProfileFeedback('');
    }
  }
}

function openProfileModal(context, { targetConfig = null } = {}) {
  profileModalContext = context;
  profileStartTargetConfig = targetConfig ? { ...targetConfig } : null;
  profileSaving = false;
  profileNickTouched = false;
  clearProfilePendingAvatarBlob();
  profileExistingAvatar = loadSavedAvatar();

  if (els.profileAvatarInput) els.profileAvatarInput.value = '';
  if (els.profileNicknameInput) {
    els.profileNicknameInput.value = loadSavedNickname();
  }

  if (context === 'intro-edit' && els.introModal) {
    isIntroOpen = false;
    els.introModal.hidden = true;
  } else if (context === 'leaderboard-edit' && els.leaderboardModal) {
    isLeaderboardOpen = false;
    els.leaderboardModal.hidden = true;
  }

  setProfileFeedback('');
  isProfileOpen = true;
  if (els.profileModal) els.profileModal.hidden = false;
  syncProfileModalUi({ showNickFeedback: false });
  syncMapEnabled();
  if (els.profileNicknameInput) els.profileNicknameInput.focus();
}

function closeProfileModal({ returnToCaller = true } = {}) {
  if (!isProfileOpen) return;
  isProfileOpen = false;
  profileSaving = false;
  clearProfilePendingAvatarBlob();
  if (els.profileModal) els.profileModal.hidden = true;

  if (returnToCaller) {
    if (profileModalContext === 'intro-edit') {
      openIntro({ showRules: els.introRulesToggle?.getAttribute('aria-expanded') === 'true' });
      return;
    }
    if (profileModalContext === 'leaderboard-edit') {
      openLeaderboardModal();
      return;
    }
  }
  syncMapEnabled();
}

async function handleProfileSave({ skipPhoto = false } = {}) {
  if (profileSaving) return;
  const rawNick = els.profileNicknameInput ? els.profileNicknameInput.value : '';
  profileNickTouched = true;
  const check = validateNickname(rawNick);
  if (!check.ok) {
    syncProfileModalUi({ showNickFeedback: true });
    if (els.profileNicknameInput) els.profileNicknameInput.focus();
    return;
  }

  profileSaving = true;
  setProfileFeedback('');
  if (els.profileSaveBtn) {
    els.profileSaveBtn.disabled = true;
    els.profileSaveBtn.textContent = '저장 중…';
  }
  syncProfileModalUi({ showNickFeedback: false });

  try {
    const prepared = skipPhoto
      ? { nickname: check.value, avatar: null }
      : await prepareProfileForSave({
          nickname: check.value,
          pendingAvatar: profilePendingAvatar
            ? { blob: profilePendingAvatar.blob, type: profilePendingAvatar.type }
            : null,
          existingAvatar: profileExistingAvatar,
        });

    saveNickname(prepared.nickname);
    if (prepared.avatar) {
      saveAvatar(prepared.avatar);
    } else {
      clearSavedAvatar();
    }
    syncIntroProfileRow();
    syncLeaderboardProfileBar();

    const ctx = profileModalContext;
    const targetCfg = profileStartTargetConfig || { ...activeConfig };
    closeProfileModal({ returnToCaller: ctx !== 'start' });
    if (ctx === 'start') {
      proceedToStartGame(targetCfg);
    }
  } catch (err) {
    profileSaving = false;
    syncProfileModalUi({ showNickFeedback: false });
    const isUploadFail = err?.code === 'avatar_upload';
    setProfileFeedback(err?.message || LEADERBOARD_ERRORS.NETWORK, 'error', {
      showNoPhotoFallback: isUploadFail,
    });
  }
}

function openLeaderboardModal() {
  lbModalConfig = { ...activeConfig };
  syncLeaderboardProfileBar();
  syncLeaderboardModalPickers();
  isLeaderboardOpen = true;
  if (els.leaderboardModal) els.leaderboardModal.hidden = false;
  syncMapEnabled();
  refreshLeaderboardModal();
}

function closeLeaderboardModal() {
  if (!isLeaderboardOpen) return;
  isLeaderboardOpen = false;
  if (els.leaderboardModal) els.leaderboardModal.hidden = true;
  syncMapEnabled();
}

function handleMapGuess(payload) {
  if (isIntroOpen || isLightboxOpen) return;
  hideHintToast();

  const map = activeMap();
  const result = game.submitGuess(payload);
  if (!result) return;

  map.recordGuess(result.guess);
  updateHud();
  updateHintBanner();
  renderGuessList();

  if (result.hintJustUnlocked && result.continentHint) {
    if (isUsMap() && result.hintRegion && typeof usMap.setHintRegion === 'function') {
      usMap.setHintRegion(result.hintRegion);
    }
    showHintToast(result.continentHint);
  } else if (
    !result.questionOver &&
    Array.isArray(game.guesses) &&
    game.guesses.length === factHintAfterTries()
  ) {
    const fact = activeFactHint();
    if (fact) showHintToast(fact, { plain: true });
  }

  if (result.questionOver && result.questionSummary) {
    hideHintToast();
    syncMapEnabled();
    const diff = getActiveDifficulty(activeConfig);
    if (isUsMap()) {
      els.mapHint.textContent =
        diff === DIFFICULTIES.NORMAL
          ? '초록색 테두리와 별이 실제 정답 주와 위치입니다.'
          : '초록색 별이 실제 정답 위치입니다.';
    } else {
      els.mapHint.textContent =
        diff === DIFFICULTIES.NORMAL
          ? '초록색 테두리와 별이 실제 정답 나라와 위치입니다.'
          : '초록색 별이 실제 정답 위치입니다.';
    }

    map.revealAnswer({
      answer: result.questionSummary.answer,
      bestGuess: result.questionSummary.bestGuess,
      answerState: result.questionSummary.answerState,
      answerCountryId: result.questionSummary.answerCountryId,
    });
    showRevealBanner(result.questionSummary, result.isLastQuestion);
  }
}

async function loadCurrentQuestion() {
  const seq = ++questionLoadSeq;
  const map = activeMap();
  let loc = game.currentLocation;
  if (!loc) return;

  hideHintToast();
  syncMapEnabled();
  syncSceneContainers();
  syncMapContainers();
  syncModeUiCopy();
  map.resetQuestion();
  els.revealBanner.hidden = true;
  if (els.revealSourceLink) {
    els.revealSourceLink.hidden = true;
  }
  els.sceneLoading.hidden = false;
  els.mapHint.textContent = '장면을 불러오는 중입니다...';
  updateHud();
  updateHintBanner();
  renderGuessList();

  if (isPhotoScene()) {
    let loaded = await photoSceneViewer.loadLocation(loc);
    while (loaded && loaded.error && !loaded.stale && seq === questionLoadSeq) {
      const replacement = photoReservePool.shift();
      if (!replacement) {
        els.sceneLoading.hidden = true;
        els.photoContainer.innerHTML =
          '<div class="scene-error">사진을 불러오지 못했습니다. 네트워크 연결을 확인해 주세요.</div>';
        els.mapHint.textContent = '사진 로드 실패';
        return;
      }
      game.locations[game.questionIndex] = replacement;
      loc = replacement;
      loaded = await photoSceneViewer.loadLocation(loc);
    }

    if (!loaded || loaded.stale || seq !== questionLoadSeq) return;

    els.sceneLoading.hidden = true;
    game.setSceneReady({ lat: loaded.lat, lng: loaded.lng });
    syncMapEnabled();
    els.mapHint.textContent = readyMapHintText();

    const nextLoc = game.locations[game.questionIndex + 1];
    if (nextLoc) {
      photoSceneViewer.preload(nextLoc);
    }
    return;
  }

  const loaded = await sceneViewer.loadLocation(loc);
  if (loaded.stale || seq !== questionLoadSeq) return;

  els.sceneLoading.hidden = true;
  game.setSceneReady({ lat: loaded.lat, lng: loaded.lng });
  syncMapEnabled();
  els.mapHint.textContent = readyMapHintText();
}

function startNewGame() {
  hasStartedInitialGame = true;
  pendingStartAfterMapInit = false;
  hideHintToast();
  photoSceneViewer.closeLightbox();
  els.resultModal.hidden = true;
  syncHeaderCombo();
  syncSceneContainers();
  syncMapContainers();
  syncModeUiCopy();

  if (isUsMap()) {
    if (getActivePhoto(activeConfig) === PHOTO_TYPES.SATELLITE) {
      photoReservePool = [];
      const picked = pickUsLocations(TOTAL_QUESTIONS);
      game.startNewGame(picked, activeConfig);
    } else {
      const shuffled = pickUsLandmarks(US_LANDMARKS.length);
      const picked = shuffled.slice(0, TOTAL_QUESTIONS);
      photoReservePool = shuffled.slice(TOTAL_QUESTIONS);
      game.startNewGame(picked, activeConfig);
    }
  } else if (getActivePhoto(activeConfig) === PHOTO_TYPES.LANDMARK) {
    const shuffled = weightedShuffle(LANDMARKS);
    const picked = shuffled.slice(0, TOTAL_QUESTIONS);
    photoReservePool = shuffled.slice(TOTAL_QUESTIONS);
    game.startNewGame(picked, activeConfig);
  } else {
    photoReservePool = [];
    const picked = weightedShuffle(LOCATIONS).slice(0, TOTAL_QUESTIONS);
    game.startNewGame(picked, activeConfig);
  }

  loadCurrentQuestion();
}

if (els.hintToast) {
  els.hintToast.addEventListener('pointerdown', (e) => {
    e.stopPropagation();
  });
  els.hintToast.addEventListener('click', (e) => {
    e.stopPropagation();
    hideHintToast();
  });
}

if (els.hintToastClose) {
  els.hintToastClose.addEventListener('click', (e) => {
    e.stopPropagation();
    hideHintToast();
  });
}

if (els.modeComboBtn) {
  els.modeComboBtn.addEventListener('click', () => {
    if (isGameInProgress()) {
      const ok = window.confirm('진행 중인 게임을 종료하고 모드를 바꿀까요?');
      if (!ok) return;
    }
    openIntro({ showRules: false });
  });
}

for (const btn of els.mapChoiceBtns) {
  btn.addEventListener('click', () => {
    const mapChoice = btn.dataset.mapChoice;
    if (!mapChoice) return;
    pendingConfig.map = mapChoice;
    saveConfig(pendingConfig);
    syncChooserUi();
  });
}

for (const btn of els.photoChoiceBtns) {
  btn.addEventListener('click', () => {
    const photoChoice = btn.dataset.photoChoice;
    if (!photoChoice) return;
    if (pendingConfig.map === MAP_TYPES.US) {
      pendingConfig.usPhoto = photoChoice;
    } else {
      pendingConfig.worldPhoto = photoChoice;
    }
    saveConfig(pendingConfig);
    syncChooserUi();
  });
}

for (const btn of els.diffChoiceBtns) {
  btn.addEventListener('click', () => {
    const diffChoice = btn.dataset.diffChoice;
    if (!diffChoice) return;
    if (pendingConfig.map === MAP_TYPES.US) {
      if (diffChoice === DIFFICULTIES.EASY) return;
      pendingConfig.usDifficulty = diffChoice;
    } else {
      pendingConfig.worldDifficulty = diffChoice;
    }
    saveConfig(pendingConfig);
    syncChooserUi();
  });
}

if (els.introRulesToggle) {
  els.introRulesToggle.addEventListener('click', () => {
    const isExpanded = els.introRulesToggle.getAttribute('aria-expanded') === 'true';
    setIntroRulesExpanded(!isExpanded);
  });
}

els.helpBtn.addEventListener('click', () => {
  openIntro({ showRules: true });
});

if (els.leaderboardBtn) {
  els.leaderboardBtn.addEventListener('click', () => {
    openLeaderboardModal();
  });
}

if (els.leaderboardCloseX) {
  els.leaderboardCloseX.addEventListener('click', () => {
    closeLeaderboardModal();
  });
}

if (els.leaderboardCloseBtn) {
  els.leaderboardCloseBtn.addEventListener('click', () => {
    closeLeaderboardModal();
  });
}

if (els.leaderboardModal) {
  els.leaderboardModal.addEventListener('click', (e) => {
    if (e.target === els.leaderboardModal) {
      closeLeaderboardModal();
    }
  });
}

for (const btn of els.lbMapBtns) {
  btn.addEventListener('click', () => {
    const mapChoice = btn.dataset.lbMap;
    if (!mapChoice) return;
    lbModalConfig.map = mapChoice;
    syncLeaderboardModalPickers();
    refreshLeaderboardModal();
  });
}

for (const btn of els.lbPhotoBtns) {
  btn.addEventListener('click', () => {
    const photoChoice = btn.dataset.lbPhoto;
    if (!photoChoice) return;
    if (lbModalConfig.map === MAP_TYPES.US) {
      lbModalConfig.usPhoto = photoChoice;
    } else {
      lbModalConfig.worldPhoto = photoChoice;
    }
    syncLeaderboardModalPickers();
    refreshLeaderboardModal();
  });
}

for (const btn of els.lbDiffBtns) {
  btn.addEventListener('click', () => {
    const diffChoice = btn.dataset.lbDiff;
    if (!diffChoice) return;
    if (lbModalConfig.map === MAP_TYPES.US) {
      if (diffChoice === DIFFICULTIES.EASY) return;
      lbModalConfig.usDifficulty = diffChoice;
    } else {
      lbModalConfig.worldDifficulty = diffChoice;
    }
    syncLeaderboardModalPickers();
    refreshLeaderboardModal();
  });
}

async function performResultRankSubmit({ skipPhoto = false, auto = false } = {}) {
  if (resultSubmitted) return;

  const rawName = els.resultNicknameInput ? els.resultNicknameInput.value : '';
  const check = validateNickname(rawName);
  if (!check.ok) {
    setResultSubmitFeedback(check.error, 'error');
    if (els.resultNicknameInput) els.resultNicknameInput.focus();
    return;
  }

  const modeKey = modeKeyForConfig(activeConfig);
  const score = Math.round(game.totalScore);

  setResultSubmitFeedback('');
  if (els.resultNicknameInput) els.resultNicknameInput.disabled = true;
  if (els.resultAvatarBtn) els.resultAvatarBtn.disabled = true;
  if (els.resultAvatarRemove) els.resultAvatarRemove.disabled = true;
  if (els.resultSubmitBtn) {
    els.resultSubmitBtn.disabled = true;
    els.resultSubmitBtn.textContent = '등록 중…';
  }
  if (auto) setResultSubmitFeedback('랭킹에 자동 등록하는 중…', 'info');

  try {
    const submitted = skipPhoto
      ? await submitScore({
          nickname: check.value,
          mode: modeKey,
          score,
          avatar: null,
        })
      : await submitScoreWithAvatar({
          nickname: check.value,
          mode: modeKey,
          score,
          pendingAvatar: resultPendingAvatar
            ? { blob: resultPendingAvatar.blob, type: resultPendingAvatar.type }
            : null,
          existingAvatar: resultExistingAvatar,
        });

    resultSubmitted = true;
    resultSubmittedNickname = check.value;
    resultSubmittedScore = score;
    saveNickname(check.value);

    if (submitted.avatar) {
      saveAvatar(submitted.avatar);
      resultExistingAvatar = submitted.avatar;
      clearPendingAvatarBlob();
    } else if (skipPhoto || (!resultPendingAvatar && !resultExistingAvatar)) {
      clearPendingAvatarBlob();
      resultExistingAvatar = null;
      clearSavedAvatar();
    }

    if (els.resultNicknameInput) {
      els.resultNicknameInput.value = check.value;
      els.resultNicknameInput.disabled = true;
    }
    if (els.resultAvatarBtn) els.resultAvatarBtn.disabled = true;
    if (els.resultAvatarRemove) els.resultAvatarRemove.disabled = true;
    if (els.resultSubmitBtn) {
      els.resultSubmitBtn.disabled = true;
      els.resultSubmitBtn.textContent = '등록 완료!';
    }
    syncResultAvatarPickerUi();
    setResultSubmitFeedback(auto ? '랭킹에 자동 등록됐어요!' : '등록 완료!', 'success');
    await refreshResultLeaderboard({
      highlightNickname: resultSubmittedNickname,
      myScore: resultSubmittedScore,
    });
  } catch (err) {
    if (els.resultNicknameInput) els.resultNicknameInput.disabled = false;
    if (els.resultAvatarBtn) els.resultAvatarBtn.disabled = false;
    if (els.resultAvatarRemove) els.resultAvatarRemove.disabled = false;
    if (els.resultSubmitBtn) {
      els.resultSubmitBtn.disabled = false;
      els.resultSubmitBtn.textContent = '등록';
    }
    const isUploadFail = err?.code === 'avatar_upload';
    setResultSubmitFeedback(err?.message || LEADERBOARD_ERRORS.NETWORK, 'error', {
      showNoPhotoFallback: isUploadFail,
    });
  }
}

if (els.resultAvatarBtn && els.resultAvatarInput) {
  els.resultAvatarBtn.addEventListener('click', () => {
    if (resultSubmitted) return;
    els.resultAvatarInput.click();
  });
}

if (els.resultAvatarInput) {
  els.resultAvatarInput.addEventListener('change', async () => {
    const file = els.resultAvatarInput.files?.[0];
    if (!file) return;
    try {
      const processed = await processAvatarFile(file);
      clearPendingAvatarBlob();
      const objectUrl = URL.createObjectURL(processed.blob);
      resultPendingAvatar = { ...processed, objectUrl };
      setResultSubmitFeedback('');
      syncResultAvatarPickerUi();
    } catch (err) {
      setResultSubmitFeedback(err?.message || '이미지를 처리할 수 없어요.', 'error');
    } finally {
      els.resultAvatarInput.value = '';
    }
  });
}

if (els.resultAvatarRemove) {
  els.resultAvatarRemove.addEventListener('click', () => {
    if (resultSubmitted) return;
    clearPendingAvatarBlob();
    resultExistingAvatar = null;
    clearSavedAvatar();
    setResultSubmitFeedback('');
    syncResultAvatarPickerUi();
  });
}

if (els.resultAvatarPreview) {
  els.resultAvatarPreview.addEventListener('error', () => {
    if (!resultPendingAvatar && resultExistingAvatar) {
      resultExistingAvatar = null;
      clearSavedAvatar();
      syncResultAvatarPickerUi();
    }
  });
}

if (els.resultNicknameInput) {
  els.resultNicknameInput.addEventListener('input', () => {
    syncResultAvatarPickerUi();
  });
}

if (els.resultSubmitNoPhotoBtn) {
  els.resultSubmitNoPhotoBtn.addEventListener('click', () => {
    performResultRankSubmit({ skipPhoto: true });
  });
}

if (els.resultRankForm) {
  els.resultRankForm.addEventListener('submit', (e) => {
    e.preventDefault();
    performResultRankSubmit({ skipPhoto: false });
  });
}

if (els.introProfileEditBtn) {
  els.introProfileEditBtn.addEventListener('click', () => {
    openProfileModal('intro-edit');
  });
}

if (els.lbProfileEditBtn) {
  els.lbProfileEditBtn.addEventListener('click', () => {
    openProfileModal('leaderboard-edit');
  });
}

if (els.profileAvatarBtn && els.profileAvatarInput) {
  els.profileAvatarBtn.addEventListener('click', () => {
    if (profileSaving) return;
    els.profileAvatarInput.click();
  });
}

if (els.profileAvatarSelectBtn && els.profileAvatarInput) {
  els.profileAvatarSelectBtn.addEventListener('click', () => {
    if (profileSaving) return;
    els.profileAvatarInput.click();
  });
}

if (els.profileAvatarInput) {
  els.profileAvatarInput.addEventListener('change', async () => {
    const file = els.profileAvatarInput.files?.[0];
    if (!file) return;
    try {
      const processed = await processAvatarFile(file);
      clearProfilePendingAvatarBlob();
      const objectUrl = URL.createObjectURL(processed.blob);
      profilePendingAvatar = { ...processed, objectUrl };
      setProfileFeedback('');
      syncProfileModalUi({ showNickFeedback: profileNickTouched });
    } catch (err) {
      setProfileFeedback(err?.message || '이미지를 처리할 수 없어요.', 'error');
    } finally {
      els.profileAvatarInput.value = '';
    }
  });
}

if (els.profileAvatarRemoveBtn) {
  els.profileAvatarRemoveBtn.addEventListener('click', () => {
    if (profileSaving) return;
    clearProfilePendingAvatarBlob();
    profileExistingAvatar = null;
    setProfileFeedback('');
    syncProfileModalUi({ showNickFeedback: profileNickTouched });
  });
}

if (els.profileAvatarPreview) {
  els.profileAvatarPreview.addEventListener('error', () => {
    if (!profilePendingAvatar && profileExistingAvatar) {
      profileExistingAvatar = null;
      clearSavedAvatar();
      syncProfileModalUi({ showNickFeedback: profileNickTouched });
    }
  });
}

if (els.profileNicknameInput) {
  els.profileNicknameInput.addEventListener('input', () => {
    profileNickTouched = true;
    syncProfileModalUi({ showNickFeedback: true });
  });
}

if (els.profileSaveNoPhotoBtn) {
  els.profileSaveNoPhotoBtn.addEventListener('click', () => {
    handleProfileSave({ skipPhoto: true });
  });
}

if (els.profileForm) {
  els.profileForm.addEventListener('submit', (e) => {
    e.preventDefault();
    handleProfileSave({ skipPhoto: false });
  });
}

if (els.profileSecondaryBtn) {
  els.profileSecondaryBtn.addEventListener('click', () => {
    if (profileSaving) return;
    if (profileModalContext === 'start') {
      hasSkippedProfileInSession = true;
      const targetCfg = profileStartTargetConfig || { ...activeConfig };
      closeProfileModal({ returnToCaller: false });
      proceedToStartGame(targetCfg);
      return;
    }
    closeProfileModal({ returnToCaller: true });
  });
}

if (els.scoreTipStartBtn) {
  els.scoreTipStartBtn.addEventListener('click', () => {
    confirmScoreTipAndStart();
  });
}

if (els.profileModal) {
  els.profileModal.addEventListener('click', (e) => {
    if (e.target === els.profileModal && !profileSaving && profileModalContext !== 'start') {
      closeProfileModal({ returnToCaller: true });
    }
  });
}

els.introStartBtn.addEventListener('click', () => {
  closeIntro({ applyPending: true });
});

els.introModal.addEventListener('click', (e) => {
  if (e.target === els.introModal) {
    closeIntro({ applyPending: !isGameInProgress() });
  }
});

document.addEventListener('keydown', (e) => {
  if (e.key === 'Escape') {
    if (isScoreTipOpen) {
      confirmScoreTipAndStart();
    } else if (isProfileOpen && !profileSaving) {
      if (profileModalContext === 'start') {
        hasSkippedProfileInSession = true;
        const targetCfg = profileStartTargetConfig || { ...activeConfig };
        closeProfileModal({ returnToCaller: false });
        proceedToStartGame(targetCfg);
      } else {
        closeProfileModal({ returnToCaller: true });
      }
    } else if (isLeaderboardOpen) {
      closeLeaderboardModal();
    } else if (isIntroOpen) {
      closeIntro({ applyPending: !isGameInProgress() });
    }
  }
});

els.revealNextBtn.addEventListener('click', () => {
  const next = game.advance();
  if (next.gameOver) {
    syncMapEnabled();
    showFinalResults();
  } else {
    loadCurrentQuestion();
  }
});

els.restartBtn.addEventListener('click', () => {
  startNewGame();
});

if (els.switchModeBtn) {
  els.switchModeBtn.addEventListener('click', () => {
    els.resultModal.hidden = true;
    openIntro({ showRules: false });
  });
}

function positionIntroLegendTicks() {
  document.querySelectorAll('.intro-legend .legend-tick[data-km]').forEach((el) => {
    const km = Number(el.dataset.km);
    if (!Number.isFinite(km)) return;
    const pct = colorIntensityForDistance(km) * 100;
    el.style.left = `${pct.toFixed(2)}%`;
  });
}

async function bootstrap() {
  positionIntroLegendTicks();
  syncHeaderCombo();
  syncSceneContainers();
  syncModeUiCopy();

  openIntro({ showRules: true });

  try {
    els.mapHint.textContent = '지도를 불러오는 중입니다...';
    await Promise.all([worldMap.init(), usMap.init()]);
    isMapReady = true;
    syncMapContainers();
    syncMapEnabled();
    if (pendingStartAfterMapInit || !isIntroOpen) {
      startNewGame();
    }
  } catch (err) {
    console.error(err);
    els.mapContainer.innerHTML =
      '<div class="map-error">지도를 불러오지 못했습니다. 네트워크 연결을 확인한 뒤 새로고침하세요.</div>';
    if (els.usMapContainer) {
      els.usMapContainer.innerHTML =
        '<div class="map-error">미국 지도를 불러오지 못했습니다. 네트워크 연결을 확인한 뒤 새로고침하세요.</div>';
    }
    els.mapHint.textContent = '지도 로드 실패';
  }
}

bootstrap();
