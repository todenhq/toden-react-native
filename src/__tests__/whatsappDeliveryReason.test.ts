import { deliveryFrom } from '../lib/contact-engine-answer';
import { engineStep, initialEngineState } from '../lib/contact-engine-state';
import { engineView } from '../lib/contact-engine-view';
import { otherChannelShown } from '../lib/contact-engine-links';
import { defaultText } from '../i18n/translate';
import type { EngineState } from '../lib/contact-engine-model';

// What the code screen says when Core cannot confirm a WhatsApp code. During
// Core's grace period after a refused SMS fallback the status reads `unknown`:
// the code may still arrive and still works, so the line never says it failed,
// and "Text me instead" stays only while Core allows another code. Once Core
// says the fallback was refused for good (`delivery.reason`), the line says
// neither way worked.

const NOW = Date.parse('2026-11-17T10:00:00.000Z');
const CTX = { previewMode: false, contactChannel: 'phone' as const, smsOffered: true };
const clock = { date: null, retryAfter: null, receivedAtMs: NOW };

function answer(delivery: Record<string, unknown>) {
  return {
    kind: 'http' as const,
    status: 200,
    body: {
      challengeId: 'c1', verified: false, expiresAt: '2026-11-17T10:10:00.000Z', deliveryChannel: 'whatsapp', codeLength: 6,
      delivery: { sendCount: 1, ...delivery }, resendAvailableAt: delivery.resendAvailableAt ?? null,
    },
    clock,
    error: null,
  };
}

function afterWhatsappSend(): EngineState {
  return engineStep(initialEngineState, { type: 'sendAnswered', answer: answer({ status: 'pending', resendAvailableAt: '2026-11-17T10:00:30.000Z' }) } as never, CTX).state;
}

function polled(delivery: Record<string, unknown>) {
  const state = afterWhatsappSend();
  const next = engineStep(state, { type: 'statusAnswered', answer: answer(delivery), generation: state.generation } as never, CTX).state;
  return engineView(next, { nowMs: NOW });
}

describe('delivery.reason', () => {
  it('is read when Core sends it, and null otherwise', () => {
    expect(deliveryFrom({ delivery: { status: 'failed', sendCount: 1, reason: 'sms_fallback_refused' } }).reason).toBe('sms_fallback_refused');
    expect(deliveryFrom({ delivery: { status: 'failed', sendCount: 1 } }).reason).toBeNull();
    expect(deliveryFrom({ delivery: { status: 'failed', sendCount: 1, reason: 7 } }).reason).toBeNull();
  });

  it('says neither WhatsApp nor a text message worked after a refused fallback', () => {
    const view = polled({ status: 'failed', resendAvailableAt: null, reason: 'sms_fallback_refused' });
    expect(view.statusKey).toBe('contact.delivery.failedFallbackRefusedNoResend');
    expect(defaultText(view.statusKey!)).toBe('We could not send your code by WhatsApp or by text message.');
    expect(view.primary).toBe('sendNew');
    expect(view.textInsteadOpen).toBe(false);
  });

  it('reads a reason it does not know as a plain failure', () => {
    expect(polled({ status: 'failed', resendAvailableAt: null, reason: 'later_reason' }).statusKey).toBe('contact.delivery.failedNoResend');
  });
});

describe('a WhatsApp code Core cannot confirm yet', () => {
  it('says it may still arrive, keeps the field open and drops "Text me instead" when no further code is allowed', () => {
    const view = polled({ status: 'unknown', resendAvailableAt: null });
    expect(defaultText(view.statusKey!)).toBe('Your code may still arrive on WhatsApp. Enter it when it does.');
    expect(view.codeField).toBe('enabled');
    expect(otherChannelShown('sms', true, view)).toBeNull();
  });

  it('keeps "Text me instead" while Core still allows another code', () => {
    const view = polled({ status: 'unknown', resendAvailableAt: '2026-11-17T10:00:00.000Z' });
    expect(view.statusKey).toBe('contact.delivery.unknownWhatsapp');
    expect(otherChannelShown('sms', true, view)).toBe('sms');
  });

  it('stays honest once the polls run out: the code may still arrive', () => {
    const state = afterWhatsappSend();
    const view = engineView(engineStep(state, { type: 'pollExhausted' } as never, CTX).state, { nowMs: NOW });
    expect(view.delivery).toBe('unknown');
    expect(view.statusKey).toBe('contact.delivery.unknownWhatsapp');
    expect(view.codeField).toBe('enabled');
  });

  it('never hides "Send by WhatsApp instead", which is a new send', () => {
    expect(otherChannelShown('whatsapp', true, { smsFallback: false, textInsteadOpen: false })).toBe('whatsapp');
  });
});
