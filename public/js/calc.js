/**
 * Pure attendance math & date helpers.
 * No DOM or browser globals required — safe to unit-test in Deno/Node.
 */

const EPS = 1e-9;
const WEEKDAYS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
const MONTHS = [
  'January', 'February', 'March', 'April', 'May', 'June',
  'July', 'August', 'September', 'October', 'November', 'December',
];
const MONTHS_SHORT = [
  'Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun',
  'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec',
];

function pad2(n) {
  return String(n).padStart(2, '0');
}

function parseISO(iso) {
  const [y, m, d] = String(iso).split('-').map(Number);
  return { y, m, d };
}

function toISO(date) {
  return `${date.getFullYear()}-${pad2(date.getMonth() + 1)}-${pad2(date.getDate())}`;
}

/**
 * Returns today's local date as 'YYYY-MM-DD'.
 */
export function todayISO() {
  return toISO(new Date());
}

/**
 * Shifts an ISO date string ('YYYY-MM-DD') by a signed number of calendar days.
 */
export function shiftDate(iso, days) {
  const { y, m, d } = parseISO(iso);
  const dt = new Date(y, m - 1, d + Number(days || 0));
  return toISO(dt);
}

/**
 * Formats an ISO date as a friendly label (e.g. "Today · Mon, Dec 28").
 */
export function formatDateLabel(iso) {
  if (!iso) return '';
  const { y, m, d } = parseISO(iso);
  const dt = new Date(y, m - 1, d);
  const today = todayISO();
  const base = `${WEEKDAYS[dt.getDay()]}, ${MONTHS_SHORT[dt.getMonth()]} ${dt.getDate()}`;

  if (iso === today) return `Today · ${base}`;
  if (iso === shiftDate(today, -1)) return `Yesterday · ${base}`;
  if (iso === shiftDate(today, 1)) return `Tomorrow · ${base}`;
  const currentYear = new Date().getFullYear();
  return dt.getFullYear() === currentYear ? base : `${base}, ${dt.getFullYear()}`;
}

/**
 * Formats a short month + year heading for the calendar view.
 * @param {number} year Full year (e.g. 2026)
 * @param {number} month 0-indexed month (0 = Jan, 11 = Dec)
 */
export function formatMonthTitle(year, month) {
  return `${MONTHS[month]} ${year}`;
}

/**
 * Returns the 7 ISO date strings (Sun..Sat) for the week containing `iso`.
 */
export function getWeekDates(iso) {
  const { y, m, d } = parseISO(iso);
  const dt = new Date(y, m - 1, d);
  const startOffset = -dt.getDay();
  const out = [];
  for (let i = 0; i < 7; i++) {
    out.push(shiftDate(iso, startOffset + i));
  }
  return out;
}

/**
 * Returns short weekday & day-of-month metadata for an ISO date.
 */
export function getDateParts(iso) {
  const { y, m, d } = parseISO(iso);
  const dt = new Date(y, m - 1, d);
  return {
    iso,
    year: y,
    month: m - 1,
    day: d,
    weekdayShort: WEEKDAYS[dt.getDay()],
    monthShort: MONTHS_SHORT[dt.getMonth()],
  };
}

/**
 * Builds a Sunday-first calendar grid of 35 or 42 cells for the given month.
 * @param {number} year Full year
 * @param {number} month 0-indexed month (0..11)
 */
export function getMonthGrid(year, month) {
  const first = new Date(year, month, 1);
  const startDay = first.getDay();
  const daysInMonth = new Date(year, month + 1, 0).getDate();
  const totalCells = startDay + daysInMonth > 35 ? 42 : 35;
  const today = todayISO();

  const cells = [];
  for (let i = 0; i < totalCells; i++) {
    const dt = new Date(year, month, 1 - startDay + i);
    const iso = toISO(dt);
    cells.push({
      iso,
      day: dt.getDate(),
      inMonth: dt.getMonth() === month && dt.getFullYear() === year,
      isToday: iso === today,
    });
  }
  return cells;
}

/**
 * Computes attendance status enum from class counts.
 * Returns: 'present' | 'absent' | 'cancelled' | 'mixed' | 'unmarked'
 */
export function computeStatus(present, absent, cancelled = 0) {
  const p = Math.max(0, Math.floor(Number(present) || 0));
  const a = Math.max(0, Math.floor(Number(absent) || 0));
  const c = Math.max(0, Math.floor(Number(cancelled) || 0));

  if (p + a + c === 0) return 'unmarked';
  if (p > 0 && a === 0 && c === 0) return 'present';
  if (a > 0 && p === 0 && c === 0) return 'absent';
  if (c > 0 && p === 0 && a === 0) return 'cancelled';
  return 'mixed';
}

/**
 * Calculates attendance percentage (0..100), or null when no counted classes exist.
 * Cancelled classes are intentionally excluded from the denominator.
 */
export function calcPercentage(present, absent) {
  const p = Math.max(0, Number(present) || 0);
  const a = Math.max(0, Number(absent) || 0);
  const total = p + a;
  if (total === 0) return null;
  return (p / total) * 100;
}

/**
 * Returns the day of week (0 = Sun .. 6 = Sat) for an ISO date string.
 */
export function getWeekday(iso) {
  const { y, m, d } = parseISO(iso);
  return new Date(y, m - 1, d).getDay();
}

/**
 * Computes criteria compliance & exact bunk/attend advice.
 *
 * Formulas:
 *   If P / (P+A) >= T/100:  canMiss    = floor((100*P - T*total) / T)
 *   If P / (P+A) <  T/100:  mustAttend = ceil((T*total - 100*P) / (100 - T))
 *
 * Handles T = 100 cleanly (Infinity classes needed once a single class is missed).
 */
export function calcCriteriaAdvice(present, absent, targetPct = 75) {
  const p = Math.max(0, Math.floor(Number(present) || 0));
  const a = Math.max(0, Math.floor(Number(absent) || 0));
  const rawTarget = Number(targetPct);
  const target = Number.isFinite(rawTarget) ? Math.min(100, Math.max(1, rawTarget)) : 75;
  const total = p + a;

  if (total === 0) {
    return {
      pct: null,
      meetsTarget: false,
      canMiss: 0,
      mustAttend: 0,
      status: 'neutral',
      message: 'No classes counted yet.',
    };
  }

  const pct = (p / total) * 100;
  const diff = 100 * p - target * total;
  const meetsTarget = diff >= -EPS;

  if (meetsTarget) {
    const canMiss = Math.max(0, Math.floor((diff + EPS) / target));
    if (canMiss === 0) {
      return {
        pct,
        meetsTarget: true,
        canMiss: 0,
        mustAttend: 0,
        status: 'warning',
        shortAdvice: `Don't miss next class`,
        message: `Right on ${target}% — don't miss the next class.`,
      };
    }
    return {
      pct,
      meetsTarget: true,
      canMiss,
      mustAttend: 0,
      status: 'safe',
      shortAdvice: `You can skip ${canMiss}`,
      message: `You can skip ${canMiss} more ${canMiss === 1 ? 'class' : 'classes'} and stay ≥ ${target}%.`,
    };
  }

  // Below target
  if (target >= 100 - EPS) {
    return {
      pct,
      meetsTarget: false,
      canMiss: 0,
      mustAttend: Infinity,
      status: 'risk',
      shortAdvice: `Can't reach 100%`,
      message: "Can't reach 100% after missing a class.",
    };
  }

  const mustAttend = Math.max(1, Math.ceil((-diff - EPS) / (100 - target)));
  return {
    pct,
    meetsTarget: false,
    canMiss: 0,
    mustAttend,
    status: 'risk',
    shortAdvice: `Attend the next ${mustAttend}`,
    message: `Attend the next ${mustAttend} ${mustAttend === 1 ? 'class' : 'classes'} to reach ${target}%.`,
  };
}

/**
 * Summarizes all records belonging to a single subject.
 */
export function summarizeSubject(subject, records) {
  let present = 0;
  let absent = 0;
  let cancelled = 0;
  const target = Number(subject?.target) || 75;

  for (const r of records || []) {
    if (r.subjectId !== subject.id) continue;
    present += Math.max(0, Number(r.presentCount) || 0);
    absent += Math.max(0, Number(r.absentCount) || 0);
    cancelled += Math.max(0, Number(r.cancelledCount) || 0);
  }

  const advice = calcCriteriaAdvice(present, absent, target);
  return {
    subjectId: subject.id,
    present,
    absent,
    cancelled,
    total: present + absent,
    target,
    ...advice,
  };
}

/**
 * Summarizes overall attendance across all active subjects.
 */
export function summarizeOverall(subjects, records, defaultTarget = 75) {
  const activeIds = new Set(
    (subjects || []).filter((s) => !s.archived).map((s) => s.id)
  );
  let present = 0;
  let absent = 0;
  let cancelled = 0;

  for (const r of records || []) {
    if (activeIds.size > 0 && !activeIds.has(r.subjectId)) continue;
    if (subjects && subjects.length > 0 && !activeIds.has(r.subjectId)) continue;
    present += Math.max(0, Number(r.presentCount) || 0);
    absent += Math.max(0, Number(r.absentCount) || 0);
    cancelled += Math.max(0, Number(r.cancelledCount) || 0);
  }

  const target = Number(defaultTarget) || 75;
  const advice = calcCriteriaAdvice(present, absent, target);
  return {
    present,
    absent,
    cancelled,
    total: present + absent,
    target,
    ...advice,
  };
}

/**
 * Summarizes all records for a single ISO date.
 */
export function summarizeDate(iso, records, target = 75) {
  let present = 0;
  let absent = 0;
  let cancelled = 0;
  let recordCount = 0;

  for (const r of records || []) {
    if (r.date !== iso) continue;
    recordCount += 1;
    present += Math.max(0, Number(r.presentCount) || 0);
    absent += Math.max(0, Number(r.absentCount) || 0);
    cancelled += Math.max(0, Number(r.cancelledCount) || 0);
  }

  const advice = calcCriteriaAdvice(present, absent, target);
  return {
    date: iso,
    present,
    absent,
    cancelled,
    total: present + absent,
    recordCount,
    dayStatus: computeStatus(present, absent, cancelled),
    target: Number(target) || 75,
    ...advice,
  };
}
