import { getSTContext, getStore } from './storage.js';
import { getTavernHelper } from './worldbook.js';

function normalizeBaseUrl(raw) {
  let u = String(raw || '').trim().replace(/\/+$/, '');
  if (!u) return '';
  if (u.endsWith('/chat/completions')) u = u.slice(0, -'/chat/completions'.length);
  return u;
}

async function fetchJsonWithTimeout(url, opts = {}, timeoutMs = 5500) {
  const controller = new AbortController();
  const tid = setTimeout(() => controller.abort(), timeoutMs);
  try {
    const res = await fetch(url, { ...opts, signal: opts.signal || controller.signal });
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    return await res.json();
  } finally {
    clearTimeout(tid);
  }
}

async function fetchDanbooruJson(path, ratingMode = 'safe', timeoutMs = 5500) {
  const hosts = ratingMode === 'all'
    ? ['https://danbooru.donmai.us']
    : ['https://danbooru.donmai.us', 'https://safebooru.donmai.us'];
  let lastErr = null;
  for (const host of hosts) {
    try {
      return await fetchJsonWithTimeout(host + path, {}, timeoutMs);
    } catch (e) {
      lastErr = e;
    }
  }
  throw lastErr || new Error('Danbooru unavailable');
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
    } catch (_) {}
  }

  return Array.from(resultMap.values());
}

// ========================
// v1.2 Zero-AI High-Score Portrait Engine
// 1. Danbooru (Top-scored character fanart/official art, strict category=4 tag resolution)
// 2. Moegirl (萌娘百科) + Smart-filtered Bangumi (Chinese/domestic anime & games)
// 3. Optional Serper.dev Google Images (if user configured free API key)
// ========================
async function resolveDanbooruCharacterTag(rawQuery, pureName = '', workHint = '', ratingMode = 'safe') {
  const q = rawQuery.trim();
  const baseName = (pureName || q).trim();
  if (!q) return null;
  const words = q.toLowerCase().split(/\s+/).filter(Boolean);
  const workWords = String(workHint || '')
    .toLowerCase()
    .split(/[\s:：/·\-()（）《》]+/)
    .filter((w) => w.length >= 2);

  if (words.length >= 2) {
    try {
      const [ac0, ac1] = await Promise.all([
        fetchDanbooruJson(`/autocomplete.json?search[query]=${encodeURIComponent(words[0])}&search[type]=tag_query&limit=8`, ratingMode, 4500).catch(() => []),
        fetchDanbooruJson(`/autocomplete.json?search[query]=${encodeURIComponent(words[words.length - 1])}&search[type]=tag_query&limit=8`, ratingMode, 4500).catch(() => [])
      ]);
      const cpLast = ac1.find((x) => x.category === 3)?.value;
      const cpFirst = ac0.find((x) => x.category === 3)?.value;
      const copyrightTag = cpLast || cpFirst;
      const charWord = cpLast ? words[0] : words[words.length - 1];

      if (copyrightTag) {
        const posts = await fetchDanbooruJson(
          `/posts.json?tags=${encodeURIComponent(copyrightTag)}+order:score&limit=45`,
          ratingMode,
          5500
        );
        const freq = new Map();
        for (const p of posts) {
          for (const t of String(p.tag_string_character || '').split(' ')) {
            if (t && t.includes(charWord)) freq.set(t, (freq.get(t) || 0) + 1);
          }
        }
        const ranked = Array.from(freq.entries()).sort((a, b) => b[1] - a[1]);
        if (ranked.length) return ranked[0][0];
      }
    } catch (_) {}
  }

  const charTagCandidates = new Map();
  const probes = Array.from(new Set([q, baseName].filter(Boolean)));

  for (const term of probes) {
    if (charTagCandidates.size > 0) break;
    try {
      const ac = await fetchDanbooruJson(
        `/autocomplete.json?search[query]=${encodeURIComponent(term)}&search[type]=tag_query&limit=10`,
        ratingMode,
        4500
      );
      for (const item of Array.isArray(ac) ? ac : []) {
        if (item?.category === 4 && item?.value) {
          charTagCandidates.set(item.value, item.post_count || 1);
        }
      }
    } catch (_) {}
  }

  for (const term of probes) {
    if (charTagCandidates.size > 0) break;
    try {
      const wikis = await fetchDanbooruJson(
        `/wiki_pages.json?search[other_names_match]=*${encodeURIComponent(term)}*&limit=10`,
        ratingMode,
        5000
      );
      const titles = (Array.isArray(wikis) ? wikis : []).map((w) => w?.title).filter(Boolean);
      if (titles.length) {
        const tagInfo = await fetchDanbooruJson(
          `/tags.json?search[name_comma]=${encodeURIComponent(titles.join(','))}&search[category]=4&limit=10`,
          ratingMode,
          4500
        );
        for (const t of Array.isArray(tagInfo) ? tagInfo : []) {
          if (t?.name && t.category === 4) {
            charTagCandidates.set(t.name, t.post_count || 1);
          }
        }
      }
    } catch (_) {}
  }

  if (charTagCandidates.size === 0) return null;

  const sorted = Array.from(charTagCandidates.entries()).sort((a, b) => {
    const aHit = workWords.some((w) => a[0].includes(w)) ? 1 : 0;
    const bHit = workWords.some((w) => b[0].includes(w)) ? 1 : 0;
    if (aHit !== bHit) return bHit - aHit;
    return b[1] - a[1];
  });
  return sorted[0][0];
}

async function searchDanbooru(rawQuery, pureName = '', workHint = '', ratingMode = 'safe') {
  const charTag = await resolveDanbooruCharacterTag(rawQuery, pureName, workHint, ratingMode);
  if (!charTag) return { tag: null, items: [] };

  const posts = await fetchDanbooruJson(
    `/posts.json?tags=${encodeURIComponent(charTag)}+order:score&limit=36`,
    ratingMode,
    6000
  );

  const allowRatings = ratingMode === 'all' ? new Set(['g', 's', 'q', 'e']) : new Set(['g', 's']);
  const scored = [];

  for (const p of Array.isArray(posts) ? posts : []) {
    if (!allowRatings.has(p.rating)) continue;
    const url = p.large_file_url || p.file_url || p.preview_file_url || '';
    if (!url || !/\.(jpg|jpeg|png|webp)(\?|$)/i.test(url)) continue;

    const tags = String(p.tag_string_general || '');
    const isSolo = tags.includes('solo') || tags.includes('1girl');
    const isComic = tags.includes('comic') || tags.includes('4koma') || tags.includes('monochrome') || tags.includes('speech_bubble');
    const isPortraitRatio = p.image_height && p.image_width && p.image_height >= p.image_width * 0.85;

    let rank = Number(p.score || 0);
    if (isSolo) rank += 120;
    if (isPortraitRatio) rank += 60;
    if (isComic) rank -= 200;

    scored.push({
      url,
      title: `${charTag.replace(/_/g, ' ')} (★${p.score || 0})`,
      source: 'Danbooru精选',
      rank
    });
  }

  scored.sort((a, b) => b.rank - a.rank);
  return { tag: charTag, items: scored.slice(0, 9) };
}

async function searchFandomWiki(charName, workHint = '') {
  const slug = String(workHint || '')
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9]+/g, '');
  if (!slug || slug.length < 3 || !charName) return [];
  const url = `https://${slug}.fandom.com/api.php?action=query&generator=search&gsrsearch=${encodeURIComponent(charName)}&gsrlimit=4&prop=pageimages&pithumbsize=420&format=json&origin=*`;
  const json = await fetchJsonWithTimeout(url, {}, 4500);
  const pages = json?.query?.pages ? Object.values(json.query.pages) : [];
  return pages
    .map((p) => {
      const src = p?.thumbnail?.source || '';
      if (!src) return null;
      return {
        url: src,
        title: p?.title || charName,
        source: `Fandom(${slug})`
      };
    })
    .filter(Boolean)
    .slice(0, 4);
}

async function searchMoegirl(query) {
  if (!query) return [];
  const hosts = ['mzh.moegirl.org.cn', 'zh.moegirl.org.cn'];
  const badFileRe = /icon|logo|badge|flag|stub|banner|emoji|sign|disambig|copyright|commons|arrow|button|edit|star|bg|background/i;

  for (const host of hosts) {
    try {
      let targetTitle = query;
      const directUrl = `https://${host}/api.php?action=query&titles=${encodeURIComponent(query)}&redirects=1&generator=images&gimlimit=14&prop=imageinfo&iiprop=url|size&iiurlwidth=420&format=json&origin=*`;
      let json = await fetchJsonWithTimeout(directUrl, {}, 4500);
      let pages = json?.query?.pages ? Object.values(json.query.pages) : [];

      if (!pages.length) {
        const searchUrl = `https://${host}/api.php?action=query&list=search&srsearch=${encodeURIComponent(query)}&srlimit=3&format=json&origin=*`;
        const sJson = await fetchJsonWithTimeout(searchUrl, {}, 4500);
        const topHit = sJson?.query?.search?.[0]?.title;
        if (topHit) {
          targetTitle = topHit;
          const hitUrl = `https://${host}/api.php?action=query&titles=${encodeURIComponent(topHit)}&redirects=1&generator=images&gimlimit=14&prop=imageinfo&iiprop=url|size&iiurlwidth=420&format=json&origin=*`;
          json = await fetchJsonWithTimeout(hitUrl, {}, 4500);
          pages = json?.query?.pages ? Object.values(json.query.pages) : [];
        }
      }

      const imgs = pages
        .map((p) => {
          const info = p?.imageinfo?.[0];
          const fname = String(p?.title || '').replace(/^File:/i, '');
          if (!info || !info.width || !info.height) return null;
          if (info.width < 180 || info.height < 180) return null;
          if (badFileRe.test(fname)) return null;
          const ratioScore = info.height >= info.width ? 2 : 1;
          const nameScore = fname.toLowerCase().includes(query.toLowerCase()) ? 2 : 0;
          return {
            url: info.thumburl || info.url,
            title: `${targetTitle} · ${fname}`,
            source: '萌娘百科',
            score: ratioScore + nameScore
          };
        })
        .filter(Boolean)
        .sort((a, b) => b.score - a.score)
        .slice(0, 4);

      if (imgs.length) return imgs;
    } catch (_) {}
  }
  return [];
}

async function searchBangumiSmart(charName, workHint = '') {
  // Always query Bangumi with clean character name only; use workHint to filter/boost results
  const cleanName = String(charName || '').trim();
  if (!cleanName) return [];
  const json = await fetchJsonWithTimeout(
    'https://api.bgm.tv/v0/search/characters?limit=8',
    {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ keyword: cleanName })
    },
    5000
  );
  const rows = Array.isArray(json?.data) ? json.data : [];
  const workTokens = String(workHint || '')
    .toLowerCase()
    .split(/[\s:：/·\-()（）《》]+/)
    .filter((w) => w.length >= 2);

  const mapped = rows
    .map((c) => {
      const img = c?.images?.medium || c?.images?.large || '';
      if (!img) return null;
      const hay = `${c?.name || ''} ${c?.summary || ''}`.toLowerCase();
      const matchedWork = workTokens.length === 0 ? true : workTokens.some((t) => hay.includes(t));
      return {
        url: img,
        title: c?.name || cleanName,
        source: 'Bangumi',
        matchedWork
      };
    })
    .filter(Boolean);

  // If workHint was supplied, only keep entries matching workHint (prevents unrelated Maria spam!)
  const filtered = workTokens.length > 0 ? mapped.filter((x) => x.matchedWork) : mapped;
  return filtered.slice(0, 4);
}

async function searchSerperImages(query, serperKey) {
  if (!query || !serperKey) return [];
  const json = await fetchJsonWithTimeout(
    'https://google.serper.dev/images',
    {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'X-API-KEY': serperKey.trim() },
      body: JSON.stringify({ q: query, num: 8 })
    },
    6000
  );
  const imgs = Array.isArray(json?.images) ? json.images : [];
  return imgs
    .map((it) => {
      const url = it?.imageUrl || it?.thumbnailUrl || '';
      if (!url) return null;
      return {
        url,
        title: it?.title || query,
        source: 'Google搜图'
      };
    })
    .filter(Boolean)
    .slice(0, 8);
}

export async function searchPortraitsOnline({ name, work = '', explicitQuery = '', ratingMode = null }) {
  const store = getStore();
  const mode = ratingMode || store.portraitRating || 'safe';
  const serperKey = String(store.serperApiKey || '').trim();

  const rawQuery = (explicitQuery || (work ? `${name} ${work}` : name) || '').trim();
  const pureName = (explicitQuery ? explicitQuery.split(/\s+/)[0] : name || '').trim();
  const workHint = explicitQuery ? explicitQuery.split(/\s+/).slice(1).join(' ') || work : work;
  if (!rawQuery) return { queryUsed: '', resolvedTag: null, items: [] };

  const [danRes, fandomRes, moeRes, bgmRes, serperRes] = await Promise.all([
    searchDanbooru(rawQuery, pureName, workHint, mode).catch(() => ({ tag: null, items: [] })),
    searchFandomWiki(pureName, workHint).catch(() => []),
    searchMoegirl(explicitQuery || name).catch(() => []),
    searchBangumiSmart(pureName, workHint).catch(() => []),
    serperKey ? searchSerperImages(rawQuery, serperKey).catch(() => []) : Promise.resolve([])
  ]);

  // Order: Danbooru top-scored fanart -> Google Images (if configured) -> Fandom official -> Moegirl -> Filtered Bangumi
  const combined = [...danRes.items, ...serperRes, ...fandomRes, ...moeRes, ...bgmRes];
  const seen = new Set();
  const dedup = [];
  for (const item of combined) {
    if (!item?.url || seen.has(item.url)) continue;
    seen.add(item.url);
    dedup.push(item);
  }
  return {
    queryUsed: rawQuery,
    resolvedTag: danRes.tag,
    items: dedup.slice(0, 14)
  };
}
