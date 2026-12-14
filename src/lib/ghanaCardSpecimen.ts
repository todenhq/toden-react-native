// Ghana's own card in the capture guide: the ECOWAS identity card, laid out as
// the real card is (user, 2026-12-12: "make that document template look like
// it"). Front: a light header with the round ECOWAS mark at the left, the
// card's name in the middle over "REPUBLIC OF GHANA", the flag at the right; the
// chip, a faint second photo and a small gold square down the left; the fields
// in the middle; the photo on the RIGHT; a serial number under it. Back: serial,
// chip and contactless mark, flag; notices, the ID number, the signature box and
// the issuer's lines; the ECOWAS mark and an eagle; three machine-readable lines.
//
// Still a drawing in the house style: flat shapes, the drawn person, grey bars
// for every value, the SPECIMEN machine lines. No crest, no security print.
// The React Native mirror of the web SDK's lib/ghana-card-specimen.ts and
// Flutter's config/ghana_card_specimen.dart: change a layout in all three.
import type { SpecimenInput } from './documentSpecimen';
import { INK, chip, fieldRows, fitSize, label, mrz, portrait, printLine, signature } from './documentSpecimenParts';

const WIDTH = 1000;
const INSET = 44;
const CREAM = '#FBF1CF';
const HAZE = '#EEEFD9';
const SAGE = '#DCE6D8';
const GREEN = '#2F6B45';
const GOLD = '#D9A93A';

/** Cream at the top fading to a soft green-grey, in three flat steps, with fine wavy print. */
function background(height: number): string {
  const waves = [230, 290, 350, 410, 470]
    .filter((y) => y < height - 60)
    .map((y) => `M6 ${y}q31 -12 62 0${'t62 0'.repeat(15)}`)
    .join('');
  return `<path d="M6 46A40 40 0 0 1 46 6H954A40 40 0 0 1 994 46V200H6Z" fill="${CREAM}" fill-opacity="0.9"/>
<rect x="6" y="200" width="988" height="160" fill="${HAZE}" fill-opacity="0.9"/>
<path d="M6 360H994V${height - 46}A40 40 0 0 1 954 ${height - 6}H46A40 40 0 0 1 6 ${height - 46}Z" fill="${SAGE}" fill-opacity="0.9"/>
<path d="${waves}" fill="none" stroke="${GREEN}" stroke-width="2" stroke-opacity="0.12"/>`;
}

/** The round ECOWAS mark, as plain rings: no one's real emblem. */
export function ecowasMark(cx: number, cy: number, r: number): string {
  return `<circle cx="${cx}" cy="${cy}" r="${r}" fill="#FFFFFF" stroke="${GREEN}" stroke-width="5"/><circle cx="${cx}" cy="${cy}" r="${r * 0.66}" fill="none" stroke="${GOLD}" stroke-width="4"/><circle cx="${cx}" cy="${cy}" r="${r * 0.3}" fill="${GREEN}"/>`;
}

/** Ghana's flag at the top right: red, gold and green bands, a black star. */
const FLAG = `<rect x="830" y="36" width="120" height="27" fill="#CE1126"/><rect x="830" y="63" width="120" height="27" fill="#FCD116"/><rect x="830" y="90" width="120" height="26" fill="#006B3F"/>
<path d="M890.0 63.0L893.1 71.8L902.4 72.0L894.9 77.6L897.6 86.5L890.0 81.2L882.4 86.5L885.1 77.6L877.6 72.0L886.9 71.8Z" fill="${INK}"/>
<rect x="830" y="36" width="120" height="80" rx="4" fill="none" stroke="${INK}" stroke-width="3"/>`;

/** An eagle as a plain pale silhouette, wings raised. */
const EAGLE = `<circle cx="850" cy="264" r="12" fill="${GREEN}" fill-opacity="0.35"/><path d="M860 258L878 264L860 272Z" fill="${GREEN}" fill-opacity="0.35"/><path d="M850 278C838 278 832 286 830 294L780 260C784 292 800 316 828 324L818 360H882L872 324C900 316 916 292 920 260L870 294C868 286 862 278 850 278Z" fill="${GREEN}" fill-opacity="0.35"/>`;

/** The contactless mark beside the chip: three arcs. */
const CONTACTLESS = `<path d="M552 64A22 22 0 0 1 552 96M566 54A36 36 0 0 1 566 106M580 44A50 50 0 0 1 580 116" fill="none" stroke="${INK}" stroke-width="5" stroke-linecap="round"/>`;

/** The fields as the card stacks them: surname, first names, previous names,
 *  nationality with sex, date of birth with height, the personal ID number,
 *  the document number with the place of issue, then the two dates. */
const FIELDS: Array<Array<[number, number]>> = [
  [[100, 300]],
  [[120, 360]],
  [[130, 240]],
  [[110, 170], [50, 40]],
  [[120, 200], [60, 70]],
  [[150, 300]],
  [[130, 160], [120, 180]],
  [[120, 150], [110, 150]],
];

export function ghanaCardFront(i: SpecimenInput, height: number): string {
  const title = 'ECOWAS IDENTITY CARD';
  const country = 'REPUBLIC OF GHANA';
  return [
    background(height),
    ecowasMark(100, 84, 44),
    label(title, WIDTH / 2, 74, fitSize(title, 600, 40, 2), { font: i.sans, weight: 800, tracking: 2, anchor: 'middle' }),
    printLine(340, 90, 320, 10, true),
    label(country, WIDTH / 2, 140, fitSize(country, 480, 30, 3), { font: i.sans, weight: 800, tracking: 3, anchor: 'middle' }),
    FLAG,
    `<rect x="${INSET}" y="156" width="${WIDTH - INSET * 2}" height="4" rx="2" fill="${INK}" fill-opacity="0.18"/>`,
    chip(56, 196),
    `<g opacity="0.4">${portrait(66, 298, 84, 104, i.accent, 'gcg')}</g>`,
    `<rect x="78" y="${height - 104}" width="40" height="40" rx="6" fill="#E9C46A" stroke="${INK}" stroke-width="3"/>`,
    fieldRows(196, 180, FIELDS, 52),
    portrait(640, 180, WIDTH - INSET - 640, height - 264, i.accent, 'gcp'),
    printLine(WIDTH - INSET - 150, height - 62, 150, 12),
  ].join('');
}

export function ghanaCardBack(i: SpecimenInput, height: number): string {
  const lines = ['I<<<000000000<0<<<<<<<<<<<<<<<', '0000000<0000000<<<<<<<<<<<<<<0', 'SPECIMEN<<SAMPLE<<<<<<<<<<<<<<'];
  return [
    background(height),
    printLine(INSET, 50, 160, 12),
    chip(420, 40),
    CONTACTLESS,
    FLAG,
    printLine(INSET, 150, 560, 10, true),
    printLine(INSET, 172, 500, 10, true),
    printLine(INSET, 194, 380, 10, true),
    printLine(INSET, 222, 280, 14),
    `<rect x="${INSET}" y="252" width="360" height="110" rx="12" fill="#FFFFFF" fill-opacity="0.6" stroke="${INK}" stroke-width="3"/>`,
    signature(INSET + 46, 272, 1.1),
    printLine(INSET, 378, 330, 10, true),
    printLine(INSET, 398, 240, 10, true),
    ecowasMark(560, 300, 60),
    EAGLE,
    `<rect x="24" y="${height - 196}" width="952" height="178" rx="20" fill="#FFFFFF" fill-opacity="0.7"/>`,
    mrz(INSET, height - 150, lines, WIDTH - INSET * 2, 36, 56, i.mono),
  ].join('');
}
