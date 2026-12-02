// The iOS chip sheet is the system's own: its look is fixed, so its words are
// all an iOS user sees during a read (2026-12-02). Each line says how far the
// read is, names the document in hand, and carries no em dash.
import { NFC_SHEET_DONE, NFC_SHEET_FINISHING, nfcSheetMessage, nfcSheetWaitingMessage } from '../emrtd/stages';
import type { NfcReadStage } from '../emrtd';

const STAGES: NfcReadStage[] = ['waiting', 'authenticating', 'readingData', 'readingSecurity', 'readingPhoto', 'readingDetails', 'done'];

describe('the iOS chip sheet', () => {
  it('says how far the read is on each step', () => {
    expect(nfcSheetMessage('readingPhoto')).toBe('Reading your photo. Keep holding…\n85% done');
    expect(nfcSheetMessage('authenticating')).toMatch(/\n15% done$/);
  });

  it('names the document in hand and where the phone goes', () => {
    expect(nfcSheetWaitingMessage('passport')).toBe('Hold the top of your phone flat against your passport');
    expect(nfcSheetWaitingMessage('card')).toBe('Hold the top of your phone flat against your ID card');
    expect(nfcSheetMessage('waiting', 'card')).toBe(nfcSheetWaitingMessage('card'));
  });

  it('closes with the in-app tick\'s words', () => {
    expect(NFC_SHEET_DONE).toBe('Chip read');
  });

  it('has no em dash anywhere', () => {
    const lines = [...STAGES.map((s) => nfcSheetMessage(s)), ...STAGES.map((s) => nfcSheetMessage(s, 'card')), NFC_SHEET_FINISHING, NFC_SHEET_DONE];
    for (const line of lines) expect(line).not.toContain('—');
  });
});
