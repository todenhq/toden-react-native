import type { useTheme } from '../components/runtime';
import type { AwaitRow } from './KeyPeopleAwaitList';

// How an awaiting person's status reads on their card. Split from
// KeyPeopleAwaitCard per the 200-line rule. The label is a text key (the web
// SDK's keyPeople.await.status.*); the card shows it in capitals.

export function statusView(
  row: AwaitRow,
  colors: ReturnType<typeof useTheme>['colors'],
): { label: string; bg: string; fg: string } {
  switch (row.status) {
    case 'verified':
      return { label: 'keyPeople.await.status.verified', bg: colors.successBg, fg: colors.success };
    case 'submitted':
      return { label: 'keyPeople.await.status.submitted', bg: colors.successBg, fg: colors.success };
    case 'failed':
      return { label: 'keyPeople.await.status.failed', bg: colors.errorBg, fg: colors.error };
    case 'not_needed':
      return { label: 'keyPeople.await.status.notNeeded', bg: colors.border, fg: colors.textMuted };
    default:
      return {
        label: row.isCorporate ? 'keyPeople.await.status.kybPending' : 'keyPeople.await.status.kycPending',
        bg: colors.primary100,
        fg: colors.primary,
      };
  }
}
