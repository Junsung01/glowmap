import { contrastTextColor, colorIntensityForDistance } from './geo.js';
import { pickLocations } from './locations.js';
import { LANDMARKS, pickLandmarks } from './landmarks.js';
import { SceneViewer } from './scene.js';
import { PhotoSceneViewer } from './photoscene.js';
import { WorldMap } from './worldmap.js';
import { shouldShowIntroOnLoad, markIntroSeen } from './intro.js';
import {
  GAME_MODES,
  loadSavedMode,
  saveMode,
  oppositeMode,
} from './mode.js';
import {
  GameState,
  TOTAL_QUESTIONS,
  MAX_TRIES,
  MAX_TOTAL_SCORE,
} from './game.js';

const els = {
  modeToggleBtns: Array.from(document.querySelectorAll('[data-mode-switch]')),
  helpBtn: document.getElementById('help-btn'),
  introModal: document.getElementById('intro-modal'),
  introEyebrow: document.getElementById('intro-eyebrow'),
  introRulesToggle: document.getElementById('intro-rules-toggle'),
  introRulesSection: document.getElementById('intro-rules-section'),
  introStartBtn: document.getElementById('intro-start-btn'),
  modeChoiceBtns: Array.from(document.querySelectorAll('[data-mode-choice]')),
  hudQuestion: document.getElementById('hud-question'),
  hudTries: document.getElementById('hud-tries'),
  hudBest: document.getElementById('hud-best'),
  hudTotal: document.getElementById('hud-total'),
  sceneContainer: document.getElementById('scene-container'),
  photoContainer: document.getElementById('photo-container'),
  sceneLoading: document.getElementById('scene-loading'),
  mapContainer: document.getElementById('worldmap-container'),
  mapHint: document.getElementById('map-hint'),
  continentHint: document.getElementById('continent-hint'),
  hintToast: document.getElementById('hint-toast'),
  hintToastContinent: document.getElementById('hint-toast-continent'),
  hintToastClose: document.getElementById('hint-toast-close'),
  guessList: document.getElementById('guess-list'),
  guessEmpty: document.getElementById('guess-empty'),
  revealBanner: document.getElementById('reveal-banner'),
  revealTitle: document.getElementById('reveal-title'),
  revealMeta: document.getElementById('reveal-meta'),
  revealSourceLink: document.getElementById('reveal-source-link'),
  revealNextBtn: document.getElementById('next-btn'),
  resultModal: document.getElementById('result-modal'),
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

const game = new GameState();

const HINT_TOAST_DURATION_MS = 3000;
let activeMode = loadSavedMode();
let pendingIntroMode = activeMode;
let isIntroOpen = false;
let isLightboxOpen = false;
let isMapReady = false;
let hasStartedInitialGame = false;
let pendingStartAfterMapInit = false;
let hintToastTimer = null;
let landmarkReservePool = [];
let questionLoadSeq = 0;

function syncModeToggle() {
  for (const btn of els.modeToggleBtns) {
    const mode = btn.dataset.modeSwitch;
    const isActive = mode === activeMode;
    btn.classList.toggle('is-active', isActive);
    btn.setAttribute('aria-pressed', isActive ? 'true' : 'false');
  }
}

function syncSceneContainers() {
  const isLandmark = activeMode === GAME_MODES.LANDMARK;
  els.sceneContainer.hidden = isLandmark;
  els.photoContainer.hidden = !isLandmark;
}

const sceneViewer = new SceneViewer(els.sceneContainer, {
  onModeChange: () => {
    if (activeMode !== GAME_MODES.SATELLITE) return;
    syncModeToggle();
  },
});

const photoSceneViewer = new PhotoSceneViewer(els.photoContainer, {
  onModeChange: () => {
    if (activeMode !== GAME_MODES.LANDMARK) return;
    syncModeToggle();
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

function showHintToast(continent) {
  if (!els.hintToast || !els.hintToastContinent || !continent) return;
  hideHintToast();
  els.hintToastContinent.textContent = continent;
  els.hintToast.hidden = false;
  hintToastTimer = window.setTimeout(() => {
    hideHintToast();
  }, HINT_TOAST_DURATION_MS);
}

function syncMapEnabled() {
  worldMap.setEnabled(game.canGuess && !isIntroOpen && !isLightboxOpen);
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

function syncIntroModeSelection() {
  for (const btn of els.modeChoiceBtns) {
    const choice = btn.dataset.modeChoice;
    const selected = choice === pendingIntroMode;
    btn.classList.toggle('is-selected', selected);
    btn.setAttribute('aria-pressed', selected ? 'true' : 'false');
  }

  if (!hasStartedInitialGame) {
    els.introStartBtn.textContent = '시작하기';
  } else if (isGameInProgress()) {
    els.introStartBtn.textContent =
      pendingIntroMode === activeMode ? '계속하기' : '새 모드로 시작';
  } else {
    els.introStartBtn.textContent = '시작하기';
  }
}

function openIntro({ showRules = true } = {}) {
  pendingIntroMode = activeMode;
  setIntroRulesExpanded(showRules);
  syncIntroModeSelection();
  isIntroOpen = true;
  els.introModal.hidden = false;
  syncMapEnabled();
  els.introStartBtn.focus();
}

function closeIntro({ applyPendingMode = true } = {}) {
  if (!isIntroOpen) return;
  isIntroOpen = false;
  els.introModal.hidden = true;
  markIntroSeen();

  if (!hasStartedInitialGame) {
    if (applyPendingMode) {
      activeMode = pendingIntroMode;
      saveMode(activeMode);
    }
    syncModeToggle();
    syncSceneContainers();
    if (isMapReady) {
      startNewGame();
    } else {
      pendingStartAfterMapInit = true;
    }
    return;
  }

  if (applyPendingMode && pendingIntroMode !== activeMode) {
    switchMode(pendingIntroMode, { confirmIfInProgress: false });
    return;
  }

  pendingIntroMode = activeMode;
  syncMapEnabled();
}

function switchMode(nextMode, { confirmIfInProgress = false } = {}) {
  if (nextMode === activeMode) return false;
  if (confirmIfInProgress && isGameInProgress()) {
    const ok = window.confirm('진행 중인 게임을 종료하고 모드를 바꿀까요?');
    if (!ok) return false;
  }

  // 이전 뷰어를 완전히 정리하고 새 모드 컨테이너를 먼저 표시합니다.
  if (activeMode === GAME_MODES.SATELLITE) {
    if (typeof sceneViewer.clear === 'function') sceneViewer.clear();
  } else {
    photoSceneViewer.clear();
  }

  activeMode = nextMode;
  pendingIntroMode = nextMode;
  saveMode(nextMode);
  syncModeToggle();
  syncSceneContainers();
  syncIntroModeSelection();

  if (isMapReady && hasStartedInitialGame) {
    startNewGame();
  }
  return true;
}

function isTouchInput() {
  return (
    (typeof window.matchMedia === 'function' &&
      window.matchMedia('(pointer: coarse)').matches) ||
    navigator.maxTouchPoints > 0
  );
}

function readyMapHintText() {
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
  const hint = game.continentHint;
  if (hint) {
    els.continentHint.hidden = false;
    els.continentHint.className = 'continent-hint is-revealed';
    els.continentHint.textContent = `💡 힌트: 이곳은 ${hint}에 있습니다.`;
  } else if (game.questionOver) {
    els.continentHint.hidden = true;
  } else {
    els.continentHint.hidden = false;
    els.continentHint.className = 'continent-hint is-pending';
    els.continentHint.textContent = '2번 추측 후 대륙 힌트가 공개됩니다.';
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

  for (const g of game.guesses) {
    const li = document.createElement('li');
    li.className = 'guess-item';
    if (best && g.tryNumber === best.tryNumber) {
      li.classList.add('is-best');
    }

    const badge = document.createElement('span');
    badge.className = 'guess-try-badge';
    badge.style.backgroundColor = g.color;
    badge.style.color = contrastTextColor(g.color);
    badge.textContent = String(g.tryNumber);

    const dist = document.createElement('span');
    dist.className = 'guess-distance';
    dist.textContent = `${formatNumber(g.km)} km`;

    const countrySpan = document.createElement('span');
    countrySpan.className = 'guess-country';
    countrySpan.textContent = g.countryName ? g.countryName : '바다';

    const score = document.createElement('span');
    score.className = 'guess-score';
    score.textContent = `${formatNumber(g.score)}점`;

    li.append(badge, dist, countrySpan, score);

    if (best && g.tryNumber === best.tryNumber) {
      const bestTag = document.createElement('span');
      bestTag.className = 'best-tag';
      bestTag.textContent = '최고';
      li.appendChild(bestTag);
    }

    els.guessList.appendChild(li);
  }
}

function showRevealBanner(summary, isLastQuestion) {
  const { location, bestKm, score, hitPerfect } = summary;
  els.revealTitle.textContent = `${location.name} (${location.country})`;

  const distText = hitPerfect
    ? `정답 적중! 최단 거리 ${formatNumber(bestKm)} km`
    : `최단 거리 ${formatNumber(bestKm)} km`;
  els.revealMeta.textContent = `${distText} · 획득 점수 ${formatNumber(score)}점`;

  if (els.revealSourceLink) {
    if (activeMode === GAME_MODES.LANDMARK && location.sourceUrl) {
      els.revealSourceLink.href = location.sourceUrl;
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
      <td class="col-dist">${formatNumber(item.bestKm)} km</td>
      <td class="col-score">${formatNumber(item.score)}점</td>
    `;
    tr.querySelector('.place-name').textContent = item.location.name;
    tr.querySelector('.place-country').textContent = item.location.country;
    els.resultRows.appendChild(tr);
  }

  els.resultModal.hidden = false;
}

function handleMapGuess(payload) {
  if (isIntroOpen || isLightboxOpen) return;
  hideHintToast();
  const result = game.submitGuess(payload);
  if (!result) return;

  worldMap.recordGuess(result.guess);
  updateHud();
  updateHintBanner();
  renderGuessList();

  if (result.hintJustUnlocked && result.continentHint) {
    showHintToast(result.continentHint);
  }

  if (result.questionOver && result.questionSummary) {
    hideHintToast();
    syncMapEnabled();
    els.mapHint.textContent = '초록색 별이 실제 정답 위치입니다.';
    worldMap.revealAnswer({
      answer: result.questionSummary.answer,
      bestGuess: result.questionSummary.bestGuess,
    });
    showRevealBanner(result.questionSummary, result.isLastQuestion);
  }
}

async function loadCurrentQuestion() {
  const seq = ++questionLoadSeq;
  let loc = game.currentLocation;
  if (!loc) return;

  hideHintToast();
  syncMapEnabled();
  syncSceneContainers();
  worldMap.resetQuestion();
  els.revealBanner.hidden = true;
  if (els.revealSourceLink) {
    els.revealSourceLink.hidden = true;
  }
  els.sceneLoading.hidden = false;
  els.mapHint.textContent = '장면을 불러오는 중입니다...';
  updateHud();
  updateHintBanner();
  renderGuessList();

  if (activeMode === GAME_MODES.LANDMARK) {
    let loaded = await photoSceneViewer.loadLocation(loc);
    while (loaded && loaded.error && !loaded.stale && seq === questionLoadSeq) {
      const replacement = landmarkReservePool.shift();
      if (!replacement) {
        els.sceneLoading.hidden = true;
        els.photoContainer.innerHTML =
          '<div class="scene-error">랜드마크 사진을 불러오지 못했습니다. 네트워크 연결을 확인해 주세요.</div>';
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
  syncModeToggle();
  syncSceneContainers();

  if (activeMode === GAME_MODES.LANDMARK) {
    const shuffled = pickLandmarks(LANDMARKS.length);
    const picked = shuffled.slice(0, TOTAL_QUESTIONS);
    landmarkReservePool = shuffled.slice(TOTAL_QUESTIONS);
    game.startNewGame(picked);
  } else {
    landmarkReservePool = [];
    const picked = pickLocations(TOTAL_QUESTIONS);
    game.startNewGame(picked);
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

for (const btn of els.modeToggleBtns) {
  btn.addEventListener('click', () => {
    const targetMode = btn.dataset.modeSwitch;
    if (!targetMode || targetMode === activeMode) return;
    switchMode(targetMode, { confirmIfInProgress: true });
  });
}

for (const btn of els.modeChoiceBtns) {
  btn.addEventListener('click', () => {
    const choice = btn.dataset.modeChoice;
    if (!choice) return;
    pendingIntroMode = choice;
    saveMode(choice);
    syncIntroModeSelection();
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
  closeIntro({ applyPendingMode: true });
});

els.introModal.addEventListener('click', (e) => {
  if (e.target === els.introModal) {
    closeIntro({ applyPendingMode: !isGameInProgress() });
  }
});

document.addEventListener('keydown', (e) => {
  if (e.key === 'Escape' && isIntroOpen) {
    closeIntro({ applyPendingMode: !isGameInProgress() });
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
    switchMode(oppositeMode(activeMode), { confirmIfInProgress: false });
  });
}

function positionLegendTicks() {
  document.querySelectorAll('.legend-tick[data-km]').forEach((el) => {
    const km = Number(el.dataset.km);
    if (!Number.isFinite(km)) return;
    const pct = colorIntensityForDistance(km) * 100;
    el.style.left = `${pct.toFixed(2)}%`;
  });
}

async function bootstrap() {
  positionLegendTicks();
  syncModeToggle();
  syncSceneContainers();

  // 매 접속 시 시작 화면(모드 선택)을 표시합니다.
  // 첫 방문자는 규칙이 펼쳐져 보이고, 재방문자는 규칙을 접은 짧은 시작 화면을 표시합니다.
  openIntro({ showRules: shouldShowIntroOnLoad() });

  try {
    els.mapHint.textContent = '세계 지도를 불러오는 중입니다...';
    await worldMap.init();
    isMapReady = true;
    syncMapEnabled();
    if (pendingStartAfterMapInit || !isIntroOpen) {
      startNewGame();
    }
  } catch (err) {
    console.error(err);
    els.mapContainer.innerHTML =
      '<div class="map-error">세계 지도를 불러오지 못했습니다. 네트워크 연결을 확인한 뒤 새로고침하세요.</div>';
    els.mapHint.textContent = '지도 로드 실패';
  }
}

bootstrap();
