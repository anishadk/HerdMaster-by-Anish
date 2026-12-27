// HerdMaster by Anish — Full Cow Profile View
// Covers Photos, Visual ID/Age, Interactive 2x2 Udder Grid, Parlour Tags,
// Bidirectional Family Tree, Health/Lameness Timeline, Custom Reminders, and Archive Status.

import {
  ARCHIVE_STATUSES,
  BREEDS,
  COAT_COLOURS,
  CALVING_EASE_OPTIONS,
  QUARTER_KEYS,
  QUARTER_STATES,
  TREATMENT_PRESETS,
  analyzeUdder,
  calculateAge,
  cleanBrandId,
  daysFromToday,
  evaluateCowStatus,
  formatDayLabel,
  formatShortDate,
  getFamilyLinks,
  isValidBrandId,
  normalizeCow,
  sortCowsById,
  todayISO,
  uid,
} from '../models.js';
import { addPhoto, deletePhoto, getAllTagOptions, getPhotosForCow } from '../db.js';
import { compressCowPhoto } from '../images.js';
import {
  confirmDialog,
  esc,
  openLightbox,
  openModal,
  renderCoatColourChips,
  renderUdderGrid,
  showToast,
} from './components.js';
import { icon } from './icons.js';

// Shared helper to open the Log New Calf / Offspring modal (also used by Calving Timeline!)
export function openLogCalfModal({ damCow, allCows, defaultDate = todayISO(), onSaveDam, onCreateCalfCow }) {
  const modal = openModal({
    title: `Log Calf for ${damCow.id}`,
    bodyHtml: `
      <form id="calf-form" novalidate>
        <div class="field mb-3">
          <label for="calf-tag" class="field-label">Calf Tag Number <span class="field-req">*</span></label>
          <input type="text" id="calf-tag" class="input tabular" placeholder="4-digit ID (e.g. 0615) or 5-digit ear tag" required />
          <div id="calf-err" class="field-error hidden"></div>
        </div>
        <div class="form-grid form-grid-2 mb-3">
          <div class="field">
            <label for="calf-sex" class="field-label">Sex</label>
            <select id="calf-sex" class="select">
              <option value="Heifer">Heifer</option>
              <option value="Bull">Bull</option>
            </select>
          </div>
          <div class="field">
            <label for="calf-dob" class="field-label">Birth Date</label>
            <input type="date" id="calf-dob" class="input" value="${esc(defaultDate)}" />
          </div>
        </div>
        <div class="field mb-3">
          <label for="calf-ease" class="field-label">Calving Ease</label>
          <select id="calf-ease" class="select">
            ${CALVING_EASE_OPTIONS.map((o) => `<option value="${esc(o)}">${esc(o)}</option>`).join('')}
          </select>
        </div>
        <div class="field mb-3">
          <label for="calf-notes" class="field-label">Notes (optional)</label>
          <textarea id="calf-notes" class="textarea" placeholder="Birth weight, vigour, colostrum note…"></textarea>
        </div>
        <label class="checkbox-row" id="calf-add-herd-row">
          <input type="checkbox" id="calf-add-herd" />
          <span>Also add calf as a new cow in the herd list (if 4-digit ID)</span>
        </label>
        <label class="checkbox-row">
          <input type="checkbox" id="calf-clear-due" checked />
          <span>Clear expected calving date & update last calved date</span>
        </label>
      </form>
    `,
    footHtml: `
      <div class="btn-row">
        <button type="button" class="btn btn-secondary" data-modal-close>Cancel</button>
        <button type="button" class="btn btn-primary" id="calf-save-btn">${icon('check')} Save Calf</button>
      </div>
    `,
  });

  const el = modal.el;
  el.querySelector('#calf-save-btn').addEventListener('click', async () => {
    const rawTag = el.querySelector('#calf-tag').value.trim();
    const errEl = el.querySelector('#calf-err');
    if (!rawTag) {
      errEl.textContent = 'Enter the calf tag number.';
      errEl.classList.remove('hidden');
      return;
    }

    const birthDate = el.querySelector('#calf-dob').value || todayISO();
    const sex = el.querySelector('#calf-sex').value;
    const calvingEase = el.querySelector('#calf-ease').value;
    const notes = el.querySelector('#calf-notes').value.trim();
    const addToHerd = el.querySelector('#calf-add-herd').checked;
    const clearDue = el.querySelector('#calf-clear-due').checked;

    const entry = {
      id: uid('off'),
      tagNumber: rawTag,
      sex,
      birthDate,
      calvingEase,
      notes,
    };

    const updatedDam = {
      ...damCow,
      offspring: [...(damCow.offspring || []), entry],
      lastCalvedDate: birthDate >= (damCow.lastCalvedDate || '') ? birthDate : damCow.lastCalvedDate,
      expectedCalvingDate: clearDue ? '' : damCow.expectedCalvingDate,
    };
    await onSaveDam(updatedDam);

    if (addToHerd && onCreateCalfCow) {
      const padded = /^\d{1,4}$/.test(rawTag) ? cleanBrandId(rawTag) : '';
      if (isValidBrandId(padded) && !allCows.some((c) => c.id === padded)) {
        const calfCow = normalizeCow({
          id: padded,
          breed: damCow.breed || '',
          birthDate,
          damTag: damCow.id,
          notes: `Born from Dam ${damCow.id} (${sex}, ${calvingEase})`,
        });
        await onCreateCalfCow(calfCow);
        showToast(`Logged calf ${rawTag} and added to herd as ${padded}!`, 'success');
      } else {
        showToast(`Logged calf ${rawTag} on Dam ${damCow.id}`, 'success');
      }
    } else {
      showToast(`Logged calf ${rawTag} on Dam ${damCow.id}`, 'success');
    }

    modal.close();
  });
}

// Treatment modal (create or edit)
function openTreatmentModal({ cow, existing = null, onSave }) {
  const trt = existing || {
    id: uid('trt'),
    date: todayISO(),
    reason: '',
    legs: [],
    isActive: true,
    followUpDate: '',
    followUpDone: false,
    withdrawalEndDate: '',
    notes: '',
  };
  const selectedLegs = new Set(trt.legs || []);

  const modal = openModal({
    title: existing ? 'Edit Treatment Log' : `Log Treatment — ${cow.id}`,
    bodyHtml: `
      <form id="trt-form" novalidate>
        <div class="field mb-3">
          <span class="field-label">Quick Presets</span>
          <div class="tag-chip-grid">
            ${TREATMENT_PRESETS.map(
              (p) => `<button type="button" class="trait-chip" style="min-height:36px;font-size:0.8rem;" data-preset="${esc(p)}">${esc(p)}</button>`
            ).join('')}
          </div>
        </div>

        <div class="field mb-3">
          <label for="trt-reason" class="field-label">Reason / Treatment <span class="field-req">*</span></label>
          <input type="text" id="trt-reason" class="input" value="${esc(trt.reason)}" placeholder="e.g. Digital Dermatitis, Foot Trim, Mastitis Tube" required />
          <div id="trt-err" class="field-error hidden"></div>
        </div>

        <div class="form-grid form-grid-2 mb-3">
          <div class="field">
            <label for="trt-date" class="field-label">Treatment Date</label>
            <input type="date" id="trt-date" class="input" value="${esc(trt.date)}" />
          </div>
          <div class="field">
            <span class="field-label">Affected Leg / Quarter</span>
            <div class="leg-picker">
              ${QUARTER_KEYS.map(
                (leg) =>
                  `<button type="button" class="leg-btn ${selectedLegs.has(leg) ? 'selected' : ''}" data-leg="${leg}">${leg}</button>`
              ).join('')}
            </div>
          </div>
        </div>

        <label class="checkbox-row mb-3">
          <input type="checkbox" id="trt-active" ${trt.isActive ? 'checked' : ''} />
          <span>Currently lame / active treatment (shows red dot)</span>
        </label>

        <div class="form-grid form-grid-2 mb-3">
          <div class="field">
            <label for="trt-followup" class="field-label">Follow-up Check Date (optional)</label>
            <input type="date" id="trt-followup" class="input" value="${esc(trt.followUpDate)}" />
          </div>
          <div class="field">
            <label for="trt-withdrawal" class="field-label">Withdrawal End Date (optional)</label>
            <input type="date" id="trt-withdrawal" class="input" value="${esc(trt.withdrawalEndDate)}" />
            <span class="field-hint">Shows red dot until date passes.</span>
          </div>
        </div>

        <div class="field">
          <label for="trt-notes" class="field-label">Notes</label>
          <textarea id="trt-notes" class="textarea" placeholder="Dosage, product, claw treated, recovery note…">${esc(trt.notes)}</textarea>
        </div>
      </form>
    `,
    footHtml: `
      <div class="btn-row">
        <button type="button" class="btn btn-secondary" data-modal-close>Cancel</button>
        <button type="button" class="btn btn-primary" id="trt-save-btn">${icon('check')} Save Entry</button>
      </div>
    `,
  });

  const el = modal.el;
  const reasonInput = el.querySelector('#trt-reason');
  el.querySelectorAll('[data-preset]').forEach((btn) => {
    btn.addEventListener('click', () => {
      reasonInput.value = btn.dataset.preset;
      el.querySelector('#trt-err').classList.add('hidden');
    });
  });

  el.querySelectorAll('[data-leg]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const leg = btn.dataset.leg;
      if (selectedLegs.has(leg)) {
        selectedLegs.delete(leg);
        btn.classList.remove('selected');
      } else {
        selectedLegs.add(leg);
        btn.classList.add('selected');
      }
    });
  });

  el.querySelector('#trt-save-btn').addEventListener('click', async () => {
    const reason = reasonInput.value.trim();
    if (!reason) {
      el.querySelector('#trt-err').textContent = 'Enter a reason or treatment name.';
      el.querySelector('#trt-err').classList.remove('hidden');
      reasonInput.focus();
      return;
    }

    const updated = {
      ...trt,
      date: el.querySelector('#trt-date').value || todayISO(),
      reason,
      legs: [...selectedLegs],
      isActive: el.querySelector('#trt-active').checked,
      followUpDate: el.querySelector('#trt-followup').value,
      withdrawalEndDate: el.querySelector('#trt-withdrawal').value,
      notes: el.querySelector('#trt-notes').value.trim(),
    };
    if (!updated.isActive && !updated.resolvedDate) {
      updated.resolvedDate = todayISO();
    }
    await onSave(updated);
    modal.close();
  });
}

// Render the full Cow Profile View into container
export async function renderCowProfileView({
  container,
  cowId,
  allCows,
  settings,
  onBack,
  onNavigateCow,
  onUpdateCow,
  onCreateCow,
  onDeleteCow,
  onAddCustomTag,
  onRefreshThumb,
}) {
  const cow = allCows.find((c) => c.id === cowId);
  if (!cow) {
    container.innerHTML = `
      <div class="empty-state">
        <h3>Cow ${esc(cowId)} not found</h3>
        <p>This record may have been deleted.</p>
        <button type="button" class="btn btn-primary" id="prof-back-missing">${icon('back')} Back to Herd</button>
      </div>
    `;
    container.querySelector('#prof-back-missing').addEventListener('click', onBack);
    return;
  }

  const photos = await getPhotosForCow(cow.id);
  const status = evaluateCowStatus(cow);
  const udder = analyzeUdder(cow);
  const age = calculateAge(cow.birthDate);
  const family = getFamilyLinks(cow, allCows);
  const allTagOptions = getAllTagOptions(settings);
  const sortedTreatments = [...(cow.treatments || [])].sort((a, b) =>
    (b.date || '').localeCompare(a.date || '')
  );
  const sortedReminders = [...(cow.reminders || [])].sort((a, b) => {
    if (a.done !== b.done) return a.done ? 1 : -1;
    return (a.dueDate || '9999').localeCompare(b.dueDate || '9999');
  });

  const herdOptions = sortCowsById(allCows.filter((c) => c.id !== cow.id));

  container.innerHTML = `
    <div class="view-header">
      <button type="button" class="btn btn-secondary btn-sm" id="prof-back">
        ${icon('back')} Herd
      </button>
      <span class="profile-status-pill ${status.level}">
        <span class="status-dot ${status.level}"></span>
        ${esc(status.label)}
      </span>
    </div>

    ${
      cow.status !== 'active'
        ? `
      <div class="archived-banner">
        <div>
          <div>Status: <strong>${esc(cow.status.toUpperCase())}</strong> ${cow.statusDate ? `• ${esc(formatShortDate(cow.statusDate))}` : ''}</div>
          ${cow.statusReason ? `<div class="text-sm text-muted">${esc(cow.statusReason)}</div>` : ''}
        </div>
        <button type="button" class="btn btn-soft btn-sm" id="prof-restore-btn">Restore</button>
      </div>
    `
        : ''
    }

    <!-- Hero Identity Banner -->
    <section class="card profile-hero">
      <div class="profile-id-banner">
        <div class="profile-id-left">
          <span class="status-dot ${status.level}" style="width:18px;height:18px;"></span>
          <div>
            <div class="profile-brand-num">${esc(cow.id)}</div>
            <div class="text-sm text-muted text-bold">
              ${cow.earTag5 ? `Ear Tag ${esc(cow.earTag5)}` : 'No 5-digit ear tag yet'}
              ${age ? ` • Age ${esc(age)}` : ''}
            </div>
          </div>
        </div>
        <div class="cow-badges">
          ${udder.blindBadge ? `<span class="badge badge-blind">${esc(udder.blindBadge)}</span>` : ''}
          ${udder.issueBadge ? `<span class="badge badge-red">${esc(udder.issueBadge)}</span>` : ''}
        </div>
      </div>

      ${
        status.reasons.length
          ? `<div class="cow-badges">${status.reasons.map((r) => `<span class="badge ${status.level === 'red' ? 'badge-red' : 'badge-amber'}">${esc(r)}</span>`).join('')}</div>`
          : ''
      }
    </section>

    <!-- Photos -->
    <section class="card">
      <div class="card-head">
        <h2 class="card-title">${icon('camera')} Photos (${photos.length})</h2>
      </div>
      <div class="photo-strip">
        <label class="photo-upload-tile" title="Take photo with camera">
          ${icon('camera')}
          <span>Camera</span>
          <input type="file" accept="image/*" capture="environment" id="photo-camera-input" class="hidden" />
        </label>
        <label class="photo-upload-tile" title="Choose photos from gallery">
          ${icon('image')}
          <span>Gallery</span>
          <input type="file" accept="image/*" multiple id="photo-gallery-input" class="hidden" />
        </label>
        ${photos
          .map((p, idx) => {
            const isPrimary = cow.primaryPhotoId === p.id || (!cow.primaryPhotoId && idx === 0);
            return `
              <div class="photo-tile ${isPrimary ? 'is-primary' : ''}">
                <img src="${p.thumbUrl || p.dataUrl}" alt="Cow ${esc(cow.id)} photo ${idx + 1}" data-view-photo="${esc(p.id)}" />
                ${isPrimary ? '<span class="photo-tile-badge">Cover</span>' : ''}
              </div>
            `;
          })
          .join('')}
      </div>
      <p class="field-hint mt-2" style="margin-bottom:0;">Photos are automatically compressed on-device so offline storage stays fast and light.</p>
    </section>

    <!-- Visual ID, Breed, Age & Calving Dates -->
    <section class="card">
      <div class="card-head">
        <h2 class="card-title">${icon('cow')} Visual ID, Breed & Age</h2>
      </div>
      <div class="form-grid form-grid-2">
        <div class="field">
          <label for="pf-ear5" class="field-label">5-Digit Ear Tag</label>
          <input type="text" id="pf-ear5" class="input tabular" inputmode="numeric" maxlength="5" value="${esc(cow.earTag5)}" placeholder="e.g. 42124" />
        </div>
        <div class="field">
          <label for="pf-breed" class="field-label">Breed</label>
          <select id="pf-breed" class="select">
            <option value="">Not specified</option>
            ${
              cow.breed && !BREEDS.includes(cow.breed)
                ? `<option value="${esc(cow.breed)}" selected>${esc(cow.breed)} (saved)</option>`
                : ''
            }
            ${BREEDS.map((b) => `<option value="${esc(b)}" ${cow.breed === b ? 'selected' : ''}>${esc(b)}</option>`).join('')}
          </select>
        </div>
        <div class="field">
          <label for="pf-dob" class="field-label">Birth Date ${age ? `<strong style="color:var(--brand)">(${esc(age)})</strong>` : ''}</label>
          <input type="date" id="pf-dob" class="input" value="${esc(cow.birthDate)}" />
        </div>
        <div class="field">
          <label for="pf-due" class="field-label">Expected Calving Date</label>
          <input type="date" id="pf-due" class="input" value="${esc(cow.expectedCalvingDate)}" />
        </div>
        <div class="field">
          <label for="pf-last-calved" class="field-label">Last Calved Date</label>
          <input type="date" id="pf-last-calved" class="input" value="${esc(cow.lastCalvedDate)}" />
        </div>
      </div>

      <div class="field mt-3">
        <span class="field-label">Coat / Colour (quick select)</span>
        ${renderCoatColourChips(COAT_COLOURS, cow.coatColour, 'data-pf-coat')}
      </div>

      <div class="field mt-3">
        <label for="pf-colour" class="field-label">Colour / Marking Notes</label>
        <input type="text" id="pf-colour" class="input" value="${esc(cow.colourNotes)}" placeholder="e.g. mostly white, black head" />
      </div>
    </section>

    <!-- 2x2 Udder / Teat Tracker -->
    <section class="card">
      <div class="card-head">
        <h2 class="card-title">${icon('udder')} Udder / Teat Tracker</h2>
        <span class="badge ${udder.issues.length ? 'badge-red' : udder.blind.length ? 'badge-blind' : 'badge-green'}">
          ${udder.issues.length ? `${udder.issues.length} Issue` : `${udder.functionalCount} Functional`}
        </span>
      </div>
      <p class="card-desc">Tap any quarter to cycle: Normal → Blind / 3-Teat → Active Issue / Mastitis → Normal.</p>
      ${renderUdderGrid(cow.udder)}
      <div class="udder-summary-bar">
        ${
          udder.blindBadge || udder.issueBadge
            ? `<div class="cow-badges" style="justify-content:center;">
                ${udder.blindBadge ? `<span class="badge badge-blind">${esc(udder.blindBadge)}</span>` : ''}
                ${udder.issueBadge ? `<span class="badge badge-red">${esc(udder.issueBadge)}</span>` : ''}
               </div>`
            : `<span class="text-sm text-muted text-bold">All 4 quarters normal</span>`
        }
      </div>
    </section>

    <!-- Parlour & Yard Notes -->
    <section class="card">
      <div class="card-head">
        <h2 class="card-title">${icon('tag')} Parlour & Yard Notes</h2>
      </div>
      <div class="tag-chip-grid" id="pf-tag-grid">
        ${allTagOptions
          .map((tag) => {
            const active = (cow.tags || []).includes(tag);
            const cls =
              tag === 'Mastitis History' || tag === 'Lame Prone'
                ? 'danger'
                : tag === 'Kicker' || tag === 'Slow Milker'
                ? 'warn'
                : '';
            return `<button type="button" class="trait-chip ${active ? `active ${cls}` : ''}" data-toggle-tag="${esc(tag)}">${active ? '✓ ' : ''}${esc(tag)}</button>`;
          })
          .join('')}
        ${(cow.tags || [])
          .filter((t) => !allTagOptions.includes(t))
          .map(
            (t) => `<button type="button" class="trait-chip active" data-toggle-tag="${esc(t)}">✓ ${esc(t)}</button>`
          )
          .join('')}
      </div>
      <div class="inline-add-row">
        <input type="text" id="pf-custom-tag-input" class="input" placeholder="Add custom tag (e.g. Twin Bearer)" />
        <button type="button" class="btn btn-soft" id="pf-custom-tag-btn">${icon('plus')} Add</button>
      </div>
      <div class="field">
        <label for="pf-notes" class="field-label">Special Notes</label>
        <textarea id="pf-notes" class="textarea" placeholder="Extra parlour, feeding, temperament, or yard notes…">${esc(cow.notes)}</textarea>
      </div>
    </section>

    <!-- Family Tree (Bidirectional Links) -->
    <section class="card">
      <div class="card-head">
        <h2 class="card-title">${icon('tree')} Family Tree</h2>
      </div>

      <!-- Dam (Mother) -->
      <div class="family-link-box">
        <div>
          <div class="text-sm text-muted text-bold">Dam (Mother)</div>
          ${
            family.damCow
              ? `<button type="button" class="family-cow-btn mt-2" data-jump-cow="${esc(family.damCow.id)}">
                  ${icon('cow')} Dam ${esc(family.damCow.id)} ${family.damCow.status !== 'active' ? `(${esc(family.damCow.status)})` : ''}
                </button>`
              : family.damDisplayTag
              ? `<div class="text-bold tabular mt-2">Tag ${esc(family.damDisplayTag)} <span class="text-sm text-muted">(not in herd list)</span></div>`
              : `<div class="text-sm text-muted mt-2">No Dam linked yet</div>`
          }
        </div>
        <button type="button" class="btn btn-secondary btn-sm" id="pf-edit-dam">${icon('edit')} ${family.damDisplayTag ? 'Change' : 'Set Dam'}</button>
      </div>

      <!-- Offspring Log -->
      <div class="card-head mt-3" style="margin-bottom:8px;">
        <span class="text-bold text-sm" style="color:var(--ink-secondary);">Offspring Log (${family.offspringItems.length})</span>
        <div class="btn-row" style="flex:0 0 auto; gap:6px;">
          <button type="button" class="btn btn-secondary btn-sm" id="pf-link-existing" style="min-width:auto;">Link Existing</button>
          <button type="button" class="btn btn-primary btn-sm" id="pf-log-calf" style="min-width:auto;">${icon('plus')} Log Calf</button>
        </div>
      </div>

      ${
        family.offspringItems.length
          ? `<div class="offspring-list">
              ${family.offspringItems
                .map(
                  (o) => `
                  <div class="offspring-item">
                    <div class="offspring-main">
                      <div>
                        ${
                          o.linkedCow
                            ? `<button type="button" class="family-cow-btn" data-jump-cow="${esc(o.linkedCow.id)}">
                                ${esc(o.linkedCow.id)} ${o.linkedCow.status !== 'active' ? `(${esc(o.linkedCow.status)})` : '→ View'}
                              </button>`
                            : `<strong class="tabular" style="font-size:1.05rem;">Tag ${esc(o.tagNumber)}</strong>`
                        }
                      </div>
                      <div class="offspring-meta">
                        ${o.sex ? `<span>${esc(o.sex)}</span>` : ''}
                        ${o.birthDate ? `<span>• ${esc(formatShortDate(o.birthDate))}</span>` : ''}
                        ${o.calvingEase ? `<span>• ${esc(o.calvingEase)}</span>` : ''}
                        ${o.isReverseOnly ? `<span>• Linked via Dam ID</span>` : ''}
                      </div>
                      ${o.notes ? `<div class="text-sm text-muted">${esc(o.notes)}</div>` : ''}
                    </div>
                    ${
                      !o.isReverseOnly
                        ? `<button type="button" class="icon-btn" data-del-off="${esc(o.id)}" aria-label="Remove offspring record" style="min-width:38px;height:38px;">${icon('trash')}</button>`
                        : ''
                    }
                  </div>
                `
                )
                .join('')}
            </div>`
          : `<p class="text-sm text-muted" style="margin:6px 0 0;">No offspring recorded yet. Log calves or link existing daughters/sons in the herd.</p>`
      }
    </section>

    <!-- Health, Lameness & Treatment History -->
    <section class="card">
      <div class="card-head">
        <h2 class="card-title">${icon('heart')} Health & Lameness Log (${sortedTreatments.length})</h2>
        <button type="button" class="btn btn-primary btn-sm" id="pf-add-trt">${icon('plus')} Log Treatment</button>
      </div>

      ${
        sortedTreatments.length
          ? `<div class="timeline">
              ${sortedTreatments
                .map((t) => {
                  const wdDays = t.withdrawalEndDate ? daysFromToday(t.withdrawalEndDate) : null;
                  const wdActive = wdDays !== null && wdDays >= 0;
                  const fuDays = t.followUpDate && !t.followUpDone ? daysFromToday(t.followUpDate) : null;
                  return `
                    <div class="timeline-item ${t.isActive || wdActive ? 'is-active' : ''}">
                      <div class="timeline-top">
                        <span class="timeline-reason">${esc(t.reason)}</span>
                        <span class="timeline-date">${esc(formatShortDate(t.date))}</span>
                      </div>
                      <div class="timeline-tags">
                        ${t.isActive ? '<span class="badge badge-red">Active / Lame</span>' : '<span class="badge badge-green">Resolved</span>'}
                        ${t.legs?.length ? `<span class="badge badge-neutral">Leg: ${esc(t.legs.join(', '))}</span>` : ''}
                        ${wdActive ? `<span class="badge badge-red">Withdrawal until ${esc(formatShortDate(t.withdrawalEndDate))}</span>` : t.withdrawalEndDate ? `<span class="badge badge-neutral">Withdrawal ended ${esc(formatShortDate(t.withdrawalEndDate))}</span>` : ''}
                        ${t.followUpDate ? `<span class="badge ${t.followUpDone ? 'badge-green' : fuDays !== null && fuDays <= 0 ? 'badge-red' : 'badge-amber'}">${t.followUpDone ? 'Check done' : `Check ${esc(formatShortDate(t.followUpDate))} (${esc(formatDayLabel(fuDays))})`}</span>` : ''}
                      </div>
                      ${t.notes ? `<div class="timeline-notes">${esc(t.notes)}</div>` : ''}
                      <div class="timeline-actions">
                        <button type="button" class="btn btn-secondary btn-sm" data-toggle-trt-active="${esc(t.id)}">
                          ${t.isActive ? `${icon('check')} Mark Resolved` : 'Re-open Active'}
                        </button>
                        ${t.followUpDate && !t.followUpDone ? `<button type="button" class="btn btn-soft btn-sm" data-fu-done="${esc(t.id)}">${icon('check')} Check Done</button>` : ''}
                        <button type="button" class="btn btn-secondary btn-sm" data-edit-trt="${esc(t.id)}">${icon('edit')} Edit</button>
                        <button type="button" class="btn btn-danger btn-sm" data-del-trt="${esc(t.id)}">${icon('trash')}</button>
                      </div>
                    </div>
                  `;
                })
                .join('')}
            </div>`
          : `<p class="text-sm text-muted" style="margin:0;">No treatments or lameness events recorded. Tap "Log Treatment" to start a health timeline.</p>`
      }
    </section>

    <!-- Custom Reminders -->
    <section class="card">
      <div class="card-head">
        <h2 class="card-title">${icon('bell')} Reminders (${sortedReminders.filter((r) => !r.done).length})</h2>
        <button type="button" class="btn btn-soft btn-sm" id="pf-add-rem">${icon('plus')} Add Reminder</button>
      </div>
      ${
        sortedReminders.length
          ? `<div class="offspring-list">
              ${sortedReminders
                .map((r) => {
                  const days = r.dueDate ? daysFromToday(r.dueDate) : null;
                  return `
                    <div class="offspring-item" style="${r.done ? 'opacity:0.6;' : ''}">
                      <div class="offspring-main">
                        <strong style="${r.done ? 'text-decoration:line-through;' : ''}">${esc(r.title)}</strong>
                        <div class="offspring-meta">
                          ${r.dueDate ? `<span>${esc(formatShortDate(r.dueDate))}</span>` : ''}
                          ${!r.done && days !== null ? `<span style="color:${days < 0 ? 'var(--status-red)' : 'var(--status-amber)'};font-weight:800;">• ${esc(formatDayLabel(days))}</span>` : ''}
                          ${r.done ? '<span>• Done</span>' : ''}
                        </div>
                        ${r.notes ? `<div class="text-sm text-muted">${esc(r.notes)}</div>` : ''}
                      </div>
                      <div style="display:flex;gap:6px;">
                        <button type="button" class="icon-btn" data-toggle-rem="${esc(r.id)}" aria-label="Toggle reminder done" style="min-width:38px;height:38px;">${icon('check')}</button>
                        <button type="button" class="icon-btn" data-del-rem="${esc(r.id)}" aria-label="Delete reminder" style="min-width:38px;height:38px;">${icon('trash')}</button>
                      </div>
                    </div>
                  `;
                })
                .join('')}
            </div>`
          : `<p class="text-sm text-muted" style="margin:0;">No custom reminders set for cow ${esc(cow.id)}.</p>`
      }
    </section>

    <!-- Archive / Sold Status & Delete -->
    <section class="card">
      <div class="card-head">
        <h2 class="card-title">${icon('archive')} Herd Status / Archive</h2>
      </div>
      <p class="card-desc">Marking a cow Sold, Culled, or Archived hides her from the main herd list while keeping all history & family tree links intact.</p>
      <div class="form-grid form-grid-2 mb-3">
        <div class="field">
          <label for="pf-status" class="field-label">Status</label>
          <select id="pf-status" class="select">
            ${ARCHIVE_STATUSES.map((s) => `<option value="${s.value}" ${cow.status === s.value ? 'selected' : ''}>${esc(s.label)}</option>`).join('')}
          </select>
        </div>
        <div class="field">
          <label for="pf-status-date" class="field-label">Status Date</label>
          <input type="date" id="pf-status-date" class="input" value="${esc(cow.statusDate)}" />
        </div>
      </div>
      <div class="field mb-3">
        <label for="pf-status-reason" class="field-label">Reason / Sale Note (optional)</label>
        <input type="text" id="pf-status-reason" class="input" value="${esc(cow.statusReason)}" placeholder="e.g. Sold at market, culled due to age" />
      </div>
      <hr class="divider" />
      <button type="button" class="btn btn-danger btn-sm" id="pf-delete-cow">
        ${icon('trash')} Permanently Delete Cow ${esc(cow.id)}
      </button>
    </section>

    <datalist id="pf-herd-datalist">
      ${herdOptions.map((c) => `<option value="${esc(c.id)}">${esc(c.breed || '')}${c.earTag5 ? ` (Tag ${esc(c.earTag5)})` : ''}${c.status !== 'active' ? ` [${esc(c.status)}]` : ''}</option>`).join('')}
    </datalist>
  `;

  // ==================== Event Wiring ====================
  container.querySelector('#prof-back').addEventListener('click', onBack);

  const restoreBtn = container.querySelector('#prof-restore-btn');
  if (restoreBtn) {
    restoreBtn.addEventListener('click', async () => {
      await onUpdateCow({ ...cow, status: 'active', statusDate: '', statusReason: '' });
      showToast(`Cow ${cow.id} restored to active herd`, 'success');
    });
  }

  // Photos upload (camera & gallery)
  async function handlePhotoFiles(fileList) {
    const files = Array.from(fileList || []);
    if (!files.length) return;
    let firstNewId = null;
    for (const file of files) {
      try {
        const photo = await compressCowPhoto(file, cow.id);
        await addPhoto(photo);
        if (!firstNewId) firstNewId = photo.id;
      } catch (err) {
        showToast(`Could not process ${file.name}`, 'error');
      }
    }
    if (firstNewId && !cow.primaryPhotoId) {
      await onUpdateCow({ ...cow, primaryPhotoId: firstNewId });
    } else {
      await onRefreshThumb(cow.id);
    }
    showToast(`Added ${files.length} photo${files.length === 1 ? '' : 's'} (compressed)`, 'success');
  }

  container.querySelector('#photo-camera-input').addEventListener('change', (e) => handlePhotoFiles(e.target.files));
  container.querySelector('#photo-gallery-input').addEventListener('change', (e) => handlePhotoFiles(e.target.files));

  container.querySelectorAll('[data-view-photo]').forEach((imgEl) => {
    imgEl.addEventListener('click', () => {
      const pid = imgEl.dataset.viewPhoto;
      const photo = photos.find((p) => p.id === pid);
      if (!photo) return;
      const isPrimary = cow.primaryPhotoId === pid || (!cow.primaryPhotoId && photos[0]?.id === pid);
      openLightbox(photo, isPrimary, {
        onSetPrimary: async () => {
          await onUpdateCow({ ...cow, primaryPhotoId: pid });
          await onRefreshThumb(cow.id);
          showToast('Cover photo updated', 'success');
        },
        onDelete: async () => {
          await deletePhoto(pid);
          if (cow.primaryPhotoId === pid) {
            const remaining = photos.filter((p) => p.id !== pid);
            await onUpdateCow({ ...cow, primaryPhotoId: remaining[0]?.id || null });
          }
          await onRefreshThumb(cow.id);
          showToast('Photo deleted', 'default');
        },
      });
    });
  });

  // Visual ID & Dates auto-save
  const bindField = (selector, prop, transform = (v) => v) => {
    const input = container.querySelector(selector);
    if (!input) return;
    input.addEventListener('change', async () => {
      const val = transform(input.value);
      if (cow[prop] === val) return;
      await onUpdateCow({ ...cow, [prop]: val });
      showToast('Saved', 'success', 1400);
    });
  };
  bindField('#pf-ear5', 'earTag5', (v) => v.replace(/\D/g, '').slice(0, 5));
  bindField('#pf-breed', 'breed');
  bindField('#pf-dob', 'birthDate');
  bindField('#pf-colour', 'colourNotes', (v) => v.trim());
  bindField('#pf-due', 'expectedCalvingDate');
  bindField('#pf-last-calved', 'lastCalvedDate');
  bindField('#pf-notes', 'notes', (v) => v.trim());

  // Coat / Colour quick-select chips
  container.querySelectorAll('[data-pf-coat]').forEach((btn) => {
    btn.addEventListener('click', async () => {
      const colour = btn.dataset.pfCoat;
      const next = cow.coatColour === colour ? '' : colour;
      await onUpdateCow({ ...cow, coatColour: next });
      showToast(next ? `Coat set to ${next}` : 'Coat colour cleared', 'success', 1400);
    });
  });

  // Status / Archive
  const saveStatus = async () => {
    const newStatus = container.querySelector('#pf-status').value;
    const statusDate =
      container.querySelector('#pf-status-date').value || (newStatus !== 'active' ? todayISO() : '');
    const statusReason = container.querySelector('#pf-status-reason').value.trim();
    await onUpdateCow({ ...cow, status: newStatus, statusDate, statusReason });
    showToast(newStatus === 'active' ? 'Cow set to Active' : `Marked as ${newStatus}`, 'success');
  };
  container.querySelector('#pf-status').addEventListener('change', saveStatus);
  container.querySelector('#pf-status-date').addEventListener('change', saveStatus);
  container.querySelector('#pf-status-reason').addEventListener('change', saveStatus);

  // Udder 2x2 Quarter Cycling
  container.querySelectorAll('[data-quarter]').forEach((btn) => {
    btn.addEventListener('click', async () => {
      const q = btn.dataset.quarter;
      const currentState = cow.udder?.[q] || 'normal';
      const nextIdx = (QUARTER_STATES.indexOf(currentState) + 1) % QUARTER_STATES.length;
      const nextState = QUARTER_STATES[nextIdx];
      const nextUdder = { ...cow.udder, [q]: nextState };
      const hasBlind = QUARTER_KEYS.some((k) => nextUdder[k] === 'blind');
      let nextTags = [...(cow.tags || [])];
      if (hasBlind && !nextTags.includes('3-Teat')) {
        nextTags.push('3-Teat');
      } else if (currentState === 'blind' && !hasBlind) {
        nextTags = nextTags.filter((t) => t !== '3-Teat');
      }
      await onUpdateCow({ ...cow, udder: nextUdder, tags: nextTags });
      const labels = { normal: 'Normal', blind: 'Blind / 3-Teat', issue: 'Active Issue' };
      showToast(`${q} set to ${labels[nextState]}`, 'default', 1600);
    });
  });

  // Parlour Tags toggle
  container.querySelectorAll('[data-toggle-tag]').forEach((btn) => {
    btn.addEventListener('click', async () => {
      const tag = btn.dataset.toggleTag;
      const has = (cow.tags || []).includes(tag);
      const nextTags = has ? cow.tags.filter((t) => t !== tag) : [...(cow.tags || []), tag];
      await onUpdateCow({ ...cow, tags: nextTags });
    });
  });

  // Add custom tag
  const addCustomTag = async () => {
    const input = container.querySelector('#pf-custom-tag-input');
    const val = input.value.trim();
    if (!val) return;
    await onAddCustomTag(val);
    const nextTags = [...new Set([...(cow.tags || []), val])];
    await onUpdateCow({ ...cow, tags: nextTags });
    input.value = '';
    showToast(`Added tag "${val}"`, 'success', 1600);
  };
  container.querySelector('#pf-custom-tag-btn').addEventListener('click', addCustomTag);
  container.querySelector('#pf-custom-tag-input').addEventListener('keydown', (e) => {
    if (e.key === 'Enter') {
      e.preventDefault();
      addCustomTag();
    }
  });

  // Family Tree jumps
  container.querySelectorAll('[data-jump-cow]').forEach((btn) => {
    btn.addEventListener('click', () => onNavigateCow(btn.dataset.jumpCow));
  });

  // Edit Dam
  container.querySelector('#pf-edit-dam').addEventListener('click', () => {
    const modal = openModal({
      title: `Set Dam for ${cow.id}`,
      bodyHtml: `
        <div class="field">
          <label for="dam-input" class="field-label">Dam (Mother) 4-digit ID or 5-digit ear tag</label>
          <input type="text" id="dam-input" list="pf-herd-datalist" class="input tabular" value="${esc(cow.damTag || family.damDisplayTag)}" placeholder="e.g. 0088" />
          <span class="field-hint">Links bidirectionally — works even if the Dam is archived/sold. Leave blank to clear.</span>
        </div>
      `,
      footHtml: `
        <div class="btn-row">
          <button type="button" class="btn btn-secondary" data-modal-close>Cancel</button>
          <button type="button" class="btn btn-primary" id="dam-save-btn">${icon('check')} Save Dam</button>
        </div>
      `,
    });
    modal.el.querySelector('#dam-save-btn').addEventListener('click', async () => {
      const val = modal.el.querySelector('#dam-input').value.trim();
      const normalized = /^\d{1,4}$/.test(val) ? cleanBrandId(val) : val;
      if (normalized === cow.id) {
        showToast('A cow cannot be her own Dam.', 'error');
        return;
      }
      await onUpdateCow({ ...cow, damTag: normalized });
      showToast(normalized ? `Dam set to ${normalized}` : 'Dam cleared', 'success');
      modal.close();
    });
  });

  // Log New Calf
  container.querySelector('#pf-log-calf').addEventListener('click', () => {
    openLogCalfModal({
      damCow: cow,
      allCows,
      onSaveDam: onUpdateCow,
      onCreateCalfCow: onCreateCow,
    });
  });

  // Link Existing Cow as Offspring
  container.querySelector('#pf-link-existing').addEventListener('click', () => {
    const modal = openModal({
      title: `Link Existing Offspring to ${cow.id}`,
      bodyHtml: `
        <div class="field mb-3">
          <label for="link-off-id" class="field-label">Select or Enter Tag Number</label>
          <input type="text" id="link-off-id" list="pf-herd-datalist" class="input tabular" placeholder="e.g. 0418" />
        </div>
        <div class="field">
          <label for="link-off-sex" class="field-label">Sex</label>
          <select id="link-off-sex" class="select">
            <option value="Heifer">Heifer</option>
            <option value="Bull">Bull</option>
          </select>
        </div>
      `,
      footHtml: `
        <div class="btn-row">
          <button type="button" class="btn btn-secondary" data-modal-close>Cancel</button>
          <button type="button" class="btn btn-primary" id="link-off-save">${icon('check')} Link Offspring</button>
        </div>
      `,
    });
    modal.el.querySelector('#link-off-save').addEventListener('click', async () => {
      const raw = modal.el.querySelector('#link-off-id').value.trim();
      if (!raw) return;
      const target = allCows.find((c) => c.id === raw || c.id === cleanBrandId(raw) || c.earTag5 === raw);
      const tagNumber = target ? target.id : raw;
      const sex = modal.el.querySelector('#link-off-sex').value;
      const newEntry = {
        id: uid('off'),
        tagNumber,
        sex,
        birthDate: target?.birthDate || '',
        calvingEase: '',
        notes: '',
      };
      await onUpdateCow({ ...cow, offspring: [...(cow.offspring || []), newEntry] });
      if (target && !target.damTag) {
        await onUpdateCow({ ...target, damTag: cow.id });
      }
      showToast(`Linked ${tagNumber} as offspring`, 'success');
      modal.close();
    });
  });

  // Delete offspring record
  container.querySelectorAll('[data-del-off]').forEach((btn) => {
    btn.addEventListener('click', async () => {
      const ok = await confirmDialog({
        title: 'Remove offspring link?',
        message: 'This only removes the entry from this cow’s offspring log. It does not delete the calf’s own profile.',
        confirmText: 'Remove',
        danger: true,
      });
      if (!ok) return;
      await onUpdateCow({ ...cow, offspring: (cow.offspring || []).filter((o) => o.id !== btn.dataset.delOff) });
      showToast('Offspring entry removed', 'default');
    });
  });

  // Health & Treatments
  container.querySelector('#pf-add-trt').addEventListener('click', () => {
    openTreatmentModal({
      cow,
      onSave: async (entry) => {
        await onUpdateCow({ ...cow, treatments: [entry, ...(cow.treatments || [])] });
        showToast('Treatment logged', 'success');
      },
    });
  });

  container.querySelectorAll('[data-edit-trt]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const existing = (cow.treatments || []).find((t) => t.id === btn.dataset.editTrt);
      if (!existing) return;
      openTreatmentModal({
        cow,
        existing,
        onSave: async (updated) => {
          await onUpdateCow({
            ...cow,
            treatments: cow.treatments.map((t) => (t.id === updated.id ? updated : t)),
          });
          showToast('Treatment updated', 'success');
        },
      });
    });
  });

  container.querySelectorAll('[data-toggle-trt-active]').forEach((btn) => {
    btn.addEventListener('click', async () => {
      const tid = btn.dataset.toggleTrtActive;
      const treatments = cow.treatments.map((t) =>
        t.id === tid
          ? { ...t, isActive: !t.isActive, resolvedDate: !t.isActive ? '' : todayISO() }
          : t
      );
      await onUpdateCow({ ...cow, treatments });
      showToast('Status updated', 'success');
    });
  });

  container.querySelectorAll('[data-fu-done]').forEach((btn) => {
    btn.addEventListener('click', async () => {
      const tid = btn.dataset.fuDone;
      const treatments = cow.treatments.map((t) => (t.id === tid ? { ...t, followUpDone: true } : t));
      await onUpdateCow({ ...cow, treatments });
      showToast('Follow-up marked done', 'success');
    });
  });

  container.querySelectorAll('[data-del-trt]').forEach((btn) => {
    btn.addEventListener('click', async () => {
      const ok = await confirmDialog({
        title: 'Delete treatment entry?',
        message: 'Remove this treatment record from the cow’s timeline?',
        confirmText: 'Delete',
        danger: true,
      });
      if (!ok) return;
      await onUpdateCow({ ...cow, treatments: cow.treatments.filter((t) => t.id !== btn.dataset.delTrt) });
      showToast('Treatment removed', 'default');
    });
  });

  // Custom Reminders
  container.querySelector('#pf-add-rem').addEventListener('click', () => {
    const modal = openModal({
      title: `Add Reminder — ${cow.id}`,
      bodyHtml: `
        <div class="field mb-3">
          <label for="rem-title" class="field-label">Reminder Title <span class="field-req">*</span></label>
          <input type="text" id="rem-title" class="input" placeholder="e.g. Check block removal, pregnancy scan, dry off" />
        </div>
        <div class="field mb-3">
          <label for="rem-due" class="field-label">Due Date <span class="field-req">*</span></label>
          <input type="date" id="rem-due" class="input" value="${todayISO()}" />
        </div>
        <div class="field">
          <label for="rem-notes" class="field-label">Notes (optional)</label>
          <textarea id="rem-notes" class="textarea" placeholder="Extra reminder detail…"></textarea>
        </div>
      `,
      footHtml: `
        <div class="btn-row">
          <button type="button" class="btn btn-secondary" data-modal-close>Cancel</button>
          <button type="button" class="btn btn-primary" id="rem-save-btn">${icon('check')} Save Reminder</button>
        </div>
      `,
    });
    modal.el.querySelector('#rem-save-btn').addEventListener('click', async () => {
      const title = modal.el.querySelector('#rem-title').value.trim();
      const dueDate = modal.el.querySelector('#rem-due').value;
      if (!title || !dueDate) {
        showToast('Enter both a title and due date.', 'error');
        return;
      }
      const rem = {
        id: uid('rem'),
        title,
        dueDate,
        notes: modal.el.querySelector('#rem-notes').value.trim(),
        done: false,
      };
      await onUpdateCow({ ...cow, reminders: [...(cow.reminders || []), rem] });
      showToast('Reminder added', 'success');
      modal.close();
    });
  });

  container.querySelectorAll('[data-toggle-rem]').forEach((btn) => {
    btn.addEventListener('click', async () => {
      const rid = btn.dataset.toggleRem;
      const reminders = (cow.reminders || []).map((r) => (r.id === rid ? { ...r, done: !r.done } : r));
      await onUpdateCow({ ...cow, reminders });
    });
  });

  container.querySelectorAll('[data-del-rem]').forEach((btn) => {
    btn.addEventListener('click', async () => {
      await onUpdateCow({ ...cow, reminders: (cow.reminders || []).filter((r) => r.id !== btn.dataset.delRem) });
      showToast('Reminder removed', 'default');
    });
  });

  // Permanent delete cow
  container.querySelector('#pf-delete-cow').addEventListener('click', async () => {
    const ok = await confirmDialog({
      title: `Delete cow ${cow.id} permanently?`,
      message: 'This erases all photos, treatments, and notes for this cow. Consider marking her as Sold / Culled / Archived instead to keep family tree history.',
      confirmText: 'Delete Permanently',
      danger: true,
    });
    if (!ok) return;
    await onDeleteCow(cow.id);
    showToast(`Deleted cow ${cow.id}`, 'default');
    onBack();
  });
}
