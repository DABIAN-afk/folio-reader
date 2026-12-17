/**
 * 双页摊开纸质书渲染器（Fixed Two-Page Book Spread View）
 * - 左页/右页按固定物理开本像素尺寸排版，缩放窗口仅整体等比缩放（transform: scale），永不重排
 * - 支持流式固定分栏页（EPUB / TXT / Markdown）与 PDF 原生高分屏画布+可选文本层
 * - 内置 3D 折角、页边批注针脚、划词荧光笔工具条、高亮点击编辑与 3D 翻页动效
 */

import { applyFlowStyles } from '../engine/paginator.js';
import {
  HIGHLIGHT_COLORS,
  applyHighlightsToFlow,
  getSelectionOffsetsInFlow,
} from '../engine/highlights.js';

function escapeHtml(str = '') {
  return String(str)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

export function initBookSpreadView({
  onToggleDogEar,
  onAddHighlight,
  onAddHighlightAndNote,
  onUpdateHighlight,
  onDeleteHighlight,
  onEditMarginNote,
  onToast,
}) {
  const deskStage = document.getElementById('book-desk-stage');
  const scaleHost = document.getElementById('book-scale-host');
  const physicalBook = document.getElementById('physical-book');
  const flipSheet = document.getElementById('page-flip-sheet');

  const slots = {
    left: {
      pageEl: document.getElementById('left-page'),
      viewportEl: document.getElementById('left-page-viewport'),
      headerEl: document.getElementById('left-running-header'),
      numberEl: document.getElementById('left-page-number'),
      heatEl: document.getElementById('left-heat-badge'),
      dogEarBtn: document.querySelector('.dog-ear-btn.left'),
      notesEl: document.getElementById('left-margin-notes'),
    },
    right: {
      pageEl: document.getElementById('right-page'),
      viewportEl: document.getElementById('right-page-viewport'),
      headerEl: document.getElementById('right-running-header'),
      numberEl: document.getElementById('right-page-number'),
      heatEl: document.getElementById('right-heat-badge'),
      dogEarBtn: document.querySelector('.dog-ear-btn.right'),
      notesEl: document.getElementById('right-margin-notes'),
    },
  };

  const selToolbar = document.getElementById('selection-toolbar');
  const hlPopover = document.getElementById('highlight-popover');
  const zoomFitBtn = document.getElementById('btn-zoom-fit');

  let currentCtx = null;
  let currentLeftPage = null;
  let currentRightPage = null;
  let renderToken = 0;
  let userZoom = 1.0;
  let intrinsicPageW = 480;
  let intrinsicPageH = 660;
  let isSingleMode = false;

  let pendingSelection = null;
  let activeHighlightId = null;

  // ==================== 等比缩放（优先原生 1:1 清晰像素，缩放时不模糊） ====================
  function updateScale() {
    const stageW = deskStage.clientWidth;
    const stageH = deskStage.clientHeight;
    if (!stageW || !stageH) return;

    const availW = Math.max(320, stageW - 220);
    const availH = Math.max(260, stageH - 22);
    const bookIntrinsicW = (isSingleMode ? intrinsicPageW : intrinsicPageW * 2) + 54;
    const bookIntrinsicH = intrinsicPageH + 22;

    let fitScale = Math.min(availW / bookIntrinsicW, availH / bookIntrinsicH, 1.35);
    // Snap near-1.0 fit scale cleanly to exact 1.0 so browser uses native 1:1 ClearType subpixel rendering
    if (fitScale >= 0.94 && fitScale <= 1.08) {
      fitScale = 1.0;
    }

    let finalScale = Math.max(0.45, Math.min(2.2, fitScale * userZoom));
    if (Math.abs(finalScale - 1.0) < 0.015) {
      finalScale = 1.0;
    }

    if (finalScale === 1.0) {
      scaleHost.style.transform = 'none';
      scaleHost.style.zoom = '';
    } else if (typeof CSS !== 'undefined' && CSS.supports && CSS.supports('zoom', '1.1')) {
      // Use CSS zoom in Chromium/modern browsers so fonts rasterize natively at target DPI with crisp ClearType!
      scaleHost.style.transform = 'none';
      scaleHost.style.zoom = finalScale.toFixed(4);
    } else {
      scaleHost.style.zoom = '';
      scaleHost.style.transform = `scale(${finalScale.toFixed(4)})`;
    }

    deskStage.style.overflow = userZoom > 1.02 ? 'auto' : 'hidden';

    if (zoomFitBtn) {
      zoomFitBtn.textContent = Math.abs(userZoom - 1) < 0.02 ? '适应' : `${Math.round(userZoom * 100)}%`;
    }
  }

  const ro = new ResizeObserver(() => updateScale());
  ro.observe(deskStage);

  function setZoom(nextZoom) {
    userZoom = Math.max(0.6, Math.min(1.8, nextZoom));
    updateScale();
  }

  function adjustZoom(delta) {
    setZoom(userZoom + delta);
  }

  function resetZoom() {
    setZoom(1.0);
  }

  // ==================== 翻页 3D 动效 ====================
  function playFlipAnimation(direction) {
    if (!direction) return;
    flipSheet.classList.remove('flip-next', 'flip-prev');
    void flipSheet.offsetWidth; // restart CSS animation
    flipSheet.classList.add(direction === 'next' ? 'flip-next' : 'flip-prev');
  }

  // ==================== 折角点击 ====================
  slots.left.dogEarBtn.addEventListener('click', (e) => {
    e.stopPropagation();
    if (currentLeftPage) onToggleDogEar(currentLeftPage.pageNum);
  });

  slots.right.dogEarBtn.addEventListener('click', (e) => {
    e.stopPropagation();
    if (currentRightPage) onToggleDogEar(currentRightPage.pageNum);
  });

  // ==================== 隐藏浮层 ====================
  function hidePopovers() {
    selToolbar.classList.add('hidden');
    hlPopover.classList.add('hidden');
    pendingSelection = null;
    activeHighlightId = null;
  }

  document.addEventListener('mousedown', (e) => {
    if (!e.target.closest('#selection-toolbar') && !e.target.closest('#highlight-popover')) {
      if (!e.target.closest('.folio-hl') && !e.target.closest('.pdf-hl-overlay-box')) {
        hidePopovers();
      }
    }
  });

  // ==================== 划词检测（支持 EPUB/TXT/MD 与 PDF 文本层） ====================
  physicalBook.addEventListener('mouseup', (e) => {
    if (e.target.closest('.dog-ear-btn') || e.target.closest('.margin-note-pin') || e.target.closest('.sticky-tab-flag')) {
      return;
    }
    setTimeout(() => {
      const sel = window.getSelection();
      if (!sel || sel.isCollapsed || !sel.rangeCount) return;
      const text = sel.toString().trim();
      if (!text || text.length < 1) return;

      const range = sel.getRangeAt(0);
      const side = slots.left.viewportEl.contains(range.commonAncestorContainer)
        ? 'left'
        : slots.right.viewportEl.contains(range.commonAncestorContainer)
        ? 'right'
        : null;
      if (!side) return;

      const pageObj = side === 'left' ? currentLeftPage : currentRightPage;
      if (!pageObj) return;

      const viewportEl = slots[side].viewportEl;
      const vpRect = viewportEl.getBoundingClientRect();
      const rangeRect = range.getBoundingClientRect();
      if (!rangeRect || rangeRect.width < 2) return;

      const yRatio = Math.max(
        0.04,
        Math.min(0.94, (rangeRect.top + rangeRect.height * 0.5 - vpRect.top) / Math.max(1, vpRect.height))
      );

      if (pageObj.type === 'flow') {
        const flowEl = viewportEl.querySelector('.page-flow');
        const offsets = getSelectionOffsetsInFlow(flowEl, range);
        if (!offsets) return;
        pendingSelection = {
          kind: 'flow',
          page: pageObj.pageNum,
          side,
          chapterIndex: pageObj.chapterIndex,
          start: offsets.start,
          end: offsets.end,
          text: offsets.text,
          yRatio: Number(yRatio.toFixed(3)),
        };
      } else if (pageObj.type === 'pdf') {
        const canvasBox = viewportEl.querySelector('.pdf-canvas-box');
        if (!canvasBox) return;
        const boxRect = canvasBox.getBoundingClientRect();
        const rects = Array.from(range.getClientRects())
          .filter((r) => r.width > 1 && r.height > 1)
          .map((r) => ({
            x: Number(((r.left - boxRect.left) / boxRect.width).toFixed(4)),
            y: Number(((r.top - boxRect.top) / boxRect.height).toFixed(4)),
            w: Number((r.width / boxRect.width).toFixed(4)),
            h: Number((r.height / boxRect.height).toFixed(4)),
          }));
        if (rects.length === 0) return;
        pendingSelection = {
          kind: 'pdf',
          page: pageObj.pageNum,
          side,
          text,
          rects,
          yRatio: Number(yRatio.toFixed(3)),
        };
      }

      if (!pendingSelection) return;
      hlPopover.classList.add('hidden');
      const cx = Math.max(140, Math.min(window.innerWidth - 140, rangeRect.left + rangeRect.width / 2));
      const cy = Math.max(66, rangeRect.top - 10);
      selToolbar.style.left = `${cx}px`;
      selToolbar.style.top = `${cy}px`;
      selToolbar.classList.remove('hidden');
    }, 10);
  });

  // 划词工具条动作
  selToolbar.addEventListener('click', (e) => {
    const swatch = e.target.closest('[data-hl-color]');
    if (swatch && pendingSelection) {
      const color = swatch.dataset.hlColor;
      const data = { ...pendingSelection, color };
      window.getSelection()?.removeAllRanges();
      hidePopovers();
      onAddHighlight(data);
      return;
    }

    if (e.target.closest('#btn-hl-with-note') && pendingSelection) {
      const data = { ...pendingSelection, color: 'yellow' };
      window.getSelection()?.removeAllRanges();
      hidePopovers();
      onAddHighlightAndNote(data);
      return;
    }

    if (e.target.closest('#btn-copy-selection') && pendingSelection) {
      navigator.clipboard?.writeText(pendingSelection.text).catch(() => {});
      window.getSelection()?.removeAllRanges();
      hidePopovers();
      if (onToast) onToast('已复制选中文字');
    }
  });

  // 点击已有高亮弹出编辑气泡
  physicalBook.addEventListener('click', (e) => {
    const hlEl = e.target.closest('.folio-hl, .pdf-hl-overlay-box');
    if (!hlEl) return;
    const sel = window.getSelection();
    if (sel && !sel.isCollapsed) return;

    e.stopPropagation();
    const hlId = hlEl.dataset.hlId;
    if (!hlId) return;
    activeHighlightId = hlId;
    selToolbar.classList.add('hidden');

    const rect = hlEl.getBoundingClientRect();
    const cx = Math.max(120, Math.min(window.innerWidth - 120, rect.left + rect.width / 2));
    const cy = Math.max(66, rect.top - 8);
    hlPopover.style.left = `${cx}px`;
    hlPopover.style.top = `${cy}px`;
    hlPopover.classList.remove('hidden');
  });

  hlPopover.addEventListener('click', (e) => {
    if (!activeHighlightId) return;
    const recolor = e.target.closest('[data-recolor]');
    if (recolor) {
      const id = activeHighlightId;
      const color = recolor.dataset.recolor;
      hidePopovers();
      onUpdateHighlight(id, { color });
      return;
    }
    if (e.target.closest('#btn-hl-pop-note')) {
      const id = activeHighlightId;
      hidePopovers();
      onEditMarginNote({ highlightId: id });
      return;
    }
    if (e.target.closest('#btn-hl-pop-delete')) {
      const id = activeHighlightId;
      hidePopovers();
      onDeleteHighlight(id);
    }
  });

  // ==================== 单页渲染 ====================
  function renderMarginNotesForSlot(slot, pageObj, meta, side) {
    slot.notesEl.innerHTML = '';
    if (!pageObj) return;
    const notes = (meta.marginNotes || []).filter((n) => n.page === pageObj.pageNum);
    notes.forEach((note, idx) => {
      const pin = document.createElement('button');
      pin.className = 'margin-note-pin';
      pin.style.top = `${Math.round((note.yRatio ?? 0.3) * 86 + 4)}%`;
      const colorInfo = HIGHLIGHT_COLORS[note.color];
      if (colorInfo) pin.style.borderColor = colorInfo.edgeHex;
      pin.innerHTML = `
        <span>${idx + 1}</span>
        <div class="margin-note-tooltip">${escapeHtml(note.text)}</div>
      `;
      pin.addEventListener('click', (e) => {
        e.stopPropagation();
        onEditMarginNote({ note });
      });
      slot.notesEl.appendChild(pin);
    });
  }

  async function renderSingleSlot(side, pageObj, ctx, token) {
    const slot = slots[side];
    const { meta, geom, chapters, pdfParser } = ctx;

    // Apply physical page dimensions
    const pageW = pdfParser ? pdfParser.nativePageWidth : geom.pageWidth;
    const pageH = pdfParser ? pdfParser.nativePageHeight : geom.pageHeight;
    slot.pageEl.style.width = `${pageW}px`;
    slot.pageEl.style.height = `${pageH}px`;

    slot.viewportEl.innerHTML = '';
    slot.notesEl.innerHTML = '';

    if (!pageObj) {
      slot.pageEl.classList.add('is-blank-page');
      slot.dogEarBtn.classList.add('hidden');
      slot.headerEl.textContent = '';
      slot.numberEl.textContent = '';
      slot.heatEl.textContent = '';
      slot.viewportEl.style.width = `${pageW - 84}px`;
      slot.viewportEl.style.height = `${pageH - 96}px`;
      slot.viewportEl.style.marginLeft = '';
      slot.viewportEl.style.marginRight = '';
      slot.viewportEl.innerHTML = `
        <div class="blank-page-inner">
          <div class="blank-page-ornament">❦</div>
          <div class="blank-page-title">全书终</div>
          <div class="blank-page-sub">按 G 键鸟瞰全书版面与记忆地标</div>
        </div>
      `;
      return;
    }

    slot.pageEl.classList.remove('is-blank-page');
    slot.dogEarBtn.classList.remove('hidden');

    // Dog-ear status
    const isFolded = (meta.dogEars || []).includes(pageObj.pageNum);
    slot.dogEarBtn.classList.toggle('is-folded', isFolded);

    // Running headers & page number
    slot.headerEl.textContent = isSingleMode
      ? `${meta.title}${pageObj.chapterTitle && pageObj.chapterTitle !== meta.title ? ' · ' + pageObj.chapterTitle : ''}`
      : side === 'left'
      ? meta.title
      : pageObj.chapterTitle || meta.title;
    slot.numberEl.textContent = String(pageObj.pageNum);

    // Subtle reading heat indicator on frequently-read pages
    const heat = meta.pageHeat?.[pageObj.pageNum];
    if (heat && heat.seconds >= 15) {
      const mins = heat.seconds >= 60 ? `${Math.round(heat.seconds / 60)} 分钟` : `${heat.seconds} 秒`;
      slot.heatEl.textContent = `常读 · ${mins}`;
    } else {
      slot.heatEl.textContent = '';
    }

    renderMarginNotesForSlot(slot, pageObj, meta, side);

    if (pageObj.type === 'flow') {
      slot.viewportEl.style.width = `${geom.contentW}px`;
      slot.viewportEl.style.height = `${geom.contentH}px`;
      if (isSingleMode) {
        const sym = Math.round((geom.pageWidth - geom.contentW) / 2);
        slot.viewportEl.style.marginLeft = `${sym}px`;
        slot.viewportEl.style.marginRight = `${sym}px`;
      } else {
        slot.viewportEl.style.marginLeft = `${side === 'left' ? geom.padOuter : geom.padInner}px`;
        slot.viewportEl.style.marginRight = `${side === 'left' ? geom.padInner : geom.padOuter}px`;
      }

      const ch = chapters[pageObj.chapterIndex];
      const flowEl = document.createElement('div');
      flowEl.className = 'page-flow';
      applyFlowStyles(flowEl, geom);
      flowEl.innerHTML = ch?.html || '';

      // Apply saved highlights for this chapter
      const chHighlights = (meta.highlights || []).filter((h) => h.chapterIndex === pageObj.chapterIndex);
      applyHighlightsToFlow(flowEl, chHighlights);

      flowEl.style.transform = `translateX(-${pageObj.colIndex * geom.stride}px)`;
      slot.viewportEl.appendChild(flowEl);
    } else if (pageObj.type === 'pdf' && pdfParser) {
      const vpW = pageW - 36;
      const vpH = pageH - 96;
      slot.viewportEl.style.width = `${vpW}px`;
      slot.viewportEl.style.height = `${vpH}px`;
      slot.viewportEl.style.marginLeft = '18px';
      slot.viewportEl.style.marginRight = '18px';

      const wrapper = document.createElement('div');
      wrapper.className = 'pdf-page-wrapper';
      const canvasBox = document.createElement('div');
      canvasBox.className = 'pdf-canvas-box';
      const canvas = document.createElement('canvas');
      canvas.className = 'pdf-page-canvas';
      const textLayer = document.createElement('div');
      textLayer.className = 'pdf-text-layer';

      canvasBox.appendChild(canvas);
      canvasBox.appendChild(textLayer);
      wrapper.appendChild(canvasBox);
      slot.viewportEl.appendChild(wrapper);

      try {
        await pdfParser.renderPageToCanvas(pageObj.pageNum, canvas, vpW, vpH, textLayer);
        if (token !== renderToken) return;

        // Render PDF highlight rectangles
        const pageHls = (meta.highlights || []).filter((h) => h.page === pageObj.pageNum && Array.isArray(h.rects));
        for (const hl of pageHls) {
          const bgVar = `var(--hl-${hl.color || 'yellow'})`;
          for (const r of hl.rects) {
            const box = document.createElement('div');
            box.className = 'pdf-hl-overlay-box';
            box.dataset.hlId = hl.id;
            box.style.left = `${(r.x * 100).toFixed(2)}%`;
            box.style.top = `${(r.y * 100).toFixed(2)}%`;
            box.style.width = `${(r.w * 100).toFixed(2)}%`;
            box.style.height = `${(r.h * 100).toFixed(2)}%`;
            box.style.background = bgVar;
            canvasBox.appendChild(box);
          }
        }
      } catch (err) {
        console.error('[PDF render error]', err);
      }
    }
  }

  async function renderSpread(ctx, flipDirection = null) {
    currentCtx = ctx;
    hidePopovers();
    const token = ++renderToken;

    const { pages, meta, geom, pdfParser, viewMode } = ctx;
    isSingleMode = viewMode === 'single';
    physicalBook.classList.toggle('is-single-mode', isSingleMode);

    intrinsicPageW = pdfParser ? pdfParser.nativePageWidth : geom.pageWidth;
    intrinsicPageH = pdfParser ? pdfParser.nativePageHeight : geom.pageHeight;

    const curPage = Math.max(1, Math.min(pages.length, meta.currentPage || 1));
    if (isSingleMode) {
      currentLeftPage = pages[curPage - 1] || null;
      currentRightPage = null;
    } else {
      const spreadIdx = Math.floor((curPage - 1) / 2);
      currentLeftPage = pages[spreadIdx * 2] || null;
      currentRightPage = pages[spreadIdx * 2 + 1] || null;
    }

    if (flipDirection) playFlipAnimation(flipDirection);

    if (isSingleMode) {
      await renderSingleSlot('left', currentLeftPage, ctx, token);
    } else {
      await Promise.all([
        renderSingleSlot('left', currentLeftPage, ctx, token),
        renderSingleSlot('right', currentRightPage, ctx, token),
      ]);
    }

    if (token === renderToken) {
      updateScale();
    }
  }

  return {
    renderSpread,
    updateScale,
    adjustZoom,
    resetZoom,
    hidePopovers,
    getVisiblePages: () => ({ left: currentLeftPage, right: currentRightPage }),
  };
}
