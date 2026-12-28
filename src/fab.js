import { getStore, saveStore } from './storage.js';

export const FAB_ID = 'cv-floating-btn';

export const FAB_THEMES = {
  astral: {
    label: '星环紫蓝',
    bg: 'linear-gradient(135deg, #0ea5e9 0%, #6366f1 55%, #9333ea 100%)',
    border: 'rgba(255, 255, 255, 0.85)',
    color: '#ffffff',
    shadow: '0 6px 20px rgba(79, 70, 229, 0.45)'
  },
  cyber: {
    label: '赛博霓虹',
    bg: 'linear-gradient(135deg, #06b6d4 0%, #3b82f6 52%, #ec4899 100%)',
    border: 'rgba(224, 242, 254, 0.9)',
    color: '#ffffff',
    shadow: '0 6px 22px rgba(236, 72, 153, 0.42)'
  },
  gold: {
    label: '典雅鎏金',
    bg: 'linear-gradient(135deg, #f59e0b 0%, #b45309 100%)',
    border: 'rgba(254, 243, 199, 0.9)',
    color: '#fffbeb',
    shadow: '0 6px 18px rgba(180, 83, 9, 0.45)'
  },
  rose: {
    label: '暗夜绯红',
    bg: 'linear-gradient(135deg, #f43f5e 0%, #881337 100%)',
    border: 'rgba(255, 228, 230, 0.85)',
    color: '#ffffff',
    shadow: '0 6px 20px rgba(225, 29, 72, 0.45)'
  },
  glass: {
    label: '极简磨砂',
    bg: 'rgba(15, 23, 42, 0.72)',
    border: 'rgba(255, 255, 255, 0.55)',
    color: '#f8fafc',
    shadow: '0 8px 24px rgba(15, 23, 42, 0.35)'
  },
  custom: {
    label: '自定义色',
    bg: '',
    border: 'rgba(255, 255, 255, 0.85)',
    color: '#ffffff',
    shadow: '0 6px 20px rgba(15, 23, 42, 0.38)'
  }
};

export const FAB_ICON_SVGS = {
  book: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M4 19.5A2.5 2.5 0 0 1 6.5 17H20"/><path d="M6.5 2H20v20H6.5A2.5 2.5 0 0 1 4 19.5v-15A2.5 2.5 0 0 1 6.5 2z"/><path d="M8 7h8"/><path d="M8 11h6"/></svg>',
  sparkle: '<svg viewBox="0 0 24 24" fill="currentColor"><path d="M12 2l2.4 7.2L22 12l-7.6 2.8L12 22l-2.4-7.2L2 12l7.6-2.8L12 2z"/></svg>',
  crown: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M3 18h18l-2-10-4.5 4L12 6l-2.5 6L5 8l-2 10z"/></svg>',
  card: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect x="4" y="3" width="16" height="18" rx="2.5"/><circle cx="12" cy="10" r="3"/><path d="M7.5 17.5c1-2.2 2.8-3 4.5-3s3.5.8 4.5 3"/></svg>'
};

let dockTimer = null;
let resizeHandler = null;
let openCallback = null;

function clamp(val, min, max) {
  return Math.max(min, Math.min(max, val));
}

function getFabConfig() {
  const store = getStore();
  return store.fab || {};
}

export function renderFabVisual(el, fabCfg) {
  const themeKey = FAB_THEMES[fabCfg.theme] ? fabCfg.theme : 'astral';
  const theme = FAB_THEMES[themeKey];
  const size = clamp(Number(fabCfg.size) || 46, 36, 58);
  const opacity = clamp(Number(fabCfg.opacity) || 0.92, 0.35, 1);
  const shape = fabCfg.shape || 'circle';
  const iconType = fabCfg.iconType || 'book';

  el.classList.toggle('cv-fab-pill', shape === 'pill');
  el.style.height = `${size}px`;
  el.style.width = shape === 'pill' ? 'auto' : `${size}px`;
  el.style.borderRadius = shape === 'circle' ? '50%' : shape === 'rounded' ? '14px' : '999px';
  el.style.opacity = String(opacity);

  const bg =
    themeKey === 'custom'
      ? `linear-gradient(135deg, ${fabCfg.customColor || '#4f46e5'} 0%, #1e1b4b 140%)`
      : theme.bg;
  el.style.background = bg;
  el.style.borderColor = theme.border;
  el.style.color = theme.color;
  el.style.boxShadow = theme.shadow;
  el.style.backdropFilter = themeKey === 'glass' ? 'blur(10px)' : '';

  el.textContent = '';

  if (iconType === 'image' && fabCfg.customImage) {
    const img = document.createElement('img');
    img.src = fabCfg.customImage;
    img.alt = '档案库';
    img.className = 'cv-fab-img';
    img.draggable = false;
    el.appendChild(img);
    if (shape === 'pill' && fabCfg.labelText) {
      const sp = document.createElement('span');
      sp.className = 'cv-fab-text';
      sp.textContent = String(fabCfg.labelText).slice(0, 4);
      el.appendChild(sp);
    }
    return;
  }

  if (iconType === 'text') {
    const sp = document.createElement('span');
    sp.className = 'cv-fab-text';
    const txt = String(fabCfg.labelText || '档案').trim().slice(0, shape === 'pill' ? 5 : 2) || '档';
    sp.textContent = txt;
    sp.style.fontSize = txt.length >= 2 && shape !== 'pill' ? `${Math.round(size * 0.3)}px` : `${Math.round(size * 0.38)}px`;
    el.appendChild(sp);
    return;
  }

  const svgWrap = document.createElement('span');
  svgWrap.className = 'cv-fab-icon';
  const icoSize = Math.round(size * 0.48);
  svgWrap.style.width = `${icoSize}px`;
  svgWrap.style.height = `${icoSize}px`;
  svgWrap.innerHTML = FAB_ICON_SVGS[iconType] || FAB_ICON_SVGS.book;
  el.appendChild(svgWrap);

  if (shape === 'pill') {
    const sp = document.createElement('span');
    sp.className = 'cv-fab-text';
    sp.textContent = String(fabCfg.labelText || '档案库').trim().slice(0, 5) || '档案库';
    sp.style.fontSize = '12.5px';
    el.appendChild(sp);
  }
}

function scheduleAutoDock(el) {
  if (dockTimer) {
    clearTimeout(dockTimer);
    dockTimer = null;
  }
  el.classList.remove('cv-fab-docked-left', 'cv-fab-docked-right');
  const cfg = getFabConfig();
  if (!cfg.autoDockHalf) return;
  dockTimer = setTimeout(() => {
    const cur = getFabConfig();
    if (!cur.autoDockHalf || el.classList.contains('cv-fab-dragging')) return;
    el.classList.add(cur.side === 'left' ? 'cv-fab-docked-left' : 'cv-fab-docked-right');
  }, 3000);
}

function applyFabPosition(el, animate = false) {
  const cfg = getFabConfig();
  const vw = window.innerWidth || 390;
  const vh = window.innerHeight || 800;
  const rect = el.getBoundingClientRect();
  const w = rect.width || clamp(Number(cfg.size) || 46, 36, 58);
  const h = rect.height || clamp(Number(cfg.size) || 46, 36, 58);

  const ratio = clamp(Number(cfg.topRatio ?? 0.72), 0.06, 0.88);
  const top = clamp(Math.round(vh * ratio), 44, Math.max(44, vh - h - 52));
  const margin = 8;
  const left = cfg.side === 'left' ? margin : Math.max(margin, vw - w - margin);

  el.classList.toggle('cv-fab-snap', Boolean(animate));
  el.style.left = `${left}px`;
  el.style.top = `${top}px`;
  el.style.right = 'auto';
  el.style.bottom = 'auto';
}

export function applyFloatingButtonStyle() {
  const el = document.getElementById(FAB_ID);
  if (!el) return;
  const store = getStore();
  const visible = store.showFloatingButton !== false;
  const isDormant = store.pluginEnabled === false;
  el.style.display = visible ? 'flex' : 'none';
  el.classList.toggle('cv-fab-dormant', isDormant);
  el.title = isDormant
    ? '万界角色档案库（当前未绑定/休眠，点击可打开面板或一键绑定）'
    : '打开万界角色档案库（按住可拖动并吸附边缘）';
  if (!visible) return;
  renderFabVisual(el, store.fab || {});
  applyFabPosition(el, false);
  scheduleAutoDock(el);
}

export function mountFloatingButton(onOpen) {
  openCallback = onOpen;
  let fab = document.getElementById(FAB_ID);
  if (fab) {
    applyFloatingButtonStyle();
    return fab;
  }

  fab = document.createElement('button');
  fab.id = FAB_ID;
  fab.type = 'button';
  fab.className = 'cv-fab';
  fab.title = '打开万界角色档案库（按住可拖动并吸附边缘）';
  fab.setAttribute('aria-label', '打开万界角色档案库');
  document.body.appendChild(fab);

  let pointerId = null;
  let startX = 0;
  let startY = 0;
  let origLeft = 0;
  let origTop = 0;
  let dragged = false;

  fab.addEventListener('pointerdown', (ev) => {
    if (ev.button !== 0 && ev.pointerType === 'mouse') return;
    if (dockTimer) {
      clearTimeout(dockTimer);
      dockTimer = null;
    }
    fab.classList.remove('cv-fab-docked-left', 'cv-fab-docked-right', 'cv-fab-snap');
    pointerId = ev.pointerId;
    startX = ev.clientX;
    startY = ev.clientY;
    const rect = fab.getBoundingClientRect();
    origLeft = rect.left;
    origTop = rect.top;
    dragged = false;
    try {
      fab.setPointerCapture(pointerId);
    } catch (_) {}
  });

  fab.addEventListener('pointermove', (ev) => {
    if (pointerId === null || ev.pointerId !== pointerId) return;
    const dx = ev.clientX - startX;
    const dy = ev.clientY - startY;
    if (!dragged && Math.hypot(dx, dy) >= 6) {
      dragged = true;
      fab.classList.add('cv-fab-dragging');
    }
    if (!dragged) return;
    ev.preventDefault();
    const vw = window.innerWidth || 390;
    const vh = window.innerHeight || 800;
    const rect = fab.getBoundingClientRect();
    const nextLeft = clamp(origLeft + dx, 2, Math.max(2, vw - rect.width - 2));
    const nextTop = clamp(origTop + dy, 36, Math.max(36, vh - rect.height - 44));
    fab.style.left = `${Math.round(nextLeft)}px`;
    fab.style.top = `${Math.round(nextTop)}px`;
  });

  const finishDrag = (ev) => {
    if (pointerId === null || ev.pointerId !== pointerId) return;
    try {
      fab.releasePointerCapture(pointerId);
    } catch (_) {}
    pointerId = null;
    fab.classList.remove('cv-fab-dragging');

    if (!dragged) {
      scheduleAutoDock(fab);
      if (typeof openCallback === 'function') openCallback();
      return;
    }

    const store = getStore();
    const cfg = store.fab || {};
    const vw = window.innerWidth || 390;
    const vh = window.innerHeight || 800;
    const rect = fab.getBoundingClientRect();
    const centerX = rect.left + rect.width / 2;
    cfg.side = centerX < vw / 2 ? 'left' : 'right';
    cfg.topRatio = clamp(rect.top / Math.max(1, vh), 0.06, 0.88);
    store.fab = cfg;
    saveStore(store);

    if (cfg.edgeSnap !== false) {
      applyFabPosition(fab, true);
    }
    scheduleAutoDock(fab);
  };

  fab.addEventListener('pointerup', finishDrag);
  fab.addEventListener('pointercancel', finishDrag);
  fab.addEventListener('mouseenter', () => {
    fab.classList.remove('cv-fab-docked-left', 'cv-fab-docked-right');
  });
  fab.addEventListener('mouseleave', () => {
    if (pointerId === null) scheduleAutoDock(fab);
  });

  if (resizeHandler) window.removeEventListener('resize', resizeHandler);
  resizeHandler = () => {
    const el = document.getElementById(FAB_ID);
    if (el) applyFabPosition(el, false);
  };
  window.addEventListener('resize', resizeHandler);

  applyFloatingButtonStyle();
  return fab;
}

export function unmountFloatingButton() {
  if (dockTimer) {
    clearTimeout(dockTimer);
    dockTimer = null;
  }
  if (resizeHandler) {
    window.removeEventListener('resize', resizeHandler);
    resizeHandler = null;
  }
  document.getElementById(FAB_ID)?.remove();
}
