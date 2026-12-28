export const EXT_KEY = 'st_character_vault';
const IDB_NAME = 'st_character_vault_portraits_v1';
const IDB_STORE = 'portraits';
const FALLBACK_LS_KEY = 'st_character_vault_fallback_v1';

export const BUILTIN_TEMPLATES = {
  nsfw_harem: {
    id: 'nsfw_harem',
    name: '色情后宫 / 唤灵专用模板',
    category: '后宫 / 唤灵',
    builtin: true,
    promptRules:
      '聚焦角色原作气质、色气魅力、强烈反差感与身体细节；充分提炼发瞳体型、衣着配饰、原生性格底色、第一人称自称、招牌口癖、高辨识度三段语料以及敏感带与色欲化专属能力。',
    lookHint: '（60~140字，分号分段）发色发型、瞳色眉眼与五官气质；身高体型与身材曲线特征；经典衣着款式材质与层次细节；标志配饰、武器或身体印记',
    personaHint: '（80~160字，分号分段）原生性格底色与核心执念/价值观；明确的第一人称自称、时代语境与招牌口癖/句式特征；外在伪装与动摇/亲密时的反差表现及防 OOC 锚点',
    q1Hint: '原味语料①：一句平时常态极具人物辨识度的代表台词',
    q2Hint: '原味语料②：一句极具辨识度的羞耻嘴硬或撒娇反差台词（带语气停顿与口癖）',
    q3Hint: '原味语料③：一句高潮失神崩溃时仍贴合原身份的反差台词',
    extraHint: '（80~160字，分号分段）敏感带分布与受刺激时的生理/神态反应；原作能力色欲化转译机制；专属助战技或特殊体质表现',
    q2Label: '羞耻反差台词',
    q3Label: '高潮失神台词',
    extraLabel: '敏感带与色欲化能力',
    wbExtraSection: '敏感带与专属能力',
    wbExtraKey: '敏感与色欲化能力'
  },
  general_rp: {
    id: 'general_rp',
    name: '通用防 OOC 角色模板',
    category: '通用 / 正剧',
    builtin: true,
    promptRules:
      '适用于所有正剧、冒险、奇幻、科幻与日常角色卡；聚焦原作还原度、稳定语风、核心动机、人际立场与标志能力，杜绝脸谱化与 OOC。',
    lookHint: '（60~140字，分号分段）发色发型、瞳色眉眼与五官气质；身高体型与举止体态；经典衣着款式材质与层次细节；标志配饰、武器或随身物件',
    personaHint: '（80~160字，分号分段）原生性格底色与核心执念/价值观；明确的第一人称自称、时代语境与招牌口癖/句式特征；外在伪装与动摇/真情流露时的反差表现及防 OOC 锚点',
    q1Hint: '原味语料①：一句平时常态极具人物辨识度的代表台词',
    q2Hint: '原味语料②：一句极具辨识度的情绪波动或防备时的代表台词（带语气停顿与口癖）',
    q3Hint: '原味语料③：一句动摇、失态或流露真心时的代表台词',
    extraHint: '（80~160字，分号分段）核心身世背景与立场阵营；关键人际关系与隐藏秘密/弱点；代表性能力、武器或招牌招式细节',
    q2Label: '情绪波动台词',
    q3Label: '失态或动摇台词',
    extraLabel: '背景秘密、人际关系与代表能力',
    wbExtraSection: '背景关系与能力',
    wbExtraKey: '背景秘密与能力'
  }
};

export const PANEL_THEMES = {
  light: {
    id: 'light',
    label: '晴空浅白',
    icon: '☀️',
    dark: false,
    previewBg: 'linear-gradient(135deg, #f8fafc 0%, #e0e7ff 100%)',
    previewAccent: '#4f46e5'
  },
  dark: {
    id: 'dark',
    label: '暗夜深邃',
    icon: '🌙',
    dark: true,
    previewBg: 'linear-gradient(135deg, #0b1120 0%, #1e293b 100%)',
    previewAccent: '#818cf8'
  },
  oled: {
    id: 'oled',
    label: '曜石纯黑',
    icon: '🖤',
    dark: true,
    previewBg: 'linear-gradient(135deg, #000000 0%, #141419 100%)',
    previewAccent: '#38bdf8'
  },
  violet: {
    id: 'violet',
    label: '星穹紫夜',
    icon: '🌌',
    dark: true,
    previewBg: 'linear-gradient(135deg, #110c1f 0%, #2e1065 100%)',
    previewAccent: '#a78bfa'
  },
  forest: {
    id: 'forest',
    label: '幽林墨绿',
    icon: '🌲',
    dark: true,
    previewBg: 'linear-gradient(135deg, #071412 0%, #134e4a 100%)',
    previewAccent: '#34d399'
  },
  parchment: {
    id: 'parchment',
    label: '羊皮暖纸',
    icon: '📜',
    dark: false,
    previewBg: 'linear-gradient(135deg, #f7f1e3 0%, #e7d7b9 100%)',
    previewAccent: '#b45309'
  }
};

export const DEFAULT_SETTINGS = {
  pluginEnabled: true, // Master switch: false = completely inactive / dormant
  autoSwitchByBinding: true, // Auto-enable on bound card/chat (and new chats of bound card), auto-disable on unbound
  archiveMode: 'review', // 'auto' | 'review'
  defaultTemplate: 'nsfw_harem', // builtin or custom template id
  libraryViewMode: 'card', // 'card' | 'compact'
  templateViewMode: 'card', // 'card' | 'compact'
  panelTheme: 'light', // 'light' | 'dark' | 'oled' | 'violet' | 'forest' | 'parchment'
  autoSyncOnMention: true,
  autoBindProtocolWorldbook: true,
  notifyOnChatWorldbookBind: true,
  promptDeleteChatWorldbookOnChatDelete: true,
  autoFetchPortrait: true,
  portraitRating: 'safe', // legacy compat
  showFloatingButton: true,
  fab: {
    theme: 'astral', // 'astral' | 'cyber' | 'gold' | 'rose' | 'glass' | 'custom'
    customColor: '#4f46e5',
    shape: 'circle', // 'circle' | 'rounded' | 'pill'
    iconType: 'book', // 'book' | 'sparkle' | 'crown' | 'card' | 'text' | 'image'
    labelText: '档案',
    customImage: '',
    size: 46,
    opacity: 0.92,
    edgeSnap: true,
    autoDockHalf: true,
    side: 'right', // 'left' | 'right'
    topRatio: 0.72
  },
  portraitMaxSide: 360,
  portraitQuality: 0.76,
  serperApiKey: '',
  api: {
    provider: 'custom', // 'custom' | 'host'
    baseUrl: '',
    apiKey: '',
    model: '',
    temperature: 0.5,
    maxTokens: 2000
  },
  activeApiPresetId: '', // currently active API preset id
  apiPresets: {}, // presetId -> ApiPresetSpec
  templateCategories: [], // string[] user-defined template categories
  customTemplates: {}, // tplId -> CustomTemplateSpec
  libraryFolders: {}, // folderId -> { id, name, createdAt, updatedAt }
  boundCharacters: {}, // avatarKey -> { avatar, name, boundAt }
  boundChats: {}, // normalizedChatId -> { chatId, charAvatar, charName, boundAt }
  records: {}, // id -> CharacterRecord
  pendingDrafts: [], // [{ mode, draft, chatId, floor, savedAt }]
  chatWorldbookBindings: {}, // normalizedChatId -> { wbName, charName, updatedAt }
  mutedInChats: {} // normalizedChatId -> string[] (characters manually unsynced in this chat)
};

export function getSTContext() {
  try {
    return window.SillyTavern?.getContext?.() || null;
  } catch (_) {
    return null;
  }
}

function deepMergeDefaults(target, defaults) {
  const out = { ...(target && typeof target === 'object' ? target : {}) };
  for (const [k, v] of Object.entries(defaults)) {
    if (v && typeof v === 'object' && !Array.isArray(v)) {
      out[k] = deepMergeDefaults(out[k], v);
    } else if (out[k] === undefined) {
      out[k] = v;
    }
  }
  return out;
}

export function getStore() {
  const ctx = getSTContext();
  if (ctx?.extensionSettings) {
    ctx.extensionSettings[EXT_KEY] = deepMergeDefaults(ctx.extensionSettings[EXT_KEY], DEFAULT_SETTINGS);
    return ctx.extensionSettings[EXT_KEY];
  }
  try {
    const raw = localStorage.getItem(FALLBACK_LS_KEY);
    const parsed = raw ? JSON.parse(raw) : {};
    return deepMergeDefaults(parsed, DEFAULT_SETTINGS);
  } catch (_) {
    return deepMergeDefaults({}, DEFAULT_SETTINGS);
  }
}

export function saveStore(store) {
  const ctx = getSTContext();
  if (ctx?.extensionSettings) {
    ctx.extensionSettings[EXT_KEY] = store;
    try {
      ctx.saveSettingsDebounced?.();
    } catch (_) {}
  }
  try {
    // Strip apiKey from localStorage mirror if needed, or mirror full local fallback when ST absent
    if (!ctx?.extensionSettings) {
      localStorage.setItem(FALLBACK_LS_KEY, JSON.stringify(store));
    }
  } catch (_) {}
}

export function makeId(name) {
  let h = 0;
  const s = String(name || 'char') + ':' + Date.now().toString(36) + ':' + Math.random().toString(36).slice(2, 6);
  for (let i = 0; i < s.length; i++) h = ((h << 5) - h + s.charCodeAt(i)) | 0;
  return 'cv_' + (h >>> 0).toString(16).padStart(8, '0') + '_' + Date.now().toString(36);
}

export function normalizeChatKey(chatId) {
  return String(chatId || '')
    .trim()
    .replace(/\.jsonl$/i, '');
}

export function recordChatWorldbookBinding(chatId, wbName, charName = '') {
  const key = normalizeChatKey(chatId);
  const wb = String(wbName || '').trim();
  if (!key || !wb) return;
  const store = getStore();
  if (!store.chatWorldbookBindings || typeof store.chatWorldbookBindings !== 'object') {
    store.chatWorldbookBindings = {};
  }
  const prev = store.chatWorldbookBindings[key];
  if (prev && prev.wbName === wb && prev.charName === charName) return;

  store.chatWorldbookBindings[key] = {
    wbName: wb,
    charName: String(charName || '').trim(),
    updatedAt: Date.now()
  };

  // Prune oldest bindings beyond 300 to keep settings tiny
  const entries = Object.entries(store.chatWorldbookBindings);
  if (entries.length > 300) {
    entries.sort((a, b) => (b[1]?.updatedAt || 0) - (a[1]?.updatedAt || 0));
    store.chatWorldbookBindings = Object.fromEntries(entries.slice(0, 300));
  }
  saveStore(store);
}

export function getChatWorldbookBinding(chatId) {
  const key = normalizeChatKey(chatId);
  if (!key) return null;
  const store = getStore();
  return store.chatWorldbookBindings?.[key] || null;
}

export function removeChatWorldbookBinding(chatId) {
  const key = normalizeChatKey(chatId);
  if (!key) return;
  const store = getStore();
  if (store.chatWorldbookBindings && store.chatWorldbookBindings[key]) {
    delete store.chatWorldbookBindings[key];
    saveStore(store);
  }
}

export function countOtherBindingsUsingWorldbook(wbName, excludeChatId = '') {
  const targetWb = String(wbName || '').trim();
  if (!targetWb) return 0;
  const excludeKey = normalizeChatKey(excludeChatId);
  const store = getStore();
  let count = 0;
  for (const [k, info] of Object.entries(store.chatWorldbookBindings || {})) {
    if (k !== excludeKey && info?.wbName === targetWb) count++;
  }
  return count;
}

export function muteCharacterInChat(chatId, name) {
  const cid = normalizeChatKey(chatId);
  const cleanName = String(name || '').trim();
  if (!cid || !cleanName) return;
  const store = getStore();
  if (!store.mutedInChats || typeof store.mutedInChats !== 'object') store.mutedInChats = {};
  const list = Array.isArray(store.mutedInChats[cid]) ? store.mutedInChats[cid] : [];
  if (!list.some((x) => String(x).toLowerCase() === cleanName.toLowerCase())) {
    store.mutedInChats[cid] = [...list, cleanName];
    const keys = Object.keys(store.mutedInChats);
    if (keys.length > 200) {
      for (const oldKey of keys.slice(0, keys.length - 200)) delete store.mutedInChats[oldKey];
    }
    saveStore(store);
  }
}

export function unmuteCharacterInChat(chatId, name) {
  const cid = normalizeChatKey(chatId);
  const cleanName = String(name || '').trim().toLowerCase();
  if (!cid || !cleanName) return;
  const store = getStore();
  const list = store.mutedInChats?.[cid];
  if (!Array.isArray(list) || !list.length) return;
  const next = list.filter((x) => String(x).toLowerCase() !== cleanName);
  if (next.length !== list.length) {
    if (next.length) store.mutedInChats[cid] = next;
    else delete store.mutedInChats[cid];
    saveStore(store);
  }
}

export function isCharacterMutedInChat(chatId, name) {
  const cid = normalizeChatKey(chatId);
  const cleanName = String(name || '').trim().toLowerCase();
  if (!cid || !cleanName) return false;
  const list = getStore().mutedInChats?.[cid];
  if (!Array.isArray(list)) return false;
  return list.some((x) => String(x).toLowerCase() === cleanName);
}

export function clearMutedForChat(chatId) {
  const cid = normalizeChatKey(chatId);
  if (!cid) return;
  const store = getStore();
  if (store.mutedInChats && store.mutedInChats[cid]) {
    delete store.mutedInChats[cid];
    saveStore(store);
  }
}

export function listPendingDrafts() {
  const store = getStore();
  return Array.isArray(store.pendingDrafts) ? store.pendingDrafts : [];
}

export function savePendingDraft({ mode = 'new', draft, chatId = '', floor = -1 }) {
  const name = String(draft?.name || '').trim();
  if (!name) return null;
  const store = getStore();
  if (!Array.isArray(store.pendingDrafts)) store.pendingDrafts = [];
  const low = name.toLowerCase();
  const entry = {
    mode: mode === 'update' ? 'update' : 'new',
    draft: { ...draft, name },
    chatId: normalizeChatKey(chatId),
    floor: Number.isFinite(Number(floor)) ? Number(floor) : -1,
    savedAt: Date.now()
  };
  store.pendingDrafts = [entry, ...store.pendingDrafts.filter((x) => String(x?.draft?.name || '').trim().toLowerCase() !== low)].slice(0, 30);
  saveStore(store);
  return entry;
}

export function findPendingDraftByName(name) {
  const low = String(name || '').trim().toLowerCase();
  if (!low) return null;
  return listPendingDrafts().find((x) => String(x?.draft?.name || '').trim().toLowerCase() === low) || null;
}

export function removePendingDraftByName(name) {
  const low = String(name || '').trim().toLowerCase();
  if (!low) return;
  const store = getStore();
  if (!Array.isArray(store.pendingDrafts) || !store.pendingDrafts.length) return;
  const next = store.pendingDrafts.filter((x) => String(x?.draft?.name || '').trim().toLowerCase() !== low);
  if (next.length !== store.pendingDrafts.length) {
    store.pendingDrafts = next;
    saveStore(store);
  }
}

export function clearAllPendingDrafts() {
  const store = getStore();
  if (!Array.isArray(store.pendingDrafts) || !store.pendingDrafts.length) return;
  store.pendingDrafts = [];
  saveStore(store);
}

// ========================
// Master Switch & Character / Chat Binding Engine
// ========================
export function getCurrentHostTarget() {
  const ctx = getSTContext();
  const isGroup = Boolean(ctx?.groupId && ctx?.characterId === undefined);
  const ch = !isGroup && ctx?.characterId !== undefined ? ctx?.characters?.[ctx.characterId] : null;
  const charAvatar = isGroup
    ? `group:${ctx.groupId}`
    : String(ch?.avatar || '').trim();
  const charName = isGroup
    ? String(ctx?.groups?.find?.((g) => g.id === ctx.groupId)?.name || '群聊').trim()
    : String(ch?.name || ctx?.name2 || '').trim();
  const chatId = normalizeChatKey(ctx?.chatId || '');
  return { charAvatar, charName, chatId, isGroup };
}

export function listHostCharacters() {
  const ctx = getSTContext();
  const chars = Array.isArray(ctx?.characters) ? ctx.characters : [];
  return chars
    .filter((c) => c && c.avatar)
    .map((c) => ({
      avatar: String(c.avatar).trim(),
      name: String(c.name || c.avatar).trim()
    }));
}

export function hasAnyBindingRules() {
  const store = getStore();
  const cCount = Object.keys(store.boundCharacters || {}).length;
  const chCount = Object.keys(store.boundChats || {}).length;
  return cCount > 0 || chCount > 0;
}

export function isTargetBound({ charAvatar = '', chatId = '' } = {}) {
  const store = getStore();
  const av = String(charAvatar || '').trim();
  const cid = normalizeChatKey(chatId);
  if (av && store.boundCharacters?.[av]) {
    return { matched: true, by: 'character', entry: store.boundCharacters[av] };
  }
  if (cid && store.boundChats?.[cid]) {
    return { matched: true, by: 'chat', entry: store.boundChats[cid] };
  }
  return { matched: false, by: 'none', entry: null };
}

export function setPluginEnabled(enabled) {
  const store = getStore();
  store.pluginEnabled = Boolean(enabled);
  saveStore(store);
  return store.pluginEnabled;
}

function restorePluginIfNoRulesRemain(store, hadRulesBefore) {
  const stillHasRules =
    Object.keys(store.boundCharacters || {}).length > 0 ||
    Object.keys(store.boundChats || {}).length > 0;
  if (hadRulesBefore && !stillHasRules && store.pluginEnabled === false) {
    store.pluginEnabled = true;
    return true;
  }
  return false;
}

export function toggleCharacterBinding(avatar, name = '') {
  const av = String(avatar || '').trim();
  if (!av) return false;
  const store = getStore();
  const hadRules = hasAnyBindingRules();
  if (!store.boundCharacters || typeof store.boundCharacters !== 'object') store.boundCharacters = {};
  if (store.boundCharacters[av]) {
    delete store.boundCharacters[av];
    restorePluginIfNoRulesRemain(store, hadRules);
    saveStore(store);
    return false;
  }
  store.boundCharacters[av] = { avatar: av, name: String(name || av).trim(), boundAt: Date.now() };
  // Mutually exclusive: whole-card binding supersedes & clears any per-chat bindings under this card
  if (store.boundChats && typeof store.boundChats === 'object') {
    for (const [cid, info] of Object.entries(store.boundChats)) {
      if (info?.charAvatar === av) delete store.boundChats[cid];
    }
  }
  saveStore(store);
  return true;
}

export function toggleChatBinding(chatId, charAvatar = '', charName = '') {
  const cid = normalizeChatKey(chatId);
  if (!cid) return false;
  const store = getStore();
  const hadRules = hasAnyBindingRules();
  if (!store.boundChats || typeof store.boundChats !== 'object') store.boundChats = {};
  if (store.boundChats[cid]) {
    delete store.boundChats[cid];
    restorePluginIfNoRulesRemain(store, hadRules);
    saveStore(store);
    return false;
  }
  const av = String(charAvatar || '').trim();
  // Mutually exclusive: binding a specific chat cleanly switches the card out of whole-card binding mode
  if (av && store.boundCharacters?.[av]) {
    delete store.boundCharacters[av];
  }
  store.boundChats[cid] = {
    chatId: cid,
    charAvatar: av,
    charName: String(charName || '').trim(),
    boundAt: Date.now()
  };
  saveStore(store);
  return true;
}

export function removeChatBinding(chatId) {
  const cid = normalizeChatKey(chatId);
  if (!cid) return { removed: false, restoredPlugin: false };
  const store = getStore();
  if (!store.boundChats?.[cid]) return { removed: false, restoredPlugin: false };
  const hadRules = hasAnyBindingRules();
  delete store.boundChats[cid];
  const restoredPlugin = restorePluginIfNoRulesRemain(store, hadRules);
  saveStore(store);
  return { removed: true, restoredPlugin };
}

export function evaluateBindingForCurrentChat({ isNewChat = false } = {}) {
  const store = getStore();
  const target = getCurrentHostTarget();
  if (!target.charAvatar && !target.chatId) {
    return { changed: false, enabled: store.pluginEnabled !== false, reason: 'no_target' };
  }
  if (!hasAnyBindingRules()) {
    return { changed: false, enabled: store.pluginEnabled !== false, reason: 'no_rules' };
  }

  const avBound = Boolean(target.charAvatar && store.boundCharacters?.[target.charAvatar]);
  const chatBound = Boolean(!isNewChat && target.chatId && store.boundChats?.[target.chatId]);
  const shouldEnable = avBound || chatBound;

  if (shouldEnable) {
    const changed = store.pluginEnabled !== true;
    store.pluginEnabled = true;
    saveStore(store);
    return {
      changed,
      enabled: true,
      reason: avBound ? (isNewChat ? 'bound_character_new_chat' : 'bound_character') : 'bound_chat',
      target
    };
  }

  if (store.autoSwitchByBinding !== false) {
    const changed = store.pluginEnabled !== false;
    store.pluginEnabled = false;
    saveStore(store);
    return { changed, enabled: false, reason: 'unbound_auto_sleep', target };
  }

  return { changed: false, enabled: store.pluginEnabled !== false, reason: 'manual_keep', target };
}

export async function fetchCharacterChatsList(avatarUrl) {
  const av = String(avatarUrl || '').trim();
  if (!av || av.startsWith('group:')) return [];
  const ctx = getSTContext();
  const headers = {
    ...(typeof ctx?.getRequestHeaders === 'function' ? ctx.getRequestHeaders() : {}),
    'Content-Type': 'application/json'
  };
  const res = await fetch('/api/characters/chats', {
    method: 'POST',
    headers,
    body: JSON.stringify({ avatar_url: av, simple: true })
  });
  if (!res.ok) throw new Error(`HTTP ${res.status}`);
  const data = await res.json();
  const rows = Array.isArray(data) ? data : (data && typeof data === 'object' ? Object.values(data) : []);
  const seen = new Set();
  const out = [];
  for (const r of rows) {
    const raw = typeof r === 'string' ? r : (r?.file_name || r?.file_id || r?.name || '');
    const cid = normalizeChatKey(raw);
    if (!cid || seen.has(cid)) continue;
    seen.add(cid);
    out.push({
      chatId: cid,
      lastMes: typeof r === 'object' ? String(r?.last_mes || r?.mes || '').slice(0, 48) : '',
      itemsCount: typeof r === 'object' ? (r?.chat_items ?? null) : null
    });
  }
  return out;
}

export function listRecords() {
  const store = getStore();
  return Object.values(store.records || {}).sort((a, b) => (b.updatedAt || 0) - (a.updatedAt || 0));
}

export function listAllTemplates() {
  const store = getStore();
  const customs = Object.values(store.customTemplates || {})
    .filter((t) => t && t.id && t.name)
    .sort((a, b) => (b.updatedAt || 0) - (a.updatedAt || 0));
  return [BUILTIN_TEMPLATES.nsfw_harem, BUILTIN_TEMPLATES.general_rp, ...customs];
}

export function getTemplateSpec(templateId) {
  const id = String(templateId || '').trim();
  if (BUILTIN_TEMPLATES[id]) return BUILTIN_TEMPLATES[id];
  const store = getStore();
  const custom = store.customTemplates?.[id];
  if (custom && custom.name) {
    const base = BUILTIN_TEMPLATES.general_rp;
    return {
      ...base,
      ...custom,
      builtin: false
    };
  }
  return BUILTIN_TEMPLATES.nsfw_harem;
}

export function upsertCustomTemplate(input) {
  const name = String(input?.name || '').trim();
  if (!name) throw new Error('模板名称不能为空');
  const store = getStore();
  if (!store.customTemplates || typeof store.customTemplates !== 'object') {
    store.customTemplates = {};
  }
  const existingId = input?.id && !BUILTIN_TEMPLATES[input.id] ? String(input.id).trim() : '';
  const id = existingId || 'tpl_' + Date.now().toString(36) + '_' + Math.random().toString(36).slice(2, 6);
  const base = BUILTIN_TEMPLATES.general_rp;
  const tpl = {
    id,
    name,
    category: String(input?.category || '').trim(),
    builtin: false,
    promptRules: String(input?.promptRules || '').trim(),
    lookHint: String(input?.lookHint || '').trim() || base.lookHint,
    personaHint: String(input?.personaHint || '').trim() || base.personaHint,
    q1Hint: String(input?.q1Hint || '').trim() || base.q1Hint,
    q2Hint: String(input?.q2Hint || '').trim() || base.q2Hint,
    q3Hint: String(input?.q3Hint || '').trim() || base.q3Hint,
    extraHint: String(input?.extraHint || '').trim() || base.extraHint,
    q2Label: String(input?.q2Label || '').trim() || '反差或情绪台词',
    q3Label: String(input?.q3Label || '').trim() || '失态或深层台词',
    extraLabel: String(input?.extraLabel || '').trim() || '扩展设定与能力',
    wbExtraSection: String(input?.wbExtraSection || '').trim() || '扩展设定与专属能力',
    wbExtraKey: String(input?.wbExtraKey || '').trim() || '核心扩展细节',
    updatedAt: Date.now()
  };
  store.customTemplates[id] = tpl;
  if (tpl.category) {
    if (!Array.isArray(store.templateCategories)) store.templateCategories = [];
    if (!store.templateCategories.some((c) => String(c).trim().toLowerCase() === tpl.category.toLowerCase())) {
      store.templateCategories.push(tpl.category);
    }
  }
  saveStore(store);
  return tpl;
}

export function listTemplateCategories() {
  const store = getStore();
  const out = [];
  const seen = new Set();
  const pushCat = (raw) => {
    const c = String(raw || '').trim();
    if (!c) return;
    const low = c.toLowerCase();
    if (seen.has(low)) return;
    seen.add(low);
    out.push(c);
  };
  for (const t of listAllTemplates()) pushCat(t.category);
  for (const c of Array.isArray(store.templateCategories) ? store.templateCategories : []) pushCat(c);
  return out;
}

export function addTemplateCategory(name) {
  const clean = String(name || '').trim();
  if (!clean) throw new Error('分类名称不能为空');
  const store = getStore();
  if (!Array.isArray(store.templateCategories)) store.templateCategories = [];
  if (listTemplateCategories().some((c) => c.toLowerCase() === clean.toLowerCase())) {
    throw new Error(`模板分类「${clean}」已存在`);
  }
  store.templateCategories.push(clean);
  saveStore(store);
  return clean;
}

export function renameTemplateCategory(oldName, newName) {
  const from = String(oldName || '').trim();
  const to = String(newName || '').trim();
  if (!from || !to) throw new Error('分类名称不能为空');
  if (from.toLowerCase() === to.toLowerCase()) return { updatedCount: 0 };
  const store = getStore();
  if (!Array.isArray(store.templateCategories)) store.templateCategories = [];

  const nextCats = [];
  const seen = new Set();
  for (const c of store.templateCategories) {
    const val = String(c || '').trim();
    if (!val) continue;
    const mapped = val.toLowerCase() === from.toLowerCase() ? to : val;
    const low = mapped.toLowerCase();
    if (!seen.has(low)) {
      seen.add(low);
      nextCats.push(mapped);
    }
  }
  if (!seen.has(to.toLowerCase())) nextCats.push(to);
  store.templateCategories = nextCats;

  let updatedCount = 0;
  for (const tpl of Object.values(store.customTemplates || {})) {
    if (tpl && String(tpl.category || '').trim().toLowerCase() === from.toLowerCase()) {
      tpl.category = to;
      tpl.updatedAt = Date.now();
      updatedCount++;
    }
  }
  saveStore(store);
  return { updatedCount };
}

export function deleteTemplateCategory(name) {
  const target = String(name || '').trim();
  if (!target) return { movedToUncategorized: 0 };
  const store = getStore();
  if (Array.isArray(store.templateCategories)) {
    store.templateCategories = store.templateCategories.filter(
      (c) => String(c || '').trim().toLowerCase() !== target.toLowerCase()
    );
  }
  let movedToUncategorized = 0;
  for (const tpl of Object.values(store.customTemplates || {})) {
    if (tpl && String(tpl.category || '').trim().toLowerCase() === target.toLowerCase()) {
      tpl.category = '';
      tpl.updatedAt = Date.now();
      movedToUncategorized++;
    }
  }
  saveStore(store);
  return { movedToUncategorized };
}

// ========================
// Library Folders Manager (Orthogonal to Tags & Work Filters!)
// ========================
export function listLibraryFolders() {
  const store = getStore();
  return Object.values(store.libraryFolders || {})
    .filter((f) => f && f.id && f.name)
    .sort((a, b) => (a.createdAt || a.updatedAt || 0) - (b.createdAt || b.updatedAt || 0));
}

export function getLibraryFolderById(folderId) {
  const id = String(folderId || '').trim();
  if (!id) return null;
  const f = getStore().libraryFolders?.[id];
  return f && f.id && f.name ? f : null;
}

export function upsertLibraryFolder({ id = '', name = '' } = {}) {
  const cleanName = String(name || '').trim();
  if (!cleanName) throw new Error('文件夹名称不能为空');
  const store = getStore();
  if (!store.libraryFolders || typeof store.libraryFolders !== 'object') {
    store.libraryFolders = {};
  }
  const reqId = String(id || '').trim();
  const existing = reqId && store.libraryFolders[reqId] ? store.libraryFolders[reqId] : null;
  const duplicate = Object.values(store.libraryFolders).find(
    (f) => f && f.id !== existing?.id && String(f.name || '').trim().toLowerCase() === cleanName.toLowerCase()
  );
  if (duplicate) throw new Error(`文件夹「${cleanName}」已存在`);

  const now = Date.now();
  const finalId = existing
    ? existing.id
    : 'fld_' + now.toString(36) + '_' + Math.random().toString(36).slice(2, 6);

  const folder = {
    id: finalId,
    name: cleanName,
    createdAt: existing?.createdAt || now,
    updatedAt: now
  };
  store.libraryFolders[finalId] = folder;
  saveStore(store);
  return { folder, isUpdate: Boolean(existing) };
}

export function deleteLibraryFolder(folderId) {
  const id = String(folderId || '').trim();
  if (!id) return { deleted: false, movedBackCount: 0 };
  const store = getStore();
  if (!store.libraryFolders?.[id]) return { deleted: false, movedBackCount: 0 };
  delete store.libraryFolders[id];
  let movedBackCount = 0;
  for (const rec of Object.values(store.records || {})) {
    if (rec && rec.folderId === id) {
      rec.folderId = '';
      movedBackCount++;
    }
  }
  saveStore(store);
  return { deleted: true, movedBackCount };
}

export function assignRecordToFolder(recordId, folderId = '') {
  const rid = String(recordId || '').trim();
  const fid = String(folderId || '').trim();
  const store = getStore();
  const rec = store.records?.[rid];
  if (!rec) return null;
  if (fid && !store.libraryFolders?.[fid]) {
    throw new Error('目标文件夹不存在');
  }
  rec.folderId = fid;
  saveStore(store);
  return rec;
}

export function assignRecordsToFolderBatch(recordIds = [], folderId = '') {
  const fid = String(folderId || '').trim();
  const store = getStore();
  if (fid && !store.libraryFolders?.[fid]) {
    throw new Error('目标文件夹不存在');
  }
  let moved = 0;
  for (const rawId of Array.isArray(recordIds) ? recordIds : []) {
    const rec = store.records?.[String(rawId || '').trim()];
    if (!rec) continue;
    rec.folderId = fid;
    moved++;
  }
  if (moved > 0) saveStore(store);
  return moved;
}

export function deleteCustomTemplate(tplId) {
  const id = String(tplId || '').trim();
  if (!id || BUILTIN_TEMPLATES[id]) return false;
  const store = getStore();
  if (!store.customTemplates?.[id]) return false;
  delete store.customTemplates[id];
  if (store.defaultTemplate === id) {
    store.defaultTemplate = 'nsfw_harem';
  }
  saveStore(store);
  return true;
}

// ========================
// Template Import / Export & AI Template Maker Specification
// ========================
export const TEMPLATE_EXPORT_FORMAT = 'st-character-vault-templates';

function cleanTemplateYamlLabel(raw, fallback) {
  const cleaned = String(raw || '')
    .replace(/[:：\r\n"'{}[\]]/g, '')
    .trim();
  return cleaned || fallback;
}

export function sanitizeTemplateDraft(raw = {}) {
  const name = String(raw?.name || '').trim();
  if (!name) return null;
  const base = BUILTIN_TEMPLATES.general_rp;
  const rawId = String(raw?.id || '').trim();
  const safeId = rawId && !BUILTIN_TEMPLATES[rawId] ? rawId : '';
  return {
    id: safeId,
    name,
    category: String(raw?.category ?? '').trim(),
    promptRules: String(raw?.promptRules ?? '').trim(),
    lookHint: String(raw?.lookHint ?? '').trim() || base.lookHint,
    personaHint: String(raw?.personaHint ?? '').trim() || base.personaHint,
    q1Hint: String(raw?.q1Hint ?? '').trim() || base.q1Hint,
    q2Label: cleanTemplateYamlLabel(raw?.q2Label, '反差或情绪台词'),
    q2Hint: String(raw?.q2Hint ?? '').trim() || base.q2Hint,
    q3Label: cleanTemplateYamlLabel(raw?.q3Label, '失态或深层台词'),
    q3Hint: String(raw?.q3Hint ?? '').trim() || base.q3Hint,
    extraLabel: String(raw?.extraLabel ?? '').trim() || '扩展设定与能力',
    extraHint: String(raw?.extraHint ?? '').trim() || base.extraHint,
    wbExtraSection: cleanTemplateYamlLabel(raw?.wbExtraSection, '扩展设定与专属能力'),
    wbExtraKey: cleanTemplateYamlLabel(raw?.wbExtraKey, '核心扩展细节')
  };
}

export function exportTemplatesPayload(templateIds = null) {
  const all = listAllTemplates();
  let selected;
  if (Array.isArray(templateIds) && templateIds.length > 0) {
    const idSet = new Set(templateIds.map((x) => String(x || '').trim()).filter(Boolean));
    selected = all.filter((t) => idSet.has(t.id));
  } else {
    selected = all.filter((t) => !t.builtin);
  }

  const templates = selected.map((t) => ({
    id: t.builtin ? '' : t.id,
    name: t.name,
    category: t.category || '',
    promptRules: t.promptRules || '',
    lookHint: t.lookHint || '',
    personaHint: t.personaHint || '',
    q1Hint: t.q1Hint || '',
    q2Label: t.q2Label || '',
    q2Hint: t.q2Hint || '',
    q3Label: t.q3Label || '',
    q3Hint: t.q3Hint || '',
    extraLabel: t.extraLabel || '',
    extraHint: t.extraHint || '',
    wbExtraSection: t.wbExtraSection || '',
    wbExtraKey: t.wbExtraKey || ''
  }));

  return {
    format: TEMPLATE_EXPORT_FORMAT,
    schemaVersion: 1,
    exportedAt: new Date().toISOString(),
    count: templates.length,
    templates
  };
}

function parseJsonFlexible(rawInput) {
  if (rawInput && typeof rawInput === 'object') return rawInput;
  const text = String(rawInput || '').trim();
  if (!text) throw new Error('模板 JSON 内容为空');

  const tryParse = (s) => {
    try {
      return JSON.parse(s);
    } catch (_) {
      return null;
    }
  };

  let parsed = tryParse(text);
  if (parsed) return parsed;

  const fence = text.match(/```(?:json)?\s*([\s\S]*?)```/i);
  if (fence) {
    parsed = tryParse(fence[1].trim());
    if (parsed) return parsed;
  }

  // Try outermost object or array
  const objStart = text.indexOf('{');
  const objEnd = text.lastIndexOf('}');
  const arrStart = text.indexOf('[');
  const arrEnd = text.lastIndexOf(']');
  const candidates = [];
  if (objStart !== -1 && objEnd > objStart) candidates.push({ idx: objStart, slice: text.slice(objStart, objEnd + 1) });
  if (arrStart !== -1 && arrEnd > arrStart) candidates.push({ idx: arrStart, slice: text.slice(arrStart, arrEnd + 1) });
  candidates.sort((a, b) => a.idx - b.idx);
  for (const c of candidates) {
    parsed = tryParse(c.slice);
    if (parsed) return parsed;
  }

  throw new Error('未能解析为合法的 JSON（请检查括号或引号是否完整）');
}

export function parseTemplatesImportInput(rawInput) {
  const data = parseJsonFlexible(rawInput);
  let rawList = [];

  if (Array.isArray(data)) {
    rawList = data;
  } else if (data && typeof data === 'object') {
    if (Array.isArray(data.templates)) {
      rawList = data.templates;
    } else if (data.customTemplates && typeof data.customTemplates === 'object' && !Array.isArray(data.customTemplates)) {
      rawList = Object.values(data.customTemplates);
    } else if (typeof data.name === 'string' && data.name.trim()) {
      rawList = [data];
    } else if (data.template && typeof data.template === 'object' && typeof data.template.name === 'string') {
      rawList = [data.template];
    }
  }

  const normalized = [];
  const seenNames = new Set();
  for (const item of rawList) {
    const clean = sanitizeTemplateDraft(item);
    if (!clean) continue;
    const low = clean.name.toLowerCase();
    if (seenNames.has(low)) continue;
    seenNames.add(low);
    normalized.push(clean);
  }

  if (!normalized.length) {
    throw new Error('未在 JSON 中找到有效的角色建档模板（每套模板至少需包含 name 字段）');
  }
  return normalized;
}

export function analyzeTemplatesImport(rawInput) {
  const incoming = parseTemplatesImportInput(rawInput);
  const store = getStore();
  const existingCustoms = Object.values(store.customTemplates || {}).filter((t) => t && t.id && t.name);

  const fresh = [];
  const conflicts = [];
  for (const tpl of incoming) {
    const byId = tpl.id ? store.customTemplates?.[tpl.id] : null;
    const byName = existingCustoms.find((e) => e.name.trim().toLowerCase() === tpl.name.toLowerCase()) || null;
    const matched = byId || byName;
    if (matched) conflicts.push({ incoming: tpl, existing: matched });
    else fresh.push(tpl);
  }

  return {
    total: incoming.length,
    fresh,
    conflicts
  };
}

export function applyTemplatesImport(analysis, strategy = 'copy') {
  if (!analysis || !Array.isArray(analysis.fresh) || !Array.isArray(analysis.conflicts)) {
    throw new Error('模板导入分析结果无效');
  }

  const makeUniqueName = (baseName) => {
    const existingNames = new Set(listAllTemplates().map((t) => String(t.name || '').trim().toLowerCase()));
    let cand = `${baseName} (导入)`;
    if (!existingNames.has(cand.toLowerCase())) return cand;
    let i = 2;
    while (existingNames.has(`${baseName} (导入 ${i})`.toLowerCase())) i++;
    return `${baseName} (导入 ${i})`;
  };

  let added = 0;
  let overwritten = 0;
  let skipped = 0;
  const importedTemplates = [];

  for (const tpl of analysis.fresh) {
    const saved = upsertCustomTemplate({ ...tpl, id: tpl.id || '' });
    importedTemplates.push(saved);
    added++;
  }

  for (const pair of analysis.conflicts) {
    if (strategy === 'overwrite') {
      const saved = upsertCustomTemplate({ ...pair.incoming, id: pair.existing.id });
      importedTemplates.push(saved);
      overwritten++;
    } else if (strategy === 'copy') {
      const saved = upsertCustomTemplate({
        ...pair.incoming,
        id: '',
        name: makeUniqueName(pair.incoming.name)
      });
      importedTemplates.push(saved);
      added++;
    } else {
      skipped++;
    }
  }

  return { added, overwritten, skipped, importedTemplates };
}

export function buildAiTemplateSpecGuide({ baseTemplateId = 'general_rp', requirement = '', includeWrapperPrompt = true } = {}) {
  const baseTpl = getTemplateSpec(baseTemplateId);
  const exampleObj = {
    format: TEMPLATE_EXPORT_FORMAT,
    schemaVersion: 1,
    templates: [
      {
        name: baseTpl.builtin ? `${baseTpl.name}（示例参考）` : baseTpl.name,
        category: baseTpl.category || '自定义分类',
        promptRules: baseTpl.promptRules,
        lookHint: baseTpl.lookHint,
        personaHint: baseTpl.personaHint,
        q1Hint: baseTpl.q1Hint,
        q2Label: baseTpl.q2Label,
        q2Hint: baseTpl.q2Hint,
        q3Label: baseTpl.q3Label,
        q3Hint: baseTpl.q3Hint,
        extraLabel: baseTpl.extraLabel,
        extraHint: baseTpl.extraHint,
        wbExtraSection: baseTpl.wbExtraSection,
        wbExtraKey: baseTpl.wbExtraKey
      }
    ]
  };

  const reqText = String(requirement || '').trim();
  const lines = [
    '# 万界角色档案库 (st-character-vault) · AI 定制角色建档模板规范',
    '',
    includeWrapperPrompt
      ? '请作为专业 SillyTavern（酒馆）角色世界书与提示词设计师，严格按照下方插件机制与 JSON Schema，根据我的【定制需求】直接输出一套可直接导入插件的成品角色建档模板 JSON。'
      : '本文档定义 SillyTavern 扩展「万界角色档案库 (st-character-vault)」的角色建档模板结构，AI 阅读后可根据用户需求直接输出可一键导入的成品模板 JSON。',
    '',
    '## 1. 模板在插件中的 4 处生效位置',
    '1. **AI 手动建档 / 扫描批量建档**：`promptRules` 作为总风格规则，各 `*Hint` 字段直接充当 AI 生成 JSON 各字段的写作指令。',
    '2. **AI 换模板重构更新**：对已有角色切换模板时，按新模板的 `promptRules` 与各字段引导语全面重写角色档案。',
    '3. **自动建档协议世界书（`系统:万界档案自动建档协议`）**：主 AI 在聊天末尾输出 `<cv_archive_new>` / `<cv_archive_update>` 时，直接读取本模板的名称、专项指令与各字段引导语。',
    '4. **最终绿灯世界书条目排版（XML + 多层级 YAML）**：`q2Label`、`q3Label`、`wbExtraSection`、`wbExtraKey` 会直接渲染为世界书里的 YAML 键名。',
    '',
    '## 2. 模板字段全表（全部为字符串）',
    '| 字段名 | 必填 | 用途说明与编写要点 |',
    '| :--- | :---: | :--- |',
    '| `name` | 是 | 模板名称，简短清晰（如「仙侠宗门长老模板」「克苏鲁调查员模板」） |',
    '| `category` | 否 | 模板分类（选填，便于在模板页按分类筛选，如「仙侠玄幻」「克苏鲁」「现代都市」） |',
    '| `promptRules` | 是 | 总提示词与文风规范：决定题材侧重、信息密度、描写重心与禁止事项（建议 60~220 字） |',
    '| `lookHint` | 是 | 外貌字段 `look` 的生成引导语：建议明确字数（如 60~140 字）与「用中文分号；分层」要求 |',
    '| `personaHint` | 是 | 性格字段 `persona` 的生成引导语：建议包含性格底色、第一人称自称、时代口癖与反差防 OOC 锚点 |',
    '| `q1Hint` | 是 | 原味语料①（常态台词）引导语 |',
    '| `q2Label` | 是 | 原味语料②的字段名（用于编辑页和世界书 YAML 键，**禁用冒号/引号/括号/换行**） |',
    '| `q2Hint` | 是 | 原味语料②的生成引导语 |',
    '| `q3Label` | 是 | 原味语料③的字段名（用于编辑页和世界书 YAML 键，**禁用冒号/引号/括号/换行**） |',
    '| `q3Hint` | 是 | 原味语料③的生成引导语 |',
    '| `extraLabel` | 是 | 末段扩展设定在编辑页的展示名称 |',
    '| `extraHint` | 是 | 末段扩展字段 `extraField` 的生成引导语（建议明确 80~160 字、中文分号；分段） |',
    '| `wbExtraSection` | 是 | 世界书末段一级分组名（YAML 顶层键，**禁用冒号/引号/方括号/花括号/换行**） |',
    '| `wbExtraKey` | 是 | 世界书末段子字段名（YAML 子键，**禁用冒号/引号/方括号/花括号/换行**） |',
    '',
    '## 3. 编写铁律（严禁违反）',
    '1. **彻底隔离 `{{user}}`**：模板内任何提示词都不得引导 AI 写入 `{{user}}`、第二人称「你/你的」或绑定特定主角关系，确保产出的角色档案可跨卡零改动复用。',
    '2. **长字段分号分段**：`lookHint`、`personaHint`、`extraHint` 建议注明「分号分段（；）」，插件会自动将其折成清爽的多行 YAML `|-` 块。',
    '3. **YAML 键名安全**：`q2Label`、`q3Label`、`wbExtraSection`、`wbExtraKey` 只能用纯中英文/数字/短横线，绝不能含 `:` `：` `"` `\'` `{}` `[]` 或换行。',
    '4. **不要包含密钥或无关字段**：仅输出下方规定格式的纯 JSON（单套或多套均可放入 `templates` 数组）。',
    '',
    `## 4. 可直接导入的参考示例（基于「${baseTpl.name}」）`,
    '```json',
    JSON.stringify(exampleObj, null, 2),
    '```',
    '',
    '## 5. 输出要求',
    '- 请严格输出一个合法的 `json` 代码块，顶层包含 `"format": "st-character-vault-templates"`、`"schemaVersion": 1` 与 `"templates": [ ... ]`。',
    '- 可一次生成 1 套或多套模板（放进 `templates` 数组即可）；JSON 中不要写注释或尾随逗号。',
    '- 用户会直接把你的 JSON 回复粘贴进插件「建档模板 → 导入模板」一键导入。',
    '',
    '---',
    '## 【我的定制需求】',
    reqText || '（请在此描述你想要的题材、风格、重点字段、语料反差类型或特殊设定，例如：修仙世界观、重视境界/功法/道心反差与古风自称）'
  ];

  return lines.join('\n');
}

// ========================
// Multi-API Preset Manager (Local Settings Only — Never Exported in Backups!)
// ========================
export function normalizeApiConfig(raw = {}) {
  const provider = raw?.provider === 'host' ? 'host' : 'custom';
  const baseUrl = String(raw?.baseUrl || '').trim();
  const apiKey = String(raw?.apiKey || '').trim();
  const model = String(raw?.model || '').trim();

  const tempRaw = raw?.temperature;
  const tempNum =
    tempRaw !== '' && tempRaw !== null && tempRaw !== undefined && Number.isFinite(Number(tempRaw))
      ? Number(tempRaw)
      : 0.5;
  const temperature = Math.min(2, Math.max(0, Math.round(tempNum * 100) / 100));

  const tokRaw = raw?.maxTokens;
  const tokNum =
    tokRaw !== '' && tokRaw !== null && tokRaw !== undefined && Number.isFinite(Number(tokRaw))
      ? Math.round(Number(tokRaw))
      : 2000;
  const maxTokens = Math.min(32000, Math.max(200, tokNum));

  return { provider, baseUrl, apiKey, model, temperature, maxTokens };
}

export function listApiPresets() {
  const store = getStore();
  return Object.values(store.apiPresets || {})
    .filter((p) => p && p.id && p.name)
    .sort((a, b) => (a.createdAt || a.updatedAt || 0) - (b.createdAt || b.updatedAt || 0));
}

export function getActiveApiPreset() {
  const store = getStore();
  const id = String(store.activeApiPresetId || '').trim();
  if (!id) return null;
  const p = store.apiPresets?.[id];
  return p && p.id && p.name ? p : null;
}

export function saveApiPreset(input = {}) {
  const name = String(input?.name || '').trim();
  if (!name) throw new Error('预设名称不能为空');

  const store = getStore();
  if (!store.apiPresets || typeof store.apiPresets !== 'object') {
    store.apiPresets = {};
  }

  const reqId = String(input?.id || '').trim();
  const existing = reqId && store.apiPresets[reqId] ? store.apiPresets[reqId] : null;
  const id = existing
    ? existing.id
    : 'ap_' + Date.now().toString(36) + '_' + Math.random().toString(36).slice(2, 6);
  const now = Date.now();
  const cfg = normalizeApiConfig(input);

  const preset = {
    id,
    name,
    ...cfg,
    createdAt: existing?.createdAt || now,
    updatedAt: now
  };

  store.apiPresets[id] = preset;
  store.activeApiPresetId = id;
  store.api = { ...cfg };
  saveStore(store);
  return { preset, isUpdate: Boolean(existing) };
}

export function switchApiPreset(presetId) {
  const id = String(presetId || '').trim();
  if (!id) return null;
  const store = getStore();
  const preset = store.apiPresets?.[id];
  if (!preset || !preset.id) return null;

  const cfg = normalizeApiConfig(preset);
  store.activeApiPresetId = id;
  store.api = { ...cfg };
  saveStore(store);
  return { ...preset, ...cfg };
}

export function deleteApiPreset(presetId) {
  const id = String(presetId || '').trim();
  if (!id) return false;
  const store = getStore();
  if (!store.apiPresets?.[id]) return false;

  delete store.apiPresets[id];
  if (store.activeApiPresetId === id) {
    store.activeApiPresetId = '';
  }
  saveStore(store);
  return true;
}

export function findRecordByName(name) {
  const target = String(name || '').trim().toLowerCase();
  if (!target) return null;
  return listRecords().find((r) => String(r.name || '').trim().toLowerCase() === target) || null;
}

export function upsertRecord(input, { pushHistory = true } = {}) {
  const store = getStore();
  const cleanName = String(input.name || '').trim();
  if (!cleanName) throw new Error('角色名称不能为空');

  const existing = (input.id && store.records[input.id]) || findRecordByName(cleanName);
  const now = Date.now();
  const id = existing ? existing.id : (input.id || makeId(cleanName));

  const normalizeList = (val) => {
    if (Array.isArray(val)) return Array.from(new Set(val.map((x) => String(x).trim()).filter(Boolean)));
    return Array.from(
      new Set(
        String(val || '')
          .split(/[,，、;；/|]+/)
          .map((x) => x.trim())
          .filter(Boolean)
      )
    );
  };

  const keys = normalizeList(input.keys);
  if (!keys.includes(cleanName)) keys.unshift(cleanName);
  const tags = normalizeList(input.tags);

  const nextCore = {
    name: cleanName,
    work: String(input.work || existing?.work || '').trim(),
    folderId: input.folderId !== undefined ? String(input.folderId || '').trim() : String(existing?.folderId || '').trim(),
    template: input.template || existing?.template || store.defaultTemplate || 'nsfw_harem',
    keys,
    tags,
    look: String(input.look ?? existing?.look ?? '').trim(),
    persona: String(input.persona ?? existing?.persona ?? '').trim(),
    q1: String(input.q1 ?? existing?.q1 ?? '').trim(),
    q2: String(input.q2 ?? existing?.q2 ?? '').trim(),
    q3: String(input.q3 ?? existing?.q3 ?? '').trim(),
    extraField: String(input.extraField ?? existing?.extraField ?? '').trim(),
    portraitMeta: input.portraitMeta !== undefined ? input.portraitMeta : (existing?.portraitMeta || null)
  };

  let history = Array.isArray(existing?.history) ? existing.history.slice(0, 3) : [];
  if (existing && pushHistory) {
    const snapshot = {
      savedAt: existing.updatedAt || now,
      work: existing.work,
      keys: existing.keys,
      tags: existing.tags,
      look: existing.look,
      persona: existing.persona,
      q1: existing.q1,
      q2: existing.q2,
      q3: existing.q3,
      extraField: existing.extraField
    };
    const changed = JSON.stringify(snapshot) !== JSON.stringify({
      savedAt: existing.updatedAt || now,
      work: nextCore.work,
      keys: nextCore.keys,
      tags: nextCore.tags,
      look: nextCore.look,
      persona: nextCore.persona,
      q1: nextCore.q1,
      q2: nextCore.q2,
      q3: nextCore.q3,
      extraField: nextCore.extraField
    });
    if (changed) {
      history = [snapshot, ...history].slice(0, 3);
    }
  }

  const record = {
    id,
    ...nextCore,
    createdAt: existing?.createdAt || now,
    updatedAt: now,
    history
  };

  store.records[id] = record;
  if (Array.isArray(store.pendingDrafts) && store.pendingDrafts.length) {
    const low = cleanName.toLowerCase();
    store.pendingDrafts = store.pendingDrafts.filter((x) => String(x?.draft?.name || '').trim().toLowerCase() !== low);
  }
  saveStore(store);
  try {
    if (typeof window !== 'undefined' && typeof window.dispatchEvent === 'function' && typeof CustomEvent === 'function') {
      window.dispatchEvent(new CustomEvent('cv:records-changed'));
    }
  } catch (_) {}
  return { record, isUpdate: Boolean(existing) };
}

export function rollbackRecord(id, historyIndex) {
  const store = getStore();
  const existing = store.records[id];
  if (!existing || !Array.isArray(existing.history) || !existing.history[historyIndex]) {
    throw new Error('找不到对应的历史版本');
  }
  const target = existing.history[historyIndex];
  return upsertRecord({ ...existing, ...target, id: existing.id }, { pushHistory: true });
}

export async function deleteRecord(id) {
  const store = getStore();
  const rec = store.records[id];
  if (!rec) return null;
  delete store.records[id];
  saveStore(store);
  try {
    if (typeof window !== 'undefined' && typeof window.dispatchEvent === 'function' && typeof CustomEvent === 'function') {
      window.dispatchEvent(new CustomEvent('cv:records-changed'));
    }
  } catch (_) {}
  try {
    await deletePortrait(id);
  } catch (_) {}
  return rec;
}

// ========================
// XML + YAML Generator (strict global custom worldbook format, zero {{user}}, clean multi-line wrapping)
// ========================
function sanitizeWorldbookText(v) {
  return String(v ?? '')
    .replace(/\{\{user\}\}/gi, '同伴')
    .replace(/\r\n/g, '\n')
    .trim();
}

function yamlQuote(v) {
  const clean = sanitizeWorldbookText(v).replace(/\n+/g, ' ').trim();
  const escaped = clean.replace(/\\/g, '\\\\').replace(/"/g, '\\"');
  return `"${escaped || '待补充'}"`;
}

function formatYamlFieldLines(keyName, rawValue, indent = '  ') {
  const clean = sanitizeWorldbookText(rawValue);
  if (!clean) return [`${indent}${keyName}: "待补充"`];

  // Split by explicit newlines first; if a single line is long (> 42 chars), softly break at Chinese semicolons / periods
  let rawLines = clean
    .split('\n')
    .map((s) => s.trim())
    .filter(Boolean);

  const wrapped = [];
  for (const line of rawLines) {
    if (line.length > 42 && /[；;。]/.test(line)) {
      const parts = line
        .split(/(?<=[；;。])/)
        .map((s) => s.trim())
        .filter(Boolean);
      let buf = '';
      for (const p of parts) {
        if (buf && (buf + p).length > 48) {
          wrapped.push(buf);
          buf = p;
        } else {
          buf += p;
        }
      }
      if (buf) wrapped.push(buf);
    } else {
      wrapped.push(line);
    }
  }

  if (wrapped.length <= 1) {
    return [`${indent}${keyName}: ${yamlQuote(wrapped[0] || clean)}`];
  }

  // Valid YAML literal block scalar (|-) with clean 2-space inner indent
  const blockIndent = `${indent}  `;
  return [`${indent}${keyName}: |-`, ...wrapped.map((ln) => `${blockIndent}${ln}`)];
}

function makeXmlTag(name) {
  let h = 0;
  const s = String(name || 'role');
  for (let i = 0; i < s.length; i++) h = ((h << 5) - h + s.charCodeAt(i)) | 0;
  const hex = (h >>> 0).toString(16).padStart(8, '0');
  const ascii = s.toLowerCase().replace(/[^a-z0-9]+/g, '_').replace(/^_|_$/g, '').slice(0, 16);
  return `character_${ascii ? ascii + '_' : ''}${hex}`;
}

function sanitizeYamlKey(rawKey, fallback) {
  const clean = String(rawKey || '')
    .replace(/[:：\r\n"'{}[\]]/g, '')
    .trim();
  return clean || fallback;
}

export function formatRecordToWorldbookXmlYaml(rec) {
  const tag = makeXmlTag(rec.name);
  const tpl = getTemplateSpec(rec.template);
  const q2Key = sanitizeYamlKey(tpl.q2Label, '情绪波动台词');
  const q3Key = sanitizeYamlKey(tpl.q3Label, '失态或动摇台词');
  const extraSection = sanitizeYamlKey(tpl.wbExtraSection, '背景关系与能力');
  const extraKey = sanitizeYamlKey(tpl.wbExtraKey, '核心扩展细节');

  const lines = [
    `<${tag}>`,
    '基础档案:',
    `  名称: ${yamlQuote(rec.name)}`,
    `  原作出处: ${yamlQuote(rec.work || '原创或未分类')}`,
    ...(rec.tags?.length ? [`  标签分组: ${yamlQuote(rec.tags.join(' / '))}`] : []),
    '',
    '外貌与标志锚点:',
    ...formatYamlFieldLines('外形与配饰', rec.look),
    '',
    '性格与言语习惯:',
    ...formatYamlFieldLines('性格底色与自称', rec.persona),
    '',
    '原味语料锚点:',
    `  常态台词: ${yamlQuote(rec.q1)}`,
    `  ${q2Key}: ${yamlQuote(rec.q2)}`,
    `  ${q3Key}: ${yamlQuote(rec.q3)}`,
    '',
    `${extraSection}:`,
    ...formatYamlFieldLines(extraKey, rec.extraField),
    `</${tag}>`
  ];
  return lines.join('\n');
}

// ========================
// IndexedDB Lightweight Portrait Storage + Canvas Compressor
// ========================
function openPortraitDb() {
  return new Promise((resolve, reject) => {
    if (typeof indexedDB === 'undefined') {
      reject(new Error('当前浏览器不支持 IndexedDB'));
      return;
    }
    const req = indexedDB.open(IDB_NAME, 1);
    req.onupgradeneeded = () => {
      const db = req.result;
      if (!db.objectStoreNames.contains(IDB_STORE)) {
        db.createObjectStore(IDB_STORE, { keyPath: 'id' });
      }
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error || new Error('打开立绘库失败'));
  });
}

export async function putPortrait(id, dataUrl, sizeBytes, sourceLabel = '本地压缩') {
  const db = await openPortraitDb();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(IDB_STORE, 'readwrite');
    tx.objectStore(IDB_STORE).put({ id, dataUrl, sizeBytes, sourceLabel, updatedAt: Date.now() });
    tx.oncomplete = () => {
      db.close();
      resolve({ id, sizeBytes, sourceLabel });
    };
    tx.onerror = () => {
      db.close();
      reject(tx.error || new Error('写入立绘失败'));
    };
  });
}

export async function getPortrait(id) {
  try {
    const db = await openPortraitDb();
    return await new Promise((resolve, reject) => {
      const tx = db.transaction(IDB_STORE, 'readonly');
      const req = tx.objectStore(IDB_STORE).get(id);
      req.onsuccess = () => {
        db.close();
        resolve(req.result || null);
      };
      req.onerror = () => {
        db.close();
        reject(req.error);
      };
    });
  } catch (_) {
    return null;
  }
}

export async function deletePortrait(id) {
  try {
    const db = await openPortraitDb();
    return await new Promise((resolve, reject) => {
      const tx = db.transaction(IDB_STORE, 'readwrite');
      tx.objectStore(IDB_STORE).delete(id);
      tx.oncomplete = () => {
        db.close();
        resolve();
      };
      tx.onerror = () => {
        db.close();
        reject(tx.error);
      };
    });
  } catch (_) {}
}

export async function getAllPortraits() {
  try {
    const db = await openPortraitDb();
    return await new Promise((resolve, reject) => {
      const tx = db.transaction(IDB_STORE, 'readonly');
      const req = tx.objectStore(IDB_STORE).getAll();
      req.onsuccess = () => {
        db.close();
        resolve(req.result || []);
      };
      req.onerror = () => {
        db.close();
        reject(req.error);
      };
    });
  } catch (_) {
    return [];
  }
}

export async function cleanupOrphanPortraits() {
  const store = getStore();
  const validIds = new Set(Object.keys(store.records || {}));
  const all = await getAllPortraits();
  let removed = 0;
  for (const p of all) {
    if (!validIds.has(p.id)) {
      await deletePortrait(p.id);
      removed++;
    }
  }
  return removed;
}

export async function getPortraitStorageStats() {
  const all = await getAllPortraits();
  let totalBytes = 0;
  for (const p of all) totalBytes += p.sizeBytes || (p.dataUrl ? Math.round(p.dataUrl.length * 0.75) : 0);
  return { count: all.length, totalBytes };
}

function loadImageElement(src, withCors = false) {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.referrerPolicy = 'no-referrer';
    if (withCors) img.crossOrigin = 'anonymous';
    img.onload = () => resolve(img);
    img.onerror = () => reject(new Error('图片加载失败或目标站点限制跨域读取'));
    img.src = src;
  });
}

async function fetchImageBlobCors(url) {
  const tryFetch = async (targetUrl) => {
    const res = await fetch(targetUrl, {
      mode: 'cors',
      cache: 'no-store',
      referrerPolicy: 'no-referrer'
    });
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    const blob = await res.blob();
    if (!blob || blob.size < 100 || (blob.type && !blob.type.startsWith('image/'))) {
      throw new Error('返回的不是有效图片数据');
    }
    return blob;
  };

  try {
    return await tryFetch(url);
  } catch (directErr) {
    // Fallback via CORS image proxy for third-party links lacking ACAO headers
    const proxyUrl = `https://wsrv.nl/?url=${encodeURIComponent(url)}&w=720&output=webp`;
    try {
      return await tryFetch(proxyUrl);
    } catch (_) {
      throw directErr;
    }
  }
}

export async function compressImageToDataUrl(source, { maxSide = 360, quality = 0.76 } = {}) {
  let objectUrl = null;
  try {
    let img;
    if (source instanceof Blob) {
      objectUrl = URL.createObjectURL(source);
      img = await loadImageElement(objectUrl, false);
    } else if (typeof source === 'string') {
      if (source.startsWith('data:')) {
        img = await loadImageElement(source, false);
      } else if (/^https?:\/\//i.test(source)) {
        // Use cache:'no-store' CORS fetch to avoid Chromium non-CORS <img> cache poisoning
        const blob = await fetchImageBlobCors(source);
        objectUrl = URL.createObjectURL(blob);
        img = await loadImageElement(objectUrl, false);
      } else {
        img = await loadImageElement(source, true);
      }
    } else {
      throw new Error('不支持的图片来源');
    }

    const w0 = img.naturalWidth || img.width || 1;
    const h0 = img.naturalHeight || img.height || 1;
    const scale = Math.min(1, maxSide / Math.max(w0, h0));
    const w = Math.max(1, Math.round(w0 * scale));
    const h = Math.max(1, Math.round(h0 * scale));

    const canvas = document.createElement('canvas');
    canvas.width = w;
    canvas.height = h;
    const ctx = canvas.getContext('2d');
    ctx.drawImage(img, 0, 0, w, h);

    let dataUrl = canvas.toDataURL('image/webp', quality);
    if (!dataUrl.startsWith('data:image/webp')) {
      dataUrl = canvas.toDataURL('image/jpeg', quality);
    }
    const base64Part = dataUrl.split(',')[1] || '';
    const sizeBytes = Math.round((base64Part.length * 3) / 4);
    return { dataUrl, sizeBytes, width: w, height: h };
  } finally {
    if (objectUrl) URL.revokeObjectURL(objectUrl);
  }
}

// ========================
// Export / Import (Never Leaks API Key!)
// ========================
export async function exportVaultPayload({ workFilter = '__ALL__', includePortraits = true } = {}) {
  const all = listRecords();
  const filtered = workFilter === '__ALL__' ? all : all.filter((r) => (r.work || '未分类') === workFilter);
  const portraits = {};
  if (includePortraits) {
    for (const r of filtered) {
      const p = await getPortrait(r.id);
      if (p?.dataUrl) {
        portraits[r.id] = { dataUrl: p.dataUrl, sizeBytes: p.sizeBytes, sourceLabel: p.sourceLabel };
      }
    }
  }
  const store = getStore();
  return {
    format: 'st-character-vault-backup',
    schemaVersion: 1,
    exportedAt: new Date().toISOString(),
    count: filtered.length,
    includesPortraits: includePortraits,
    records: filtered,
    portraits,
    customTemplates: store.customTemplates || {},
    templateCategories: Array.isArray(store.templateCategories) ? store.templateCategories : [],
    libraryFolders: store.libraryFolders || {}
  };
}

export function analyzeImportPayload(payload) {
  if (!payload || payload.format !== 'st-character-vault-backup' || !Array.isArray(payload.records)) {
    throw new Error('不是有效的万界角色档案库备份 JSON 文件');
  }
  const incoming = payload.records;
  const conflicts = [];
  const fresh = [];
  for (const rec of incoming) {
    if (!rec?.name) continue;
    const ex = findRecordByName(rec.name);
    if (ex) conflicts.push({ incoming: rec, existing: ex });
    else fresh.push(rec);
  }
  return {
    total: incoming.length,
    fresh,
    conflicts,
    portraits: payload.portraits || {},
    customTemplates: payload.customTemplates || {},
    templateCategories: Array.isArray(payload.templateCategories) ? payload.templateCategories : [],
    libraryFolders: payload.libraryFolders || {}
  };
}

export async function applyImportPayload(analysis, strategy = 'skip') {
  let added = 0;
  let overwritten = 0;
  let skipped = 0;
  const portraits = analysis.portraits || {};

  // Merge imported custom templates, template categories & library folders safely
  if (
    (analysis.customTemplates && typeof analysis.customTemplates === 'object') ||
    (Array.isArray(analysis.templateCategories) && analysis.templateCategories.length) ||
    (analysis.libraryFolders && typeof analysis.libraryFolders === 'object')
  ) {
    const store = getStore();
    if (!store.customTemplates || typeof store.customTemplates !== 'object') store.customTemplates = {};
    for (const [tid, tpl] of Object.entries(analysis.customTemplates || {})) {
      if (!tid || BUILTIN_TEMPLATES[tid] || !tpl?.name) continue;
      if (!store.customTemplates[tid] || strategy === 'overwrite') {
        store.customTemplates[tid] = { ...tpl, id: tid, builtin: false };
      }
    }
    if (!Array.isArray(store.templateCategories)) store.templateCategories = [];
    for (const cat of Array.isArray(analysis.templateCategories) ? analysis.templateCategories : []) {
      const cleanCat = String(cat || '').trim();
      if (cleanCat && !store.templateCategories.some((c) => String(c).trim().toLowerCase() === cleanCat.toLowerCase())) {
        store.templateCategories.push(cleanCat);
      }
    }
    if (!store.libraryFolders || typeof store.libraryFolders !== 'object') store.libraryFolders = {};
    for (const [fid, fld] of Object.entries(analysis.libraryFolders || {})) {
      if (!fid || !fld?.name) continue;
      if (!store.libraryFolders[fid] || strategy === 'overwrite') {
        store.libraryFolders[fid] = {
          id: fid,
          name: String(fld.name).trim(),
          createdAt: fld.createdAt || Date.now(),
          updatedAt: fld.updatedAt || Date.now()
        };
      }
    }
    saveStore(store);
  }

  const importOne = async (rec, existing) => {
    const oldId = rec.id;
    const targetId = existing ? existing.id : undefined;
    const { record } = upsertRecord({ ...rec, id: targetId }, { pushHistory: Boolean(existing) });
    const p = oldId ? portraits[oldId] : null;
    if (p?.dataUrl) {
      await putPortrait(record.id, p.dataUrl, p.sizeBytes || Math.round(p.dataUrl.length * 0.75), p.sourceLabel || '备份导入');
    }
  };

  for (const rec of analysis.fresh) {
    await importOne(rec, null);
    added++;
  }
  for (const pair of analysis.conflicts) {
    if (strategy === 'overwrite') {
      await importOne(pair.incoming, pair.existing);
      overwritten++;
    } else {
      skipped++;
    }
  }
  return { added, overwritten, skipped };
}

export function exportStandardWorldbookJson(records) {
  const entries = {};
  records.forEach((rec, idx) => {
    entries[String(idx)] = {
      uid: idx,
      key: Array.isArray(rec.keys) && rec.keys.length ? rec.keys : [rec.name],
      keysecondary: [],
      comment: `角色:${rec.name}`,
      content: formatRecordToWorldbookXmlYaml(rec),
      constant: false,
      vectorized: false,
      selective: true,
      selectiveLogic: 0,
      addMemo: true,
      order: 310 + idx,
      position: 1,
      disable: false,
      excludeRecursion: true,
      preventRecursion: true,
      delayUntilRecursion: false,
      probability: 100,
      useProbability: true,
      depth: 4,
      group: '',
      scanDepth: null,
      caseSensitive: null,
      matchWholeWords: null
    };
  });
  return { entries };
}
