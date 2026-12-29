/**
 * UI helpers: safe escaping, toasts, progress ring SVG, colors, themes & exports.
 */

export const SUBJECT_COLORS = [
  '#4f46e5', // Indigo
  '#6366f1', // Periwinkle
  '#0ea5e9', // Sky
  '#06b6d4', // Cyan
  '#14b8a6', // Teal
  '#10b981', // Emerald
  '#22c55e', // Green
  '#84cc16', // Lime
  '#f59e0b', // Amber
  '#f97316', // Orange
  '#ef4444', // Red
  '#f43f5e', // Rose
  '#ec4899', // Pink
  '#d946ef', // Fuchsia
  '#8b5cf6', // Violet
  '#64748b', // Slate
];

export const APP_THEMES = [
  { id: 'system', label: 'Auto', base: 'system', bg: 'linear-gradient(135deg,#f4f6fb 50%,#0b1020 50%)', accent: '#4f46e5' },
  { id: 'light', label: 'Light', base: 'light', bg: '#f4f6fb', accent: '#4f46e5' },
  { id: 'dark', label: 'Midnight', base: 'dark', bg: '#0b1020', accent: '#6366f1' },
  { id: 'amoled', label: 'AMOLED', base: 'dark', bg: '#000000', accent: '#818cf8' },
  { id: 'ocean', label: 'Ocean', base: 'dark', bg: '#061a26', accent: '#06b6d4' },
  { id: 'forest', label: 'Forest', base: 'dark', bg: '#071c15', accent: '#10b981' },
  { id: 'sunset', label: 'Sunset', base: 'light', bg: '#fff7ed', accent: '#ea580c' },
  { id: 'sakura', label: 'Sakura', base: 'light', bg: '#fdf2f8', accent: '#db2777' },
];

const THEME_STORAGE_KEY = 'attend75_theme';
const VALID_THEME_IDS = APP_THEMES.map((t) => t.id);

const RING_RADIUS = 50;
const RING_CIRCUMFERENCE = 2 * Math.PI * RING_RADIUS;

let toastTimer = null;

/**
 * Escapes untrusted text for safe insertion into HTML.
 */
export function esc(value) {
  return String(value ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

/**
 * Formats a percentage number (or null) cleanly for display.
 */
export function formatPct(pct, decimals = 1) {
  if (pct === null || pct === undefined || !Number.isFinite(pct)) return '—';
  const rounded = Math.round(pct * 10 ** decimals) / 10 ** decimals;
  return Number.isInteger(rounded) ? `${rounded}%` : `${rounded.toFixed(decimals)}%`;
}

/**
 * Displays a transient toast message with an optional interactive action (e.g. Undo).
 */
export function showToast(message, type = 'info', action = null) {
  const el = document.getElementById('toast');
  if (!el) return;
  el.innerHTML = '';

  const span = document.createElement('span');
  span.className = 'toast-msg';
  span.textContent = message;
  el.appendChild(span);

  if (action && action.label && typeof action.onClick === 'function') {
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'toast-action';
    btn.textContent = action.label;
    btn.addEventListener('click', async () => {
      clearTimeout(toastTimer);
      el.classList.add('hidden');
      await action.onClick();
    });
    el.appendChild(btn);
  }

  el.className = `toast ${type}`;
  clearTimeout(toastTimer);
  const duration = action?.duration || (action ? 6500 : 2600);
  toastTimer = setTimeout(() => {
    el.classList.add('hidden');
  }, duration);
}

/**
 * Updates an SVG progress ring circle (r=50).
 */
export function updateProgressRing(circleEl, pct, status = 'neutral') {
  if (!circleEl) return;
  const clamped = pct === null || !Number.isFinite(pct) ? 0 : Math.min(100, Math.max(0, pct));
  const offset = RING_CIRCUMFERENCE * (1 - clamped / 100);
  circleEl.style.strokeDasharray = `${RING_CIRCUMFERENCE}`;
  circleEl.style.strokeDashoffset = `${offset}`;
  circleEl.classList.remove('safe', 'warning', 'risk', 'neutral');
  circleEl.classList.add(status);
}

/**
 * Reads the saved visual theme ID from localStorage (falling back to provided fallback).
 */
export function getSavedTheme(fallback = 'system') {
  try {
    const stored = localStorage.getItem(THEME_STORAGE_KEY);
    if (stored && VALID_THEME_IDS.includes(stored)) return stored;
  } catch {
    // ignore storage errors
  }
  return VALID_THEME_IDS.includes(fallback) ? fallback : 'system';
}

/**
 * Returns the Firestore-compatible base theme ('system' | 'light' | 'dark').
 */
export function getBaseTheme(themeId) {
  const found = APP_THEMES.find((t) => t.id === themeId);
  return found ? found.base : 'system';
}

/**
 * Applies the selected visual theme to <html> and persists it locally.
 */
export function applyTheme(theme, persist = false) {
  const valid = VALID_THEME_IDS.includes(theme) ? theme : 'system';
  document.documentElement.setAttribute('data-theme', valid);
  if (persist) {
    try {
      localStorage.setItem(THEME_STORAGE_KEY, valid);
    } catch {
      // ignore storage errors
    }
  }
  return valid;
}

/**
 * Triggers a browser download of text content.
 */
export function downloadTextFile(filename, content, mimeType = 'text/plain;charset=utf-8') {
  const blob = new Blob([content], { type: mimeType });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

function csvCell(val) {
  const str = String(val ?? '');
  if (/[",\n\r]/.test(str)) {
    return `"${str.replace(/"/g, '""')}"`;
  }
  return str;
}

/**
 * Exports all attendance records as CSV.
 */
export function exportRecordsCSV(subjects, records) {
  const byId = new Map((subjects || []).map((s) => [s.id, s]));
  const sorted = [...(records || [])].sort((a, b) => {
    if (a.date !== b.date) return a.date.localeCompare(b.date);
    return (byId.get(a.subjectId)?.name || '').localeCompare(byId.get(b.subjectId)?.name || '');
  });

  const rows = [
    ['Date', 'Subject', 'Code', 'Status', 'Present', 'Absent', 'Cancelled', 'Note'],
    ...sorted.map((r) => {
      const sub = byId.get(r.subjectId);
      return [
        r.date,
        sub?.name || r.subjectId,
        sub?.code || '',
        r.status,
        r.presentCount,
        r.absentCount,
        r.cancelledCount,
        r.note || '',
      ];
    }),
  ];

  const csv = rows.map((row) => row.map(csvCell).join(',')).join('\r\n');
  downloadTextFile(`attend75-attendance-${new Date().toISOString().slice(0, 10)}.csv`, csv, 'text/csv;charset=utf-8');
}

/**
 * Exports the full account backup as JSON.
 */
export function exportBackupJSON(state) {
  const payload = {
    app: 'Attend75',
    exportedAt: new Date().toISOString(),
    mode: state.mode,
    profile: state.user,
    subjects: state.subjects,
    timetable: state.timetable || {},
    records: state.records,
  };
  downloadTextFile(
    `attend75-backup-${new Date().toISOString().slice(0, 10)}.json`,
    JSON.stringify(payload, null, 2),
    'application/json;charset=utf-8'
  );
}
