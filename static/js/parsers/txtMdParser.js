/**
 * TXT / Markdown 电子书解析器
 * - 自动检测 UTF-8 与中文 GB18030/GBK 编码，杜绝中文 TXT 乱码
 * - 智能按章节标题拆分为独立章节（支持「第X章/回/节」「Chapter X」「# 标题」以及无章节超长文本的自动分段）
 * - 使用本地 vendor/marked.min.js 解析 Markdown
 */

const CHAPTER_HEADING_RE =
  /^\s*(第[零一二三四五六七八九十百千万〇0-9]{1,8}[章节回卷部篇集][\s：:、.．-].*|第[零一二三四五六七八九十百千万〇0-9]{1,8}[章节回卷部篇集]\s*$|Chapter\s+[0-9IVXivx]+.*|CHAPTER\s+[0-9IVXivx]+.*|序章.*|序言.*|前言.*|引言.*|楔子.*|后记.*|尾声.*|番外.*)$/;

export function decodeTextBuffer(arrayBuffer) {
  const bytes = new Uint8Array(arrayBuffer);
  // Check UTF-8 BOM
  if (bytes.length >= 3 && bytes[0] === 0xef && bytes[1] === 0xbb && bytes[2] === 0xbf) {
    return new TextDecoder('utf-8').decode(bytes.subarray(3));
  }
  // Check UTF-16LE / BE BOM
  if (bytes.length >= 2 && bytes[0] === 0xff && bytes[1] === 0xfe) {
    return new TextDecoder('utf-16le').decode(bytes.subarray(2));
  }
  if (bytes.length >= 2 && bytes[0] === 0xfe && bytes[1] === 0xff) {
    return new TextDecoder('utf-16be').decode(bytes.subarray(2));
  }
  try {
    return new TextDecoder('utf-8', { fatal: true }).decode(bytes);
  } catch (_) {
    try {
      return new TextDecoder('gb18030').decode(bytes);
    } catch (__) {
      return new TextDecoder('utf-8').decode(bytes);
    }
  }
}

function escapeHtml(str) {
  return str
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

function sanitizeHtml(html) {
  const doc = new DOMParser().parseFromString(html, 'text/html');
  doc.querySelectorAll('script, iframe, object, embed, form').forEach((el) => el.remove());
  doc.querySelectorAll('*').forEach((el) => {
    for (const attr of Array.from(el.attributes)) {
      if (attr.name.toLowerCase().startsWith('on')) {
        el.removeAttribute(attr.name);
      }
    }
  });
  return doc.body.innerHTML;
}

export function parseMarkdownBook(arrayBuffer, fallbackTitle = '未命名笔记') {
  const rawText = decodeTextBuffer(arrayBuffer).replace(/\r\n?/g, '\n');
  const lines = rawText.split('\n');

  // Split by level-1 or level-2 headings (# or ##) while ignoring headings inside code fences
  const sections = [];
  let currentTitle = fallbackTitle;
  let currentLines = [];
  let inCodeFence = false;
  let hasH1 = false;

  for (const line of lines) {
    if (/^\s*```/.test(line)) {
      inCodeFence = !inCodeFence;
    }
    if (!inCodeFence && /^#\s+(.+)$/.test(line)) {
      hasH1 = true;
      break;
    }
  }

  const splitRe = hasH1 ? /^#\s+(.+)$/ : /^#{1,2}\s+(.+)$/;
  inCodeFence = false;

  for (const line of lines) {
    if (/^\s*```/.test(line)) {
      inCodeFence = !inCodeFence;
      currentLines.push(line);
      continue;
    }
    const m = !inCodeFence && line.match(splitRe);
    if (m) {
      if (currentLines.some((l) => l.trim())) {
        sections.push({ title: currentTitle, md: currentLines.join('\n') });
      }
      currentTitle = m[1].trim();
      currentLines = [line];
    } else {
      currentLines.push(line);
    }
  }
  if (currentLines.some((l) => l.trim())) {
    sections.push({ title: currentTitle, md: currentLines.join('\n') });
  }

  if (sections.length === 0) {
    sections.push({ title: fallbackTitle, md: rawText });
  }

  const markedApi = window.marked;
  const chapters = sections.map((sec, idx) => {
    let html;
    if (markedApi && typeof markedApi.parse === 'function') {
      html = markedApi.parse(sec.md, { gfm: true, breaks: false });
    } else {
      html = sec.md
        .split(/\n{2,}/)
        .map((p) => `<p>${escapeHtml(p.trim())}</p>`)
        .join('');
    }
    return {
      id: `md-ch-${idx}`,
      title: sec.title || `第 ${idx + 1} 节`,
      html: sanitizeHtml(html),
    };
  });

  return {
    title: fallbackTitle,
    author: 'Markdown 文档',
    chapters,
    toc: chapters.map((c, idx) => ({ title: c.title, chapterIndex: idx, level: 0 })),
  };
}

export function parseTxtBook(arrayBuffer, fallbackTitle = '未命名文本') {
  const rawText = decodeTextBuffer(arrayBuffer).replace(/\r\n?/g, '\n');
  const lines = rawText.split('\n');

  const rawChapters = [];
  let currentTitle = '正文';
  let currentParas = [];

  for (const rawLine of lines) {
    const trimmed = rawLine.trim();
    if (!trimmed) continue;

    if (trimmed.length <= 42 && CHAPTER_HEADING_RE.test(trimmed)) {
      if (currentParas.length > 0) {
        rawChapters.push({ title: currentTitle, paras: currentParas });
      }
      currentTitle = trimmed;
      currentParas = [];
    } else {
      currentParas.push(trimmed);
    }
  }
  if (currentParas.length > 0 || rawChapters.length === 0) {
    rawChapters.push({ title: currentTitle, paras: currentParas });
  }

  // If a TXT has very few huge chapters (> 6500 chars per chapter), chunk smoothly on paragraph boundaries
  // so multi-column rendering stays ultra-snappy even on 5MB novels!
  const finalChapters = [];
  const MAX_CHUNK_CHARS = 6500;

  for (const ch of rawChapters) {
    let buf = [];
    let charCount = 0;
    let partIdx = 0;

    for (const p of ch.paras) {
      if (charCount > 0 && charCount + p.length > MAX_CHUNK_CHARS) {
        finalChapters.push({
          title: partIdx === 0 ? ch.title : `${ch.title}（续 ${partIdx}）`,
          showHeading: partIdx === 0,
          paras: buf,
        });
        buf = [];
        charCount = 0;
        partIdx += 1;
      }
      buf.push(p);
      charCount += p.length;
    }
    if (buf.length > 0 || finalChapters.length === 0) {
      finalChapters.push({
        title: partIdx === 0 ? ch.title : `${ch.title}（续 ${partIdx}）`,
        showHeading: partIdx === 0,
        paras: buf,
      });
    }
  }

  const chapters = finalChapters.map((ch, idx) => {
    const headingHtml =
      ch.showHeading && ch.title !== '正文'
        ? `<h1>${escapeHtml(ch.title)}</h1>`
        : idx === 0 && ch.title === '正文'
        ? `<h1>${escapeHtml(fallbackTitle)}</h1>`
        : '';
    const bodyHtml = ch.paras.map((p) => `<p>${escapeHtml(p)}</p>`).join('\n');
    return {
      id: `txt-ch-${idx}`,
      title: ch.title === '正文' && idx === 0 ? fallbackTitle : ch.title,
      html: headingHtml + bodyHtml,
    };
  });

  // Build cleaner TOC (skip synthetic continuation chunks unless there were no real chapter headings)
  const realToc = chapters
    .map((c, idx) => ({ title: c.title, chapterIndex: idx, level: 0 }))
    .filter((item) => !item.title.includes('（续 '));

  return {
    title: fallbackTitle,
    author: '纯文本书籍',
    chapters,
    toc: realToc.length > 0 ? realToc : chapters.map((c, idx) => ({ title: c.title, chapterIndex: idx, level: 0 })),
  };
}
