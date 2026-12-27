// HerdMaster by Anish — Domain Models, Schema Helpers & Evaluators

export const APP_SCHEMA_VERSION = 1;

export const BREEDS = [
  'Holstein Friesian (Black & White)',
  'British Friesian',
  'Belted Galloway',
  'Red Belted Galloway / Cross',
  'Belgian Blue (Blue / Cross)',
  'Angus (including Angus Bull / Cross)',
  'Red Jersey',
  'Pure Black',
  'Other',
];

export const COAT_COLOURS = [
  'Black & White',
  'Pure Black',
  'White / Blue',
  'Red',
  'Black Belted',
  'Red Belted',
];

export const DEFAULT_TRAIT_TAGS = [
  'Slow Milker',
  'Kicker',
  'Always Last',
  'Lame Prone',
  'Mastitis History',
  '3-Teat',
];

export const QUARTER_KEYS = ['FL', 'FR', 'BL', 'BR'];
export const QUARTER_LABELS = {
  FL: 'Front Left',
  FR: 'Front Right',
  BL: 'Back Left',
  BR: 'Back Right',
};

export const QUARTER_STATES = ['normal', 'blind', 'issue'];

export const TREATMENT_PRESETS = [
  'Foot Trim / Block',
  'Digital Dermatitis',
  'Sole Ulcer',
  'White Line Disease',
  'Mastitis Tube',
  'Pain Relief (NSAID)',
  'Antibiotic Course',
  'Milk Fever / Calcium',
  'Dry Cow Therapy',
  'Vaccination',
];

export const CALVING_EASE_OPTIONS = ['Easy', 'Assisted', 'Hard'];

export const ARCHIVE_STATUSES = [
  { value: 'active', label: 'Active in Herd' },
  { value: 'sold', label: 'Sold' },
  { value: 'culled', label: 'Culled' },
  { value: 'archived', label: 'Archived' },
];

export function uid(prefix = 'id') {
  return `${prefix}_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 8)}`;
}

// Local YYYY-MM-DD helper (avoids timezone off-by-one shifts)
export function todayISO() {
  const d = new Date();
  return toLocalISODate(d);
}

export function toLocalISODate(date) {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const d = String(date.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export function addDaysISO(baseISO, deltaDays) {
  const d = parseLocalISO(baseISO || todayISO());
  d.setDate(d.getDate() + deltaDays);
  return toLocalISODate(d);
}

export function parseLocalISO(iso) {
  if (!iso || typeof iso !== 'string') return null;
  const parts = iso.split('-').map(Number);
  if (parts.length !== 3 || parts.some(Number.isNaN)) return null;
  return new Date(parts[0], parts[1] - 1, parts[2]);
}

export function daysFromToday(iso) {
  const target = parseLocalISO(iso);
  if (!target) return null;
  const now = parseLocalISO(todayISO());
  return Math.round((target.getTime() - now.getTime()) / (1000 * 60 * 60 * 24));
}

export function formatShortDate(iso) {
  const d = parseLocalISO(iso);
  if (!d) return '';
  return d.toLocaleDateString(undefined, { day: 'numeric', month: 'short', year: 'numeric' });
}

export function formatDayLabel(days) {
  if (days === null || days === undefined) return '';
  if (days < -1) return `${Math.abs(days)}d overdue`;
  if (days === -1) return '1d overdue';
  if (days === 0) return 'Today';
  if (days === 1) return 'Tomorrow';
  return `In ${days}d`;
}

// Normalize 4-digit freeze-brand ID input
export function cleanBrandId(raw) {
  const digits = String(raw || '').replace(/\D/g, '');
  if (!digits) return '';
  if (digits.length > 4) return digits.slice(0, 4);
  return digits.padStart(4, '0');
}

export function isValidBrandId(raw) {
  return /^\d{4}$/.test(String(raw || '').trim());
}

export function numericBrandId(id) {
  const n = parseInt(String(id || '').replace(/\D/g, ''), 10);
  return Number.isNaN(n) ? Number.MAX_SAFE_INTEGER : n;
}

export function sortCowsById(cows) {
  return [...cows].sort((a, b) => {
    const diff = numericBrandId(a.id) - numericBrandId(b.id);
    if (diff !== 0) return diff;
    return String(a.id).localeCompare(String(b.id));
  });
}

// Age calculation from optional birthDate
export function calculateAge(birthDateISO) {
  const birth = parseLocalISO(birthDateISO);
  if (!birth) return null;
  const now = parseLocalISO(todayISO());
  if (birth > now) return 'Not born yet';

  let years = now.getFullYear() - birth.getFullYear();
  let months = now.getMonth() - birth.getMonth();
  let days = now.getDate() - birth.getDate();

  if (days < 0) {
    months -= 1;
  }
  if (months < 0) {
    years -= 1;
    months += 12;
  }

  if (years === 0 && months === 0) {
    const diffDays = Math.max(0, Math.round((now - birth) / 86400000));
    return diffDays === 1 ? '1 day' : `${diffDays} days`;
  }
  if (years === 0) return months === 1 ? '1m' : `${months}m`;
  if (months === 0) return `${years}y`;
  return `${years}y ${months}m`;
}

// Guarantee every optional field exists on read/import (future-proof schema evolution)
export function normalizeCow(raw = {}) {
  const udder = raw.udder && typeof raw.udder === 'object' ? raw.udder : {};
  const normalizeQuarter = (v) => (QUARTER_STATES.includes(v) ? v : 'normal');
  const nowIso = new Date().toISOString();

  return {
    schemaVersion: Number(raw.schemaVersion) || APP_SCHEMA_VERSION,
    id: String(raw.id || '').trim(),
    earTag5: String(raw.earTag5 || '').replace(/\D/g, '').slice(0, 5),
    status: ARCHIVE_STATUSES.some((s) => s.value === raw.status) ? raw.status : 'active',
    statusDate: raw.statusDate || '',
    statusReason: raw.statusReason || '',
    breed: BREEDS.includes(raw.breed) ? raw.breed : (raw.breed || ''),
    coatColour: String(raw.coatColour || '').trim(),
    colourNotes: String(raw.colourNotes || ''),
    birthDate: raw.birthDate || '',
    udder: {
      FL: normalizeQuarter(udder.FL),
      FR: normalizeQuarter(udder.FR),
      BL: normalizeQuarter(udder.BL),
      BR: normalizeQuarter(udder.BR),
    },
    tags: Array.isArray(raw.tags)
      ? [...new Set(raw.tags.map((t) => String(t).trim()).filter(Boolean))]
      : [],
    notes: String(raw.notes || ''),
    damTag: String(raw.damTag || '').trim(),
    offspring: Array.isArray(raw.offspring)
      ? raw.offspring.map((o) => ({
          id: o.id || uid('off'),
          tagNumber: String(o.tagNumber || '').trim(),
          sex: o.sex === 'Bull' ? 'Bull' : (o.sex === 'Heifer' ? 'Heifer' : ''),
          birthDate: o.birthDate || '',
          calvingEase: CALVING_EASE_OPTIONS.includes(o.calvingEase) ? o.calvingEase : '',
          notes: String(o.notes || ''),
        }))
      : [],
    treatments: Array.isArray(raw.treatments)
      ? raw.treatments.map((t) => ({
          id: t.id || uid('trt'),
          date: t.date || todayISO(),
          reason: String(t.reason || '').trim(),
          legs: Array.isArray(t.legs)
            ? t.legs.filter((l) => QUARTER_KEYS.includes(l))
            : (t.leg && QUARTER_KEYS.includes(t.leg) ? [t.leg] : []),
          isActive: Boolean(t.isActive),
          resolvedDate: t.resolvedDate || '',
          followUpDate: t.followUpDate || '',
          followUpDone: Boolean(t.followUpDone),
          withdrawalEndDate: t.withdrawalEndDate || '',
          notes: String(t.notes || ''),
        }))
      : [],
    reminders: Array.isArray(raw.reminders)
      ? raw.reminders.map((r) => ({
          id: r.id || uid('rem'),
          title: String(r.title || '').trim(),
          dueDate: r.dueDate || '',
          notes: String(r.notes || ''),
          done: Boolean(r.done),
        }))
      : [],
    expectedCalvingDate: raw.expectedCalvingDate || '',
    lastCalvedDate: raw.lastCalvedDate || '',
    primaryPhotoId: raw.primaryPhotoId || null,
    createdAt: raw.createdAt || nowIso,
    updatedAt: raw.updatedAt || nowIso,
  };
}

// Udder analysis
export function analyzeUdder(cow) {
  const u = cow.udder || {};
  const blind = QUARTER_KEYS.filter((k) => u[k] === 'blind');
  const issues = QUARTER_KEYS.filter((k) => u[k] === 'issue');
  const functionalCount = 4 - blind.length;
  const has3TeatTag = (cow.tags || []).includes('3-Teat');
  const isThreeTeat = blind.length > 0 || has3TeatTag;

  let blindBadge = null;
  if (blind.length > 0) {
    blindBadge = `${functionalCount}-Teat (No ${blind.join(', ')})`;
  } else if (has3TeatTag) {
    blindBadge = '3-Teat';
  }

  let issueBadge = null;
  if (issues.length > 0) {
    issueBadge = `Mastitis: ${issues.join(', ')}`;
  }

  return { blind, issues, functionalCount, isThreeTeat, blindBadge, issueBadge };
}

export function getActiveWithdrawals(cow) {
  return (cow.treatments || []).filter((t) => {
    if (!t.withdrawalEndDate) return false;
    const d = daysFromToday(t.withdrawalEndDate);
    return d !== null && d >= 0;
  });
}

export function getActiveTreatments(cow) {
  return (cow.treatments || []).filter((t) => t.isActive);
}

// Health & Status dot evaluator (Red / Amber / Green)
export function evaluateCowStatus(cow) {
  if (cow.status !== 'active') {
    return { level: 'gray', label: ARCHIVE_STATUSES.find((s) => s.value === cow.status)?.label || 'Archived', reasons: [] };
  }

  const redReasons = [];
  const amberReasons = [];

  const udder = analyzeUdder(cow);
  if (udder.issues.length > 0) {
    redReasons.push(`Quarter issue (${udder.issues.join(', ')})`);
  }

  const activeTreatments = getActiveTreatments(cow);
  if (activeTreatments.length > 0) {
    redReasons.push(activeTreatments[0].reason || 'Active treatment / lame');
  }

  const activeWithdrawals = getActiveWithdrawals(cow);
  if (activeWithdrawals.length > 0) {
    const latest = activeWithdrawals.sort((a, b) => b.withdrawalEndDate.localeCompare(a.withdrawalEndDate))[0];
    redReasons.push(`Withdrawal until ${formatShortDate(latest.withdrawalEndDate)}`);
  }

  if (cow.expectedCalvingDate) {
    const days = daysFromToday(cow.expectedCalvingDate);
    if (days !== null && days <= 30) {
      amberReasons.push(days < 0 ? `Calving overdue (${Math.abs(days)}d)` : `Calving ${formatDayLabel(days).toLowerCase()}`);
    }
  }

  // Follow-ups due within 7 days or overdue
  for (const t of cow.treatments || []) {
    if (t.followUpDate && !t.followUpDone) {
      const days = daysFromToday(t.followUpDate);
      if (days !== null && days <= 7) {
        amberReasons.push(`Follow-up ${formatDayLabel(days).toLowerCase()}`);
        break;
      }
    }
  }

  // Custom reminders due within 14 days or overdue
  for (const r of cow.reminders || []) {
    if (r.dueDate && !r.done) {
      const days = daysFromToday(r.dueDate);
      if (days !== null && days <= 14) {
        amberReasons.push(`${r.title} (${formatDayLabel(days)})`);
        break;
      }
    }
  }

  if (redReasons.length > 0) {
    return { level: 'red', label: 'Attention', reasons: redReasons };
  }
  if (amberReasons.length > 0) {
    return { level: 'amber', label: 'Upcoming', reasons: amberReasons };
  }
  return { level: 'green', label: 'Normal', reasons: [] };
}

export function isCalvingSoon(cow, windowDays = 30) {
  if (cow.status !== 'active' || !cow.expectedCalvingDate) return false;
  const d = daysFromToday(cow.expectedCalvingDate);
  return d !== null && d <= windowDays;
}

export function isLameOrTreatment(cow) {
  if (cow.status !== 'active') return false;
  const udder = analyzeUdder(cow);
  return (
    udder.issues.length > 0 ||
    getActiveTreatments(cow).length > 0 ||
    getActiveWithdrawals(cow).length > 0
  );
}

export function hasCalvedThisSeason(cow, seasonStartISO) {
  const start = seasonStartISO || `${new Date().getFullYear()}-01-01`;
  if (cow.lastCalvedDate && cow.lastCalvedDate >= start) return true;
  return (cow.offspring || []).some((o) => o.birthDate && o.birthDate >= start);
}

// Aggregate all reminders across active cows
export function collectReminders(cows) {
  const items = [];
  const active = cows.filter((c) => c.status === 'active');

  for (const cow of active) {
    // Expected calving dates within 30 days or overdue
    if (cow.expectedCalvingDate) {
      const days = daysFromToday(cow.expectedCalvingDate);
      if (days !== null && days <= 30) {
        items.push({
          id: `calving_${cow.id}`,
          kind: 'calving',
          kindLabel: 'Calving',
          cowId: cow.id,
          title: days < 0 ? 'Calving overdue' : 'Expected calving',
          detail: cow.breed || '',
          date: cow.expectedCalvingDate,
          days,
          overdue: days < 0,
          canComplete: false,
        });
      }
    }

    // Treatment follow-ups & withdrawal end dates
    for (const t of cow.treatments || []) {
      if (t.followUpDate && !t.followUpDone) {
        const days = daysFromToday(t.followUpDate);
        if (days !== null && days <= 14) {
          items.push({
            id: `followup_${cow.id}_${t.id}`,
            kind: 'followup',
            kindLabel: 'Follow-up',
            cowId: cow.id,
            treatmentId: t.id,
            title: `Check: ${t.reason || 'Treatment'}`,
            detail: t.legs?.length ? `Leg ${t.legs.join(', ')}` : '',
            date: t.followUpDate,
            days,
            overdue: days < 0,
            canComplete: true,
          });
        }
      }

      if (t.withdrawalEndDate) {
        const days = daysFromToday(t.withdrawalEndDate);
        if (days !== null && days >= 0 && days <= 14) {
          items.push({
            id: `withdrawal_${cow.id}_${t.id}`,
            kind: 'withdrawal',
            kindLabel: 'Withdrawal',
            cowId: cow.id,
            treatmentId: t.id,
            title: `Withdrawal ends (${t.reason || 'Treatment'})`,
            detail: days === 0 ? 'Ends today' : 'Keep milk/meat withheld',
            date: t.withdrawalEndDate,
            days,
            overdue: false,
            canComplete: false,
          });
        }
      }
    }

    // Custom reminders on cow
    for (const r of cow.reminders || []) {
      if (r.dueDate && !r.done) {
        const days = daysFromToday(r.dueDate);
        if (days !== null && days <= 30) {
          items.push({
            id: `custom_${cow.id}_${r.id}`,
            kind: 'custom',
            kindLabel: 'Reminder',
            cowId: cow.id,
            reminderId: r.id,
            title: r.title || 'Custom reminder',
            detail: r.notes || '',
            date: r.dueDate,
            days,
            overdue: days < 0,
            canComplete: true,
          });
        }
      }
    }
  }

  return items.sort((a, b) => a.days - b.days || numericBrandId(a.cowId) - numericBrandId(b.cowId));
}

// Find a cow by 4-digit ID or 5-digit ear tag (matches active AND archived!)
export function findCowByTag(cows, tag) {
  const clean = String(tag || '').trim();
  if (!clean) return null;
  const exact = cows.find((c) => c.id === clean || (c.earTag5 && c.earTag5 === clean));
  if (exact) return exact;
  const padded = /^\d{1,4}$/.test(clean) ? clean.padStart(4, '0') : '';
  if (padded) return cows.find((c) => c.id === padded) || null;
  return null;
}

// Bidirectional dam/offspring resolver
export function getFamilyLinks(cow, allCows) {
  // 1. Direct dam link stored on this cow
  let damCow = cow.damTag ? findCowByTag(allCows, cow.damTag) : null;
  let damDisplayTag = cow.damTag || '';

  // 2. Reverse discovery: if another cow lists THIS cow's ID or earTag5 in her offspring list
  if (!damCow) {
    const inferred = allCows.find(
      (other) =>
        other.id !== cow.id &&
        (other.offspring || []).some((o) => {
          const t = String(o.tagNumber || '').trim();
          return t && (t === cow.id || (cow.earTag5 && t === cow.earTag5) || (/^\d{1,4}$/.test(t) && t.padStart(4, '0') === cow.id));
        })
    );
    if (inferred) {
      damCow = inferred;
      damDisplayTag = inferred.id;
    }
  }

  // 3. Offspring logged on this cow + reverse lookup for cows that set this cow as their damTag
  const offspringItems = (cow.offspring || []).map((o) => ({
    ...o,
    linkedCow: findCowByTag(allCows, o.tagNumber),
  }));

  const seenLinkedIds = new Set(offspringItems.filter((i) => i.linkedCow).map((i) => i.linkedCow.id));

  for (const other of allCows) {
    if (other.id === cow.id || seenLinkedIds.has(other.id)) continue;
    const dt = String(other.damTag || '').trim();
    if (!dt) continue;
    const pointsToSelf =
      dt === cow.id ||
      (cow.earTag5 && dt === cow.earTag5) ||
      (/^\d{1,4}$/.test(dt) && dt.padStart(4, '0') === cow.id);
    if (pointsToSelf) {
      offspringItems.push({
        id: `rev_${other.id}`,
        tagNumber: other.id,
        sex: 'Heifer',
        birthDate: other.birthDate || '',
        calvingEase: '',
        notes: 'Linked via Dam field',
        linkedCow: other,
        isReverseOnly: true,
      });
    }
  }

  // Sort offspring newest birth date first
  offspringItems.sort((a, b) => (b.birthDate || '').localeCompare(a.birthDate || ''));

  return { damCow, damDisplayTag, offspringItems };
}

// Universal search matcher
export function cowMatchesSearch(cow, rawQuery) {
  const q = String(rawQuery || '').trim().toLowerCase();
  if (!q) return true;

  const haystack = [
    cow.id,
    cow.id.replace(/^0+/, ''),
    cow.earTag5,
    cow.breed,
    cow.coatColour,
    cow.colourNotes,
    cow.notes,
    cow.damTag,
    cow.status,
    ...(cow.tags || []),
    ...(cow.offspring || []).flatMap((o) => [o.tagNumber, o.sex, o.notes, o.calvingEase]),
    ...(cow.treatments || []).flatMap((t) => [t.reason, t.notes, ...(t.legs || [])]),
    ...(cow.reminders || []).flatMap((r) => [r.title, r.notes]),
  ]
    .filter(Boolean)
    .join(' ')
    .toLowerCase();

  return q.split(/\s+/).every((part) => haystack.includes(part));
}

// Compute Quick Count Bar metrics
export function computeStats(cows, seasonStartISO) {
  const active = cows.filter((c) => c.status === 'active');
  return {
    total: active.length,
    lame: active.filter((c) => isLameOrTreatment(c)).length,
    threeTeat: active.filter((c) => analyzeUdder(c).isThreeTeat).length,
    dueSoon: active.filter((c) => isCalvingSoon(c, 30)).length,
    calvedSeason: active.filter((c) => hasCalvedThisSeason(c, seasonStartISO)).length,
    archived: cows.length - active.length,
  };
}

// CSV Export generator
export function cowsToCSV(cows) {
  const headers = [
    'ID (4-digit)',
    'Ear Tag (5-digit)',
    'Status',
    'Status Date',
    'Status Reason',
    'Breed',
    'Birth Date',
    'Age',
    'Coat / Colour',
    'Colour / Markings',
    'Health Status',
    'Status Summary',
    'Udder FL',
    'Udder FR',
    'Udder BL',
    'Udder BR',
    'Teat Summary',
    'Parlour Tags',
    'Dam ID',
    'Offspring Tags',
    'Expected Calving',
    'Last Calved',
    'Active Withdrawal Until',
    'Treatment Count',
    'Notes',
  ];

  const escape = (val) => {
    const s = String(val ?? '');
    if (/[",\n\r]/.test(s)) return `"${s.replace(/"/g, '""')}"`;
    return s;
  };

  const rows = sortCowsById(cows).map((cow) => {
    const st = evaluateCowStatus(cow);
    const ud = analyzeUdder(cow);
    const withdrawals = getActiveWithdrawals(cow).sort((a, b) =>
      b.withdrawalEndDate.localeCompare(a.withdrawalEndDate)
    );
    return [
      cow.id,
      cow.earTag5,
      cow.status,
      cow.statusDate,
      cow.statusReason,
      cow.breed,
      cow.birthDate,
      calculateAge(cow.birthDate) || '',
      cow.coatColour,
      cow.colourNotes,
      st.level.toUpperCase(),
      st.reasons.join('; '),
      cow.udder.FL,
      cow.udder.FR,
      cow.udder.BL,
      cow.udder.BR,
      ud.blindBadge || (ud.issueBadge || '4-Teat Normal'),
      (cow.tags || []).join('; '),
      cow.damTag,
      (cow.offspring || []).map((o) => `${o.tagNumber}${o.sex ? ` (${o.sex})` : ''}`).join('; '),
      cow.expectedCalvingDate,
      cow.lastCalvedDate,
      withdrawals[0]?.withdrawalEndDate || '',
      (cow.treatments || []).length,
      cow.notes,
    ].map(escape);
  });

  return [headers.map(escape).join(','), ...rows.map((r) => r.join(','))].join('\r\n');
}
