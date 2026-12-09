// ---------------------------------------------------------------------------
// Fixed texts for errors and messages built outside the screens (services,
// lib, config, store), consent, contact and the result screens. Not
// customisable (a workflow cannot change them), but translated like every
// other text: each screen reads them through t(). Where the web SDK's
// catalogue has the same text, the key is its key.
// ---------------------------------------------------------------------------

/** Key to its English wording. */
export const MESSAGES_FIXED_TEXTS: Readonly<Record<string, string>> = {
  // services/errors.ts: what a failed upload or submission says (the web SDK's general-errors.ts).
  'general.error.entityTypeMismatch':
    'This verification is set up for a different kind of record. Contact the organisation that sent it.',
  'general.error.missingDocumentsNamed':
    'Required business documents are missing: {documents}. Please go back and upload them.',
  'general.error.missingDocuments': 'Some required business documents are missing. Please go back and upload them.',
  'general.error.invalidApiKey': 'Invalid API key. Please contact support.',
  'general.error.insufficientCreditsAmounts': 'Insufficient credits. Required: ${required}, Available: ${balance}',
  'general.error.insufficientCredits': 'Insufficient credits to process this verification.',
  'general.error.idTypeNotAllowed':
    "This ID type isn't enabled for your organization. Contact your administrator to request access.",
  'general.error.documentVerificationDisabled': 'Document verification is currently disabled for your organization.',
  'general.error.govDbCheckDisabled':
    'Government database verification is currently disabled for your organization.',
  'general.error.featureDisabled': 'This verification feature is currently disabled for your organization.',
  'general.error.server': 'A server error occurred. Please try again in a moment.',
  'general.error.network': 'Network error. Please check your connection and try again.',
  'general.error.unreachable': "Couldn't reach the server. Check your connection and try again.",
  'general.error.sessionUnavailable': 'We could not start your verification. Check your connection and try again.',
  'general.error.unknown': 'Something went wrong. Please try again.',
  // services/uploadErrors.ts: an uploaded PDF that needs a password to open.
  'general.error.pdfPasswordProtected':
    'This PDF is locked with a password. Upload a copy without the password, or a photo or screenshot of the page.',
  // A camera showing no colour (liveness/cameraColour.ts): the liveness banner
  // (screens/liveness/LivenessLive.tsx) and the document camera's held shutter
  // (components/CameraViewfinder.tsx).
  'general.camera.noColour':
    'Your camera is showing a black and white picture. Turn on a light, or switch to another camera.',
  // A cancelled, declined or refused-repeat session (lib/session-*.ts, lib/repeat-refusal.ts).
  'general.sessionCancelled.title': 'This verification was cancelled',
  'general.sessionCancelled.description':
    'This verification was cancelled. Contact the organisation that sent it if you think this is a mistake.',
  'general.sessionDeclined.title': 'This verification has ended',
  'general.sessionDeclined.description':
    'This verification has ended. Contact the organisation that sent it if you need help.',
  'contact.declined.email.title': "We couldn't verify your email address",
  'contact.declined.phone.title': "We couldn't verify your phone number",
  'contact.declined.description':
    'The code was entered incorrectly too many times, so this verification has ended. Contact the organisation that sent it if you need help.',
  'presence.declined.title': "We couldn't verify your face",
  'presence.declined.description':
    'The face check did not succeed in the attempts allowed, so this verification has ended. Contact the organisation that sent it if you need help.',
  'general.alreadyVerified.title': "You're already verified",
  'general.alreadyVerified.description': "You've already completed this verification. There's nothing more to do.",
  'general.verificationPending.title': "We're still checking your details",
  'general.verificationPending.description':
    "Your earlier verification is still being checked, so there's no need to start again.",
  'general.verificationPending.track.received.stage': 'Done',
  'general.verificationPending.track.received.title': 'Details received',
  'general.verificationPending.track.received.caption': 'We have everything we need from you.',
  'general.verificationPending.track.checking.stage': 'Now',
  'general.verificationPending.track.checking.title': 'Being checked',
  'general.verificationPending.track.checking.caption': 'This can take a little while.',
  'general.verificationPending.track.result.stage': 'Next',
  'general.verificationPending.track.result.title': "You'll hear back",
  'general.verificationPending.track.result.caption': "We'll let you know the result.",
  // The contact step: its errors (services/contactErrors.ts), code entry and panels.
  'contact.error.invalidCode': 'That code is not correct. Please try again.',
  'contact.error.codeExpired': 'This code has expired. Request a new one.',
  'contact.error.tooManyAttempts': 'Too many incorrect attempts. Request a new code.',
  'contact.error.codeInvalid': 'This code is no longer valid. Request a new one.',
  'contact.error.invalidDestination': 'That does not look valid. Please check and try again.',
  'contact.error.rateLimited': 'Too many codes requested. Please wait a while and try again.',
  'contact.error.sendFailed': 'We could not send the code. Please try again.',
  'contact.error.network': 'Network error. Check your connection and try again.',
  'contact.error.generic': 'Something went wrong. Please try again.',
  'contact.error.corporateEmailRequired':
    'Use your work email address. Personal email services such as Gmail are not accepted here.',
  'contact.error.withAttemptLeft': '{error} {count} attempt left.',
  'contact.error.withAttemptsLeft': '{error} {count} attempts left.',
  'contact.code.sendNew': 'Send a new code',
  'contact.code.expiresSoon': 'The code expires in 5 minutes.',
  'contact.code.sendOtherChannel': "Didn't get it? Send by {channel} instead",
  'general.codeExpiry.countdown': 'The code expires in {time}',
  'general.codeExpiry.expired': 'The code has expired. Request a new one.',
  'contact.channel.sms': 'SMS',
  'contact.channel.whatsapp': 'WhatsApp',
  'contact.channel.smsHint': 'Text message',
  'contact.channel.whatsappNeeded': 'Needs WhatsApp',
  'contact.email.placeholder': 'you@example.com',
  'contact.email.codeSent': 'Enter the {codeLength}-digit code we sent to {destination}.',
  'contact.email.codeSentAlphanumeric': 'Enter the {codeLength}-character code we sent to {destination}.',
  'contact.phone.codeSent': 'Enter the {codeLength}-digit code we sent to {destination} by {channel}.',
  'contact.phone.codeSentAlphanumeric': 'Enter the {codeLength}-character code we sent to {destination} by {channel}.',
  'contact.phone.intro': "We'll send a one-time code by {channel} to confirm this number belongs to you.",
  'contact.phone.introAnyChannel': "We'll send a one-time code to confirm this number belongs to you.",
  'contact.phone.introAnyChannel.business':
    "We'll send a one-time code to confirm this number belongs to your business.",
  'contact.recovery.title': 'Please verify again',
  'contact.email.recovery':
    'Your earlier confirmation has expired, so please verify your email once more. Everything else is saved, and we will submit again straight after.',
  'contact.phone.recovery':
    'Your earlier confirmation has expired, so please verify your number once more. Everything else is saved, and we will submit again straight after.',
  'contact.verified': '{destination} is verified.',
  'contact.verified.email': 'Your email is verified.',
  'contact.verified.phone': 'Your phone number is verified.',
  // The submitted step: its error screen (screens/SubmittedError.tsx), success
  // lines (SubmittedSuccess.tsx), the keep-links sheet and the result copy (lib/result-copy.ts).
  'result.error.title': 'Submission Failed',
  'result.error.title.insufficientCredits': 'Credits Exhausted',
  'result.error.title.invalidApiKey': 'Authentication Failed',
  'result.error.title.featureDisabled': 'Verification Unavailable',
  'result.error.title.uploadFailed': 'Upload Failed',
  'result.error.title.network': 'Connection Failed',
  'result.error.whatHappened': 'What happened',
  'result.error.tryAgainButton': 'Try Again',
  'result.error.goBackButton': 'Go back',
  'common.close': 'Close',
  'result.success.description.address': "Your address verification has been submitted. You'll be notified of the result.",
  'result.success.description.faceCheck': "Your face check has been submitted. You'll be notified of the result.",
  'result.success.description.faceEnrolmentSaved': 'Your selfie is saved as the reference for your future face checks.',
  'result.success.description.questionnaire': "Your answers have been submitted. You'll be notified of the result.",
  'result.success.description.contact': "Your contact verification has been submitted. You'll be notified of the result.",
  'result.keepLinks.title': 'Keep a way back to these links',
  'result.keepLinks.note':
    "This screen will not be shown again. Your key people's links live on a web page made for you. Open it in your browser or copy the address somewhere safe, then check who has finished and share the links from there at any time.",
  'result.keepLinks.open': 'Open in my browser',
  'result.keepLinks.copied': 'Link copied',
  'result.keepLinks.copy': 'Copy the page link',
  'result.keepLinks.done': "I'm done here",
  'result.submitting.retrying': 'Connection issue, retrying ({attempt}/{total}).',
  'result.faceCheck.error.title': 'Something went wrong',
  'result.faceCheck.error.description': "We couldn't complete your check. Please try again in a moment.",
  // The consent screen: its variant titles and descriptions (screens/consent/copy.ts,
  // model.ts) and the legal notice (screens/consent/legal.ts), never customisable.
  'welcome.title.named': 'Welcome, {firstName}',
  'welcome.title.business': 'Business Verification',
  'welcome.title.address': 'Address Verification',
  'welcome.title.faceCheck': 'Face Check',
  'welcome.title.faceEnrolment': 'Face Enrolment',
  'welcome.title.questionnaire': 'A Few Questions',
  'welcome.title.contact': 'Confirm Your Contact Details',
  'welcome.description.business': "We're required to confirm your business, and we'll guide you at every step.",
  'welcome.description.address': "We're required to confirm your home address, and we'll guide you at every step.",
  'welcome.description.faceCheck': 'A quick face check confirms it is really you. This takes a few seconds and is secure.',
  'welcome.description.faceEnrolment':
    'A quick selfie sets up face checks for next time, so you will not have to prove your identity again. This takes a few seconds and is secure.',
  'welcome.description.questionnaire': 'A few questions keep your account details up to date.',
  'welcome.description.contact':
    'We need to re-confirm the email address and phone number on your account. This takes a minute and is secure.',
  'welcome.process.nfcChip': 'Scan your document’s security chip (NFC)',
  'welcome.redo.title': 'A few things to redo',
  'welcome.legal':
    'By tapping Continue, you agree to the {terms} and {privacy}, and consent to your personal data being processed to verify your identity.',
  'welcome.legal.business':
    'By tapping Continue, you agree to the {terms} and {privacy}, and consent to your business and personal data being processed to verify your identity.',
  'welcome.legal.myaza':
    'By tapping Continue, you agree to Toden’s {terms} and {privacy}, and consent to your personal data being processed to verify your identity.',
  'welcome.legal.myaza.business':
    'By tapping Continue, you agree to Toden’s {terms} and {privacy}, and consent to your business and personal data being processed to verify your identity.',
  'welcome.legal.termsLink': 'End User Terms',
  'welcome.legal.privacyLink': 'Privacy Policy',
  'welcome.legal.providedFor': 'Verification is processed by Toden for {org}.',
  'welcome.legal.providedByMyaza': 'Verification is processed by Toden.',
  'welcome.legal.faceAndRecording': 'This includes facial recognition and recording this session.',
  'welcome.legal.recording': 'This includes recording this session.',
  // Words the store and the workflow gate write (store/serverConfig.ts,
  // store/verificationStore.ts, services/workflowGate.ts).
  'general.error.notPermitted': "Your organization isn't permitted to start verification. Contact your administrator.",
  'general.error.serviceUnreachable': 'We could not reach the verification service. Check your connection and try again.',
  'general.error.workflowNotLoadedSupport': 'This verification workflow could not be loaded. Please contact support.',
  'general.error.workflowNotLoaded': 'This verification workflow could not be loaded.',
  'result.error.submissionFailed': 'Submission failed',
  // The ID number's format check (services/validators.ts).
  'idNumber.error.required': 'ID number is required',
  'idNumber.error.digitsOnly': '{label} must contain only digits',
  'idNumber.error.exactDigits': '{label} must be exactly {count} digits',
  'idNumber.error.format': 'Invalid {label} format (e.g. {example})',
  'idNumber.error.vninLength': 'vNIN must be exactly 16 characters',
  'idNumber.error.phoneDigitsOnly': 'Phone number must contain only digits',
  'idNumber.error.ngPhone': 'Enter a Nigerian mobile number, for example 08031234567',
  'idNumber.label.bvn': 'BVN',
  'idNumber.label.nin': 'NIN',
  'idNumber.label.passport': 'Passport',
  'idNumber.label.driversLicense': "Driver's Licence",
  'idNumber.label.pvc': "Voter's Card (PVC)",
  'idNumber.label.ghanaCard': 'Ghana Card',
  'idNumber.label.votersCard': "Voter's Card",
  'idNumber.label.ssnit': 'SSNIT',
  'idNumber.label.nationalId': 'National ID',
  // The organisation's logo in place of the attribution (lib/trust-attribution.ts).
  'general.attribution.logoNamed': '{companyName} logo',
  'general.attribution.logo': 'Organisation logo',
};
