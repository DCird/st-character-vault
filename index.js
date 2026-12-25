import { getSTContext, getStore, listRecords } from './src/storage.js';
import { getSyncedNameSet, hasWorldbookWriteCapability, syncRecordToChatWorldbook } from './src/worldbook.js';
import { closeVaultModal, openVaultModal, showToast } from './src/ui.js';

const MENU_ITEM_ID = 'cv-ext-menu-item';
const FAB_ID = 'cv-floating-btn';

let isMounted = false;
let menuObserver = null;
const eventCleanups = [];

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

function mountFloatingButton() {
  if (document.getElementById(FAB_ID)) return;
  const store = getStore();
  const fab = document.createElement('button');
  fab.id = FAB_ID;
  fab.type = 'button';
  fab.className = 'cv-fab';
  fab.title = '打开万界角色档案库';
  fab.setAttribute('aria-label', '打开万界角色档案库');
  fab.textContent = '档';
  fab.style.display = store.showFloatingButton ? 'flex' : 'none';
  fab.addEventListener('click', () => openVaultModal('library'));
  document.body.appendChild(fab);
}

async function handleAutoSyncOnMessage() {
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

  const synced = await getSyncedNameSet();
  const records = listRecords();
  let newlySynced = 0;

  for (const rec of records) {
    if (synced.has(rec.name)) continue;
    const keys = Array.isArray(rec.keys) && rec.keys.length ? rec.keys : [rec.name];
    if (keys.some((k) => k && recentText.includes(k))) {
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

  const watchEvents = [evTypes.MESSAGE_RECEIVED, evTypes.MESSAGE_SENT].filter(Boolean);
  for (const evName of watchEvents) {
    const handler = () => {
      handleAutoSyncOnMessage().catch(() => {});
    };
    evSource.on(evName, handler);
    eventCleanups.push(() => {
      try {
        if (typeof evSource.removeListener === 'function') evSource.removeListener(evName, handler);
        else if (typeof evSource.off === 'function') evSource.off(evName, handler);
      } catch (_) {}
    });
  }
}

function initExtension() {
  if (isMounted) return;
  isMounted = true;

  getStore();
  mountFloatingButton();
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
}

function teardownExtension() {
  isMounted = false;
  closeVaultModal();
  if (menuObserver) {
    menuObserver.disconnect();
    menuObserver = null;
  }
  while (eventCleanups.length) {
    const fn = eventCleanups.pop();
    try {
      fn();
    } catch (_) {}
  }
  document.getElementById(MENU_ITEM_ID)?.remove();
  document.getElementById(FAB_ID)?.remove();
  document.getElementById('cv-toast-box')?.remove();
}

// Standard SillyTavern manifest lifecycle hooks
export function activate() {
  // Synchronous boot hook only; actual DOM setup runs after DOM ready
}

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
