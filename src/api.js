import { buildAiTemplateSpecGuide, getSTContext, getStore, getTemplateSpec, parseTemplatesImportInput } from './storage.js';
import { getTavernHelper } from './worldbook.js';
import { parseArchiveBlocksFromText } from './protocol.js';
import { addLog } from './logger.js';

function normalizeBaseUrl(raw) {
  let u = String(raw || '').trim().replace(/\/+$/, '');
  if (!u) return '';
  if (u.endsWith('/chat/completions')) u = u.slice(0, -'/chat/completions'.length);
  return u;
}

async function fetchJsonWithTimeout(url, opts = {}, timeoutMs = 6000) {
  const controller = new AbortController();
  const tid = setTimeout(() => controller.abort(), timeoutMs);
  try {
    const res = await fetch(url, { ...opts, signal: opts.signal || controller.signal });
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    return await res.json();
  } catch (err) {
    if (err?.name === 'AbortError') throw new Error(`请求超时 (${Math.round(timeoutMs / 1000)}s)`);
    throw err;
  } finally {
    clearTimeout(tid);
  }
}

export async function fetchCustomModels(apiCfg) {
  const base = normalizeBaseUrl(apiCfg.baseUrl);
  if (!base) throw new Error('请先填写自定义 API 地址');
  const url = `${base}/models`;
  const headers = { Accept: 'application/json' };
  if (apiCfg.apiKey) headers.Authorization = `Bearer ${apiCfg.apiKey.trim()}`;

  const json = await fetchJsonWithTimeout(url, { method: 'GET', headers }, 12000);
  const arr = Array.isArray(json?.data) ? json.data : Array.isArray(json) ? json : [];
  return arr
    .map((m) => (typeof m === 'string' ? m : m?.id))
    .filter(Boolean)
    .sort();
}

export async function callLlmJson({ systemPrompt, userPrompt, signal, minTokens = 0 }) {
  const store = getStore();
  const api = store.api || {};
  const useCustom = api.provider === 'custom' && normalizeBaseUrl(api.baseUrl) && api.model;

  let rawText = '';

  if (useCustom) {
    const base = normalizeBaseUrl(api.baseUrl);
    const url = `${base}/chat/completions`;
    const headers = { 'Content-Type': 'application/json' };
    if (api.apiKey) headers.Authorization = `Bearer ${api.apiKey.trim()}`;

    const cfgTokens = Number.isFinite(Number(api.maxTokens)) ? Number(api.maxTokens) : 2000;
    const body = {
      model: api.model.trim(),
      temperature: Number.isFinite(Number(api.temperature)) ? Number(api.temperature) : 0.5,
      max_tokens: Math.max(minTokens || 0, cfgTokens),
      messages: [
        { role: 'system', content: systemPrompt },
        { role: 'user', content: userPrompt }
      ]
    };

    const res = await fetch(url, { method: 'POST', headers, body: JSON.stringify(body), signal });
    if (!res.ok) {
      const errText = await res.text().catch(() => '');
      throw new Error(`自定义接口报错 (HTTP ${res.status})：${errText.slice(0, 160)}`);
    }
    const json = await res.json();
    rawText = String(json?.choices?.[0]?.message?.content || '').trim();
  } else {
    const th = getTavernHelper();
    if (th.generateRaw) {
      rawText = String(
        (await th.generateRaw({
          should_silence: true,
          max_chat_history: 0,
          ordered_prompts: [
            { role: 'system', content: systemPrompt },
            { role: 'user', content: userPrompt }
          ]
        })) || ''
      ).trim();
    } else {
      const ctx = getSTContext();
      if (typeof ctx?.generateQuietPrompt === 'function') {
        rawText = String(
          (await ctx.generateQuietPrompt(`${systemPrompt}\n\n${userPrompt}`, false, true)) || ''
        ).trim();
      } else {
        throw new Error('请先在「接口与设置」配置自定义 OpenAI 接口，或确保酒馆助手 generateRaw 可用');
      }
    }
  }

  return extractJsonObject(rawText);
}

export async function testApiConnection() {
  return callLlmJson({
    systemPrompt: '你是接口连通测试助手，只返回严格 JSON：{"ok": true, "msg": "连通成功"}',
    userPrompt: '请返回连通测试 JSON。'
  });
}

export async function aiGenerateCustomTemplate({ requirement, baseTemplateId = 'general_rp', signal } = {}) {
  const req = String(requirement || '').trim();
  if (!req) throw new Error('请先填写你想要的模板风格与定制要求');

  const guide = buildAiTemplateSpecGuide({
    baseTemplateId,
    requirement: req,
    includeWrapperPrompt: false
  });

  const sys = [
    '你是专业 SillyTavern 角色建档模板设计助手。请严格只输出一个合法 JSON 对象，禁止在 JSON 外输出任何解释或闲聊。',
    '返回格式必须为：{"format":"st-character-vault-templates","schemaVersion":1,"templates":[{"name":"...","category":"...","promptRules":"...","lookHint":"...","personaHint":"...","q1Hint":"...","q2Label":"...","q2Hint":"...","q3Label":"...","q3Hint":"...","extraLabel":"...","extraHint":"...","wbExtraSection":"...","wbExtraKey":"..."}]}',
    '所有字段必须为高质量中文提示词，严禁引导写入 {{user}} 或第二人称“你/你的”，YAML 键名（q2Label/q3Label/wbExtraSection/wbExtraKey）严禁包含冒号、引号、括号或换行。'
  ].join('\n');

  const res = await callLlmJson({
    systemPrompt: sys,
    userPrompt: guide,
    signal,
    minTokens: 1600
  });

  const list = parseTemplatesImportInput(res);
  return list[0];
}

export function extractJsonObject(rawText) {
  const text = String(rawText || '').trim();
  if (!text) throw new Error('模型返回内容为空');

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

  const start = text.indexOf('{');
  const end = text.lastIndexOf('}');
  if (start !== -1 && end > start) {
    parsed = tryParse(text.slice(start, end + 1));
    if (parsed) return parsed;
  }

  throw new Error('模型输出未能解析为有效 JSON：' + text.slice(0, 140));
}

export function collectChatContextForName(name, maxFloors = 10, maxChars = 4600) {
  const ctx = getSTContext();
  const chat = Array.isArray(ctx?.chat) ? ctx.chat : [];
  if (!chat.length) return '';
  const picked = [];
  let len = 0;

  for (let i = chat.length - 1; i >= 0 && picked.length < maxFloors; i--) {
    const m = chat[i];
    if (!m || m.is_system) continue;
    const raw = String(m.mes || '');
    if (name && !raw.includes(name)) continue;
    const clean = raw
      .replace(/<lust_dex>[\s\S]*?<\/lust_dex>/gi, '')
      .replace(/<dex_profile>[\s\S]*?<\/dex_profile>/gi, '')
      .replace(/<details>\s*<summary>✦\s*角色档案<\/summary>[\s\S]*?<\/details>/gi, '')
      .replace(/<(cv_archive_new|cv_archive_update)\b[^>]*>[\s\S]*?<\/\1>/gi, '')
      .replace(/\n{3,}/g, '\n\n')
      .trim();
    if (!clean) continue;
    const clip = clean.length > 720 ? clean.slice(0, 720) + '…' : clean;
    const row = `[第${i}楼 ${m.is_user ? '用户' : '剧情'}] ${clip}`;
    if (len + row.length > maxChars && picked.length > 0) break;
    picked.push(row);
    len += row.length;
  }
  return picked.reverse().join('\n\n');
}

export async function aiGenerateProfile({
  name,
  work = '',
  template = 'nsfw_harem',
  existing = null,
  rawSourceText = '',
  extraNote = '',
  rewriteForTemplate = false,
  signal
}) {
  const tpl = getTemplateSpec(template);
  const snippets = rawSourceText ? '' : collectChatContextForName(name, 10, 4600);
  const switchedTpl = Boolean(existing && (rewriteForTemplate || (existing.template && existing.template !== tpl.id)));

  const sys = [
    '你是专业角色绿灯建档助手。请严格只输出一个合法 JSON 对象，禁止输出任何解释文字或 Markdown 之外的多余内容。',
    '所有字段必须客观描写角色本体，严禁出现 {{user}}、严禁出现第二人称“你/你的”、严禁绑定特定搭档关系、严禁写剧情流水账。',
    '内容质量底线：严禁敷衍缩水或只写干瘪一两句话；look、persona、extraField 三个核心长字段请使用中文分号「；」划分清晰层次，便于自动转为多行世界书排版。',
    `当前选用模板：「${tpl.name}」`,
    tpl.promptRules ? `模板核心提示词与写作规范：${tpl.promptRules}` : '',
    switchedTpl
      ? `本次为【切换模板重构更新】：请保留角色的身份出处与核心人设底色，但严格按照新模板「${tpl.name}」的提示词规则与字段定义，全面重写并充实所有字段内容，不得照搬旧模板风格！`
      : existing
        ? '本次为【增量演进更新】：必须完整保留旧档案优秀人设底色与原味口癖，严禁缩水或遗漏原有细节，仅结合最新聊天记录补充或更新角色的新变化（如新形态、新敏感带、深化后的态度与能力）。'
        : '本次为【新建档案】：请充分提炼角色原作设定及所给参考片段中的外貌、体型、衣着配饰、原生性格底色、第一人称自称、时代语境口癖、经典语料与专属能力。',
    '必须返回以下精确 JSON 键（全字符串或字符串数组）：',
    JSON.stringify(
      {
        name: '角色正式名称',
        work: '原作文娱作品名称（原创填原创）',
        keys: ['角色正式名', '常用简称', '外号', '英文或日文原名（3~5个便于绿灯触发）'],
        tags: ['阵营或作品风格标签1', '性格定位标签2', '分类标签3'],
        look: tpl.lookHint,
        persona: tpl.personaHint,
        q1: tpl.q1Hint,
        q2: tpl.q2Hint,
        q3: tpl.q3Hint,
        extraField: tpl.extraHint
      },
      null,
      2
    )
  ]
    .filter(Boolean)
    .join('\n');

  const parts = [];
  if (name) parts.push(`目标角色：${name}`);
  if (work) parts.push(`原作出处：${work}`);
  if (extraNote) parts.push(`补充要求：${extraNote}`);
  if (existing) {
    parts.push(
      '现有旧档案（请保留核心原味并按新变化更新）：\n' +
        JSON.stringify({
          name: existing.name,
          work: existing.work,
          keys: existing.keys,
          tags: existing.tags,
          look: existing.look,
          persona: existing.persona,
          q1: existing.q1,
          q2: existing.q2,
          q3: existing.q3,
          extraField: existing.extraField
        })
    );
  }
  if (rawSourceText) {
    parts.push(`原始百科/设定素材：\n${rawSourceText.slice(0, 6000)}`);
  } else if (snippets) {
    parts.push(`历史聊天记录中涉及该角色的片段：\n${snippets}`);
  }

  const res = await callLlmJson({ systemPrompt: sys, userPrompt: parts.join('\n\n'), signal, minTokens: 1800 });
  return {
    name: String(res.name || name || '').trim(),
    work: String(res.work || work || '').trim(),
    template,
    keys: Array.isArray(res.keys) ? res.keys : [String(res.name || name || '').trim()],
    tags: Array.isArray(res.tags) ? res.tags : [],
    look: String(res.look || '').trim(),
    persona: String(res.persona || '').trim(),
    q1: String(res.q1 || '').trim(),
    q2: String(res.q2 || '').trim(),
    q3: String(res.q3 || '').trim(),
    extraField: String(res.extraField || '').trim()
  };
}

// ========================
// High-Floor Chunked Scanner + Zero-Token Local Pre-Extractor
// ========================
export function getChatFloorCount() {
  const ctx = getSTContext();
  return Array.isArray(ctx?.chat) ? ctx.chat.length : 0;
}

export function localPreExtractCharacters(chatSlice, existingSet) {
  const found = new Map();
  const patterns = [
    /<dex_m>\s*名称[:：]\s*([^|\n<]+?)\s*\|\s*作品[:：]\s*([^|\n<]+?)\s*\|/gi,
    /<dex_unit>\s*名称[:：]\s*([^|\n<]+?)\s*\|\s*出处[:：]\s*([^|\n<]+?)\s*\|/gi,
    /<dex_boss>\s*馆主[:：]\s*([^|\n<]+?)\s*\|\s*出处[:：]\s*([^|\n<]+?)\s*\|/gi
  ];

  for (const m of chatSlice) {
    if (!m || m.is_system) continue;
    const raw = String(m.mes || '');
    for (const re of patterns) {
      re.lastIndex = 0;
      let match;
      while ((match = re.exec(raw)) !== null) {
        const name = match[1].trim();
        const work = match[2].trim();
        const low = name.toLowerCase();
        if (!name || existingSet.has(low) || found.has(low)) continue;
        found.set(low, { name, work, source: '本地秒提' });
      }
    }
    if (raw.includes('cv_archive_')) {
      for (const blk of parseArchiveBlocksFromText(raw)) {
        const name = String(blk?.draft?.name || '').trim();
        const work = String(blk?.draft?.work || '').trim();
        const low = name.toLowerCase();
        if (!name || existingSet.has(low) || found.has(low)) continue;
        found.set(low, { name, work, source: '协议块秒提' });
      }
    }
  }
  return Array.from(found.values());
}

export async function scanChatCharactersInRange({
  existingNames = [],
  startFloor = 0,
  endFloor = null,
  chunkSize = 15,
  useAi = true,
  onProgress = null
} = {}) {
  const ctx = getSTContext();
  const chat = Array.isArray(ctx?.chat) ? ctx.chat : [];
  if (!chat.length) return [];

  const from = Math.max(0, Number.isFinite(startFloor) ? startFloor : 0);
  const to = Math.min(chat.length - 1, endFloor == null ? chat.length - 1 : endFloor);
  if (from > to) return [];

  const existSet = new Set(existingNames.map((n) => String(n).trim().toLowerCase()));
  const resultMap = new Map();

  const rangeMsgs = chat.slice(from, to + 1);
  for (const item of localPreExtractCharacters(rangeMsgs, existSet)) {
    resultMap.set(item.name.toLowerCase(), item);
  }

  if (!useAi) return Array.from(resultMap.values());

  const step = Math.max(5, chunkSize);
  const totalChunks = Math.ceil((to - from + 1) / step);

  for (let c = 0; c < totalChunks; c++) {
    const cStart = from + c * step;
    const cEnd = Math.min(to, cStart + step - 1);
    if (onProgress) onProgress(`正在分片扫描第 ${cStart}～${cEnd} 楼（分片 ${c + 1}/${totalChunks}）...`);

    const chunkText = chat
      .slice(cStart, cEnd + 1)
      .filter((m) => m && !m.is_system)
      .map((m, offset) => {
        const clean = String(m.mes || '')
          .replace(/<lust_dex>[\s\S]*?<\/lust_dex>/gi, '')
          .replace(/<dex_profile>[\s\S]*?<\/dex_profile>/gi, '')
          .replace(/<details>\s*<summary>✦\s*角色档案<\/summary>[\s\S]*?<\/details>/gi, '')
          .replace(/<(cv_archive_new|cv_archive_update)\b[^>]*>[\s\S]*?<\/\1>/gi, '')
          .trim();
        if (!clean) return '';
        const excerpt = clean.length > 900 ? `${clean.slice(0, 480)}\n…\n${clean.slice(-380)}` : clean;
        return `[第${cStart + offset}楼] ${excerpt}`;
      })
      .filter(Boolean)
      .join('\n\n');

    if (!chunkText) continue;

    const alreadyKnown = Array.from(new Set([...existingNames, ...Array.from(resultMap.values()).map((x) => x.name)]));
    try {
      const res = await callLlmJson({
        systemPrompt:
          '从下方聊天楼层中【穷举列出所有】已经正式登场、具备独立姓名的非玩家角色（不要只挑1个，凡有具体姓名的角色全部列出；排除玩家本人与无名路人）。仅返回严格 JSON：{"characters":[{"name":"角色名","work":"推测作品名或空字符串"}]}',
        userPrompt: `已存在或已发现名单（跳过这些即可）：${alreadyKnown.join('、') || '无'}\n\n聊天片段（第${cStart}至${cEnd}楼）：\n${chunkText}`
      });
      const arr = Array.isArray(res?.characters) ? res.characters : [];
      for (const item of arr) {
        const name = String(item?.name || '').trim();
        const low = name.toLowerCase();
        if (!name || existSet.has(low) || resultMap.has(low)) continue;
        resultMap.set(low, { name, work: String(item?.work || '').trim(), source: `第${cStart}-${cEnd}楼` });
      }
    } catch (err) {
      addLog('error', `分片扫描第${cStart}-${cEnd}楼失败`, err.message || String(err));
    }
  }

  return Array.from(resultMap.values());
}

// ========================
// v1.4 High-Aesthetic 7-Source Verified CORS Portrait Engine
// Verified HTTP 200 + CORS Image CDNs:
//   1. Fandom Official Wikis via i0.wp.com CDN (static.wikia.nocookie.net -> i0.wp.com, ACAO=*)
//   2. Bing High-Aesthetic Image Search (natural aspect ratio, no head-chopping c=7, ACAO=*)
//   3. Moegirl (mzh.moegirl.org.cn opensearch + pageimages -> storage.moegirl.org.cn)
//   4. VNDB Visual Novel Portraits (api.vndb.org -> i0.wp.com/t.vndb.org, ACAO=*)
//   5. Bangumi (lain.bgm.tv, work-weighted + pagination, ACAO=*)
//   6. AniList (s4.anilist.co, filtered against CN mismatch junk)
//   7. ZH/EN Wikipedia High-Res Character Images (origin=*, upload.wikimedia.org ACAO=*)
//   8. Optional Serper.dev Google Images (if user configured free key)
// ========================
const FANDOM_WORK_MAP = [
  [/哈利\s*[·.]?\s*波特|harry\s*potter/i, 'harrypotter'],
  [/血源|bloodborne/i, 'bloodborne'],
  [/赛博朋克|边缘行者|cyberpunk|edgerunners/i, 'cyberpunk'],
  [/博德之门|baldur/i, 'baldursgate'],
  [/艾尔登法环|elden\s*ring/i, 'eldenring'],
  [/黑暗之魂|dark\s*souls/i, 'darksouls'],
  [/只狼|sekiro/i, 'sekiroshadowsdietwice'],
  [/巫师|猎魔人|witcher/i, 'witcher'],
  [/尼尔|nier/i, 'nier'],
  [/原神|genshin/i, 'genshin-impact'],
  [/星穹铁道|star\s*rail/i, 'honkai-star-rail'],
  [/绝区零|zenless/i, 'zenless-zone-zero'],
  [/鸣潮|wuthering/i, 'wutheringwaves'],
  [/崩坏3|honkai\s*impact/i, 'honkaiimpact3'],
  [/fate|型月|月姬/i, 'typemoon'],
  [/明日方舟|arknights/i, 'arknights'],
  [/碧蓝档案|blue\s*archive/i, 'bluearchive'],
  [/碧蓝航线|azur\s*lane/i, 'azurlane'],
  [/生化危机|resident\s*evil/i, 'residentevil'],
  [/最终幻想|final\s*fantasy/i, 'finalfantasy'],
  [/女神异闻录|persona/i, 'megamitensei'],
  [/猎天使魔女|bayonetta/i, 'bayonetta'],
  [/漫威|复仇者|marvel/i, 'marvel'],
  [/dc|蝙蝠侠|超人/i, 'dc'],
  [/英雄联盟|lol|league\s*of\s*legends/i, 'leagueoflegends'],
  [/守望先锋|overwatch/i, 'overwatch'],
  [/剑星|stellar\s*blade/i, 'stellarblade'],
  [/葬送的芙莉莲|frieren/i, 'frieren'],
  [/咒术回战|jujutsu/i, 'jujutsu-kaisen'],
  [/链锯人|电锯人|chainsaw/i, 'chainsaw-man'],
  [/鬼灭之刃|demon\s*slayer/i, 'kimetsu-no-yaiba'],
  [/进击的巨人|attack\s*on\s*titan/i, 'attackontitan'],
  [/海贼王|one\s*piece/i, 'onepiece'],
  [/火影|naruto/i, 'naruto'],
  [/overlord|骨王/i, 'overlordmaruyama'],
  [/权力的游戏|冰与火|game\s*of\s*thrones/i, 'gameofthrones'],
  [/魔兽|warcraft/i, 'wowpedia'],
  [/精灵宝可梦|宝可梦|pokemon/i, 'pokemon']
];

const REALISTIC_WORK_RE = /哈利\s*[·.]?\s*波特|harry\s*potter|血源|bloodborne|巫师|猎魔人|witcher|博德之门|baldur|艾尔登法环|elden|生化危机|resident|漫威|marvel|dc|权力的游戏|冰与火|thrones|黑暗之魂|魔兽|电影|美剧|英剧/i;

const CN_TO_EN_CHAR_HINTS = [
  [/赫敏/, 'Hermione Granger'],
  [/露西/, 'Lucy'],
  [/玛丽亚/, 'Lady Maria'],
  [/阿尔托莉雅|呆毛王/, 'Artoria Pendragon'],
  [/蒂法/, 'Tifa Lockhart'],
  [/爱丽丝/, 'Aerith Gainsborough'],
  [/芙莉莲/, 'Frieren'],
  [/玛奇玛/, 'Makima'],
  [/雷电将军/, 'Raiden Shogun'],
  [/芙宁娜/, 'Furina'],
  [/阮梅|阮·梅/, 'Ruan Mei'],
  [/黄泉/, 'Acheron'],
  [/流萤/, 'Firefly'],
  [/叶奈法/, 'Yennefer'],
  [/希里/, 'Ciri'],
  [/影心/, 'Shadowheart'],
  [/艾达王|艾达·王/, 'Ada Wong'],
  [/吉尔/, 'Jill Valentine'],
  [/八尺夫人|蒂米特雷斯库/, 'Alcina Dimitrescu']
];

function toPhotonUrl(rawUrl, width = 0) {
  const clean = String(rawUrl || '')
    .replace(/^https?:\/\//i, '')
    .replace(/\/revision\/latest.*$/i, '');
  if (!clean) return '';
  return `https://i0.wp.com/${clean}${width ? `?w=${width}` : ''}`;
}

function resolveFandomSlug(workHint, fullQuery) {
  const combined = `${workHint || ''} ${fullQuery || ''}`;
  for (const [re, slug] of FANDOM_WORK_MAP) {
    if (re.test(combined)) return slug;
  }
  const clean = String(workHint || '')
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9]+/g, '');
  return clean.length >= 3 ? clean : '';
}

function getEnglishCharHint(charName) {
  const s = String(charName || '').trim();
  if (!s) return '';
  if (/^[A-Za-z0-9\s.'\-]+$/.test(s)) return s;
  for (const [re, en] of CN_TO_EN_CHAR_HINTS) {
    if (re.test(s)) return en;
  }
  return s;
}

const BING_ANIME_BATCHES = [
  [
    { suffix: '官方立绘', label: '官方立绘' },
    { suffix: 'pixiv 插画', label: 'Pixiv精绘' },
    { suffix: 'official art', label: '官方原画' },
    { suffix: 'anime portrait', label: '高清插画' }
  ],
  [
    { suffix: '立绘 原画', label: '原画立绘' },
    { suffix: 'fanart masterpiece', label: '高赞二创' },
    { suffix: '竖屏壁纸 高清', label: '竖屏壁纸' },
    { suffix: 'concept art character', label: '设定原画' }
  ],
  [
    { suffix: '全身立绘', label: '全身立绘' },
    { suffix: 'artstation illustration', label: '精品手绘' },
    { suffix: '同人精绘', label: '同人精绘' },
    { suffix: 'official cg art', label: '官方CG' }
  ]
];

const BING_REALISTIC_BATCHES = [
  [
    { suffix: 'official portrait hd', label: '官方肖像' },
    { suffix: 'concept art character', label: '官方设定图' },
    { suffix: 'artstation character art', label: 'ArtStation精绘' },
    { suffix: 'digital painting portrait', label: '厚涂插画' }
  ],
  [
    { suffix: '高清剧照 人物', label: '高清剧照' },
    { suffix: 'fanart illustration', label: '高赞同人' },
    { suffix: 'character wallpaper hd', label: '高清壁纸' },
    { suffix: 'promotional art', label: '官方宣传图' }
  ],
  [
    { suffix: 'character art', label: '角色原画' },
    { suffix: 'fantasy art portrait', label: '艺术肖像' },
    { suffix: 'official artwork', label: '官方画集' },
    { suffix: '立绘 插画', label: '中文插画' }
  ]
];

function searchBingSmart(rawQuery, workHint = '', page = 1) {
  const clean = String(rawQuery || '').trim();
  if (!clean) return [];
  const isRealistic = REALISTIC_WORK_RE.test(`${workHint} ${clean}`);
  const batches = isRealistic ? BING_REALISTIC_BATCHES : BING_ANIME_BATCHES;
  const batchIdx = (Math.max(1, page) - 1) % batches.length;
  const styles = batches[batchIdx];
  const hosts = ['tse1.mm.bing.net', 'tse2.mm.bing.net', 'tse3.mm.bing.net', 'tse4.mm.bing.net'];
  return styles.map((st, idx) => {
    const q = `${clean} ${st.suffix}`;
    const host = hosts[(batchIdx * 2 + idx) % hosts.length];
    // Omit hard c=7 crop so character faces are never chopped off; keep natural portrait aspect ratio!
    return {
      url: `https://${host}/th?q=${encodeURIComponent(q)}&w=540&rs=1&p=0`,
      fullUrl: `https://${host}/th?q=${encodeURIComponent(q)}&w=1080&rs=1&p=0`,
      title: `${clean} · ${st.label}`,
      source: 'Bing高颜值'
    };
  });
}

async function searchFandomPhoton(charName, workHint = '', fullQuery = '', page = 1) {
  const slug = resolveFandomSlug(workHint, fullQuery);
  if (!slug || !charName) return [];
  const queryTerm = getEnglishCharHint(charName);
  const offset = Math.max(0, (page - 1) * 4);
  const url = `https://${slug}.fandom.com/api.php?action=query&generator=search&gsrsearch=${encodeURIComponent(queryTerm)}&gsrlimit=6&gsroffset=${offset}&prop=pageimages&pithumbsize=640&format=json&origin=*`;
  const json = await fetchJsonWithTimeout(url, {}, 5500);
  const pages = json?.query?.pages ? Object.values(json.query.pages) : [];
  const badTitleRe = /disambig|wiki|edition|category|template/i;
  const badFileRe = /icon|logo|badge|placeholder|banner|\.svg$/i;
  return pages
    .map((p) => {
      const rawSrc = p?.thumbnail?.source || '';
      const title = p?.title || queryTerm;
      const fname = rawSrc.replace(/\/revision\/latest.*$/i, '').split('/').pop() || '';
      if (!rawSrc || badTitleRe.test(title) || badFileRe.test(fname)) return null;
      const thumb = toPhotonUrl(rawSrc, 560);
      const full = toPhotonUrl(rawSrc, 0);
      if (!thumb) return null;
      return {
        url: thumb,
        fullUrl: full,
        title,
        source: `Fandom(${slug})`
      };
    })
    .filter(Boolean)
    .slice(0, 5);
}

async function searchVndb(charName, page = 1) {
  const queryTerm = getEnglishCharHint(charName);
  if (!queryTerm) return [];
  const json = await fetchJsonWithTimeout(
    'https://api.vndb.org/kana/character',
    {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        filters: ['search', '=', queryTerm],
        fields: 'name,original,image.url',
        results: 5,
        page
      })
    },
    5500
  );
  const rows = Array.isArray(json?.results) ? json.results : [];
  return rows
    .map((c) => {
      const raw = c?.image?.url || '';
      if (!raw) return null;
      return {
        url: toPhotonUrl(raw, 520),
        fullUrl: toPhotonUrl(raw, 0),
        title: c?.original || c?.name || queryTerm,
        source: 'VNDB立绘'
      };
    })
    .filter(Boolean);
}

async function searchWikipediaImages(charName, workHint = '', page = 1) {
  const hasCjk = /[\u4e00-\u9fa5]/.test(`${charName} ${workHint}`);
  const enHint = getEnglishCharHint(charName);
  const lang = hasCjk && enHint === charName ? 'zh' : 'en';
  const q = lang === 'zh' ? (workHint ? `${charName} ${workHint}` : charName) : enHint;
  const offset = Math.max(0, (page - 1) * 4);
  const url = `https://${lang}.wikipedia.org/w/api.php?action=query&generator=search&gsrsearch=${encodeURIComponent(q)}&gsrlimit=5&gsroffset=${offset}&prop=pageimages&pithumbsize=560&format=json&origin=*`;
  const json = await fetchJsonWithTimeout(url, {}, 5500);
  const pages = json?.query?.pages ? Object.values(json.query.pages) : [];
  const badFileRe = /logo|flag|icon|map|symbol|coat_of_arms|\.svg$/i;
  return pages
    .map((p) => {
      const src = p?.thumbnail?.source || '';
      const fname = src.split('/').pop() || '';
      if (!src || badFileRe.test(fname)) return null;
      const full = src.replace(/\/\d+px-/, '/1000px-');
      return {
        url: src,
        fullUrl: full,
        title: p?.title || q,
        source: lang === 'zh' ? '中文维基' : '英文维基'
      };
    })
    .filter(Boolean)
    .slice(0, 4);
}

async function searchMoegirl(charName, workHint = '', page = 1) {
  const hosts = ['mzh.moegirl.org.cn', 'zh.moegirl.org.cn'];
  const badFileRe = /icon|logo|badge|flag|stub|banner|emoji|sign|disambig|copyright|commons|arrow|button|edit|star|bg|background|map|ui|btn|\.svg$/i;
  const workTokens = String(workHint || '')
    .toLowerCase()
    .split(/[\s:：/·\-()（）《》]+/)
    .filter((w) => w.length >= 2);
  let lastErr = null;

  for (const host of hosts) {
    try {
      const osUrl = `https://${host}/api.php?action=opensearch&search=${encodeURIComponent(charName)}&limit=12&format=json&origin=*`;
      const osJson = await fetchJsonWithTimeout(osUrl, {}, 5000);
      const osTitles = Array.isArray(osJson?.[1]) ? osJson[1].filter(Boolean) : [];

      const scoredTitles = osTitles
        .filter((t) => !/配音演员|声优|消歧义/.test(t))
        .map((t) => {
          const low = t.toLowerCase();
          let score = 0;
          if (low === charName.toLowerCase()) score += 3;
          if (workTokens.some((w) => low.includes(w))) score += 6;
          if (t.includes('·') || t.includes('(')) score += 1;
          return { title: t, score };
        })
        .sort((a, b) => b.score - a.score)
        .map((x) => x.title);

      if (page === 1 && !scoredTitles.includes(charName)) scoredTitles.unshift(charName);
      const start = Math.max(0, (page - 1) * 2);
      const candidateTitles = scoredTitles.slice(start, start + 2);
      if (!candidateTitles.length) return [];

      const results = [];
      const seen = new Set();

      const piUrl = `https://${host}/api.php?action=query&titles=${encodeURIComponent(candidateTitles.join('|'))}&redirects=1&prop=pageimages&pithumbsize=520&format=json&origin=*`;
      const piJson = await fetchJsonWithTimeout(piUrl, {}, 5000);
      for (const p of Object.values(piJson?.query?.pages || {})) {
        const src = p?.thumbnail?.source || '';
        if (!src || badFileRe.test(src) || seen.has(src)) continue;
        seen.add(src);
        results.push({
          url: src,
          fullUrl: src.replace(/!\/fw\/\d+.*$/, ''),
          title: `${p?.title || charName} · 词条主图`,
          source: '萌娘百科',
          score: 10
        });
      }

      const topTitle = candidateTitles[0];
      const imgUrl = `https://${host}/api.php?action=query&titles=${encodeURIComponent(topTitle)}&redirects=1&generator=images&gimlimit=16&prop=imageinfo&iiprop=url|size&iiurlwidth=480&format=json&origin=*`;
      const j = await fetchJsonWithTimeout(imgUrl, {}, 5000);
      const pages = j?.query?.pages ? Object.values(j.query.pages) : [];
      for (const p of pages) {
        const info = p?.imageinfo?.[0];
        const fname = String(p?.title || '').replace(/^File:/i, '');
        const u = info?.thumburl || info?.url || '';
        if (!info || !u || seen.has(u)) continue;
        if (!info.width || !info.height || info.width < 180 || info.height < 180) continue;
        if (badFileRe.test(fname)) continue;
        if (!/\.(jpg|jpeg|png|webp)(\?|$)/i.test(fname)) continue;
        seen.add(u);
        const score = (info.height >= info.width ? 3 : 1) + (/立绘|portrait/i.test(fname) ? 4 : 0) + (fname.toLowerCase().includes(charName.toLowerCase()) ? 3 : 0);
        results.push({
          url: u,
          fullUrl: info.url || u,
          title: `${topTitle} · ${fname}`,
          source: '萌娘百科',
          score
        });
      }

      if (results.length) {
        results.sort((a, b) => b.score - a.score);
        return results.slice(0, 5);
      }
    } catch (e) {
      lastErr = e;
    }
  }
  if (lastErr) throw lastErr;
  return [];
}

async function searchBangumiSmart(charName, workHint = '', page = 1) {
  const cleanName = String(charName || '').trim();
  if (!cleanName) return [];
  const offset = Math.max(0, (page - 1) * 6);
  const json = await fetchJsonWithTimeout(
    `https://api.bgm.tv/v0/search/characters?limit=8&offset=${offset}`,
    {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ keyword: cleanName })
    },
    5500
  );
  const rows = Array.isArray(json?.data) ? json.data : [];
  const workTokens = String(workHint || '')
    .toLowerCase()
    .split(/[\s:：/·\-()（）《》]+/)
    .filter((w) => w.length >= 2);

  const mapped = rows
    .map((c) => {
      const thumb = c?.images?.medium || c?.images?.large || '';
      const full = c?.images?.large || thumb;
      if (!thumb) return null;
      const hay = `${c?.name || ''} ${c?.summary || ''}`.toLowerCase();
      const matchedWork = workTokens.length === 0 ? true : workTokens.some((t) => hay.includes(t));
      return {
        url: thumb,
        fullUrl: full,
        title: c?.name || cleanName,
        source: 'Bangumi',
        matchedWork
      };
    })
    .filter(Boolean);

  const filtered = workTokens.length > 0 ? mapped.filter((x) => x.matchedWork) : mapped;
  return (filtered.length ? filtered : mapped.slice(0, 2)).slice(0, 5);
}

async function searchAniList(query, page = 1, explicitMode = false) {
  const clean = getEnglishCharHint(query);
  if (!clean) return [];
  // Avoid AniList returning random unrelated characters when given pure Chinese terms in 'all' mode
  if (!explicitMode && /^[\u4e00-\u9fa5\s·]+$/.test(clean)) return [];
  const json = await fetchJsonWithTimeout(
    'https://graphql.anilist.co',
    {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        query: 'query($s:String,$p:Int){Page(page:$p,perPage:5){characters(search:$s){name{full native} image{large}}}}',
        variables: { s: clean, p: page }
      })
    },
    5500
  );
  const rows = json?.data?.Page?.characters || [];
  return rows
    .map((c) => {
      const img = c?.image?.large || '';
      if (!img || img.includes('default.jpg')) return null;
      return {
        url: img,
        fullUrl: img,
        title: c?.name?.native || c?.name?.full || clean,
        source: 'AniList'
      };
    })
    .filter(Boolean);
}

async function searchSerperImages(query, serperKey, page = 1) {
  if (!query || !serperKey) return [];
  const json = await fetchJsonWithTimeout(
    'https://google.serper.dev/images',
    {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'X-API-KEY': serperKey.trim() },
      body: JSON.stringify({ q: query, num: 10, page })
    },
    6500
  );
  const imgs = Array.isArray(json?.images) ? json.images : [];
  return imgs
    .map((it) => {
      const thumb = it?.thumbnailUrl || it?.imageUrl || '';
      const full = it?.imageUrl || thumb;
      if (!thumb) return null;
      return {
        url: thumb,
        fullUrl: full,
        title: it?.title || query,
        source: 'Google搜图'
      };
    })
    .filter(Boolean)
    .slice(0, 10);
}

export async function searchPortraitsOnline({ name, work = '', explicitQuery = '', page = 1, sourceFilter = 'all' }) {
  const store = getStore();
  const serperKey = String(store.serperApiKey || '').trim();

  const rawQuery = (explicitQuery || (work ? `${name} ${work}` : name) || '').trim();
  const parts = explicitQuery ? explicitQuery.trim().split(/\s+/) : [];
  const pureName = (explicitQuery ? parts[0] : name || '').trim();
  const workHint = explicitQuery ? parts.slice(1).join(' ') || work : work;
  if (!rawQuery) return { queryUsed: '', page, items: [], diagnostics: [] };

  const diagnostics = [];
  const runSource = async (label, key, fn) => {
    if (sourceFilter !== 'all' && sourceFilter !== key) return [];
    try {
      const list = await fn();
      diagnostics.push(`${label}: ${list.length}张`);
      return list;
    } catch (e) {
      diagnostics.push(`${label}: 失败(${e.message || e})`);
      return [];
    }
  };

  const [serperRes, fandomRes, bingRes, moeRes, vndbRes, bgmRes, aniRes, wikiRes] = await Promise.all([
    serperKey ? runSource('Google搜图', 'serper', () => searchSerperImages(rawQuery, serperKey, page)) : Promise.resolve([]),
    runSource('Fandom官方', 'fandom', () => searchFandomPhoton(pureName, workHint, rawQuery, page)),
    runSource('Bing高颜值', 'bing', async () => searchBingSmart(rawQuery, workHint, page)),
    runSource('萌娘百科', 'moegirl', () => searchMoegirl(pureName, workHint, page)),
    runSource('VNDB立绘', 'vndb', () => searchVndb(pureName, page)),
    runSource('Bangumi', 'bangumi', () => searchBangumiSmart(pureName, workHint, page)),
    runSource('AniList', 'anilist', () => searchAniList(pureName, page, sourceFilter === 'anilist')),
    runSource('维基百科', 'wiki', () => searchWikipediaImages(pureName, workHint, page))
  ]);

  const combined = [...serperRes, ...fandomRes, ...bingRes, ...moeRes, ...vndbRes, ...bgmRes, ...aniRes, ...wikiRes];
  const seen = new Set();
  const dedup = [];
  for (const item of combined) {
    if (!item?.url || seen.has(item.url)) continue;
    seen.add(item.url);
    dedup.push(item);
  }

  addLog(
    dedup.length ? 'info' : 'error',
    `立绘检索「${rawQuery}」(第${page}批)`,
    `共 ${dedup.length} 张 | ${diagnostics.join(' ; ')}`
  );

  return {
    queryUsed: rawQuery,
    page,
    items: dedup.slice(0, 18),
    diagnostics
  };
}
