/**
 * 全书版面鸟瞰墙（Spatial Overview Wall） + 通用微型书页轮廓渲染器
 * - 按真实左右对开顺序展示全书每一跨页的缩略版面地形（标题/段落节奏/引文/插图/PDF真缩略图）
 * - 叠加荧光笔高亮条、折角、彩色索引贴、阅读热度条
 * - 支持一键筛选（高亮/折角/热点）与全书实时模糊检索
 */

import { HIGHLIGHT_COLORS, TAB_COLORS } from '../engine/highlights.js';

/**
 * 在微型页面容器中渲染真实版面轮廓、高亮位置、折角、贴签与阅读热度
 */
export function renderMiniPageVisual(container, page, meta, pdfParser, side = 'left') {
  container.innerHTML = '';
  if (!page) {
    container.classList.add('blank');
    return;
  }
  container.classList.remove('blank');

  const pageNum = page.pageNum;

  // 1. Visual content: PDF thumbnail or Silhouette blocks
  if (page.type === 'pdf' && pdfParser) {
    const img = document.createElement('img');
    img.alt = `第 ${pageNum} 页`;
    img.loading = 'lazy';
    container.appendChild(img);
    pdfParser
      .renderThumbnail(pageNum, 130)
      .then((url) => {
        if (img.isConnected) img.src = url;
      })
      .catch(() => {});
  } else if (Array.isArray(page.silhouette)) {
    const silWrap = document.createElement('div');
    silWrap.className = 'mini-sil-canvas';
    for (const b of page.silhouette) {
      const el = document.createElement('div');
      el.className = `mini-sil-block t-${b.t}`;
      el.style.left = `${(b.x * 100).toFixed(1)}%`;
      el.style.top = `${(b.y * 100).toFixed(1)}%`;
      el.style.width = `${(b.w * 100).toFixed(1)}%`;
      el.style.height = `${Math.max(1.2, b.h * 100).toFixed(1)}%`;
      silWrap.appendChild(el);
    }
    container.appendChild(silWrap);
  }

  // 2. Highlight overlay strips at accurate vertical yRatio
  const pageHighlights = (meta?.highlights || []).filter((h) => h.page === pageNum);
  for (const hl of pageHighlights) {
    const strip = document.createElement('div');
    strip.className = 'mini-hl-strip';
    const color = HIGHLIGHT_COLORS[hl.color]?.hex || '#f4c842';
    strip.style.background = color;
    strip.style.top = `${Math.round((hl.yRatio ?? 0.4) * 82 + 8)}%`;
    container.appendChild(strip);
  }

  // 3. Dog-ear corner
  if ((meta?.dogEars || []).includes(pageNum)) {
    const dog = document.createElement('div');
    dog.className = `mini-dogear ${side}`;
    container.appendChild(dog);
  }

  // 4. Sticky tabs on this page
  const pageTabs = (meta?.stickyTabs || []).filter((t) => t.page === pageNum);
  for (const tab of pageTabs) {
    const badge = document.createElement('div');
    badge.className = `mini-tab-badge ${side}`;
    badge.style.background = TAB_COLORS[tab.color]?.bg || '#d96b52';
    badge.style.top = `${Math.round((tab.yRatio ?? 0.25) * 76 + 10)}%`;
    container.appendChild(badge);
  }

  // 5. Reading heat bar at bottom
  const heat = meta?.pageHeat?.[pageNum];
  if (heat && heat.seconds >= 8) {
    const heatEl = document.createElement('div');
    heatEl.className = 'mini-heat-bar';
    const intensity = Math.min(1, heat.seconds / 90);
    heatEl.style.opacity = String(0.25 + intensity * 0.75);
    container.appendChild(heatEl);
  }

  // 6. Subtle page number
  const pnum = document.createElement('span');
  pnum.className = 'wall-mini-pnum';
  pnum.textContent = String(pageNum);
  container.appendChild(pnum);
}

export function initSpatialWallView({ onSelectPage, onClose }) {
  const overlay = document.getElementById('spatial-wall-overlay');
  const gridEl = document.getElementById('wall-spread-grid');
  const subtitleEl = document.getElementById('wall-subtitle');
  const searchInput = document.getElementById('wall-search-input');
  const searchCountEl = document.getElementById('wall-search-count');
  const closeBtn = document.getElementById('btn-close-wall');
  const filterBtns = Array.from(document.querySelectorAll('.wall-filter-btn'));

  let activeFilter = 'all';
  let searchQuery = '';
  let currentBookCtx = null;
  let searchTimer = null;

  closeBtn.addEventListener('click', () => close());

  filterBtns.forEach((btn) => {
    btn.addEventListener('click', () => {
      activeFilter = btn.dataset.wallFilter || 'all';
      filterBtns.forEach((b) => b.classList.toggle('active', b === btn));
      renderGrid();
    });
  });

  searchInput.addEventListener('input', () => {
    clearTimeout(searchTimer);
    searchTimer = setTimeout(async () => {
      searchQuery = searchInput.value.trim().toLowerCase();
      if (searchQuery && currentBookCtx?.pdfParser && !currentBookCtx._pdfIndexed) {
        searchCountEl.textContent = '索引中…';
        await currentBookCtx.pdfParser.ensureAllTextIndexed();
        currentBookCtx._pdfIndexed = true;
      }
      renderGrid();
    }, 180);
  });

  function isOpen() {
    return !overlay.classList.contains('hidden');
  }

  function open(bookCtx) {
    currentBookCtx = bookCtx;
    activeFilter = 'all';
    searchQuery = '';
    searchInput.value = '';
    searchCountEl.textContent = '';
    filterBtns.forEach((b) => b.classList.toggle('active', b.dataset.wallFilter === 'all'));
    overlay.classList.remove('hidden');
    renderGrid();

    // Auto-scroll current spread into view
    requestAnimationFrame(() => {
      const curCard = gridEl.querySelector('.wall-spread-card.is-current');
      if (curCard) curCard.scrollIntoView({ block: 'center', behavior: 'instant' });
    });
  }

  function close() {
    overlay.classList.add('hidden');
    if (onClose) onClose();
  }

  function pageMatchesFilter(pageNum, meta) {
    if (!pageNum) return false;
    if (activeFilter === 'all') return true;
    if (activeFilter === 'annotated') {
      return (
        (meta.highlights || []).some((h) => h.page === pageNum) ||
        (meta.marginNotes || []).some((n) => n.page === pageNum)
      );
    }
    if (activeFilter === 'marked') {
      return (
        (meta.dogEars || []).includes(pageNum) ||
        (meta.stickyTabs || []).some((t) => t.page === pageNum)
      );
    }
    if (activeFilter === 'hot') {
      const heat = meta.pageHeat?.[pageNum];
      return Boolean(heat && (heat.seconds >= 12 || heat.visits >= 2));
    }
    return true;
  }

  function pageMatchesSearch(page, meta, q) {
    if (!page || !q) return false;
    if ((page.searchText || '').toLowerCase().includes(q)) return true;
    if ((page.chapterTitle || '').toLowerCase().includes(q)) return true;
    if ((meta.marginNotes || []).some((n) => n.page === page.pageNum && (n.text || '').toLowerCase().includes(q))) {
      return true;
    }
    if ((meta.stickyTabs || []).some((t) => t.page === page.pageNum && (t.label || '').toLowerCase().includes(q))) {
      return true;
    }
    return false;
  }

  function renderGrid() {
    if (!currentBookCtx) return;
    const { pages, meta, pdfParser } = currentBookCtx;
    const totalPages = pages.length;
    const totalSpreads = Math.ceil(totalPages / 2);
    const currentSpreadIdx = Math.floor(((meta.currentPage || 1) - 1) / 2);

    gridEl.innerHTML = '';
    let shownCount = 0;
    let searchHits = 0;

    for (let s = 0; s < totalSpreads; s++) {
      const leftPage = pages[s * 2] || null;
      const rightPage = pages[s * 2 + 1] || null;
      const lpNum = leftPage?.pageNum || null;
      const rpNum = rightPage?.pageNum || null;

      const filterPass = pageMatchesFilter(lpNum, meta) || pageMatchesFilter(rpNum, meta);
      if (!filterPass) continue;

      const leftHit = searchQuery ? pageMatchesSearch(leftPage, meta, searchQuery) : false;
      const rightHit = searchQuery ? pageMatchesSearch(rightPage, meta, searchQuery) : false;
      if (searchQuery && !leftHit && !rightHit) continue;
      if (leftHit || rightHit) searchHits++;

      shownCount++;
      const card = document.createElement('div');
      card.className = 'wall-spread-card';
      if (s === currentSpreadIdx) card.classList.add('is-current');
      if (leftHit || rightHit) card.classList.add('is-search-hit');

      const pair = document.createElement('div');
      pair.className = 'wall-mini-pair';

      const miniL = document.createElement('div');
      miniL.className = 'wall-mini-page side-left';
      renderMiniPageVisual(miniL, leftPage, meta, pdfParser, 'left');

      const miniR = document.createElement('div');
      miniR.className = 'wall-mini-page side-right';
      renderMiniPageVisual(miniR, rightPage, meta, pdfParser, 'right');

      pair.appendChild(miniL);
      pair.appendChild(miniR);
      card.appendChild(pair);

      // Build compact landmark indicators
      const tags = [];
      const hlCount = (meta.highlights || []).filter((h) => h.page === lpNum || h.page === rpNum).length;
      const noteCount = (meta.marginNotes || []).filter((n) => n.page === lpNum || n.page === rpNum).length;
      const dogCount =
        ((meta.dogEars || []).includes(lpNum) ? 1 : 0) + ((meta.dogEars || []).includes(rpNum) ? 1 : 0);
      const tabLabels = (meta.stickyTabs || [])
        .filter((t) => t.page === lpNum || t.page === rpNum)
        .map((t) => t.label);
      if (hlCount) tags.push(`🖍${hlCount}`);
      if (noteCount) tags.push(`✍${noteCount}`);
      if (dogCount) tags.push('🔖');
      if (tabLabels.length) tags.push(`🏷${tabLabels[0]}`);

      const caption = document.createElement('div');
      caption.className = 'wall-card-caption';
      const chapterName = leftPage?.chapterTitle || rightPage?.chapterTitle || '';
      const rangeLabel = rpNum ? `P.${lpNum}–${rpNum}` : `P.${lpNum}`;
      caption.innerHTML = `
        <span class="wall-card-chapter" title="${chapterName}">${rangeLabel} · ${chapterName}</span>
        <span class="wall-card-tags">${tags.join(' ')}</span>
      `;
      card.appendChild(caption);

      card.addEventListener('click', () => {
        const target = leftHit ? lpNum : rightHit ? rpNum : lpNum || 1;
        close();
        onSelectPage(target);
      });

      gridEl.appendChild(card);
    }

    searchCountEl.textContent = searchQuery ? `${searchHits} 处命中` : '';
    subtitleEl.textContent = `共 ${totalPages} 页（${totalSpreads} 个对开跨页）· 当前展示 ${shownCount} 组 · 点击任意缩略页立即翻回`;

    if (shownCount === 0) {
      gridEl.innerHTML = `<div class="drawer-empty" style="grid-column:1/-1;">没有符合当前筛选或搜索条件的页面，试试切换「全部页」或更换关键词。</div>`;
    }
  }

  return { open, close, isOpen };
}
