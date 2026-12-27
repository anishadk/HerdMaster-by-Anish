// HerdMaster by Anish — Main Application Controller
// Mobile-first, offline-first dairy herd manager PWA

import {
  analyzeUdder,
  collectReminders,
  computeStats,
  cowMatchesSearch,
  formatDayLabel,
  formatShortDate,
  hasCalvedThisSeason,
  isCalvingSoon,
  isLameOrTreatment,
  sortCowsById,
} from './models.js';
import {
  deleteCow,
  getAllCows,
  getAllThumbnailsMap,
  getPhotosForCow,
  getSettings,
  putCow,
  saveSettings,
} from './db.js';
import { buildSampleHerd } from './seed.js';
import { icon } from './ui/icons.js';
import { esc, renderCowCard, showToast } from './ui/components.js';
import { openQuickAddModal } from './ui/quickAdd.js';
import { renderCowProfileView } from './ui/cowProfile.js';
import { renderCalvingView } from './ui/calvingView.js';
import { renderRemindersView } from './ui/remindersView.js';
import { renderSettingsView } from './ui/settingsView.js';

const THEMES = ['light', 'dark', 'contrast'];
const THEME_META_COLOR = {
  light: '#1b5d39',
  dark: '#0f1511',
  contrast: '#000000',
};
const THEME_LABEL = {
  light: 'Light',
  dark: 'Dark',
  contrast: 'High',
};

const QUICK_FILTERS = [
  { id: 'all', label: 'All' },
  { id: 'lame', label: 'Lame / Treatment', tone: 'chip-danger' },
  { id: 'calving', label: 'Calving Soon', tone: 'chip-amber' },
  { id: 'threeTeat', label: '3-Teat' },
  { id: 'slowMilker', label: 'Slow Milkers' },
  { id: 'kicker', label: 'Kickers' },
  { id: 'alwaysLast', label: 'Always Last' },
  { id: 'calvedSeason', label: 'Calved This Season' },
];

const state = {
  cows: [],
  thumbs: {},
  settings: null,
  view: 'herd', // 'herd' | 'calving' | 'reminders' | 'settings' | 'cow'
  activeCowId: null,
  searchQuery: '',
  filter: 'all',
  remindersExpanded: true,
};

const mainEl = document.getElementById('main-content');
const themeBtn = document.getElementById('btn-theme-cycle');
const offlineBadge = document.getElementById('offline-badge');
const remindersBadge = document.getElementById('nav-reminders-badge');

// ==================== Theme Management ====================
function applyTheme(theme) {
  const valid = THEMES.includes(theme) ? theme : 'light';
  document.documentElement.setAttribute('data-theme', valid);
  try {
    localStorage.setItem('herdmaster_theme', valid);
  } catch (e) {}
  const meta = document.getElementById('meta-theme-color');
  if (meta) meta.setAttribute('content', THEME_META_COLOR[valid]);
  const iconName = valid === 'dark' ? 'moon' : valid === 'contrast' ? 'contrast' : 'sun';
  themeBtn.innerHTML = `${icon(iconName)}<span class="sr-only">${THEME_LABEL[valid]}</span>`;
  themeBtn.title = `Theme: ${THEME_LABEL[valid]} (tap to switch)`;
}

async function setTheme(theme) {
  state.settings = await saveSettings({ theme });
  applyTheme(theme);
  if (state.view === 'settings') renderCurrentView();
}

// ==================== Navigation & Routing ====================
function hydrateStaticIcons() {
  document.querySelectorAll('[data-icon]').forEach((el) => {
    el.innerHTML = icon(el.dataset.icon);
  });
}

function updateNavHighlight() {
  const navKey = state.view === 'cow' ? 'herd' : state.view;
  document.querySelectorAll('.bottom-nav .nav-btn').forEach((btn) => {
    btn.classList.toggle('active', btn.dataset.nav === navKey);
  });
}

function updateReminderBadge() {
  const reminders = collectReminders(state.cows);
  const count = reminders.length;
  if (count > 0) {
    remindersBadge.textContent = count > 99 ? '99+' : String(count);
    remindersBadge.classList.remove('hidden');
  } else {
    remindersBadge.classList.add('hidden');
  }
}

function navigate(view, cowId = null, pushHash = true) {
  state.view = view;
  state.activeCowId = cowId;
  if (pushHash) {
    const hash = view === 'cow' && cowId ? `#cow/${cowId}` : `#${view}`;
    if (window.location.hash !== hash) {
      window.location.hash = hash;
    }
  }
  updateNavHighlight();
  renderCurrentView();
  window.scrollTo({ top: 0, behavior: 'instant' });
}

function handleHashChange() {
  const raw = window.location.hash.replace(/^#/, '');
  if (!raw || raw === 'herd') {
    state.view = 'herd';
    state.activeCowId = null;
  } else if (raw === 'add') {
    state.view = 'herd';
    state.activeCowId = null;
    renderCurrentView();
    triggerQuickAdd();
    return;
  } else if (raw === 'calving' || raw === 'reminders' || raw === 'settings') {
    state.view = raw;
    state.activeCowId = null;
  } else if (raw.startsWith('cow/')) {
    const id = decodeURIComponent(raw.slice(4));
    state.view = 'cow';
    state.activeCowId = id;
  }
  updateNavHighlight();
  renderCurrentView();
}

// ==================== Herd List Helpers ====================
function matchesFilter(cow, filterId) {
  if (cow.status !== 'active') return false;
  switch (filterId) {
    case 'all':
      return true;
    case 'lame':
      return isLameOrTreatment(cow);
    case 'calving':
      return isCalvingSoon(cow, 30);
    case 'threeTeat':
      return analyzeUdder(cow).isThreeTeat;
    case 'slowMilker':
      return (cow.tags || []).includes('Slow Milker');
    case 'kicker':
      return (cow.tags || []).includes('Kicker');
    case 'alwaysLast':
      return (cow.tags || []).includes('Always Last');
    case 'calvedSeason':
      return hasCalvedThisSeason(cow, state.settings?.seasonStartDate);
    default:
      return true;
  }
}

function renderHerdListOnly() {
  const listEl = document.getElementById('herd-list-container');
  const countEl = document.getElementById('herd-showing-count');
  if (!listEl) return;

  const active = sortCowsById(state.cows.filter((c) => c.status === 'active'));
  const filtered = active.filter(
    (c) => matchesFilter(c, state.filter) && cowMatchesSearch(c, state.searchQuery)
  );

  // Also show archived matches if user is actively searching and found archived cows!
  const archivedMatches = state.searchQuery.trim()
    ? sortCowsById(
        state.cows.filter((c) => c.status !== 'active' && cowMatchesSearch(c, state.searchQuery))
      )
    : [];

  if (countEl) {
    const filterLabel = QUICK_FILTERS.find((f) => f.id === state.filter)?.label || 'All';
    countEl.textContent =
      state.filter === 'all' && !state.searchQuery.trim()
        ? `${filtered.length} cow${filtered.length === 1 ? '' : 's'} • Sorted 0000→9999`
        : `${filtered.length} match${filtered.length === 1 ? '' : 'es'} (${filterLabel})`;
  }

  if (filtered.length === 0 && archivedMatches.length === 0) {
    const isEmptyHerd = active.length === 0;
    listEl.innerHTML = `
      <div class="empty-state">
        <div style="opacity:0.5;">${icon('cow')}</div>
        <h3>${isEmptyHerd ? 'No cows added yet' : 'No matching cows'}</h3>
        <p>${
          isEmptyHerd
            ? 'Tap "Quick Add" to enter your first cow by 4-digit freeze-brand number.'
            : 'Try clearing your search or choosing the "All" filter chip.'
        }</p>
        ${
          isEmptyHerd
            ? `<button type="button" class="btn btn-primary" id="empty-quick-add">${icon('plus')} Quick Add First Cow</button>`
            : `<button type="button" class="btn btn-secondary" id="empty-reset-filter">Show All Cows</button>`
        }
      </div>
    `;
    const addBtn = listEl.querySelector('#empty-quick-add');
    if (addBtn) addBtn.addEventListener('click', triggerQuickAdd);
    const resetBtn = listEl.querySelector('#empty-reset-filter');
    if (resetBtn) {
      resetBtn.addEventListener('click', () => {
        state.filter = 'all';
        state.searchQuery = '';
        renderHerdView();
      });
    }
    return;
  }

  let html = filtered.map((c) => renderCowCard(c, state.thumbs[c.id])).join('');
  if (archivedMatches.length > 0) {
    html += `
      <div class="group-heading" style="margin-top:16px;">
        <span>Archived / Sold Matches</span>
        <span>${archivedMatches.length}</span>
      </div>
      ${archivedMatches.map((c) => renderCowCard(c, state.thumbs[c.id])).join('')}
    `;
  }
  listEl.innerHTML = html;

  listEl.querySelectorAll('[data-open-cow]').forEach((card) => {
    card.addEventListener('click', () => navigate('cow', card.dataset.openCow));
  });
}

// ==================== Main Herd Dashboard View ====================
function renderHerdView() {
  const stats = computeStats(state.cows, state.settings?.seasonStartDate);
  const reminders = collectReminders(state.cows);
  const overdueCount = reminders.filter((r) => r.overdue).length;
  const active = state.cows.filter((c) => c.status === 'active');

  const filterCount = (id) => active.filter((c) => matchesFilter(c, id)).length;

  mainEl.innerHTML = `
    <h1 class="sr-only">HerdMaster by Anish — Dairy Herd List</h1>

    <!-- Quick Count Bar -->
    <section class="stats-strip" aria-label="Herd quick counts">
      <button type="button" class="stat-tile tone-green ${state.filter === 'all' ? 'active-filter' : ''}" data-stat-filter="all">
        <span class="stat-value">${stats.total}</span>
        <span class="stat-label">Total Cows</span>
      </button>
      <button type="button" class="stat-tile tone-red ${state.filter === 'lame' ? 'active-filter' : ''}" data-stat-filter="lame">
        <span class="stat-value">${stats.lame}</span>
        <span class="stat-label">Currently Lame</span>
      </button>
      <button type="button" class="stat-tile ${state.filter === 'threeTeat' ? 'active-filter' : ''}" data-stat-filter="threeTeat">
        <span class="stat-value">${stats.threeTeat}</span>
        <span class="stat-label">3-Teat Count</span>
      </button>
      <button type="button" class="stat-tile tone-amber ${state.filter === 'calving' ? 'active-filter' : ''}" data-stat-filter="calving">
        <span class="stat-value">${stats.dueSoon}</span>
        <span class="stat-label">Due Soon</span>
      </button>
      <button type="button" class="stat-tile ${state.filter === 'calvedSeason' ? 'active-filter' : ''}" data-stat-filter="calvedSeason">
        <span class="stat-value">${stats.calvedSeason}</span>
        <span class="stat-label">Calved Season</span>
      </button>
    </section>

    <!-- Upcoming Reminders Banner -->
    ${
      reminders.length > 0
        ? `
      <section class="reminders-banner ${overdueCount > 0 ? 'has-overdue' : ''}" aria-label="Upcoming reminders">
        <button type="button" class="reminders-banner-head" id="btn-toggle-banner" aria-expanded="${state.remindersExpanded}">
          <span class="reminders-banner-title">
            ${icon(overdueCount > 0 ? 'alert' : 'bell')}
            <span>
              ${reminders.length} Upcoming Reminder${reminders.length === 1 ? '' : 's'}
              ${overdueCount > 0 ? `(${overdueCount} overdue)` : ''}
            </span>
          </span>
          <span style="display:inline-flex;transform:rotate(${state.remindersExpanded ? 180 : 0}deg);transition:transform 180ms ease;">
            ${icon('chevronDown')}
          </span>
        </button>
        ${
          state.remindersExpanded
            ? `
          <div class="reminders-banner-list">
            ${reminders
              .slice(0, 3)
              .map(
                (r) => `
                <button type="button" class="reminder-mini-row" data-banner-cow="${esc(r.cowId)}">
                  <span class="reminder-tag-id">${esc(r.cowId)}</span>
                  <div class="reminder-mini-body">
                    <div class="reminder-mini-label">${esc(r.title)}</div>
                    <div class="reminder-mini-due ${r.overdue ? 'overdue' : r.days <= 7 ? 'soon' : ''}">
                      ${esc(formatDayLabel(r.days))} • ${esc(formatShortDate(r.date))}
                    </div>
                  </div>
                  <span style="color:var(--ink-muted);display:inline-flex;">${icon('chevronRight')}</span>
                </button>
              `
              )
              .join('')}
          </div>
          ${
            reminders.length > 3
              ? `<div class="reminders-banner-foot">
                  <button type="button" class="btn btn-soft btn-sm" id="btn-see-all-rem">View all ${reminders.length} alerts</button>
                </div>`
              : ''
          }
        `
            : ''
        }
      </section>
    `
        : ''
    }

    <!-- Universal Instant Search -->
    <div class="search-row">
      <div class="search-input-wrap">
        <span class="search-icon">${icon('search')}</span>
        <input
          type="search"
          id="herd-search"
          class="search-input"
          placeholder="Search 4-digit ID, ear tag, breed, calf, notes…"
          value="${esc(state.searchQuery)}"
          autocomplete="off"
        />
        <button type="button" id="herd-search-clear" class="search-clear ${state.searchQuery ? '' : 'hidden'}" aria-label="Clear search">
          ${icon('x')}
        </button>
      </div>
    </div>

    <!-- Quick Filter Chips -->
    <div class="chip-scroll" role="tablist" aria-label="Quick herd filters">
      ${QUICK_FILTERS.map((f) => {
        const count = filterCount(f.id);
        return `
          <button
            type="button"
            class="chip ${f.tone || ''} ${state.filter === f.id ? 'selected' : ''}"
            data-filter="${f.id}"
            role="tab"
            aria-selected="${state.filter === f.id}"
          >
            ${esc(f.label)} <span class="chip-count">${count}</span>
          </button>
        `;
      }).join('')}
    </div>

    <!-- List Meta Bar -->
    <div class="list-meta-bar">
      <span id="herd-showing-count"></span>
      <button type="button" class="btn btn-soft btn-sm" id="btn-quick-add-inline" style="min-height:32px;padding:0 10px;font-size:0.8rem;">
        ${icon('plus')} Quick Add
      </button>
    </div>

    <!-- Sorted Herd Cards -->
    <div id="herd-list-container" class="herd-list"></div>
  `;

  renderHerdListOnly();

  // Wire events
  mainEl.querySelectorAll('[data-stat-filter]').forEach((btn) => {
    btn.addEventListener('click', () => {
      state.filter = btn.dataset.statFilter;
      renderHerdView();
    });
  });

  mainEl.querySelectorAll('[data-filter]').forEach((btn) => {
    btn.addEventListener('click', () => {
      state.filter = btn.dataset.filter;
      renderHerdView();
    });
  });

  const bannerToggle = mainEl.querySelector('#btn-toggle-banner');
  if (bannerToggle) {
    bannerToggle.addEventListener('click', () => {
      state.remindersExpanded = !state.remindersExpanded;
      renderHerdView();
    });
  }
  mainEl.querySelectorAll('[data-banner-cow]').forEach((btn) => {
    btn.addEventListener('click', () => navigate('cow', btn.dataset.bannerCow));
  });
  const seeAllBtn = mainEl.querySelector('#btn-see-all-rem');
  if (seeAllBtn) seeAllBtn.addEventListener('click', () => navigate('reminders'));

  const searchInput = mainEl.querySelector('#herd-search');
  const clearBtn = mainEl.querySelector('#herd-search-clear');
  searchInput.addEventListener('input', () => {
    state.searchQuery = searchInput.value;
    clearBtn.classList.toggle('hidden', !state.searchQuery);
    renderHerdListOnly();
  });
  clearBtn.addEventListener('click', () => {
    state.searchQuery = '';
    searchInput.value = '';
    clearBtn.classList.add('hidden');
    renderHerdListOnly();
    searchInput.focus();
  });

  mainEl.querySelector('#btn-quick-add-inline').addEventListener('click', triggerQuickAdd);
}

// ==================== Data Mutations ====================
async function reloadAllData() {
  const [cows, settings] = await Promise.all([getAllCows(), getSettings()]);
  state.cows = sortCowsById(cows);
  state.settings = settings;
  state.thumbs = await getAllThumbnailsMap(state.cows);
  applyTheme(settings.theme);
  updateReminderBadge();
  renderCurrentView();
}

async function handleSaveCow(cow) {
  const saved = await putCow(cow);
  const idx = state.cows.findIndex((c) => c.id === saved.id);
  if (idx >= 0) {
    state.cows[idx] = saved;
  } else {
    state.cows.push(saved);
  }
  state.cows = sortCowsById(state.cows);
  updateReminderBadge();
  renderCurrentView();
}

async function handleDeleteCow(id) {
  await deleteCow(id);
  state.cows = state.cows.filter((c) => c.id !== id);
  delete state.thumbs[id];
  updateReminderBadge();
}

async function handleRefreshThumb(cowId) {
  const cow = state.cows.find((c) => c.id === cowId);
  const photos = await getPhotosForCow(cowId);
  if (!photos.length) {
    delete state.thumbs[cowId];
  } else {
    const primary = cow?.primaryPhotoId ? photos.find((p) => p.id === cow.primaryPhotoId) : null;
    const chosen = primary || photos[0];
    state.thumbs[cowId] = chosen.thumbUrl || chosen.dataUrl;
  }
  if (state.view === 'cow' || state.view === 'herd') renderCurrentView();
}

async function handleAddCustomTag(tag) {
  const current = state.settings?.customTags || [];
  if (current.includes(tag)) return;
  state.settings = await saveSettings({ customTags: [...current, tag] });
}

async function handleSaveSettings(partial) {
  state.settings = await saveSettings(partial);
  if (partial.theme) applyTheme(partial.theme);
  renderCurrentView();
}

async function handleCompleteReminder(payload) {
  const cow = state.cows.find((c) => c.id === payload.cowId);
  if (!cow) return;
  if (payload.kind === 'followup') {
    const treatments = cow.treatments.map((t) =>
      t.id === payload.treatmentId ? { ...t, followUpDone: true } : t
    );
    await handleSaveCow({ ...cow, treatments });
  } else if (payload.kind === 'custom') {
    const reminders = cow.reminders.map((r) =>
      r.id === payload.reminderId ? { ...r, done: true } : r
    );
    await handleSaveCow({ ...cow, reminders });
  }
}

async function handleLoadSampleHerd() {
  const samples = buildSampleHerd();
  for (const cow of samples) {
    await putCow(cow);
  }
  await saveSettings({ seeded: true });
  await reloadAllData();
}

function triggerQuickAdd() {
  openQuickAddModal({
    getCows: () => state.cows,
    getSettings: () => state.settings,
    onSaveCow: handleSaveCow,
    onOpenCow: (id) => navigate('cow', id),
  });
}

// ==================== Master View Renderer ====================
function renderCurrentView() {
  updateNavHighlight();
  updateReminderBadge();

  if (state.view === 'herd') {
    renderHerdView();
  } else if (state.view === 'cow' && state.activeCowId) {
    renderCowProfileView({
      container: mainEl,
      cowId: state.activeCowId,
      allCows: state.cows,
      settings: state.settings,
      onBack: () => navigate('herd'),
      onNavigateCow: (id) => navigate('cow', id),
      onUpdateCow: handleSaveCow,
      onCreateCow: handleSaveCow,
      onDeleteCow: handleDeleteCow,
      onAddCustomTag: handleAddCustomTag,
      onRefreshThumb: handleRefreshThumb,
    });
  } else if (state.view === 'calving') {
    renderCalvingView({
      container: mainEl,
      allCows: state.cows,
      onOpenCow: (id) => navigate('cow', id),
      onUpdateCow: handleSaveCow,
      onCreateCow: handleSaveCow,
    });
  } else if (state.view === 'reminders') {
    renderRemindersView({
      container: mainEl,
      allCows: state.cows,
      onOpenCow: (id) => navigate('cow', id),
      onCompleteReminder: handleCompleteReminder,
    });
  } else if (state.view === 'settings') {
    renderSettingsView({
      container: mainEl,
      allCows: state.cows,
      thumbsMap: state.thumbs,
      settings: state.settings,
      onSetTheme: setTheme,
      onSaveSettings: handleSaveSettings,
      onOpenCow: (id) => navigate('cow', id),
      onReloadAll: reloadAllData,
      onLoadSampleHerd: handleLoadSampleHerd,
    });
  } else {
    renderHerdView();
  }
}

// ==================== Offline Indicator & Service Worker ====================
function updateOnlineStatus() {
  offlineBadge.classList.toggle('hidden', navigator.onLine);
}

async function registerServiceWorker() {
  if (!('serviceWorker' in navigator)) return;
  try {
    await navigator.serviceWorker.register('./sw.js', { scope: './' });
  } catch (err) {
    console.warn('Service worker registration failed:', err);
  }
}

// ==================== Bootstrap ====================
async function init() {
  hydrateStaticIcons();
  updateOnlineStatus();
  window.addEventListener('online', updateOnlineStatus);
  window.addEventListener('offline', updateOnlineStatus);
  window.addEventListener('hashchange', handleHashChange);

  // Header & Bottom Nav events
  document.getElementById('brand-home').addEventListener('click', () => navigate('herd'));
  document.getElementById('brand-home').addEventListener('keydown', (e) => {
    if (e.key === 'Enter' || e.key === ' ') navigate('herd');
  });

  themeBtn.addEventListener('click', async () => {
    const current = state.settings?.theme || 'light';
    const next = THEMES[(THEMES.indexOf(current) + 1) % THEMES.length];
    await setTheme(next);
    showToast(`Theme: ${next === 'light' ? 'Daylight' : next === 'dark' ? 'Parlour Dark' : 'High Contrast'}`, 'default', 1500);
  });

  document.querySelectorAll('.bottom-nav .nav-btn').forEach((btn) => {
    btn.addEventListener('click', () => navigate(btn.dataset.nav));
  });
  document.getElementById('nav-add').addEventListener('click', triggerQuickAdd);

  // Load settings & cows from IndexedDB
  const settings = await getSettings();
  let cows = await getAllCows();

  // Seed realistic starter herd ONLY once on brand-new empty device
  if (!settings.seeded && cows.length === 0) {
    const sample = buildSampleHerd();
    for (const c of sample) {
      await putCow(c);
    }
    state.settings = await saveSettings({ seeded: true });
    cows = await getAllCows();
  } else {
    state.settings = settings;
  }

  state.cows = sortCowsById(cows);
  state.thumbs = await getAllThumbnailsMap(state.cows);
  applyTheme(state.settings.theme);
  updateReminderBadge();

  handleHashChange();
  registerServiceWorker();
}

init().catch((err) => {
  console.error('HerdMaster failed to initialize:', err);
  mainEl.innerHTML = `
    <div class="empty-state">
      <h3>Unable to open local database</h3>
      <p>${esc(err?.message || 'Please check browser storage permissions and reload.')}</p>
    </div>
  `;
});
