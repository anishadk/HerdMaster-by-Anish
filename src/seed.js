// HerdMaster by Anish — Realistic Starter Herd (loaded once on empty first launch)
// Dates are computed relative to today so reminders, calving timeline & withdrawals stay live.

import { addDaysISO, normalizeCow, todayISO } from './models.js';

export function buildSampleHerd() {
  const today = todayISO();

  return [
    normalizeCow({
      id: '0088',
      earTag5: '40188',
      status: 'sold',
      statusDate: addDaysISO(today, -120),
      statusReason: 'Sold at autumn sale',
      breed: 'British Friesian',
      colourNotes: 'Classic black & white, wide white blaze',
      birthDate: '2018-03-14',
      udder: { FL: 'normal', FR: 'normal', BL: 'normal', BR: 'normal' },
      tags: ['Slow Milker'],
      notes: 'Great brood cow. Kept in archive to preserve family tree links.',
      offspring: [
        {
          id: 'off_0088_1',
          tagNumber: '0124',
          sex: 'Heifer',
          birthDate: '2021-02-18',
          calvingEase: 'Easy',
          notes: 'Strong calf, stayed in milking herd',
        },
      ],
    }),

    normalizeCow({
      id: '0108',
      earTag5: '41208',
      status: 'active',
      breed: 'Holstein',
      colourNotes: 'Mostly white body, black ears',
      birthDate: '2020-04-02',
      udder: { FL: 'normal', FR: 'normal', BL: 'normal', BR: 'normal' },
      tags: ['Always Last'],
      damTag: '',
      expectedCalvingDate: addDaysISO(today, -3),
      notes: 'Check closely in calving pen — 3 days past due date.',
      reminders: [
        {
          id: 'rem_0108_1',
          title: 'Move to fresh straw pen',
          dueDate: today,
          notes: 'Check calf position twice daily',
          done: false,
        },
      ],
    }),

    normalizeCow({
      id: '0124',
      earTag5: '42124',
      status: 'active',
      breed: 'British Friesian',
      colourNotes: 'Even black & white patches, white tail switch',
      birthDate: '2021-02-18',
      udder: { FL: 'normal', FR: 'normal', BL: 'normal', BR: 'normal' },
      tags: [],
      damTag: '0088',
      lastCalvedDate: addDaysISO(today, -62),
      expectedCalvingDate: addDaysISO(today, 210),
      notes: 'Steady, calm cow. Daughter 0418 is also milking well.',
      offspring: [
        {
          id: 'off_0124_1',
          tagNumber: '0418',
          sex: 'Heifer',
          birthDate: '2023-03-22',
          calvingEase: 'Easy',
          notes: 'Replaced well as a first-calver',
        },
        {
          id: 'off_0124_2',
          tagNumber: '59812',
          sex: 'Bull',
          birthDate: addDaysISO(today, -62),
          calvingEase: 'Assisted',
          notes: 'Belgian Blue cross bull calf',
        },
      ],
    }),

    normalizeCow({
      id: '0125',
      earTag5: '42125',
      status: 'active',
      breed: 'Jersey Cross',
      colourNotes: 'Fawn/brown coat with dark muzzle',
      birthDate: '2020-09-10',
      udder: { FL: 'normal', FR: 'normal', BL: 'blind', BR: 'normal' },
      tags: ['3-Teat', 'Slow Milker'],
      lastCalvedDate: addDaysISO(today, -38),
      expectedCalvingDate: addDaysISO(today, 240),
      notes: 'BL quarter blind since 2024 dry period. Good milk solids on 3 quarters.',
      treatments: [
        {
          id: 'trt_0125_1',
          date: addDaysISO(today, -240),
          reason: 'Mastitis Tube',
          legs: ['BL'],
          isActive: false,
          resolvedDate: addDaysISO(today, -225),
          followUpDate: '',
          followUpDone: true,
          withdrawalEndDate: '',
          notes: 'BL quarter later dried off permanently.',
        },
      ],
    }),

    normalizeCow({
      id: '0131',
      earTag5: '43131',
      status: 'active',
      breed: 'Holstein',
      colourNotes: 'Black head and shoulders, white flank',
      birthDate: '2021-10-05',
      udder: { FL: 'normal', FR: 'normal', BL: 'normal', BR: 'normal' },
      tags: ['Lame Prone'],
      lastCalvedDate: addDaysISO(today, -95),
      notes: 'Keep on closer walking track until hoof heals.',
      treatments: [
        {
          id: 'trt_0131_1',
          date: addDaysISO(today, -4),
          reason: 'Sole Ulcer & Block',
          legs: ['BR'],
          isActive: true,
          followUpDate: addDaysISO(today, 3),
          followUpDone: false,
          withdrawalEndDate: addDaysISO(today, 2),
          notes: 'Trimmed BR outer claw, fitted wooden block + NSAID.',
        },
      ],
    }),

    normalizeCow({
      id: '0204',
      earTag5: '44204',
      status: 'active',
      breed: 'Blue / Belgian Blue Cross',
      colourNotes: 'Blue roan speckling on back, dark legs',
      birthDate: '2022-01-29',
      udder: { FL: 'normal', FR: 'issue', BL: 'normal', BR: 'normal' },
      tags: ['Mastitis History', 'Kicker'],
      notes: 'Watch right back leg when attaching cluster. Active FR mastitis watch.',
      treatments: [
        {
          id: 'trt_0204_1',
          date: addDaysISO(today, -1),
          reason: 'Mastitis Tube',
          legs: ['FR'],
          isActive: true,
          followUpDate: addDaysISO(today, 2),
          followUpDone: false,
          withdrawalEndDate: addDaysISO(today, 4),
          notes: 'Mild clots in FR fore-milk. Dump tank milk until withdrawal ends.',
        },
      ],
    }),

    normalizeCow({
      id: '0312',
      earTag5: '45312',
      status: 'active',
      breed: 'Angus Cross',
      colourNotes: 'Solid black, polled head',
      birthDate: '2022-05-11',
      udder: { FL: 'normal', FR: 'normal', BL: 'normal', BR: 'normal' },
      tags: [],
      expectedCalvingDate: addDaysISO(today, 7),
      notes: 'Bagging up nicely. Easy handler.',
    }),

    normalizeCow({
      id: '0418',
      earTag5: '46418',
      status: 'active',
      breed: 'British Friesian',
      colourNotes: 'Mostly black, small white star on forehead',
      birthDate: '2023-03-22',
      udder: { FL: 'normal', FR: 'normal', BL: 'normal', BR: 'normal' },
      tags: ['Always Last'],
      damTag: '0124',
      lastCalvedDate: addDaysISO(today, -18),
      expectedCalvingDate: addDaysISO(today, 19),
      notes: 'Daughter of 0124. Shy around older cows in collecting yard.',
      reminders: [
        {
          id: 'rem_0418_1',
          title: 'Trim rear hooves after dry-off check',
          dueDate: addDaysISO(today, 5),
          notes: 'Book hoof trimmer slot',
          done: false,
        },
      ],
    }),

    normalizeCow({
      id: '1042',
      earTag5: '47042',
      status: 'active',
      breed: 'Hereford Cross',
      colourNotes: 'Dark red body, white face',
      birthDate: '2023-08-03',
      udder: { FL: 'normal', FR: 'normal', BL: 'normal', BR: 'normal' },
      tags: ['Kicker'],
      expectedCalvingDate: addDaysISO(today, 64),
      notes: 'Young cow — calm handling during parlour training.',
    }),
  ];
}
