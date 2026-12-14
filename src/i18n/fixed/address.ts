// ---------------------------------------------------------------------------
// Fixed texts for address capture, proof of address, the bank account, the
// questionnaire, supporting documents and the background presence asks. Not
// customisable (a workflow cannot change them), but translated like every
// other text: each screen reads them through t(). Where the web SDK's
// catalogue has the same text, the key is its key.
// ---------------------------------------------------------------------------

/** Key to its English wording. */
export const ADDRESS_FIXED_TEXTS: Readonly<Record<string, string>> = {
  // The questionnaire: its placeholders and the answer problems
  // (config/questionnaire.ts validateQuestionnaire).
  'questionnaire.selectPlaceholder': 'Select an option',
  'questionnaire.amountPlaceholder': '0.00',
  'questionnaire.currency': 'Currency',
  'questionnaire.chooseAll': 'Choose all that apply.',
  'questionnaire.detailPlaceholder': 'Tell us more about "{option}"',
  'questionnaire.error.required': 'This field is required.',
  'questionnaire.error.detailRequired': 'Tell us more about "{option}".',
  'questionnaire.error.invalidAmount': 'Enter a valid amount.',
  'questionnaire.error.invalidNumber': 'Enter a valid number.',
  'questionnaire.error.min': 'Must be at least {min}.',
  'questionnaire.error.max': 'Must be at most {max}.',
  'questionnaire.error.notListed': 'Choose one of the listed options.',
  'questionnaire.error.notListedMany': 'Choose from the listed options.',
  // Where the phone could not place itself (lib/address-current-location.ts).
  'address.location.denied.app':
    "Location access is blocked for this app. Allow it in your phone's Settings, then try again, or place the pin yourself.",
  'address.location.unavailable.phone':
    'Your phone could not work out where it is right now. Check that location is switched on, then try again, or place the pin yourself.',
  'address.location.timeout': 'Finding your location took too long. Try again, or place the pin yourself.',
  'address.location.unsupported.device': 'This device cannot share its location. Place the pin yourself.',
  // Required details still blank (lib/address-field-modes.ts missingFieldsNudge).
  'address.missingFields': 'This flow needs: {fields}.',
  'address.fieldName.propertyName': 'building name',
  'address.fieldName.propertyNumber': 'house or flat number',
  'address.fieldName.street': 'street name',
  'address.fieldName.unit': 'unit',
  'address.fieldName.neighbourhood': 'neighbourhood',
  'address.fieldName.city': 'city',
  'address.fieldName.state': 'state',
  'address.fieldName.postcode': 'area code',
  // The pin's address line (lib/address-line.ts holds the same two lines).
  'address.line.pending': 'Finding the address…',
  'address.line.unavailable': 'No address found for this spot',
  'address.pin.noPin': 'No pin placed yet',
  'address.review.noPin': 'No pin placed',
  'address.review.streetViewEntrance': 'Street View entrance',
  'address.photo.badge': 'Entrance photo',
  // Sandbox only: the address check's test result (AddressSandboxTabs.tsx).
  'address.sandbox.label': 'Test result',
  'address.sandbox.attested': 'Attested',
  'address.sandbox.attested.caption': 'Attested is returned instead of judging the pin.',
  'address.sandbox.corroborated': 'Corroborated',
  'address.sandbox.corroborated.caption': 'Corroborated is returned instead of judging the pin.',
  'address.sandbox.collected': 'Collected',
  'address.sandbox.collected.caption': 'Collected is returned instead of judging the pin.',
  'address.sandbox.mismatch': 'Mismatch',
  'address.sandbox.mismatch.caption': 'Mismatch is returned instead of judging the pin.',
  'common.close': 'Close',
  'address.pin.detailsAdded.one': '{count} detail added',
  'address.pin.detailsAdded.other': '{count} details added',
  'address.review.directionsQuoted': '“{directions}”',
  // The edit-details sheet (screens/address/DetailsSheet*.tsx).
  // Some fields are required. No field has an asterisk: the ones that may be
  // left empty carry the "Optional" pill (user decision 2026-12-11).
  'address.details.hint.required': 'Correct anything the map got wrong. Fields marked Optional can be left empty.',
  'address.details.streetSection': 'Street and building',
  'address.details.number': 'Number',
  'address.details.number.placeholder': 'e.g. 11',
  'address.details.street': 'Street name',
  'address.details.street.placeholder': 'e.g. Awolowo Road',
  'address.details.unit': 'Unit',
  'address.details.unit.placeholder': 'e.g. Flat 4',
  'address.details.building': 'Building name',
  'address.details.building.placeholder': 'e.g. Sunrise Villa',
  'address.details.directions': 'Directions to this address',
  'address.details.directions.business': 'Directions to the entrance',
  'address.details.directions.placeholder': 'e.g. black gate opposite the kiosk, second building after the junction',
  'address.details.areaSection': 'Area and region',
  'address.details.neighbourhood': 'Neighbourhood',
  'address.details.neighbourhood.placeholder': 'e.g. Idim Ita',
  'address.details.city': 'City',
  'address.details.city.placeholder': 'e.g. Calabar',
  'address.details.state': 'State',
  'address.details.state.placeholder': 'e.g. Cross River',
  'address.details.postcode': 'Area code',
  'address.details.postcode.placeholder': 'e.g. 540281',
  'address.details.country': 'Country',
  'address.details.country.hint': 'From your verification',
  // The entrance photo (AddressEntranceStep.tsx, EntranceDropzone.tsx).
  'address.photo.sheetTitle': 'Add a photo of the entrance',
  'address.photo.takeCaption': 'Photograph the entrance now',
  'address.photo.library': 'Photo library',
  'address.photo.libraryCaption': 'Pick a photo you already have',
  'address.entrance.skipped': 'No problem. A quick photo of the entrance works just as well.',
  'address.photo.added': 'Entrance photo added',
  'address.photo.replace': 'Replace',
  'address.photo.remove': 'Remove',
  'address.photo.removeLabel': 'Remove photo',
  'address.photo.uploading': 'Uploading photo…',
  'address.photo.hint.optional': 'The gate, front door or the building itself. Optional.',
  'address.photo.formats': 'JPEG · PNG · WebP',
  // Sandbox stand-ins for the live map and the street imagery.
  'address.entrance.sandboxNote':
    'Applicants pan real street imagery to frame their entrance here. It loads only for real users.',
  'address.pin.sandboxNote': 'Applicants place their pin on a live map here. The map loads only for real users.',
  // Search and the current location (AddressSearchField.tsx, SearchResults.tsx,
  // CurrentLocationRow.tsx).
  'address.search.placeholder': 'Search your address, e.g. 12 Adeola Odeku Street',
  'address.search.label': 'Search your address',
  'address.search.button': 'Search',
  'address.search.noMatches': 'No matches. Use your location or place the pin by hand.',
  'address.search.noMatches.basic': 'No matches. Drag the map to place the pin instead.',
  'address.currentLocation.finding': 'Finding your location…',
  'address.locate.label': 'Move the pin to my current location',
  'address.locate.finding': 'Finding you…',
  'address.labelDecision.body': 'Keep {label} as your address, or update it to match the new spot?',
  'address.review.editPin': 'Edit the pinned location',
  'address.review.mapLabel': 'Map of the pinned location',
  'address.photo.error.upload': 'Upload failed. Please check your connection and try again.',
  'address.photo.error.tooLarge': 'Photo is too large (max 5 MB).',
  'address.photo.error.choose': 'Please choose a photo (JPEG, PNG or WebP).',
  // Proof of address: picking the file (usePoaAttach.ts).
  'proofOfAddress.error.noFilePicker': 'Choosing a file is not available in this app. Please photograph the document.',
  'proofOfAddress.error.fileType': 'Please choose a PDF, JPG or PNG file.',
  // Read aloud for each reason row (screens/BackgroundAskParts.tsx).
  'address.ask.row': '{title}. {caption}',
  'address.ask.row.stage': '{stage}, {title}. {caption}',
  'address.ask.row.done': '{row} Done.',
  'address.ask.row.numbered': '{number}. {row}',
  'proofOfAddress.action.label': '{title}, {hint}',
  'proofOfAddress.accepted.rowLabel': '{kind}, {period}: {documents}',
  // What the phone asks for automatic checks, quoting its own labels
  // (presence/background-allow-steps.ts).
  'presence.allowSteps.label': '{lead} {tap}',
  'presence.allowSteps.willAsk': 'Next, your phone will ask. Tap:',
  'presence.allowSteps.ios.twice': 'Your phone will ask twice. First tap “Allow While Using App”, then:',
  'presence.allowSteps.ios.always': 'Change to Always Allow',
  'presence.allowSteps.android.allow': 'Allow',
  'presence.allowSteps.android10.twice':
    'Your phone will ask twice. First tap “Allow only while using the app”, then:',
  'presence.allowSteps.android.allTheTime': 'Allow all the time',
  'presence.allowSteps.android.settings': 'Next, your phone opens its location settings. Choose:',
  'presence.allowSteps.android.settingsFirst':
    'First tap “While using the app”. Your phone then opens its location settings. Choose:',
  'presence.allowSteps.settings.lead': 'If your phone didn’t ask, open Settings and set Location to:',
  'presence.allowSteps.settings.ios': 'Always',
  // How much is left without automatic checks (presence/background-primer.ts).
  'presence.effort.home.evening': 'Otherwise, open the app at home on {count} evening.',
  'presence.effort.home.evenings': 'Otherwise, open the app at home on {count} different evenings.',
  'presence.effort.home.day': 'Otherwise, open the app at home on {count} day.',
  'presence.effort.home.days': 'Otherwise, open the app at home on {count} different days.',
  'presence.effort.premises.evening': 'Otherwise, open the app at the premises on {count} evening.',
  'presence.effort.premises.evenings': 'Otherwise, open the app at the premises on {count} different evenings.',
  'presence.effort.premises.day': 'Otherwise, open the app at the premises on {count} day.',
  'presence.effort.premises.days': 'Otherwise, open the app at the premises on {count} different days.',
  'presence.within.day': 'Usually confirmed within {count} day.',
  'presence.within.days': 'Usually confirmed within {count} days.',
  'presence.finish.home.evening': 'Open the app at home on {count} evening to finish, or continue with automatic checks.',
  'presence.finish.home.evenings':
    'Open the app at home on {count} evenings to finish, or continue with automatic checks.',
  'presence.finish.home.day': 'Open the app at home on {count} day to finish, or continue with automatic checks.',
  'presence.finish.home.days': 'Open the app at home on {count} days to finish, or continue with automatic checks.',
  'presence.finish.premises.evening':
    'Open the app at the premises on {count} evening to finish, or continue with automatic checks.',
  'presence.finish.premises.evenings':
    'Open the app at the premises on {count} evenings to finish, or continue with automatic checks.',
  'presence.finish.premises.day':
    'Open the app at the premises on {count} day to finish, or continue with automatic checks.',
  'presence.finish.premises.days':
    'Open the app at the premises on {count} days to finish, or continue with automatic checks.',
  // The "allow all the time" screen and the success card (SubmittedBackgroundAsk.tsx,
  // components/PresenceBlocks.tsx).
  'address.background.reason.effort': 'Nothing more to do',
  'address.background.reason.sooner': 'Done sooner',
  'address.background.reason.only': 'Only this address',
  'address.background.reason.only.caption':
    'We only check whether your phone is at this address. We never see where else you go.',
  'address.background.reason.only.business':
    'We only check whether your phone is at the premises. We never see where else you go.',
  'address.background.openSettings': 'Open Settings',
  'address.presence.on.description': 'Automatic checks are on. Nothing else for you to do.',
  // Map controls (components/MapChrome.tsx, MapPinPicker.tsx).
  'address.map.zoomIn': 'Zoom in',
  'address.map.zoomOut': 'Zoom out',
  'address.map.label.interactive': 'Map. Drag to position the pin on your address.',
  'address.map.label': 'Map showing your address',
  // Signing on screen (components/SignaturePad.tsx, screens/SupportingDocument*.tsx,
  // SignedSignatureRow.tsx).
  'supportingDocuments.signature.expand': 'Expand',
  'supportingDocuments.signature.shrink': 'Collapse',
  'supportingDocuments.signature.expandLabel': 'Expand the signature box',
  'supportingDocuments.signature.shrinkLabel': 'Collapse the signature box',
  'supportingDocuments.signature.padLabel': 'Sign here: {document}',
  'supportingDocuments.signature.hint.touch': 'Sign here with your index finger',
  'supportingDocuments.signature.clear': 'Clear',
  'supportingDocuments.signature.save': 'Use this signature',
  'supportingDocuments.signature.saving': 'Saving…',
  'supportingDocuments.signature.saved': 'Signed on screen',
  'supportingDocuments.signature.redo': 'Edit',
  'supportingDocuments.signature.preview': 'Your signature',
  'supportingDocuments.signature.editLabel': 'Edit {document}',
  'supportingDocuments.signature.removeLabel': 'Remove {document}',
  'supportingDocuments.signature.uploadInstead': 'Upload a photo of your signature instead',
  'supportingDocuments.signature.drawInstead': 'Sign on screen instead',
  'supportingDocuments.error.signatureEmpty': 'Please sign in the box first.',
  'supportingDocuments.error.signatureFailed':
    'Your signature could not be saved. Please check your connection and try again.',
  'supportingDocuments.error.uploadNamed': 'We could not upload {document}. Please try again.',
  'supportingDocuments.sourceSheet.title': 'Upload your document',
  'supportingDocuments.intro.required.all': 'We need all {total} of these documents to continue. Upload one for each item below.',
  // Some documents are required; no asterisks, the others carry the "Optional" pill (2026-12-11).
  'supportingDocuments.intro.mixed':
    'We need {required} of these {total} documents to continue. Upload the ones marked Optional if you have them.',
  // "a or b" and "a, b, or c" where the engine cannot join a list itself
  // (lib/poa-subtypes.ts joinWithOr).
  'proofOfAddress.list.or.two': '{first} or {second}',
  'proofOfAddress.list.or.many': '{list}, or {last}',
  'bankAccount.field.accountNumber': 'Account number',
  'proofOfAddress.action.fileHint.photos': 'A photo from your library',
};
