/**
 * 纸页 · Folio 主应用调度器
 * 串联书架、多格式解析、固定纸张定版排版、双页阅读、书口快翻、全书鸟瞰墙、阅读热度留痕与本地持久化。
 */

import * as api from './api.js';
import {
  SAMPLE_BOOK_ID,
  SAMPLE_BOOK_ENTRY,
  SAMPLE_BOOK_CHAPTERS,
  createDefaultSampleMeta,
} from './sampleBook.js';
import { parseMarkdownBook, parseTxtBook } from './parsers/txtMdParser.js';
import { parseEpubBook } from './parsers/epubParser.js';
import { parsePdfBook } from './parsers/pdfParser.js';
import { paginateChapters, PAGE_PRESETS, FONT_FAMILIES } from './engine/paginator.js';
import { syncHighlightsLayoutPositions } from './engine/highlights.js';
import { downloadBookNotesMarkdown } from './engine/exportNotes.js';
import { initBookshelfView } from './ui/bookshelfView.js';
import { initBookSpreadView } from './ui/bookSpreadView.js';
import { initPageEdgeView } from './ui/pageEdgeView.js';
import { initSpatialWallView } from './ui/spatialWallView.js';
import {
  initSideDrawer,
  openLayoutModal,
  openStickyTabModal,
  openMarginNoteModal,
  closeModal,
  isModalOpen,
  showToast,
  setLoadingOverlay,
} from './ui/dialogs.js';

const THEME_STORAGE_KEY = 'folio_theme_v1';
const VIEW_MODE_STORAGE_KEY = 'folio_view_mode_v1';

// 全局运行状态
let activeBook = null; // { id, meta, isPdf, chapters, toc, pages, geom, chapterStartPages, pdfParser, cleanup, viewMode }
let viewMode = localStorage.getItem(VIEW_MODE_STORAGE_KEY) === 'single' ? 'single' : 'double';
let saveTimer = null;
let heatTimer = null;

// DOM 引用
const bookshelfScreen = document.getElementById('bookshelf-view');
const readerScreen = document.getElementById('reader-view');
const readerTitleEl = document.getElementById('reader-book-title');
const readerChapterEl = document.getElementById('reader-chapter-name');
const lockPillBtn = document.getElementById('btn-layout-lock');
const lockPillText = document.getElementById('lock-pill-text');
const viewModeBtn = document.getElementById('btn-view-mode');
const prevBtn = document.getElementById('btn-prev-spread');
const nextBtn = document.getElementById('btn-next-spread');
const footerStatusEl = document.getElementById('footer-page-status');
const jumpInputEl = document.getElementById('input-jump-page');

// ==================== 主题切换 ====================
function applyTheme(themeName) {
  const valid = ['warm', 'parchment', 'night'].includes(themeName) ? themeName : 'warm';
  document.body.dataset.theme = valid;
  localStorage.setItem(THEME_STORAGE_KEY, valid);
  document.querySelectorAll('[data-theme-pick]').forEach((btn) => {
    btn.classList.toggle('active', btn.dataset.themePick === valid);
  });
}

document.querySelectorAll('[data-theme-pick]').forEach((btn) => {
  btn.addEventListener('click', () => applyTheme(btn.dataset.themePick));
});
applyTheme(localStorage.getItem(THEME_STORAGE_KEY) || 'warm');

// ==================== 持久化防抖保存 ====================
function scheduleSaveMeta(immediate = false) {
  if (!activeBook) return;
  const { id, meta } = activeBook;
  meta.lastOpenedAt = Date.now();
  clearTimeout(saveTimer);
  if (immediate) {
    api.saveBookMeta(id, meta);
  } else {
    saveTimer = setTimeout(() => {
      api.saveBookMeta(id, meta);
    }, 350);
  }
}

// ==================== 阅读热度静默留痕 ====================
function startHeatTracker() {
  stopHeatTracker();
  heatTimer = setInterval(() => {
    if (!activeBook || !readerScreen.classList.contains('active') || document.hidden) return;
    if (spatialWall.isOpen()) return;
    const { left, right } = spreadView.getVisiblePages();
    const heat = (activeBook.meta.pageHeat = activeBook.meta.pageHeat || {});
    let changed = false;
    for (const p of [left, right]) {
      if (!p) continue;
      const rec = heat[p.pageNum] || { seconds: 0, visits: 1 };
      rec.seconds += 2;
      heat[p.pageNum] = rec;
      changed = true;
    }
    if (changed) scheduleSaveMeta();
  }, 2000);
}

function stopHeatTracker() {
  if (heatTimer) {
    clearInterval(heatTimer);
    heatTimer = null;
  }
}

function recordSpreadVisits() {
  if (!activeBook) return;
  const cur = Math.max(1, Math.min(activeBook.pages.length, activeBook.meta.currentPage || 1));
  const visible =
    viewMode === 'single'
      ? [activeBook.pages[cur - 1]]
      : (() => {
          const sIdx = Math.floor((cur - 1) / 2);
          return [activeBook.pages[sIdx * 2], activeBook.pages[sIdx * 2 + 1]];
        })();
  const heat = (activeBook.meta.pageHeat = activeBook.meta.pageHeat || {});
  for (const p of visible) {
    if (!p) continue;
    const rec = heat[p.pageNum] || { seconds: 0, visits: 0 };
    rec.visits += 1;
    heat[p.pageNum] = rec;
  }
}

// ==================== 视图初始化 ====================
const bookshelfView = initBookshelfView({
  onOpenBook: (bookEntry) => openBook(bookEntry),
  onImportFiles: (files) => handleImportFiles(files),
  onDeleteBook: async (bookEntry) => {
    if (!confirm(`确定从书架移除《${bookEntry.title}》及其全部阅读标记吗？`)) return;
    try {
      await api.deleteBook(bookEntry.id);
      showToast(`已移除《${bookEntry.title}》`);
      await refreshBookshelf();
    } catch (err) {
      showToast(`移除失败：${err.message}`);
    }
  },
});

const spreadView = initBookSpreadView({
  onToggleDogEar: (pageNum) => toggleDogEar(pageNum),
  onAddHighlight: (data) => addHighlight(data, false),
  onAddHighlightAndNote: (data) => addHighlight(data, true),
  onUpdateHighlight: (id, patch) => {
    if (!activeBook) return;
    const hl = (activeBook.meta.highlights || []).find((h) => h.id === id);
    if (!hl) return;
    Object.assign(hl, patch);
    scheduleSaveMeta();
    rerenderCurrentSpread();
    showToast('已更换高亮颜色');
  },
  onDeleteHighlight: (id) => deleteHighlight(id),
  onEditMarginNote: ({ note, highlightId }) => handleEditMarginNote({ note, highlightId }),
  onToast: (msg) => showToast(msg),
});

const pageEdgeView = initPageEdgeView({
  onJumpToPage: (pageNum) => goToPage(pageNum),
});

const spatialWall = initSpatialWallView({
  onSelectPage: (pageNum) => goToPage(pageNum),
  onClose: () => {},
});

const sideDrawer = initSideDrawer({
  onJumpToPage: (pageNum) => goToPage(pageNum),
  onDeleteTab: (tabId) => {
    if (!activeBook) return;
    activeBook.meta.stickyTabs = (activeBook.meta.stickyTabs || []).filter((t) => t.id !== tabId);
    scheduleSaveMeta();
    pageEdgeView.render(activeBook);
    sideDrawer.refresh(activeBook);
    showToast('已撕下边缘索引贴');
  },
  onToggleDogEar: (pageNum) => toggleDogEar(pageNum),
  onDeleteHighlight: (id) => deleteHighlight(id),
  onDeleteMarginNote: (id) => deleteMarginNote(id),
});

// ==================== 书籍状态操作 ====================
function toggleDogEar(pageNum) {
  if (!activeBook) return;
  const list = (activeBook.meta.dogEars = activeBook.meta.dogEars || []);
  const idx = list.indexOf(pageNum);
  if (idx >= 0) {
    list.splice(idx, 1);
    showToast(`已展平第 ${pageNum} 页折角`);
  } else {
    list.push(pageNum);
    showToast(`已折角标记第 ${pageNum} 页`);
  }
  scheduleSaveMeta();
  rerenderCurrentSpread();
}

function addHighlight(data, openNoteAfter = false) {
  if (!activeBook) return;
  const hl = {
    id: `hl_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 6)}`,
    ...data,
    createdAt: Date.now(),
  };
  activeBook.meta.highlights = activeBook.meta.highlights || [];
  activeBook.meta.highlights.push(hl);
  scheduleSaveMeta();
  rerenderCurrentSpread();

  if (openNoteAfter) {
    handleEditMarginNote({ highlightId: hl.id });
  } else {
    showToast(`已高亮第 ${hl.page} 页并同步至书口色痕`);
  }
}

function deleteHighlight(id) {
  if (!activeBook) return;
  activeBook.meta.highlights = (activeBook.meta.highlights || []).filter((h) => h.id !== id);
  // Detach linked margin notes instead of silently losing user thoughts
  for (const n of activeBook.meta.marginNotes || []) {
    if (n.highlightId === id) delete n.highlightId;
  }
  scheduleSaveMeta();
  rerenderCurrentSpread();
  showToast('已擦除荧光笔高亮');
}

function deleteMarginNote(id) {
  if (!activeBook) return;
  activeBook.meta.marginNotes = (activeBook.meta.marginNotes || []).filter((n) => n.id !== id);
  scheduleSaveMeta();
  rerenderCurrentSpread();
  showToast('已删除页边批注');
}

function handleEditMarginNote({ note = null, highlightId = null }) {
  if (!activeBook) return;
  const notes = (activeBook.meta.marginNotes = activeBook.meta.marginNotes || []);
  let existing = note || (highlightId ? notes.find((n) => n.highlightId === highlightId) : null);
  const linkedHl = highlightId ? (activeBook.meta.highlights || []).find((h) => h.id === highlightId) : null;
  const defaultPage = linkedHl?.page || activeBook.meta.currentPage || 1;

  openMarginNoteModal({
    existingNote: existing,
    defaultPage,
    quoteText: linkedHl?.text || '',
    onSave: (text) => {
      if (existing) {
        existing.text = text;
        existing.updatedAt = Date.now();
      } else {
        notes.push({
          id: `note_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 6)}`,
          page: defaultPage,
          yRatio: linkedHl?.yRatio ?? 0.28 + Math.min(0.45, (notes.filter((n) => n.page === defaultPage).length) * 0.12),
          side: defaultPage % 2 === 1 ? 'left' : 'right',
          color: linkedHl?.color || 'yellow',
          highlightId: highlightId || undefined,
          text,
          createdAt: Date.now(),
        });
      }
      scheduleSaveMeta();
      rerenderCurrentSpread();
      showToast('页边批注已保存');
    },
    onDelete: (id) => deleteMarginNote(id),
  });
}

// ==================== 翻页与渲染 ====================
function updateViewModeButton() {
  if (!viewModeBtn) return;
  viewModeBtn.textContent = viewMode === 'single' ? '单页' : '双页';
  viewModeBtn.classList.toggle('is-single', viewMode === 'single');
}

function toggleViewMode() {
  viewMode = viewMode === 'single' ? 'double' : 'single';
  localStorage.setItem(VIEW_MODE_STORAGE_KEY, viewMode);
  updateViewModeButton();
  if (activeBook) {
    activeBook.viewMode = viewMode;
    rerenderCurrentSpread();
    showToast(viewMode === 'single' ? '已切换至单页聚焦模式（页码坐标保持锁定）' : '已切换至经典双页摊开模式');
  }
}

updateViewModeButton();

function updateReaderChrome() {
  if (!activeBook) return;
  activeBook.viewMode = viewMode;
  const { meta, pages, isPdf } = activeBook;
  const total = pages.length;
  const curPage = Math.max(1, Math.min(total, meta.currentPage || 1));
  const isSingle = viewMode === 'single';
  const spreadIdx = Math.floor((curPage - 1) / 2);
  const lp = isSingle ? pages[curPage - 1] : pages[spreadIdx * 2];
  const rp = isSingle ? null : pages[spreadIdx * 2 + 1];

  readerTitleEl.textContent = meta.title;
  readerChapterEl.textContent = lp?.chapterTitle || rp?.chapterTitle || '';

  if (isPdf) {
    lockPillText.textContent = `PDF 固定版式 · ${total} 页`;
  } else {
    const presetLabel = PAGE_PRESETS[meta.layout?.preset]?.label || '经典 32 开';
    const fontLabel = FONT_FAMILIES[meta.layout?.fontFamily]?.label || '雅黑清读';
    lockPillText.textContent = `已锁定 · ${presetLabel} · ${meta.layout?.fontSize || 16}px ${fontLabel.slice(0, 2)}`;
  }

  prevBtn.disabled = isSingle ? curPage <= 1 : spreadIdx <= 0;
  nextBtn.disabled = isSingle ? curPage >= total : (spreadIdx + 1) * 2 >= total;

  const pct = total > 0 ? Math.min(100, Math.round(((rp?.pageNum || lp?.pageNum || 1) / total) * 100)) : 0;
  footerStatusEl.textContent = rp
    ? `第 ${lp.pageNum}–${rp.pageNum} 页 / 共 ${total} 页（${pct}%）`
    : `第 ${lp?.pageNum || 1} 页 / 共 ${total} 页（${pct}%）`;
  jumpInputEl.max = String(total);
  jumpInputEl.placeholder = String(lp?.pageNum || 1);
}

async function rerenderCurrentSpread(flipDirection = null) {
  if (!activeBook) return;
  activeBook.viewMode = viewMode;
  updateReaderChrome();
  await spreadView.renderSpread(activeBook, flipDirection);
  pageEdgeView.render(activeBook);
  sideDrawer.refresh(activeBook);
}

function goToPage(targetPageNum, animate = true) {
  if (!activeBook) return;
  const total = activeBook.pages.length;
  const clamped = Math.max(1, Math.min(total, Math.round(targetPageNum)));

  if (viewMode === 'single') {
    const prevPage = activeBook.meta.currentPage || 1;
    const dir = animate && clamped !== prevPage ? (clamped > prevPage ? 'next' : 'prev') : null;
    activeBook.meta.currentPage = clamped;
    recordSpreadVisits();
    scheduleSaveMeta();
    rerenderCurrentSpread(dir);
    return;
  }

  const prevSpreadIdx = Math.floor(((activeBook.meta.currentPage || 1) - 1) / 2);
  const nextSpreadIdx = Math.floor((clamped - 1) / 2);

  const dir = animate && nextSpreadIdx !== prevSpreadIdx ? (nextSpreadIdx > prevSpreadIdx ? 'next' : 'prev') : null;
  activeBook.meta.currentPage = nextSpreadIdx * 2 + 1;
  recordSpreadVisits();
  scheduleSaveMeta();
  rerenderCurrentSpread(dir);
}

function flipNextSpread() {
  if (!activeBook) return;
  const cur = activeBook.meta.currentPage || 1;
  if (viewMode === 'single') {
    if (cur < activeBook.pages.length) goToPage(cur + 1, true);
    return;
  }
  const curSpreadIdx = Math.floor((cur - 1) / 2);
  const nextLeftPage = (curSpreadIdx + 1) * 2 + 1;
  if (nextLeftPage <= activeBook.pages.length) {
    goToPage(nextLeftPage, true);
  }
}

function flipPrevSpread() {
  if (!activeBook) return;
  const cur = activeBook.meta.currentPage || 1;
  if (viewMode === 'single') {
    if (cur > 1) goToPage(cur - 1, true);
    return;
  }
  const curSpreadIdx = Math.floor((cur - 1) / 2);
  if (curSpreadIdx > 0) {
    goToPage((curSpreadIdx - 1) * 2 + 1, true);
  }
}

// ==================== 打开与定版书籍 ====================
async function openBook(bookEntry) {
  if (activeBook?.cleanup) {
    try {
      activeBook.cleanup();
    } catch (_) {}
  }
  stopHeatTracker();
  sideDrawer.close();
  spatialWall.close();

  setLoadingOverlay(true, `正在装帧《${bookEntry.title}》…`, '读取文件并计算固定纸面坐标');

  try {
    let meta = await api.getBookMeta(bookEntry.id);
    if (!meta) {
      meta = bookEntry.id === SAMPLE_BOOK_ID ? createDefaultSampleMeta() : {
        id: bookEntry.id,
        title: bookEntry.title,
        author: bookEntry.author || '未知作者',
        format: bookEntry.format,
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
    }

    if (bookEntry.id === SAMPLE_BOOK_ID) {
      // Auto-upgrade uncustomized legacy serif layout to crisp Microsoft YaHei default
      if (!meta.userCustomizedLayout && (!meta.layout?.fontFamily || meta.layout.fontFamily === 'serif')) {
        meta.layout = {
          preset: 'classic',
          pageWidth: 480,
          pageHeight: 660,
          fontSize: 16,
          lineHeight: 1.85,
          fontFamily: 'yahei',
        };
      }
      const { geom, pages, chapterStartPages } = await paginateChapters(
        SAMPLE_BOOK_CHAPTERS,
        meta.layout,
        (done, total) => setLoadingOverlay(true, `正在定版《${meta.title}》…`, `正在测量第 ${done} / ${total} 章版面轮廓`)
      );
      syncHighlightsLayoutPositions(SAMPLE_BOOK_CHAPTERS, meta.highlights, geom, chapterStartPages);
      // Keep demo margin note aligned with demo highlight
      for (const n of meta.marginNotes || []) {
        if (n.highlightId) {
          const hl = (meta.highlights || []).find((h) => h.id === n.highlightId);
          if (hl) {
            n.page = hl.page;
            n.yRatio = hl.yRatio;
          }
        }
      }
      meta.totalPages = pages.length;
      meta.currentPage = Math.max(1, Math.min(pages.length, meta.currentPage || 1));

      activeBook = {
        id: bookEntry.id,
        meta,
        isPdf: false,
        chapters: SAMPLE_BOOK_CHAPTERS,
        toc: SAMPLE_BOOK_CHAPTERS.map((c, i) => ({ title: c.title, chapterIndex: i, level: 0 })),
        pages,
        geom,
        chapterStartPages,
        pdfParser: null,
        cleanup: null,
      };
    } else {
      const arrayBuf = await api.fetchBookFile(bookEntry.id);
      const fmt = (bookEntry.format || '').toLowerCase();

      if (fmt === 'pdf') {
        setLoadingOverlay(true, `正在解析 PDF《${meta.title}》…`, '读取固定版面与大纲目录');
        const pdfBook = await parsePdfBook(arrayBuf, meta.title);
        meta.totalPages = pdfBook.pages.length;
        meta.currentPage = Math.max(1, Math.min(pdfBook.pages.length, meta.currentPage || 1));

        activeBook = {
          id: bookEntry.id,
          meta,
          isPdf: true,
          chapters: [],
          toc: pdfBook.toc,
          pages: pdfBook.pages,
          geom: null,
          chapterStartPages: null,
          pdfParser: pdfBook,
          cleanup: pdfBook.cleanup,
        };
      } else {
        setLoadingOverlay(true, `正在解析《${meta.title}》…`, '提取章节结构与内嵌插图');
        let parsed;
        if (fmt === 'epub') {
          parsed = await parseEpubBook(arrayBuf, meta.title);
        } else if (fmt === 'md' || fmt === 'markdown') {
          parsed = parseMarkdownBook(arrayBuf, meta.title);
        } else {
          parsed = parseTxtBook(arrayBuf, meta.title);
        }

        if (parsed.title && (!meta.title || meta.title === bookEntry.filename?.replace(/\.[^.]+$/, ''))) {
          meta.title = parsed.title;
        }
        if (parsed.author && meta.author === '未知作者') {
          meta.author = parsed.author;
        }

        if (!meta.userCustomizedLayout && (!meta.layout?.fontFamily || meta.layout.fontFamily === 'serif')) {
          meta.layout = {
            preset: 'classic',
            pageWidth: 480,
            pageHeight: 660,
            fontSize: 16,
            lineHeight: 1.85,
            fontFamily: 'yahei',
          };
        }

        const { geom, pages, chapterStartPages } = await paginateChapters(
          parsed.chapters,
          meta.layout,
          (done, total, pCount) =>
            setLoadingOverlay(true, `正在定版装帧《${meta.title}》…`, `已定版 ${done}/${total} 章（共 ${pCount} 页）`)
        );

        syncHighlightsLayoutPositions(parsed.chapters, meta.highlights, geom, chapterStartPages);
        meta.totalPages = pages.length;
        meta.currentPage = Math.max(1, Math.min(pages.length, meta.currentPage || 1));

        activeBook = {
          id: bookEntry.id,
          meta,
          isPdf: false,
          chapters: parsed.chapters,
          toc: parsed.toc,
          pages,
          geom,
          chapterStartPages,
          pdfParser: null,
          cleanup: parsed.cleanup || null,
        };
      }
    }

    // Switch screens
    bookshelfScreen.classList.remove('active');
    readerScreen.classList.add('active');
    spreadView.resetZoom();

    recordSpreadVisits();
    scheduleSaveMeta(true);
    await rerenderCurrentSpread();
    startHeatTracker();
  } catch (err) {
    console.error('[OpenBook Error]', err);
    showToast(`打开书籍失败：${err.message}`, 4000);
  } finally {
    setLoadingOverlay(false);
  }
}

async function retypesetActiveBook(newLayout) {
  if (!activeBook || activeBook.isPdf) return;
  const oldProgressRatio =
    activeBook.pages.length > 1 ? (activeBook.meta.currentPage - 1) / (activeBook.pages.length - 1) : 0;

  setLoadingOverlay(true, '正在按新开本重新定版…', '重新计算每一页坐标并自动对齐已有高亮');
  try {
    activeBook.meta.userCustomizedLayout = true;
    activeBook.meta.layout = { ...activeBook.meta.layout, ...newLayout };
    const { geom, pages, chapterStartPages } = await paginateChapters(
      activeBook.chapters,
      activeBook.meta.layout,
      (done, total, pCount) =>
        setLoadingOverlay(true, '正在重新定版…', `已完成 ${done}/${total} 章（共 ${pCount} 页）`)
    );

    syncHighlightsLayoutPositions(activeBook.chapters, activeBook.meta.highlights, geom, chapterStartPages);
    activeBook.geom = geom;
    activeBook.pages = pages;
    activeBook.chapterStartPages = chapterStartPages;
    activeBook.meta.totalPages = pages.length;
    activeBook.meta.currentPage = Math.max(1, Math.min(pages.length, Math.round(oldProgressRatio * (pages.length - 1)) + 1));

    // Clamp dogEars & stickyTabs safely into new page range
    activeBook.meta.dogEars = [...new Set((activeBook.meta.dogEars || []).map((p) => Math.min(pages.length, Math.max(1, p))))];
    for (const t of activeBook.meta.stickyTabs || []) {
      t.page = Math.min(pages.length, Math.max(1, t.page));
    }
    for (const n of activeBook.meta.marginNotes || []) {
      if (n.highlightId) {
        const hl = (activeBook.meta.highlights || []).find((h) => h.id === n.highlightId);
        if (hl) {
          n.page = hl.page;
          n.yRatio = hl.yRatio;
          continue;
        }
      }
      n.page = Math.min(pages.length, Math.max(1, n.page));
    }

    scheduleSaveMeta(true);
    await rerenderCurrentSpread();
    showToast(`已重新定版并锁定（共 ${pages.length} 页）`);
  } finally {
    setLoadingOverlay(false);
  }
}

// ==================== 文件导入 ====================
async function handleImportFiles(files) {
  const supported = ['epub', 'pdf', 'txt', 'md', 'markdown'];
  let importedBooks = [];

  setLoadingOverlay(true, '正在导入电子书到本地书库…', '');
  try {
    for (const file of files) {
      const ext = (file.name.split('.').pop() || '').toLowerCase();
      if (!supported.includes(ext)) {
        showToast(`暂不支持格式：${file.name}`, 3000);
        continue;
      }
      setLoadingOverlay(true, '正在导入到本地书库…', file.name);
      const format = ext === 'markdown' ? 'md' : ext;
      const title = file.name.replace(/\.[^.]+$/, '');
      const res = await api.uploadBook(file, { title, author: '本地导入', format });
      if (res?.book) importedBooks.push(res.book);
    }
  } catch (err) {
    showToast(`导入失败：${err.message}`, 4000);
  } finally {
    setLoadingOverlay(false);
  }

  await refreshBookshelf();
  if (importedBooks.length === 1) {
    showToast(`《${importedBooks[0].title}》已入库，正在为您翻开…`);
    openBook(importedBooks[0]);
  } else if (importedBooks.length > 1) {
    showToast(`成功导入 ${importedBooks.length} 本电子书`);
  }
}

async function refreshBookshelf() {
  const mode = await api.detectStorageMode();
  const [books, sampleMeta] = await Promise.all([
    api.listBooks(),
    api.getBookMeta(SAMPLE_BOOK_ID),
  ]);
  bookshelfView.render(books, sampleMeta || createDefaultSampleMeta(), mode);
}

async function backToBookshelf() {
  if (activeBook) {
    scheduleSaveMeta(true);
    stopHeatTracker();
    if (activeBook.cleanup) {
      try {
        activeBook.cleanup();
      } catch (_) {}
    }
    activeBook = null;
  }
  sideDrawer.close();
  spatialWall.close();
  closeModal();
  readerScreen.classList.remove('active');
  bookshelfScreen.classList.add('active');
  await refreshBookshelf();
}

// ==================== 顶部与底部按钮事件绑定 ====================
document.getElementById('btn-back-shelf').addEventListener('click', backToBookshelf);
prevBtn.addEventListener('click', flipPrevSpread);
nextBtn.addEventListener('click', flipNextSpread);

document.getElementById('btn-zoom-out').addEventListener('click', () => spreadView.adjustZoom(-0.1));
document.getElementById('btn-zoom-in').addEventListener('click', () => spreadView.adjustZoom(0.1));
document.getElementById('btn-zoom-fit').addEventListener('click', () => spreadView.resetZoom());
viewModeBtn?.addEventListener('click', toggleViewMode);

function exportActiveBookNotes() {
  if (!activeBook) return;
  const fname = downloadBookNotesMarkdown(activeBook);
  showToast(`已导出阅读笔记：${fname}`);
}
document.getElementById('btn-export-md')?.addEventListener('click', exportActiveBookNotes);

lockPillBtn.addEventListener('click', () => {
  if (!activeBook) return;
  openLayoutModal({
    meta: activeBook.meta,
    isPdf: activeBook.isPdf,
    totalPages: activeBook.pages.length,
    onApplyLayout: (layout) => retypesetActiveBook(layout),
  });
});

document.getElementById('btn-add-tab').addEventListener('click', () => {
  if (!activeBook) return;
  const { left, right } = spreadView.getVisiblePages();
  openStickyTabModal({
    leftPage: left,
    rightPage: right,
    onSave: ({ page, label, color, yRatio }) => {
      activeBook.meta.stickyTabs = activeBook.meta.stickyTabs || [];
      activeBook.meta.stickyTabs.push({
        id: `tab_${Date.now().toString(36)}`,
        page,
        label,
        color,
        yRatio,
      });
      scheduleSaveMeta();
      pageEdgeView.render(activeBook);
      sideDrawer.refresh(activeBook);
      showToast(`已为第 ${page} 页贴上「${label}」索引贴`);
    },
  });
});

document.getElementById('btn-add-note').addEventListener('click', () => {
  if (!activeBook) return;
  handleEditMarginNote({});
});

document.getElementById('btn-spatial-wall').addEventListener('click', () => {
  if (!activeBook) return;
  sideDrawer.close();
  spatialWall.open(activeBook);
});

document.getElementById('btn-toc-drawer').addEventListener('click', () => {
  if (!activeBook) return;
  if (sideDrawer.isOpen()) sideDrawer.close();
  else sideDrawer.open(activeBook);
});

jumpInputEl.addEventListener('keydown', (e) => {
  if (e.key === 'Enter') {
    const val = parseInt(jumpInputEl.value, 10);
    if (!Number.isNaN(val)) {
      goToPage(val);
      jumpInputEl.value = '';
      jumpInputEl.blur();
    }
  }
});

// ==================== 键盘快捷键 ====================
document.addEventListener('keydown', (e) => {
  if (!readerScreen.classList.contains('active')) return;
  const tag = (e.target?.tagName || '').toLowerCase();
  const isTyping = tag === 'input' || tag === 'textarea' || e.target?.isContentEditable;

  if (e.key === 'Escape') {
    if (isModalOpen()) {
      closeModal();
    } else if (spatialWall.isOpen()) {
      spatialWall.close();
    } else if (sideDrawer.isOpen()) {
      sideDrawer.close();
    } else {
      spreadView.hidePopovers();
    }
    return;
  }

  if (isTyping || isModalOpen()) return;

  if (spatialWall.isOpen()) {
    if (e.key.toLowerCase() === 'g') {
      e.preventDefault();
      spatialWall.close();
    }
    return;
  }

  if (e.key === 'ArrowRight' || e.key === 'PageDown' || (e.key === ' ' && !e.shiftKey)) {
    e.preventDefault();
    flipNextSpread();
  } else if (e.key === 'ArrowLeft' || e.key === 'PageUp' || (e.key === ' ' && e.shiftKey)) {
    e.preventDefault();
    flipPrevSpread();
  } else if (e.key.toLowerCase() === 'g') {
    e.preventDefault();
    sideDrawer.close();
    spatialWall.open(activeBook);
  } else if (e.key.toLowerCase() === 'm') {
    e.preventDefault();
    if (sideDrawer.isOpen()) sideDrawer.close();
    else sideDrawer.open(activeBook);
  } else if (e.key.toLowerCase() === 't') {
    e.preventDefault();
    document.getElementById('btn-add-tab').click();
  } else if (e.key.toLowerCase() === 'n') {
    e.preventDefault();
    document.getElementById('btn-add-note').click();
  } else if (e.key.toLowerCase() === 'v') {
    e.preventDefault();
    toggleViewMode();
  } else if (e.key.toLowerCase() === 'e') {
    e.preventDefault();
    exportActiveBookNotes();
  } else if (e.key === '=' || e.key === '+') {
    e.preventDefault();
    spreadView.adjustZoom(0.1);
  } else if (e.key === '-') {
    e.preventDefault();
    spreadView.adjustZoom(-0.1);
  } else if (e.key === '0') {
    e.preventDefault();
    spreadView.resetZoom();
  }
});

// ==================== 启动初始化 ====================
refreshBookshelf();
