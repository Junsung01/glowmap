const LOAD_TIMEOUT_MS = 18000;

/**
 * 랜드마크 모드용 사진 뷰어.
 * SceneViewer와 동일한 loadLocation(loc) 인터페이스를 제공합니다.
 */
export class PhotoSceneViewer {
  /**
   * @param {HTMLElement} containerEl
   * @param {{
   *   onModeChange?: (info: { mode: string, label: string }) => void,
   *   onLightboxChange?: (isOpen: boolean) => void,
   *   lightboxEl?: HTMLElement | null,
   *   lightboxImgEl?: HTMLImageElement | null,
   *   lightboxCloseEl?: HTMLElement | null,
   *   lightboxAttrEl?: HTMLElement | null,
   * }} [options]
   */
  constructor(containerEl, options = {}) {
    this.containerEl = containerEl;
    this.onModeChange = options.onModeChange || (() => {});
    this.onLightboxChange = options.onLightboxChange || (() => {});
    this.lightboxEl = options.lightboxEl || null;
    this.lightboxImgEl = options.lightboxImgEl || null;
    this.lightboxCloseEl = options.lightboxCloseEl || null;
    this.lightboxAttrEl = options.lightboxAttrEl || null;

    this.loadToken = 0;
    this.currentLoc = null;
    this.isLightboxOpen = false;
    this.preloadedUrls = new Set();

    this._rootEl = null;
    this._imgEl = null;
    this._expandBtn = null;
    this._attrEl = null;

    this._onKeyDown = (e) => {
      if (e.key === 'Escape' && this.isLightboxOpen) {
        e.preventDefault();
        e.stopPropagation();
        this.closeLightbox();
      }
    };

    this._bindLightboxEvents();
  }

  _bindLightboxEvents() {
    if (!this.lightboxEl) return;

    this.lightboxEl.addEventListener('click', (e) => {
      // 라이선스 링크 클릭은 라이트박스를 닫지 않음
      if (e.target && e.target.closest && e.target.closest('a')) return;
      this.closeLightbox();
    });

    if (this.lightboxCloseEl) {
      this.lightboxCloseEl.addEventListener('click', (e) => {
        e.stopPropagation();
        this.closeLightbox();
      });
    }

    document.addEventListener('keydown', this._onKeyDown);
  }

  _renderAttribution(targetEl, loc) {
    if (!targetEl) return;
    targetEl.textContent = '';

    const prefix = document.createTextNode(`사진: ${loc.author} · `);
    targetEl.appendChild(prefix);

    if (loc.licenseUrl) {
      const link = document.createElement('a');
      link.href = loc.licenseUrl;
      link.target = '_blank';
      link.rel = 'noopener noreferrer';
      link.className = 'photo-license-link';
      link.textContent = loc.license;
      link.addEventListener('click', (e) => e.stopPropagation());
      targetEl.appendChild(link);
    } else {
      targetEl.appendChild(document.createTextNode(loc.license || ''));
    }
  }

  _ensureStageDom() {
    if (this._rootEl && this._rootEl.parentNode === this.containerEl) return;

    this.containerEl.innerHTML = '';

    const root = document.createElement('div');
    root.className = 'photo-scene';

    const frame = document.createElement('div');
    frame.className = 'photo-frame';

    const img = document.createElement('img');
    img.className = 'photo-scene-img';
    img.alt = '랜드마크 사진';
    img.decoding = 'async';
    img.draggable = false;
    img.addEventListener('click', () => {
      if (this.currentLoc) {
        this.openLightbox();
      }
    });

    const expandBtn = document.createElement('button');
    expandBtn.type = 'button';
    expandBtn.className = 'photo-expand-btn';
    expandBtn.title = '크게 보기';
    expandBtn.setAttribute('aria-label', '사진 크게 보기');
    expandBtn.textContent = '⤢';
    expandBtn.addEventListener('click', (e) => {
      e.stopPropagation();
      if (this.currentLoc) {
        this.openLightbox();
      }
    });

    const attr = document.createElement('div');
    attr.className = 'photo-attribution';

    frame.append(img, expandBtn);
    root.append(frame, attr);
    this.containerEl.appendChild(root);

    this._rootEl = root;
    this._imgEl = img;
    this._expandBtn = expandBtn;
    this._attrEl = attr;
  }

  openLightbox() {
    if (!this.lightboxEl || !this.lightboxImgEl || !this.currentLoc) return;
    this.lightboxImgEl.src = this.currentLoc.img;
    this.lightboxImgEl.alt = '랜드마크 사진 확대';
    this._renderAttribution(this.lightboxAttrEl, this.currentLoc);
    this.lightboxEl.hidden = false;
    this.isLightboxOpen = true;
    this.onLightboxChange(true);
    if (this.lightboxCloseEl) {
      this.lightboxCloseEl.focus();
    }
  }

  closeLightbox() {
    if (!this.isLightboxOpen) return;
    this.isLightboxOpen = false;
    if (this.lightboxEl) {
      this.lightboxEl.hidden = true;
    }
    this.onLightboxChange(false);
  }

  /**
   * 다음 문제의 이미지를 백그라운드로 미리 불러옵니다.
   * @param {{ img?: string } | null | undefined} loc
   */
  preload(loc) {
    if (!loc || !loc.img || this.preloadedUrls.has(loc.img)) return;
    this.preloadedUrls.add(loc.img);
    const img = new Image();
    img.decoding = 'async';
    img.src = loc.img;
  }

  clear() {
    this.loadToken += 1;
    this.currentLoc = null;
    this.closeLightbox();
    this._rootEl = null;
    this._imgEl = null;
    this._expandBtn = null;
    this._attrEl = null;
    this.containerEl.innerHTML = '';
  }

  /**
   * 주어진 랜드마크의 사진을 불러오고 { lat, lng, mode }를 반환합니다.
   * 로드 실패 시 { ..., error: true }를 반환합니다.
   * @param {{ name: string, country: string, lat: number, lng: number, img: string, author: string, license: string, licenseUrl: string }} loc
   * @returns {Promise<{ lat: number, lng: number, mode: string, stale?: boolean, error?: boolean }>}
   */
  async loadLocation(loc) {
    const token = ++this.loadToken;
    this.closeLightbox();
    this._ensureStageDom();
    this.onModeChange({ mode: 'landmark', label: '🏛️ 랜드마크 모드' });

    const ok = await new Promise((resolve) => {
      let settled = false;
      const done = (success) => {
        if (settled) return;
        settled = true;
        clearTimeout(timer);
        resolve(success);
      };

      const timer = setTimeout(() => done(false), LOAD_TIMEOUT_MS);
      const loader = new Image();
      loader.decoding = 'async';
      loader.onload = () => {
        if (typeof loader.decode === 'function') {
          loader.decode().then(
            () => done(true),
            () => done(true)
          );
        } else {
          done(true);
        }
      };
      loader.onerror = () => done(false);
      loader.src = loc.img;
    });

    if (token !== this.loadToken) {
      return { lat: loc.lat, lng: loc.lng, mode: 'stale', stale: true };
    }

    if (!ok) {
      return { lat: loc.lat, lng: loc.lng, mode: 'landmark', error: true };
    }

    this.currentLoc = loc;
    this._imgEl.src = loc.img;
    this._imgEl.alt = '랜드마크 사진';
    this._renderAttribution(this._attrEl, loc);

    return { lat: loc.lat, lng: loc.lng, mode: 'landmark' };
  }
}
