/**
 * 纸页 · Folio 统一数据持久化层
 * - 自动探测运行模式：
 *   1) 本地服务 / Windows 便携版模式（/api/health 可用）：文件与阅读记忆永久存入本地硬盘 library/
 *   2) 纯静态在线模式（如 GitHub Pages 无后端）：自动降级至 IndexedDB（存书籍文件）+ localStorage（存标记与进度），零服务端也可完整体验！
 */

const LOCAL_PREFIX = 'folio_meta_v1_';
const STATIC_INDEX_KEY = 'folio_static_index_v1';
const IDB_NAME = 'folio_paper_reader_db';
const IDB_STORE = 'book_files';

let _modePromise = null;
let _storageMode = 'local-server'; // 'local-server' | 'browser-only'

export async function detectStorageMode() {
  if (_modePromise) return _modePromise;
  _modePromise = (async () => {
    try {
      const controller = new AbortController();
      const timer = setTimeout(() => controller.abort(), 700);
      const res = await fetch('./api/health', { signal: controller.signal, cache: 'no-store' });
      clearTimeout(timer);
      if (res.ok) {
        const data = await res.json().catch(() => null);
        if (data && data.ok) {
          _storageMode = 'local-server';
          return _storageMode;
        }
      }
    } catch (_) {}
    _storageMode = 'browser-only';
    return _storageMode;
  })();
  return _modePromise;
}

export function getStorageMode() {
  return _storageMode;
}

/* ==================== IndexedDB 静态模式文件仓库 ==================== */
function openIdb() {
  return new Promise((resolve, reject) => {
    const req = indexedDB.open(IDB_NAME, 1);
    req.onupgradeneeded = () => {
      const db = req.result;
      if (!db.objectStoreNames.contains(IDB_STORE)) {
        db.createObjectStore(IDB_STORE);
      }
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
}

async function idbPut(key, arrayBuffer) {
  const db = await openIdb();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(IDB_STORE, 'readwrite');
    tx.objectStore(IDB_STORE).put(arrayBuffer, key);
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
  });
}

async function idbGet(key) {
  const db = await openIdb();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(IDB_STORE, 'readonly');
    const req = tx.objectStore(IDB_STORE).get(key);
    req.onsuccess = () => resolve(req.result || null);
    req.onerror = () => reject(req.error);
  });
}

async function idbDelete(key) {
  const db = await openIdb();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(IDB_STORE, 'readwrite');
    tx.objectStore(IDB_STORE).delete(key);
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
  });
}

function readStaticIndex() {
  try {
    const raw = localStorage.getItem(STATIC_INDEX_KEY);
    return raw ? JSON.parse(raw) : [];
  } catch (_) {
    return [];
  }
}

function writeStaticIndex(list) {
  try {
    localStorage.setItem(STATIC_INDEX_KEY, JSON.stringify(list));
  } catch (_) {}
}

function enrichEntryWithLocalMeta(entry) {
  const merged = { ...entry };
  try {
    const raw = localStorage.getItem(LOCAL_PREFIX + entry.id);
    if (raw) {
      const meta = JSON.parse(raw);
      merged.currentPage = meta.currentPage || 1;
      merged.totalPages = meta.totalPages || 0;
      merged.lastOpenedAt = meta.lastOpenedAt || entry.createdAt || 0;
      merged.layoutLocked = meta.layoutLocked ?? true;
      merged.highlightCount = (meta.highlights || []).length;
      merged.tabCount = (meta.stickyTabs || []).length;
      merged.dogEarCount = (meta.dogEars || []).length;
      merged.noteCount = (meta.marginNotes || []).length;
    }
  } catch (_) {}
  return merged;
}

/* ==================== 统一公开 API ==================== */
export async function listBooks() {
  const mode = await detectStorageMode();
  if (mode === 'local-server') {
    try {
      const res = await fetch('./api/books');
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      const data = await res.json();
      return data.books || [];
    } catch (err) {
      console.warn('[API] listBooks fallback to static:', err);
    }
  }
  return readStaticIndex()
    .map(enrichEntryWithLocalMeta)
    .sort((a, b) => (b.lastOpenedAt || 0) - (a.lastOpenedAt || 0));
}

export async function uploadBook(file, { title, author, format, coverHue }) {
  const mode = await detectStorageMode();
  const buf = await file.arrayBuffer();
  const cleanTitle = title || file.name.replace(/\.[^.]+$/, '');
  const cleanAuthor = author || '本地导入';

  if (mode === 'local-server') {
    const res = await fetch('./api/books/upload', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/octet-stream',
        'X-Filename': encodeURIComponent(file.name),
        'X-Title': encodeURIComponent(cleanTitle),
        'X-Author': encodeURIComponent(cleanAuthor),
        'X-Format': format,
        'X-Cover-Hue': String(coverHue ?? 28),
      },
      body: buf,
    });
    if (!res.ok) {
      const errBody = await res.json().catch(() => ({}));
      throw new Error(errBody.error || `上传失败 (HTTP ${res.status})`);
    }
    return res.json();
  }

  // Browser-only IndexedDB mode (GitHub Pages / offline demo)
  const bookId = `bk_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 7)}`;
  const now = Date.now();
  await idbPut(bookId, buf);

  const meta = {
    id: bookId,
    title: cleanTitle,
    author: cleanAuthor,
    format,
    filename: file.name,
    fileSize: buf.byteLength,
    coverHue: String(coverHue ?? 28),
    createdAt: now,
    lastOpenedAt: now,
    currentPage: 1,
    totalPages: 0,
    layoutLocked: true,
    layout: {
      preset: 'classic',
      pageWidth: 480,
      pageHeight: 660,
      fontSize: 16,
      lineHeight: 1.85,
      fontFamily: 'yahei',
    },
    dogEars: [],
    stickyTabs: [],
    highlights: [],
    marginNotes: [],
    pageHeat: {},
  };

  localStorage.setItem(LOCAL_PREFIX + bookId, JSON.stringify(meta));
  const entry = {
    id: bookId,
    title: cleanTitle,
    author: cleanAuthor,
    format,
    filename: file.name,
    fileSize: buf.byteLength,
    coverHue: String(coverHue ?? 28),
    createdAt: now,
    lastOpenedAt: now,
    currentPage: 1,
    totalPages: 0,
    layoutLocked: true,
  };
  const idx = readStaticIndex();
  idx.unshift(entry);
  writeStaticIndex(idx);
  return { book: entry, meta };
}

export async function fetchBookFile(bookId) {
  const mode = await detectStorageMode();
  if (mode === 'local-server') {
    const res = await fetch(`./api/books/${encodeURIComponent(bookId)}/file`);
    if (!res.ok) throw new Error(`读取书籍文件失败 (HTTP ${res.status})`);
    return res.arrayBuffer();
  }
  const buf = await idbGet(bookId);
  if (!buf) throw new Error('浏览器本地缓存中未找到该书籍文件，请重新拖入导入');
  return buf;
}

export async function getBookMeta(bookId) {
  const mode = await detectStorageMode();
  if (mode === 'local-server') {
    try {
      const res = await fetch(`./api/books/${encodeURIComponent(bookId)}/meta`);
      if (res.status === 404) return null;
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      return await res.json();
    } catch (_) {}
  }
  const raw = localStorage.getItem(LOCAL_PREFIX + bookId);
  return raw ? JSON.parse(raw) : null;
}

export async function saveBookMeta(bookId, meta) {
  try {
    localStorage.setItem(LOCAL_PREFIX + bookId, JSON.stringify(meta));
  } catch (_) {}

  const mode = await detectStorageMode();
  if (mode === 'local-server') {
    try {
      const res = await fetch(`./api/books/${encodeURIComponent(bookId)}/meta`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(meta),
      });
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      return await res.json();
    } catch (err) {
      console.warn('[API] saveBookMeta server sync failed, kept in localStorage:', err);
      return { ok: false };
    }
  }

  // Update summary inside static index
  const idx = readStaticIndex();
  let touched = false;
  for (const entry of idx) {
    if (entry.id === bookId) {
      entry.title = meta.title ?? entry.title;
      entry.author = meta.author ?? entry.author;
      entry.currentPage = meta.currentPage ?? entry.currentPage;
      entry.totalPages = meta.totalPages ?? entry.totalPages;
      entry.lastOpenedAt = meta.lastOpenedAt ?? Date.now();
      touched = true;
      break;
    }
  }
  if (touched) writeStaticIndex(idx);
  return { ok: true };
}

export async function deleteBook(bookId) {
  localStorage.removeItem(LOCAL_PREFIX + bookId);
  const mode = await detectStorageMode();
  if (mode === 'local-server') {
    const res = await fetch(`./api/books/${encodeURIComponent(bookId)}`, {
      method: 'DELETE',
    });
    if (!res.ok) throw new Error(`删除失败 (HTTP ${res.status})`);
    return res.json();
  }
  await idbDelete(bookId).catch(() => {});
  writeStaticIndex(readStaticIndex().filter((b) => b.id !== bookId));
  return { ok: true, deleted: bookId };
}
