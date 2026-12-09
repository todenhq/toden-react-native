import React, { useState } from 'react';
import { Pressable, View } from 'react-native';

import { useTheme } from '../components/runtime';
import { UiButton } from '../components/UiButton';
import { UiText } from '../components/Typography';
import { SignaturePad } from '../components/SignaturePad';
import { hasSignature, type SignatureDrawing } from '../lib/signature';
import { useText } from '../i18n/useText';

// The sign-on-screen half of a supporting document: the pad, and one button
// that keeps what was drawn. The button stays disabled until there is real
// ink, so nobody saves a dot. MIRRORS the web SDK's SupportingDocumentSignature.
// The wording is fixed (not customisable), but translated like every text.

export function SupportingDocumentSignature({
  label,
  saving,
  initial,
  onSave,
  onUploadInstead,
}: {
  label: string;
  saving: boolean;
  /** The signature being edited, when there is one. */
  initial?: SignatureDrawing | null;
  onSave: (drawing: SignatureDrawing) => void;
  /** Offered when the workflow also takes a photo of a signature on paper. */
  onUploadInstead?: () => void;
}): React.ReactElement {
  const { colors } = useTheme();
  const t = useText();
  const [drawing, setDrawing] = useState<SignatureDrawing | null>(initial ?? null);
  const [ready, setReady] = useState(initial ? hasSignature(initial) : false);

  return (
    <View>
      <SignaturePad
        label={t('supportingDocuments.signature.padLabel', { document: label })}
        hint={t('supportingDocuments.signature.hint.touch')}
        clearLabel={t('supportingDocuments.signature.clear')}
        disabled={saving}
        initial={initial}
        onChange={(next, enough) => {
          setDrawing(next);
          setReady(enough);
        }}
      />
      <View style={{ height: 8 }} />
      <UiButton
        label={saving ? t('supportingDocuments.signature.saving') : t('supportingDocuments.signature.save')}
        loading={saving}
        disabled={!ready || !drawing}
        onPress={() => {
          if (drawing) onSave(drawing);
        }}
      />
      {onUploadInstead ? (
        <Pressable
          onPress={onUploadInstead}
          disabled={saving}
          accessibilityRole="button"
          style={({ pressed }) => ({
            minHeight: 44,
            justifyContent: 'center',
            alignItems: 'center',
            marginTop: 8,
            opacity: saving ? 0.5 : pressed ? 0.7 : 1,
          })}
        >
          <UiText variant="label" color={colors.primary} style={{ fontSize: 12 }}>
            {t('supportingDocuments.signature.uploadInstead')}
          </UiText>
        </Pressable>
      ) : null}
    </View>
  );
}
