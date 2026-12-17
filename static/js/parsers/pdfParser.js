/**
 * PDF 固定版式解析器（基于本地 vendor/pdf.min.mjs + pdf.worker.min.mjs）
 * - 完整保留 PDF 原本的纸张纵横比与印刷坐标
 * - 提取 PDF 大纲目录（Outline）
 * - 支持高分屏 Canvas 渲染 + 透明可选中文本层（用于划词高亮）+ 缩略图缓存 + 全文检索
 */

import * as pdfjsLib from '../../vendor/pdf.min.mjs';

pdfjsLib.GlobalWorkerOptions.workerSrc = new URL('../../vendor/pdf.worker.min.mjs', import.meta.url).href;

export async function parsePdfBook(arrayBuffer, fallbackTitle = '未命名 PDF') {
  const loadingTask = pdfjsLib.getDocument({
    data: new Uint8Array(arrayBuffer),
    cMapUrl: 'https://cdn.jsdelivr.net/npm/pdfjs-dist@4.8.69/cmaps/',
    cMapPacked: true,
    standardFontDataUrl: 'https://cdn.jsdelivr.net/npm/pdfjs-dist@4.8.69/standard_fonts/',
  });

  const pdfDoc = await loadingTask.promise;
  const numPages = pdfDoc.numPages;

  // Read metadata
  let metaTitle = fallbackTitle;
  let metaAuthor = 'PDF 文档';
  try {
    const info = await pdfDoc.getMetadata();
    if (info?.info?.Title && info.info.Title.trim()) metaTitle = info.info.Title.trim();
    if (info?.info?.Author && info.info.Author.trim()) metaAuthor = info.info.Author.trim();
  } catch (_) {}

  // Determine natural aspect ratio from Page 1
  const firstPage = await pdfDoc.getPage(1);
  const vp1 = firstPage.getViewport({ scale: 1 });
  const ratio = vp1.width / vp1.height;
  const pageHeight = 660;
  const pageWidth = Math.max(420, Math.min(580, Math.round(pageHeight * ratio)));

  // Extract TOC outline
  const toc = [];
  try {
    const outline = await pdfDoc.getOutline();
    if (outline && outline.length > 0) {
      async function resolveDestPage(dest) {
        try {
          let destArray = dest;
          if (typeof dest === 'string') {
            destArray = await pdfDoc.getDestination(dest);
          }
          if (Array.isArray(destArray) && destArray[0]) {
            const pageIdx = await pdfDoc.getPageIndex(destArray[0]);
            return pageIdx + 1;
          }
        } catch (_) {}
        return null;
      }

      async function walkOutline(items, level) {
        for (const item of items) {
          const p = item.dest ? await resolveDestPage(item.dest) : null;
          if (item.title && p) {
            toc.push({ title: item.title.trim(), page: p, level });
          }
          if (item.items && item.items.length > 0) {
            await walkOutline(item.items, level + 1);
          }
        }
      }
      await walkOutline(outline, 0);
    }
  } catch (_) {}

  // Map chapter title per page from outline
  const sortedToc = [...toc].sort((a, b) => a.page - b.page);
  function getChapterTitleForPage(pageNum) {
    let label = metaTitle;
    for (const item of sortedToc) {
      if (item.page <= pageNum) label = item.title;
      else break;
    }
    return label;
  }

  const pages = [];
  for (let i = 1; i <= numPages; i++) {
    pages.push({
      pageNum: i,
      type: 'pdf',
      pdfPageNumber: i,
      chapterTitle: getChapterTitleForPage(i),
      heading: '',
      snippet: `第 ${i} 页 · PDF 固定版面`,
      searchText: '',
      hasImage: false,
      silhouette: null,
    });
  }

  const thumbCache = new Map();
  const textCache = new Map();

  async function renderPageToCanvas(pageNum, canvas, targetW, targetH, textLayerEl = null) {
    const page = await pdfDoc.getPage(pageNum);
    const baseVp = page.getViewport({ scale: 1 });
    const fitScale = Math.min(targetW / baseVp.width, targetH / baseVp.height);
    const dpr = Math.min(window.devicePixelRatio || 1, 2.5);
    const renderScale = fitScale * dpr * 1.8;

    const renderVp = page.getViewport({ scale: renderScale });
    const cssW = Math.round(baseVp.width * fitScale);
    const cssH = Math.round(baseVp.height * fitScale);

    canvas.width = Math.round(renderVp.width);
    canvas.height = Math.round(renderVp.height);
    canvas.style.width = `${cssW}px`;
    canvas.style.height = `${cssH}px`;

    const ctx = canvas.getContext('2d');
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(0, 0, canvas.width, canvas.height);

    const renderTask = page.render({ canvasContext: ctx, viewport: renderVp });
    await renderTask.promise;

    // Render lightweight selectable text layer over canvas
    if (textLayerEl) {
      textLayerEl.innerHTML = '';
      textLayerEl.style.width = `${cssW}px`;
      textLayerEl.style.height = `${cssH}px`;
      try {
        const textContent = await getPageTextContent(pageNum, page);
        const cssVp = page.getViewport({ scale: fitScale });
        const frag = document.createDocumentFragment();
        for (const item of textContent.items) {
          if (!item.str || !item.str.trim()) continue;
          const tx = pdfjsLib.Util.transform(cssVp.transform, item.transform);
          const fontHeight = Math.hypot(tx[2], tx[3]) || Math.abs(tx[0]) || 10;
          const left = tx[4];
          const top = tx[5] - fontHeight * 0.85;
          const span = document.createElement('span');
          span.textContent = item.str;
          span.style.left = `${left}px`;
          span.style.top = `${top}px`;
          span.style.fontSize = `${fontHeight}px`;
          if (item.width > 0) {
            span.style.width = `${item.width * fitScale}px`;
          }
          frag.appendChild(span);
        }
        textLayerEl.appendChild(frag);
      } catch (err) {
        console.warn('[PDF] text layer skipped:', err);
      }
    }

    return { cssW, cssH };
  }

  async function getPageTextContent(pageNum, existingPage = null) {
    if (textCache.has(pageNum)) return textCache.get(pageNum);
    const page = existingPage || (await pdfDoc.getPage(pageNum));
    const tc = await page.getTextContent();
    textCache.set(pageNum, tc);
    const joined = tc.items.map((it) => it.str).join(' ').replace(/\s+/g, ' ').trim();
    if (pages[pageNum - 1]) {
      pages[pageNum - 1].searchText = joined;
      if (joined) pages[pageNum - 1].snippet = joined.slice(0, 120);
    }
    return tc;
  }

  async function renderThumbnail(pageNum, maxWidth = 140) {
    if (thumbCache.has(pageNum)) return thumbCache.get(pageNum);
    const page = await pdfDoc.getPage(pageNum);
    const vp1Local = page.getViewport({ scale: 1 });
    const scale = maxWidth / vp1Local.width;
    const vp = page.getViewport({ scale });
    const canvas = document.createElement('canvas');
    canvas.width = Math.round(vp.width);
    canvas.height = Math.round(vp.height);
    const ctx = canvas.getContext('2d');
    ctx.fillStyle = '#fffdf8';
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    await page.render({ canvasContext: ctx, viewport: vp }).promise;
    const dataUrl = canvas.toDataURL('image/jpeg', 0.72);
    thumbCache.set(pageNum, dataUrl);
    return dataUrl;
  }

  async function ensureAllTextIndexed(onProgress) {
    for (let i = 1; i <= numPages; i++) {
      if (!textCache.has(i)) {
        await getPageTextContent(i);
        if (onProgress && i % 5 === 0) onProgress(i, numPages);
      }
    }
  }

  return {
    isPdf: true,
    title: metaTitle,
    author: metaAuthor,
    pdfDoc,
    numPages,
    nativePageWidth: pageWidth,
    nativePageHeight: pageHeight,
    pages,
    toc: toc.length > 0 ? toc : [{ title: '第 1 页', page: 1, level: 0 }],
    renderPageToCanvas,
    renderThumbnail,
    getPageTextContent,
    ensureAllTextIndexed,
    cleanup: () => {
      try {
        pdfDoc.destroy();
      } catch (_) {}
    },
  };
}
