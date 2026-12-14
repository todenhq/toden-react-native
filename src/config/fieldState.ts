// ---------------------------------------------------------------------------
// The rules behind one form field (components/UiField.tsx), kept pure so they
// are tested without a renderer. Mirrors the web SDK's components/ui/field.tsx
// and the Flutter SDK's widgets/ui_field.dart.
// ---------------------------------------------------------------------------

/**
 * The control's spoken name: the label, then whether the field may be left
 * empty. The visible label has no marker on a required field (user decision
 * 2026-12-10: no asterisks), so a screen reader hears "Required" in its place,
 * and an optional field's "Optional" pill is read with the name, as on web.
 */
export function fieldAccessibilityLabel(
  label: string,
  optional: string | null | undefined,
  requiredWord: string,
): string {
  return `${label}, ${optional ? optional : requiredWord}`;
}

/**
 * The spoken name of a labelled control outside the business form's boxed
 * field (UiInput, a picker or a group of choices under a FieldLabel): the
 * label, then "Optional" when the pill shows or "Required" when the flow will
 * not continue without it. A field that is neither says only its label.
 */
export function spokenFieldName(
  label: string,
  optional: string | null | undefined,
  required: boolean,
  requiredWord: string,
): string {
  if (optional) return `${label}, ${optional}`;
  return required ? `${label}, ${requiredWord}` : label;
}

/** What the line under the box says: the error, else the hint, else nothing. */
export type FieldLine = { kind: 'error'; text: string } | { kind: 'hint'; text: string } | null;

/**
 * The line under the box. An error waits until the person has left the field
 * (`errorShown`): "RC2" is not wrong, it is unfinished. Until then, and with
 * no error, the hint keeps the line.
 */
export function fieldLine(
  error: string | null | undefined,
  hint: string | null | undefined,
  errorShown: boolean,
): FieldLine {
  if (error && errorShown) return { kind: 'error', text: error };
  if (hint) return { kind: 'hint', text: hint };
  return null;
}

/**
 * Whether a field's error may show before the person has left it: only when
 * its value was already there when the field appeared (the register's, a
 * resumed session's), which is judged straight away. After a blur it always
 * may, and from then on it follows every edit, so a fix clears it at once.
 */
export function errorShownAtStart(prefilled: boolean): boolean {
  return prefilled;
}
