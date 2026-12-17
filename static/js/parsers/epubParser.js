/**
 * EPUB 2 / EPUB 3 完整解析器（基于本地 vendor/jszip.min.js）
 * - 解析 container.xml → OPF (metadata / manifest / spine)
 * - 支持 EPUB 2 (toc.ncx) 与 EPUB 3 (nav.xhtml) 目录提取
 * - 将书内图片（<img> 及 SVG <image>）转换为本地 Blob URL，离线清晰显示
 * - 净化干扰排版的脚本与绝对定位样式，保留段落、标题、引文、列表、表格和插图
 */

function resolveZipPath(baseDir, relPath) {
  if (!relPath) return '';
  const cleanRel = relPath.split('#')[0].split('?')[0];
  let decoded;
  try {
    decoded = decodeURIComponent(cleanRel);
  } catch (_) {
    decoded = cleanRel;
  }
  const combined = (baseDir ? baseDir + '/' : '') + decoded;
  const parts = combined.split('/');
  const resolved = [];
  for (const p of parts) {
    if (!p || p === '.') continue;
    if (p === '..') resolved.pop();
    else resolved.push(p);
  }
  return resolved.join('/');
}

function getDirName(path) {
  const idx = path.lastIndexOf('/');
  return idx >= 0 ? path.slice(0, idx) : '';
}

function findZipFile(zip, path) {
  if (!path) return null;
  let f = zip.file(path);
  if (f) return f;
  // Case-insensitive fallback
  const lower = path.toLowerCase();
  for (const key of Object.keys(zip.files)) {
    if (key.toLowerCase() === lower) return zip.files[key];
  }
  return null;
}

function guessImageMime(path) {
  const ext = (path.split('.').pop() || '').toLowerCase();
  const map = {
    jpg: 'image/jpeg',
    jpeg: 'image/jpeg',
    png: 'image/png',
    gif: 'image/gif',
    webp: 'image/webp',
    svg: 'image/svg+xml',
    bmp: 'image/bmp',
  };
  return map[ext] || 'image/png';
}

export async function parseEpubBook(arrayBuffer, fallbackTitle = '未命名 EPUB') {
  if (!window.JSZip) {
    throw new Error('JSZip 尚未加载，无法解析 EPUB 文件');
  }
  const zip = await window.JSZip.loadAsync(arrayBuffer);
  const blobUrls = [];

  // 1. Locate OPF via META-INF/container.xml
  let opfPath = '';
  const containerFile = findZipFile(zip, 'META-INF/container.xml');
  if (containerFile) {
    const containerXml = await containerFile.async('string');
    const doc = new DOMParser().parseFromString(containerXml, 'application/xml');
    const rootfile = doc.querySelector('rootfile');
    if (rootfile) opfPath = rootfile.getAttribute('full-path') || '';
  }
  if (!opfPath) {
    opfPath = Object.keys(zip.files).find((k) => k.toLowerCase().endsWith('.opf')) || '';
  }
  if (!opfPath) {
    throw new Error('无法在 EPUB 中找到 OPF 元数据文件');
  }

  const opfFile = findZipFile(zip, opfPath);
  if (!opfFile) throw new Error(`找不到 OPF 文件: ${opfPath}`);
  const opfDir = getDirName(opfPath);
  const opfXml = await opfFile.async('string');
  const opfDoc = new DOMParser().parseFromString(opfXml, 'application/xml');

  // 2. Extract metadata
  const titleEl = opfDoc.querySelector('metadata title, dc\\:title, title');
  const creatorEl = opfDoc.querySelector('metadata creator, dc\\:creator, creator');
  const title = (titleEl?.textContent || '').trim() || fallbackTitle;
  const author = (creatorEl?.textContent || '').trim() || '未知作者';

  // 3. Build manifest map
  const manifest = new Map();
  let navItem = null;
  let ncxItem = null;
  opfDoc.querySelectorAll('manifest > item').forEach((item) => {
    const id = item.getAttribute('id') || '';
    const href = item.getAttribute('href') || '';
    const mediaType = item.getAttribute('media-type') || '';
    const properties = item.getAttribute('properties') || '';
    const fullPath = resolveZipPath(opfDir, href);
    const entry = { id, href, fullPath, mediaType, properties };
    manifest.set(id, entry);
    if (properties.split(/\s+/).includes('nav')) navItem = entry;
    if (mediaType === 'application/x-dtbncx+xml' || fullPath.toLowerCase().endsWith('.ncx')) {
      ncxItem = entry;
    }
  });

  // 4. Spine ordered chapters
  const spineEl = opfDoc.querySelector('spine');
  const spineItems = [];
  if (spineEl) {
    const tocId = spineEl.getAttribute('toc');
    if (tocId && manifest.has(tocId)) ncxItem = manifest.get(tocId);
    spineEl.querySelectorAll('itemref').forEach((ref) => {
      const idref = ref.getAttribute('idref');
      const linear = ref.getAttribute('linear');
      if (idref && manifest.has(idref) && linear !== 'no') {
        spineItems.push(manifest.get(idref));
      }
    });
  }

  // Image Blob URL cache
  const imageCache = new Map();
  async function getResourceBlobUrl(zipPath, mediaType) {
    if (!zipPath) return null;
    if (imageCache.has(zipPath)) return imageCache.get(zipPath);
    const f = findZipFile(zip, zipPath);
    if (!f) return null;
    const raw = await f.async('arraybuffer');
    const blob = new Blob([raw], { type: mediaType || guessImageMime(zipPath) });
    const url = URL.createObjectURL(blob);
    imageCache.set(zipPath, url);
    blobUrls.push(url);
    return url;
  }

  // 5. Parse TOC (EPUB3 NAV first, then EPUB2 NCX)
  const rawToc = [];
  if (navItem) {
    const navFile = findZipFile(zip, navItem.fullPath);
    if (navFile) {
      const navText = await navFile.async('string');
      const navDoc = new DOMParser().parseFromString(navText, 'text/html');
      const navBaseDir = getDirName(navItem.fullPath);
      const tocNav =
        navDoc.querySelector('nav[epub\\:type="toc"], nav[role="doc-toc"], nav#toc, nav') || navDoc.body;

      function walkOl(ol, level) {
        if (!ol) return;
        for (const li of ol.children) {
          if (li.tagName.toLowerCase() !== 'li') continue;
          const a = li.querySelector(':scope > a, :scope > span > a');
          if (a) {
            const href = a.getAttribute('href') || '';
            const label = (a.textContent || '').replace(/\s+/g, ' ').trim();
            if (label && href) {
              rawToc.push({
                title: label,
                targetPath: resolveZipPath(navBaseDir, href),
                level,
              });
            }
          }
          const subOl = li.querySelector(':scope > ol');
          if (subOl) walkOl(subOl, level + 1);
        }
      }
      walkOl(tocNav.querySelector('ol'), 0);
    }
  }

  if (rawToc.length === 0 && ncxItem) {
    const ncxFile = findZipFile(zip, ncxItem.fullPath);
    if (ncxFile) {
      const ncxText = await ncxFile.async('string');
      const ncxDoc = new DOMParser().parseFromString(ncxText, 'application/xml');
      const ncxBaseDir = getDirName(ncxItem.fullPath);

      function walkNavPoints(parent, level) {
        for (const np of Array.from(parent.children)) {
          if (np.localName !== 'navPoint') continue;
          const label = (np.querySelector('navLabel > text')?.textContent || '').replace(/\s+/g, ' ').trim();
          const src = np.querySelector('content')?.getAttribute('src') || '';
          if (label && src) {
            rawToc.push({
              title: label,
              targetPath: resolveZipPath(ncxBaseDir, src),
              level,
            });
          }
          walkNavPoints(np, level + 1);
        }
      }
      const navMap = ncxDoc.querySelector('navMap');
      if (navMap) walkNavPoints(navMap, 0);
    }
  }

  // Map zip path -> TOC title for chapter naming
  const pathToTocTitle = new Map();
  for (const item of rawToc) {
    if (!pathToTocTitle.has(item.targetPath)) {
      pathToTocTitle.set(item.targetPath, item.title);
    }
  }

  // 6. Extract each spine XHTML chapter
  const chapters = [];
  const pathToChapterIdx = new Map();

  for (let i = 0; i < spineItems.length; i++) {
    const item = spineItems[i];
    const file = findZipFile(zip, item.fullPath);
    if (!file) continue;

    const rawHtml = await file.async('string');
    const chapterDir = getDirName(item.fullPath);

    // Parse as HTML (more forgiving for imperfect EPUB XHTML)
    const doc = new DOMParser().parseFromString(rawHtml, 'text/html');
    const body = doc.body;
    if (!body) continue;

    // Remove unsafe or layout-breaking tags
    body.querySelectorAll('script, style, link, meta, iframe, object, embed').forEach((el) => el.remove());

    // Resolve all <img> tags to Blob URLs
    const imgs = Array.from(body.querySelectorAll('img'));
    for (const img of imgs) {
      const src = img.getAttribute('src');
      if (!src || src.startsWith('data:') || src.startsWith('http')) continue;
      const target = resolveZipPath(chapterDir, src);
      const blobUrl = await getResourceBlobUrl(target);
      if (blobUrl) {
        img.setAttribute('src', blobUrl);
      } else {
        img.remove();
      }
      img.removeAttribute('width');
      img.removeAttribute('height');
      img.removeAttribute('style');
    }

    // Resolve SVG <image href / xlink:href> (very common for EPUB covers & illustrations)
    const svgImages = Array.from(body.querySelectorAll('image'));
    for (const svgImg of svgImages) {
      const href =
        svgImg.getAttribute('href') ||
        svgImg.getAttribute('xlink:href') ||
        svgImg.getAttributeNS('http://www.w3.org/1999/xlink', 'href');
      if (!href || href.startsWith('data:') || href.startsWith('http')) continue;
      const target = resolveZipPath(chapterDir, href);
      const blobUrl = await getResourceBlobUrl(target);
      if (blobUrl) {
        // Replace single-image wrapper SVGs with standard <img> for cleaner fixed-page flow
        const parentSvg = svgImg.closest('svg');
        if (parentSvg && parentSvg.querySelectorAll('image').length === 1) {
          const img = doc.createElement('img');
          img.src = blobUrl;
          img.className = 'epub-cover-img';
          parentSvg.replaceWith(img);
        } else {
          svgImg.setAttribute('href', blobUrl);
          svgImg.setAttribute('xlink:href', blobUrl);
        }
      }
    }

    // Sanitize inline styles that fight fixed-column pagination
    body.querySelectorAll('*').forEach((el) => {
      for (const attr of Array.from(el.attributes)) {
        if (attr.name.toLowerCase().startsWith('on')) el.removeAttribute(attr.name);
      }
      if (el.hasAttribute('style')) {
        const s = el.getAttribute('style') || '';
        // Strip width/height/position/font-size/margin-left hacks that break columns
        const cleaned = s
          .split(';')
          .filter((rule) => {
            const prop = rule.split(':')[0]?.trim().toLowerCase() || '';
            return !['position', 'width', 'height', 'min-height', 'max-width', 'font-size', 'font-family', 'line-height', 'margin', 'padding', 'float', 'display'].includes(prop);
          })
          .join(';');
        if (cleaned.trim()) el.setAttribute('style', cleaned);
        else el.removeAttribute('style');
      }
      // Make external/internal anchors inert so clicking doesn't navigate away
      if (el.tagName.toLowerCase() === 'a') {
        el.removeAttribute('href');
      }
    });

    const textContent = (body.textContent || '').replace(/\s+/g, ' ').trim();
    const hasMedia = body.querySelector('img, svg') !== null;
    if (!textContent && !hasMedia) continue;

    const firstHeading = body.querySelector('h1, h2, h3, title')?.textContent?.replace(/\s+/g, ' ').trim();
    const chTitle =
      pathToTocTitle.get(item.fullPath) ||
      (firstHeading && firstHeading.length <= 60 ? firstHeading : '') ||
      `第 ${chapters.length + 1} 节`;

    const chIdx = chapters.length;
    pathToChapterIdx.set(item.fullPath, chIdx);
    chapters.push({
      id: `epub-ch-${chIdx}`,
      title: chTitle,
      sourcePath: item.fullPath,
      html: body.innerHTML,
    });
  }

  if (chapters.length === 0) {
    throw new Error('未能从该 EPUB 文件中提取到有效正文内容');
  }

  // Build final TOC mapped to chapterIndex
  const toc = [];
  const seenKey = new Set();
  for (const item of rawToc) {
    const chIdx = pathToChapterIdx.get(item.targetPath);
    if (chIdx !== undefined) {
      const key = `${chIdx}:${item.title}`;
      if (!seenKey.has(key)) {
        seenKey.add(key);
        toc.push({ title: item.title, chapterIndex: chIdx, level: item.level });
      }
    }
  }
  const finalToc =
    toc.length > 0
      ? toc
      : chapters.map((c, idx) => ({ title: c.title, chapterIndex: idx, level: 0 }));

  return {
    title,
    author,
    chapters,
    toc: finalToc,
    cleanup: () => {
      for (const u of blobUrls) URL.revokeObjectURL(u);
    },
  };
}
