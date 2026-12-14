import { chosenDocumentName, shortDocumentLabel } from '../config/idTypes';
import { inSentence } from '../components/readyPrimerContent';
import { defaultText } from '../i18n/translate';

// Outside the picker the PVC is "voter's card" (user, 2026-12-11), as on web
// and Flutter: "Checking your voter's card".
describe("the PVC's short name", () => {
  it("is voter's card", () => {
    expect(shortDocumentLabel('pvc', "Permanent Voter's Card")).toBe("Voter's Card");
    expect(chosenDocumentName('pvc')).toBe("Voter's Card");
    expect(defaultText('uploadDocument.handover.title', { document: inSentence(chosenDocumentName('pvc')) }))
      .toBe("Checking your voter's card");
  });

  it('leaves the passport and other names as they were', () => {
    expect(shortDocumentLabel('passport', 'International Passport')).toBe('Passport');
    expect(shortDocumentLabel('drivers_license', "Driver's Licence")).toBe("Driver's Licence");
  });
});
