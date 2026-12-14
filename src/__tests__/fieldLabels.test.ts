import { readdirSync, readFileSync, statSync } from 'fs';
import { join } from 'path';

import { spokenFieldName } from '../config/fieldState';
import { createTextFn } from '../i18n/translate';

// ─── One label convention on every input in the SDK ───
//
// User decision 2026-12-11, after the business details form: a required field
// has a plain label (no red *, no " *", no "(required)"), spoken "Required";
// an optional field carries the "Optional" pill beside its label, 10 above the
// field. components/UiField.tsx FieldLabel draws it, UiInput uses it, and the
// key person sheet, the questionnaire, the address details, the bank account,
// the applicant role, contact, the ID number and the documents all follow it.

const SRC = join(__dirname, '..');
const read = (rel: string): string => readFileSync(join(SRC, rel), 'utf8');
const t = createTextFn(undefined, 'en');

/** Every .tsx under a folder, relative to src. */
function tsxUnder(dir: string): string[] {
  return readdirSync(join(SRC, dir)).flatMap((name) => {
    const rel = `${dir}/${name}`;
    if (statSync(join(SRC, rel)).isDirectory()) return tsxUnder(rel);
    return name.endsWith('.tsx') ? [rel] : [];
  });
}

/** An asterisk drawn after a label, or a label key that bakes one in. */
const ASTERISK = /\{' \*'\}|> \*<\/UiText>|'business\.labelRequired'/;
/** A label key that bakes in "(optional)" instead of the pill. */
const SUFFIXED_OPTIONAL =
  /'business\.labelOptional'|'keyPeople\.form\.email\.labelOptionalPerson'|'address\.details\.directions(\.business)?\.optional'/;

describe('no screen marks a field with an asterisk or "(optional)"', () => {
  const files = [...tsxUnder('screens'), ...tsxUnder('components')];

  it('finds the screens to check', () => {
    expect(files.length).toBeGreaterThan(50);
    expect(files).toContain('screens/KeyPersonForm.tsx');
  });

  it.each(files)('%s', (file) => {
    const source = read(file);
    expect(source).not.toMatch(ASTERISK);
    expect(source).not.toMatch(SUFFIXED_OPTIONAL);
  });
});

describe('the label row', () => {
  const field = read('components/UiField.tsx');
  const input = read('components/UiInput.tsx');

  it('puts the pill beside the label and 10 between the row and the field', () => {
    expect(field).toMatch(/export function FieldLabel\([\s\S]*gap = LABEL_GAP,[\s\S]*\{optional \? <OptionalTag text=\{optional\} \/> : null\}/);
    expect(field).toContain('const LABEL_GAP = 10;');
    expect(field).toContain('<FieldLabel label={label} optional={optional} spoken={false} gap={0} />');
  });

  it('is what every UiInput draws, with no asterisk and the field spoken with its state', () => {
    expect(input).toContain('<FieldLabel label={label} optional={optional} spoken={false} />');
    expect(input).toContain("spokenFieldName(label, optional, required, t('general.field.required'))");
    expect(input.match(/accessibilityLabel=\{accessibilityLabel\}/g)).toHaveLength(2);
    expect(input).not.toContain("' *'");
  });

  it('speaks "Required" or "Optional" after the name, and only the label when neither applies', () => {
    const required = t('general.field.required');
    expect(spokenFieldName('Full name', null, true, required)).toBe('Full name, Required');
    expect(spokenFieldName('Position or title', t('business.optional'), false, required)).toBe(
      'Position or title, Optional',
    );
    expect(spokenFieldName('Search', null, false, required)).toBe('Search');
  });

  it('reads the pill from a key whose English is exactly "Optional"', () => {
    expect(t('business.optional')).toBe('Optional');
    expect(t('supportingDocuments.card.optional')).toBe('Optional');
  });
});

describe('the key person sheet', () => {
  const form = read('screens/KeyPersonForm.tsx');

  it('has plain labels and the Optional pill on what may be left empty', () => {
    // Name: required, plain.
    expect(form).toMatch(/placeholderPerson'\)\}\s*required\s/);
    // Position, registration number and country: optional.
    expect(form).toMatch(/label=\{t\('keyPeople\.form\.title\.label'\)\}\s*optional=\{t\('business\.optional'\)\}/);
    expect(form).toMatch(
      /label=\{t\('keyPeople\.form\.registrationNumber\.label'\)\}\s*optional=\{t\('business\.optional'\)\}/,
    );
    expect(form).toMatch(/label=\{t\('keyPeople\.form\.country\.label'\)\}[\s\S]*?optional=\{t\('business\.optional'\)\}/);
    // Ownership and email follow the workflow.
    expect(form).toContain("required={stakeRequired}\n        optional={stakeRequired ? null : t('business.optional')}");
    expect(form).toContain("required={needsEmail}\n        optional={needsEmail ? null : t('business.optional')}");
    // The owners toggle carries the pill too.
    expect(form).toContain("<OptionalTag text={t('business.optional')} />");
  });

  it('keeps why a person\'s email is asked for, now under the field', () => {
    expect(form).toContain("t('keyPeople.form.email.hintPerson')");
    expect(t('keyPeople.form.email.hintPerson')).toBe('Used to send their verification link.');
  });

  it('marks the owners and their shares optional, and the role required', () => {
    const owners = read('screens/KeyPersonOwners.tsx');
    expect(owners.match(/optional=\{t\('business\.optional'\)\}/g)).toHaveLength(2);
    expect(read('screens/KeyPersonRoleChips.tsx')).toContain("<FieldLabel label={t('keyPeople.form.role.label')} required />");
  });
});

describe('the other forms', () => {
  it('the questionnaire: plain when required, the pill when not', () => {
    const q = read('screens/QuestionnaireField.tsx');
    expect(q).toContain("optional={required ? null : t('business.optional')}");
    expect(q).not.toContain('colors.error}> *');
  });

  it('the address details: the pill on every field the workflow does not require', () => {
    expect(read('screens/address/DetailsSheetFields.tsx')).toContain(
      "optional={required ? null : t('business.optional')}",
    );
    const sheet = read('screens/address/DetailsSheet.tsx');
    expect(sheet).toContain('required={directionsRequired}');
    expect(sheet).toContain("t('address.details.hint.required')");
    expect(t('address.details.hint.required')).toBe(
      'Correct anything the map got wrong. Fields marked Optional can be left empty.',
    );
  });

  it('the applicant role: the role required, the name optional', () => {
    const step = read('screens/ApplicantRoleStep.tsx');
    expect(step).toMatch(/<FieldLabel\s*label=\{t\('business\.applicant\.roleLabel'\)\}\s*required/);
    expect(step).toMatch(/label=\{t\('business\.applicant\.nameLabel'\)\}\s*optional=\{t\('business\.optional'\)\}/);
  });

  it('bank account, contact, the code and the ID number: required, plain', () => {
    expect(read('screens/BankAccountFieldInput.tsx')).toContain('<FieldLabel label={field.label} required />');
    expect(read('screens/BankAccountStep.tsx')).toContain("<FieldLabel label={t('bankAccount.bankLabel')} required />");
    const contact = read('screens/ContactDestinationField.tsx');
    expect(contact).toMatch(/contact\.email\.label', scopedBusiness\)\)\}\s*required/);
    expect(contact).toContain("<FieldLabel label={t(businessKey('contact.phone.label', scopedBusiness))} required />");
    expect(read('components/ContactCodeEntry.tsx')).toMatch(/label=\{t\('contact\.code\.label'\)\}\s*required/);
    expect(read('screens/IdInputStep.tsx')).toMatch(/label=\{def \? \(def\.inputLabel \?\? def\.label\) : undefined\}\s*required/);
  });

  it('documents: no "Required" pill or asterisk, the pill on an optional one', () => {
    const card = read('screens/SupportingDocumentCard.tsx');
    expect(card).toContain("optional={required ? null : t('supportingDocuments.card.optional')}");
    expect(card).not.toContain('DocumentStatePill');
    expect(read('screens/business-documents/GroupPanel.tsx')).toContain(
      "{group.required ? null : <OptionalTag text={t('business.optional')} />}",
    );
    expect(read('screens/BusinessDocumentSlot.tsx')).toContain(
      "{!required && !compact ? <OptionalTag text={t('business.optional')} /> : null}",
    );
    expect(read('screens/SupportingDocumentsStep.tsx')).not.toMatch(/'Required' : 'Optional'/);
  });
});
