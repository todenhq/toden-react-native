import React from 'react';
import { View } from 'react-native';
import { SvgXml } from 'react-native-svg';
// Raw flag SVG strings — the SAME source the web SDK uses (`country-flag-icons`),
// so the flags match. The WHOLE set is imported, not a curated subset: Global
// Documents let a workflow offer any ISO country, and a picker where some rows
// have a flag and others fall back to a grey box looks broken rather than
// incomplete. The strings are small and the bundler tree-shakes nothing here
// anyway, since the lookup is by runtime code.
import * as Flags from 'country-flag-icons/string/3x2';

import { radius, withAlpha } from '../config/theme';
import { FLAG_ACCENTS } from '../lib/flagAccents.generated';
import { FLAG_RING_ALPHA, flagInsideRing, flagRingWidth } from '../lib/flagMark';
import { useTheme } from './runtime';

// Circular country flag — the RN mirror of the web SDK's `CountryFlag` and
// Flutter's `UiCountryFlag`. Renders the country-flag-icons 3:2 SVG via
// react-native-svg, cropped to a circle (cover-fit, like the web SDK's
// `object-cover` + `rounded-full`). Works identically on iOS and Android (no
// emoji-flag dependency, which Android does not render).

const FLAGS = Flags as unknown as Record<string, string | undefined>;

/** Whether there is a flag to draw for this ISO-2 code (CountryFlag renders nothing otherwise). */
export function hasCountryFlag(country: string | null | undefined): boolean {
  return !!country && !!FLAGS[country.toUpperCase()];
}

export interface CountryFlagProps {
  /** Any ISO-3166 alpha-2 code. */
  country?: string | null;
  size?: number;
}

export function CountryFlag({ country, size = 20 }: CountryFlagProps): React.ReactElement | null {
  if (!country) return null;
  const xml = FLAGS[country.toUpperCase()];
  if (!xml) return null;

  // The flag is 3:2; to cover a square circle we render it wider than the circle
  // and let the circular clip crop the sides (matches the web's object-cover).
  const flagWidth = size * 1.5;

  return (
    <View
      style={{
        width: size,
        height: size,
        borderRadius: radius.full,
        overflow: 'hidden',
        backgroundColor: 'rgba(0,0,0,0.04)',
        alignItems: 'center',
        justifyContent: 'center',
      }}
    >
      <SvgXml xml={xml} width={flagWidth} height={size} preserveAspectRatio="xMidYMid slice" />
    </View>
  );
}

/** The flag's accent colour (`#rrggbb`), or null for a code with none. */
export function flagAccentOf(country: string | null | undefined): string | null {
	return (country && FLAG_ACCENTS[country.toUpperCase()]) || null;
}

/**
 * A flag as the country sheets draw it, the way the bank list draws a bank
 * (BankLogo.tsx, user request 2026-12-01): the flag fills a circle, and
 * around it, touching it, runs a thick ring in the flag's own accent
 * (lib/flagAccents.generated.ts) at 55%, so it reads as the country's colour
 * and frames the flag rather than competing. 44 in a list, 32 in a field, 72
 * as the wrong-country sheet's hero (its ring 5 wide), 24 leading that
 * sheet's buttons (its ring 2 wide): lib/flagMark.ts flagRingWidth has the
 * widths. A country with no accent is ringed in the organisation's colour.
 */
export function FlagMark({ country, size = 44 }: { country?: string | null; size?: number }): React.ReactElement {
	const { colors } = useTheme();
	const ringWidth = flagRingWidth(size);
	const accent = flagAccentOf(country);
	const ring = withAlpha(accent ?? colors.primary, FLAG_RING_ALPHA, colors.background);
	return (
		<View
			accessibilityElementsHidden
			importantForAccessibility="no-hide-descendants"
			style={{
				width: size,
				height: size,
				borderRadius: size / 2,
				borderWidth: hasCountryFlag(country) ? ringWidth : 0,
				borderColor: ring,
				alignItems: "center",
				justifyContent: "center",
			}}
		>
			<CountryFlag country={country} size={flagInsideRing(size)} />
		</View>
	);
}
