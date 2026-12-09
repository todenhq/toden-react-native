import { documentName } from '../config/idTypes';
import { createTextFn } from '../i18n/translate';

// The full names Core's ID catalogue sends ("National Identification Number
// (NIN)") translate like the SDK's own; English is unchanged.
describe('document names sent by Core', () => {
  const pack = { 'National Identification Number (NIN)': "Numéro d'identification national (NIN)" };

  it('read in the flow language', () => {
    expect(documentName('National Identification Number (NIN)', createTextFn(undefined, 'fr', {}, pack))).toBe(
      "Numéro d'identification national (NIN)",
    );
  });

  it('stay as they came in English, and for a name the SDK does not know', () => {
    expect(documentName('National Identification Number (NIN)')).toBe('National Identification Number (NIN)');
    expect(documentName('CURP (Clave Única de Registro de Población)', createTextFn(undefined, 'fr', {}, pack))).toBe(
      'CURP (Clave Única de Registro de Población)',
    );
  });
});

describe('IDs the SDK names by acronym alone', () => {
  const pack = {
    'National Identification Number (NIN)': "Numéro d'identification national (NIN)",
    'Bank Verification Number (BVN)': 'Numéro de vérification bancaire (BVN)',
  };

  it('show the full name translated in another language', () => {
    const t = createTextFn(undefined, 'fr', {}, pack);
    expect(documentName('NIN', t)).toBe("Numéro d'identification national (NIN)");
    expect(documentName('BVN', t)).toBe('Numéro de vérification bancaire (BVN)');
  });

  it('keep the acronym in English, or where no translation is held', () => {
    expect(documentName('NIN')).toBe('NIN');
    expect(documentName('NIN', createTextFn(undefined, 'de', {}, {}))).toBe('NIN');
  });
});

// Core sent "Driver's License" before 2026-12-09 and "Driver's Licence" after
// it; the name made up from the `drivers-license` key has no apostrophe.
describe("a driver's licence", () => {
  const spellings = ["Driver's Licence", "Driver's License", 'Drivers Licence', 'Drivers License'];

  it('reads as the UK spelling in English, whichever spelling came', () => {
    for (const label of spellings) expect(documentName(label)).toBe("Driver's Licence");
  });

  it('reads through the same translation, whichever spelling came', () => {
    const t = createTextFn(undefined, 'fr', {}, { "Driver's Licence": 'Permis de conduire' });
    for (const label of spellings) expect(documentName(label, t)).toBe('Permis de conduire');
  });
});
