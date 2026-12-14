import { describeInMonorepo, sharedVectors } from './helpers/monorepo';
import { contactSendBody } from '../services/contactEngineApi';
import {
  ORGANISATION_NOTICE_ID,
  SEND_CODE_ON_WHATSAPP,
  TODEN_NOTICE_ID,
  WHATSAPP_NOTICE_LOCALE,
  initialPhoneChannel,
  phoneChannelsFor,
  whatsappConsent,
  whatsappNotice,
  whatsappNoticeText,
  whatsappSenderKind,
} from '../config/whatsapp-optin';

// The WhatsApp choice's rules, replayed from the table all three SDKs share
// (sdk-flutter/test/whatsapp_optin_vectors.json). A notice's text is the
// "Send code on WhatsApp" label, Core's evidence of what the person pressed,
// so the words are pinned exactly.

interface Vectors {
  locale: string;
  noticeIds: { toden: string; organisation: string };
  copy: { whatsappButton: string };
  texts: Array<{ noticeId: string; text: string }>;
  senders: Array<{ served: unknown; kind: string }>;
  notices: Array<{
    channels: string[] | null; countryChannels?: Record<string, string[]>; country?: string;
    optInFlag: boolean | null; sender: string | null; noticeId: string | null; initialVia: string; offered: string[];
  }>;
  bodies: Array<{ via: 'sms' | 'whatsapp'; noticeId: string | null; shownAt: string; consent: unknown }>;
}

const V = sharedVectors<Vectors>('sdk-flutter/test/whatsapp_optin_vectors.json', {
  locale: '', noticeIds: { toden: '', organisation: '' }, copy: { whatsappButton: '' }, texts: [], senders: [], notices: [], bodies: [],
});

describeInMonorepo('the WhatsApp choice (shared vectors)', () => {
  it("names Core's notices and their locale", () => {
    expect([TODEN_NOTICE_ID, ORGANISATION_NOTICE_ID, WHATSAPP_NOTICE_LOCALE]).toEqual([V.noticeIds.toden, V.noticeIds.organisation, V.locale]);
  });

  it('words the WhatsApp button exactly', () => {
    expect(SEND_CODE_ON_WHATSAPP).toBe(V.copy.whatsappButton);
  });

  it.each(V.texts)('reports $noticeId as the button label, word for word', ({ noticeId, text }) => {
    expect(whatsappNoticeText(noticeId)).toBe(text);
    expect(text).toBe(V.copy.whatsappButton);
  });

  it.each(V.senders)('reads the served sender $served as $kind', ({ served, kind }) => {
    expect(whatsappSenderKind(served)).toBe(kind);
  });

  it("reads Sandbox and Development's simulated sender as Toden's, with Toden's notice", () => {
    expect(V.senders).toContainEqual({ served: 'simulated', kind: 'toden' });
    expect(whatsappSenderKind('simulated')).toBe('toden');
    expect(whatsappNotice({ channels: ['sms', 'whatsapp'], whatsappSender: 'simulated' })?.noticeId).toBe(TODEN_NOTICE_ID);
    expect(initialPhoneChannel({ channels: ['sms', 'whatsapp'], whatsappSender: 'simulated' })).toBe('whatsapp');
  });

  it.each(V.notices)('picks $noticeId and starts on $initialVia for $channels in $country, sender $sender', (row) => {
    const config = {
      channels: row.channels,
      countryChannels: row.countryChannels,
      consent: row.optInFlag === null ? undefined : { whatsappOptIn: row.optInFlag },
      whatsappSender: row.sender,
    };
    const notice = whatsappNotice(config, row.country);
    expect(notice?.noticeId ?? null).toBe(row.noticeId);
    if (notice) expect(notice.text).toBe(SEND_CODE_ON_WHATSAPP);
    expect(initialPhoneChannel(config, row.country)).toBe(row.initialVia);
    expect(phoneChannelsFor(config, row.country)).toEqual(row.offered);
  });

  it.each(V.bodies)('sends consent for $via with $noticeId', ({ via, noticeId, shownAt, consent }) => {
    const notice = noticeId ? { noticeId, text: '' } : null;
    expect(whatsappConsent(via, notice, new Date(shownAt)) ?? null).toEqual(consent);
  });
});

it('puts the consent on a phone send and never on an email one', () => {
  const notice = { noticeId: TODEN_NOTICE_ID, text: '' };
  const consent = whatsappConsent('whatsapp', notice, new Date('2026-12-08T10:00:00.000Z'));
  const phone = contactSendBody({ channel: 'phone', destination: '+2348031234567', codeLength: 6, via: 'whatsapp', consent });
  expect(phone).toEqual({
    channel: 'phone', destination: '+2348031234567', codeLength: 6, via: 'whatsapp',
    consent: { whatsappOptIn: { noticeId: 'whatsapp_otp_toden_v4', locale: 'en', shownAt: '2026-12-08T10:00:00.000Z', fallbackShown: false } },
  });
  const email = contactSendBody({ channel: 'email', destination: 'a@b.co', codeLength: 6, via: 'whatsapp', consent });
  expect(email).not.toHaveProperty('consent');
  const sms = contactSendBody({ channel: 'phone', destination: '+2348031234567', codeLength: 6, via: 'sms' });
  expect(sms).not.toHaveProperty('consent');
});

// jest here runs without a renderer, so the screen's accessibility contract is
// pinned on its source, as contactEngineScreens.test.ts does.
