// HerdMaster by Anish — Settings View
// Theme selector, Season Start Date, Custom Tags Manager, Archived Cows,
// JSON Backup Export/Import, CSV Export, Sample Data & Storage Info.

import { APP_SCHEMA_VERSION, DEFAULT_TRAIT_TAGS, cowsToCSV, sortCowsById, todayISO } from '../models.js';
import {
  DB_VERSION,
  clearAllData,
  estimateStorageUsage,
  exportFullBackup,
  formatBytes,
  importFullBackup,
} from '../db.js';
import { confirmDialog, esc, openModal, renderCowCard, showToast, triggerFileDownload } from './components.js';
import { icon } from './icons.js';

export async function renderSettingsView({
  container,
  allCows,
  thumbsMap,
  settings,
  onSetTheme,
  onSaveSettings,
  onOpenCow,
  onReloadAll,
  onLoadSampleHerd,
}) {
  const archived = sortCowsById(allCows.filter((c) => c.status !== 'active'));
  const usageInfo = await estimateStorageUsage();

  container.innerHTML = `
    <div class="view-header">
      <div>
        <h1 class="view-title">Settings</h1>
        <p class="view-subtitle">Display, backup, CSV export & archived records</p>
      </div>
    </div>

    <!-- Outdoor / Dark / High-Contrast Theme -->
    <section class="card">
      <div class="card-head">
        <h2 class="card-title">${icon('sun')} Display & Outdoor Readability</h2>
      </div>
      <div class="theme-grid">
        <button type="button" class="theme-option ${settings.theme === 'light' ? 'selected' : ''}" data-set-theme="light">
          ${icon('sun')}
          <span>Daylight</span>
        </button>
        <button type="button" class="theme-option ${settings.theme === 'dark' ? 'selected' : ''}" data-set-theme="dark">
          ${icon('moon')}
          <span>Dark</span>
        </button>
        <button type="button" class="theme-option ${settings.theme === 'contrast' ? 'selected' : ''}" data-set-theme="contrast">
          ${icon('contrast')}
          <span>High Contrast</span>
        </button>
      </div>
    </section>

    <!-- Backup & Export -->
    <section class="card">
      <div class="card-head">
        <h2 class="card-title">${icon('download')} Backup & Export</h2>
      </div>
      <p class="card-desc">All data is stored locally on this device in IndexedDB. Export regular backups so you never lose herd records or photos.</p>
      <div class="setting-action-list">
        <button type="button" class="btn btn-primary btn-block" id="btn-export-json">
          ${icon('download')} Export Backup (JSON)
        </button>
        <label class="btn btn-secondary btn-block" style="cursor:pointer;">
          ${icon('upload')} Import Backup (JSON)
          <input type="file" accept=".json,application/json" id="input-import-json" class="hidden" />
        </label>
        <button type="button" class="btn btn-soft btn-block" id="btn-export-csv">
          ${icon('file')} Export to CSV
        </button>
      </div>
    </section>

    <!-- Season Configuration -->
    <section class="card">
      <div class="card-head">
        <h2 class="card-title">${icon('calving')} Calving Season Start</h2>
      </div>
      <p class="card-desc">Used to calculate the "Calved This Season" count on the main dashboard.</p>
      <div class="field">
        <label for="set-season-start" class="field-label">Season Start Date</label>
        <input type="date" id="set-season-start" class="input" value="${esc(settings.seasonStartDate || `${new Date().getFullYear()}-01-01`)}" />
      </div>
    </section>

    <!-- Custom Tags Manager -->
    <section class="card">
      <div class="card-head">
        <h2 class="card-title">${icon('tag')} Custom Parlour Tags</h2>
      </div>
      <p class="card-desc">Built-in traits (${DEFAULT_TRAIT_TAGS.length}) are always available. Add custom tags for your farm below.</p>
      <div class="inline-add-row">
        <input type="text" id="set-custom-tag" class="input" placeholder="e.g. Twin Bearer, Dry Cow, Show Cow" />
        <button type="button" class="btn btn-soft" id="set-add-tag-btn">${icon('plus')} Add</button>
      </div>
      <div class="tag-manage-list">
        ${(settings.customTags || []).length
          ? settings.customTags
              .map(
                (t) => `
                <span class="tag-pill-del">
                  ${esc(t)}
                  <button type="button" data-remove-tag="${esc(t)}" aria-label="Remove tag ${esc(t)}">${icon('x')}</button>
                </span>
              `
              )
              .join('')
          : `<span class="text-sm text-muted">No custom tags added yet.</span>`}
      </div>
    </section>

    <!-- Archived / Sold / Culled Cows -->
    <section class="card">
      <div class="card-head">
        <h2 class="card-title">${icon('archive')} Sold / Culled / Archived (${archived.length})</h2>
      </div>
      <p class="card-desc">Hidden from the main herd list to keep daily work tidy while preserving full history and family tree links.</p>
      ${
        archived.length
          ? `<div class="herd-list">${archived.map((c) => renderCowCard(c, thumbsMap[c.id])).join('')}</div>`
          : `<p class="text-sm text-muted" style="margin:0;">No archived cows yet.</p>`
      }
    </section>

    <!-- Data Management -->
    <section class="card">
      <div class="card-head">
        <h2 class="card-title">${icon('settings')} Data Management</h2>
      </div>
      <div class="kv-row mb-3">
        <span class="kv-item">Active cows: <strong>${allCows.filter((c) => c.status === 'active').length}</strong></span>
        <span class="kv-item">Archived: <strong>${archived.length}</strong></span>
        <span class="kv-item">Schema: <strong>v${APP_SCHEMA_VERSION} (DB v${DB_VERSION})</strong></span>
        ${usageInfo ? `<span class="kv-item">Storage used: <strong>${esc(formatBytes(usageInfo.usage))}</strong></span>` : ''}
      </div>
      <div class="btn-row">
        <button type="button" class="btn btn-secondary btn-sm" id="btn-load-sample">Load Sample Herd</button>
        <button type="button" class="btn btn-danger btn-sm" id="btn-clear-all">${icon('trash')} Clear All Data</button>
      </div>
    </section>

    <div class="about-box">
      <strong>HerdMaster by Anish</strong> • Offline-First Dairy Herd PWA<br />
      Version 1.0 • Data stored privately on your device
    </div>
  `;

  // Theme buttons
  container.querySelectorAll('[data-set-theme]').forEach((btn) => {
    btn.addEventListener('click', () => onSetTheme(btn.dataset.setTheme));
  });

  // Season start date
  container.querySelector('#set-season-start').addEventListener('change', async (e) => {
    await onSaveSettings({ seasonStartDate: e.target.value });
    showToast('Season start date updated', 'success');
  });

  // Custom tags add/remove
  const addTag = async () => {
    const input = container.querySelector('#set-custom-tag');
    const val = input.value.trim();
    if (!val) return;
    const next = [...new Set([...(settings.customTags || []), val])];
    await onSaveSettings({ customTags: next });
    input.value = '';
    showToast(`Added tag "${val}"`, 'success');
  };
  container.querySelector('#set-add-tag-btn').addEventListener('click', addTag);
  container.querySelector('#set-custom-tag').addEventListener('keydown', (e) => {
    if (e.key === 'Enter') {
      e.preventDefault();
      addTag();
    }
  });
  container.querySelectorAll('[data-remove-tag]').forEach((btn) => {
    btn.addEventListener('click', async () => {
      const target = btn.dataset.removeTag;
      await onSaveSettings({ customTags: (settings.customTags || []).filter((t) => t !== target) });
      showToast(`Removed tag "${target}"`, 'default');
    });
  });

  // Archived cow links
  container.querySelectorAll('[data-open-cow]').forEach((btn) => {
    btn.addEventListener('click', () => onOpenCow(btn.dataset.openCow));
  });

  // Export JSON
  container.querySelector('#btn-export-json').addEventListener('click', async () => {
    try {
      const backup = await exportFullBackup();
      const json = JSON.stringify(backup, null, 2);
      const fname = `herdmaster-backup-${todayISO()}.json`;
      triggerFileDownload(json, fname, 'application/json');
      showToast(`Exported ${backup.cows.length} cows (${backup.photos.length} photos)`, 'success');
    } catch (err) {
      showToast(`Export failed: ${err.message}`, 'error');
    }
  });

  // Import JSON (Merge or Replace choice modal)
  container.querySelector('#input-import-json').addEventListener('change', async (e) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    try {
      const text = await file.text();
      const parsed = JSON.parse(text);
      if (!Array.isArray(parsed.cows)) {
        throw new Error('This JSON file does not contain a valid cows backup.');
      }

      const photoCount = Array.isArray(parsed.photos) ? parsed.photos.length : 0;
      const modal = openModal({
        title: 'Import Backup (JSON)',
        bodyHtml: `
          <p style="margin-top:0;">Found <strong>${parsed.cows.length} cow records</strong> and <strong>${photoCount} photos</strong> (Schema v${esc(parsed.schemaVersion || 1)}).</p>
          <p class="text-sm text-muted">Choose how to import:</p>
          <ul class="text-sm text-muted" style="padding-left:18px;line-height:1.6;">
            <li><strong>Merge</strong>: Adds new cows and updates matching IDs while keeping other cows on this device.</li>
            <li><strong>Replace</strong>: Clears current herd on this device and restores the backup exactly.</li>
          </ul>
        `,
        footHtml: `
          <div class="btn-row">
            <button type="button" class="btn btn-primary" id="imp-merge">Merge Backup</button>
            <button type="button" class="btn btn-danger" id="imp-replace">Replace All</button>
          </div>
          <button type="button" class="btn btn-secondary btn-sm" data-modal-close>Cancel</button>
        `,
      });

      modal.el.querySelector('#imp-merge').addEventListener('click', async () => {
        const res = await importFullBackup(parsed, 'merge');
        modal.close();
        await onReloadAll();
        showToast(`Merged ${res.cowsImported} cows & ${res.photosImported} photos`, 'success');
      });

      modal.el.querySelector('#imp-replace').addEventListener('click', async () => {
        const ok = await confirmDialog({
          title: 'Replace all existing data?',
          message: 'Current cows and photos on this device will be replaced with the imported backup.',
          confirmText: 'Replace All',
          danger: true,
        });
        if (!ok) return;
        const res = await importFullBackup(parsed, 'replace');
        modal.close();
        await onReloadAll();
        showToast(`Restored ${res.cowsImported} cows & ${res.photosImported} photos`, 'success');
      });
    } catch (err) {
      showToast(`Import failed: ${err.message}`, 'error', 4000);
    }
  });

  // Export CSV
  container.querySelector('#btn-export-csv').addEventListener('click', () => {
    const csv = cowsToCSV(allCows);
    const fname = `herdmaster-herd-${todayISO()}.csv`;
    triggerFileDownload(csv, fname, 'text/csv;charset=utf-8');
    showToast(`Exported ${allCows.length} cows to CSV`, 'success');
  });

  // Load sample herd
  container.querySelector('#btn-load-sample').addEventListener('click', async () => {
    const ok = await confirmDialog({
      title: 'Load sample herd?',
      message: 'Adds 9 example dairy cows (including archived Dam 0088, 3-teat, lame/withdrawal, and calving examples) so you can explore all features. Existing cows with different IDs are kept.',
      confirmText: 'Load Sample',
    });
    if (!ok) return;
    await onLoadSampleHerd();
    showToast('Sample herd loaded', 'success');
  });

  // Clear all data
  container.querySelector('#btn-clear-all').addEventListener('click', async () => {
    const ok = await confirmDialog({
      title: 'Clear ALL herd data?',
      message: 'This permanently deletes every cow record and photo stored on this device. Export a JSON backup first if you want to keep anything!',
      confirmText: 'Delete Everything',
      danger: true,
    });
    if (!ok) return;
    await clearAllData();
    await onSaveSettings({ seeded: true });
    await onReloadAll();
    showToast('All herd data cleared', 'default');
  });
}
