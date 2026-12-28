import {
  BUILTIN_TEMPLATES,
  PANEL_THEMES,
  addTemplateCategory,
  analyzeImportPayload,
  analyzeTemplatesImport,
  applyImportPayload,
  applyTemplatesImport,
  assignRecordToFolder,
  assignRecordsToFolderBatch,
  buildAiTemplateSpecGuide,
  cleanupOrphanPortraits,
  clearAllPendingDrafts,
  compressImageToDataUrl,
  deleteApiPreset,
  deleteCustomTemplate,
  deleteLibraryFolder,
  deletePortrait,
  deleteRecord,
  deleteTemplateCategory,
  evaluateBindingForCurrentChat,
  exportStandardWorldbookJson,
  exportTemplatesPayload,
  exportVaultPayload,
  fetchCharacterChatsList,
  findPendingDraftByName,
  findRecordByName,
  getActiveApiPreset,
  getCurrentHostTarget,
  getLibraryFolderById,
  getPortrait,
  getPortraitStorageStats,
  getSTContext,
  getStore,
  getTemplateSpec,
  hasAnyBindingRules,
  isCharacterMutedInChat,
  isTargetBound,
  listAllTemplates,
  listApiPresets,
  listHostCharacters,
  listLibraryFolders,
  listPendingDrafts,
  listRecords,
  listTemplateCategories,
  normalizeApiConfig,
  putPortrait,
  removePendingDraftByName,
  renameTemplateCategory,
  rollbackRecord,
  saveApiPreset,
  savePendingDraft,
  saveStore,
  setPluginEnabled,
  switchApiPreset,
  toggleCharacterBinding,
  toggleChatBinding,
  upsertCustomTemplate,
  upsertLibraryFolder,
  upsertRecord
} from './storage.js';
import {
  aiGenerateCustomTemplate,
  aiGenerateProfile,
  fetchCustomModels,
  getChatFloorCount,
  scanChatCharactersInRange,
  searchPortraitsOnline,
  testApiConnection
} from './api.js';
import {
  clearAllVaultEntriesFromChatWorldbook,
  deleteChatWorldbookByName,
  getSyncedNameSet,
  hasWorldbookWriteCapability,
  removeProtocolEntryFromChatWorldbook,
  syncProtocolEntryToChatWorldbook,
  syncRecordToChatWorldbook,
  unsyncRecordFromChatWorldbook,
  unsyncRecordsBatchFromChatWorldbook
} from './worldbook.js';
import { FAB_THEMES, applyFloatingButtonStyle, renderFabVisual } from './fab.js';
import { extractAllProtocolDraftsFromChat, refreshBadgesSavedState } from './protocol.js';
import { addLog, clearLogs, formatLogsText, getLogs, subscribeLogs } from './logger.js';

const OVERLAY_ID = 'cv-main-overlay';
const SUB_OVERLAY_ID = 'cv-sub-overlay';
const LIGHTBOX_ID = 'cv-lightbox-overlay';
const DEL_WB_MODAL_ID = 'cv-del-wb-confirm-overlay';
const TOAST_BOX_ID = 'cv-toast-box';

export function getActivePanelThemeId() {
  const raw = String(getStore().panelTheme || 'light').trim();
  return PANEL_THEMES[raw] ? raw : 'light';
}

export function applyPanelThemeToDom(themeId = null) {
  const id = PANEL_THEMES[themeId] ? themeId : getActivePanelThemeId();
  for (const overlayId of [OVERLAY_ID, SUB_OVERLAY_ID, DEL_WB_MODAL_ID]) {
    const node = document.getElementById(overlayId);
    if (node) node.setAttribute('data-cv-theme', id);
  }
  return id;
}

export function setPanelTheme(themeId) {
  const id = PANEL_THEMES[themeId] ? themeId : 'light';
  const s = getStore();
  s.panelTheme = id;
  saveStore(s);
  applyPanelThemeToDom(id);
  return PANEL_THEMES[id];
}

function el(tag, className = '', text = '') {
  const node = document.createElement(tag);
  if (className) node.className = className;
  if (text !== '') node.textContent = text;
  if (className && (className.includes('cv-overlay') || className.includes('cv-sub-overlay'))) {
    node.setAttribute('data-cv-theme', getActivePanelThemeId());
  }
  return node;
}

function fmtBytes(n) {
  if (!n || n <= 0) return '0 B';
  if (n < 1024) return `${n} B`;
  if (n < 1024 * 1024) return `${(n / 1024).toFixed(1)} KB`;
  return `${(n / (1024 * 1024)).toFixed(2)} MB`;
}

function getToastBox() {
  let box = document.getElementById(TOAST_BOX_ID);
  if (!box) {
    box = el('div', 'cv-toast-box');
    box.id = TOAST_BOX_ID;
    document.body.appendChild(box);
  }
  return box;
}

export function showToast(text, tone = 'success', { duration = 3800, logAction = '' } = {}) {
  const box = getToastBox();
  const t = el('div', 'cv-toast', text);
  t.setAttribute('role', 'status');
  t.setAttribute('aria-live', 'polite');
  t.style.background =
    tone === 'error' ? '#be123c' : tone === 'pending' ? '#0284c7' : tone === 'info' ? '#0369a1' : '#047857';
  box.appendChild(t);

  if (logAction) {
    addLog(tone === 'error' ? 'error' : tone === 'pending' ? 'pending' : tone === 'info' ? 'info' : 'success', logAction, text);
  }

  let removed = false;
  const dismiss = () => {
    if (removed) return;
    removed = true;
    try {
      t.remove();
    } catch (_) {}
  };
  if (duration > 0) setTimeout(dismiss, duration);
  return dismiss;
}

/**
 * Wraps any async button action:
 * - Logs start, success, and detailed error reason
 * - If not finished within 280ms, shows a persistent blue "in progress" toast until settled
 * - On error, dismisses pending toast and shows an explicit red error toast with root cause
 */
async function runWithStatus(actionLabel, asyncFn, { suppressPendingToast = false } = {}) {
  addLog('pending', actionLabel, '开始执行');
  let dismissPending = null;
  const pendingTimer = suppressPendingToast
    ? null
    : setTimeout(() => {
        dismissPending = showToast(`⏳ 进行中：${actionLabel}...`, 'pending', { duration: 0 });
      }, 280);

  try {
    const result = await asyncFn();
    if (pendingTimer) clearTimeout(pendingTimer);
    if (dismissPending) dismissPending();
    return result;
  } catch (err) {
    if (pendingTimer) clearTimeout(pendingTimer);
    if (dismissPending) dismissPending();
    const reason = err?.message || String(err) || '未知错误';
    addLog('error', `${actionLabel}失败`, reason);
    showToast(`❌ ${actionLabel}失败：${reason}`, 'error', { duration: 5500 });
    throw err;
  }
}

function downloadJson(obj, filename) {
  const blob = new Blob([JSON.stringify(obj, null, 2)], { type: 'application/json;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

function downloadText(text, filename, mime = 'text/markdown;charset=utf-8') {
  const blob = new Blob([String(text || '')], { type: mime });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

async function copyTextWithFallback(text) {
  const str = String(text || '');
  if (typeof navigator !== 'undefined' && navigator.clipboard && typeof navigator.clipboard.writeText === 'function') {
    try {
      await navigator.clipboard.writeText(str);
      return true;
    } catch (_) {}
  }
  const ta = document.createElement('textarea');
  ta.value = str;
  ta.style.cssText = 'position:fixed;left:-9999px;top:0;opacity:0;';
  document.body.appendChild(ta);
  ta.focus();
  if (typeof ta.select === 'function') ta.select();
  let ok = false;
  try {
    ok = typeof document.execCommand === 'function' ? document.execCommand('copy') : false;
  } catch (_) {
    ok = false;
  }
  ta.remove();
  if (!ok) throw new Error('浏览器限制自动复制，请手动全选下方预览框内容复制');
  return true;
}

function safeFileSegment(name, fallback = 'template') {
  const s = String(name || '')
    .trim()
    .replace(/[\\/:*?"<>|\s]+/g, '_')
    .replace(/^_+|_+$/g, '')
    .slice(0, 36);
  return s || fallback;
}

export function closeLightbox() {
  const old = document.getElementById(LIGHTBOX_ID);
  if (old) old.remove();
}

export function closeSubModal() {
  closeLightbox();
  const old = document.getElementById(SUB_OVERLAY_ID);
  if (old) old.remove();
}

export function closeVaultModal() {
  closeSubModal();
  const old = document.getElementById(OVERLAY_ID);
  if (old) old.remove();
}

// ========================
// Fullscreen HD Portrait Lightbox (立绘鉴赏器)
// ========================
export function openPortraitLightbox({ src, fallbackSrc = '', caption = '', actionLabel = '', onAction = null }) {
  closeLightbox();
  if (!src && !fallbackSrc) return;
  const lb = el('div', 'cv-lightbox');
  lb.id = LIGHTBOX_ID;
  lb.setAttribute('role', 'dialog');
  lb.setAttribute('aria-modal', 'true');

  const isOriginRemote = Boolean(src && /^https?:\/\//i.test(src));
  let usedFallback = false;

  const img = document.createElement('img');
  img.className = 'cv-lightbox-img';
  img.referrerPolicy = 'no-referrer';
  img.src = src || fallbackSrc;
  img.alt = caption || '立绘鉴赏';

  const dimSpan = el('span', '', caption ? `${caption}（加载${isOriginRemote ? '高清原图' : '图片'}中...）` : '正在加载高清大图...');
  img.onload = () => {
    const dim = img.naturalWidth && img.naturalHeight ? ` · ${img.naturalWidth}×${img.naturalHeight}` : '';
    const modeTag = usedFallback ? ' [离线回退·压缩图]' : isOriginRemote ? ' [高清原图]' : ' [本地压缩图]';
    dimSpan.textContent = `${caption || '高清立绘'}${dim}${modeTag}`;
  };
  img.onerror = () => {
    if (!usedFallback && fallbackSrc && img.src !== fallbackSrc) {
      usedFallback = true;
      addLog('info', '原图暂不可达，已回退本地压缩图鉴赏', src);
      img.src = fallbackSrc;
      return;
    }
    dimSpan.textContent = `❌ 该图片原图无法加载（可能源站限流或网络异常）`;
    addLog('error', '大图鉴赏加载失败', src);
  };

  const bar = el('div', 'cv-lightbox-bar');
  bar.appendChild(dimSpan);

  if (actionLabel && typeof onAction === 'function') {
    const actBtn = el('button', 'cv-btn cv-btn-primary cv-btn-sm', actionLabel);
    actBtn.type = 'button';
    actBtn.addEventListener('click', async () => {
      actBtn.disabled = true;
      try {
        await onAction();
        closeLightbox();
      } catch (_) {
        actBtn.disabled = false;
      }
    });
    bar.appendChild(actBtn);
  }

  const closeBtn = el('button', 'cv-btn cv-btn-sm', '关闭鉴赏');
  closeBtn.type = 'button';
  closeBtn.addEventListener('click', () => closeLightbox());
  bar.appendChild(closeBtn);

  lb.addEventListener('click', (ev) => {
    if (ev.target === lb) closeLightbox();
  });

  lb.append(img, bar);
  document.body.appendChild(lb);
}

let activeRefresh = null;

export async function tryAutoFetchPortraitForRecord(record, explicitQuery = '') {
  const store = getStore();
  if (!store.autoFetchPortrait) return false;
  try {
    const res = await searchPortraitsOnline({
      name: record.name,
      work: record.work,
      explicitQuery,
      page: 1
    });
    if (!res.items.length) return false;
    const first = res.items[0];
    const originUrl = first.fullUrl || first.url;
    try {
      const compressed = await compressImageToDataUrl(first.url, {
        maxSide: store.portraitMaxSide || 360,
        quality: store.portraitQuality || 0.76
      });
      await putPortrait(record.id, compressed.dataUrl, compressed.sizeBytes, `${first.source}·压缩`);
      upsertRecord(
        {
          ...record,
          id: record.id,
          portraitMeta: { mode: 'idb', sizeBytes: compressed.sizeBytes, source: first.source, originUrl }
        },
        { pushHistory: false }
      );
      addLog('success', `自动抓取立绘「${record.name}」`, `${first.source} · ${fmtBytes(compressed.sizeBytes)}`);
      return true;
    } catch (_) {
      await deletePortrait(record.id);
      upsertRecord(
        {
          ...record,
          id: record.id,
          portraitMeta: { mode: 'url', url: first.url, originUrl, source: first.source }
        },
        { pushHistory: false }
      );
      return true;
    }
  } catch (err) {
    addLog('error', `自动抓取立绘「${record.name}」失败`, err.message || String(err));
    return false;
  }
}

// ========================
// Portrait Picker & Lightweight Compressor Modal
// (Zero-403 Verified Sources + Re-search / Next Batch + HD Lightbox)
// ========================
export function openPortraitModal(record, onChanged) {
  closeSubModal();
  const store = getStore();

  const overlay = el('div', 'cv-sub-overlay');
  overlay.id = SUB_OVERLAY_ID;
  const modal = el('div', 'cv-sub-modal');

  const head = el('div', 'cv-row');
  head.style.justifyContent = 'space-between';
  const title = el('div', 'cv-sub-title', `轻量化立绘管理 · ${record.name}`);
  const closeBtn = el('button', 'cv-btn cv-btn-sm', '关闭');
  closeBtn.type = 'button';
  head.append(title, closeBtn);
  modal.appendChild(head);

  // Current Portrait Preview Card (Click to HD Lightbox!)
  const previewCard = el('div', 'cv-card');
  const previewRow = el('div', 'cv-row');
  const previewImgBox = el('div', 'cv-avatar-box', '暂无');
  previewImgBox.title = '点击大图鉴赏当前立绘';
  const infoCol = el('div', '');
  infoCol.style.cssText = 'flex:1;min-width:0;display:flex;flex-direction:column;gap:5px;';
  const sizeNote = el('div', 'cv-muted', '正在读取立绘状态...');
  const actRow = el('div', 'cv-row');
  const viewCurBtn = el('button', 'cv-btn cv-btn-sm cv-btn-info', '大图鉴赏');
  viewCurBtn.type = 'button';
  const clearBtn = el('button', 'cv-btn cv-btn-sm cv-btn-danger', '清除立绘');
  clearBtn.type = 'button';

  let currentPreviewSrc = '';
  let currentPreviewFallback = '';
  let currentPreviewCap = '';

  const openCurLightbox = () => {
    if (!currentPreviewSrc && !currentPreviewFallback) {
      showToast('当前尚未设置立绘', 'info');
      return;
    }
    openPortraitLightbox({
      src: currentPreviewSrc || currentPreviewFallback,
      fallbackSrc: currentPreviewFallback,
      caption: currentPreviewCap
    });
  };
  viewCurBtn.addEventListener('click', openCurLightbox);
  previewImgBox.addEventListener('click', openCurLightbox);

  clearBtn.addEventListener('click', async () => {
    await deletePortrait(record.id);
    upsertRecord({ ...record, id: record.id, portraitMeta: null }, { pushHistory: false });
    showToast(`已清除「${record.name}」的立绘`, 'info', { logAction: '清除立绘' });
    if (onChanged) onChanged();
    openPortraitModal({ ...record, portraitMeta: null }, onChanged);
  });
  actRow.append(viewCurBtn, clearBtn);
  infoCol.append(sizeNote, actRow);
  previewRow.append(previewImgBox, infoCol);
  previewCard.appendChild(previewRow);
  modal.appendChild(previewCard);

  const renderCurrentPreview = async () => {
    previewImgBox.textContent = '';
    currentPreviewSrc = '';
    currentPreviewFallback = '';
    currentPreviewCap = '';
    const latestRec = getStore().records?.[record.id] || record;
    const meta = latestRec.portraitMeta || null;
    const stored = meta?.mode === 'url' ? null : await getPortrait(record.id);

    if (stored?.dataUrl) {
      const img = document.createElement('img');
      img.src = stored.dataUrl;
      img.alt = latestRec.name;
      previewImgBox.appendChild(img);
      // Everyday preview uses compressed WebP; Lightbox opens HD originUrl if available!
      currentPreviewSrc = meta?.originUrl || stored.dataUrl;
      currentPreviewFallback = stored.dataUrl;
      currentPreviewCap = `${latestRec.name} · 压缩版 ${fmtBytes(stored.sizeBytes)} (${stored.sourceLabel || '本地压缩'})`;
      sizeNote.textContent = `本地压缩存储 · ${fmtBytes(stored.sizeBytes)} · 来源：${stored.sourceLabel || '压缩'}${meta?.originUrl ? '（点大图鉴赏可看原图）' : '（点左侧立绘可大图鉴赏）'}`;
      viewCurBtn.disabled = false;
    } else if (meta?.mode === 'url' && meta.url) {
      const img = document.createElement('img');
      img.referrerPolicy = 'no-referrer';
      img.src = meta.url;
      img.alt = latestRec.name;
      previewImgBox.appendChild(img);
      currentPreviewSrc = meta.originUrl || meta.url;
      currentPreviewFallback = meta.url;
      currentPreviewCap = `${latestRec.name} · 外链 (${meta.source || '网络'})`;
      sizeNote.textContent = `轻量外链模式（0 本地占用）· 来源：${meta.source || '网络'}`;
      viewCurBtn.disabled = false;
    } else {
      previewImgBox.textContent = '暂无';
      sizeNote.textContent = '尚未设置立绘。可直接从 Bing 智能图搜 / 萌娘百科 / Bangumi / AniList 抓取，或选相册图片压缩至 ~25KB WebP。';
      viewCurBtn.disabled = true;
    }
  };
  renderCurrentPreview();

  const applyBlobOrUrl = async (src, label, originUrl = '') => {
    const resolvedOrigin = originUrl || (typeof src === 'string' && /^https?:\/\//i.test(src) ? src : '');
    return runWithStatus(`压缩保存立绘「${record.name}」`, async () => {
      try {
        const comp = await compressImageToDataUrl(src, {
          maxSide: store.portraitMaxSide || 360,
          quality: store.portraitQuality || 0.76
        });
        await putPortrait(record.id, comp.dataUrl, comp.sizeBytes, label);
        const { record: updated } = upsertRecord(
          {
            ...record,
            id: record.id,
            portraitMeta: { mode: 'idb', sizeBytes: comp.sizeBytes, source: label, originUrl: resolvedOrigin }
          },
          { pushHistory: false }
        );
        Object.assign(record, updated);
        await renderCurrentPreview();
        showToast(`立绘已更换并压缩入库：${comp.width}×${comp.height}（${fmtBytes(comp.sizeBytes)}）${resolvedOrigin ? '，鉴赏可看原图' : ''}`, 'success', {
          logAction: `保存立绘「${record.name}」`
        });
        if (onChanged) onChanged();
        if (activeRefresh) activeRefresh();
      } catch (err) {
        if (typeof src === 'string' && /^https?:\/\//i.test(src)) {
          // Critical: purge any old IndexedDB portrait so it never shadows the newly chosen URL!
          await deletePortrait(record.id);
          const { record: updated } = upsertRecord(
            {
              ...record,
              id: record.id,
              portraitMeta: { mode: 'url', url: src, originUrl: resolvedOrigin || src, source: label }
            },
            { pushHistory: false }
          );
          Object.assign(record, updated);
          await renderCurrentPreview();
          showToast('源站限制跨域压缩，已自动切换为 0 占用轻量外链保存', 'info', {
            logAction: `外链保存立绘「${record.name}」`
          });
          if (onChanged) onChanged();
          if (activeRefresh) activeRefresh();
        } else {
          throw err;
        }
      }
    });
  };

  // Search Section with 7 Verified Sources + Re-search + Next Batch Pagination + Anti-Broken-Image Guard
  const searchCard = el('div', 'cv-card');
  searchCard.appendChild(el('div', '', '无 AI 直抓 7 大可靠立绘源（Fandom官方 + Bing高颜值 + 萌娘 + VNDB + Bangumi + AniList + 维基）'));

  const searchRow = el('div', 'cv-row');
  const qInput = el('input', 'cv-input');
  qInput.type = 'text';
  qInput.style.flex = '1';
  qInput.placeholder = `留空搜「${record.name}${record.work ? ' ' + record.work : ''}」，或手输关键词重搜`;
  const searchBtn = el('button', 'cv-btn cv-btn-primary cv-btn-sm', '搜索 / 重搜');
  searchBtn.type = 'button';
  const nextPageBtn = el('button', 'cv-btn cv-btn-info cv-btn-sm', '换一批');
  nextPageBtn.type = 'button';
  nextPageBtn.disabled = true;
  searchRow.append(qInput, searchBtn, nextPageBtn);

  let currentPage = 1;
  let currentSource = 'all';
  let lastQuery = '';

  const srcRow = el('div', 'cv-row');
  const srcDefs = [
    ['all', '全部源'],
    ['fandom', 'Fandom官方'],
    ['bing', 'Bing高颜值'],
    ['moegirl', '萌娘百科'],
    ['vndb', 'VNDB立绘'],
    ['bangumi', 'Bangumi'],
    ['anilist', 'AniList'],
    ['wiki', '维基百科']
  ];
  if (store.serperApiKey) srcDefs.push(['serper', 'Google搜图']);

  const srcBtns = new Map();
  const updateSrcUi = () => {
    for (const [k, btn] of srcBtns.entries()) {
      btn.className = `cv-btn cv-btn-sm ${currentSource === k ? 'cv-btn-primary' : ''}`;
    }
  };
  for (const [k, lbl] of srcDefs) {
    const b = el('button', `cv-btn cv-btn-sm ${currentSource === k ? 'cv-btn-primary' : ''}`, lbl);
    b.type = 'button';
    b.addEventListener('click', () => {
      currentSource = k;
      updateSrcUi();
      runSearch(1);
    });
    srcBtns.set(k, b);
    srcRow.appendChild(b);
  }

  const grid = el('div', 'cv-portrait-grid');
  const statusHint = el('div', 'cv-muted', '点击图片可高清大图鉴赏，确认好看再点「选用」压缩入库；不满意可点「换一批」或改词重搜。');

  const runSearch = async (pageNum) => {
    const q = qInput.value.trim();
    currentPage = pageNum;
    lastQuery = q;
    searchBtn.disabled = true;
    nextPageBtn.disabled = true;
    grid.textContent = '';
    statusHint.textContent = `正在拉取第 ${pageNum} 批立绘...`;

    try {
      const res = await runWithStatus(`抓取「${q || record.name}」第${pageNum}批立绘`, () =>
        searchPortraitsOnline({
          name: record.name,
          work: record.work,
          explicitQuery: q,
          page: pageNum,
          sourceFilter: currentSource
        })
      );

      if (!res.items.length) {
        statusHint.textContent = `第 ${pageNum} 批未找到候选图（${res.diagnostics.join(' | ')}）。可修改关键词（例如改搜角色英文名/中文全名）再点「搜索 / 重搜」。`;
        if (pageNum > 1) {
          showToast('已经没有更多批次结果，可换关键词重新搜索', 'info');
        } else {
          showToast(`未找到「${res.queryUsed}」的立绘，请尝试更换关键词或查看运行日志`, 'error');
        }
        return;
      }

      let aliveCount = res.items.length;
      const updateStatus = () => {
        statusHint.textContent = `第 ${pageNum} 批找到 ${aliveCount} 张可用立绘（${res.diagnostics.join(' · ')}）· 点图片高清鉴赏：`;
      };
      updateStatus();

      for (const item of res.items) {
        const card = el('div', 'cv-portrait-opt');
        const im = document.createElement('img');
        im.referrerPolicy = 'no-referrer';
        im.src = item.url;
        im.alt = item.title;
        im.loading = 'lazy';
        im.addEventListener('error', () => {
          // Auto-hide broken images so user never sees blank broken-image boxes!
          card.remove();
          aliveCount = Math.max(0, aliveCount - 1);
          addLog('error', '候选立绘加载失败已自动过滤', `${item.source}: ${item.url}`);
          if (aliveCount === 0) {
            statusHint.textContent = '本批图片均因网络或防盗链加载失败，请点「换一批」或更换图源/关键词，详情见运行日志。';
          } else {
            updateStatus();
          }
        });
        im.addEventListener('click', () => {
          openPortraitLightbox({
            src: item.fullUrl || item.url,
            fallbackSrc: item.url,
            caption: `${item.source} · ${item.title}`,
            actionLabel: '选用并压缩入库',
            onAction: () => applyBlobOrUrl(item.url, item.source, item.fullUrl || item.url)
          });
        });

        const cap = el('div', 'cv-portrait-src', `${item.source} · ${item.title}`);
        const acts = el('div', 'cv-portrait-acts');
        const viewBtn = el('button', 'cv-btn cv-btn-info', '鉴赏');
        viewBtn.type = 'button';
        viewBtn.addEventListener('click', () => {
          openPortraitLightbox({
            src: item.fullUrl || item.url,
            fallbackSrc: item.url,
            caption: `${item.source} · ${item.title}`,
            actionLabel: '选用并压缩入库',
            onAction: () => applyBlobOrUrl(item.url, item.source, item.fullUrl || item.url)
          });
        });
        const useBtn = el('button', 'cv-btn cv-btn-primary', '选用');
        useBtn.type = 'button';
        useBtn.addEventListener('click', () => applyBlobOrUrl(item.url, item.source, item.fullUrl || item.url));
        acts.append(viewBtn, useBtn);

        card.append(im, cap, acts);
        grid.appendChild(card);
      }
      nextPageBtn.disabled = false;
      nextPageBtn.textContent = `换一批 (第${pageNum + 1}批)`;
    } catch (_) {
      statusHint.textContent = '抓取过程出错，请查看顶部红色报错通知或「运行日志」页。';
    } finally {
      searchBtn.disabled = false;
    }
  };

  searchBtn.addEventListener('click', () => runSearch(1));
  nextPageBtn.addEventListener('click', () => {
    if (qInput.value.trim() !== lastQuery) runSearch(1);
    else runSearch(currentPage + 1);
  });
  qInput.addEventListener('keydown', (ev) => {
    if (ev.key === 'Enter') {
      ev.preventDefault();
      runSearch(1);
    }
  });

  searchCard.append(searchRow, srcRow, statusHint, grid);
  modal.appendChild(searchCard);

  // Local upload + clipboard paste + direct URL
  const localCard = el('div', 'cv-card');
  localCard.appendChild(el('div', '', '本地相册上传 / 粘贴截图 / 自定义链接（自动压成 WebP）'));
  const fileRow = el('div', 'cv-row');
  const fileInp = document.createElement('input');
  fileInp.type = 'file';
  fileInp.accept = 'image/*';
  fileInp.className = 'cv-file-hidden';
  fileInp.addEventListener('change', () => {
    const f = fileInp.files?.[0];
    if (f) {
      applyBlobOrUrl(f, '本地上传');
      fileInp.value = '';
    }
  });
  const pickLocalBtn = el('button', 'cv-btn cv-btn-primary cv-btn-sm', '选择本地 / 相册图片');
  pickLocalBtn.type = 'button';
  pickLocalBtn.addEventListener('click', () => fileInp.click());
  fileRow.append(pickLocalBtn, fileInp);

  const urlRow = el('div', 'cv-row');
  const urlInp = el('input', 'cv-input');
  urlInp.type = 'url';
  urlInp.style.flex = '1';
  urlInp.placeholder = '或粘贴图片直链 https://...';
  const urlBtn = el('button', 'cv-btn cv-btn-info cv-btn-sm', '加载压缩');
  urlBtn.type = 'button';
  urlBtn.addEventListener('click', () => {
    const u = urlInp.value.trim();
    if (!u) {
      showToast('请先输入图片直链地址', 'error');
      return;
    }
    applyBlobOrUrl(u, '外部链接');
  });
  urlRow.append(urlInp, urlBtn);
  localCard.append(fileRow, urlRow, el('div', 'cv-muted', '提示：电脑端在此窗口按 Ctrl+V 可直接粘贴截图并压缩入库。'));
  modal.appendChild(localCard);

  const onPaste = (ev) => {
    const items = ev.clipboardData?.items;
    if (!items) return;
    for (const it of items) {
      if (it.type.startsWith('image/')) {
        const blob = it.getAsFile();
        if (blob) {
          ev.preventDefault();
          applyBlobOrUrl(blob, '剪贴板截图');
          return;
        }
      }
    }
  };
  document.addEventListener('paste', onPaste);

  const cleanup = () => {
    document.removeEventListener('paste', onPaste);
    closeSubModal();
  };
  closeBtn.addEventListener('click', cleanup);
  overlay.addEventListener('click', (ev) => {
    if (ev.target === overlay) cleanup();
  });

  overlay.appendChild(modal);
  document.body.appendChild(overlay);
}

// ========================
// Review / Manual Edit / Diff & History Rollback Modal
// ========================
export function openEditorModal(initialData, { title = '', diffFrom = null, onSaved = null, onDismissed = null, isPendingDraft = false } = {}) {
  closeSubModal();
  const store = getStore();
  const isExisting = Boolean(initialData?.id && store.records?.[initialData.id]);
  const prevName = isExisting ? String(store.records?.[initialData.id]?.name || '').trim() : '';
  const data = {
    id: initialData?.id || '',
    name: initialData?.name || '',
    work: initialData?.work || '',
    folderId: initialData?.folderId || '',
    template: initialData?.template || store.defaultTemplate || 'nsfw_harem',
    keys: Array.isArray(initialData?.keys) ? initialData.keys.join(', ') : (initialData?.keys || ''),
    tags: Array.isArray(initialData?.tags) ? initialData.tags.join(', ') : (initialData?.tags || ''),
    look: initialData?.look || '',
    persona: initialData?.persona || '',
    q1: initialData?.q1 || '',
    q2: initialData?.q2 || '',
    q3: initialData?.q3 || '',
    extraField: initialData?.extraField || '',
    history: Array.isArray(initialData?.history) ? initialData.history : []
  };

  const overlay = el('div', 'cv-sub-overlay');
  overlay.id = SUB_OVERLAY_ID;
  const modal = el('div', 'cv-sub-modal');

  const head = el('div', 'cv-row');
  head.style.justifyContent = 'space-between';
  const titleEl = el('div', 'cv-sub-title', title || (isExisting ? `编辑绿灯档案 · ${data.name}` : '新建 / 验收角色绿灯档案'));
  const dismissEditor = () => {
    closeSubModal();
    if (isPendingDraft && data.name) {
      showToast(`「${data.name}」草稿已暂存，随时可点聊天徽章或主档案库顶部恢复编辑`, 'info');
    }
    if (typeof onDismissed === 'function') onDismissed();
  };
  const closeBtn = el('button', 'cv-btn cv-btn-sm', '关闭');
  closeBtn.type = 'button';
  closeBtn.addEventListener('click', dismissEditor);
  head.append(titleEl, closeBtn);
  modal.appendChild(head);

  const tplSpec = getTemplateSpec(data.template);
  const allTpls = listAllTemplates();
  const allFolders = listLibraryFolders();
  const validFolderId = allFolders.some((f) => f.id === data.folderId) ? data.folderId : '';
  data.folderId = validFolderId;
  const fields = [
    { key: 'name', label: '角色名称（必填）', type: 'input', ph: '例如：阿尔托莉雅' },
    { key: 'work', label: '原作文娱作品', type: 'input', ph: '例如：Fate系列' },
    {
      key: 'folderId',
      label: '所属文件夹（独立于标签与作品筛选，可随时调整）',
      type: 'select',
      opts: [['', '未归类（不放入文件夹）'], ...allFolders.map((f) => [f.id, `📁 ${f.name}`])]
    },
    { key: 'template', label: '档案模板类型', type: 'select', opts: allTpls.map((t) => [t.id, t.builtin ? t.name : `[自定义] ${t.name}`]) },
    { key: 'keys', label: '绿灯触发关键词（逗号分隔，建议含简称/别名）', type: 'input', ph: '例如：阿尔托莉雅, 呆毛王, Saber' },
    { key: 'tags', label: '自定义标签 / 编队分组（逗号分隔，选填）', type: 'input', ph: '例如：踢馆一队, 奇幻' },
    { key: 'look', label: '外貌身材与标志配饰', type: 'textarea', ph: tplSpec.lookHint },
    { key: 'persona', label: '性格底色、第一人称自称与反差表现', type: 'textarea', ph: tplSpec.personaHint },
    { key: 'q1', label: '原味语料① · 平时常态台词', type: 'input', ph: tplSpec.q1Hint },
    { key: 'q2', label: `原味语料② · ${tplSpec.q2Label}`, type: 'input', ph: tplSpec.q2Hint },
    { key: 'q3', label: `原味语料③ · ${tplSpec.q3Label}`, type: 'input', ph: tplSpec.q3Hint },
    { key: 'extraField', label: tplSpec.extraLabel, type: 'textarea', ph: tplSpec.extraHint }
  ];

  const ctrls = {};
  for (const f of fields) {
    const wrap = el('label', 'cv-field');
    wrap.appendChild(el('span', '', f.label));

    if (diffFrom) {
      const oldRaw = Array.isArray(diffFrom[f.key]) ? diffFrom[f.key].join(', ') : String(diffFrom[f.key] || '');
      const newRaw = String(data[f.key] || '');
      if (oldRaw && oldRaw !== newRaw) {
        wrap.appendChild(el('div', 'cv-diff-old', `旧值：${oldRaw}`));
      }
    }

    let c;
    if (f.type === 'select') {
      c = el('select', 'cv-select');
      for (const [val, lbl] of f.opts) {
        const o = document.createElement('option');
        o.value = val;
        o.textContent = lbl;
        if (data[f.key] === val) o.selected = true;
        c.appendChild(o);
      }
    } else if (f.type === 'textarea') {
      c = el('textarea', 'cv-textarea');
      c.value = data[f.key];
      c.placeholder = f.ph || '';
    } else {
      c = el('input', 'cv-input');
      c.type = 'text';
      c.value = data[f.key];
      c.placeholder = f.ph || '';
    }
    wrap.appendChild(c);
    modal.appendChild(wrap);
    ctrls[f.key] = c;
  }

  if (isExisting && data.history.length > 0) {
    const histCard = el('div', 'cv-card');
    histCard.appendChild(el('div', '', `历史版本快照（保留最近 ${data.history.length} 版，支持一键回滚）`));
    const hRow = el('div', 'cv-row');
    data.history.forEach((snap, idx) => {
      const ts = new Date(snap.savedAt || Date.now()).toLocaleString();
      const rb = el('button', 'cv-btn cv-btn-sm cv-btn-warn', `回滚至版本 #${idx + 1} (${ts})`);
      rb.type = 'button';
      rb.addEventListener('click', async () => {
        await runWithStatus(`回滚「${data.name}」至版本 #${idx + 1}`, async () => {
          const { record } = rollbackRecord(data.id, idx);
          if (hasWorldbookWriteCapability()) {
            const synced = await getSyncedNameSet();
            if (synced.has(record.name)) {
              await syncRecordToChatWorldbook(record);
            }
          }
          showToast(`已将「${record.name}」回滚至历史版本 #${idx + 1}`, 'success', { logAction: '历史版本回滚' });
          closeSubModal();
          if (activeRefresh) activeRefresh();
        });
      });
      hRow.appendChild(rb);
    });
    histCard.appendChild(hRow);
    modal.appendChild(histCard);
  }

  const syncChkWrap = el('label', 'cv-row');
  syncChkWrap.style.fontSize = '12px';
  const syncChk = document.createElement('input');
  syncChk.type = 'checkbox';
  syncChk.checked = hasWorldbookWriteCapability();
  syncChk.disabled = !hasWorldbookWriteCapability();
  syncChkWrap.append(syncChk, el('span', '', hasWorldbookWriteCapability() ? '保存时同步写入当前聊天绿灯世界书' : '未检测到酒馆助手，仅保存至独立主档案库'));
  modal.appendChild(syncChkWrap);

  const foot = el('div', 'cv-row');
  foot.style.justifyContent = 'flex-end';
  const cancelBtn = el('button', 'cv-btn', isPendingDraft ? '稍后验收（暂存草稿）' : '取消');
  cancelBtn.type = 'button';
  cancelBtn.addEventListener('click', dismissEditor);
  const saveBtn = el('button', 'cv-btn cv-btn-primary', '保存档案');
  saveBtn.type = 'button';
  saveBtn.addEventListener('click', async () => {
    const payload = { id: data.id || undefined };
    for (const k of Object.keys(ctrls)) payload[k] = ctrls[k].value.trim();
    if (!payload.name) {
      showToast('角色名称不能为空', 'error');
      ctrls.name.focus();
      return;
    }
    saveBtn.disabled = true;
    saveBtn.textContent = '保存中...';
    try {
      await runWithStatus(`保存档案「${payload.name}」`, async () => {
        const { record, isUpdate } = upsertRecord(payload, { pushHistory: true });
        if (syncChk.checked && hasWorldbookWriteCapability()) {
          await syncRecordToChatWorldbook(record);
          // If renamed an existing character, remove orphaned old worldbook entry without muting
          if (prevName && prevName !== record.name) {
            await unsyncRecordFromChatWorldbook(prevName, { mute: false }).catch(() => false);
          }
        }
        closeSubModal();
        showToast(`已${isUpdate ? '更新' : '保存'}「${record.name}」${syncChk.checked ? '并同步至当前聊天绿灯世界书' : ''}`, 'success', {
          logAction: isUpdate ? '更新角色档案' : '新建角色档案'
        });
        if (store.autoFetchPortrait && !record.portraitMeta) {
          tryAutoFetchPortraitForRecord(record).then((ok) => {
            if (ok) {
              showToast(`已为「${record.name}」自动抓取并压缩立绘`, 'info');
              if (activeRefresh) activeRefresh();
            }
          });
        }
        if (onSaved) onSaved(record);
        refreshBadgesSavedState((nm) => Boolean(findRecordByName(nm)) && !findPendingDraftByName(nm));
        if (activeRefresh) activeRefresh();
      });
    } catch (_) {
      saveBtn.disabled = false;
      saveBtn.textContent = '保存档案';
    }
  });
  foot.append(cancelBtn, saveBtn);
  modal.appendChild(foot);

  overlay.addEventListener('click', (ev) => {
    // Prevent accidental mobile tap outside from dismissing unsaved review drafts!
    if (ev.target === overlay && !isPendingDraft) dismissEditor();
  });
  overlay.appendChild(modal);
  document.body.appendChild(overlay);
}

// ========================
// AI Build / Incremental Update Flow (with Template Switch & Rewrite Support)
// ========================
export async function triggerAiProfileFlow({
  name,
  work = '',
  existing = null,
  rawSourceText = '',
  extraNote = '',
  template = null,
  rewriteForTemplate = false
}) {
  const store = getStore();
  const tpl = template || existing?.template || store.defaultTemplate || 'nsfw_harem';
  const tplSpec = getTemplateSpec(tpl);
  const mode = store.archiveMode || 'review';
  const label = existing
    ? `AI更新「${name}」(${tplSpec.name})`
    : `AI建档「${name || '设定提炼'}」(${tplSpec.name})`;

  try {
    const draft = await runWithStatus(label, () =>
      aiGenerateProfile({
        name,
        work,
        template: tpl,
        existing,
        rawSourceText,
        extraNote,
        rewriteForTemplate
      })
    );

    if (mode === 'auto') {
      const { record, isUpdate } = upsertRecord({ ...draft, id: existing?.id }, { pushHistory: true });
      let synced = false;
      if (hasWorldbookWriteCapability()) {
        try {
          await syncRecordToChatWorldbook(record);
          synced = true;
        } catch (e) {
          addLog('error', `自动同步世界书失败「${record.name}」`, e.message || String(e));
        }
      }
      if (store.autoFetchPortrait && !record.portraitMeta) {
        await tryAutoFetchPortraitForRecord(record);
      }
      showToast(
        `AI 建档完成：已自动${isUpdate ? '更新' : '存入'}「${record.name}」${synced ? '并同步至当前聊天世界书' : ''}`,
        'success',
        { logAction: label }
      );
      if (activeRefresh) activeRefresh();
      return record;
    }

    addLog('success', label, '草稿已生成，打开验收编辑界面');
    savePendingDraft({ mode: existing ? 'update' : 'new', draft, chatId: getSTContext()?.chatId || '' });
    openEditorModal(
      { ...draft, id: existing?.id || '', history: existing?.history || [] },
      {
        title: existing
          ? `AI 更新预览（模板：${tplSpec.name}）· ${draft.name}`
          : `AI 建档预览与验收（模板：${tplSpec.name}）· ${draft.name}`,
        diffFrom: existing || null,
        isPendingDraft: true
      }
    );
    return null;
  } catch (_) {
    return null;
  }
}

function openAiUpdateOptionsModal(rec) {
  closeSubModal();
  const allTpls = listAllTemplates();
  const curTplId = rec.template || getStore().defaultTemplate || 'nsfw_harem';

  const overlay = el('div', 'cv-sub-overlay');
  overlay.id = SUB_OVERLAY_ID;
  const modal = el('div', 'cv-sub-modal');
  modal.style.maxWidth = '460px';

  const head = el('div', 'cv-row');
  head.style.justifyContent = 'space-between';
  const titleEl = el('div', 'cv-sub-title', `AI 更新设置 · ${rec.name}`);
  const closeBtn = el('button', 'cv-btn cv-btn-sm', '取消');
  closeBtn.type = 'button';
  closeBtn.addEventListener('click', () => closeSubModal());
  head.append(titleEl, closeBtn);

  const tplSel = el('select', 'cv-select');
  for (const t of allTpls) {
    tplSel.appendChild(new Option(t.builtin ? t.name : `[自定义] ${t.name}`, t.id));
  }
  tplSel.value = allTpls.some((t) => t.id === curTplId) ? curTplId : allTpls[0].id;

  const rewriteWrap = el('label', 'cv-row');
  rewriteWrap.style.fontSize = '12px';
  const rewriteChk = document.createElement('input');
  rewriteChk.type = 'checkbox';
  rewriteChk.checked = false;
  rewriteWrap.append(rewriteChk, el('span', '', '按所选模板全面重构所有字段（保留角色身份与核心底色）'));

  tplSel.addEventListener('change', () => {
    if (tplSel.value !== curTplId) rewriteChk.checked = true;
  });

  const noteInp = el('textarea', 'cv-textarea');
  noteInp.placeholder = '选填补充指令（例如：补充刚觉醒的新形态、加强口癖还原、按新模板重写敏感带等）';
  noteInp.style.minHeight = '64px';

  const f1 = el('label', 'cv-field');
  f1.append(el('span', '', '选择生成模板（支持切换为任意内置或自定义模板）'), tplSel);
  const f2 = el('label', 'cv-field');
  f2.append(el('span', '', '本次更新补充说明（选填）'), noteInp);

  const foot = el('div', 'cv-row');
  foot.style.justifyContent = 'flex-end';
  const goBtn = el('button', 'cv-btn cv-btn-primary', '开始 AI 更新');
  goBtn.type = 'button';
  goBtn.addEventListener('click', () => {
    const pickedTpl = tplSel.value;
    const rewrite = rewriteChk.checked || pickedTpl !== curTplId;
    const extraNote = noteInp.value.trim();
    closeSubModal();
    triggerAiProfileFlow({
      name: rec.name,
      work: rec.work,
      existing: rec,
      template: pickedTpl,
      extraNote,
      rewriteForTemplate: rewrite
    });
  });
  foot.append(goBtn);

  modal.append(head, f1, rewriteWrap, f2, foot);
  overlay.addEventListener('click', (ev) => {
    if (ev.target === overlay) closeSubModal();
  });
  overlay.appendChild(modal);
  document.body.appendChild(overlay);
}


function openTemplateEditorModal(initialTpl = null, onSaved = null) {
  closeSubModal();
  const base = BUILTIN_TEMPLATES.general_rp;
  const isEdit = Boolean(initialTpl?.id && !initialTpl.builtin);
  const tpl = {
    id: isEdit ? initialTpl.id : '',
    name: isEdit ? initialTpl.name : (initialTpl?.name ? `${initialTpl.name} - 副本` : ''),
    category: String(initialTpl?.category || '').trim(),
    promptRules: initialTpl?.promptRules || '',
    lookHint: initialTpl?.lookHint || base.lookHint,
    personaHint: initialTpl?.personaHint || base.personaHint,
    q1Hint: initialTpl?.q1Hint || base.q1Hint,
    q2Label: initialTpl?.q2Label || '反差或情绪台词',
    q2Hint: initialTpl?.q2Hint || base.q2Hint,
    q3Label: initialTpl?.q3Label || '失态或深层台词',
    q3Hint: initialTpl?.q3Hint || base.q3Hint,
    extraLabel: initialTpl?.extraLabel || '扩展设定与能力',
    extraHint: initialTpl?.extraHint || base.extraHint,
    wbExtraSection: initialTpl?.wbExtraSection || '扩展设定与专属能力',
    wbExtraKey: initialTpl?.wbExtraKey || '核心扩展细节'
  };

  const overlay = el('div', 'cv-sub-overlay');
  overlay.id = SUB_OVERLAY_ID;
  const modal = el('div', 'cv-sub-modal');

  const head = el('div', 'cv-row');
  head.style.justifyContent = 'space-between';
  const titleEl = el('div', 'cv-sub-title', isEdit ? `编辑自定义模板 · ${tpl.name}` : '新建自定义建档模板');
  const closeBtn = el('button', 'cv-btn cv-btn-sm', '取消');
  closeBtn.type = 'button';
  closeBtn.addEventListener('click', () => closeSubModal());
  head.append(titleEl, closeBtn);
  modal.appendChild(head);

  const quickRow = el('div', 'cv-row');
  const fillNsfwBtn = el('button', 'cv-btn cv-btn-sm', '填入色情后宫模板底稿');
  fillNsfwBtn.type = 'button';
  const fillGenBtn = el('button', 'cv-btn cv-btn-sm', '填入通用防OOC模板底稿');
  fillGenBtn.type = 'button';
  quickRow.append(fillNsfwBtn, fillGenBtn);
  modal.appendChild(quickRow);

  const specs = [
    { key: 'name', label: '模板名称（必填）', type: 'input', ph: '例如：奇幻冒险战斗模板 / 现代校园恋爱模板' },
    { key: 'category', label: '模板分类（选填，便于按分类快速筛选）', type: 'input', ph: '例如：仙侠玄幻 / 克苏鲁 / 现代都市 / 后宫唤灵' },
    {
      key: 'promptRules',
      label: '自定义总提示词 / 写作风格规范（AI 手动建档、更新与自动建档协议都会严格遵守）',
      type: 'textarea',
      ph: '写下你对 AI 的专门要求，例如：着重描写战斗流派、武器属性、弱点与阵营立场；保持冷峻写实文风……'
    },
    { key: 'lookHint', label: '外貌字段 (look) 生成提示语', type: 'textarea' },
    { key: 'personaHint', label: '性格字段 (persona) 生成提示语', type: 'textarea' },
    { key: 'q1Hint', label: '语料① (q1) 生成提示语', type: 'input' },
    { key: 'q2Label', label: '语料② 字段名称（显示在编辑页与世界书）', type: 'input' },
    { key: 'q2Hint', label: '语料② (q2) 生成提示语', type: 'input' },
    { key: 'q3Label', label: '语料③ 字段名称（显示在编辑页与世界书）', type: 'input' },
    { key: 'q3Hint', label: '语料③ (q3) 生成提示语', type: 'input' },
    { key: 'extraLabel', label: '扩展字段名称（显示在编辑页）', type: 'input' },
    { key: 'extraHint', label: '扩展字段 (extra) 生成提示语', type: 'textarea' },
    { key: 'wbExtraSection', label: '世界书末段一级分组名（YAML 键）', type: 'input' },
    { key: 'wbExtraKey', label: '世界书末段子字段名（YAML 键）', type: 'input' }
  ];

  const ctrls = {};
  for (const s of specs) {
    const w = el('label', 'cv-field');
    w.appendChild(el('span', '', s.label));
    const c = s.type === 'textarea' ? el('textarea', 'cv-textarea') : el('input', 'cv-input');
    if (s.type !== 'textarea') c.type = 'text';
    if (s.key === 'promptRules') c.style.minHeight = '86px';
    c.value = tpl[s.key] || '';
    c.placeholder = s.ph || '';
    w.appendChild(c);
    if (s.key === 'category') {
      const existingCats = listTemplateCategories();
      if (existingCats.length > 0) {
        const catQuickRow = el('div', 'cv-row');
        catQuickRow.style.gap = '4px';
        catQuickRow.appendChild(el('span', 'cv-muted', '快速选已有分类：'));
        for (const catName of existingCats) {
          const cb = el('button', 'cv-btn cv-btn-xs', catName);
          cb.type = 'button';
          cb.addEventListener('click', () => {
            c.value = catName;
          });
          catQuickRow.appendChild(cb);
        }
        w.appendChild(catQuickRow);
      }
    }
    modal.appendChild(w);
    ctrls[s.key] = c;
  }

  const fillFrom = (src) => {
    for (const k of Object.keys(ctrls)) {
      if (k === 'name' && ctrls.name.value.trim()) continue;
      if (src[k] !== undefined) ctrls[k].value = k === 'name' ? `${src.name} - 自定义` : src[k];
    }
  };
  fillNsfwBtn.addEventListener('click', () => fillFrom(BUILTIN_TEMPLATES.nsfw_harem));
  fillGenBtn.addEventListener('click', () => fillFrom(BUILTIN_TEMPLATES.general_rp));

  const foot = el('div', 'cv-row');
  foot.style.justifyContent = 'flex-end';
  const saveBtn = el('button', 'cv-btn cv-btn-primary', '保存自定义模板');
  saveBtn.type = 'button';
  saveBtn.addEventListener('click', async () => {
    const payload = { id: tpl.id };
    for (const k of Object.keys(ctrls)) payload[k] = ctrls[k].value.trim();
    if (!payload.name) {
      showToast('模板名称不能为空', 'error');
      ctrls.name.focus();
      return;
    }
    const saved = upsertCustomTemplate(payload);
    closeSubModal();
    showToast(`已保存自定义模板「${saved.name}」`, 'success', { logAction: '保存自定义模板' });
    const s = getStore();
    if (s.defaultTemplate === saved.id && s.autoBindProtocolWorldbook && hasWorldbookWriteCapability()) {
      await syncProtocolEntryToChatWorldbook(saved.id).catch(() => {});
    }
    if (typeof onSaved === 'function') onSaved(saved);
  });
  foot.appendChild(saveBtn);
  modal.appendChild(foot);

  overlay.addEventListener('click', (ev) => {
    if (ev.target === overlay) closeSubModal();
  });
  overlay.appendChild(modal);
  document.body.appendChild(overlay);
}


function openTemplateImportModal(onImported = null) {
  closeSubModal();
  const overlay = el('div', 'cv-sub-overlay');
  overlay.id = SUB_OVERLAY_ID;
  const modal = el('div', 'cv-sub-modal');

  const head = el('div', 'cv-row');
  head.style.justifyContent = 'space-between';
  const titleEl = el('div', 'cv-sub-title', '导入角色建档模板（JSON 文件 / 直接粘贴 AI 回复）');
  const closeBtn = el('button', 'cv-btn cv-btn-sm', '关闭');
  closeBtn.type = 'button';
  closeBtn.addEventListener('click', () => closeSubModal());
  head.append(titleEl, closeBtn);

  const fileRow = el('div', 'cv-row');
  const fileInp = document.createElement('input');
  fileInp.type = 'file';
  fileInp.accept = '.json,application/json,text/plain';
  fileInp.className = 'cv-file-hidden';
  const pickFileBtn = el('button', 'cv-btn cv-btn-info cv-btn-sm', '选择模板 JSON 文件');
  pickFileBtn.type = 'button';
  pickFileBtn.addEventListener('click', () => fileInp.click());
  const parseBtn = el('button', 'cv-btn cv-btn-primary cv-btn-sm', '解析预览');
  parseBtn.type = 'button';
  const clearBtn = el('button', 'cv-btn cv-btn-sm', '清空');
  clearBtn.type = 'button';
  fileRow.append(pickFileBtn, parseBtn, clearBtn, fileInp);

  const pasteArea = el('textarea', 'cv-textarea');
  pasteArea.style.minHeight = '145px';
  pasteArea.placeholder =
    '可直接粘贴模板 JSON，或直接粘贴 AI 生成的整段回复（自动识别 ```json 代码块、单模板对象、模板数组或备份文件）。';

  const previewBox = el('div', 'cv-card cv-surface-soft');
  const previewText = el('div', 'cv-muted', '选择文件或粘贴内容后点击「解析预览」即可查看将要导入的模板。');
  previewBox.appendChild(previewText);

  const setDefWrap = el('label', 'cv-row');
  setDefWrap.style.fontSize = '12px';
  const setDefChk = document.createElement('input');
  setDefChk.type = 'checkbox';
  setDefChk.checked = false;
  setDefWrap.append(setDefChk, el('span', '', '导入完成后自动将首套导入模板设为当前默认模板'));

  const actRow = el('div', 'cv-row');
  actRow.style.display = 'none';
  const importCopyBtn = el('button', 'cv-btn cv-btn-primary cv-btn-sm', '确认导入');
  importCopyBtn.type = 'button';
  const importOverwriteBtn = el('button', 'cv-btn cv-btn-warn cv-btn-sm', '覆盖同名模板');
  importOverwriteBtn.type = 'button';
  const importSkipBtn = el('button', 'cv-btn cv-btn-info cv-btn-sm', '仅导入新增（跳过同名）');
  importSkipBtn.type = 'button';
  actRow.append(importCopyBtn, importOverwriteBtn, importSkipBtn);

  let currentAnalysis = null;

  const runParse = () => {
    const raw = pasteArea.value.trim();
    if (!raw) {
      currentAnalysis = null;
      previewText.textContent = '请先选择模板 JSON 文件或粘贴 JSON 内容。';
      actRow.style.display = 'none';
      return;
    }
    try {
      currentAnalysis = analyzeTemplatesImport(raw);
      const freshNames = currentAnalysis.fresh.map((t) => `「${t.name}」`).join('、');
      const conflictNames = currentAnalysis.conflicts.map((c) => `「${c.incoming.name}」`).join('、');
      const parts = [`共识别 ${currentAnalysis.total} 套有效模板：`];
      if (currentAnalysis.fresh.length) parts.push(`新增 ${currentAnalysis.fresh.length} 套（${freshNames}）`);
      if (currentAnalysis.conflicts.length) parts.push(`同名/同ID冲突 ${currentAnalysis.conflicts.length} 套（${conflictNames}）`);
      previewText.textContent = parts.join(' ｜ ');
      previewText.className = 'cv-muted cv-text-strong';

      actRow.style.display = 'flex';
      if (currentAnalysis.conflicts.length > 0) {
        importCopyBtn.textContent = '导入全部（同名存为副本）';
        importOverwriteBtn.style.display = 'inline-flex';
        importSkipBtn.style.display = currentAnalysis.fresh.length > 0 ? 'inline-flex' : 'none';
      } else {
        importCopyBtn.textContent = `确认导入 (${currentAnalysis.total} 套)`;
        importOverwriteBtn.style.display = 'none';
        importSkipBtn.style.display = 'none';
      }
    } catch (err) {
      currentAnalysis = null;
      previewText.textContent = `解析失败：${err.message || err}`;
      previewText.className = 'cv-muted cv-text-danger';
      actRow.style.display = 'none';
    }
  };

  fileInp.addEventListener('change', async () => {
    const f = fileInp.files?.[0];
    if (!f) return;
    try {
      pasteArea.value = await f.text();
      runParse();
    } catch (err) {
      showToast(`读取文件失败：${err.message || err}`, 'error');
    }
    fileInp.value = '';
  });

  parseBtn.addEventListener('click', runParse);
  clearBtn.addEventListener('click', () => {
    pasteArea.value = '';
    currentAnalysis = null;
    previewText.textContent = '已清空，请重新选择文件或粘贴模板 JSON。';
    previewText.className = 'cv-muted';
    actRow.style.display = 'none';
  });

  const commitImport = async (strategy) => {
    if (!currentAnalysis) return;
    try {
      const res = applyTemplatesImport(currentAnalysis, strategy);
      let switchedDefault = '';
      const s = getStore();
      if (setDefChk.checked && res.importedTemplates.length > 0) {
        s.defaultTemplate = res.importedTemplates[0].id;
        saveStore(s);
        switchedDefault = res.importedTemplates[0].name;
      }
      if (s.pluginEnabled !== false && s.autoBindProtocolWorldbook && hasWorldbookWriteCapability()) {
        const affectedDef =
          Boolean(switchedDefault) || res.importedTemplates.some((t) => t.id === s.defaultTemplate);
        if (affectedDef) {
          await syncProtocolEntryToChatWorldbook(s.defaultTemplate).catch(() => {});
        }
      }
      closeSubModal();
      showToast(
        `模板导入完成：新增 ${res.added} 套，覆盖 ${res.overwritten} 套，跳过 ${res.skipped} 套${
          switchedDefault ? `（已设「${switchedDefault}」为默认）` : ''
        }`,
        'success',
        { logAction: '导入角色模板' }
      );
      if (typeof onImported === 'function') onImported(res);
    } catch (err) {
      showToast(`导入模板失败：${err.message || err}`, 'error');
    }
  };

  importCopyBtn.addEventListener('click', () => commitImport('copy'));
  importOverwriteBtn.addEventListener('click', () => commitImport('overwrite'));
  importSkipBtn.addEventListener('click', () => commitImport('skip'));

  modal.append(
    head,
    el('div', 'cv-muted', '支持导入本插件导出的模板 JSON，或直接把外部 AI 按说明书生成的成品 JSON 回复整段粘贴进来。'),
    fileRow,
    pasteArea,
    previewBox,
    setDefWrap,
    actRow
  );

  overlay.addEventListener('click', (ev) => {
    if (ev.target === overlay) closeSubModal();
  });
  overlay.appendChild(modal);
  document.body.appendChild(overlay);
}


function openAiTemplateMakerModal(onSaved = null) {
  closeSubModal();
  const store = getStore();
  const allTemplates = listAllTemplates();
  const activePreset = getActiveApiPreset();
  const apiDesc = activePreset
    ? `预设「${activePreset.name}」(${activePreset.provider === 'host' ? '酒馆主模型' : (activePreset.model || '未填模型')})`
    : store.api?.provider === 'host'
      ? '酒馆当前主模型'
      : (store.api?.model ? `自定义接口 (${store.api.model})` : '未配置自定义模型（将尝试回退酒馆主模型）');

  const overlay = el('div', 'cv-sub-overlay');
  overlay.id = SUB_OVERLAY_ID;
  const modal = el('div', 'cv-sub-modal');
  modal.style.maxWidth = '580px';

  const head = el('div', 'cv-row');
  head.style.justifyContent = 'space-between';
  const titleEl = el('div', 'cv-sub-title', 'AI 制作角色建档模板助手');
  const closeBtn = el('button', 'cv-btn cv-btn-sm', '关闭');
  closeBtn.type = 'button';
  closeBtn.addEventListener('click', () => closeSubModal());
  head.append(titleEl, closeBtn);

  const baseSel = el('select', 'cv-select');
  for (const t of allTemplates) {
    baseSel.appendChild(new Option(t.builtin ? `[内置] ${t.name}` : `[自定义] ${t.name}`, t.id));
  }
  baseSel.value = allTemplates.some((t) => t.id === store.defaultTemplate) ? store.defaultTemplate : 'general_rp';

  const reqInp = el('textarea', 'cv-textarea');
  reqInp.style.minHeight = '76px';
  reqInp.placeholder =
    '写下你对新模板的具体要求，例如：\n「修仙宗门长老专用模板：强调灵根资质、修为境界、功法弱点、古风高傲第一人称自称，语料②写破防嘴硬台词，语料③写道心失守台词」';

  const fBase = el('label', 'cv-field');
  fBase.append(el('span', '', '参考基准模板（作为字段示例发给 AI）'), baseSel);
  const fReq = el('label', 'cv-field');
  fReq.append(el('span', '', '你的模板定制要求（会直接拼入发给 AI 的规范提示词）'), reqInp);

  // Mode 1: Direct one-click generation via configured API preset
  const directCard = el('div', 'cv-card cv-card-info');
  const directRow = el('div', 'cv-row');
  directRow.style.justifyContent = 'space-between';
  const directBtn = el('button', 'cv-btn cv-btn-primary cv-btn-sm', '⚡ 用当前接口一键生成成品模板');
  directBtn.type = 'button';
  directBtn.addEventListener('click', async () => {
    const req = reqInp.value.trim();
    if (!req) {
      showToast('请先填写你的模板定制要求', 'error');
      reqInp.focus();
      return;
    }
    directBtn.disabled = true;
    try {
      const draftTpl = await runWithStatus('AI 生成自定义建档模板', () =>
        aiGenerateCustomTemplate({ requirement: req, baseTemplateId: baseSel.value })
      );
      showToast(`已生成成品模板「${draftTpl.name}」，请确认后保存`, 'success', { logAction: 'AI 生成角色模板' });
      openTemplateEditorModal({ ...draftTpl, id: '', builtin: false }, onSaved);
    } catch (_) {
      directBtn.disabled = false;
    }
  });
  directRow.append(el('strong', '', '方式一：插件内直出'), directBtn);
  directCard.append(
    directRow,
    el('div', 'cv-muted', `当前推理接口：${apiDesc}。生成后自动打开模板编辑窗预览微调，点保存即生效。`)
  );

  // Mode 2: Copy / Download full AI specification for ANY external AI (ChatGPT / Claude / Gemini / DeepSeek)
  const extCard = el('div', 'cv-card');
  extCard.appendChild(el('strong', '', '方式二：复制规范给外部 AI（ChatGPT / Claude / Gemini / DeepSeek）'));
  extCard.appendChild(
    el(
      'div',
      'cv-muted',
      '已内置完整的插件机制说明、13 项字段约束、YAML 防报错红线与参考示例；把下方内容发给任意 AI，它就能直接输出可一键导入的成品 JSON。'
    )
  );

  const specPreview = el('textarea', 'cv-textarea');
  specPreview.readOnly = true;
  specPreview.style.minHeight = '160px';
  specPreview.style.fontSize = '11.5px';
  specPreview.style.fontFamily = 'ui-monospace, SFMono-Regular, Menlo, Consolas, monospace';

  const refreshSpecPreview = () => {
    specPreview.value = buildAiTemplateSpecGuide({
      baseTemplateId: baseSel.value,
      requirement: reqInp.value.trim(),
      includeWrapperPrompt: true
    });
  };
  baseSel.addEventListener('change', refreshSpecPreview);
  reqInp.addEventListener('input', refreshSpecPreview);
  refreshSpecPreview();

  const extBtns = el('div', 'cv-row');
  const copySpecBtn = el('button', 'cv-btn cv-btn-success cv-btn-sm', '一键复制发给外部 AI');
  copySpecBtn.type = 'button';
  copySpecBtn.addEventListener('click', async () => {
    try {
      await copyTextWithFallback(specPreview.value);
      showToast('已复制完整 AI 制模说明书与需求提示词，直接粘贴给任意 AI 即可', 'success', {
        logAction: '复制 AI 制模提示词'
      });
    } catch (err) {
      specPreview.focus();
      if (typeof specPreview.select === 'function') specPreview.select();
      showToast(err.message || '复制失败，请手动全选下方内容复制', 'error');
    }
  });

  const dlMdBtn = el('button', 'cv-btn cv-btn-info cv-btn-sm', '下载说明书 (.md)');
  dlMdBtn.type = 'button';
  dlMdBtn.addEventListener('click', () => {
    const md = buildAiTemplateSpecGuide({
      baseTemplateId: baseSel.value,
      requirement: reqInp.value.trim(),
      includeWrapperPrompt: false
    });
    downloadText(md, 'character-vault-ai-template-guide.md', 'text/markdown;charset=utf-8');
    showToast('已下载 AI 制模说明书（可直接作为附件上传给任意 AI）', 'success', { logAction: '下载 AI 制模说明书' });
  });

  const goImportBtn = el('button', 'cv-btn cv-btn-warn cv-btn-sm', '去粘贴导入 AI 成品 JSON →');
  goImportBtn.type = 'button';
  goImportBtn.addEventListener('click', () => openTemplateImportModal(onSaved));

  extBtns.append(copySpecBtn, dlMdBtn, goImportBtn);
  extCard.append(extBtns, specPreview);

  modal.append(head, fBase, fReq, directCard, extCard);

  overlay.addEventListener('click', (ev) => {
    if (ev.target === overlay) closeSubModal();
  });
  overlay.appendChild(modal);
  document.body.appendChild(overlay);
}

function openTemplateCategoriesModal(onChanged = null) {
  closeSubModal();
  const overlay = el('div', 'cv-sub-overlay');
  overlay.id = SUB_OVERLAY_ID;
  const modal = el('div', 'cv-sub-modal');
  modal.style.maxWidth = '460px';

  const head = el('div', 'cv-row');
  head.style.justifyContent = 'space-between';
  const titleEl = el('div', 'cv-sub-title', '管理模板分类');
  const closeBtn = el('button', 'cv-btn cv-btn-sm', '完成');
  closeBtn.type = 'button';
  closeBtn.addEventListener('click', () => closeSubModal());
  head.append(titleEl, closeBtn);

  const addRow = el('div', 'cv-row');
  const newCatInp = el('input', 'cv-input');
  newCatInp.type = 'text';
  newCatInp.style.flex = '1';
  newCatInp.placeholder = '输入新分类名称（如：仙侠玄幻 / 克苏鲁 / 现代都市）';
  const addCatBtn = el('button', 'cv-btn cv-btn-primary cv-btn-sm', '+ 新建分类');
  addCatBtn.type = 'button';
  addRow.append(newCatInp, addCatBtn);

  const listWrap = el('div', 'cv-compact-list');

  const renderList = () => {
    listWrap.textContent = '';
    const cats = listTemplateCategories();
    const allTpls = listAllTemplates();
    if (!cats.length) {
      listWrap.appendChild(el('div', 'cv-muted', '暂无模板分类，可在上方直接新建。'));
      return;
    }
    for (const catName of cats) {
      const customCnt = allTpls.filter((t) => !t.builtin && String(t.category || '').trim() === catName).length;
      const builtinCnt = allTpls.filter((t) => t.builtin && String(t.category || '').trim() === catName).length;
      const row = el('div', 'cv-compact-row');
      const info = el('div', 'cv-compact-info');
      info.append(
        el('span', 'cv-compact-name', catName),
        el('span', 'cv-pill', `${customCnt + builtinCnt} 套`)
      );
      if (builtinCnt > 0) info.appendChild(el('span', 'cv-pill', '含内置'));

      const acts = el('div', 'cv-compact-acts');
      const renBtn = el('button', 'cv-btn cv-btn-xs cv-btn-info', '重命名');
      renBtn.type = 'button';
      renBtn.addEventListener('click', () => {
        const next = window.prompt(`重命名模板分类「${catName}」：`, catName);
        if (!next || !next.trim() || next.trim() === catName) return;
        try {
          renameTemplateCategory(catName, next.trim());
          showToast(`已将分类「${catName}」重命名为「${next.trim()}」`, 'success', { logAction: '重命名模板分类' });
          renderList();
          if (typeof onChanged === 'function') onChanged();
        } catch (err) {
          showToast(err.message || String(err), 'error');
        }
      });

      const delBtn = el('button', 'cv-btn cv-btn-xs cv-btn-danger', '删除');
      delBtn.type = 'button';
      delBtn.addEventListener('click', () => {
        if (!window.confirm(`确认删除模板分类「${catName}」吗？（该分类下的自定义模板不会删除，将自动移回「未分类」）`)) return;
        const { movedToUncategorized } = deleteTemplateCategory(catName);
        showToast(
          `已删除模板分类「${catName}」${movedToUncategorized ? `（${movedToUncategorized} 套自定义模板已移回未分类）` : ''}`,
          'info',
          { logAction: '删除模板分类' }
        );
        renderList();
        if (typeof onChanged === 'function') onChanged();
      });

      acts.append(renBtn, delBtn);
      row.append(info, acts);
      listWrap.appendChild(row);
    }
  };

  const doAddCat = () => {
    const nm = newCatInp.value.trim();
    if (!nm) return;
    try {
      addTemplateCategory(nm);
      newCatInp.value = '';
      showToast(`已新建模板分类「${nm}」`, 'success', { logAction: '新建模板分类' });
      renderList();
      if (typeof onChanged === 'function') onChanged();
    } catch (err) {
      showToast(err.message || String(err), 'error');
    }
  };
  addCatBtn.addEventListener('click', doAddCat);
  newCatInp.addEventListener('keydown', (ev) => {
    if (ev.key === 'Enter') {
      ev.preventDefault();
      doAddCat();
    }
  });

  renderList();
  modal.append(
    head,
    el('div', 'cv-muted', '删除分类仅将该分类下的自定义模板移回「未分类」，绝不会删除模板本身。'),
    addRow,
    listWrap
  );
  overlay.addEventListener('click', (ev) => {
    if (ev.target === overlay) closeSubModal();
  });
  overlay.appendChild(modal);
  document.body.appendChild(overlay);
  newCatInp.focus();
}

function openLibraryFoldersModal(onChanged = null) {
  closeSubModal();
  const overlay = el('div', 'cv-sub-overlay');
  overlay.id = SUB_OVERLAY_ID;
  const modal = el('div', 'cv-sub-modal');
  modal.style.maxWidth = '460px';

  const head = el('div', 'cv-row');
  head.style.justifyContent = 'space-between';
  const titleEl = el('div', 'cv-sub-title', '管理档案库文件夹');
  const closeBtn = el('button', 'cv-btn cv-btn-sm', '完成');
  closeBtn.type = 'button';
  closeBtn.addEventListener('click', () => closeSubModal());
  head.append(titleEl, closeBtn);

  const addRow = el('div', 'cv-row');
  const newFldInp = el('input', 'cv-input');
  newFldInp.type = 'text';
  newFldInp.style.flex = '1';
  newFldInp.placeholder = '输入新文件夹名（如：主力后宫 / 反派阵营 / 待攻略）';
  const addFldBtn = el('button', 'cv-btn cv-btn-primary cv-btn-sm', '+ 新建文件夹');
  addFldBtn.type = 'button';
  addRow.append(newFldInp, addFldBtn);

  const listWrap = el('div', 'cv-compact-list');

  const renderList = () => {
    listWrap.textContent = '';
    const folders = listLibraryFolders();
    const records = listRecords();
    if (!folders.length) {
      listWrap.appendChild(el('div', 'cv-muted', '还没有自定义文件夹，在上方输入名称即可新建。文件夹与标签/作品筛选互不冲突。'));
      return;
    }
    for (const f of folders) {
      const cnt = records.filter((r) => r.folderId === f.id).length;
      const row = el('div', 'cv-compact-row');
      const info = el('div', 'cv-compact-info');
      info.append(
        el('span', 'cv-compact-name', `📁 ${f.name}`),
        el('span', 'cv-pill', `${cnt} 人`)
      );

      const acts = el('div', 'cv-compact-acts');
      const renBtn = el('button', 'cv-btn cv-btn-xs cv-btn-info', '重命名');
      renBtn.type = 'button';
      renBtn.addEventListener('click', () => {
        const next = window.prompt(`重命名文件夹「${f.name}」：`, f.name);
        if (!next || !next.trim() || next.trim() === f.name) return;
        try {
          upsertLibraryFolder({ id: f.id, name: next.trim() });
          showToast(`已将文件夹重命名为「${next.trim()}」`, 'success', { logAction: '重命名档案文件夹' });
          renderList();
          if (typeof onChanged === 'function') onChanged();
        } catch (err) {
          showToast(err.message || String(err), 'error');
        }
      });

      const delBtn = el('button', 'cv-btn cv-btn-xs cv-btn-danger', '删除');
      delBtn.type = 'button';
      delBtn.addEventListener('click', () => {
        if (!window.confirm(`确认删除文件夹「${f.name}」吗？（文件夹内的 ${cnt} 名角色档案绝不会被删除，将自动移回「未归类」）`)) return;
        const { movedBackCount } = deleteLibraryFolder(f.id);
        showToast(
          `已删除文件夹「${f.name}」${movedBackCount ? `（${movedBackCount} 名角色已移回未归类）` : ''}`,
          'info',
          { logAction: '删除档案文件夹' }
        );
        renderList();
        if (typeof onChanged === 'function') onChanged();
      });

      acts.append(renBtn, delBtn);
      row.append(info, acts);
      listWrap.appendChild(row);
    }
  };

  const doAddFolder = () => {
    const nm = newFldInp.value.trim();
    if (!nm) return;
    try {
      const { folder } = upsertLibraryFolder({ name: nm });
      newFldInp.value = '';
      showToast(`已新建文件夹「${folder.name}」`, 'success', { logAction: '新建档案文件夹' });
      renderList();
      if (typeof onChanged === 'function') onChanged();
    } catch (err) {
      showToast(err.message || String(err), 'error');
    }
  };
  addFldBtn.addEventListener('click', doAddFolder);
  newFldInp.addEventListener('keydown', (ev) => {
    if (ev.key === 'Enter') {
      ev.preventDefault();
      doAddFolder();
    }
  });

  renderList();
  modal.append(
    head,
    el('div', 'cv-muted', '文件夹用于按个人习惯归档角色（与标签筛选、作品筛选、搜索独立叠加，互不冲突）；删除文件夹绝不删除角色档案。'),
    addRow,
    listWrap
  );
  overlay.addEventListener('click', (ev) => {
    if (ev.target === overlay) closeSubModal();
  });
  overlay.appendChild(modal);
  document.body.appendChild(overlay);
  newFldInp.focus();
}

function openMoveRecordFolderModal(rec, onMoved = null) {
  closeSubModal();
  const overlay = el('div', 'cv-sub-overlay');
  overlay.id = SUB_OVERLAY_ID;
  const modal = el('div', 'cv-sub-modal');
  modal.style.maxWidth = '420px';

  const head = el('div', 'cv-row');
  head.style.justifyContent = 'space-between';
  const titleEl = el('div', 'cv-sub-title', `归类至文件夹 · ${rec.name}`);
  const closeBtn = el('button', 'cv-btn cv-btn-sm', '取消');
  closeBtn.type = 'button';
  closeBtn.addEventListener('click', () => closeSubModal());
  head.append(titleEl, closeBtn);

  const curFolder = getLibraryFolderById(rec.folderId);
  const curHint = el(
    'div',
    'cv-muted',
    curFolder ? `当前所在文件夹：📁 ${curFolder.name}（点击下方任意项立即移动）` : '当前状态：未归类（点击下方文件夹立即归入）'
  );

  const listWrap = el('div', 'cv-compact-list');

  const moveTo = (folderId, label) => {
    try {
      assignRecordToFolder(rec.id, folderId);
      closeSubModal();
      showToast(folderId ? `已将「${rec.name}」移入文件夹「${label}」` : `已将「${rec.name}」移出文件夹（未归类）`, 'success', {
        logAction: '移动角色文件夹'
      });
      if (typeof onMoved === 'function') onMoved();
    } catch (err) {
      showToast(err.message || String(err), 'error');
    }
  };

  // Unfiled option
  const unfiledRow = el('div', 'cv-compact-row');
  const unfiledInfo = el('div', 'cv-compact-info');
  unfiledInfo.append(el('span', 'cv-compact-name', '未归类（移出文件夹）'));
  if (!curFolder) unfiledInfo.appendChild(el('span', 'cv-pill cv-pill-sync', '当前'));
  const unfiledBtn = el('button', `cv-btn cv-btn-xs ${!curFolder ? '' : 'cv-btn-warn'}`, !curFolder ? '当前所在' : '移至未归类');
  unfiledBtn.type = 'button';
  unfiledBtn.disabled = !curFolder;
  unfiledBtn.addEventListener('click', () => moveTo('', '未归类'));
  unfiledRow.append(unfiledInfo, unfiledBtn);
  listWrap.appendChild(unfiledRow);

  for (const f of listLibraryFolders()) {
    const isCur = curFolder?.id === f.id;
    const row = el('div', 'cv-compact-row');
    const info = el('div', 'cv-compact-info');
    info.append(el('span', 'cv-compact-name', `📁 ${f.name}`));
    if (isCur) info.appendChild(el('span', 'cv-pill cv-pill-sync', '当前'));
    const pickBtn = el('button', `cv-btn cv-btn-xs ${isCur ? '' : 'cv-btn-primary'}`, isCur ? '当前所在' : '移入此夹');
    pickBtn.type = 'button';
    pickBtn.disabled = isCur;
    pickBtn.addEventListener('click', () => moveTo(f.id, f.name));
    row.append(info, pickBtn);
    listWrap.appendChild(row);
  }

  // Quick create & move in 1 step
  const quickRow = el('div', 'cv-row');
  const quickInp = el('input', 'cv-input');
  quickInp.type = 'text';
  quickInp.style.flex = '1';
  quickInp.placeholder = '或输入新文件夹名并直接移入...';
  const quickBtn = el('button', 'cv-btn cv-btn-success cv-btn-sm', '新建并移入');
  quickBtn.type = 'button';
  const doQuick = () => {
    const nm = quickInp.value.trim();
    if (!nm) return;
    try {
      const { folder } = upsertLibraryFolder({ name: nm });
      moveTo(folder.id, folder.name);
    } catch (err) {
      showToast(err.message || String(err), 'error');
    }
  };
  quickBtn.addEventListener('click', doQuick);
  quickInp.addEventListener('keydown', (ev) => {
    if (ev.key === 'Enter') {
      ev.preventDefault();
      doQuick();
    }
  });
  quickRow.append(quickInp, quickBtn);

  modal.append(head, curHint, listWrap, quickRow);
  overlay.addEventListener('click', (ev) => {
    if (ev.target === overlay) closeSubModal();
  });
  overlay.appendChild(modal);
  document.body.appendChild(overlay);
}

// ========================
// Main Character Vault Drawer
// ========================
export function openVaultModal(initialTab = 'library') {
  closeVaultModal();
  let currentTab = initialTab;
  let folderFilter = '__ALL__'; // '__ALL__' | '__UNFILED__' | folderId (independent of work/tag/search)
  let searchText = '';
  let workFilter = '__ALL__';
  let tagFilter = '__ALL__';
  let onlySynced = false;
  let batchSelectMode = false;
  let tplCategoryFilter = '__ALL__'; // '__ALL__' | '__UNCATEGORIZED__' | categoryName
  let tplSearchText = '';
  let logFilter = 'all';
  const selectedIds = new Set();
  let syncedNames = new Set();
  let scannedCandidates = [];
  let importAnalysis = null;
  let batchAbort = null;

  const overlay = el('div', 'cv-overlay');
  overlay.id = OVERLAY_ID;
  overlay.setAttribute('role', 'dialog');
  overlay.setAttribute('aria-modal', 'true');

  const modal = el('div', 'cv-modal');

  const header = el('div', 'cv-header');
  const titleWrap = el('div', 'cv-title');
  const masterBadge = el('span', 'cv-badge-ver', '');
  const updateHeaderState = () => {
    const enabled = getStore().pluginEnabled !== false;
    masterBadge.textContent = enabled ? 'v1.7.2 独立版' : 'v1.7.2 · 总开关已关';
    masterBadge.style.background = enabled ? 'rgba(255, 255, 255, 0.2)' : 'rgba(244, 63, 94, 0.85)';
  };
  titleWrap.append(el('span', '', '万界角色档案库'), masterBadge);
  updateHeaderState();

  const headerActs = el('div', 'cv-header-acts');
  const themeOrder = Object.keys(PANEL_THEMES);
  const quickThemeBtn = el('button', 'cv-btn cv-btn-sm cv-header-btn', '');
  quickThemeBtn.type = 'button';
  quickThemeBtn.title = '一键切换面板主题风格（全部 6 套主题也可在「接口与设置」挑选）';
  const updateQuickThemeBtn = () => {
    const t = PANEL_THEMES[getActivePanelThemeId()] || PANEL_THEMES.light;
    quickThemeBtn.textContent = `${t.icon} ${t.label}`;
  };
  updateQuickThemeBtn();
  quickThemeBtn.addEventListener('click', () => {
    const curId = getActivePanelThemeId();
    const nextId = themeOrder[(themeOrder.indexOf(curId) + 1) % themeOrder.length];
    const nextTheme = setPanelTheme(nextId);
    updateQuickThemeBtn();
    showToast(`已切换面板主题：${nextTheme.icon} ${nextTheme.label}`, 'info', { duration: 1800 });
    if (currentTab === 'settings') renderBodyOnly();
  });

  const closeBtn = el('button', 'cv-btn cv-btn-sm cv-header-btn', '关闭');
  closeBtn.type = 'button';
  headerActs.append(quickThemeBtn, closeBtn);
  header.append(titleWrap, headerActs);

  const tabsBar = el('div', 'cv-tabs');
  const body = el('div', 'cv-body');

  const notifyPluginStateChanged = () => {
    updateHeaderState();
    try {
      window.dispatchEvent(new CustomEvent('cv:plugin-state-changed'));
    } catch (_) {}
  };

  let charBindSearch = '';
  let charBindOnlyBound = false;

  const tabDefs = [
    ['library', '主档案库'],
    ['build', '扫描与建档'],
    ['templates', '建档模板'],
    ['bindings', '绑定与开关'],
    ['io', '导入 / 导出'],
    ['settings', '接口与设置'],
    ['logs', '运行日志']
  ];

  const renderTabs = () => {
    tabsBar.textContent = '';
    const errCount = getLogs().filter((l) => l.level === 'error').length;
    const isOff = getStore().pluginEnabled === false;
    for (const [key, label] of tabDefs) {
      let displayLabel = label;
      if (key === 'logs' && errCount > 0) displayLabel = `${label} (${errCount}错)`;
      else if (key === 'bindings' && isOff) displayLabel = `${label} (已关)`;
      const b = el('button', `cv-btn cv-btn-sm ${currentTab === key ? 'cv-btn-primary' : ''}`, displayLabel);
      b.type = 'button';
      b.addEventListener('click', () => {
        currentTab = key;
        renderAll();
      });
      tabsBar.appendChild(b);
    }
  };

  // --- TAB 1: LIBRARY ---
  const renderLibraryTab = async () => {
    const records = listRecords();
    const folders = listLibraryFolders();
    const folderMap = new Map(folders.map((f) => [f.id, f]));
    if (folderFilter !== '__ALL__' && folderFilter !== '__UNFILED__' && !folderMap.has(folderFilter)) {
      folderFilter = '__ALL__';
    }
    const works = Array.from(new Set(records.map((r) => r.work || '未分类'))).sort();
    const allTags = Array.from(new Set(records.flatMap((r) => r.tags || []))).sort();

    const getFiltered = () =>
      records.filter((r) => {
        const hasValidFolder = Boolean(r.folderId && folderMap.has(r.folderId));
        if (folderFilter === '__UNFILED__' && hasValidFolder) return false;
        if (folderFilter !== '__ALL__' && folderFilter !== '__UNFILED__' && r.folderId !== folderFilter) return false;
        if (workFilter !== '__ALL__' && (r.work || '未分类') !== workFilter) return false;
        if (tagFilter !== '__ALL__' && !(r.tags || []).includes(tagFilter)) return false;
        if (onlySynced && !syncedNames.has(r.name)) return false;
        if (searchText) {
          const hay = `${r.name} ${r.work} ${(r.keys || []).join(' ')} ${(r.tags || []).join(' ')}`.toLowerCase();
          if (!hay.includes(searchText.toLowerCase())) return false;
        }
        return true;
      });

    // --- Independent Folder Classification Bar (Orthogonal to Tags & Work Filter) ---
    const folderCard = el('div', 'cv-card');
    folderCard.style.padding = '8px 10px';
    const folderHead = el('div', 'cv-row');
    folderHead.style.justifyContent = 'space-between';
    const fldTitle = el('span', 'cv-muted cv-label-strong', `📁 文件夹分类（独立于标签与作品筛选，支持叠加组合）`);
    const manageFldBtn = el('button', 'cv-btn cv-btn-xs cv-btn-info', folders.length ? '管理 / 新建文件夹' : '+ 新建文件夹');
    manageFldBtn.type = 'button';
    manageFldBtn.addEventListener('click', () => openLibraryFoldersModal(() => renderBodyOnly()));
    folderHead.append(fldTitle, manageFldBtn);

    const folderBar = el('div', 'cv-folder-bar');
    const unfiledCount = records.filter((r) => !r.folderId || !folderMap.has(r.folderId)).length;
    const makeFldChip = (val, label) => {
      const active = folderFilter === val;
      const b = el('button', `cv-btn cv-btn-xs ${active ? 'cv-btn-primary' : ''}`, label);
      b.type = 'button';
      b.addEventListener('click', () => {
        folderFilter = val;
        renderBodyOnly();
      });
      return b;
    };
    folderBar.appendChild(makeFldChip('__ALL__', `📂 全部 (${records.length})`));
    folderBar.appendChild(makeFldChip('__UNFILED__', `未归类 (${unfiledCount})`));
    for (const f of folders) {
      const cnt = records.filter((r) => r.folderId === f.id).length;
      folderBar.appendChild(makeFldChip(f.id, `📁 ${f.name} (${cnt})`));
    }
    folderCard.append(folderHead, folderBar);
    body.appendChild(folderCard);

    const toolbar = el('div', 'cv-card');
    const topRow = el('div', 'cv-row');
    const searchInp = el('input', 'cv-input');
    searchInp.type = 'search';
    searchInp.style.flex = '1';
    searchInp.style.minWidth = '150px';
    searchInp.placeholder = '搜索角色名 / 作品 / 关键词 / 标签...';
    searchInp.value = searchText;

    const workSel = el('select', 'cv-select cv-select-inline');
    workSel.appendChild(new Option(`全部作品 (${works.length})`, '__ALL__'));
    for (const w of works) workSel.appendChild(new Option(w, w));
    workSel.value = workFilter;

    const tagSel = el('select', 'cv-select cv-select-inline');
    tagSel.appendChild(new Option(`全部标签 (${allTags.length})`, '__ALL__'));
    for (const t of allTags) tagSel.appendChild(new Option(t, t));
    tagSel.value = tagFilter;

    topRow.append(searchInp, workSel, tagSel);

    const subRow = el('div', 'cv-row');
    const onlySyncedWrap = el('label', 'cv-row');
    onlySyncedWrap.style.fontSize = '12px';
    const onlyChk = document.createElement('input');
    onlyChk.type = 'checkbox';
    onlyChk.checked = onlySynced;
    onlySyncedWrap.append(onlyChk, el('span', '', `仅看本聊已同步 (${syncedNames.size})`));

    const newBtn = el('button', 'cv-btn cv-btn-sm cv-btn-primary', '+ 手动建档');
    newBtn.type = 'button';
    newBtn.addEventListener('click', () => {
      const preFolderId = folderFilter !== '__ALL__' && folderFilter !== '__UNFILED__' ? folderFilter : '';
      openEditorModal({ folderId: preFolderId });
    });

    const batchSyncBtn = el('button', 'cv-btn cv-btn-sm cv-btn-success', '');
    batchSyncBtn.type = 'button';
    batchSyncBtn.addEventListener('click', async () => {
      const curFiltered = getFiltered();
      if (!curFiltered.length) return;
      batchSyncBtn.disabled = true;
      try {
        await runWithStatus(`批量同步 ${curFiltered.length} 名角色到当前聊天世界书`, async () => {
          let ok = 0;
          for (const r of curFiltered) {
            await syncRecordToChatWorldbook(r);
            ok++;
          }
          showToast(`已将 ${ok} 名角色同步为当前聊天绿灯世界书条目`, 'success', { logAction: '批量同步世界书' });
          renderAll();
        });
      } catch (_) {
        batchSyncBtn.disabled = false;
      }
    });

    const batchManageBtn = el('button', `cv-btn cv-btn-sm ${batchSelectMode ? 'cv-btn-danger' : 'cv-btn-warn'}`, batchSelectMode ? '退出批量管理' : '批量管理');
    batchManageBtn.type = 'button';
    batchManageBtn.disabled = !records.length;
    batchManageBtn.addEventListener('click', () => {
      batchSelectMode = !batchSelectMode;
      selectedIds.clear();
      renderBodyOnly();
    });

    const storeNow = getStore();
    const isCompact = storeNow.libraryViewMode === 'compact';
    const viewToggleBtn = el(
      'button',
      `cv-btn cv-btn-sm ${isCompact ? 'cv-btn-primary' : 'cv-btn-info'}`,
      isCompact ? '切回卡片视图' : '紧凑横栏视图'
    );
    viewToggleBtn.type = 'button';
    viewToggleBtn.addEventListener('click', () => {
      const s = getStore();
      s.libraryViewMode = s.libraryViewMode === 'compact' ? 'card' : 'compact';
      saveStore(s);
      renderBodyOnly();
    });

    subRow.append(onlySyncedWrap, viewToggleBtn, newBtn, batchSyncBtn, batchManageBtn);
    toolbar.append(topRow, subRow);

    let selAllBtn = null;
    let delBatchBtn = null;
    let moveBatchBtn = null;
    if (batchSelectMode) {
      const batchBar = el('div', 'cv-row cv-batch-bar');
      selAllBtn = el('button', 'cv-btn cv-btn-sm', '');
      selAllBtn.type = 'button';
      selAllBtn.addEventListener('click', () => {
        for (const r of getFiltered()) selectedIds.add(r.id);
        renderLibraryResultsOnly();
      });
      const clearSelBtn = el('button', 'cv-btn cv-btn-sm', '取消全选');
      clearSelBtn.type = 'button';
      clearSelBtn.addEventListener('click', () => {
        selectedIds.clear();
        renderLibraryResultsOnly();
      });

      const moveTargetSel = el('select', 'cv-select cv-select-inline');
      moveTargetSel.appendChild(new Option('目标：未归类（移出文件夹）', ''));
      for (const f of folders) moveTargetSel.appendChild(new Option(`目标：📁 ${f.name}`, f.id));
      moveBatchBtn = el('button', 'cv-btn cv-btn-sm cv-btn-info', '批量移入文件夹');
      moveBatchBtn.type = 'button';
      moveBatchBtn.addEventListener('click', () => {
        const ids = Array.from(selectedIds);
        if (!ids.length) return;
        const targetId = moveTargetSel.value;
        const targetLabel = targetId ? (folderMap.get(targetId)?.name || targetId) : '未归类';
        const moved = assignRecordsToFolderBatch(ids, targetId);
        selectedIds.clear();
        showToast(
          targetId ? `已将 ${moved} 名角色批量移入文件夹「${targetLabel}」` : `已将 ${moved} 名角色批量移回「未归类」`,
          'success',
          { logAction: '批量移动档案文件夹' }
        );
        renderBodyOnly();
      });

      delBatchBtn = el('button', 'cv-btn cv-btn-sm cv-btn-danger', '');
      delBatchBtn.type = 'button';
      delBatchBtn.addEventListener('click', async () => {
        const targets = records.filter((r) => selectedIds.has(r.id));
        if (!targets.length) return;
        if (!window.confirm(`确认彻底删除选中的 ${targets.length} 名角色（含本地立绘，并同步清除当前聊天世界书中对应条目）？`)) return;
        await runWithStatus(`批量删除 ${targets.length} 名角色`, async () => {
          const names = targets.map((r) => r.name);
          for (const r of targets) await deleteRecord(r.id);
          const wbDel = await unsyncRecordsBatchFromChatWorldbook(names).catch(() => 0);
          selectedIds.clear();
          batchSelectMode = false;
          showToast(`已批量删除 ${targets.length} 名角色，并同步清除聊天世界书 ${wbDel} 条条目`, 'success', {
            logAction: '批量删除角色'
          });
          renderAll();
        });
      });
      batchBar.append(selAllBtn, clearSelBtn, moveTargetSel, moveBatchBtn, delBatchBtn);
      toolbar.appendChild(batchBar);
    }

    body.appendChild(toolbar);

    const resultsSlot = el('div', '');
    resultsSlot.style.cssText = 'display:flex;flex-direction:column;gap:10px;';
    body.appendChild(resultsSlot);

    const renderLibraryResultsOnly = () => {
      const filtered = getFiltered();
      batchSyncBtn.textContent = `同步当前 ${filtered.length} 人到本聊`;
      batchSyncBtn.disabled = !filtered.length || !hasWorldbookWriteCapability();
      if (selAllBtn) selAllBtn.textContent = `全选当前 (${filtered.length})`;
      if (moveBatchBtn) {
        moveBatchBtn.textContent = `移入文件夹 (${selectedIds.size})`;
        moveBatchBtn.disabled = selectedIds.size === 0;
      }
      if (delBatchBtn) {
        delBatchBtn.textContent = `确认删除已选 ${selectedIds.size} 人（含世界书条目）`;
        delBatchBtn.disabled = selectedIds.size === 0;
      }

      resultsSlot.textContent = '';

      // Pending unsaved drafts banner (so accidental modal close / lag NEVER loses a draft!)
      const pendingList = listPendingDrafts();
      if (pendingList.length > 0) {
        const pCard = el('div', 'cv-card cv-card-warn');
        const pHead = el('div', 'cv-row');
        pHead.style.justifyContent = 'space-between';
        const pTitle = el('div', 'cv-text-warn', `⏳ 待验收角色草稿 (${pendingList.length} 份) — 误关弹窗可随时恢复编辑或一键入库`);
        pTitle.style.cssText = 'font-size:12.5px;font-weight:700;';
        const pHeadActs = el('div', 'cv-row');
        const saveAllDraftBtn = el('button', 'cv-btn cv-btn-sm cv-btn-success', '全部一键入库');
        saveAllDraftBtn.type = 'button';
        saveAllDraftBtn.addEventListener('click', async () => {
          await runWithStatus(`一键入库 ${pendingList.length} 份待验收草稿`, async () => {
            let ok = 0;
            const needPic = [];
            const storeCfg = getStore();
            for (const item of pendingList) {
              const ex = findRecordByName(item.draft.name);
              const { record } = upsertRecord({ ...item.draft, id: ex?.id }, { pushHistory: true });
              if (hasWorldbookWriteCapability()) {
                await syncRecordToChatWorldbook(record).catch(() => {});
              }
              if (storeCfg.autoFetchPortrait && !record.portraitMeta) needPic.push(record);
              ok++;
            }
            clearAllPendingDrafts();
            refreshBadgesSavedState((nm) => Boolean(findRecordByName(nm)) && !findPendingDraftByName(nm));
            showToast(
              `已一键入库 ${ok} 份角色草稿并同步当前聊天世界书${needPic.length ? '（后台自动抓立绘中）' : ''}`,
              'success',
              { logAction: '待验收草稿一键入库' }
            );
            renderAll();
            if (needPic.length) {
              (async () => {
                let picOk = 0;
                for (const r of needPic) {
                  if (await tryAutoFetchPortraitForRecord(r)) picOk++;
                }
                if (picOk > 0) {
                  showToast(`已自动为 ${picOk} 名新入库角色抓取并压缩立绘`, 'info');
                  if (activeRefresh) activeRefresh();
                }
              })();
            }
          });
        });
        const clrAllDraftBtn = el('button', 'cv-btn cv-btn-sm', '清空待验收');
        clrAllDraftBtn.type = 'button';
        clrAllDraftBtn.addEventListener('click', () => {
          clearAllPendingDrafts();
          refreshBadgesSavedState((nm) => Boolean(findRecordByName(nm)) && !findPendingDraftByName(nm));
          renderLibraryResultsOnly();
        });
        pHeadActs.append(saveAllDraftBtn, clrAllDraftBtn);
        pHead.append(pTitle, pHeadActs);
        pCard.appendChild(pHead);

        for (const item of pendingList) {
          const row = el('div', 'cv-row cv-draft-row');
          const lbl = el(
            'span',
            'cv-text-warn-2',
            `${item.mode === 'update' ? '↻ [更新] ' : '✦ [新档] '}${item.draft.name}${item.draft.work ? ` · ${item.draft.work}` : ''}`
          );
          lbl.style.cssText = 'font-size:12px;font-weight:600;';
          const rBtns = el('div', 'cv-row');
          const editD = el('button', 'cv-btn cv-btn-sm cv-btn-primary', '恢复编辑');
          editD.type = 'button';
          editD.addEventListener('click', () => {
            const ex = findRecordByName(item.draft.name);
            openEditorModal(
              { ...item.draft, id: ex?.id || '', history: ex?.history || [] },
              {
                title: ex ? `恢复编辑角色更新 · ${item.draft.name}` : `恢复编辑新角色草稿 · ${item.draft.name}`,
                diffFrom: ex || null,
                isPendingDraft: true
              }
            );
          });
          const impD = el('button', 'cv-btn cv-btn-sm cv-btn-success', '直接入库');
          impD.type = 'button';
          impD.addEventListener('click', async () => {
            await runWithStatus(`入库草稿「${item.draft.name}」`, async () => {
              const ex = findRecordByName(item.draft.name);
              const { record } = upsertRecord({ ...item.draft, id: ex?.id }, { pushHistory: true });
              if (hasWorldbookWriteCapability()) {
                await syncRecordToChatWorldbook(record).catch(() => {});
              }
              removePendingDraftByName(record.name);
              refreshBadgesSavedState((nm) => Boolean(findRecordByName(nm)) && !findPendingDraftByName(nm));
              const shouldPic = getStore().autoFetchPortrait && !record.portraitMeta;
              showToast(`已入库「${record.name}」${shouldPic ? '（正在自动抓取立绘）' : ''}`, 'success', { logAction: '草稿直接入库' });
              renderAll();
              if (shouldPic) {
                tryAutoFetchPortraitForRecord(record).then((ok) => {
                  if (ok) {
                    showToast(`已为「${record.name}」自动抓取并压缩立绘`, 'info');
                    if (activeRefresh) activeRefresh();
                  }
                });
              }
            });
          });
          const ignD = el('button', 'cv-btn cv-btn-sm', '忽略');
          ignD.type = 'button';
          ignD.addEventListener('click', () => {
            removePendingDraftByName(item.draft.name);
            refreshBadgesSavedState((nm) => Boolean(findRecordByName(nm)) && !findPendingDraftByName(nm));
            renderLibraryResultsOnly();
          });
          rBtns.append(editD, impD, ignD);
          row.append(lbl, rBtns);
          pCard.appendChild(row);
        }
        resultsSlot.appendChild(pCard);
      }

      if (!filtered.length) {
        const empty = el('div', 'cv-card');
        empty.appendChild(el('div', 'cv-muted', records.length ? '当前筛选条件下没有匹配的角色档案。' : '主档案库还是空的，去「扫描与建档」一键扫描聊天或点「+ 手动建档」添加第一位角色吧！'));
        resultsSlot.appendChild(empty);
        return;
      }

      const curChatIdForMute = getSTContext()?.chatId || '';
      const grid = el('div', isCompact ? 'cv-compact-list' : 'cv-grid');
      for (const rec of filtered) {
        const isSynced = syncedNames.has(rec.name);
        const isMutedHere = !isSynced && isCharacterMutedInChat(curChatIdForMute, rec.name);

        if (isCompact) {
          const row = el('div', 'cv-compact-row');
          if (batchSelectMode) {
            const chk = document.createElement('input');
            chk.type = 'checkbox';
            chk.className = 'cv-char-check';
            chk.checked = selectedIds.has(rec.id);
            chk.addEventListener('change', () => {
              if (chk.checked) selectedIds.add(rec.id);
              else selectedIds.delete(rec.id);
              renderLibraryResultsOnly();
            });
            row.appendChild(chk);
          }

          const miniAv = el('div', 'cv-mini-avatar', rec.name.slice(0, 1));
          miniAv.title = '点击大图鉴赏（看原图）或设置立绘';
          let thumbSrc = '';
          let originSrc = '';
          miniAv.addEventListener('click', () => {
            if (originSrc || thumbSrc) {
              openPortraitLightbox({
                src: originSrc || thumbSrc,
                fallbackSrc: thumbSrc,
                caption: `${rec.name}${rec.work ? ` · ${rec.work}` : ''}`,
                actionLabel: '更换 / 重搜立绘',
                onAction: () => openPortraitModal(rec, () => renderAll())
              });
            } else {
              openPortraitModal(rec, () => renderAll());
            }
          });
          const isUrlMode = rec.portraitMeta?.mode === 'url' && Boolean(rec.portraitMeta?.url);
          (isUrlMode ? Promise.resolve(null) : getPortrait(rec.id)).then((p) => {
            const u = p?.dataUrl || (isUrlMode ? rec.portraitMeta.url : '');
            if (!u) return;
            thumbSrc = u;
            originSrc = rec.portraitMeta?.originUrl || u;
            miniAv.textContent = '';
            const im = document.createElement('img');
            if (isUrlMode) im.referrerPolicy = 'no-referrer';
            im.src = u;
            im.alt = rec.name;
            miniAv.appendChild(im);
          });

          const info = el('div', 'cv-compact-info');
          const nameSpan = el('span', 'cv-compact-name', rec.name);
          info.appendChild(nameSpan);
          const recFld = rec.folderId ? folderMap.get(rec.folderId) : null;
          if (recFld) info.appendChild(el('span', 'cv-pill cv-pill-folder', `📁 ${recFld.name}`));
          if (rec.work) info.appendChild(el('span', 'cv-pill', rec.work));
          if (isSynced) info.appendChild(el('span', 'cv-pill cv-pill-sync', '已同步'));
          else if (isMutedHere) info.appendChild(el('span', 'cv-pill', '本聊已排除'));

          const cActs = el('div', 'cv-compact-acts');
          const syncBtn = el('button', `cv-btn cv-btn-xs ${isSynced ? 'cv-btn-warn' : 'cv-btn-success'}`, isSynced ? '移出' : '同步');
          syncBtn.type = 'button';
          syncBtn.disabled = !hasWorldbookWriteCapability();
          syncBtn.addEventListener('click', async () => {
            syncBtn.disabled = true;
            try {
              await runWithStatus(`${isSynced ? '移出' : '同步'}「${rec.name}」`, async () => {
                if (isSynced) {
                  await unsyncRecordFromChatWorldbook(rec.name);
                  showToast(`已将「${rec.name}」移出当前聊天世界书`, 'info', { logAction: '移出聊天世界书' });
                } else {
                  await syncRecordToChatWorldbook(rec);
                  showToast(`已将「${rec.name}」同步为当前聊天绿灯条目`, 'success', { logAction: '同步聊天世界书' });
                }
                renderAll();
              });
            } catch (_) {
              syncBtn.disabled = false;
            }
          });
          const updBtn = el('button', 'cv-btn cv-btn-xs cv-btn-info', '更新');
          updBtn.type = 'button';
          updBtn.addEventListener('click', () => openAiUpdateOptionsModal(rec));
          const fldBtn = el('button', 'cv-btn cv-btn-xs', '夹');
          fldBtn.type = 'button';
          fldBtn.title = '归类到文件夹';
          fldBtn.addEventListener('click', () => openMoveRecordFolderModal(rec, () => renderBodyOnly()));
          const picBtn = el('button', 'cv-btn cv-btn-xs', '图');
          picBtn.type = 'button';
          picBtn.title = '立绘管理';
          picBtn.addEventListener('click', () => openPortraitModal(rec, () => renderAll()));
          const edBtn = el('button', 'cv-btn cv-btn-xs', '编');
          edBtn.type = 'button';
          edBtn.title = '编辑档案';
          edBtn.addEventListener('click', () => openEditorModal(rec));
          const dlBtn = el('button', 'cv-btn cv-btn-xs cv-btn-danger', '删');
          dlBtn.type = 'button';
          dlBtn.addEventListener('click', async () => {
            if (!window.confirm(`确认删除「${rec.name}」并同步清除其本地立绘和当前聊天世界书对应条目吗？`)) return;
            await runWithStatus(`删除角色「${rec.name}」`, async () => {
              await deleteRecord(rec.id);
              const removedWb = await unsyncRecordFromChatWorldbook(rec.name, { mute: false }).catch(() => false);
              showToast(`已删除「${rec.name}」${removedWb ? '并同步删除聊天世界书对应条目' : ''}`, 'info', {
                logAction: '删除角色档案'
              });
              renderAll();
            });
          });

          cActs.append(syncBtn, updBtn, fldBtn, picBtn, edBtn, dlBtn);
          row.append(miniAv, info, cActs);
          grid.appendChild(row);
          continue;
        }

        const card = el('div', 'cv-char-card');
        const top = el('div', 'cv-char-top');

        if (batchSelectMode) {
          const chk = document.createElement('input');
          chk.type = 'checkbox';
          chk.className = 'cv-char-check';
          chk.checked = selectedIds.has(rec.id);
          chk.addEventListener('change', () => {
            if (chk.checked) selectedIds.add(rec.id);
            else selectedIds.delete(rec.id);
            renderLibraryResultsOnly();
          });
          top.appendChild(chk);
        }

        const avatarBox = el('div', 'cv-avatar-box', rec.name.slice(0, 2));
        avatarBox.title = '点击大图鉴赏（看原图）或设置立绘';
        let avatarThumbSrc = '';
        let avatarOriginSrc = '';
        avatarBox.addEventListener('click', () => {
          if (avatarOriginSrc || avatarThumbSrc) {
            openPortraitLightbox({
              src: avatarOriginSrc || avatarThumbSrc,
              fallbackSrc: avatarThumbSrc,
              caption: `${rec.name}${rec.work ? ` · ${rec.work}` : ''}`,
              actionLabel: '更换 / 重搜立绘',
              onAction: () => openPortraitModal(rec, () => renderAll())
            });
          } else {
            openPortraitModal(rec, () => renderAll());
          }
        });

        const isUrlMode = rec.portraitMeta?.mode === 'url' && Boolean(rec.portraitMeta?.url);
        (isUrlMode ? Promise.resolve(null) : getPortrait(rec.id)).then((p) => {
          if (p?.dataUrl) {
            avatarThumbSrc = p.dataUrl;
            avatarOriginSrc = rec.portraitMeta?.originUrl || p.dataUrl;
            avatarBox.textContent = '';
            const im = document.createElement('img');
            im.src = p.dataUrl;
            im.alt = rec.name;
            avatarBox.appendChild(im);
          } else if (rec.portraitMeta?.mode === 'url' && rec.portraitMeta.url) {
            avatarThumbSrc = rec.portraitMeta.url;
            avatarOriginSrc = rec.portraitMeta.originUrl || rec.portraitMeta.url;
            avatarBox.textContent = '';
            const im = document.createElement('img');
            im.referrerPolicy = 'no-referrer';
            im.src = rec.portraitMeta.url;
            im.alt = rec.name;
            avatarBox.appendChild(im);
          }
        });

        const meta = el('div', 'cv-char-meta');
        meta.appendChild(el('div', 'cv-char-name', rec.name));

        const pills = el('div', 'cv-row');
        pills.style.gap = '4px';
        const recFld = rec.folderId ? folderMap.get(rec.folderId) : null;
        if (recFld) pills.appendChild(el('span', 'cv-pill cv-pill-folder', `📁 ${recFld.name}`));
        if (rec.work) pills.appendChild(el('span', 'cv-pill', rec.work));
        if (syncedNames.has(rec.name)) pills.appendChild(el('span', 'cv-pill cv-pill-sync', '本聊已启用'));
        else if (isMutedHere) pills.appendChild(el('span', 'cv-pill', '本聊已排除'));
        for (const tg of (rec.tags || []).slice(0, 3)) pills.appendChild(el('span', 'cv-pill', tg));
        meta.appendChild(pills);

        const preview = el('div', 'cv-muted', rec.q1 ? `“${rec.q1}”` : (rec.persona || '暂无性格摘要'));
        preview.style.cssText = 'display:-webkit-box;-webkit-line-clamp:2;-webkit-box-orient:vertical;overflow:hidden;';
        meta.appendChild(preview);

        top.append(avatarBox, meta);
        card.appendChild(top);

        const acts = el('div', 'cv-row');
        acts.style.gap = '5px';

        const syncBtn = el('button', `cv-btn cv-btn-sm ${isSynced ? 'cv-btn-warn' : 'cv-btn-success'}`, isSynced ? '移出本聊' : '同步本聊');
        syncBtn.type = 'button';
        syncBtn.disabled = !hasWorldbookWriteCapability();
        syncBtn.addEventListener('click', async () => {
          syncBtn.disabled = true;
          try {
            await runWithStatus(`${isSynced ? '移出' : '同步'}「${rec.name}」`, async () => {
              if (isSynced) {
                await unsyncRecordFromChatWorldbook(rec.name);
                showToast(`已将「${rec.name}」移出当前聊天世界书（主库保留）`, 'info', { logAction: '移出聊天世界书' });
              } else {
                await syncRecordToChatWorldbook(rec);
                showToast(`已将「${rec.name}」同步为当前聊天绿灯条目`, 'success', { logAction: '同步聊天世界书' });
              }
              renderAll();
            });
          } catch (_) {
            syncBtn.disabled = false;
          }
        });

        const aiUpdBtn = el('button', 'cv-btn cv-btn-sm cv-btn-info', 'AI更新');
        aiUpdBtn.type = 'button';
        aiUpdBtn.addEventListener('click', () => openAiUpdateOptionsModal(rec));

        const fldCardBtn = el('button', 'cv-btn cv-btn-sm', '📁 归类');
        fldCardBtn.type = 'button';
        fldCardBtn.addEventListener('click', () => openMoveRecordFolderModal(rec, () => renderBodyOnly()));

        const picBtn = el('button', 'cv-btn cv-btn-sm', '立绘');
        picBtn.type = 'button';
        picBtn.addEventListener('click', () => openPortraitModal(rec, () => renderAll()));

        const editBtn = el('button', 'cv-btn cv-btn-sm', '编辑');
        editBtn.type = 'button';
        editBtn.addEventListener('click', () => openEditorModal(rec));

        const delBtn = el('button', 'cv-btn cv-btn-sm cv-btn-danger', '删');
        delBtn.type = 'button';
        delBtn.addEventListener('click', async () => {
          if (!window.confirm(`确认删除「${rec.name}」并同步清除其本地立绘和当前聊天世界书对应条目吗？`)) return;
          await runWithStatus(`删除角色「${rec.name}」`, async () => {
            await deleteRecord(rec.id);
            const removedWb = await unsyncRecordFromChatWorldbook(rec.name, { mute: false }).catch(() => false);
            showToast(`已删除「${rec.name}」${removedWb ? '并同步删除聊天世界书对应条目' : ''}`, 'info', {
              logAction: '删除角色档案'
            });
            renderAll();
          });
        });

        acts.append(syncBtn, aiUpdBtn, fldCardBtn, picBtn, editBtn, delBtn);
        card.appendChild(acts);
        grid.appendChild(card);
      }
      resultsSlot.appendChild(grid);
    };

    // Update ONLY resultsSlot so searchInp never loses focus or collapses mobile keyboard!
    searchInp.addEventListener('input', () => {
      searchText = searchInp.value.trim();
      renderLibraryResultsOnly();
    });
    workSel.addEventListener('change', () => {
      workFilter = workSel.value;
      renderLibraryResultsOnly();
    });
    tagSel.addEventListener('change', () => {
      tagFilter = tagSel.value;
      renderLibraryResultsOnly();
    });
    onlyChk.addEventListener('change', () => {
      onlySynced = onlyChk.checked;
      renderLibraryResultsOnly();
    });

    renderLibraryResultsOnly();
  };

  // --- TAB 2: HIGH-FLOOR CHUNKED SCAN & BATCH BUILD ---
  const renderBuildTab = () => {
    const store = getStore();
    const totalFloors = getChatFloorCount();
    const lastIdx = Math.max(0, totalFloors - 1);

    const scanCard = el('div', 'cv-card');
    scanCard.appendChild(el('div', '', `1. 扫描聊天记录发现新角色（当前共 ${totalFloors} 楼，高楼层自动每 15 楼分片防漏）`));

    const rangeRow = el('div', 'cv-row');
    const startInp = el('input', 'cv-input');
    startInp.type = 'number';
    startInp.min = '0';
    startInp.max = String(lastIdx);
    startInp.value = String(Math.max(0, lastIdx - 29));
    startInp.style.width = '76px';

    const endInp = el('input', 'cv-input');
    endInp.type = 'number';
    endInp.min = '0';
    endInp.max = String(lastIdx);
    endInp.value = String(lastIdx);
    endInp.style.width = '76px';

    const quickAllBtn = el('button', 'cv-btn cv-btn-sm', '选全部楼层');
    quickAllBtn.type = 'button';
    quickAllBtn.addEventListener('click', () => {
      startInp.value = '0';
      endInp.value = String(lastIdx);
    });

    const scanBtn = el('button', 'cv-btn cv-btn-primary cv-btn-sm', '分片扫描角色');
    scanBtn.type = 'button';
    const localOnlyBtn = el('button', 'cv-btn cv-btn-info cv-btn-sm', '0 Token 快速提取');
    localOnlyBtn.type = 'button';

    rangeRow.append(
      el('span', 'cv-muted', '起始楼：'),
      startInp,
      el('span', 'cv-muted', '结束楼：'),
      endInp,
      quickAllBtn,
      scanBtn,
      localOnlyBtn
    );

    const candList = el('div', 'cv-row');
    const progWrap = el('div', '');
    progWrap.style.display = 'none';
    const progText = el('div', 'cv-muted', '');
    const progOuter = el('div', 'cv-progress');
    const progBar = el('div', 'cv-progress-bar');
    progBar.style.width = '0%';
    progOuter.appendChild(progBar);
    progWrap.append(progText, progOuter);

    const batchRow = el('div', 'cv-row');
    const batchGoBtn = el('button', 'cv-btn cv-btn-success cv-btn-sm', '批量串行建档');
    batchGoBtn.type = 'button';
    const batchStopBtn = el('button', 'cv-btn cv-btn-danger cv-btn-sm', '中途取消');
    batchStopBtn.type = 'button';
    batchStopBtn.style.display = 'none';
    batchRow.append(batchGoBtn, batchStopBtn);

    const renderCandidates = () => {
      candList.textContent = '';
      if (!scannedCandidates.length) {
        candList.appendChild(el('div', 'cv-muted', '设置任意楼层范围后点击「分片扫描角色」或「0 Token 快速提取」，再勾选想要批量建档的角色。'));
        batchGoBtn.disabled = true;
        return;
      }
      batchGoBtn.disabled = false;
      for (const c of scannedCandidates) {
        const lbl = el('label', 'cv-pill');
        lbl.style.cursor = 'pointer';
        const chk = document.createElement('input');
        chk.type = 'checkbox';
        chk.checked = c.selected !== false;
        chk.addEventListener('change', () => {
          c.selected = chk.checked;
        });
        lbl.append(chk, el('span', '', ` ${c.name}${c.work ? ` (${c.work})` : ''} · ${c.source || ''}`));
        candList.appendChild(lbl);
      }
    };
    renderCandidates();

    const doScan = async (useAi) => {
      scanBtn.disabled = true;
      localOnlyBtn.disabled = true;
      progWrap.style.display = 'block';
      progBar.style.width = '20%';
      progText.textContent = useAi ? '准备分片扫描聊天记录...' : '正在本地快速提取结构化角色名单...';
      try {
        const found = await runWithStatus(useAi ? '分片扫描聊天角色' : '本地0Token提取角色', async () => {
          const existingNames = listRecords().map((r) => r.name);
          const s = parseInt(startInp.value, 10) || 0;
          const e = parseInt(endInp.value, 10);
          return scanChatCharactersInRange({
            existingNames,
            startFloor: s,
            endFloor: Number.isFinite(e) ? e : lastIdx,
            chunkSize: 15,
            useAi,
            onProgress: (msg) => {
              progText.textContent = msg;
            }
          });
        });
        scannedCandidates = found.map((x) => ({ ...x, selected: true }));
        progBar.style.width = '100%';
        progText.textContent = found.length ? `扫描完成，共发现 ${found.length} 名尚未入库的新角色！` : '该楼层区间未发现尚未建档的新角色。';
        showToast(found.length ? `扫描发现 ${found.length} 名新角色` : '该楼层区间未发现新角色', found.length ? 'success' : 'info', {
          logAction: '扫描聊天角色'
        });
        renderCandidates();
      } catch (_) {
        progText.textContent = '扫描失败，详见报错通知或运行日志。';
      } finally {
        scanBtn.disabled = false;
        localOnlyBtn.disabled = false;
      }
    };

    scanBtn.addEventListener('click', () => doScan(true));
    localOnlyBtn.addEventListener('click', () => doScan(false));

    batchGoBtn.addEventListener('click', async () => {
      const targets = scannedCandidates.filter((c) => c.selected !== false);
      if (!targets.length) return;
      batchAbort = new AbortController();
      batchGoBtn.disabled = true;
      batchStopBtn.style.display = 'inline-flex';
      progWrap.style.display = 'block';

      const dismiss = showToast(`⏳ 开始批量串行建档，共 ${targets.length} 名角色...`, 'pending', {
        duration: 0,
        logAction: '批量建档开始'
      });

      let done = 0;
      let failed = 0;
      for (let i = 0; i < targets.length; i++) {
        if (batchAbort.signal.aborted) break;
        const t = targets[i];
        progText.textContent = `正在串行建档 (${i + 1}/${targets.length})：${t.name}...`;
        progBar.style.width = `${Math.round((i / targets.length) * 100)}%`;
        try {
          const draft = await aiGenerateProfile({
            name: t.name,
            work: t.work,
            template: store.defaultTemplate || 'nsfw_harem',
            signal: batchAbort.signal
          });
          const { record } = upsertRecord(draft, { pushHistory: true });
          if (hasWorldbookWriteCapability()) {
            await syncRecordToChatWorldbook(record).catch(() => {});
          }
          if (store.autoFetchPortrait) {
            await tryAutoFetchPortraitForRecord(record);
          }
          addLog('success', `批量建档成功「${record.name}」`);
          done++;
        } catch (err) {
          if (batchAbort.signal.aborted) break;
          failed++;
          const reason = err?.message || String(err);
          addLog('error', `批量建档失败「${t.name}」`, reason);
          showToast(`❌ 「${t.name}」建档失败：${reason}`, 'error');
        }
      }

      dismiss();
      progBar.style.width = '100%';
      progText.textContent = `批量建档结束：成功 ${done} 人，失败 ${failed} 人。`;
      batchStopBtn.style.display = 'none';
      batchGoBtn.disabled = false;
      scannedCandidates = [];
      showToast(`批量建档完成：成功 ${done} 人${failed ? `，失败 ${failed} 人（详见运行日志）` : ''}`, failed ? 'info' : 'success', {
        logAction: '批量建档完成'
      });
      renderAll();
    });

    batchStopBtn.addEventListener('click', () => {
      if (batchAbort) batchAbort.abort();
      showToast('已请求取消后续排队建档', 'info', { logAction: '取消批量建档' });
    });

    const recoverProtoBtn = el('button', 'cv-btn cv-btn-warn cv-btn-sm', '0 Token 从本聊找回未入库协议草稿');
    recoverProtoBtn.type = 'button';
    recoverProtoBtn.addEventListener('click', () => {
      const ctx = getSTContext();
      const allDrafts = extractAllProtocolDraftsFromChat(ctx?.chat || []);
      if (!allDrafts.length) {
        showToast('当前聊天记录里未发现 <cv_archive_new> / <cv_archive_update> 协议块', 'info');
        return;
      }
      let recovered = 0;
      for (const item of allDrafts) {
        const ex = findRecordByName(item.draft.name);
        if (!ex || item.mode === 'update') {
          savePendingDraft({ mode: item.mode, draft: item.draft, chatId: ctx?.chatId || '', floor: item.floor });
          recovered++;
        }
      }
      if (recovered === 0) {
        showToast(`本聊共检测到 ${allDrafts.length} 份协议档案，均已全部入库`, 'success');
      } else {
        showToast(`已 0 Token 找回 ${recovered} 份未入库协议草稿，已放入「主档案库」顶部待验收区`, 'success', {
          logAction: '0 Token找回协议草稿'
        });
        currentTab = 'library';
        renderAll();
      }
    });

    const recoverRow = el('div', 'cv-row');
    recoverRow.appendChild(recoverProtoBtn);

    scanCard.append(rangeRow, recoverRow, candList, progWrap, batchRow);
    body.appendChild(scanCard);

    // 2. Single AI Build
    const singleCard = el('div', 'cv-card');
    singleCard.appendChild(el('div', '', '2. 指定角色 AI 后台建档（自动抽取聊天中该角色片段）'));
    const sRow = el('div', 'cv-row');
    const nameInp = el('input', 'cv-input');
    nameInp.style.flex = '1';
    nameInp.placeholder = '角色名称（必填）';
    const workInp = el('input', 'cv-input');
    workInp.style.flex = '1';
    workInp.placeholder = '原作文娱作品（选填）';
    sRow.append(nameInp, workInp);
    const noteInp = el('input', 'cv-input');
    noteInp.placeholder = '补充要求或偏爱细节（选填）';
    const goSingleBtn = el('button', 'cv-btn cv-btn-primary cv-btn-sm', '开始 AI 建档');
    goSingleBtn.type = 'button';
    goSingleBtn.addEventListener('click', async () => {
      const n = nameInp.value.trim();
      if (!n) {
        showToast('请填写角色名称', 'error');
        return;
      }
      goSingleBtn.disabled = true;
      await triggerAiProfileFlow({ name: n, work: workInp.value.trim(), extraNote: noteInp.value.trim() });
      goSingleBtn.disabled = false;
    });
    singleCard.append(sRow, noteInp, goSingleBtn);
    body.appendChild(singleCard);

    // 3. Extract from raw wiki/lore text
    const pasteCard = el('div', 'cv-card');
    pasteCard.appendChild(el('div', '', '3. 粘贴萌娘百科 / 小说设定 / 旧世界书文本一键 AI 提炼'));
    const rawTa = el('textarea', 'cv-textarea');
    rawTa.rows = 4;
    rawTa.placeholder = '直接粘贴一段关于某角色的外貌、性格、台词或设定文本...';
    const extractBtn = el('button', 'cv-btn cv-btn-info cv-btn-sm', 'AI 一键提炼成标准绿灯档案');
    extractBtn.type = 'button';
    extractBtn.addEventListener('click', async () => {
      const txt = rawTa.value.trim();
      if (!txt) {
        showToast('请先粘贴设定文本', 'error');
        return;
      }
      extractBtn.disabled = true;
      await triggerAiProfileFlow({ name: '', rawSourceText: txt });
      extractBtn.disabled = false;
    });
    pasteCard.append(rawTa, extractBtn);
    body.appendChild(pasteCard);
  };

  // --- TAB 3: IMPORT / EXPORT ---
  const renderIoTab = () => {
    const records = listRecords();
    const works = Array.from(new Set(records.map((r) => r.work || '未分类'))).sort();

    const statCard = el('div', 'cv-card');
    const statLine = el('div', 'cv-muted', '正在统计本地立绘占用空间...');
    const maintRow = el('div', 'cv-row');
    const cleanBtn = el('button', 'cv-btn cv-btn-sm cv-btn-warn', '清理孤立无用立绘');
    cleanBtn.type = 'button';
    cleanBtn.addEventListener('click', async () => {
      await runWithStatus('清理孤立无用立绘', async () => {
        const n = await cleanupOrphanPortraits();
        showToast(`已清理 ${n} 张未引用的缓存立绘`, 'info', { logAction: '清理孤立立绘' });
        updateStats();
      });
    });
    const clearWbBtn = el('button', 'cv-btn cv-btn-sm cv-btn-danger', '清空本聊全部插件绿灯条目');
    clearWbBtn.type = 'button';
    clearWbBtn.disabled = !hasWorldbookWriteCapability();
    clearWbBtn.addEventListener('click', async () => {
      if (!window.confirm('确认清空当前聊天世界书中所有由本插件写入的角色绿灯条目？（主档案库仍保留，不影响原卡条目）')) return;
      await runWithStatus('清空本聊插件绿灯条目', async () => {
        const cnt = await clearAllVaultEntriesFromChatWorldbook(records.map((r) => r.name));
        showToast(`已从当前聊天世界书清空 ${cnt} 条插件建档条目`, 'info', { logAction: '清空聊天世界书条目' });
        renderAll();
      });
    });
    maintRow.append(cleanBtn, clearWbBtn);

    const updateStats = async () => {
      const st = await getPortraitStorageStats();
      statLine.textContent = `主档案库共 ${records.length} 名角色 ｜ 本地 IndexedDB 轻量化立绘 ${st.count} 张（总占用仅 ${fmtBytes(st.totalBytes)}）`;
    };
    updateStats();
    statCard.append(el('div', '', '存储占用与快速清理'), statLine, maintRow);
    body.appendChild(statCard);

    const expCard = el('div', 'cv-card');
    expCard.appendChild(el('div', '', '导出备份（默认绝不导出 API Key，换卡/换设备一键搬家）'));
    const expRow = el('div', 'cv-row');
    const expWorkSel = el('select', 'cv-select cv-select-inline');
    expWorkSel.appendChild(new Option(`导出全部档案 (${records.length}人)`, '__ALL__'));
    for (const w of works) expWorkSel.appendChild(new Option(`仅导出作品：${w}`, w));

    const incPicWrap = el('label', 'cv-row');
    incPicWrap.style.fontSize = '12px';
    const incPicChk = document.createElement('input');
    incPicChk.type = 'checkbox';
    incPicChk.checked = true;
    incPicWrap.append(incPicChk, el('span', '', '打包轻量化压缩立绘'));

    expRow.append(expWorkSel, incPicWrap);
    const expBtns = el('div', 'cv-row');
    const expJsonBtn = el('button', 'cv-btn cv-btn-primary cv-btn-sm', '导出档案库备份 (.json)');
    expJsonBtn.type = 'button';
    expJsonBtn.addEventListener('click', async () => {
      await runWithStatus('导出档案库备份 JSON', async () => {
        const payload = await exportVaultPayload({ workFilter: expWorkSel.value, includePortraits: incPicChk.checked });
        const dateStr = new Date().toISOString().slice(0, 10);
        downloadJson(payload, `character-vault-backup-${dateStr}.json`);
        showToast(`已导出 ${payload.count} 份角色档案（不含 API Key）`, 'success', { logAction: '导出JSON备份' });
      });
    });

    const expWbBtn = el('button', 'cv-btn cv-btn-success cv-btn-sm', '导出标准 SillyTavern 世界书 (.json)');
    expWbBtn.type = 'button';
    expWbBtn.addEventListener('click', () => {
      const target = expWorkSel.value === '__ALL__' ? records : records.filter((r) => (r.work || '未分类') === expWorkSel.value);
      const wb = exportStandardWorldbookJson(target);
      const dateStr = new Date().toISOString().slice(0, 10);
      downloadJson(wb, `character-vault-worldbook-${dateStr}.json`);
      showToast(`已导出含 ${target.length} 条绿灯角色的标准世界书 JSON`, 'success', { logAction: '导出标准世界书' });
    });

    expBtns.append(expJsonBtn, expWbBtn);
    expCard.append(expRow, expBtns);
    body.appendChild(expCard);

    const impCard = el('div', 'cv-card');
    impCard.appendChild(el('div', '', '导入备份 JSON（冲突预览 · 仅补充或覆盖可选）'));

    const fileInp = document.createElement('input');
    fileInp.type = 'file';
    fileInp.accept = '.json,application/json';
    fileInp.className = 'cv-file-hidden';

    const impRow = el('div', 'cv-row');
    const chooseFileBtn = el('button', 'cv-btn cv-btn-primary cv-btn-sm', '选择备份文件 (.json) 导入');
    chooseFileBtn.type = 'button';
    chooseFileBtn.addEventListener('click', () => fileInp.click());
    impRow.append(chooseFileBtn, fileInp);

    const impPreview = el('div', 'cv-muted', '点击上方按钮选择之前导出的 character-vault-backup-*.json 文件。');
    const impBtns = el('div', 'cv-row');
    impBtns.style.display = 'none';

    const skipBtn = el('button', 'cv-btn cv-btn-success cv-btn-sm', '仅补充新角色（跳过同名）');
    skipBtn.type = 'button';
    const overBtn = el('button', 'cv-btn cv-btn-warn cv-btn-sm', '覆盖同名角色（旧档留快照）');
    overBtn.type = 'button';
    impBtns.append(skipBtn, overBtn);

    fileInp.addEventListener('change', async () => {
      const f = fileInp.files?.[0];
      if (!f) return;
      try {
        const text = await f.text();
        importAnalysis = analyzeImportPayload(JSON.parse(text));
        const conflictNames = importAnalysis.conflicts.map((c) => c.incoming.name).slice(0, 8).join('、');
        impPreview.textContent = `已加载「${f.name}」：共 ${importAnalysis.total} 人 ｜ 新增 ${importAnalysis.fresh.length} 人 ｜ 同名冲突 ${importAnalysis.conflicts.length} 人${conflictNames ? `（${conflictNames}${importAnalysis.conflicts.length > 8 ? ' 等' : ''}）` : ''}`;
        impBtns.style.display = 'flex';
        addLog('info', '读取导入备份文件', `${f.name} (${importAnalysis.total}人)`);
      } catch (err) {
        importAnalysis = null;
        impPreview.textContent = `读取失败：${err.message || err}`;
        impBtns.style.display = 'none';
        showToast(`读取备份失败：${err.message || err}`, 'error', { logAction: '读取备份失败' });
      }
    });

    const doImport = async (strategy) => {
      if (!importAnalysis) return;
      await runWithStatus('导入角色档案备份', async () => {
        const res = await applyImportPayload(importAnalysis, strategy);
        importAnalysis = null;
        impBtns.style.display = 'none';
        fileInp.value = '';
        showToast(`导入完成：新增 ${res.added} 人，覆盖 ${res.overwritten} 人，跳过 ${res.skipped} 人`, 'success', {
          logAction: '导入备份完成'
        });
        renderAll();
      });
    };
    skipBtn.addEventListener('click', () => doImport('skip'));
    overBtn.addEventListener('click', () => doImport('overwrite'));

    impCard.append(impRow, impPreview, impBtns);
    body.appendChild(impCard);
  };

  // --- TAB 4: API & SETTINGS ---
  const renderSettingsTab = () => {
    const store = getStore();
    const api = store.api;
    const initialActivePreset = getActiveApiPreset();
    let editingPresetId = initialActivePreset?.id || '';

    const apiCard = el('div', 'cv-card');
    apiCard.appendChild(el('div', '', '建档推理接口配置（支持多预设一键切换，可配多个中转站/副模型或酒馆主模型）'));

    // --- Multi-API Preset Switcher Box ---
    const presetBox = el('div', 'cv-preset-box');

    const presetSelRow = el('div', 'cv-row');
    const presetLbl = el('span', 'cv-muted cv-label-strong', '接口预设：');
    const presetSel = el('select', 'cv-select');
    presetSel.style.flex = '1';
    presetSelRow.append(presetLbl, presetSel);

    const presetPillsRow = el('div', 'cv-row cv-preset-pills');

    const presetNameRow = el('div', 'cv-row');
    const presetNameInp = el('input', 'cv-input');
    presetNameInp.type = 'text';
    presetNameInp.style.flex = '1';
    presetNameInp.placeholder = '预设名称（如：Gemini Flash 中转 / DeepSeek / 酒馆主模型）';
    presetNameInp.value = initialActivePreset?.name || '';
    presetNameRow.appendChild(presetNameInp);

    const presetActRow = el('div', 'cv-row');
    const updatePresetBtn = el('button', 'cv-btn cv-btn-sm cv-btn-success', '更新当前预设');
    updatePresetBtn.type = 'button';
    const saveNewPresetBtn = el('button', 'cv-btn cv-btn-sm cv-btn-primary', '另存为新预设');
    saveNewPresetBtn.type = 'button';
    const newBlankPresetBtn = el('button', 'cv-btn cv-btn-sm cv-btn-info', '+ 新建空白');
    newBlankPresetBtn.type = 'button';
    const delPresetBtn = el('button', 'cv-btn cv-btn-sm cv-btn-danger', '删除预设');
    delPresetBtn.type = 'button';
    presetActRow.append(updatePresetBtn, saveNewPresetBtn, newBlankPresetBtn, delPresetBtn);

    const presetHint = el('div', 'cv-muted', '');
    presetBox.append(presetSelRow, presetPillsRow, presetNameRow, presetActRow, presetHint);

    const provSel = el('select', 'cv-select');
    provSel.appendChild(new Option('使用自定义 OpenAI 兼容接口（推荐配便宜快速的副模型）', 'custom'));
    provSel.appendChild(new Option('复用 SillyTavern 当前主模型', 'host'));
    provSel.value = api.provider || 'custom';

    const urlInp = el('input', 'cv-input');
    urlInp.type = 'url';
    urlInp.placeholder = '例如：https://api.openai.com/v1 或你的中转站地址/v1';
    urlInp.value = api.baseUrl || '';

    const keyRow = el('div', 'cv-row');
    const keyInp = el('input', 'cv-input');
    keyInp.type = 'password';
    keyInp.style.flex = '1';
    keyInp.placeholder = 'sk-...（仅存本机酒馆配置，导出备份时绝不导出）';
    keyInp.value = api.apiKey || '';
    const toggleKeyBtn = el('button', 'cv-btn cv-btn-sm', '显示');
    toggleKeyBtn.type = 'button';
    toggleKeyBtn.addEventListener('click', () => {
      const showing = keyInp.type === 'text';
      keyInp.type = showing ? 'password' : 'text';
      toggleKeyBtn.textContent = showing ? '显示' : '隐藏';
    });
    keyRow.append(keyInp, toggleKeyBtn);

    const modelRow = el('div', 'cv-row');
    const modelInp = el('input', 'cv-input');
    modelInp.style.flex = '1';
    modelInp.placeholder = '模型 ID，如 gemini-2.5-flash / deepseek-chat / gpt-4o-mini';
    modelInp.value = api.model || '';
    const fetchModelsBtn = el('button', 'cv-btn cv-btn-info cv-btn-sm', '拉取模型列表');
    fetchModelsBtn.type = 'button';
    modelRow.append(modelInp, fetchModelsBtn);

    const modelListSel = el('select', 'cv-select');
    modelListSel.style.display = 'none';
    modelListSel.addEventListener('change', () => {
      if (modelListSel.value) modelInp.value = modelListSel.value;
    });

    fetchModelsBtn.addEventListener('click', async () => {
      fetchModelsBtn.disabled = true;
      try {
        await runWithStatus('拉取自定义接口模型列表', async () => {
          const models = await fetchCustomModels({ baseUrl: urlInp.value.trim(), apiKey: keyInp.value.trim() });
          modelListSel.textContent = '';
          modelListSel.appendChild(new Option(`已拉取 ${models.length} 个模型，点击填入`, ''));
          for (const m of models) modelListSel.appendChild(new Option(m, m));
          modelListSel.style.display = 'block';
          showToast(`成功拉取 ${models.length} 个模型`, 'success', { logAction: '拉取模型列表' });
        });
      } catch (_) {}
      fetchModelsBtn.disabled = false;
    });

    const numRow = el('div', 'cv-row');
    const tempInp = el('input', 'cv-input');
    tempInp.type = 'number';
    tempInp.step = '0.1';
    tempInp.min = '0';
    tempInp.max = '2';
    tempInp.style.width = '90px';
    tempInp.value = String(api.temperature ?? 0.5);
    const maxTokInp = el('input', 'cv-input');
    maxTokInp.type = 'number';
    maxTokInp.step = '100';
    maxTokInp.min = '200';
    maxTokInp.max = '32000';
    maxTokInp.style.width = '100px';
    maxTokInp.value = String(api.maxTokens ?? 2000);
    numRow.append(el('span', 'cv-muted', '温度：'), tempInp, el('span', 'cv-muted', '最大Token：'), maxTokInp);

    const hostModeHint = el('div', 'cv-muted', '当前为「复用酒馆主模型」通道，以下自定义接口地址/密钥/模型暂不生效（仍会随预设一并保留）。');
    hostModeHint.style.display = 'none';

    const f1 = el('label', 'cv-field');
    f1.append(el('span', '', '推理通道'), provSel, hostModeHint);
    const f2 = el('label', 'cv-field');
    f2.append(el('span', '', '自定义 API 地址 (Base URL)'), urlInp);
    const f3 = el('label', 'cv-field');
    f3.append(el('span', '', 'API Key'), keyRow);
    const f4 = el('label', 'cv-field');
    f4.append(el('span', '', '模型名称 (Model)'), modelRow, modelListSel);

    const syncProviderVisual = () => {
      const isHost = provSel.value === 'host';
      hostModeHint.style.display = isHost ? 'block' : 'none';
      const op = isHost ? '0.55' : '1';
      f2.style.opacity = op;
      f3.style.opacity = op;
      f4.style.opacity = op;
    };
    provSel.addEventListener('change', syncProviderVisual);
    syncProviderVisual();

    const readFormApiConfig = () =>
      normalizeApiConfig({
        provider: provSel.value,
        baseUrl: urlInp.value,
        apiKey: keyInp.value,
        model: modelInp.value,
        temperature: tempInp.value,
        maxTokens: maxTokInp.value
      });

    const fillFormApiConfig = (cfg) => {
      const norm = normalizeApiConfig(cfg);
      provSel.value = norm.provider;
      urlInp.value = norm.baseUrl;
      keyInp.value = norm.apiKey;
      modelInp.value = norm.model;
      tempInp.value = String(norm.temperature);
      maxTokInp.value = String(norm.maxTokens);
      modelListSel.style.display = 'none';
      modelListSel.textContent = '';
      syncProviderVisual();
    };

    const makeUniquePresetName = (base, existingPresets) => {
      const taken = new Set(existingPresets.map((p) => p.name.toLowerCase()));
      if (!taken.has(base.toLowerCase())) return base;
      let idx = 2;
      while (taken.has(`${base} (${idx})`.toLowerCase())) idx++;
      return `${base} (${idx})`;
    };

    const renderPresetBar = (draftMode = false) => {
      const presets = listApiPresets();
      const matched = presets.find((p) => p.id === editingPresetId) || null;
      if (!matched) editingPresetId = '';

      presetSel.textContent = '';
      presetSel.appendChild(new Option(presets.length ? '(未选用预设 / 临时配置)' : '(尚未保存预设)', ''));
      for (const p of presets) {
        const sub = p.provider === 'host' ? '酒馆主模型' : (p.model || '未填模型');
        presetSel.appendChild(new Option(`${p.name} · ${sub}`, p.id));
      }
      presetSel.value = editingPresetId;

      presetPillsRow.textContent = '';
      if (presets.length > 0) {
        presetPillsRow.style.display = 'flex';
        for (const p of presets) {
          const isCur = p.id === editingPresetId;
          const pillBtn = el(
            'button',
            `cv-btn cv-btn-xs ${isCur ? 'cv-btn-primary' : ''}`,
            isCur ? `★ ${p.name}` : p.name
          );
          pillBtn.type = 'button';
          pillBtn.title = p.provider === 'host' ? '酒馆主模型' : `${p.model || '未填模型'} · ${p.baseUrl || '未填地址'}`;
          pillBtn.addEventListener('click', () => activatePreset(p.id));
          presetPillsRow.appendChild(pillBtn);
        }
      } else {
        presetPillsRow.style.display = 'none';
      }

      updatePresetBtn.disabled = !matched;
      delPresetBtn.disabled = !matched;

      if (draftMode) {
        presetHint.textContent = '正在新建预设：填好下方接口参数与预设名称后，点击「另存为新预设」即可保存。';
      } else if (matched) {
        const summary = matched.provider === 'host'
          ? '酒馆主模型'
          : `${matched.model || '未填模型'}（温度 ${matched.temperature} / Token ${matched.maxTokens}）`;
        presetHint.textContent = `当前激活预设：「${matched.name}」· ${summary}（共 ${presets.length} 套预设，点上方标签或下拉框一键切换）`;
      } else if (presets.length > 0) {
        presetHint.textContent = `当前为临时配置（共 ${presets.length} 套已存预设）。可点上方预设标签直接切换，或点「另存为新预设」保存当前参数。`;
      } else {
        presetHint.textContent = '尚未保存接口预设：填好下方接口参数后点「另存为新预设」，即可在多个模型/中转站间一键切换（备份绝不导出密钥）。';
      }
    };

    const activatePreset = (presetId) => {
      if (!presetId) {
        editingPresetId = '';
        presetNameInp.value = '';
        const s = getStore();
        s.activeApiPresetId = '';
        saveStore(s);
        renderPresetBar();
        return;
      }
      const activated = switchApiPreset(presetId);
      if (!activated) return;
      editingPresetId = activated.id;
      presetNameInp.value = activated.name;
      fillFormApiConfig(activated);
      renderPresetBar();
      const targetDesc = activated.provider === 'host' ? '酒馆主模型' : (activated.model || '自定义接口');
      showToast(`已切换接口预设「${activated.name}」（${targetDesc}）`, 'success', { logAction: '切换接口预设' });
    };

    presetSel.addEventListener('change', () => {
      activatePreset(presetSel.value);
    });

    updatePresetBtn.addEventListener('click', () => {
      if (!editingPresetId) return;
      const cfg = readFormApiConfig();
      const existing = listApiPresets().find((p) => p.id === editingPresetId);
      const name = presetNameInp.value.trim() || existing?.name || (cfg.provider === 'host' ? '酒馆主模型' : (cfg.model || '自定义预设'));
      try {
        const { preset } = saveApiPreset({ id: editingPresetId, name, ...cfg });
        editingPresetId = preset.id;
        presetNameInp.value = preset.name;
        renderPresetBar();
        showToast(`已更新接口预设「${preset.name}」并即时生效`, 'success', { logAction: '更新接口预设' });
      } catch (err) {
        showToast(`更新预设失败：${err.message || err}`, 'error');
      }
    });

    saveNewPresetBtn.addEventListener('click', () => {
      const cfg = readFormApiConfig();
      const presets = listApiPresets();
      const active = presets.find((p) => p.id === editingPresetId) || null;
      let rawName = presetNameInp.value.trim();
      if (!rawName) {
        rawName = cfg.provider === 'host' ? '酒馆主模型' : (cfg.model || '自定义接口');
      } else if (active && rawName.toLowerCase() === active.name.toLowerCase()) {
        rawName = `${rawName} 副本`;
      }
      const finalName = makeUniquePresetName(rawName, presets);
      try {
        const { preset } = saveApiPreset({ name: finalName, ...cfg });
        editingPresetId = preset.id;
        presetNameInp.value = preset.name;
        renderPresetBar();
        showToast(`已保存并切换至新预设「${preset.name}」`, 'success', { logAction: '新建接口预设' });
      } catch (err) {
        showToast(`保存新预设失败：${err.message || err}`, 'error');
      }
    });

    newBlankPresetBtn.addEventListener('click', () => {
      editingPresetId = '';
      presetNameInp.value = '';
      fillFormApiConfig({ provider: 'custom', baseUrl: '', apiKey: '', model: '', temperature: 0.5, maxTokens: 2000 });
      renderPresetBar(true);
      presetNameInp.focus();
    });

    delPresetBtn.addEventListener('click', () => {
      if (!editingPresetId) return;
      const target = listApiPresets().find((p) => p.id === editingPresetId);
      if (!target) return;
      if (!window.confirm(`确认删除接口预设「${target.name}」吗？（当前表单中已填入的参数会保留）`)) return;
      deleteApiPreset(target.id);
      editingPresetId = '';
      presetNameInp.value = '';
      renderPresetBar();
      showToast(`已删除接口预设「${target.name}」`, 'info', { logAction: '删除接口预设' });
    });

    renderPresetBar();

    apiCard.append(presetBox, f1, f2, f3, f4, numRow);
    body.appendChild(apiCard);

    const prefCard = el('div', 'cv-card');
    prefCard.appendChild(el('div', '', '建档模式、立绘压缩与偏好设置'));

    const modeSel = el('select', 'cv-select');
    modeSel.appendChild(new Option('验收预览模式（AI 生成完不弹通知，直接打开可修改界面）', 'review'));
    modeSel.appendChild(new Option('全自动模式（AI 生成完自动存入并弹出轻提示通知）', 'auto'));
    modeSel.value = store.archiveMode || 'review';

    const tplSel = el('select', 'cv-select');
    const allTemplates = listAllTemplates();
    for (const t of allTemplates) {
      tplSel.appendChild(new Option(t.builtin ? t.name : `[自定义] ${t.name}`, t.id));
    }
    tplSel.value = allTemplates.some((t) => t.id === store.defaultTemplate) ? store.defaultTemplate : 'nsfw_harem';

    const sideSel = el('select', 'cv-select');
    sideSel.appendChild(new Option('极轻 240px（约 10～18 KB/张）', '240'));
    sideSel.appendChild(new Option('均衡 360px（推荐，约 18～35 KB/张）', '360'));
    sideSel.appendChild(new Option('高清 480px（约 30～55 KB/张）', '480'));
    sideSel.value = String(store.portraitMaxSide || 360);

    const serperInp = el('input', 'cv-input');
    serperInp.type = 'password';
    serperInp.placeholder = '选填：Serper.dev Key（填了可解锁全网 Google 搜图，导出备份绝不导出）';
    serperInp.value = store.serperApiKey || '';

    const makeToggle = (label, checked) => {
      const w = el('label', 'cv-row');
      w.style.fontSize = '12px';
      const c = document.createElement('input');
      c.type = 'checkbox';
      c.checked = Boolean(checked);
      w.append(c, el('span', '', label));
      return { w, c };
    };

    const tAutoProto = makeToggle('自动绑定「建档协议世界书」至当前聊天（AI 遇新角色自动附带固定标签，插件无感自动收录并折叠为极简徽章）', store.autoBindProtocolWorldbook !== false);
    const tNotifyWbBind = makeToggle('进入新角色卡或新聊天自动绑定聊天世界书时弹出顶部通知提示', store.notifyOnChatWorldbookBind !== false);
    const tDelWbPrompt = makeToggle('删除聊天后弹窗询问是否删除该聊天绑定的世界书（必须手动点击确认按钮才会删，点外部/关闭/意外均不删）', store.promptDeleteChatWorldbookOnChatDelete !== false);
    const tAutoPic = makeToggle('新建档案时自动无 AI 直抓立绘（7 大可靠图源）并压缩保存', store.autoFetchPortrait);
    const tAutoSync = makeToggle('聊天中提到主档案库已有角色时，自动同步为当前聊天绿灯条目', store.autoSyncOnMention);
    const tFab = makeToggle('显示悬浮快捷球（关闭后仍可从魔杖菜单打开）', store.showFloatingButton);

    const protoRow = el('div', 'cv-row');
    const syncProtoNowBtn = el('button', 'cv-btn cv-btn-info cv-btn-sm', '立即绑定 / 更新当前聊天建档协议');
    syncProtoNowBtn.type = 'button';
    syncProtoNowBtn.disabled = !hasWorldbookWriteCapability();
    syncProtoNowBtn.addEventListener('click', async () => {
      await runWithStatus('同步自动建档协议世界书', async () => {
        const res = await syncProtocolEntryToChatWorldbook(tplSel.value || 'nsfw_harem');
        if (res?.ok) {
          showToast(`已绑定协议条目到当前聊天世界书「${res.wbName}」`, 'success', { logAction: '绑定自动建档协议' });
        } else {
          showToast('当前尚未进入具体聊天或未检测到酒馆助手', 'error');
        }
      });
    });
    const rmProtoBtn = el('button', 'cv-btn cv-btn-warn cv-btn-sm', '从本聊移除协议条目');
    rmProtoBtn.type = 'button';
    rmProtoBtn.disabled = !hasWorldbookWriteCapability();
    rmProtoBtn.addEventListener('click', async () => {
      await runWithStatus('移除当前聊天建档协议条目', async () => {
        const ok = await removeProtocolEntryFromChatWorldbook();
        showToast(ok ? '已从当前聊天世界书移除建档协议条目' : '当前聊天世界书里没有该协议条目', 'info', { logAction: '移除自动建档协议' });
      });
    });
    protoRow.append(syncProtoNowBtn, rmProtoBtn);

    const pf1 = el('label', 'cv-field');
    pf1.append(el('span', '', '建档模式'), modeSel);
    const pf2 = el('label', 'cv-field');
    pf2.append(el('span', '', '默认建档模板'), tplSel);
    const pf3 = el('label', 'cv-field');
    pf3.append(el('span', '', '立绘压缩最大边长（WebP 轻量化，鉴赏仍看高清原图）'), sideSel);
    const pf4 = el('label', 'cv-field');
    pf4.append(el('span', '', 'Serper.dev Google 搜图 Key（选填，专攻真人影视/极冷门角色）'), serperInp);

    prefCard.append(pf1, pf2, pf3, pf4, tAutoProto.w, tNotifyWbBind.w, protoRow, tDelWbPrompt.w, tAutoPic.w, tAutoSync.w, tFab.w);
    body.appendChild(prefCard);

    // --- Panel Theme Style Picker Card (6 Curated Themes, Instant Live Switch!) ---
    const panelThemeCard = el('div', 'cv-card');
    panelThemeCard.appendChild(el('div', 'cv-sec-title', '面板主题风格（点击即实时切换，也可随时点右上角主题按钮快速轮换）'));
    const panelThemeGrid = el('div', 'cv-theme-grid');
    const panelThemeBtns = new Map();
    const refreshPanelThemeChips = () => {
      const curThemeId = getActivePanelThemeId();
      for (const [tid, btn] of panelThemeBtns.entries()) {
        btn.className = `cv-theme-chip${curThemeId === tid ? ' cv-theme-chip-active' : ''}`;
      }
      updateQuickThemeBtn();
    };
    for (const t of Object.values(PANEL_THEMES)) {
      const chip = el('button', 'cv-theme-chip');
      chip.type = 'button';
      const sw = el('span', 'cv-theme-swatch');
      sw.style.background = t.previewBg;
      const dot = el('span', 'cv-theme-swatch-dot');
      dot.style.background = t.previewAccent;
      sw.appendChild(dot);
      chip.append(sw, el('span', '', `${t.icon} ${t.label}`));
      chip.addEventListener('click', () => {
        setPanelTheme(t.id);
        refreshPanelThemeChips();
        showToast(`已切换面板主题为「${t.icon} ${t.label}」`, 'success', { duration: 2000, logAction: '切换面板主题' });
      });
      panelThemeBtns.set(t.id, chip);
      panelThemeGrid.appendChild(chip);
    }
    refreshPanelThemeChips();
    panelThemeCard.append(
      panelThemeGrid,
      el('div', 'cv-muted', '内置「晴空浅白」「暗夜深邃」「曜石纯黑」「星穹紫夜」「幽林墨绿」「羊皮暖纸」6 套主题，覆盖主面板、全部子弹窗与删聊安全确认窗。')
    );
    body.appendChild(panelThemeCard);

    // --- Floating Ball Customization Card (Real-time Preview + Live Update) ---
    const fabCard = el('div', 'cv-card');
    fabCard.appendChild(el('div', '', '悬浮球美化与拖动吸附自定义（调节即实时生效，手机端按住球体可拖动贴边）'));
    const fabCfg = store.fab || {};

    const stage = el('div', 'cv-fab-preview-stage');
    const stageInfo = el('div', '', '实时样式预览（可自由选皮肤、形状、图标、文字或自定义小图）');
    stageInfo.style.cssText = 'font-size:12px;line-height:1.45;flex:1;';
    const previewFab = document.createElement('div');
    previewFab.className = 'cv-fab cv-fab-preview-demo';
    renderFabVisual(previewFab, fabCfg);
    stage.append(stageInfo, previewFab);
    fabCard.appendChild(stage);

    const commitFabLive = () => {
      const s = getStore();
      s.fab = { ...s.fab, ...fabCfg };
      saveStore(s);
      renderFabVisual(previewFab, s.fab);
      applyFloatingButtonStyle();
    };

    const themeRow = el('div', 'cv-row');
    const themeBtns = new Map();
    const updateThemeBtns = () => {
      for (const [k, b] of themeBtns.entries()) {
        b.className = `cv-btn cv-btn-sm ${fabCfg.theme === k ? 'cv-btn-primary' : ''}`;
      }
    };
    for (const [k, def] of Object.entries(FAB_THEMES)) {
      const tb = el('button', `cv-btn cv-btn-sm ${fabCfg.theme === k ? 'cv-btn-primary' : ''}`, def.label);
      tb.type = 'button';
      tb.addEventListener('click', () => {
        fabCfg.theme = k;
        updateThemeBtns();
        commitFabLive();
      });
      themeBtns.set(k, tb);
      themeRow.appendChild(tb);
    }
    const colorPick = document.createElement('input');
    colorPick.type = 'color';
    colorPick.value = fabCfg.customColor || '#4f46e5';
    colorPick.title = '选择自定义主题色';
    colorPick.style.cssText = 'width:32px;height:28px;border:none;background:transparent;cursor:pointer;padding:0;';
    colorPick.addEventListener('input', () => {
      fabCfg.theme = 'custom';
      fabCfg.customColor = colorPick.value;
      updateThemeBtns();
      commitFabLive();
    });
    themeRow.appendChild(colorPick);

    const shapeRow = el('div', 'cv-row');
    const shapeSel = el('select', 'cv-select cv-select-inline');
    shapeSel.appendChild(new Option('形状：圆形', 'circle'));
    shapeSel.appendChild(new Option('形状：圆角方块', 'rounded'));
    shapeSel.appendChild(new Option('形状：胶囊标签', 'pill'));
    shapeSel.value = fabCfg.shape || 'circle';
    shapeSel.addEventListener('change', () => {
      fabCfg.shape = shapeSel.value;
      commitFabLive();
    });

    const iconSel = el('select', 'cv-select cv-select-inline');
    iconSel.appendChild(new Option('图标：魔典书卷', 'book'));
    iconSel.appendChild(new Option('图标：万界星芒', 'sparkle'));
    iconSel.appendChild(new Option('图标：皇冠', 'crown'));
    iconSel.appendChild(new Option('图标：角色图鉴卡', 'card'));
    iconSel.appendChild(new Option('图标：自定义文字/Emoji', 'text'));
    iconSel.appendChild(new Option('图标：自定义头像小图', 'image'));
    iconSel.value = fabCfg.iconType || 'book';
    iconSel.addEventListener('change', () => {
      fabCfg.iconType = iconSel.value;
      commitFabLive();
    });

    const labelInp = el('input', 'cv-input');
    labelInp.type = 'text';
    labelInp.style.width = '110px';
    labelInp.placeholder = '文字/Emoji';
    labelInp.value = fabCfg.labelText || '档案';
    labelInp.addEventListener('input', () => {
      fabCfg.labelText = labelInp.value;
      commitFabLive();
    });
    shapeRow.append(shapeSel, iconSel, labelInp);

    const imgRow = el('div', 'cv-row');
    const fabImgInp = document.createElement('input');
    fabImgInp.type = 'file';
    fabImgInp.accept = 'image/*';
    fabImgInp.className = 'cv-file-hidden';
    fabImgInp.addEventListener('change', async () => {
      const f = fabImgInp.files?.[0];
      if (!f) return;
      try {
        const comp = await compressImageToDataUrl(f, { maxSide: 96, quality: 0.82 });
        fabCfg.customImage = comp.dataUrl;
        fabCfg.iconType = 'image';
        iconSel.value = 'image';
        commitFabLive();
        showToast('悬浮球自定义头像已更新', 'success');
      } catch (err) {
        showToast(`读取小图失败：${err.message || err}`, 'error');
      }
      fabImgInp.value = '';
    });
    const pickFabImgBtn = el('button', 'cv-btn cv-btn-info cv-btn-sm', '上传悬浮球自定义小图');
    pickFabImgBtn.type = 'button';
    pickFabImgBtn.addEventListener('click', () => fabImgInp.click());
    const clrFabImgBtn = el('button', 'cv-btn cv-btn-sm', '清除小图');
    clrFabImgBtn.type = 'button';
    clrFabImgBtn.addEventListener('click', () => {
      fabCfg.customImage = '';
      if (fabCfg.iconType === 'image') {
        fabCfg.iconType = 'book';
        iconSel.value = 'book';
      }
      commitFabLive();
    });
    imgRow.append(pickFabImgBtn, clrFabImgBtn, fabImgInp);

    const sliderRow = el('div', 'cv-row');
    const sizeLbl = el('span', 'cv-muted', `大小 ${fabCfg.size || 46}px`);
    const sizeRange = document.createElement('input');
    sizeRange.type = 'range';
    sizeRange.min = '36';
    sizeRange.max = '58';
    sizeRange.value = String(fabCfg.size || 46);
    sizeRange.style.width = '110px';
    sizeRange.addEventListener('input', () => {
      fabCfg.size = Number(sizeRange.value);
      sizeLbl.textContent = `大小 ${fabCfg.size}px`;
      commitFabLive();
    });

    const opaVal = Math.round((Number(fabCfg.opacity ?? 0.92)) * 100);
    const opaLbl = el('span', 'cv-muted', `透明度 ${opaVal}%`);
    const opaRange = document.createElement('input');
    opaRange.type = 'range';
    opaRange.min = '35';
    opaRange.max = '100';
    opaRange.value = String(opaVal);
    opaRange.style.width = '110px';
    opaRange.addEventListener('input', () => {
      fabCfg.opacity = Number(opaRange.value) / 100;
      opaLbl.textContent = `透明度 ${opaRange.value}%`;
      commitFabLive();
    });
    sliderRow.append(sizeLbl, sizeRange, opaLbl, opaRange);

    const tSnap = makeToggle('松手自动吸附屏幕左右边缘（记住位置）', fabCfg.edgeSnap !== false);
    tSnap.c.addEventListener('change', () => {
      fabCfg.edgeSnap = tSnap.c.checked;
      commitFabLive();
    });
    const tDock = makeToggle('闲置 3 秒后贴边半透明收起一半（不挡正文）', fabCfg.autoDockHalf !== false);
    tDock.c.addEventListener('change', () => {
      fabCfg.autoDockHalf = tDock.c.checked;
      commitFabLive();
    });

    fabCard.append(themeRow, shapeRow, imgRow, sliderRow, tSnap.w, tDock.w);
    body.appendChild(fabCard);

    const actRow = el('div', 'cv-row');
    const saveCfgBtn = el('button', 'cv-btn cv-btn-primary', '保存全部设置');
    saveCfgBtn.type = 'button';
    const testBtn = el('button', 'cv-btn cv-btn-success', '测试接口连通性');
    testBtn.type = 'button';

    const applySettings = async () => {
      const s = getStore();
      const apiCfg = readFormApiConfig();
      s.api = { ...apiCfg };
      if (editingPresetId && s.apiPresets?.[editingPresetId]) {
        const curPreset = s.apiPresets[editingPresetId];
        s.apiPresets[editingPresetId] = {
          ...curPreset,
          name: presetNameInp.value.trim() || curPreset.name,
          ...apiCfg,
          updatedAt: Date.now()
        };
        s.activeApiPresetId = editingPresetId;
      } else {
        s.activeApiPresetId = '';
      }
      s.archiveMode = modeSel.value;
      s.defaultTemplate = tplSel.value;
      s.portraitMaxSide = parseInt(sideSel.value, 10) || 360;
      s.serperApiKey = serperInp.value.trim();
      s.autoBindProtocolWorldbook = tAutoProto.c.checked;
      s.notifyOnChatWorldbookBind = tNotifyWbBind.c.checked;
      s.promptDeleteChatWorldbookOnChatDelete = tDelWbPrompt.c.checked;
      s.autoFetchPortrait = tAutoPic.c.checked;
      s.autoSyncOnMention = tAutoSync.c.checked;
      s.showFloatingButton = tFab.c.checked;
      s.fab = { ...s.fab, ...fabCfg };
      saveStore(s);
      renderPresetBar();
      applyFloatingButtonStyle();
      if (hasWorldbookWriteCapability()) {
        try {
          if (s.autoBindProtocolWorldbook) await syncProtocolEntryToChatWorldbook(s.defaultTemplate);
          else await removeProtocolEntryFromChatWorldbook();
        } catch (_) {}
      }
    };

    saveCfgBtn.addEventListener('click', async () => {
      await applySettings();
      showToast('配置已保存并即时生效', 'success', { logAction: '保存设置' });
    });

    testBtn.addEventListener('click', async () => {
      await applySettings();
      testBtn.disabled = true;
      try {
        await runWithStatus('测试 AI 接口连通性', async () => {
          const res = await testApiConnection();
          showToast(`接口连通正常：${res?.msg || 'OK'}`, 'success', { logAction: '测试接口连通' });
        });
      } catch (_) {}
      testBtn.disabled = false;
    });

    actRow.append(saveCfgBtn, testBtn);
    body.appendChild(actRow);
  };

  // --- TAB 5: LIVE RUNTIME LOGS ---
  const renderLogsTab = () => {
    const allLogs = getLogs();
    const filtered = logFilter === 'error' ? allLogs.filter((l) => l.level === 'error') : allLogs;

    const topCard = el('div', 'cv-card');
    const row = el('div', 'cv-row');
    const fAllBtn = el('button', `cv-btn cv-btn-sm ${logFilter === 'all' ? 'cv-btn-primary' : ''}`, `全部 (${allLogs.length})`);
    fAllBtn.type = 'button';
    fAllBtn.addEventListener('click', () => {
      logFilter = 'all';
      renderBodyOnly();
    });
    const errCnt = allLogs.filter((l) => l.level === 'error').length;
    const fErrBtn = el('button', `cv-btn cv-btn-sm ${logFilter === 'error' ? 'cv-btn-danger' : ''}`, `仅看错误 (${errCnt})`);
    fErrBtn.type = 'button';
    fErrBtn.addEventListener('click', () => {
      logFilter = 'error';
      renderBodyOnly();
    });
    const copyBtn = el('button', 'cv-btn cv-btn-sm cv-btn-info', '复制日志');
    copyBtn.type = 'button';
    copyBtn.addEventListener('click', async () => {
      try {
        await navigator.clipboard.writeText(formatLogsText() || '暂无日志');
        showToast('已复制全部运行日志到剪贴板', 'success');
      } catch (err) {
        showToast(`复制失败：${err.message || err}`, 'error');
      }
    });
    const clrBtn = el('button', 'cv-btn cv-btn-sm cv-btn-warn', '清空日志');
    clrBtn.type = 'button';
    clrBtn.addEventListener('click', () => {
      clearLogs();
      renderAll();
    });
    row.append(fAllBtn, fErrBtn, copyBtn, clrBtn);
    topCard.append(el('div', '', '运行日志（自动记录所有建档、同步、立绘抓取进度与报错原因）'), row);
    body.appendChild(topCard);

    if (!filtered.length) {
      const empty = el('div', 'cv-card');
      empty.appendChild(el('div', 'cv-muted', logFilter === 'error' ? '太棒了，当前没有报错记录！' : '暂无运行日志，执行任意操作后会自动记录在此。'));
      body.appendChild(empty);
      return;
    }

    const list = el('div', 'cv-log-list');
    const tagMap = { pending: '进行中', success: '成功', error: '错误', info: '信息' };
    for (const item of filtered) {
      const div = el('div', `cv-log-item cv-log-${item.level}`);
      const headLine = el('div', '');
      headLine.style.cssText = 'display:flex;justify-content:space-between;gap:6px;font-weight:700;margin-bottom:2px;';
      headLine.append(el('span', '', `[${tagMap[item.level] || item.level}] ${item.action}`), el('span', 'cv-muted', item.time));
      div.appendChild(headLine);
      if (item.detail) div.appendChild(el('div', 'cv-muted', item.detail));
      list.appendChild(div);
    }
    body.appendChild(list);
  };

  // --- DEDICATED TAB: CUSTOM TEMPLATES ---
  const renderTemplatesTab = () => {
    const store = getStore();
    const allTemplates = listAllTemplates();
    const customCount = allTemplates.filter((t) => !t.builtin).length;
    const allCats = listTemplateCategories();
    const isTplCompact = store.templateViewMode === 'compact';

    if (
      tplCategoryFilter !== '__ALL__' &&
      tplCategoryFilter !== '__UNCATEGORIZED__' &&
      !allCats.includes(tplCategoryFilter)
    ) {
      tplCategoryFilter = '__ALL__';
    }

    const topCard = el('div', 'cv-card');
    const headRow = el('div', 'cv-row');
    headRow.style.justifyContent = 'space-between';
    const headTitle = el('div', 'cv-sec-title', `建档模板管理（共 ${allTemplates.length} 套 · 自定义 ${customCount} 套）`);

    const headActs = el('div', 'cv-row');
    const tplViewBtn = el(
      'button',
      `cv-btn cv-btn-sm ${isTplCompact ? 'cv-btn-primary' : 'cv-btn-info'}`,
      isTplCompact ? '切回卡片视图' : '紧凑横栏视图'
    );
    tplViewBtn.type = 'button';
    tplViewBtn.addEventListener('click', () => {
      const s = getStore();
      s.templateViewMode = s.templateViewMode === 'compact' ? 'card' : 'compact';
      saveStore(s);
      renderBodyOnly();
    });

    const addTplBtn = el('button', 'cv-btn cv-btn-primary cv-btn-sm', '+ 新建自定义模板');
    addTplBtn.type = 'button';
    addTplBtn.addEventListener('click', () => {
      const preCat = tplCategoryFilter !== '__ALL__' && tplCategoryFilter !== '__UNCATEGORIZED__' ? tplCategoryFilter : '';
      openTemplateEditorModal(preCat ? { category: preCat } : null, () => renderBodyOnly());
    });
    headActs.append(tplViewBtn, addTplBtn);
    headRow.append(headTitle, headActs);

    const toolRow = el('div', 'cv-row');
    const aiMakerBtn = el('button', 'cv-btn cv-btn-success cv-btn-sm', '🤖 AI 制作模板助手');
    aiMakerBtn.type = 'button';
    aiMakerBtn.addEventListener('click', () => openAiTemplateMakerModal(() => renderBodyOnly()));

    const impTplBtn = el('button', 'cv-btn cv-btn-info cv-btn-sm', '导入模板 (文件/粘贴)');
    impTplBtn.type = 'button';
    impTplBtn.addEventListener('click', () => openTemplateImportModal(() => renderBodyOnly()));

    const expAllTplBtn = el('button', 'cv-btn cv-btn-sm', `导出全部自定义模板 (${customCount})`);
    expAllTplBtn.type = 'button';
    expAllTplBtn.addEventListener('click', () => {
      const payload = exportTemplatesPayload(null);
      if (!payload.count) {
        showToast('当前还没有自定义模板；你也可以点击下方任意模板的「导出」单独导出参考', 'info');
        return;
      }
      const stamp = new Date().toISOString().slice(0, 10);
      downloadJson(payload, `character-vault-templates-${stamp}.json`);
      showToast(`已导出 ${payload.count} 套自定义建档模板`, 'success', { logAction: '批量导出角色模板' });
    });

    const catMgrBtn = el('button', 'cv-btn cv-btn-sm', '管理模板分类');
    catMgrBtn.type = 'button';
    catMgrBtn.addEventListener('click', () => openTemplateCategoriesModal(() => renderBodyOnly()));

    toolRow.append(aiMakerBtn, impTplBtn, expAllTplBtn, catMgrBtn);

    // Search + Category filter bar
    const filterRow = el('div', 'cv-row');
    const tplSearchInp = el('input', 'cv-input');
    tplSearchInp.type = 'search';
    tplSearchInp.style.flex = '1';
    tplSearchInp.placeholder = '搜索模板名 / 分类 / 提示词...';
    tplSearchInp.value = tplSearchText;
    filterRow.appendChild(tplSearchInp);

    const catBar = el('div', 'cv-folder-bar');
    const uncatCount = allTemplates.filter((t) => !String(t.category || '').trim()).length;
    const makeCatChip = (val, label) => {
      const active = tplCategoryFilter === val;
      const b = el('button', `cv-btn cv-btn-xs ${active ? 'cv-btn-primary' : ''}`, label);
      b.type = 'button';
      b.addEventListener('click', () => {
        tplCategoryFilter = val;
        renderBodyOnly();
      });
      return b;
    };
    catBar.appendChild(makeCatChip('__ALL__', `全部 (${allTemplates.length})`));
    if (uncatCount > 0) catBar.appendChild(makeCatChip('__UNCATEGORIZED__', `未分类 (${uncatCount})`));
    for (const c of allCats) {
      const cnt = allTemplates.filter((t) => String(t.category || '').trim() === c).length;
      catBar.appendChild(makeCatChip(c, `${c} (${cnt})`));
    }

    topCard.append(headRow, toolRow, filterRow, catBar);
    body.appendChild(topCard);

    const tplResultsSlot = el('div', '');
    tplResultsSlot.style.cssText = 'display:flex;flex-direction:column;gap:8px;';
    body.appendChild(tplResultsSlot);

    const renderTemplateResultsOnly = () => {
      tplResultsSlot.textContent = '';
      const filteredTpls = allTemplates.filter((t) => {
        const cat = String(t.category || '').trim();
        if (tplCategoryFilter === '__UNCATEGORIZED__' && cat) return false;
        if (tplCategoryFilter !== '__ALL__' && tplCategoryFilter !== '__UNCATEGORIZED__' && cat !== tplCategoryFilter) return false;
        if (tplSearchText) {
          const hay = `${t.name} ${cat} ${t.promptRules || ''} ${t.q2Label || ''} ${t.q3Label || ''} ${t.wbExtraSection || ''}`.toLowerCase();
          if (!hay.includes(tplSearchText.toLowerCase())) return false;
        }
        return true;
      });

      if (!filteredTpls.length) {
        const empty = el('div', 'cv-card');
        empty.appendChild(el('div', 'cv-muted', '当前分类或搜索条件下没有匹配的建档模板。'));
        tplResultsSlot.appendChild(empty);
        return;
      }

      const makeSetDefaultHandler = (t) => async () => {
        const s = getStore();
        s.defaultTemplate = t.id;
        saveStore(s);
        if (s.pluginEnabled !== false && s.autoBindProtocolWorldbook && hasWorldbookWriteCapability()) {
          await syncProtocolEntryToChatWorldbook(t.id).catch(() => {});
        }
        showToast(`已切换默认模板为「${t.name}」并同步自动建档协议`, 'success', { logAction: '切换默认模板' });
        renderBodyOnly();
      };

      const makeExportHandler = (t) => () => {
        const payload = exportTemplatesPayload([t.id]);
        downloadJson(payload, `character-vault-template-${safeFileSegment(t.name)}.json`);
        showToast(`已导出模板「${t.name}」`, 'success', { logAction: '导出单个角色模板' });
      };

      if (isTplCompact) {
        const list = el('div', 'cv-compact-list');
        for (const t of filteredTpls) {
          const isDef = store.defaultTemplate === t.id;
          const cat = String(t.category || '').trim();
          const row = el('div', `cv-compact-row${isDef ? ' cv-is-default' : ''}`);

          const info = el('div', 'cv-compact-info');
          info.appendChild(el('span', 'cv-compact-name', t.name));
          info.appendChild(el('span', 'cv-pill', t.builtin ? '内置' : '自定义'));
          if (cat) info.appendChild(el('span', 'cv-pill cv-pill-cat', cat));
          if (isDef) info.appendChild(el('span', 'cv-pill cv-pill-sync', '★ 默认'));

          const acts = el('div', 'cv-compact-acts');
          if (!isDef) {
            const useBtn = el('button', 'cv-btn cv-btn-xs cv-btn-success', '默认');
            useBtn.type = 'button';
            useBtn.title = '设为默认模板';
            useBtn.addEventListener('click', makeSetDefaultHandler(t));
            acts.appendChild(useBtn);
          }
          if (t.builtin) {
            const copyBtn = el('button', 'cv-btn cv-btn-xs cv-btn-info', '复');
            copyBtn.type = 'button';
            copyBtn.title = '复制并自定义';
            copyBtn.addEventListener('click', () => openTemplateEditorModal({ ...t, id: '', builtin: false }, () => renderBodyOnly()));
            acts.appendChild(copyBtn);
          } else {
            const editBtn = el('button', 'cv-btn cv-btn-xs cv-btn-info', '编');
            editBtn.type = 'button';
            editBtn.title = '编辑模板';
            editBtn.addEventListener('click', () => openTemplateEditorModal(t, () => renderBodyOnly()));
            acts.appendChild(editBtn);
          }
          const expBtn = el('button', 'cv-btn cv-btn-xs', '导');
          expBtn.type = 'button';
          expBtn.title = '导出模板 JSON';
          expBtn.addEventListener('click', makeExportHandler(t));
          acts.appendChild(expBtn);

          if (!t.builtin) {
            const delBtn = el('button', 'cv-btn cv-btn-xs cv-btn-danger', '删');
            delBtn.type = 'button';
            delBtn.title = '删除自定义模板';
            delBtn.addEventListener('click', () => {
              if (!window.confirm(`确认删除自定义模板「${t.name}」吗？`)) return;
              deleteCustomTemplate(t.id);
              showToast(`已删除自定义模板「${t.name}」`, 'info', { logAction: '删除自定义模板' });
              renderBodyOnly();
            });
            acts.appendChild(delBtn);
          }

          row.append(info, acts);
          list.appendChild(row);
        }
        tplResultsSlot.appendChild(list);
        return;
      }

      for (const t of filteredTpls) {
        const isDef = store.defaultTemplate === t.id;
        const cat = String(t.category || '').trim();
        const card = el('div', `cv-card${isDef ? ' cv-is-default' : ''}`);

        const r1 = el('div', 'cv-row');
        r1.style.justifyContent = 'space-between';
        const titleBox = el('div', 'cv-row');
        titleBox.append(
          el('span', 'cv-pill', t.builtin ? '内置' : '自定义'),
          el('strong', '', t.name)
        );
        if (cat) titleBox.appendChild(el('span', 'cv-pill cv-pill-cat', cat));
        if (isDef) titleBox.appendChild(el('span', 'cv-pill cv-pill-sync', '★ 当前默认'));

        const acts = el('div', 'cv-row');
        if (!isDef) {
          const useBtn = el('button', 'cv-btn cv-btn-sm cv-btn-success', '设为默认');
          useBtn.type = 'button';
          useBtn.addEventListener('click', makeSetDefaultHandler(t));
          acts.appendChild(useBtn);
        }

        const expOneBtn = el('button', 'cv-btn cv-btn-sm', '导出JSON');
        expOneBtn.type = 'button';
        expOneBtn.addEventListener('click', makeExportHandler(t));

        if (t.builtin) {
          const copyBtn = el('button', 'cv-btn cv-btn-sm cv-btn-info', '复制并自定义');
          copyBtn.type = 'button';
          copyBtn.addEventListener('click', () => openTemplateEditorModal({ ...t, id: '', builtin: false }, () => renderBodyOnly()));
          acts.append(copyBtn, expOneBtn);
        } else {
          const editBtn = el('button', 'cv-btn cv-btn-sm cv-btn-info', '编辑提示词');
          editBtn.type = 'button';
          editBtn.addEventListener('click', () => openTemplateEditorModal(t, () => renderBodyOnly()));
          const delBtn = el('button', 'cv-btn cv-btn-sm cv-btn-danger', '删除');
          delBtn.type = 'button';
          delBtn.addEventListener('click', () => {
            if (!window.confirm(`确认删除自定义模板「${t.name}」吗？`)) return;
            deleteCustomTemplate(t.id);
            showToast(`已删除自定义模板「${t.name}」`, 'info', { logAction: '删除自定义模板' });
            renderBodyOnly();
          });
          acts.append(editBtn, expOneBtn, delBtn);
        }
        r1.append(titleBox, acts);

        const ruleBox = el('div', 'cv-muted', `总提示词：${t.promptRules || '（使用通用默认规范）'}`);
        const fieldsBox = el('div', 'cv-muted', `语料②「${t.q2Label}」 · 语料③「${t.q3Label}」 · 末段分组「${t.wbExtraSection} / ${t.wbExtraKey}」`);
        card.append(r1, ruleBox, fieldsBox);
        tplResultsSlot.appendChild(card);
      }
    };

    // Update ONLY tplResultsSlot so mobile search input never blurs!
    tplSearchInp.addEventListener('input', () => {
      tplSearchText = tplSearchInp.value.trim();
      renderTemplateResultsOnly();
    });

    renderTemplateResultsOnly();
  };

  // --- HELPER MODAL: Pick Specific Chats under a Character Card ---
  const openCharacterChatsBindModal = async (ch) => {
    closeSubModal();
    const overlay = el('div', 'cv-sub-overlay');
    overlay.id = SUB_OVERLAY_ID;
    const modal = el('div', 'cv-sub-modal');
    modal.style.maxWidth = '480px';

    const head = el('div', 'cv-row');
    head.style.justifyContent = 'space-between';
    const titleEl = el('div', 'cv-sub-title', `指定聊天绑定 · ${ch.name}`);
    const closeBtn2 = el('button', 'cv-btn cv-btn-sm', '关闭');
    closeBtn2.type = 'button';
    closeBtn2.addEventListener('click', () => closeSubModal());
    head.append(titleEl, closeBtn2);
    modal.appendChild(head);

    const statusLine = el('div', 'cv-muted', '正在拉取该角色卡的聊天记录列表...');
    const listWrap = el('div', 'cv-compact-list');
    modal.append(statusLine, listWrap);

    overlay.addEventListener('click', (ev) => {
      if (ev.target === overlay) closeSubModal();
    });
    overlay.appendChild(modal);
    document.body.appendChild(overlay);

    const renderChatList = (items) => {
      listWrap.textContent = '';
      const store = getStore();
      const curTarget = getCurrentHostTarget();
      const wholeBound = Boolean(store.boundCharacters?.[ch.avatar]);
      if (!items.length) {
        statusLine.textContent = '未拉取到该角色卡的历史聊天记录（可能尚未开始聊天，或可进入该聊天后在上方直接点「绑定当前聊天」）。';
        return;
      }
      statusLine.textContent = wholeBound
        ? `当前该角色卡处于「整卡已绑定」（覆盖全部 ${items.length} 个聊天）；点击下方任意「绑定此聊天」将自动切换为仅绑定所选聊天：`
        : `共找到 ${items.length} 个聊天记录，可按需单独绑定或解绑：`;
      for (const it of items) {
        const isBound = Boolean(store.boundChats?.[it.chatId]);
        const isCur = curTarget.chatId && curTarget.chatId === it.chatId;
        const row = el('div', 'cv-compact-row');
        const info = el('div', 'cv-compact-info');
        info.style.flexDirection = 'column';
        info.style.alignItems = 'flex-start';
        const nm = el('div', 'cv-text-strong', `${it.chatId}${isCur ? '（当前聊天）' : ''}`);
        nm.style.cssText = 'font-size:12px;font-weight:700;word-break:break-all;';
        info.appendChild(nm);
        if (it.lastMes) info.appendChild(el('div', 'cv-muted', it.lastMes));

        const bBtn = el('button', `cv-btn cv-btn-xs ${isBound ? 'cv-btn-warn' : 'cv-btn-success'}`, isBound ? '已绑定(解绑)' : '绑定此聊天');
        bBtn.type = 'button';
        bBtn.addEventListener('click', () => {
          const nowBound = toggleChatBinding(it.chatId, ch.avatar, ch.name);
          if (isCur) evaluateBindingForCurrentChat({ isNewChat: false });
          notifyPluginStateChanged();
          showToast(nowBound ? `已绑定指定聊天「${it.chatId}」` : `已解绑聊天「${it.chatId}」`, 'info', { logAction: '切换特定聊天绑定' });
          renderChatList(items);
          renderAll();
        });
        row.append(info, bBtn);
        listWrap.appendChild(row);
      }
    };

    try {
      const fetched = await fetchCharacterChatsList(ch.avatar);
      // Merge current chat if it belongs to this character and wasn't returned yet
      const cur = getCurrentHostTarget();
      if (cur.charAvatar === ch.avatar && cur.chatId && !fetched.some((x) => x.chatId === cur.chatId)) {
        fetched.unshift({ chatId: cur.chatId, lastMes: '当前正在进行的聊天' });
      }
      // Also include any already-bound chats for this character
      const store = getStore();
      for (const bc of Object.values(store.boundChats || {})) {
        if (bc?.charAvatar === ch.avatar && !fetched.some((x) => x.chatId === bc.chatId)) {
          fetched.push({ chatId: bc.chatId, lastMes: '已记录绑定聊天' });
        }
      }
      renderChatList(fetched);
    } catch (err) {
      const cur = getCurrentHostTarget();
      const fallback = [];
      if (cur.charAvatar === ch.avatar && cur.chatId) fallback.push({ chatId: cur.chatId, lastMes: '当前正在进行的聊天' });
      const store = getStore();
      for (const bc of Object.values(store.boundChats || {})) {
        if (bc?.charAvatar === ch.avatar && !fallback.some((x) => x.chatId === bc.chatId)) {
          fallback.push({ chatId: bc.chatId, lastMes: '已记录绑定聊天' });
        }
      }
      statusLine.textContent = `接口拉取历史聊天失败（${err.message || err}），已显示当前/已记录聊天：`;
      renderChatList(fallback);
    }
  };

  // --- DEDICATED TAB: BINDINGS & MASTER SWITCH ---
  const renderBindingsTab = () => {
    const store = getStore();
    const isEnabled = store.pluginEnabled !== false;
    const target = getCurrentHostTarget();
    const boundInfo = isTargetBound(target);
    const hasRules = hasAnyBindingRules();

    // 1. Master Switch Card
    const swCard = el('div', `cv-card ${isEnabled ? 'cv-card-success' : 'cv-card-danger'}`);
    const swHead = el('div', 'cv-row');
    swHead.style.justifyContent = 'space-between';
    const swTitle = el(
      'div',
      isEnabled ? 'cv-text-success' : 'cv-text-danger',
      isEnabled ? '✅ 插件总开关：已开启（正常运行中）' : '⛔ 插件总开关：已关闭（完全休眠，等同未启用）'
    );
    swTitle.style.cssText = 'font-size:13.5px;font-weight:700;';
    const swBtn = el(
      'button',
      `cv-btn cv-btn-sm ${isEnabled ? 'cv-btn-danger' : 'cv-btn-success'}`,
      isEnabled ? '关闭插件总开关' : '立即开启插件总开关'
    );
    swBtn.type = 'button';
    swBtn.addEventListener('click', () => {
      const next = setPluginEnabled(!isEnabled);
      notifyPluginStateChanged();
      addLog('info', next ? '手动开启插件总开关' : '手动关闭插件总开关', next ? '插件已恢复运行' : '已停用所有自动侦测与同步（悬浮球保留灰显方便随时开启）');
      showToast(next ? '插件总开关已开启' : '插件总开关已关闭（自动功能已休眠，悬浮球保留方便随时点开）', next ? 'success' : 'info');
      renderAll();
    });
    swHead.append(swTitle, swBtn);

    const autoSwWrap = el('label', 'cv-row');
    autoSwWrap.style.fontSize = '12px';
    const autoSwChk = document.createElement('input');
    autoSwChk.type = 'checkbox';
    autoSwChk.checked = store.autoSwitchByBinding !== false;
    autoSwChk.addEventListener('change', () => {
      const s = getStore();
      s.autoSwitchByBinding = autoSwChk.checked;
      saveStore(s);
      evaluateBindingForCurrentChat({ isNewChat: false });
      notifyPluginStateChanged();
      renderAll();
    });
    autoSwWrap.append(
      autoSwChk,
      el('span', '', '按绑定名单自动启停总开关（已绑定整卡每次新聊自动开启；切到未绑定角色卡/聊天自动关闭休眠）')
    );

    const swNote = el(
      'div',
      'cv-muted',
      hasRules
        ? '当前已配置绑定名单：进入已绑定角色卡（含该卡以后每次新建聊天）或已绑定特定聊天时，总开关将自动开启；切往未绑定角色卡时自动关闭休眠。'
        : '当前尚未绑定任何角色卡或聊天，总开关完全由你手动控制。一旦在下方绑定任意角色卡或聊天，即可自动按绑定名单启停。'
    );
    swCard.append(swHead, autoSwWrap, swNote);
    body.appendChild(swCard);

    // 2. Current Active Character / Chat Quick Bind Card
    const curCard = el('div', 'cv-card');
    curCard.appendChild(el('div', '', '当前正在进行的会话快捷绑定'));
    if (!target.charAvatar && !target.chatId) {
      curCard.appendChild(el('div', 'cv-muted', '当前未进入任何角色卡聊天。进入某个角色卡后可在此一键绑定整卡或仅绑定当前聊天。'));
    } else {
      const statusText =
        boundInfo.by === 'character'
          ? '状态：整张角色卡已绑定（此卡所有聊天与未来新聊均自动开启总开关）'
          : boundInfo.by === 'chat'
            ? '状态：仅当前这一个聊天已单独绑定'
            : '状态：当前角色卡与聊天均未绑定';
      curCard.append(
        el('div', 'cv-muted', `当前角色卡：${target.charName || target.charAvatar} ｜ 当前聊天：${target.chatId || '无'}`),
        el('div', 'cv-muted', statusText)
      );
      const qRow = el('div', 'cv-row');
      if (target.charAvatar) {
        const isCharBound = Boolean(store.boundCharacters?.[target.charAvatar]);
        const bCharBtn = el(
          'button',
          `cv-btn cv-btn-sm ${isCharBound ? 'cv-btn-warn' : 'cv-btn-primary'}`,
          isCharBound ? '解绑当前整张角色卡' : '绑定当前整张角色卡（新聊自动开启）'
        );
        bCharBtn.type = 'button';
        bCharBtn.addEventListener('click', () => {
          const nowOn = toggleCharacterBinding(target.charAvatar, target.charName);
          evaluateBindingForCurrentChat({ isNewChat: false });
          notifyPluginStateChanged();
          showToast(nowOn ? `已绑定整卡「${target.charName}」并开启总开关` : `已解绑整卡「${target.charName}」`, 'success', {
            logAction: '切换当前整卡绑定'
          });
          renderAll();
        });
        qRow.appendChild(bCharBtn);
      }
      if (target.chatId) {
        const isCharBound = Boolean(target.charAvatar && store.boundCharacters?.[target.charAvatar]);
        const isChatB = Boolean(store.boundChats?.[target.chatId]);
        const bChatBtn = el(
          'button',
          `cv-btn cv-btn-sm ${isChatB ? 'cv-btn-warn' : 'cv-btn-info'}`,
          isChatB ? '解绑当前这一聊天' : isCharBound ? '改为仅绑定当前这一聊天' : '仅绑定当前这一个聊天'
        );
        bChatBtn.type = 'button';
        bChatBtn.addEventListener('click', () => {
          const nowOn = toggleChatBinding(target.chatId, target.charAvatar, target.charName);
          evaluateBindingForCurrentChat({ isNewChat: false });
          notifyPluginStateChanged();
          showToast(
            nowOn
              ? (isCharBound ? `已从整卡绑定切换为仅绑定当前聊天「${target.chatId}」` : `已单独绑定当前聊天「${target.chatId}」`)
              : `已解绑当前聊天「${target.chatId}」`,
            'info',
            { logAction: '切换当前聊天绑定' }
          );
          renderAll();
        });
        qRow.appendChild(bChatBtn);
      }
      curCard.appendChild(qRow);
    }
    body.appendChild(curCard);

    // 3. All Installed SillyTavern Character Cards List
    const listCard = el('div', 'cv-card');
    const hostChars = listHostCharacters();
    // Ensure any already-bound avatar not currently in ctx.characters still appears
    const charMap = new Map(hostChars.map((c) => [c.avatar, c]));
    for (const [av, info] of Object.entries(store.boundCharacters || {})) {
      if (!charMap.has(av)) charMap.set(av, { avatar: av, name: info?.name || av });
    }
    const allChars = Array.from(charMap.values()).sort((a, b) => {
      if (a.avatar === target.charAvatar) return -1;
      if (b.avatar === target.charAvatar) return 1;
      const ab = store.boundCharacters?.[a.avatar] ? 1 : 0;
      const bb = store.boundCharacters?.[b.avatar] ? 1 : 0;
      if (ab !== bb) return bb - ab;
      return a.name.localeCompare(b.name, 'zh-CN');
    });

    const boundChatCountByAv = new Map();
    for (const bc of Object.values(store.boundChats || {})) {
      if (!bc?.charAvatar) continue;
      boundChatCountByAv.set(bc.charAvatar, (boundChatCountByAv.get(bc.charAvatar) || 0) + 1);
    }

    const headBar = el('div', 'cv-row');
    const cSearch = el('input', 'cv-input');
    cSearch.type = 'search';
    cSearch.style.flex = '1';
    cSearch.placeholder = `搜索酒馆角色卡（共 ${allChars.length} 张）...`;
    cSearch.value = charBindSearch;

    const onlyBWrap = el('label', 'cv-row');
    onlyBWrap.style.fontSize = '12px';
    const onlyBChk = document.createElement('input');
    onlyBChk.type = 'checkbox';
    onlyBChk.checked = charBindOnlyBound;
    onlyBWrap.append(onlyBChk, el('span', '', '仅看已绑定'));
    headBar.append(cSearch, onlyBWrap);

    const charListSlot = el('div', '');
    listCard.append(el('div', '', '系统全部角色卡绑定管理（可设为「绑定整卡」或点「指定聊天」只绑某几个聊天）'), headBar, charListSlot);

    const renderCharListOnly = () => {
      charListSlot.textContent = '';
      const shownChars = allChars.filter((c) => {
        const isWhole = Boolean(store.boundCharacters?.[c.avatar]);
        const chatCnt = boundChatCountByAv.get(c.avatar) || 0;
        if (charBindOnlyBound && !isWhole && chatCnt === 0) return false;
        if (charBindSearch && !`${c.name} ${c.avatar}`.toLowerCase().includes(charBindSearch.toLowerCase())) return false;
        return true;
      });

      if (!shownChars.length) {
        charListSlot.appendChild(el('div', 'cv-muted', allChars.length ? '当前筛选条件下没有匹配的角色卡。' : '未读取到酒馆角色卡列表。'));
        return;
      }

      const cList = el('div', 'cv-compact-list');
      for (const ch of shownChars) {
        const isWhole = Boolean(store.boundCharacters?.[ch.avatar]);
        const chatCnt = boundChatCountByAv.get(ch.avatar) || 0;
        const isCur = ch.avatar === target.charAvatar;

        const row = el('div', 'cv-compact-row');
        const info = el('div', 'cv-compact-info');
        info.appendChild(el('span', 'cv-compact-name', ch.name));
        if (isCur) info.appendChild(el('span', 'cv-pill', '当前'));
        if (isWhole) info.appendChild(el('span', 'cv-pill cv-pill-sync', '整卡已绑'));
        else if (chatCnt > 0) info.appendChild(el('span', 'cv-pill', `已绑${chatCnt}聊`));

        const acts = el('div', 'cv-compact-acts');
        const wholeBtn = el(
          'button',
          `cv-btn cv-btn-xs ${isWhole ? 'cv-btn-warn' : 'cv-btn-primary'}`,
          isWhole ? '解绑整卡' : '绑定整卡'
        );
        wholeBtn.type = 'button';
        wholeBtn.addEventListener('click', () => {
          const nowOn = toggleCharacterBinding(ch.avatar, ch.name);
          if (isCur) evaluateBindingForCurrentChat({ isNewChat: false });
          notifyPluginStateChanged();
          showToast(nowOn ? `已绑定整卡「${ch.name}」` : `已解绑整卡「${ch.name}」`, 'info', { logAction: '切换整卡绑定' });
          renderAll();
        });

        const chatsBtn = el(
          'button',
          'cv-btn cv-btn-xs cv-btn-info',
          isWhole ? '改选指定聊天' : chatCnt > 0 ? `指定聊天(${chatCnt})` : '指定聊天'
        );
        chatsBtn.type = 'button';
        chatsBtn.addEventListener('click', () => openCharacterChatsBindModal(ch));

        acts.append(wholeBtn, chatsBtn);
        row.append(info, acts);
        cList.appendChild(row);
      }
      charListSlot.appendChild(cList);
    };

    // Update ONLY charListSlot so cSearch never loses focus or collapses mobile keyboard!
    cSearch.addEventListener('input', () => {
      charBindSearch = cSearch.value.trim();
      renderCharListOnly();
    });
    onlyBChk.addEventListener('change', () => {
      charBindOnlyBound = onlyBChk.checked;
      renderCharListOnly();
    });

    renderCharListOnly();
    body.appendChild(listCard);

    // 4. Individually Bound Chats Overview
    const boundChatsArr = Object.values(store.boundChats || {});
    if (boundChatsArr.length > 0) {
      const bcCard = el('div', 'cv-card');
      bcCard.appendChild(el('div', '', `已单独绑定的指定聊天 (${boundChatsArr.length})`));
      const bcList = el('div', 'cv-compact-list');
      for (const bc of boundChatsArr) {
        const row = el('div', 'cv-compact-row');
        const info = el('div', 'cv-compact-info');
        info.append(
          el('span', 'cv-compact-name', bc.chatId),
          ...(bc.charName ? [el('span', 'cv-pill', bc.charName)] : [])
        );
        const rmBtn = el('button', 'cv-btn cv-btn-xs cv-btn-danger', '解绑');
        rmBtn.type = 'button';
        rmBtn.addEventListener('click', () => {
          toggleChatBinding(bc.chatId, bc.charAvatar, bc.charName);
          if (bc.chatId === target.chatId) evaluateBindingForCurrentChat({ isNewChat: false });
          notifyPluginStateChanged();
          renderAll();
        });
        row.append(info, rmBtn);
        bcList.appendChild(row);
      }
      bcCard.appendChild(bcList);
      body.appendChild(bcCard);
    }
  };

  const renderBodyOnly = () => {
    body.textContent = '';
    if (currentTab === 'library') renderLibraryTab();
    else if (currentTab === 'build') renderBuildTab();
    else if (currentTab === 'templates') renderTemplatesTab();
    else if (currentTab === 'bindings') renderBindingsTab();
    else if (currentTab === 'io') renderIoTab();
    else if (currentTab === 'settings') renderSettingsTab();
    else renderLogsTab();
  };

  const renderAll = async () => {
    updateHeaderState();
    renderTabs();
    syncedNames = await getSyncedNameSet();
    renderBodyOnly();
  };

  activeRefresh = renderAll;

  const unsubLogs = subscribeLogs(() => {
    if (document.getElementById(OVERLAY_ID)) {
      renderTabs();
      if (currentTab === 'logs') renderBodyOnly();
    }
  });

  const closeAll = () => {
    unsubLogs();
    document.removeEventListener('keydown', onEsc);
    closeVaultModal();
  };

  closeBtn.addEventListener('click', closeAll);
  overlay.addEventListener('click', (ev) => {
    if (ev.target === overlay) closeAll();
  });

  const onEsc = (ev) => {
    if (ev.key === 'Escape') {
      if (document.getElementById(LIGHTBOX_ID)) closeLightbox();
      else if (document.getElementById(SUB_OVERLAY_ID)) closeSubModal();
      else closeAll();
    }
  };
  document.addEventListener('keydown', onEsc);

  modal.append(header, tabsBar, body);
  overlay.appendChild(modal);
  document.body.appendChild(overlay);
  renderAll();
}

export function openVaultModalForRecord(payload) {
  const isObj = payload && typeof payload === 'object';
  const charName = isObj ? String(payload.name || '').trim() : String(payload || '').trim();
  const mode = isObj ? payload.mode || 'new' : 'new';
  const inlineDraft = isObj ? payload.draft || null : null;

  openVaultModal('library');
  if (!charName) return;

  const existing = findRecordByName(charName);
  const pending = findPendingDraftByName(charName);
  const draftToUse = pending?.draft || inlineDraft;

  // If unsaved (e.g. user accidentally closed review modal) or pending update -> ALWAYS reopen the full draft!
  if (draftToUse && (!existing || mode === 'update' || pending)) {
    const store = getStore();
    const merged = { ...draftToUse, template: existing?.template || store.defaultTemplate || 'nsfw_harem' };
    savePendingDraft({ mode: existing ? 'update' : mode, draft: merged, chatId: getSTContext()?.chatId || '' });
    openEditorModal(
      { ...merged, id: existing?.id || '', history: existing?.history || [] },
      {
        title: existing ? `恢复验收角色更新（含旧值对比）· ${charName}` : `恢复验收新角色草稿 · ${charName}`,
        diffFrom: existing || null,
        isPendingDraft: true
      }
    );
    return;
  }

  if (existing) {
    openEditorModal(existing, { title: `查看 / 编辑角色绿灯档案 · ${existing.name}` });
  }
}

// ========================
// Fail-Safe Confirmation Modal: Delete Bound Chat Worldbook After Chat Deletion
// NEVER deletes automatically; ONLY explicit click on the red confirm button deletes!
// ========================
export function openDeleteChatWorldbookConfirmModal({
  chatId,
  wbName,
  charName = '',
  summary = null,
  sharedCount = 0,
  onDeleted = null,
  onKept = null
}) {
  if (!wbName) return;
  const old = document.getElementById(DEL_WB_MODAL_ID);
  if (old) old.remove();

  const overlay = el('div', 'cv-sub-overlay');
  overlay.id = DEL_WB_MODAL_ID;
  overlay.style.zIndex = '99800';
  overlay.setAttribute('role', 'alertdialog');
  overlay.setAttribute('aria-modal', 'true');

  const modal = el('div', 'cv-sub-modal cv-sub-modal-danger');
  modal.style.maxWidth = '440px';

  const title = el('div', 'cv-text-danger', '检测到聊天已删除 · 是否清理绑定世界书？');
  title.style.cssText = 'font-size:15px;font-weight:700;';

  const infoBox = el('div', 'cv-card cv-card-danger');

  const line1 = el('div', 'cv-text-2', `已删除聊天：${chatId || '当前聊天'}${charName ? `（角色：${charName}）` : ''}`);
  line1.style.cssText = 'font-size:12.5px;word-break:break-all;';
  const line2 = el('div', 'cv-text-danger-2', `关联的聊天世界书：${wbName}`);
  line2.style.cssText = 'font-size:13px;font-weight:700;word-break:break-all;';

  infoBox.append(line1, line2);

  if (summary && summary.totalEntries >= 0) {
    const line3 = el('div', 'cv-muted', `该世界书当前共 ${summary.totalEntries} 条条目（其中本插件创建 ${summary.vaultEntries} 条）。`);
    infoBox.appendChild(line3);
  }
  if (sharedCount > 0) {
    const warnShared = el('div', 'cv-warn-strip', `⚠️ 注意：检测到另有 ${sharedCount} 个历史聊天记录也曾绑定同名世界书，如仍需使用请务必点「保留」！`);
    infoBox.appendChild(warnShared);
  }

  const safeNote = el(
    'div',
    'cv-muted',
    '安全保障：仅当你明确点击下方红色「确认删除」按钮时才会删除该聊天世界书；点「保留」、点空白处、按 ESC 或任何意外关闭都不会删除。主档案库中的角色档案与角色卡原世界书均不受影响。'
  );

  const btnRow = el('div', 'cv-row');
  btnRow.style.justifyContent = 'flex-end';
  btnRow.style.marginTop = '4px';

  const keepBtn = el('button', 'cv-btn cv-btn-primary', '保留世界书（不删除）');
  keepBtn.type = 'button';

  const delBtn = el('button', 'cv-btn cv-btn-danger', '确认删除该绑定世界书');
  delBtn.type = 'button';

  let settled = false;
  const dismissWithoutDelete = (reason = '用户选择保留') => {
    if (settled) return;
    settled = true;
    document.removeEventListener('keydown', onEsc);
    overlay.remove();
    addLog('info', `保留聊天世界书「${wbName}」`, `${reason}，未执行任何删除`);
    if (typeof onKept === 'function') onKept();
  };

  const onEsc = (ev) => {
    if (ev.key === 'Escape') dismissWithoutDelete('按 ESC 关闭弹窗');
  };
  document.addEventListener('keydown', onEsc);

  keepBtn.addEventListener('click', () => dismissWithoutDelete('点击保留按钮'));
  overlay.addEventListener('click', (ev) => {
    if (ev.target === overlay) dismissWithoutDelete('点击弹窗外部');
  });

  // ONLY explicit button click can ever trigger deletion!
  delBtn.addEventListener('click', async () => {
    if (settled) return;
    delBtn.disabled = true;
    keepBtn.disabled = true;
    delBtn.textContent = '正在删除...';
    try {
      await runWithStatus(`删除绑定聊天世界书「${wbName}」`, async () => {
        const res = await deleteChatWorldbookByName(wbName);
        settled = true;
        document.removeEventListener('keydown', onEsc);
        overlay.remove();
        showToast(`已删除绑定聊天世界书「${wbName}」`, 'success', {
          logAction: `删除聊天世界书(${res.method})`
        });
        if (typeof onDeleted === 'function') onDeleted();
      });
    } catch (_) {
      delBtn.disabled = false;
      keepBtn.disabled = false;
      delBtn.textContent = '确认删除该绑定世界书';
    }
  });

  btnRow.append(keepBtn, delBtn);
  modal.append(title, infoBox, safeNote, btnRow);
  overlay.appendChild(modal);
  document.body.appendChild(overlay);
}
