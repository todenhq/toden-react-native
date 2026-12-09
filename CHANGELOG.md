# Changelog

## 4.8.0

No breaking API changes. Things to check in your integration:

- **The flow speaks 59 languages.** `language` now shows the whole flow in that language, not only your custom texts: a supported code (`fr`, `pt-BR`, `ar`) or `auto` for the device's own. A new `languageSelector` prop adds a language button to the header. A workflow may set both; your props win. New exports: `SUPPORTED_LANGUAGES`, `AUTO_LANGUAGE`, `matchLanguage`, `isRightToLeft`, `loadLanguagePack` and the `SupportedLanguage` and `LanguagePack` types.
- **Languages are downloaded, not bundled.** The language in use is fetched from Toden when the flow opens, kept on the device and checked for a newer version; the flow waits for it for at most 3 seconds, then opens in English. Your app's size does not grow with the languages. `expo-localization`, when your app has it, lets `auto` read the device's region.
- **The ID's country is no longer picked from the visitor's location.** On a flow that offers several countries, the country row opens on the country your app passed, else the country of the phone number it passed, else the workflow's primary country. The IP and the device's region only suggest. If your flow relied on the location to fill it in, pass `country`.
- **Two customisable texts now name the document.** The chip step's `nfc.title` and `nfc.description` take a `{document}` placeholder, filled with the chosen ID ("Scan Passport Chip"). A workflow's own wording for them is shown as written; add `{document}` to it to name the document too. Many texts that were fixed in English are now translated; they are not in the customisable list.
- The submission now carries the language the flow was shown in (`metadata.device.flowLanguage`).

**Deploy note for Toden:** this needs the Toden server release that ships with it. Against an older server it degrades safely: languages other than English are not downloaded (the flow shows English), the voice speaks English, a blurry document is not asked for again, the language is not recorded, each document's capture method is not recorded, Toden's selfie check does not ask again for a black and white selfie (the SDK's own camera check still runs), and a password-locked PDF is not refused at upload. Toden can switch the camera colour check off, for everyone or for one organisation, without a release.

### Added

- **The flow in 59 languages.** Every screen, sheet and message, and the names of countries and IDs, are shown in the chosen language; Arabic and the other right-to-left languages are laid out from the right.
- **A language button in the header**, a globe beside the language's code (`EN`, `PT-BR`), on every screen but the full-screen cameras, opening a searchable list of every language.
- **The liveness voice speaks the flow's language**, with a voice matched to the language's region; where there is none, the device's own voice in that language, else English as before. Where the document names a holder's nationality other than its own country (a residence card held by a foreign national), the voice is matched to the holder's.
- **A blurry document photo is taken again before submitting.** When the capture check reads a photo as too blurry to read, the person is asked to retake it, after a cut-off document and with no way past it. The verification would otherwise fail on it after it was charged.
- **Suggested countries for the ID.** The country sheet lists the likely countries first, each tagged Suggested: the country your app passed, the phone number's, the workflow's primary country, the visitor's location and the device's region, at most three.
- **A camera showing no colour is refused before the liveness and before a document photo.** An infrared camera or a black and white picture cannot be checked for liveness or matched against a colour ID, so the check waits and says, in the flow's language, to turn on a light or switch to another camera, and goes on by itself once the picture has colour. It is recorded as `camera_no_colour` on the session's journey. A selfie Toden's check reads as black and white is asked for again with the same sentence, and Continue anyway is offered only after two retakes, as for a selfie with no face.
- **Camera or file, for each document.** The SDK now tells Toden whether each document was scanned with the camera or uploaded from a file (the ID's sides, proof of address, supporting and company documents, and the address photo), shown on the result.

### Changed

- **A closer, sharper selfie.** The liveness camera is drawn a little larger behind the window, so a face that fills the window is at a distance the front camera focuses at, and a face may now fill the window without being told to move back. People no longer have to hold the phone far away.
- **The selfie review shows the face where it was taken.** The photo is drawn exactly where and as large as the camera drew it, instead of moving the face to the window's centre.
- **The ID's country opens on the person's own country, or empty.** See the integration note above. On the country step of a flow that keeps it separate, no row is marked before a pick, the suggested countries sit at the top, and the country your app passed is no longer marked as chosen.
- **The picture before the document camera** spans the column, its corner marks in line with the card and button under it.
- **The header's controls** sit in one soft capsule, and the consent screen's header is as tall as the other SDKs'.
- **The check and chip screens name the document.** "Checking your passport" while a photo is checked, "Scan Passport Chip" and "Hold your passport flat…" on the chip step, and "These details come from your passport's secure chip" after it, instead of the word "document", in every language.
- **Document photos are shown as cards, with a viewer to zoom and turn them.** Every captured or uploaded document (the ID's sides, proof of address, supporting and company documents, the entrance photo) is drawn at the document's own shape with an ID card's corners, its side named above it, as on the result in the console. Tapping it opens a viewer to zoom (pinch, double-tap or the buttons) and to turn the picture a quarter at a time; turning it changes only the view, never the photo sent. A two-sided ID is reviewed as one large card with a Front / Back tab; switching sides, by the tab or a sideways flick on the card, turns the card over as the scan does. Retake names the side shown, and a side the check wants again is marked on its tab.

### Fixed

- **No "allow all the time" location ask on a flow whose address step is off.** A workflow that had switched the address step off but kept its background-location setting still asked for it at the end of the flow.
- **Arabic picked in the header** lays the flow out from the right, and Android's camera blur no longer crashes under a right-to-left language.
- **The consent screen's links** show their underline on iOS.
- **The names of Nigeria's NIN and BVN** read in full in another language.
- **Document and liveness recordings reach Toden instead of being dropped.** A clip under 5 MB is sent as it is; a larger one is shrunk through smaller settings in turn (the last without sound) until it is under 5 MB, and when none gets there the smallest file under Toden's 25 MB upload limit is sent. A shrunk clip still over 5 MB used to be dropped with no smaller try, and a shrink that never finished held the liveness step; it is now given up after 45 seconds. A verification whose scanned ID side has no recording now goes to review, so each dropped clip cost a manual review.
- **A document recording still uploading is no longer left out of the submission.** The document step still moves on after 8 seconds, but the submission now waits up to 25 more seconds, on its submitting screen, for a recording still on its way and sends it with the verification; one that has not arrived by then is left out and the verification is submitted as before. A recording that landed after the submission used to miss it, sending the verification to review. A recording of a side that was since retaken is still never sent, and on a multi-ID run a late recording is filed with its own ID rather than the next one.
- **A password-locked PDF is refused with a clear message** instead of leaving the verification waiting. Proof of address, supporting and company documents say, in the flow's language, to upload a copy without the password, or a photo or screenshot of the page.
- **No jump between "Checking your selfie" and "Submitting verification".** The header stays empty while the selfie is handed over, as it is on the submitted step, so the two loading screens line up.
- **"Driver's Licence" in UK English**, in the ID list, the titles and the ID number messages, as the rest of the flow is written. The name Toden sends is recognised in either spelling, and the sample card in the capture guide now shows the same name.



## 4.7.0

No breaking API changes. Things to check in your integration:

- The address intro's `address.intro.badge` and `address.intro.step1.stage`, `step2.stage` and `step3.stage` texts are no longer customisable and leave `DEFAULT_TEXTS`: the redesigned intro does not show them. A workflow's copy for them was already unused.
- Corners and the soft cards' colour follow the workflow differently (see Changed): check a branded flow's look before releasing.

**Deploy note for Toden:** this needs the Toden server release that ships with it. Against an older server it degrades safely: no selfie is asked for again, the wrong-country sheet falls back to 4.6.0's notice, a resumed session walks the latest workflow version as before, and a business mount with no workflow is refused as before. The chip step uses the access key from the capture check only with a server that sends it; otherwise it scans the photo page as before.

### Added

- **A document from another country is asked about in a sheet.** When the capture check names the country a document is from (a Ghanaian passport while Nigeria is selected), a sheet opens over the review with that country's flag, the two countries side by side ("You chose", "Your passport") and, when the flow offers that country with the same ID, a Switch to {country} button that moves on with the photos already taken: nothing is scanned, uploaded or read again. Otherwise it offers Scan another document (Upload another document for photos picked from the device) and, where the flow offers more than one country, Choose another country; picking the document's own country there brings the person back to the review with their photos. Put away, the sheet leaves a one-line reminder with See options. The check now waits up to 20 seconds for the server's full read, and the back's check names the front's upload so both sides are read together.
- **The selfie is asked for again when the face cannot be compared.** After the selfie uploads, the SDK asks the server whether the face comparison can read it. No face it can read: the liveness step is taken again. Blurry, too dark or too far away: the person is asked to take it again, with Continue anyway. After two retakes Continue anyway is always offered, and an error or an 8 second wait asks nothing. Flows that skip the selfie review wait for the answer, showing "Checking your selfie" meanwhile, and show the review only when it asks for a retake.
- **The email and phone steps open filled in.** The email step opens with `userData.email` and the phone step with the phone number your app passed (international format), ready to send when it is valid. The person can still change either before verifying it.
- **Multi-ID per country.** A workflow that verifies several IDs can run a single ID in a country it switches multi-ID off for (`countries[].multiId: false`), while its other countries keep multi-ID.
- **KYB without a workflow.** A mount set up as a business with no workflow (subject type `business` with its business block) now starts its session as a business one, so the business submission runs from that config. Before, the session was filed as a person's and the submission was refused (`workflow_subject_mismatch`). Toden turns KYB without a workflow on per organisation; until then the start is refused with `business_verifications_disabled`. A person's mount and a workflow mount send exactly what they sent before.
- **A resumed session runs the workflow version it started on.** The server judges a submission by the workflow version its session was started with. When the workflow was republished while someone was part way through, a resumed attempt walked the new version and could be refused at the end (for example `bank_account_required` for a bank step the new version no longer has). The SDK now switches to the session's own version before it restores the person's progress. A fresh session, or one on the current version, is unchanged.
- **The Toden mark in the selfie window.** The face window of the liveness camera carries the Toden mark as faint glass, as Toden's own sign-in page draws it, so the person still sees their face through it. Not on a white-label flow, whose attribution is the organisation's own.
- **Flags are ringed in their own colour.** The country lists, the chosen country, the step title and the wrong-country sheet draw each flag at a larger size inside a ring of the flag's own colour, as the bank list draws bank logos.
- **The step log records the applicant's choices.** Choosing the ID's country and ID type, and changing either, are recorded on the journey with what was picked before, so the console's timeline can show them.
- **The chip step skips the second scan.** The capture check now reads the chip access details from the photo page, so the chip step uses them instead of scanning the page again.

### Changed

- **A new look, one family of screens.** The screens and sheets are drawn in the chip step's language: an icon in two soft rings over a left-aligned title, one soft card holding the rows with a round tinted icon leading each and a fine line between them, and a tinted note for the one thing to know. Labels are in sentence case; there are no capitalised eyebrows.
- **No corner is rounder than the workflow's own.** `appearance.borderRadius` now caps every card and panel: the larger corner sizes stop at its value, so a workflow with 4px corners gets 4px cards. Circles, pills and the bottom sheets' outer corners keep their shape. With no corner setting, cards drop from 16 to 20px to the 12px base.
- **Soft cards take a shade of the brand colour.** On a light theme the soft cards are the surface colour with 5% of the primary colour mixed in, so they show on a white page and match the brand; on a dark theme they are the surface colour as before.
- **The document camera, redesigned.** One calm frame over a dimmed surround (darker once the document is held), four white corner marks that breathe while it looks, a white line that runs round the frame as the person holds still, a light tap when the document is held and a firmer one as each side is taken, with a tick in the frame that a screen reader announces. One pill names the document and, on a two-sided ID, the side. The shutter is solid white when ready and hollow glass while held.
- **The screen before the document camera** shows the document unboxed, a white line tracing round it as it is read, the tips as one card and the button at the foot, and names the document in lower case mid-sentence ("Have your passport with you").
- **The liveness camera looks like the document camera.** A black surround round the face window, the same dark glass for its instruction and step count, a white line round the window that breathes until a face is found, the document's tick for each step and for the selfie, and the document camera's back and close buttons. In a dark room the surround still turns light, because it lights the face.
- **The chip step.** The read is one ring that fills as it goes, the illustration is simpler and moves (the document and phone come together and the field switches on), and the success screen shows the details as one card.
- **The ID list** draws each ID as its own soft card with its icon in the brand colour, and a tap is felt.
- **Proof of address.** Each kind of document shows how recent it must be on its own line, the photo and file choices are two tiles side by side, and an uploaded document is a card with Replace and Remove at its foot.
- **The address screens.** The address intro numbers its three steps, the saved address sheets and the success screen's address check use the soft card, and the address check marks its first step done.
- **Every bottom sheet** has a larger left-aligned title and its body in the soft card. The option list and country picker keep their own style; the option list's sheet is drawn as the country picker's.
- **Supporting documents** show each document as a soft card whose icon carries its number, then a green check once provided, and the upload slot has no dashed outline.
- **The status bar is light over the full-screen cameras**, now both are black round their window.
- **An ID list with one ID is not shown.** Where the flow offers one ID (a single-ID flow, or a multi-ID check narrowed to one, such as BVN as the second ID), it is picked and the flow goes straight to its number or capture. Back from there steps past the list: to the ID before it on a multi-ID run, else to the step before the list. The list still shows when the country is picked on the same screen.
- **Where the voice's gender is left open, 95 people in 100 hear a female voice.** A workflow with the voice set to any gender (the default) now settles on a female voice for about 95 people in 100, chosen from the person's own seed, so one person keeps one voice. A workflow that names a gender gets that gender.
- **"Checking your selfie" keeps the flow's own theme.** The bright screen that lights the face lets go once the selfie is taken, so a dark flow stays dark while the selfie is checked. A retake lights it again.
- **The document step no longer shows a "Required: {document}" band.** The header already names the document and, on a two-sided ID, the side.

### Fixed

- **The picture before the document camera** no longer shows a thin rim round the sample document.
- **A multi-ID run survives a reload and Back.** A resumed run keeps the IDs it had committed (it used to submit with an empty ID type), Back works past a check that had one ID to offer, and the selfie no longer repeats the ID strip.
- **A later ID keeps what was typed when the person steps back out of it.** Going back to an earlier ID, or to the consent screen, and forward again finds the later ID with its number and photos still there.
- **The bank account step.** Its fields are checked as they are typed, as the ID number is, and a resumed run keeps the account it entered.
- **The ID strip is not drawn over a full-screen camera.** It showed under the status bar over the document camera.
- **Uploads name the attempt session**, and a retaken side clears chip details only from the side it replaced.
- **The multi-ID strip takes the base corner radius**, as the other components do.

## 4.6.0

No breaking API changes. Three things to check in your integration:

- `VerificationErrorCode` gains `already_verified` and `verification_pending`, and `VerificationStep` gains `'bank-account'`: check exhaustive `switch` statements on `error.code` and in `onStepChange`.
- Closing mid-flow now asks "Leave verification?" first, so `onClose` fires when the person picks Leave rather than on the X. It still fires once per close.
- On iOS, a swipe down on the flow's sheet now means close (asking first mid-flow). It used to walk the flow back a step.

**Deploy note for Toden:** the new screen needs the server release that lets a workflow refuse a repeat verification. Until then the server never sends these refusals and nothing changes. The bank account step appears only when the server serves the workflow's bank account step, which it does only while bank account verification is on for the organisation. A refused photo names its ID on a multi-ID flow only with a server that sends it; against an older server Go back reopens the last ID, as before.

### Added

- **A screen for someone already verified.** A workflow can refuse a second verification for a person already verified on it (on by default in Live). When `/session/start` or the submission answers `409 already_verified`, the SDK ends at once on a screen that says "You're already verified" and one Close button, instead of walking the person through every capture step and refusing them at the end with "Submission Failed". When the earlier verification is still being checked (`409 verification_pending`), the screen says "We're still checking your details" instead. `onError` fires once with the new code `already_verified` or `verification_pending`, and `error.details.verificationId` names the earlier verification so your app can update its own records. A session cancelled or declined first keeps its own screen. The screen is drawn like the success screen: a badge, the heading, a short description in the SDK's own words, and one Close button at the bottom. While the earlier verification is still being checked, the badge shows an ID card with a slowly turning arc (still when reduced motion is on), and a short track shows where it is: details received, being checked, then the result. The server's own sentence is not repeated on the screen; it reaches your app as the `onError` message.
- **A document from another country is caught at the photo.** The capture check after a document photo now also says when the document's machine-readable zone names a different issuing country from the one the person picked (for example a Nigerian passport with South Africa picked), which the verification would decline as `document_country_mismatch`. The person sees "This document isn't from South Africa. Use a document issued in South Africa, or change the country you picked." with a "Change country" button that goes back to the country choice (the country step, or the ID-type step when the country is picked there) and the retake under it. There is no "Continue anyway". A workflow with one country has no country choice, so it offers the retake alone. A server that does not send the new answer, or cannot tell, changes nothing.
- **A bank account step.** When the workflow has the bank account step, the flow asks for the account the person, or the business, is paid into, and the server checks with the bank that the account is held in the verified name (on a business flow, the registered name). It covers Nigeria, Kenya and South Africa. On a person's flow it comes after the identity and address steps and before the questionnaire; on a business flow it comes in the business section, after the company documents; on a multi-ID flow it comes once, after the last ID and the selfie, and the account goes with the one submission. The step opens on "Country of the bank account" with the country's flag and a Change button, offering the workflow's countries (all three by default) and starting on the ID's or registry's country when it is one of them; with one country offered it is shown, not picked. The bank is picked from a searchable sheet showing each bank's logo in a ring of its own colour, or a bank icon where there is none. The fields under it come from the server for that country and holder: the account number everywhere, and in South Africa also the account type and the holder's ID number (a person) or company registration number (a business). That number is not asked when the person's South African national ID, or a South African registry, already gives it. Each field is checked before the person can continue ("Enter the account number."), and changing the country clears the bank and every field. An optional step offers Skip for now. A refusal about the account at submission brings the person back to this step. In Sandbox the real bank lists are shown, and the account number's last four digits choose the answer: 0000 matches, 1111 is a close match, 2222 is someone else's, 3333 does not exist and 9999 cannot be checked. The consent screen lists the step as "Confirm your bank account" ("Confirm the business's bank account" on a business flow), and `onStepChange` reports it as `'bank-account'`. The step looks as it does in the web SDK, and its words are the SDK's own and cannot be reworded in the workflow editor.
- **"Leave verification?" before closing mid-flow.** The sheet header's X, the selfie camera's X, the photo camera's X, the swipe down on the flow's sheet on iOS and Android's back on the flow's first step now ask first, in a bottom sheet. Keep going is the main answer, and the question's own X, its backdrop, a swipe and the back button mean Keep going too. Over the photo camera the question opens on the camera, so Keep going returns to it still running. Leave closes the flow as the X used to, and `onClose` fires once. The line under the question says the person's progress is saved and they can come back to finish, or, when no session started, that it will not be saved. It does not ask on the consent screen, once submitted, on a screen that ends the flow, or with `disableClose`. Android's back still steps back first where there is a step to go back to. While the question is up over the selfie check, the check waits: its timer stops and no frame is judged, so stopping to read the question can no longer end in "Time's up" or count against `maxLivenessAttempts`. Keep going restarts the current challenge with its full time, and Leave records no failed attempt. The words are the web SDK's, word for word, and cannot be reworded in the workflow editor.

### Changed

- **Selects look like the web's.** A closed select keeps the text fields' 48pt height, so picking a value with a logo no longer makes it taller, and its text lines up with a text field's. Its arrow is the web's up-and-down arrows, and the rows in its sheet are as tight as the web's (at least 44pt, 8pt above and below).

### Fixed

- **A searchable select stays above the keyboard.** Filtering a long list (the banks) down to a few results shrank the sheet and sank it behind the keyboard, so the results were out of sight until the keyboard closed. The sheet now keeps its full height and rides above the keyboard.
- **A submission tries the session once more.** The session starts when the flow opens, and the flow carries on if that fails, so a submission could go out without one: a business application that verifies its applicant was then refused at the last step with words about a session the person never saw. The submission now tries to start the session once more, and where the flow cannot go on without one it says so before anything is sent, reported as `network_error`.
- **Picking a different ID drops the last one's evidence.** The earlier ID's photos, recordings, chip read and typed number stayed in the capture, so a number-only ID picked in place of a photographed one was submitted with that photo and chip read, and a document ID picked after a number-only one carried its number. Picking a different ID now clears them and keeps the selfie, Proof of Address and entrance photo; picking the same ID again keeps what it captured.
- **On a multi-ID flow, a refused photo names its ID and Go back reopens it.** Go back after a refused document photo reopens that ID on its camera with the refused side cleared. The IDs before it stay as they were and the ones after it are kept, so Continue returns to the step after the IDs with every ID in order. A refusal that names no ID reopens the last ID.
- **Back into an ID on a multi-ID flow reopens its review.** Back into the last ID (from the step after the IDs, or from the next ID's picker) opened the camera for a document already captured. It now opens on the review with that ID's photos, and Continue there moves on without uploading again. The photos are held in memory only, never saved with the session's progress.
- **Back on a multi-ID flow never lands on a skipped selfie or an empty capture.** With the selfie switched off for the last ID, Back from the step after it opened a selfie that never ran; with no selfie, Back from the steps after the IDs (bank account, Proof of Address, supporting documents, address, questionnaire) opened an empty capture screen. Back now steps into the last ID with what it captured.
- **A supporting document asked for because of the last ID is no longer skipped.** On a multi-ID flow the step after the last ID was worked out without that ID, so a supporting document required only by its type was skipped.

## 4.5.0

No breaking changes: with a legacy publishable key and no provider, every request is exactly what 4.4.0 sent. The SDK's native module gains the presence device key, so rebuild the app.

**Deploy note for Toden:** user tokens need the matching Toden server release. Until it is deployed, a provider's token is sent and ignored.

### Added

- **User tokens for scoped publishable keys.** A scoped publishable key needs a short-lived user token from your server for address presence. Give the SDK a provider with `setUserTokenProvider`, or `getUserToken` on the SDK config, `reportAddressPresence`, `enableBackgroundPresence` or `fetchPresenceWatchStatus`. The provider gets no user id: your server mints the token for the user in its own session. The SDK checks each token is for this user, for presence, for this key's environment and not expired before it sends it in `X-Toden-User-Token`; a provider that answers `null` means no header, and one that fails keeps an unexpired token it gave before or sends no header.
- **One new token and one retry.** A 403 `user_token_invalid`, with a provider, gets one new token and one retry. `user_token_required`, `scope_not_declared` and every other answer are never retried, and none of these is treated as an invalid API key.
- **`setUserToken` for silent pushes.** Hand the SDK a token from a silent push and the background queue is sent at once. A token for another user throws `UserTokenError` with `user_token_mismatch`.
- **Background tokens in secure storage.** The background task never calls your provider. The last presence token is kept in `expo-secure-store` (after first unlock, this device only), never in the app's documents. It is an optional module: without it, days found in the background wait until the app is next opened. `standDownPresence` forgets the token.

- **Face checks with a scoped publishable key.** A flow whose scope is `biometric-authentication` or `biometric-enrollment` asks your provider for a `biometric` token before each start and sends it on `/session/start`; it is kept in memory for that flow only. A workflow mount refused with `user_token_required` gets one token and one more start, and a face check refused with `user_token_invalid` gets one new token, a resumed session and one more submission. `too_many_attempts` goes to your app.
- **Presence device.** With a provider, the phone registers a key it never exports (Secure Enclave, Android Keystore) right after an address verification. The background task then signs for its own 1-hour presence token, and every queued day is sealed with the key, so a late report still counts for its own day. On a watch kept open past its deadline for late reports, the days after the deadline stay queued after a send. `standDownPresence` deletes the key. Needs `expo-secure-store`.
- **`expo-secure-store` is an optional peer dependency.**
- **API key expiry webhooks (your server only).** The `api_key.expiring` and `api_key.expired` webhook events go to your webhook endpoint, not to the SDK. Nothing in this SDK changes for them.

### Changed

- **The verification's presence token is kept in `expo-secure-store`.** The token from the address verification moves out of the app's documents (which backups copy) on first run, when `expo-secure-store` is installed. Without it, it stays where it was.
- **The background queue is sent oldest first, in chunks of 31 days.** A chunk the server takes leaves the queue; a chunk it answers with 400 is dropped, since it can never succeed; any other answer keeps the queue for next time. Days are never dropped for their age. With user tokens in use and no fresh token, the background keeps its queue and sends nothing.
- **More reasons on `ReportPresenceResult`.** `reason` gains `user_token_required`, `user_token_invalid`, `user_token_mismatch` and `scope_not_declared`, and a user-token refusal ends the wait for the watch at once instead of reporting `no_watch`. Check exhaustive `switch` statements on `reason`.

## 4.4.0

No breaking changes for hosts, and no new native code: no rebuild is needed beyond installing the new version.

**Deploy note for Toden:** the voice chosen for each person comes from what the matching Toden server says about each voice. Until it is deployed, a workflow with a voice speaks with it, and one without speaks with the device's voice, as before.

### Added

- **`country` chooses among a multi-country workflow's countries, and `lockCountry` removes the picker.** On a workflow that offers several countries, the `country` you pass is now the one the country picker opens on, listed first, ahead of the workflow's own country and the device's location. Add `lockCountry` and the person is not asked at all. A country the workflow does not offer is ignored, and on a single-country workflow nothing changes.

- **A Toden voice by default, from the person's own country.** The liveness prompts are now spoken by a Toden voice unless the workflow names the device's own (`voiceGuidance.voice: 'device'`): a voice from the country of the document being verified (a Nigerian hears a Nigerian voice, a Kenyan a Kenyan one), else a neighbouring country's (a Tanzanian hears a Kenyan voice; Toden's own short list), else the workflow's `voice`, else an American voice. `localVoice` chooses how: `'any'` (the default), `'female'`, `'male'`, or `'off'` to skip the person's country and its neighbours; `localVoiceNeighbours: false` skips neighbours only. One voice is chosen per person (by `userId` when you pass one) and kept for the session.

### Changed

- **The device's voice is no longer the default.** A workflow or app that names no voice used to speak with the device's voice; it now speaks with a Toden voice as above. Set `voiceGuidance: { voice: 'device' }` to keep the device's voice. A prompt with no Toden clip (a workflow's own wording, a language other than English) is still said by the device's voice.
- **A document cut off by its photo must be taken again.** When the capture check says the document runs off the photo, the review offers only the retake. "Continue anyway" is still offered for a face or a barcode that could not be read. The verification fails a cut-off document, so continuing only spent the attempt.
- **Sharper document photos.** The photo keeps up to 2600 pixels on its longer side (it was 2000) at JPEG 0.95 (it was 0.9), and is compressed once instead of twice. A card's barcode keeps its bars, so it can be read from the photo.
- **The photo waits for its recording.** No photo of a document side is taken until that side's recording has run 2.2 seconds: the automatic photo is held while the frame is still read and guided, and the shutter waits out the remainder. The back's recording starts 2.2 seconds before the turn-over wait ends, so that wait is not lengthened. A shorter recording could not be checked against its photo.
- **Bigger country rows.** A country in the picker is a 40 point flag in a 72 point row (it was 32 in 64) with its name at 16 points (it was 14), easier to pick with a thumb.
- **The sample of a Nigerian voter's card and driver's licence matches the card.** The voter's card back shows its two barcodes at the top and its front shows none; the Nigerian licence back shows its short barcode at the top right with the large block under it. Other countries' licences keep the general sample.

### Fixed

- **A sheet reopened straight after closing shows its panel.** Closing a sheet (the country picker, say) and opening it again at once left only the dimmed backdrop on screen. Each opening now has its own slide.
- **A resumed session cannot bring back a country the flow no longer offers.** A session saved on one country and reopened with another locked used to open on the saved one. It now starts again on the country the flow offers.

## 4.3.0

No breaking changes for hosts. **Rebuild the app once (`pod install` on iOS):** the SDK now depends on `expo-audio`, which has native code.

**Deploy note for Toden:** head directions ask Core for each attempt's directions (`POST /api/v1/liveness/directions`) and name the plan in the liveness claim (`directionPlanId`). Against a Core without that route the SDK picks the directions itself, as the web SDK does, and names no plan.

**Deploy note for Toden:** Toden voices need the matching Core release, which serves the voice manifest and clips (`/api/kyc/assets/voices/...`) behind the `voice_guidance.voices.enabled` switch. Until then, and whenever the switch is off, every prompt uses the device voice as before.

### Added

- **Toden voices for the liveness prompts.** When a workflow picks a Toden voice (`voiceGuidance.voice`, e.g. `'lyra'`), the prompts play that voice's recorded clips instead of the device's speech engine. The SDK fetches the voice list from Toden's server when the liveness step opens (waiting at most 3 seconds) and keeps the chosen voice's clips on the device, so a later check needs only the list. A prompt with no clip to match (a workflow's own wording, a language with no clips, a clip that did not download or will not play) uses the device voice, and nothing waits on the clips. On iOS the clips play beside the running camera, and beside the microphone when the recording carries sound, without stopping or lowering it. Your app can set `voiceGuidance.voice` too, and it now sits over the workflow's setting key by key: `{ voice: 'rory' }` keeps the workflow's `enabled` and `language`, and `voiceGuidance: false` still turns guidance off. A bare boolean is still accepted.
  Prompts no longer cut each other off, clip or device voice: a prompt that comes up while another is being said waits for it to finish, then a short pause, and only the newest waiting prompt is said.
- **Head directions.** A workflow (or your app) can set `livenessGestureSet: 'directions'`: the liveness camera then asks for two to four of turn left, turn right, look up and look down (`livenessDirectionCount`, 3 unless set) in place of nod, turn, blink and smile. Every run includes a head turn, left or right; the rest are picked at random, in a random order. Left and right are the person's own, which on the mirrored preview are the screen's. Turning the wrong way never fails the check: after a second of it the face icon shows the way again. `classic`, and a workflow with no setting, keep the old gestures.
- **Toden picks the head directions.** Each attempt asks Toden for its directions and asks exactly those, in that order, naming the plan in the liveness claim (`directionPlanId`) for Toden to check. The first instruction waits up to 2.5 seconds for the answer; an answer for an earlier attempt is ignored, and the directions never change once the first has been asked. Without an answer the SDK picks its own and names no plan.
- **The line round the window shows the directions.** With head directions the line round the camera's window is four sides: the side to turn to is amber and thicker, a side still to come is white, and a side done turns green. When the run's directions are done the line closes into one green ring with a single pulse. The tick in the window still shows after every direction. "Step 1 of 3" is not shown under the window with head directions, as the line shows the progress, but screen readers still hear it.
- **"Hold still" before the first gesture.** Once the face is in place the camera says "Hold still" for a moment before asking for anything, and starts that moment again if the face moves out of place.
- **Signed capture.** On a phone that can attest (App Attest on iPhone, Play Integrity on Android when Toden serves a project), the submission now carries the platform's proof over the exact selfie and liveness video the SDK uploaded, so Toden can tell that those files came from the genuine app on a genuine device. The SDK hashes each file as it uploads it, and asks the platform for the proof at submit, waiting at most 4 seconds. Where the proof cannot be made (a simulator, the web, no Play Integrity project, any error) the submission goes ahead without it. Nothing about the uploads changes.
- **New dependency: `expo-audio`** (`~56.0.13`), which plays the clips. It is installed with the SDK, but its native code needs the rebuild above. An app that has not rebuilt keeps the device voice; it does not crash.

### Changed

- **A lighter blur round the liveness window.** The room behind the face window is softened rather than frosted, as on the web: Android blurs by 2dp (it was 24dp), and iOS holds its system blur at a small share of its full strength, the way `expo-blur`'s intensity does it.
- **A face icon acts out each liveness gesture.** The cartoon picture that acted out each gesture above the camera window is gone. In its place a face icon, in the manner of a phone's face unlock, pops up in the window in the workflow's colour, acts out the gesture being asked for once (turn, nod, blink or smile), and goes, quicker than it came, so the person has the window to themselves. It comes back only if they stop responding (nothing done with their face for 5 seconds), and stays away while they are asked to move into place, for the flash and the hold-still check, once the gesture lands and after a failed check. The instruction above the window still says each gesture in words. It is a picture only: hidden from screen readers, and a single pose that fades after a moment when the device asks for less motion. It never touches the camera picture, so the recording, the selfie and the flash check are unchanged. A workflow can turn it off with the new `livenessGestureGuide` setting (the builder's "Show each gesture" switch); the `livenessGestureGuide` config option does the same.
- **The screen before the liveness camera shows what is coming.** In place of its face icon and the tinted box round it, the "Let's confirm you're really here" screen now shows a small copy of the camera's window, standing on the page by itself, with a cartoon person in it. They come in once and settle, then turn, nod, blink and smile in a loop, while the line round the window fills green one part per gesture. Each gesture ends as it does in the camera, with a light green cover over the window and a tick that pops up at once; when the four parts have joined, it starts again. A passive check shows them holding still while the line closes. It is a picture only: hidden from screen readers, and still when the device asks for less motion. The sentence under the title is gone, since the picture now says it; a workflow that has written its own sentence there (`primer.selfie.body`, `primer.selfie.bodyPassive`) still has it shown. The person is painted in shades of the workflow's own colour, skin, hair and clothes alike, so they have no skin colour and stand for anyone. The character is "Toon Head" by Johan Melin, used under CC BY 4.0, with short hair of our own (see Credits in the README).
- **The face check's list starts with what to take off.** "Put your face in the circle" is gone from the list before the liveness camera: the picture above it shows the window, and the camera says so when the face is not in it. The other three lines are unchanged. A workflow's own words for that line (`primer.selfie.checklist1`) are no longer shown.
- **"Face Verification" is now "Face check".** The title of the liveness step uses a word people know. Only the default changes (`presence.title`): a workflow that sets its own title keeps it.
- **The screen before the document scan shows a scan.** In place of its icon, the document screen's tinted box now shows the document the person chose within the camera's frame marks, drawn with the same sample the camera's guide shows: a line of light reads it, a light green cover and a tick say it worked, and a document with two sides turns over to its back, which is read the same way. A passport page, or any one-sided document, is read again after a rest. It is a picture only: hidden from screen readers, and still when the device asks for less motion.
- **The document step names the document, and says "Passport".** The screen before the document camera no longer repeats a title and a sentence under its picture: the step's heading above already names the document and says what to do. A workflow that has written its own title or sentence there still has it shown. The checklist names the document ("Have your Passport with you") and says the scan "Takes a few seconds", not "about a minute". The three texts take a `{document}` placeholder, so a workflow's own words for them can name it too. A passport is called "Passport" throughout the step: in its heading, the "Required" badge, the upload screen and the camera's hints, not "International Passport".
- **A one-sided document is scanned, in the same words as the others.** The heading for a passport or a one-sided card read "Capture Your Passport" and "Photograph your Passport. Position it within the frame and hold steady." It now reads "Scan Your Passport" and "Place your Passport within the frame." Only the defaults change (`uploadDocument.title.capture`, `uploadDocument.description.capture`): a workflow's own words are kept.
- **Two-sided IDs are scanned too.** The front of a two-sided card read "Capture Your {document}"; it now reads "Scan Front of Your {document}", like the one-sided documents and the web SDK. Only the default changes (`uploadDocument.title.scanFront`): a workflow's own words are kept.
- **No "I've turned it over" button.** After the front of a two-sided card is captured, the prompt that turns the sample card over no longer has a button to skip its wait: it moves on to the back by itself, after the same wait as before.

- **The face icon is a Face ID style face, in white.** The face icon that acts out each gesture is now a round head, as Apple draws its face recognition face, that narrows and leans as it turns, with eyes that look where the head is about to go and a nose that turns with it. It acts out the four head directions too. It is drawn in solid white, the colour of the line round the window, with no shadow; it was the workflow's colour.
- **The line round the camera's window stands off it.** The progress line now runs 7 points outside the window, 6 points wide (it was 4, on the window's edge), with the gaps between its parts kept clear. The tint over the blurred camera round the window is lighter (0.08, it was 0.16). The blur itself is the system's on iOS and is unchanged.
- **Prompts a breath apart.** The pause between one spoken prompt and the next is 0.7 seconds (it was a quarter of a second), so the prompts no longer come back to back.
- **The card turns over in the frame.** Between the two sides of a card the camera keeps running and nothing on screen moves: the sample already in the frame turns over where it stands, the hint line reads "Good. Now flip your card over to scan the back.", the side badge reads BACK and the shutter is held with that reason until the wait ends. The back's sample then stays in the frame for the back scan and fades as the front's does (it was hidden). The separate turn-over card over a dimmed camera is gone. The default for `uploadDocument.flipBanner` is now that sentence (it was "Flip the card over and scan the other side"); a workflow's own words are kept.
- **The liveness prompts use one wording on every SDK.** So that a Toden voice clip can match them, the defaults now read: "Kindly nod your head" is "Nod your head", "Kindly turn your head" is "Turn your head", "Smile please" is "Smile", "Kindly move closer" is "Move closer", "Kindly move further away" is "Move further away", "Centre your face in the frame" is "Centre your face", "Kindly look straight at the camera" is "Look straight at the camera", "Hold still and look at the screen" (before the screen flash) is "Hold still. The screen will flash briefly", and "Time ran out" is "Time's up. Please try again." A workflow that has written its own words for a prompt keeps them, spoken by the device voice.
- **A better device voice.** When the device has an Enhanced voice for the guidance language, it speaks the prompts with that one rather than the default voice.
- **The prompts are said as on web and Flutter.** A passed gesture is said once, "Good." (it was "Great" and then "Great!", the second cutting off the first). The lighting warning is now said when it appears, in its short form: "Move to a brighter area" or "Too bright. Reduce the glare"; the banner is unchanged. Losing the face on the final capture now says "Face lost. Please try again." (it was silent).

### Removed

- **No gesture pictures fetched.** The SDK no longer downloads a picture per gesture (`/api/v1/assets/liveness/<gesture>-transparent.gif`) when the flow opens.

## 4.2.0

No breaking changes. The version jumps from 4.0.1 to 4.2.0 so the three SDKs share one number; there is no 4.1.0. Rebuild your Android app once, so its release build picks up the new ML Kit keep rules; everything else is JavaScript.

**Deploy note for Toden:** the letters-and-digits code and the work-address message need the matching server release, which sends `alphanumericCode` in the workflow and the `corporate_email_required` reason. Until then the code field stays digits only and a refused address shows the existing message. The declined-session screen needs the server release that adds `declineOnLastAttempt` and the `session_declined` refusal; until then a used-up code simply asks for a new one. The limit on liveness attempts needs the server release that adds `maxLivenessAttempts` to the workflow and `/api/kyc/liveness/failed`; until then a failed face check offers Try Again as before, with no limit.

### Added

- **Codes with letters as well as digits.** When a workflow's email or phone verification turns on `alphanumericCode`, the code field accepts letters and digits, upper-cases them, and opens a capitalising keyboard with autocorrect off. Paste and one-time-code autofill work the same way, and the instruction asks for the "6-character code". Digits-only codes are unchanged.
- **A clear message for work-address-only workflows.** When email verification takes work addresses only (`corporateOnly`) and the person enters a free-provider address, the SDK asks for a work email instead of showing a general error.
- **A screen for a declined session.** When a workflow's email or phone verification turns on `declineOnLastAttempt` and the person uses up a code's attempts, the server declines the session and the SDK ends on a screen that says so: "We couldn't verify your email address" (or phone number), the server's explanation and Close. Any later request the server refuses as `session_declined` ends the flow the same way, never on a "try again" screen. `onError` fires once with the new code `session_declined`.
- **A limit on liveness attempts.** On by default: 3 failed face checks, unless the workflow sets `maxLivenessAttempts` to 1 or 2, or turns the limit off with `false`. Each failed face check is reported to the server, and the failure panel says how many attempts are left ("2 attempts left."), shown as a small warning under the message: an amber pill with a warning icon, not the message's red. At the limit the server declines the session (`session_declined`, reason `liveness_attempts_exceeded`) and the flow ends on the declined screen, "We couldn't verify your face" with the server's explanation and Close, and `onError` fires once. Camera, permission and upload problems are never counted, and if the report cannot be sent, Try Again works as before.
- **An explanation before the chip read.** The chip step now opens on a screen laid out like the address-monitoring explanation, saying the document has a chip the phone can read and how to hold it: for a passport, close it and place the phone on the front cover (and try the back cover if nothing happens); for a card, place the phone on the card. It names where the phone's reader is (the top of an iPhone, the middle of an Android phone's back), asks for a thick phone case to come off first, and lists the photo page first: ticked when document capture already read the code that unlocks the chip, still to do when it did not. The read starts on Continue; it used to start the moment the step opened.

### Fixed

- **A used-up code can no longer be retyped.** When a code's attempts run out, the code field is disabled (no typing, paste, autofill or auto-submit), the message reads "Too many incorrect attempts. Request a new code." and the button becomes "Send a new code". Once the new code is sent, the field clears and works again. A wrong code with attempts left behaves as before.
- **Code errors are easier to see.** A wrong, expired or used-up code now shows in an alert box under the field, as in the Flutter SDK, instead of a line of red text.
- **A wrong code clears the field**, so the next try starts empty.
- **Code boxes stop growing.** The boxes stop at 56px wide, the same cap as the web and Flutter SDKs, so a short code keeps phone-sized boxes, centred.
- **The cancelled and declined screens match Flutter's.** The icon, title, message and Close sit together in the centre, with no gap between the message and the button.
- **A failed face check's message is never cut off.** "Time's up. Let's try again." and Try Again now rest on the bottom edge at their full height. They were squeezed into the strip under the camera window, which on a short screen cut off the top of the panel.
- **ML Kit is kept in Android release builds.** The SDK's keep rules now cover the classes ML Kit builds at start-up, which R8 can remove in a release build, leaving face detection and text recognition unable to start. The Flutter SDK lost every scan to exactly this.
- **A retaken document side is submitted with its own recording, or none.** A retake kept the recording uploaded for the earlier photo, so a retake with no recording of its own (a photo from the library, a clip that would not compress or upload in time) was submitted beside a recording of a different capture, which the server's injection check compares the photo with. Continue now clears the document's photos and recordings before uploading them again, and a recording upload that finishes after its side was retaken is dropped. A back captured for a two-sided ID picked earlier is no longer submitted with a one-sided one.
- **The back of a document is recorded as the back.** On iOS, when the front's recording took more than two seconds to finish saving, the file could be handed to the back, which was then submitted with a recording of the front. And when the back follows the front with nothing tapped, its recording now starts once "Now turn it over" ends, rather than recording the front for the whole wait. Recordings still run until the photo is taken, up to the same 12 seconds.

### Changed

- **Your organisation's logo by default, and a workflow's "None" wins.** With no `appearance.logo` from your app or the workflow, the flow shows your organisation's logo from the dashboard, as `'default'` does (it showed none). An empty `appearance.logo` (`''`) means no logo, and the workflow's value wins over the logo your app sets, as its theme does.
- **The code check names the session.** Checking an email or phone code now sends the session, as the web SDK does, so the step is charged when the check completes rather than at submission.
- **The flow follows the device's light or dark setting by default.** When neither the workflow nor your app sets a theme, the flow now opens in the applicant's device setting (`system`). It used to open light. Set `appearance.theme` (or the workflow's theme) to `light` or `dark` to pin it.
- **The chip screen says each thing once.** The header says where to hold the document ("Hold your document flat against the back of your phone until it's read."), so the body no longer repeats it: it shows "Waiting for the chip", then "Chip found. Keep still until this finishes." with each step of the read. The builder preview now shows the same screen. The default `nfc.description` is the new header text.


## 4.0.1

- iOS builds no longer fail with "The compiler is unable to type-check this expression in reasonable time" in `HybridMyazaRectDetector.swift`. Some Xcode versions could not compile the check that a document lies wholly inside the frame; it is now written in a form every Xcode handles. Detection is unchanged. Rebuild the app (`pod install` on iOS).

## 4.0.0

The first release as `@toden/react-native`. The version moves to 4.0.0 to match `@toden/react` and because everyone upgrading changes their install and imports.

**Native code changed: rebuild the app (`pod install` on iOS).**

**Deploy note for Toden:** ship the matching server release first. Business documents sent one per group, address book reuse, `sessionId` on `/contact/send` and the cut-off document answer on the capture check need it. `sandbox-api.toden.co` and `api.toden.co` must be serving (both answer today).

### Upgrading from `@myazahq/kyc-sdk-react-native`

- Remove `@myazahq/kyc-sdk-react-native`, install `@toden/react-native`, and change your imports. The API is unchanged and the names from before 3.6.0 still work. The old package receives no further releases.
- Rename `myazaKycBundledMlKit` to `todenBundledMlKit` in your root `build.gradle` when convenient; the old name still works.

### Document capture

- A redesigned full-screen camera: one top row (back, the document, the side), an instruction pill that shows its state, and Upload, the shutter and Light along the bottom.
- "Take a photo" opens the SDK's own camera instead of the system one, for supporting and business documents, proof of address and the entrance photo: no scanning, the shutter always enabled.
- The cropper: an upright box for a NIN slip, Rotate with a smooth quarter turn, and a clearer full-screen editor. Its button reads "Use photo".
- A document that runs off the photo asks for a retake, beside the face and barcode checks.
- Android: a slip whose edge runs off the screen is no longer captured from a box printed on it, and camera frames always follow the screen, so corners are judged where they are shown.
- Driver's licences, the Ghana Card and Côte d'Ivoire documents are recognised from their text (LICENCE, ECOWAS, accented words).
- iPhone photos no longer fail as too large: camera and library photos are shrunk before the size check (supporting documents, proof of address, entrance photo).

### Liveness

- A still, front-facing selfie is taken in about a second: the head pose is judged from how the person holds the phone, and only a steady face counts.
- The instruction pill eases between prompts without wrapping.

### Screens

- The ID step and the country sheet match the web: bigger ID cards, the country rows, search and tags, and the selector's height and fonts. The business country of registration reads "Registered in".
- Alerts have a new design, sheets stop below the status bar, and on Android a sheet's list scrolls again.

### Toden name for the bundled ML Kit flag

- Bundle the ML Kit models with `ext { todenBundledMlKit = true }` in your root `build.gradle`. The old name, `myazaKycBundledMlKit`, still works when the new one is not set.

### API hosts

- Each environment now has its own host, as the docs list them: `pk_test_` keys go to `https://sandbox-api.toden.co` and `pk_live_` keys to `https://api.toden.co`. Both used to go to `https://trust.myaza.app`.

### Presence token and OTP settings from the session

- Presence: the `presenceToken` from `POST /verify` is stored beside the on-device pin and sent on every report, so reports from the phone that captured the address keep their full weight. Pins saved before this have no token and report at the foreground tier until the person verifies again.
- The contact step sends `sessionId` on `/contact/send` and sizes the code field from the `codeLength` the server returns.

No native code changed.

### Uploaded document row

- On a narrow phone the file size no longer runs under the Replace and Remove buttons. It moves to its own line.

### Document upload without the file picker

- In an app built without `expo-document-picker`, the document steps no longer offer "Choose a file" and then show an error. The sheet offers the photo library and camera, and the line under the upload area no longer mentions PDFs. Install the package to accept PDFs.

### Document review and audio

- `documentReview` (default off): `true` shows the review screen after a document scan. Uploaded photos always get the review, and so does a scan that failed to upload or that the capture check could not read.
- `livenessAudio` (default off): records sound on the liveness recording, and the consent screen says so. It needs the same microphone setup as `documentAudio`.
- `documentAudio` (default off): records sound on the document capture video, and the consent screen says so. Add `microphone: true` to the config plugin and rebuild. Without it, or if the person refuses, the clip records without sound. The SDK checks first, because iOS closes an app that asks for the microphone without declaring it, and a native build older than this release reads as undeclared.

### Liveness lighting judged on the face

- The liveness step no longer tells a well-lit person to move to a brighter area because the room behind them is dark. With a face in view, the light check reads the centre of the frame where the face is held, instead of the whole frame. With no face in view it still judges the whole frame. No native change.

### The Toden address book

- When the organisation has it on, the address flow opens with a choice: use an address the person saved with Toden (an email, a six-digit code, then a pick) or enter one. A picked address skips the map, the entrance photo and the review, and is sent as `addressBookReuse` instead of a pin.
- A flow with a presence check lists only saved addresses whose presence was confirmed in the last six months, and says why others are missing.
- If the server refuses the picked address (the code expired or the address can no longer be used), the flow returns to the address book step instead of ending on an error.
- The review step offers an unticked box to save the confirmed address to the person's own Toden address book, with the directions and the entrance photo each included only if they choose.
- Never offered on business verifications.

### Business documents, one group at a time

- The business documents step groups what the organisation asks for (legal presence, company details, ownership structure, authority to represent the business, address, financial, tax, licences and permits). The applicant uploads one document per group, one group at a time, instead of facing a slot for every document.
- The applicant never says which document they uploaded: the group lists the documents it accepts, and the server recognises which one it is from its text. Uploads are sent as `{ group, mediaId }`. An upload restored from an earlier session that named its document is still sent by its type.
- Each accepted document shows how recent it must be ("From the last 3 months") when the workflow sets a validity window. The date is checked after submission.
- A new screen: the groups are a vertical carousel. The open group's card is in front, the next group's card is tucked behind it at the top (showing its title and what it will ask for) and the previous group's card behind it at the bottom (its file, or Skipped, with Change to reopen it); a thin edge beyond each shows there are more groups that way. Continue brings the next card down into the middle; Back brings the previous one up. Reduced motion keeps only the fade, and a screen reader hears the position and title of the group that opens.
- The open card shows its position ("2 of 5"), the documents the group accepts with how recent each must be on its own line, and a tall upload area that is itself the control: tap it to choose a photo, take one or pick a file (there is no separate Choose a file or Take a photo button, so Continue is the only primary button). Once uploaded, a card shows the file with Replace and Remove. A new upload replaces the group's earlier one.
- The button reads Next on every group but the last and Continue on the last; an optional group with nothing uploaded reads Skip.
- A finished group keeps its number, with a small tick on it, so the count stays visible. A file name that is a random id (as phone cameras often give) shows as Uploaded instead.
- An optional group can be skipped: the button reads Skip while it holds nothing. Back steps through the groups before leaving the step.
- Every document type has a readable label, and a refusal for missing documents names the groups (`missingGroups`) or documents instead of passing through raw keys.
- Needs the matching server release, which accepts one document per group.

### Scoped business workflows

- A business workflow with the address, questionnaire or contact scope now runs that scope's own steps. It never opens the business application (company search, registry lookup, key people, documents or the applicant's own check).
- Those screens name the business: the welcome screen and its list of steps, the email and phone code steps, proof of address, the address screens, the questionnaire and the success screen. A workflow's own wording for the person's version of a text still applies to the business version. Presence checks for a business count days at the premises only.
- A business workflow with a face check scope shows "Unable to start verification" and never opens the camera. `onError` receives `invalid_workflow`.
- A submission the server refuses with `entity_type_mismatch` (the reference names a person on a business workflow, or the reverse) is reported as `invalid_workflow` with a clear message, not as something to retry.

- A document is captured only when all four of its corners are in the frame, with a little space past each. This applies to auto-capture and the shutter button, which stays disabled (and says why) until the corners are in view. A passport can no longer be photographed with its machine-readable zone cut off.
- The saved photo is cropped to the document's detected corners plus that space, not to the on-screen guide.
- New capture hints: "Place your ID inside the frame", "Fit all four corners of your ID inside the frame" and "Move back a little so there is space around your ID".
- Android now detects the document's edges (it previously relied on text alone).
- An app whose native code has not been rebuilt keeps the earlier behaviour.

## 3.6.0

The entry point is now `Verification`, and the flow carries the Toden brand. The package name is unchanged.

No native code changed in this version.

**Deploy note for Toden:** this version calls the verification API under `/api/v1`. Production and Sandbox both serve it.

### New names

- The entry points are `Verification`, `useVerification` and `VerificationConfig`.
- `KYC`-prefixed names are now `Verification`-prefixed: `VerificationError`, `VerificationSubmission`, `VerificationResult`, `VerificationStep`.

Every earlier name still works as a deprecated alias (`MyazaKYC`, `useMyazaKYC`, the hook's `MyazaKYCModal`, `KYCError` and the rest). Existing code needs no change.

Not renamed: the package, the native library names, the iOS pod (`KycSdkReactNative`) and the Android package id.

### Brand

- The flow says Toden where it said Myaza: the footer logo, the consent notice (which now links to toden.co/legal) and the default wording.
- New default colours: a neutral grey scale in place of the purple-tinted one. Colours set through `appearance` or a workflow are unchanged.
- Headings, and text at 16px and up, are set in Bricolage Grotesque. Smaller text and anything typed into a field is Geist. Both ship inside the package. An organisation's own font still replaces both.
- The NFC step uses the phone-and-chip icon, matching the dashboard.

### API address

The SDK calls the verification API under `/api/v1` (for example `/api/v1/verify`). The earlier `/api/kyc` addresses keep working on the server, so older versions of the SDK are unaffected.

### Fixes

- The dark header uses the same surface colour as the cards. It was a pale purple band.

## 3.5.0

A full-screen liveness camera, signing on screen, and no selfie review by default.

**This version needs a native rebuild.** It adds two native views (the blur around the liveness camera's face window, and a guard that keeps the page still while signing on iPhone) and the `expo-haptics` dependency, so run `pod install` on iOS and rebuild both apps.

### The liveness camera is full screen

While the liveness camera is live it now takes the whole sheet. The camera fills the screen, sharp inside a tall window for the face and blurred everywhere around it, with the instruction above the window and the step count below. A check that runs out of time stays on the camera, with the reason and Try Again under the window, and the review shows the photo in the same window.

The blur is drawn by the SDK itself, with no new dependency. On Android it needs Android 12 or later; older phones show a plain tint around the window instead.

No change to your code.

### People already being checked get background monitoring

The SDK switches background monitoring on right after a verification. People verified before it did that, and people on always-on monitoring, never pass that step again, so their checks collected app-open reports only. `reportAddressPresence()`, the call your app already makes when it opens, now does it for them: when the person's check is still running (or their always-on monitoring is between two checks) and background monitoring is not on, the report switches it on.

- The person sees the system's "allow all the time" prompt once. The SDK never asks again from a report, whatever they answer.
- If they already allowed it in Settings, it is switched on with no prompt.
- Nothing happens when the check has finished, monitoring was stopped, the server cannot be reached, the workflow has background monitoring off, or `registerBackgroundPresence()` was never called.
- The result carries `background` when the report tried, with the same reasons `enableBackgroundPresence()` gives.

Your app still needs the background location setup, as before. To show your own explanation first, pass `autoBackground: false` and call `enableBackgroundPresence()` when you are ready.

### A stay is reported sooner

The background tier recorded a stay when the person left, or at a "still here" check-in once it had run three hours. Someone who came home and stayed in therefore showed nothing for three hours. The first check-in of a stay now comes after 35 minutes; later ones stay at three hours. With `expo-background-task` installed the SDK asks the OS for a check-in about every 40 minutes instead of every two hours. The OS still decides when one runs.

`presenceStay(externalUserId)` returns the stay the phone has open (`since` and `nextReportAt`, epoch milliseconds), or `null`, so your app can tell the person a report is on its way.

### The app no longer closes when an optional package is half installed

Switching background presence on closed the app in a release build when `expo-background-task` was installed as JavaScript but its native module was not in the app build (a monorepo that hoists it, or a package added without a rebuild). Loading such a package fails while it starts up, and a release build treats that as fatal even inside a `try`.

The SDK now asks Expo whether the native module is there before loading any optional package: `expo-background-task`, `expo-task-manager`, `expo-brightness`, `expo-document-picker`, `expo-haptics` and `expo-crypto`. A missing one is skipped, as an uninstalled one always was.

### Reading the check's status

`fetchPresenceWatchStatus({ apiKey, externalUserId })` returns where the check stands on the server: its status, progress from 0 to 1, nights and days counted, and when it ends. It never throws; `null` means the server could not be reached. No native rebuild is needed.

### No selfie review unless you ask for one

**This changes existing integrations.** After the liveness capture the SDK used to show the selfie with Retake and Continue. It now hands straight on to the next step. A liveness selfie is evidence, not a portrait, and the capture already waits for a face that is in the window and still.

Switch the review back on with `selfieReview` on the config, or with the switch on the workflow's Presence Intelligence step. On a biometric workflow its own setting wins. A selfie that fails to upload still shows the review, which is where the retry is.

### Going back to a finished liveness step

Going back to the liveness step after the selfie is taken now shows "Selfie already taken" with the photo and Continue. There is no Retake, so the check runs once per session.

### Sign a supporting document on screen

A supporting document in a workflow can now be signed on screen. The workflow sets `capture` on the document: `upload` (the default, as before), `draw` (a signature drawn on screen) or `draw_or_upload` (either). The person signs in a box with Clear and an Expand button for more room, and "Use this signature" stays disabled until there is real ink. With `draw_or_upload` they can switch to "Upload a photo of your signature instead".

After saving, the card shows the signature with an Edit action that reopens the box with the signature in it. A session picked up later shows a mark that it was signed, not the drawing itself.

Existing workflows are unchanged: a document with no `capture` is uploaded as before. The server must be on a version that accepts drawn signatures.

On iPhone, signing no longer scrolls the page or drags the sheet down.

### Taps in the hand, not a buzz

Each liveness step that passes now gives a light tap, and a finished capture or chip read a firmer one: the same two taps as the Flutter SDK. They come from `expo-haptics`, which is now a dependency, so they need a native rebuild. An iPhone app not yet rebuilt feels nothing rather than the phone's long buzz; Android gives a short tick.

### The SDK stands down when monitoring is stopped

When your organisation stops address monitoring for a user, the next `reportAddressPresence()` switches background location off and the Android foreground service for that user, forgets the stored address and answers the new reason `'stopped'`. Before this the phone kept reporting to a check that no longer existed.

`standDownPresence(externalUserId)` does the same on request.

### The footer reads "Protected by"

The footer under every step now reads "Protected by" with the Myaza mark, as the web SDK does. It read "Powered by". A custom footer logo already read "Protected by".

### One spinner everywhere

Every loading state now shows the same spinner as the web SDK, in place of the platform's own. The pulsing loader is that spinner too.

### The flash check tells the server when each colour came on

The submission now carries the time each flash colour came on, measured from the start of the recording, so the server's own check of the recording looks in the right place. Exposure and white balance are held still for the sequence where the phone supports it. No change to your code, and an older server ignores the new field.

### The hosted map gets longer to load

The SDK waited 8 seconds for the hosted map before falling back to the built-in one. It now waits 20 seconds, which a slow connection needs.

### Opening the flow with a refresh no longer closes it on iPhone

Opening the flow while refreshing its workflow mounted the sheet, took it down and mounted it again, which iOS showed as the flow closing. The two now happen in one update.

## 3.4.0

Device integrity and app attestation signals, and a screen for a cancelled verification.

**This version needs a native rebuild.** It adds native code (a new device-intelligence module in Swift and Kotlin, and the Play Integrity Gradle dependency).

### Device integrity and app attestation

When the workflow's Device Intelligence is on, the SDK now sends:

- the same per-install device ID on every upload as in the submission's fingerprint;
- a stable device ID that survives a reinstall (a Keychain value on iOS, `ANDROID_ID` on Android);
- root, jailbreak and hooking checks, with no permission or prompt;
- an attestation of the app: App Attest on iOS and the Play Integrity Standard API on Android, against a single-use challenge from the server, given at most about five seconds and left out if anything fails.

Attestation needs one-off setup in your app: the App Attest capability on iOS, and linking your app to Myaza's Google Cloud project in Play Console on Android. See "Device Intelligence (device signals and attestation)" in the README. Without it, attestation is simply left out and the rest of the flow is unchanged.

### A screen for a cancelled verification

An organisation or Myaza support can now cancel a verification session midway. When the server says a session is cancelled (on start, on a progress save, on submission, or in the result check), the flow stops on a screen reading "This verification was cancelled", with the server's message and a Close button. There is no Try again or Go back: the session cannot continue until it is reopened from the dashboard. `onError` fires once with the new code `session_cancelled`.

A failed session start used to be ignored so the flow could carry on. A cancelled session is the one exception: the flow now stops instead of walking the person through steps the server will refuse.

## 3.3.1

The business applicant's own check is sent with its application, and a way back after a refused submission. No native rebuild is needed.

### The applicant's own check reaches the server

In a business application, the applicant's own identity check was sent without the application's session. The server refuses that, the refusal went unnoticed, and the flow ended on success with the applicant never verified; reopening the app resumed at the applicant's ID step. The check is now sent with the session, as the web SDK does.

### Go back after a refused submission

When the server refused a submission, the error screen offered only Close, even when its message asked the person to fix something earlier in the flow. It now also offers Go back, which returns to the step that can fix the refusal: company documents, company details, key people, supporting documents, questionnaire, proof of address, address, or the photo a refused upload names. When the refusal doesn't point at one step, Go back returns to the step before submission. Coming back to the end submits again. Refusals that going back can't fix (not enough credits, an invalid API key) still show Close alone.

## 3.3.0

Background presence now records a stay while the person is still at home, the progress bar becomes the default indicator, plus fixes on the address confirmation screens.

No native rebuild is needed for these changes. The periodic background check-in is optional and needs `expo-background-task`, which does need a rebuild if you add it.

### The progress bar is now the default indicator

A workflow or config that doesn't choose a progress indicator now shows the thin bar on the header's bottom edge instead of the numbered step circles. To keep the circles, set `progressStyle: 'steps'` (or choose Steps in the workflow builder). Workflows that already chose a style are unchanged.

### "Edit" keeps clear of the entrance photo on the address review

On the "Confirm your address" card, the "Edit" link sat right against the entrance photo that hangs over the card. When a photo is there, "Edit" now sits under the address instead; without one it stays where it was.

### The address intro button now reads "Continue"

The button on the "Let's confirm your address" screen said "Got it, let's go". Google Play's guidance for the disclosure shown before a background location request asks for a clear accept button rather than a vague "Got it", and a reviewer can treat this screen as that disclosure. The default is now "Continue". If you set your own text for `address.intro.start`, nothing changes for you.

### "Still here" check-ins for background presence

A geofence only reports when the person crosses its edge, so a stay used to be recorded only when they left: someone who hardly leaves home earned little background evidence, and one exit the phone failed to report capped a multi-day stay at 24 hours. The SDK now records a stay while the person is still there, once it has run three hours: on every app open (an inside `reportAddressPresence()` reading), on each reading of the Android foreground service, and, if you install the optional `expo-background-task`, on a periodic background check-in about every two hours. No new permission is needed.

## 3.2.0

Passive Liveness, customisable texts, the organisation's own footer logo, silent capture and a bright screen during liveness.

**Rebuild your native app after upgrading:** this release adds the native module `expo-brightness` as a dependency of the SDK. You do not install it yourself, and you should not add its config plugin (it declares `WRITE_SETTINGS`, which the SDK never uses).

These features need the Myaza server release of 2026-09-28. Against an older server the flow still completes: the new settings are simply ignored, and silent frames are refused at upload and left out.

### Passive Liveness, and a head turn in every 3D Active Motion run

`livenessMode: 'passive'` asks the person to hold still for a moment while the SDK records a short clip and takes the selfie. There are no prompts: Myaza's liveness model decides from the capture. 3D Active Motion now always includes a head turn, and the SDK reports the prompts it ran.

### The liveness result is sent with the submission

Builds up to 3.1.0 recorded the liveness result and never sent it, so the server could not audit it. It is sent now. A flash sequence that could not be measured no longer counts as passed, and a recording that fails to upload is reported with its reason.

### A bright screen during liveness

While the liveness camera is on, the flow shows its light theme and raises the screen to full brightness, then restores both. Android changes the brightness of the SDK's own window only, never the system setting; iOS uses `expo-brightness` and reverts on lock. A workflow turns this off with `livenessBrightScreen: false`.

### Customisable texts

A workflow can reword the main text of each screen through its `texts` setting, on the same keys as the web SDK.

### The organisation's own footer logo

When a workflow uses custom trust branding, its logo replaces the Myaza mark in the footer, and the consent notice names Myaza Trust as the processor for the organisation.

### Silent capture

On the document review, the SDK briefly opens the front camera with no prompt, flash or shutter sound and takes one frame of the person holding the ID. It is on by default; a workflow turns it off with `silentCapture: false`.

### Selfie guidance

The selfie primer asks for a bright spot with no glare and an uncovered face (glasses off), and no longer states a duration.

### Logos in local development

With a development key, a workflow's own logo and the footer logos now load over a USB tunnel (`adb reverse`) or after your machine's network address changes, like the organisation logo. Production is unaffected.

### Background monitoring is on by default, and the SDK turns it on

When a presence flow is submitted, the SDK now asks the person to allow location all the time and arms the background geofence itself, unless the workflow switches Background monitoring off. You no longer call `enableBackgroundPresence()` for it. It still needs your app's one-time setup (`expo-task-manager`, the `location: "always"` plugin setting, and `registerBackgroundPresence()` at your app's root). Without that setup the SDK skips the step and asks for nothing: `enableBackgroundPresence()` now returns the new reason `not_registered` when `registerBackgroundPresence()` never ran, instead of arming a fence nothing would handle.

### The SDK sends the first presence report itself

When a workflow enables presence verification, the SDK now reports presence on its own the moment the flow is submitted, so the watch gets its first day (and night, when submitted at night) without any code in your app. Until now every observation depended on your app calling `reportAddressPresence()`, and apps that had not added that call produced watches that collected nothing and lapsed as inconclusive.

Later days still come from your app: keep calling `reportAddressPresence()` on app open, or enable background monitoring. A call you already make at submit is harmless, since one day's reports merge into one. The pin is stored under your `userId`, so pass one: without it there is nothing to report against, and the server now starts no watch.

## 3.1.0

### The icon set is Hugeicons, the same one the web and Flutter SDKs draw

The other two SDKs moved to Hugeicons some time ago and this one did not, so
the three agreed on names and differed on every glyph. They now draw one set.

Nothing about the integration changes. The icons are internal, so no exported
type or prop moved, and the only visible difference is the drawing itself: the
glyphs are Hugeicons' Stroke Rounded at a 1.6 stroke rather than Lucide's at 2,
which reads slightly lighter. If you have screenshot tests over the flow, expect
them to need new baselines.

The bundle gets SMALLER, by 1.33 MB on a minified production build, because
Lucide's own barrel was not tree-shaking either.

Two details worth knowing if you ever fork or patch this package. Icons are
imported one module at a time (`@hugeicons/core-free-icons/Camera01Icon`) and
must stay that way: importing from the package index instead pulls all 6,025
icons into the bundle, measured at +8.33 MB for five icons against +7 KB the
deep way. And the theme toggle's moon and sun are no longer filled: that
worked because Lucide's glyph bodies take a fill, and Hugeicons' free pack is
Stroke Rounded only, so they are stroked now, which is what the Flutter SDK has
always done.

### A brand colour now tints cards as well as the sheet

`appearance.primaryColor` derives three faint washes used behind numbered
markers, pills and selected rows. They were pre-blended against the sheet
background, but they are drawn on several surfaces, and on a card the 10% wash
landed within 3/255 of the card underneath it, close enough to be invisible.
The supporting-documents step showed it most clearly: its numbered markers were
there and could not be seen.

They carry real alpha now, so each one composites against whatever it is
actually drawn on, which is what the web SDK has always done. On a card the
result is identical to the web SDK's; on the sheet it matches the old value to
within 1/255. Flows that set no `primaryColor` are untouched.

### Supporting documents

The step is at visual parity with the web and Flutter SDKs: each requested
document is a card naming what it is being collected for, with the fields the
server will read off it, rather than a bare upload slot.

Two fixes behind it. The consent screen now discloses the step, which it never
did. And `supportingDocuments` reaches the SDK at all: the key was missing from
the workflow merge, so a workflow-mounted flow never received the block and the
whole feature was inert: no step, and nothing on consent.

### The liveness ring starts and closes at the top

It drew from three o'clock while its own comment said twelve. The rotation sat
on the root `<Svg>`, which react-native-svg silently drops, so it never applied.
It matches the Flutter SDK now.


## 3.0.0

### NFC is genuinely opt-in now (breaking)

The config plugin has always taken an `nfc` option that defaults to off, but the
library's own `AndroidManifest.xml` declared `android.permission.NFC` and a
`uses-feature` entry unconditionally. A library manifest is merged into every
host app, so the permission reached every integrator regardless of the option,
including the majority whose workflows never read a chip, and who had no way to
remove it. The opt-in only ever governed iOS.

Both declarations have moved into the plugin and are written only on
`nfc: true`:

```jsonc
["@myazahq/kyc-sdk-react-native", { "nfc": true }]
```

**If you read chips on Android and have not set `nfc: true`, set it now.**
Without it the permission is no longer declared and the chip step will find no
radio. Apps that never read chips need no change and lose a permission they
never asked for. iOS is unaffected: the reader entitlement and usage string
were already behind this option, because adding them unconditionally breaks
code signing for any App ID without the "NFC Tag Reading" capability.

The permission and the `uses-feature` declaration are written together and can
never be separated. Android infers `uses-feature android:required="true"` from
`android.permission.NFC` when the feature is not declared explicitly, and Play
then hides the app from every device without an NFC radio. That failure has no
runtime symptom: the app builds, installs and runs perfectly on the developer's
own NFC-capable phone, and is simply absent from the store listing for everyone
else, so the pairing is pinned by a test rather than left to review.

This changes permissions only. It removes no code: `edu.ucar:jj2000`, the
JPEG 2000 decoder for the chip portrait, is referenced by `Jp2Decoder.kt` at
compile time and still ships. The chip step continues to check for a radio at
runtime and skip itself when there is none, so a build without the permission
behaves exactly like a phone with no NFC hardware.

### The ML Kit models are fetched, not bundled

Face detection and text recognition now resolve to the
`play-services-mlkit-*` artifacts, so their models are downloaded through
Google Play Services on first use instead of shipping inside your APK. That is
roughly 18.5 MB per device off the install, measured on an arm64 release build
of the example app: 57.67 MB bundled against 45.73 MB fetched.

No integration change. The flow starts both downloads the moment it opens, so
they overlap consent and ID selection, and each step checks its own model
before opening a camera: a device still waiting shows a brief "getting ready"
state rather than a viewfinder that cannot see anything.

Fleets without Play Services at all (bare AOSP, some Huawei devices) should
keep the models embedded:

```gradle
// android/build.gradle
ext { myazaKycBundledMlKit = true }
```

### Android document captures were cropping the wrong region

A capture was cropped using dimensions from React Native's `Image.getSize`,
which on Android reports DP, pixels divided by display density, while the
cropper works in real pixels. On a density-2 phone a 3048x4064 photo measured
1524x2032, so a crop computed as centred was applied at half scale and landed
in the upper-left quadrant. The document your user framed was often not in the
stored photo, and it failed silently: no error, just an image that failed to
read later.

Every Android density is greater than one, so this affected every Android
document capture, wrong by the device's own density factor. iOS was unaffected.
Dimensions are now measured through the same module that performs the crop.

### Fixed

- **A crash when liveness detected a face (Android).** The face detector read
  the camera frame inside ML Kit's completion callback, by which point the
  frame could already have been recycled: `IllegalStateException: Image is
  already closed`. It surfaced with the fetched models, whose answers arrive
  over IPC and so more often land after the frame is gone.
- **The models were not pre-fetched for `useMyazaKYC`.** Only the
  `<MyazaKYC />` component started the downloads, so hook-based integrations
  first requested the face model when the applicant reached liveness, in front
  of an already-open camera. Both entry points now warm them at open.
- **The liveness step now says it is preparing.** It previously opened the
  camera while the model was still arriving and asked the applicant to position
  a face that could not register.
- **Capture header and document pill on small screens.** With a long document
  name the step counter wrapped alone to the right edge, and the country flag
  floated between two lines of the title.
