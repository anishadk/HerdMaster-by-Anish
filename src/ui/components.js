// HerdMaster by Anish — Shared UI Components & Helpers

import {
  QUARTER_KEYS,
  QUARTER_LABELS,
  analyzeUdder,
  calculateAge,
  daysFromToday,
  evaluateCowStatus,
  formatDayLabel,
  formatShortDate,
  getActiveWithdrawals,
} from '../models.js';
import { icon } from './icons.js';

export function esc(str) {
  return String(str ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

// Toast notifications
export function showToast(message, tone = 'default', durationMs = 2800) {
  const root = document.getElementById('toast-root');
  if (!root) return;
  const el = document.createElement('div');
  el.className = `toast ${tone !== 'default' ? `tone-${tone}` : ''}`;
  el.innerHTML = `<span>${esc(message)}</span>`;
  root.appendChild(el);
  setTimeout(() => {
    el.style.opacity = '0';
    el.style.transition = 'opacity 200ms ease';
    setTimeout(() => el.remove(), 220);
  }, durationMs);
}

// Modal Sheet helper
export function openModal({ title, bodyHtml, footHtml = '', onClose = null, wide = false }) {
  const root = document.getElementById('modal-root');
  if (!root) return null;

  const backdrop = document.createElement('div');
  backdrop.className = 'modal-backdrop';
  backdrop.innerHTML = `
    <div class="modal-sheet" role="dialog" aria-modal="true" style="${wide ? 'max-width:680px' : ''}">
      <div class="modal-head">
        <h2 class="modal-title">${esc(title)}</h2>
        <button type="button" class="icon-btn" data-modal-close aria-label="Close">
          ${icon('x')}
        </button>
      </div>
      <div class="modal-body">${bodyHtml}</div>
      ${footHtml ? `<div class="modal-foot">${footHtml}</div>` : ''}
    </div>
  `;

  function close() {
    backdrop.remove();
    document.removeEventListener('keydown', onKey);
    if (typeof onClose === 'function') onClose();
  }

  function onKey(e) {
    if (e.key === 'Escape') close();
  }

  backdrop.addEventListener('click', (e) => {
    if (e.target === backdrop || e.target.closest('[data-modal-close]')) {
      close();
    }
  });
  document.addEventListener('keydown', onKey);
  root.appendChild(backdrop);

  return { el: backdrop, close };
}

export function confirmDialog({ title, message, confirmText = 'Confirm', danger = false }) {
  return new Promise((resolve) => {
    let settled = false;
    const done = (val) => {
      if (settled) return;
      settled = true;
      resolve(val);
    };
    const modal = openModal({
      title,
      bodyHtml: `<p style="margin:0; font-size:0.98rem; line-height:1.5;">${esc(message)}</p>`,
      footHtml: `
        <div class="btn-row">
          <button type="button" class="btn btn-secondary" data-act="cancel">Cancel</button>
          <button type="button" class="btn ${danger ? 'btn-danger-solid' : 'btn-primary'}" data-act="ok">${esc(confirmText)}</button>
        </div>
      `,
      onClose: () => done(false),
    });
    modal.el.querySelector('[data-act="cancel"]').addEventListener('click', () => {
      done(false);
      modal.close();
    });
    modal.el.querySelector('[data-act="ok"]').addEventListener('click', () => {
      done(true);
      modal.close();
    });
  });
}

// Photo Lightbox
export function openLightbox(photo, isPrimary, { onSetPrimary, onDelete } = {}) {
  const root = document.getElementById('lightbox-root');
  if (!root) return;
  root.innerHTML = '';

  const wrap = document.createElement('div');
  wrap.className = 'lightbox-backdrop';
  wrap.innerHTML = `
    <img src="${photo.dataUrl}" alt="Cow photo" class="lightbox-img" />
    <div class="lightbox-bar">
      ${onSetPrimary && !isPrimary ? `<button type="button" class="btn btn-primary btn-sm" data-lb="primary">${icon('star')} Set Cover</button>` : ''}
      ${onDelete ? `<button type="button" class="btn btn-danger-solid btn-sm" data-lb="delete">${icon('trash')} Delete</button>` : ''}
      <button type="button" class="btn btn-secondary btn-sm" data-lb="close">${icon('x')} Close</button>
    </div>
  `;

  function close() {
    wrap.remove();
  }

  wrap.addEventListener('click', async (e) => {
    if (e.target === wrap || e.target.closest('[data-lb="close"]')) {
      close();
    } else if (e.target.closest('[data-lb="primary"]')) {
      await onSetPrimary();
      close();
    } else if (e.target.closest('[data-lb="delete"]')) {
      const ok = await confirmDialog({
        title: 'Delete photo?',
        message: 'This will remove the photo from this cow record.',
        confirmText: 'Delete',
        danger: true,
      });
      if (ok) {
        await onDelete();
        close();
      }
    }
  });

  root.appendChild(wrap);
}

// Main Herd List Cow Card
export function renderCowCard(cow, thumbUrl) {
  const status = evaluateCowStatus(cow);
  const udder = analyzeUdder(cow);
  const age = calculateAge(cow.birthDate);
  const withdrawals = getActiveWithdrawals(cow).sort((a, b) =>
    b.withdrawalEndDate.localeCompare(a.withdrawalEndDate)
  );
  const calvingDays = cow.status === 'active' && cow.expectedCalvingDate ? daysFromToday(cow.expectedCalvingDate) : null;

  const badges = [];
  if (cow.status !== 'active') {
    badges.push(`<span class="badge badge-neutral">${esc(cow.status.toUpperCase())}</span>`);
  }
  if (udder.blindBadge) {
    badges.push(`<span class="badge badge-blind">${esc(udder.blindBadge)}</span>`);
  }
  if (udder.issueBadge) {
    badges.push(`<span class="badge badge-red">${esc(udder.issueBadge)}</span>`);
  }
  if (withdrawals.length > 0 && cow.status === 'active') {
    badges.push(`<span class="badge badge-red">Withdrawal until ${esc(formatShortDate(withdrawals[0].withdrawalEndDate))}</span>`);
  }
  if (status.level === 'red' && !udder.issueBadge && withdrawals.length === 0 && status.reasons[0]) {
    badges.push(`<span class="badge badge-red">${esc(status.reasons[0])}</span>`);
  }
  if (calvingDays !== null && calvingDays <= 30) {
    badges.push(`<span class="badge ${calvingDays < 0 ? 'badge-red' : 'badge-amber'}">Calving ${esc(formatDayLabel(calvingDays))}</span>`);
  }
  // Display up to 2 extra parlour trait badges (skip 3-Teat if already shown by blindBadge)
  const extraTags = (cow.tags || []).filter((t) => !(t === '3-Teat' && udder.blindBadge));
  for (const tag of extraTags.slice(0, 2)) {
    badges.push(`<span class="badge badge-neutral">${esc(tag)}</span>`);
  }
  if (extraTags.length > 2) {
    badges.push(`<span class="badge badge-neutral">+${extraTags.length - 2}</span>`);
  }

  const subParts = [];
  if (cow.breed) subParts.push(esc(cow.breed));
  if (age) subParts.push(esc(age));
  if (cow.coatColour) subParts.push(esc(cow.coatColour));
  if (
    cow.colourNotes &&
    cow.colourNotes.trim().toLowerCase() !== (cow.coatColour || '').trim().toLowerCase()
  ) {
    subParts.push(esc(cow.colourNotes));
  }

  return `
    <button type="button" class="cow-card ${cow.status !== 'active' ? 'is-archived' : ''}" data-open-cow="${esc(cow.id)}">
      <div class="cow-thumb">
        ${thumbUrl ? `<img src="${thumbUrl}" alt="Cow ${esc(cow.id)}" loading="lazy" />` : icon('cow')}
      </div>
      <div class="cow-card-main">
        <div class="cow-id-row">
          <span class="status-dot ${status.level}" title="${esc(status.label)}" aria-label="Status: ${esc(status.label)}"></span>
          <span class="cow-brand-id">${esc(cow.id)}</span>
          ${cow.earTag5 ? `<span class="cow-ear-tag">Tag ${esc(cow.earTag5)}</span>` : ''}
        </div>
        ${subParts.length ? `<div class="cow-sub-row">${subParts.join('<span class="cow-sub-sep">•</span>')}</div>` : `<div class="cow-sub-row text-muted">Tap to add breed & details</div>`}
        ${badges.length ? `<div class="cow-badges">${badges.join('')}</div>` : ''}
      </div>
      <div class="cow-card-chevron">${icon('chevronRight')}</div>
    </button>
  `;
}

// Interactive 2x2 Udder / Teat Grid
export function renderUdderGrid(udder) {
  const stateLabel = {
    normal: 'Normal',
    blind: 'Blind / 3-Teat',
    issue: 'Active Issue',
  };

  return `
    <div class="udder-legend">
      <span class="udder-legend-item"><span class="legend-swatch normal"></span> Normal</span>
      <span class="udder-legend-item"><span class="legend-swatch blind"></span> Blind / 3-Teat</span>
      <span class="udder-legend-item"><span class="legend-swatch issue"></span> Active Issue / Mastitis</span>
    </div>
    <div class="udder-grid-wrap">
      <div class="udder-orientation">▲ Front (Head)</div>
      <div class="udder-grid" role="group" aria-label="Udder quarter status tracker">
        ${QUARTER_KEYS.map((q) => {
          const st = udder?.[q] || 'normal';
          return `
            <button
              type="button"
              class="quarter-btn status-${st}"
              data-quarter="${q}"
              aria-label="${QUARTER_LABELS[q]} (${q}): ${stateLabel[st]}. Tap to change."
            >
              <span class="quarter-code">${q}</span>
              <span class="quarter-name">${QUARTER_LABELS[q]}</span>
              <span class="quarter-status">${stateLabel[st]}</span>
            </button>
          `;
        }).join('')}
      </div>
      <div class="udder-orientation">▼ Back (Tail)</div>
    </div>
  `;
}

// Coat / Colour quick-select chips with subtle visual swatches
const COAT_SWATCH_CLASS = {
  'Black & White': 'swatch-bw',
  'Pure Black': 'swatch-black',
  'White / Blue': 'swatch-wb',
  Red: 'swatch-red',
  'Black Belted': 'swatch-black-belted',
  'Red Belted': 'swatch-red-belted',
};

export function renderCoatColourChips(options, selected = '', dataAttr = 'data-coat-colour') {
  return `
    <div class="coat-chip-grid" role="group" aria-label="Quick-select coat colour">
      ${options
        .map((colour) => {
          const active = selected === colour;
          const swatchCls = COAT_SWATCH_CLASS[colour] || '';
          return `
            <button
              type="button"
              class="coat-chip ${active ? 'active' : ''}"
              ${dataAttr}="${esc(colour)}"
              aria-pressed="${active}"
            >
              <span class="coat-swatch ${swatchCls}" aria-hidden="true"></span>
              <span>${esc(colour)}</span>
            </button>
          `;
        })
        .join('')}
    </div>
  `;
}

// Download helper for JSON / CSV exports
export function triggerFileDownload(content, filename, mimeType) {
  const blob = new Blob([content], { type: mimeType });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  setTimeout(() => {
    a.remove();
    URL.revokeObjectURL(url);
  }, 250);
}
