// ---------------------------------------------------------------------------
// Fixed texts for choosing and capturing the ID, the document review, the chip
// read and the MRZ scan. Not customisable (a workflow cannot change them), but
// translated like every other text: each screen reads them through t(). Where
// the web SDK's catalogue has the same text, the key is its key.
// ---------------------------------------------------------------------------

/** Key to its English wording. */
export const CAPTURE_FIXED_TEXTS: Readonly<Record<string, string>> = {
  // Document names this SDK writes itself (config/idTypes.ts documentName).
  'idType.name.bvnPremium': 'BVN Premium',
  'idType.name.bankVerificationNumber': 'Bank Verification Number (BVN)',
  'idType.name.nationalIdentificationNumber': 'National Identification Number (NIN)',
  'idType.name.taxIdentificationNumber': 'Tax Identification Number (Tax ID)',
  'idType.name.voterIdEpic': 'Voter ID (EPIC)',
  'idType.name.permanentAccountNumber': 'PAN (Permanent Account Number)',
  'idType.name.taxId': 'Tax ID',
  'idType.name.vnin': 'Virtual NIN (vNIN)',
  'idType.name.phoneNumber': 'Phone Number',
  'idType.input.phoneNumber': 'Phone number',
  'idType.name.ninPhone': 'NIN (phone number)',
  'idType.name.ninSlip': 'NIN (Slip)',
  'idType.name.internationalPassport': 'International Passport',
  'idType.name.driversLicense': "Driver's Licence",
  'idType.name.pvc': "Permanent Voter's Card",
  'idType.name.ghanaCard': 'Ghana Card',
  'idType.name.votersCard': "Voter's Card",
  'idType.name.passport': 'Passport',
  'idType.name.nationalId': 'National ID',
  'idType.name.residenceCard': 'Residence Card',
  'idType.name.document': 'Document',
  // The live camera's hints (capture/hints.ts). The web SDK's keys; this SDK's own wording.
  'uploadDocument.hint.searching': 'Point the camera at your {document}',
  'uploadDocument.hint.moreLight': 'Too dark. Move somewhere brighter',
  'uploadDocument.hint.wrongDocument': "That doesn't look like your {document}",
  'uploadDocument.hint.showMrz': 'Include the code strip along the bottom of the page',
  'uploadDocument.hint.moveCloser': 'Move closer',
  'uploadDocument.hint.moveBack': 'Move back a little. Fit the whole {document} in view',
  'uploadDocument.hint.centre': 'Centre your {document} in the frame',
  'uploadDocument.hint.placeDocument': 'Place your ID inside the frame',
  'uploadDocument.hint.fitCorners': 'Fit all four corners of your ID inside the frame',
  'uploadDocument.hint.spaceAround': 'Move back a little so there is space around your ID',
  'uploadDocument.hint.showBack': "That's still the front. Turn your {document} over",
  'uploadDocument.hint.holdStill': 'Hold still…',
  'uploadDocument.hint.captured': 'Got it',
  // The chip read's steps (emrtd/stages.ts) and iOS's system NFC sheet. {percent} is a whole number.
  'nfc.stage.authenticating': 'Unlocking the chip',
  'nfc.stage.readingData': 'Reading document details',
  'nfc.stage.readingSecurity': 'Reading security data',
  'nfc.stage.readingPhoto': 'Reading photo',
  'nfc.stage.readingDetails': 'Reading extra details',
  'nfc.stage.done': 'Chip read complete',
  'nfc.stageDetail.waiting': 'Hold the top edge of your document flat against the back of your phone.',
  'nfc.stageDetail.authenticating': 'Opening a secure session using the code printed on your photo page.',
  'nfc.stageDetail.readingData': 'Copying the details stored on the chip.',
  'nfc.stageDetail.readingSecurity':
    'Downloading the chip’s digital signature. This is the largest part and takes the longest. Keep holding.',
  'nfc.stageDetail.readingPhoto': 'Copying the photo stored on the chip.',
  'nfc.stageDetail.readingDetails':
    'Copying the optional details stored on the chip. These are small and quick.',
  'nfc.stageDetail.done': 'Everything was read successfully.',
  'nfc.sheet.authenticating': 'Chip found. Unlocking it…\n{percent}% done',
  'nfc.sheet.readingData': 'Reading your details…\n{percent}% done',
  'nfc.sheet.readingSecurity': 'Checking the security data. Keep holding…\n{percent}% done',
  'nfc.sheet.readingPhoto': 'Reading your photo. Keep holding…\n{percent}% done',
  'nfc.sheet.readingDetails': 'Almost done. Keep holding…\n{percent}% done',
  'nfc.sheet.waitingCard': 'Hold the top of your phone flat against your ID card',
  'nfc.sheet.waitingPassport': 'Hold the top of your phone flat against your passport',
  'nfc.sheet.finishing': 'Almost done. Keep your document against your phone to finish',
  'nfc.chipRead': 'Chip read',
  'nfc.sheet.failed': 'Could not read the chip',
  // A failed chip read (screens/nfc/readErrorMessage.ts).
  'nfc.error.cancelled': 'Chip reading was cancelled. You can try again.',
  'nfc.error.notFound':
    'No chip was found in time. Hold the top edge of your document flat against the back of your phone and try again.',
  'nfc.error.dropped':
    'The connection to the chip dropped. Hold the document still against the back of your phone and try again.',
  'nfc.error.busy': 'The NFC reader is busy. Wait a moment and try again.',
  'nfc.error.readerStart': "The NFC reader couldn't start. Restart your phone and try again.",
  'nfc.error.accessDenied':
    "Couldn't unlock the chip with this document's details. Make sure you scanned the photo page of the same document.",
  'nfc.error.notElectronic':
    "This document's chip could not be opened. It may not be an electronic document.",
  'nfc.error.outOfRange':
    'The chip moved out of range. Hold the document still against the back of your phone.',
  'nfc.error.generic': "Couldn't read the chip. Please try again.",
  // The chip step's explanation before the read (lib/nfcIntro.ts).
  'nfc.intro.rest.ios': 'Rest the top of your iPhone on it.',
  'nfc.intro.rest.android': 'Rest the middle of the back of your phone on it.',
  'nfc.intro.rest.other': 'Rest the back of your phone on it.',
  'nfc.intro.scanPage.title': 'Scan the photo page',
  'nfc.intro.scanPage.caption': 'Its printed code unlocks the chip.',
  'nfc.intro.pageScanned.title': 'Photo page scanned',
  'nfc.intro.closePassport.title': 'Close your passport',
  'nfc.intro.closePassport.caption': 'Lay it on a flat surface.',
  'nfc.intro.layCard.title': 'Lay your card flat',
  'nfc.intro.layCard.caption': 'On a table or another flat surface.',
  'nfc.intro.place.passport': 'Place your phone on the front cover',
  'nfc.intro.place.card': 'Place your phone on the card',
  'nfc.intro.hold.title': 'Hold still for a few seconds',
  'nfc.intro.hold.passport': 'If nothing happens, try the back cover.',
  'nfc.intro.hold.card': 'Keep both still until the read finishes.',
  'nfc.intro.title.passport': 'Your passport has a chip',
  'nfc.intro.title.card': 'Your card has a chip',
  'nfc.intro.description.passport':
    'Your phone can read it to confirm your passport is genuine. Here is how.',
  'nfc.intro.description.card': 'Your phone can read it to confirm your card is genuine. Here is how.',
  'nfc.intro.before.lead': 'Before you start',
  'nfc.intro.before.tap': 'Take off a thick phone case',
  // The chip step's screens (screens/nfc/*).
  'nfc.mrzPrompt':
    'Point your camera at the photo page of your document. We’ll read the printed code that unlocks its chip.',
  'nfc.retry': 'Try scanning the chip again',
  'nfc.ring.reading': 'Reading the chip',
  'nfc.ring.keepStill': 'Keep still until this finishes.',
  // The chip read's summary and success panel.
  'nfc.illustration': 'A phone held close to the chip in your document',
  'nfc.summary.rowAccessibility': '{label}, {value}',
  'nfc.summary.nameOnChip': 'Name on the chip',
  'nfc.summary.name': 'Name',
  'nfc.summary.documentNumber': 'Document number',
  'nfc.success.portrait': "Photo from the document's chip",
  'nfc.success.fromChip': 'These details come from your {document}’s secure chip.',
  'nfc.success.read': 'The secure chip in your {document} was read.',
  'nfc.success.noSecurityFile':
    'The document’s security file could not be read, so the chip data cannot be fully verified. You can scan again or continue.',
  'nfc.success.scanAgain': 'Scan again',
  // The live scan of the printed code that unlocks the chip (screens/MrzScanView.tsx).
  'mrz.camera.denied':
    'Camera access is off, so the printed code cannot be read. You can still continue without the chip.',
  'mrz.camera.ask': 'We need the camera to read the printed code on your document.',
  'mrz.camera.allow': 'Allow camera',
  'mrz.camera.none': 'No camera is available on this device.',
  'mrz.reader.unavailable':
    'The text reader could not be set up on this device, so the printed code cannot be read. You can still continue without the chip.',
  'mrz.reader.preparing': 'Getting the text reader ready. This only happens once.',
  // The document capture check and its wrong-country sheet (lib/documentCaptureCheck.ts). The web SDK's keys and wording.
  'uploadDocument.check.chooseCountry': 'Choose another country',
  'uploadDocument.check.youChose': 'You chose',
  'uploadDocument.check.seeOptions': 'See options',
  'uploadDocument.check.wrongCountry':
    "This document isn't from {country}. Use a document issued in {country}, or change the country you picked.",
  'uploadDocument.check.notComplete':
    "We couldn't see the whole of your ID. Retake it with all four corners inside the frame and a little space around the edges.",
  'uploadDocument.check.blurry':
    'Your photo is blurry. Hold your ID still, in good light, and retake it so the writing is sharp.',
  'uploadDocument.check.noFace':
    "We couldn't see the face in the photo on the front of your ID. Retake it in good light, with the ID out of any plastic cover and no glare over the photo.",
  'uploadDocument.check.noBarcode':
    "We couldn't read the barcode on the back of your ID. Retake it with the ID out of any plastic cover, flat, filling the frame and with no glare over the barcode.",
  'uploadDocument.check.doc.passport': 'passport',
  'uploadDocument.check.doc.driversLicence': "driver's licence",
  'uploadDocument.check.doc.id': 'ID',
  'uploadDocument.check.yourDoc': 'Your {doc}',
  'uploadDocument.check.uploadFrom': 'Upload another document',
  'uploadDocument.check.scanFrom': 'Scan another document',
  'uploadDocument.check.issuedIn.title': 'This {doc} is from {country}',
  'uploadDocument.check.issuedIn.unknownTitle': "This document isn't from {picked}",
  'uploadDocument.check.switchCountry': 'Switch to {country}',
  'uploadDocument.check.issuedIn.switchBody': 'Switch to {country} to continue with this {doc}.',
  'uploadDocument.check.issuedIn.useOnly': 'Use a document issued in {picked}.',
  'uploadDocument.check.issuedIn.notOffered':
    "{country} isn't offered in this verification. Use a document issued in {picked}.",
  'uploadDocument.check.issuedIn.useOrChoose':
    'Use a document issued in {picked}, or choose another country.',
  'uploadDocument.retakeFront': 'Retake front',
  'uploadDocument.retakeBack': 'Retake back',
  'uploadDocument.replaceFront': 'Replace front',
  'uploadDocument.replaceBack': 'Replace back',
  // The document review's words (components/documentReviewCopy.ts).
  'uploadDocument.review.bothAdded': 'Both sides added',
  'uploadDocument.review.photoAdded': 'Photo added',
  'uploadDocument.review.bothCaptured': 'Both sides captured',
  'uploadDocument.review.photoCaptured': 'Photo captured',
  'uploadDocument.replace': 'Replace',
  'uploadDocument.replaceFrontPhoto': 'Replace the front photo',
  'uploadDocument.replaceBackPhoto': 'Replace the back photo',
  'uploadDocument.handover.title': 'Checking your {document}',
  'uploadDocument.handover.description': 'This only takes a moment.',
  // Once the check passed, with the tick: done, not still checking.
  'uploadDocument.handover.passedTitle': 'Your {document} looks good',
  'uploadDocument.handover.passedDescription': 'Your photos are uploaded and checked.',
  // The document review's sides.
  'uploadDocument.review.front': 'Front',
  'uploadDocument.review.back': 'Back',
  // The review's and the viewer's Front / Back tab (components/SegmentedTabs.tsx):
  // the tab list's name, and a side whose photo has a problem. {side} is "Front" or "Back".
  'uploadDocument.review.sides': 'Side of the document',
  'uploadDocument.review.sideProblem': '{side}, needs a new photo',
  // A document's tile and the viewer it opens (components/DocumentTile.tsx,
  // DocumentViewer.tsx). {item} is the document or side, mid-sentence.
  'uploadDocument.viewer.viewLarger': 'View the {item} larger',
  'uploadDocument.viewer.viewFront': 'View the front larger',
  'uploadDocument.viewer.viewBack': 'View the back larger',
  'common.close': 'Close',
  'uploadDocument.viewer.zoomIn': 'Zoom in',
  'uploadDocument.viewer.zoomOut': 'Zoom out',
  'uploadDocument.viewer.rotate': 'Rotate',
  'uploadDocument.viewer.fit': 'Fit to screen',
  'uploadDocument.review.retrying': 'Upload failed. Retrying ({attempt}/{total})…',
  'uploadDocument.check.continueAnywayHint': 'Carries on with these photos as they are',
  'uploadDocument.check.alertAccessibility': '{title}. {messages}',
  // The wrong-country sheet's hints for screen readers (screens/document/WrongCountrySheet.tsx).
  'uploadDocument.check.switchHint': 'Continues with this document',
  'uploadDocument.check.retakeHint': 'Takes new photos of a document issued in {picked}',
  'uploadDocument.check.chooseCountryHint': 'Goes back to pick the country that issued your ID',
  'uploadDocument.check.comparisonAccessibility': 'You chose {picked}. {caption}: {country}.',
  'uploadDocument.check.seeOptionsHint': 'Shows the ways to continue',
  // Choosing a document photo without the camera (screens/document/UploadPhase.tsx).
  'uploadDocument.upload.addPhotoOf': 'Add a photo of your {document}',
  'uploadDocument.upload.addBack': 'Add a photo of the back',
  'uploadDocument.upload.addFront': 'Add a photo of the front',
  'uploadDocument.upload.turnOver': 'Turn the card over and add a photo of the other side',
  'uploadDocument.upload.preparingAccessibility': 'Preparing your photo',
  'uploadDocument.upload.opensPhotos': 'Opens your photos',
  'uploadDocument.upload.preparing': 'Preparing your photo…',
  // The camera inside the sheet (screens/document/CameraPhase.tsx).
  'uploadDocument.camera.manualCapture': 'Tap the button to capture manually',
  'uploadDocument.camera.uploadHint': 'Choose a photo of your document instead of using the camera.',
  // The full-screen camera's controls (components/viewfinder/*).
  'uploadDocument.camera.uploadCaption': 'Upload',
  'uploadDocument.camera.captureBlocked': 'Capture photo. {hint}',
  'uploadDocument.camera.capture': 'Capture photo',
  'uploadDocument.camera.torchCaptionOn': 'Light on',
  'uploadDocument.camera.torchCaptionOff': 'Light',
  'uploadDocument.camera.torchOff': 'Turn off the torch',
  'uploadDocument.camera.torchOn': 'Turn on the torch',
  // Photo mode's words (components/viewfinder/photoMode.ts).
  'uploadDocument.photo.uploadHint': 'Choose a photo instead of using the camera.',
  'uploadDocument.photo.fitDocument': 'Fit the whole document in view',
  'uploadDocument.photo.entranceTitle': 'Entrance photo',
  'uploadDocument.photo.fitEntrance': 'Fit the door and the house number in the frame',
  // Over the frozen photo, and on the step's Continue while it uploads.
  'uploadDocument.photo.taken': 'Got it. You can put the document down.',
  'uploadDocument.photo.saving': 'Saving…',
  // The full-screen camera's top bar (components/viewfinder/ImmersiveControls.tsx).
  'uploadDocument.camera.goBack': 'Go back',
  'uploadDocument.camera.pillBack': '{document}, back of the document',
  'uploadDocument.camera.pillFront': '{document}, front of the document',
  // The document camera's "Select camera" button and sheet
  // (components/viewfinder/CameraChooser.tsx, lib/camera-choice.ts).
  'general.camera.switch': 'Switch camera',
  'general.camera.select': 'Select camera',
  'general.camera.inUse': 'In use',
  'general.camera.back': 'Back camera',
  'general.camera.backUltraWide': 'Back ultra wide camera',
  'general.camera.backTelephoto': 'Back telephoto camera',
  'general.camera.backDual': 'Back dual camera',
  'general.camera.backDualWide': 'Back dual wide camera',
  'general.camera.backTriple': 'Back triple camera',
  'general.camera.backQuad': 'Back quad camera',
  'general.camera.front': 'Front camera',
  'general.camera.external': 'External camera',
  'general.camera.numberedKind': '{camera} {n}',
  // The document camera (components/CameraViewfinder.tsx).
  'uploadDocument.camera.backCaptured': 'Back captured',
  'uploadDocument.camera.frontCaptured': 'Front captured',
  'uploadDocument.camera.alignBack': 'Align the BACK of your {document}',
  'uploadDocument.camera.alignFront': 'Align the FRONT of your {document}',
  // The camera's permission and failure screens (components/CameraPermissionView.tsx).
  'uploadDocument.camera.deniedTitle': 'Camera access needed',
  'uploadDocument.camera.deniedMessage':
    'Camera access is required to photograph your document. Please allow camera access, or upload a photo instead.',
  'uploadDocument.camera.openSettings': 'Open Settings',
  'uploadDocument.tryAgain': 'Try Again',
  'uploadDocument.camera.unavailableTitle': 'Camera not available',
  'uploadDocument.camera.unavailableMessage':
    "We couldn't start the camera on this device. Please upload a photo of your document instead.",
  // The photo cropper (components/DocumentCropper.tsx).
  'uploadDocument.crop.fitDocument': 'Fit your {document} in the frame',
  'uploadDocument.crop.fitId': 'Fit your ID in the frame',
  'common.cancel': 'Cancel',
  'uploadDocument.crop.help': 'Drag the corners to the edges of your ID',
  'uploadDocument.crop.rotateHint': 'Turns the photo a quarter turn clockwise.',
  // The multi-ID run's progress strip (components/MultiIdProgress.tsx).
  'selectDocument.multiId.progress': 'ID {current} of {total}',
  'selectDocument.multiId.slot': 'ID {number}',
  // The ways to add a document (screens/documentSourceOptions.ts).
  'uploadDocument.source.library': 'Photo library',
  'uploadDocument.source.libraryCaption': 'Pick a photo you already have',
  'uploadDocument.source.camera': 'Take a photo',
  'uploadDocument.source.cameraCaption': 'Photograph the document now',
  'uploadDocument.source.file': 'Choose a file',
  'uploadDocument.source.fileCaption': 'A PDF or image from your files',
  // Upload limits and upload failures (config/uploadLimits.ts, services/uploadErrors.ts). {hint} is the limits line.
  'uploadDocument.limits.hint': 'PDF, JPG, PNG · PDF max 15 MB, images max 5 MB',
  'uploadDocument.limits.hintPhotos': 'JPG, PNG · images max 5 MB',
  'uploadDocument.limits.pdfTooLarge': 'PDF is too large (max 15 MB).',
  'uploadDocument.limits.imageTooLarge': 'Image is too large (max 5 MB).',
  'uploadDocument.upload.fileTooLarge': 'That file is too large. {hint}',
  'uploadDocument.upload.fileType': 'That file type is not supported. {hint}',
  'uploadDocument.upload.fileUnreadable': 'We could not read that file. {hint}',
  'uploadDocument.upload.failed':
    'We could not upload that document. Please check your connection and try again.',
  // The document step (screens/DocumentCaptureStep.tsx).
  'uploadDocument.frontPreview.nextScanBack': 'Next: Scan Back',
  'uploadDocument.frontPreview.nextAddBack': 'Next: Add Back',
  // Typing an ID number (screens/IdInputStep.tsx). The web SDK's keys.
  'selectDocument.idInput.placeholderGeneric': 'Enter your ID number',
  'selectDocument.idInput.placeholderDigits': 'Enter {digits}-digit {idLabel}',
  'selectDocument.idInput.placeholder': 'Enter your {idLabel}',
  // Choosing the ID (screens/IdTypeStep.tsx).
  'selectDocument.idType.empty':
    'No ID types are enabled for your organization. Contact your administrator to request access.',
  // "Use a sample document", Sandbox only (components/SampleDocumentAction.tsx).
  // The web SDK's keys; the samples' own names come from the server.
  'uploadDocument.sample.use': 'Use a sample document',
  'uploadDocument.sample.pickerTitle': 'Choose a sample document',
  'uploadDocument.sample.pickerBody': 'Made-up test documents for Sandbox. Nothing is uploaded from your device.',
  'uploadDocument.sample.failed': 'The sample could not be loaded. Try again, or capture a document instead.',
};
