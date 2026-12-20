import { contrastTextColor, colorIntensityForDistance } from './geo.js';
import { pickLocations } from './locations.js';
import { SceneViewer } from './scene.js';
import { WorldMap } from './worldmap.js';
import { shouldShowIntroOnLoad, markIntroSeen } from './intro.js';
import {
  GameState,
  TOTAL_QUESTIONS,
  MAX_TRIES,
  MAX_TOTAL_SCORE,
} from './game.js';

const els = {
  modeBadge: document.getElementById('mode-badge'),
  helpBtn: document.getElementById('help-btn'),
  introModal: document.getElementById('intro-modal'),
  introStartBtn: document.getElementById('intro-start-btn'),
  hudQuestion: document.getElementById('hud-question'),
  hudTries: document.getElementById('hud-tries'),
  hudBest: document.getElementById('hud-best'),
  hudTotal: document.getElementById('hud-total'),
  sceneContainer: document.getElementById('scene-container'),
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
  revealNextBtn: document.getElementById('next-btn'),
  resultModal: document.getElementById('result-modal'),
  resultTotalScore: document.getElementById('result-total-score'),
  resultMaxScore: document.getElementById('result-max-score'),
  resultRows: document.getElementById('result-rows'),
  restartBtn: document.getElementById('restart-btn'),
};

const game = new GameState();

const sceneViewer = new SceneViewer(els.sceneContainer, {
  onModeChange: ({ mode, label }) => {
    els.modeBadge.textContent = label;
    els.modeBadge.dataset.mode = mode;
    els.modeBadge.title = label;
    els.modeBadge.setAttribute('aria-label', label);
  },
});

const worldMap = new WorldMap(els.mapContainer, {
  onGuess: handleMapGuess,
});

const HINT_TOAST_DURATION_MS = 3000;
let isIntroOpen = false;
let hintToastTimer = null;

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
  worldMap.setEnabled(game.canGuess && !isIntroOpen);
}

function openIntro() {
  isIntroOpen = true;
  els.introModal.hidden = false;
  syncMapEnabled();
  els.introStartBtn.focus();
}

function closeIntro() {
  if (!isIntroOpen) return;
  isIntroOpen = false;
  els.introModal.hidden = true;
  markIntroSeen();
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
  return isTouchInput()
    ? '탭해서 추측 · 두 손가락으로 확대'
    : '지도를 클릭해 위치를 추측하세요. (드래그·두 손가락 스크롤로 이동, 핀치·휠로 확대/축소)';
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
  if (isIntroOpen) return;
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
  const loc = game.currentLocation;
  if (!loc) return;

  hideHintToast();
  syncMapEnabled();
  worldMap.resetQuestion();
  els.revealBanner.hidden = true;
  els.sceneLoading.hidden = false;
  els.mapHint.textContent = '장면을 불러오는 중입니다...';
  updateHud();
  updateHintBanner();
  renderGuessList();

  const loaded = await sceneViewer.loadLocation(loc);
  if (loaded.stale) return;

  els.sceneLoading.hidden = true;
  game.setSceneReady({ lat: loaded.lat, lng: loaded.lng });
  syncMapEnabled();
  els.mapHint.textContent = readyMapHintText();
}

function startNewGame() {
  hideHintToast();
  els.resultModal.hidden = true;
  const picked = pickLocations(TOTAL_QUESTIONS);
  game.startNewGame(picked);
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

els.helpBtn.addEventListener('click', () => {
  openIntro();
});

els.introStartBtn.addEventListener('click', () => {
  closeIntro();
});

els.introModal.addEventListener('click', (e) => {
  if (e.target === els.introModal) {
    closeIntro();
  }
});

document.addEventListener('keydown', (e) => {
  if (e.key === 'Escape' && isIntroOpen) {
    closeIntro();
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
  if (shouldShowIntroOnLoad()) {
    openIntro();
  }

  try {
    els.mapHint.textContent = '세계 지도를 불러오는 중입니다...';
    await worldMap.init();
    syncMapEnabled();
    startNewGame();
  } catch (err) {
    console.error(err);
    els.mapContainer.innerHTML =
      '<div class="map-error">세계 지도를 불러오지 못했습니다. 네트워크 연결을 확인한 뒤 새로고침하세요.</div>';
    els.mapHint.textContent = '지도 로드 실패';
  }
}

bootstrap();
