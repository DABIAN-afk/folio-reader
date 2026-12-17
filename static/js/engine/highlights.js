/**
 * 文本高亮与空间坐标锚定引擎
 * - 基于章节纯文本字符偏移（start, end）存储高亮，跨重排与跨重启依然准确贴合原句
 * - 计算每条高亮在其所在固定页面内的精确纵坐标（yRatio），用于书口色痕投影与页边批注对齐
 */

export const HIGHLIGHT_COLORS = {
  yellow: { id: 'yellow', label: '琥珀黄', hex: '#f4c842', edgeHex: '#d99e16' },
  pink: { id: 'pink', label: '樱花粉', hex: '#f49ca8', edgeHex: '#d9576f' },
  mint: { id: 'mint', label: '薄荷绿', hex: '#7dd3a8', edgeHex: '#3c9b72' },
  blue: { id: 'blue', label: '雾霾蓝', hex: '#88bff2', edgeHex: '#4384c7' },
};

export const TAB_COLORS = {
  coral: { id: 'coral', label: '珊瑚红', bg: '#d96b52', text: '#fffaf5' },
  amber: { id: 'amber', label: '琥珀黄', bg: '#d49a34', text: '#fffdf7' },
  sage: { id: 'sage', label: '鼠尾草绿', bg: '#55826d', text: '#f6fbf8' },
  indigo: { id: 'indigo', label: '黛蓝', bg: '#4b6b94', text: '#f5f8fc' },
  plum: { id: 'plum', label: '暮紫', bg: '#845b87', text: '#fbf6fc' },
};

/**
 * 将用户在 .page-flow 内的 DOM Range 转换为相对该章节纯文本的 [start, end] 字符偏移
 */
export function getSelectionOffsetsInFlow(flowEl, range) {
  if (!flowEl || !range || range.collapsed) return null;
  if (!flowEl.contains(range.startContainer) || !flowEl.contains(range.endContainer)) {
    return null;
  }

  const walker = document.createTreeWalker(flowEl, NodeFilter.SHOW_TEXT, null);
  let offset = 0;
  let start = -1;
  let end = -1;
  let node;

  while ((node = walker.nextNode())) {
    const len = node.nodeValue ? node.nodeValue.length : 0;
    if (node === range.startContainer) {
      start = offset + range.startOffset;
    }
    if (node === range.endContainer) {
      end = offset + range.endOffset;
      break;
    }
    offset += len;
  }

  // Fallback when start/end container is an Element node rather than Text node
  if (start < 0 || end < 0) {
    try {
      const preRange = document.createRange();
      preRange.selectNodeContents(flowEl);
      preRange.setEnd(range.startContainer, range.startOffset);
      start = preRange.toString().length;
      end = start + range.toString().length;
    } catch (_) {
      return null;
    }
  }

  if (end <= start) return null;
  const text = range.toString().trim();
  if (!text) return null;

  return { start, end, text };
}

/**
 * 将某个章节的所有高亮安全包裹到 .page-flow DOM 中（支持跨行内元素 <em>/<strong> 等）
 */
export function applyHighlightsToFlow(flowEl, chapterHighlights) {
  if (!flowEl || !chapterHighlights || chapterHighlights.length === 0) return;

  const sorted = [...chapterHighlights]
    .filter((h) => typeof h.start === 'number' && typeof h.end === 'number' && h.end > h.start)
    .sort((a, b) => a.start - b.start);

  if (sorted.length === 0) return;

  // Snapshot text nodes + offsets first so DOM mutations don't disturb traversal
  const textNodes = [];
  const walker = document.createTreeWalker(flowEl, NodeFilter.SHOW_TEXT, null);
  let cursor = 0;
  let n;
  while ((n = walker.nextNode())) {
    const len = n.nodeValue ? n.nodeValue.length : 0;
    if (len > 0) {
      textNodes.push({ node: n, start: cursor, end: cursor + len });
      cursor += len;
    }
  }

  // Apply from back to front so earlier text node offsets stay valid when splitting nodes
  for (let hIdx = sorted.length - 1; hIdx >= 0; hIdx--) {
    const hl = sorted[hIdx];
    const colorClass = HIGHLIGHT_COLORS[hl.color] ? `hl-${hl.color}` : 'hl-yellow';

    for (let tIdx = textNodes.length - 1; tIdx >= 0; tIdx--) {
      const seg = textNodes[tIdx];
      if (seg.end <= hl.start || seg.start >= hl.end) continue;
      if (!seg.node.parentNode) continue;
      if (seg.node.parentNode.closest && seg.node.parentNode.closest('mark.folio-hl')) continue;

      const localStart = Math.max(0, hl.start - seg.start);
      const localEnd = Math.min(seg.end - seg.start, hl.end - seg.start);
      if (localEnd <= localStart) continue;

      try {
        let targetNode = seg.node;
        if (localEnd < targetNode.nodeValue.length) {
          targetNode.splitText(localEnd);
        }
        if (localStart > 0) {
          targetNode = targetNode.splitText(localStart);
        }
        const mark = document.createElement('mark');
        mark.className = `folio-hl ${colorClass}`;
        mark.dataset.hlId = hl.id;
        targetNode.parentNode.insertBefore(mark, targetNode);
        mark.appendChild(targetNode);
      } catch (_) {}
    }
  }
}

/**
 * 重新定位流式书籍高亮在当前固定版式下的精确页码与纵坐标 yRatio（用于重排后或加载样本书后自动对齐）
 */
export function syncHighlightsLayoutPositions(chapters, highlights, geom, chapterStartPages) {
  if (!highlights || highlights.length === 0) return false;
  const byChapter = new Map();
  for (const hl of highlights) {
    if (typeof hl.chapterIndex !== 'number') continue;
    if (!byChapter.has(hl.chapterIndex)) byChapter.set(hl.chapterIndex, []);
    byChapter.get(hl.chapterIndex).push(hl);
  }
  if (byChapter.size === 0) return false;

  const stage = document.createElement('div');
  stage.style.cssText =
    'position:fixed;left:-120000px;top:0;visibility:hidden;pointer-events:none;z-index:-1;';
  const flowEl = document.createElement('div');
  flowEl.className = 'page-flow';
  flowEl.style.width = `${geom.contentW}px`;
  flowEl.style.height = `${geom.contentH}px`;
  flowEl.style.columnWidth = `${geom.contentW}px`;
  flowEl.style.columnGap = `${geom.columnGap}px`;
  flowEl.style.columnFill = 'auto';
  flowEl.style.fontSize = `${geom.fontSize}px`;
  flowEl.style.lineHeight = String(geom.lineHeight);
  flowEl.style.fontFamily = geom.fontCss;
  flowEl.style.letterSpacing = geom.letterSpacing || '0.02em';
  stage.appendChild(flowEl);
  document.body.appendChild(stage);

  let updated = false;
  try {
    for (const [chIdx, list] of byChapter.entries()) {
      const ch = chapters[chIdx];
      if (!ch) continue;
      flowEl.innerHTML = ch.html || '';

      // If a demo/migrated highlight has text match, refine start/end if needed
      const fullText = flowEl.textContent || '';
      for (const hl of list) {
        if (hl.text && fullText.slice(hl.start, hl.end) !== hl.text) {
          const found = fullText.indexOf(hl.text);
          if (found >= 0) {
            hl.start = found;
            hl.end = found + hl.text.length;
            updated = true;
          }
        }
      }

      applyHighlightsToFlow(flowEl, list);
      const baseRect = flowEl.getBoundingClientRect();
      const basePage = chapterStartPages[chIdx] || 1;

      for (const hl of list) {
        const mark = flowEl.querySelector(`mark.folio-hl[data-hl-id="${CSS.escape(hl.id)}"]`);
        if (!mark) continue;
        const r = mark.getClientRects()[0] || mark.getBoundingClientRect();
        if (!r || r.width === 0) continue;
        const colIdx = Math.max(0, Math.floor((r.left - baseRect.left + 4) / geom.stride));
        const newPage = basePage + colIdx;
        const newY = Math.max(0.04, Math.min(0.95, (r.top - baseRect.top) / geom.contentH));
        if (hl.page !== newPage || Math.abs((hl.yRatio || 0) - newY) > 0.02) {
          hl.page = newPage;
          hl.yRatio = Number(newY.toFixed(3));
          updated = true;
        }
      }
    }
  } finally {
    stage.remove();
  }
  return updated;
}
