import React, { useEffect, useState } from 'react';
import { Keyboard, Platform, useWindowDimensions, View } from 'react-native';

import { spacing } from '../../config/theme';
import { useTheme } from '../../components/runtime';
import { UiText } from '../../components/Typography';
import { useText } from '../../i18n/useText';
import { UiButton } from '../../components/UiButton';
import { FloatingSheet } from '../../components/glass/FloatingSheet';
import { SheetScrollView } from '../../components/glass/sheetChrome';
import { addressFieldModes, type AddressFieldKey } from '../../lib/address-field-modes';
import type { AddressCollectionConfig } from '../../types/workflow';
import { AreaFields, EditField, SectionHeading, type DetailPatch, type DetailValues } from './DetailsSheetFields';

// ---------------------------------------------------------------------------
// The EDIT-DETAILS sheet, OkHi-style (user decision 2026-08-31): everything on
// the address is editable. Two grouped sections — street and building, then
// area and region — with the map's answer prefilling the area fields so the
// applicant corrects rather than retypes. An untouched prefill is never
// stored as their claim (the parent only receives what they actually edit).
//
// Each typed field honours its workflow mode (lib/address-field-modes.ts):
// 'off' hides it, 'required' marks it and holds the pin step's Continue.
// Mirrors the web SDK's DetailsSheet; keep the two in lockstep.
//
// Rides the same FloatingSheet every other picker in the SDK uses, and lifts
// above the keyboard like the key-person sheet, since this one is a form.
// ---------------------------------------------------------------------------

export type DetailsPatch = DetailPatch;

export function DetailsSheet({
  isBusiness,
  parts,
  country,
  directionsRequired,
  addressConfig,
  values,
  disabled,
  onChange,
  onClose,
}: {
  isBusiness: boolean;
  /** The map's answer, broken down — the prefill for the area fields. */
  parts: { street?: string | null; area?: string | null; city?: string | null; state?: string | null; postcode?: string | null } | null;
  /** The flow's ISO-2 country (read-only: a verification fact, not a field). */
  country: string | null;
  directionsRequired: boolean;
  /** The flow's address step: which typed fields are offered or required. */
  addressConfig: AddressCollectionConfig | null | undefined;
  values: DetailValues;
  disabled: boolean;
  onChange: (patch: DetailsPatch) => void;
  onClose: () => void;
}): React.ReactElement {
  const { colors } = useTheme();
  const t = useText();
  const { height: screenHeight } = useWindowDimensions();
  const [keyboard, setKeyboard] = useState(0);

  useEffect(() => {
    const show = Platform.OS === 'ios' ? 'keyboardWillShow' : 'keyboardDidShow';
    const hide = Platform.OS === 'ios' ? 'keyboardWillHide' : 'keyboardDidHide';
    const shown = Keyboard.addListener(show, (e) => setKeyboard(e.endCoordinates.height));
    const hidden = Keyboard.addListener(hide, () => setKeyboard(0));
    return () => {
      shown.remove();
      hidden.remove();
    };
  }, []);

  const available = screenHeight - keyboard;
  const maxHeight = Math.min(available * 0.92, screenHeight * 0.85);

  const modes = addressFieldModes(addressConfig);
  const on = (k: AddressFieldKey) => modes[k] !== 'off';
  const req = (k: AddressFieldKey) => modes[k] === 'required';
  const anyRequired = (Object.keys(modes) as AddressFieldKey[]).some(req);

  // Typed wins (a cleared field STAYS cleared); the map's answer fills the
  // gap only while the applicant has never touched the field.
  const shown = (typed: string | undefined, part: string | null | undefined) =>
    typed ?? part?.trim() ?? '';

  const twoCol = { flexDirection: 'row' as const, gap: spacing.sm };
  const col = { flex: 1, minWidth: 0 };
  const showStreetSection = on('propertyNumber') || on('street') || on('unit') || on('propertyName');

  return (
    <FloatingSheet
      visible
      onClose={onClose}
      maxHeight={maxHeight}
      bottomOffset={keyboard}
      closeLabel={t('common.close')}
      // The house sheet header: "Edit your address", the hint, the close.
      title={t('address.details.title')}
      description={
        // No asterisks (user decision 2026-12-11): the optional fields carry
        // the "Optional" pill, so the hint points at that instead.
        anyRequired ? t('address.details.hint.required') : t('address.details.hint')
      }
      // Its scroll view is the body under the pinned bar; the title scrolls in it.
      scroll={false}
    >
      <SheetScrollView
        bounces={false}
        keyboardShouldPersistTaps="handled"
        contentContainerStyle={{ paddingHorizontal: spacing.lg, paddingBottom: spacing.sm }}
      >
        {showStreetSection ? <SectionHeading>{t('address.details.streetSection')}</SectionHeading> : null}
        {on('propertyNumber') || on('street') ? (
          <View style={twoCol}>
            {on('propertyNumber') ? (
              <View style={col}>
                <EditField label={t('address.details.number')} value={values.propertyNumber ?? ''} placeholder={t('address.details.number.placeholder')} maxLength={20} disabled={disabled} required={req('propertyNumber')} onChange={(propertyNumber) => onChange({ propertyNumber })} />
              </View>
            ) : null}
            {on('street') ? (
              <View style={col}>
                <EditField label={t('address.details.street')} value={shown(values.street, parts?.street)} placeholder={t('address.details.street.placeholder')} maxLength={120} disabled={disabled} required={req('street')} onChange={(street) => onChange({ street })} />
              </View>
            ) : null}
          </View>
        ) : null}
        {on('unit') || on('propertyName') ? (
          <View style={[twoCol, { marginTop: spacing.sm }]}>
            {on('unit') ? (
              <View style={col}>
                <EditField label={t('address.details.unit')} value={values.unit ?? ''} placeholder={t('address.details.unit.placeholder')} maxLength={30} disabled={disabled} required={req('unit')} onChange={(unit) => onChange({ unit })} />
              </View>
            ) : null}
            {on('propertyName') ? (
              <View style={col}>
                <EditField label={t('address.details.building')} value={values.propertyName ?? ''} placeholder={t('address.details.building.placeholder')} maxLength={80} disabled={disabled} required={req('propertyName')} onChange={(propertyName) => onChange({ propertyName })} />
              </View>
            ) : null}
          </View>
        ) : null}
        <View style={{ marginTop: spacing.sm }}>
          <EditField
            label={t(isBusiness ? 'address.details.directions.business' : 'address.details.directions')}
            value={values.directions ?? ''}
            placeholder={t('address.details.directions.placeholder')}
            maxLength={500}
            multiline
            disabled={disabled}
            required={directionsRequired}
            onChange={(directions) => onChange({ directions })}
          />
        </View>

        <AreaFields modes={modes} values={values} parts={parts} shown={shown} country={country} disabled={disabled} onChange={onChange} />
      </SheetScrollView>

      {/* Bottom padding to match the web sheet's pb-6: the card floats clear
          of the screen edge by 8, so 16 here lands the button the same
          distance off the home indicator as the web drawer sits off the
          bottom of the window. */}
      <View style={{ paddingHorizontal: spacing.lg, paddingTop: spacing.sm, paddingBottom: spacing.lg }}>
        <UiButton label={t('common.done')} onPress={onClose} />
      </View>
    </FloatingSheet>
  );
}

/** Kept beside the sheet so the pin step's summary row and this share one
 *  shape for the "N details added" count — every editable claim counts. */
export function detailCount(values: Partial<DetailValues>): number {
  return [
    values.propertyNumber,
    values.street,
    values.unit,
    values.propertyName,
    values.directions,
    values.neighbourhood,
    values.city,
    values.state,
    values.postcode,
  ].filter((v) => v?.trim()).length;
}
