import {
  haversineKm,
  kmToDegrees,
  GLOW_RADIUS_KM,
  scoreForDistance,
  colorIntensityForDistance,
  colorForDistance,
  contrastTextColor,
  pickScaleBar,
  SCALE_BAR_DISTANCES_KM,
  PERFECT_DISTANCE_KM as GEO_PERFECT_KM,
} from '../src/geo.js';
import { LOCATIONS, VALID_CONTINENTS, pickLocations } from '../src/locations.js';
import {
  LANDMARKS,
  ALLOWED_LICENSE_PATTERN,
  pickLandmarks,
} from '../src/landmarks.js';
import {
  US_LANDMARKS,
  US_ALLOWED_LICENSE_PATTERN,
  pickUsLandmarks,
} from '../src/usstates.js';
import { US_LOCATIONS, pickUsLocations } from '../src/uslocations.js';
import {
  US_STATE_KO,
  US_STATE_REGION,
  US_REGIONS,
  US_LOWER48_BOUNDS,
  scoreForUsDistance,
  colorIntensityForUsDistance,
  colorForUsDistance,
  UsGameState,
} from '../src/usgame.js';
import { US_ATLAS_URL, US_GLOW_RADIUS_KM } from '../src/usmap.js';
import {
  continentForClick,
  continentForFeature,
  isEuropeanTurkey,
} from '../src/continents.js';
import { resolveCountryId } from '../src/countryids.js';
import {
  MAP_TYPES,
  PHOTO_TYPES,
  DIFFICULTIES,
  CONFIG_STORAGE_KEY,
  LEGACY_MODE_KEY,
  COUNTRY_TINY_TOLERANCE_KM,
  US_HARD_GLOW_RADIUS_KM,
  WRONG_CLICK_SCORE_CAP,
  scoreForAttempt,
  getActivePhoto,
  formatHeaderComboDesktop,
  formatHeaderComboMobile,
  loadSavedConfig,
  saveConfig,
  isWorldEasyCorrect,
  isWorldNormalCorrect,
  isWorldHardCorrect,
  isUsNormalCorrect,
  isUsHardCorrect,
  isGuessCorrectForConfig,
  ModeGameState,
} from '../src/difficulty.js';
import {
  GAME_MODES,
  MODE_STORAGE_KEY,
  loadSavedMode,
  saveMode,
  oppositeMode,
} from '../src/mode.js';
import { classifyWheel } from '../src/worldmap.js';
import { GameState, PERFECT_DISTANCE_KM as GAME_PERFECT_KM } from '../src/game.js';
import {
  INTRO_SEEN_KEY,
  hasSeenIntro,
  markIntroSeen,
  shouldShowIntroOnLoad,
} from '../src/intro.js';
import {
  SUPABASE_URL,
  SUPABASE_KEY,
  NICKNAME_STORAGE_KEY,
  AVATAR_STORAGE_KEY,
  AVATAR_SIZE,
  AVATAR_MAX_OUTPUT_BYTES,
  VALID_LEADERBOARD_MODES,
  LEADERBOARD_ERRORS,
  modeKeyForConfig,
  validateNickname,
  isValidAvatarName,
  avatarPublicUrl,
  processAvatarFile,
  uploadAvatar,
  submitScore,
  submitScoreWithAvatar,
  prepareProfileForSave,
  fetchTop,
  fetchRank,
  formatRankDate,
  loadSavedNickname,
  saveNickname,
  loadSavedAvatar,
  saveAvatar,
  clearSavedAvatar,
} from '../src/leaderboard.js';
import { US_STATE_FACT_HINTS } from '../src/ushints.js';
import { WORLD_COUNTRY_FACT_HINTS, weightedShuffle, pickWeightFor } from '../src/worldhints.js';

const testQueue = [];
const results = [];

function test(name, fn) {
  testQueue.push({ name, fn });
}

function assert(cond, msg) {
  if (!cond) {
    throw new Error(msg || 'Assertion failed');
  }
}

function parseHexRgb(hex) {
  assert(
    typeof hex === 'string' && /^#[0-9a-f]{6}$/i.test(hex),
    `Expected #rrggbb hex color, got: ${hex}`
  );
  return {
    r: parseInt(hex.slice(1, 3), 16),
    g: parseInt(hex.slice(3, 5), 16),
    b: parseInt(hex.slice(5, 7), 16),
  };
}

// --- haversineKm tests ---
test('haversineKm: Seoul -> Tokyo is ~1155 km (±15)', () => {
  const seoul = { lat: 37.5665, lng: 126.978 };
  const tokyo = { lat: 35.6762, lng: 139.6503 };
  const d = haversineKm(seoul, tokyo);
  assert(Math.abs(d - 1155) <= 15, `Expected ~1155 ±15 km, got ${d.toFixed(2)}`);
});

test('haversineKm: same point is 0', () => {
  const pt = { lat: 37.5665, lng: 126.978 };
  const d = haversineKm(pt, pt);
  assert(d === 0, `Expected 0, got ${d}`);
});

test('haversineKm: antipodal points are ~20015 km (±20)', () => {
  const a = { lat: 37.5665, lng: 126.978 };
  const b = { lat: -37.5665, lng: 126.978 - 180 };
  const d = haversineKm(a, b);
  assert(Math.abs(d - 20015) <= 20, `Expected ~20015 ±20 km, got ${d.toFixed(2)}`);
});

test('kmToDegrees: converts km to geodesic degrees accurately', () => {
  assert(kmToDegrees(0) === 0, 'Expected 0 deg for 0 km');
  assert(Math.abs(kmToDegrees(111.195) - 1) < 0.001, `Expected ~1 deg, got ${kmToDegrees(111.195)}`);
  assert(
    GLOW_RADIUS_KM === 300 && Math.abs(kmToDegrees(1000) - 8.9932) < 0.01,
    `Expected radius 300 and ~8.993 deg for 1000km, got ${GLOW_RADIUS_KM}, ${kmToDegrees(1000)}`
  );
});

// --- scoreForDistance tests ---
test('scoreForDistance: score(0) === 5000', () => {
  const s = scoreForDistance(0);
  assert(s === 5000, `Expected 5000, got ${s}`);
});

test('scoreForDistance: score(10) and score(299) === 5000 (< 300km bonus)', () => {
  const s = scoreForDistance(10);
  assert(s === 5000, `Expected 5000, got ${s}`);
  assert(scoreForDistance(299) === 5000, 'score(299) should be 5000');
  assert(scoreForDistance(300) < 5000, 'score(300) should be below 5000');
});

test('PERFECT_DISTANCE_KM: geo.js and game.js agree (300km)', () => {
  assert(GEO_PERFECT_KM === 300 && GAME_PERFECT_KM === 300, `geo=${GEO_PERFECT_KM} game=${GAME_PERFECT_KM}`);
});

test('scoreForDistance: score(2000) ≈ 1839', () => {
  const s = scoreForDistance(2000);
  assert(Math.abs(s - 1839) <= 1, `Expected ~1839, got ${s}`);
});

test('scoreForDistance: score(20000) < 5', () => {
  const s = scoreForDistance(20000);
  assert(s >= 0 && s < 5, `Expected < 5, got ${s}`);
});

test('scoreForDistance: monotonically non-increasing', () => {
  const distances = [0, 5, 10, 24.9, 25, 30, 100, 250, 500, 1000, 2000, 4000, 8000, 15000, 20000];
  for (let i = 1; i < distances.length; i += 1) {
    const prev = scoreForDistance(distances[i - 1]);
    const curr = scoreForDistance(distances[i]);
    assert(
      curr <= prev,
      `Expected score(${distances[i]})=${curr} <= score(${distances[i - 1]})=${prev}`
    );
  }
});

// --- colorForDistance tests ---
test('colorForDistance: color(0) === #67000d', () => {
  const c = colorForDistance(0);
  assert(c.toLowerCase() === '#67000d', `Expected #67000d, got ${c}`);
});

test('colorForDistance: color(7000) === #fff0f0 and color(12000) === #fff0f0', () => {
  const c7 = colorForDistance(7000);
  const c12 = colorForDistance(12000);
  assert(c7.toLowerCase() === '#fff0f0', `Expected #fff0f0 at 7000km, got ${c7}`);
  assert(c12.toLowerCase() === '#fff0f0', `Expected #fff0f0 at 12000km, got ${c12}`);
});

test('colorForDistance: 1500km has intensity 0.65 ± 0.001 and deep red (green <= 110)', () => {
  const t = colorIntensityForDistance(1500);
  assert(Math.abs(t - 0.65) <= 0.001, `Expected t(1500km) ≈ 0.65, got ${t}`);
  const c = colorForDistance(1500);
  const { g } = parseHexRgb(c);
  assert(g <= 110, `Expected G(1500km) <= 110, got ${c} (G=${g})`);
});

test('colorForDistance: 5000km is light but tinted (200 <= green <= 239)', () => {
  const c = colorForDistance(5000);
  const { g } = parseHexRgb(c);
  assert(g >= 200 && g <= 239, `Expected 200 <= G(5000km) <= 239, got ${c} (G=${g})`);
});

test('colorForDistance: strictly decreasing intensities and distinct colors over [0,300,1500,3000,5000,7000]', () => {
  const distances = [0, 300, 1500, 3000, 5000, 7000];
  const seen = new Set();
  let prevT = Infinity;
  let prevG = -1;
  for (const km of distances) {
    const t = colorIntensityForDistance(km);
    const c = colorForDistance(km).toLowerCase();
    const { g } = parseHexRgb(c);
    assert(t < prevT, `Expected t(${km}km)=${t} < prev ${prevT}`);
    assert(g >= prevG, `Expected G(${km}km)=${g} >= prev ${prevG}`);
    prevT = t;
    prevG = g;
    seen.add(c);
  }
  assert(
    seen.size === distances.length,
    `Expected ${distances.length} distinct colors, got ${seen.size}: ${Array.from(seen).join(', ')}`
  );
});

test('colorForDistance: red channel is never below green channel', () => {
  for (let km = 0; km <= 25000; km += 250) {
    const c = colorForDistance(km);
    const { r, g } = parseHexRgb(c);
    assert(r >= g, `At ${km}km, expected R >= G, got ${c} (R=${r}, G=${g})`);
  }
});

test('contrastTextColor: readable dark/white text on every color stop', () => {
  assert(contrastTextColor('#fff0f0') === '#1f2937', 'Expected dark text on #fff0f0');
  assert(contrastTextColor('#fcbba1') === '#1f2937', 'Expected dark text on #fcbba1');
  assert(contrastTextColor('#fb6a4a') === '#1f2937', 'Expected dark text on #fb6a4a');
  assert(contrastTextColor('#cb181d') === '#ffffff', 'Expected white text on #cb181d');
  assert(contrastTextColor('#67000d') === '#ffffff', 'Expected white text on #67000d');
});

// --- pickScaleBar tests ---
test('pickScaleBar: chooses nice round distances within 60-140px and shrinks on zoom-in', () => {
  const validKm = new Set(SCALE_BAR_DISTANCES_KM);
  const worldScale = pickScaleBar(0.023);
  const europeScale = pickScaleBar(0.11);
  const deepScale = pickScaleBar(0.45);

  for (const s of [worldScale, europeScale, deepScale]) {
    assert(s !== null, 'Expected non-null scale result');
    assert(validKm.has(s.km), `Expected nice round km, got ${s.km}`);
    assert(s.widthPx >= 60 && s.widthPx <= 140, `Expected 60..140px, got ${s.widthPx}`);
  }
  assert(europeScale.km < worldScale.km, `Expected europe (${europeScale.km}) < world (${worldScale.km})`);
  assert(deepScale.km < europeScale.km, `Expected deep (${deepScale.km}) < europe (${europeScale.km})`);
  assert(pickScaleBar(0) === null && pickScaleBar(-5) === null && pickScaleBar(NaN) === null, 'Invalid pxPerKm returns null');
});

// --- classifyWheel tests ---
test('classifyWheel: distinguishes trackpad pinch, trackpad pan, and mouse wheel zoom', () => {
  assert(
    classifyWheel({ ctrlKey: true, deltaMode: 0, deltaX: 0, deltaY: -20 }) === 'pinch',
    'ctrlKey wheel should classify as pinch'
  );
  assert(
    classifyWheel({ ctrlKey: false, deltaMode: 1, deltaX: 0, deltaY: 3 }) === 'zoom',
    'deltaMode 1 (line) should classify as zoom'
  );
  assert(
    classifyWheel({ ctrlKey: false, deltaMode: 0, deltaX: 0, deltaY: 100 }) === 'zoom',
    'integer large deltaY with deltaX=0 should classify as zoom'
  );
  assert(
    classifyWheel({ ctrlKey: false, deltaMode: 0, deltaX: 3.5, deltaY: -12.25 }) === 'pan',
    'fractional deltaX/deltaY should classify as pan'
  );
  assert(
    classifyWheel({ ctrlKey: false, deltaMode: 0, deltaX: 0, deltaY: 4 }) === 'pan',
    'small deltaY should classify as pan'
  );
});

// --- locations & game state sanity tests ---
test('locations: at least 190 curated locations, unique names, valid lat/lng, and pickLocations(5) returns 5 distinct', () => {
  assert(LOCATIONS.length >= 190, `Expected >= 190 locations, got ${LOCATIONS.length}`);
  const allNames = new Set();
  for (const loc of LOCATIONS) {
    assert(typeof loc.name === 'string' && loc.name.trim().length > 0, 'Location name must be non-empty');
    assert(!allNames.has(loc.name), `Duplicate location name: ${loc.name}`);
    allNames.add(loc.name);
    assert(
      Number.isFinite(loc.lat) && loc.lat >= -90 && loc.lat <= 90,
      `Invalid lat ${loc.lat} for ${loc.name}`
    );
    assert(
      Number.isFinite(loc.lng) && loc.lng >= -180 && loc.lng <= 180,
      `Invalid lng ${loc.lng} for ${loc.name}`
    );
  }
  const picked = pickLocations(5);
  assert(picked.length === 5, `Expected 5 locations, got ${picked.length}`);
  const names = new Set(picked.map((l) => l.name));
  assert(names.size === 5, 'Expected 5 distinct locations');
});

test('locations: every location has a valid Korean continent from the 6 continents', () => {
  const validSet = new Set(VALID_CONTINENTS);
  assert(validSet.size === 6, `Expected 6 valid continents, got ${validSet.size}`);
  const seen = new Set();
  for (const loc of LOCATIONS) {
    assert(
      typeof loc.continent === 'string' && validSet.has(loc.continent),
      `Invalid continent "${loc.continent}" for ${loc.name}`
    );
    seen.add(loc.continent);
  }
  assert(seen.size === 6, `Expected all 6 continents represented, got ${seen.size}`);
});

test('GameState: ignores guesses before sceneReady, scores best try, ends early under 300km', () => {
  const game = new GameState();
  const sample = LOCATIONS.slice(0, 5);
  game.startNewGame(sample);

  assert(game.submitGuess({ lat: 0, lng: 0 }) === null, 'Should ignore before sceneReady');

  game.setSceneReady({ lat: sample[0].lat, lng: sample[0].lng });
  const r1 = game.submitGuess({ lat: 0, lng: 0 });
  assert(r1 !== null && !r1.questionOver, 'First far guess should continue');

  const r2 = game.submitGuess({ lat: sample[0].lat + 0.05, lng: sample[0].lng });
  assert(r2 !== null && r2.questionOver && r2.currentBestScore === 5000, 'Guess < 300km should end question with 5000');
  assert(game.continentHint === null, 'Hint should not reveal when question ends on 2nd guess');
  assert(game.submitGuess({ lat: 0, lng: 0 }) === null, 'Should ignore after questionOver');
});

test('GameState: exposes continent hint only after 2 non-winning guesses and resets on next question', () => {
  const game = new GameState();
  const sample = LOCATIONS.slice(0, 5);
  game.startNewGame(sample);
  game.setSceneReady({ lat: sample[0].lat, lng: sample[0].lng });

  assert(game.continentHint === null, 'No hint before any guess');

  // Far guesses (antipodal area)
  const far = { lat: -sample[0].lat, lng: sample[0].lng > 0 ? sample[0].lng - 180 : sample[0].lng + 180 };
  const r1 = game.submitGuess(far);
  assert(game.continentHint === null && !r1.hintJustUnlocked, 'No hint after 1st guess');

  const r2 = game.submitGuess(far);
  assert(!r2.questionOver, '2nd far guess should not end question');
  assert(r2.hintJustUnlocked === true, 'hintJustUnlocked should be true on 2nd non-winning guess');
  assert(
    game.continentHint === sample[0].continent && r2.continentHint === sample[0].continent,
    `Expected hint "${sample[0].continent}" after 2nd guess, got "${game.continentHint}"`
  );

  // Remains visible through tries 3..5 including when question ends, without re-triggering hintJustUnlocked
  const r3 = game.submitGuess(far);
  assert(r3.hintJustUnlocked === false, 'hintJustUnlocked must be false on 3rd guess');
  const r4 = game.submitGuess(far);
  assert(r4.hintJustUnlocked === false, 'hintJustUnlocked must be false on 4th guess');
  const r5 = game.submitGuess(far);
  assert(r5.questionOver && r5.hintJustUnlocked === false, '5th guess should end question without re-unlocking hint');
  assert(game.continentHint === sample[0].continent, 'Hint stays visible for rest of question');

  // Resets on next question
  game.advance();
  assert(game.continentHint === null, 'Hint resets to null when next question starts');
});

test('intro: shows on first visit and persists dismissal under glowmap.introSeen', () => {
  const mem = new Map();
  const mockStorage = {
    getItem: (k) => (mem.has(k) ? mem.get(k) : null),
    setItem: (k, v) => mem.set(k, String(v)),
  };

  assert(INTRO_SEEN_KEY === 'glowmap.introSeen', `Unexpected key: ${INTRO_SEEN_KEY}`);
  assert(!hasSeenIntro(mockStorage), 'Fresh storage should not have seen intro');
  assert(shouldShowIntroOnLoad(mockStorage), 'Fresh visit should show intro modal');

  markIntroSeen(mockStorage);
  assert(mem.get('glowmap.introSeen') === '1', 'Should store glowmap.introSeen');
  assert(hasSeenIntro(mockStorage), 'Returning storage should have seen intro');
  assert(!shouldShowIntroOnLoad(mockStorage), 'Returning visit should skip intro modal');
});

// --- landmarks & mode tests ---
test('landmarks: 140-170 entries, required fields, allowed licenses only, unique names, valid continents/coords', () => {
  assert(
    LANDMARKS.length >= 140 && LANDMARKS.length <= 170,
    `Expected 140..170 landmarks, got ${LANDMARKS.length}`
  );
  const validContinents = new Set(VALID_CONTINENTS);
  const seenNames = new Set();
  const seenContinents = new Set();
  const seenCountries = new Set();
  const requiredStrFields = [
    'name',
    'country',
    'continent',
    'img',
    'file',
    'author',
    'license',
    'licenseUrl',
    'sourceUrl',
  ];

  for (const item of LANDMARKS) {
    for (const field of requiredStrFields) {
      assert(
        typeof item[field] === 'string' && item[field].trim().length > 0,
        `Missing or empty "${field}" for ${item.name || '(unnamed)'}`
      );
    }
    assert(!seenNames.has(item.name), `Duplicate landmark name: ${item.name}`);
    seenNames.add(item.name);
    seenCountries.add(item.country);

    assert(
      validContinents.has(item.continent),
      `Invalid continent "${item.continent}" for ${item.name}`
    );
    seenContinents.add(item.continent);

    assert(
      Number.isFinite(item.lat) && item.lat >= -90 && item.lat <= 90,
      `Invalid lat ${item.lat} for ${item.name}`
    );
    assert(
      Number.isFinite(item.lng) && item.lng >= -180 && item.lng <= 180,
      `Invalid lng ${item.lng} for ${item.name}`
    );
    assert(
      ALLOWED_LICENSE_PATTERN.test(item.license),
      `Disallowed license "${item.license}" for ${item.name}`
    );
    assert(
      !/\b(NC|ND|GFDL|FAL|KOGL|FAIR)\b/i.test(item.license),
      `Forbidden license token in "${item.license}" for ${item.name}`
    );
    assert(
      item.img.startsWith('https://upload.wikimedia.org/'),
      `Expected upload.wikimedia.org img URL for ${item.name}, got ${item.img}`
    );
    assert(
      item.sourceUrl.startsWith('https://commons.wikimedia.org/'),
      `Expected commons.wikimedia.org sourceUrl for ${item.name}, got ${item.sourceUrl}`
    );
    assert(
      !/<[^>]+>/.test(item.author),
      `Unstripped HTML in author "${item.author}" for ${item.name}`
    );
  }

  assert(seenContinents.size === 6, `Expected all 6 continents, got ${seenContinents.size}`);
  assert(seenCountries.size >= 45, `Expected >= 45 countries, got ${seenCountries.size}`);

  const picked = pickLandmarks(5);
  assert(picked.length === 5, `Expected 5 picked landmarks, got ${picked.length}`);
  assert(new Set(picked.map((x) => x.name)).size === 5, 'Expected 5 distinct picked landmarks');
});

test('mode: persists selected mode under glowmap.mode and defaults to satellite', () => {
  const mem = new Map();
  const mockStorage = {
    getItem: (k) => (mem.has(k) ? mem.get(k) : null),
    setItem: (k, v) => mem.set(k, String(v)),
  };

  assert(MODE_STORAGE_KEY === 'glowmap.mode', `Unexpected key: ${MODE_STORAGE_KEY}`);
  assert(loadSavedMode(mockStorage) === GAME_MODES.SATELLITE, 'Default mode should be satellite');

  saveMode(GAME_MODES.LANDMARK, mockStorage);
  assert(mem.get('glowmap.mode') === 'landmark', 'Should store landmark mode');
  assert(loadSavedMode(mockStorage) === GAME_MODES.LANDMARK, 'Should load saved landmark mode');

  saveMode(GAME_MODES.US_STATE, mockStorage);
  assert(mem.get('glowmap.mode') === 'usstate', 'Should store usstate mode');
  assert(loadSavedMode(mockStorage) === GAME_MODES.US_STATE, 'Should load saved usstate mode');

  mem.set('glowmap.mode', 'invalid-mode');
  assert(loadSavedMode(mockStorage) === GAME_MODES.SATELLITE, 'Invalid value falls back to satellite');

  assert(oppositeMode(GAME_MODES.SATELLITE) === GAME_MODES.LANDMARK, 'Opposite of satellite is landmark');
  assert(oppositeMode(GAME_MODES.LANDMARK) === GAME_MODES.SATELLITE, 'Opposite of landmark is satellite');
});

// --- US states mode tests ---
test('usstates: >=120 entries, required fields, allowed licenses, all 48 states, lower-48 bbox', () => {
  assert(US_LANDMARKS.length >= 120, `Expected >= 120 US landmarks, got ${US_LANDMARKS.length}`);
  const validStates = new Set(Object.keys(US_STATE_KO));
  assert(validStates.size === 48, `Expected 48 states in US_STATE_KO, got ${validStates.size}`);
  const validRegions = new Set(US_REGIONS);
  const seenStates = new Set();
  const seenNames = new Set();

  const strFields = [
    'name',
    'nameEn',
    'state',
    'stateKo',
    'region',
    'img',
    'file',
    'author',
    'license',
    'licenseUrl',
    'sourceUrl',
  ];

  for (const item of US_LANDMARKS) {
    for (const f of strFields) {
      assert(
        typeof item[f] === 'string' && item[f].trim().length > 0,
        `Missing or empty "${f}" for ${item.name || '(unnamed)'}`
      );
    }
    assert(!seenNames.has(item.name), `Duplicate US landmark name: ${item.name}`);
    seenNames.add(item.name);

    assert(validStates.has(item.state), `Invalid state "${item.state}" for ${item.name}`);
    assert(
      item.stateKo === US_STATE_KO[item.state],
      `Mismatched stateKo "${item.stateKo}" for ${item.state}`
    );
    seenStates.add(item.state);

    assert(validRegions.has(item.region), `Invalid region "${item.region}" for ${item.name}`);
    assert(
      Number.isFinite(item.lat) &&
        item.lat >= US_LOWER48_BOUNDS.minLat &&
        item.lat <= US_LOWER48_BOUNDS.maxLat,
      `lat ${item.lat} outside lower-48 bounds for ${item.name}`
    );
    assert(
      Number.isFinite(item.lng) &&
        item.lng >= US_LOWER48_BOUNDS.minLng &&
        item.lng <= US_LOWER48_BOUNDS.maxLng,
      `lng ${item.lng} outside lower-48 bounds for ${item.name}`
    );
    assert(
      US_ALLOWED_LICENSE_PATTERN.test(item.license),
      `Disallowed license "${item.license}" for ${item.name}`
    );
    assert(
      item.img.startsWith('https://upload.wikimedia.org/') && item.img.includes('/thumb/'),
      `Expected Wikimedia Commons thumb URL for ${item.name}, got ${item.img}`
    );
    assert(
      item.sourceUrl.startsWith('https://commons.wikimedia.org/'),
      `Expected Commons sourceUrl for ${item.name}`
    );
    assert(!/<[^>]+>/.test(item.author), `Unstripped HTML in author for ${item.name}`);
  }

  assert(seenStates.size === 48, `Expected all 48 contiguous states, got ${seenStates.size}`);

  const picked5 = pickUsLandmarks(5);
  assert(picked5.length === 5, `Expected 5 picked US landmarks, got ${picked5.length}`);
  assert(new Set(picked5.map((x) => x.state)).size === 5, 'Expected 5 distinct states in a game');
});

test('usstates: every state matches a lower-48 feature name in us-atlas@3 states-10m.json', async () => {
  const resp = await fetch(US_ATLAS_URL);
  assert(resp.ok, `Failed to fetch us-atlas: HTTP ${resp.status}`);
  const topo = await resp.json();
  const geoms = topo?.objects?.states?.geometries || [];
  const atlasLower48 = new Set(
    geoms
      .filter((g) => {
        const id = Number(g.id);
        return Number.isFinite(id) && id <= 56 && id !== 2 && id !== 15 && id !== 11;
      })
      .map((g) => g.properties?.name)
      .filter(Boolean)
  );
  assert(atlasLower48.size === 48, `Expected 48 atlas lower-48 states, got ${atlasLower48.size}`);
  for (const item of US_LANDMARKS) {
    assert(
      atlasLower48.has(item.state),
      `State "${item.state}" not found in us-atlas lower-48 features`
    );
  }
});

test('usgame: scoreForUsDistance and US color curve match US scale', () => {
  assert(scoreForUsDistance(0, false) === 5000, 'score(0) should be 5000');
  assert(scoreForUsDistance(1800, true) === 5000, 'correct state always scores 5000');
  assert(
    Math.abs(scoreForUsDistance(500, false) - 1839) <= 1,
    `Expected score(500) ≈ 1839, got ${scoreForUsDistance(500, false)}`
  );
  assert(
    Math.abs(scoreForUsDistance(1000, false) - 677) <= 1,
    `Expected score(1000) ≈ 677, got ${scoreForUsDistance(1000, false)}`
  );
  assert(scoreForUsDistance(2500, false) < 40, 'score(2500) should be < 40');

  assert(colorForUsDistance(0).toLowerCase() === '#67000d', 'US color(0) === #67000d');
  assert(colorForUsDistance(2000).toLowerCase() === '#fff0f0', 'US color(2000) === #fff0f0');
  assert(colorForUsDistance(3500).toLowerCase() === '#fff0f0', 'US color(3500) === #fff0f0');
  const t150 = colorIntensityForUsDistance(150);
  assert(t150 >= 0.8 && t150 <= 0.9, `Expected deep red intensity at 150km, got ${t150}`);
  const { g: g150 } = parseHexRgb(colorForUsDistance(150));
  assert(g150 <= 40, `Expected deep red (G<=40) at 150km, got G=${g150}`);
});

test('UsGameState: instant win on correct state, region hint after 2 wrong tries, resets on advance', () => {
  const g = new UsGameState();
  const sample = pickUsLandmarks(5);
  g.startNewGame(sample);
  g.setSceneReady({ lat: sample[0].lat, lng: sample[0].lng });

  const wrongState = sample[1].state;
  const wrongStateKo = sample[1].stateKo;

  const r1 = g.submitGuess({
    lat: sample[1].lat,
    lng: sample[1].lng,
    stateName: wrongState,
    stateKo: wrongStateKo,
  });
  assert(r1 && !r1.questionOver && !r1.hintJustUnlocked && g.regionHint === null, '1st wrong guess should not unlock hint');

  const r2 = g.submitGuess({
    lat: sample[2].lat,
    lng: sample[2].lng,
    stateName: sample[2].state,
    stateKo: sample[2].stateKo,
  });
  assert(
    r2 && !r2.questionOver && r2.hintJustUnlocked && g.regionHint === `${sample[0].region} 지역`,
    `2nd wrong guess should unlock region hint "${sample[0].region} 지역", got "${g.regionHint}"`
  );

  const r3 = g.submitGuess({
    lat: sample[0].lat + 0.8,
    lng: sample[0].lng,
    stateName: sample[0].state,
    stateKo: sample[0].stateKo,
  });
  assert(
    r3 && r3.questionOver && r3.guess.isCorrectState && r3.questionSummary.score === 5000,
    'Correct state click must end question immediately with 5000'
  );

  g.advance();
  assert(g.regionHint === null && g.guesses.length === 0, 'Advance must clear region hint and guesses');
});

// --- Continent table, country IDs, difficulty & config persistence tests ---
test('continents: covers every non-Antarctica world-atlas 50m feature with land area', async () => {
  const resp = await fetch('https://cdn.jsdelivr.net/npm/world-atlas@2.0.2/countries-50m.json');
  assert(resp.ok, `Failed to fetch world-atlas: HTTP ${resp.status}`);
  const topo = await resp.json();
  const geoms = topo?.objects?.countries?.geometries || [];
  const validConts = new Set(VALID_CONTINENTS);
  let checked = 0;
  for (const g of geoms) {
    if (String(g.id) === '010' || g.properties?.name === 'Antarctica') continue;
    const hasArcs =
      (Array.isArray(g.arcs) && g.arcs.length > 0) ||
      (Array.isArray(g.geometries) && g.geometries.length > 0);
    if (!hasArcs) continue;
    const cont = continentForFeature(g);
    assert(
      cont && validConts.has(cont),
      `Missing or invalid continent "${cont}" for world-atlas feature id=${g.id} name=${g.properties?.name}`
    );
    checked += 1;
  }
  assert(checked >= 230, `Expected >= 230 world-atlas features checked, got ${checked}`);
});

test('continents: Russia 60°E and Turkey Thrace/Bosphorus click-point rules + ocean null', () => {
  // Russia
  assert(
    continentForClick({ countryId: '643', countryName: 'Russia', lat: 55.75, lng: 37.62 }) === '유럽',
    'Moscow (37.62°E) must be 유럽'
  );
  assert(
    continentForClick({ countryId: '643', countryName: 'Russia', lat: 56.84, lng: 59.9 }) === '유럽',
    'West of 60°E must be 유럽'
  );
  assert(
    continentForClick({ countryId: '643', countryName: 'Russia', lat: 56.84, lng: 60.6 }) === '아시아',
    'Yekaterinburg (60.6°E) must be 아시아'
  );
  assert(
    continentForClick({ countryId: '643', countryName: 'Russia', lat: 43.12, lng: 131.89 }) === '아시아',
    'Vladivostok must be 아시아'
  );

  // Turkey
  assert(isEuropeanTurkey(41.67, 26.56) === true, 'Edirne (Thrace) must be European Turkey');
  assert(isEuropeanTurkey(41.0083, 28.98) === true, 'Hagia Sophia (west of Bosphorus) must be European Turkey');
  assert(isEuropeanTurkey(40.99, 29.03) === false, 'Kadikoy (east of Bosphorus) must be Asian Turkey');
  assert(isEuropeanTurkey(39.93, 32.86) === false, 'Ankara must be Asian Turkey');
  assert(
    continentForClick({ countryId: '792', countryName: 'Turkey', lat: 41.01, lng: 28.97 }) === '유럽',
    'European Istanbul must be 유럽'
  );
  assert(
    continentForClick({ countryId: '792', countryName: 'Turkey', lat: 38.64, lng: 34.83 }) === '아시아',
    'Cappadocia must be 아시아'
  );

  // Ocean click
  assert(
    continentForClick({ countryId: null, countryName: null, lat: 0, lng: -140 }) === null,
    'Ocean click must have null continent'
  );
});

test('countryids: every location and landmark resolves to a real world-atlas 50m feature id', async () => {
  const resp = await fetch('https://cdn.jsdelivr.net/npm/world-atlas@2.0.2/countries-50m.json');
  assert(resp.ok, `Failed to fetch world-atlas: HTTP ${resp.status}`);
  const topo = await resp.json();
  const geoms = topo?.objects?.countries?.geometries || [];
  const atlasIds = new Set(geoms.filter((g) => g.id != null).map((g) => String(g.id)));

  for (const loc of [...LOCATIONS, ...LANDMARKS]) {
    const cid = resolveCountryId(loc);
    assert(cid && atlasIds.has(cid), `Entry "${loc.name}" (${loc.country}) failed to resolve to real atlas id: ${cid}`);
  }
});

test('difficulty: per-difficulty correctness rules including 50km tiny-country rule', () => {
  assert(COUNTRY_TINY_TOLERANCE_KM === 50, 'Tiny-country tolerance should be 50 km');

  // World easy (continent)
  assert(isWorldEasyCorrect('유럽', '유럽') === true, 'Same continent = correct');
  assert(isWorldEasyCorrect('아시아', '유럽') === false, 'Different continent = wrong');
  assert(isWorldEasyCorrect(null, '유럽') === false, 'Ocean click = wrong');

  // World normal (country + 50km tiny-country rule)
  assert(isWorldNormalCorrect('250', '250', 600) === true, 'Matching country id = correct');
  assert(isWorldNormalCorrect('458', '702', 18) === true, 'Click < 50km near tiny country (Singapore) = correct');
  assert(isWorldNormalCorrect(null, '702', 49.9) === true, 'Ocean click < 50km near tiny island = correct');
  assert(isWorldNormalCorrect('458', '702', 55) === false, 'Wrong country >= 50km = wrong');

  // World hard (300km)
  assert(isWorldHardCorrect(299.9) === true && isWorldHardCorrect(300) === false, 'World hard threshold is < 300km');

  // US normal (state) & hard (300km)
  assert(isUsNormalCorrect('California', 'California') === true, 'Same state = correct');
  assert(isUsNormalCorrect('Nevada', 'California') === false, 'Different state = wrong');
  assert(isUsHardCorrect(99) === true && isUsHardCorrect(100) === false, 'US hard threshold is < 100km');

  // Unified dispatcher + ModeGameState hint skipping in world easy
  const easyCfg = { map: MAP_TYPES.WORLD, photo: PHOTO_TYPES.LANDMARK, worldDifficulty: DIFFICULTIES.EASY, usDifficulty: DIFFICULTIES.NORMAL };
  assert(
    isGuessCorrectForConfig(easyCfg, { clickedContinent: '유럽', clickedCountryId: '250', km: 2000 }, { continent: '유럽', country: '독일' }, '276') === true,
    'World easy accepts matching continent'
  );

  const st = new ModeGameState(easyCfg);
  const euroLoc = LANDMARKS.find((l) => l.continent === '유럽');
  st.startNewGame([euroLoc, ...LANDMARKS.slice(0, 4)], easyCfg);
  st.setSceneReady({ lat: euroLoc.lat, lng: euroLoc.lng });
  st.submitGuess({ lat: 35, lng: 139, countryId: '392', countryName: 'Japan' });
  const r2 = st.submitGuess({ lat: 37, lng: 127, countryId: '410', countryName: 'South Korea' });
  assert(!r2.hintJustUnlocked && st.activeHint === null, 'World easy must NEVER unlock continent hint');
  const r3 = st.submitGuess({ lat: 48.8, lng: 2.3, countryId: '250', countryName: 'France' });
  assert(
    r3.questionOver && r3.guess.hitPerfect && r3.guess.baseScore === 500 && r3.guess.score >= 500 && r3.guess.score <= 1500,
    `World easy try 3 should end immediately with attempt+accuracy score, got ${JSON.stringify(r3.guess)}`
  );
});

test('difficulty: scoreForAttempt matches attempt base + accuracy bonus formula, wrong-click cap <= 500, and leaves Hard unchanged', () => {
  assert(WRONG_CLICK_SCORE_CAP === 500, 'Wrong click cap should be 500');

  // World 보통 (normal)
  assert(
    scoreForAttempt({ map: MAP_TYPES.WORLD, difficulty: DIFFICULTIES.NORMAL, tryIndex: 0, correct: true, km: 0 }) === 5000,
    'World normal try 1 at 0 km must be 5000'
  );
  assert(
    scoreForAttempt({ map: MAP_TYPES.WORLD, difficulty: DIFFICULTIES.NORMAL, tryIndex: 0, correct: true, km: 200 }) === 4670,
    `World normal try 1 at 200 km must be 4670, got ${scoreForAttempt({ map: MAP_TYPES.WORLD, difficulty: DIFFICULTIES.NORMAL, tryIndex: 0, correct: true, km: 200 })}`
  );

  // World 쉬움 (easy)
  assert(
    scoreForAttempt({ map: MAP_TYPES.WORLD, difficulty: DIFFICULTIES.EASY, tryIndex: 1, correct: true, km: 1500 }) === 2368,
    `World easy try 2 at 1500 km must be 2368, got ${scoreForAttempt({ map: MAP_TYPES.WORLD, difficulty: DIFFICULTIES.EASY, tryIndex: 1, correct: true, km: 1500 })}`
  );

  // US 보통 (normal)
  assert(
    scoreForAttempt({ map: MAP_TYPES.US, difficulty: DIFFICULTIES.NORMAL, tryIndex: 2, correct: true, km: 100 }) === 2607,
    `US normal try 3 at 100 km must be 2607, got ${scoreForAttempt({ map: MAP_TYPES.US, difficulty: DIFFICULTIES.NORMAL, tryIndex: 2, correct: true, km: 100 })}`
  );

  // Wrong-click cap <= 500 on easy/normal even when very close
  for (const [m, d, km] of [
    [MAP_TYPES.WORLD, DIFFICULTIES.EASY, 50],
    [MAP_TYPES.WORLD, DIFFICULTIES.NORMAL, 80],
    [MAP_TYPES.US, DIFFICULTIES.NORMAL, 20],
    [MAP_TYPES.WORLD, DIFFICULTIES.NORMAL, 3000],
  ]) {
    const s = scoreForAttempt({ map: m, difficulty: d, tryIndex: 0, correct: false, km });
    assert(s <= 500 && s >= 0, `Wrong click (${m}/${d} at ${km}km) must be <= 500, got ${s}`);
  }

  // Hard modes unchanged (300km instant 5000, distance score otherwise)
  assert(
    scoreForAttempt({ map: MAP_TYPES.WORLD, difficulty: DIFFICULTIES.HARD, tryIndex: 4, correct: true, km: 250 }) === 5000,
    'World hard correct (<300km) must be 5000 even on try 5'
  );
  assert(
    scoreForAttempt({ map: MAP_TYPES.WORLD, difficulty: DIFFICULTIES.HARD, tryIndex: 0, correct: false, km: 2000 }) === scoreForDistance(2000),
    'World hard miss must use unchanged world distance score'
  );
  assert(
    scoreForAttempt({ map: MAP_TYPES.US, difficulty: DIFFICULTIES.HARD, tryIndex: 3, correct: true, km: 80 }) === 5000,
    'US hard correct (<100km) must be 5000'
  );
  assert(
    scoreForAttempt({ map: MAP_TYPES.US, difficulty: DIFFICULTIES.HARD, tryIndex: 0, correct: false, km: 500 }) === scoreForUsDistance(500, false),
    'US hard miss must use unchanged US distance score'
  );

  // ModeGameState picks best try and ends on correct
  const wnCfg = { map: MAP_TYPES.WORLD, worldPhoto: PHOTO_TYPES.SATELLITE, worldDifficulty: DIFFICULTIES.NORMAL, usDifficulty: DIFFICULTIES.NORMAL };
  const gs = new ModeGameState(wnCfg);
  const france = LOCATIONS.find((l) => l.country === '프랑스');
  gs.startNewGame([france, ...LOCATIONS.slice(0, 4)], wnCfg);
  gs.setSceneReady({ lat: france.lat, lng: france.lng });

  const w1 = gs.submitGuess({ lat: 52.52, lng: 13.4, countryId: '276', countryName: 'Germany' });
  assert(!w1.questionOver && w1.guess.score <= 500, `Wrong country must be capped <= 500, got ${w1.guess.score}`);

  const w2 = gs.submitGuess({ lat: france.lat, lng: france.lng, countryId: '250', countryName: 'France' });
  assert(
    w2.questionOver &&
      w2.guess.score === 4000 &&
      w2.guess.baseScore === 3000 &&
      w2.guess.accuracyBonus === 1000 &&
      w2.questionSummary.correctTryNumber === 2 &&
      w2.questionSummary.score === 4000,
    `World normal try 2 exact click should be 3000+1000=4000, got ${JSON.stringify(w2.guess)}`
  );
});

test('difficulty: config persistence keeps world/US photo & difficulty separate and migrates legacy formats', () => {
  const mem = new Map();
  const mockStorage = {
    getItem: (k) => (mem.has(k) ? mem.get(k) : null),
    setItem: (k, v) => mem.set(k, String(v)),
  };

  // Legacy 'landmark'
  mem.set(LEGACY_MODE_KEY, 'landmark');
  const fromLandmark = loadSavedConfig(mockStorage);
  assert(
    fromLandmark.map === MAP_TYPES.WORLD &&
      fromLandmark.worldPhoto === PHOTO_TYPES.LANDMARK &&
      fromLandmark.usPhoto === PHOTO_TYPES.LANDMARK &&
      fromLandmark.worldDifficulty === DIFFICULTIES.HARD,
    `Legacy landmark migration failed: ${JSON.stringify(fromLandmark)}`
  );

  // Legacy 'usstate'
  mem.set(LEGACY_MODE_KEY, 'usstate');
  const fromUs = loadSavedConfig(mockStorage);
  assert(
    fromUs.map === MAP_TYPES.US &&
      fromUs.usPhoto === PHOTO_TYPES.LANDMARK &&
      fromUs.usDifficulty === DIFFICULTIES.NORMAL,
    `Legacy usstate migration failed: ${JSON.stringify(fromUs)}`
  );

  // Previous glowmap.config format with single `photo` key migrates cleanly to worldPhoto + usPhoto
  mem.set(
    CONFIG_STORAGE_KEY,
    JSON.stringify({
      map: MAP_TYPES.WORLD,
      photo: PHOTO_TYPES.LANDMARK,
      worldDifficulty: DIFFICULTIES.NORMAL,
      usDifficulty: DIFFICULTIES.HARD,
    })
  );
  const migratedPhoto = loadSavedConfig(mockStorage);
  assert(
    migratedPhoto.map === MAP_TYPES.WORLD &&
      migratedPhoto.worldPhoto === PHOTO_TYPES.LANDMARK &&
      migratedPhoto.usPhoto === PHOTO_TYPES.LANDMARK &&
      migratedPhoto.worldDifficulty === DIFFICULTIES.NORMAL &&
      migratedPhoto.usDifficulty === DIFFICULTIES.HARD,
    `Single photo migration failed: ${JSON.stringify(migratedPhoto)}`
  );

  // Save separate world & US photo types and difficulties
  saveConfig(
    {
      map: MAP_TYPES.US,
      worldPhoto: PHOTO_TYPES.LANDMARK,
      usPhoto: PHOTO_TYPES.SATELLITE,
      worldDifficulty: DIFFICULTIES.EASY,
      usDifficulty: DIFFICULTIES.HARD,
    },
    mockStorage
  );
  const loaded = loadSavedConfig(mockStorage);
  assert(
    loaded.map === MAP_TYPES.US &&
      loaded.worldPhoto === PHOTO_TYPES.LANDMARK &&
      loaded.usPhoto === PHOTO_TYPES.SATELLITE &&
      getActivePhoto(loaded) === PHOTO_TYPES.SATELLITE &&
      loaded.worldDifficulty === DIFFICULTIES.EASY &&
      loaded.usDifficulty === DIFFICULTIES.HARD,
    `Separate world/US photo & difficulty persistence failed: ${JSON.stringify(loaded)}`
  );

  // Header combo labels for US satellite
  assert(
    formatHeaderComboDesktop(loaded) === '🇺🇸 미국 · 🛰️ 위성 · 어려움',
    `Unexpected US sat desktop combo: ${formatHeaderComboDesktop(loaded)}`
  );
  assert(
    formatHeaderComboMobile(loaded) === '🇺🇸🛰️ 어려움',
    `Unexpected US sat mobile combo: ${formatHeaderComboMobile(loaded)}`
  );

  // US hard glow radius is 150 km
  assert(
    US_HARD_GLOW_RADIUS_KM === 150 && US_GLOW_RADIUS_KM === 150,
    `Expected US hard glow radius 150km, got difficulty=${US_HARD_GLOW_RADIUS_KM}, usmap=${US_GLOW_RADIUS_KM}`
  );

  // Corrupted JSON fallback
  mem.set(CONFIG_STORAGE_KEY, '{broken json');
  mem.set(LEGACY_MODE_KEY, 'unknown-garbage');
  const fallback = loadSavedConfig(mockStorage);
  assert(
    fallback.map === MAP_TYPES.WORLD &&
      fallback.worldPhoto === PHOTO_TYPES.SATELLITE &&
      fallback.usPhoto === PHOTO_TYPES.LANDMARK &&
      fallback.worldDifficulty === DIFFICULTIES.HARD &&
      fallback.usDifficulty === DIFFICULTIES.NORMAL,
    `Invalid fallback failed: ${JSON.stringify(fallback)}`
  );
});

test('uslocations: >=120 entries, required shape, >=2 per contiguous state, unique names, valid regions', () => {
  assert(US_LOCATIONS.length >= 120, `Expected >= 120 US satellite locations, got ${US_LOCATIONS.length}`);
  const validStates = new Set(Object.keys(US_STATE_KO));
  const validRegions = new Set(US_REGIONS);
  const countsByState = new Map();
  const seenNames = new Set();

  for (const state of validStates) {
    assert(
      validRegions.has(US_STATE_REGION[state]),
      `US_STATE_REGION missing valid region for ${state}`
    );
    countsByState.set(state, 0);
  }

  for (const item of US_LOCATIONS) {
    assert(typeof item.name === 'string' && item.name.trim().length > 0, 'name must be non-empty');
    assert(!seenNames.has(item.name), `Duplicate US satellite spot name: ${item.name}`);
    seenNames.add(item.name);

    assert(validStates.has(item.state), `Invalid state "${item.state}" for ${item.name}`);
    assert(
      item.stateKo === US_STATE_KO[item.state],
      `Mismatched stateKo "${item.stateKo}" for ${item.state}`
    );
    assert(
      validRegions.has(item.region) && item.region === US_STATE_REGION[item.state],
      `Region mismatch "${item.region}" for ${item.state} (${item.name})`
    );
    assert(
      Number.isFinite(item.lat) &&
        item.lat >= US_LOWER48_BOUNDS.minLat &&
        item.lat <= US_LOWER48_BOUNDS.maxLat,
      `lat ${item.lat} outside lower-48 bounds for ${item.name}`
    );
    assert(
      Number.isFinite(item.lng) &&
        item.lng >= US_LOWER48_BOUNDS.minLng &&
        item.lng <= US_LOWER48_BOUNDS.maxLng,
      `lng ${item.lng} outside lower-48 bounds for ${item.name}`
    );
    countsByState.set(item.state, countsByState.get(item.state) + 1);
  }

  for (const [state, count] of countsByState.entries()) {
    assert(count >= 2, `Expected >= 2 US satellite spots in ${state}, got ${count}`);
  }

  const picked5 = pickUsLocations(5);
  assert(picked5.length === 5, `Expected 5 picked US satellite spots, got ${picked5.length}`);
  assert(new Set(picked5.map((x) => x.state)).size === 5, 'Expected 5 distinct states in US satellite game');
});

test('uslocations: every spot lies inside its state polygon in us-atlas@3 states-10m.json', async () => {
  const d3 = window.d3;
  const topojson = window.topojson;
  assert(d3 && topojson, 'tests.html must load d3 and topojson-client');

  const resp = await fetch(US_ATLAS_URL);
  assert(resp.ok, `Failed to fetch us-atlas: HTTP ${resp.status}`);
  const topo = await resp.json();
  const statesGeo = topojson.feature(topo, topo.objects.states);
  const byName = new Map();
  for (const feat of statesGeo.features) {
    if (feat?.properties?.name) {
      byName.set(feat.properties.name, feat);
    }
  }

  for (const item of US_LOCATIONS) {
    const feat = byName.get(item.state);
    assert(feat, `Missing us-atlas feature for state ${item.state}`);
    assert(
      d3.geoContains(feat, [item.lng, item.lat]),
      `US satellite spot "${item.name}" (${item.lat}, ${item.lng}) is outside ${item.state} polygon`
    );
  }
});

test('difficulty: ModeGameState exposes raw hintRegion on US mode after 2 wrong tries and clears on advance', () => {
  const cfg = {
    map: MAP_TYPES.US,
    worldPhoto: PHOTO_TYPES.SATELLITE,
    usPhoto: PHOTO_TYPES.SATELLITE,
    worldDifficulty: DIFFICULTIES.HARD,
    usDifficulty: DIFFICULTIES.NORMAL,
  };
  const st = new ModeGameState(cfg);
  const sample = pickUsLocations(5);
  st.startNewGame(sample, cfg);
  st.setSceneReady({ lat: sample[0].lat, lng: sample[0].lng });

  const r1 = st.submitGuess({
    lat: sample[1].lat,
    lng: sample[1].lng,
    stateName: sample[1].state,
    stateKo: sample[1].stateKo,
  });
  assert(!r1.hintJustUnlocked && r1.hintRegion === null, '1st wrong US try must not expose hintRegion');

  const r2 = st.submitGuess({
    lat: sample[2].lat,
    lng: sample[2].lng,
    stateName: sample[2].state,
    stateKo: sample[2].stateKo,
  });
  assert(
    r2.hintJustUnlocked &&
      r2.hintRegion === sample[0].region &&
      r2.continentHint === `${sample[0].region} 지역`,
    `2nd wrong US try must expose raw hintRegion "${sample[0].region}", got "${r2.hintRegion}"`
  );

  const r3 = st.submitGuess({
    lat: sample[0].lat,
    lng: sample[0].lng,
    stateName: sample[0].state,
    stateKo: sample[0].stateKo,
  });
  assert(
    r3.questionOver && r3.guess.score === 3000 && r3.guess.baseScore === 2000 && r3.guess.accuracyBonus === 1000,
    `Correct US state on try 3 at 0km must be 2000+1000=3000, got ${JSON.stringify(r3.guess)}`
  );
  st.advance();
  assert(st.activeHint === null && st.guesses.length === 0, 'Advance must clear US hint');
});

// --- Leaderboard tests (strictly using fake fetch; never hitting live POST) ---
test('leaderboard: modeKeyForConfig maps all 10 combinations correctly', () => {
  const cases = [
    [{ map: 'world', worldPhoto: 'satellite', worldDifficulty: 'easy' }, 'world-satellite-easy'],
    [{ map: 'world', worldPhoto: 'satellite', worldDifficulty: 'normal' }, 'world-satellite-normal'],
    [{ map: 'world', worldPhoto: 'satellite', worldDifficulty: 'hard' }, 'world-satellite-hard'],
    [{ map: 'world', worldPhoto: 'landmark', worldDifficulty: 'easy' }, 'world-landmark-easy'],
    [{ map: 'world', worldPhoto: 'landmark', worldDifficulty: 'normal' }, 'world-landmark-normal'],
    [{ map: 'world', worldPhoto: 'landmark', worldDifficulty: 'hard' }, 'world-landmark-hard'],
    [{ map: 'us', usPhoto: 'satellite', usDifficulty: 'normal' }, 'us-satellite-normal'],
    [{ map: 'us', usPhoto: 'satellite', usDifficulty: 'hard' }, 'us-satellite-hard'],
    [{ map: 'us', usPhoto: 'landmark', usDifficulty: 'normal' }, 'us-landmark-normal'],
    [{ map: 'us', usPhoto: 'landmark', usDifficulty: 'hard' }, 'us-landmark-hard'],
  ];
  const seen = new Set();
  for (const [cfg, expected] of cases) {
    const got = modeKeyForConfig(cfg);
    assert(got === expected, `Expected ${expected}, got ${got}`);
    seen.add(got);
  }
  assert(
    seen.size === 10 && VALID_LEADERBOARD_MODES.length === 10,
    `Expected all 10 unique modes, got ${seen.size}`
  );
});

test('leaderboard: validateNickname enforces trim, 1-12 length, control chars, and blocklist with spacing tricks', () => {
  const ok1 = validateNickname('  서울탐험가  ');
  assert(ok1.ok && ok1.value === '서울탐험가', `Trimmed Korean nickname failed: ${JSON.stringify(ok1)}`);
  assert(validateNickname('123456789012').ok, '12-char nickname should pass');
  assert(!validateNickname('1234567890123').ok, '13-char nickname should fail');
  assert(!validateNickname('   ').ok, 'Whitespace-only nickname should fail');
  assert(!validateNickname('안녕\n하세요').ok, 'Control char nickname should fail');
  assert(!validateNickname('시 발').ok, 'Spaced Korean profanity must be blocked');
  assert(!validateNickname('씨.발!').ok, 'Symbol-padded Korean profanity must be blocked');
  assert(!validateNickname('F u C k').ok, 'Spaced/mixed-case English profanity must be blocked');
  assert(!validateNickname('s.h.1.t').ok, 'Leet/symbol English profanity must be blocked');

  // Nickname storage persistence
  const mem = new Map();
  const mockStorage = {
    getItem: (k) => (mem.has(k) ? mem.get(k) : null),
    setItem: (k, v) => mem.set(k, String(v)),
  };
  assert(NICKNAME_STORAGE_KEY === 'glowmap.nickname', 'Unexpected nickname storage key');
  saveNickname('  별빛여행  ', mockStorage);
  assert(loadSavedNickname(mockStorage) === '별빛여행', 'Saved nickname should round-trip trimmed');
  assert(formatRankDate('2026-12-21T05:00:00Z').startsWith('2026.12.'), 'formatRankDate formats YYYY.MM.DD');
});

test('leaderboard: submitScore sends exact Supabase POST and maps rate-limit & network errors to Korean', async () => {
  const calls = [];
  const okFetch = async (url, init) => {
    calls.push({ url, init });
    return new Response(null, { status: 201 });
  };

  const res = await submitScore(
    { nickname: '  지도왕  ', mode: 'world-satellite-hard', score: 21450 },
    { fetchImpl: okFetch }
  );
  assert(res.ok && res.nickname === '지도왕' && res.score === 21450, 'submitScore should succeed');
  assert(calls.length === 1, 'Expected 1 fetch call');
  assert(calls[0].url === `${SUPABASE_URL}/rest/v1/scores`, `Wrong URL: ${calls[0].url}`);
  assert(calls[0].init.method === 'POST', 'Expected POST');
  assert(calls[0].init.headers.apikey === SUPABASE_KEY, 'Missing apikey header');
  assert(calls[0].init.headers.Authorization === `Bearer ${SUPABASE_KEY}`, 'Missing Authorization header');
  assert(calls[0].init.headers.Prefer === 'return=minimal', 'Missing Prefer: return=minimal');
  assert(
    calls[0].init.body ===
      JSON.stringify({
        nickname: '지도왕',
        mode: 'world-satellite-hard',
        score: 21450,
        avatar: null,
      }),
    `Unexpected POST body: ${calls[0].init.body}`
  );

  // 400 'too many submissions' -> Korean rate limit message
  const rateLimitFetch = async () =>
    new Response(JSON.stringify({ message: 'too many submissions' }), { status: 400 });
  let rateErr = null;
  try {
    await submitScore(
      { nickname: '지도왕', mode: 'world-satellite-hard', score: 20000 },
      { fetchImpl: rateLimitFetch }
    );
  } catch (e) {
    rateErr = e;
  }
  assert(
    rateErr && rateErr.message === LEADERBOARD_ERRORS.RATE_LIMIT && rateErr.message === '잠시 후 다시 등록해 주세요',
    `Expected Korean rate limit message, got: ${rateErr?.message}`
  );

  // Network failure -> Korean network message
  const netFailFetch = async () => {
    throw new TypeError('Failed to fetch');
  };
  let netErr = null;
  try {
    await submitScore(
      { nickname: '지도왕', mode: 'world-satellite-hard', score: 20000 },
      { fetchImpl: netFailFetch }
    );
  } catch (e) {
    netErr = e;
  }
  assert(
    netErr && netErr.message === LEADERBOARD_ERRORS.NETWORK && netErr.message === '랭킹 서버에 연결할 수 없어요',
    `Expected Korean network message, got: ${netErr?.message}`
  );

  // Invalid nickname should never call fetch
  let calledOnInvalid = false;
  let invalidErr = null;
  try {
    await submitScore(
      { nickname: '시 발', mode: 'world-satellite-hard', score: 20000 },
      {
        fetchImpl: async () => {
          calledOnInvalid = true;
          return new Response(null, { status: 201 });
        },
      }
    );
  } catch (e) {
    invalidErr = e;
  }
  assert(!calledOnInvalid && invalidErr && invalidErr.code === 'invalid', 'Invalid nickname must fail before fetch');
});

test('leaderboard: fetchTop and fetchRank compute exact rank = count + 1 from Content-Range', async () => {
  const seenUrls = [];
  const fakeTopFetch = async (url, init) => {
    seenUrls.push({ url, init });
    return new Response(
      JSON.stringify([
        { mode: 'us-satellite-normal', nickname: '탐험가', score: 24500, created_at: '2026-12-21T01:00:00Z' },
      ]),
      { status: 200, headers: { 'Content-Type': 'application/json' } }
    );
  };
  const top = await fetchTop('us-satellite-normal', 10, { fetchImpl: fakeTopFetch });
  assert(top.length === 1 && top[0].nickname === '탐험가', 'fetchTop returned wrong rows');
  assert(
    seenUrls[0].url ===
      `${SUPABASE_URL}/rest/v1/leaderboard?mode=eq.us-satellite-normal&order=score.desc,created_at.asc&limit=10`,
    `Unexpected fetchTop URL: ${seenUrls[0].url}`
  );

  // fetchRank math: count 0 -> rank 1, count 22 -> rank 23, Range 0-0/14 -> rank 15
  const rankCalls = [];
  const makeRankFetch = (rangeHeader) => async (url, init) => {
    rankCalls.push({ url, init });
    return new Response(null, { status: 200, headers: { 'Content-Range': rangeHeader } });
  };
  const r1 = await fetchRank('world-satellite-hard', 25000, { fetchImpl: makeRankFetch('*/0') });
  const r23 = await fetchRank('world-satellite-hard', 18450, { fetchImpl: makeRankFetch('*/22') });
  const r15 = await fetchRank('world-satellite-hard', 19000, { fetchImpl: makeRankFetch('0-0/14') });
  assert(r1 === 1 && r23 === 23 && r15 === 15, `Expected ranks 1, 23, 15; got ${r1}, ${r23}, ${r15}`);
  assert(
    rankCalls[1].url === `${SUPABASE_URL}/rest/v1/leaderboard?mode=eq.world-satellite-hard&score=gt.18450` &&
      rankCalls[1].init.method === 'HEAD' &&
      rankCalls[1].init.headers.Prefer === 'count=exact',
    `Unexpected fetchRank request: ${JSON.stringify(rankCalls[1])}`
  );
});

test('leaderboard: isValidAvatarName & avatarPublicUrl accept UUID.(webp|jpg) and reject traversal/invalid formats', () => {
  const validWebp = '123e4567-e89b-12d3-a456-426614174000.webp';
  const validJpg = 'abcdef01-2345-6789-abcd-ef0123456789.jpg';
  assert(isValidAvatarName(validWebp) === true, 'Valid .webp UUID should pass');
  assert(isValidAvatarName(validJpg) === true, 'Valid .jpg UUID should pass');
  assert(
    avatarPublicUrl(validWebp) === `${SUPABASE_URL}/storage/v1/object/public/avatars/${validWebp}`,
    `Unexpected public URL: ${avatarPublicUrl(validWebp)}`
  );

  const badInputs = [
    null,
    undefined,
    '',
    '../123e4567-e89b-12d3-a456-426614174000.webp',
    'avatars/123e4567-e89b-12d3-a456-426614174000.webp',
    '123e4567-e89b-12d3-a456-426614174000.png',
    '123e4567-e89b-12d3-a456-426614174000.jpeg',
    '123E4567-E89B-12D3-A456-426614174000.webp',
    '123e4567-e89b-12d3-a456-426614174000.webp?x=1',
    'https://evil.example/a.webp',
    'not-a-uuid.webp',
  ];
  for (const bad of badInputs) {
    assert(isValidAvatarName(bad) === false, `Expected invalid avatar name: ${String(bad)}`);
    assert(avatarPublicUrl(bad) === null, `Expected null public URL for: ${String(bad)}`);
  }

  // Avatar localStorage helpers
  const mem = new Map();
  const mockStorage = {
    getItem: (k) => (mem.has(k) ? mem.get(k) : null),
    setItem: (k, v) => mem.set(k, String(v)),
    removeItem: (k) => mem.delete(k),
  };
  assert(AVATAR_STORAGE_KEY === 'glowmap.avatar', 'Unexpected avatar storage key');
  saveAvatar(validWebp, mockStorage);
  assert(loadSavedAvatar(mockStorage) === validWebp, 'Saved avatar should round-trip');
  clearSavedAvatar(mockStorage);
  assert(loadSavedAvatar(mockStorage) === null, 'Cleared avatar should return null');
  mem.set(AVATAR_STORAGE_KEY, '../evil.webp');
  assert(loadSavedAvatar(mockStorage) === null, 'Corrupted/traversal stored avatar must return null');
});

test('leaderboard: uploadAvatar request shape and submitScoreWithAvatar ordering + upload-failure path', async () => {
  const fixedUuid = '123e4567-e89b-12d3-a456-426614174000';
  const dummyBlob = new Blob([new Uint8Array([1, 2, 3, 4, 5])], { type: 'image/webp' });

  // 1) uploadAvatar shape
  const upCalls = [];
  const upFilename = await uploadAvatar(dummyBlob, 'image/webp', {
    uuidFn: () => fixedUuid,
    fetchImpl: async (url, init) => {
      upCalls.push({ url, init });
      return new Response(JSON.stringify({ Key: `avatars/${fixedUuid}.webp` }), { status: 200 });
    },
  });
  assert(upFilename === `${fixedUuid}.webp`, `Expected ${fixedUuid}.webp, got ${upFilename}`);
  assert(
    upCalls.length === 1 &&
      upCalls[0].url === `${SUPABASE_URL}/storage/v1/object/avatars/${fixedUuid}.webp` &&
      upCalls[0].init.method === 'POST' &&
      upCalls[0].init.headers.apikey === SUPABASE_KEY &&
      upCalls[0].init.headers.Authorization === `Bearer ${SUPABASE_KEY}` &&
      upCalls[0].init.headers['Content-Type'] === 'image/webp' &&
      upCalls[0].init.body === dummyBlob,
    `Unexpected uploadAvatar request: ${JSON.stringify(upCalls[0])}`
  );

  // 2) submitScoreWithAvatar ordering: upload FIRST, then score POST WITH avatar filename
  const order = [];
  const res = await submitScoreWithAvatar(
    {
      nickname: '사진유저',
      mode: 'us-satellite-normal',
      score: 22300,
      pendingAvatar: { blob: dummyBlob, type: 'image/webp' },
    },
    {
      uuidFn: () => fixedUuid,
      fetchImpl: async (url, init) => {
        order.push({ url, method: init.method, body: typeof init.body === 'string' ? JSON.parse(init.body) : 'BLOB' });
        return new Response(null, { status: 201 });
      },
    }
  );
  assert(res.ok && res.avatar === `${fixedUuid}.webp`, `Expected avatar in result: ${JSON.stringify(res)}`);
  assert(order.length === 2, `Expected 2 calls (upload then score), got ${order.length}`);
  assert(
    order[0].url.includes('/storage/v1/object/avatars/') && order[0].body === 'BLOB',
    `First request must be avatar upload: ${JSON.stringify(order[0])}`
  );
  assert(
    order[1].url.endsWith('/rest/v1/scores') && order[1].body.avatar === `${fixedUuid}.webp`,
    `Second request must insert score with uploaded avatar: ${JSON.stringify(order[1])}`
  );

  // 3) Upload failure aborts before inserting score and maps to Korean error
  const failOrder = [];
  let uploadErr = null;
  try {
    await submitScoreWithAvatar(
      {
        nickname: '사진유저',
        mode: 'us-satellite-normal',
        score: 22300,
        pendingAvatar: { blob: dummyBlob, type: 'image/webp' },
      },
      {
        uuidFn: () => fixedUuid,
        fetchImpl: async (url) => {
          failOrder.push(url);
          return new Response(JSON.stringify({ error: 'upload failed' }), { status: 500 });
        },
      }
    );
  } catch (e) {
    uploadErr = e;
  }
  assert(
    failOrder.length === 1 &&
      uploadErr &&
      uploadErr.code === 'avatar_upload' &&
      uploadErr.message === LEADERBOARD_ERRORS.AVATAR_UPLOAD &&
      uploadErr.message === '사진을 올리지 못했어요',
    `Upload failure path mismatch: calls=${failOrder.length}, err=${uploadErr?.message}`
  );
});

test('leaderboard: processAvatarFile crops & resizes large generated canvas image to 128x128 under 45KB and rejects non-images/oversized', async () => {
  // Reject non-image
  let nonImgErr = null;
  try {
    await processAvatarFile(new File(['hello'], 'note.txt', { type: 'text/plain' }));
  } catch (e) {
    nonImgErr = e;
  }
  assert(nonImgErr && nonImgErr.code === 'invalid', 'Non-image must be rejected');

  // Reject > 10MB before decoding
  let bigErr = null;
  try {
    await processAvatarFile({ type: 'image/png', size: 11 * 1024 * 1024 });
  } catch (e) {
    bigErr = e;
  }
  assert(bigErr && bigErr.code === 'invalid', 'File > 10MB must be rejected');

  // Generate a large 640x480 colorful canvas image (non-square)
  const srcCanvas = document.createElement('canvas');
  srcCanvas.width = 640;
  srcCanvas.height = 480;
  const ctx = srcCanvas.getContext('2d');
  const grad = ctx.createLinearGradient(0, 0, 640, 480);
  grad.addColorStop(0, '#ef4444');
  grad.addColorStop(0.5, '#3b82f6');
  grad.addColorStop(1, '#22c55e');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 640, 480);
  for (let i = 0; i < 60; i += 1) {
    ctx.fillStyle = `hsl(${(i * 23) % 360}, 70%, 50%)`;
    ctx.beginPath();
    ctx.arc((i * 53) % 640, (i * 37) % 480, 18, 0, Math.PI * 2);
    ctx.fill();
  }
  const srcBlob = await new Promise((resolve) => srcCanvas.toBlob(resolve, 'image/png'));
  const file = new File([srcBlob], 'big-photo.png', { type: 'image/png' });

  const processed = await processAvatarFile(file);
  assert(
    processed.blob instanceof Blob &&
      processed.blob.size > 0 &&
      processed.blob.size <= AVATAR_MAX_OUTPUT_BYTES,
    `Expected output under ${AVATAR_MAX_OUTPUT_BYTES}B, got ${processed.blob?.size}`
  );
  assert(
    (processed.type === 'image/webp' && processed.ext === 'webp') ||
      (processed.type === 'image/jpeg' && processed.ext === 'jpg'),
    `Unexpected output type/ext: ${processed.type}/${processed.ext}`
  );

  // Decode output blob to verify exact 128x128 dimensions
  const outBitmap = await createImageBitmap(processed.blob);
  const outW = outBitmap.width;
  const outH = outBitmap.height;
  outBitmap.close();
  assert(
    outW === AVATAR_SIZE && outH === AVATAR_SIZE,
    `Expected ${AVATAR_SIZE}x${AVATAR_SIZE}, got ${outW}x${outH}`
  );
});

test('leaderboard: prepareProfileForSave validates nickname, uploads only when pendingAvatar provided, and reuses existing avatar', async () => {
  const fixedUuid = 'abcdef01-2345-6789-abcd-ef0123456789';
  const dummyBlob = new Blob([new Uint8Array([9, 8, 7, 6])], { type: 'image/webp' });

  // 1) Reuses existingAvatar without making any upload call
  let calls = 0;
  const reused = await prepareProfileForSave(
    { nickname: '  기존유저  ', existingAvatar: `${fixedUuid}.webp` },
    {
      fetchImpl: async () => {
        calls += 1;
        return new Response(null, { status: 200 });
      },
    }
  );
  assert(
    calls === 0 && reused.nickname === '기존유저' && reused.avatar === `${fixedUuid}.webp`,
    `Expected reuse without fetch: calls=${calls}, reused=${JSON.stringify(reused)}`
  );

  // 2) Uploads pendingAvatar on save and returns uploaded filename
  const upUrls = [];
  const saved = await prepareProfileForSave(
    { nickname: '신규유저', pendingAvatar: { blob: dummyBlob, type: 'image/webp' } },
    {
      uuidFn: () => fixedUuid,
      fetchImpl: async (url) => {
        upUrls.push(url);
        return new Response(JSON.stringify({ Key: `avatars/${fixedUuid}.webp` }), { status: 200 });
      },
    }
  );
  assert(
    upUrls.length === 1 &&
      upUrls[0].endsWith(`/storage/v1/object/avatars/${fixedUuid}.webp`) &&
      saved.nickname === '신규유저' &&
      saved.avatar === `${fixedUuid}.webp`,
    `Unexpected prepareProfileForSave upload: ${JSON.stringify({ upUrls, saved })}`
  );
});

// --- run all tests & render output ---
test('fact hints: every US state and every world country has a hint', () => {
  for (const l of US_LANDMARKS) assert(US_STATE_FACT_HINTS[l.state], `no US hint for ${l.state}`);
  for (const l of US_LOCATIONS) assert(US_STATE_FACT_HINTS[l.state], `no US hint for ${l.state}`);
  for (const l of LANDMARKS) assert(WORLD_COUNTRY_FACT_HINTS[l.country], `no world hint for ${l.country}`);
  for (const l of LOCATIONS) assert(WORLD_COUNTRY_FACT_HINTS[l.country], `no world hint for ${l.country}`);
});

test('weightedShuffle: keeps all items; Africa picked about half as often', () => {
  const out = weightedShuffle(LOCATIONS);
  assert(out.length === LOCATIONS.length && new Set(out).size === LOCATIONS.length, 'permutation');
  assert(pickWeightFor({ continent: '아프리카' }) === 0.5 && pickWeightFor({ continent: '유럽' }) === 1, 'weights');
  const share = (pool) => pool.filter((x) => x.continent === '아프리카').length / pool.length;
  let af = 0, total = 0;
  for (let k = 0; k < 2000; k++) {
    const top = weightedShuffle(LANDMARKS).slice(0, 5);
    af += top.filter((x) => x.continent === '아프리카').length; total += 5;
  }
  const base = share(LANDMARKS), got = af / total;
  assert(got < base * 0.7 && got > base * 0.3, `africa share ${got.toFixed(3)} vs base ${base.toFixed(3)}`);
});

async function runAllTests() {
  for (const t of testQueue) {
    try {
      await t.fn();
      results.push({ name: t.name, pass: true });
    } catch (err) {
      results.push({ name: t.name, pass: false, error: err?.message || String(err) });
    }
  }

  const lines = results.map((r) =>
    r.pass ? `PASS: ${r.name}` : `FAIL: ${r.name} — ${r.error}`
  );
  const failedCount = results.filter((r) => !r.pass).length;
  const summaryText = failedCount === 0 ? 'ALL PASS' : `${failedCount} FAILED`;

  const outputEl = document.getElementById('test-output');
  const summaryEl = document.getElementById('test-summary');

  outputEl.textContent = `${lines.join('\n')}\n\n${summaryText}`;
  summaryEl.textContent = summaryText;
  summaryEl.className = failedCount === 0 ? 'pass' : 'fail';
}

runAllTests();
