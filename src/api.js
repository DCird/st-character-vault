import { getSTContext, getStore } from './storage.js';
import { getTavernHelper } from './worldbook.js';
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

export async function callLlmJson({ systemPrompt, userPrompt, signal }) {
  const store = getStore();
  const api = store.api || {};
  const useCustom = api.provider === 'custom' && normalizeBaseUrl(api.baseUrl) && api.model;

  let rawText = '';

  if (useCustom) {
    const base = normalizeBaseUrl(api.baseUrl);
    const url = `${base}/chat/completions`;
    const headers = { 'Content-Type': 'application/json' };
    if (api.apiKey) headers.Authorization = `Bearer ${api.apiKey.trim()}`;

    const body = {
      model: api.model.trim(),
      temperature: Number.isFinite(Number(api.temperature)) ? Number(api.temperature) : 0.5,
      max_tokens: Number.isFinite(Number(api.maxTokens)) ? Number(api.maxTokens) : 1200,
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

export async function aiGenerateProfile({ name, work = '', template = 'nsfw_harem', existing = null, rawSourceText = '', extraNote = '', signal }) {
  const isNsfw = template !== 'general_rp';
  const snippets = rawSourceText ? '' : collectChatContextForName(name, 10, 4600);

  const sys = [
    '你是专业角色绿灯建档助手。请严格只输出一个合法 JSON 对象，禁止输出任何解释文字或 Markdown 之外的多余内容。',
    '所有字段必须客观描写角色本体，严禁出现 {{user}}、严禁出现第二人称“你/你的”、严禁写剧情流水账。',
    existing
      ? '本次为【增量演进更新】：请完整保留旧档案优秀人设底色与原味口癖，仅结合最新聊天记录补充或更新角色的新变化（如新形态、新敏感带、深化后的态度与能力）。'
      : '本次为【新建档案】：请充分提炼角色原作设定及所给参考片段中的外貌、性格、自称、经典语料与能力。',
    '必须返回以下精确 JSON 键（全字符串或字符串数组）：',
    JSON.stringify(
      {
        name: '角色正式名称',
        work: '原作文娱作品名称（原创填原创）',
        keys: ['角色名', '常用简称或英文名'],
        tags: ['可选分类标签或编队名'],
        look: '发瞳体型、经典衣着与标志配饰',
        persona: '原生性格底色、第一人称自称、时代语境与反差表现',
        q1: '原味语料①：一句平时常态代表台词',
        q2: isNsfw ? '原味语料②：一句羞耻嘴硬或撒娇反差台词' : '原味语料②：一句情绪波动或防备时的代表台词',
        q3: isNsfw ? '原味语料③：一句高潮失神崩溃时的反差台词' : '原味语料③：一句动摇或流露真心时的代表台词',
        extraField: isNsfw ? '敏感带分布、原作能力色欲化转译与专属助战技' : '核心背景、人际关系、秘密与代表能力'
      },
      null,
      2
    )
  ].join('\n');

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

  const res = await callLlmJson({ systemPrompt: sys, userPrompt: parts.join('\n\n'), signal });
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
// v1.3 Zero-403 Verified CORS Portrait Engine (with Pagination / Next Batch)
// Verified HTTP 200 + CORS Image CDNs:
//   1. Bing Smart Image CDN (tse1..4.mm.bing.net/th) — universal anime/game/donghua/western art, ACAO=*
//   2. Moegirl (mzh.moegirl.org.cn opensearch + pageimages -> storage.moegirl.org.cn) — ACAO echo
//   3. Bangumi (lain.bgm.tv) — work-weighted + offset pagination, ACAO=*
//   4. AniList (s4.anilist.co) — page pagination, ACAO echo
//   5. Optional Serper.dev Google Images (if user configured free key)
// ========================
const BING_STYLE_BATCHES = [
  [
    { suffix: '立绘', label: '立绘' },
    { suffix: 'official art', label: '官方原画' },
    { suffix: '插画', label: '精选插画' },
    { suffix: 'pixiv', label: '画师同人' }
  ],
  [
    { suffix: 'wallpaper', label: '高清壁纸' },
    { suffix: 'fanart', label: '精美二创' },
    { suffix: 'character portrait', label: '角色肖像' },
    { suffix: 'concept art', label: '设定原画' }
  ],
  [
    { suffix: '二次元', label: '二次元图' },
    { suffix: 'anime art', label: '动画风格' },
    { suffix: '角色图', label: '角色全图' },
    { suffix: 'illustration', label: '艺术插图' }
  ],
  [
    { suffix: 'full body art', label: '全身立绘' },
    { suffix: '官方图', label: '官方视觉' },
    { suffix: 'cg', label: '游戏CG' },
    { suffix: 'hd art', label: '高清同人' }
  ]
];

function searchBingSmart(rawQuery, page = 1) {
  const clean = String(rawQuery || '').trim();
  if (!clean) return [];
  const batchIdx = (Math.max(1, page) - 1) % BING_STYLE_BATCHES.length;
  const styles = BING_STYLE_BATCHES[batchIdx];
  const hosts = ['tse1.mm.bing.net', 'tse2.mm.bing.net', 'tse3.mm.bing.net', 'tse4.mm.bing.net'];
  return styles.map((st, idx) => {
    const q = `${clean} ${st.suffix}`;
    const host = hosts[(batchIdx * 2 + idx) % hosts.length];
    return {
      url: `https://${host}/th?q=${encodeURIComponent(q)}&w=440&h=620&c=7&rs=1&p=0`,
      fullUrl: `https://${host}/th?q=${encodeURIComponent(q)}&w=800&h=1120&c=7&rs=1&p=0`,
      title: `${clean} · ${st.label}`,
      source: 'Bing智能图搜'
    };
  });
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
      // Moegirl allows action=opensearch (list=search is restricted for anonymous callers)
      const osUrl = `https://${host}/api.php?action=opensearch&search=${encodeURIComponent(charName)}&limit=12&format=json&origin=*`;
      const osJson = await fetchJsonWithTimeout(osUrl, {}, 5000);
      const osTitles = Array.isArray(osJson?.[1]) ? osJson[1].filter(Boolean) : [];

      // Rank titles: prefer titles matching workHint or exact character name, skip disambiguation/VA pages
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

      // 1) Fast main pageimages first (usually the exact official infobox portrait)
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

      // 2) Additional high-res images on top matched page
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
        const score = (info.height >= info.width ? 3 : 1) + (fname.toLowerCase().includes(charName.toLowerCase()) ? 3 : 0);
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
  return (filtered.length ? filtered : mapped.slice(0, 2)).slice(0, 6);
}

async function searchAniList(query, page = 1) {
  if (!query) return [];
  const json = await fetchJsonWithTimeout(
    'https://graphql.anilist.co',
    {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        query: 'query($s:String,$p:Int){Page(page:$p,perPage:6){characters(search:$s){name{full native} image{large}}}}',
        variables: { s: query, p: page }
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
        title: c?.name?.native || c?.name?.full || query,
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

  const [serperRes, bingRes, moeRes, bgmRes, aniRes] = await Promise.all([
    serperKey ? runSource('Google搜图', 'serper', () => searchSerperImages(rawQuery, serperKey, page)) : Promise.resolve([]),
    runSource('Bing智能图搜', 'bing', async () => searchBingSmart(rawQuery, page)),
    runSource('萌娘百科', 'moegirl', () => searchMoegirl(pureName, workHint, page)),
    runSource('Bangumi', 'bangumi', () => searchBangumiSmart(pureName, workHint, page)),
    runSource('AniList', 'anilist', () => searchAniList(pureName, page))
  ]);

  // All sources verified HTTP 200 + CORS image CDNs!
  const combined = [...serperRes, ...bingRes, ...moeRes, ...bgmRes, ...aniRes];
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
    items: dedup.slice(0, 14),
    diagnostics
  };
}
