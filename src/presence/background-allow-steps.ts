// ---------------------------------------------------------------------------
// What the phone shows after "Continue with automatic checks", in the OS's own words.
//
// The OS prompt cannot be retried, so the screen before it says exactly what to
// tap. That depends on the platform, on the Android version, and on whether
// location was already allowed: without it the OS asks for "while using" first,
// and only then for "all the time". Before Android 10 there is no "all the
// time" option at all; allowing location is the whole answer.
//
// The OS's labels are quoted as its English wording; in another language the
// translation stands in, which may differ from the phone's own label.
// Pure, and mirrors the Flutter SDK's presence_background_allow_steps.dart;
// change both together.
// ---------------------------------------------------------------------------

import { defaultText } from '../i18n/translate';
import type { TextFn } from '../i18n/types';

export interface AllowSteps {
  lead: string;
  /** The OS's own label for the option to tap. */
  tap: string;
}

export interface AllowStepsInput {
  platform: 'ios' | 'android';
  /** Android API level; absent reads as a current phone. */
  androidApi?: number;
  /** Location is already allowed while using the app. */
  foregroundGranted: boolean;
}

export function backgroundAllowSteps(input: AllowStepsInput, t: TextFn = defaultText): AllowSteps {
  const { platform, androidApi, foregroundGranted } = input;
  const willAsk = t('presence.allowSteps.willAsk');
  if (platform === 'ios') {
    return {
      lead: foregroundGranted ? willAsk : t('presence.allowSteps.ios.twice'),
      tap: t('presence.allowSteps.ios.always'),
    };
  }
  const api = androidApi ?? Number.MAX_SAFE_INTEGER;
  if (api < 29) return { lead: willAsk, tap: t('presence.allowSteps.android.allow') };
  if (api === 29) {
    return {
      lead: foregroundGranted ? willAsk : t('presence.allowSteps.android10.twice'),
      tap: t('presence.allowSteps.android.allTheTime'),
    };
  }
  return {
    lead: foregroundGranted ? t('presence.allowSteps.android.settings') : t('presence.allowSteps.android.settingsFirst'),
    tap: t('presence.allowSteps.android.allTheTime'),
  };
}

/** Shown when the phone's answer could not be seen: where Settings has it. */
export function backgroundSettingsSteps(platform: 'ios' | 'android', t: TextFn = defaultText): AllowSteps {
  return {
    lead: t('presence.allowSteps.settings.lead'),
    tap: platform === 'ios' ? t('presence.allowSteps.settings.ios') : t('presence.allowSteps.android.allTheTime'),
  };
}
