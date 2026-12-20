import {
  contrastTextColor,
  haversineKm,
  pickScaleBar,
  GLOW_RADIUS_KM,
  kmToDegrees,
} from './geo.js';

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

/**
 * wheel 이벤트를 트랙패드 핀치('pinch'), 트랙패드 두 손가락 스크롤('pan'),
 * 마우스 휠('zoom')으로 분류합니다.
 * @param {{ ctrlKey?: boolean, deltaMode?: number, deltaX?: number, deltaY?: number }} event
 * (geo.js가 아닌 이 파일에 둡니다: 배포 직후 브라우저 캐시에 옛 geo.js가 남아 있어도
 * 새 export 누락으로 모듈 로딩이 깨지지 않도록.)
 * @returns {'pinch' | 'pan' | 'zoom'}
 */
export function classifyWheel(event) {
  if (event?.ctrlKey) return 'pinch';
  const deltaMode = event?.deltaMode || 0;
  if (deltaMode !== 0) return 'zoom';

  const dx = event?.deltaX || 0;
  const dy = event?.deltaY || 0;
  const absY = Math.abs(dy);
  const isNearInteger = Math.abs(absY - Math.round(absY)) < 1e-6;
  if (dx === 0 && absY >= 50 && isNearInteger) {
    return 'zoom';
  }
  return 'pan';
}

// 트랙패드 스크롤 도중에는 빠른 스와이프가 마우스 휠처럼 보여도 계속 이동으로 처리합니다.
const WHEEL_PAN_LATCH_MS = 200;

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
    this.featureById = new Map(this.features.map((f) => [String(f.id), f]));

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
    this.svg.node().addEventListener('wheel', (e) => this._handleWheel(e), {
      passive: false,
    });
  }

  _handleWheel(event) {
    event.preventDefault();
    if (!this.zoomBehavior || !this.svg) return;

    const d3 = window.d3;
    let kind = classifyWheel(event);
    const now = performance.now();
    if (kind === 'zoom' && event.deltaMode === 0 && now - (this._lastWheelPanAt || -Infinity) < WHEEL_PAN_LATCH_MS) {
      kind = 'pan';
    }
    if (kind === 'pan') this._lastWheelPanAt = now;

    if (kind === 'pan') {
      const k = this.currentTransform?.k || 1;
      const dx = -(event.deltaX || 0) / k;
      const dy = -(event.deltaY || 0) / k;
      if (dx !== 0 || dy !== 0) {
        this.zoomBehavior.translateBy(this.svg, dx, dy);
      }
      return;
    }

    const point = d3.pointer(event, this.svg.node());
    const dy = event.deltaY || 0;
    if (dy === 0) return;

    const factor =
      kind === 'pinch'
        ? Math.pow(2, -dy * 0.01)
        : Math.pow(2, -dy * (event.deltaMode === 1 ? 0.05 : event.deltaMode ? 1 : 0.002));

    this.zoomBehavior.scaleBy(this.svg, factor, point);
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
          countryId = String(feat.id);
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
      .data(this.features, (d) => String(d.id))
      .join('path')
      .attr('class', 'country')
      .attr('d', this.pathGen)
      .attr('fill', '#ffffff')
      .attr('stroke', 'none');

    // 국가 경계선 오버레이 (채움 레이어 위에 항상 선명하게 유지)
    this.borderPaths = this.bordersG
      .selectAll('path.country-border')
      .data(this.features, (d) => String(d.id))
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
        name,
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

  _renderFills() {
    if (!this.projection || !this.pathGen || !this.defs || !this.fillsG) return;
    const d3 = window.d3;
    const radiusDeg = kmToDegrees(GLOW_RADIUS_KM);

    // 거리가 먼 추측부터 먼저 그려, 원이 겹칠 때 더 가까운 추측 색상이 항상 위에 오도록 정렬합니다.
    const landGuesses = this.guesses
      .filter((g) => g.countryId != null && this.featureById.has(g.countryId))
      .slice()
      .sort((a, b) => b.km - a.km || a.tryNumber - b.tryNumber);

    this.defs.selectAll('clipPath.glow-clip').remove();
    this.fillsG.selectAll('path.guess-fill').remove();

    for (const g of landGuesses) {
      const feature = this.featureById.get(g.countryId);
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
    if (!this.revealed) return;

    const k = this.currentTransform?.k || 1;
    const { answer, bestGuess } = this.revealed;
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
