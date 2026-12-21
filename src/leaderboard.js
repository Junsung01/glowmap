import {
  normalizeConfig,
  getActivePhoto,
  getActiveDifficulty,
} from './difficulty.js';

export const SUPABASE_URL = 'https://prngtehqhbmphaehpacd.supabase.co';
export const SUPABASE_KEY = 'sb_publishable_RlDxEMfGUKN9Pd_7aC6IZQ_mjulcIXP';
export const NICKNAME_STORAGE_KEY = 'glowmap.nickname';
export const AVATAR_STORAGE_KEY = 'glowmap.avatar';
export const AVATAR_BUCKET = 'avatars';
export const AVATAR_SIZE = 128;
export const AVATAR_MAX_INPUT_BYTES = 10 * 1024 * 1024;
export const AVATAR_MAX_OUTPUT_BYTES = 45 * 1024;
export const AVATAR_BUCKET_MAX_BYTES = 51200;
export const REQUEST_TIMEOUT_MS = 8000;

export const AVATAR_NAME_RE =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}\.(webp|jpg)$/;

export const VALID_LEADERBOARD_MODES = Object.freeze([
  'world-satellite-easy',
  'world-satellite-normal',
  'world-satellite-hard',
  'world-landmark-easy',
  'world-landmark-normal',
  'world-landmark-hard',
  'us-satellite-normal',
  'us-satellite-hard',
  'us-landmark-normal',
  'us-landmark-hard',
]);

const VALID_MODE_SET = new Set(VALID_LEADERBOARD_MODES);

export const LEADERBOARD_ERRORS = Object.freeze({
  NETWORK: '랭킹 서버에 연결할 수 없어요',
  RATE_LIMIT: '잠시 후 다시 등록해 주세요',
  AVATAR_UPLOAD: '사진을 올리지 못했어요',
});

const AVATAR_BG_PALETTE = Object.freeze([
  '#dc2626',
  '#ea580c',
  '#d97706',
  '#16a34a',
  '#0d9488',
  '#0284c7',
  '#2563eb',
  '#7c3aed',
  '#c026d3',
  '#e11d48',
]);

// 공백·특수문자 제거 및 소문자 변환 후 검사하는 기본 비속어·혐오표현 목록
const BLOCKED_TERMS = Object.freeze([
  // 한국어
  '시발',
  '씨발',
  '씨팔',
  '시팔',
  '쉬발',
  'ㅅㅂ',
  'ㅆㅂ',
  '병신',
  '븅신',
  '빙신',
  'ㅂㅅ',
  '지랄',
  'ㅈㄹ',
  '개새끼',
  '새끼',
  '미친놈',
  '미친년',
  '존나',
  '졸라',
  'ㅈㄴ',
  '썅',
  '꺼져',
  '닥쳐',
  '보지',
  '자지',
  '창녀',
  '걸레',
  '느금마',
  '니애미',
  '애미',
  '애비',
  '엠창',
  '호로',
  '장애인',
  '한남',
  '한녀',
  '틀딱',
  '급식충',
  '맘충',
  '쪽바리',
  '짱깨',
  '김치녀',
  // 영어
  'fuck',
  'shit',
  'bitch',
  'cunt',
  'dick',
  'cock',
  'pussy',
  'bastard',
  'whore',
  'slut',
  'nigger',
  'nigga',
  'faggot',
  'fag',
  'retard',
  'chink',
  'gook',
  'kike',
  'spic',
  'hitler',
  'nazi',
  'asshole',
  'motherfucker',
  'porn',
  'rape',
]);

const CONTROL_CHAR_RE = /[\u0000-\u001F\u007F-\u009F\u200B-\u200F\u202A-\u202E\uFEFF]/;

export class LeaderboardError extends Error {
  /**
   * @param {string} message 사용자에게 표시할 한국어 오류 메시지
   * @param {'network' | 'rate_limit' | 'invalid' | 'avatar_upload'} code
   */
  constructor(message, code = 'network') {
    super(message);
    this.name = 'LeaderboardError';
    this.code = code;
  }
}

function defaultStorage() {
  try {
    return window.localStorage;
  } catch (_err) {
    return null;
  }
}

/**
 * 아바타 파일명이 허용된 UUID.(webp|jpg) 형식인지 엄격히 검사합니다.
 * @param {unknown} name
 * @returns {boolean}
 */
export function isValidAvatarName(name) {
  return typeof name === 'string' && AVATAR_NAME_RE.test(name);
}

/**
 * 유효한 아바타 파일명으로부터 공개 URL을 생성합니다. 유효하지 않으면 null을 반환합니다.
 * @param {unknown} filename
 * @returns {string | null}
 */
export function avatarPublicUrl(filename) {
  if (!isValidAvatarName(filename)) return null;
  return `${SUPABASE_URL}/storage/v1/object/public/${AVATAR_BUCKET}/${filename}`;
}

/**
 * 닉네임 첫 글자와 고정 배경색으로 기본 아바타 플레이스홀더 정보를 반환합니다.
 * @param {unknown} nickname
 * @returns {{ label: string, bg: string }}
 */
export function avatarPlaceholderForNickname(nickname) {
  const trimmed = typeof nickname === 'string' ? nickname.trim() : '';
  if (!trimmed) {
    return { label: '👤', bg: '#64748b' };
  }
  const chars = [...trimmed];
  const label = chars[0].toUpperCase();
  let hash = 0;
  for (const ch of chars) {
    hash = (hash * 31 + ch.codePointAt(0)) >>> 0;
  }
  return {
    label,
    bg: AVATAR_BG_PALETTE[hash % AVATAR_BG_PALETTE.length],
  };
}

/**
 * 저장된 마지막 닉네임을 불러옵니다.
 * @param {Pick<Storage, 'getItem'> | null} [storage]
 */
export function loadSavedNickname(storage = defaultStorage()) {
  if (!storage) return '';
  try {
    const raw = storage.getItem(NICKNAME_STORAGE_KEY);
    return typeof raw === 'string' ? raw : '';
  } catch (_err) {
    return '';
  }
}

/**
 * 마지막으로 사용한 닉네임을 저장합니다.
 * @param {string} nickname
 * @param {Pick<Storage, 'setItem'> | null} [storage]
 */
export function saveNickname(nickname, storage = defaultStorage()) {
  if (!storage || typeof nickname !== 'string') return;
  try {
    storage.setItem(NICKNAME_STORAGE_KEY, nickname.trim());
  } catch (_err) {
    // 저장소 접근이 막힌 환경에서는 무시합니다.
  }
}

/**
 * 마지막으로 업로드한 아바타 파일명을 불러옵니다. 유효하지 않으면 null을 반환합니다.
 * @param {Pick<Storage, 'getItem'> | null} [storage]
 * @returns {string | null}
 */
export function loadSavedAvatar(storage = defaultStorage()) {
  if (!storage) return null;
  try {
    const raw = storage.getItem(AVATAR_STORAGE_KEY);
    return isValidAvatarName(raw) ? raw : null;
  } catch (_err) {
    return null;
  }
}

/**
 * 업로드된 아바타 파일명을 저장하거나 null이면 삭제합니다.
 * @param {string | null} filename
 * @param {Pick<Storage, 'setItem' | 'removeItem'> | null} [storage]
 */
export function saveAvatar(filename, storage = defaultStorage()) {
  if (!storage) return;
  try {
    if (isValidAvatarName(filename)) {
      storage.setItem(AVATAR_STORAGE_KEY, filename);
    } else if (typeof storage.removeItem === 'function') {
      storage.removeItem(AVATAR_STORAGE_KEY);
    }
  } catch (_err) {
    // 저장소 접근이 막힌 환경에서는 무시합니다.
  }
}

export function clearSavedAvatar(storage = defaultStorage()) {
  saveAvatar(null, storage);
}

/**
 * 현재 게임 설정 객체를 Supabase mode 키(`${map}-${photo}-${difficulty}`)로 변환합니다.
 * @param {{ map?: string, worldPhoto?: string, usPhoto?: string, photo?: string, worldDifficulty?: string, usDifficulty?: string }} config
 */
export function modeKeyForConfig(config) {
  const clean = normalizeConfig(config);
  return `${clean.map}-${getActivePhoto(clean)}-${getActiveDifficulty(clean)}`;
}

function normalizeForBlocklist(text) {
  const base = text
    .normalize('NFKC')
    .toLowerCase()
    .replace(/[^a-z0-9가-힣ㄱ-ㅎㅏ-ㅣ]/g, '');
  const leet = text
    .normalize('NFKC')
    .toLowerCase()
    .replace(/@/g, 'a')
    .replace(/\$/g, 's')
    .replace(/0/g, 'o')
    .replace(/1/g, 'i')
    .replace(/3/g, 'e')
    .replace(/4/g, 'a')
    .replace(/5/g, 's')
    .replace(/7/g, 't')
    .replace(/[^a-z가-힣ㄱ-ㅎㅏ-ㅣ]/g, '');
  return { base, leet };
}

/**
 * 전송 전에 닉네임 유효성을 검사합니다.
 * @param {unknown} name
 * @returns {{ ok: true, value: string, error: null } | { ok: false, value: string, error: string }}
 */
export function validateNickname(name) {
  if (typeof name !== 'string') {
    return { ok: false, value: '', error: '닉네임을 입력해 주세요.' };
  }
  if (CONTROL_CHAR_RE.test(name)) {
    return {
      ok: false,
      value: name.trim(),
      error: '사용할 수 없는 제어 문자가 포함되어 있어요.',
    };
  }
  const trimmed = name.trim();
  const len = [...trimmed].length;
  if (len === 0) {
    return { ok: false, value: '', error: '닉네임을 입력해 주세요.' };
  }
  if (len > 12) {
    return {
      ok: false,
      value: trimmed,
      error: '닉네임은 공백 제외 12자 이하로 입력해 주세요.',
    };
  }

  const { base, leet } = normalizeForBlocklist(trimmed);
  for (const term of BLOCKED_TERMS) {
    if (base.includes(term) || leet.includes(term)) {
      return {
        ok: false,
        value: trimmed,
        error: '부적절한 표현이 포함된 닉네임은 사용할 수 없어요.',
      };
    }
  }

  return { ok: true, value: trimmed, error: null };
}

/**
 * ISO 타임스탬프를 YYYY.MM.DD 형식으로 변환합니다.
 * @param {string | null | undefined} isoString
 */
export function formatRankDate(isoString) {
  if (!isoString) return '-';
  const d = new Date(isoString);
  if (Number.isNaN(d.getTime())) return '-';
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}.${m}.${day}`;
}

/**
 * PostgREST Content-Range 헤더(예: "*\/0", "*\/22", "0-0/22")에서 전체 건수를 추출합니다.
 * @param {string | null | undefined} headerValue
 * @returns {number | null}
 */
export function parseContentRangeCount(headerValue) {
  if (typeof headerValue !== 'string') return null;
  const match = headerValue.trim().match(/\/(\d+)$/);
  if (!match) return null;
  const n = Number(match[1]);
  return Number.isFinite(n) && n >= 0 ? n : null;
}

function canvasToBlob(canvas, type, quality) {
  return new Promise((resolve) => {
    canvas.toBlob((blob) => resolve(blob || null), type, quality);
  });
}

async function decodeImageSource(file) {
  if (typeof createImageBitmap === 'function') {
    try {
      const bitmap = await createImageBitmap(file);
      return {
        source: bitmap,
        width: bitmap.width,
        height: bitmap.height,
        cleanup: () => {
          if (typeof bitmap.close === 'function') bitmap.close();
        },
      };
    } catch (_err) {
      // 일부 브라우저/포맷은 Image 태그 폴백으로 재시도합니다.
    }
  }

  const url = URL.createObjectURL(file);
  try {
    const img = await new Promise((resolve, reject) => {
      const el = new Image();
      el.onload = () => resolve(el);
      el.onerror = () => reject(new Error('image decode failed'));
      el.src = url;
    });
    return {
      source: img,
      width: img.naturalWidth || img.width,
      height: img.naturalHeight || img.height,
      cleanup: () => URL.revokeObjectURL(url),
    };
  } catch (err) {
    URL.revokeObjectURL(url);
    throw err;
  }
}

/**
 * 사용자가 선택한 이미지 파일을 정사각형 중앙 크롭 + 128x128 리사이즈 후
 * 45KB 이하 WebP(미지원·초과 시 JPEG 품질 축소) Blob으로 변환합니다.
 * @param {File | Blob} file
 * @returns {Promise<{ blob: Blob, type: 'image/webp' | 'image/jpeg', ext: 'webp' | 'jpg' }>}
 */
export async function processAvatarFile(file) {
  if (!file || typeof file !== 'object') {
    throw new LeaderboardError('이미지 파일을 선택해 주세요.', 'invalid');
  }
  const mime = typeof file.type === 'string' ? file.type.toLowerCase() : '';
  if (!mime.startsWith('image/')) {
    throw new LeaderboardError('이미지 파일만 선택할 수 있어요.', 'invalid');
  }
  if (!Number.isFinite(file.size) || file.size <= 0) {
    throw new LeaderboardError('비어 있는 파일은 사용할 수 없어요.', 'invalid');
  }
  if (file.size > AVATAR_MAX_INPUT_BYTES) {
    throw new LeaderboardError('10MB 이하의 이미지 파일만 사용할 수 있어요.', 'invalid');
  }

  let decoded;
  try {
    decoded = await decodeImageSource(file);
  } catch (_err) {
    throw new LeaderboardError(
      '이미지를 읽을 수 없어요. 다른 사진으로 시도해 주세요.',
      'invalid'
    );
  }

  try {
    const { source, width, height } = decoded;
    if (!width || !height) {
      throw new LeaderboardError(
        '이미지를 읽을 수 없어요. 다른 사진으로 시도해 주세요.',
        'invalid'
      );
    }

    const canvas = document.createElement('canvas');
    canvas.width = AVATAR_SIZE;
    canvas.height = AVATAR_SIZE;
    const ctx = canvas.getContext('2d');
    if (!ctx) {
      throw new LeaderboardError('이미지를 처리할 수 없어요.', 'invalid');
    }

    const side = Math.min(width, height);
    const sx = (width - side) / 2;
    const sy = (height - side) / 2;

    // 투명 배경 PNG가 JPEG로 폴백되어도 검은 배경이 되지 않도록 흰색으로 채웁니다.
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(0, 0, AVATAR_SIZE, AVATAR_SIZE);
    ctx.imageSmoothingEnabled = true;
    ctx.imageSmoothingQuality = 'high';
    ctx.drawImage(source, sx, sy, side, side, 0, 0, AVATAR_SIZE, AVATAR_SIZE);

    const webpBlob = await canvasToBlob(canvas, 'image/webp', 0.8);
    if (
      webpBlob &&
      webpBlob.type === 'image/webp' &&
      webpBlob.size > 0 &&
      webpBlob.size <= AVATAR_MAX_OUTPUT_BYTES
    ) {
      return { blob: webpBlob, type: 'image/webp', ext: 'webp' };
    }

    const jpegQualities = [0.85, 0.75, 0.65, 0.55, 0.45, 0.35, 0.25, 0.15];
    for (const q of jpegQualities) {
      const jpgBlob = await canvasToBlob(canvas, 'image/jpeg', q);
      if (
        jpgBlob &&
        jpgBlob.type === 'image/jpeg' &&
        jpgBlob.size > 0 &&
        jpgBlob.size <= AVATAR_MAX_OUTPUT_BYTES
      ) {
        return { blob: jpgBlob, type: 'image/jpeg', ext: 'jpg' };
      }
    }

    throw new LeaderboardError(
      '사진 용량을 45KB 이하로 줄이지 못했어요. 다른 사진을 선택해 주세요.',
      'invalid'
    );
  } finally {
    decoded.cleanup();
  }
}

function baseHeaders(extra = {}) {
  return {
    apikey: SUPABASE_KEY,
    Authorization: `Bearer ${SUPABASE_KEY}`,
    ...extra,
  };
}

async function fetchWithTimeout(url, options, fetchImpl, timeoutMs, errorMsg = LEADERBOARD_ERRORS.NETWORK, errorCode = 'network') {
  if (typeof fetchImpl !== 'function') {
    throw new LeaderboardError(errorMsg, errorCode);
  }
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    return await fetchImpl(url, { ...options, signal: controller.signal });
  } catch (_err) {
    throw new LeaderboardError(errorMsg, errorCode);
  } finally {
    clearTimeout(timer);
  }
}

async function readErrorBody(res) {
  try {
    const text = await res.text();
    if (!text) return '';
    try {
      const parsed = JSON.parse(text);
      return [parsed?.message, parsed?.details, parsed?.hint, text]
        .filter((v) => typeof v === 'string')
        .join(' ');
    } catch (_err) {
      return text;
    }
  } catch (_err) {
    return '';
  }
}

function generateUuid(uuidFn) {
  if (typeof uuidFn === 'function') return String(uuidFn()).toLowerCase();
  if (typeof globalThis.crypto?.randomUUID === 'function') {
    return globalThis.crypto.randomUUID().toLowerCase();
  }
  // crypto.randomUUID 미지원 환경 폴백 (UUID v4)
  const bytes = new Uint8Array(16);
  globalThis.crypto.getRandomValues(bytes);
  bytes[6] = (bytes[6] & 0x0f) | 0x40;
  bytes[8] = (bytes[8] & 0x3f) | 0x80;
  const hex = Array.from(bytes, (b) => b.toString(16).padStart(2, '0')).join('');
  return `${hex.slice(0, 8)}-${hex.slice(8, 12)}-${hex.slice(12, 16)}-${hex.slice(16, 20)}-${hex.slice(20)}`;
}

/**
 * 처리된 프로필 사진 Blob을 Supabase Storage avatars 버킷에 업로드합니다.
 * @param {Blob} blob
 * @param {'image/webp' | 'image/jpeg'} type
 * @param {{ fetchImpl?: typeof fetch, timeoutMs?: number, uuidFn?: () => string }} [options]
 * @returns {Promise<string>} 업로드된 UUID.(webp|jpg) 파일명
 */
export async function uploadAvatar(
  blob,
  type,
  { fetchImpl = globalThis.fetch, timeoutMs = REQUEST_TIMEOUT_MS, uuidFn = null } = {}
) {
  const mime = typeof type === 'string' ? type.toLowerCase() : '';
  const ext = mime === 'image/webp' ? 'webp' : mime === 'image/jpeg' ? 'jpg' : null;
  if (!ext) {
    throw new LeaderboardError('지원하지 않는 이미지 형식이에요.', 'invalid');
  }
  if (!blob || typeof blob.size !== 'number' || blob.size <= 0 || blob.size > AVATAR_BUCKET_MAX_BYTES) {
    throw new LeaderboardError('프로필 사진 크기가 제한을 초과했어요.', 'invalid');
  }

  const filename = `${generateUuid(uuidFn)}.${ext}`;
  if (!isValidAvatarName(filename)) {
    throw new LeaderboardError(LEADERBOARD_ERRORS.AVATAR_UPLOAD, 'avatar_upload');
  }

  const url = `${SUPABASE_URL}/storage/v1/object/${AVATAR_BUCKET}/${filename}`;
  const res = await fetchWithTimeout(
    url,
    {
      method: 'POST',
      headers: baseHeaders({
        'Content-Type': mime,
      }),
      body: blob,
    },
    fetchImpl,
    timeoutMs,
    LEADERBOARD_ERRORS.AVATAR_UPLOAD,
    'avatar_upload'
  );

  if (!res.ok) {
    throw new LeaderboardError(LEADERBOARD_ERRORS.AVATAR_UPLOAD, 'avatar_upload');
  }

  return filename;
}

/**
 * 점수를 Supabase public.scores 테이블에 등록합니다.
 * @param {{ nickname: string, mode: string, score: number, avatar?: string | null }} payload
 * @param {{ fetchImpl?: typeof fetch, timeoutMs?: number }} [options]
 */
export async function submitScore(
  { nickname, mode, score, avatar = null },
  { fetchImpl = globalThis.fetch, timeoutMs = REQUEST_TIMEOUT_MS } = {}
) {
  const checked = validateNickname(nickname);
  if (!checked.ok) {
    throw new LeaderboardError(checked.error, 'invalid');
  }

  if (typeof mode !== 'string' || !VALID_MODE_SET.has(mode)) {
    throw new LeaderboardError('올바르지 않은 게임 모드예요.', 'invalid');
  }

  const cleanScore = Math.round(Number(score));
  if (!Number.isFinite(cleanScore) || cleanScore < 0 || cleanScore > 25000) {
    throw new LeaderboardError('올바르지 않은 점수예요.', 'invalid');
  }

  let cleanAvatar = null;
  if (avatar != null && avatar !== '') {
    if (!isValidAvatarName(avatar)) {
      throw new LeaderboardError('올바르지 않은 프로필 사진이에요.', 'invalid');
    }
    cleanAvatar = avatar;
  }

  const url = `${SUPABASE_URL}/rest/v1/scores`;
  const res = await fetchWithTimeout(
    url,
    {
      method: 'POST',
      headers: baseHeaders({
        'Content-Type': 'application/json',
        Prefer: 'return=minimal',
      }),
      body: JSON.stringify({
        nickname: checked.value,
        mode,
        score: cleanScore,
        avatar: cleanAvatar,
      }),
    },
    fetchImpl,
    timeoutMs
  );

  if (res.ok) {
    return {
      ok: true,
      nickname: checked.value,
      mode,
      score: cleanScore,
      avatar: cleanAvatar,
    };
  }

  const errText = await readErrorBody(res);
  if (
    res.status === 429 ||
    /too many submissions/i.test(errText)
  ) {
    throw new LeaderboardError(LEADERBOARD_ERRORS.RATE_LIMIT, 'rate_limit');
  }

  if (res.status === 400 || res.status === 422) {
    throw new LeaderboardError(
      '입력값이 올바르지 않아요. 닉네임을 다시 확인해 주세요.',
      'invalid'
    );
  }

  throw new LeaderboardError(LEADERBOARD_ERRORS.NETWORK, 'network');
}

/**
 * 프로필 저장 시 닉네임을 검증하고, 새 사진이 있으면 Storage에 업로드한 뒤
 * 저장할 { nickname, avatar } 값을 반환합니다. (파일 선택 시점이 아니라 저장 버튼 클릭 시에만 호출)
 * @param {{ nickname: string, pendingAvatar?: { blob: Blob, type: 'image/webp' | 'image/jpeg' } | null, existingAvatar?: string | null }} payload
 * @param {{ fetchImpl?: typeof fetch, timeoutMs?: number, uuidFn?: () => string }} [options]
 * @returns {Promise<{ nickname: string, avatar: string | null }>}
 */
export async function prepareProfileForSave(
  { nickname, pendingAvatar = null, existingAvatar = null },
  options = {}
) {
  const checked = validateNickname(nickname);
  if (!checked.ok) {
    throw new LeaderboardError(checked.error, 'invalid');
  }

  let avatarFilename = isValidAvatarName(existingAvatar) ? existingAvatar : null;
  if (pendingAvatar && pendingAvatar.blob) {
    avatarFilename = await uploadAvatar(pendingAvatar.blob, pendingAvatar.type, options);
  }

  return {
    nickname: checked.value,
    avatar: avatarFilename,
  };
}

/**
 * 새 사진이 있으면 먼저 Storage에 업로드한 뒤, 점수와 아바타 파일명을 함께 등록합니다.
 * @param {{ nickname: string, mode: string, score: number, pendingAvatar?: { blob: Blob, type: 'image/webp' | 'image/jpeg' } | null, existingAvatar?: string | null }} payload
 * @param {{ fetchImpl?: typeof fetch, timeoutMs?: number, uuidFn?: () => string }} [options]
 */
export async function submitScoreWithAvatar(
  { nickname, mode, score, pendingAvatar = null, existingAvatar = null },
  options = {}
) {
  const profile = await prepareProfileForSave(
    { nickname, pendingAvatar, existingAvatar },
    options
  );

  return submitScore(
    {
      nickname: profile.nickname,
      mode,
      score,
      avatar: profile.avatar,
    },
    options
  );
}

/**
 * 특정 모드의 상위 랭킹을 불러옵니다.
 * @param {string} mode
 * @param {number} [limit]
 * @param {{ fetchImpl?: typeof fetch, timeoutMs?: number }} [options]
 * @returns {Promise<Array<{ mode: string, nickname: string, score: number, created_at: string, avatar?: string | null }>>}
 */
export async function fetchTop(
  mode,
  limit = 10,
  { fetchImpl = globalThis.fetch, timeoutMs = REQUEST_TIMEOUT_MS } = {}
) {
  if (typeof mode !== 'string' || !VALID_MODE_SET.has(mode)) {
    throw new LeaderboardError('올바르지 않은 게임 모드예요.', 'invalid');
  }
  const safeLimit = Math.max(1, Math.min(50, Math.floor(Number(limit) || 10)));
  const url =
    `${SUPABASE_URL}/rest/v1/leaderboard` +
    `?mode=eq.${encodeURIComponent(mode)}` +
    `&order=score.desc,created_at.asc` +
    `&limit=${safeLimit}`;

  const res = await fetchWithTimeout(
    url,
    {
      method: 'GET',
      headers: baseHeaders({
        Accept: 'application/json',
      }),
    },
    fetchImpl,
    timeoutMs
  );

  if (!res.ok) {
    throw new LeaderboardError(LEADERBOARD_ERRORS.NETWORK, 'network');
  }

  try {
    const rows = await res.json();
    return Array.isArray(rows) ? rows : [];
  } catch (_err) {
    throw new LeaderboardError(LEADERBOARD_ERRORS.NETWORK, 'network');
  }
}

/**
 * 특정 모드에서 주어진 점수보다 높은 기록 개수를 세어 내 순위(count + 1)를 계산합니다.
 * @param {string} mode
 * @param {number} score
 * @param {{ fetchImpl?: typeof fetch, timeoutMs?: number }} [options]
 * @returns {Promise<number>}
 */
export async function fetchRank(
  mode,
  score,
  { fetchImpl = globalThis.fetch, timeoutMs = REQUEST_TIMEOUT_MS } = {}
) {
  if (typeof mode !== 'string' || !VALID_MODE_SET.has(mode)) {
    throw new LeaderboardError('올바르지 않은 게임 모드예요.', 'invalid');
  }
  const cleanScore = Math.max(0, Math.min(25000, Math.round(Number(score) || 0)));
  const url =
    `${SUPABASE_URL}/rest/v1/leaderboard` +
    `?mode=eq.${encodeURIComponent(mode)}` +
    `&score=gt.${cleanScore}`;

  const res = await fetchWithTimeout(
    url,
    {
      method: 'HEAD',
      headers: baseHeaders({
        Prefer: 'count=exact',
      }),
    },
    fetchImpl,
    timeoutMs
  );

  if (!res.ok) {
    throw new LeaderboardError(LEADERBOARD_ERRORS.NETWORK, 'network');
  }

  const contentRange =
    typeof res.headers?.get === 'function'
      ? res.headers.get('content-range') || res.headers.get('Content-Range')
      : null;
  const count = parseContentRangeCount(contentRange);
  if (count === null) {
    throw new LeaderboardError(LEADERBOARD_ERRORS.NETWORK, 'network');
  }

  return count + 1;
}
