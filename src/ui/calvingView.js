// HerdMaster by Anish — Calving Timeline View
// Active cows sorted by expected calving date (earliest first), with quick Log Calving & Set Due Date.

import {
  daysFromToday,
  evaluateCowStatus,
  formatDayLabel,
  formatShortDate,
  sortCowsById,
} from '../models.js';
import { esc, openModal, showToast } from './components.js';
import { openLogCalfModal } from './cowProfile.js';
import { icon } from './icons.js';

export function renderCalvingView({ container, allCows, onOpenCow, onUpdateCow, onCreateCow }) {
  const active = allCows.filter((c) => c.status === 'active');

  const withDate = active
    .filter((c) => c.expectedCalvingDate)
    .map((c) => ({ cow: c, days: daysFromToday(c.expectedCalvingDate) }))
    .sort((a, b) => a.cow.expectedCalvingDate.localeCompare(b.cow.expectedCalvingDate));

  const withoutDate = sortCowsById(active.filter((c) => !c.expectedCalvingDate));

  const groups = [
    { key: 'overdue', title: 'Overdue', tone: 'tone-red', items: withDate.filter((i) => i.days < 0) },
    { key: 'next14', title: 'Due Next 14 Days', tone: 'tone-amber', items: withDate.filter((i) => i.days >= 0 && i.days <= 14) },
    { key: 'next30', title: 'Due 15–30 Days', tone: 'tone-amber', items: withDate.filter((i) => i.days > 14 && i.days <= 30) },
    { key: 'later', title: 'Later', tone: '', items: withDate.filter((i) => i.days > 30) },
  ];

  const renderCard = ({ cow, days }) => {
    const st = evaluateCowStatus(cow);
    const cdClass = days < 0 ? 'overdue' : days <= 30 ? 'soon' : 'later';
    return `
      <div class="calving-card">
        <div class="calving-card-left" data-open-cow="${esc(cow.id)}" role="button" tabindex="0">
          <div class="cow-id-row">
            <span class="status-dot ${st.level}"></span>
            <span class="cow-brand-id" style="font-size:1.22rem;">${esc(cow.id)}</span>
            ${cow.earTag5 ? `<span class="cow-ear-tag">${esc(cow.earTag5)}</span>` : ''}
          </div>
          <div class="cow-sub-row mt-2" style="margin-top:4px;">
            <span>${esc(cow.breed || 'Breed unset')}</span>
            <span class="cow-sub-sep">•</span>
            <span>Due ${esc(formatShortDate(cow.expectedCalvingDate))}</span>
          </div>
          ${cow.notes ? `<div class="text-sm text-muted" style="margin-top:2px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;">${esc(cow.notes)}</div>` : ''}
        </div>
        <div style="display:flex;flex-direction:column;align-items:flex-end;gap:6px;flex-shrink:0;">
          <span class="calving-countdown ${cdClass}">${esc(formatDayLabel(days))}</span>
          <button type="button" class="btn btn-soft btn-sm" data-calved="${esc(cow.id)}" style="min-height:34px;">
            ${icon('plus')} Log Calf
          </button>
        </div>
      </div>
    `;
  };

  container.innerHTML = `
    <div class="view-header">
      <div>
        <h1 class="view-title">Calving Timeline</h1>
        <p class="view-subtitle">Sorted by expected calving date (earliest first)</p>
      </div>
    </div>

    ${
      withDate.length === 0
        ? `<div class="empty-state mb-3">
            <h3>No expected calving dates set</h3>
            <p>Tap a cow below to add her expected calving date so she appears on the timeline.</p>
          </div>`
        : groups
            .filter((g) => g.items.length > 0)
            .map(
              (g) => `
              <div class="group-heading ${g.tone}">
                <span>${esc(g.title)}</span>
                <span class="tabular">${g.items.length}</span>
              </div>
              ${g.items.map(renderCard).join('')}
            `
            )
            .join('')
    }

    ${
      withoutDate.length > 0
        ? `
      <div class="group-heading" style="margin-top:22px;">
        <span>No Due Date Set</span>
        <span class="tabular">${withoutDate.length}</span>
      </div>
      <div class="card" style="padding:8px 12px;">
        ${withoutDate
          .map(
            (cow) => `
            <div style="display:flex;align-items:center;justify-content:space-between;gap:10px;padding:8px 0;border-bottom:var(--bw) solid var(--border);">
              <button type="button" style="text-align:left;display:flex;align-items:center;gap:8px;flex:1;" data-open-cow="${esc(cow.id)}">
                <strong class="tabular" style="font-size:1.08rem;">${esc(cow.id)}</strong>
                <span class="text-sm text-muted">${esc(cow.breed || 'No breed')}</span>
              </button>
              <button type="button" class="btn btn-secondary btn-sm" data-set-due="${esc(cow.id)}" style="min-height:34px;">Set Date</button>
            </div>
          `
          )
          .join('')}
      </div>
    `
        : ''
    }
  `;

  // Wire listeners
  container.querySelectorAll('[data-open-cow]').forEach((el) => {
    el.addEventListener('click', () => onOpenCow(el.dataset.openCow));
  });

  container.querySelectorAll('[data-calved]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const damCow = allCows.find((c) => c.id === btn.dataset.calved);
      if (!damCow) return;
      openLogCalfModal({
        damCow,
        allCows,
        onSaveDam: onUpdateCow,
        onCreateCalfCow: onCreateCow,
      });
    });
  });

  container.querySelectorAll('[data-set-due]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const cow = allCows.find((c) => c.id === btn.dataset.setDue);
      if (!cow) return;
      const modal = openModal({
        title: `Set Expected Calving — ${cow.id}`,
        bodyHtml: `
          <div class="field">
            <label for="cv-due-input" class="field-label">Expected Calving Date</label>
            <input type="date" id="cv-due-input" class="input" value="${esc(cow.expectedCalvingDate)}" />
          </div>
        `,
        footHtml: `
          <div class="btn-row">
            <button type="button" class="btn btn-secondary" data-modal-close>Cancel</button>
            <button type="button" class="btn btn-primary" id="cv-due-save">${icon('check')} Save Date</button>
          </div>
        `,
      });
      modal.el.querySelector('#cv-due-save').addEventListener('click', async () => {
        const val = modal.el.querySelector('#cv-due-input').value;
        await onUpdateCow({ ...cow, expectedCalvingDate: val });
        showToast(`Updated calving date for ${cow.id}`, 'success');
        modal.close();
      });
    });
  });
}
