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

const results = [];

function test(name, fn) {
  try {
    fn();
    results.push({ name, pass: true });
  } catch (err) {
    results.push({ name, pass: false, error: err?.message || String(err) });
  }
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

test('scoreForDistance: score(10) and score(99) === 5000 (< 100km bonus)', () => {
  const s = scoreForDistance(10);
  assert(s === 5000, `Expected 5000, got ${s}`);
  assert(scoreForDistance(99) === 5000, 'score(99) should be 5000');
  assert(scoreForDistance(150) < 5000, 'score(150) should be below 5000');
});

test('PERFECT_DISTANCE_KM: geo.js and game.js agree (100km)', () => {
  assert(GEO_PERFECT_KM === 100 && GAME_PERFECT_KM === 100, `geo=${GEO_PERFECT_KM} game=${GAME_PERFECT_KM}`);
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

test('GameState: ignores guesses before sceneReady, scores best try, ends early under 100km', () => {
  const game = new GameState();
  const sample = LOCATIONS.slice(0, 5);
  game.startNewGame(sample);

  assert(game.submitGuess({ lat: 0, lng: 0 }) === null, 'Should ignore before sceneReady');

  game.setSceneReady({ lat: sample[0].lat, lng: sample[0].lng });
  const r1 = game.submitGuess({ lat: 0, lng: 0 });
  assert(r1 !== null && !r1.questionOver, 'First far guess should continue');

  const r2 = game.submitGuess({ lat: sample[0].lat + 0.05, lng: sample[0].lng });
  assert(r2 !== null && r2.questionOver && r2.currentBestScore === 5000, 'Guess < 100km should end question with 5000');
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

  mem.set('glowmap.mode', 'invalid-mode');
  assert(loadSavedMode(mockStorage) === GAME_MODES.SATELLITE, 'Invalid value falls back to satellite');

  assert(oppositeMode(GAME_MODES.SATELLITE) === GAME_MODES.LANDMARK, 'Opposite of satellite is landmark');
  assert(oppositeMode(GAME_MODES.LANDMARK) === GAME_MODES.SATELLITE, 'Opposite of landmark is satellite');
});

// --- render output ---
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
