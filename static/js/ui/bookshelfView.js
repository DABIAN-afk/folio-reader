/**
 * 书架视图控制器（Bookshelf View）
 * - 展示内置体验样本书 + 本地硬盘导入的全部 EPUB / PDF / TXT / Markdown 书籍
 * - 支持拖放导入与点击导入，自动识别格式并持久化保存到 server.py
 */

import { SAMPLE_BOOK_ENTRY, SAMPLE_BOOK_ID } from '../sampleBook.js';

const COVER_PALETTES = [
  ['#6d4332', '#4a2c20'], // 栗褐
  ['#375248', '#22362f'], // 黛绿
  ['#384c66', '#233144'], // 藏蓝
  ['#6b3d4a', '#46242f'], // 绛紫
  ['#6e5633', '#4b3a21'], // 焦糖
  ['#4e495f', '#322e40'], // 暮灰紫
];

function pickPalette(seedStr = '') {
  let hash = 0;
  for (let i = 0; i < seedStr.length; i++) {
    hash = (hash * 31 + seedStr.charCodeAt(i)) >>> 0;
  }
  return COVER_PALETTES[hash % COVER_PALETTES.length];
}

function escapeHtml(str = '') {
  return String(str)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

export function initBookshelfView({ onOpenBook, onImportFiles, onDeleteBook }) {
  const gridEl = document.getElementById('book-grid');
  const countEl = document.getElementById('shelf-count');
  const dropZone = document.getElementById('drop-zone');
  const fileInput = document.getElementById('file-input');
  const importTopBtn = document.getElementById('btn-import-top');
  const modeBadgeEl = document.getElementById('storage-mode-badge');

  function triggerPick() {
    fileInput.value = '';
    fileInput.click();
  }

  importTopBtn.addEventListener('click', triggerPick);
  dropZone.addEventListener('click', triggerPick);

  fileInput.addEventListener('change', (e) => {
    const files = Array.from(e.target.files || []);
    if (files.length > 0) onImportFiles(files);
  });

  // Drag & drop across the whole bookshelf screen
  const shelfScreen = document.getElementById('bookshelf-view');
  let dragDepth = 0;

  shelfScreen.addEventListener('dragenter', (e) => {
    e.preventDefault();
    dragDepth++;
    dropZone.classList.add('drag-over');
  });

  shelfScreen.addEventListener('dragover', (e) => {
    e.preventDefault();
  });

  shelfScreen.addEventListener('dragleave', (e) => {
    e.preventDefault();
    dragDepth = Math.max(0, dragDepth - 1);
    if (dragDepth === 0) dropZone.classList.remove('drag-over');
  });

  shelfScreen.addEventListener('drop', (e) => {
    e.preventDefault();
    dragDepth = 0;
    dropZone.classList.remove('drag-over');
    const files = Array.from(e.dataTransfer?.files || []);
    if (files.length > 0) onImportFiles(files);
  });

  function render(books, sampleMeta, storageMode = 'local-server') {
    if (modeBadgeEl) {
      if (storageMode === 'browser-only') {
        modeBadgeEl.textContent = '在线试玩模式 · 浏览器本地存储';
        modeBadgeEl.classList.add('is-static');
        modeBadgeEl.title = '当前为纯静态在线模式：导入的电子书与笔记仅保存在你本机浏览器 IndexedDB 中，绝不上传云端';
      } else {
        modeBadgeEl.textContent = '本地硬盘书库 · 零云端依赖';
        modeBadgeEl.classList.remove('is-static');
        modeBadgeEl.title = '导入的书籍与全部标注持久保存在本地硬盘 library/ 目录中';
      }
    }
    const sampleSummary = {
      ...SAMPLE_BOOK_ENTRY,
      currentPage: sampleMeta?.currentPage || 1,
      totalPages: sampleMeta?.totalPages || 0,
      highlightCount: sampleMeta?.highlights?.length || 0,
      tabCount: sampleMeta?.stickyTabs?.length || 0,
      dogEarCount: sampleMeta?.dogEars?.length || 0,
      noteCount: sampleMeta?.marginNotes?.length || 0,
    };

    const allBooks = [sampleSummary, ...books.filter((b) => b.id !== SAMPLE_BOOK_ID)];
    countEl.textContent = `共 ${allBooks.length} 本书`;
    gridEl.innerHTML = '';

    for (const book of allBooks) {
      const [c1, c2] = book.isSample ? ['#7a452d', '#4f2a1a'] : pickPalette(book.id || book.title);
      const total = book.totalPages || 0;
      const cur = book.currentPage || 1;
      const pct = total > 0 ? Math.min(100, Math.round((cur / total) * 100)) : 0;

      const card = document.createElement('article');
      card.className = 'book-card';
      card.dataset.bookId = book.id;

      const landmarks = [];
      if (book.highlightCount) landmarks.push(`<span class="landmark-chip">🖍 ${book.highlightCount} 高亮</span>`);
      if (book.tabCount) landmarks.push(`<span class="landmark-chip">🏷 ${book.tabCount} 贴签</span>`);
      if (book.dogEarCount) landmarks.push(`<span class="landmark-chip">🔖 ${book.dogEarCount} 折角</span>`);
      if (book.noteCount) landmarks.push(`<span class="landmark-chip">✍ ${book.noteCount} 批注</span>`);

      card.innerHTML = `
        ${!book.isSample ? '<button class="book-delete-btn" title="从书架移除">✕</button>' : ''}
        <div class="book-cover-3d" style="background: linear-gradient(145deg, ${c1}, ${c2});">
          <div class="cover-badge-row">
            <span class="format-tag">${escapeHtml((book.format || 'book').toUpperCase())}</span>
            ${book.isSample ? '<span class="sample-tag">体验样本书</span>' : ''}
          </div>
          <div class="cover-title-block">
            <div class="cover-title">${escapeHtml(book.title)}</div>
            <div class="cover-author">${escapeHtml(book.author || '未知作者')}</div>
          </div>
          <div class="cover-progress-bar" title="阅读进度 ${pct}%">
            <div class="cover-progress-fill" style="width:${pct}%"></div>
          </div>
        </div>
        <div class="book-card-footer">
          <div class="book-card-progress">
            <span>${total > 0 ? `第 ${cur} / ${total} 页` : '尚未翻开定版'}</span>
            <span>${total > 0 ? `${pct}%` : '点击阅读'}</span>
          </div>
          <div class="book-card-landmarks">
            ${landmarks.length > 0 ? landmarks.join('') : '<span class="landmark-chip">🔒 固定版式待建立地标</span>'}
          </div>
        </div>
      `;

      card.addEventListener('click', (e) => {
        if (e.target.closest('.book-delete-btn')) {
          e.stopPropagation();
          onDeleteBook(book);
          return;
        }
        onOpenBook(book);
      });

      gridEl.appendChild(card);
    }
  }

  return { render };
}
