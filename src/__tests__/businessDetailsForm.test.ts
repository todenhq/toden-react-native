import { readFileSync } from 'fs';
import { join } from 'path';

import { detailsRequirementsForCheck, registerRecordNoteShown } from '../config/businessRegisterGap';
import { companyInfoFieldModes } from '../config/business';
import { businessDetailsValid } from '../config/businessDetailsValidity';
import { errorShownAtStart, fieldAccessibilityLabel, fieldLine } from '../config/fieldState';
import { isFutureIsoDate, todayIsoDate } from '../lib/calendar';
import { createTextFn } from '../i18n/translate';
import { ENGLISH_TEXTS } from '../i18n/english';
import { ICONS } from '../components/icons';
import type { BusinessState } from '../store/state';
import type { WorkflowBusinessConfig } from '../types/business';

// ─── The full details form: labels, the field look, the note and the date ───
//
// One label convention on the whole business details step (user decision
// 2026-12-10): no asterisk anywhere; a required field has a plain label, an
// optional one an "Optional" pill beside it. Each field is the bordered box
// with no decorative icon (components/UiField.tsx), and a format error waits
// until the person leaves the field, unless the value was there already. The
// "checked against the registry record" line is hidden when nothing came from
// a register, and a date of incorporation after today cannot be picked and
// holds Continue. The same cases run in the web
// (lib/business-details-form.test.tsx) and Flutter
// (test/business_details_form_test.dart) SDKs.

const read = (rel: string): string => readFileSync(join(__dirname, '..', rel), 'utf8');
const t = createTextFn(undefined, 'en');

describe('the field labels', () => {
  const base = { modes: companyInfoFieldModes(undefined), nameRequired: false };
  const nameRequiredFor = (status: 'manual' | 'register_gap' | 'found') =>
    detailsRequirementsForCheck(base, {
      status,
      registerGapRequiredFields: status === 'register_gap' ? ['registrationName', 'address'] : null,
    }).nameRequired;

  it('mark the name required on the typed-in path and a register gap, optional when found', () => {
    expect(nameRequiredFor('manual')).toBe(true);
    expect(nameRequiredFor('register_gap')).toBe(true);
    expect(nameRequiredFor('found')).toBe(false);
  });

  it('give an optional field the pill reading "Optional", the web SDK\'s key and words', () => {
    expect(t('business.optional')).toBe('Optional');
    expect(ENGLISH_TEXTS['business.optional']).toBe('Optional');
    const inputs = read('screens/BusinessNumberInputs.tsx');
    expect(inputs).toContain("optional={requireName ? null : t('business.optional')}");
    expect(read('screens/CompanyInfoInput.tsx')).toContain("optional={required ? null : t('business.optional')}");
    expect(read('screens/BusinessDetailsFields.tsx')).toContain("optional={t('business.optional')}");
    // The pill: 11px medium, a hairline edge on the soft surface, 8 from the label.
    const field = read('components/UiField.tsx');
    expect(field).toContain('{optional ? <OptionalTag text={optional} /> : null}');
    expect(field).toMatch(/marginStart: 8,\s*paddingHorizontal: 6,\s*paddingVertical: 1,\s*borderRadius: radius\.full,\s*borderWidth: 1,/);
    expect(field).toContain("fontSize: 11, lineHeight: 16, fontWeight: '500'");
  });

  it('are spoken with "Required" or "Optional" after the name, since the label carries no marker', () => {
    expect(fieldAccessibilityLabel('Registration number', null, t('general.field.required'))).toBe(
      'Registration number, Required',
    );
    expect(fieldAccessibilityLabel('Tax ID', t('business.optional'), t('general.field.required'))).toBe(
      'Tax ID, Optional',
    );
  });

  it('are what the step draws, with no asterisk anywhere on it', () => {
    for (const file of [
      'screens/BusinessNumberInputs.tsx',
      'screens/CompanyInfoFields.tsx',
      'screens/CompanyInfoInput.tsx',
      'screens/CompanyTypeField.tsx',
      'screens/BusinessDetailsFields.tsx',
      'screens/BusinessRegionField.tsx',
      'screens/BusinessNumberEntry.tsx',
      'screens/BusinessDetailsStep.tsx',
      'components/UiField.tsx',
    ]) {
      const source = read(file);
      expect(source).not.toContain('business.labelRequired');
      expect(source).not.toContain('business.labelOptional');
      expect(source).not.toMatch(/\brequired(=\{true\})?\s*\n?\s*\/?>|' \*'/);
    }
  });
});

describe('the field look', () => {
  const field = read('components/UiField.tsx');

  it('has no decorative icon at the start of any box, while the date keeps its calendar', () => {
    // The icon only repeated the label, and other forms have none (user
    // decision 2026-12-11). Glyphs that show what a control does stay.
    expect(field).not.toMatch(/\bicon\??:/);
    expect(field).not.toContain('<Icon name={icon}');
    for (const file of [
      'screens/BusinessNumberInputs.tsx',
      'screens/CompanyInfoFields.tsx',
      'screens/CompanyInfoInput.tsx',
      'screens/CompanyTypeField.tsx',
      'screens/BusinessRegionField.tsx',
      'screens/BusinessDetailsFields.tsx',
    ]) {
      const source = read(file);
      expect(source).not.toMatch(/<UiField[^>]*\bicon=/);
      expect(source).not.toMatch(/\bicon: '/);
    }
    // The date field's own calendar is drawn inside a field too, not hidden.
    const date = read('components/UiDateField.tsx');
    expect(date).toContain('<Icon name="calendar" size={18} color={colors.textSecondary} />');
    expect(date).not.toMatch(/field \? null : \(\s*<>\s*<Icon name="calendar"/);
    // The tax ID's receipt glyph was there only for its box.
    expect((ICONS as Record<string, unknown>)['receipt-text']).toBeUndefined();
  });

  it('is the bordered box: 48 tall, 12 in, 10 under the label', () => {
    expect(field).toContain('const LABEL_GAP = 10;');
    expect(field).toContain('const BOX_PADDING = 12;');
    expect(field).toContain('minHeight: sizing.inputHeight,');
    expect(field).toContain('borderColor: shownError || invalid ? colors.error : colors.border,');
    // The focus ring is drawn outside the box, so focus never moves the text.
    expect(field).toMatch(/\{focused \? \([\s\S]*position: 'absolute'[\s\S]*borderColor: colors\.primary/);
  });

  it('shows the error with an alert icon in a live region, else the hint', () => {
    expect(field).toMatch(/<View accessibilityLiveRegion="polite">[\s\S]*<Icon name="alert" size=\{16\} color=\{colors\.error\} \/>/);
    expect(field).toContain('AccessibilityInfo.announceForAccessibility(shownError)');
    expect(fieldLine('Enter a valid email address.', 'We send invites here.', true)).toEqual({
      kind: 'error',
      text: 'Enter a valid email address.',
    });
    expect(fieldLine(null, 'We send invites here.', true)).toEqual({ kind: 'hint', text: 'We send invites here.' });
    expect(fieldLine(null, null, true)).toBeNull();
  });

  it('holds a format error until the person leaves the field', () => {
    // Typed fresh: nothing shows while typing, the hint keeps the line.
    const shown = errorShownAtStart(false);
    expect(shown).toBe(false);
    expect(fieldLine('Enter a valid registration number.', 'Starts with RC.', shown)).toEqual({
      kind: 'hint',
      text: 'Starts with RC.',
    });
    expect(fieldLine('Enter a valid registration number.', null, shown)).toBeNull();
    // Leaving the field shows it, and the box's control reports the blur.
    expect(fieldLine('Enter a valid registration number.', null, true)?.kind).toBe('error');
    expect(field).toContain('const onBlur = useCallback(() => setShown(true), []);');
    expect(read('components/FieldTextInput.tsx')).toContain('onBlur={field?.onBlur}');
  });

  it('judges a prefilled value at once', () => {
    expect(errorShownAtStart(true)).toBe(true);
    expect(fieldLine('Enter a valid email address.', null, errorShownAtStart(true))?.kind).toBe('error');
    expect(read('screens/BusinessNumberInputs.tsx')).toContain("prefilled={number !== ''}");
    expect(read('screens/CompanyInfoInput.tsx')).toContain("prefilled={value !== ''}");
  });

  it('offers the keyboard\'s autofill for what it knows about the company', () => {
    expect(read('screens/BusinessNumberInputs.tsx')).toContain('textContentType="organizationName"');
    const info = read('screens/CompanyInfoFields.tsx');
    expect(info).toContain("autoComplete: 'street-address'");
    expect(info).toContain("autoComplete: 'email'");
    expect(info).toContain("autoComplete: 'url'");
  });

  it('lets the pickers and the phone go bare inside the box', () => {
    expect(read('components/UiSelect.tsx')).toContain('const field = useFieldControl();');
    expect(read('components/UiDateField.tsx')).toContain('const field = useFieldControl();');
    const phone = read('components/PhoneNumberInput.tsx');
    expect(phone).toContain('borderEndWidth: StyleSheet.hairlineWidth,');
  });
});

describe('the "checked against the registry record" line', () => {
  it('is hidden on the typed-in path and a register gap, and shown everywhere else', () => {
    expect(registerRecordNoteShown('manual')).toBe(false);
    expect(registerRecordNoteShown('register_gap')).toBe(false);
    for (const status of ['found', 'skipped', 'unavailable', 'limit_reached', 'idle'] as const) {
      expect(registerRecordNoteShown(status)).toBe(true);
    }
  });

  it('follows the check on the details screen', () => {
    expect(read('screens/BusinessDetailsStep.tsx')).toContain(
      'showRegisterNote={registerRecordNoteShown(check.status)}',
    );
    expect(read('screens/CompanyInfoFields.tsx')).toMatch(
      /\{showRegisterNote \? \(\s*<UiText[^>]*>\s*\{t\('business\.companyInfo\.description'\)\}/,
    );
  });
});

describe('a date of incorporation after today', () => {
  const today = '2026-12-10';
  const workflow = { country: 'SC', companyInfo: { dateOfIncorporation: 'required' } } as unknown as WorkflowBusinessConfig;
  const business = {
    product: 'company',
    registrationNumber: '123456',
    registrationName: 'Acme Holdings',
    contactEmail: '',
    address: '',
    email: '',
    phone: '',
    website: '',
    dateOfIncorporation: '2026-12-10',
    taxId: '',
    vatNumber: '',
    companyType: '',
    natureOfBusiness: '',
  } as BusinessState;
  const valid = (dateOfIncorporation: string, mode = companyInfoFieldModes(workflow)) =>
    businessDetailsValid({
      phase: 'details',
      business: { ...business, dateOfIncorporation },
      modes: mode,
      product: 'company',
      numberValid: true,
      nameRequired: false,
      showContactEmail: false,
      today,
    });

  it('is in the future only when it is a real day after today', () => {
    expect(isFutureIsoDate('2026-12-17', today)).toBe(true);
    expect(isFutureIsoDate('2026-12-10', today)).toBe(false);
    expect(isFutureIsoDate('2020-01-01', today)).toBe(false);
    expect(isFutureIsoDate('', today)).toBe(false);
    expect(isFutureIsoDate('not a date', today)).toBe(false);
    expect(todayIsoDate(new Date(2026, 11, 10, 23, 59))).toBe('2026-12-10');
  });

  it('holds Continue, while today and earlier do not', () => {
    expect(valid('2026-12-17')).toBe(false);
    expect(valid('2026-12-10')).toBe(true);
    expect(valid('2001-05-04')).toBe(true);
  });

  it('cannot be picked, and shows in the error colour if already held', () => {
    const source = read('screens/CompanyInfoInput.tsx');
    expect(source).toContain('maxDate={todayIsoDate()}');
    expect(source).toContain('invalid={isFutureIsoDate(value)}');
    expect(source).toContain("invalid={f.kind === 'date' && isFutureIsoDate(value)}");
    expect(read('components/UiDateField.tsx')).toContain('disabled={isPastMax(day)}');
  });
});
