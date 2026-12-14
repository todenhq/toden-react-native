import React, { useRef, useState } from 'react';
import type { TextInput } from 'react-native';

import { useFlowState } from '../components/runtime';
import type { PhoneNumberInputHandle } from '../components/PhoneNumberInput';
import { TestContactsControl } from '../components/TestContactsPicker';
import { useTestContacts } from '../components/useTestContacts';
import { testContactsControlShown, type TestContact } from '../lib/testContacts';

/**
 * The tester's Test data for the contact step's field (lib/testContacts.ts):
 * the control for the end of the label row, in Sandbox and Development when
 * the server lists any, else undefined. Test numbers are built for the
 * dial-code country the field shows, so they follow it (`onCountryChange`).
 * A pick fills the field through `emailField` or `phoneField` and never sends.
 */
export function useContactTestData({
  isEmail,
  email,
  phoneValue,
  onEmailChange,
  onPhoneChange,
}: {
  isEmail: boolean;
  email: string;
  /** What the phone field holds (E.164). */
  phoneValue?: string;
  onEmailChange: (value: string) => void;
  onPhoneChange: (value: { e164: string; isValid: boolean }) => void;
}): {
  accessory: React.ReactElement | undefined;
  emailField: React.RefObject<TextInput | null>;
  phoneField: React.RefObject<PhoneNumberInputHandle | null>;
  onCountryChange: (country: string) => void;
} {
  const channel = isEmail ? 'email' : 'phone';
  const environment = useFlowState((s) => s.serverConfig.environment);
  const [dialCountry, setDialCountry] = useState<string | null>(null);
  const testContacts = useTestContacts(channel, dialCountry);
  const emailField = useRef<TextInput>(null);
  const phoneField = useRef<PhoneNumberInputHandle>(null);
  const fill = (row: TestContact): void => {
    if (isEmail) return onEmailChange(row.value);
    phoneField.current?.fill(row.value, row.country);
    // The server's own test number is sendable, whatever the numbering plan
    // says of it; typing over it judges the digits again.
    onPhoneChange({ e164: row.value, isValid: true });
  };
  const accessory = testContactsControlShown({ environment, testContacts }) ? (
    <TestContactsControl
      channel={channel}
      testContacts={testContacts}
      value={isEmail ? email : phoneValue}
      onFill={fill}
      focusField={() => (isEmail ? emailField.current?.focus() : phoneField.current?.focus())}
    />
  ) : undefined;
  return { accessory, emailField, phoneField, onCountryChange: setDialCountry };
}
