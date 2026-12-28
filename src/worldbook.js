import {
  formatRecordToWorldbookXmlYaml,
  getSTContext,
  listRecords,
  muteCharacterInChat,
  recordChatWorldbookBinding,
  unmuteCharacterInChat
} from './storage.js';
import { PROTOCOL_ENTRY_NAME, buildProtocolWorldbookContent } from './protocol.js';

const SOURCE_TAG = 'st-character-vault';
const PROTOCOL_KIND = 'auto_archive_protocol';

export function getTavernHelper() {
  const sources = [window.TavernHelper, window];
  const pick = (fn) => {
    for (const s of sources) {
      if (s && typeof s[fn] === 'function') return s[fn].bind(s);
    }
    return null;
  };
  return {
    getOrCreateChatWorldbook: pick('getOrCreateChatWorldbook'),
    getChatWorldbookName: pick('getChatWorldbookName'),
    getCharWorldbookNames: pick('getCharWorldbookNames'),
    getWorldbookNames: pick('getWorldbookNames'),
    getWorldbook: pick('getWorldbook'),
    updateWorldbookWith: pick('updateWorldbookWith'),
    createWorldbookEntries: pick('createWorldbookEntries'),
    deleteWorldbookEntries: pick('deleteWorldbookEntries'),
    deleteWorldbook: pick('deleteWorldbook'),
    generateRaw: pick('generateRaw')
  };
}

export function getCurrentChatWorldbookNameSafe() {
  const th = getTavernHelper();
  try {
    if (th.getChatWorldbookName) {
      const name = th.getChatWorldbookName('current');
      if (name) return String(name).trim();
    }
  } catch (_) {}
  try {
    const ctx = getSTContext();
    const metaWb = ctx?.chatMetadata?.world_info || ctx?.chat_metadata?.world_info;
    if (metaWb) return String(metaWb).trim();
  } catch (_) {}
  return '';
}

export function isCharacterPrimaryWorldbook(wbName) {
  const target = String(wbName || '').trim();
  if (!target) return false;
  const th = getTavernHelper();
  try {
    if (th.getCharWorldbookNames) {
      const names = th.getCharWorldbookNames('current');
      if (names?.primary === target) return true;
      if (Array.isArray(names?.additional) && names.additional.includes(target)) return true;
    }
  } catch (_) {}
  try {
    const ctx = getSTContext();
    const chars = Array.isArray(ctx?.characters) ? ctx.characters : [];
    for (const ch of chars) {
      const w = ch?.data?.extensions?.world || ch?.world;
      if (w && String(w).trim() === target) return true;
    }
  } catch (_) {}
  return false;
}

export async function inspectWorldbookSummary(wbName) {
  const target = String(wbName || '').trim();
  if (!target) return { exists: false, totalEntries: 0, vaultEntries: 0 };
  const th = getTavernHelper();
  try {
    if (th.getWorldbookNames) {
      const names = th.getWorldbookNames();
      if (Array.isArray(names) && !names.includes(target)) {
        return { exists: false, totalEntries: 0, vaultEntries: 0 };
      }
    }
    if (th.getWorldbook) {
      const list = await th.getWorldbook(target);
      if (Array.isArray(list)) {
        const vaultEntries = list.filter((e) => e?.extra?.source === SOURCE_TAG || String(e?.name || '').startsWith('角色:')).length;
        return { exists: true, totalEntries: list.length, vaultEntries };
      }
      return { exists: false, totalEntries: 0, vaultEntries: 0 };
    }
  } catch (_) {
    // If worldbook name exists in ST without TavernHelper, still allow safe user confirmation
  }
  return { exists: true, totalEntries: -1, vaultEntries: -1 };
}

export async function deleteChatWorldbookByName(wbName) {
  const target = String(wbName || '').trim();
  if (!target) throw new Error('世界书名称为空，已取消删除');
  if (isCharacterPrimaryWorldbook(target)) {
    throw new Error(`安全拦截：「${target}」是角色卡绑定的原世界书，禁止通过聊天清理删除`);
  }

  const th = getTavernHelper();
  if (th.deleteWorldbook) {
    const ok = await th.deleteWorldbook(target);
    if (ok === false) throw new Error(`酒馆助手返回删除失败：${target}`);
    return { method: 'TavernHelper.deleteWorldbook', wbName: target };
  }

  const ctx = getSTContext();
  const headers = {
    ...(typeof ctx?.getRequestHeaders === 'function' ? ctx.getRequestHeaders() : {}),
    'Content-Type': 'application/json'
  };
  const res = await fetch('/api/worldinfo/delete', {
    method: 'POST',
    headers,
    body: JSON.stringify({ name: target })
  });
  if (!res.ok) {
    const txt = await res.text().catch(() => '');
    throw new Error(`删除世界书失败 HTTP ${res.status}${txt ? `: ${txt.slice(0, 120)}` : ''}`);
  }
  try {
    if (typeof ctx?.updateWorldInfoList === 'function') await ctx.updateWorldInfoList();
  } catch (_) {}
  return { method: '/api/worldinfo/delete', wbName: target };
}

function trackCurrentChatBinding(wbName) {
  const ctx = getSTContext();
  if (!ctx?.chatId || !wbName) return;
  const charName = ctx?.name2 || ctx?.characters?.[ctx?.characterId]?.name || '';
  recordChatWorldbookBinding(ctx.chatId, wbName, charName);
}

export function hasWorldbookWriteCapability() {
  const th = getTavernHelper();
  return Boolean(th.getOrCreateChatWorldbook && th.getWorldbook && (th.createWorldbookEntries || th.updateWorldbookWith));
}

let cachedSelectiveType = null;
async function detectSelectiveType(th) {
  if (cachedSelectiveType) return cachedSelectiveType;
  try {
    if (th.getCharWorldbookNames && th.getWorldbook) {
      const names = th.getCharWorldbookNames('current');
      if (names?.primary) {
        const list = await th.getWorldbook(names.primary);
        const kw = Array.isArray(list) ? list.find((e) => e?.strategy?.type && e.strategy.type !== 'constant') : null;
        if (kw?.strategy?.type) {
          cachedSelectiveType = kw.strategy.type;
          return cachedSelectiveType;
        }
      }
    }
  } catch (_) {}
  cachedSelectiveType = 'selective';
  return cachedSelectiveType;
}

export async function getSyncedNameSet() {
  const synced = new Set();
  const th = getTavernHelper();
  if (!th.getChatWorldbookName || !th.getWorldbook) return synced;
  try {
    const wbName = th.getChatWorldbookName('current');
    if (!wbName) return synced;
    const entries = await th.getWorldbook(wbName);
    if (Array.isArray(entries)) {
      for (const e of entries) {
        const title = String(e?.name || '');
        if (title.startsWith('角色:') && e?.enabled !== false) {
          synced.add(title.slice(3).trim());
        }
      }
    }
  } catch (_) {}
  return synced;
}

export async function syncRecordToChatWorldbook(record) {
  const th = getTavernHelper();
  if (!hasWorldbookWriteCapability()) {
    throw new Error('未检测到 Tavern Helper 世界书写入接口，请改用「导出标准世界书 JSON」手动导入');
  }
  const wbName = await th.getOrCreateChatWorldbook('current');
  if (!wbName) throw new Error('无法获取或创建当前聊天世界书');
  trackCurrentChatBinding(wbName);
  const curChatId = getSTContext()?.chatId || '';
  if (curChatId && record?.name) unmuteCharacterInChat(curChatId, record.name);

  const selectiveType = await detectSelectiveType(th);
  const entryTitle = `角色:${record.name}`;
  const keys = Array.isArray(record.keys) && record.keys.length ? record.keys : [record.name];
  const content = formatRecordToWorldbookXmlYaml(record);

  const entries = await th.getWorldbook(wbName);
  const existing = Array.isArray(entries) ? entries.find((e) => e?.name === entryTitle) : null;

  if (existing && th.updateWorldbookWith) {
    await th.updateWorldbookWith(
      wbName,
      (list) =>
        list.map((item) => {
          if (item.uid !== existing.uid) return item;
          return {
            ...item,
            name: entryTitle,
            enabled: true,
            content,
            strategy: {
              ...(item.strategy || {}),
              type: selectiveType,
              keys,
              keys_secondary: item.strategy?.keys_secondary || { logic: 'and_any', keys: [] },
              scan_depth: 'same_as_global'
            },
            recursion: { prevent_incoming: true, prevent_outgoing: true, delay_until: null },
            extra: { ...(item.extra || {}), source: SOURCE_TAG, recordId: record.id }
          };
        }),
      { render: 'debounced' }
    );
    return { wbName, entryTitle, updated: true };
  }

  if (th.createWorldbookEntries) {
    await th.createWorldbookEntries(
      wbName,
      [
        {
          name: entryTitle,
          enabled: true,
          strategy: {
            type: selectiveType,
            keys,
            keys_secondary: { logic: 'and_any', keys: [] },
            scan_depth: 'same_as_global'
          },
          position: {
            type: 'after_character_definition',
            role: 'system',
            depth: 4,
            order: 310
          },
          content,
          probability: 100,
          recursion: { prevent_incoming: true, prevent_outgoing: true, delay_until: null },
          effect: { sticky: null, cooldown: null, delay: null },
          extra: { source: SOURCE_TAG, recordId: record.id }
        }
      ],
      { render: 'debounced' }
    );
    return { wbName, entryTitle, updated: false };
  }

  throw new Error('缺少世界书写入方法');
}

export async function unsyncRecordFromChatWorldbook(name, { mute = true } = {}) {
  const cleanName = String(name || '').trim();
  const curChatId = getSTContext()?.chatId || '';
  if (mute && curChatId && cleanName) muteCharacterInChat(curChatId, cleanName);

  const th = getTavernHelper();
  if (!th.getChatWorldbookName || !th.deleteWorldbookEntries) {
    return false;
  }
  const wbName = th.getChatWorldbookName('current');
  if (!wbName) return false;
  const entryTitle = `角色:${cleanName}`;
  const res = await th.deleteWorldbookEntries(wbName, (e) => e?.name === entryTitle, { render: 'immediate' });
  return Boolean(res?.deleted_entries?.length);
}

export async function unsyncRecordsBatchFromChatWorldbook(names) {
  const th = getTavernHelper();
  if (!th.getChatWorldbookName || !th.deleteWorldbookEntries) return 0;
  const wbName = th.getChatWorldbookName('current');
  if (!wbName) return 0;
  const titleSet = new Set(names.map((n) => `角色:${String(n || '').trim()}`));
  const res = await th.deleteWorldbookEntries(wbName, (e) => titleSet.has(e?.name), { render: 'immediate' });
  return Array.isArray(res?.deleted_entries) ? res.deleted_entries.length : 0;
}

export async function clearAllVaultEntriesFromChatWorldbook(knownNames = []) {
  const th = getTavernHelper();
  if (!th.getChatWorldbookName || !th.deleteWorldbookEntries) {
    throw new Error('未检测到酒馆助手世界书删除接口');
  }
  const wbName = th.getChatWorldbookName('current');
  if (!wbName) return 0;
  const nameTitles = new Set(knownNames.map((n) => `角色:${String(n || '').trim()}`));
  const res = await th.deleteWorldbookEntries(
    wbName,
    (e) => (e?.extra?.source === SOURCE_TAG && e?.extra?.kind !== PROTOCOL_KIND) || nameTitles.has(e?.name),
    { render: 'immediate' }
  );
  return Array.isArray(res?.deleted_entries) ? res.deleted_entries.length : 0;
}

export async function syncProtocolEntryToChatWorldbook(templateType = 'nsfw_harem') {
  const th = getTavernHelper();
  if (!hasWorldbookWriteCapability()) return { ok: false, reason: 'no_capability' };

  const prevWbName = getCurrentChatWorldbookNameSafe();
  const wbName = await th.getOrCreateChatWorldbook('current');
  if (!wbName) return { ok: false, reason: 'no_chat_wb' };
  const createdWorldbook = !prevWbName || prevWbName !== wbName;
  trackCurrentChatBinding(wbName);

  const content = buildProtocolWorldbookContent(
    templateType,
    listRecords().map((r) => r.name)
  );
  const entries = await th.getWorldbook(wbName);
  const existing = Array.isArray(entries)
    ? entries.find((e) => e?.name === PROTOCOL_ENTRY_NAME || e?.extra?.kind === PROTOCOL_KIND)
    : null;

  if (existing && th.updateWorldbookWith) {
    if (existing.content === content && existing.enabled !== false) {
      return { ok: true, wbName, createdWorldbook, updated: false, unchanged: true };
    }
    await th.updateWorldbookWith(
      wbName,
      (list) =>
        list.map((item) => {
          if (item.uid !== existing.uid) return item;
          return {
            ...item,
            name: PROTOCOL_ENTRY_NAME,
            enabled: true,
            content,
            strategy: {
              ...(item.strategy || {}),
              type: 'constant',
              keys: [],
              keys_secondary: { logic: 'and_any', keys: [] },
              scan_depth: 'same_as_global'
            },
            recursion: { prevent_incoming: true, prevent_outgoing: true, delay_until: null },
            extra: { ...(item.extra || {}), source: SOURCE_TAG, kind: PROTOCOL_KIND }
          };
        }),
      { render: 'debounced' }
    );
    return { ok: true, wbName, createdWorldbook, updated: true };
  }

  if (th.createWorldbookEntries) {
    await th.createWorldbookEntries(
      wbName,
      [
        {
          name: PROTOCOL_ENTRY_NAME,
          enabled: true,
          strategy: {
            type: 'constant',
            keys: [],
            keys_secondary: { logic: 'and_any', keys: [] },
            scan_depth: 'same_as_global'
          },
          position: {
            type: 'after_character_definition',
            role: 'system',
            depth: 4,
            order: 95
          },
          content,
          probability: 100,
          recursion: { prevent_incoming: true, prevent_outgoing: true, delay_until: null },
          effect: { sticky: null, cooldown: null, delay: null },
          extra: { source: SOURCE_TAG, kind: PROTOCOL_KIND }
        }
      ],
      { render: 'debounced' }
    );
    return { ok: true, wbName, createdWorldbook, created: true };
  }
  return { ok: false, reason: 'no_writer' };
}

export async function removeProtocolEntryFromChatWorldbook() {
  const th = getTavernHelper();
  if (!th.getChatWorldbookName || !th.deleteWorldbookEntries) return false;
  const wbName = th.getChatWorldbookName('current');
  if (!wbName) return false;
  const res = await th.deleteWorldbookEntries(
    wbName,
    (e) => e?.name === PROTOCOL_ENTRY_NAME || e?.extra?.kind === PROTOCOL_KIND,
    { render: 'immediate' }
  );
  return Boolean(res?.deleted_entries?.length);
}
