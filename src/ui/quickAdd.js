// HerdMaster by Anish — Fast Quick-Add Modal with "Save & Add Next"

import {
  BREEDS,
  COAT_COLOURS,
  cleanBrandId,
  isValidBrandId,
  normalizeCow,
} from '../models.js';
import { getAllTagOptions } from '../db.js';
import { esc, openModal, renderCoatColourChips, showToast } from './components.js';
import { icon } from './icons.js';

export function openQuickAddModal({ getCows, getSettings, onSaveCow, onOpenCow }) {
  const settings = getSettings();
  const tagOptions = getAllTagOptions(settings);
  let selectedTags = new Set();
  let selectedCoatColour = '';
  let expanded = false;
  let savedCount = 0;

  const modal = openModal({
    title: 'Quick Add Cow',
    bodyHtml: `
      <form id="quick-add-form" novalidate>
        <div class="field mb-3">
          <label for="qa-id" class="field-label">
            4-Digit Freeze-Brand Number <span class="field-req">*</span>
          </label>
          <input
            type="text"
            id="qa-id"
            class="input input-id-huge"
            inputmode="numeric"
            pattern="[0-9]*"
            maxlength="4"
            placeholder="0126"
            autocomplete="off"
            required
          />
          <span class="field-hint">Required. Shorter entries auto-pad on save (e.g. 42 → 0042).</span>
          <div id="qa-error" class="field-error hidden"></div>
          <div id="qa-dup-wrap" class="hidden mt-2">
            <button type="button" id="qa-open-existing" class="btn btn-soft btn-sm">
              Open Existing Profile
            </button>
          </div>
        </div>

        <div class="field mb-3">
          <label for="qa-ear5" class="field-label">5-Digit Ear Tag (optional)</label>
          <input
            type="text"
            id="qa-ear5"
            class="input tabular"
            inputmode="numeric"
            pattern="[0-9]*"
            maxlength="5"
            placeholder="e.g. 48126"
            autocomplete="off"
          />
        </div>

        <button type="button" class="accordion-head mb-2" id="qa-toggle-more" aria-expanded="false">
          <span>Add Breed, Birth Date & Notes (optional)</span>
          <span id="qa-toggle-icon">${icon('chevronDown')}</span>
        </button>

        <div id="qa-more-panel" class="hidden">
          <div class="form-grid form-grid-2 mb-3">
            <div class="field">
              <label for="qa-breed" class="field-label">Breed</label>
              <select id="qa-breed" class="select">
                <option value="">Select later…</option>
                ${BREEDS.map((b) => `<option value="${esc(b)}">${esc(b)}</option>`).join('')}
              </select>
            </div>
            <div class="field">
              <label for="qa-dob" class="field-label">Birth Date</label>
              <input type="date" id="qa-dob" class="input" />
            </div>
          </div>

          <div class="field mb-3">
            <span class="field-label">Coat / Colour (quick select)</span>
            ${renderCoatColourChips(COAT_COLOURS, '', 'data-qa-coat')}
          </div>

          <div class="field mb-3">
            <label for="qa-colour" class="field-label">Colour / Marking Notes</label>
            <input type="text" id="qa-colour" class="input" placeholder="e.g. mostly white, black head" />
          </div>

          <div class="form-grid form-grid-2 mb-3">
            <div class="field">
              <label for="qa-dam" class="field-label">Dam (Mother) Tag</label>
              <input type="text" id="qa-dam" class="input tabular" placeholder="e.g. 0124" />
            </div>
            <div class="field">
              <label for="qa-calving" class="field-label">Expected Calving Date</label>
              <input type="date" id="qa-calving" class="input" />
            </div>
          </div>

          <div class="field mb-3">
            <span class="field-label">Parlour Tags</span>
            <div class="tag-chip-grid" id="qa-tag-chips">
              ${tagOptions
                .map(
                  (t) => `<button type="button" class="trait-chip" data-qa-tag="${esc(t)}">${esc(t)}</button>`
                )
                .join('')}
            </div>
          </div>

          <div class="field mb-2">
            <label for="qa-notes" class="field-label">Notes</label>
            <textarea id="qa-notes" class="textarea" placeholder="Quick yard or parlour note…"></textarea>
          </div>
        </div>
      </form>
    `,
    footHtml: `
      <div class="btn-row">
        <button type="button" class="btn btn-soft" id="qa-save-next">
          ${icon('plus')} Save & Add Next
        </button>
        <button type="button" class="btn btn-primary" id="qa-save-done">
          ${icon('check')} Save & View
        </button>
      </div>
      <div id="qa-session-count" class="text-sm text-muted text-bold hidden" style="text-align:center;"></div>
    `,
  });

  const el = modal.el;
  const idInput = el.querySelector('#qa-id');
  const earInput = el.querySelector('#qa-ear5');
  const errEl = el.querySelector('#qa-error');
  const dupWrap = el.querySelector('#qa-dup-wrap');
  const openExistingBtn = el.querySelector('#qa-open-existing');
  const morePanel = el.querySelector('#qa-more-panel');
  const toggleMoreBtn = el.querySelector('#qa-toggle-more');
  const sessionCountEl = el.querySelector('#qa-session-count');
  let dupCowId = null;

  setTimeout(() => idInput.focus(), 60);

  idInput.addEventListener('input', () => {
    idInput.value = idInput.value.replace(/\D/g, '').slice(0, 4);
    errEl.classList.add('hidden');
    dupWrap.classList.add('hidden');
    dupCowId = null;
  });

  earInput.addEventListener('input', () => {
    earInput.value = earInput.value.replace(/\D/g, '').slice(0, 5);
  });

  toggleMoreBtn.addEventListener('click', () => {
    expanded = !expanded;
    morePanel.classList.toggle('hidden', !expanded);
    toggleMoreBtn.setAttribute('aria-expanded', String(expanded));
  });

  el.querySelectorAll('[data-qa-coat]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const colour = btn.dataset.qaCoat;
      selectedCoatColour = selectedCoatColour === colour ? '' : colour;
      el.querySelectorAll('[data-qa-coat]').forEach((b) => {
        const active = b.dataset.qaCoat === selectedCoatColour;
        b.classList.toggle('active', active);
        b.setAttribute('aria-pressed', String(active));
      });
    });
  });

  el.querySelectorAll('[data-qa-tag]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const tag = btn.dataset.qaTag;
      if (selectedTags.has(tag)) {
        selectedTags.delete(tag);
        btn.classList.remove('active');
      } else {
        selectedTags.add(tag);
        btn.classList.add('active');
      }
    });
  });

  openExistingBtn.addEventListener('click', () => {
    if (dupCowId) {
      modal.close();
      onOpenCow(dupCowId);
    }
  });

  function clearForm() {
    idInput.value = '';
    earInput.value = '';
    el.querySelector('#qa-breed').value = '';
    el.querySelector('#qa-dob').value = '';
    el.querySelector('#qa-colour').value = '';
    el.querySelector('#qa-dam').value = '';
    el.querySelector('#qa-calving').value = '';
    el.querySelector('#qa-notes').value = '';
    selectedCoatColour = '';
    el.querySelectorAll('[data-qa-coat]').forEach((b) => {
      b.classList.remove('active');
      b.setAttribute('aria-pressed', 'false');
    });
    selectedTags = new Set();
    el.querySelectorAll('[data-qa-tag]').forEach((b) => b.classList.remove('active'));
    errEl.classList.add('hidden');
    dupWrap.classList.add('hidden');
    idInput.focus();
  }

  async function submit(addNext) {
    const raw = idInput.value.trim();
    if (!raw) {
      errEl.textContent = 'Please enter a 4-digit freeze-brand number.';
      errEl.classList.remove('hidden');
      idInput.focus();
      return;
    }

    const paddedId = cleanBrandId(raw);
    if (!isValidBrandId(paddedId)) {
      errEl.textContent = 'Freeze-brand ID must be 4 digits (e.g. 0124).';
      errEl.classList.remove('hidden');
      idInput.focus();
      return;
    }

    const existing = getCows().find((c) => c.id === paddedId);
    if (existing) {
      dupCowId = existing.id;
      const archivedNote = existing.status !== 'active' ? ` (${existing.status})` : '';
      errEl.textContent = `Cow ${paddedId} already exists${archivedNote}.`;
      errEl.classList.remove('hidden');
      dupWrap.classList.remove('hidden');
      openExistingBtn.textContent = `Open Cow ${paddedId}`;
      return;
    }

    const cow = normalizeCow({
      id: paddedId,
      earTag5: earInput.value.trim(),
      breed: el.querySelector('#qa-breed').value,
      birthDate: el.querySelector('#qa-dob').value,
      coatColour: selectedCoatColour,
      colourNotes: el.querySelector('#qa-colour').value.trim(),
      damTag: el.querySelector('#qa-dam').value.trim(),
      expectedCalvingDate: el.querySelector('#qa-calving').value,
      tags: [...selectedTags],
      notes: el.querySelector('#qa-notes').value.trim(),
      status: 'active',
    });

    await onSaveCow(cow);
    savedCount += 1;

    if (addNext) {
      showToast(`Saved cow ${paddedId}! Ready for next.`, 'success', 2000);
      sessionCountEl.textContent = `${savedCount} cow${savedCount === 1 ? '' : 's'} added this session`;
      sessionCountEl.classList.remove('hidden');
      clearForm();
    } else {
      showToast(`Saved cow ${paddedId}`, 'success');
      modal.close();
      onOpenCow(paddedId);
    }
  }

  el.querySelector('#qa-save-next').addEventListener('click', () => submit(true));
  el.querySelector('#qa-save-done').addEventListener('click', () => submit(false));
  el.querySelector('#quick-add-form').addEventListener('submit', (e) => {
    e.preventDefault();
    submit(true);
  });
}
