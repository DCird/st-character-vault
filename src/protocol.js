// ========================
// Auto-Archive Protocol Worldbook Builder, Message Detector & Minimalist DOM Badge Decorator
// ========================
export const PROTOCOL_ENTRY_NAME = '系统:万界档案自动建档协议';

export function buildProtocolWorldbookContent(templateType = 'nsfw_harem') {
  const isNsfw = templateType !== 'general_rp';
  const q2Desc = isNsfw ? '羞耻嘴硬或撒娇反差台词（单句）' : '情绪波动或防备台词（单句）';
  const q3Desc = isNsfw ? '高潮失神或崩溃台词（单句）' : '失态或流露真心台词（单句）';
  const extraDesc = isNsfw ? '敏感带分布与色欲化专属能力（可多句分号隔开）' : '背景秘密、人际关系与代表能力（可多句分号隔开）';

  return [
    '<vault_auto_archive_protocol>',
    '协议定位:',
    '  目标: "在叙事正文末尾附带结构化角色建档块，供外部档案库插件自动侦测并收录为独立世界书条目"',
    '  独立性: "仅输出固定格式标签块，不打断正文叙事，不提及系统、世界书或插件概念"',
    '',
    '触发时机:',
    '  新建档案标签: "<cv_archive_new>...</cv_archive_new>"',
    '  新建条件:',
    '    - "仅当本轮回复中首次正式登场一名具名关键角色，且当前上下文/世界书中尚未存在该角色的独立档案时输出"',
    '    - "无名路人、一次性背景板或已建档且无重大变化的角色严禁重复输出"',
    '  更新档案标签: "<cv_archive_update>...</cv_archive_update>"',
    '  更新条件:',
    '    - "仅当已建档角色发生永久性重大外貌变化、新形态觉醒、核心性格转折或标志能力蜕变时输出完整最新档案"',
    '',
    '固定输出格式:',
    '  位置: "严格置于整条回复的最末尾，正文结束后空一行输出，不要包裹 Markdown 代码块"',
    '  字段模板: |-',
    '    <cv_archive_new>',
    '    name: 角色正式名',
    '    work: 原作文娱作品名（原创填「原创」）',
    '    keys: 角色正式名, 常用简称, 外号或英文名',
    '    tags: 阵营或风格标签1, 标签2',
    '    look: 发瞳、身材曲线、标志服饰与配饰（简洁完整，可用分号分段）',
    '    persona: 原生性格底色、第一人称自称、语风特点与反差表现',
    '    q1: 平时常态原味台词（单句）',
    `    q2: ${q2Desc}`,
    `    q3: ${q3Desc}`,
    `    extra: ${extraDesc}`,
    '    </cv_archive_new>',
    '',
    '写作约束:',
    '  - "字段内容严格客观描写角色自身，禁止出现第二人称称谓或绑定特定搭档关系"',
    '  - "单条回复若同时登场多名新关键角色，可连续输出多个独立的 <cv_archive_new> 标签块"',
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

function makeBadgeNode(name, mode, onOpenRecord) {
  const wrap = document.createElement('div');
  wrap.className = 'cv-inline-badge-wrap';
  wrap.setAttribute('data-cv-badged', '1');

  const pill = document.createElement('button');
  pill.type = 'button';
  pill.className = `cv-inline-badge ${mode === 'update' ? 'cv-inline-badge-upd' : ''}`;
  const icon = mode === 'update' ? '↻' : '✦';
  const verb = mode === 'update' ? '已自动更新角色档案' : '已自动收录角色档案';
  pill.textContent = `${icon} ${verb}：${name}（点击查看）`;
  pill.addEventListener('click', (ev) => {
    ev.preventDefault();
    ev.stopPropagation();
    if (typeof onOpenRecord === 'function') onOpenRecord(name);
  });
  wrap.appendChild(pill);
  return wrap;
}

/**
 * Minimalist DOM decoration: collapses raw <cv_archive_new>/<cv_archive_update> tags inside
 * rendered SillyTavern .mes_text nodes into sleek clickable pills WITHOUT modifying message text!
 */
export function decorateProtocolBlocksInDom(onOpenRecord) {
  if (typeof document === 'undefined') return;
  const mesNodes = document.querySelectorAll('.mes_text');
  for (const mes of mesNodes) {
    // Case 1: SillyTavern rendered custom tags as actual DOM elements
    const customEls = mes.querySelectorAll('cv_archive_new, cv_archive_update');
    for (const node of customEls) {
      if (node.getAttribute('data-cv-folded') === '1') continue;
      const mode = node.tagName.toLowerCase() === 'cv_archive_update' ? 'update' : 'new';
      const parsed = parseKvBody(node.textContent || '');
      const charName = parsed?.name || '新角色';
      node.setAttribute('data-cv-folded', '1');
      node.style.display = 'none';
      const badge = makeBadgeNode(charName, mode, onOpenRecord);
      node.insertAdjacentElement('afterend', badge);
    }

    // Case 2: SillyTavern HTML-escaped the tags inside text / <p> / <pre> / <code>
    if (mes.getAttribute('data-cv-text-checked') !== '1' && mes.textContent?.includes('<cv_archive_')) {
      const html = mes.innerHTML;
      const escapedRe = /&lt;(cv_archive_new|cv_archive_update)&gt;([\s\S]*?)&lt;\/\1&gt;/gi;
      if (escapedRe.test(html)) {
        const names = [];
        mes.innerHTML = html.replace(escapedRe, (_, tagName, inner) => {
          const mode = tagName.toLowerCase() === 'cv_archive_update' ? 'update' : 'new';
          const plain = inner.replace(/<br\s*\/?>/gi, '\n').replace(/<[^>]+>/g, '');
          const parsed = parseKvBody(plain);
          const cname = parsed?.name || '新角色';
          const idx = names.length;
          names.push({ cname, mode });
          return `<span class="cv-inline-slot" data-cv-slot="${idx}"></span>`;
        });
        mes.setAttribute('data-cv-text-checked', '1');
        mes.querySelectorAll('.cv-inline-slot').forEach((slot) => {
          const idx = Number(slot.getAttribute('data-cv-slot'));
          const info = names[idx];
          if (info) slot.replaceWith(makeBadgeNode(info.cname, info.mode, onOpenRecord));
        });
      }
    }
  }
}
