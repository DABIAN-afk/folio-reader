/**
 * 左右书口厚度、侧边投影标记、探出式彩色索引贴 & 拇指快翻预览控制器（Page-Edge Spatial Engine）
 *
 * 解决痛点：
 * - 左右书口厚度随阅读进度物理消长，一眼感知全书位置
 * - 书口侧面透出高亮色痕、常翻热度磨损与折角提示
 * - 彩色索引贴像实体便利贴一样探出左右书边，点选即瞬间翻回
 * - 悬停或按住拖动左右书口即可「拇指哗啦快翻」，实时预览微型双页版面轮廓，松手跳转
 */

import { HIGHLIGHT_COLORS, TAB_COLORS } from '../engine/highlights.js';
import { renderMiniPageVisual } from './spatialWallView.js';

export function initPageEdgeView({ onJumpToPage }) {
  const leftZone = document.getElementById('left-edge-zone');
  const rightZone = document.getElementById('right-edge-zone');
  const leftStack = document.getElementById('left-page-stack');
  const rightStack = document.getElementById('right-page-stack');
  const leftMarks = document.getElementById('left-edge-marks');
  const rightMarks = document.getElementById('right-edge-marks');
  const leftTabsLayer = document.getElementById('left-sticky-tabs');
  const rightTabsLayer = document.getElementById('right-sticky-tabs');

  const previewEl = document.getElementById('riffle-preview');
  const miniLeftEl = document.getElementById('riffle-mini-left');
  const miniRightEl = document.getElementById('riffle-mini-right');
  const pageLabelEl = document.getElementById('riffle-page-label');
  const chapterLabelEl = document.getElementById('riffle-chapter-label');
  const snippetEl = document.getElementById('riffle-snippet');

  let currentCtx = null;
  let activeScrubSide = null;
  let lastPreviewSpreadIdx = -1;

  function render(ctx) {
    currentCtx = ctx;
    const { pages, meta, viewMode } = ctx;
    const isSingle = viewMode === 'single';
    const totalPages = Math.max(1, pages.length);
    const curPage = Math.max(1, Math.min(totalPages, meta.currentPage || 1));
    const totalSpreads = Math.max(1, Math.ceil(totalPages / 2));
    const spreadIdx = Math.floor((curPage - 1) / 2);
    const leftPageNum = isSingle ? curPage : spreadIdx * 2 + 1;
    const rightPageNum = isSingle ? curPage : leftPageNum + 1 <= totalPages ? leftPageNum + 1 : null;

    // 1. Dynamic realistic paper stack thickness (7px .. 34px)
    const progress = isSingle
      ? totalPages > 1
        ? (curPage - 1) / (totalPages - 1)
        : 0.5
      : totalSpreads > 1
      ? spreadIdx / (totalSpreads - 1)
      : 0.5;
    const leftThick = Math.round(7 + progress * 27);
    const rightThick = Math.round(7 + (1 - progress) * 27);
    leftStack.style.width = `${leftThick}px`;
    rightStack.style.width = `${rightThick}px`;

    // 2. Render edge marks projected onto Left Stack (pages < leftPageNum) & Right Stack (pages > rightPageNum)
    leftMarks.innerHTML = '';
    rightMarks.innerHTML = '';

    const pagesBefore = Math.max(1, leftPageNum - 1);
    const lastOpen = rightPageNum || leftPageNum;
    const pagesAfter = Math.max(1, totalPages - lastOpen);

    function depthPercentForPage(p) {
      if (p < leftPageNum) {
        // Outer edge (0%) = page 1, inner edge (95%) = page just before current spread
        return { side: 'left', pct: Math.min(94, Math.max(4, ((p - 1) / pagesBefore) * 90 + 2)) };
      }
      if (p > lastOpen) {
        // Inner edge (4%) = next page, outer edge (96%) = last page of book
        return { side: 'right', pct: Math.min(94, Math.max(4, ((p - lastOpen) / pagesAfter) * 90 + 2)) };
      }
      return null;
    }

    // Reading heat patina bands
    for (const [pStr, info] of Object.entries(meta.pageHeat || {})) {
      const p = Number(pStr);
      if (!info || info.seconds < 10) continue;
      const pos = depthPercentForPage(p);
      if (!pos) continue;
      const band = document.createElement('div');
      band.className = 'edge-heat-band';
      band.style.left = `${pos.pct}%`;
      band.style.opacity = String(Math.min(0.85, 0.2 + info.seconds / 100));
      (pos.side === 'left' ? leftMarks : rightMarks).appendChild(band);
    }

    // Highlight ink bleeds on fore-edge
    for (const hl of meta.highlights || []) {
      const pos = depthPercentForPage(hl.page);
      if (!pos) continue;
      const tick = document.createElement('div');
      tick.className = 'edge-hl-tick';
      tick.style.left = `${pos.pct}%`;
      tick.style.top = `${Math.round((hl.yRatio ?? 0.4) * 84 + 7)}%`;
      tick.style.background = HIGHLIGHT_COLORS[hl.color]?.edgeHex || '#d99e16';
      (pos.side === 'left' ? leftMarks : rightMarks).appendChild(tick);
    }

    // Dog-ear corner pips on fore-edge
    for (const p of meta.dogEars || []) {
      const pos = depthPercentForPage(p);
      if (!pos) continue;
      const pip = document.createElement('div');
      pip.className = 'edge-dogear-pip';
      pip.style.left = `${pos.pct}%`;
      (pos.side === 'left' ? leftMarks : rightMarks).appendChild(pip);
    }

    // 3. Render Protruding Colored Sticky Tabs!
    leftTabsLayer.innerHTML = '';
    rightTabsLayer.innerHTML = '';

    const tabs = [...(meta.stickyTabs || [])].sort((a, b) => a.page - b.page);
    for (const tab of tabs) {
      let side;
      let isCurrent = false;
      if (tab.page === leftPageNum) {
        side = 'left';
        isCurrent = true;
      } else if (tab.page === rightPageNum) {
        side = 'right';
        isCurrent = true;
      } else if (tab.page < leftPageNum) {
        side = 'left';
      } else {
        side = 'right';
      }

      const colorObj = TAB_COLORS[tab.color] || TAB_COLORS.coral;
      const btn = document.createElement('button');
      btn.className = `sticky-tab-flag side-${side}${isCurrent ? ' is-current-spread' : ''}`;
      btn.style.background = colorObj.bg;
      btn.style.color = colorObj.text;
      btn.style.top = `${Math.round((tab.yRatio ?? 0.25) * 78 + 8)}%`;
      btn.title = `${tab.label}（第 ${tab.page} 页）— 点击直接翻回`;
      btn.textContent = tab.label || `P.${tab.page}`;
      btn.addEventListener('click', (e) => {
        e.stopPropagation();
        onJumpToPage(tab.page);
      });

      (side === 'left' ? leftTabsLayer : rightTabsLayer).appendChild(btn);
    }
  }

  // ==================== 拇指快翻（Thumb-Riffle Scrubbing） ====================
  function computeTargetPageFromPointer(side, clientX, stackEl) {
    if (!currentCtx) return 1;
    const totalPages = currentCtx.pages.length;
    const isSingle = currentCtx.viewMode === 'single';
    const curPage = Math.max(1, Math.min(totalPages, currentCtx.meta.currentPage || 1));
    const spreadIdx = Math.floor((curPage - 1) / 2);
    const leftPageNum = isSingle ? curPage : spreadIdx * 2 + 1;
    const rightPageNum = isSingle ? curPage : Math.min(totalPages, leftPageNum + 1);

    const rect = stackEl.getBoundingClientRect();
    const ratio = Math.max(0, Math.min(1, (clientX - rect.left) / Math.max(1, rect.width)));

    if (side === 'left') {
      const maxLeft = Math.max(1, leftPageNum - 1);
      return Math.max(1, Math.min(maxLeft, Math.round(1 + ratio * (maxLeft - 1))));
    } else {
      const minRight = Math.min(totalPages, rightPageNum + 1);
      return Math.max(minRight, Math.min(totalPages, Math.round(minRight + ratio * (totalPages - minRight))));
    }
  }

  function showRifflePreview(targetPageNum, clientX, clientY) {
    if (!currentCtx) return;
    const { pages, meta, pdfParser } = currentCtx;
    const sIdx = Math.floor((targetPageNum - 1) / 2);

    // Position safely inside viewport
    const clampedX = Math.max(145, Math.min(window.innerWidth - 145, clientX));
    const clampedY = Math.max(240, Math.min(window.innerHeight - 30, clientY - 14));
    previewEl.style.left = `${clampedX}px`;
    previewEl.style.top = `${clampedY}px`;
    previewEl.classList.remove('hidden');

    if (sIdx === lastPreviewSpreadIdx) return;
    lastPreviewSpreadIdx = sIdx;

    const lp = pages[sIdx * 2] || null;
    const rp = pages[sIdx * 2 + 1] || null;

    renderMiniPageVisual(miniLeftEl, lp, meta, pdfParser, 'left');
    renderMiniPageVisual(miniRightEl, rp, meta, pdfParser, 'right');

    pageLabelEl.textContent = rp ? `快翻预览 · 第 ${lp.pageNum}–${rp.pageNum} 页` : `快翻预览 · 第 ${lp.pageNum} 页`;
    chapterLabelEl.textContent = lp?.chapterTitle || rp?.chapterTitle || '';
    snippetEl.textContent = lp?.snippet || rp?.snippet || '';
  }

  function hideRifflePreview() {
    previewEl.classList.add('hidden');
    lastPreviewSpreadIdx = -1;
  }

  function bindStackRiffle(stackEl, side) {
    stackEl.addEventListener('pointermove', (e) => {
      if (!currentCtx || currentCtx.pages.length <= 2) return;
      const targetPage = computeTargetPageFromPointer(side, e.clientX, stackEl);
      showRifflePreview(targetPage, e.clientX, e.clientY);
    });

    stackEl.addEventListener('pointerleave', () => {
      if (!activeScrubSide) hideRifflePreview();
    });

    stackEl.addEventListener('pointerdown', (e) => {
      if (!currentCtx || currentCtx.pages.length <= 2) return;
      e.preventDefault();
      activeScrubSide = side;
      stackEl.setPointerCapture(e.pointerId);
      const targetPage = computeTargetPageFromPointer(side, e.clientX, stackEl);
      showRifflePreview(targetPage, e.clientX, e.clientY);
    });

    stackEl.addEventListener('pointerup', (e) => {
      if (activeScrubSide !== side) return;
      activeScrubSide = null;
      const targetPage = computeTargetPageFromPointer(side, e.clientX, stackEl);
      hideRifflePreview();
      onJumpToPage(targetPage);
    });

    stackEl.addEventListener('pointercancel', () => {
      activeScrubSide = null;
      hideRifflePreview();
    });
  }

  bindStackRiffle(leftStack, 'left');
  bindStackRiffle(rightStack, 'right');

  // Keep edge zones cleanly sized
  leftZone.addEventListener('click', (e) => e.stopPropagation());
  rightZone.addEventListener('click', (e) => e.stopPropagation());

  return { render, hideRifflePreview };
}
