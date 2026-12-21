import { contrastTextColor, colorIntensityForDistance } from './geo.js';
import { pickLocations } from './locations.js';
import { LANDMARKS, pickLandmarks } from './landmarks.js';
import { US_LANDMARKS, pickUsLandmarks } from './usstates.js';
import { pickUsLocations } from './uslocations.js';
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

const els = {
  modeComboBtn: document.getElementById('mode-combo-btn'),
  comboTextDesktop: document.getElementById('combo-text-desktop'),
  comboTextMobile: document.getElementById('combo-text-mobile'),
  helpBtn: document.getElementById('help-btn'),
  introModal: document.getElementById('intro-modal'),
  introEyebrow: document.getElementById('intro-eyebrow'),
  introPhotoGroup: document.getElementById('intro-photo-group'),
  introDiffLabel: document.getElementById('intro-diff-label'),
  introDiffGrid: document.getElementById('intro-diff-grid'),
  introRulesToggle: document.getElementById('intro-rules-toggle'),
  introRulesSection: document.getElementById('intro-rules-section'),
  introStartBtn: document.getElementById('intro-start-btn'),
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
  restartBtn: document.getElementById('restart-btn'),
  switchModeBtn: document.getElementById('switch-mode-btn'),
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
let isMapReady = false;
let hasStartedInitialGame = false;
let pendingStartAfterMapInit = false;
let hintToastTimer = null;
let photoReservePool = [];
let questionLoadSeq = 0;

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

function showHintToast(hintText) {
  if (!els.hintToast || !els.hintToastBody || !hintText) return;
  if (!hasHintForConfig(activeConfig)) return;
  hideHintToast();

  els.hintToastBody.textContent = '';
  const strong = document.createElement('strong');
  strong.textContent = hintText;

  if (isUsMap()) {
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
  const canInteract = game.canGuess && !isIntroOpen && !isLightboxOpen;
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
  if (els.diffNormalDesc) {
    els.diffNormalDesc.textContent = isUs ? '주를 맞히면 정답' : '나라를 맞히면 정답';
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

function closeIntro({ applyPending = true } = {}) {
  if (!isIntroOpen) return;
  isIntroOpen = false;
  els.introModal.hidden = true;
  markIntroSeen();

  if (!hasStartedInitialGame) {
    if (applyPending) {
      applyConfigAndStart(pendingConfig);
    } else {
      applyConfigAndStart(activeConfig);
    }
    return;
  }

  if (
    applyPending &&
    (!isSameActiveCombination(pendingConfig, activeConfig) || game.gameOver)
  ) {
    applyConfigAndStart(pendingConfig);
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

function updateHintBanner() {
  if (!hasHintForConfig(activeConfig)) {
    els.continentHint.hidden = true;
    return;
  }

  const hint = game.activeHint;
  if (hint) {
    els.continentHint.hidden = false;
    els.continentHint.className = 'continent-hint is-revealed';
    els.continentHint.textContent = isUsMap()
      ? `💡 힌트: ${hint}`
      : `💡 힌트: 이곳은 ${hint}에 있습니다.`;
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
          : `${labelPlace} · 정답!`
        : `${labelPlace} · ${formatNumber(item.km)} km`;
      const spacer = document.createElement('span');
      spacer.className = 'guess-country';
      spacer.textContent = '';
      li.append(badge, dist, spacer, score);
    } else if (diff === DIFFICULTIES.EASY) {
      const labelCont = item.continent || '바다';
      dist.textContent = item.hitPerfect
        ? `${labelCont} · 정답!`
        : `${labelCont} · ${formatNumber(item.km)} km`;
      const spacer = document.createElement('span');
      spacer.className = 'guess-country';
      spacer.textContent = '';
      li.append(badge, dist, spacer, score);
    } else if (diff === DIFFICULTIES.NORMAL) {
      const labelCountry = item.countryKo || '바다';
      dist.textContent = item.hitPerfect
        ? `${labelCountry} · 정답!`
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
  const { location, bestKm, score, hitPerfect, difficulty } = summary;
  const us = isUsMap();

  if (us) {
    els.revealTitle.textContent = `${location.name} (${location.stateKo})`;
    const distText = hitPerfect
      ? difficulty === DIFFICULTIES.NORMAL
        ? `정답 주 적중! (${formatNumber(bestKm)} km)`
        : `300km 이내 만점! 최단 거리 ${formatNumber(bestKm)} km`
      : `최단 거리 ${formatNumber(bestKm)} km`;
    els.revealMeta.textContent = `${distText} · 획득 점수 ${formatNumber(score)}점`;
  } else {
    els.revealTitle.textContent = `${location.name} (${location.country})`;
    const distText = hitPerfect
      ? difficulty === DIFFICULTIES.EASY
        ? `정답 대륙(${location.continent}) 적중! (${formatNumber(bestKm)} km)`
        : difficulty === DIFFICULTIES.NORMAL
          ? `정답 나라 적중! (${formatNumber(bestKm)} km)`
          : `300km 이내 만점! 최단 거리 ${formatNumber(bestKm)} km`
      : `최단 거리 ${formatNumber(bestKm)} km`;
    els.revealMeta.textContent = `${distText} · 획득 점수 ${formatNumber(score)}점`;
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

function showFinalResults() {
  const us = isUsMap();
  const diff = getActiveDifficulty(activeConfig);
  if (els.resultModeBadge) {
    els.resultModeBadge.textContent = `${formatHeaderComboDesktop(activeConfig)} · 5문제 완료`;
  }
  els.resultTotalScore.textContent = formatNumber(game.totalScore);
  els.resultMaxScore.textContent = `/ ${formatNumber(MAX_TOTAL_SCORE)}`;
  els.resultRows.innerHTML = '';

  for (const item of game.history) {
    const tr = document.createElement('tr');
    tr.innerHTML = `
      <td class="col-num">${item.questionNumber}</td>
      <td class="col-place">
        <div class="place-name"></div>
        <div class="place-country"></div>
      </td>
      <td class="col-dist"></td>
      <td class="col-score">${formatNumber(item.score)}점</td>
    `;
    tr.querySelector('.place-name').textContent = item.location.name;
    tr.querySelector('.place-country').textContent = us
      ? item.location.stateKo
      : item.location.country;
    const showExactWin =
      item.hitPerfect &&
      ((us && diff === DIFFICULTIES.NORMAL) || (!us && diff !== DIFFICULTIES.HARD));
    tr.querySelector('.col-dist').textContent = showExactWin
      ? '정답!'
      : `${formatNumber(item.bestKm)} km`;
    els.resultRows.appendChild(tr);
  }

  els.resultModal.hidden = false;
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
    const shuffled = pickLandmarks(LANDMARKS.length);
    const picked = shuffled.slice(0, TOTAL_QUESTIONS);
    photoReservePool = shuffled.slice(TOTAL_QUESTIONS);
    game.startNewGame(picked, activeConfig);
  } else {
    photoReservePool = [];
    const picked = pickLocations(TOTAL_QUESTIONS);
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

els.introStartBtn.addEventListener('click', () => {
  closeIntro({ applyPending: true });
});

els.introModal.addEventListener('click', (e) => {
  if (e.target === els.introModal) {
    closeIntro({ applyPending: !isGameInProgress() });
  }
});

document.addEventListener('keydown', (e) => {
  if (e.key === 'Escape' && isIntroOpen) {
    closeIntro({ applyPending: !isGameInProgress() });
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
