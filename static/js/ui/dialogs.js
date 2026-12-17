/**
 * 侧边目录/记忆索引抽屉、版式锁定重排弹窗、彩色贴签与页边批注编辑器、Toast 轻提示
 */

import { PAGE_PRESETS, FONT_FAMILIES } from '../engine/paginator.js';
import { HIGHLIGHT_COLORS, TAB_COLORS } from '../engine/highlights.js';

function escapeHtml(str = '') {
  return String(str)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

export function showToast(message, durationMs = 2400) {
  const container = document.getElementById('toast-container');
  const el = document.createElement('div');
  el.className = 'toast-item';
  el.textContent = message;
  container.appendChild(el);
  setTimeout(() => {
    el.style.opacity = '0';
    el.style.transition = 'opacity 0.2s ease';
    setTimeout(() => el.remove(), 220);
  }, durationMs);
}

export function setLoadingOverlay(visible, title = '正在定版装帧…', detail = '') {
  const overlay = document.getElementById('loading-overlay');
  const titleEl = document.getElementById('loading-title');
  const detailEl = document.getElementById('loading-detail');
  if (visible) {
    titleEl.textContent = title;
    detailEl.textContent = detail;
    overlay.classList.remove('hidden');
  } else {
    overlay.classList.add('hidden');
  }
}

export function initSideDrawer({ onJumpToPage, onDeleteTab, onToggleDogEar, onDeleteHighlight, onDeleteMarginNote }) {
  const drawer = document.getElementById('side-drawer');
  const bodyEl = document.getElementById('drawer-body');
  const closeBtn = document.getElementById('btn-close-drawer');
  const tabBtns = Array.from(document.querySelectorAll('.drawer-tab'));

  let activeTab = 'toc';
  let currentCtx = null;

  closeBtn.addEventListener('click', () => close());

  tabBtns.forEach((btn) => {
    btn.addEventListener('click', () => {
      activeTab = btn.dataset.drawerTab || 'toc';
      tabBtns.forEach((b) => b.classList.toggle('active', b === btn));
      renderContent();
    });
  });

  function isOpen() {
    return !drawer.classList.contains('hidden');
  }

  function open(ctx, tab = null) {
    currentCtx = ctx;
    if (tab) {
      activeTab = tab;
      tabBtns.forEach((b) => b.classList.toggle('active', b.dataset.drawerTab === activeTab));
    }
    drawer.classList.remove('hidden');
    renderContent();
  }

  function refresh(ctx) {
    currentCtx = ctx;
    if (isOpen()) renderContent();
  }

  function close() {
    drawer.classList.add('hidden');
  }

  function sideLabel(pageNum) {
    return pageNum % 2 === 1 ? '左页' : '右页';
  }

  function renderContent() {
    if (!currentCtx) return;
    const { meta, toc, chapterStartPages } = currentCtx;
    const curPage = meta.currentPage || 1;
    bodyEl.innerHTML = '';

    if (activeTab === 'toc') {
      if (!toc || toc.length === 0) {
        bodyEl.innerHTML = '<div class="drawer-empty">本书未包含章节目录</div>';
        return;
      }
      toc.forEach((item, idx) => {
        const pageNum = item.page || (chapterStartPages ? chapterStartPages[item.chapterIndex] : 1) || 1;
        const nextItem = toc[idx + 1];
        const nextPage = nextItem
          ? nextItem.page || (chapterStartPages ? chapterStartPages[nextItem.chapterIndex] : 999999)
          : 999999;
        const isActive = curPage >= pageNum && curPage < nextPage;

        const btn = document.createElement('button');
        btn.className = `toc-item${isActive ? ' is-active' : ''}`;
        btn.style.paddingLeft = `${10 + (item.level || 0) * 14}px`;
        btn.innerHTML = `
          <span>${escapeHtml(item.title)}</span>
          <span class="toc-item-page">P.${pageNum}</span>
        `;
        btn.addEventListener('click', () => {
          onJumpToPage(pageNum);
          close();
        });
        bodyEl.appendChild(btn);
      });
      return;
    }

    if (activeTab === 'marks') {
      const tabs = [...(meta.stickyTabs || [])].sort((a, b) => a.page - b.page);
      const dogEars = [...(meta.dogEars || [])].sort((a, b) => a - b);

      if (tabs.length === 0 && dogEars.length === 0) {
        bodyEl.innerHTML =
          '<div class="drawer-empty">还没有折角或索引贴。<br/>点击书页左上/右上角即可折角，或点击顶部「贴索引签」为关键页贴上彩色侧边标签。</div>';
        return;
      }

      if (tabs.length > 0) {
        const h = document.createElement('div');
        h.className = 'form-label';
        h.textContent = `彩色边缘索引贴（${tabs.length}）`;
        bodyEl.appendChild(h);

        for (const tab of tabs) {
          const color = TAB_COLORS[tab.color]?.bg || '#d96b52';
          const card = document.createElement('div');
          card.className = 'mark-card';
          card.innerHTML = `
            <div class="mark-card-top">
              <span>
                <span style="display:inline-block;width:9px;height:9px;border-radius:2px;background:${color};margin-right:6px;"></span>
                <strong>${escapeHtml(tab.label)}</strong> · 第 ${tab.page} 页（${sideLabel(tab.page)}）
              </span>
              <button class="mark-delete-x" title="撕下贴签">撕下</button>
            </div>
          `;
          card.addEventListener('click', (e) => {
            if (e.target.closest('.mark-delete-x')) {
              e.stopPropagation();
              onDeleteTab(tab.id);
              return;
            }
            onJumpToPage(tab.page);
            close();
          });
          bodyEl.appendChild(card);
        }
      }

      if (dogEars.length > 0) {
        const h = document.createElement('div');
        h.className = 'form-label';
        h.style.marginTop = '14px';
        h.textContent = `折角书签（${dogEars.length}）`;
        bodyEl.appendChild(h);

        for (const p of dogEars) {
          const pageObj = currentCtx.pages[p - 1];
          const card = document.createElement('div');
          card.className = 'mark-card';
          card.innerHTML = `
            <div class="mark-card-top">
              <span>🔖 第 ${p} 页（${sideLabel(p)}）· ${escapeHtml(pageObj?.chapterTitle || '')}</span>
              <button class="mark-delete-x" title="展平折角">展平</button>
            </div>
            <div class="mark-card-note">${escapeHtml(pageObj?.snippet || '')}</div>
          `;
          card.addEventListener('click', (e) => {
            if (e.target.closest('.mark-delete-x')) {
              e.stopPropagation();
              onToggleDogEar(p);
              return;
            }
            onJumpToPage(p);
            close();
          });
          bodyEl.appendChild(card);
        }
      }
      return;
    }

    if (activeTab === 'notes') {
      const hls = [...(meta.highlights || [])].sort((a, b) => (a.page || 0) - (b.page || 0));
      const notes = [...(meta.marginNotes || [])].sort((a, b) => (a.page || 0) - (b.page || 0));
      const notesByHl = new Map();
      const standaloneNotes = [];
      for (const n of notes) {
        if (n.highlightId) notesByHl.set(n.highlightId, n);
        else standaloneNotes.push(n);
      }

      if (hls.length === 0 && standaloneNotes.length === 0) {
        bodyEl.innerHTML =
          '<div class="drawer-empty">还没有荧光笔高亮或页边批注。<br/>在纸页上用鼠标拖选任意句子即可划线或批注，并在书口侧边留下颜色印记。</div>';
        return;
      }

      for (const hl of hls) {
        const linkedNote = notesByHl.get(hl.id);
        const edgeColor = HIGHLIGHT_COLORS[hl.color]?.edgeHex || '#d99e16';
        const card = document.createElement('div');
        card.className = 'mark-card';
        card.innerHTML = `
          <div class="mark-card-top">
            <span>第 ${hl.page || 1} 页（${sideLabel(hl.page || 1)}）</span>
            <button class="mark-delete-x">删除</button>
          </div>
          <div class="mark-card-quote" style="border-left-color:${edgeColor}">${escapeHtml(hl.text || '')}</div>
          ${linkedNote ? `<div class="mark-card-note">✍ ${escapeHtml(linkedNote.text)}</div>` : ''}
        `;
        card.addEventListener('click', (e) => {
          if (e.target.closest('.mark-delete-x')) {
            e.stopPropagation();
            onDeleteHighlight(hl.id);
            return;
          }
          onJumpToPage(hl.page || 1);
          close();
        });
        bodyEl.appendChild(card);
      }

      for (const n of standaloneNotes) {
        const card = document.createElement('div');
        card.className = 'mark-card';
        card.innerHTML = `
          <div class="mark-card-top">
            <span>✍ 页边批注 · 第 ${n.page} 页（${sideLabel(n.page)}）</span>
            <button class="mark-delete-x">删除</button>
          </div>
          <div class="mark-card-note">${escapeHtml(n.text)}</div>
        `;
        card.addEventListener('click', (e) => {
          if (e.target.closest('.mark-delete-x')) {
            e.stopPropagation();
            onDeleteMarginNote(n.id);
            return;
          }
          onJumpToPage(n.page);
          close();
        });
        bodyEl.appendChild(card);
      }
    }
  }

  return { open, refresh, close, isOpen };
}

/* ==================== 模态对话框系统 ==================== */
const modalBackdrop = document.getElementById('modal-backdrop');
const modalDialog = document.getElementById('modal-dialog');

export function closeModal() {
  modalBackdrop.classList.add('hidden');
  modalDialog.innerHTML = '';
}

export function isModalOpen() {
  return !modalBackdrop.classList.contains('hidden');
}

modalBackdrop.addEventListener('click', (e) => {
  if (e.target === modalBackdrop) closeModal();
});

/**
 * 固定版式锁定 / 解锁重排弹窗
 */
export function openLayoutModal({ meta, isPdf, totalPages, onApplyLayout }) {
  if (isPdf) {
    modalDialog.innerHTML = `
      <h3 class="modal-title">🔒 PDF 原生固定版式</h3>
      <p class="modal-desc">
        PDF 文件天然拥有不可变的印刷页码与页面坐标（共 <strong>${totalPages}</strong> 页）。
        调整浏览器窗口大小或使用顶部缩放按钮时，书页会按物理纸张比例整体缩放，你的空间记忆位置始终保持稳定。
      </p>
      <div class="modal-actions">
        <button class="btn-primary" id="modal-ok">知道了</button>
      </div>
    `;
    modalBackdrop.classList.remove('hidden');
    modalDialog.querySelector('#modal-ok').addEventListener('click', closeModal);
    return;
  }

  let draft = {
    preset: meta.layout?.preset || 'classic',
    fontFamily: meta.layout?.fontFamily || 'yahei',
    fontSize: Number(meta.layout?.fontSize) || 16,
    lineHeight: Number(meta.layout?.lineHeight) || 1.85,
  };

  function render() {
    modalDialog.innerHTML = `
      <h3 class="modal-title">🔒 固定纸张版式设置</h3>
      <p class="modal-desc">
        当前已定版为 <strong>${PAGE_PRESETS[draft.preset]?.label || '经典 32 开'}</strong> ·
        <strong>${FONT_FAMILIES[draft.fontFamily]?.label || '雅黑清读'}</strong> ·
        <strong>${draft.fontSize}px</strong>（共 ${totalPages} 页）。缩放窗口只等比缩放整页，永不乱跑字。
      </p>
      <div class="modal-warning">
        提示：仅建议在开始读一本新书前调整开本或字号。重新排版会改变总页数与每页文字的坐标位置（你的高亮会自动重新贴合原句）。
      </div>

      <div class="form-group">
        <span class="form-label">纸张开本</span>
        <div class="option-grid">
          ${Object.values(PAGE_PRESETS)
            .map(
              (p) => `
            <button type="button" class="option-card ${draft.preset === p.id ? 'active' : ''}" data-preset="${p.id}">
              <strong>${p.label}</strong>
              <span>${p.desc}</span>
            </button>`
            )
            .join('')}
        </div>
      </div>

      <div class="form-group">
        <span class="form-label">印刷字体</span>
        <div class="option-grid" style="grid-template-columns:repeat(2,1fr);">
          ${Object.values(FONT_FAMILIES)
            .map(
              (f) => `
            <button type="button" class="option-card ${draft.fontFamily === f.id ? 'active' : ''}" data-font="${f.id}">
              <strong style="font-family:${escapeHtml(f.css)}">${f.label}</strong>
              <span>${f.desc || '固定坐标排版'}</span>
            </button>`
            )
            .join('')}
        </div>
      </div>

      <div class="form-group">
        <label class="form-label">正文字号：<strong>${draft.fontSize}px</strong>　·　行距：<strong>${draft.lineHeight}</strong></label>
        <div style="display:flex;gap:12px;align-items:center;">
          <input id="range-fontsize" type="range" min="14" max="20" step="1" value="${draft.fontSize}" style="flex:1;" />
          <input id="range-lineheight" type="range" min="1.55" max="2.1" step="0.05" value="${draft.lineHeight}" style="flex:1;" />
        </div>
      </div>

      <div class="modal-actions">
        <button class="btn-secondary" id="modal-cancel">保持现状</button>
        <button class="btn-primary" id="modal-apply">重新定版并锁定</button>
      </div>
    `;

    modalDialog.querySelectorAll('[data-preset]').forEach((btn) => {
      btn.addEventListener('click', () => {
        draft.preset = btn.dataset.preset;
        render();
      });
    });
    modalDialog.querySelectorAll('[data-font]').forEach((btn) => {
      btn.addEventListener('click', () => {
        draft.fontFamily = btn.dataset.font;
        render();
      });
    });
    modalDialog.querySelector('#range-fontsize').addEventListener('input', (e) => {
      draft.fontSize = Number(e.target.value);
      render();
    });
    modalDialog.querySelector('#range-lineheight').addEventListener('input', (e) => {
      draft.lineHeight = Number(e.target.value);
      render();
    });
    modalDialog.querySelector('#modal-cancel').addEventListener('click', closeModal);
    modalDialog.querySelector('#modal-apply').addEventListener('click', () => {
      const presetObj = PAGE_PRESETS[draft.preset] || PAGE_PRESETS.classic;
      closeModal();
      onApplyLayout({
        ...draft,
        pageWidth: presetObj.pageWidth,
        pageHeight: presetObj.pageHeight,
      });
    });
  }

  render();
  modalBackdrop.classList.remove('hidden');
}

/**
 * 贴彩色边缘索引贴弹窗
 */
export function openStickyTabModal({ leftPage, rightPage, onSave }) {
  let targetPage = leftPage?.pageNum || 1;
  let color = 'coral';
  let yRatio = 0.25;

  const pageOptions = [leftPage, rightPage].filter(Boolean);

  function render() {
    modalDialog.innerHTML = `
      <h3 class="modal-title">🏷 贴一张彩色边缘索引贴</h3>
      <p class="modal-desc">便利贴会探出书页外侧，以后翻到全书任意位置，只需点一下侧边贴签就能瞬间翻回。</p>

      ${
        pageOptions.length > 1
          ? `<div class="form-group">
              <span class="form-label">贴在哪一页？</span>
              <div class="option-grid" style="grid-template-columns:1fr 1fr;">
                ${pageOptions
                  .map(
                    (p, i) => `
                  <button type="button" class="option-card ${targetPage === p.pageNum ? 'active' : ''}" data-pick-page="${p.pageNum}">
                    <strong>${i === 0 ? '左页' : '右页'} · 第 ${p.pageNum} 页</strong>
                    <span>${escapeHtml((p.chapterTitle || '').slice(0, 14))}</span>
                  </button>`
                  )
                  .join('')}
              </div>
            </div>`
          : ''
      }

      <div class="form-group">
        <label class="form-label" for="tab-label-input">标签文字（简短 2–6 字最佳）</label>
        <input id="tab-label-input" class="form-input" maxlength="12" placeholder="如：核心结论 / 金句 / 公式 / 人物关系" />
      </div>

      <div class="form-group">
        <span class="form-label">便利贴颜色</span>
        <div class="color-pick-row">
          ${Object.values(TAB_COLORS)
            .map(
              (c) => `
            <button type="button" class="tab-color-dot ${color === c.id ? 'active' : ''}" data-tab-color="${c.id}" style="background:${c.bg}" title="${c.label}"></button>`
            )
            .join('')}
        </div>
      </div>

      <div class="form-group">
        <span class="form-label">贴在书边上下位置</span>
        <div class="option-grid" style="grid-template-columns:repeat(4,1fr);">
          ${[
            { v: 0.14, t: '顶部' },
            { v: 0.36, t: '中上' },
            { v: 0.60, t: '中下' },
            { v: 0.82, t: '底部' },
          ]
            .map(
              (pos) => `
            <button type="button" class="option-card ${Math.abs(yRatio - pos.v) < 0.05 ? 'active' : ''}" data-y-pos="${pos.v}">
              <strong>${pos.t}</strong>
            </button>`
            )
            .join('')}
        </div>
      </div>

      <div class="modal-actions">
        <button class="btn-secondary" id="modal-cancel">取消</button>
        <button class="btn-primary" id="modal-save">贴到书边</button>
      </div>
    `;

    const input = modalDialog.querySelector('#tab-label-input');
    setTimeout(() => input?.focus(), 20);

    modalDialog.querySelectorAll('[data-pick-page]').forEach((b) => {
      b.addEventListener('click', () => {
        targetPage = Number(b.dataset.pickPage);
        render();
      });
    });
    modalDialog.querySelectorAll('[data-tab-color]').forEach((b) => {
      b.addEventListener('click', () => {
        color = b.dataset.tabColor;
        modalDialog.querySelectorAll('[data-tab-color]').forEach((x) => x.classList.toggle('active', x === b));
      });
    });
    modalDialog.querySelectorAll('[data-y-pos]').forEach((b) => {
      b.addEventListener('click', () => {
        yRatio = Number(b.dataset.yPos);
        modalDialog.querySelectorAll('[data-y-pos]').forEach((x) => x.classList.toggle('active', x === b));
      });
    });
    modalDialog.querySelector('#modal-cancel').addEventListener('click', closeModal);
    modalDialog.querySelector('#modal-save').addEventListener('click', () => {
      const label = (input.value || '').trim() || `第${targetPage}页`;
      closeModal();
      onSave({ page: targetPage, label, color, yRatio });
    });
    input.addEventListener('keydown', (e) => {
      if (e.key === 'Enter') modalDialog.querySelector('#modal-save').click();
    });
  }

  render();
  modalBackdrop.classList.remove('hidden');
}

/**
 * 页边批注编辑/新建弹窗
 */
export function openMarginNoteModal({ existingNote, defaultPage, quoteText, onSave, onDelete }) {
  const isEdit = Boolean(existingNote);
  modalDialog.innerHTML = `
    <h3 class="modal-title">${isEdit ? '✍ 编辑页边批注' : '✍ 写一条页边批注'}</h3>
    <p class="modal-desc">批注会钉在第 <strong>${existingNote?.page || defaultPage}</strong> 页外侧留白的对应高度，方便翻到该页时一眼看到当时的思考。</p>
    ${
      quoteText
        ? `<div class="mark-card-quote" style="margin-bottom:12px;">${escapeHtml(quoteText.slice(0, 140))}</div>`
        : ''
    }
    <div class="form-group">
      <label class="form-label" for="margin-note-input">批注内容</label>
      <textarea id="margin-note-input" class="form-textarea" placeholder="写下你的想法、关联记忆或问题…">${escapeHtml(
        existingNote?.text || ''
      )}</textarea>
    </div>
    <div class="modal-actions">
      ${isEdit ? '<button class="btn-secondary" id="modal-del" style="margin-right:auto;color:#c23b3b;">删除批注</button>' : ''}
      <button class="btn-secondary" id="modal-cancel">取消</button>
      <button class="btn-primary" id="modal-save">保存批注</button>
    </div>
  `;

  modalBackdrop.classList.remove('hidden');
  const textarea = modalDialog.querySelector('#margin-note-input');
  setTimeout(() => textarea?.focus(), 20);

  modalDialog.querySelector('#modal-cancel').addEventListener('click', closeModal);
  modalDialog.querySelector('#modal-save').addEventListener('click', () => {
    const text = textarea.value.trim();
    if (!text) return;
    closeModal();
    onSave(text);
  });
  if (isEdit && onDelete) {
    modalDialog.querySelector('#modal-del').addEventListener('click', () => {
      closeModal();
      onDelete(existingNote.id);
    });
  }
}
