// HerdMaster by Anish — Dedicated Alerts / Upcoming Reminders View

import { collectReminders, formatDayLabel, formatShortDate } from '../models.js';
import { esc, showToast } from './components.js';
import { icon } from './icons.js';

export function renderRemindersView({ container, allCows, onOpenCow, onCompleteReminder }) {
  const items = collectReminders(allCows);
  const overdue = items.filter((i) => i.overdue);
  const soon = items.filter((i) => !i.overdue && i.days <= 7);
  const upcoming = items.filter((i) => !i.overdue && i.days > 7);

  const kindBadgeClass = (kind) => {
    if (kind === 'withdrawal') return 'badge-red';
    if (kind === 'calving') return 'badge-amber';
    if (kind === 'followup') return 'badge-neutral';
    return 'badge-green';
  };

  const renderGroup = (title, tone, list) => {
    if (!list.length) return '';
    return `
      <div class="group-heading ${tone}">
        <span>${esc(title)}</span>
        <span class="tabular">${list.length}</span>
      </div>
      <div class="card" style="padding:0;overflow:hidden;">
        ${list
          .map(
            (item, idx) => `
            <div class="reminder-mini-row" style="${idx === 0 ? 'border-top:0;' : ''}padding:12px 14px;">
              <button type="button" style="display:flex;align-items:center;gap:10px;flex:1;min-width:0;text-align:left;" data-rem-open="${esc(item.cowId)}">
                <span class="reminder-tag-id">${esc(item.cowId)}</span>
                <div class="reminder-mini-body">
                  <div style="display:flex;align-items:center;gap:6px;flex-wrap:wrap;margin-bottom:2px;">
                    <span class="badge ${kindBadgeClass(item.kind)}">${esc(item.kindLabel)}</span>
                    <span class="reminder-mini-due ${item.overdue ? 'overdue' : item.days <= 7 ? 'soon' : ''}">${esc(formatDayLabel(item.days))}</span>
                  </div>
                  <div class="reminder-mini-label">${esc(item.title)}</div>
                  <div class="text-sm text-muted">
                    ${esc(formatShortDate(item.date))}${item.detail ? ` • ${esc(item.detail)}` : ''}
                  </div>
                </div>
              </button>
              ${
                item.canComplete
                  ? `<button type="button" class="btn btn-soft btn-sm" data-rem-done='${esc(JSON.stringify({ kind: item.kind, cowId: item.cowId, treatmentId: item.treatmentId, reminderId: item.reminderId }))}' style="min-height:38px;">
                      ${icon('check')} Done
                    </button>`
                  : `<button type="button" class="icon-btn" data-rem-open="${esc(item.cowId)}" aria-label="Open cow ${esc(item.cowId)}" style="min-width:38px;height:38px;">
                      ${icon('chevronRight')}
                    </button>`
              }
            </div>
          `
          )
          .join('')}
      </div>
    `;
  };

  container.innerHTML = `
    <div class="view-header">
      <div>
        <h1 class="view-title">Alerts & Reminders</h1>
        <p class="view-subtitle">Calving dates, hoof follow-ups, withdrawal end dates & custom reminders</p>
      </div>
    </div>

    ${
      items.length === 0
        ? `<div class="empty-state">
            <div style="color:var(--status-green);">${icon('check')}</div>
            <h3>All clear!</h3>
            <p>No overdue or upcoming calving dates, follow-ups, withdrawals, or reminders right now.</p>
          </div>`
        : `${renderGroup('Overdue', 'tone-red', overdue)}
           ${renderGroup('Due Within 7 Days', 'tone-amber', soon)}
           ${renderGroup('Coming Up', '', upcoming)}`
    }
  `;

  container.querySelectorAll('[data-rem-open]').forEach((btn) => {
    btn.addEventListener('click', () => onOpenCow(btn.dataset.remOpen));
  });

  container.querySelectorAll('[data-rem-done]').forEach((btn) => {
    btn.addEventListener('click', async () => {
      const payload = JSON.parse(btn.dataset.remDone);
      await onCompleteReminder(payload);
      showToast('Marked done', 'success');
    });
  });
}
