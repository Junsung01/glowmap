import {
  contrastTextColor,
  haversineKm,
  pickScaleBar,
  GLOW_RADIUS_KM,
  kmToDegrees,
} from './geo.js';
import { classifyWheel, createTrackpadWheelHandler } from './wheel.js';
import { continentForFeature, countryKoForAtlas } from './continents.js';

export { classifyWheel };

const WORLD_ATLAS_URL =
  'https://cdn.jsdelivr.net/npm/world-atlas@2.0.2/countries-50m.json';

// Mercator 투영을 위도 -58 ~ 82 부근으로 맞추기 위한 경계 피처
const MERCATOR_BOUNDS_FEATURE = {
  type: 'Feature',
  geometry: {
    type: 'MultiPoint',
    coordinates: [
      [-179.99, -58],
      [179.99, 82],
      [0, -58],
      [0, 82],
    ],
  },
};

function largestPolygonFeature(feature, pathGen) {
  const geom = feature.geometry;
  if (!geom || geom.type !== 'MultiPolygon') return feature;

  let bestPoly = null;
  let bestArea = -1;
  for (const coords of geom.coordinates) {
    const candidate = {
      type: 'Feature',
      geometry: { type: 'Polygon', coordinates: coords },
    };
    const area = pathGen.area(candidate);
    if (area > bestArea) {
      bestArea = area;
      bestPoly = candidate;
    }
  }
  return bestPoly || feature;
}

function starPath(outerR, innerR) {
  const pts = [];
  for (let i = 0; i < 10; i += 1) {
    const angle = (Math.PI / 5) * i - Math.PI / 2;
    const r = i % 2 === 0 ? outerR : innerR;
    pts.push(`${(Math.cos(angle) * r).toFixed(2)},${(Math.sin(angle) * r).toFixed(2)}`);
  }
  return `M${pts.join('L')}Z`;
}

// classifyWheel은 ./wheel.js에서 공유 및 재수출합니다.

export class WorldMap {
  /**
   * @param {HTMLElement} containerEl
   * @param {{ onGuess: (payload: { lat: number, lng: number, countryId: string | null, countryName: string | null }) => void }} options
   */
  constructor(containerEl, { onGuess }) {
    this.containerEl = containerEl;
    this.onGuess = onGuess;
    this.enabled = false;

    this.features = [];
    this.featureById = new Map();
    this.featureByName = new Map();
    this.fillMode = 'glow'; // 'glow' | 'country' | 'continent'
    this.width = 0;
    this.height = 0;
    this.worldWidth = 0;
    this.isCoverMode = false;
    this.projection = null;
    this.pathGen = null;
    this.defaultTransform = window.d3 ? window.d3.zoomIdentity : { k: 1, x: 0, y: 0 };
    this.currentTransform = this.defaultTransform;
    this.hasInitializedTransform = false;

    // 현재 문제 상태
    this.questionCounter = 0;
    this.guesses = []; // { lat, lng, km, color, tryNumber, countryId }
    this.revealed = null; // { answer: { lat, lng }, bestGuess: { lat, lng } | null }

    // 클릭/탭 vs 드래그 판별용
    this.pointerDownPos = null;
    this.activePointerIds = new Set();
    this.wasMultiTouch = false;
    this.resizeObserver = null;
  }

  async init() {
    const d3 = window.d3;
    const topojson = window.topojson;
    if (!d3 || !topojson) {
      throw new Error('D3 또는 topojson-client 라이브러리를 불러오지 못했습니다.');
    }

    const world = await d3.json(WORLD_ATLAS_URL);
    const allCountries = topojson.feature(world, world.objects.countries).features;
    // 평면 지도(-58..82)에서 남극(ISO 010)은 투영 경계 밖이므로 제외합니다.
    this.features = allCountries.filter(
      (f) => String(f.id) !== '010' && f.properties?.name !== 'Antarctica'
    );
    this.featureById = new Map();
    this.featureByName = new Map();
    for (const f of this.features) {
      const name = f.properties?.name || '';
      if (name) this.featureByName.set(name, f);
      if (f.id != null) {
        const idStr = String(f.id);
        // 036이 Australia와 Ashmore and Cartier Is.에 중복 존재하므로 Australia를 우선합니다.
        if (!this.featureById.has(idStr) || name === 'Australia') {
          this.featureById.set(idStr, f);
        }
      }
    }

    this._buildDom();
    this._setupZoom();
    this._bindClick();
    this._render();

    if (typeof ResizeObserver !== 'undefined') {
      this.resizeObserver = new ResizeObserver(() => {
        this._handleResize();
      });
      this.resizeObserver.observe(this.containerEl);
    } else {
      window.addEventListener('resize', () => this._handleResize());
    }
  }

  _buildDom() {
    const d3 = window.d3;
    this.containerEl.innerHTML = '';

    this.svg = d3
      .select(this.containerEl)
      .append('svg')
      .attr('class', 'worldmap-svg')
      .attr('role', 'img')
      .attr('aria-label', '세계 지도 추측 영역');

    this.defs = this.svg.append('defs');

    this.oceanRect = this.svg
      .append('rect')
      .attr('class', 'ocean-bg')
      .attr('fill', '#eef3f7');

    this.rootG = this.svg.append('g').attr('class', 'map-root');
    this.graticuleG = this.rootG
      .append('g')
      .attr('class', 'layer-graticule')
      .attr('pointer-events', 'none');
    this.countriesG = this.rootG.append('g').attr('class', 'layer-countries');
    this.fillsG = this.rootG
      .append('g')
      .attr('class', 'layer-fills')
      .attr('pointer-events', 'none');
    this.bordersG = this.rootG
      .append('g')
      .attr('class', 'layer-borders')
      .attr('pointer-events', 'none');
    this.revealCountryG = this.rootG
      .append('g')
      .attr('class', 'layer-reveal-state')
      .attr('pointer-events', 'none');
    this.labelsG = this.rootG
      .append('g')
      .attr('class', 'layer-labels')
      .attr('pointer-events', 'none');
    this.revealG = this.rootG
      .append('g')
      .attr('class', 'layer-reveal')
      .attr('pointer-events', 'none');
    this.markersG = this.rootG
      .append('g')
      .attr('class', 'layer-markers')
      .attr('pointer-events', 'none');

    // 줌 컨트롤 버튼
    const controls = document.createElement('div');
    controls.className = 'map-zoom-controls';
    controls.innerHTML = `
      <button type="button" class="map-zoom-btn" data-zoom="in" title="확대" aria-label="확대">+</button>
      <button type="button" class="map-zoom-btn" data-zoom="out" title="축소" aria-label="축소">−</button>
      <button type="button" class="map-zoom-btn" data-zoom="reset" title="전체 보기" aria-label="전체 보기">↺</button>
    `;
    controls.addEventListener('click', (e) => {
      e.stopPropagation();
      const btn = e.target.closest('button[data-zoom]');
      if (!btn || !this.zoomBehavior) return;
      const action = btn.dataset.zoom;
      if (action === 'in') {
        this.svg.transition().duration(200).call(this.zoomBehavior.scaleBy, 1.7);
      } else if (action === 'out') {
        this.svg.transition().duration(200).call(this.zoomBehavior.scaleBy, 1 / 1.7);
      } else if (action === 'reset') {
        this.svg
          .transition()
          .duration(220)
          .call(this.zoomBehavior.transform, this.defaultTransform || d3.zoomIdentity);
      }
    });
    this.containerEl.appendChild(controls);

    // 거리 축척 막대 (좌측 하단, pointer-events: none)
    this.scaleBarEl = document.createElement('div');
    this.scaleBarEl.className = 'map-scale-bar';
    this.scaleBarEl.setAttribute('aria-hidden', 'true');
    this.scaleBarEl.innerHTML = `
      <div class="map-scale-header">
        <span class="map-scale-label"></span>
        <span class="map-scale-note">(지도 중앙 위도 기준)</span>
      </div>
      <div class="map-scale-line"></div>
    `;
    this.scaleLabelEl = this.scaleBarEl.querySelector('.map-scale-label');
    this.scaleLineEl = this.scaleBarEl.querySelector('.map-scale-line');
    this.containerEl.appendChild(this.scaleBarEl);
  }

  _setupZoom() {
    const d3 = window.d3;
    this.zoomBehavior = d3
      .zoom()
      .scaleExtent([1, 12])
      .on('zoom', (event) => {
        this.currentTransform = event.transform;
        this.rootG.attr('transform', event.transform);
        this._applyZoomScale();
      });

    this.svg.call(this.zoomBehavior);
    // d3 기본 휠 확대/축소를 끄고 트랙패드(두 손가락 팬, 핀치 줌)와 마우스 휠을 구분 처리합니다.
    this.svg.on('wheel.zoom', null);
    const wheelHandler = createTrackpadWheelHandler({
      getSvg: () => this.svg,
      getZoomBehavior: () => this.zoomBehavior,
      getTransform: () => this.currentTransform,
    });
    this.svg.node().addEventListener('wheel', wheelHandler, {
      passive: false,
    });
  }

  _bindClick() {
    const d3 = window.d3;
    const svgNode = this.svg.node();

    svgNode.addEventListener('pointerdown', (e) => {
      if (e.pointerType === 'mouse' && e.button !== 0) return;
      this.activePointerIds.add(e.pointerId);
      if (this.activePointerIds.size > 1) {
        this.wasMultiTouch = true;
        this.pointerDownPos = null;
        return;
      }
      this.wasMultiTouch = false;
      this.pointerDownPos = {
        x: e.clientX,
        y: e.clientY,
        pointerType: e.pointerType || 'mouse',
      };
    });

    const releasePointer = (e) => {
      this.activePointerIds.delete(e.pointerId);
    };
    svgNode.addEventListener('pointerup', releasePointer);
    svgNode.addEventListener('pointercancel', releasePointer);

    svgNode.addEventListener('click', (e) => {
      if (!this.enabled || !this.projection) return;

      if (this.wasMultiTouch) {
        this.wasMultiTouch = false;
        this.pointerDownPos = null;
        return;
      }

      if (this.pointerDownPos) {
        const moved = Math.hypot(
          e.clientX - this.pointerDownPos.x,
          e.clientY - this.pointerDownPos.y
        );
        const threshold = this.pointerDownPos.pointerType === 'touch' ? 8 : 4;
        this.pointerDownPos = null;
        if (moved > threshold) return;
      }

      const [sx, sy] = d3.pointer(e, svgNode);
      const [px, py] = this.currentTransform.invert([sx, sy]);
      const coords = this.projection.invert([px, py]);
      if (!coords || !Number.isFinite(coords[0]) || !Number.isFinite(coords[1])) {
        return;
      }

      const [lng, lat] = coords;
      if (lat < -85 || lat > 85 || lng < -180 || lng > 180) {
        return;
      }

      const countryEl = e.target.closest('path.country');
      let countryId = null;
      let countryName = null;
      if (countryEl) {
        const feat = d3.select(countryEl).datum();
        if (feat) {
          countryId = feat.id != null ? String(feat.id) : null;
          countryName = feat.properties?.name || null;
        }
      }

      this.onGuess({ lat, lng, countryId, countryName });
    });
  }

  _handleResize() {
    const rect = this.containerEl.getBoundingClientRect();
    const w = Math.floor(rect.width);
    const h = Math.floor(rect.height);
    if (w < 10 || h < 10) return;
    if (w === this.width && h === this.height) return;
    this._render();
  }

  refreshSize() {
    const rect = this.containerEl.getBoundingClientRect();
    const w = Math.floor(rect.width);
    const h = Math.floor(rect.height);
    if (w < 10 || h < 10) return;
    if (w !== this.width || h !== this.height) {
      this._render();
    } else {
      this._applyZoomScale();
    }
  }

  _shouldUseCoverMode() {
    if (typeof window.matchMedia === 'function') {
      return window.matchMedia('(max-width: 768px)').matches;
    }
    return this.width <= 768;
  }

  _render() {
    const d3 = window.d3;
    const rect = this.containerEl.getBoundingClientRect();
    const prevCoverMode = this.isCoverMode;
    this.width = Math.max(240, Math.floor(rect.width) || 640);
    this.height = Math.max(180, Math.floor(rect.height) || 400);
    this.isCoverMode = this._shouldUseCoverMode();

    // 모바일(좁은 화면)에서는 지도 높이에 맞춰 세계 지도를 채워(cover) 육지를 크게 표시하고
    // 좌우 드래그로 아메리카부터 오세아니아까지 이동할 수 있게 합니다.
    this.worldWidth = this.isCoverMode
      ? Math.max(this.width, Math.round(this.height * 1.62))
      : this.width;

    this.svg.attr('viewBox', `0 0 ${this.width} ${this.height}`);
    this.oceanRect.attr('width', this.width).attr('height', this.height);

    this.projection = d3
      .geoMercator()
      .fitExtent([[0, 0], [this.worldWidth, this.height]], MERCATOR_BOUNDS_FEATURE)
      .clipExtent([[0, 0], [this.worldWidth, this.height]]);

    this.pathGen = d3.geoPath(this.projection);

    if (this.isCoverMode && this.worldWidth > this.width) {
      const centerPt = this.projection([20, 0]);
      const rawTx = centerPt ? this.width / 2 - centerPt[0] : (this.width - this.worldWidth) / 2;
      const minTx = this.width - this.worldWidth;
      const clampedTx = Math.max(minTx, Math.min(0, rawTx));
      this.defaultTransform = d3.zoomIdentity.translate(clampedTx, 0);
    } else {
      this.defaultTransform = d3.zoomIdentity;
    }

    if (this.zoomBehavior) {
      this.zoomBehavior
        .extent([
          [0, 0],
          [this.width, this.height],
        ])
        .translateExtent([
          [0, 0],
          [this.worldWidth, this.height],
        ]);
    }

    // 매우 연한 경위선 (graticule)
    const graticule = d3.geoGraticule().step([30, 30])();
    this.graticuleG
      .selectAll('path.graticule')
      .data([graticule])
      .join('path')
      .attr('class', 'graticule')
      .attr('d', this.pathGen)
      .attr('fill', 'none')
      .attr('stroke', '#dde6ee');

    // 국가 기본 폴리곤 (항상 흰색 유지; 클릭 영역 판별용)
    this.countryPaths = this.countriesG
      .selectAll('path.country')
      .data(this.features, (d) => `${d.id ?? 'x'}:${d.properties?.name ?? ''}`)
      .join('path')
      .attr('class', 'country')
      .attr('data-country-id', (d) => (d.id != null ? String(d.id) : ''))
      .attr('data-country-name', (d) => d.properties?.name || '')
      .attr('d', this.pathGen)
      .attr('fill', '#ffffff')
      .attr('stroke', 'none');

    // 국가 경계선 오버레이 (채움 레이어 위에 항상 선명하게 유지)
    this.borderPaths = this.bordersG
      .selectAll('path.country-border')
      .data(this.features, (d) => `${d.id ?? 'x'}:${d.properties?.name ?? ''}`)
      .join('path')
      .attr('class', 'country-border')
      .attr('d', this.pathGen)
      .attr('fill', 'none')
      .attr('stroke', '#9aa5b1');

    // 국가 이름 레이블 (각 국가의 가장 큰 폴리곤 중심에 배치)
    const labelData = [];
    for (const f of this.features) {
      const name = f.properties?.name;
      if (!name) continue;
      const mainPoly = largestPolygonFeature(f, this.pathGen);
      const area = this.pathGen.area(mainPoly);
      if (!Number.isFinite(area) || area < 8) continue;
      const centroid = this.pathGen.centroid(mainPoly);
      if (!centroid || !Number.isFinite(centroid[0]) || !Number.isFinite(centroid[1])) continue;
      if (
        centroid[0] < 0 ||
        centroid[0] > this.worldWidth ||
        centroid[1] < 0 ||
        centroid[1] > this.height
      ) {
        continue;
      }
      labelData.push({
        id: String(f.id),
        name: countryKoForAtlas(f.id, name) || name,
        x: centroid[0],
        y: centroid[1],
        area,
      });
    }

    // 면적이 큰 국가 우선으로 정렬해 레이블 겹침 방지 시 주요 국가가 우선 표시되도록 합니다.
    labelData.sort((a, b) => b.area - a.area);

    this.labelTexts = this.labelsG
      .selectAll('text.country-label')
      .data(labelData, (d) => d.id)
      .join('text')
      .attr('class', 'country-label')
      .attr('x', (d) => d.x)
      .attr('y', (d) => d.y)
      .attr('text-anchor', 'middle')
      .attr('dominant-baseline', 'central')
      .text((d) => d.name);

    this._renderFills();
    this._renderMarkers();
    this._renderReveal();

    if (!this.hasInitializedTransform || prevCoverMode !== this.isCoverMode) {
      this.hasInitializedTransform = true;
      if (this.zoomBehavior) {
        this.svg.call(this.zoomBehavior.transform, this.defaultTransform);
      } else {
        this._applyZoomScale();
      }
    } else {
      this._applyZoomScale();
    }
  }

  _updateScaleBar() {
    if (!this.projection || !this.scaleBarEl || !this.width || !this.height) return;

    const k = this.currentTransform?.k || 1;
    const [px, py] = this.currentTransform.invert([this.width / 2, this.height / 2]);
    const center = this.projection.invert([px, py]);
    if (!center || !Number.isFinite(center[1])) return;

    const lat = Math.max(-82, Math.min(82, center[1]));
    const p1 = this.projection([0, lat]);
    const p2 = this.projection([1, lat]);
    if (!p1 || !p2 || !Number.isFinite(p1[0]) || !Number.isFinite(p2[0])) return;

    const screenDx = Math.abs(p2[0] - p1[0]) * k;
    const groundKm = haversineKm({ lat, lng: 0 }, { lat, lng: 1 });
    if (!Number.isFinite(groundKm) || groundKm <= 0) return;

    const picked = pickScaleBar(screenDx / groundKm, 60, 140);
    if (!picked) return;

    this.scaleLabelEl.textContent = `${picked.km.toLocaleString('ko-KR')} km`;
    this.scaleLineEl.style.width = `${picked.widthPx}px`;
  }

  _applyZoomScale() {
    const k = this.currentTransform?.k || 1;

    this.graticuleG.selectAll('path.graticule').attr('stroke-width', 0.35 / k);

    if (this.borderPaths) {
      this.borderPaths.attr('stroke-width', 0.5 / k);
    }

    if (this.labelTexts) {
      const screenFontPx = 8.8;
      const fontSize = screenFontPx / k;
      const minAreaThreshold = 200;
      const placed = [];

      this.labelTexts
        .attr('font-size', `${fontSize}px`)
        .style('display', (d) => {
          if (d.area * k * k < minAreaThreshold) return 'none';

          const cx = d.x * k;
          const cy = d.y * k;
          const halfW = (d.name.length * screenFontPx * 0.54) / 2 + 4;
          const halfH = screenFontPx * 0.72;
          const box = {
            x1: cx - halfW,
            x2: cx + halfW,
            y1: cy - halfH,
            y2: cy + halfH,
          };

          for (const other of placed) {
            if (
              box.x1 < other.x2 &&
              box.x2 > other.x1 &&
              box.y1 < other.y2 &&
              box.y2 > other.y1
            ) {
              return 'none';
            }
          }

          placed.push(box);
          return null;
        });
    }

    // 마커 크기/선 두께를 줌에 반비례하게 유지
    this.markersG.selectAll('g.guess-marker').each(function () {
      const g = window.d3.select(this);
      g.select('circle')
        .attr('r', 8.5 / k)
        .attr('stroke-width', 1.2 / k);
      g.select('text').attr('font-size', `${9.5 / k}px`);
    });

    // 정답 선 및 정답 마커 크기 조정
    if (this.revealCountryG) {
      this.revealCountryG
        .selectAll('path.answer-country-outline')
        .attr('stroke-width', 2.4 / k);
    }

    this.revealG
      .selectAll('line.answer-line')
      .attr('stroke-width', 2 / k)
      .attr('stroke-dasharray', `${5 / k} ${4 / k}`);

    this.revealG.selectAll('g.answer-marker').each(function () {
      const g = window.d3.select(this);
      const x = +g.attr('data-x');
      const y = +g.attr('data-y');
      g.attr('transform', `translate(${x}, ${y}) scale(${1 / k})`);
    });

    this._updateScaleBar();
  }

  setFillMode(mode) {
    if (mode === 'continent' || mode === 'country' || mode === 'glow') {
      this.fillMode = mode;
    } else {
      this.fillMode = 'glow';
    }
    this._renderFills();
    this._renderReveal();
  }

  _featureForGuess(g) {
    if (g.countryName && this.featureByName.has(g.countryName)) {
      return this.featureByName.get(g.countryName);
    }
    if (g.countryId != null && this.featureById.has(String(g.countryId))) {
      return this.featureById.get(String(g.countryId));
    }
    return null;
  }

  _renderFills() {
    if (!this.projection || !this.pathGen || !this.defs || !this.fillsG) return;
    const d3 = window.d3;

    this.defs.selectAll('clipPath.glow-clip').remove();
    this.fillsG.selectAll('*').remove();

    if (this.fillMode === 'continent') {
      // 대륙별 채움: 클릭한 대륙의 모든 국가를 거리 색상으로 연하게 채웁니다.
      // 거리가 먼 추측부터 먼저 그려, 같은 대륙을 다시 찍었을 때 더 가까운 색이 위에 옵니다.
      const contGuesses = this.guesses
        .filter((g) => Boolean(g.continent))
        .slice()
        .sort((a, b) => b.km - a.km || a.tryNumber - b.tryNumber);

      if (contGuesses.length === 0) return;

      // 동경 60°(러시아), 동경 29.05°(튀르키예) 분할 클립 경로 생성
      const split60 = this.projection([60, 0]);
      const split29 = this.projection([29.05, 41]);
      const x60 = split60 ? split60[0] : this.worldWidth * 0.67;
      const x29 = split29 ? split29[0] : this.worldWidth * 0.58;

      const addRectClip = (id, x, w) => {
        this.defs
          .append('clipPath')
          .attr('class', 'glow-clip')
          .attr('id', id)
          .append('rect')
          .attr('x', x)
          .attr('y', 0)
          .attr('width', Math.max(0, w))
          .attr('height', this.height);
      };

      const rusEuClip = `glow-clip-rus-eu-${this.questionCounter}`;
      const rusAsClip = `glow-clip-rus-as-${this.questionCounter}`;
      const turEuClip = `glow-clip-tur-eu-${this.questionCounter}`;
      const turAsClip = `glow-clip-tur-as-${this.questionCounter}`;
      addRectClip(rusEuClip, 0, x60);
      addRectClip(rusAsClip, x60, this.worldWidth - x60);
      addRectClip(turEuClip, 0, x29);
      addRectClip(turAsClip, x29, this.worldWidth - x29);

      for (const g of contGuesses) {
        const cont = g.continent;
        const group = this.fillsG
          .append('g')
          .attr('class', 'continent-fill-group')
          .attr('data-continent', cont)
          .attr('data-try', g.tryNumber)
          .attr('pointer-events', 'none');

        for (const f of this.features) {
          const fid = f.id != null ? String(f.id) : null;
          const fname = f.properties?.name || '';

          if (fid === '643' || fname === 'Russia') {
            if (cont === '유럽' || cont === '아시아') {
              const d = this.pathGen(f);
              if (d) {
                group
                  .append('path')
                  .attr('class', 'guess-fill continent-fill')
                  .attr('d', d)
                  .attr('fill', g.color)
                  .attr('fill-opacity', 0.78)
                  .attr('clip-path', `url(#${cont === '유럽' ? rusEuClip : rusAsClip})`);
              }
            }
            continue;
          }

          if (fid === '792' || fname === 'Turkey') {
            if (cont === '유럽' || cont === '아시아') {
              const d = this.pathGen(f);
              if (d) {
                group
                  .append('path')
                  .attr('class', 'guess-fill continent-fill')
                  .attr('d', d)
                  .attr('fill', g.color)
                  .attr('fill-opacity', 0.78)
                  .attr('clip-path', `url(#${cont === '유럽' ? turEuClip : turAsClip})`);
              }
            }
            continue;
          }

          if (continentForFeature(f) !== cont) continue;
          const d = this.pathGen(f);
          if (!d) continue;
          group
            .append('path')
            .attr('class', 'guess-fill continent-fill')
            .attr('d', d)
            .attr('fill', g.color)
            .attr('fill-opacity', 0.78);
        }
      }
      return;
    }

    if (this.fillMode === 'country') {
      // 나라별 채움: 클릭한 국가 전체를 거리 색상으로 채웁니다(원형 글로우 없음).
      const landGuesses = this.guesses
        .filter((g) => Boolean(this._featureForGuess(g)))
        .slice()
        .sort((a, b) => b.km - a.km || a.tryNumber - b.tryNumber);

      for (const g of landGuesses) {
        const feature = this._featureForGuess(g);
        const countryD = this.pathGen(feature);
        if (!countryD) continue;
        this.fillsG
          .append('path')
          .attr('class', 'guess-fill country-fill')
          .attr('data-try', g.tryNumber)
          .attr('data-country-id', g.countryId || '')
          .attr('d', countryD)
          .attr('fill', g.color)
          .attr('pointer-events', 'none');
      }
      return;
    }

    // 기본(어려움): 300km 원형 글로우를 클릭한 국가 영역으로 클립
    const radiusDeg = kmToDegrees(GLOW_RADIUS_KM);

    // 거리가 먼 추측부터 먼저 그려, 원이 겹칠 때 더 가까운 추측 색상이 항상 위에 오도록 정렬합니다.
    const landGuesses = this.guesses
      .filter((g) => Boolean(this._featureForGuess(g)))
      .slice()
      .sort((a, b) => b.km - a.km || a.tryNumber - b.tryNumber);

    for (const g of landGuesses) {
      const feature = this._featureForGuess(g);
      const countryD = this.pathGen(feature);
      if (!countryD) continue;

      const circleGeo = d3
        .geoCircle()
        .center([g.lng, g.lat])
        .radius(radiusDeg)
        .precision(1.5)();
      const clipD = this.pathGen(circleGeo);
      if (!clipD) continue;

      const clipId = `glow-clip-${this.questionCounter}-${g.tryNumber}`;
      this.defs
        .append('clipPath')
        .attr('class', 'glow-clip')
        .attr('id', clipId)
        .append('path')
        .attr('d', clipD);

      this.fillsG
        .append('path')
        .attr('class', 'guess-fill')
        .attr('data-try', g.tryNumber)
        .attr('d', countryD)
        .attr('fill', g.color)
        .attr('clip-path', `url(#${clipId})`)
        .attr('pointer-events', 'none');
    }
  }

  _renderMarkers() {
    if (!this.projection) return;
    const d3 = window.d3;
    const k = this.currentTransform?.k || 1;

    const projected = this.guesses
      .map((g) => {
        const pt = this.projection([g.lng, g.lat]);
        if (!pt || !Number.isFinite(pt[0]) || !Number.isFinite(pt[1])) return null;
        return { ...g, x: pt[0], y: pt[1] };
      })
      .filter(Boolean);

    const groups = this.markersG
      .selectAll('g.guess-marker')
      .data(projected, (d) => d.tryNumber)
      .join((enter) => {
        const g = enter
          .append('g')
          .attr('class', 'guess-marker')
          .attr('pointer-events', 'none');
        g.append('circle').attr('pointer-events', 'none');
        g.append('text')
          .attr('pointer-events', 'none')
          .attr('text-anchor', 'middle')
          .attr('dominant-baseline', 'central')
          .attr('font-weight', '700');
        return g;
      });

    groups.attr('transform', (d) => `translate(${d.x}, ${d.y})`);
    groups
      .select('circle')
      .attr('r', 8.5 / k)
      .attr('fill', (d) => d.color)
      .attr('stroke', '#111827')
      .attr('stroke-width', 1.2 / k);

    groups
      .select('text')
      .attr('font-size', `${9.5 / k}px`)
      .attr('fill', (d) => contrastTextColor(d.color))
      .text((d) => String(d.tryNumber));
  }

  _renderReveal() {
    if (!this.projection) return;
    this.revealG.selectAll('*').remove();
    if (this.revealCountryG) this.revealCountryG.selectAll('*').remove();
    if (!this.revealed) return;

    const k = this.currentTransform?.k || 1;
    const { answer, bestGuess, answerCountryId } = this.revealed;

    // 보통(나라 맞히기) 난이도에서는 정답 국가 테두리를 초록색으로 강조 표시합니다.
    if (
      this.fillMode === 'country' &&
      this.revealCountryG &&
      answerCountryId != null &&
      this.featureById.has(String(answerCountryId))
    ) {
      const feat = this.featureById.get(String(answerCountryId));
      const d = this.pathGen(feat);
      if (d) {
        const alreadyFilled = this.guesses.some(
          (g) => g.countryId != null && String(g.countryId) === String(answerCountryId)
        );
        this.revealCountryG
          .append('path')
          .attr('class', 'answer-country-outline')
          .attr('data-answer-country-id', String(answerCountryId))
          .attr('d', d)
          .attr('fill', alreadyFilled ? 'none' : 'rgba(22, 163, 74, 0.22)')
          .attr('stroke', '#15803d')
          .attr('stroke-width', 2.4 / k)
          .attr('stroke-linejoin', 'round');
      }
    }

    const ansPt = this.projection([answer.lng, answer.lat]);
    if (!ansPt || !Number.isFinite(ansPt[0]) || !Number.isFinite(ansPt[1])) return;

    if (bestGuess) {
      const bestPt = this.projection([bestGuess.lng, bestGuess.lat]);
      if (bestPt && Number.isFinite(bestPt[0]) && Number.isFinite(bestPt[1])) {
        this.revealG
          .append('line')
          .attr('class', 'answer-line')
          .attr('x1', bestPt[0])
          .attr('y1', bestPt[1])
          .attr('x2', ansPt[0])
          .attr('y2', ansPt[1])
          .attr('stroke', '#15803d')
          .attr('stroke-width', 2 / k)
          .attr('stroke-dasharray', `${5 / k} ${4 / k}`)
          .attr('stroke-linecap', 'round');
      }
    }

    // 눈에 띄는 초록색 별 마커
    const marker = this.revealG
      .append('g')
      .attr('class', 'answer-marker')
      .attr('data-x', ansPt[0])
      .attr('data-y', ansPt[1])
      .attr('transform', `translate(${ansPt[0]}, ${ansPt[1]}) scale(${1 / k})`);

    marker
      .append('circle')
      .attr('r', 12)
      .attr('fill', '#16a34a')
      .attr('stroke', '#ffffff')
      .attr('stroke-width', 2);

    marker
      .append('path')
      .attr('d', starPath(7, 3.2))
      .attr('fill', '#ffffff');
  }

  setEnabled(enabled) {
    this.enabled = Boolean(enabled);
    if (this.svg) {
      this.svg.classed('map-interactive', this.enabled);
    }
  }

  /**
   * 추측 결과를 지도에 반영합니다.
   * @param {{ lat: number, lng: number, km: number, color: string, tryNumber: number, countryId: string | null }} guess
   */
  recordGuess(guess) {
    this.guesses.push(guess);
    this._renderFills();
    this._renderMarkers();
  }

  /**
   * 문제 종료 후 실제 정답 위치와 최단 추측 사이의 점선을 표시합니다.
   * @param {{ answer: { lat: number, lng: number }, bestGuess: { lat: number, lng: number } | null }} info
   */
  revealAnswer(info) {
    this.revealed = info;
    this._renderReveal();

    // 모바일 cover 모드에서는 정답(초록 별)이 화면 밖(예: 한국·미국·호주)에 있을 수 있으므로
    // 정답 위치가 보이도록 수평 중앙으로 부드럽게 이동합니다.
    if (
      this.isCoverMode &&
      this.worldWidth > this.width &&
      this.projection &&
      this.zoomBehavior &&
      window.d3 &&
      info?.answer
    ) {
      const ansPt = this.projection([info.answer.lng, info.answer.lat]);
      if (ansPt && Number.isFinite(ansPt[0])) {
        const minTx = this.width - this.worldWidth;
        const targetTx = Math.max(minTx, Math.min(0, this.width / 2 - ansPt[0]));
        const targetTransform = window.d3.zoomIdentity.translate(targetTx, 0);
        this.svg
          .transition()
          .duration(260)
          .call(this.zoomBehavior.transform, targetTransform);
      }
    }
  }

  /**
   * 다음 문제를 위해 모든 추측 채움, 클립 경로, 마커, 정답 표시 및 줌을 초기화합니다.
   */
  resetQuestion() {
    this.questionCounter += 1;
    this.guesses = [];
    this.revealed = null;

    if (this.defs) {
      this.defs.selectAll('clipPath.glow-clip').remove();
    }
    if (this.fillsG) {
      this.fillsG.selectAll('*').remove();
    }
    if (this.revealCountryG) {
      this.revealCountryG.selectAll('*').remove();
    }
    if (this.markersG) {
      this.markersG.selectAll('*').remove();
    }
    if (this.revealG) {
      this.revealG.selectAll('*').remove();
    }
    if (this.svg && this.zoomBehavior && window.d3) {
      this.svg.call(
        this.zoomBehavior.transform,
        this.defaultTransform || window.d3.zoomIdentity
      );
    }
  }
}
