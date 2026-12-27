import { getTemplateSpec, listRecords } from './storage.js';

// ========================
// Auto-Archive Protocol Worldbook Builder, Message Detector & Minimalist DOM Badge Decorator
// ========================
export const PROTOCOL_ENTRY_NAME = '系统:万界档案自动建档协议';

function cleanPromptLine(s) {
  return String(s || '')
    .replace(/\{\{user\}\}/gi, '同伴')
    .replace(/\r?\n/g, '；')
    .replace(/"/g, '“')
    .trim();
}

export function buildProtocolWorldbookContent(templateType = 'nsfw_harem', existingNames = null) {
  const tpl = getTemplateSpec(templateType);
  const rulesText = cleanPromptLine(tpl.promptRules);
  const lookDesc = cleanPromptLine(tpl.lookHint);
  const personaDesc = cleanPromptLine(tpl.personaHint);
  const q1Desc = cleanPromptLine(tpl.q1Hint);
  const q2Desc = cleanPromptLine(tpl.q2Hint);
  const q3Desc = cleanPromptLine(tpl.q3Hint);
  const extraDesc = cleanPromptLine(tpl.extraHint);

  const namesList = Array.isArray(existingNames)
    ? existingNames
    : listRecords().map((r) => String(r?.name || '').trim()).filter(Boolean);
  const existingRosterLine = namesList.length
    ? cleanPromptLine(namesList.slice(0, 160).join('、'))
    : '暂无';

  return [
    '<vault_auto_archive_protocol>',
    '协议定位:',
    '  角色职责: "兼任专业角色绿灯建档助手；在叙事正文末尾附带高密度结构化角色档案块，供外部档案库插件自动侦测并收录为独立世界书条目"',
    `  当前模板: "${cleanPromptLine(tpl.name)}"`,
    ...(rulesText ? [`  模板专项指令: "${rulesText}"`] : []),
    '  独立性: "仅在回复最末尾按固定格式附带折叠标签块，绝不打断正文叙事，正文中绝不提及系统、世界书、建档或插件概念"',
    '',
    '主档案库已收录防重名单:',
    `  已收录角色名单: "${existingRosterLine}"`,
    '  名单防重铁律: "凡已出现在「已收录角色名单」中的角色，无论是否首次在本轮聊天出场，严禁再次输出 <cv_archive_new> 重复建档；外部档案库会自动复用并同步其既有档案；仅当其发生永久性重大形态、能力或性格蜕变时才允许输出 <cv_archive_update>"',
    '',
    '触发时机:',
    '  新建档案标签: "<cv_archive_new>...</cv_archive_new>"',
    '  新建条件:',
    '    - "仅当本轮回复中首次正式登场一名具名关键角色，且该角色既不在「已收录角色名单」中，也尚未存在独立世界书档案时输出"',
    '    - "无名路人、一次性背景板或已在「已收录角色名单」中的角色严禁输出 <cv_archive_new>"',
    '  更新档案标签: "<cv_archive_update>...</cv_archive_update>"',
    '  更新条件:',
    '    - "当已建档角色发生永久性重大外貌变化、新形态觉醒、新敏感带开发、核心性格转折或标志能力蜕变时触发【增量演进更新】"',
    '    - "增量演进更新必须完整保留旧档案优秀人设底色与原味口癖，仅结合最新剧情补充或更新变化部分，严禁缩水或遗漏原有细节"',
    '',
    '内容质量与详尽度标准:',
    '  新建要求: "充分提炼角色原作设定及当前剧情中的外貌、体型、衣着配饰、原生性格底色、第一人称自称、时代语境口癖、经典语料与专属能力；严禁敷衍缩水或只写一两句干瘪概括"',
    '  客观解耦: "所有字段必须客观描写角色本体，严禁出现任何第二人称称谓、严禁绑定特定搭档关系、严禁写成剧情流水账"',
    '  分段规范: "look、persona、extra 三个核心长字段请使用中文分号「；」划分清晰层次，便于自动转为多行世界书排版"',
    '',
    '固定输出格式:',
    '  位置: "严格置于整条回复的最末尾，正文结束后空一行输出，不要包裹 Markdown 代码块"',
    '  字段模板: |-',
    '    <details><summary>✦ 角色档案</summary>',
    '    <cv_archive_new>',
    '    name: 角色正式名称',
    '    work: 原作文娱作品名称（原创填原创）',
    '    keys: 角色正式名, 常用简称, 外号, 英文或日文原名（3~5个便于绿灯触发）',
    '    tags: 阵营或作品风格标签1, 性格定位标签2, 分类标签3',
    `    look: ${lookDesc}`,
    `    persona: ${personaDesc}`,
    `    q1: ${q1Desc}`,
    `    q2: ${q2Desc}`,
    `    q3: ${q3Desc}`,
    `    extra: ${extraDesc}`,
    '    </cv_archive_new>',
    '    </details>',
    '',
    '补充约束:',
    '  - "单条回复若同时首次登场多名新关键角色，可连续输出多个独立的 <details>...<cv_archive_new>...</cv_archive_new></details> 块"',
    '  - "本轮无新关键角色登场且无重大人设演变时，完全不要输出任何档案标签"',
    '</vault_auto_archive_protocol>'
  ].join('\n');
}

const FIELD_ALIASES = {
  name: 'name',
  名称: 'name',
  角色名: 'name',
  角色名称: 'name',
  work: 'work',
  作品: 'work',
  原作: 'work',
  原作出处: 'work',
  keys: 'keys',
  关键词: 'keys',
  触发词: 'keys',
  别名: 'keys',
  tags: 'tags',
  标签: 'tags',
  分组: 'tags',
  look: 'look',
  外貌: 'look',
  外形: 'look',
  外貌身材: 'look',
  外形与配饰: 'look',
  persona: 'persona',
  性格: 'persona',
  性格底色: 'persona',
  人设: 'persona',
  q1: 'q1',
  常态台词: 'q1',
  语料1: 'q1',
  q2: 'q2',
  羞耻台词: 'q2',
  反差台词: 'q2',
  情绪台词: 'q2',
  语料2: 'q2',
  q3: 'q3',
  失神台词: 'q3',
  高潮台词: 'q3',
  动摇台词: 'q3',
  语料3: 'q3',
  extra: 'extraField',
  extrafield: 'extraField',
  敏感带: 'extraField',
  能力: 'extraField',
  专属能力: 'extraField',
  背景能力: 'extraField'
};

function stripQuotes(s) {
  const t = String(s || '').trim();
  if ((t.startsWith('"') && t.endsWith('"')) || (t.startsWith("'") && t.endsWith("'"))) {
    return t.slice(1, -1).trim();
  }
  return t;
}

function parseKvBody(bodyText) {
  const out = {
    name: '',
    work: '',
    keys: [],
    tags: [],
    look: '',
    persona: '',
    q1: '',
    q2: '',
    q3: '',
    extraField: ''
  };
  const lines = String(bodyText || '')
    .replace(/\r\n/g, '\n')
    .split('\n');

  let activeKey = '';
  for (const rawLine of lines) {
    const line = rawLine.trim();
    if (!line || line === '```' || line.startsWith('```')) continue;
    const m = line.match(/^([A-Za-z0-9_\u4e00-\u9fa5]+)\s*[:：]\s*(.*)$/);
    if (m) {
      const mapped = FIELD_ALIASES[m[1].toLowerCase()] || FIELD_ALIASES[m[1]];
      if (mapped) {
        activeKey = mapped;
        const val = stripQuotes(m[2]);
        if (mapped === 'keys' || mapped === 'tags') {
          out[mapped] = val
            .split(/[,，、;；/|]+/)
            .map((x) => x.trim())
            .filter(Boolean);
        } else {
          out[mapped] = val;
        }
        continue;
      }
    }
    if (activeKey && activeKey !== 'keys' && activeKey !== 'tags') {
      out[activeKey] = out[activeKey] ? `${out[activeKey]}\n${line}` : line;
    }
  }

  if (!out.name) return null;
  if (!out.keys.length) out.keys = [out.name];
  if (!out.keys.includes(out.name)) out.keys.unshift(out.name);
  return out;
}

export function parseArchiveBlocksFromText(rawText) {
  const text = String(rawText || '');
  if (!text.includes('cv_archive_')) return [];

  const blocks = [];
  const re = /<(cv_archive_new|cv_archive_update)\b[^>]*>([\s\S]*?)<\/\1>/gi;
  let match;
  while ((match = re.exec(text)) !== null) {
    const mode = match[1].toLowerCase() === 'cv_archive_update' ? 'update' : 'new';
    const parsed = parseKvBody(match[2]);
    if (parsed) {
      blocks.push({ mode, draft: parsed, raw: match[0] });
    }
  }
  return blocks;
}

export function extractAllProtocolDraftsFromChat(chat) {
  if (!Array.isArray(chat) || !chat.length) return [];
  const byName = new Map();
  for (let i = 0; i < chat.length; i++) {
    const m = chat[i];
    if (!m || m.is_system) continue;
    const raw = String(m.mes || '');
    if (!raw.includes('cv_archive_')) continue;
    for (const blk of parseArchiveBlocksFromText(raw)) {
      const low = blk.draft.name.toLowerCase();
      byName.set(low, { mode: blk.mode, draft: blk.draft, floor: i });
    }
  }
  return Array.from(byName.values());
}

function makeBadgeNode(blockOrName, mode, onOpenRecord, isSavedCheck = null) {
  const draft = typeof blockOrName === 'object' && blockOrName ? blockOrName : null;
  const name = draft?.name || String(blockOrName || '新角色');
  const isSaved = typeof isSavedCheck === 'function' ? Boolean(isSavedCheck(name, mode)) : true;

  const wrap = document.createElement('div');
  wrap.className = 'cv-inline-badge-wrap';
  wrap.setAttribute('data-cv-badged', '1');
  wrap.setAttribute('data-cv-char', name);
  wrap.setAttribute('data-cv-mode', mode);

  const pill = document.createElement('button');
  pill.type = 'button';
  if (!isSaved) {
    pill.className = 'cv-inline-badge cv-inline-badge-pending';
    pill.textContent = `⏳ 待验收角色草稿：${name}（点击恢复编辑 / 导入）`;
  } else {
    pill.className = `cv-inline-badge ${mode === 'update' ? 'cv-inline-badge-upd' : ''}`;
    const icon = mode === 'update' ? '↻' : '✦';
    const verb = mode === 'update' ? '已更新角色档案' : '已收录角色档案';
    pill.textContent = `${icon} ${verb}：${name}（点击查看 / 编辑）`;
  }
  pill.addEventListener('click', (ev) => {
    ev.preventDefault();
    ev.stopPropagation();
    if (typeof onOpenRecord === 'function') {
      onOpenRecord({ name, mode, draft });
    }
  });
  wrap.appendChild(pill);
  return wrap;
}

export function refreshBadgesSavedState(isSavedCheck) {
  if (typeof document === 'undefined' || typeof isSavedCheck !== 'function') return;
  document.querySelectorAll('.cv-inline-badge-wrap[data-cv-char]').forEach((wrap) => {
    const name = wrap.getAttribute('data-cv-char') || '';
    const mode = wrap.getAttribute('data-cv-mode') || 'new';
    const pill = wrap.querySelector('.cv-inline-badge');
    if (!pill || !name) return;
    const isSaved = Boolean(isSavedCheck(name, mode));
    if (!isSaved) {
      pill.className = 'cv-inline-badge cv-inline-badge-pending';
      pill.textContent = `⏳ 待验收角色草稿：${name}（点击恢复编辑 / 导入）`;
    } else {
      pill.className = `cv-inline-badge ${mode === 'update' ? 'cv-inline-badge-upd' : ''}`;
      const icon = mode === 'update' ? '↻' : '✦';
      const verb = mode === 'update' ? '已更新角色档案' : '已收录角色档案';
      pill.textContent = `${icon} ${verb}：${name}（点击查看 / 编辑）`;
    }
  });
}

function extractVisibleLines(node) {
  const html = typeof node?.innerHTML === 'string' ? node.innerHTML : '';
  if (html && /<br\s*\/?>|<\/p>|<\/div>|<\/li>/i.test(html)) {
    return html
      .replace(/<br\s*\/?>/gi, '\n')
      .replace(/<\/(?:p|div|li)>/gi, '\n')
      .replace(/<[^>]+>/g, '');
  }
  return String(node?.textContent || '');
}

const ARCHIVE_KV_LINE_RE = /^(?:name|work|keys|tags|look|persona|q1|q2|q3|extra|extrafield|名称|角色名|角色名称|作品|原作|原作出处|关键词|触发词|别名|标签|分组|外貌|外形|外貌身材|外形与配饰|性格|性格底色|人设|常态台词|语料1|羞耻台词|反差台词|情绪台词|语料2|失神台词|高潮台词|动摇台词|语料3|敏感带|能力|专属能力|背景能力)\s*[:：]/i;

function isArchiveKvParagraph(text) {
  const lines = String(text || '')
    .replace(/\r\n/g, '\n')
    .split('\n')
    .map((s) => s.trim())
    .filter(Boolean);
  if (!lines.length) return false;
  let hits = 0;
  for (const ln of lines) {
    if (ARCHIVE_KV_LINE_RE.test(ln)) hits++;
  }
  return hits >= 2 || (hits >= 1 && lines.length <= 2 && /^(?:name|work|keys|tags|q1|q2|q3|extra)\s*[:：]/i.test(lines[0]));
}

/**
 * Minimalist DOM decoration: collapses raw <cv_archive_new>/<cv_archive_update> tags inside
 * rendered SillyTavern .mes_text nodes into sleek clickable pills WITHOUT modifying message text!
 * Handles all 4 SillyTavern Markdown/DOMPurify rendering paths:
 *   1. <details> wrapped blocks
 *   2. Preserved custom <cv_archive_new>/<cv_archive_update> DOM elements
 *   3. HTML-escaped &lt;cv_archive_new&gt;... text
 *   4. DOMPurify-stripped bare key-value lines (matched precisely via raw ctx.chat[mesid].mes!)
 */
export function decorateProtocolBlocksInDom(onOpenRecord, chat = null, isSavedCheck = null) {
  if (typeof document === 'undefined') return;
  const mesContainers = document.querySelectorAll('.mes');

  for (const container of mesContainers) {
    const mes = container.querySelector('.mes_text');
    if (!mes) continue;

    // Case 1: <details> wrapper containing archive block
    const detailsList = mes.querySelectorAll('details');
    for (const det of detailsList) {
      if (det.getAttribute('data-cv-folded') === '1') continue;
      const txt = extractVisibleLines(det);
      if (!isArchiveKvParagraph(txt) && !txt.includes('cv_archive_')) continue;
      const parsedBlocks = parseArchiveBlocksFromText(txt);
      const fallbackParsed = parsedBlocks.length ? parsedBlocks : (() => {
        const kv = parseKvBody(txt.replace(/^✦\s*角色档案\s*/i, ''));
        return kv ? [{ mode: 'new', draft: kv }] : [];
      })();
      if (!fallbackParsed.length) continue;
      det.setAttribute('data-cv-folded', '1');
      det.style.display = 'none';
      for (const b of fallbackParsed) {
        det.insertAdjacentElement('afterend', makeBadgeNode(b.draft, b.mode, onOpenRecord, isSavedCheck));
      }
    }

    // Case 2: Preserved custom elements <cv_archive_new> / <cv_archive_update>
    const customEls = mes.querySelectorAll('cv_archive_new, cv_archive_update');
    for (const node of customEls) {
      if (node.getAttribute('data-cv-folded') === '1') continue;
      const mode = node.tagName.toLowerCase() === 'cv_archive_update' ? 'update' : 'new';
      const parsed = parseKvBody(node.textContent || '');
      node.setAttribute('data-cv-folded', '1');
      node.style.display = 'none';
      node.insertAdjacentElement('afterend', makeBadgeNode(parsed || '新角色', mode, onOpenRecord, isSavedCheck));
    }

    // Case 3: HTML-escaped &lt;cv_archive_new&gt;...&lt;/cv_archive_new&gt;
    if (mes.getAttribute('data-cv-text-checked') !== '1' && mes.textContent?.includes('<cv_archive_')) {
      const html = mes.innerHTML;
      const escapedRe = /&lt;(cv_archive_new|cv_archive_update)(?:\s[^&]*)?&gt;([\s\S]*?)&lt;\/\1&gt;/gi;
      if (escapedRe.test(html)) {
        const infos = [];
        mes.innerHTML = html.replace(escapedRe, (_, tagName, inner) => {
          const mode = tagName.toLowerCase() === 'cv_archive_update' ? 'update' : 'new';
          const plain = inner.replace(/<br\s*\/?>/gi, '\n').replace(/<[^>]+>/g, '');
          const parsed = parseKvBody(plain);
          const idx = infos.length;
          infos.push({ draft: parsed || { name: '新角色' }, mode });
          return `<span class="cv-inline-slot" data-cv-slot="${idx}"></span>`;
        });
        mes.setAttribute('data-cv-text-checked', '1');
        mes.querySelectorAll('.cv-inline-slot').forEach((slot) => {
          const idx = Number(slot.getAttribute('data-cv-slot'));
          const info = infos[idx];
          if (info) slot.replaceWith(makeBadgeNode(info.draft, info.mode, onOpenRecord, isSavedCheck));
        });
      }
    }

    // Case 4: DOMPurify stripped <cv_archive_new> tags, leaving bare "name: ...\nwork: ..." lines!
    // Use raw chat[mesid].mes as exact ground truth so normal story prose is NEVER touched.
    if (Array.isArray(chat) && !mes.querySelector('.cv-inline-badge-wrap')) {
      const mesIdAttr = container.getAttribute('mesid');
      const idx = mesIdAttr !== null ? Number(mesIdAttr) : -1;
      const rawMes = idx >= 0 && chat[idx] ? String(chat[idx].mes || '') : '';
      if (!rawMes.includes('cv_archive_')) continue;

      const rawBlocks = parseArchiveBlocksFromText(rawMes);
      if (!rawBlocks.length) continue;

      const children = Array.from(mes.children);
      let hidAny = false;

      for (const child of children) {
        if (child.classList?.contains('cv-inline-badge-wrap')) continue;
        const txt = extractVisibleLines(child);
        if (isArchiveKvParagraph(txt)) {
          child.style.display = 'none';
          child.setAttribute('data-cv-folded', '1');
          hidAny = true;
        } else if (/(?:^|\n)\s*(?:name|名称)\s*[:：]/i.test(txt) && /(?:work|keys|look|persona|q1|extra)\s*[:：]/i.test(txt)) {
          // Mixed paragraph (story text + archive lines separated by <br> without blank line)
          const html = child.innerHTML;
          const cutIdx = html.search(/(?:<br\s*\/?>|\n)\s*(?:name|名称)\s*[:：]/i);
          if (cutIdx > 0) {
            child.innerHTML = html.slice(0, cutIdx);
            hidAny = true;
          }
        }
      }

      if (hidAny || rawBlocks.length) {
        for (const blk of rawBlocks) {
          mes.appendChild(makeBadgeNode(blk.draft, blk.mode, onOpenRecord, isSavedCheck));
        }
      }
    }
  }
}
