import { GOOGLE_MAPS_API_KEY } from '../config.js';

const ESRI_SATELLITE_URL =
  'https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}';
const ESRI_ATTRIBUTION =
  'Tiles &copy; Esri &mdash; Source: Esri, Maxar, Earthstar Geographics, and the GIS User Community';

let googleMapsPromise = null;
let googleAuthFailed = false;

function loadGoogleMapsApi(apiKey) {
  if (googleAuthFailed) {
    return Promise.reject(new Error('Google Maps API 인증 실패'));
  }
  if (window.google && window.google.maps && window.google.maps.StreetViewService) {
    return Promise.resolve(window.google.maps);
  }
  if (googleMapsPromise) {
    return googleMapsPromise;
  }

  googleMapsPromise = new Promise((resolve, reject) => {
    const prevAuthFail = window.gm_authFailure;
    window.gm_authFailure = () => {
      googleAuthFailed = true;
      if (typeof prevAuthFail === 'function') prevAuthFail();
      reject(new Error('Google Maps API 키 인증에 실패했습니다.'));
    };

    const script = document.createElement('script');
    script.src = `https://maps.googleapis.com/maps/api/js?key=${encodeURIComponent(apiKey)}`;
    script.async = true;
    script.defer = true;
    script.onload = () => {
      if (window.google && window.google.maps) {
        resolve(window.google.maps);
      } else {
        reject(new Error('Google Maps 객체를 불러오지 못했습니다.'));
      }
    };
    script.onerror = () => {
      googleMapsPromise = null;
      reject(new Error('Google Maps 스크립트 로드에 실패했습니다.'));
    };
    document.head.appendChild(script);
  });

  return googleMapsPromise;
}

function findStreetViewPanorama(maps, location) {
  return new Promise((resolve) => {
    const svService = new maps.StreetViewService();
    svService.getPanorama(
      {
        location: { lat: location.lat, lng: location.lng },
        radius: 50000,
        source: maps.StreetViewSource.OUTDOOR,
        preference: maps.StreetViewPreference.NEAREST,
      },
      (data, status) => {
        if (status === 'OK' && data && data.location && data.location.latLng) {
          resolve(data);
        } else {
          resolve(null);
        }
      }
    );
  });
}

function computeSatelliteBounds(lat, lng) {
  // 약 ±2.8km(가로/세로 약 5.5km) 범위로 이동을 제한해 지명 노출을 방지합니다.
  const latDelta = 0.025;
  const cosLat = Math.max(0.2, Math.cos((lat * Math.PI) / 180));
  const lngDelta = latDelta / cosLat;
  return [
    [Math.max(-85, lat - latDelta), lng - lngDelta],
    [Math.min(85, lat + latDelta), lng + lngDelta],
  ];
}

function isHiDpiScreen() {
  return (window.devicePixelRatio || 1) >= 1.5;
}

function defaultSatelliteZoom() {
  const isCompactMobile =
    typeof window.matchMedia === 'function' &&
    window.matchMedia('(max-width: 768px)').matches;
  return isCompactMobile ? 17 : 16;
}

export class SceneViewer {
  /**
   * @param {HTMLElement} containerEl
   * @param {{ onModeChange?: (info: { mode: string, label: string }) => void }} [options]
   */
  constructor(containerEl, options = {}) {
    this.containerEl = containerEl;
    this.onModeChange = options.onModeChange || (() => {});
    this.leafletMap = null;
    this.tileLayer = null;
    this.panorama = null;
    this.svHostEl = null;
    this.leafletHostEl = null;
    this.loadToken = 0;
    this.resizeObserver = null;
    this._invalidateTimer = null;
  }

  _observeResize() {
    if (this.resizeObserver || typeof ResizeObserver === 'undefined') return;
    this.resizeObserver = new ResizeObserver(() => {
      if (this.leafletMap && !this.containerEl.hidden && this.containerEl.offsetHeight > 0) {
        this.leafletMap.invalidateSize({ pan: false, animate: false });
      }
    });
    this.resizeObserver.observe(this.containerEl);
  }

  _clearHosts() {
    if (this._invalidateTimer !== null) {
      clearTimeout(this._invalidateTimer);
      this._invalidateTimer = null;
    }
    if (this.leafletMap) {
      this.leafletMap.remove();
      this.leafletMap = null;
    }
    this.tileLayer = null;
    this.panorama = null;
    this.svHostEl = null;
    this.leafletHostEl = null;
    this.containerEl.innerHTML = '';
  }

  clear() {
    this.loadToken += 1;
    this._clearHosts();
  }

  _renderSatellite(loc, label) {
    if (!window.L) {
      this.containerEl.innerHTML =
        '<div class="scene-error">지도 라이브러리(Leaflet)를 불러오지 못했습니다.</div>';
      this.onModeChange({ mode: 'error', label: '로드 오류' });
      return { lat: loc.lat, lng: loc.lng, mode: 'satellite' };
    }

    // 컨테이너가 숨겨져 있었다면 먼저 표시하고 레이아웃 크기를 확정합니다.
    this.containerEl.hidden = false;
    void this.containerEl.offsetHeight;

    const initialZoom = defaultSatelliteZoom();
    const token = this.loadToken;

    // 기존 Street View가 있었거나 Leaflet 인스턴스/호스트가 없거나 분리되었으면 새로 생성합니다.
    if (
      !this.leafletMap ||
      !this.leafletHostEl ||
      !this.leafletHostEl.isConnected ||
      this.leafletHostEl.parentNode !== this.containerEl
    ) {
      this._clearHosts();
      this.leafletHostEl = document.createElement('div');
      this.leafletHostEl.className = 'scene-canvas';
      this.containerEl.appendChild(this.leafletHostEl);

      this.leafletMap = window.L.map(this.leafletHostEl, {
        center: [loc.lat, loc.lng],
        zoom: initialZoom,
        minZoom: 14,
        maxZoom: 18,
        zoomControl: true,
        attributionControl: true,
        maxBoundsViscosity: 1.0,
      });

      const hiDpi = isHiDpiScreen();
      // Leaflet 1.9.4의 detectRetina는 tileSize를 128로 줄이고 zoomOffset을 +1 하며
      // options.maxZoom을 1 감소시킵니다. 따라서 maxZoom: 19, maxNativeZoom: 18을 주면
      // 플레이어 줌 범위(14~18)를 그대로 유지하면서 z15~z19 고해상도 타일을 요청합니다.
      this.tileLayer = window.L.tileLayer(ESRI_SATELLITE_URL, {
        attribution: ESRI_ATTRIBUTION,
        minZoom: 14,
        maxZoom: hiDpi ? 19 : 18,
        maxNativeZoom: 18,
        detectRetina: hiDpi,
      }).addTo(this.leafletMap);
    }

    const bounds = computeSatelliteBounds(loc.lat, loc.lng);
    this.leafletMap.setMaxBounds(null);
    this.leafletMap.invalidateSize({ pan: false, animate: false });
    this.leafletMap.setView([loc.lat, loc.lng], initialZoom, { animate: false });
    this.leafletMap.setMaxBounds(bounds);

    const refreshView = () => {
      if (!this.leafletMap || token !== this.loadToken || this.containerEl.hidden) return;
      const prevSize = this.leafletMap.getSize();
      this.leafletMap.invalidateSize({ pan: false, animate: false });
      const nextSize = this.leafletMap.getSize();
      if (prevSize.x === 0 || prevSize.y === 0 || prevSize.x !== nextSize.x || prevSize.y !== nextSize.y) {
        this.leafletMap.setView([loc.lat, loc.lng], initialZoom, { animate: false });
        if (this.tileLayer) this.tileLayer.redraw();
      }
    };

    requestAnimationFrame(refreshView);
    if (this._invalidateTimer !== null) clearTimeout(this._invalidateTimer);
    this._invalidateTimer = window.setTimeout(refreshView, 120);
    this._observeResize();

    this.onModeChange({ mode: 'satellite', label });
    return { lat: loc.lat, lng: loc.lng, mode: 'satellite' };
  }

  _renderStreetView(maps, panoData) {
    if (!this.svHostEl || !this.svHostEl.isConnected || !this.panorama) {
      this._clearHosts();
      this.svHostEl = document.createElement('div');
      this.svHostEl.className = 'scene-canvas';
      this.containerEl.appendChild(this.svHostEl);

      this.panorama = new maps.StreetViewPanorama(this.svHostEl, {
        pano: panoData.location.pano,
        pov: { heading: 0, pitch: 0 },
        zoom: 0,
        addressControl: false,
        showRoadLabels: false,
        fullscreenControl: false,
        linksControl: true,
        panControl: true,
        zoomControl: true,
        enableCloseButton: false,
        motionTracking: false,
        motionTrackingControl: false,
      });
    } else {
      this.panorama.setPano(panoData.location.pano);
      this.panorama.setPov({ heading: 0, pitch: 0 });
      this.panorama.setZoom(0);
    }

    const latLng = panoData.location.latLng;
    this.onModeChange({ mode: 'streetview', label: 'Street View 모드' });
    return { lat: latLng.lat(), lng: latLng.lng(), mode: 'streetview' };
  }

  /**
   * 주어진 장소의 장면을 로드하고, 실제 정답 좌표 { lat, lng, mode }를 반환합니다.
   * @param {{ name: string, country: string, lat: number, lng: number }} loc
   * @returns {Promise<{ lat: number, lng: number, mode: string, stale?: boolean }>}
   */
  async loadLocation(loc) {
    const token = ++this.loadToken;
    const apiKey = (GOOGLE_MAPS_API_KEY || '').trim();

    if (apiKey && !googleAuthFailed) {
      try {
        const maps = await loadGoogleMapsApi(apiKey);
        if (token !== this.loadToken) return { lat: loc.lat, lng: loc.lng, mode: 'stale', stale: true };

        const panoData = await findStreetViewPanorama(maps, loc);
        if (token !== this.loadToken) return { lat: loc.lat, lng: loc.lng, mode: 'stale', stale: true };

        if (panoData) {
          return this._renderStreetView(maps, panoData);
        }
        return this._renderSatellite(loc, '위성 모드 — 이 위치 Street View 없음');
      } catch (_err) {
        if (token !== this.loadToken) return { lat: loc.lat, lng: loc.lng, mode: 'stale', stale: true };
        return this._renderSatellite(loc, '위성 모드 — Google Maps 로드 실패');
      }
    }

    return this._renderSatellite(loc, '위성 모드 — API 키 미설정');
  }
}
