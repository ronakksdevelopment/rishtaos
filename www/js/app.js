/* ==========================================================================
   RishtaOS · app.js
   Frontend-only. All state persisted to localStorage.
   ========================================================================== */

const STORAGE_KEY = 'rishtaos.v1';
const ONBOARD_KEY = 'rishtaos.onboarded';

const DEFAULT_STATE = {
  profile: {
    name: '',
    partnerName: '',
    birthday: '',
    reminders: true,
    darkMode: false,
  },
  relationship: {
    startDate: '',
    startTime: '',
  },
  specialDates: [],
  notes: [],
  cycles: [],
  periodSettings: {
    cycleLength: 28,
    periodLength: 5,
  },
};

const CATEGORY_META = {
  anniversary: { icon: 'fa-heart', label: 'Anniversary', bg: 'var(--brand-soft)', color: 'var(--brand)' },
  birthday: { icon: 'fa-cake-candles', label: 'Birthday', bg: 'var(--primary-dim)', color: 'var(--primary-ink)' },
  date: { icon: 'fa-utensils', label: 'Date Plan', bg: 'var(--accent-info-soft)', color: 'var(--accent-info)' },
  festival: { icon: 'fa-star', label: 'Festival', bg: 'var(--primary-dim)', color: 'var(--primary-ink)' },
  other: { icon: 'fa-calendar', label: 'Other', bg: 'var(--surface-sunken)', color: 'var(--ink-muted)' },
};

const MICROCOPY = {
  heroFooter: [
    "Another day for the two of you.",
    "Small things count.",
    "Make today a little special.",
    "Still counting, still together.",
  ],
  todayStatus: "Today",
  tomorrowStatus: "Tomorrow",
  pastStatus: "Passed",
};

// ---------------------------------------------------------------------------
// State management
// ---------------------------------------------------------------------------
let state = loadState();

function loadState() {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return structuredClone(DEFAULT_STATE);
    const parsed = JSON.parse(raw);
    return { ...structuredClone(DEFAULT_STATE), ...parsed,
      profile: { ...DEFAULT_STATE.profile, ...(parsed.profile || {}) },
      relationship: { ...DEFAULT_STATE.relationship, ...(parsed.relationship || {}) },
      periodSettings: { ...DEFAULT_STATE.periodSettings, ...(parsed.periodSettings || {}) },
    };
  } catch (e) {
    console.error('RishtaOS: failed to load state', e);
    return structuredClone(DEFAULT_STATE);
  }
}

function saveState() {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
  } catch (e) {
    console.error('RishtaOS: failed to save state', e);
    showToast('Could not save, storage might be full.', 'error');
  }
}

function uid() {
  return Date.now().toString(36) + Math.random().toString(36).slice(2, 7);
}

// ---------------------------------------------------------------------------
// Toasts
// ---------------------------------------------------------------------------
const MAX_VISIBLE_TOASTS = 2;

function showToast(msg, type = 'success') {
  const stack = document.getElementById('toastStack');

  // Avoid piling up duplicate/near-duplicate toasts (e.g. double-taps) and cap visible count.
  const existing = Array.from(stack.children);
  if (existing.some(t => t.dataset.msg === msg && !t.classList.contains('leaving'))) return;
  const live = existing.filter(t => !t.classList.contains('leaving'));
  while (live.length >= MAX_VISIBLE_TOASTS) dismissToast(live.shift());

  const el = document.createElement('div');
  el.className = `toast ${type === 'error' ? 'toast-error' : ''}`;
  el.dataset.msg = msg;
  const icon = type === 'error' ? 'fa-circle-exclamation' : 'fa-circle-check';
  el.innerHTML = `<i class="fa-solid ${icon}"></i><span>${escapeHtml(msg)}</span>`;
  stack.appendChild(el);
  el._timer = setTimeout(() => dismissToast(el), 2800);
}

function dismissToast(el) {
  if (!el || el.classList.contains('leaving')) return;
  clearTimeout(el._timer);
  el.classList.add('leaving');
  setTimeout(() => el.remove(), 200);
}

function escapeHtml(str) {
  const d = document.createElement('div');
  d.textContent = str;
  return d.innerHTML;
}

// ---------------------------------------------------------------------------
// Sheets / modals
// ---------------------------------------------------------------------------
function openSheet(id) {
  document.getElementById(id).classList.add('open');
  document.body.style.overflow = 'hidden';
}
function closeSheet(id) {
  document.getElementById(id).classList.remove('open');
  document.body.style.overflow = '';
}
document.querySelectorAll('[data-close]').forEach(btn => {
  btn.addEventListener('click', () => closeSheet(btn.dataset.close));
});
document.querySelectorAll('.sheet-overlay').forEach(ov => {
  ov.addEventListener('click', (e) => { if (e.target === ov) closeSheet(ov.id); });
});

let confirmResolve = null;
function askConfirm(title, msg) {
  return new Promise((resolve) => {
    confirmResolve = resolve;
    document.getElementById('confirmTitle').textContent = title;
    document.getElementById('confirmMsg').textContent = msg;
    document.getElementById('confirmOverlay').classList.add('open');
  });
}
document.getElementById('confirmCancel').addEventListener('click', () => {
  document.getElementById('confirmOverlay').classList.remove('open');
  if (confirmResolve) confirmResolve(false);
});
document.getElementById('confirmOk').addEventListener('click', () => {
  document.getElementById('confirmOverlay').classList.remove('open');
  if (confirmResolve) confirmResolve(true);
});

// ---------------------------------------------------------------------------
// Navigation
// ---------------------------------------------------------------------------
function switchScreen(name) {
  document.querySelectorAll('.screen').forEach(s => s.classList.add('hide'));
  const target = document.getElementById(`screen-${name}`);
  if (target) target.classList.remove('hide');
  document.querySelectorAll('.nav-item').forEach(n => {
    n.classList.toggle('active', n.dataset.screen === name);
  });
  // "dates" maps onto home nav highlight-less state; keep as separate screen
  window.scrollTo(0, 0);
  document.getElementById('app').scrollTop = 0;
  currentScreen = name;
  renderCurrentScreen();
  updateFabVisibility();
}

// FAB is only relevant on screens where "quick add a date" makes sense front-and-center.
// On Period/Profile it has no job to do and only covers content, so hide it there.
function updateFabVisibility() {
  const fab = document.getElementById('fabAdd');
  if (!fab) return;
  const showOn = ['home', 'dates'];
  fab.classList.toggle('fab-hidden', !showOn.includes(currentScreen));
}
let currentScreen = 'home';

document.querySelectorAll('.nav-item[data-screen]').forEach(btn => {
  btn.addEventListener('click', () => switchScreen(btn.dataset.screen));
});

function renderCurrentScreen() {
  if (currentScreen === 'home') renderHome();
  else if (currentScreen === 'dates') renderAllDates();
  else if (currentScreen === 'period') renderPeriod();
  else if (currentScreen === 'profile') renderProfile();
}

// ---------------------------------------------------------------------------
// Date helpers
// ---------------------------------------------------------------------------
function pad(n) { return String(n).padStart(2, '0'); }
function ymd(d) { return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`; }
const YEARLY = ['anniversary', 'birthday'];
// Date to count down to: birthdays and anniversaries roll over every year.
function dueDate(sd) {
  if (!YEARLY.includes(sd.category) || daysUntil(sd.date) >= 0) return sd.date;
  return ymd(nextOccurrence(sd.date));
}

function getStartDateTime() {
  const { startDate, startTime } = state.relationship;
  if (!startDate) return null;
  return new Date(`${startDate}T${startTime || '00:00'}:00`);
}

function diffBreakdown(from, to) {
  let totalMs = to - from;
  if (totalMs < 0) totalMs = 0;
  const totalSeconds = Math.floor(totalMs / 1000);

  const addMonths = (n) => {
    const d = new Date(from);
    d.setDate(1); d.setMonth(d.getMonth() + n);
    d.setDate(Math.min(from.getDate(), new Date(d.getFullYear(), d.getMonth() + 1, 0).getDate()));
    return d;
  };
  let total = (to.getFullYear() - from.getFullYear()) * 12 + to.getMonth() - from.getMonth();
  if (addMonths(total) > to) total--;
  total = Math.max(0, total);
  const rest = Math.max(0, Math.floor((to - addMonths(total)) / 1000));
  const years = Math.floor(total / 12), months = total % 12;
  const days = Math.floor(rest / 86400), hours = Math.floor(rest / 3600) % 24;
  const minutes = Math.floor(rest / 60) % 60, seconds = rest % 60;
  const totalDays = Math.floor(totalMs / 86400000);
  return { years, months, days, hours, minutes, seconds, totalDays, totalSeconds };
}

function formatDateHuman(dateStr) {
  if (!dateStr) return '';
  const d = new Date(dateStr + 'T00:00:00');
  return d.toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' });
}

function daysUntil(dateStr, timeStr) {
  const now = new Date();
  const target = new Date(`${dateStr}T${timeStr || '00:00'}:00`);
  const startOfToday = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  const startOfTarget = new Date(target.getFullYear(), target.getMonth(), target.getDate());
  return Math.round((startOfTarget - startOfToday) / 86400000);
}

function nextOccurrence(dateStr) {
  // For yearly-recurring feel on birthdays/anniversaries shown on dashboard,
  // but we keep stored date literal; this just finds the next upcoming instance.
  const now = new Date();
  let target = new Date(dateStr + 'T00:00:00');
  const thisYear = new Date(now.getFullYear(), target.getMonth(), target.getDate());
  if (thisYear < new Date(now.getFullYear(), now.getMonth(), now.getDate())) {
    return new Date(now.getFullYear() + 1, target.getMonth(), target.getDate());
  }
  return thisYear;
}

function statusForDays(d) {
  if (d < 0) return { label: MICROCOPY.pastStatus, cls: 'status-past' };
  if (d === 0) return { label: MICROCOPY.todayStatus, cls: 'status-today' };
  if (d === 1) return { label: MICROCOPY.tomorrowStatus, cls: 'status-tomorrow' };
  if (d <= 7) return { label: `${d} days left`, cls: 'status-soon' };
  return { label: `${d} days left`, cls: 'status-later' };
}

// ---------------------------------------------------------------------------
// HOME RENDER
// ---------------------------------------------------------------------------
let uptimeInterval = null;

function renderGreeting() {
  const hour = new Date().getHours();
  let g = 'Good evening';
  if (hour < 12) g = 'Good morning';
  else if (hour < 17) g = 'Good afternoon';
  const name = state.profile.name || 'there';
  document.getElementById('greetingText').textContent = `${g}, ${name}`;
  const subs = [
    "Small things count.",
    "Your dates, all in one place.",
    "Here is what is coming up.",
  ];
  document.getElementById('subGreeting').textContent = subs[Math.floor(Math.random() * subs.length)];
}

function renderHero() {
  const wrap = document.getElementById('heroSection');
  const start = getStartDateTime();

  if (!start) {
    wrap.innerHTML = `
      <div class="hero-uptime">
        <div class="hero-eyebrow"><i class="fa-solid fa-heart-pulse"></i> Time together</div>
        <div class="no-start-date">
          <div class="big-icon"><i class="fa-solid fa-heart-circle-plus"></i></div>
          <p>Add the day you got together to start counting.</p>
          <button class="btn btn-saffron" id="setStartDateBtn"><i class="fa-solid fa-calendar-plus"></i> Add our first day</button>
        </div>
      </div>`;
    document.getElementById('setStartDateBtn').addEventListener('click', () => openStartDateSheet());
    return;
  }

  const now = new Date();
  const b = diffBreakdown(start, now);
  const footerMsg = MICROCOPY.heroFooter[Math.floor(Math.random() * MICROCOPY.heroFooter.length)];
  const partnerLine = state.profile.partnerName
    ? `You & <strong>${escapeHtml(state.profile.partnerName)}</strong> · since ${formatDateHuman(state.relationship.startDate)}`
    : `Since ${formatDateHuman(state.relationship.startDate)}`;

  wrap.innerHTML = `
    <div class="hero-uptime">
      <div class="hero-eyebrow"><i class="fa-solid fa-heart-pulse"></i> Time together</div>
      <div class="hero-names">${partnerLine}</div>
      <div class="uptime-grid">
        <div class="uptime-unit"><div class="num" id="upYears">${b.years}</div><div class="lbl">Years</div></div>
        <div class="uptime-unit"><div class="num" id="upMonths">${b.months}</div><div class="lbl">Months</div></div>
        <div class="uptime-unit"><div class="num" id="upDays">${b.days}</div><div class="lbl">Days</div></div>
        <div class="uptime-unit"><div class="num" id="upTotalDays">${b.totalDays}</div><div class="lbl">Total days</div></div>
      </div>
      <div class="uptime-sub-grid">
        <div class="uptime-sub"><div class="num" id="upHours">${pad(b.hours)}</div><div class="lbl">Hrs</div></div>
        <div class="uptime-sub"><div class="num" id="upMinutes">${pad(b.minutes)}</div><div class="lbl">Min</div></div>
        <div class="uptime-sub"><div class="num" id="upSeconds">${pad(b.seconds)}</div><div class="lbl">Sec</div></div>
      </div>
      <div class="hero-footer">
        <div class="hero-microcopy">${footerMsg}</div>
        <button class="hero-edit-btn" id="editUptimeBtn" aria-label="Edit first day" title="Edit"><i class="fa-solid fa-pen"></i></button>
      </div>
    </div>`;

  document.getElementById('editUptimeBtn').addEventListener('click', () => openStartDateSheet());

  if (uptimeInterval) clearInterval(uptimeInterval);
  uptimeInterval = setInterval(() => {
    if (currentScreen !== 'home') return;
    const s = getStartDateTime();
    if (!s) return;
    const nb = diffBreakdown(s, new Date());
    const yEl = document.getElementById('upYears');
    if (!yEl) return;
    yEl.textContent = nb.years;
    document.getElementById('upMonths').textContent = nb.months;
    document.getElementById('upDays').textContent = nb.days;
    document.getElementById('upTotalDays').textContent = nb.totalDays;
    document.getElementById('upHours').textContent = pad(nb.hours);
    document.getElementById('upMinutes').textContent = pad(nb.minutes);
    document.getElementById('upSeconds').textContent = pad(nb.seconds);
  }, 1000);
}

function openStartDateSheet() {
  document.getElementById('startDateInput').value = state.relationship.startDate || '';
  document.getElementById('startTimeInput').value = state.relationship.startTime || '';
  openSheet('sheetStartDate');
}

document.getElementById('saveStartDateBtn').addEventListener('click', () => {
  const d = document.getElementById('startDateInput').value;
  if (!d) { showToast('Pick a date first.', 'error'); return; }
  if (daysUntil(d) > 0) { showToast('Start date cannot be in the future.', 'error'); return; }
  state.relationship.startDate = d;
  state.relationship.startTime = document.getElementById('startTimeInput').value;
  saveState();
  closeSheet('sheetStartDate');
  showToast('Your counter is running.');
  renderHero();
  renderDna();
  renderProfile();
});

function getUpcomingDates(limit = null) {
  const now = new Date();
  const startOfToday = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  const items = state.specialDates.map(sd => {
    const due = dueDate(sd);
    return { ...sd, due, daysLeft: daysUntil(due) };
  });
  items.sort((a, b) => {
    // upcoming/today first ascending, then past items last
    const aPast = a.daysLeft < 0, bPast = b.daysLeft < 0;
    if (aPast !== bPast) return aPast ? 1 : -1;
    return a.daysLeft - b.daysLeft;
  });
  return limit ? items.slice(0, limit) : items;
}

function dateChipHtml(sd) {
  const meta = CATEGORY_META[sd.category] || CATEGORY_META.other;
  const status = statusForDays(sd.daysLeft);
  return `
    <div class="date-chip-card" data-id="${sd.id}">
      <div class="cat-icon" style="background:${meta.bg};color:${meta.color};"><i class="fa-solid ${meta.icon}"></i></div>
      <div class="dc-title">${escapeHtml(sd.title)}</div>
      <div class="dc-date">${formatDateHuman(sd.due)}${timeText(sd.time)}</div>
      <span class="status-pill ${status.cls}">${status.label}</span>
    </div>`;
}

function renderComingUp() {
  const wrap = document.getElementById('comingUpWrap');
  const upcoming = getUpcomingDates().filter(d => d.daysLeft >= 0).slice(0, 8);
  if (upcoming.length === 0) {
    wrap.innerHTML = `
      <div class="card empty-state empty-state-compact">
        <div class="es-icon"><i class="fa-solid fa-calendar-plus"></i></div>
        <h4>No dates saved yet</h4>
        <p>Start with a birthday or your anniversary.</p>
        <button class="btn btn-coral btn-inline" id="emptyAddDateBtn">Add a date</button>
      </div>`;
    const btn = document.getElementById('emptyAddDateBtn');
    if (btn) btn.addEventListener('click', () => openAddDateSheet());
    return;
  }
  wrap.innerHTML = `<div class="coming-up-scroll">${upcoming.map(dateChipHtml).join('')}</div>`;
}

function renderNotes() {
  const wrap = document.getElementById('notesWrap');
  if (state.notes.length === 0) {
    wrap.innerHTML = `
      <div class="empty-state empty-state-inline">
        <div class="es-icon"><i class="fa-solid fa-note-sticky"></i></div>
        <h4>Nothing noted yet</h4>
        <p>Save what your partner mentions, like a favourite dish or a wish.</p>
      </div>`;
    return;
  }
  const recent = [...state.notes].sort((a, b) => b.createdAt - a.createdAt).slice(0, 5);
  wrap.innerHTML = recent.map(n => `
    <div class="note-item" data-id="${n.id}">
      <i class="fa-solid fa-note-sticky"></i>
      <div class="ni-text">${escapeHtml(n.text)}<div class="ni-date">${new Date(n.createdAt).toLocaleDateString('en-IN', { day: 'numeric', month: 'short' })}</div></div>
      <button class="ni-del icon-btn" aria-label="Delete note"><i class="fa-solid fa-xmark"></i></button>
    </div>`).join('');
  wrap.querySelectorAll('.ni-del').forEach(btn => {
    btn.addEventListener('click', async (e) => {
      const id = e.target.closest('.note-item').dataset.id;
      const ok = await askConfirm('Delete this note?', 'This note will be removed permanently.');
      if (!ok) return;
      state.notes = state.notes.filter(n => n.id !== id);
      saveState();
      renderNotes();
      showToast('Note deleted.');
    });
  });
}

function renderHome() {
  queueMicrotask(renderDna);
  renderGreeting();
  renderHero();
  renderComingUp();
  renderNotes();
}

// ---------------------------------------------------------------------------
// ALL DATES SCREEN
// ---------------------------------------------------------------------------
function renderAllDates() {
  const wrap = document.getElementById('allDatesWrap');
  const items = getUpcomingDates();
  if (items.length === 0) {
    wrap.innerHTML = `
      <div class="card empty-state">
        <div class="es-icon"><i class="fa-solid fa-calendar-check"></i></div>
        <h4>No dates saved yet</h4>
        <p>Add the days you never want to miss.</p>
        <button class="btn btn-coral btn-inline" id="emptyAddDateBtn2">Add a date</button>
      </div>`;
    document.getElementById('emptyAddDateBtn2').addEventListener('click', () => openAddDateSheet());
    return;
  }
  wrap.innerHTML = items.map((sd, n) => {
    const meta = CATEGORY_META[sd.category] || CATEGORY_META.other;
    const d = sd.daysLeft;
    const big = d === 0 ? '<i class="fa-solid fa-heart"></i>' : Math.abs(d);
    const unit = d === 0 ? 'today' : d < 0 ? 'days ago' : d === 1 ? 'day left' : 'days left';
    const note = sd.note ? `<div class="tk-note">${escapeHtml(sd.note)}</div>` : '';
    return `
      <div class="date-list-row ticket${n === 0 && d >= 0 ? ' next' : ''}${d < 0 ? ' past' : ''}" data-id="${sd.id}" style="--i:${Math.min(n, 8)}">
        <div class="tk-count"><b>${big}</b><span>${unit}</span></div>
        <div class="dlr-body">
          <div class="dlr-title">${escapeHtml(sd.title)}</div>
          <div class="dlr-meta"><i class="fa-solid ${meta.icon}"></i> ${formatDateHuman(sd.due)}${timeText(sd.time)}</div>
          ${note}
        </div>
        <button class="chi-del icon-btn" aria-label="Delete" data-del="${sd.id}"><i class="fa-solid fa-trash-can"></i></button>
      </div>`;
  }).join('');
  wrap.querySelectorAll('[data-del]').forEach(btn => {
    btn.addEventListener('click', async (e) => {
      e.stopPropagation();
      const id = btn.dataset.del;
      const sd = state.specialDates.find(s => s.id === id);
      const ok = await askConfirm('Delete this date?', `"${sd ? sd.title : 'This date'}" will be removed permanently.`);
      if (!ok) return;
      state.specialDates = state.specialDates.filter(s => s.id !== id);
      saveState();
      renderAllDates();
      renderComingUp();
      showToast('Date removed.');
    });
  });
}

// ---------------------------------------------------------------------------
// New date sheet
// ---------------------------------------------------------------------------
let selectedCategory = 'anniversary';
let selectedReminder = 'none';

let editingDateId = null;
function openEditDateSheet(id) {
  const sd = state.specialDates.find(x => x.id === id);
  if (!sd) return;
  openAddDateSheet();
  editingDateId = id;
  document.getElementById('addDateHeading').textContent = 'Edit date';
  [['sdTitle', sd.title], ['sdDate', sd.date], ['sdTime', sd.time], ['sdNote', sd.note]].forEach(([el, v]) => {
    const input = document.getElementById(el);
    input.value = v || '';
    input.dispatchEvent(new Event('change'));
  });
  selectedCategory = sd.category; selectedReminder = sd.reminder || 'none';
  syncCategoryChips(); syncReminderChips();
}
document.addEventListener('click', (e) => {
  const row = e.target.closest('.date-list-row, .date-chip-card');
  if (row && !e.target.closest('button')) openEditDateSheet(row.dataset.id);
});

function openAddDateSheet() {
  editingDateId = null;
  ['sdTitle', 'sdDate', 'sdTime', 'sdNote'].forEach(el => {
    const input = document.getElementById(el);
    input.value = '';
    input.dispatchEvent(new Event('change'));
  });
  document.getElementById('addDateHeading').textContent = 'New date';
  document.getElementById('sdTitle').value = '';
  document.getElementById('sdDate').value = '';
  document.getElementById('sdTime').value = '';
  document.getElementById('sdNote').value = '';
  selectedCategory = 'anniversary';
  selectedReminder = 'none';
  syncCategoryChips();
  syncReminderChips();
  clearFieldErrors('sheetAddDate');
  openSheet('sheetAddDate');
}

function syncCategoryChips() {
  document.querySelectorAll('#sdCategoryChips .chip-opt').forEach(c => {
    c.classList.toggle('selected', c.dataset.cat === selectedCategory);
  });
}
function syncReminderChips() {
  document.querySelectorAll('#sdReminderChips .chip-opt').forEach(c => {
    c.classList.toggle('selected', c.dataset.rem === selectedReminder);
  });
}
document.querySelectorAll('#sdCategoryChips .chip-opt').forEach(c => {
  c.addEventListener('click', () => { selectedCategory = c.dataset.cat; syncCategoryChips(); });
});
document.querySelectorAll('#sdReminderChips .chip-opt').forEach(c => {
  c.addEventListener('click', () => { selectedReminder = c.dataset.rem; syncReminderChips(); });
});

function clearFieldErrors(sheetId) {
  document.getElementById(sheetId).querySelectorAll('.field').forEach(f => f.classList.remove('has-error'));
}

document.getElementById('saveDateBtn').addEventListener('click', () => {
  const title = document.getElementById('sdTitle').value.trim();
  const date = document.getElementById('sdDate').value;
  let valid = true;
  clearFieldErrors('sheetAddDate');
  if (!title) { document.getElementById('sdTitle').closest('.field').classList.add('has-error'); valid = false; }
  if (!date) { document.getElementById('sdDate').closest('.field').classList.add('has-error'); valid = false; }
  if (!valid) return;

  const entry = {
    id: editingDateId || uid(),
    title,
    date,
    time: document.getElementById('sdTime').value,
    category: selectedCategory,
    note: document.getElementById('sdNote').value.trim(),
    reminder: selectedReminder,
    createdAt: Date.now(),
  };
  const at = state.specialDates.findIndex(x => x.id === entry.id);
  if (at < 0) state.specialDates.push(entry); else state.specialDates[at] = entry;
  saveState();
  closeSheet('sheetAddDate');
  showToast('Date saved.');
  renderComingUp();
  switchScreen('dates');
});

// ---------------------------------------------------------------------------
// Add Note sheet
// ---------------------------------------------------------------------------
function openAddNoteSheet() {
  document.getElementById('noteText').value = '';
  clearFieldErrors('sheetAddNote');
  openSheet('sheetAddNote');
}
document.getElementById('saveNoteBtn').addEventListener('click', () => {
  const text = document.getElementById('noteText').value.trim();
  clearFieldErrors('sheetAddNote');
  if (!text) { document.getElementById('noteText').closest('.field').classList.add('has-error'); return; }
  state.notes.push({ id: uid(), text, createdAt: Date.now() });
  saveState();
  closeSheet('sheetAddNote');
  showToast('Note saved.');
  renderNotes();
});

// ---------------------------------------------------------------------------
// Quick action wiring
// ---------------------------------------------------------------------------
document.getElementById('qaAddDate').addEventListener('click', openAddDateSheet);
document.getElementById('addDateBtn2').addEventListener('click', openAddDateSheet);
document.getElementById('qaAddNote').addEventListener('click', openAddNoteSheet);
document.getElementById('qaAddNote2').addEventListener('click', openAddNoteSheet);
document.getElementById('qaPeriod').addEventListener('click', () => switchScreen('period'));
document.getElementById('qaProfile').addEventListener('click', () => switchScreen('profile'));
document.getElementById('seeAllDates').addEventListener('click', () => switchScreen('dates'));
document.getElementById('fabAdd').addEventListener('click', openAddDateSheet);

// ---------------------------------------------------------------------------
// PERIOD TRACKER
//
// Data model (state.cycles[]):
//   { id, startDate: 'YYYY-MM-DD', endDate: 'YYYY-MM-DD'|null,
//     status: 'confirmed' | 'predicted', confirmedAt?: timestamp }
//
// state.periodSettings: { cycleLength: number, periodLength: number }
//
// Rules:
// - Only 'confirmed' entries are real history; they are never auto-deleted
//   or silently overwritten.
// - 'predicted' entries are regenerated from scratch every time we render/
//   recalc: based off the most recent confirmed start date, cycleLength and
//   periodLength, projecting PREDICT_AHEAD future cycles.
// - Predictions recalc automatically whenever a confirmed date changes or
//   cycle settings change.
// - A predicted entry can be "confirmed" by editing it (dates can be
//   adjusted) which converts it into real history and regenerates the
//   predictions after it.
// - Duplicate confirmed start dates are rejected.
// ---------------------------------------------------------------------------
const PREDICT_AHEAD = 1; // how many future predicted cycles to keep generated at any time
const AVG_CYCLE_FALLBACK = 28;
const DEFAULT_PERIOD_LENGTH = 5;

function ensurePeriodSettings() {
  const ps = state.periodSettings;
  if (ps) { ps.cycleLength = Number(ps.cycleLength) || 0; ps.periodLength = Number(ps.periodLength) || 0; }
  if (!state.periodSettings || typeof state.periodSettings !== 'object') {
    state.periodSettings = { cycleLength: AVG_CYCLE_FALLBACK, periodLength: DEFAULT_PERIOD_LENGTH };
  }
  if (!state.periodSettings.cycleLength) state.periodSettings.cycleLength = AVG_CYCLE_FALLBACK;
  if (!state.periodSettings.periodLength) state.periodSettings.periodLength = DEFAULT_PERIOD_LENGTH;
  return state.periodSettings;
}

// One-time migration from the old { id, date } shape (pre-2.1) to the new
// { id, startDate, endDate, status } shape. Preserves every existing entry
// as confirmed history, loses no data.
function migrateCycleData() {
  if (!Array.isArray(state.cycles)) { state.cycles = []; return; }
  let changed = false;
  state.cycles = state.cycles.map(c => {
    if (c && typeof c === 'object' && !c.status && c.date) {
      changed = true;
      return { id: c.id || uid(), startDate: c.date, endDate: null, status: 'confirmed', confirmedAt: c.confirmedAt || Date.now() };
    }
    return c;
  }).filter(Boolean);
  ensurePeriodSettings();
  if (changed) saveState();
}

function addDays(dateStr, n) {
  const d = new Date(dateStr + 'T00:00:00');
  d.setDate(d.getDate() + n);
  return ymd(d);
}

function daysBetween(a, b) {
  return Math.round((new Date(b + 'T00:00:00') - new Date(a + 'T00:00:00')) / 86400000);
}

function getConfirmedCycles() {
  return state.cycles
    .filter(c => c.status === 'confirmed')
    .sort((a, b) => new Date(a.startDate) - new Date(b.startDate));
}

function getAvgCycleLength() {
  const confirmed = getConfirmedCycles();
  if (confirmed.length < 2) return ensurePeriodSettings().cycleLength;
  let total = 0, count = 0;
  for (let i = 1; i < confirmed.length; i++) {
    const diff = daysBetween(confirmed[i - 1].startDate, confirmed[i].startDate);
    if (diff > 10 && diff < 60) { total += diff; count++; }
  }
  return count > 0 ? Math.round(total / count) : ensurePeriodSettings().cycleLength;
}

// Regenerates the 'predicted' entries from the latest confirmed cycle.
// Confirmed entries are never touched by this function.
function recalcPredictedCycles() {
  ensurePeriodSettings();
  const confirmed = getConfirmedCycles();
  // Drop all existing predictions; they're always derived, never hand-authored.
  state.cycles = state.cycles.filter(c => c.status !== 'predicted');

  if (confirmed.length === 0) { saveState(); return; }

  const { cycleLength, periodLength } = state.periodSettings;
  const avgLen = getAvgCycleLength();
  const last = confirmed[confirmed.length - 1];
  const confirmedStarts = new Set(confirmed.map(c => c.startDate));

  let cursorStart = addDays(last.startDate, avgLen || cycleLength);
  for (let i = 0; i < PREDICT_AHEAD; i++) {
    if (!confirmedStarts.has(cursorStart)) {
      state.cycles.push({
        id: uid(),
        startDate: cursorStart,
        endDate: addDays(cursorStart, Math.max(0, periodLength - 1)),
        status: 'predicted',
      });
    }
    cursorStart = addDays(cursorStart, cycleLength);
  }
  saveState();
}

function renderPeriod() {
  ensurePeriodSettings();
  recalcPredictedCycles();

  const all = [...state.cycles].sort((a, b) => new Date(b.startDate) - new Date(a.startDate));
  const confirmed = getConfirmedCycles();
  const statusWrap = document.getElementById('ptStatusWrap');
  const monthWrap = document.getElementById('ptMonthWrap');
  const historyWrap = document.getElementById('cycleHistoryWrap');
  const settingsWrap = document.getElementById('ptSettingsWrap');

  renderCycleSettingsCard(settingsWrap);

  if (confirmed.length === 0) {
    statusWrap.innerHTML = `
      <div class="card empty-state">
        <div class="es-icon"><i class="fa-solid fa-calendar-days"></i></div>
        <h4>No periods logged</h4>
        <p>Add the last start date to see an estimate for the next one. It stays on this device.</p>
        <button class="btn btn-primary btn-inline" id="emptyAddCycleBtn">Log a date</button>
      </div>`;
    document.getElementById('emptyAddCycleBtn').addEventListener('click', () => openAddCycleSheet());
    monthWrap.innerHTML = `<div class="stat-box"><div class="sb-num">${state.periodSettings.cycleLength}</div><div class="sb-lbl">Cycle length (days)</div></div><div class="stat-box"><div class="sb-num">0</div><div class="sb-lbl">Logged periods</div></div>`;
    historyWrap.innerHTML = `<p class="muted-note u-pad-note">No history logged.</p>`;
    return;
  }

  const avgLen = getAvgCycleLength();
  const { periodLength } = state.periodSettings;
  const last = confirmed[confirmed.length - 1];
  const lastStart = new Date(last.startDate + 'T00:00:00');
  const nextEstimateStart = addDays(last.startDate, avgLen);
  const nextEstimateEnd = addDays(nextEstimateStart, Math.max(0, periodLength - 1));
  const now = new Date();
  const dayInCycle = Math.floor((now - lastStart) / 86400000) + 1;
  const daysToNext = Math.ceil((new Date(nextEstimateStart + 'T00:00:00') - now) / 86400000);

  // Single source of truth for cycle phase — everything below (headline, progress bar,
  // and the "This week for you" copy) derives from this one value so the messaging can never
  // contradict itself across cards.
  const APPROACHING_DAYS = 3; // "heads up" window before the next estimated start

  let phase, phaseLabel, headline;
  if (dayInCycle >= 1 && dayInCycle <= periodLength) {
    phase = 'in-window';
    phaseLabel = 'Confirmed: Period window';
    headline = `Day ${dayInCycle} of the current period`;
    
  } else if (daysToNext <= APPROACHING_DAYS) {
    phase = 'approaching';
    phaseLabel = 'Predicted: Period approaching';
    headline = daysToNext < 0 ? `${-daysToNext} day${daysToNext === -1 ? '' : 's'} late` : daysToNext > 0 ? `Next window in ~${daysToNext} day${daysToNext === 1 ? '' : 's'}` : 'Expected window now';
    
  } else {
    phase = 'mid-cycle';
    phaseLabel = 'Predicted: Mid-cycle';
    headline = `Next window in ~${daysToNext} days`;
    
  }

  const progressPct = Math.min(100, Math.max(0, Math.round((dayInCycle / avgLen) * 100)));

  statusWrap.innerHTML = `
    <div class="pt-status-card">
      <div class="pt-phase">${phaseLabel}</div>
      <div class="dial" role="img" aria-label="Cycle day ${dayInCycle} of ${avgLen}" style="--day:${progressPct};--period:${Math.min(100, Math.round((periodLength / avgLen) * 100))}">
        <svg viewBox="0 0 120 120"><circle class="track" cx="60" cy="60" r="52"/><circle class="band" cx="60" cy="60" r="52" pathLength="100"/><circle class="done" cx="60" cy="60" r="52" pathLength="100"/></svg>
        <div><b>${Math.max(1, dayInCycle)}</b><span>day of ~${avgLen}</span></div>
      </div>
      <div class="pt-big">${headline}</div>
      <div class="pt-meta-row">Predicted next: ${formatDateHuman(nextEstimateStart)} to ${formatDateHuman(nextEstimateEnd)}</div>
    </div>
    <div class="pt-log-row">
      <button class="btn btn-ghost btn-sm" id="addCycleBtn2"><i class="fa-solid fa-plus"></i> Add period</button>
    </div>`;
  document.getElementById('addCycleBtn2').addEventListener('click', () => openAddCycleSheet());

  monthWrap.innerHTML = `
    <div class="stat-box"><div class="sb-num">${avgLen}</div><div class="sb-lbl">Avg cycle (days)</div></div>
    <div class="stat-box"><div class="sb-num">${confirmed.length}</div><div class="sb-lbl">Logged periods</div></div>
    <div class="stat-box"><div class="sb-num sm">${shortDay(addDays(nextEstimateStart,-14))}</div><div class="sb-lbl">Est. ovulation</div></div>
    <div class="stat-box"><div class="sb-num sm">${shortDay(addDays(nextEstimateStart,-19))} – ${shortDay(addDays(nextEstimateStart,-13))}</div><div class="sb-lbl">Est. fertile window (not for contraception)</div></div>`;

  const latestConfirmed = confirmed[confirmed.length - 1];
  const latestPredicted = state.cycles.find(c => c.status === 'predicted');
  const historyList = [...confirmed, latestPredicted].filter(Boolean)
    .sort((a, b) => new Date(b.startDate) - new Date(a.startDate));

  historyWrap.innerHTML = historyList.map((c) => {
    const isPredicted = c.status === 'predicted';
    const dateLabel = c.endDate && c.endDate !== c.startDate
      ? `${formatDateHuman(c.startDate)} – ${formatDateHuman(c.endDate)}`
      : formatDateHuman(c.startDate);
    return `
      <button class="cycle-history-item" data-id="${c.id}" data-status="${c.status}">
        <div class="chi-left">
          <div class="chi-icon ${isPredicted ? 'chi-icon-predicted' : 'chi-icon-confirmed'}"><i class="fa-solid ${isPredicted ? 'fa-wand-magic-sparkles' : 'fa-circle-check'}"></i></div>
          <div>
            <div class="chi-date">${dateLabel}</div>
            <div class="chi-len">${isPredicted ? 'Predicted' : 'Confirmed'}</div>
          </div>
        </div>
        <i class="fa-solid fa-chevron-right lr-chev"></i>
      </button>`;
  }).join('');

  historyWrap.querySelectorAll('.cycle-history-item').forEach(row => {
    row.addEventListener('click', () => {
      const cycle = state.cycles.find(c => c.id === row.dataset.id);
      if (cycle) openAddCycleSheet(cycle);
    });
  });
}

function renderCycleSettingsCard(wrap) {
  if (!wrap) return;
  const { cycleLength, periodLength } = ensurePeriodSettings();
  wrap.innerHTML = `
    <div class="stat-pair">
      <div class="stat-box"><div class="sb-num">${cycleLength}</div><div class="sb-lbl">Cycle length (days)</div></div>
      <div class="stat-box"><div class="sb-num">${periodLength}</div><div class="sb-lbl">Period duration (days)</div></div>
    </div>`;
}

// ---------------------------------------------------------------------------
// Add / edit cycle sheet — handles both logging a brand-new entry and
// editing/confirming an existing confirmed or predicted entry.
// ---------------------------------------------------------------------------
let editingCycleId = null;

function openAddCycleSheet(existing) {
  editingCycleId = existing ? existing.id : null;
  clearFieldErrors('sheetAddCycle');

  const heading = document.getElementById('cycleSheetHeading');
  const hint = document.getElementById('cycleSheetHint');
  const deleteBtn = document.getElementById('deleteCycleBtn');
  const statusChips = document.getElementById('cycleStatusChips');

  if (existing) {
    heading.textContent = existing.status === 'predicted' ? 'Confirm predicted period' : 'Edit period log';
    hint.textContent = existing.status === 'predicted'
      ? 'This is an automatic prediction. Adjust the dates if needed and confirm it once the period actually starts, that turns it into real history and recalculates future predictions.'
      : 'Editing a confirmed entry recalculates all predicted cycles that follow it.';
    document.getElementById('cycleDateInput').value = existing.startDate;
    document.getElementById('cycleEndDateInput').value = existing.endDate || '';
    deleteBtn.classList.remove('hide-el');
    setCycleStatusChip(existing.status);
  } else {
    heading.textContent = 'Log period';
    hint.textContent = 'Logging a confirmed period helps RishtaOS predict the next window more accurately. Future cycles are generated automatically from your cycle settings.';
    document.getElementById('cycleDateInput').value = '';
    document.getElementById('cycleEndDateInput').value = '';
    deleteBtn.classList.add('hide-el');
    setCycleStatusChip('confirmed');
  }

  openSheet('sheetAddCycle');
}

function setCycleStatusChip(status) {
  document.querySelectorAll('#cycleStatusChips .chip-opt').forEach(btn => {
    btn.classList.toggle('selected', btn.dataset.status === status);
  });
}

document.getElementById('cycleStatusChips').addEventListener('click', (e) => {
  const btn = e.target.closest('.chip-opt');
  if (!btn) return;
  setCycleStatusChip(btn.dataset.status);
});

document.getElementById('addCycleBtn').addEventListener('click', () => openAddCycleSheet());

document.getElementById('saveCycleBtn').addEventListener('click', () => {
  clearFieldErrors('sheetAddCycle');
  const startDate = document.getElementById('cycleDateInput').value;
  const endDateRaw = document.getElementById('cycleEndDateInput').value;
  const status = 'confirmed';

  if (!startDate) {
    document.getElementById('cycleDateInput').closest('.field').classList.add('has-error');
    return;
  }
  if (endDateRaw && daysBetween(startDate, endDateRaw) < 0) {
    document.getElementById('cycleEndDateInput').closest('.field').classList.add('has-error');
    return;
  }
  if (daysUntil(startDate) > 0) { showToast('Start date cannot be in the future.', 'error'); return; }
  const endDate = endDateRaw || addDays(startDate, ensurePeriodSettings().periodLength - 1);

  // Duplicate prevention: no two CONFIRMED entries may share a start date.
  if (status === 'confirmed') {
    const dupe = state.cycles.find(c => c.status === 'confirmed' && c.startDate === startDate && c.id !== editingCycleId);
    if (dupe) {
      document.getElementById('cycleDateInput').closest('.field').classList.add('has-error');
      document.getElementById('cycleDateInput').closest('.field').querySelector('.field-error').textContent = 'A confirmed period already starts on this date.';
      return;
    }
  }

  if (editingCycleId) {
    const idx = state.cycles.findIndex(c => c.id === editingCycleId);
    if (idx !== -1) {
      const wasPredicted = state.cycles[idx].status === 'predicted';
      state.cycles[idx] = {
        ...state.cycles[idx],
        startDate, endDate, status,
        confirmedAt: status === 'confirmed' ? (state.cycles[idx].confirmedAt || Date.now()) : null,
      };
      showToast(status === 'confirmed' && wasPredicted ? 'Confirmed. Future cycles recalculated.' : 'Entry updated.');
    }
  } else {
    state.cycles.push({ id: uid(), startDate, endDate, status, confirmedAt: status === 'confirmed' ? Date.now() : null });
    showToast(status === 'confirmed' ? 'Period saved.' : 'Prediction saved.');
  }

  saveState();
  closeSheet('sheetAddCycle');
  renderPeriod();
});

document.getElementById('deleteCycleBtn').addEventListener('click', async () => {
  if (!editingCycleId) return;
  const ok = await askConfirm('Delete this entry?', 'This cycle log will be removed. Future predictions will be recalculated.');
  if (!ok) return;
  state.cycles = state.cycles.filter(c => c.id !== editingCycleId);
  saveState();
  closeSheet('sheetAddCycle');
  renderPeriod();
  showToast('Entry removed.');
});

// ---------------------------------------------------------------------------
// Cycle settings sheet
// ---------------------------------------------------------------------------
document.getElementById('editCycleSettingsBtn').addEventListener('click', () => {
  ensurePeriodSettings();
  clearFieldErrors('sheetCycleSettings');
  document.getElementById('cycleLengthInput').value = state.periodSettings.cycleLength;
  document.getElementById('periodLengthInput').value = state.periodSettings.periodLength;
  openSheet('sheetCycleSettings');
});

document.getElementById('saveCycleSettingsBtn').addEventListener('click', () => {
  clearFieldErrors('sheetCycleSettings');
  const cycleLength = parseInt(document.getElementById('cycleLengthInput').value, 10);
  const periodLength = parseInt(document.getElementById('periodLengthInput').value, 10);

  let hasError = false;
  if (!Number.isFinite(cycleLength) || cycleLength < 15 || cycleLength > 60) {
    document.getElementById('cycleLengthInput').closest('.field').classList.add('has-error');
    hasError = true;
  }
  if (!Number.isFinite(periodLength) || periodLength < 1 || periodLength > 15) {
    document.getElementById('periodLengthInput').closest('.field').classList.add('has-error');
    hasError = true;
  }
  if (hasError) return;

  ensurePeriodSettings();
  state.periodSettings.cycleLength = cycleLength;
  state.periodSettings.periodLength = periodLength;
  saveState();
  closeSheet('sheetCycleSettings');
  renderPeriod();
  showToast('Cycle settings saved. Predictions recalculated.');
});

// ---------------------------------------------------------------------------
// PROFILE
// ---------------------------------------------------------------------------
function renderProfile() {
  const name = state.profile.name || 'Your Name';
  document.getElementById('profileAvatar').textContent = name.trim().charAt(0).toUpperCase() || 'R';
  document.getElementById('profileName').textContent = name;
  document.getElementById('profileCoupleSub').textContent = state.profile.partnerName
    ? `& ${state.profile.partnerName}`
    : "Add your partner’s name";
  document.getElementById('startDateSub').textContent = state.relationship.startDate
    ? formatDateHuman(state.relationship.startDate) + timeText(state.relationship.startTime)
    : 'Not set';
  document.getElementById('remindersToggle').checked = !!state.profile.reminders;
  document.getElementById('darkModeToggle').checked = state.profile.darkMode === true;
  const start = getStartDateTime();
  document.getElementById('statDays').textContent = start ? Math.max(0, Math.floor((Date.now() - start) / 86400000)) : 0;
  document.getElementById('statDates').textContent = state.specialDates.length;
  document.getElementById('statNotes').textContent = state.notes.length;
}

document.getElementById('editProfileBtn').addEventListener('click', () => {
  document.getElementById('profNameInput').value = state.profile.name;
  document.getElementById('profPartnerInput').value = state.profile.partnerName;
  document.getElementById('profBirthdayInput').value = state.profile.birthday;
  clearFieldErrors('sheetEditProfile');
  openSheet('sheetEditProfile');
});
document.getElementById('saveProfileBtn').addEventListener('click', () => {
  const name = document.getElementById('profNameInput').value.trim();
  clearFieldErrors('sheetEditProfile');
  if (!name) { document.getElementById('profNameInput').closest('.field').classList.add('has-error'); return; }
  state.profile.name = name;
  state.profile.partnerName = document.getElementById('profPartnerInput').value.trim();
  const bday = document.getElementById('profBirthdayInput').value;
  if (bday && bday !== state.profile.birthday) {
    // Auto-add as special date if not already present
    const exists = state.specialDates.some(sd => sd.title.toLowerCase().includes('birthday') && sd.date === bday);
    if (!exists) {
      state.specialDates.push({
        id: uid(), title: `${state.profile.partnerName || 'Partner'}’s Birthday`, date: bday, time: '',
        category: 'birthday', note: '', reminder: '3day', createdAt: Date.now(),
      });
    }
  }
  state.profile.birthday = bday;
  saveState();
  closeSheet('sheetEditProfile');
  showToast('Profile updated.');
  renderProfile();
  renderGreeting();
  renderComingUp();
});

document.getElementById('editStartDateBtn').addEventListener('click', () => openStartDateSheet());

document.getElementById('remindersToggle').addEventListener('change', (e) => {
  state.profile.reminders = e.target.checked;
  saveState();
  if (e.target.checked) requestNotificationPermission();
});
document.getElementById('darkModeToggle').addEventListener('change', (e) => {
  state.profile.darkMode = e.target.checked;
  applyTheme();
  saveState();
});

function applyTheme() {
  const isDark = state.profile.darkMode === true;
  document.documentElement.setAttribute('data-mode', isDark ? 'dark' : 'light');
  document.getElementById('darkModeToggle').checked = isDark;
  document.querySelector('meta[name="theme-color"]').setAttribute('content', isDark ? '#16060B' : '#FCEDE4');
}

// About
document.getElementById('aboutBtn').addEventListener('click', () => openSheet('sheetAbout'));

// Export
document.getElementById('exportDataBtn').addEventListener('click', async () => {
  const file = new File([JSON.stringify(state)], 'rishtaos-backup.json', { type: 'application/json' });
  if (navigator.canShare?.({ files: [file] })) { try { await navigator.share({ files: [file] }); } catch (e) {} return; }
  const blob = new Blob([JSON.stringify(state, null, 2)], { type: 'application/json' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = `rishtaos-backup-${new Date().toISOString().slice(0, 10)}.json`;
  document.body.appendChild(a);
  a.click();
  a.remove();
  URL.revokeObjectURL(url);
  showToast('Backup downloaded.');
});

// ---------------------------------------------------------------------------
// Import
// ---------------------------------------------------------------------------
let pendingImportData = null;
let pendingImportFileName = '';

function isValidRishtaBackup(obj) {
  if (!obj || typeof obj !== 'object') return false;
  if (!obj.profile || typeof obj.profile !== 'object') return false;
  if (!obj.relationship || typeof obj.relationship !== 'object') return false;
  if (!Array.isArray(obj.specialDates)) return false;
  if (!Array.isArray(obj.notes)) return false;
  if (!Array.isArray(obj.cycles)) return false;
  return true;
}

function resetImportSheetUI() {
  pendingImportData = null;
  pendingImportFileName = '';
  document.getElementById('importFileChipWrap').innerHTML = '';
  document.getElementById('importSummaryWrap').innerHTML = '';
  document.getElementById('importConfirmBtn').disabled = true;
  document.getElementById('importFileInput').value = '';
  document.getElementById('importDropZone').classList.remove('hide');
}

document.getElementById('importDataBtn').addEventListener('click', () => {
  resetImportSheetUI();
  openSheet('sheetImportData');
});

document.getElementById('importFileInput').addEventListener('change', (e) => {
  const file = e.target.files && e.target.files[0];
  if (!file) return;
  handleImportFile(file);
});

function handleImportFile(file) {
  pendingImportFileName = file.name;
  const chipWrap = document.getElementById('importFileChipWrap');
  const summaryWrap = document.getElementById('importSummaryWrap');
  const confirmBtn = document.getElementById('importConfirmBtn');

  chipWrap.innerHTML = `
    <div class="import-file-chip">
      <i class="fa-solid fa-file-code"></i>
      <span>${escapeHtml(file.name)}</span>
      <button id="importFileClear" aria-label="Remove file"><i class="fa-solid fa-xmark"></i></button>
    </div>`;
  document.getElementById('importFileClear').addEventListener('click', resetImportSheetUI);

  if (!file.name.toLowerCase().endsWith('.json') && file.type !== 'application/json') {
    summaryWrap.innerHTML = `<div class="import-summary" style="background:var(--accent-danger-soft);color:var(--accent-danger);"><i class="fa-solid fa-circle-exclamation"></i> This doesn't look like a .json file. Please choose a RishtaOS backup file.</div>`;
    confirmBtn.disabled = true;
    return;
  }

  const reader = new FileReader();
  reader.onload = () => {
    try {
      const parsed = JSON.parse(reader.result);
      if (!isValidRishtaBackup(parsed)) {
        summaryWrap.innerHTML = `<div class="import-summary" style="background:var(--accent-danger-soft);color:var(--accent-danger);"><i class="fa-solid fa-circle-exclamation"></i> This file doesn't match the RishtaOS backup format, so it can't be imported safely.</div>`;
        confirmBtn.disabled = true;
        pendingImportData = null;
        return;
      }
      [...parsed.specialDates, ...parsed.notes, ...parsed.cycles].forEach(x => {
        x.id = String(x.id || uid()).replace(/[^a-z0-9_-]/gi, '') || uid();
      });
      pendingImportData = parsed;
      const nameLine = parsed.profile.name ? `Profile for <strong>${escapeHtml(parsed.profile.name)}</strong>` : 'Profile (no name set)';
      summaryWrap.innerHTML = `
        <div class="import-summary">
          <i class="fa-solid fa-circle-check"></i> Valid RishtaOS backup found.
          <ul>
            <li><span>${nameLine}</span></li>
            <li><span>Your dates</span><span>${parsed.specialDates.length}</span></li>
            <li><span>Little things</span><span>${parsed.notes.length}</span></li>
            <li><span>Cycle logs</span><span>${parsed.cycles.length}</span></li>
          </ul>
        </div>`;
      confirmBtn.disabled = false;
    } catch (err) {
      summaryWrap.innerHTML = `<div class="import-summary" style="background:var(--accent-danger-soft);color:var(--accent-danger);"><i class="fa-solid fa-circle-exclamation"></i> This file couldn't be read as valid JSON. It may be corrupted.</div>`;
      confirmBtn.disabled = true;
      pendingImportData = null;
    }
  };
  reader.onerror = () => {
    summaryWrap.innerHTML = `<div class="import-summary" style="background:var(--accent-danger-soft);color:var(--accent-danger);"><i class="fa-solid fa-circle-exclamation"></i> Could not read this file. Please try again.</div>`;
    confirmBtn.disabled = true;
  };
  reader.readAsText(file);
}

// Drag & drop support on the drop zone
const importDropZone = document.getElementById('importDropZone');
['dragenter', 'dragover'].forEach(evt => {
  importDropZone.addEventListener(evt, (e) => {
    e.preventDefault();
    importDropZone.classList.add('drag-over');
  });
});
['dragleave', 'drop'].forEach(evt => {
  importDropZone.addEventListener(evt, (e) => {
    e.preventDefault();
    importDropZone.classList.remove('drag-over');
  });
});
importDropZone.addEventListener('drop', (e) => {
  const file = e.dataTransfer.files && e.dataTransfer.files[0];
  if (file) handleImportFile(file);
});

document.getElementById('importConfirmBtn').addEventListener('click', async () => {
  if (!pendingImportData) return;
  const ok = await askConfirm(
    'Replace current data?',
    `Importing "${pendingImportFileName}" will overwrite your current profile, dates, notes, and cycle history on this device. This cannot be undone.`
  );
  if (!ok) return;
  try {
    const wasDark = state.profile.darkMode === true;
    const savedDark = pendingImportData.profile?.darkMode;
    state = {
      ...structuredClone(DEFAULT_STATE),
      ...pendingImportData,
      profile: { ...DEFAULT_STATE.profile, ...(pendingImportData.profile || {}) },
      relationship: { ...DEFAULT_STATE.relationship, ...(pendingImportData.relationship || {}) },
      periodSettings: { ...DEFAULT_STATE.periodSettings, ...(pendingImportData.periodSettings || {}) },
    };
    state.profile.darkMode = typeof savedDark === 'boolean' ? savedDark : wasDark;
    migrateCycleData();
    saveState();
    closeSheet('sheetImportData');
    resetImportSheetUI();
    applyTheme();
    renderCurrentScreen();
    renderProfile();
    showToast('Backup imported successfully.');
  } catch (err) {
    console.error('RishtaOS: import failed', err);
    showToast('Something went wrong while importing. Nothing was changed.', 'error');
  }
});

// Reset
document.getElementById('resetDataBtn').addEventListener('click', async () => {
  const ok = await askConfirm('Erase everything?', 'This will permanently erase your profile, dates, notes, cycle history and chat from this device. This cannot be undone.');
  if (!ok) return;
  localStorage.removeItem(STORAGE_KEY);
  window.RishtaSync?.wipe();
  const keepDark = state.profile.darkMode === true;
  state = structuredClone(DEFAULT_STATE);
  state.profile.darkMode = keepDark;
  saveState();
  showToast('Everything was erased.');
  applyTheme();
  switchScreen('home');
  renderProfile();
});

// ---------------------------------------------------------------------------
// Notifications
// ---------------------------------------------------------------------------
function requestNotificationPermission() {
  showToast('Reminders on.');
}

document.getElementById('notifBtn').addEventListener('click', () => {
  const upcoming = getUpcomingDates().filter(d => d.daysLeft >= 0 && d.daysLeft <= 7);
  if (upcoming.length === 0) {
    showToast('No reminders due this week.');
  } else {
    showToast(`${upcoming.length} date${upcoming.length > 1 ? 's' : ''} coming up this week.`);
  }
});

// ---------------------------------------------------------------------------
// Onboarding
// ---------------------------------------------------------------------------
let obIndex = 0;
const obSlideCount = 3;

function initOnboarding() {
  const dotsWrap = document.getElementById('obDots');
  dotsWrap.innerHTML = Array.from({ length: obSlideCount }).map((_, i) =>
    `<div class="ob-dot ${i === 0 ? 'active' : ''}"></div>`).join('');
  updateObSlidePosition();
}
function updateObSlidePosition() {
  document.getElementById('obSlides').style.transform = '';
  document.querySelectorAll('.ob-slide').forEach((s, i) => {
    s.style.transform = `translateX(${(i - obIndex) * 100}%)`;
    s.style.position = i === obIndex ? 'relative' : 'absolute';
    s.style.opacity = i === obIndex ? '1' : '0';
  });
  document.querySelectorAll('.ob-dot').forEach((d, i) => d.classList.toggle('active', i === obIndex));
  document.getElementById('obNext').textContent = obIndex === obSlideCount - 1 ? "Get started" : 'Continue';
}
document.getElementById('obNext').addEventListener('click', () => {
  if (obIndex < obSlideCount - 1) { obIndex++; updateObSlidePosition(); }
  else completeOnboarding();
});
document.getElementById('obSkip').addEventListener('click', completeOnboarding);

function completeOnboarding() {
  localStorage.setItem(ONBOARD_KEY, '1');
  document.getElementById('onboarding').classList.add('hide');
  document.getElementById('app').classList.remove('hide');
  document.getElementById('bottomNav').classList.remove('hide');
  document.getElementById('fabAdd').classList.remove('hide');
  renderHome();
  updateFabVisibility();
  askForAlerts();
}

function checkReminders() {
  if (!state.profile.reminders) return;
  const lead = { '1day': 1, '3day': 3, '1week': 7 };
  const due = getUpcomingDates().filter(d => d.daysLeft >= 0 && d.daysLeft <= lead[d.reminder]);
  document.getElementById('notifDot').classList.toggle('hide', !due.length);
  if (due.length) showToast(`Reminder: ${due[0].title}, ${statusForDays(due[0].daysLeft).label.toLowerCase()}.`);
}
document.addEventListener('keydown', (e) => {
  if (e.key !== 'Escape') return;
  if (document.querySelector('.confirm-overlay.open')) return document.getElementById('confirmCancel').click();
  document.querySelectorAll('.sheet-overlay.open').forEach(o => closeSheet(o.id));
});

// ---------------------------------------------------------------------------
// Boot
// ---------------------------------------------------------------------------
function syncFromStorage() {
  state = loadState();
  applyTheme();
  if (!document.getElementById('app').classList.contains('hide')) { renderCurrentScreen(); renderProfile(); }
}
window.addEventListener('storage', (e) => { if (e.key === STORAGE_KEY || e.key === null) syncFromStorage(); });
window.addEventListener('pageshow', (e) => { if (e.persisted) syncFromStorage(); });

function boot() {
  migrateCycleData();
  applyTheme();

  setTimeout(() => {
    document.getElementById('splash').classList.add('hide');
    const onboarded = localStorage.getItem(ONBOARD_KEY);
    if (!onboarded) {
      document.getElementById('onboarding').classList.remove('hide');
      initOnboarding();
    } else {
      document.getElementById('app').classList.remove('hide');
      document.getElementById('bottomNav').classList.remove('hide');
      document.getElementById('fabAdd').classList.remove('hide');
      renderHome();
      updateFabVisibility();
      checkReminders();
      askForAlerts();
    }
  }, 900);

}

// 4.0 extras
function shortDay(s){return new Date(s+'T00:00:00').toLocaleDateString('en-IN',{day:'numeric',month:'short'})}
function timeText(t){if(!t)return '';const[h,m]=t.split(':').map(Number);return ` · ${h%12||12}:${pad(m)} ${h<12?'AM':'PM'}`}
// Heartbeat timeline: progress through the current year together
function renderDna(){
  const wrap=document.getElementById('healthSection'),start=getStartDateTime();
  if(!start){wrap.innerHTML='';return}
  const now=new Date(),at=n=>new Date(start.getFullYear()+n,start.getMonth(),start.getDate());
  let y=now.getFullYear()-start.getFullYear();if(at(y)>now)y--;y=Math.max(0,y);
  const p=Math.min(1,Math.max(0,(now-at(y))/(at(y+1)-at(y)))),left=Math.max(0,Math.ceil((at(y+1)-now)/864e5));
  let q='M-80 45';for(let x=-80;x<400;x+=80)q+=` H${x+18} q6 -10 12 0 H${x+38} l4 8 l7 -43 l7 55 l5 -20 H${x+66} q6 -12 12 0 H${x+80}`;
  const g=`<g class="dna-move"><path class="s1" d="${q}"/></g>`;
  wrap.innerHTML=`<div class="section-head"><h2 class="section-title">Our heartbeat</h2></div><div class="card"><svg class="dna" viewBox="0 0 320 80" role="img" aria-label="${Math.round(p*100)}% of year ${y+1}"><clipPath id="dnaClip"><rect class="dna-fill" width="${320*p}" height="80"/></clipPath><g class="dim">${g}</g><g clip-path="url(#dnaClip)">${g}</g></svg><div class="dna-meta"><b>Year ${y+1}</b><span>${left} day${left===1?'':'s'} to your anniversary</span></div></div>`;
}

// Notifications: native (Capacitor) when packaged, web otherwise
const nativeLN=()=>window.Capacitor?.Plugins?.LocalNotifications;
const CHANNEL='reminders';
const NATIVE_LOOK={channelId:CHANNEL,smallIcon:'ic_stat_rishta',iconColor:'#BF3B24'};
// Same reminder keeps the same id, so a re-sync never drops one that is already waiting.
function alertId(key){let h=0;for(const c of key)h=(h*31+c.charCodeAt(0))|0;return (h>>>0)%2000000000+1}
function alerts(){
  const out=[],lead={'1day':1,'3day':3,'1week':7};
  const at=(day,t)=>new Date(`${day}T${t||'09:00'}:00`);
  const add=(id,when,title,body)=>out.push({key:[id,when.getTime(),title,body].join('|'),at:when,title,body});
  getUpcomingDates().forEach(x=>{if(!(x.reminder in lead)||x.daysLeft<0)return;
    const days=[x.due];
    // yearly dates also get next year's alert, in case the app stays closed
    if(YEARLY.includes(x.category)){const n=new Date(x.due+'T00:00:00');n.setFullYear(n.getFullYear()+1);days.push(ymd(n))}
    days.forEach(day=>{
      add(x.id+'a',at(addDays(day,-lead[x.reminder])),x.title,`Coming up on ${shortDay(day)}`);
      add(x.id+'b',at(day,x.time),x.title,'It’s today')})});
  const c=getConfirmedCycles();
  if(c.length){const next=addDays(c[c.length-1].startDate,getAvgCycleLength());
    add('period',at(addDays(next,-2)),'Cycle reminder',`Period expected around ${shortDay(next)}`)}
  return out;
}
async function alertPermission(ask){
  try{const ln=nativeLN();
    if(ln){let s=(await ln.checkPermissions()).display;if(ask&&s!=='granted')s=(await ln.requestPermissions()).display;return s}
    if(!window.Notification)return 'unsupported';
    if(ask&&Notification.permission==='default')return await Notification.requestPermission();
    return Notification.permission;
  }catch(e){return 'unsupported'}
}
let channelReady=false,freshLaunch=true;
async function ensureChannel(ln){
  if(channelReady)return;
  // Android 8+: the channel controls sound and pop-up. Older versions reject this call.
  try{await ln.createChannel({id:CHANNEL,name:'Reminders',description:'Dates and cycle reminders',importance:4,visibility:0,vibration:true,lights:true,lightColor:'#F59A52'});channelReady=true}catch(e){}
}
let syncing=Promise.resolve();
function syncAlerts(){syncing=syncing.then(async()=>{
  const list=state.profile.reminders?alerts():[],ln=nativeLN();
  if(ln){
    const want=new Map(list.map(n=>[alertId(n.key),n]));
    const pending=(await ln.getPending()).notifications;
    const stale=pending.filter(n=>!want.has(Number(n.id)));
    if(stale.length)await ln.cancel({notifications:stale.map(n=>({id:Number(n.id)}))});
    if(await alertPermission()!=='granted')return;
    await ensureChannel(ln);
    // On each launch set every alarm again: a force-stop clears Android alarms.
    const have=new Set(freshLaunch?[]:pending.map(n=>Number(n.id)));
    const next=[...want].filter(([id,n])=>!have.has(id)&&n.at>Date.now()).sort((a,b)=>a[1].at-b[1].at).slice(0,60)
      .map(([id,n])=>({id,title:n.title,body:n.body,schedule:{at:n.at,allowWhileIdle:true},...NATIVE_LOOK}));
    if(next.length)await ln.schedule({notifications:next});
    freshLaunch=false;return}
  if(!window.Notification||Notification.permission!=='granted')return;
  const sent=JSON.parse(localStorage.getItem('rishtaos.sent')||'[]');
  list.filter(n=>n.at<=Date.now()&&Date.now()-n.at<864e5&&!sent.includes(n.key)).forEach(n=>{new Notification(n.title,{body:n.body});sent.push(n.key)});
  localStorage.setItem('rishtaos.sent',JSON.stringify(sent.slice(-100)));
}).catch(e=>console.warn(e))}
const BLOCKED_HELP='Blocked. Allow in phone Settings, Apps, RishtaOS, Notifications.';
async function showAlertStatus(){
  const s=await alertPermission(),el=document.getElementById('reminderStatus');
  el.textContent=!state.profile.reminders?'Off':s==='granted'?'On. Alerts for upcoming dates':s==='denied'?(nativeLN()?BLOCKED_HELP:'Blocked in browser settings'):s==='unsupported'?'Shown inside the app only':'Tap “Send test” to allow';
}
requestNotificationPermission=async function(){
  const ok=await alertPermission(true)==='granted';
  showToast(ok?'Notifications on.':'Alerts will show inside the app only.',ok?'success':'error');syncAlerts();showAlertStatus();
};
// Android 13+ shows no notification until the person allows it, so ask on first run.
async function askForAlerts(){
  if(!nativeLN()||!state.profile.reminders)return;
  if(String(await alertPermission()).startsWith('prompt'))await alertPermission(true);
  syncAlerts();showAlertStatus();
}
document.getElementById('testAlertBtn').addEventListener('click',async()=>{
  const s=await alertPermission(true);showAlertStatus();
  if(s!=='granted'){showToast(s==='denied'&&nativeLN()?BLOCKED_HELP:'This device or browser is not allowing notifications.','error');return}
  const note={title:'RishtaOS',body:'Notifications are working.'};
  try{const ln=nativeLN();
    if(ln){await ensureChannel(ln);await ln.schedule({notifications:[{id:2100000000,...note,...NATIVE_LOOK}]})}
    else new Notification(note.title,{body:note.body});
    showToast('Test sent.');syncAlerts();
  }catch(e){showToast('Could not send the test.','error')}
});
document.getElementById('remindersToggle').addEventListener('change',showAlertStatus);
document.addEventListener('visibilitychange',()=>{if(!document.hidden){syncAlerts();showAlertStatus()}});
const baseSave=saveState;saveState=function(){baseSave();syncAlerts()};
setInterval(syncAlerts,60000);
const baseRender=renderCurrentScreen;
renderCurrentScreen=function(){baseRender();if(currentScreen==='home')renderDna()};
syncAlerts();showAlertStatus();

boot();
