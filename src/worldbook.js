import { formatRecordToWorldbookXmlYaml } from './storage.js';

const SOURCE_TAG = 'st-character-vault';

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
    getWorldbook: pick('getWorldbook'),
    updateWorldbookWith: pick('updateWorldbookWith'),
    createWorldbookEntries: pick('createWorldbookEntries'),
    deleteWorldbookEntries: pick('deleteWorldbookEntries'),
    generateRaw: pick('generateRaw')
  };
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

export async function unsyncRecordFromChatWorldbook(name) {
  const th = getTavernHelper();
  if (!th.getChatWorldbookName || !th.deleteWorldbookEntries) {
    return false;
  }
  const wbName = th.getChatWorldbookName('current');
  if (!wbName) return false;
  const entryTitle = `角色:${String(name || '').trim()}`;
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
    (e) => e?.extra?.source === SOURCE_TAG || nameTitles.has(e?.name),
    { render: 'immediate' }
  );
  return Array.isArray(res?.deleted_entries) ? res.deleted_entries.length : 0;
}
