import React, { useState } from 'react';
import { Pressable, Share, View } from 'react-native';
import * as Clipboard from 'expo-clipboard';

import { radius, spacing } from '../config/theme';
import { useTheme } from '../components/runtime';
import { UiText } from '../components/Typography';
import { Icon } from '../components/Icon';
import { CountryFlag } from '../components/CountryFlag';
import { regionCountryName } from '../config/regions';
import { keyPersonRoleLabel } from '../config/keyPeople';
import { useText } from '../i18n/useText';
import { useFlowLanguage } from '../i18n/useFlowLanguage';
import type { AwaitRow } from './KeyPeopleAwaitList';
import { statusView } from './KeyPeopleAwaitStatus';

// One person's card on the KYB "awaiting users" list — split from
// KeyPeopleAwaitList per the 200-line rule.

export function AwaitCard({ row }: { row: AwaitRow }): React.ReactElement {
  const { colors } = useTheme();
  const t = useText();
  const { code: language } = useFlowLanguage();
  const [copied, setCopied] = useState(false);
  const status = statusView(row, colors);

  const share = (): void => {
    if (!row.inviteUrl) return;
    Share.share({ message: row.inviteUrl }).catch(() => undefined);
  };
  const copy = (): void => {
    if (!row.inviteUrl) return;
    Clipboard.setStringAsync(row.inviteUrl)
      .then(() => {
        setCopied(true);
        setTimeout(() => setCopied(false), 2000);
      })
      .catch(() => undefined);
  };

  return (
    <View
      style={{
        backgroundColor: colors.backgroundSecondary,
        borderRadius: radius.md,
        padding: spacing.md,
        marginBottom: spacing.sm,
      }}
    >
      <View style={{ flexDirection: 'row', alignItems: 'flex-start' }}>
        <View style={{ flex: 1, minWidth: 0, marginEnd: spacing.sm }}>
          <View style={{ flexDirection: 'row', alignItems: 'center' }}>
            <UiText
              variant="bodyMedium"
              numberOfLines={1}
              style={{ fontWeight: '700', flexShrink: 1 }}
            >
              {row.name}
              {row.isApplicant ? (
                <UiText variant="bodySmall" color={colors.textMuted}>
                  {`  ${t('keyPeople.await.you')}`}
                </UiText>
              ) : null}
            </UiText>
            {row.isCorporate ? (
              // Readability over subtlety: foreground text on a bordered chip.
              // The muted-on-muted version disappeared on dark org themes.
              <View
                style={{
                  flexDirection: 'row',
                  alignItems: 'center',
                  borderWidth: 1,
                  borderColor: colors.border,
                  backgroundColor: colors.background,
                  borderRadius: radius.full,
                  paddingHorizontal: spacing.xs + 4,
                  paddingVertical: 2,
                  marginStart: spacing.xs + 2,
                }}
              >
                <Icon name="building-2" size={12} color={colors.textDark} />
                <UiText
                  variant="bodySmall"
                  color={colors.textDark}
                  style={{ fontSize: 12, fontWeight: '600', marginStart: 4 }}
                >
                  {t('keyPeople.await.company')}
                </UiText>
              </View>
            ) : null}
          </View>
          <View
            style={{ flexDirection: 'row', alignItems: 'center', flexWrap: 'wrap', marginTop: 2 }}
          >
            <UiText variant="bodySmall" color={colors.textMuted}>
              {keyPersonRoleLabel(row.role, t) ?? t('keyPeople.await.roleFallback')}
              {row.pct ? ` · ${row.pct}%` : ''}
              {row.country ? ' · ' : ''}
            </UiText>
            {row.country ? (
              <>
                <CountryFlag country={row.country} size={14} />
                <UiText variant="bodySmall" color={colors.textMuted}>
                  {` ${regionCountryName(row.country, language)}`}
                </UiText>
              </>
            ) : null}
          </View>
          {row.foundInDocuments ? (
            <View style={{ flexDirection: 'row', alignItems: 'center', marginTop: 4 }}>
              <Icon name="file-text" size={13} color={colors.textMuted} />
              <UiText variant="bodySmall" color={colors.textMuted} style={{ fontSize: 12, marginStart: 4 }}>
                {t('keyPeople.await.foundInDocuments')}
              </UiText>
            </View>
          ) : null}
        </View>
        <View
          style={{
            borderRadius: radius.full,
            paddingHorizontal: spacing.sm + 4,
            paddingVertical: spacing.xs,
            backgroundColor: status.bg,
          }}
        >
          <UiText
            variant="bodySmall"
            color={status.fg}
            style={{ fontWeight: '700', fontSize: 11, letterSpacing: 0.6, textTransform: 'uppercase' }}
          >
            {t(status.label)}
          </UiText>
        </View>
      </View>

      {/* A failed check keeps its link — that is the retry. */}
      {row.inviteUrl ? (
        <View style={{ flexDirection: 'row', marginTop: spacing.sm + 4 }}>
          <Pressable
            onPress={copy}
            accessibilityRole="button"
            accessibilityLabel={t('keyPeople.await.copyLinkFor', { name: row.name })}
            style={{
              flex: 1,
              flexDirection: 'row',
              alignItems: 'center',
              justifyContent: 'center',
              backgroundColor: colors.primary100,
              borderRadius: radius.full,
              paddingVertical: spacing.sm + 2,
              marginEnd: spacing.sm,
            }}
          >
            <Icon name={copied ? 'check' : 'copy'} size={15} color={colors.primary} />
            <UiText
              variant="bodySmall"
              color={colors.primary}
              style={{ fontWeight: '600', marginStart: 6 }}
            >
              {copied ? t('keyPeople.await.copied') : t('keyPeople.await.copyLinkShort')}
            </UiText>
          </Pressable>
          <Pressable
            onPress={share}
            accessibilityRole="button"
            accessibilityLabel={t('keyPeople.await.shareLinkFor', { name: row.name })}
            style={{
              flex: 1,
              flexDirection: 'row',
              alignItems: 'center',
              justifyContent: 'center',
              backgroundColor: colors.primary100,
              borderRadius: radius.full,
              paddingVertical: spacing.sm + 2,
            }}
          >
            <Icon name="share" size={15} color={colors.primary} />
            <UiText
              variant="bodySmall"
              color={colors.primary}
              style={{ fontWeight: '600', marginStart: 6 }}
            >
              {t('keyPeople.await.share')}
            </UiText>
          </Pressable>
        </View>
      ) : null}
    </View>
  );
}
