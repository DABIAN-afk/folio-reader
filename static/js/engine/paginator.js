/**
 * 固定虚拟纸张排版引擎（Fixed-Paper Virtual Typesetting Engine）
 *
 * 核心设计思想：
 * 1. 将流式电子书（EPUB / TXT / Markdown）按照固定的物理纸张开本、页边距、字号与行距
 *    一次性定版分页，每一页（Page N）对应固定的列偏移与页面空间坐标。
 * 2. 窗口缩放时整本摊开书本按比例缩放（CSS transform: scale），绝不重新折行，
 *    从根源上保护大脑对「左页上方/右页下半区」的空间记忆。
 * 3. 在定版排版的同一趟测量中，为全书每一页提取轻量级「版面视觉轮廓（Silhouette）」，
 *    直接驱动「拇指快翻预览」与「全书版面鸟瞰墙」，实现毫秒级视觉回找。
 */

export const PAGE_PRESETS = {
  pocket: {
    id: 'pocket',
    label: '口袋本',
    desc: '紧凑便携 · 适合轻读',
    pageWidth: 440,
    pageHeight: 616,
    padTop: 46,
    padBottom: 42,
    padInner: 38,
    padOuter: 34,
  },
  classic: {
    id: 'classic',
    label: '经典 32 开',
    desc: '原生 1:1 清晰比例（推荐）',
    pageWidth: 480,
    pageHeight: 660,
    padTop: 48,
    padBottom: 44,
    padInner: 42,
    padOuter: 36,
  },
  large: {
    id: 'large',
    label: '大 16 开',
    desc: '宽阔版心 · 适合教材与图文',
    pageWidth: 540,
    pageHeight: 730,
    padTop: 54,
    padBottom: 48,
    padInner: 46,
    padOuter: 40,
  },
};

export const FONT_FAMILIES = {
  yahei: {
    id: 'yahei',
    label: '雅黑清读',
    desc: '微软雅黑 · 微信读书风',
    css: '"Microsoft YaHei", "PingFang SC", "Noto Sans SC", system-ui, -apple-system, sans-serif',
    letterSpacing: '0.035em',
  },
  sans: {
    id: 'sans',
    label: '思源黑体',
    desc: 'Noto Sans · 现代俐落',
    css: '"Noto Sans SC", "PingFang SC", "Microsoft YaHei", system-ui, sans-serif',
    letterSpacing: '0.025em',
  },
  kaiti: {
    id: 'kaiti',
    label: '温润楷体',
    desc: '楷体 · 纸书手写韵味',
    css: '"LXGW WenKai", "Kaiti SC", "STKaiti", "KaiTi", Georgia, serif',
    letterSpacing: '0.02em',
  },
  fangsong: {
    id: 'fangsong',
    label: '古韵仿宋',
    desc: '仿宋 · 传统出版质感',
    css: '"STFangsong", "FangSong", "Noto Serif SC", Georgia, serif',
    letterSpacing: '0.02em',
  },
};

export const COLUMN_GAP = 40;

export function computePageGeometry(layout = {}) {
  const preset = PAGE_PRESETS[layout.preset] || PAGE_PRESETS.classic;
  const pageWidth = layout.pageWidth || preset.pageWidth;
  const pageHeight = layout.pageHeight || preset.pageHeight;
  const padTop = preset.padTop;
  const padBottom = preset.padBottom;
  const padInner = preset.padInner;
  const padOuter = preset.padOuter;
  const contentW = pageWidth - padInner - padOuter;
  const contentH = pageHeight - padTop - padBottom;
  const stride = contentW + COLUMN_GAP;
  const fontSize = Number(layout.fontSize) || 16;
  const lineHeight = Number(layout.lineHeight) || 1.85;
  const fontObj = FONT_FAMILIES[layout.fontFamily] || FONT_FAMILIES.yahei;

  return {
    preset: preset.id,
    pageWidth,
    pageHeight,
    padTop,
    padBottom,
    padInner,
    padOuter,
    contentW,
    contentH,
    columnGap: COLUMN_GAP,
    stride,
    fontSize,
    lineHeight,
    fontFamily: fontObj.id,
    fontCss: fontObj.css,
    letterSpacing: fontObj.letterSpacing || '0.02em',
  };
}

export function applyFlowStyles(flowEl, geom) {
  flowEl.style.width = `${geom.contentW}px`;
  flowEl.style.height = `${geom.contentH}px`;
  flowEl.style.columnWidth = `${geom.contentW}px`;
  flowEl.style.columnGap = `${geom.columnGap}px`;
  flowEl.style.columnFill = 'auto';
  flowEl.style.fontSize = `${geom.fontSize}px`;
  flowEl.style.lineHeight = String(geom.lineHeight);
  flowEl.style.fontFamily = geom.fontCss;
  flowEl.style.letterSpacing = geom.letterSpacing || '0.02em';
}

function waitForImages(container) {
  const imgs = Array.from(container.querySelectorAll('img'));
  if (imgs.length === 0) return Promise.resolve();
  return Promise.all(
    imgs.map(
      (img) =>
        new Promise((resolve) => {
          if (img.complete && img.naturalHeight > 0) return resolve();
          const timer = setTimeout(resolve, 1800);
          const done = () => {
            clearTimeout(timer);
            resolve();
          };
          img.addEventListener('load', done, { once: true });
          img.addEventListener('error', done, { once: true });
        })
    )
  );
}

function isLeafBlock(el) {
  const tag = el.tagName.toLowerCase();
  if (['h1', 'h2', 'h3', 'h4', 'h5', 'h6', 'p', 'blockquote', 'li', 'pre', 'img', 'svg', 'figure', 'table', 'hr'].includes(tag)) {
    return true;
  }
  if (tag === 'div') {
    const hasBlockChild = el.querySelector('p, div, h1, h2, h3, h4, blockquote, ul, ol, figure, table, pre');
    if (!hasBlockChild && (el.textContent || '').trim().length > 0) return true;
  }
  return false;
}

function classifyElement(el) {
  const tag = el.tagName.toLowerCase();
  if (/^h[1-6]$/.test(tag)) return 'h';
  if (tag === 'img' || tag === 'svg' || tag === 'figure') return 'i';
  if (tag === 'blockquote' || tag === 'pre' || tag === 'table') return 'q';
  return 'p';
}

/**
 * 将章节数组按固定纸张几何参数精确分页，并生成每页的视觉轮廓与全文索引
 */
export async function paginateChapters(chapters, layout, onProgress = null) {
  if (document.fonts && document.fonts.ready) {
    try {
      await Promise.race([document.fonts.ready, new Promise((r) => setTimeout(r, 800))]);
    } catch (_) {}
  }

  const geom = computePageGeometry(layout);

  // Create isolated hidden measurement stage matching real paper flow exactly
  const stage = document.createElement('div');
  stage.className = 'folio-measure-stage';
  stage.style.cssText =
    'position:fixed;left:-120000px;top:0;visibility:hidden;pointer-events:none;z-index:-1;';
  const flowEl = document.createElement('div');
  flowEl.className = 'page-flow';
  applyFlowStyles(flowEl, geom);
  stage.appendChild(flowEl);
  document.body.appendChild(stage);

  const pages = [];
  const chapterStartPages = [];

  try {
    for (let chIdx = 0; chIdx < chapters.length; chIdx++) {
      const ch = chapters[chIdx];
      chapterStartPages.push(pages.length + 1);

      flowEl.innerHTML = ch.html || '<p>&nbsp;</p>';
      await waitForImages(flowEl);

      // Force layout reflow
      const baseRect = flowEl.getBoundingClientRect();
      const baseLeft = baseRect.left;
      const baseTop = baseRect.top;

      const blocks = Array.from(flowEl.querySelectorAll('*')).filter(isLeafBlock);
      const colData = new Map();

      function ensureCol(colIdx) {
        if (!colData.has(colIdx)) {
          colData.set(colIdx, {
            silhouette: [],
            texts: [],
            heading: '',
            hasImage: false,
          });
        }
        return colData.get(colIdx);
      }

      let maxCol = 0;

      for (const el of blocks) {
        // Avoid duplicating inner img/svg inside already-captured figure
        if ((el.tagName === 'IMG' || el.tagName === 'svg') && el.closest('figure')) {
          continue;
        }
        const kind = classifyElement(el);
        const rects = Array.from(el.getClientRects()).filter((r) => r.width > 1 && r.height > 1);
        if (rects.length === 0) continue;

        const blockText = (el.textContent || '').replace(/\s+/g, ' ').trim();
        const totalHeight = rects.reduce((acc, r) => acc + r.height, 0) || 1;
        let consumedChars = 0;

        for (let rIdx = 0; rIdx < rects.length; rIdx++) {
          const r = rects[rIdx];
          const relCenterX = r.left - baseLeft + Math.min(r.width * 0.5, geom.contentW * 0.5);
          if (relCenterX < -10) continue;
          const colIdx = Math.max(0, Math.floor((r.left - baseLeft + 4) / geom.stride));
          if (colIdx > maxCol) maxCol = colIdx;

          const col = ensureCol(colIdx);
          const colOriginX = baseLeft + colIdx * geom.stride;
          const nx = Math.max(0, Math.min(0.95, (r.left - colOriginX) / geom.contentW));
          const ny = Math.max(0, Math.min(0.98, (r.top - baseTop) / geom.contentH));
          const nw = Math.max(0.06, Math.min(1 - nx, r.width / geom.contentW));
          const nh = Math.max(0.014, Math.min(1 - ny, r.height / geom.contentH));

          if (kind === 'i') {
            col.hasImage = true;
            col.silhouette.push({ x: nx, y: ny, w: nw, h: Math.max(nh, 0.08), t: 'i' });
          } else if (kind === 'h') {
            if (!col.heading && blockText) col.heading = blockText.slice(0, 48);
            col.silhouette.push({ x: nx, y: ny, w: Math.min(nw, 0.82), h: Math.min(Math.max(nh, 0.025), 0.06), t: 'h' });
          } else if (kind === 'q') {
            col.silhouette.push({ x: nx, y: ny, w: nw, h: nh, t: 'q' });
          } else {
            // Break tall paragraph rects into clean horizontal miniature lines for lifelike thumbnails
            const estLines = Math.max(1, Math.min(20, Math.round(r.height / (geom.fontSize * geom.lineHeight))));
            const lineStep = nh / estLines;
            for (let l = 0; l < estLines; l++) {
              const isLastLine = rIdx === rects.length - 1 && l === estLines - 1;
              const isFirstLine = rIdx === 0 && l === 0;
              const lx = isFirstLine ? Math.min(nx + 0.06, 0.25) : nx;
              const lw = isLastLine ? Math.max(0.28, (nw - (lx - nx)) * 0.65) : Math.max(0.2, nw - (lx - nx));
              col.silhouette.push({
                x: Number(lx.toFixed(3)),
                y: Number((ny + l * lineStep).toFixed(3)),
                w: Number(Math.min(1 - lx, lw).toFixed(3)),
                h: Number(Math.max(0.011, lineStep * 0.48).toFixed(3)),
                t: 'p',
              });
            }
          }

          // Distribute block text proportionally across columns for accurate per-page search & preview
          if (blockText) {
            const share =
              rIdx === rects.length - 1
                ? blockText.length - consumedChars
                : Math.round((r.height / totalHeight) * blockText.length);
            const slice = blockText.slice(consumedChars, consumedChars + Math.max(0, share)).trim();
            consumedChars += Math.max(0, share);
            if (slice) col.texts.push(slice);
          }
        }
      }

      // Safety fallback using scrollWidth in case chapter had loose text without block tags
      if (blocks.length === 0) {
        const sw = flowEl.scrollWidth;
        maxCol = Math.max(0, Math.floor((sw + geom.columnGap - 4) / geom.stride) - 1);
      }

      const colCount = Math.max(1, maxCol + 1);
      for (let c = 0; c < colCount; c++) {
        const info = colData.get(c) || { silhouette: [], texts: [], heading: '', hasImage: false };
        const fullText = info.texts.join(' ');
        pages.push({
          pageNum: pages.length + 1,
          type: 'flow',
          chapterIndex: chIdx,
          colIndex: c,
          chapterTitle: ch.title,
          heading: info.heading,
          snippet: fullText.slice(0, 120) || (info.hasImage ? '[插图页]' : ch.title),
          searchText: fullText,
          hasImage: info.hasImage,
          // Cap silhouette rects per page to keep overview wall silky 60fps
          silhouette: info.silhouette.slice(0, 48),
        });
      }

      if (onProgress && (chIdx % 4 === 0 || chIdx === chapters.length - 1)) {
        onProgress(chIdx + 1, chapters.length, pages.length);
        await new Promise((r) => setTimeout(r, 0));
      }
    }
  } finally {
    stage.remove();
  }

  return { geom, pages, chapterStartPages };
}
