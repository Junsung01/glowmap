import { contrastTextColor, haversineKm, pickScaleBar, kmToDegrees } from './geo.js';
import { createTrackpadWheelHandler } from './wheel.js';
import { US_STATE_KO, US_STATE_REGION, US_REGIONS } from './usgame.js';

export const US_GLOW_RADIUS_KM = 150;

// 권역 라벨 위치 (주 라벨과 겹치지 않는 외곽 여백 좌표 [lng, lat])
const REGION_LABEL_COORDS = [
  { region: '서부', coords: [-112.8, 50.2] },
  { region: '중서부', coords: [-95.5, 50.2] },
  { region: '북동부', coords: [-74.5, 46.1] },
  { region: '남부', coords: [-90.2, 27.6] },
];

export const US_ATLAS_URL =
  'https://cdn.jsdelivr.net/npm/us-atlas@3/states-10m.json';

// 48개 본토 주만 포함: 알래스카(02), 하와이(15), 워싱턴 DC(11 -> 메릴랜드로 흡수), 해외 영토(>56) 제외
const EXCLUDED_STATE_IDS = new Set([2, 15, 11]);

// 동북부·중대서양의 면적이 작은 주들은 오른쪽 대서양 여백에 한국어 지시선(leader line)으로 표시
const CALLOUT_STATES = [
  { name: 'Vermont', label: '버몬트', slot: 0 },
  { name: 'New Hampshire', label: '뉴햄프셔', slot: 1 },
  { name: 'Massachusetts', label: '매사추세츠', slot: 2 },
  { name: 'Rhode Island', label: '로드아일랜드', slot: 3 },
  { name: 'Connecticut', label: '코네티컷', slot: 4 },
  { name: 'New Jersey', label: '뉴저지', slot: 5 },
  { name: 'Delaware', label: '델라웨어', slot: 6 },
  { name: 'Maryland', label: '메릴랜드', slot: 7 },
];
const CALLOUT_NAME_SET = new Set(CALLOUT_STATES.map((c) => c.name));

// 이름이 길거나 주 모양이 좁은 주는 깔끔하게 2줄 한국어 라벨로 표시
const MULTILINE_LABELS = {
  'North Dakota': ['노스', '다코타'],
  'South Dakota': ['사우스', '다코타'],
  'North Carolina': ['노스', '캐롤라이나'],
  'South Carolina': ['사우스', '캐롤라이나'],
  'West Virginia': ['웨스트', '버지니아'],
  Pennsylvania: ['펜실', '베이니아'],
};

// 미시간(상·하반도), 플로리다(반도), 루이지애나, 버지니아 등 폴리곤 중심 미세 보정 (lng, lat 오프셋)
const LABEL_NUDGE_DEG = {
  Michigan: [0.9, -1.2],
  Florida: [0.7, -0.5],
  Louisiana: [-0.6, 0.2],
  Virginia: [0.45, -0.18],
  California: [-0.4, -0.3],
  Idaho: [-0.2, -0.8],
  Oklahoma: [0.5, 0.0],
  Kentucky: [0.3, 0.0],
  Tennessee: [0.0, 0.0],
  'West Virginia': [-0.35, -0.25],
  Illinois: [-0.28, 0.15],
  Indiana: [0.22, -0.15],
  Mississippi: [-0.22, 0.15],
  Alabama: [0.24, -0.1],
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
    pts.push(
      `${(Math.cos(angle) * r).toFixed(2)},${(Math.sin(angle) * r).toFixed(2)}`
    );
  }
  return `M${pts.join('L')}Z`;
}

/**
 * 미국 본토 48개 주 전용 지도 (WorldMap과 동일한 인터페이스).
 */
export class UsMap {
  /**
   * @param {HTMLElement} containerEl
   * @param {{ onGuess: (payload: { lat: number, lng: number, stateId: string, stateName: string, stateKo: string }) => void }} options
   */
  constructor(containerEl, { onGuess }) {
    this.containerEl = containerEl;
    this.onGuess = onGuess;
    this.enabled = false;

    this.features = [];
    this.dcFeature = null;
    this.featureByName = new Map();
    this.marylandFeature = null;
    this.regionDividerGeo = null;
    this.mergedRegionGeo = new Map();
    this.hintRegion = null;
    this.fillMode = 'state'; // 'state' | 'us-glow'
    this.questionCounter = 0;

    this.width = 0;
    this.height = 0;
    this.projection = null;
    this.pathGen = null;
    this.defaultTransform = window.d3 ? window.d3.zoomIdentity : { k: 1, x: 0, y: 0 };
    this.currentTransform = this.defaultTransform;
    this.hasInitializedTransform = false;

    this.guesses = []; // { lat, lng, km, score, color, tryNumber, stateId, stateName, stateKo, isCorrectState }
    this.stateColors = new Map(); // stateName -> { color, km, score }
    this.revealed = null; // { answer: { lat, lng }, bestGuess: { lat, lng } | null, answerState?: string }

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

    const us = await d3.json(US_ATLAS_URL);
    const allStates = topojson.feature(us, us.objects.states).features;

    this.dcFeature = allStates.find((f) => Number(f.id) === 11) || null;
    this.features = allStates.filter((f) => {
      const idNum = Number(f.id);
      return Number.isFinite(idNum) && idNum <= 56 && !EXCLUDED_STATE_IDS.has(idNum);
    });
    this.featureByName = new Map(
      this.features.map((f) => [f.properties?.name || '', f])
    );
    this.marylandFeature = this.featureByName.get('Maryland') || null;

    // 미국 인구조사국(Census) 4대 권역 경계선(topojson.mesh) 및 권역별 병합 외곽선(topojson.merge) 사전 계산
    const isContiguousGeom = (g) => {
      const idNum = Number(g?.id);
      return Number.isFinite(idNum) && idNum <= 56 && idNum !== 2 && idNum !== 15;
    };
    const regionOfGeom = (g) => {
      const idNum = Number(g?.id);
      if (idNum === 11) return '남부';
      return US_STATE_REGION[g?.properties?.name] || null;
    };

    this.regionDividerGeo = topojson.mesh(
      us,
      us.objects.states,
      (a, b) =>
        a !== b &&
        isContiguousGeom(a) &&
        isContiguousGeom(b) &&
        regionOfGeom(a) != null &&
        regionOfGeom(b) != null &&
        regionOfGeom(a) !== regionOfGeom(b)
    );

    this.mergedRegionGeo = new Map();
    const stateGeoms = us.objects.states.geometries || [];
    for (const reg of US_REGIONS) {
      const regGeoms = stateGeoms.filter(
        (g) => isContiguousGeom(g) && regionOfGeom(g) === reg
      );
      if (regGeoms.length > 0) {
        this.mergedRegionGeo.set(reg, topojson.merge(us, regGeoms));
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
      .attr('class', 'worldmap-svg usmap-svg')
      .attr('role', 'img')
      .attr('aria-label', '미국 48개 주 지도 추측 영역');

    this.defs = this.svg.append('defs');

    this.bgRect = this.svg
      .append('rect')
      .attr('class', 'ocean-bg')
      .attr('fill', '#eef3f7');

    this.rootG = this.svg.append('g').attr('class', 'map-root');
    this.statesG = this.rootG.append('g').attr('class', 'layer-countries');
    this.hintTintG = this.rootG
      .append('g')
      .attr('class', 'layer-region-hint-tint')
      .attr('pointer-events', 'none');
    this.fillsG = this.rootG
      .append('g')
      .attr('class', 'layer-fills')
      .attr('pointer-events', 'none');
    this.bordersG = this.rootG
      .append('g')
      .attr('class', 'layer-borders')
      .attr('pointer-events', 'none');
    this.regionsG = this.rootG
      .append('g')
      .attr('class', 'layer-region-borders')
      .attr('pointer-events', 'none');
    this.hintOutlineG = this.rootG
      .append('g')
      .attr('class', 'layer-region-hint-outline')
      .attr('pointer-events', 'none');
    this.revealStateG = this.rootG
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

    // 거리 축척 막대
    this.scaleBarEl = document.createElement('div');
    this.scaleBarEl.className = 'map-scale-bar';
    this.scaleBarEl.setAttribute('aria-hidden', 'true');
    this.scaleBarEl.innerHTML = `
      <div class="map-scale-header">
        <span class="map-scale-label"></span>
        <span class="map-scale-note">(미국 본토 기준)</span>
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
      .scaleExtent([1, 10])
      .on('zoom', (event) => {
        this.currentTransform = event.transform;
        this.rootG.attr('transform', event.transform);
        this._applyZoomScale();
      });

    this.svg.call(this.zoomBehavior);
    this.svg.on('wheel.zoom', null);
    const wheelHandler = createTrackpadWheelHandler({
      getSvg: () => this.svg,
      getZoomBehavior: () => this.zoomBehavior,
      getTransform: () => this.currentTransform,
    });
    this.svg.node().addEventListener('wheel', wheelHandler, { passive: false });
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
      const stateEl = e.target.closest('path.country');

      if (!stateEl) {
        if (this.fillMode !== 'us-glow') return;
        this.onGuess({
          lat,
          lng,
          stateId: null,
          stateName: null,
          stateKo: null,
        });
        return;
      }

      const rawFeat = d3.select(stateEl).datum();
      if (!rawFeat) return;

      // 워싱턴 DC(11) 클릭은 메릴랜드(24)로 흡수 처리
      const feat =
        Number(rawFeat.id) === 11 && this.marylandFeature
          ? this.marylandFeature
          : rawFeat;
      const stateName = feat.properties?.name || null;
      if (!stateName || !US_STATE_KO[stateName]) return;

      this.onGuess({
        lat,
        lng,
        stateId: String(feat.id),
        stateName,
        stateKo: US_STATE_KO[stateName],
      });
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

  /**
   * 숨겨져 있던 지도 컨테이너가 다시 보일 때 현재 크기로 재맞춤합니다.
   */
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

  _render() {
    const d3 = window.d3;
    const rect = this.containerEl.getBoundingClientRect();
    const measuredW = Math.floor(rect.width);
    const measuredH = Math.floor(rect.height);
    if (measuredW < 10 || measuredH < 10) {
      // 컨테이너가 hidden 상태면 기본값만 세팅하고 표시될 때 refreshSize로 다시 맞춥니다.
      if (!this.width) this.width = 640;
      if (!this.height) this.height = 420;
    } else {
      this.width = measuredW;
      this.height = measuredH;
    }

    const isCompact = this.width < 460;
    const padLeft = isCompact ? 8 : 16;
    const padTop = isCompact ? 22 : 28;
    const padBottom = isCompact ? 34 : 36;
    // 오른쪽 대서양 영역에 동북부 작은 주들의 한국어 지시선 라벨 여백 확보
    const padRight = isCompact ? 54 : Math.min(92, Math.max(70, Math.round(this.width * 0.12)));

    this.svg.attr('viewBox', `0 0 ${this.width} ${this.height}`);
    this.bgRect.attr('width', this.width).attr('height', this.height);

    const collection = {
      type: 'FeatureCollection',
      features: this.features,
    };

    this.projection = d3
      .geoAlbers()
      .fitExtent(
        [
          [padLeft, padTop],
          [Math.max(padLeft + 80, this.width - padRight), Math.max(padTop + 80, this.height - padBottom)],
        ],
        collection
      );

    this.pathGen = d3.geoPath(this.projection);
    this.defaultTransform = d3.zoomIdentity;

    if (this.zoomBehavior) {
      this.zoomBehavior
        .extent([
          [0, 0],
          [this.width, this.height],
        ])
        .translateExtent([
          [0, 0],
          [this.width, this.height],
        ]);
    }

    const clickableFeatures = this.dcFeature
      ? [...this.features, this.dcFeature]
      : this.features;

    // 주 기본 폴리곤 (클릭 영역 판별용, 기본 흰색)
    this.statePaths = this.statesG
      .selectAll('path.country')
      .data(clickableFeatures, (d) => String(d.id))
      .join('path')
      .attr('class', 'country us-state')
      .attr('data-state', (d) =>
        Number(d.id) === 11 ? 'Maryland' : d.properties?.name || ''
      )
      .attr('d', this.pathGen)
      .attr('fill', '#ffffff')
      .attr('stroke', 'none');

    // 주 경계선 오버레이
    this.borderPaths = this.bordersG
      .selectAll('path.country-border')
      .data(this.features, (d) => String(d.id))
      .join('path')
      .attr('class', 'country-border')
      .attr('d', this.pathGen)
      .attr('fill', 'none')
      .attr('stroke', '#9aa5b1');

    // 항상 표시되는 미국 4대 권역 경계선 (점선, 주 경계보다 뚜렷하게, 빨강 계열 제외)
    this.regionBorderPath = this.regionsG
      .selectAll('path.us-region-border')
      .data(this.regionDividerGeo ? [this.regionDividerGeo] : [])
      .join('path')
      .attr('class', 'us-region-border')
      .attr('d', this.pathGen)
      .attr('fill', 'none')
      .attr('stroke', '#3b5b8a')
      .attr('stroke-opacity', 0.78)
      .attr('stroke-linecap', 'round');

    this._renderLabels(padRight, isCompact);
    this._renderHintRegion();
    this._renderFills();
    this._renderMarkers();
    this._renderReveal();

    if (!this.hasInitializedTransform) {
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

  _renderLabels(padRight, isCompact) {
    const d3 = window.d3;
    this.labelsG.selectAll('*').remove();
    if (!this.projection || !this.pathGen) return;

    const inlineData = [];
    const calloutAnchors = new Map();

    for (const f of this.features) {
      const name = f.properties?.name;
      const ko = US_STATE_KO[name];
      if (!name || !ko) continue;

      const mainPoly = largestPolygonFeature(f, this.pathGen);
      const area = this.pathGen.area(mainPoly);
      let centroid = this.pathGen.centroid(mainPoly);
      if (!centroid || !Number.isFinite(centroid[0]) || !Number.isFinite(centroid[1])) {
        continue;
      }

      if (LABEL_NUDGE_DEG[name]) {
        const geoCenter = this.projection.invert(centroid);
        if (geoCenter && Number.isFinite(geoCenter[0]) && Number.isFinite(geoCenter[1])) {
          const [dlng, dlat] = LABEL_NUDGE_DEG[name];
          const nudged = this.projection([geoCenter[0] + dlng, geoCenter[1] + dlat]);
          if (nudged && Number.isFinite(nudged[0]) && Number.isFinite(nudged[1])) {
            centroid = nudged;
          }
        }
      }

      if (CALLOUT_NAME_SET.has(name)) {
        calloutAnchors.set(name, { x: centroid[0], y: centroid[1], area });
      } else {
        const lines = MULTILINE_LABELS[name] || [ko];
        inlineData.push({
          id: String(f.id),
          name,
          ko,
          lines,
          x: centroid[0],
          y: centroid[1],
          area,
        });
      }
    }

    // 본토 내부 한국어 라벨
    this.inlineLabels = this.labelsG
      .selectAll('text.us-state-label')
      .data(inlineData, (d) => d.id)
      .join('text')
      .attr('class', 'country-label us-state-label')
      .attr('x', (d) => d.x)
      .attr('y', (d) => d.y)
      .attr('text-anchor', 'middle')
      .attr('dominant-baseline', 'central');

    this.inlineLabels.each(function (d) {
      const textEl = d3.select(this);
      textEl.text(null);
      if (d.lines.length === 1) {
        textEl.text(d.lines[0]);
      } else {
        const startDy = -((d.lines.length - 1) * 0.52);
        d.lines.forEach((line, idx) => {
          textEl
            .append('tspan')
            .attr('x', d.x)
            .attr('dy', idx === 0 ? `${startDy}em` : '1.08em')
            .text(line);
        });
      }
    });

    // 동북부·중대서양 작은 주 지시선(leader line) + 한국어 라벨
    const bounds = this.pathGen.bounds({
      type: 'FeatureCollection',
      features: this.features,
    });
    const eastEdge = bounds[1][0];
    const calloutX = Math.min(
      this.width - (isCompact ? 4 : 8),
      Math.max(eastEdge + (isCompact ? 8 : 14), this.width - padRight + (isCompact ? 4 : 10))
    );

    const anchorYs = CALLOUT_STATES.map((c) => calloutAnchors.get(c.name)?.y).filter(
      (v) => Number.isFinite(v)
    );
    const minY = anchorYs.length ? Math.min(...anchorYs) : this.height * 0.2;
    const maxY = anchorYs.length ? Math.max(...anchorYs) : this.height * 0.6;
    const slotStep = isCompact ? 13 : 16.5;
    const totalSpan = (CALLOUT_STATES.length - 1) * slotStep;
    const centerY = (minY + maxY) / 2;
    const startY = Math.max(
      14,
      Math.min(this.height - totalSpan - 42, centerY - totalSpan / 2)
    );

    const calloutData = CALLOUT_STATES.map((c, idx) => {
      const anchor = calloutAnchors.get(c.name);
      if (!anchor) return null;
      return {
        ...c,
        ax: anchor.x,
        ay: anchor.y,
        lx: calloutX,
        ly: startY + idx * slotStep,
      };
    }).filter(Boolean);

    const calloutG = this.labelsG
      .selectAll('g.us-callout')
      .data(calloutData, (d) => d.name)
      .join('g')
      .attr('class', 'us-callout');

    calloutG
      .append('line')
      .attr('class', 'us-callout-line')
      .attr('x1', (d) => d.ax)
      .attr('y1', (d) => d.ay)
      .attr('x2', (d) => d.lx - 3)
      .attr('y2', (d) => d.ly)
      .attr('stroke', '#94a3b8')
      .attr('stroke-linecap', 'round');

    calloutG
      .append('circle')
      .attr('class', 'us-callout-dot')
      .attr('cx', (d) => d.ax)
      .attr('cy', (d) => d.ay)
      .attr('fill', '#64748b');

    calloutG
      .append('text')
      .attr('class', 'country-label us-callout-label')
      .attr('x', (d) => d.lx)
      .attr('y', (d) => d.ly)
      .attr('text-anchor', 'start')
      .attr('dominant-baseline', 'central')
      .text((d) => d.label);

    this.calloutG = calloutG;

    // 4대 권역 이름 라벨 (서부 / 중서부 / 남부 / 북동부 — 주 라벨과 겹치지 않는 여백 배치)
    const regionLabelData = REGION_LABEL_COORDS.map((item) => {
      const pt = this.projection(item.coords);
      if (!pt || !Number.isFinite(pt[0]) || !Number.isFinite(pt[1])) return null;
      return {
        region: item.region,
        x: Math.max(18, Math.min(this.width - 20, pt[0])),
        y: Math.max(10, Math.min(this.height - 16, pt[1])),
      };
    }).filter(Boolean);

    this.regionLabelTexts = this.labelsG
      .selectAll('text.us-region-label')
      .data(regionLabelData, (d) => d.region)
      .join('text')
      .attr('class', 'us-region-label')
      .attr('data-region', (d) => d.region)
      .attr('x', (d) => d.x)
      .attr('y', (d) => d.y)
      .attr('text-anchor', 'middle')
      .attr('dominant-baseline', 'central')
      .text((d) => d.region);
  }

  _updateScaleBar() {
    if (!this.projection || !this.scaleBarEl || !this.width || !this.height) return;

    const k = this.currentTransform?.k || 1;
    const [px, py] = this.currentTransform.invert([this.width / 2, this.height / 2]);
    const center = this.projection.invert([px, py]);
    if (!center || !Number.isFinite(center[0]) || !Number.isFinite(center[1])) return;

    const [lng, lat] = center;
    const p1 = this.projection([lng, lat]);
    const p2 = this.projection([lng + 1, lat]);
    if (!p1 || !p2 || !Number.isFinite(p1[0]) || !Number.isFinite(p2[0])) return;

    const screenDist = Math.hypot(p2[0] - p1[0], p2[1] - p1[1]) * k;
    const groundKm = haversineKm({ lat, lng }, { lat, lng: lng + 1 });
    if (!Number.isFinite(groundKm) || groundKm <= 0) return;

    const picked = pickScaleBar(screenDist / groundKm, 60, 140);
    if (!picked) return;

    this.scaleLabelEl.textContent = `${picked.km.toLocaleString('ko-KR')} km`;
    this.scaleLineEl.style.width = `${picked.widthPx}px`;
  }

  _applyZoomScale() {
    const k = this.currentTransform?.k || 1;
    const isCompact = this.width < 460;

    if (this.borderPaths) {
      this.borderPaths.attr('stroke-width', 0.7 / k);
    }

    if (this.regionBorderPath) {
      this.regionBorderPath
        .attr('stroke-width', 1.75 / k)
        .attr('stroke-dasharray', `${5.5 / k} ${3.5 / k}`);
    }

    if (this.hintOutlineG) {
      this.hintOutlineG
        .selectAll('path.us-region-hint-outline')
        .attr('stroke-width', 2.6 / k);
    }

    if (this.regionLabelTexts) {
      const regPx = isCompact ? 8.2 : 10.2;
      this.regionLabelTexts
        .attr('font-size', `${regPx / k}px`)
        .style('display', k > 2.2 ? 'none' : null);
    }

    if (this.inlineLabels) {
      const basePx = isCompact ? 6.3 : 9.2;
      const fontSize = Math.min(11, basePx * Math.pow(k, 0.18)) / k;
      this.inlineLabels.attr('font-size', `${fontSize}px`);
    }

    if (this.calloutG) {
      const calloutPx = isCompact ? 6.4 : 8.5;
      this.calloutG
        .selectAll('line.us-callout-line')
        .attr('stroke-width', 0.75 / k);
      this.calloutG.selectAll('circle.us-callout-dot').attr('r', 1.6 / k);
      this.calloutG
        .selectAll('text.us-callout-label')
        .attr('font-size', `${calloutPx / k}px`);
    }

    this.markersG.selectAll('g.guess-marker').each(function () {
      const g = window.d3.select(this);
      g.select('circle')
        .attr('r', 8.5 / k)
        .attr('stroke-width', 1.2 / k);
      g.select('text').attr('font-size', `${9.5 / k}px`);
    });

    this.revealStateG
      .selectAll('path.answer-state-outline')
      .attr('stroke-width', 2.8 / k);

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
    this.fillMode = mode === 'us-glow' ? 'us-glow' : 'state';
    this._renderFills();
    this._renderReveal();
  }

  /**
   * 2번 오답 후 공개된 힌트 권역을 연한 파랑 음영(거리 채움 아래)과 뚜렷한 외곽선으로 강조합니다.
   * @param {'북동부' | '중서부' | '남부' | '서부' | null} regionName
   */
  setHintRegion(regionName) {
    this.hintRegion =
      regionName && this.mergedRegionGeo.has(regionName) ? regionName : null;
    this._renderHintRegion();
  }

  _renderHintRegion() {
    if (!this.hintTintG || !this.hintOutlineG) return;
    this.hintTintG.selectAll('*').remove();
    this.hintOutlineG.selectAll('*').remove();
    if (!this.hintRegion || !this.pathGen) return;

    const merged = this.mergedRegionGeo.get(this.hintRegion);
    if (!merged) return;
    const d = this.pathGen(merged);
    if (!d) return;

    const k = this.currentTransform?.k || 1;
    this.hintTintG
      .append('path')
      .attr('class', 'us-region-hint-tint')
      .attr('data-hint-region', this.hintRegion)
      .attr('d', d)
      .attr('fill', '#bfdbfe')
      .attr('fill-opacity', 0.34)
      .attr('pointer-events', 'none');

    this.hintOutlineG
      .append('path')
      .attr('class', 'us-region-hint-outline')
      .attr('data-hint-region', this.hintRegion)
      .attr('d', d)
      .attr('fill', 'none')
      .attr('stroke', '#2563eb')
      .attr('stroke-width', 2.6 / k)
      .attr('stroke-linejoin', 'round')
      .attr('pointer-events', 'none');
  }

  _renderFills() {
    if (!this.projection || !this.pathGen || !this.fillsG) return;
    const d3 = window.d3;

    if (this.defs) this.defs.selectAll('clipPath.us-land-clip').remove();
    this.fillsG.selectAll('*').remove();

    if (this.fillMode === 'us-glow') {
      // 미국 어려움: 150km 원형 글로우를 미국 본토 육지 전체에 클립합니다.
      if (this.guesses.length === 0 || !this.defs) return;
      const landFeatures = this.dcFeature
        ? [...this.features, this.dcFeature]
        : this.features;
      const clipId = `us-land-clip-${this.questionCounter}`;
      const clipEl = this.defs
        .append('clipPath')
        .attr('class', 'us-land-clip')
        .attr('id', clipId);
      for (const f of landFeatures) {
        const d = this.pathGen(f);
        if (d) clipEl.append('path').attr('d', d);
      }

      const radiusDeg = kmToDegrees(US_GLOW_RADIUS_KM);
      const ordered = this.guesses
        .slice()
        .sort((a, b) => b.km - a.km || a.tryNumber - b.tryNumber);

      const group = this.fillsG
        .append('g')
        .attr('class', 'us-glow-group')
        .attr('clip-path', `url(#${clipId})`)
        .attr('pointer-events', 'none');

      for (const g of ordered) {
        const circleGeo = d3
          .geoCircle()
          .center([g.lng, g.lat])
          .radius(radiusDeg)
          .precision(1.5)();
        const d = this.pathGen(circleGeo);
        if (!d) continue;
        group
          .append('path')
          .attr('class', 'guess-fill us-glow-fill')
          .attr('data-try', g.tryNumber)
          .attr('d', d)
          .attr('fill', g.color)
          .attr('pointer-events', 'none');
      }
      return;
    }

    const fillEntries = [];
    for (const [stateName, info] of this.stateColors.entries()) {
      const feat = this.featureByName.get(stateName);
      if (!feat) continue;
      fillEntries.push({ stateName, feature: feat, color: info.color });
    }

    this.fillsG
      .selectAll('path.us-state-fill')
      .data(fillEntries, (d) => d.stateName)
      .join('path')
      .attr('class', 'us-state-fill guess-fill')
      .attr('data-state', (d) => d.stateName)
      .attr('d', (d) => this.pathGen(d.feature))
      .attr('fill', (d) => d.color)
      .attr('pointer-events', 'none');
  }

  _renderMarkers() {
    if (!this.projection) return;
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
    if (!this.projection || !this.pathGen) return;
    this.revealG.selectAll('*').remove();
    this.revealStateG.selectAll('*').remove();
    if (!this.revealed) return;

    const k = this.currentTransform?.k || 1;
    const { answer, bestGuess, answerState } = this.revealed;

    // 정답 주 테두리 강조 및 미선택 시 연한 초록 음영 표시 (보통 난이도)
    if (this.fillMode === 'state' && answerState && this.featureByName.has(answerState)) {
      const feat = this.featureByName.get(answerState);
      const alreadyFilled = this.stateColors.has(answerState);
      this.revealStateG
        .append('path')
        .attr('class', 'answer-state-outline')
        .attr('data-answer-state', answerState)
        .attr('d', this.pathGen(feat))
        .attr('fill', alreadyFilled ? 'none' : 'rgba(22, 163, 74, 0.22)')
        .attr('stroke', '#15803d')
        .attr('stroke-width', 2.8 / k)
        .attr('stroke-linejoin', 'round');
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

  recordGuess(guess) {
    this.guesses.push(guess);
    if (guess.stateName) {
      const prev = this.stateColors.get(guess.stateName);
      if (!prev || guess.score > prev.score || (guess.score === prev.score && guess.km < prev.km)) {
        this.stateColors.set(guess.stateName, {
          color: guess.color,
          km: guess.km,
          score: guess.score,
        });
      }
    }
    this._renderFills();
    this._renderMarkers();
  }

  revealAnswer(info) {
    this.revealed = info;
    this._renderReveal();
  }

  resetQuestion() {
    this.questionCounter += 1;
    this.guesses = [];
    this.stateColors.clear();
    this.revealed = null;
    this.hintRegion = null;

    if (this.defs) this.defs.selectAll('clipPath.us-land-clip').remove();
    if (this.hintTintG) this.hintTintG.selectAll('*').remove();
    if (this.hintOutlineG) this.hintOutlineG.selectAll('*').remove();
    if (this.fillsG) this.fillsG.selectAll('*').remove();
    if (this.markersG) this.markersG.selectAll('*').remove();
    if (this.revealG) this.revealG.selectAll('*').remove();
    if (this.revealStateG) this.revealStateG.selectAll('*').remove();

    if (this.svg && this.zoomBehavior && window.d3) {
      this.svg.call(
        this.zoomBehavior.transform,
        this.defaultTransform || window.d3.zoomIdentity
      );
    }
  }
}
