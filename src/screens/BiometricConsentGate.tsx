import React, { useCallback, useEffect, useRef, useState } from 'react';
import { View } from 'react-native';

import { spacing } from '../config/theme';
import { useEffectiveCountry, useFlowState, useVerificationConfig, useVerificationStore } from '../components/runtime';
import { Spinner } from '../components/Spinner';
import { useText } from '../i18n/useText';
import { useFlowLanguage } from '../i18n/useFlowLanguage';
import { defaultText } from '../i18n/translate';
import {
  BIOMETRIC_CONSENT_KEYS,
  BIOMETRIC_CONSENT_TEXT_VERSION,
  biometricConsentCopy,
  biometricConsentStepOf,
  consentDocumentOf,
  consentLocale,
  type BiometricConsentCheck,
} from '../lib/biometricConsent';
import {
  agreeToBiometricConsent,
  checkBiometricConsent,
  hasAgreedInFlow,
  rememberAgreedInFlow,
} from '../lib/biometricConsentFlow';
import { BiometricConsentScreen } from './BiometricConsentScreen';

type Phase = 'checking' | 'ask' | 'clear';

/**
 * Stands in front of the flow's first face capture (the liveness step, which
 * is also the selfie when the liveness check is off). On mount it asks the
 * server whether this session must collect biometric consent; the camera
 * mounts only once the answer is no (or no answer came), or once the person
 * has agreed and the server has recorded it. Every flow that captures a face
 * passes through here, resumed sessions included. lib/biometricConsentFlow.ts
 * holds the outcomes.
 */
export function BiometricConsentGate({ children }: { children: React.ReactNode }): React.ReactElement {
  const store = useVerificationStore();
  const config = useVerificationConfig();
  const api = useFlowState((s) => s.api);
  const sessionId = useFlowState((s) => s.sessionId);
  const markDeclined = useFlowState((s) => s.markDeclined);
  // Blanks the step's header, as on the liveness hand-over: the screen carries its own title.
  const setHeaderBlank = useFlowState((s) => s.setSelfieHandingOver);
  const country = useEffectiveCountry();
  const t = useText();
  const { code: flowLanguage } = useFlowLanguage();
  const step = biometricConsentStepOf(config);

  const [phase, setPhase] = useState<Phase>(() => (hasAgreedInFlow(store, sessionId) ? 'clear' : 'checking'));
  const [check, setCheck] = useState<BiometricConsentCheck | null>(null);
  const [sending, setSending] = useState(false);
  const [failed, setFailed] = useState(false);
  const mounted = useRef(true);
  useEffect(
    () => () => {
      mounted.current = false;
    },
    [],
  );

  useEffect(() => {
    if (phase !== 'checking') return;
    let live = true;
    const state = store.getState();
    const document = consentDocumentOf({
      country,
      idType: state.selectedIdType,
      front: state.mediaIds.documentFront,
      back: state.mediaIds.documentBack,
    });
    void checkBiometricConsent(
      { ...(sessionId ? { sessionId } : {}), step, ...(document ? { document } : {}) },
      { check: (body, signal) => api.biometricConsentCheck(body, signal), markDeclined },
    ).then((outcome) => {
      if (!live) return;
      if (outcome.kind === 'ask') {
        setCheck(outcome.check);
        setPhase('ask');
      } else if (outcome.kind === 'skip') {
        setPhase('clear');
      }
      // Declined: the flow moves to its declined screen; nothing to do here.
    });
    return () => {
      live = false;
    };
  }, [phase, store, api, sessionId, step, country, markDeclined]);

  const asking = phase === 'ask';
  useEffect(() => {
    if (!asking) return;
    setHeaderBlank(true);
    return () => setHeaderBlank(false);
  }, [asking, setHeaderBlank]);

  const copy = biometricConsentCopy(t, check?.retentionMonths);
  const agree = useCallback(async () => {
    if (sending || !check) return;
    setSending(true);
    setFailed(false);
    const english = biometricConsentCopy(defaultText, check.retentionMonths);
    const outcome = await agreeToBiometricConsent(
      {
        ...(sessionId ? { sessionId } : {}),
        textVersion: BIOMETRIC_CONSENT_TEXT_VERSION,
        text: copy.text,
        locale: consentLocale(flowLanguage, copy, english),
        step,
      },
      { agree: (body) => api.biometricConsentAgree(body), markDeclined },
    );
    if (!mounted.current) return;
    setSending(false);
    if (outcome === 'given') {
      rememberAgreedInFlow(store, sessionId);
      setPhase('clear');
    } else if (outcome === 'failed') {
      setFailed(true);
    }
  }, [sending, check, sessionId, copy, flowLanguage, step, api, markDeclined, store]);

  if (phase === 'clear') return <>{children}</>;
  if (phase === 'checking') {
    return (
      <View style={{ flex: 1, minHeight: 240, alignItems: 'center', justifyContent: 'center', paddingVertical: spacing.xl }}>
        <Spinner size="large" />
      </View>
    );
  }
  return (
    <BiometricConsentScreen
      copy={copy}
      policyUrl={check?.policyUrl ?? null}
      sending={sending}
      errorMessage={failed ? t(BIOMETRIC_CONSENT_KEYS.error) : null}
      onAgree={() => void agree()}
    />
  );
}
