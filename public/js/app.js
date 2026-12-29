/**
 * Attend75 SPA Controller.
 * Wires all views, dialogs, date navigation, theme switching, exports, and SW.
 */
import {
  formatDateLabel,
  formatMonthTitle,
  getDateParts,
  getMonthGrid,
  getWeekDates,
  getWeekday,
  shiftDate,
  summarizeDate,
  summarizeOverall,
  summarizeSubject,
  todayISO,
} from './calc.js?v=3';
import {
  addSubject,
  bulkSetDateStatus,
  clearDateRecords,
  deleteAllUserData,
  deleteRecord,
  deleteSubject,
  enterDemoMode,
  getState,
  importBackupJSON,
  initStore,
  restoreDateRecords,
  saveRecord,
  saveSettings,
  saveTimetableDay,
  signInGoogle,
  signOut,
  subscribe,
  updateSubject,
} from './store.js?v=3';
import {
  APP_THEMES,
  SUBJECT_COLORS,
  applyTheme,
  esc,
  exportBackupJSON,
  exportRecordsCSV,
  formatPct,
  getBaseTheme,
  getSavedTheme,
  showToast,
  updateProgressRing,
} from './ui.js?v=3';

// Local UI state
const ui = {
  view: 'today',
  selectedDate: todayISO(),
  calYear: new Date().getFullYear(),
  calMonth: new Date().getMonth(),
  selectedColor: SUBJECT_COLORS[0],
  pendingTheme: 'system',
  showAllSubjects: false,
  ttDay: new Date().getDay(),
  ttDraftIds: new Set(),
};

const WEEKDAY_LABELS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
const WEEKDAY_FULL = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];

const $ = (id) => document.getElementById(id);

// ---------------------------------------------------------------------------
// Helpers
// ---------------------------------------------------------------------------

function getRecord(date, subjectId) {
  const { records } = getState();
  return records.find((r) => r.date === date && r.subjectId === subjectId) || null;
}

function activeSubjects() {
  return getState().subjects.filter((s) => !s.archived);
}

function badgeLabel(status, meetsTarget) {
  if (status === 'neutral') return 'No classes';
  if (status === 'safe') return 'Above target';
  if (status === 'warning') return 'On target';
  return meetsTarget ? 'On target' : 'Below target';
}

function statusPillText(record) {
  if (!record) return 'Unmarked';
  const parts = [];
  if (record.presentCount > 0) parts.push(`${record.presentCount}P`);
  if (record.absentCount > 0) parts.push(`${record.absentCount}A`);
  if (record.cancelledCount > 0) parts.push(`${record.cancelledCount}C`);
  if (!parts.length) return 'Note';
  return parts.join(' · ');
}

function openDialog(id) {
  const dlg = $(id);
  if (dlg && typeof dlg.showModal === 'function' && !dlg.open) {
    dlg.showModal();
  }
}

function closeDialog(id) {
  const dlg = $(id);
  if (dlg && dlg.open) {
    dlg.close();
  }
}

function switchView(viewName) {
  ui.view = viewName;
  document.querySelectorAll('.view').forEach((v) => {
    v.classList.toggle('active', v.id === `view-${viewName}`);
  });
  document.querySelectorAll('.nav-item, .bnav-item').forEach((btn) => {
    btn.classList.toggle('active', btn.dataset.view === viewName);
  });
  renderCurrentView();
}

function setSelectedDate(iso, syncCalendar = true) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(iso)) return;
  ui.selectedDate = iso;
  if (syncCalendar) {
    const { year, month } = getDateParts(iso);
    ui.calYear = year;
    ui.calMonth = month;
  }
  renderAll();
}

// ---------------------------------------------------------------------------
// Rendering
// ---------------------------------------------------------------------------

function renderShell(state) {
  const loading = $('loading-screen');
  const authView = $('auth-view');
  const appShell = $('app-shell');

  if (!state.ready) {
    loading.classList.remove('hidden');
    authView.classList.add('hidden');
    appShell.classList.add('hidden');
    return;
  }

  loading.classList.add('hidden');

  if (!state.mode || !state.user) {
    authView.classList.remove('hidden');
    appShell.classList.add('hidden');
    $('btn-google-signin').classList.toggle('hidden', !state.configured);
    return;
  }

  authView.classList.add('hidden');
  appShell.classList.remove('hidden');

  const isDemo = state.mode === 'demo';
  const avatar = state.user.photoURL || '/icon.svg?v=3';
  const name = state.user.displayName || 'Student';
  const email = state.user.email || (isDemo ? 'Local preview' : 'Manage account');

  const badgeText = isDemo
    ? 'Demo Mode (Local)'
    : state.syncStatus === 'error'
    ? 'Sync error'
    : state.syncStatus === 'syncing'
    ? 'Syncing…'
    : 'Cloud Synced';
  const sidebarBadge = $('sidebar-mode-badge');
  sidebarBadge.textContent = badgeText;
  sidebarBadge.classList.toggle('sync-error', !isDemo && state.syncStatus === 'error');
  $('mobile-mode-pill').classList.toggle('hidden', !isDemo);
  $('demo-banner').classList.toggle('hidden', !isDemo);

  $('user-avatar-desktop').src = avatar;
  $('user-avatar-mobile').src = avatar;
  $('user-name-desktop').textContent = name;
  $('user-email-desktop').textContent = email;

  applyTheme(getSavedTheme(state.user.theme || 'system'));
}

function renderOverallHero(state) {
  const defaultTarget = state.user?.defaultTarget || 75;
  const overall = summarizeOverall(state.subjects, state.records, defaultTarget);

  $('overall-pct').textContent = overall.pct === null ? '—' : `${Math.round(overall.pct)}%`;
  $('overall-target-text').textContent = `${overall.target}%`;
  $('overall-present').textContent = overall.present;
  $('overall-absent').textContent = overall.absent;
  $('overall-total').textContent = overall.total;

  const badge = $('overall-badge');
  badge.textContent = badgeLabel(overall.status, overall.meetsTarget);
  badge.className = `status-badge ${overall.status}`;

  $('overall-advice').textContent =
    overall.total === 0
      ? `Add subjects and mark your attendance to track your ${overall.target}% goal.`
      : overall.message;

  updateProgressRing($('overall-ring-bar'), overall.pct, overall.status);
}

function renderWeekStrip(state) {
  const strip = $('week-strip');
  const today = todayISO();
  const target = state.user?.defaultTarget || 75;
  const week = getWeekDates(ui.selectedDate);

  strip.innerHTML = week
    .map((iso) => {
      const parts = getDateParts(iso);
      const sum = summarizeDate(iso, state.records, target);
      const isSelected = iso === ui.selectedDate;
      const isToday = iso === today;

      let dotClass = '';
      if (sum.total > 0) dotClass = sum.meetsTarget ? 'dot-safe' : 'dot-risk';
      else if (sum.cancelled > 0) dotClass = 'dot-cancelled';

      return `
        <button type="button"
          class="week-day ${isSelected ? 'active' : ''} ${isToday ? 'is-today' : ''}"
          data-pick-date="${iso}"
          role="tab"
          aria-selected="${isSelected}">
          <span class="wd-name">${parts.weekdayShort}</span>
          <span class="wd-num">${parts.day}</span>
          <span class="wd-dot ${dotClass}"></span>
        </button>
      `;
    })
    .join('');
}

function renderTodayView(state) {
  const target = state.user?.defaultTarget || 75;
  $('selected-date-label').textContent = formatDateLabel(ui.selectedDate);
  $('input-date-picker').value = ui.selectedDate;

  renderOverallHero(state);
  renderWeekStrip(state);

  // Day summary card
  const day = summarizeDate(ui.selectedDate, state.records, target);
  $('day-pct-value').textContent = day.pct === null ? '—' : formatPct(day.pct, 0);
  const dayBadge = $('day-criteria-badge');
  if (day.total === 0) {
    dayBadge.textContent = day.cancelled > 0 ? 'No class' : 'Not marked';
    dayBadge.className = 'status-badge neutral';
    $('day-summary-detail').textContent =
      day.cancelled > 0
        ? `${day.cancelled} cancelled / off on this date`
        : 'No classes marked for this date';
  } else {
    dayBadge.textContent = day.meetsTarget ? `≥ ${day.target}% Met` : `< ${day.target}% Below`;
    dayBadge.className = `status-badge ${day.meetsTarget ? 'safe' : 'risk'}`;
    $('day-summary-detail').textContent =
      `${day.present} present · ${day.absent} absent` +
      (day.cancelled > 0 ? ` · ${day.cancelled} off` : '');
  }

  const allActive = activeSubjects();
  const weekday = getWeekday(ui.selectedDate);
  const scheduledIds = (state.timetable && Array.isArray(state.timetable[String(weekday)]))
    ? state.timetable[String(weekday)]
    : [];
  const hasScheduleForDay = scheduledIds.length > 0;
  const scheduledSet = new Set(scheduledIds);
  const subjects =
    hasScheduleForDay && !ui.showAllSubjects
      ? allActive.filter((s) => scheduledSet.has(s.id))
      : allActive;

  // Timetable filter notice bar
  const ttBar = $('timetable-bar');
  if (allActive.length > 0 && hasScheduleForDay) {
    ttBar.classList.remove('hidden');
    $('timetable-bar-text').textContent = ui.showAllSubjects
      ? `Showing all ${allActive.length} subjects`
      : `${WEEKDAY_FULL[weekday]} timetable (${subjects.length} ${subjects.length === 1 ? 'class' : 'classes'})`;
    $('btn-toggle-all-subjects').textContent = ui.showAllSubjects ? 'Scheduled only' : 'Show all';
  } else {
    ttBar.classList.add('hidden');
  }

  $('quick-actions-row').classList.toggle('hidden', subjects.length === 0);

  const list = $('today-subjects-list');
  if (allActive.length === 0) {
    list.innerHTML = `
      <div class="empty-state">
        <h3>No subjects yet</h3>
        <p>Add your first subject to start marking daily attendance and tracking your ${target}% goal.</p>
        <button type="button" class="btn btn-primary" data-action="open-add-subject">+ Add Subject</button>
      </div>
    `;
    return;
  }

  if (subjects.length === 0) {
    list.innerHTML = `
      <div class="empty-state">
        <h3>No classes scheduled</h3>
        <p>None of your active subjects are on ${WEEKDAY_FULL[weekday]}'s timetable.</p>
        <button type="button" class="btn btn-secondary" data-action="show-all-today">Show all subjects</button>
      </div>
    `;
    return;
  }

  list.innerHTML = subjects
    .map((sub) => {
      const rec = getRecord(ui.selectedDate, sub.id);
      const sum = summarizeSubject(sub, state.records);
      const pCount = rec ? rec.presentCount : 0;
      const aCount = rec ? rec.absentCount : 0;
      const cCount = rec ? rec.cancelledCount : 0;
      const pActive = pCount > 0;
      const aActive = aCount > 0;
      const cActive = cCount > 0;
      const countBadge =
        rec && (pCount + aCount + cCount > 0 || rec.note)
          ? `<span class="record-chip">${esc(statusPillText(rec))}</span>`
          : '';
      const keyAnswer = sum.total === 0 ? 'No classes counted yet' : sum.shortAdvice;

      return `
        <article class="subject-card" style="--sub-color: ${esc(sub.color)}">
          <div class="subject-card-head">
            <div class="subject-title-wrap">
              <span class="color-dot" style="background: ${esc(sub.color)}"></span>
              <div>
                <h3 class="subject-name">${esc(sub.name)}</h3>
                <div class="subject-meta">
                  ${sub.code ? `<span>${esc(sub.code)}</span> · ` : ''}
                  <span>${sum.present}/${sum.total}</span>
                  ${countBadge}
                </div>
              </div>
            </div>
            <div class="subject-pct ${sum.status}">${sum.pct === null ? '—' : formatPct(sum.pct, 0)}</div>
          </div>

          <div class="subject-key-answer ${sum.status}">${esc(keyAnswer)}</div>

          <div class="mini-progress">
            <div class="mini-progress-bar ${sum.status}" style="width: ${sum.pct === null ? 0 : Math.min(100, sum.pct)}%"></div>
          </div>

          <div class="mark-row">
            <button type="button" class="mark-btn mark-present ${pActive ? 'active' : ''}" data-mark="present" data-subject-id="${esc(sub.id)}" title="Tap to add +1 Present (stack multiple)">Present${pCount > 0 ? ` · ${pCount}` : ''}</button>
            <button type="button" class="mark-btn mark-absent ${aActive ? 'active' : ''}" data-mark="absent" data-subject-id="${esc(sub.id)}" title="Tap to add +1 Absent (stack multiple)">Absent${aCount > 0 ? ` · ${aCount}` : ''}</button>
            <button type="button" class="mark-btn mark-cancelled ${cActive ? 'active' : ''}" data-mark="cancelled" data-subject-id="${esc(sub.id)}" title="Tap to add +1 Cancelled/Off">Off${cCount > 0 ? ` · ${cCount}` : ''}</button>
            <button type="button" class="mark-more-btn" data-action="edit-record" data-subject-id="${esc(sub.id)}" title="Subtract, clear, or add note" aria-label="Edit counts for ${esc(sub.name)}">⋯</button>
          </div>
          ${rec?.note ? `<div class="record-note">Note: ${esc(rec.note)}</div>` : ''}
        </article>
      `;
    })
    .join('');
}

function renderCalendarView(state) {
  const target = state.user?.defaultTarget || 75;
  $('cal-month-title').textContent = formatMonthTitle(ui.calYear, ui.calMonth);

  const cells = getMonthGrid(ui.calYear, ui.calMonth);
  $('cal-grid').innerHTML = cells
    .map((cell) => {
      const sum = summarizeDate(cell.iso, state.records, target);
      const isSelected = cell.iso === ui.selectedDate;
      let statusClass = '';
      if (sum.total > 0) statusClass = sum.meetsTarget ? 'cal-safe' : 'cal-risk';
      else if (sum.cancelled > 0) statusClass = 'cal-cancelled';

      return `
        <button type="button"
          class="cal-cell ${cell.inMonth ? '' : 'out-month'} ${cell.isToday ? 'is-today' : ''} ${isSelected ? 'selected' : ''} ${statusClass}"
          data-cal-date="${cell.iso}">
          <span class="cal-day-num">${cell.day}</span>
          ${sum.total > 0 || sum.cancelled > 0 ? '<span class="cal-dot"></span>' : ''}
        </button>
      `;
    })
    .join('');

  // Selected date detail panel
  const byId = new Map(state.subjects.map((s) => [s.id, s]));
  const dayRecords = state.records.filter((r) => r.date === ui.selectedDate);
  const sum = summarizeDate(ui.selectedDate, state.records, target);

  $('cal-selected-date-title').textContent = formatDateLabel(ui.selectedDate);
  $('cal-selected-date-sub').textContent =
    sum.total > 0
      ? `${sum.present}/${sum.total} present (${formatPct(sum.pct, 0)})`
      : dayRecords.length > 0
      ? `${sum.cancelled} cancelled / off`
      : 'No classes recorded';

  const recList = $('cal-selected-records');
  if (dayRecords.length === 0) {
    recList.innerHTML = `<p class="muted">Nothing marked on this date yet. Tap "Edit Date" to add attendance.</p>`;
  } else {
    recList.innerHTML = dayRecords
      .map((r) => {
        const sub = byId.get(r.subjectId);
        return `
          <div class="cal-record-item">
            <div class="cal-rec-left">
              <span class="color-dot" style="background: ${esc(sub?.color || '#64748b')}"></span>
              <div>
                <div class="cal-rec-name">${esc(sub?.name || 'Subject')}</div>
                ${r.note ? `<div class="muted">${esc(r.note)}</div>` : ''}
              </div>
            </div>
            <span class="status-badge ${r.status === 'present' ? 'safe' : r.status === 'absent' ? 'risk' : 'neutral'}">
              ${esc(statusPillText(r))}
            </span>
          </div>
        `;
      })
      .join('');
  }
}

function renderSubjectsView(state) {
  const list = $('subjects-manage-list');
  const subjects = state.subjects;

  if (subjects.length === 0) {
    list.innerHTML = `
      <div class="empty-state">
        <h3>No subjects added yet</h3>
        <p>Create your subjects to customize colors and individual attendance targets.</p>
        <button type="button" class="btn btn-primary" data-action="open-add-subject">+ Add Subject</button>
      </div>
    `;
    return;
  }

  list.innerHTML = subjects
    .map((sub) => {
      const sum = summarizeSubject(sub, state.records);
      return `
        <article class="subject-card" style="--sub-color: ${esc(sub.color)}">
          <div class="subject-card-head">
            <div class="subject-title-wrap">
              <span class="color-dot" style="background: ${esc(sub.color)}"></span>
              <div>
                <h3 class="subject-name">${esc(sub.name)}</h3>
                <div class="subject-meta">
                  ${sub.code ? `<span>${esc(sub.code)}</span> · ` : ''}
                  <span>Target ${sum.target}%</span>
                </div>
              </div>
            </div>
            <div class="subject-pct ${sum.status}">${sum.pct === null ? '—' : formatPct(sum.pct)}</div>
          </div>

          <div class="mini-progress">
            <div class="mini-progress-bar ${sum.status}" style="width: ${sum.pct === null ? 0 : Math.min(100, sum.pct)}%"></div>
          </div>

          <div class="subject-manage-stats">
            <span><strong>${sum.present}</strong> Present</span>
            <span><strong>${sum.absent}</strong> Absent</span>
            <span><strong>${sum.cancelled}</strong> Off</span>
            <button type="button" class="btn btn-secondary btn-sm" data-action="edit-subject" data-subject-id="${esc(sub.id)}">Edit</button>
          </div>
        </article>
      `;
    })
    .join('');
}

function renderStatsView(state) {
  const defaultTarget = state.user?.defaultTarget || 75;
  const overall = summarizeOverall(state.subjects, state.records, defaultTarget);
  const subjects = activeSubjects();
  const summaries = subjects.map((s) => ({ sub: s, sum: summarizeSubject(s, state.records) }));
  const meetingCount = summaries.filter((x) => x.sum.total > 0 && x.sum.meetsTarget).length;
  const countedCount = summaries.filter((x) => x.sum.total > 0).length;

  $('stats-kpis').innerHTML = `
    <div class="kpi-card">
      <div class="kpi-label">Overall</div>
      <div class="kpi-value ${overall.status}">${overall.pct === null ? '—' : formatPct(overall.pct)}</div>
      <div class="kpi-sub">Target ${overall.target}%</div>
    </div>
    <div class="kpi-card">
      <div class="kpi-label">Present</div>
      <div class="kpi-value txt-present">${overall.present}</div>
      <div class="kpi-sub">of ${overall.total} counted</div>
    </div>
    <div class="kpi-card">
      <div class="kpi-label">Absent</div>
      <div class="kpi-value txt-absent">${overall.absent}</div>
      <div class="kpi-sub">${overall.cancelled} cancelled</div>
    </div>
    <div class="kpi-card">
      <div class="kpi-label">Subjects Met</div>
      <div class="kpi-value">${countedCount === 0 ? '—' : `${meetingCount}/${countedCount}`}</div>
      <div class="kpi-sub">at or above target</div>
    </div>
  `;

  const barsEl = $('stats-subject-bars');
  if (summaries.length === 0) {
    barsEl.innerHTML = `<p class="muted">Add subjects to see your criteria breakdown.</p>`;
  } else {
    barsEl.innerHTML = summaries
      .map(({ sub, sum }) => {
        const width = sum.pct === null ? 0 : Math.min(100, sum.pct);
        return `
          <div class="bar-row">
            <div class="bar-head">
              <span class="bar-name"><span class="color-dot" style="background: ${esc(sub.color)}"></span>${esc(sub.name)}</span>
              <span class="bar-pct ${sum.status}">${sum.pct === null ? '—' : formatPct(sum.pct)} <small>(${sum.present}/${sum.total})</small></span>
            </div>
            <div class="bar-track">
              <div class="bar-fill ${sum.status}" style="width: ${width}%"></div>
              <span class="bar-target-line" style="left: ${Math.min(100, sum.target)}%" title="Target ${sum.target}%"></span>
            </div>
            <div class="bar-advice muted">${esc(sum.message)}</div>
          </div>
        `;
      })
      .join('');
  }

  const recentEl = $('stats-recent-list');
  const byId = new Map(state.subjects.map((s) => [s.id, s]));
  const recent = [...state.records]
    .sort((a, b) => b.date.localeCompare(a.date))
    .slice(0, 15);

  if (recent.length === 0) {
    recentEl.innerHTML = `<p class="muted">No attendance records yet.</p>`;
  } else {
    recentEl.innerHTML = recent
      .map((r) => {
        const sub = byId.get(r.subjectId);
        return `
          <div class="history-item">
            <div>
              <div class="history-name">${esc(sub?.name || 'Subject')}</div>
              <div class="muted">${esc(formatDateLabel(r.date))}${r.note ? ` · ${esc(r.note)}` : ''}</div>
            </div>
            <span class="status-badge ${r.status === 'present' ? 'safe' : r.status === 'absent' ? 'risk' : 'neutral'}">
              ${esc(statusPillText(r))}
            </span>
          </div>
        `;
      })
      .join('');
  }
}

function renderCurrentView() {
  const state = getState();
  if (!state.mode) return;
  if (ui.view === 'today') renderTodayView(state);
  else if (ui.view === 'calendar') renderCalendarView(state);
  else if (ui.view === 'subjects') renderSubjectsView(state);
  else if (ui.view === 'stats') renderStatsView(state);
}

function renderAll() {
  const state = getState();
  renderShell(state);
  if (state.mode) renderCurrentView();
}

// ---------------------------------------------------------------------------
// Dialog Openers
// ---------------------------------------------------------------------------

function renderColorSwatches() {
  $('color-swatches').innerHTML = SUBJECT_COLORS.map(
    (hex) => `
      <button type="button"
        class="color-swatch ${hex.toLowerCase() === (ui.selectedColor || '').toLowerCase() ? 'active' : ''}"
        style="background: ${hex}"
        data-color="${hex}"
        role="radio"
        aria-checked="${hex.toLowerCase() === (ui.selectedColor || '').toLowerCase()}"
        aria-label="Color ${hex}">
      </button>
    `
  ).join('');
  const picker = $('subject-custom-color');
  if (picker && /^#[0-9a-f]{6}$/i.test(ui.selectedColor || '')) {
    picker.value = ui.selectedColor;
  }
}

function renderThemePicker() {
  const el = $('theme-segmented');
  if (!el) return;
  el.innerHTML = APP_THEMES.map(
    (t) => `
      <button type="button"
        class="theme-card ${t.id === ui.pendingTheme ? 'active' : ''}"
        data-theme-val="${t.id}"
        role="radio"
        aria-checked="${t.id === ui.pendingTheme}">
        <span class="theme-preview" style="background: ${t.bg};">
          <i class="theme-dot" style="background: ${t.accent};"></i>
        </span>
        <span class="theme-label">${esc(t.label)}</span>
      </button>
    `
  ).join('');
}

function openSubjectDialog(subjectId = null) {
  const state = getState();
  const editing = subjectId ? state.subjects.find((s) => s.id === subjectId) : null;

  $('dialog-subject-title').textContent = editing ? 'Edit Subject' : 'Add Subject';
  $('subject-edit-id').value = editing ? editing.id : '';
  $('subject-name').value = editing ? editing.name : '';
  $('subject-code').value = editing ? editing.code || '' : '';
  $('subject-target').value = editing ? editing.target : state.user?.defaultTarget || 75;
  ui.selectedColor = editing
    ? editing.color
    : SUBJECT_COLORS[state.subjects.length % SUBJECT_COLORS.length];
  $('btn-delete-subject').classList.toggle('hidden', !editing);
  renderColorSwatches();
  openDialog('dialog-subject');
}

function openRecordDialog(subjectId, date = ui.selectedDate) {
  const state = getState();
  const sub = state.subjects.find((s) => s.id === subjectId);
  if (!sub) return;
  const rec = getRecord(date, subjectId);

  $('dialog-record-title').textContent = sub.name;
  $('dialog-record-sub').textContent = formatDateLabel(date);
  $('record-subject-id').value = subjectId;
  $('record-date').value = date;
  $('count-present').value = rec ? rec.presentCount : 0;
  $('count-absent').value = rec ? rec.absentCount : 0;
  $('count-cancelled').value = rec ? rec.cancelledCount : 0;
  $('record-note').value = rec ? rec.note || '' : '';
  openDialog('dialog-record');
}

function renderTimetableDialog() {
  const state = getState();
  const tabs = $('timetable-day-tabs');
  tabs.innerHTML = [1, 2, 3, 4, 5, 6, 0]
    .map((d) => {
      const count = (state.timetable?.[String(d)] || []).length;
      return `
        <button type="button"
          class="tt-day-btn ${d === ui.ttDay ? 'active' : ''}"
          data-tt-day="${d}"
          role="tab"
          aria-selected="${d === ui.ttDay}">
          <span>${WEEKDAY_LABELS[d]}</span>
          ${count > 0 ? `<small>${count}</small>` : ''}
        </button>
      `;
    })
    .join('');

  const list = $('timetable-subject-list');
  const subjects = activeSubjects();
  if (subjects.length === 0) {
    list.innerHTML = `<p class="muted">Add subjects first, then pick which days each class happens.</p>`;
    return;
  }

  list.innerHTML = subjects
    .map((sub) => {
      const checked = ui.ttDraftIds.has(sub.id);
      return `
        <label class="tt-subject-item ${checked ? 'checked' : ''}">
          <input type="checkbox" data-tt-sub="${esc(sub.id)}" ${checked ? 'checked' : ''} />
          <span class="color-dot" style="background: ${esc(sub.color)}"></span>
          <span class="tt-sub-name">${esc(sub.name)}</span>
          ${sub.code ? `<span class="muted">${esc(sub.code)}</span>` : ''}
        </label>
      `;
    })
    .join('');
}

function openTimetableDialog(day = getWeekday(ui.selectedDate)) {
  const state = getState();
  ui.ttDay = day;
  const saved = state.timetable?.[String(day)] || [];
  ui.ttDraftIds = new Set(saved);
  renderTimetableDialog();
  openDialog('dialog-timetable');
}

function openProfileDialog() {
  const state = getState();
  if (!state.user) return;

  $('profile-avatar').src = state.user.photoURL || '/icon.svg?v=3';
  $('profile-name').textContent = state.user.displayName || 'Student';
  $('profile-email').textContent = state.user.email || '';
  const storageBadge = $('profile-storage-badge');
  if (state.mode === 'demo') {
    storageBadge.textContent = 'Local Demo';
    storageBadge.className = 'status-badge warning';
  } else if (state.syncStatus === 'error') {
    storageBadge.textContent = 'Sync error';
    storageBadge.className = 'status-badge risk';
  } else if (state.syncStatus === 'syncing') {
    storageBadge.textContent = 'Syncing…';
    storageBadge.className = 'status-badge neutral';
  } else {
    storageBadge.textContent = 'Cloud Synced';
    storageBadge.className = 'status-badge safe';
  }

  $('setting-default-target').value = state.user.defaultTarget || 75;
  ui.pendingTheme = getSavedTheme(state.user.theme || 'system');
  renderThemePicker();

  openDialog('dialog-profile');
}

async function cycleTheme() {
  const state = getState();
  if (!state.user) return;
  const current = getSavedTheme(state.user.theme || 'system');
  const idx = APP_THEMES.findIndex((t) => t.id === current);
  const nextObj = APP_THEMES[(idx + 1) % APP_THEMES.length];
  applyTheme(nextObj.id, true);
  try {
    await saveSettings({ theme: nextObj.base });
    showToast(`Theme: ${nextObj.label}`);
  } catch (err) {
    showToast(err.message, 'error');
  }
}

// ---------------------------------------------------------------------------
// Event Wiring
// ---------------------------------------------------------------------------

function wireEvents() {
  // Auth
  $('btn-google-signin').addEventListener('click', async () => {
    try {
      await signInGoogle();
      showToast('Signed in successfully!', 'success');
    } catch (err) {
      showToast(err.message, 'error');
    }
  });

  $('btn-demo-mode').addEventListener('click', () => {
    enterDemoMode();
    showToast('Exploring Demo Mode (saved locally)');
  });

  $('btn-demo-exit').addEventListener('click', async () => {
    await signOut();
  });

  // Navigation (sidebar & bottom nav)
  document.querySelectorAll('.nav-item, .bnav-item').forEach((btn) => {
    btn.addEventListener('click', () => switchView(btn.dataset.view));
  });

  // Header controls
  $('btn-theme-toggle-desktop').addEventListener('click', cycleTheme);
  $('btn-theme-toggle-mobile').addEventListener('click', cycleTheme);
  $('btn-open-profile-desktop').addEventListener('click', openProfileDialog);
  $('btn-open-profile-mobile').addEventListener('click', openProfileDialog);

  // Add subject & timetable triggers
  $('btn-add-subject-top').addEventListener('click', () => openSubjectDialog(null));
  $('btn-add-subject-page').addEventListener('click', () => openSubjectDialog(null));
  $('btn-open-timetable-top').addEventListener('click', () => openTimetableDialog());
  $('btn-open-timetable-page').addEventListener('click', () => openTimetableDialog());
  $('btn-edit-timetable-inline').addEventListener('click', () => openTimetableDialog());
  $('btn-toggle-all-subjects').addEventListener('click', () => {
    ui.showAllSubjects = !ui.showAllSubjects;
    renderTodayView(getState());
  });

  // Date controls
  $('btn-prev-day').addEventListener('click', () => setSelectedDate(shiftDate(ui.selectedDate, -1)));
  $('btn-next-day').addEventListener('click', () => setSelectedDate(shiftDate(ui.selectedDate, 1)));
  $('btn-jump-today').addEventListener('click', () => setSelectedDate(todayISO()));
  $('input-date-picker').addEventListener('change', (e) => {
    if (e.target.value) setSelectedDate(e.target.value);
  });

  $('week-strip').addEventListener('click', (e) => {
    const btn = e.target.closest('[data-pick-date]');
    if (btn) setSelectedDate(btn.dataset.pickDate);
  });

  // Quick mark all (with Undo!)
  const getVisibleIdsForBulk = () => {
    const state = getState();
    const weekday = getWeekday(ui.selectedDate);
    const scheduled = state.timetable?.[String(weekday)] || [];
    if (scheduled.length > 0 && !ui.showAllSubjects) return scheduled;
    return null;
  };

  $('btn-mark-all-present').addEventListener('click', async () => {
    const targetDate = ui.selectedDate;
    try {
      const prev = await bulkSetDateStatus(targetDate, 'present', getVisibleIdsForBulk());
      showToast('Marked all Present', 'success', {
        label: 'Undo',
        onClick: async () => {
          await restoreDateRecords(targetDate, prev);
          showToast('Undone');
        },
      });
    } catch (err) {
      showToast(err.message, 'error');
    }
  });

  $('btn-mark-all-absent').addEventListener('click', async () => {
    const targetDate = ui.selectedDate;
    try {
      const prev = await bulkSetDateStatus(targetDate, 'absent', getVisibleIdsForBulk());
      showToast('Marked all Absent', 'info', {
        label: 'Undo',
        onClick: async () => {
          await restoreDateRecords(targetDate, prev);
          showToast('Undone');
        },
      });
    } catch (err) {
      showToast(err.message, 'error');
    }
  });

  $('btn-clear-day').addEventListener('click', async () => {
    const targetDate = ui.selectedDate;
    try {
      const prev = await clearDateRecords(targetDate);
      if (!prev.length) {
        showToast('Nothing to clear on this date');
        return;
      }
      showToast('Cleared attendance for this date', 'info', {
        label: 'Undo',
        onClick: async () => {
          await restoreDateRecords(targetDate, prev);
          showToast('Restored');
        },
      });
    } catch (err) {
      showToast(err.message, 'error');
    }
  });

  // Today subject cards delegation
  $('today-subjects-list').addEventListener('click', async (e) => {
    const addBtn = e.target.closest('[data-action="open-add-subject"]');
    if (addBtn) {
      openSubjectDialog(null);
      return;
    }

    const showAllBtn = e.target.closest('[data-action="show-all-today"]');
    if (showAllBtn) {
      ui.showAllSubjects = true;
      renderTodayView(getState());
      return;
    }

    const moreBtn = e.target.closest('[data-action="edit-record"]');
    if (moreBtn) {
      openRecordDialog(moreBtn.dataset.subjectId, ui.selectedDate);
      return;
    }

    const markBtn = e.target.closest('[data-mark]');
    if (!markBtn) return;

    const subjectId = markBtn.dataset.subjectId;
    const type = markBtn.dataset.mark;
    const existing = getRecord(ui.selectedDate, subjectId);

    // Stack +1 on every tap (up to 20 per type, matching Firestore rules)
    const nextPresent = Math.min(20, (existing?.presentCount || 0) + (type === 'present' ? 1 : 0));
    const nextAbsent = Math.min(20, (existing?.absentCount || 0) + (type === 'absent' ? 1 : 0));
    const nextCancelled = Math.min(20, (existing?.cancelledCount || 0) + (type === 'cancelled' ? 1 : 0));

    try {
      await saveRecord({
        date: ui.selectedDate,
        subjectId,
        presentCount: nextPresent,
        absentCount: nextAbsent,
        cancelledCount: nextCancelled,
        note: existing?.note || '',
      });
      const label = type === 'present' ? `${nextPresent}P` : type === 'absent' ? `${nextAbsent}A` : `${nextCancelled}C`;
      showToast(`Logged ${label} (tap ⋯ to edit/clear)`, 'success');
    } catch (err) {
      showToast(err.message, 'error');
    }
  });

  // Calendar view
  $('btn-cal-prev').addEventListener('click', () => {
    ui.calMonth -= 1;
    if (ui.calMonth < 0) {
      ui.calMonth = 11;
      ui.calYear -= 1;
    }
    renderCalendarView(getState());
  });

  $('btn-cal-next').addEventListener('click', () => {
    ui.calMonth += 1;
    if (ui.calMonth > 11) {
      ui.calMonth = 0;
      ui.calYear += 1;
    }
    renderCalendarView(getState());
  });

  $('btn-cal-today').addEventListener('click', () => setSelectedDate(todayISO()));

  $('cal-grid').addEventListener('click', (e) => {
    const cell = e.target.closest('[data-cal-date]');
    if (cell) setSelectedDate(cell.dataset.calDate, false);
  });

  $('btn-cal-edit-date').addEventListener('click', () => switchView('today'));

  // Subjects manage view
  $('subjects-manage-list').addEventListener('click', (e) => {
    const addBtn = e.target.closest('[data-action="open-add-subject"]');
    if (addBtn) {
      openSubjectDialog(null);
      return;
    }
    const editBtn = e.target.closest('[data-action="edit-subject"]');
    if (editBtn) {
      openSubjectDialog(editBtn.dataset.subjectId);
    }
  });

  // Exports
  const handleCSV = () => {
    const state = getState();
    exportRecordsCSV(state.subjects, state.records);
    showToast('Exported CSV file', 'success');
  };
  $('btn-export-csv').addEventListener('click', handleCSV);
  $('btn-export-csv-profile').addEventListener('click', handleCSV);
  $('btn-export-json').addEventListener('click', () => {
    exportBackupJSON(getState());
    showToast('Downloaded JSON backup', 'success');
  });

  $('btn-import-json').addEventListener('click', () => {
    $('input-import-json').value = '';
    $('input-import-json').click();
  });

  $('input-import-json').addEventListener('change', async (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const text = await file.text();
      const parsed = JSON.parse(text);
      if (!confirm(`Restore backup from "${file.name}"? Matching subjects and dates will be overwritten.`)) return;
      const res = await importBackupJSON(parsed);
      showToast(`Restored ${res.subjects} subjects & ${res.records} records`, 'success');
      closeDialog('dialog-profile');
    } catch (err) {
      showToast(err.message || 'Could not import backup file', 'error');
    }
  });

  $('btn-delete-all-data').addEventListener('click', async () => {
    if (!confirm('Permanently delete ALL your subjects, timetable, and attendance records? This cannot be undone.')) return;
    try {
      closeDialog('dialog-profile');
      await deleteAllUserData();
      showToast('Your data has been deleted');
    } catch (err) {
      showToast(err.message || 'Could not delete data', 'error');
    }
  });

  // Timetable dialog events
  $('timetable-day-tabs').addEventListener('click', (e) => {
    const btn = e.target.closest('[data-tt-day]');
    if (!btn) return;
    ui.ttDay = Number(btn.dataset.ttDay);
    const saved = getState().timetable?.[String(ui.ttDay)] || [];
    ui.ttDraftIds = new Set(saved);
    renderTimetableDialog();
  });

  $('timetable-subject-list').addEventListener('change', (e) => {
    const cb = e.target.closest('[data-tt-sub]');
    if (!cb) return;
    const id = cb.dataset.ttSub;
    if (cb.checked) ui.ttDraftIds.add(id);
    else ui.ttDraftIds.delete(id);
    cb.closest('.tt-subject-item')?.classList.toggle('checked', cb.checked);
  });

  $('btn-tt-clear-day').addEventListener('click', () => {
    ui.ttDraftIds.clear();
    renderTimetableDialog();
  });

  $('btn-tt-save').addEventListener('click', async () => {
    try {
      await saveTimetableDay(ui.ttDay, [...ui.ttDraftIds]);
      showToast(`Saved ${WEEKDAY_FULL[ui.ttDay]} timetable`, 'success');
      closeDialog('dialog-timetable');
    } catch (err) {
      showToast(err.message, 'error');
    }
  });

  // Generic dialog close buttons
  document.querySelectorAll('[data-close]').forEach((btn) => {
    btn.addEventListener('click', () => closeDialog(btn.dataset.close));
  });

  // Close dialogs when clicking backdrop
  document.querySelectorAll('dialog.modal').forEach((dlg) => {
    dlg.addEventListener('click', (e) => {
      if (e.target === dlg) dlg.close();
    });
  });

  // Subject dialog
  $('color-swatches').addEventListener('click', (e) => {
    const swatch = e.target.closest('[data-color]');
    if (!swatch) return;
    ui.selectedColor = swatch.dataset.color;
    renderColorSwatches();
  });

  $('subject-custom-color').addEventListener('input', (e) => {
    ui.selectedColor = e.target.value;
    renderColorSwatches();
  });

  $('form-subject').addEventListener('submit', async (e) => {
    e.preventDefault();
    const editId = $('subject-edit-id').value;
    const payload = {
      name: $('subject-name').value,
      code: $('subject-code').value,
      target: Number($('subject-target').value) || 75,
      color: ui.selectedColor,
    };

    try {
      if (editId) {
        await updateSubject(editId, payload);
        showToast('Subject updated', 'success');
      } else {
        await addSubject(payload);
        showToast('Subject added', 'success');
      }
      closeDialog('dialog-subject');
    } catch (err) {
      showToast(err.message, 'error');
    }
  });

  $('btn-delete-subject').addEventListener('click', async () => {
    const editId = $('subject-edit-id').value;
    if (!editId) return;
    if (!confirm('Delete this subject and all of its attendance records?')) return;
    try {
      await deleteSubject(editId);
      closeDialog('dialog-subject');
      showToast('Subject deleted');
    } catch (err) {
      showToast(err.message, 'error');
    }
  });

  // Record dialog steppers & submit
  document.querySelectorAll('.step-btn').forEach((btn) => {
    btn.addEventListener('click', () => {
      const input = $(`count-${btn.dataset.counter}`);
      const delta = Number(btn.dataset.delta) || 0;
      const next = Math.min(20, Math.max(0, (Number(input.value) || 0) + delta));
      input.value = next;
    });
  });

  $('form-record').addEventListener('submit', async (e) => {
    e.preventDefault();
    try {
      await saveRecord({
        date: $('record-date').value,
        subjectId: $('record-subject-id').value,
        presentCount: $('count-present').value,
        absentCount: $('count-absent').value,
        cancelledCount: $('count-cancelled').value,
        note: $('record-note').value,
      });
      closeDialog('dialog-record');
      showToast('Attendance saved', 'success');
    } catch (err) {
      showToast(err.message, 'error');
    }
  });

  $('btn-clear-record').addEventListener('click', async () => {
    try {
      await deleteRecord($('record-date').value, $('record-subject-id').value);
      closeDialog('dialog-record');
      showToast('Record cleared');
    } catch (err) {
      showToast(err.message, 'error');
    }
  });

  // Profile dialog
  $('theme-segmented').addEventListener('click', (e) => {
    const btn = e.target.closest('[data-theme-val]');
    if (!btn) return;
    ui.pendingTheme = btn.dataset.themeVal;
    applyTheme(ui.pendingTheme, true);
    renderThemePicker();
  });

  $('btn-save-settings').addEventListener('click', async () => {
    try {
      applyTheme(ui.pendingTheme, true);
      await saveSettings({
        defaultTarget: Number($('setting-default-target').value) || 75,
        theme: getBaseTheme(ui.pendingTheme),
      });
      closeDialog('dialog-profile');
      showToast('Settings saved', 'success');
    } catch (err) {
      showToast(err.message, 'error');
    }
  });

  $('btn-sign-out').addEventListener('click', async () => {
    try {
      closeDialog('dialog-profile');
      await signOut();
      showToast('Signed out');
    } catch (err) {
      showToast(err.message, 'error');
    }
  });
}

// ---------------------------------------------------------------------------
// Bootstrap
// ---------------------------------------------------------------------------

function registerServiceWorker() {
  if ('serviceWorker' in navigator) {
    window.addEventListener('load', () => {
      navigator.serviceWorker.register('/sw.js').catch((err) => {
        console.warn('Service worker registration skipped:', err);
      });
    });
  }
}

subscribe(renderAll);
wireEvents();
registerServiceWorker();
initStore();
