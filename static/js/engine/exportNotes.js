/**
 * 一键导出阅读笔记为 Markdown（完美兼容 Obsidian / 思源笔记 / Notion）
 * 完整保留每条高亮、批注、折角与索引贴的精确固定页码与左右页空间坐标。
 */

import { HIGHLIGHT_COLORS, TAB_COLORS } from './highlights.js';

function sideText(pageNum) {
  return pageNum % 2 === 1 ? '左页' : '右页';
}

function formatDateTime(date = new Date()) {
  const pad = (n) => String(n).padStart(2, '0');
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())} ${pad(date.getHours())}:${pad(date.getMinutes())}`;
}

function sanitizeFilename(name = 'book') {
  return name.replace(/[\\/:*?"<>|]+/g, '_').trim().slice(0, 60) || 'reading-notes';
}

export function buildNotesMarkdown(bookCtx) {
  const { meta, pages } = bookCtx;
  const totalPages = pages.length;
  const curPage = meta.currentPage || 1;
  const pct = totalPages > 0 ? Math.min(100, Math.round((curPage / totalPages) * 100)) : 0;

  const tabs = [...(meta.stickyTabs || [])].sort((a, b) => a.page - b.page);
  const dogEars = [...(meta.dogEars || [])].sort((a, b) => a - b);
  const highlights = [...(meta.highlights || [])].sort((a, b) => (a.page || 0) - (b.page || 0));
  const marginNotes = [...(meta.marginNotes || [])].sort((a, b) => (a.page || 0) - (b.page || 0));

  const notesByHl = new Map();
  const standaloneNotes = [];
  for (const n of marginNotes) {
    if (n.highlightId) notesByHl.set(n.highlightId, n);
    else standaloneNotes.push(n);
  }

  const lines = [];
  lines.push('---');
  lines.push(`title: "${(meta.title || '').replace(/"/g, '\\"')}"`);
  lines.push(`author: "${(meta.author || '未知作者').replace(/"/g, '\\"')}"`);
  lines.push(`format: "${(meta.format || '').toUpperCase()}"`);
  lines.push(`progress: "第 ${curPage} / ${totalPages} 页 (${pct}%)"`);
  lines.push(`exported_at: "${formatDateTime()}"`);
  lines.push(`source: "纸页 · Folio"`);
  lines.push('---');
  lines.push('');
  lines.push(`# 《${meta.title}》阅读记忆与批注`);
  lines.push('');
  lines.push(
    `> 作者：${meta.author || '未知作者'}　|　阅读进度：第 **${curPage} / ${totalPages}** 页（${pct}%）　|　导出时间：${formatDateTime()}`
  );
  lines.push(
    `> 空间地标统计：**${highlights.length}** 处荧光笔高亮 · **${marginNotes.length}** 条页边批注 · **${tabs.length}** 张彩色索引贴 · **${dogEars.length}** 处折角`
  );
  lines.push('');

  // 1. Sticky Tabs
  if (tabs.length > 0) {
    lines.push('## 🏷 彩色边缘索引贴');
    lines.push('');
    lines.push('| 页码与方位 | 标签 | 颜色 | 所在章节 |');
    lines.push('| --- | --- | --- | --- |');
    for (const tab of tabs) {
      const colorName = TAB_COLORS[tab.color]?.label || tab.color || '珊瑚红';
      const ch = pages[tab.page - 1]?.chapterTitle || '';
      lines.push(`| 第 ${tab.page} 页（${sideText(tab.page)}） | **${tab.label}** | ${colorName} | ${ch} |`);
    }
    lines.push('');
  }

  // 2. Dog-Ears
  if (dogEars.length > 0) {
    lines.push('## 🔖 折角书签页');
    lines.push('');
    for (const p of dogEars) {
      const pageObj = pages[p - 1];
      const ch = pageObj?.chapterTitle ? ` · ${pageObj.chapterTitle}` : '';
      const snippet = (pageObj?.snippet || '').replace(/\s+/g, ' ').trim();
      lines.push(`- **第 ${p} 页（${sideText(p)}）**${ch}${snippet ? `：${snippet}` : ''}`);
    }
    lines.push('');
  }

  // 3. Highlights & Linked Margin Notes (grouped by chapter)
  if (highlights.length > 0) {
    lines.push('## 🖍 荧光笔高亮与页边批注');
    lines.push('');
    let lastChapter = null;
    for (const hl of highlights) {
      const p = hl.page || 1;
      const chTitle = pages[p - 1]?.chapterTitle || '正文摘录';
      if (chTitle !== lastChapter) {
        lines.push(`### ${chTitle}`);
        lines.push('');
        lastChapter = chTitle;
      }
      const colorName = HIGHLIGHT_COLORS[hl.color]?.label || '琥珀黄';
      const quote = (hl.text || '').replace(/\n+/g, '\n> ');
      lines.push(`> ${quote}`);
      lines.push(`> — *第 ${p} 页（${sideText(p)}） · ${colorName}*`);
      const linked = notesByHl.get(hl.id);
      if (linked && linked.text) {
        lines.push('');
        lines.push(`- **✍ 页边批注**：${linked.text.replace(/\n+/g, ' ')}`);
      }
      lines.push('');
    }
  }

  // 4. Standalone Margin Notes
  if (standaloneNotes.length > 0) {
    lines.push('## ✍ 独立页边批注');
    lines.push('');
    for (const n of standaloneNotes) {
      const p = n.page || 1;
      const ch = pages[p - 1]?.chapterTitle || '';
      lines.push(`- **第 ${p} 页（${sideText(p)}）**${ch ? ` · ${ch}` : ''}：${n.text.replace(/\n+/g, ' ')}`);
    }
    lines.push('');
  }

  // 5. Reading Heat Top 5
  const hotPages = Object.entries(meta.pageHeat || {})
    .map(([p, info]) => ({ page: Number(p), seconds: info?.seconds || 0, visits: info?.visits || 0 }))
    .filter((item) => item.seconds >= 15)
    .sort((a, b) => b.seconds - a.seconds)
    .slice(0, 5);

  if (hotPages.length > 0) {
    lines.push('## 🔥 常翻热点页（停留最久）');
    lines.push('');
    for (const item of hotPages) {
      const mins = item.seconds >= 60 ? `${(item.seconds / 60).toFixed(1)} 分钟` : `${item.seconds} 秒`;
      const ch = pages[item.page - 1]?.chapterTitle || '';
      lines.push(`- **第 ${item.page} 页（${sideText(item.page)}）** · ${ch}（累计停留 ${mins}，回看 ${item.visits} 次）`);
    }
    lines.push('');
  }

  if (tabs.length === 0 && dogEars.length === 0 && highlights.length === 0 && standaloneNotes.length === 0) {
    lines.push('*本书目前尚未添加高亮、折角、贴签或页边批注。*');
    lines.push('');
  }

  return lines.join('\n');
}

export function downloadBookNotesMarkdown(bookCtx) {
  const md = buildNotesMarkdown(bookCtx);
  const filename = `${sanitizeFilename(bookCtx.meta?.title || '书籍')}-阅读笔记.md`;
  const blob = new Blob([md], { type: 'text/markdown;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
  return filename;
}
