import {
  clearMutedForChat,
  countOtherBindingsUsingWorldbook,
  evaluateBindingForCurrentChat,
  findPendingDraftByName,
  findRecordByName,
  getChatWorldbookBinding,
  getSTContext,
  getStore,
  isCharacterMutedInChat,
  listRecords,
  normalizeChatKey,
  recordChatWorldbookBinding,
  removeChatBinding,
  removeChatWorldbookBinding,
  savePendingDraft,
  upsertRecord
} from './src/storage.js';
import {
  getCurrentChatWorldbookNameSafe,
  getSyncedNameSet,
  hasWorldbookWriteCapability,
  inspectWorldbookSummary,
  isCharacterPrimaryWorldbook,
  syncProtocolEntryToChatWorldbook,
  syncRecordToChatWorldbook
} from './src/worldbook.js';
import { decorateProtocolBlocksInDom, parseArchiveBlocksFromText, refreshBadgesSavedState } from './src/protocol.js';
import { applyFloatingButtonStyle, mountFloatingButton, unmountFloatingButton } from './src/fab.js';
import { addLog } from './src/logger.js';
import {
  closeVaultModal,
  openDeleteChatWorldbookConfirmModal,
  openEditorModal,
  openVaultModal,
  openVaultModalForRecord,
  showToast,
  tryAutoFetchPortraitForRecord
} from './src/ui.js';

const MENU_ITEM_ID = 'cv-ext-menu-item';

let isMounted = false;
let menuObserver = null;
let chatObserver = null;
let decorateTimer = null;
let protocolBindTimer = null;
let bindingEvalTimer = null;
let pendingIsNewChat = false;
let pendingBindNotify = false;
let lastNotifiedBoundKey = '';
const eventCleanups = [];
const processedBlockKeys = new Set();
let lastActiveChat = { chatId: '', wbName: '', charName: '' };
let stateChangeListener = null;
let recordsChangeListener = null;

function isPluginActive() {
  return getStore().pluginEnabled !== false;
}

function updateWandMenuLabel() {
  const item = document.getElementById(MENU_ITEM_ID);
  if (!item) return;
  const span = item.querySelector('span');
  if (span) span.textContent = isPluginActive() ? '万界角色档案库' : '万界角色档案库 (已关)';
}

function syncPluginRuntimeState({ notifyBind = false } = {}) {
  applyFloatingButtonStyle();
  updateWandMenuLabel();
  if (!isPluginActive()) {
    if (protocolBindTimer) {
      clearTimeout(protocolBindTimer);
      protocolBindTimer = null;
    }
    if (decorateTimer) {
      clearTimeout(decorateTimer);
      decorateTimer = null;
    }
    if (chatObserver) {
      chatObserver.disconnect();
      chatObserver = null;
    }
    return;
  }
  attachChatDomObserver();
  snapshotCurrentChatBinding();
  scheduleEnsureProtocolBound(450, { notify: notifyBind });
  scheduleDecorateDom(120);
}

function applyBindingEvaluation({ isNewChat = false, notifyBind = true } = {}) {
  const res = evaluateBindingForCurrentChat({ isNewChat });
  if (res.changed) {
    if (res.enabled) {
      addLog(
        'info',
        '按绑定规则自动开启插件总开关',
        res.reason === 'bound_character_new_chat'
          ? `绑定角色卡「${res.target?.charName || res.target?.charAvatar}」开启了新聊天`
          : `进入已绑定的${res.reason === 'bound_character' ? '角色卡' : '指定聊天'}`
      );
    } else {
      addLog('info', '按绑定规则自动关闭插件总开关（休眠）', '当前角色卡与聊天未在绑定列表内');
    }
  }
  syncPluginRuntimeState({ notifyBind });
}

function scheduleBindingEvaluation({ isNewChat = false, delayMs = 340 } = {}) {
  if (isNewChat) pendingIsNewChat = true;
  if (bindingEvalTimer) clearTimeout(bindingEvalTimer);
  bindingEvalTimer = setTimeout(() => {
    bindingEvalTimer = null;
    const isNew = pendingIsNewChat;
    pendingIsNewChat = false;
    applyBindingEvaluation({ isNewChat: isNew, notifyBind: true });
  }, delayMs);
}

function snapshotCurrentChatBinding() {
  if (!isPluginActive()) return;
  const ctx = getSTContext();
  const chatId = normalizeChatKey(ctx?.chatId || '');
  if (!chatId) return;
  const charName = ctx?.name2 || ctx?.characters?.[ctx?.characterId]?.name || '';
  const wbName = getCurrentChatWorldbookNameSafe();
  lastActiveChat = { chatId, wbName: wbName || (lastActiveChat.chatId === chatId ? lastActiveChat.wbName : ''), charName };
  if (wbName && !isCharacterPrimaryWorldbook(wbName)) {
    recordChatWorldbookBinding(chatId, wbName, charName);
  }
}

async function handleChatDeletedPrompt(deletedChatArg) {
  const rawArg = typeof deletedChatArg === 'string' ? deletedChatArg : (deletedChatArg?.chatId || deletedChatArg?.file_name || '');
  const deletedKey = normalizeChatKey(rawArg) || lastActiveChat.chatId;
  if (!deletedKey) return;

  // Always clean up per-chat mute entries and any dead per-chat binding rule
  clearMutedForChat(deletedKey);
  const { removed: removedChatRule, restoredPlugin } = removeChatBinding(deletedKey);
  if (removedChatRule) {
    addLog('info', `已清理已删聊天的残留绑定「${deletedKey}」`, restoredPlugin ? '绑定名单已清空，插件总开关已自动恢复开启' : '');
    if (restoredPlugin) syncPluginRuntimeState();
  }

  const store = getStore();
  if (store.promptDeleteChatWorldbookOnChatDelete === false) return;

  const saved = getChatWorldbookBinding(deletedKey);
  // Allow prompting even if switching away from the deleted chat just triggered auto-sleep,
  // as long as this deleted chat actually has a recorded Vault-managed chat worldbook binding!
  if (!isPluginActive() && !saved) return;

  const wbName =
    saved?.wbName ||
    (lastActiveChat.chatId === deletedKey ? lastActiveChat.wbName : '');
  const charName =
    saved?.charName ||
    (lastActiveChat.chatId === deletedKey ? lastActiveChat.charName : '');

  if (!wbName) return;

  // Hard safety guardrail: NEVER offer to delete a character card's primary/additional worldbook!
  if (isCharacterPrimaryWorldbook(wbName)) {
    addLog('info', `跳过删除询问「${wbName}」`, '检测到该世界书属于角色卡绑定世界书，已自动保护');
    removeChatWorldbookBinding(deletedKey);
    return;
  }

  const summary = await inspectWorldbookSummary(wbName);
  if (!summary.exists) {
    removeChatWorldbookBinding(deletedKey);
    return;
  }

  const sharedCount = countOtherBindingsUsingWorldbook(wbName, deletedKey);
  addLog('info', `检测到聊天已删除「${deletedKey}」`, `发现关联聊天世界书「${wbName}」，已弹窗等待用户明确确认`);

  openDeleteChatWorldbookConfirmModal({
    chatId: deletedKey,
    wbName,
    charName,
    summary,
    sharedCount,
    onDeleted: () => {
      removeChatWorldbookBinding(deletedKey);
      if (lastActiveChat.chatId === deletedKey) lastActiveChat = { chatId: '', wbName: '', charName: '' };
    },
    onKept: () => {
      // Remove stale chat key only, keep the worldbook untouched
      removeChatWorldbookBinding(deletedKey);
    }
  });
}

function mountWandMenuEntry() {
  const menu = document.getElementById('extensionsMenu');
  if (!menu) return false;
  if (document.getElementById(MENU_ITEM_ID)) return true;

  const item = document.createElement('div');
  item.id = MENU_ITEM_ID;
  item.className = 'list-group-item flex-container flexGap5 interactable';
  item.tabIndex = 0;
  item.setAttribute('role', 'button');

  const icon = document.createElement('i');
  icon.className = 'fa-solid fa-address-book';
  const label = document.createElement('span');
  label.textContent = '万界角色档案库';

  item.append(icon, label);
  item.addEventListener('click', () => openVaultModal('library'));
  item.addEventListener('keydown', (ev) => {
    if (ev.key === 'Enter' || ev.key === ' ') {
      ev.preventDefault();
      openVaultModal('library');
    }
  });
  menu.appendChild(item);
  return true;
}

function scheduleEnsureProtocolBound(delayMs = 800, { notify = false } = {}) {
  if (notify) pendingBindNotify = true;
  if (protocolBindTimer) clearTimeout(protocolBindTimer);
  if (!isPluginActive()) return;
  protocolBindTimer = setTimeout(async () => {
    protocolBindTimer = null;
    const wantNotify = pendingBindNotify;
    pendingBindNotify = false;
    const store = getStore();
    if (!isPluginActive() || !store.autoBindProtocolWorldbook || !hasWorldbookWriteCapability()) return;
    const ctx = getSTContext();
    const hasCharacter = ctx?.characterId !== undefined && ctx?.characterId !== null && ctx?.characterId !== '';
    const hasChatContext = Boolean(ctx?.chat?.length || ctx?.chatId || ctx?.groupId || hasCharacter);
    if (!hasChatContext) return;
    try {
      const res = await syncProtocolEntryToChatWorldbook(store.defaultTemplate || 'nsfw_harem');
      snapshotCurrentChatBinding();
      if (!res?.ok || !res?.wbName) return;

      const chatKey = normalizeChatKey(ctx?.chatId || '') || (ctx?.groupId ? `group:${ctx.groupId}` : `char:${ctx?.characterId ?? ''}`);
      const boundKey = `${chatKey}::${res.wbName}`;
      const isNewBindingNotice = boundKey !== lastNotifiedBoundKey;

      if (res.createdWorldbook || res.created) {
        addLog('info', '自动绑定建档协议世界书', `已写入当前聊天世界书「${res.wbName}」`);
      } else if (res.updated) {
        addLog('info', '同步更新建档协议世界书', `已更新当前聊天世界书「${res.wbName}」`);
      }

      if (store.notifyOnChatWorldbookBind !== false && (res.createdWorldbook || res.created || (wantNotify && isNewBindingNotice))) {
        lastNotifiedBoundKey = boundKey;
        const charLabel = String(ctx?.name2 || ctx?.characters?.[ctx?.characterId]?.name || '').trim();
        const prefix = charLabel ? `【${charLabel}】` : '';
        if (res.createdWorldbook) {
          showToast(`✦ ${prefix}已自动新建并绑定聊天世界书「${res.wbName}」`, 'success', { duration: 4200 });
        } else if (res.created) {
          showToast(`✦ ${prefix}已绑定聊天世界书「${res.wbName}」并写入建档协议`, 'success', { duration: 4200 });
        } else if (res.updated) {
          showToast(`✦ ${prefix}已绑定聊天世界书「${res.wbName}」（建档协议已更新）`, 'info', { duration: 3600 });
        } else {
          showToast(`✦ ${prefix}当前聊天已绑定世界书「${res.wbName}」（建档协议就绪）`, 'info', { duration: 3200 });
        }
      }
    } catch (err) {
      addLog('error', '自动绑定建档协议失败', err.message || String(err));
    }
  }, delayMs);
}

function isCharacterSavedInVault(name, mode = 'new') {
  const pending = findPendingDraftByName(name);
  if (pending && (mode === 'update' || !findRecordByName(name))) return false;
  return Boolean(findRecordByName(name));
}

function scheduleDecorateDom(delayMs = 90) {
  if (decorateTimer) clearTimeout(decorateTimer);
  if (!isPluginActive()) return;
  decorateTimer = setTimeout(() => {
    if (!isPluginActive()) return;
    const ctx = getSTContext();
    decorateProtocolBlocksInDom(
      (payload) => openVaultModalForRecord(payload),
      ctx?.chat || null,
      isCharacterSavedInVault
    );
  }, delayMs);
}

function attachChatDomObserver() {
  if (!isPluginActive() || chatObserver || typeof MutationObserver === 'undefined') return;
  const chatEl = document.getElementById('chat');
  if (!chatEl) return;
  chatObserver = new MutationObserver(() => {
    if (isPluginActive()) scheduleDecorateDom(80);
  });
  chatObserver.observe(chatEl, { childList: true, subtree: true });
}

async function handleAutoArchiveFromLatestReply() {
  if (!isPluginActive()) return;
  const ctx = getSTContext();
  const chat = Array.isArray(ctx?.chat) ? ctx.chat : [];
  if (!chat.length) return;

  // Inspect latest AI message
  let targetIdx = -1;
  for (let i = chat.length - 1; i >= Math.max(0, chat.length - 2); i--) {
    if (chat[i] && !chat[i].is_user && String(chat[i].mes || '').includes('cv_archive_')) {
      targetIdx = i;
      break;
    }
  }
  if (targetIdx < 0) return;

  const rawMes = String(chat[targetIdx].mes || '');
  const blocks = parseArchiveBlocksFromText(rawMes);
  if (!blocks.length) return;

  const store = getStore();
  const archiveMode = store.archiveMode || 'review';
  const tpl = store.defaultTemplate || 'nsfw_harem';
  const reviewQueue = [];

  for (const blk of blocks) {
    const dedupKey = `${ctx.chatId || 'chat'}:${targetIdx}:${blk.mode}:${blk.draft.name}:${blk.raw.length}`;
    if (processedBlockKeys.has(dedupKey)) continue;
    processedBlockKeys.add(dedupKey);

    const existing = findRecordByName(blk.draft.name);

    // Hard anti-duplicate guard: if AI emitted <cv_archive_new> for an ALREADY archived character,
    // NEVER overwrite or pop a redundant modal — reuse the polished existing Vault archive (unless muted in this chat)!
    if (blk.mode === 'new' && existing) {
      const curChatId = ctx.chatId || '';
      const isMuted = isCharacterMutedInChat(curChatId, existing.name);
      let newlySynced = false;
      if (!isMuted && hasWorldbookWriteCapability()) {
        try {
          const syncedSet = await getSyncedNameSet();
          if (!syncedSet.has(existing.name)) {
            await syncRecordToChatWorldbook(existing);
            newlySynced = true;
          }
        } catch (e) {
          addLog('error', `复用主库档案同步失败「${existing.name}」`, e.message || String(e));
        }
      }
      addLog(
        'info',
        `已拦截重复建档「${existing.name}」`,
        isMuted
          ? '该角色已在本聊手动移出，尊重你的排除设置，未自动同步也未重复建档'
          : newlySynced
            ? '主档案库已有该角色，已直接复用原档并同步至当前聊天世界书'
            : '主档案库已有该角色且本聊已启用，已跳过重复建档'
      );
      if (!isMuted) {
        showToast(
          newlySynced
            ? `✦ 已复用主库现成档案「${existing.name}」并同步本聊（跳过重复建档）`
            : `✦ 「${existing.name}」已在主档案库中，已自动跳过重复建档`,
          'info'
        );
      }
      refreshBadgesSavedState(isCharacterSavedInVault);
      continue;
    }

    const mergedDraft = {
      ...blk.draft,
      template: existing?.template || tpl
    };

    if (archiveMode === 'auto') {
      try {
        const { record, isUpdate } = upsertRecord({ ...mergedDraft, id: existing?.id }, { pushHistory: true });
        const isMuted = isCharacterMutedInChat(ctx.chatId || '', record.name);
        let synced = false;
        if (!isMuted && hasWorldbookWriteCapability()) {
          try {
            await syncRecordToChatWorldbook(record);
            synced = true;
          } catch (e) {
            addLog('error', `自动收录同步世界书失败「${record.name}」`, e.message || String(e));
          }
        }
        let gotPic = false;
        if (store.autoFetchPortrait && !record.portraitMeta) {
          gotPic = await tryAutoFetchPortraitForRecord(record).catch(() => false);
        }
        showToast(
          `✦ 自动侦测收录：已${isUpdate ? '更新' : '建档'}「${record.name}」${
            isMuted ? '（本聊已排除，仅更新主库）' : synced ? '并同步聊天世界书' : ''
          }${gotPic ? ' · 已配立绘' : ''}`,
          'success',
          { logAction: '自动协议建档' }
        );
        refreshBadgesSavedState(isCharacterSavedInVault);
      } catch (err) {
        addLog('error', `自动收录「${blk.draft.name}」失败`, err.message || String(err));
      }
    } else {
      // Persist immediately to pendingDrafts BEFORE opening modal so accidental close / lag NEVER loses the draft!
      savePendingDraft({ mode: blk.mode, draft: mergedDraft, chatId: ctx.chatId || '', floor: targetIdx });
      addLog('info', `侦测到自动建档块「${blk.draft.name}」`, '已暂存待验收队列并排入确认编辑队列');
      reviewQueue.push({ mergedDraft, existing });
      scheduleDecorateDom(120);
    }
  }

  if (reviewQueue.length > 0) {
    const total = reviewQueue.length;
    const openNext = (idx) => {
      if (idx >= total) return;
      const { mergedDraft, existing } = reviewQueue[idx];
      const seqTag = total > 1 ? ` (${idx + 1}/${total})` : '';
      openEditorModal(
        { ...mergedDraft, id: existing?.id || '', history: existing?.history || [] },
        {
          title: existing
            ? `自动侦测到角色演进更新（旧值对比）· ${mergedDraft.name}${seqTag}`
            : `自动侦测到新角色建档（请确认入库）· ${mergedDraft.name}${seqTag}`,
          diffFrom: existing || null,
          isPendingDraft: true,
          onSaved: () => {
            refreshBadgesSavedState(isCharacterSavedInVault);
            if (idx + 1 < total) setTimeout(() => openNext(idx + 1), 60);
          },
          onDismissed: () => {
            if (idx + 1 < total) setTimeout(() => openNext(idx + 1), 60);
          }
        }
      );
    };
    openNext(0);
  }
}

export function isKeyMentionedInText(text, key, fullName = '') {
  const src = String(text || '');
  const k = String(key || '').trim();
  const fn = String(fullName || '').trim();
  if (!src || !k) return false;
  // Block accidental 1-char alias false positives unless it is literally the character's exact full name
  if (k.length < 2 && k.toLowerCase() !== fn.toLowerCase()) return false;
  // Pure ASCII / alphanumeric keywords use boundary matching so e.g. "2B" won't match "12B" and "Al" won't match "also"
  if (/^[a-z0-9_.\-+]+$/i.test(k)) {
    if (k.length < 2) return false;
    const escaped = k.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    const re = new RegExp(`(?:^|[^a-z0-9_])${escaped}(?:$|[^a-z0-9_])`, 'i');
    return re.test(src);
  }
  return src.toLowerCase().includes(k.toLowerCase());
}

async function handleAutoSyncOnMessage() {
  if (!isPluginActive()) return;
  const store = getStore();
  if (!store.autoSyncOnMention || !hasWorldbookWriteCapability()) return;

  const ctx = getSTContext();
  const chat = Array.isArray(ctx?.chat) ? ctx.chat : [];
  if (!chat.length) return;

  const recentText = chat
    .slice(Math.max(0, chat.length - 2))
    .map((m) => String(m?.mes || ''))
    .join('\n');
  if (!recentText) return;

  const curChatId = ctx?.chatId || '';
  const synced = await getSyncedNameSet();
  const records = listRecords();
  let newlySynced = 0;

  for (const rec of records) {
    if (synced.has(rec.name)) continue;
    if (isCharacterMutedInChat(curChatId, rec.name)) continue;
    const keys = Array.isArray(rec.keys) && rec.keys.length ? rec.keys : [rec.name];
    if (keys.some((k) => isKeyMentionedInText(recentText, k, rec.name))) {
      try {
        await syncRecordToChatWorldbook(rec);
        newlySynced++;
      } catch (_) {}
    }
  }
  if (newlySynced > 0) {
    showToast(`已自动按需同步 ${newlySynced} 名角色档案至当前聊天世界书`, 'info');
  }
}

function attachHostEvents() {
  const ctx = getSTContext();
  const evSource = ctx?.eventSource;
  const evTypes = ctx?.eventTypes || ctx?.event_types;
  if (!evSource || typeof evSource.on !== 'function' || !evTypes) return;

  const bind = (evName, fn) => {
    if (!evName) return;
    evSource.on(evName, fn);
    eventCleanups.push(() => {
      try {
        if (typeof evSource.removeListener === 'function') evSource.removeListener(evName, fn);
        else if (typeof evSource.off === 'function') evSource.off(evName, fn);
      } catch (_) {}
    });
  };

  bind(evTypes.MESSAGE_RECEIVED, () => {
    if (!isPluginActive()) return;
    snapshotCurrentChatBinding();
    handleAutoArchiveFromLatestReply().catch(() => {});
    handleAutoSyncOnMessage().catch(() => {});
    scheduleDecorateDom();
  });

  bind(evTypes.MESSAGE_SENT, () => {
    if (!isPluginActive()) return;
    snapshotCurrentChatBinding();
    scheduleEnsureProtocolBound(200);
    handleAutoSyncOnMessage().catch(() => {});
  });

  bind(evTypes.CHARACTER_MESSAGE_RENDERED, () => {
    if (!isPluginActive()) return;
    scheduleDecorateDom();
  });

  bind(evTypes.CHAT_CREATED, () => {
    scheduleBindingEvaluation({ isNewChat: true, delayMs: 320 });
  });

  bind(evTypes.CHAT_CHANGED, () => {
    scheduleBindingEvaluation({ isNewChat: false, delayMs: 360 });
  });

  bind(evTypes.WORLDINFO_UPDATED, () => {
    if (!isPluginActive()) return;
    snapshotCurrentChatBinding();
  });

  bind(evTypes.CHAT_DELETED, (chatId) => {
    handleChatDeletedPrompt(chatId).catch((err) => {
      addLog('error', '检测已删聊天世界书异常', err.message || String(err));
    });
  });

  bind(evTypes.GROUP_CHAT_DELETED, (chatId) => {
    handleChatDeletedPrompt(chatId).catch((err) => {
      addLog('error', '检测已删群聊世界书异常', err.message || String(err));
    });
  });
}

function initExtension() {
  if (isMounted) return;
  isMounted = true;

  getStore();
  mountFloatingButton(() => openVaultModal('library'));
  if (!mountWandMenuEntry() && typeof MutationObserver !== 'undefined') {
    menuObserver = new MutationObserver(() => {
      if (mountWandMenuEntry() && menuObserver) {
        menuObserver.disconnect();
        menuObserver = null;
      }
    });
    menuObserver.observe(document.body, { childList: true, subtree: true });
  }
  attachHostEvents();
  if (!stateChangeListener) {
    stateChangeListener = () => syncPluginRuntimeState();
    window.addEventListener('cv:plugin-state-changed', stateChangeListener);
  }
  if (!recordsChangeListener) {
    recordsChangeListener = () => scheduleEnsureProtocolBound(700);
    window.addEventListener('cv:records-changed', recordsChangeListener);
  }
  updateWandMenuLabel();
  setTimeout(() => {
    applyBindingEvaluation({ isNewChat: false });
  }, 550);
}

function teardownExtension() {
  isMounted = false;
  closeVaultModal();
  if (stateChangeListener) {
    window.removeEventListener('cv:plugin-state-changed', stateChangeListener);
    stateChangeListener = null;
  }
  if (recordsChangeListener) {
    window.removeEventListener('cv:records-changed', recordsChangeListener);
    recordsChangeListener = null;
  }
  if (protocolBindTimer) {
    clearTimeout(protocolBindTimer);
    protocolBindTimer = null;
  }
  if (decorateTimer) {
    clearTimeout(decorateTimer);
    decorateTimer = null;
  }
  if (bindingEvalTimer) {
    clearTimeout(bindingEvalTimer);
    bindingEvalTimer = null;
  }
  pendingIsNewChat = false;
  pendingBindNotify = false;
  lastNotifiedBoundKey = '';
  if (menuObserver) {
    menuObserver.disconnect();
    menuObserver = null;
  }
  if (chatObserver) {
    chatObserver.disconnect();
    chatObserver = null;
  }
  while (eventCleanups.length) {
    const fn = eventCleanups.pop();
    try {
      fn();
    } catch (_) {}
  }
  document.getElementById(MENU_ITEM_ID)?.remove();
  unmountFloatingButton();
  document.getElementById('cv-del-wb-confirm-overlay')?.remove();
  document.getElementById('cv-toast-box')?.remove();
}

// Standard SillyTavern manifest lifecycle hooks
export function activate() {}

export function enable() {
  initExtension();
}

export function disable() {
  teardownExtension();
}

export function clean() {
  teardownExtension();
}

export function onDelete() {
  teardownExtension();
}

// Auto-mount on standard SillyTavern extension load
if (document.readyState === 'loading') {
  document.addEventListener('DOMContentLoaded', () => initExtension(), { once: true });
} else {
  initExtension();
}
