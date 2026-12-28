/**
 * UI helpers: safe escaping, toasts, progress ring SVG, colors, theme & exports.
 */

export const SUBJECT_COLORS = [
  '#4f46e5', // Indigo
  '#0ea5e9', // Sky
  '#10b981', // Emerald
  '#f59e0b', // Amber
  '#ef4444', // Red
  '#ec4899', // Pink
  '#8b5cf6', // Violet
  '#14b8a6', // Teal
  '#f97316', // Orange
  '#64748b', // Slate
];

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
 * Displays a transient toast message.
 */
export function showToast(message, type = 'info') {
  const el = document.getElementById('toast');
  if (!el) return;
  el.textContent = message;
  el.className = `toast ${type}`;
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => {
    el.classList.add('hidden');
  }, 3000);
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
 * Applies the selected theme ('system' | 'light' | 'dark') to <html>.
 */
export function applyTheme(theme) {
  const valid = ['system', 'light', 'dark'].includes(theme) ? theme : 'system';
  document.documentElement.setAttribute('data-theme', valid);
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
    records: state.records,
  };
  downloadTextFile(
    `attend75-backup-${new Date().toISOString().slice(0, 10)}.json`,
    JSON.stringify(payload, null, 2),
    'application/json;charset=utf-8'
  );
}
