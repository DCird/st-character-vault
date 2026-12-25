const MAX_LOGS = 200;
const logs = [];
const listeners = new Set();

function nowClock() {
  const d = new Date();
  const pad = (n) => String(n).padStart(2, '0');
  return `${pad(d.getHours())}:${pad(d.getMinutes())}:${pad(d.getSeconds())}`;
}

export function addLog(level, action, detail = '') {
  const entry = {
    id: Date.now() + '_' + Math.random().toString(36).slice(2, 6),
    time: nowClock(),
    level: level || 'info', // 'info' | 'pending' | 'success' | 'error'
    action: String(action || '操作'),
    detail: String(detail || '')
  };
  logs.unshift(entry);
  if (logs.length > MAX_LOGS) logs.length = MAX_LOGS;
  for (const fn of listeners) {
    try {
      fn(entry);
    } catch (_) {}
  }
  return entry;
}

export function getLogs() {
  return logs.slice();
}

export function clearLogs() {
  logs.length = 0;
  for (const fn of listeners) {
    try {
      fn(null);
    } catch (_) {}
  }
}

export function subscribeLogs(fn) {
  listeners.add(fn);
  return () => listeners.delete(fn);
}

export function formatLogsText() {
  return logs
    .map((l) => `[${l.time}] [${l.level.toUpperCase()}] ${l.action}${l.detail ? ' — ' + l.detail : ''}`)
    .join('\n');
}
